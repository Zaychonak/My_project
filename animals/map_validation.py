import re
import math
from io import BytesIO
from uuid import uuid4

from PIL import Image, ImageOps
from django.core.files.base import ContentFile
from rest_framework import serializers
from .geography import DISTRICTS


def district_label(notice):
    if notice.district in DISTRICTS:
        return notice.district
    if notice.location in ("Парк", "Сквер", "Рынок"):
        return notice.location
    return next((d for d in DISTRICTS if d.casefold() in notice.location.casefold()), "Душанбе")


def public_text(text):
    # Do not echo numeric coordinates or house/apartment identifiers in free text.
    return re.sub(r'\b\d+[\w.,/–-]*', '…', text)


class CoordinatesMixin:
    def validate(self, attrs):
        attrs = super().validate(attrs)
        if ("latitude" in attrs) != ("longitude" in attrs):
            raise serializers.ValidationError("Укажите обе координаты.")
        if "latitude" in attrs:
            lat, lng = attrs["latitude"], attrs["longitude"]
            if (lat is None) != (lng is None) or any(v is not None and not math.isfinite(v) for v in (lat,lng)):
                raise serializers.ValidationError("Некорректные координаты.")
        return attrs


def public_photo(upload):
    # Strip GPS/EXIF and the original filename before making an upload public.
    image = ImageOps.exif_transpose(Image.open(upload)).convert("RGB")
    image.thumbnail((1920, 1920))
    out = BytesIO()
    image.save(out, format="JPEG", quality=88)
    return ContentFile(out.getvalue(), name=f"{uuid4().hex}.jpg")
