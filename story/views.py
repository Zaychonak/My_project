from rest_framework import viewsets, permissions, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from drf_yasg.utils import swagger_auto_schema
from drf_yasg import openapi

from django.db.models import Q
from .models import Story
from .serializer import StorySerializer, StoryDetailSerializer, StoryCommentSerializer
from .permission import IsAuthorOrAdminOrReadOnly


class StoryViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthorOrAdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter]
    search_fields = ['title', 'content']

    def get_serializer_class(self):
        if self.action == 'retrieve':
            return StoryDetailSerializer
        return StorySerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_authenticated and (user.is_superuser or getattr(user, 'role', None) == 'admin'):
            queryset = Story.objects.all()
        elif user.is_authenticated and self.detail:
            queryset = Story.objects.filter(Q(is_approved=True) | Q(author=user))
        else:
            queryset = Story.objects.filter(is_approved=True)

        animal_id = self.request.query_params.get('animal')
        if animal_id:
            queryset = queryset.filter(animal_id=animal_id)

        return queryset

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @swagger_auto_schema(method='post', request_body=openapi.Schema(type=openapi.TYPE_OBJECT))
    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def like(self, request, pk=None):
        story = self.get_object()
        if story.likes.filter(id=request.user.id).exists():
            story.likes.remove(request.user)
            return Response({'status': 'unliked', 'likes_count': story.likes.count()})
        story.likes.add(request.user)
        return Response({'status': 'liked', 'likes_count': story.likes.count()})

    @swagger_auto_schema(method='post', request_body=StoryCommentSerializer)
    @action(detail=True, methods=['get', 'post'], permission_classes=[permissions.IsAuthenticatedOrReadOnly])
    def comments(self, request, pk=None):
        story = self.get_object()
        if request.method == 'GET':
            return Response(StoryCommentSerializer(story.comments.all(), many=True).data)

        serializer = StoryCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(story=story, author=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
    def my(self, request):
        stories = self.filter_queryset(Story.objects.filter(author=request.user))
        return Response(StorySerializer(stories, many=True, context={'request': request}).data)

    @swagger_auto_schema(
        method='patch',
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['is_approved'],
            properties={'is_approved': openapi.Schema(type=openapi.TYPE_BOOLEAN)},
        )
    )
    @action(detail=True, methods=['patch'])
    def moderate(self, request, pk=None):
        user = request.user
        if not (user.is_superuser or getattr(user, 'role', None) == 'admin'):
            return Response({'error': 'Только администратор может модерировать истории.'}, status=status.HTTP_403_FORBIDDEN)

        story = self.get_object()
        story.is_approved = bool(request.data.get('is_approved', True))
        story.save(update_fields=['is_approved'])
        return Response(StorySerializer(story, context={'request': request}).data)
