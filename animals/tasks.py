from celery import shared_task
from django.core.mail import EmailMessage


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_foster_status_email_task(email, username, animal_name, app_type_display, status_display, admin_comment=''):
    comment_block = f'\nКомментарий куратора: {admin_comment}' if admin_comment else ''
    EmailMessage(
        subject=f'Обновление по вашей заявке на {animal_name} — Островок Заботы',
        body=(
            f'Здравствуйте, {username}!\n\n'
            f'Статус вашей заявки ({app_type_display}) для питомца «{animal_name}» изменён на: «{status_display}».'
            f'{comment_block}\n\n'
            f'Спасибо за ваше доброе сердце!'
        ),
        to=[email],
    ).send(using='default')
