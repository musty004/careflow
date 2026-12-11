import os, tempfile
os.environ["CAREFLOW_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
from fastapi.testclient import TestClient
from server.main import app

c = TestClient(app)
op = lambda i, ts=1: {"id": i, "ts": ts, "type": "join", "payload": {"ticketId": i}}


def test_health_and_empty():
    h = c.get("/api/health").json()
    assert h["ok"] and h["service"] == "careflow" and h["empty"] is True


def test_push_is_idempotent_and_pull_uses_cursor():
    r = c.post("/api/ops", json={"ops": [op("a"), op("b"), op("a"), {"bad": 1}]}).json()
    assert r["accepted"] == 2
    first = c.get("/api/ops").json()
    assert [o["id"] for o in first["ops"]] == ["a", "b"] and first["cursor"] == 2
    c.post("/api/ops", json={"ops": [op("c")]})
    later = c.get("/api/ops", params={"cursor": 2, "epoch": first["epoch"]}).json()
    assert [o["id"] for o in later["ops"]] == ["c"] and later["reset"] is False


def test_reset_changes_epoch_and_clients_get_full_state():
    before = c.get("/api/ops").json()
    c.post("/api/reset", json={"ops": [op("seed1"), op("seed2")]})
    after = c.get("/api/ops", params={"cursor": before["cursor"], "epoch": before["epoch"]}).json()
    assert after["reset"] is True and [o["id"] for o in after["ops"]] == ["seed1", "seed2"]
    assert after["epoch"] != before["epoch"]
