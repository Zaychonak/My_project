from django.db.models import Avg
from rest_framework import serializers
from .models import Pet, DoctorProfile, Appointment, DoctorReview, DoctorSchedule, Vaccination
from django.utils import timezone


class VaccinationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vaccination
        fields = ('id', 'pet', 'vaccine_name', 'date_given', 'next_due_date', 'notes')
        read_only_fields = ('id', 'pet')

    def validate(self, attrs):
        date_given = attrs.get('date_given')
        next_due = attrs.get('next_due_date')
        if next_due and date_given and next_due <= date_given:
            raise serializers.ValidationError({"next_due_date": "Дата следующей прививки должна быть позже даты текущей."})
        return attrs



class PetSerializer(serializers.ModelSerializer):
    species_display = serializers.CharField(source='get_species_display', read_only=True)
    gender_display = serializers.CharField(source='get_gender_display', read_only=True)
    vaccinations = VaccinationSerializer(many=True, read_only=True)

    class Meta:
        model = Pet
        fields = ('id', 'owner', 'name', 'species', 'species_display','breed', 'age_months', 'weight_kg',
                'gender', 'gender_display','photo', 'created_at', 'vaccinations')
        read_only_fields = ('id', 'owner', 'created_at')


class DoctorScheduleSerializer(serializers.ModelSerializer):
    day_name = serializers.CharField(source='get_day_of_week_display', read_only=True)
    class Meta:
        model = DoctorSchedule
        fields = ('id', 'doctor', 'day_of_week', 'day_name', 'start_time', 'end_time')
        read_only_fields = ('id', 'doctor')

    def validate(self, attrs):
        if attrs['start_time'] >= attrs['end_time']:
            raise serializers.ValidationError("Время начала приёма должно быть раньше времени окончания.")
        return attrs


class DoctorReviewSerializer(serializers.ModelSerializer):
    user_username = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = DoctorReview
        fields = ('id', 'doctor', 'user', 'user_username', 'rating', 'comment', 'created_at')
        read_only_fields = ('id', 'doctor', 'user', 'created_at')


from animals.map_validation import CoordinatesMixin


class DoctorProfileSerializer(CoordinatesMixin, serializers.ModelSerializer):
    doctor_username = serializers.CharField(source='user.username', read_only=True)
    doctor_email = serializers.EmailField(source='user.email', read_only=True)
    schedules = DoctorScheduleSerializer(many=True, read_only=True)
    average_rating = serializers.SerializerMethodField()
    reviews_count = serializers.SerializerMethodField()

    class Meta:
        model = DoctorProfile
        fields = ('id', 'user', 'doctor_username', 'doctor_email','specialization', 'experience_years', 'consultation_price',
            'bio', 'photo', 'is_available', 'clinic_address', 'home_visit','schedules', 'average_rating', 'reviews_count', 'latitude', 'longitude', 'district', 'phone')
        read_only_fields = ('id', 'user')

    def get_average_rating(self, obj):
        avg = obj.reviews.aggregate(avg_rating=Avg('rating'))['avg_rating']
        return round(avg, 1) if avg is not None else 0

    def get_reviews_count(self, obj):
        return obj.reviews.count()

    def validate_consultation_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Стоимость консультации должна быть больше 0.")
        return value



class AppointmentSerializer(serializers.ModelSerializer):
    patient_username = serializers.CharField(source='patient.username', read_only=True)
    pet_name = serializers.CharField(source='pet.name', read_only=True)
    doctor_name = serializers.CharField(source='doctor.user.username', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Appointment
        fields = ('id', 'patient', 'patient_username', 'pet', 'pet_name','doctor', 'doctor_name', 
                'appointment_date','complaint', 'doctor_notes', 'status', 'status_display', 'created_at')
        read_only_fields = ('id', 'patient', 'doctor_notes', 'status', 'created_at')

    def validate_pet(self, pet):
        user = self.context['request'].user
        if pet.owner != user:
            raise serializers.ValidationError("Вы можете записать на приём только своего питомца.")
        return pet
    
    def validate(self, attrs):
        appointment_date = attrs.get('appointment_date')
        doctor = attrs.get('doctor')

        if appointment_date and appointment_date <= timezone.now():
            raise serializers.ValidationError({"appointment_date": "Нельзя записаться на приём в прошлом."})

        if doctor and not doctor.is_available:
            raise serializers.ValidationError({"doctor": "Этот врач сейчас временно не ведёт приём."})

        if doctor and appointment_date:
            local_dt = timezone.localtime(appointment_date)
            schedule = doctor.schedules.filter(day_of_week=local_dt.weekday()).first()
            if not schedule:
                raise serializers.ValidationError({"appointment_date": "Врач не принимает в этот день недели."})
            if not (schedule.start_time <= local_dt.time() <= schedule.end_time):
                raise serializers.ValidationError({
                    "appointment_date": f"В этот день врач принимает только с {schedule.start_time} до {schedule.end_time}."
                })
        if doctor and appointment_date:
            from datetime import timedelta
            window_start = appointment_date - timedelta(minutes=29)
            window_end = appointment_date + timedelta(minutes=29)
            is_busy = Appointment.objects.filter(
                doctor=doctor,
                appointment_date__range=(window_start, window_end),
                status__in=[Appointment.Status.PENDING, Appointment.Status.CONFIRMED],
            ).exists()
            if is_busy:
                raise serializers.ValidationError({
                    "appointment_date": "Это время у врача уже занято другим пациентом. Выберите другое время."
                })


        return attrs



class AppointmentDoctorUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Appointment
        fields = ('id', 'status', 'doctor_notes')
        read_only_fields = ('id',)

class DoctorProfileDetailSerializer(DoctorProfileSerializer):
    reviews = DoctorReviewSerializer(many=True, read_only=True)

    class Meta(DoctorProfileSerializer.Meta):
        fields = DoctorProfileSerializer.Meta.fields + ('reviews',)
