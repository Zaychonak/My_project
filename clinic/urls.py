from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import PetViewSet, DoctorProfileViewSet, AppointmentViewSet

router = DefaultRouter()
router.register('pets', PetViewSet, basename='pet')
router.register('doctors', DoctorProfileViewSet, basename='doctor')
router.register('appointments', AppointmentViewSet, basename='appointment')

urlpatterns = [
    path('', include(router.urls)),
]
