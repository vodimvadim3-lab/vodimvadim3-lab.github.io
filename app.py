"""Local support queue with a JSON API."""
import sqlite3
from pathlib import Path
from flask import Flask, request, g, send_from_directory

STATES = ("Новая", "В работе", "Готово")


def create_app(database=Path(__file__).with_name("queue.sqlite")):
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 16384

    def db():
        if "db" not in g:
            g.db = sqlite3.connect(database)
            g.db.row_factory = sqlite3.Row
        return g.db

    @app.teardown_appcontext
    def close(_):
        if "db" in g:
            g.db.close()

    with app.app_context():
        db().execute("""CREATE TABLE IF NOT EXISTS tickets(
            id INTEGER PRIMARY KEY, title TEXT NOT NULL, state TEXT NOT NULL,
            urgent INTEGER NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP)""")

    @app.get("/")
    def board():
        return send_from_directory(app.root_path, "board.html")

    @app.get("/api/tickets")
    def tickets():
        state = request.args.get("state")
        if state is not None and state not in STATES:
            return {"error": "Неизвестный статус"}, 400
        rows = db().execute("""SELECT * FROM tickets WHERE ? IS NULL OR state=?
                             ORDER BY urgent DESC, id DESC""", (state, state))
        return [dict(row) for row in rows]

    @app.post("/api/tickets")
    def add():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return {"error": "Ожидается объект JSON"}, 400
        title, urgent = data.get("title"), data.get("urgent", False)
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 120 or type(urgent) is not bool:
            return {"error": "Проверьте название и приоритет"}, 400
        with db() as conn:
            ticket = conn.execute("INSERT INTO tickets(title,state,urgent) VALUES(?,?,?)",
                                  (title.strip(), STATES[0], urgent))
        return {"id": ticket.lastrowid}, 201

    @app.patch("/api/tickets/<int:ticket_id>")
    def update(ticket_id):
        data = request.get_json(silent=True)
        if not isinstance(data, dict) or data.get("state") not in STATES:
            return {"error": "Неизвестный статус"}, 400
        with db() as conn:
            changed = conn.execute("UPDATE tickets SET state=? WHERE id=?",
                                   (data["state"], ticket_id))
        if not changed.rowcount:
            return {"error": "Заявка не найдена"}, 404
        return "", 204

    return app


if __name__ == "__main__":
    create_app().run(port=5050)
