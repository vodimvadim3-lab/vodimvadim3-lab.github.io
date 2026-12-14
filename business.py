"""Local API for the studio calendar and sales dashboard."""
from contextlib import closing
import csv
import io
import re
import sqlite3
from datetime import date
from pathlib import Path

from flask import Flask, request, send_from_directory

ROOMS = {"Light": 75, "Loft": 95, "Paper": 55}
HEADER = ["date", "product", "channel", "qty", "price", "cost"]
ROOT = Path(__file__).parent.resolve()


def amount(value):
    if not re.fullmatch(r"[0-9]{1,6}([.,][0-9]{1,2})?", value):
        raise ValueError
    whole, _, fraction = value.replace(",", ".").partition(".")
    return int(whole) * 100 + int(fraction.ljust(2, "0"))


def sales(text):
    reader = csv.reader(io.StringIO(text.lstrip("\ufeff")), delimiter=";", strict=True)
    if next(reader, None) != HEADER:
        raise ValueError("Нужен заголовок " + ";".join(HEADER))
    rows = []
    for line, row in enumerate(reader, 2):
        if not row:
            continue
        try:
            day, product, channel, qty, price, cost = map(str.strip, row)
            if (date.fromisoformat(day).isoformat() != day or not product or not channel
                    or not re.fullmatch("[1-9][0-9]{0,3}", qty)):
                raise ValueError
            rows.append([day, product, channel, int(qty), amount(price), amount(cost)])
        except ValueError:
            raise ValueError(f"Ошибка в записи {line}") from None
        if len(rows) > 5000:
            raise ValueError("Максимум 5000 строк")
    if not rows:
        raise ValueError("Нет продаж")
    return rows


def booking(data):
    if not isinstance(data, dict):
        raise ValueError
    day, room, name, start, hours, gear = (data.get(key) for key in
                                          ("day", "room", "name", "start", "hours", "gear"))
    if (not isinstance(day, str) or date.fromisoformat(day).isoformat() != day
            or not isinstance(room, str) or room not in ROOMS
            or not isinstance(name, str) or not 1 <= len(name.strip()) <= 60
            or type(start) is not int or type(hours) is not int or type(gear) is not bool
            or hours not in (1, 2, 3, 4) or start < 9 or start + hours > 21):
        raise ValueError
    return (day, room, name.strip(), start, hours, gear, hours * ROOMS[room] + 30 * gear)


def create_app(path=ROOT / "studio.sqlite"):
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 2_000_000

    def connect():
        db = sqlite3.connect(path)
        db.row_factory = sqlite3.Row
        return db

    with closing(connect()) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT, room TEXT, name TEXT,
            start INTEGER, hours INTEGER, gear INTEGER, total INTEGER)""")
        db.execute("CREATE INDEX IF NOT EXISTS schedule ON bookings(day,room,start)")

    @app.get("/")
    def home():
        return send_from_directory(ROOT, "index.html")

    @app.get("/<filename>")
    def asset(filename):
        if filename not in {"studio.html", "sales.html", "suite.css", "studio.js",
                            "sales.js", "sample.csv", "style.css", "demo.js", "tools.py",
                            "board.html", "studio.png", "sales.png"}:
            return "", 404
        return send_from_directory(ROOT, filename)

    @app.get("/api/bookings")
    def browse():
        with closing(connect()) as db, db:
            return [dict(row) for row in db.execute("SELECT * FROM bookings ORDER BY day,start")]

    @app.post("/api/bookings")
    def add():
        try:
            values = booking(request.get_json(silent=True))
        except ValueError:
            return {"error": "Проверьте параметры брони"}, 400
        day, room, _, start, hours, *_ = values
        with closing(connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("""SELECT 1 FROM bookings WHERE day=? AND room=?
                          AND start < ? AND start + hours > ?""",
                          (day, room, start + hours, start)).fetchone():
                return {"error": "Время уже занято"}, 409
            result = db.execute("""INSERT INTO bookings(day,room,name,start,hours,gear,total)
                                VALUES(?,?,?,?,?,?,?)""", values)
            return {"id": result.lastrowid, "total": values[-1]}, 201

    @app.delete("/api/bookings/<int:number>")
    def cancel(number):
        with closing(connect()) as db, db:
            count = db.execute("DELETE FROM bookings WHERE id=?", (number,)).rowcount
        return "", 204 if count else 404

    @app.post("/api/sales")
    def report():
        try:
            return sales(request.get_data().decode("utf-8-sig"))
        except (ValueError, csv.Error) as exc:
            return {"error": str(exc)}, 400

    return app


if __name__ == "__main__":
    create_app().run(port=5051)
