from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (CategoryViewSet,ProductViewSet,FavoriteListView,CartDetailView,CartAddItemView,CartUpdateItemView,CartRemoveItemView,CartClearView,OrderViewSet,)

router = DefaultRouter()
router.register('categories', CategoryViewSet, basename='category')
router.register('products', ProductViewSet, basename='product')
router.register('orders', OrderViewSet, basename='order')

urlpatterns = [
    path('', include(router.urls)),
    path('favorites/', FavoriteListView.as_view(), name='favorite-list'),
    path('cart/', CartDetailView.as_view(), name='cart-detail'),
    path('cart/add/', CartAddItemView.as_view(), name='cart-add'),
    path('cart/update/<int:item_id>/', CartUpdateItemView.as_view(), name='cart-update'),
    path('cart/remove/<int:item_id>/', CartRemoveItemView.as_view(), name='cart-remove'),
    path('cart/clear/', CartClearView.as_view(), name='cart-clear'),
]
