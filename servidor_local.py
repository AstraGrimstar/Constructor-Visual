from __future__ import annotations

from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse
import json
import os
import shutil
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "local-data"
PROJECT_FILE = DATA_DIR / "project.json"
BACKUP_FILE = DATA_DIR / "project-backup.json"
PORT = int(os.environ.get("TALENTBOARD_PORT", "8080"))
MAX_BODY_BYTES = 80 * 1024 * 1024  # 80 MB. Local-only helper, enough for embedded images.


class TalentboardHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        # Local development should always reflect the most recent JS/CSS/JSON.
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def _send_json(self, payload, status=200):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _send_json_file(self, path: Path, missing_payload):
        if not path.exists():
            self._send_json(missing_payload, 404)
            return
        raw = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path == "/__tb_local__/status":
            self._send_json({
                "ok": True,
                "mode": "file",
                "project_exists": PROJECT_FILE.exists(),
                "backup_exists": BACKUP_FILE.exists(),
                "project_bytes": PROJECT_FILE.stat().st_size if PROJECT_FILE.exists() else 0,
            })
            return
        if path == "/__tb_local__/project":
            self._send_json_file(PROJECT_FILE, {"ok": False, "exists": False})
            return
        if path == "/__tb_local__/backup":
            self._send_json_file(BACKUP_FILE, {"ok": False, "exists": False})
            return
        super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path != "/__tb_local__/project":
            self._send_json({"ok": False, "error": "not-found"}, 404)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            self._send_json({"ok": False, "error": "empty-body"}, 400)
            return
        if length > MAX_BODY_BYTES:
            self._send_json({"ok": False, "error": "project-too-large", "limit_bytes": MAX_BODY_BYTES}, 413)
            return

        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json({"ok": False, "error": "invalid-json"}, 400)
            return
        if not isinstance(payload, dict) or not isinstance(payload.get("blocks"), list):
            self._send_json({"ok": False, "error": "invalid-project"}, 400)
            return

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        temp_file = DATA_DIR / ".project.tmp"
        try:
            # Backup is on disk, not inside localStorage, so it does not consume browser quota.
            if PROJECT_FILE.exists():
                shutil.copy2(PROJECT_FILE, BACKUP_FILE)
            temp_file.write_bytes(raw)
            os.replace(temp_file, PROJECT_FILE)
        finally:
            if temp_file.exists():
                try:
                    temp_file.unlink()
                except OSError:
                    pass

        self._send_json({
            "ok": True,
            "mode": "file",
            "bytes": len(raw),
            "project": "local-data/project.json",
            "backup": "local-data/project-backup.json" if BACKUP_FILE.exists() else None,
        })


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), TalentboardHandler)
    threading.Timer(0.7, lambda: webbrowser.open(f"http://127.0.0.1:{PORT}/")).start()
    print(f"Talentboard: http://127.0.0.1:{PORT}/")
    print(f"Constructor: http://127.0.0.1:{PORT}/panel-7f3a91/")
    print(f"Guardado local: {PROJECT_FILE}")
    print("Para cerrar el servidor, presiona Ctrl+C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
