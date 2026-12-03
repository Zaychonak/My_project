from clinic.models import DoctorProfile
from .models import HelpPoint


def place(obj, district, latitude, longitude):
    if obj.latitude is None and obj.longitude is None:
        obj.district, obj.latitude, obj.longitude = district, latitude, longitude
        obj.save(update_fields=['district','latitude','longitude'])


def seed_places(shelter, second):
    place(shelter, 'Исмоили Сомони', 38.5810, 68.7846)
    place(second, 'Сино', 38.5679, 68.7463)
    for identifier, district, lat, lng in [
        ('therapist','Исмоили Сомони',38.5661,68.7941),
        ('surgeon','Сино',38.5584,68.7631),
        ('dermatologist','Фирдавси',38.5346,68.7656),
    ]:
        doctor = DoctorProfile.objects.filter(user__email=f'clinic-{identifier}@example.invalid', user__is_active=False).first()
        if doctor:
            place(doctor,district,lat,lng)
    for kind, name, street, district, lat, lng in [
        ('shop','Зоолавка · демо','проспект Рудаки, 24','Шохмансур',38.5604,68.7984),
        ('help_point','Сбор корма · демо','улица Бухоро, 10','Исмоили Сомони',38.5738,68.7876),
    ]:
        HelpPoint.objects.get_or_create(kind=kind,name=name,defaults={
            'address':f'Душанбе, {street} (демо)', 'district':district,'latitude':lat,'longitude':lng,
            'hours':'10:00–18:00','phone':'+992000000004'})
