from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken


class RegistrationSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, email):
        return email.lower()


class RegistrationCredentialsSerializer(RegistrationSerializer):
    username = serializers.CharField(max_length=150, validators=[UnicodeUsernameValidator()])
    password = serializers.CharField(
        write_only=True, trim_whitespace=False, style={'input_type': 'password'},
    )

    def validate_username(self, username):
        username = get_user_model().normalize_username(username)
        if len(username) > 150:
            raise serializers.ValidationError('Имя пользователя должно содержать не более 150 символов.')
        return username

    def validate(self, data):
        user = get_user_model()(username=data['username'], email=data['email'])
        try:
            validate_password(data['password'], user=user)
        except ValidationError as exc:
            raise serializers.ValidationError({'password': exc.messages}) from exc
        return data


class ConfirmRegistrationSerializer(RegistrationCredentialsSerializer):
    code = serializers.RegexField(
        r'^[0-9]{6}$', min_length=6, max_length=6, trim_whitespace=False, write_only=True,
        help_text='Шестизначный код из письма, включая начальные нули.',
    )


class LoginSerializer(TokenObtainPairSerializer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['password'].trim_whitespace = False

    def validate_username(self, username):
        return get_user_model().normalize_username(username)


class SingleUseRefreshToken(RefreshToken):
    def blacklist(self):
        entry, created = super().blacklist()
        if not created:
            raise TokenError('Refresh token has already been used or revoked.')
        return entry, created


class RotatingRefreshSerializer(TokenRefreshSerializer):
    token_class = SingleUseRefreshToken

    def validate(self, data):
        try:
            return super().validate(data)
        except get_user_model().DoesNotExist as exc:
            raise TokenError('No active account found for the given token.') from exc


class TokenPairResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
