from rest_framework import serializers
from .models import User, Profile


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ('phone', 'address', 'age', 'country', 'avatar', 'bio')

    
    def validate_age(self, value):
        if value is not None and (value < 5):
            raise serializers.ValidationError("Возраст должен быть больше 5 лет.")
        return value

    def validate(self, attrs):
        country = attrs.get('country') or (self.instance.country if self.instance else None)
        address = attrs.get('address') if 'address' in attrs else (self.instance.address if self.instance else None)

        if address and not country:
            raise serializers.ValidationError({"country": "Укажите страну, если вы заполнили адрес."})
        return attrs

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'password', 'role')
        read_only_fields = ('id', 'role')


    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class UpdateProfileSerializer(serializers.ModelSerializer):
    profile = ProfileSerializer(required=False)

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'role', 'date_joined', 'profile')
        read_only_fields = ('id', 'username', 'role', 'date_joined')

    def update(self, instance, validated_data):
        profile_data = validated_data.pop('profile', None)

        if profile_data is not None:
            profile, _ = Profile.objects.get_or_create(user=instance)
            for attr, value in profile_data.items():
                setattr(profile, attr, value)
            profile.save()

        return super().update(instance, validated_data)

