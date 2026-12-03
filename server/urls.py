from animals import map_api
from django.contrib import admin
from django.views.generic import TemplateView
from django.shortcuts import render
from django.conf import settings
from django.conf.urls.static import static
from market.urls import router as market_router
from django.urls import path, include
from django.urls import path, re_path
from rest_framework import permissions
from drf_yasg.views import get_schema_view
from drf_yasg import openapi

schema_view = get_schema_view(
    openapi.Info(
        title="My API",
        default_version='v1',
        description="API documentation",
    ),
    public=True,
    permission_classes=(permissions.AllowAny,),
)

def home(request):
    if request.accepts("text/html") and "text/html" in request.headers.get("Accept", ""):
        return render(request, "accounts/register.html", {"site_title": "Главная"})
    return market_router.get_api_root_view()(request)


urlpatterns = [
    path("api/map/markers/", map_api.markers),
    path("api/map/sightings/", map_api.sightings),
    path("api/map/subscriptions/", map_api.subscriptions),
    path("", home, name="home"),
    *[path(slug, TemplateView.as_view(template_name="accounts/register.html", extra_context={"site_title": title}), name="site-" + slug)
      for slug, title in (("map", "Карта"), ("animals", "Животные"), ("shop", "Магазин"), ("market", "Магазин"), ("clinic", "Ветклиника"), ("shelters", "Приюты"), ("applications", "Заявки"), ("lost-found", "Бюро находок"), ("stories", "Истории"))],
    path('admin/', admin.site.urls),
    path('', include('accounts.urls')),
    path('', include('market.urls')),
    path('', include('clinic.urls')),
    path('', include('animals.urls')),
    path('', include('story.urls')),
    path('', include('ai_assistant.urls')),




   
    re_path(
        r'^swagger/$',
        schema_view.with_ui('swagger', cache_timeout=0),
        name='schema-swagger-ui'
    ),

  
    re_path(
        r'^redoc/$',
        schema_view.with_ui('redoc', cache_timeout=0),
        name='schema-redoc'
    ),
]

if settings.DEBUG:
    for folder in ("product_image", "animals", "shelters", "lost_found", "stories", "doctors"):
        urlpatterns += static(settings.MEDIA_URL + folder + "/", document_root=settings.MEDIA_ROOT / folder)
