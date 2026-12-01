from rest_framework import permissions


class IsDoctorOrAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True

        user = request.user
        if not user or not user.is_authenticated:
            return False

        return user.is_superuser or getattr(user, 'role', None) in ('doctor', 'admin')

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True

        user = request.user
        if user.is_superuser or getattr(user, 'role', None) == 'admin':
            return True

        owner = getattr(obj, 'user', None) or getattr(getattr(obj, 'doctor', None), 'user', None)
        return owner == user
