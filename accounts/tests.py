from smtplib import SMTPServerDisconnected
from unittest.mock import patch

from django.core import mail
from django.urls import reverse
from rest_framework.test import APITestCase

from .models import User


class RegistrationEmailTests(APITestCase):
    registration = {
        'username': 'welcome-test',
        'email': 'welcome-test@example.com',
        'password': 'Test-password-81',
    }

    def test_registration_sends_welcome_email_after_commit(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(reverse('register'), self.registration, format='json')
            self.assertEqual(len(mail.outbox), 0)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [self.registration['email']])

    def test_smtp_failure_preserves_registration(self):
        with (
            patch('accounts.views.send_welcome_email_task.delay', side_effect=SMTPServerDisconnected),
            self.assertLogs('django.test', level='ERROR'),
            self.captureOnCommitCallbacks(execute=True),
        ):
            response = self.client.post(reverse('register'), self.registration, format='json')

        self.assertEqual(response.status_code, 201)
        self.assertIn('access', response.json())
        self.assertTrue(User.objects.filter(email=self.registration['email']).exists())
