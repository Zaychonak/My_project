from rest_framework import serializers
from .models import Story, StoryComment


class StoryCommentSerializer(serializers.ModelSerializer):
    author_username = serializers.CharField(source='author.username', read_only=True)
    author_avatar = serializers.ImageField(source='author.avatar', read_only=True)

    class Meta:
        model = StoryComment
        fields = ('id', 'story', 'author', 'author_username', 'author_avatar', 'text', 'created_at')
        read_only_fields = ('id', 'story', 'author', 'created_at')

    def validate_text(self, value):
        if not value.strip():
            raise serializers.ValidationError("Комментарий не может быть пустым.")
        return value.strip()


class StorySerializer(serializers.ModelSerializer):
    author_username = serializers.CharField(source='author.username', read_only=True)
    author_avatar = serializers.ImageField(source='author.avatar', read_only=True)
    animal_name = serializers.CharField(source='animal.name', read_only=True)
    animal_photo = serializers.ImageField(source='animal.photo', read_only=True)
    short_content = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = (
            'id', 'author', 'author_username', 'author_avatar',
            'animal', 'animal_name', 'animal_photo',
            'title', 'short_content', 'content', 'photo',
            'likes_count', 'comments_count', 'is_liked',
            'is_approved', 'created_at'
        )
        read_only_fields = ('id', 'author', 'is_approved', 'created_at')

    def get_short_content(self, obj):
        return obj.content[:150] + '...' if len(obj.content) > 150 else obj.content

    def get_likes_count(self, obj):
        return obj.likes.count()

    def get_comments_count(self, obj):
        return obj.comments.count()

    def get_is_liked(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.likes.filter(id=request.user.id).exists()
        return False


class StoryDetailSerializer(StorySerializer):
    comments = StoryCommentSerializer(many=True, read_only=True)

    class Meta(StorySerializer.Meta):
        fields = StorySerializer.Meta.fields + ('comments',)
