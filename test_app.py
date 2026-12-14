import tempfile
import unittest
from pathlib import Path
from app import create_app, STATES


class BoardTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "test.sqlite"
        self.client = create_app(self.path).test_client()
        self.url = "/api/tickets"

    def test_persistence(self):
        result = self.client.post(self.url, json={"title": " Тест "})
        self.assertEqual(result.status_code, 201)
        rows = create_app(self.path).test_client().get(self.url).json
        self.assertEqual(rows[0]["title"], "Тест")

    def test_priority_and_filter(self):
        for urgent in (True, False):
            self.client.post(self.url, json={"title": "Заявка", "urgent": urgent})
        self.assertEqual(self.client.get(self.url).json[0]["id"], 1)
        result = self.client.patch(self.url+"/1", json={"state": STATES[2]})
        self.assertEqual(result.status_code, 204)
        rows = self.client.get(self.url, query_string={"state": STATES[2]}).json
        self.assertEqual([r["id"] for r in rows], [1])

    def test_reject_invalid(self):
        for data in [[], {}, {"title":" "}, {"title":"a"*121}, {"title":"ok","urgent":1}]:
            self.assertEqual(self.client.post(self.url, json=data).status_code, 400)
        self.assertEqual(self.client.patch(self.url+"/1", json={"state":"?"}).status_code, 400)
        self.assertEqual(self.client.get(self.url+"?state=x").status_code, 400)

    def test_missing(self):
        result = self.client.patch(self.url+"/99", json={"state": STATES[0]})
        self.assertEqual(result.status_code, 404)
