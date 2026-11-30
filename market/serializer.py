from rest_framework import serializers
from .models import Category, Product, Cart, CartItem, Order, OrderItem


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('id', 'name', 'description')


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    owner_username = serializers.CharField(source='owner.username', read_only=True)

    class Meta:
        model = Product
        fields = (
            'id', 'title', 'price', 'description',
            'image', 'created_at', 'category', 'category_name',
            'is_active', 'owner', 'owner_username'
        )
        read_only_fields = ('id', 'created_at', 'owner')

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Цена товара должна быть больше 0.")
        return value



class CartItemSerializer(serializers.ModelSerializer):
    product_title = serializers.CharField(source='product.title', read_only=True)
    product_price = serializers.DecimalField(source='product.price', max_digits=12, decimal_places=2, read_only=True)
    subtotal = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = ('id', 'product', 'product_title', 'product_price', 'quantity', 'subtotal')

    def get_subtotal(self, obj):
        return obj.product.price * obj.quantity

    def validate_quantity(self, value):
        if value < 1:
            raise serializers.ValidationError("Количество товара должно быть не меньше 1.")
        return value


class CartSerializer(serializers.ModelSerializer):
    items = CartItemSerializer(many=True, read_only=True)
    total_cart_price = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = ('id', 'user', 'items', 'total_cart_price', 'updated_at')
        read_only_fields = ('id', 'user', 'updated_at')

    def get_total_cart_price(self, obj):
        return sum(item.product.price * item.quantity for item in obj.items.all())



class OrderItemReadSerializer(serializers.ModelSerializer):
    product_title = serializers.CharField(source='product.title', read_only=True)

    class Meta:
        model = OrderItem
        fields = ('id', 'product', 'product_title', 'quantity', 'price')


class OrderSerializer(serializers.ModelSerializer):
    order_items = OrderItemReadSerializer(source='items', many=True, read_only=True)
    user_username = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = Order
        fields = ['id', 'user', 'user_username', 'status', 'phone','address', 'total_price', 'created_at', 'order_items']
        read_only_fields = ['id', 'user', 'status', 'total_price', 'created_at']

    def create(self, validated_data):
        user = self.context['request'].user
        cart = Cart.objects.filter(user=user).first()

        if not cart or not cart.items.exists():
            raise serializers.ValidationError("Ваша корзина пуста.")

        cart_items = list(cart.items.select_related('product'))

        for item in cart_items:
            if not item.product.is_active:
                raise serializers.ValidationError(f"Товар «{item.product.title}» больше недоступен.")

        order = Order.objects.create(user=user, **validated_data)
        total_price = 0

        for item in cart_items:
            product = item.product
            OrderItem.objects.create(
                order=order,
                product=product,
                quantity=item.quantity,
                price=product.price,
            )
            total_price += product.price * item.quantity

        order.total_price = total_price
        order.save(update_fields=['total_price'])

        cart.items.all().delete()

        return order
