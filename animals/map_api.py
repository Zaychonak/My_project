import math
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from clinic.models import DoctorProfile
from .geography import DISTRICTS, nearby
from .map_validation import district_label, public_text
from .models import HelpPoint, LostFound, MapSubscription, Shelter, Sighting
from .tasks import notify_sighting

TYPES = {'lost','found','shelter','clinic','shop','help_point'}


class PointInput(serializers.Serializer):
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)

    def validate(self, data):
        if any(not math.isfinite(data[k]) for k in ('latitude','longitude')):
            raise serializers.ValidationError("Некорректные координаты.")
        return data


class RadiusInput(PointInput):
    radius_km = serializers.ChoiceField(choices=[1, 3, 5, 10])


class SearchInput(PointInput):
    radius_km = serializers.FloatField(min_value=0.001, max_value=100)

    def validate_radius_km(self, value):
        if not math.isfinite(value):
            raise serializers.ValidationError("Некорректный радиус.")
        return value


class SightingInput(PointInput):
    notice = serializers.PrimaryKeyRelatedField(queryset=LostFound.objects.filter(is_resolved=False))
    comment = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    photo = serializers.ImageField(required=False)

    def validate_photo(self, value):
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Фото должно быть меньше 5 МБ.")
        return value
    seen_at = serializers.DateTimeField(default=timezone.now)

    def validate_seen_at(self, value):
        if value > timezone.now():
            raise serializers.ValidationError("Время наблюдения не может быть в будущем.")
        return value


@api_view(['GET'])
@permission_classes([AllowAny])
def markers(request):
    q = request.query_params
    types = set(filter(None,q['types'].split(','))) if 'types' in q else TYPES
    if types - TYPES or q.get('district') and q['district'] not in DISTRICTS:
        raise serializers.ValidationError("Неизвестный слой или район.")
    center = None
    if any(k in q for k in ('lat','lng','radius_km')):
        s = SearchInput(data={'latitude':q.get('lat'),'longitude':q.get('lng'),'radius_km':q.get('radius_km')})
        s.is_valid(raise_exception=True)
        v = s.validated_data
        center = (v['latitude'],v['longitude'],v['radius_km'])
    result = []

    def selected(rows, private=False):
        if q.get('district'):
            rows = rows.filter(district=q['district'])
        return nearby(rows, center, private)

    def add(obj, kind, title, address, phone, url, **extra):
        private = isinstance(obj, LostFound)
        pic = getattr(obj,'photo',None)
        result.append(dict(id=obj.pk,type=kind,title=title,address=address,phone=phone,url=url,
                           district=obj.district,latitude=obj.public_latitude if private else obj.latitude,
                           longitude=obj.public_longitude if private else obj.longitude,
                           photo=pic.url if pic else None, **extra))

    if types & {'lost','found'}:
        for n in selected(LostFound.objects.filter(is_resolved=False,post_type__in=types), True):
            add(n,n.post_type,public_text(n.title),district_label(n),n.contact_phone,f'/lost-found#notice-{n.pk}',approx_radius_m=n.approx_radius_m)
    if 'shelter' in types:
        for s in selected(Shelter.objects.all()):
            add(s,'shelter',s.name,s.address,s.phone,f'/shelters#shelter-{s.pk}')
    if 'clinic' in types:
        for d in selected(DoctorProfile.objects.select_related('user').filter(is_available=True)):
            add(d,'clinic',d.user.username,d.clinic_address,d.phone,f'/clinic#doctor-{d.pk}')
    if types & {'shop','help_point'}:
        for h in selected(HelpPoint.objects.filter(kind__in=types)):
            add(h,h.kind,h.name,h.address,h.phone,f'/map?point={h.kind}-{h.pk}',hours=h.hours)
    return Response(result)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def sightings(request):
    form = SightingInput(data=request.data)
    form.is_valid(raise_exception=True)
    with transaction.atomic():
        sighting = Sighting.objects.create(user=request.user, **form.validated_data)
        transaction.on_commit(lambda: notify_sighting.delay(sighting.pk), robust=True)
    return Response({'id':sighting.pk}, status=201)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def subscriptions(request):
    form = RadiusInput(data=request.data)
    form.is_valid(raise_exception=True)
    obj, created = MapSubscription.objects.get_or_create(user=request.user, **form.validated_data)
    return Response({'id':obj.pk}, status=201 if created else 200)
