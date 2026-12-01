from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from animals.models import Animal
from clinic.models import Vaccination
from market.models import CartItem

EXAMPLES = {"bruno": "Бруно", "murka": "Мурка", "max": "Макс", "luna": "Луна", "jack": "Джек"}


@api_view(["GET", "PUT", "DELETE"])
@permission_classes([IsAuthenticated])
def bookmarks(request):
    saved = request.user.saved_animals
    if request.method == "GET":
        return Response(list(saved.values_list("key", flat=True)))
    key = str(request.data.get("key", ""))
    if request.method == "DELETE":
        saved.filter(key=key).delete()
    elif key in EXAMPLES or (key.isascii() and key.isdigit() and len(key) < 19 and Animal.objects.filter(pk=key).exists()):
        saved.get_or_create(key=key)
    else:
        return Response({"detail": "Анкета не найдена."}, status=404)
    return Response(status=204)


def item(title, detail, url):
    return {"title": title, "detail": detail, "url": url}


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def activity(request):
    user = request.user
    keys = list(user.saved_animals.order_by("-pk").values_list("key", flat=True))
    animals = Animal.objects.in_bulk([int(k) for k in keys if k.isdigit()])
    favorites = []
    for key in keys:
        if key in EXAMPLES:
            favorites.append(item(EXAMPLES[key], "Питомец из галереи", "/animals"))
        elif key.isdigit() and int(key) in animals:
            animal = animals[int(key)]
            favorites.append(item(animal.name, animal.get_status_display(), f"/animals?id={key}"))
    favorites.extend(item(f.product.title, "Товар", "/shop?tab=favorites") for f in user.favorites.select_related("product"))
    visible = Q(story__is_approved=True) | Q(story__author=user)
    return Response({
        "favorites": favorites,
        "stories": [item(s.title, "Опубликована" if s.is_approved else "Скрыта", "/stories?mine=1") for s in user.stories.all()],
        "applications": [item(a.animal.name, f"{a.get_application_type_display()} · {a.get_status_display()}", "/applications") for a in user.foster_applications.select_related("animal")],
        "announcements": [
            *[item(a.name, a.get_status_display(), f"/animals?id={a.pk}") for a in user.added_animals.all()],
            *[item(n.title, "Поиск завершён" if n.is_resolved else n.get_post_type_display(), "/lost-found") for n in user.lost_found_posts.all()],
        ],
        "clinic": [
            *[item(p.name, p.get_species_display(), "/clinic?tab=pets") for p in user.pets.order_by("-pk")],
            *[item(v.pet.name, f"{v.vaccine_name} · {v.date_given:%d.%m.%Y}", "/clinic?tab=pets") for v in Vaccination.objects.filter(pet__owner=user).select_related("pet")],
            *[item(f"{a.pet.name} · {a.doctor.user.username}", f"{timezone.localtime(a.appointment_date):%d.%m.%Y %H:%M} · {a.get_status_display()}", "/clinic?tab=visits") for a in user.appointments.select_related("pet","doctor__user")],
        ],
        "shop": [
            *[item(i.product.title, f"В корзине · {i.quantity} шт.", "/shop?tab=basket") for i in CartItem.objects.filter(cart__user=user).select_related("product")],
            *[item(f"Заказ №{o.pk}", f"{o.get_status_display()} · {o.total_price}", "/shop?tab=orders") for o in user.orders.order_by("-pk")],
        ],
        "responses": [
            *[item(s.title, "Понравившаяся история", "/stories") for s in user.liked_stories.filter(Q(is_approved=True) | Q(author=user))],
            *[item(c.story.title, c.text, "/stories") for c in user.story_comments.filter(visible).select_related("story").order_by("-pk")],
            *[item(r.product.title, f"{r.rating}/5 · {r.comment or 'Отзыв о товаре'}", "/shop") for r in user.review_user.select_related("product")],
            *[item(r.doctor.user.username, f"{r.rating}/5 · {r.comment or 'Отзыв о враче'}", "/clinic") for r in user.doctor_reviews.select_related("doctor__user")],
        ],
        "support": [item(s.animal.name, f"{s.created_at:%d.%m.%Y} · {s.amount}", f"/animals?id={s.animal_id}") for s in user.animal_support.select_related("animal").order_by("-pk")],
    })
