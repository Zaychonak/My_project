import re

from django.db import transaction
from django.db.models import F
from .models import AnimalSupport
from decimal import Decimal, InvalidOperation
from rest_framework import viewsets, permissions, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from drf_yasg.utils import swagger_auto_schema
from drf_yasg import openapi

from .models import Shelter, Animal, FosterApplication, LostFound
from .serializer import (ShelterSerializer, ShelterDetailSerializer, AnimalSerializer,FosterApplicationSerializer, 
                         FosterApplicationAdminSerializer, LostFoundSerializer)
from .permission import IsAdminOrReadOnly, IsAuthorOrAdminOrReadOnly
from .tasks import send_foster_status_email_task


class ShelterSearchFilter(filters.SearchFilter):
    # SQLite's LIKE ignores case only for ASCII; Django's iregex handles Cyrillic.
    def get_search_terms(self, request):
        return [re.escape(term) for term in super().get_search_terms(request)]


class ShelterViewSet(viewsets.ModelViewSet):
    queryset = Shelter.objects.all().order_by('-created_at')
    permission_classes = [IsAdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [ShelterSearchFilter]
    search_fields = ['$name', '$address', '$description']

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return ShelterDetailSerializer
        return ShelterSerializer


class AnimalViewSet(viewsets.ModelViewSet):
    serializer_class = AnimalSerializer
    permission_classes = [IsAuthorOrAdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'breed', 'description', 'character']
    ordering_fields = ['created_at', 'age_months']

    def get_queryset(self):
        queryset = Animal.objects.all()
        species = self.request.query_params.get('species')
        status_param = self.request.query_params.get('status')
        shelter_id = self.request.query_params.get('shelter')
        is_popular = self.request.query_params.get('is_popular')

        if species:
            queryset = queryset.filter(species=species)
        if status_param:
            queryset = queryset.filter(status=status_param)
        if shelter_id:
            queryset = queryset.filter(shelter_id=shelter_id)
        if is_popular in ('true', '1', 'True'):
            queryset = queryset.filter(is_popular=True)

        return queryset

    def perform_create(self, serializer):
        serializer.save(added_by=self.request.user)

    @swagger_auto_schema(
        method='post',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['amount'],
            properties={'amount': openapi.Schema(type=openapi.TYPE_NUMBER, description='Сумма помощи')},
        )
    )
    @action(detail=True, methods=['post'], permission_classes=[permissions.AllowAny])
    def donate(self, request, pk=None):
        animal = self.get_object()
        try:
            amount = Decimal(str(request.data.get('amount', 0)))
        except (InvalidOperation, TypeError):
            return Response({'error': 'Укажите корректную сумму.'}, status=status.HTTP_400_BAD_REQUEST)

        if not amount.is_finite() or amount <= 0 or amount > Decimal("99999999.99") or amount != amount.quantize(Decimal(".01")):
            return Response({'error': 'Сумма должна быть больше 0.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            Animal.objects.filter(pk=animal.pk).update(collected_amount=F("collected_amount") + amount)
            if request.user.is_authenticated:
                AnimalSupport.objects.create(user=request.user, animal=animal, amount=amount)
        animal.refresh_from_db()
        return Response(AnimalSerializer(animal).data, status=status.HTTP_200_OK)

    
    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
    def my(self, request):
        animals = Animal.objects.filter(added_by=request.user)
        return Response(AnimalSerializer(animals, many=True).data)


class FosterApplicationViewSet(viewsets.ModelViewSet):
    serializer_class = FosterApplicationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False) or not self.request.user.is_authenticated:
            return FosterApplication.objects.none()
        user = self.request.user
        if user.is_superuser or getattr(user, 'role', None) == 'admin':
            return FosterApplication.objects.all()
        return FosterApplication.objects.filter(user=user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @swagger_auto_schema(method='patch', request_body=FosterApplicationAdminSerializer)
    @action(detail=True, methods=['patch'], url_path='review')
    def review_application(self, request, pk=None):
        user = request.user
        if not (user.is_superuser or getattr(user, 'role', None) == 'admin'):
            return Response({'error': 'Только администратор может рассматривать заявки.'}, status=status.HTTP_403_FORBIDDEN)

        application = self.get_object()
        serializer = FosterApplicationAdminSerializer(application, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        if application.status == FosterApplication.Status.APPROVED:
            animal = application.animal
            animal.status = (
                Animal.Status.ADOPTED
                if application.application_type == FosterApplication.AppType.ADOPTION
                else Animal.Status.ON_FOSTER
            )
            animal.save(update_fields=['status'])

        send_foster_status_email_task.delay(
            application.user.email,
            application.user.username,
            application.animal.name,
            application.get_application_type_display(),
            application.get_status_display(),
            application.admin_comment or '',
        )
        return Response(FosterApplicationSerializer(application).data, status=status.HTTP_200_OK)
    
    def perform_update(self, serializer):
        if serializer.instance.status != FosterApplication.Status.PENDING:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Нельзя редактировать заявку, которая уже рассмотрена администратором.")
        serializer.save()


class NoticeSearch(filters.SearchFilter):
    def filter_queryset(self, request, queryset, view):
        from .map_validation import public_text, district_label
        terms = [t.casefold() for t in self.get_search_terms(request)]
        if not terms:
            return queryset
        ids = []
        for n in queryset.only('title','description','location','district'):
            visible = ' '.join((public_text(n.title), public_text(n.description), district_label(n))).casefold()
            if all(t in visible for t in terms):
                ids.append(n.pk)
        return queryset.filter(pk__in=ids)


class LostFoundViewSet(viewsets.ModelViewSet):
    serializer_class = LostFoundSerializer
    permission_classes = [IsAuthorOrAdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [NoticeSearch]
    search_fields = ['district', 'title', 'description']

    def get_queryset(self):
        queryset = LostFound.objects.all()
        post_type = self.request.query_params.get('post_type')
        species = self.request.query_params.get('species')
        is_resolved = self.request.query_params.get('is_resolved')

        if post_type:
            queryset = queryset.filter(post_type=post_type)
        if species:
            queryset = queryset.filter(species=species)
        if is_resolved in ('false', '0', 'False'):
            queryset = queryset.filter(is_resolved=False)
        elif is_resolved in ('true', '1', 'True'):
            queryset = queryset.filter(is_resolved=True)

        return queryset

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
    def my(self, request):
        posts = LostFound.objects.filter(author=request.user)
        return Response(LostFoundSerializer(posts, many=True).data)

    @action(detail=True, methods=['patch'])
    def resolve(self, request, pk=None):
        post = self.get_object()
        post.is_resolved = True
        post.save(update_fields=['is_resolved'])
        return Response(LostFoundSerializer(post).data, status=status.HTTP_200_OK)
