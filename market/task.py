from celery import shared_task
from django.core.mail import EmailMessage


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_order_email_task(email, username, order_id, total_price):
    EmailMessage(
        subject=f'Заказ #{order_id} оформлен — Остров заботы',
        body=(
            f'Здравствуйте, {username}!\n\n'
            f'Ваш заказ #{order_id} на сумму {total_price} успешно принят в обработку.\n'
            f'Спасибо, что выбираете «Остров заботы»!'
        ),
        to=[email],
    ).send(using='default')


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_order_status_email_task(email, username, order_id, new_status):
    EmailMessage(
        subject=f'Статус заказа #{order_id} изменён — Остров заботы',
        body=(
            f'Здравствуйте, {username}!\n\n'
            f'Статус вашего заказа #{order_id} обновлён на: «{new_status}».'
        ),
        to=[email],
    ).send(using='default')
