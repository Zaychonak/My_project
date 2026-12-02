from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class StoryFeedTests(APITestCase):
    def test_search_reactions_and_hidden_author_workflow(self):
        users = get_user_model().objects
        author = users.create_user(username="writer", email="writer@example.org")
        admin = users.create_user(username="moderator", email="moderator@example.org", role="admin")
        self.client.force_authenticate(author)
        story = self.client.post("/stories/", {"title": "Луна", "content": "Первый вечер дома."})
        self.assertEqual(story.status_code, 201)
        base = f"/stories/{story.data['id']}/"
        self.assertEqual(self.client.post(base+"like/").data["likes_count"], 1)
        self.assertEqual(self.client.post(base+"comments/", {"text": "Очень рада!"}).status_code, 201)
        self.assertEqual(self.client.get(base+"comments/").data[0]["text"], "Очень рада!")
        self.client.force_authenticate(admin)
        self.assertEqual(self.client.patch(base+"moderate/", {"is_approved": False}, format="json").status_code, 200)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(base).status_code, 404)
        self.client.force_authenticate(author)
        self.assertEqual(len(self.client.get("/stories/my/?search=вечер").data), 1)
        self.assertEqual(self.client.get("/stories/my/?search=утро").data, [])
        self.assertEqual(self.client.patch(base, {"title": "Дома", "animal": ""}, format="json").status_code, 200)
        self.assertEqual(self.client.delete(base).status_code, 204)
