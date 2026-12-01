"""Simple JSON-file storage (demo). Stands in for Firestore until a later part."""
import json
import threading
from pathlib import Path

DB_FILE = Path(__file__).resolve().parent / "data" / "db.json"
_lock = threading.Lock()
DEFAULTS = {"users": list, "sessions": dict, "profiles": dict, "pets": list, "applications": list}


def _load():
    db = json.loads(DB_FILE.read_text(encoding="utf-8")) if DB_FILE.exists() else {}
    for key, make in DEFAULTS.items():
        db.setdefault(key, make())
    return db


def read():
    with _lock:
        return _load()


def write(change):
    """Run change(db) under a lock. The file is saved only if change() does not raise."""
    with _lock:
        db = _load()
        result = change(db)
        DB_FILE.parent.mkdir(parents=True, exist_ok=True)
        DB_FILE.write_text(json.dumps(db, indent=2), encoding="utf-8")
        return result
