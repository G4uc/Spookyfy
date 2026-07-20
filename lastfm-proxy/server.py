"""Last.fm API proxy for Spookyfi.

Forwards read-only catalog methods (artist.getinfo, artist.getsimilar, etc.)
to ws.audioscrobbler.com with LASTFM_APIKEY attached server-side, so the
frontend never needs the key. No user auth, no session tokens, no writes —
this only ever surfaces public artist bios/images/similar-artist data for
artists the web-search results mention, whether or not they're in the
local library.

Configure via LASTFM_APIKEY (same key already used by Navidrome's own
ND_LASTFM_APIKEY, see the git-ignored .env file next to docker-compose.yml).
If unset, every request answers 503 so the frontend can fail gracefully.

No third-party dependencies — stdlib only, same style as spotify-proxy/server.py.
"""
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API_KEY = os.environ.get("LASTFM_APIKEY", "")
API_BASE = "https://ws.audioscrobbler.com/2.0/"
PORT = int(os.environ.get("PORT", "8002"))


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        # Force a fresh connection per request rather than relying on this
        # minimal handler's keep-alive/pipelining behavior under concurrent
        # requests (artist page fires this alongside a Spotify lookup).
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

    def do_GET(self):
        if not API_KEY:
            return self._json(503, {"error": "Last.fm not configured (missing LASTFM_APIKEY)"})
        parsed = urllib.parse.urlsplit(self.path)
        params = dict(urllib.parse.parse_qsl(parsed.query))
        params["api_key"] = API_KEY
        params["format"] = "json"
        target = API_BASE + "?" + urllib.parse.urlencode(params)
        try:
            with urllib.request.urlopen(target, timeout=15) as resp:
                status, data = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            # forward Last.fm's own error status/body (e.g. unknown artist)
            # so it's visible in the browser network tab instead of a blind 502
            status, data = e.code, e.read()
        except Exception:
            return self._json(502, {"error": "Last.fm request failed"})
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"Last.fm proxy on 0.0.0.0:{PORT} (configured: {bool(API_KEY)})")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
