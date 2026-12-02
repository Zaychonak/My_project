from pathlib import Path

from django.conf import settings
from django.core.files import File

from market.models import Cart, CartItem, Category, Favorite, Order, OrderItem, Product, Review


CATEGORIES = ("Сухие корма", "Лакомства и витамины", "Игрушки и аксессуары", "Уход и гигиена")
PRODUCTS = [
    ("dog-kibble", "Сухой корм для собак с ягнёнком, 2 кг", 0, 148, "Хрустящие гранулы среднего размера для повседневного рациона взрослой собаки.", "Гранулы удобно отмерять, пакет хорошо закрывается."),
    ("cat-kibble", "Сухой корм для кошек с индейкой, 1 кг", 0, 86, "Небольшие гранулы с индейкой для взрослых кошек. Пакет с застёжкой сохраняет корм сухим.", "Нашей кошке подошёл размер гранул."),
    ("turkey-treats", "Вяленые ломтики индейки, 80 г", 1, 39, "Тонкие ломтики легко разделить на небольшие награды для занятий и прогулок.", "Беру с собой на прогулку, удобно делить на кусочки."),
    ("biscuits", "Печенье для собак «Косточки», 150 г", 1, 32, "Небольшие хрустящие косточки для поощрения после игры или прогулки.", "Косточки доехали целыми, пёс доволен."),
    ("rope", "Хлопковый канат с узлами", 2, 48, "Плетёная игрушка для совместной игры. Узлы по краям удобно держать в руке.", "Даже после нескольких игр плетение плотное."),
    ("mouse", "Мягкая мышка для кошки", 2, 26, "Лёгкая тканевая мышка с длинным хвостиком для домашней охоты.", "Кошка каждый вечер приносит её на диван."),
    ("brush", "Щётка для бережного вычёсывания", 3, 64, "Щётка с удобной ручкой для спокойного ежедневного ухода за шерстью.", "Удобно лежит в руке."),
    ("towel", "Полотенце для лап «После прогулки»", 3, 52, "Мягкое впитывающее полотенце для лап и живота. Быстро сохнет после стирки.", "Держим у двери, хорошо впитывает воду."),
]


def seed_market(editor, family):
    categories = []
    for name in CATEGORIES:
        category = Category.objects.filter(name=name).first()
        if category is None and name == CATEGORIES[0]:
            category = Category.objects.filter(name="Dry_dog_food").first()
            if category:
                category.name = name
                category.save(update_fields=["name"])
        categories.append(category or Category.objects.create(name=name))

    products = []
    for index, (slug, title, cat, price, description, review) in enumerate(PRODUCTS, 1):
        values = dict(title=title, category=categories[cat], price=price, description=description)
        legacy = Product.objects.filter(title=f"product{index}", description__in=["kalc;slkdcj", "asdkvjvm"]).first()
        if index <= 4 and legacy:
            for field, value in values.items():
                setattr(legacy, field, value)
            legacy.save(update_fields=list(values))
            product = legacy
        else:
            product = Product.objects.filter(title=title).first() or Product.objects.create(owner=editor, **values)
        if not product.image:
            source = Path(settings.BASE_DIR) / "accounts/static/island/shop" / f"{slug}.webp"
            with source.open("rb") as stream:
                product.image.save(source.name, File(stream))
        Review.objects.get_or_create(user=family, product=product, defaults={"rating": 4 if index in (2, 7) else 5, "comment": review})
        products.append(product)

    Favorite.objects.get_or_create(user=family, product=products[5])
    cart, _ = Cart.objects.get_or_create(user=family)
    CartItem.objects.get_or_create(cart=cart, product=products[2])
    order, _ = Order.objects.get_or_create(user=family, address="Душанбе, пункт выдачи демоприюта", defaults={
        "status": "delivered", "phone": "+992000000003", "total_price": products[0].price})
    OrderItem.objects.get_or_create(order=order, product=products[0], defaults={"price": products[0].price})
