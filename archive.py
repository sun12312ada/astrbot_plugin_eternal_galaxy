"""Read-only snapshots from Memory Companion. Only the local archive is writable."""
import sqlite3
import json
import re
import hashlib
import time
import threading
from contextlib import closing
from pathlib import Path

class IncompatibleSource(Exception):
    """The source cannot be read with known visibility semantics."""


REQUIRED = {"id", "memory_type", "created_at", "importance", "content", "validity_status"}
REFERENCE = re.compile(r"bot personal archive reference \[[^\]]+\]", re.I)


def reference(body):
    return bool(REFERENCE.fullmatch((body or "").strip()))


def archive_text(raw):
    """Only copy human-readable fields. Never open paths or follow source refs."""
    try:
        meta = json.loads(raw or "{}")
    except (TypeError, ValueError, RecursionError):
        return ""
    payload = meta.get("payload") if isinstance(meta, dict) else None
    if not isinstance(payload, dict):
        return ""
    status = meta.get("status") or payload.get("status")
    summary = payload.get("summary")
    lines = []
    if isinstance(summary, str) and summary.strip() and not reference(summary):
        lines.append(summary.strip())
    if status == "planned" and isinstance(payload.get("events"), list):
        for event in payload["events"]:
            if not isinstance(event, str) or not event.strip() or reference(event):
                continue
            item = event.strip()
            if not any(item in line for line in lines):
                lines.append(item)
    if not lines:
        return ""
    if status == "planned":
        start, end = payload.get("start"), payload.get("end")
        times = (f" · {start}–{end}" if all(isinstance(t, str) and re.fullmatch(r"\d\d:\d\d", t)
                                             for t in (start, end)) else "")
        lines.insert(0, "计划" + times)
    return "\n\n".join(lines)
SCHEMA = """
CREATE TABLE IF NOT EXISTS stars(
 id TEXT PRIMARY KEY, kind TEXT, born TEXT, weight REAL, body TEXT,
 state TEXT, seen INTEGER, changed INTEGER);
CREATE TABLE IF NOT EXISTS versions(
 seq INTEGER PRIMARY KEY, id TEXT, body TEXT, weight REAL, saved INTEGER);
CREATE INDEX IF NOT EXISTS versions_id ON versions(id,seq);
CREATE TABLE IF NOT EXISTS excluded(digest TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS clock(key TEXT PRIMARY KEY, value INTEGER);
"""


def digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


class Archive:
    def __init__(self, source, dest):
        self.source, self.dest = Path(source).resolve(), Path(dest).resolve()
        if self.dest == self.source or self.dest.parent == self.source.parent:
            raise ValueError("Archive must use its own directory")
        self.lock = threading.RLock()
        self.dest.parent.mkdir(parents=True, exist_ok=True)
        if self.dest.exists() and self.source.exists() and self.dest.samefile(self.source):
            raise ValueError("Refusing shared file")
        with closing(self.open()) as db:
            db.executescript(SCHEMA)

    def open(self):
        db = sqlite3.connect(self.dest, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA secure_delete=ON")
        return db

    def read_source(self):
        if not self.source.is_file():
            raise FileNotFoundError()
        uri = self.source.as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True, timeout=3)) as src:
            src.execute("PRAGMA query_only=ON")
            src.execute("PRAGMA trusted_schema=OFF")
            src.execute("BEGIN")
            if not src.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='memories'").fetchone():
                raise IncompatibleSource()
            columns = {r[1].lower() for r in src.execute("PRAGMA table_info(memories)")}
            if not REQUIRED.issubset(columns):
                raise IncompatibleSource()
            occurred = "occurred_at" if "occurred_at" in columns else "NULL"
            meta = ("CASE WHEN lower(trim(content)) LIKE 'bot personal archive reference [%]' "
                    "THEN metadata END" if "metadata" in columns else "NULL")
            return src.execute(
                f"SELECT id, memory_type, created_at, {occurred}, importance, content, "
                f"validity_status, {meta} FROM memories"
            ).fetchall()

    def sync(self):
        with self.lock:
            rows = self.read_source()
            now = int(time.time())
            with closing(self.open()) as db, db:
                db.execute("BEGIN IMMEDIATE")
                previous = {r["id"]: r for r in db.execute("SELECT * FROM stars")}
                skip = {r[0] for r in db.execute("SELECT digest FROM excluded")}
                for key, kind, created, occurred, weight, body, state, metadata in rows:
                    key = str(key or "")
                    if not key or (skip and digest(key) in skip):
                        continue
                    old = previous.pop(key, None)
                    if state not in ("active", "archived", "superseded", "expired") or not isinstance(body, str) or not body.strip():
                        if old:
                            self._retire(db, old, "hidden" if state == "quarantined" else "retained")
                        continue
                    if reference(body):
                        text = archive_text(metadata)
                        if text:
                            body = text
                        elif old and not reference(old["body"]):
                            body = old["body"]
                    born = str(occurred or created or "")
                    kind = str(kind or "unknown")
                    weight = max(0., min(1., float(weight or 0)))
                    values = (kind, born, weight, body, state)
                    if old and tuple(old)[1:6] == values:
                        continue
                    if old and old["body"] != body and not reference(old["body"]):
                        db.execute("INSERT INTO versions(id,body,weight,saved) VALUES(?,?,?,?)",
                                   (key, old["body"], old["weight"], old["changed"]))
                    changed = now if not old or old["body"] != body else old["changed"]
                    db.execute("INSERT OR REPLACE INTO stars VALUES (?,?,?,?,?,?,?,?)",
                               (key, *values, old["seen"] if old else now, changed))
                for old in previous.values():
                    self._retire(db, old, "retained")
                db.execute("INSERT OR REPLACE INTO clock VALUES('sync',?)", (now,))

    @staticmethod
    def _retire(db, row, state):
        if row["state"] != state and row["state"] != "hidden":
            db.execute("UPDATE stars SET state=? WHERE id=?", (state, row["id"]))

    def list_stars(self, query=""):
        with self.lock, closing(self.open()) as db:
            stamp = db.execute("SELECT value FROM clock WHERE key='sync'").fetchone()
            rows = db.execute("""
                SELECT id,kind,born,weight,state,seen,
                       lower(body) LIKE 'bot personal archive reference [%]' AS ref
                FROM stars WHERE state!='hidden' AND
                (?='' OR instr(lower(body),lower(?)) OR instr(lower(kind),lower(?)))
                ORDER BY born DESC,id""", (query,query,query))
            return {"sync": stamp[0] if stamp else 0, "stars": [dict(r) for r in rows]}

    def detail(self, key):
        with self.lock, closing(self.open()) as db:
            row = db.execute("SELECT * FROM stars WHERE id=? AND state!='hidden'", (key,)).fetchone()
            if not row:
                return None
            history = db.execute("SELECT body,weight,saved FROM versions WHERE id=? ORDER BY seq DESC", (key,))
            return {**dict(row), "history": [dict(v) for v in history if not reference(v["body"])]}

    def forget(self, key):
        with self.lock, closing(self.open()) as db, db:
            if db.execute("DELETE FROM stars WHERE id=?", (key,)).rowcount:
                db.execute("DELETE FROM versions WHERE id=?", (key,))
                db.execute("INSERT OR IGNORE INTO excluded VALUES(?)", (digest(key),))
                return True
            return False
