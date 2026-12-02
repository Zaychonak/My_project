from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from animals.models import Animal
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


def item(title, detail, url, **metadata):
    return {"title": title, "detail": detail, "url": url, **metadata}


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def activity(request):
    user = request.user
    keys = list(user.saved_animals.order_by("-pk").values_list("key", flat=True))
    animals = Animal.objects.in_bulk([int(k) for k in keys if k.isdigit()])
    favorites = []
    for key in keys:
        if key in EXAMPLES:
            favorites.append(item(EXAMPLES[key], "Питомец из галереи", "/animals", image=f"/static/island/{key}.webp", action="Посмотреть питомца"))
        elif key.isdigit() and int(key) in animals:
            animal = animals[int(key)]
            favorites.append(item(animal.name, animal.get_status_display(), f"/animals?id={key}", image=animal.photo.url if animal.photo else None, action="Открыть анкету"))
    favorites.extend(item(f.product.title, "Товар", "/shop?tab=favorites", image=f.product.image.url if f.product.image else None, price=str(f.product.price), product=f.product_id, action="К избранным товарам") for f in user.favorites.select_related("product"))
    visible = Q(story__is_approved=True) | Q(story__author=user)
    orders = list(user.orders.prefetch_related("items__product").order_by("-pk"))
    visits = list(user.appointments.select_related("pet", "doctor__user"))
    applications = list(user.foster_applications.select_related("animal"))
    order_cards = []
    for order in orders:
        lines = list(order.items.all())
        photo = next((line.product.image.url for line in lines if line.product.image), None)
        order_cards.append(item(f"Заказ №{order.pk}", order.get_status_display(), "/shop?tab=orders",
                                image=photo, price=str(order.total_price), action="К заказам",
                                notes=[f"{line.product.title} · {line.quantity} шт. × {line.price} сом." for line in lines]))
    return Response({
        "stats": {"orders": len(orders), "visits": len(visits),
                  "foster": sum(a.application_type == "foster" for a in applications), "favorites": len(favorites)},
        "favorites": favorites,
        "stories": [item(s.title, "Опубликована" if s.is_approved else "Скрыта", "/stories?mine=1") for s in user.stories.all()],
        "applications": [item(a.animal.name, f"{a.get_application_type_display()} · {a.get_status_display()}", "/applications") for a in applications],
        "announcements": [
            *[item(a.name, a.get_status_display(), f"/animals?id={a.pk}") for a in user.added_animals.all()],
            *[item(n.title, "Поиск завершён" if n.is_resolved else n.get_post_type_display(), "/lost-found", notice_id=n.pk) for n in user.lost_found_posts.all()],
        ],
        "clinic": [
            *[item(p.name, " · ".join(filter(None, [p.get_species_display(), p.breed, p.get_gender_display() if p.gender else None,
                                       f"{p.age_months} мес.", f"{p.weight_kg} кг" if p.weight_kg is not None else None])),
                   f"/clinic?tab=doctors&pet={p.pk}", pet_id=p.pk,
                   image=f"/pets/{p.pk}/portrait/" if p.photo else None, action="Записаться к врачу",
                   notes=[f"Прививка · {v.vaccine_name} · {v.date_given:%d.%m.%Y}" for v in p.vaccinations.all()] or ["Прививки пока не указаны"])
              for p in user.pets.prefetch_related("vaccinations").order_by("-pk")],
            *[item(f"{a.pet.name} · {a.doctor.user.username}", f"{timezone.localtime(a.appointment_date):%d.%m.%Y %H:%M} · {a.get_status_display()}", "/clinic?tab=visits") for a in visits],
        ],
        "shop": [
            *[item(i.product.title, f"В корзине · {i.quantity} шт.", "/shop?tab=basket", image=i.product.image.url if i.product.image else None, price=str(i.product.price), action="Открыть корзину") for i in CartItem.objects.filter(cart__user=user).select_related("product")],
            *order_cards,
        ],
        "responses": [
            *[item(s.title, "Понравившаяся история", "/stories") for s in user.liked_stories.filter(Q(is_approved=True) | Q(author=user))],
            *[item(c.story.title, c.text, "/stories") for c in user.story_comments.filter(visible).select_related("story").order_by("-pk")],
            *[item(r.product.title, f"{r.rating}/5 · {r.comment or 'Отзыв о товаре'}", "/shop") for r in user.review_user.select_related("product")],
            *[item(r.doctor.user.username, f"{r.rating}/5 · {r.comment or 'Отзыв о враче'}", "/clinic") for r in user.doctor_reviews.select_related("doctor__user")],
        ],
        "support": [item(s.animal.name, f"{s.created_at:%d.%m.%Y} · {s.amount}", f"/animals?id={s.animal_id}") for s in user.animal_support.select_related("animal").order_by("-pk")],
    })
