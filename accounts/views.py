from django.contrib.auth.decorators import login_required
from django.http import FileResponse, Http404
from PIL import Image
from django.views.decorators.cache import never_cache
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.db import transaction

from .models import User, Profile
from .serializers import ProfileSerializer, UpdateProfileSerializer, RegisterSerializer
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework_simplejwt.tokens import RefreshToken
from .tasks import send_welcome_email_task

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data = request.data)
        serializer.is_valid(raise_exception = True)
        user = serializer.save()

        refresh = RefreshToken.for_user(user)

        def queue_welcome_email():
            send_welcome_email_task.delay(user.email, user.username)

        transaction.on_commit(queue_welcome_email, robust=True)

        return Response({
            'user' : serializer.data,
            'refresh' : str(refresh),
            'access' : str(refresh.access_token),
        }, status = 201)

class UpdateProfile(generics.RetrieveUpdateDestroyAPIView):
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    serializer_class = UpdateProfileSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]


    def get_object(self):
        return self.request.user

@login_required(login_url="profile-page")
@never_cache
def profile_photo(request):
    profile = getattr(request.user, "profile", None)
    if not profile or not profile.avatar:
        raise Http404
    photo = profile.avatar.open("rb")
    content_type = Image.open(photo).get_format_mimetype()
    photo.seek(0)
    return FileResponse(photo, content_type=content_type)
