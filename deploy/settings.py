from server.settings import *

DEBUG = False
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
site_domain = os.getenv("SITE_DOMAIN", "").strip()
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "157.180.29.248"] + ([site_domain] if site_domain else [])
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "public-static"
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")
if not os.getenv("POSTGIS_DB"):
    DATABASES["default"]["NAME"] = "/data/db.sqlite3"
MEDIA_ROOT = Path("/data/media")
CELERY_BROKER_URL = "redis://redis:6379/0"
CELERY_RESULT_BACKEND = "redis://redis:6379/1"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = bool(site_domain)
