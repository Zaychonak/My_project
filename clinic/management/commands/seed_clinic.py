from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from animals.management.commands.seed_demo import attach_photo
from clinic.models import Appointment, DoctorProfile, DoctorReview, DoctorSchedule, Pet, Vaccination


def demo_user(name, identifier, role):
    email = f"clinic-{identifier}@example.invalid"
    user, created = get_user_model().objects.get_or_create(
        email=email, defaults={"username": name, "role": role, "is_active": False})
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
    elif user.is_active or user.role != role or user.username != name:
        raise CommandError("Конфликт с существующей учётной записью.")
    return user


class Command(BaseCommand):
    help = "Добавить примеры для трёх вкладок ветклиники."

    def add_arguments(self, parser):
        parser.add_argument("--core", action="store_true", help="Три основные специальности")

    @transaction.atomic
    def handle(self, *args, **options):
        today = timezone.localdate()
        patient = demo_user("Демо-семья", "family", "user")
        doctors = []
        for name, identifier, specialty, years, price, home, days in [
            ("Мадина Саидова · демо", "therapist", "Терапевт", 8, 120, True, (0, 1, 2, 3, 4)),
            ("Фарид Каримов · демо", "surgeon", "Хирург", 12, 180, False, (1, 2, 3, 4, 5)),
            ("Лола Мирова · демо", "dermatologist", "Дерматолог", 6, 150, True, (0, 3, 4, 5, 6)),
            ("Нигина Азизова · демо", "dentist", "Стоматолог", 9, 170, False, (1, 2, 4)),
            ("Рустам Назаров · демо", "cardiologist", "Кардиолог", 14, 210, False, (0, 3, 4)),
            ("Ситора Юсуфова · демо", "general", "Врач общей практики", 5, 100, True, (1, 4, 6)),
        ]:
            if options["core"] and len(doctors) == 3:
                break
            user = demo_user(name, identifier, "doctor")
            doctor, _ = DoctorProfile.objects.get_or_create(user=user, defaults={
                "specialization": specialty, "experience_years": years, "consultation_price": price,
                "clinic_address": "Душанбе · демонстрационная клиника", "home_visit": home,
                "bio": "Учебная анкета. Запись к этому специалисту демонстрационная."})
            for weekday in days:
                DoctorSchedule.objects.get_or_create(doctor=doctor, day_of_week=weekday,
                                                     defaults={"start_time": time(9), "end_time": time(17)})
            doctors.append((doctor, days))
        pets = []
        for name, slug, species, age, weight in [
            ("Мурка · демо", "murka", "cat", 28, "4.2"), ("Джек · демо", "jack", "dog", 36, "12.8"),
            ("Бруно · демо", "bruno", "dog", 32, "16.4"),
            ("Луна · демо", "luna", "cat", 20, "3.8"),
            ("Макс · демо", "max", "dog", 5, "6.1"),
        ]:
            pet, _ = Pet.objects.get_or_create(owner=patient, name=name, defaults={
                "species": species, "age_months": age, "weight_kg": weight})
            attach_photo(pet, slug)
            Vaccination.objects.get_or_create(pet=pet, vaccine_name="Комплексная вакцинация", defaults={
                "date_given": today-timedelta(days=90), "notes": "Пример записи в карте."})
            pets.append(pet)
        visits = [
            (0, 0, "completed", "Плановый осмотр", 10, -7),
            (1, 1, "confirmed", "Контрольный осмотр после процедуры", 11, 1),
            (2, 0, "pending", "Консультация по уходу за кожей", 12, 1),
            (3, 2, "completed", "Осмотр зубов и дёсен", 14, -10),
            (4, 3, "confirmed", "Повторный приём у кардиолога", 15, 2),
            (5, 4, "pending", "Первое знакомство щенка с врачом", 9, 3),
            (5, 1, "cancelled", "Осмотр на дому · хозяин перенёс визит", 13, -7),
            (2, 3, "completed", "Повторный осмотр кожи", 11, -14),
        ]
        for doctor_index, pet_index, status, reason, hour, offset in visits:
            if doctor_index >= len(doctors):
                continue
            doctor, days = doctors[doctor_index]
            day = today + timedelta(days=offset)
            day += timedelta(days=min((weekday-day.weekday()) % 7 for weekday in days))
            Appointment.objects.get_or_create(
                patient=patient, doctor=doctor, pet=pets[pet_index], complaint=reason,
                defaults={"appointment_date": timezone.make_aware(datetime.combine(day, time(hour))),
                          "status": status, "doctor_notes": "Осмотр завершён." if status == "completed" else ""})
        for index, rating, comment in [
            (0, 5, "Врач дал Мурке освоиться и спокойно провёл осмотр."),
            (3, 5, "Бруно боялся осмотра. Врач дал ему привыкнуть к кабинету и показал, как пользоваться щёткой."),
            (2, 4, "Луну осмотрели бережно, ответили на вопросы. Начала приёма пришлось немного подождать."),
        ]:
            if index >= len(doctors):
                continue
            DoctorReview.objects.get_or_create(user=patient, doctor=doctors[index][0], defaults={
                "rating": rating, "comment": "Демонстрационный отзыв: " + comment})
        self.stdout.write("Демонстрационные данные клиники готовы.")
