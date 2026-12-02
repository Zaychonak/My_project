from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class ProfileCareTests(APITestCase):
    def test_owner_can_manage_pet_and_lost_notice(self):
        owner = get_user_model().objects.create_user(username="owner", email="o@example.test", role="doctor")
        self.client.force_authenticate(owner)
        pet = self.client.post("/pets/", {"name": "Луна", "species": "cat", "weight_kg": "4.2"})
        self.assertEqual(pet.status_code, 201, pet.data)
        pet_id = pet.data["id"]
        result = self.client.post(f"/pets/{pet_id}/vaccinations/", {"vaccine_name": "Прививка", "date_given": "2025-05-01"})
        self.assertEqual(result.status_code, 201)
        card = self.client.get("/profile/activity/").data["clinic"][0]
        self.assertEqual(card["pet_id"], pet_id)
        self.assertIn("Прививка", card["notes"][0])
        notice = self.client.post("/lost-found/", {"title": "Луна", "post_type": "lost", "species": "cat",
                                  "description": "Серый ошейник", "location": "Парк", "event_date": "2025-05-02",
                                  "contact_phone": "+0000000"})
        self.assertEqual(notice.status_code, 201, notice.data)
        url = "/lost-found/?post_type=lost&species=cat&search=Парк&is_resolved=false"
        self.assertEqual(len(self.client.get(url).data), 1)
        self.assertEqual(self.client.get("/lost-found/my/").data[0]["id"], notice.data["id"])
        self.assertEqual(self.client.patch(f"/lost-found/{notice.data['id']}/resolve/").status_code, 200)
        self.assertFalse(self.client.get(url).data)
