from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tempfile
import unittest

from business import create_app, sales


class BusinessTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app(Path(tmp.name) / "test.sqlite")
        self.client = self.app.test_client()
        self.payload = dict(day="2030-01-01", room="Light", name="Аня", start=10,
                            hours=2, gear=True, total=1)

    def post(self, **changes):
        return self.app.test_client().post("/api/bookings", json=self.payload | changes)

    def test_race(self):
        with ThreadPoolExecutor(2) as pool:
            codes = list(pool.map(lambda _: self.post().status_code, range(2)))
        self.assertEqual(sorted(codes), [201, 409])

    def test_total_overlap_boundary(self):
        self.assertEqual(self.post().json["total"], 180)
        self.assertEqual(self.post(start=9).status_code, 409)
        self.assertEqual(self.post(start=12).status_code, 201)
        self.assertEqual(self.post(room="Loft").status_code, 201)
        self.assertEqual(self.post(day="2030-01-02").status_code, 201)

    def test_cancel(self):
        number = self.post().json["id"]
        url = f"/api/bookings/{number}"
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(self.post().status_code, 201)

    def test_validation(self):
        for update in [dict(hours=0), dict(start=20), dict(day="2030-02-29"),
                       dict(name=" "), dict(room=[]), dict(gear=1)]:
            self.assertEqual(self.post(**update).status_code, 400)
        self.assertEqual(self.client.get("/studio.sqlite").status_code, 404)

    def test_csv(self):
        text = 'date;product;channel;qty;price;cost\n2026-01-01;"A;B";Сайт;4;1,99;2'
        self.assertEqual(sales(text)[0][1:], ["A;B", "Сайт", 4, 199, 200])
        for bad in ["", text + ";", text.replace("1,99", "NaN"), text.replace(";4;", ";0;")]:
            self.assertEqual(self.client.post("/api/sales", data=bad).status_code, 400)

    def test_sample(self):
        self.assertEqual(len(sales(Path("sample.csv").read_text(encoding="utf-8"))), 70)
