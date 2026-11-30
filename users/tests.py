from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase


@override_settings(
    MAILERS={'default': {'BACKEND': 'django.core.mail.backends.locmem.EmailBackend'}},
    CELERY_TASK_ALWAYS_EAGER=True,
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
)
class AuthAPITests(APITestCase):
    def setUp(self):
        cache.delete('throttle_login_127.0.0.1')
        self.account = {
            'username': 'new-member',
            'email': 'NewMember@example.com',
            'password': ' example#Strong-Password41 ',
        }

    def test_registration_sends_welcome_email_and_returns_usable_tokens(self):
        with self.captureOnCommitCallbacks(execute=True) as callbacks:
            response = self.client.post(reverse('users:register'), self.account, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(callbacks), 1)
        tokens = response.json()
        user = get_user_model().objects.get(username=self.account['username'])
        public_data = {'id': user.pk, 'username': user.username, 'email': 'newmember@example.com'}
        self.assertEqual(tokens['user'], public_data)
        self.assertTrue(user.check_password(self.account['password']))
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [user.email])
        self.assertIn(user.username, mail.outbox[0].body)

        me_url = reverse('users:me')
        self.assertEqual(self.client.get(me_url).status_code, 401)
        self.assertEqual(self.client.get(me_url, HTTP_AUTHORIZATION=f"Bearer {tokens['refresh']}").status_code, 401)
        me = self.client.get(me_url, HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json(), public_data)

        login = {field: self.account[field] for field in ('username', 'password')}
        response = self.client.post(reverse('users:login'), login, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {'access', 'refresh'})
        response = self.client.post(reverse('users:refresh'), {'refresh': tokens['refresh']}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {'access', 'refresh'})

    def test_invalid_or_duplicate_registration_does_not_create_user_or_send_mail(self):
        get_user_model().objects.create_user(username='existing', email='newmember@example.com')
        register = reverse('users:register')
        with self.captureOnCommitCallbacks(execute=True) as callbacks:
            duplicate = self.client.post(register, self.account, format='json')
            weak_password = self.client.post(
                register, {**self.account, 'email': 'other@example.com', 'password': '123'}, format='json',
            )
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn('email', duplicate.json())
        self.assertEqual(weak_password.status_code, 400)
        self.assertIn('password', weak_password.json())
        self.assertFalse(get_user_model().objects.filter(username=self.account['username']).exists())
        self.assertEqual(callbacks, [])

    def test_api_documentation_includes_bearer_and_auth_routes(self):
        self.assertEqual(self.client.get(reverse('swagger')).status_code, 200)
        self.assertEqual(self.client.get(reverse('redoc')).status_code, 200)
        schema = self.client.get(reverse('swagger-schema')).json()
        self.assertEqual(schema['security'], [{'Bearer': []}])
        for name in ('register', 'login', 'refresh', 'me'):
            path = reverse(f'users:{name}').removeprefix(schema['basePath'])
            if name == 'me':
                self.assertIn('get', schema['paths'][path])
            else:
                self.assertEqual(schema['paths'][path]['post']['security'], [])
