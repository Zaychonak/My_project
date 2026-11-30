from rest_framework import permissions


class IsShopManagerOrAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True

        user = request.user
        if not user or not user.is_authenticated:
            return False

        return user.is_superuser or getattr(user, 'role', None) in ('shopmanager', 'admin')
