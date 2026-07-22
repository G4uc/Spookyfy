"""Track-import proxy for Spookyfi.

Runs a locally-configured script against a Spotify track link + display name
so the web-search "Liked Songs" heart can trigger a real import instead of
just a client-side toggle. Configure via the SCRIPTED_PATH env var, set in
settings.conf — like MUSIC_DIR there, the committed value is just whichever
machine last edited the file, and needs its own real path per machine
(Windows dev box vs the Pi each point at a different real script). If it's
unset, every request answers 503 so the frontend can fail gracefully.

Invocation is OS-aware since the script is launched differently depending on
where this proxy itself runs:
  - Windows (local dev, run directly with `python server.py`): `powershell
    -ExecutionPolicy Bypass -File SCRIPTED_PATH -dlink <link> -dname <name>`
    — the configured script is a PowerShell (.ps1) script there, so it has
    to run through powershell.exe itself rather than being executed
    directly; note that -File hard-requires SCRIPTED_PATH to end in .ps1.
  - Anything else (the Linux container on the Pi): `SCRIPTED_PATH -dlink
    <link> -dname <name>` directly — requires the script to be executable
    (`chmod +x`) with a valid shebang line.
Args are always passed as a list (never through a shell), so track names
with quotes/backticks/etc. from the catalog can't inject shell commands.

Completion reporting (GET /reports, POST /report): the webui polls GET
/reports every few seconds to learn a track actually succeeded or failed,
instead of guessing via a client-side timeout + re-searching the library.
Reports show up two ways, and either is enough:
  - Automatically, from this process's own view of the subprocess's exit
    code (0 = success, anything else = failed) — needs no changes to the
    script at all.
  - Explicitly, if the script itself calls POST /report with a JSON body
    {"link": "<the exact -dlink value>", "status": "success"|"failed",
    "error": "<optional short reason>"} once it's actually done. Worth
    doing if the script's own exit code isn't reliable (many PowerShell
    scripts exit 0 unless they explicitly `exit 1`) or if it wants to
    report before the whole process tree has fully wound down. Called
    directly against this proxy (e.g. http://localhost:8003/report on the
    same machine the script runs on) — no auth, matching /download.

No third-party dependencies — stdlib only, same style as the other small
proxy scripts in this repo (spotify-proxy/server.py, lastfm-proxy/server.py).
"""
import json
import os
import platform
import queue
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SCRIPTED_PATH = os.environ.get("SCRIPTED_PATH", "")
PORT = int(os.environ.get("PORT", "8003"))
# Per-track hard cap so one stuck import can't wedge the whole serial queue.
SCRIPTED_TIMEOUT = int(os.environ.get("SCRIPTED_TIMEOUT", "900"))

# Completion reports the webui polls (GET /reports, which pops and clears
# this list) so it knows a track actually succeeded or failed instead of
# guessing via a client-side timeout + re-searching the library. Populated
# two ways: automatically, from this process's own subprocess exit code
# below (works with zero changes to the script); and/or explicitly, if the
# script itself calls POST /report — useful since a script can know things
# an exit code can't (e.g. many PowerShell scripts exit 0 unless they
# explicitly `exit 1`, so an explicit report is more reliable than relying
# on the code alone). Whichever arrives, first or at all, is fine — the
# webui only acts on it if the track is still something it's tracking.
_reports_lock = threading.Lock()
_reports = []


def _add_report(link, status, error=None):
    with _reports_lock:
        _reports.append({"link": link, "status": status, "error": error, "ts": time.time()})

# Imports run through a single background worker so they execute strictly one
# at a time, no matter how fast requests arrive. The webui's "Like all" /
# "Cloud Download all" buttons enqueue a whole playlist at once, and even a
# single Pi shouldn't try to run dozens of yt-dlp/ffmpeg jobs concurrently —
# the POST just enqueues and returns immediately, the worker drains the queue.
_import_q = queue.Queue()


def _import_worker():
    while True:
        link, name = _import_q.get()
        try:
            # Run from the script's own directory, not this proxy's — a script
            # that assumes it's launched "cd'd into its own folder" (relative
            # paths for its own config/output) misbehaves under a different cwd.
            workdir = os.path.dirname(SCRIPTED_PATH) or None
            if platform.system() == "Windows":
                cmd = ["powershell", "-ExecutionPolicy", "Bypass", "-File", SCRIPTED_PATH, "-dlink", link, "-dname", name]
            else:
                # Positional args via bash, not -dlink/-dname flags — confirmed
                # 2026-07-22 as the invocation that actually works for the
                # real script on the Pi.
                cmd = ["bash", SCRIPTED_PATH, link, name]
            result = subprocess.run(cmd, cwd=workdir, timeout=SCRIPTED_TIMEOUT)  # wait → next only after this finishes
            if result.returncode == 0:
                _add_report(link, "success")
            else:
                _add_report(link, "failed", f"script exited with code {result.returncode}")
        except subprocess.TimeoutExpired:
            _add_report(link, "failed", f"timed out after {SCRIPTED_TIMEOUT}s")
        except Exception as e:
            _add_report(link, "failed", str(e))
        finally:
            _import_q.task_done()


threading.Thread(target=_import_worker, daemon=True).start()


def run_scripted(link, name):
    _import_q.put((link, name))


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        self.send_header("Connection", "close")
        super().end_headers()
        self.close_connection = True

    def _json(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path == "/report":
            length = int(self.headers.get("Content-Length") or 0)
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except Exception:
                return self._json(400, {"error": "invalid JSON body"})
            link = (body.get("link") or "").strip()
            status = body.get("status")
            if not link or status not in ("success", "failed"):
                return self._json(400, {"error": "link and status ('success' or 'failed') are required"})
            _add_report(link, status, body.get("error"))
            return self._json(202, {"ok": True})
        if self.path != "/download":
            return self._json(404, {"error": "not found"})
        if not SCRIPTED_PATH:
            return self._json(503, {"error": "not configured (missing SCRIPTED_PATH)"})
        length = int(self.headers.get("Content-Length") or 0)
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self._json(400, {"error": "invalid JSON body"})
        link = body.get("link")
        name = body.get("name")
        if not link or not name:
            return self._json(400, {"error": "link and name are required"})
        try:
            run_scripted(link, name)
        except Exception:
            return self._json(500, {"error": "failed to start import"})
        return self._json(202, {"ok": True})

    def do_GET(self):
        if self.path == "/reports":
            with _reports_lock:
                out = _reports[:]
                _reports.clear()
            return self._json(200, {"reports": out})
        return self._json(404, {"error": "not found"})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"Scripted proxy on 0.0.0.0:{PORT} (configured: {bool(SCRIPTED_PATH)})")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
