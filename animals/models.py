from django.db import models
from django.conf import settings


class Shelter(models.Model):
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True, null=True)
    address = models.CharField(max_length=255)
    phone = models.CharField(max_length=30)
    email = models.EmailField(blank=True, null=True)
    photo = models.ImageField(upload_to='shelters/', blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Animal(models.Model):
    class Species(models.TextChoices):
        DOG = 'dog', 'Собака'
        CAT = 'cat', 'Кошка'
        BIRD = 'bird', 'Птица'
        OTHER = 'other', 'Другое'

    class Status(models.TextChoices):
        LOOKING_FOR_HOME = 'looking_for_home', 'Ищет дом'
        NEEDS_FOSTER = 'needs_foster', 'Нужна передержка'
        ON_FOSTER = 'on_foster', 'На передержке'
        ADOPTED = 'adopted', 'Пристроено'

    shelter = models.ForeignKey(Shelter, on_delete=models.SET_NULL, related_name='animals', blank=True, null=True)
    added_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='added_animals')
    name = models.CharField(max_length=100)
    species = models.CharField(max_length=20, choices=Species.choices, default=Species.DOG)
    breed = models.CharField(max_length=100, blank=True, null=True)
    age_months = models.PositiveSmallIntegerField(default=0)
    health_status = models.CharField(max_length=255, blank=True, null=True)
    description = models.TextField()
    photo = models.ImageField(upload_to='animals/', blank=True, null=True)
    status = models.CharField(max_length=25, choices=Status.choices, default=Status.LOOKING_FOR_HOME)
    is_popular = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    target_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)  
    collected_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)  
    gender = models.CharField(max_length=10, choices=[('male', 'Самец'), ('female', 'Самка')], blank=True, null=True)
    is_vaccinated = models.BooleanField(default=False)   # Привит
    is_sterilized = models.BooleanField(default=False)   # Стерилизован / кастрирован
    character = models.CharField(max_length=255, blank=True, null=True)  # Например: "Спокойный, дружит с детьми и кошками"



    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.name} ({self.get_status_display()})'


class FosterApplication(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'На рассмотрении'
        APPROVED = 'approved', 'Одобрена'
        REJECTED = 'rejected', 'Отклонена'

    class AppType(models.TextChoices):
        FOSTER = 'foster', 'Временная передержка'
        ADOPTION = 'adoption', 'Забрать домой навсегда'

    application_type = models.CharField(max_length=20, choices=AppType.choices, default=AppType.ADOPTION)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='foster_applications')
    animal = models.ForeignKey(Animal, on_delete=models.CASCADE, related_name='foster_applications')
    phone = models.CharField(max_length=30)
    address = models.TextField()
    experience = models.TextField(blank=True, null=True)
    duration_days = models.PositiveSmallIntegerField(default=14)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    admin_comment = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'Заявка #{self.id} на {self.animal.name} от {self.user.username}'


class LostFound(models.Model):
    class Type(models.TextChoices):
        LOST = 'lost', 'Потеряно'
        FOUND = 'found', 'Найдено'

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lost_found_posts')
    post_type = models.CharField(max_length=10, choices=Type.choices)
    title = models.CharField(max_length=200)
    species = models.CharField(max_length=20, choices=Animal.Species.choices, default=Animal.Species.DOG)
    description = models.TextField()
    location = models.CharField(max_length=255)
    event_date = models.DateField()
    contact_phone = models.CharField(max_length=30)
    photo = models.ImageField(upload_to='lost_found/', blank=True, null=True)
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'[{self.get_post_type_display()}] {self.title}'


class SavedAnimal(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_animals")
    key = models.CharField(max_length=40)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="unique_saved_animal")]


class AnimalSupport(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="animal_support")
    animal = models.ForeignKey(Animal, on_delete=models.CASCADE)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)
