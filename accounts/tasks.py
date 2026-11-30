from celery import shared_task
from django.core.mail import EmailMessage


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_welcome_email_task(email, username):
    EmailMessage(
        subject='Добро пожаловать в «Остров заботы»!',
        body=f'Здравствуйте, {username}! Вы успешно зарегистрировались на платформе «Остров заботы».',
        to=[email],
    ).send(using='default')
