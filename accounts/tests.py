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


class ProfilePageTests(APITestCase):
    def test_sign_in_edit_and_sign_out(self):
        user = User.objects.create_user(username="profile-test", email="before@example.org",
                                        password="profile-test-password")
        page = reverse("profile-page")
        self.assertContains(self.client.get(page), 'data-authenticated="no"')
        self.assertRedirects(self.client.post(page, {"username": user.username,
                                                     "password": "profile-test-password"}), page)
        self.assertContains(self.client.get(page), 'data-authenticated="yes"')
        api = reverse("profile")
        self.assertEqual(self.client.get(api).data["id"], user.pk)
        result = self.client.patch(api, {"email": "after@example.org", "profile.bio": "Люблю кошек",
                                         "profile.country": "Таджикистан", "profile.age": ""},
                                   format="multipart")
        self.assertEqual(result.status_code, 200, result.data)
        profile = self.client.get(api).data
        self.assertEqual(profile["email"], "after@example.org")
        self.assertEqual(profile["profile"]["bio"], "Люблю кошек")
        self.assertIsNone(profile["profile"]["age"])
        self.client.post(reverse("profile-sign-out"))
        self.assertEqual(self.client.get(api).status_code, 401)

    def test_activity_and_bookmarks_are_private(self):
        alice = User.objects.create_user(username="alice", email="alice@example.org")
        bob = User.objects.create_user(username="bob", email="bob@example.org")
        self.client.force_authenticate(alice)
        bookmarks = "/profile/bookmarks/"
        activity = "/profile/activity/"
        self.assertEqual(self.client.put(bookmarks, {"key": "bruno"}, format="json").status_code, 204)
        self.assertEqual(self.client.get(activity).data["favorites"][0]["title"], "Бруно")
        self.client.force_authenticate(bob)
        self.assertEqual(self.client.get(bookmarks).data, [])
        self.assertEqual(self.client.get(activity).data["favorites"], [])
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(activity).status_code, 401)
