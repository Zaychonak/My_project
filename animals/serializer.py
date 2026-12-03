from rest_framework import serializers
from .models import Shelter, Animal, FosterApplication, LostFound


class AnimalSerializer(serializers.ModelSerializer):
    shelter_name = serializers.CharField(source='shelter.name', read_only=True)
    added_by_username = serializers.CharField(source='added_by.username', read_only=True)
    species_display = serializers.CharField(source='get_species_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    gender_display = serializers.CharField(source='get_gender_display', read_only=True)
    funding_percent = serializers.SerializerMethodField()

    class Meta:
        model = Animal
        fields = (
            'id', 'shelter', 'shelter_name', 'added_by', 'added_by_username',
            'name', 'species', 'species_display', 'breed', 'age_months',
            'gender', 'gender_display', 'health_status', 'character',
            'is_vaccinated', 'is_sterilized', 'description', 'photo',
            'status', 'status_display', 'is_popular',
            'target_amount', 'collected_amount', 'funding_percent', 'created_at'
        )
        read_only_fields = ('id', 'added_by', 'collected_amount', 'created_at')

    def get_funding_percent(self, obj):
        if obj.target_amount and obj.target_amount > 0:
            percent = (obj.collected_amount / obj.target_amount) * 100
            return min(round(float(percent), 1), 100.0)
        return 0
    
    def validate_target_amount(self, value):
        if value < 0:
            raise serializers.ValidationError("Сумма сбора не может быть отрицательной.")
        return value



from .map_validation import CoordinatesMixin, district_label, public_photo, public_text


class ShelterSerializer(CoordinatesMixin, serializers.ModelSerializer):
    animals_count = serializers.SerializerMethodField()

    class Meta:
        model = Shelter
        fields = ('id', 'name', 'description', 'address', 'phone', 'email', 'photo', 'animals_count', 'created_at', 'latitude', 'longitude', 'district')
        read_only_fields = ('id', 'created_at')

    def get_animals_count(self, obj):
        return obj.animals.exclude(status=Animal.Status.ADOPTED).count()


class ShelterDetailSerializer(ShelterSerializer):
    animals = AnimalSerializer(many=True, read_only=True)

    class Meta(ShelterSerializer.Meta):
        fields = ShelterSerializer.Meta.fields + ('animals',)


class FosterApplicationSerializer(serializers.ModelSerializer):
    user_username = serializers.CharField(source='user.username', read_only=True)
    animal_name = serializers.CharField(source='animal.name', read_only=True)
    app_type_display = serializers.CharField(source='get_application_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = FosterApplication
        fields = (
            'id', 'application_type', 'app_type_display', 'user', 'user_username',
            'animal', 'animal_name', 'phone', 'address', 'experience',
            'duration_days', 'status', 'status_display', 'admin_comment', 'created_at'
        )
        read_only_fields = ('id', 'user', 'status', 'admin_comment', 'created_at')

    def validate_animal(self, animal):
        if animal.status == Animal.Status.ADOPTED:
            raise serializers.ValidationError("Это животное уже нашло дом.")
        return animal


class FosterApplicationAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = FosterApplication
        fields = ('id', 'status', 'admin_comment')
        read_only_fields = ('id',)

    def validate(self, attrs):
        user = self.context['request'].user
        animal = attrs.get('animal')
        app_type = attrs.get('application_type', FosterApplication.AppType.ADOPTION)
        duration = attrs.get('duration_days')

        if FosterApplication.objects.filter(user=user, animal=animal, status=FosterApplication.Status.PENDING).exists():
            raise serializers.ValidationError("Вы уже подали заявку на этого питомца, она на рассмотрении.")

        if app_type == FosterApplication.AppType.FOSTER and (not duration or duration < 1):
            raise serializers.ValidationError({"duration_days": "Для временной передержки укажите срок (минимум 1 день)."})

        return attrs



class LostFoundSerializer(CoordinatesMixin, serializers.ModelSerializer):
    def validate_photo(self, value):
        return public_photo(value) if value else value

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data.update(latitude=instance.public_latitude, longitude=instance.public_longitude,
                    location=district_label(instance), district=district_label(instance),
                    title=public_text(instance.title), description=public_text(instance.description))
        return data

    author_username = serializers.CharField(source='author.username', read_only=True)
    post_type_display = serializers.CharField(source='get_post_type_display', read_only=True)
    species_display = serializers.CharField(source='get_species_display', read_only=True)

    class Meta:
        model = LostFound
        fields = (
            'id', 'author', 'author_username', 'post_type', 'post_type_display',
            'title', 'species', 'species_display', 'description',
            'location', 'event_date', 'contact_phone', 'photo',
            'is_resolved', 'created_at', 'latitude', 'longitude', 'district', 'approx_radius_m'
        )
        read_only_fields = ('id', 'author', 'created_at')

    def validate_event_date(self, value):
        from django.utils import timezone
        if value > timezone.localdate():
            raise serializers.ValidationError("Дата пропажи или находки не может быть в будущем.")
        return value

