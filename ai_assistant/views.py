import os
import requests
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from drf_yasg.utils import swagger_auto_schema
from drf_yasg import openapi

from clinic.models import DoctorProfile
from animals.models import Animal
from market.models import Product


class AIChatView(APIView):
    permission_classes = [permissions.AllowAny]

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['message'],
            properties={
                'message': openapi.Schema(type=openapi.TYPE_STRING, description='Вопрос к ИИ-помощнику'),
            },
        )
    )
    def post(self, request):
        user_message = request.data.get('message', '').strip()
        if not user_message:
            return Response({'error': 'Напишите ваш вопрос.'}, status=status.HTTP_400_BAD_REQUEST)

        api_key = os.getenv('GROQ_API_KEY', '').strip()
        if not api_key:
            return Response({'error': 'Ключ GROQ_API_KEY не найден в .env.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        # Собираем живые данные из вашей базы
        doctors = DoctorProfile.objects.filter(is_available=True)[:5]
        doctors_info = ', '.join(
            [f'Д-р {d.user.username} ({d.specialization}, приём {d.consultation_price} сом.)' for d in doctors]
        ) or 'пока нет доступных врачей'

        animals = Animal.objects.filter(status=Animal.Status.LOOKING_FOR_HOME)[:5]
        animals_info = ', '.join(
            [f'{a.name} ({a.get_species_display()}, {a.age_months} мес.)' for a in animals]
        ) or 'пока нет животных в каталоге'

        products = Product.objects.filter(is_active=True)[:5]
        products_info = ', '.join(
            [f'{p.title} ({p.price} сом.)' for p in products]
        ) or 'каталог пока пуст'

        system_prompt = (
            "Ты — добрый и заботливый ИИ-помощник веб-платформы помощи животным «Островок Заботы» в Душанбе. "
            "Отвечай кратко, тепло и по делу на русском языке. "
            "Помогай пользователям по вопросам ухода за питомцами, подсказывай, как найти или пристроить животное, "
            "как записаться к врачу или заказать товары. "
            "Если пользователь описывает симптомы болезни питомца, дай общие советы по первой помощи, "
            "но обязательно порекомендуй записаться на очный приём к ветеринару. "
            f"\nАктуальные врачи на сайте: {doctors_info}."
            f"\nЖивотные, которые сейчас ищут дом: {animals_info}."
            f"\nТовары в зоомагазине: {products_info}."
        )

        try:
            res = requests.post(
                'https://api.groq.com/openai/v1/chat/completions',
                headers={
                    'Content-Type': 'application/json',
                    'Authorization': f'Bearer {api_key}',
                },
                json={
                    'model': 'openai/gpt-oss-120b',
                    'messages': [
                        {'role': 'system', 'content': system_prompt},
                        {'role': 'user', 'content': user_message},
                    ],
                    'temperature': 0.7,
                },
                timeout=20,
            )
            res.raise_for_status()
            reply = res.json()['choices'][0]['message']['content']
            return Response({'reply': reply}, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': f'Ошибка ИИ: {str(e)}'}, status=status.HTTP_502_BAD_GATEWAY)
