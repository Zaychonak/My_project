from celery import shared_task
from django.core.mail import send_mail


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_welcome_email_task(email, username):
    send_mail(
        subject='Добро пожаловать на Остров заботы',
        message=f'Здравствуйте, {username}! Ваш аккаунт создан. Добро пожаловать на Остров заботы!',
        from_email=None,
        recipient_list=[email],
        using='default',
    )
