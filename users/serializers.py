from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from accounts.serializers import RegistrationCredentialsSerializer, TokenPairResponseSerializer


User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username', 'email')
        read_only_fields = fields


class RegisterSerializer(RegistrationCredentialsSerializer):
    def validate_username(self, username):
        username = super().validate_username(username)
        if User.objects.filter(username=username).exists():
            raise serializers.ValidationError('Это имя пользователя уже занято.')
        return username

    @transaction.atomic
    def create(self, validated_data):
        user = User.objects.create_user(**validated_data)
        if User.objects.filter(email__iexact=user.email).exclude(pk=user.pk).exists():
            raise serializers.ValidationError({'email': 'Этот email уже зарегистрирован.'})
        return user


class RegistrationResponseSerializer(TokenPairResponseSerializer):
    user = UserSerializer()
