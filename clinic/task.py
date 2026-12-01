from celery import shared_task
from django.core.mail import EmailMessage


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_appointment_created_email_task(patient_email, patient_name, doctor_email, doctor_name, pet_name, date_str):
    # Письмо пациенту
    EmailMessage(
        subject='Запись на приём создана — Остров заботы',
        body=(
            f'Здравствуйте, {patient_name}!\n\n'
            f'Вы записали питомца «{pet_name}» к врачу {doctor_name} на {date_str}.\n'
            f'Ожидайте подтверждения от врача.'
        ),
        to=[patient_email],
    ).send(using='default')

    # Письмо врачу
    EmailMessage(
        subject=f'Новая запись на приём ({pet_name}) — Остров заботы',
        body=(
            f'Здравствуйте, Д-р {doctor_name}!\n\n'
            f'К вам записался пациент {patient_name} с питомцем «{pet_name}» на {date_str}.\n'
            f'Пожалуйста, подтвердите запись в личном кабинете.'
        ),
        to=[doctor_email],
    ).send(using='default')


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={'max_retries': 3})
def send_appointment_status_email_task(patient_email, patient_name, pet_name, doctor_name, new_status):
    EmailMessage(
        subject='Статус вашей записи к врачу изменён — Остров заботы',
        body=(
            f'Здравствуйте, {patient_name}!\n\n'
            f'Врач {doctor_name} изменил статус записи для питомца «{pet_name}» на: «{new_status}».'
        ),
        to=[patient_email],
    ).send(using='default')
