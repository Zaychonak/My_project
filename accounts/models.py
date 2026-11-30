from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils.crypto import salted_hmac


CODE_LIFETIME = timedelta(minutes=10)


class RegistrationCode(models.Model):
    email = models.EmailField(unique=True)
    code_hash = models.CharField(max_length=64)
    issued_at = models.DateTimeField()
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True)

    @staticmethod
    def digest(email, code):
        return salted_hmac('accounts.registration', f'{email}:{code}', algorithm='sha256').hexdigest()
