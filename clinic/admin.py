from django.contrib import admin
from .models import Pet, DoctorProfile, Appointment, DoctorReview, DoctorSchedule, Vaccination


@admin.register(Pet)
class PetAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'species', 'owner', 'age_months', 'weight_kg')
    list_filter = ('species', 'gender')
    search_fields = ('name', 'owner__username')


@admin.register(DoctorProfile)
class DoctorProfileAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'specialization', 'experience_years', 'consultation_price', 'is_available', 'home_visit')
    list_filter = ('is_available', 'home_visit')
    search_fields = ('user__username', 'specialization')


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ('id', 'pet', 'patient', 'doctor', 'appointment_date', 'status')
    list_filter = ('status', 'appointment_date')


admin.site.register(DoctorReview)
admin.site.register(DoctorSchedule)
admin.site.register(Vaccination)
