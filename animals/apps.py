from django.apps import AppConfig


class AnimalsConfig(AppConfig):
    name = 'animals'

    def ready(self):
        from . import signals
