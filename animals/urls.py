from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ShelterViewSet, AnimalViewSet, FosterApplicationViewSet, LostFoundViewSet

router = DefaultRouter()
router.register('shelters', ShelterViewSet, basename='shelter')
router.register('animals', AnimalViewSet, basename='animal')
router.register('applications', FosterApplicationViewSet, basename='foster-application')
router.register('lost-found', LostFoundViewSet, basename='lost-found')

urlpatterns = [
    path('', include(router.urls)),
]
