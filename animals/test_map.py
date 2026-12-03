from datetime import date
from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core import mail
from django.test import override_settings
from rest_framework.test import APITestCase

from .geography import distance_km
from .models import LostFound, MapSubscription, Sighting, HelpPoint
from .tasks import notify_map_subscribers, notify_sighting


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class MapTests(APITestCase):
    def setUp(self):
        users = get_user_model().objects
        self.owner = users.create(username='owner',email='owner@example.test')
        self.reader = users.create(username='reader',email='reader@example.test')
        self.n = LostFound.objects.create(author=self.owner,title='Щенок',species='dog',post_type='lost',
            location='ул. Айни, дом 77, квартира 15',district='Шохмансур',description='У дома 77',
            event_date=date(2025,5,2),contact_phone='123',latitude=38.55,longitude=68.80)

    def test_private_location_and_radius_do_not_disclose_the_original(self):
        center=self.n.public_latitude,self.n.public_longitude
        distance=distance_km(*center,self.n.latitude,self.n.longitude)*1000
        self.assertTrue(150 <= distance <= 300)
        for url in ['/lost-found/', f'/lost-found/{self.n.pk}/', '/api/map/markers/']:
            data=self.client.get(url).data
            row=data[0] if isinstance(data,list) else data
            self.assertEqual((row['latitude'],row['longitude']),center)
            self.assertNotIn('77',row.get('address',row.get('location',''))+row.get('description',''))
        self.assertEqual(self.client.get('/lost-found/',{'search':'77'}).data,[])
        base='/api/map/markers/'
        self.assertEqual(self.client.get(base,{'lat':38.55,'lng':68.80,'radius_km':0.05}).data,[])
        self.assertEqual(len(self.client.get(base,{'lat':center[0],'lng':center[1],'radius_km':0.05}).data),1)
        self.assertEqual(self.client.get(base,{'lat':'NaN','lng':0,'radius_km':1}).status_code,400)
        self.assertEqual(self.client.get(base,{'types':'found'}).data,[])
        self.assertEqual(self.client.get(base,{'district':'Сино'}).data,[])
        self.n.is_resolved=True
        self.n.save(update_fields=['is_resolved'])
        self.assertEqual(self.client.get(base).data,[])

    def test_institutions_keep_exact_coordinates(self):
        h=HelpPoint.objects.create(name='Помощь',kind='help_point',latitude=38.56,longitude=68.79,
                                  address='Дом 10',district='Сино',hours='10–18')
        row=self.client.get('/api/map/markers/',{'types':'help_point','district':'Сино'}).data[0]
        self.assertEqual((row['id'],row['latitude'],row['longitude'],row['address']),(h.id,38.56,68.79,'Дом 10'))

    def test_subscription_sighting_and_mail(self):
        url='/api/map/subscriptions/'
        point={'latitude':38.55,'longitude':68.80}
        self.assertIn(self.client.post(url,{**point,'radius_km':1}).status_code,(401,403))
        self.client.force_authenticate(self.reader)
        self.assertEqual(self.client.post(url,{**point,'radius_km':1}).status_code,201)
        self.assertEqual(self.client.post(url,{**point,'radius_km':1}).status_code,200)
        self.assertEqual(MapSubscription.objects.count(),1)
        with patch('animals.map_api.notify_sighting.delay') as task, self.captureOnCommitCallbacks(execute=True):
            response=self.client.post('/api/map/sightings/',{**point,'notice':self.n.pk,'comment':'В парке'})
            self.assertEqual(response.status_code,201)
        task.assert_called_once_with(response.data['id'])
        notify_sighting.run(Sighting.objects.get().pk)
        notify_map_subscribers.run(self.n.pk)
        self.assertEqual([m.to for m in mail.outbox],[[self.owner.email],[self.reader.email]])
        self.assertNotIn('дом 77',mail.outbox[1].body)
        self.client.force_authenticate(self.owner)
        with patch('animals.signals.notify_map_subscribers.delay') as alert, self.captureOnCommitCallbacks(execute=True):
            response=self.client.post('/lost-found/',{**point,'title':'Кот','post_type':'found','species':'cat',
                'location':'дом 10','district':'Сино','description':'С ошейником','event_date':'2025-01-01','contact_phone':'123'})
            self.assertEqual(response.status_code,201,response.data)
        alert.assert_called_once_with(response.data['id'])
