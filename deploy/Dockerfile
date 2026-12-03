FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_SETTINGS_MODULE=deploy.settings
WORKDIR /app
ARG WITH_POSTGIS=0
COPY requirements.txt requirements-postgis.txt .
RUN if [ "$WITH_POSTGIS" = "1" ]; then apt-get update && apt-get install -y --no-install-recommends gdal-bin && pip install --no-cache-dir -r requirements-postgis.txt; fi
RUN pip install --no-cache-dir -r requirements.txt gunicorn whitenoise
COPY . .
RUN DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput
