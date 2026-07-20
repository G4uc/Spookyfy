"""Spotify Web API proxy for Spookyfi.

Fetches and caches a Client Credentials access token, then forwards any
request path+query straight through to api.spotify.com with that token
attached. This only ever exposes Spotify's public catalog (search, artists,
albums, tracks) — Client Credentials has no user login and no access to
anyone's Spotify account, playlists, or playback.

Configure via SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET env vars (see the
git-ignored .env file next to docker-compose.yml). If they're unset, every
request answers 503 so the frontend can fail gracefully.

No third-party dependencies — stdlib only, same style as the other small
proxy/mock scripts in this repo (navidrome-win/spookyfi_proxy.py, mock_server.py).
"""
import base64
import json
import os
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CLIENT_ID = os.environ.get("SPOTIFY_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("SPOTIFY_CLIENT_SECRET", "")
API_BASE = "https://api.spotify.com/v1/"
TOKEN_URL = "https://accounts.spotify.com/api/token"
PORT = int(os.environ.get("PORT", "8001"))

_token_lock = threading.Lock()
_token = {"value": None, "expires": 0}


def get_token(force=False):
    with _token_lock:
        if not force and _token["value"] and time.time() < _token["expires"] - 60:
            return _token["value"]
        auth = base64.b64encode(f"{CLIENT_ID}:{CLIENT_SECRET}".encode()).decode()
        req = urllib.request.Request(
            TOKEN_URL,
            data=b"grant_type=client_credentials",
            headers={"Authorization": f"Basic {auth}", "Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read())
        _token["value"] = data["access_token"]
        _token["expires"] = time.time() + data.get("expires_in", 3600)
        return _token["value"]


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        # Force a fresh connection per request rather than relying on this
        # minimal handler's keep-alive/pipelining behavior under concurrent
        # requests (search fires Spotify+Deezer+local search in parallel).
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

    def _forward(self, token):
        target = API_BASE + self.path.lstrip("/")
        req = urllib.request.Request(target, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, resp.read(), resp.headers.get("Content-Type", "application/json")

    def do_GET(self):
        if not CLIENT_ID or not CLIENT_SECRET:
            return self._json(503, {"error": "Spotify not configured (missing SPOTIFY_CLIENT_ID/SECRET)"})
        try:
            token = get_token()
        except Exception:
            return self._json(502, {"error": "Spotify authentication failed"})
        try:
            status, data, ctype = self._forward(token)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                try:
                    status, data, ctype = self._forward(get_token(force=True))
                except Exception:
                    return self._json(502, {"error": "Spotify request failed"})
            else:
                # forward Spotify's own error status/body — e.g. bad params — so
                # it's visible in the browser network tab instead of a blind 502
                status, data, ctype = e.code, e.read(), "application/json"
        except Exception:
            return self._json(502, {"error": "Spotify request failed"})
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"Spotify proxy on 0.0.0.0:{PORT} (configured: {bool(CLIENT_ID and CLIENT_SECRET)})")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
