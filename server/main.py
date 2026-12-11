"""CareFlow optional sync server (FastAPI + SQLite).

The web app works without this. Run it when you want real devices (a phone
and a laptop) to share one queue. It stores the same append-only operation
log the browser keeps, so the sync contract is tiny:

  GET  /api/health
  GET  /api/ops?cursor=N&epoch=E   -> ops after cursor (or all, if the epoch changed)
  POST /api/ops                    -> accept ops, idempotent by op id
  POST /api/reset                  -> replace everything with seed ops (demo)

Run:  uvicorn server.main:app --host 0.0.0.0 --port 8000
"""
import json
import os
import sqlite3
import threading
import uuid
from typing import Any, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

DB_PATH = os.environ.get("CAREFLOW_DB", os.path.join(os.path.dirname(__file__), "careflow.db"))
_lock = threading.Lock()

app = FastAPI(title="CareFlow sync server", version="1.0.0", description="Operation-log sync for the CareFlow demo.")
# Demo server: open CORS so a phone on the same network can reach it.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("CREATE TABLE IF NOT EXISTS ops (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, body TEXT NOT NULL)")
    conn.execute("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    return conn


def get_epoch(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT v FROM meta WHERE k='epoch'").fetchone()
    if row:
        return row["v"]
    epoch = uuid.uuid4().hex
    conn.execute("INSERT INTO meta (k, v) VALUES ('epoch', ?)", (epoch,))
    conn.commit()
    return epoch


class OpsIn(BaseModel):
    ops: list[dict[str, Any]]


def _valid(op: dict) -> bool:
    return isinstance(op.get("id"), str) and isinstance(op.get("ts"), (int, float)) and isinstance(op.get("type"), str)


def _rows_to_ops(rows) -> list[dict]:
    out = []
    for r in rows:
        body = json.loads(r["body"])
        body["seq"] = r["seq"]
        out.append(body)
    return out


@app.get("/api/health")
def health():
    with _lock, db() as conn:
        n = conn.execute("SELECT COUNT(*) c FROM ops").fetchone()["c"]
        return {"ok": True, "service": "careflow", "kind": "server", "epoch": get_epoch(conn), "empty": n == 0}


@app.get("/api/ops")
def pull(cursor: int = 0, epoch: Optional[str] = None):
    with _lock, db() as conn:
        current = get_epoch(conn)
        reset = bool(epoch) and epoch != current
        start = 0 if reset else cursor
        rows = conn.execute("SELECT seq, body FROM ops WHERE seq > ? ORDER BY seq", (start,)).fetchall()
        last = conn.execute("SELECT COALESCE(MAX(seq), 0) m FROM ops").fetchone()["m"]
        return {"ops": _rows_to_ops(rows), "cursor": last, "epoch": current, "reset": reset}


@app.post("/api/ops")
def push(payload: OpsIn):
    accepted = 0
    with _lock, db() as conn:
        for op in payload.ops:
            if not _valid(op):
                continue
            op = {k: v for k, v in op.items() if k not in ("seq", "synced")}
            cur = conn.execute("INSERT OR IGNORE INTO ops (id, body) VALUES (?, ?)", (op["id"], json.dumps(op)))
            accepted += cur.rowcount
        conn.commit()
        return {"accepted": accepted, "epoch": get_epoch(conn)}


@app.post("/api/reset")
def reset(payload: OpsIn):
    with _lock, db() as conn:
        conn.execute("DELETE FROM ops")
        conn.execute("DELETE FROM sqlite_sequence WHERE name='ops'")
        epoch = uuid.uuid4().hex
        conn.execute("INSERT OR REPLACE INTO meta (k, v) VALUES ('epoch', ?)", (epoch,))
        for op in payload.ops:
            if _valid(op):
                op = {k: v for k, v in op.items() if k not in ("seq", "synced")}
                conn.execute("INSERT OR IGNORE INTO ops (id, body) VALUES (?, ?)", (op["id"], json.dumps(op)))
        conn.commit()
        return {"epoch": epoch}
