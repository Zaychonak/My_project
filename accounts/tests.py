from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from kombu.exceptions import OperationalError
from rest_framework.test import APIRequestFactory, APITestCase
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

from .models import CODE_LIFETIME, RegistrationCode
from .serializers import SingleUseRefreshToken
from .tasks import send_registration_code


@override_settings(
    MAILERS={'default': {'BACKEND': 'django.core.mail.backends.locmem.EmailBackend'}},
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
)
class RegistrationTests(APITestCase):
    def setUp(self):
        cache.delete('throttle_login_127.0.0.1')
        self.register_url = reverse('register')
        self.confirm_url = reverse('confirm-registration')
        self.credentials = {
            'email': 'member@example.com',
            'username': 'island-member',
            'password': ' a-long#Valid-password72 ',
        }

    def request_code(self, number=123):
        with (
            patch('accounts.views.secrets.randbelow', return_value=number),
            patch.object(send_registration_code, 'apply_async') as publish,
        ):
            response = self.client.post(self.register_url, {'email': 'Member@Example.com'}, format='json')
        if response.status_code == 202:
            send_registration_code.run(*publish.call_args.kwargs['args'])
        else:
            publish.assert_not_called()
        return response

    def confirm(self, code, **credentials):
        return self.client.post(self.confirm_url, {**self.credentials, **credentials, 'code': code}, format='json')

    def test_email_confirmation_creates_account_and_allows_jwt_login(self):
        login = {key: self.credentials[key] for key in ('username', 'password')}
        self.assertEqual(self.client.post(reverse('login'), login, format='json').status_code, 401)
        self.assertEqual(self.request_code().status_code, 202)
        self.assertFalse(get_user_model().objects.exists())
        self.assertEqual(mail.outbox[0].to, ['member@example.com'])
        self.assertIn('000123', mail.outbox[0].body)
        self.assertNotEqual(RegistrationCode.objects.get().code_hash, '000123')

        self.assertEqual(self.confirm('000123').status_code, 201)
        self.assertEqual(self.confirm('000123', username='another-member').status_code, 400)
        response = self.client.post(reverse('login'), login, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {'access', 'refresh'})
        self.assertIn('no-store', response['Cache-Control'])
        self.assertNotIn('sessionid', response.cookies)
        for token_type in ('access', 'refresh'):
            request = APIRequestFactory().get('/', HTTP_AUTHORIZATION=f'Bearer {response.json()[token_type]}')
            if token_type == 'refresh':
                with self.assertRaises(InvalidToken):
                    JWTAuthentication().authenticate(request)
            else:
                user, _ = JWTAuthentication().authenticate(request)
                self.assertEqual(user.username, self.credentials['username'])

    def test_refresh_rotates_once_and_logout_revokes_replacement(self):
        user = get_user_model().objects.create_user(**self.credentials)
        original = str(SingleUseRefreshToken.for_user(user))
        refresh_url = reverse('token-refresh')
        already_validated = SingleUseRefreshToken(original)

        response = self.client.post(refresh_url, {'refresh': original}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {'access', 'refresh'})
        self.assertIn('no-store', response['Cache-Control'])
        replacement = response.json()['refresh']
        self.assertNotEqual(replacement, original)
        self.assertEqual(self.client.post(refresh_url, {'refresh': original}, format='json').status_code, 401)
        with self.assertRaises(TokenError):
            already_validated.blacklist()

        self.assertEqual(self.client.post(reverse('logout'), {'refresh': replacement}, format='json').status_code, 200)
        self.assertEqual(self.client.post(refresh_url, {'refresh': replacement}, format='json').status_code, 401)

    def test_refresh_for_deleted_user_returns_unauthorized(self):
        user = get_user_model().objects.create_user(**self.credentials)
        refresh = str(SingleUseRefreshToken.for_user(user))
        user.delete()
        response = self.client.post(reverse('token-refresh'), {'refresh': refresh}, format='json')
        self.assertEqual(response.status_code, 401)

    def test_expired_code_can_be_replaced(self):
        self.assertEqual(self.request_code().status_code, 202)
        self.assertEqual(self.request_code().status_code, 429)
        RegistrationCode.objects.update(issued_at=timezone.now() - CODE_LIFETIME)
        self.assertEqual(self.confirm('000123').status_code, 400)
        self.assertEqual(self.request_code(number=456).status_code, 202)
        self.assertEqual(self.confirm('000123').status_code, 400)
        self.assertEqual(self.confirm('000456').status_code, 201)

    def test_attempt_limit_and_username_conflict(self):
        self.assertEqual(self.request_code().status_code, 202)
        get_user_model().objects.create_user(username='taken')
        self.assertIn('username', self.confirm('000123', username='taken').json())
        for _ in range(5):
            self.assertEqual(self.confirm('111111').status_code, 400)
        self.assertEqual(self.confirm('000123').status_code, 400)
        self.assertFalse(get_user_model().objects.filter(email=self.credentials['email']).exists())

    def test_unavailable_broker_returns_service_unavailable(self):
        with (
            patch.object(send_registration_code, 'apply_async', side_effect=OperationalError),
            self.assertLogs('accounts.views', level='ERROR'),
        ):
            response = self.client.post(self.register_url, {'email': self.credentials['email']}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertFalse(get_user_model().objects.exists())

    def test_swagger_describes_public_registration_and_jwt_endpoints(self):
        response = self.client.get(reverse('swagger-schema'))
        self.assertEqual(response.status_code, 200)
        schema = response.json()
        urls = [self.register_url, self.confirm_url, reverse('login'), reverse('token-refresh'), reverse('logout')]
        for url in urls:
            path = url.removeprefix(schema['basePath'])
            self.assertEqual(schema['paths'][path]['post']['security'], [])
        self.assertEqual(schema['securityDefinitions']['Bearer']['name'], 'Authorization')
        for route in ('login', 'token-refresh'):
            operation = schema['paths'][reverse(route).removeprefix(schema['basePath'])]['post']
            self.assertEqual(operation['responses']['200']['schema']['$ref'], '#/definitions/TokenPairResponse')
