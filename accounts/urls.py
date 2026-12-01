from django.urls import path
from django.contrib.auth.views import LoginView, LogoutView
from django.views.generic import TemplateView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import RegisterView, UpdateProfile, profile_photo

from .activity import activity, bookmarks

urlpatterns = [
    path("profile/activity/", activity),
    path("profile/bookmarks/", bookmarks),
    path("profile", LoginView.as_view(template_name="accounts/register.html",
         extra_context={"profile_page": True}, next_page="profile-page"), name="profile-page"),
    path("profile/sign-out", LogoutView.as_view(next_page="profile-page"), name="profile-sign-out"),
    path("profile/photo", profile_photo, name="profile-photo"),
    path("register", TemplateView.as_view(template_name="accounts/register.html"), name="register-page"),
    path('register/', RegisterView.as_view(), name='register'),
    path('login/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('profile/', UpdateProfile.as_view(), name='profile'),
]
