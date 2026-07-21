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

No third-party dependencies — stdlib only, same style as the other small
proxy scripts in this repo (spotify-proxy/server.py, lastfm-proxy/server.py).
"""
import json
import os
import platform
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SCRIPTED_PATH = os.environ.get("SCRIPTED_PATH", "")
PORT = int(os.environ.get("PORT", "8003"))


def run_scripted(link, name):
    # Run from the script's own directory, not this proxy's — a script that
    # assumes it's launched "from cmd, cd'd into its own folder" (relative
    # paths for its own config/output) will silently misbehave if launched
    # with a different cwd, same class of bug seen earlier in this project
    # with a test fixture that wrote its output relative to the wrong cwd.
    workdir = os.path.dirname(SCRIPTED_PATH) or None
    if platform.system() == "Windows":
        cmd = ["powershell", "-ExecutionPolicy", "Bypass", "-File", SCRIPTED_PATH, "-dlink", link, "-dname", name]
    else:
        cmd = [SCRIPTED_PATH, "-dlink", link, "-dname", name]
    subprocess.Popen(cmd, cwd=workdir)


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

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"Scripted proxy on 0.0.0.0:{PORT} (configured: {bool(SCRIPTED_PATH)})")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
