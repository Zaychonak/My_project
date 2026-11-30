from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from drf_yasg.utils import swagger_auto_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import RegisterSerializer, RegistrationResponseSerializer, UserSerializer
from .tasks import send_welcome_email_task


@method_decorator(never_cache, name='dispatch')
class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @swagger_auto_schema(
        request_body=RegisterSerializer,
        security=[],
        responses={201: RegistrationResponseSerializer, 400: 'Некорректные данные регистрации.'},
    )
    def post(self, request):
        registration = RegisterSerializer(data=request.data)
        registration.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                user = registration.save()
                refresh = RefreshToken.for_user(user)
                data = {
                    'user': UserSerializer(user).data,
                    'access': str(refresh.access_token),
                    'refresh': str(refresh),
                }

        except IntegrityError:
            if get_user_model().objects.filter(username=registration.validated_data['username']).exists():
                raise ValidationError({'username': 'Это имя пользователя уже занято.'}) from None
            raise

        def queue_welcome_email():
            send_welcome_email_task.delay(user.email, user.username)

        transaction.on_commit(queue_welcome_email, robust=True)
        return Response(data, status=status.HTTP_201_CREATED)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @swagger_auto_schema(responses={200: UserSerializer, 401: 'Требуется access-токен.'})
    def get(self, request):
        return Response(UserSerializer(request.user).data)
