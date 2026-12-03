from datetime import date, timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.core.management import call_command
from django.utils import timezone

from accounts.models import Profile
from animals.models import Animal, AnimalSupport, FosterApplication, LostFound, SavedAnimal, Shelter
from market.demo import seed_market
from animals.map_demo import place, seed_places
from story.demo_stories import STORIES
from story.models import Story, StoryComment


PETS = [
    ("Бруно", "bruno", "dog", "male", 24, "looking_for_home",
     "На прогулке идёт рядом, но обязательно останавливается обнюхать каждую скамейку. Дома любит спать там, где слышны голоса людей."),
    ("Мурка", "murka", "cat", "female", 12, "needs_foster",
     "Сначала наблюдает за гостями с подоконника. Если сесть рядом с книжкой, через пару минут сама придёт на колени. Ищет тихую передержку на две недели."),
    ("Макс", "max", "dog", "male", 3, "looking_for_home",
     "Учится гулять на поводке и уже узнаёт свою кличку. После прогулки собирает игрушки на лежанке и засыпает рядом с ними."),
    ("Луна", "luna", "cat", "female", 18, "on_foster",
     "Устроилась у волонтёра на верхней полке книжного шкафа. По вечерам спускается за своей любимой игрушкой — бумажным шариком."),
    ("Джек", "jack", "dog", "male", 36, "adopted",
     "В новом доме первым делом выбрал место у балкона. Теперь каждое утро приносит хозяевам поводок и ждёт у двери."),
    ("Персик", "persik", "dog", "male", 5, "looking_for_home",
     "Носит за волонтёром пустую миску и радостно встречает знакомых у ворот. На прогулке предпочитает компанию спокойной собаки."),
]


def attach_photo(record, slug):
    if record.photo:
        return
    source = Path(settings.BASE_DIR) / "accounts/static/island" / f"{slug}.webp"
    with source.open("rb") as stream:
        record.photo.save(source.name, File(stream), save=True)


class Command(BaseCommand):
    help = "Добавить демонстрационные анкеты, приют, истории и объявление."

    @transaction.atomic
    def handle(self, *args, **options):
        user, created = get_user_model().objects.get_or_create(
            username="ostrov_demo_editor",
            defaults={"email": "island-demo@example.invalid", "is_active": False},
        )
        if created:
            user.set_unusable_password()
            user.save(update_fields=["password"])
        elif user.is_active or user.email != "island-demo@example.invalid":
            raise CommandError("Имя демонстрационного автора уже занято.")

        shelter, _ = Shelter.objects.get_or_create(
            name="Тихий дворик · демоприют",
            defaults={"address": "Душанбе · демонстрационная площадка", "phone": "Демо · без звонков",
                      "description": "Небольшой семейный приют. Знакомство с собакой начинается с короткой прогулки вместе с волонтёром."},
        )
        shelter.address = "Душанбе, район Исмоили Сомони, улица Бухоро"
        shelter.phone = "+992000000001"
        shelter.save(update_fields=["address", "phone"])
        second, _ = Shelter.objects.get_or_create(name="Дом у Варзоба · демоприют", defaults={
            "address": "Душанбе, район Сино, улица Рудаки", "phone": "+992000000002",
            "description": "Волонтёрский дом для кошек и щенков. Котята отдыхают на широких подоконниках, а во дворе щенки учатся гулять на поводке."})
        attach_photo(shelter, "together")
        attach_photo(second, "murka")
        animals = {}
        for name, slug, species, gender, age, status, description in PETS:
            animal, _ = Animal.objects.get_or_create(
                added_by=user, name=name,
                defaults={"shelter": shelter, "species": species, "gender": gender, "age_months": age,
                          "status": status, "is_popular": status == "looking_for_home",
                          "description": f"{description}\n\nДемонстрационная анкета."},
            )
            if not animal.character:
                animal.shelter = second if species == "cat" or slug == "persik" else shelter
                animal.character = description.split(".")[0]
                animal.health_status = "Осмотрен ветеринаром. Есть отметка о комплексной прививке."
                animal.is_vaccinated = True
                animal.breed = "Домашняя короткошёрстная" if species == "cat" else "Метис"
                animal.save(update_fields=["shelter", "character", "health_status", "is_vaccinated", "breed"])
            attach_photo(animal, slug)
            animals[slug] = animal

        call_command("seed_clinic", core=True, stdout=self.stdout)
        family = get_user_model().objects.get(email="clinic-family@example.invalid")
        Profile.objects.get_or_create(user=family, defaults={"country": "Таджикистан", "address": "Душанбе"})
        seed_market(user, family)
        SavedAnimal.objects.get_or_create(user=family, key=str(animals["murka"].pk))
        FosterApplication.objects.get_or_create(user=family, animal=animals["murka"], defaults={
            "application_type": "foster", "phone": "+992000000003", "address": "Душанбе, район Сино"})
        for slug, target, amount, purpose in [
            ("bruno", 900, 270, "Сбор на обследование сустава после старой травмы."),
            ("murka", 560, 175, "Сбор на осмотр и лечение зубов."),
        ]:
            animal = animals[slug]
            if not animal.target_amount:
                animal.target_amount = target
                animal.health_status = f"Привит. {purpose}" if slug == "bruno" else f"Привита. {purpose}"
                animal.collected_amount += amount
                animal.save(update_fields=["target_amount", "collected_amount", "health_status"])
                AnimalSupport.objects.create(user=family, animal=animal, amount=amount)

        for slug, title, content in [
            ("bruno", "Первая прогулка без страха", "В первый день Бруно дошёл только до калитки. Волонтёр сел рядом и подождал. На третий вечер Бруно сам принёс поводок, а у калитки оглянулся и ткнулся носом в открытую ладонь."),
            ("jack", "Поводок у двери", "В первый вечер Джек лёг у входа и даже задремал, положив голову на ботинок. Через неделю семья прислала фотографию: ботинок на месте, а Джек спит на пледе в гостиной."),
            ("luna", "Как Луна выбрала себе полку", "Для Луны приготовили лежанку и коробку. Она обследовала обе, а потом забралась на книжную полку. На следующий вечер волонтёр оставил там сложенное полотенце. Утром на нём уже отпечатались четыре лапы."),
        ]:
            story, _ = Story.objects.get_or_create(author=user, title=title, defaults={
                "animal": animals[slug], "content": content + "\n\nДемонстрационная история."})
            attach_photo(story, slug)
            comments = {"bruno": "Какой большой шаг для робкого пса!", "jack": "Пусть прогулок с новой семьёй будет много.", "luna": "У нас дома тоже есть такая кошачья полка!"}
            StoryComment.objects.get_or_create(author=family, story=story, defaults={"text": comments[slug]})
            story.likes.add(family)

        for slug, title, content in reversed(STORIES):
            story, _ = Story.objects.get_or_create(author=user, title=title, defaults={"content": content})
            attach_photo(story, f"stories/{slug}")

        notice, _ = LostFound.objects.get_or_create(
            author=user, title="Пёс с синим ошейником вернулся домой",
            defaults={"post_type": "found", "species": "dog", "location": "Душанбе",
                      "description": "Волонтёр заметил на ошейнике жетон. К вечеру хозяин забрал пса. Демонстрационное объявление, поиск завершён.",
                      "event_date": date(2026, 11, 28), "is_resolved": True, "contact_phone": "Демо · поиск завершён"},
        )
        attach_photo(notice, "jack")
        for days, (slug, kind, title, district, description) in enumerate([
            ("murka", "lost", "Полосатая кошка у сквера", "Исмоили Сомони, сквер у проспекта Рудаки", "Вышла из переноски у скамейки. Отзывается на шорох пакетика."),
            ("max", "found", "Щенок ждёт хозяина у рынка", "Сино, 82-й микрорайон", "Найден вечером у входа на рынок. Спокойный, на шее светлый ошейник."),
            ("bruno", "lost", "Пёс в рыжей шлейке", "Фирдавси, парк имени Фирдавси", "Испугался громкого звука во время прогулки. На шлейке круглый жетон."),
            ("luna", "found", "Кошечка у подъезда", "Шохмансур, улица Айни", "Пряталась на ступеньках дома. Временно в тёплой квартире у волонтёра."),
        ]):
            notice, _ = LostFound.objects.get_or_create(author=user, title=title, defaults={
                "post_type": kind, "species": animals[slug].species, "location": "Душанбе, " + district,
                "description": description + " Демонстрационное объявление.",
                "contact_phone": "+992000000003", "event_date": timezone.localdate() - timedelta(days=days)})
            lat, lng = [(38.5762,68.7870),(38.5644,68.7521),(38.5321,68.7612),(38.5558,68.8061)][days]
            place(notice, district.split(',')[0], lat, lng)
            attach_photo(notice, slug)
        seed_places(shelter, second)
        self.stdout.write(self.style.SUCCESS("Демо-каталог готов."))
