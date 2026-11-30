import logging
import secrets
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import constant_time_compare
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from drf_yasg.utils import swagger_auto_schema
from kombu.exceptions import OperationalError
from rest_framework import status
from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenBlacklistView, TokenObtainPairView, TokenRefreshView

from .models import CODE_LIFETIME, RegistrationCode
from .serializers import (
    ConfirmRegistrationSerializer,
    LoginSerializer,
    RegistrationSerializer,
    RotatingRefreshSerializer,
    TokenPairResponseSerializer,
)
from .tasks import send_registration_code


logger = logging.getLogger(__name__)
RESEND_INTERVAL = timedelta(minutes=1)
MAX_ATTEMPTS = 5


class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @swagger_auto_schema(
        request_body=RegistrationSerializer,
        security=[],
        operation_description='Запрашивает код на email. Повторный запрос возможен через минуту.',
        responses={
            202: 'Письмо поставлено в очередь.',
            400: 'Неверные данные.',
            429: 'Код уже запрашивали недавно.',
            503: 'Очередь недоступна.',
        },
    )
    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']

        if get_user_model().objects.filter(email__iexact=email).exists():
            raise ValidationError({'email': 'Этот email уже зарегистрирован.'})

        code = f'{secrets.randbelow(1_000_000):06d}'
        now = timezone.now()
        values = {'code_hash': RegistrationCode.digest(email, code), 'issued_at': now, 'failed_attempts': 0}
        registration, created = RegistrationCode.objects.get_or_create(email=email, defaults=values)
        if not created:
            if registration.user_id is not None:
                raise ValidationError({'email': 'Этот email уже зарегистрирован.'})
            refreshed = RegistrationCode.objects.filter(
                pk=registration.pk, user__isnull=True, issued_at__lte=now - RESEND_INTERVAL,
            ).update(**values)
            if not refreshed:
                raise Throttled(wait=RESEND_INTERVAL.total_seconds())

        try:
            send_registration_code.apply_async(
                args=(registration.pk, code),
                argsrepr=f'({registration.pk}, <redacted>)',
                expires=CODE_LIFETIME.total_seconds(),
                retry=False,
            )
        except OperationalError:
            logger.exception('Could not queue the registration email')
            return Response(
                {'detail': 'Очередь писем недоступна. Повторите запрос через минуту.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response({'detail': 'Письмо поставлено в очередь.'}, status=status.HTTP_202_ACCEPTED)


class ConfirmRegistrationView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @swagger_auto_schema(
        request_body=ConfirmRegistrationSerializer,
        security=[],
        operation_description='Проверяет код из письма и создаёт учётную запись.',
        responses={201: 'Учётная запись создана.', 400: 'Неверный код или данные регистрации.'},
    )
    def post(self, request):
        serializer = ConfirmRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email, code, username, password = (
            serializer.validated_data[field] for field in ('email', 'code', 'username', 'password')
        )
        eligible = RegistrationCode.objects.filter(
            email=email,
            user__isnull=True,
            issued_at__gt=timezone.now() - CODE_LIFETIME,
            failed_attempts__lt=MAX_ATTEMPTS,
        )
        registration = eligible.first()
        invalid_code = {'code': 'Код неверен или больше не действует.'}
        if registration is None:
            raise ValidationError(invalid_code)

        current = eligible.filter(pk=registration.pk, issued_at=registration.issued_at)
        if not constant_time_compare(registration.code_hash, RegistrationCode.digest(email, code)):
            current.update(failed_attempts=F('failed_attempts') + 1)
            raise ValidationError(invalid_code)

        user_model = get_user_model()
        user = user_model(username=username, email=email)
        user.set_password(password)
        try:
            with transaction.atomic():
                valid = current.filter(
                    code_hash=registration.code_hash,
                    issued_at__gt=timezone.now() - CODE_LIFETIME,
                )
                if not valid.update(code_hash=''):
                    raise ValidationError(invalid_code)
                if user_model.objects.filter(email__iexact=email).exists():
                    raise ValidationError({'email': 'Этот email уже зарегистрирован.'})
                user.save(force_insert=True)
                RegistrationCode.objects.filter(pk=registration.pk).update(user=user)
        except IntegrityError:
            if user_model.objects.filter(username=user.username).exists():
                raise ValidationError({'username': 'Это имя пользователя уже занято.'}) from None
            raise

        return Response({'detail': 'Учётная запись создана.'}, status=status.HTTP_201_CREATED)


@method_decorator(never_cache, name='dispatch')
class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    @swagger_auto_schema(
        security=[],
        responses={
            200: TokenPairResponseSerializer,
            401: 'Неверный логин или пароль.',
            429: 'Слишком много попыток входа.',
        },
    )
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


@method_decorator(never_cache, name='dispatch')
class RefreshView(TokenRefreshView):
    serializer_class = RotatingRefreshSerializer

    @swagger_auto_schema(
        security=[],
        operation_description='Выдаёт новую пару токенов и отзывает переданный refresh-токен.',
        responses={200: TokenPairResponseSerializer, 401: 'Refresh-токен недействителен.'},
    )
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


class LogoutView(TokenBlacklistView):
    @swagger_auto_schema(
        security=[],
        responses={200: 'Refresh-токен отозван.', 401: 'Refresh-токен недействителен.'},
    )
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)
