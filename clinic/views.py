from rest_framework import viewsets, permissions, status, filters
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_yasg.utils import swagger_auto_schema

from .models import Pet, DoctorProfile, Appointment, DoctorReview, DoctorSchedule
from .serializer import (PetSerializer, VaccinationSerializer, DoctorProfileSerializer, DoctorProfileDetailSerializer,
    DoctorScheduleSerializer, DoctorReviewSerializer, AppointmentSerializer, AppointmentDoctorUpdateSerializer)
from .permissions import IsDoctorOrAdminOrReadOnly
from .task import send_appointment_created_email_task, send_appointment_status_email_task


class PetViewSet(viewsets.ModelViewSet):
    serializer_class = PetSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False) or not self.request.user.is_authenticated:
            return Pet.objects.none()

        user = self.request.user
        if user.is_superuser or getattr(user, 'role', None) == 'admin':
            return Pet.objects.all().order_by('-created_at')
        if getattr(user, 'role', None) == 'doctor':
            return Pet.objects.filter(Q(owner=user) | Q(appointments__doctor__user=user)).distinct().order_by('-created_at')
        return Pet.objects.filter(owner=user).order_by('-created_at')

    @action(detail=True, methods=['get'])
    def portrait(self, request, pk=None):
        from django.http import FileResponse, Http404
        from PIL import Image

        pet = self.get_object()
        if not pet.photo:
            raise Http404
        photo = pet.photo.open("rb")
        mime = Image.open(photo).get_format_mimetype()
        photo.seek(0)
        response = FileResponse(photo, content_type=mime)
        response["Cache-Control"] = "private, no-store"
        return response

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @swagger_auto_schema(method='post', request_body=VaccinationSerializer)
    @action(detail=True, methods=['post'])
    def vaccinations(self, request, pk=None):
        pet = self.get_object()
        serializer = VaccinationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(pet=pet)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class DoctorProfileViewSet(viewsets.ModelViewSet):
    permission_classes = [IsDoctorOrAdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['specialization', 'bio', 'user__username']
    ordering_fields = ['consultation_price', 'experience_years']

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return DoctorProfileDetailSerializer
        return DoctorProfileSerializer

    def get_queryset(self):
        queryset = DoctorProfile.objects.all()
        home_visit = self.request.query_params.get('home_visit')
        if home_visit in ('true', '1', 'True'):
            queryset = queryset.filter(home_visit=True)
        return queryset

    def perform_create(self, serializer):
        if DoctorProfile.objects.filter(user=self.request.user).exists():
            raise ValidationError("У вас уже создана анкета врача.")
        serializer.save(user=self.request.user)

    @action(detail=False, methods=['get', 'patch'], permission_classes=[permissions.IsAuthenticated])
    def me(self, request):
        profile = get_object_or_404(DoctorProfile, user=request.user)
        if request.method == 'GET':
            return Response(DoctorProfileDetailSerializer(profile).data)
        serializer = DoctorProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @swagger_auto_schema(method='post', request_body=DoctorScheduleSerializer)
    @action(detail=True, methods=['post'], permission_classes=[IsDoctorOrAdminOrReadOnly])
    def schedule(self, request, pk=None):
        doctor = self.get_object()
        serializer = DoctorScheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        DoctorSchedule.objects.update_or_create(
            doctor=doctor,
            day_of_week=serializer.validated_data['day_of_week'],
            defaults={'start_time': serializer.validated_data['start_time'], 'end_time': serializer.validated_data['end_time']},
        )
        return Response(DoctorProfileDetailSerializer(doctor).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['delete'], url_path=r'schedule/(?P<day_of_week>[0-6])', permission_classes=[IsDoctorOrAdminOrReadOnly])
    def remove_schedule(self, request, pk=None, day_of_week=None):
        doctor = self.get_object()
        deleted, _ = DoctorSchedule.objects.filter(doctor=doctor, day_of_week=day_of_week).delete()
        if not deleted:
            return Response({'error': 'В этот день расписание не было задано.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(DoctorProfileDetailSerializer(doctor).data, status=status.HTTP_200_OK)

    @swagger_auto_schema(method='post', request_body=DoctorReviewSerializer)
    @action(detail=True, methods=['get', 'post'], permission_classes=[permissions.IsAuthenticatedOrReadOnly])
    def reviews(self, request, pk=None):
        doctor = self.get_object()
        if request.method == 'GET':
            return Response(DoctorReviewSerializer(doctor.reviews.all(), many=True).data)

        has_completed_visit = Appointment.objects.filter(
            doctor=doctor, patient=request.user, status=Appointment.Status.COMPLETED
        ).exists()
        if not has_completed_visit:
            return Response({'error': 'Оставить отзыв можно только после завершённого приёма у этого врача.'}, status=status.HTTP_403_FORBIDDEN)

        if DoctorReview.objects.filter(doctor=doctor, user=request.user).exists():
            return Response({'error': 'Вы уже оставили отзыв этому врачу.'}, status=status.HTTP_400_BAD_REQUEST)

        serializer = DoctorReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(doctor=doctor, user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AppointmentViewSet(viewsets.ModelViewSet):
    serializer_class = AppointmentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False) or not self.request.user.is_authenticated:
            return Appointment.objects.none()

        user = self.request.user
        if user.is_superuser or getattr(user, 'role', None) == 'admin':
            return Appointment.objects.all()
        if getattr(user, 'role', None) == 'doctor':
            return Appointment.objects.filter(doctor__user=user)
        return Appointment.objects.filter(patient=user)

    def perform_create(self, serializer):
        appointment = serializer.save(patient=self.request.user)
        send_appointment_created_email_task.delay(
            appointment.patient.email, appointment.patient.username,
            appointment.doctor.user.email, appointment.doctor.user.username,
            appointment.pet.name, appointment.appointment_date.strftime('%d.%m.%Y %H:%M'),
        )

    @action(detail=True, methods=['patch'])
    def cancel(self, request, pk=None):
        appointment = self.get_object()
        if appointment.patient != request.user:
            return Response({'error': 'Вы можете отменить только свою запись.'}, status=status.HTTP_403_FORBIDDEN)
        if appointment.status == Appointment.Status.COMPLETED:
            return Response({'error': 'Нельзя отменить уже завершённый приём.'}, status=status.HTTP_400_BAD_REQUEST)

        appointment.status = Appointment.Status.CANCELLED
        appointment.save(update_fields=['status'])
        return Response(AppointmentSerializer(appointment).data, status=status.HTTP_200_OK)

    @swagger_auto_schema(method='patch', request_body=AppointmentDoctorUpdateSerializer)
    @action(detail=True, methods=['patch'], url_path='doctor-update')
    def doctor_update(self, request, pk=None):
        appointment = self.get_object()
        user = request.user
        is_assigned_doctor = appointment.doctor.user == user
        is_admin = user.is_superuser or getattr(user, 'role', None) == 'admin'

        if not (is_assigned_doctor or is_admin):
            return Response({'error': 'Только назначенный врач или админ может обновлять статус приёма.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = AppointmentDoctorUpdateSerializer(appointment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        send_appointment_status_email_task.delay(
            appointment.patient.email, appointment.patient.username,
            appointment.pet.name, appointment.doctor.user.username,
            appointment.get_status_display(),
        )
        return Response(AppointmentSerializer(appointment).data, status=status.HTTP_200_OK)
