from django.urls import path

from .views import ConfirmRegistrationView, LoginView, LogoutView, RefreshView, RegisterView

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('register/confirm/', ConfirmRegistrationView.as_view(), name='confirm-registration'),
    path('login/', LoginView.as_view(), name='login'),
    path('token/refresh/', RefreshView.as_view(), name='token-refresh'),
    path('logout/', LogoutView.as_view(), name='logout'),
]
