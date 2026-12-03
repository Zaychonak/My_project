from django.contrib import admin
from .models import Shelter, Animal, FosterApplication, LostFound

admin.site.register(Shelter)
admin.site.register(Animal)
admin.site.register(FosterApplication)
admin.site.register(LostFound)

from .models import HelpPoint
admin.site.register(HelpPoint)
