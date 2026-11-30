from celery import shared_task
from django.core.mail import EmailMessage
from django.utils import timezone

from .models import CODE_LIFETIME, RegistrationCode


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_registration_code(registration_id, code):
    registration = RegistrationCode.objects.filter(
        pk=registration_id,
        user__isnull=True,
        issued_at__gt=timezone.now() - CODE_LIFETIME,
    ).first()
    if registration and registration.code_hash == RegistrationCode.digest(registration.email, code):
        EmailMessage(
            subject='Код регистрации — Остров заботы',
            body=f'Ваш код регистрации: {code}. Код действует 10 минут.',
            to=[registration.email],
        ).send()
