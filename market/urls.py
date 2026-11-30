from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (CategoryViewSet,ProductViewSet,CartDetailView,CartAddItemView,CartRemoveItemView,OrderViewSet,)

router = DefaultRouter()
router.register('categories', CategoryViewSet, basename='category')
router.register('products', ProductViewSet, basename='product')
router.register('orders', OrderViewSet, basename='order')

urlpatterns = [
    path('', include(router.urls)),
    path('cart/', CartDetailView.as_view(), name='cart-detail'),
    path('cart/add/', CartAddItemView.as_view(), name='cart-add'),
    path('cart/remove/<int:item_id>/', CartRemoveItemView.as_view(), name='cart-remove'),
]
