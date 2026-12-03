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


@shared_task(autoretry_for=(OSError,), retry_backoff=True, max_retries=3)
def notify_sighting(pk):
    from .models import Sighting
    s = Sighting.objects.select_related('notice__author').filter(pk=pk).first()
    if not s:
        return
    mail = EmailMessage("Новая отметка о вашем питомце",
        f"{s.notice.title}\n{s.seen_at:%d.%m.%Y %H:%M %Z}\n{s.latitude:.5f}, {s.longitude:.5f}\n{s.comment}",
        to=[s.notice.author.email])
    if s.photo:
        with s.photo.open('rb') as photo:
            mail.attach('sighting.' + s.photo.name.rsplit('.',1)[-1], photo.read())
    mail.send()


@shared_task(autoretry_for=(OSError,), retry_backoff=True, max_retries=3)
def notify_map_subscribers(pk):
    from .models import LostFound, MapSubscription
    from .geography import distance_km
    from .map_validation import public_text, district_label
    n = LostFound.objects.filter(pk=pk,is_resolved=False).first()
    if not n or n.public_latitude is None:
        return
    recipients = set()
    for sub in MapSubscription.objects.select_related('user').filter(user__is_active=True).exclude(user_id=n.author_id):
        if distance_km(sub.latitude,sub.longitude,n.public_latitude,n.public_longitude) <= sub.radius_km:
            recipients.add(sub.user.email)
    for email in recipients:
        EmailMessage("Новое объявление рядом с вами", f"{n.get_post_type_display()} · {district_label(n)}\n{public_text(n.title)}", to=[email]).send()
