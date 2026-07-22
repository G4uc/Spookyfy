"""Spotify Web API proxy for Spookyfi.

Fetches and caches a Client Credentials access token, then forwards any
request path+query straight through to api.spotify.com with that token
attached. This only ever exposes Spotify's public catalog (search, artists,
albums, tracks, and *public* playlists) — Client Credentials has no user
login and no access to anyone's private account data or playback.

Besides the raw pass-through it serves one convenience endpoint:
  GET /playlist?id=<id|url|uri>
    → fetches a public playlist's metadata + all track pages and returns a
      flat normalized track list ({name, tracks:[{title,artist,album,art,
      link,dur,...}]}) matching the shape the webui's web-search rows use.
      Private playlists answer 404 (they'd need Spotify user OAuth).

Configure via SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET env vars (see the
git-ignored .env file next to docker-compose.yml). If they're unset, every
request answers 503 so the frontend can fail gracefully.

No third-party dependencies — stdlib only, same style as the other small
proxy/mock scripts in this repo (navidrome-win/spookyfi_proxy.py, mock_server.py).
"""
import base64
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CLIENT_ID = os.environ.get("SPOTIFY_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("SPOTIFY_CLIENT_SECRET", "")
API_BASE = "https://api.spotify.com/v1/"
TOKEN_URL = "https://accounts.spotify.com/api/token"
PORT = int(os.environ.get("PORT", "8001"))

_token_lock = threading.Lock()
_token = {"value": None, "expires": 0}

# Cache of search-query -> YouTube videoId so repeat clicks are instant and we
# don't hammer YouTube. No API key needed: we fetch the public results page and
# pull the first videoId out of the embedded ytInitialData JSON.
_yt_lock = threading.Lock()
_yt_cache = {}
_YT_ID_RE = re.compile(r'"videoId":"([\w-]{11})"')


def resolve_youtube(query):
    key = query.strip().lower()
    if not key:
        return None
    with _yt_lock:
        if key in _yt_cache:
            return _yt_cache[key]
    url = "https://www.youtube.com/results?" + urllib.parse.urlencode(
        {"search_query": query, "hl": "en", "sp": "EgIQAQ%3D%3D"}  # sp filter = videos only
    )
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                      "(KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        "Cookie": "CONSENT=YES+cb; SOCS=CAI",  # skip the EU consent interstitial
    })
    vid = None
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            html = resp.read().decode("utf-8", "replace")
        m = _YT_ID_RE.search(html)
        if m:
            vid = m.group(1)
    except Exception:
        vid = None
    with _yt_lock:
        _yt_cache[key] = vid
        if len(_yt_cache) > 500:
            _yt_cache.clear()
            _yt_cache[key] = vid
    return vid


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


def extract_playlist_id(raw):
    """Accept a bare id, an open.spotify.com/playlist/<id> URL, or a
    spotify:playlist:<id> URI and return just the id (or None)."""
    raw = (raw or "").strip()
    if not raw:
        return None
    m = re.search(r"playlist[/:]([A-Za-z0-9]+)", raw)
    if m:
        return m.group(1)
    if re.fullmatch(r"[A-Za-z0-9]+", raw):
        return raw
    return None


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

    def _api_json(self, api_path):
        """GET api.spotify.com/v1/<api_path> as parsed JSON, refreshing the
        token once on a 401."""
        target = API_BASE + api_path.lstrip("/")

        def hit(token):
            req = urllib.request.Request(target, headers={"Authorization": f"Bearer {token}"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.loads(resp.read())

        try:
            return hit(get_token())
        except urllib.error.HTTPError as e:
            if e.code == 401:
                return hit(get_token(force=True))
            raise

    def _passthru_error(self, e):
        # forward Spotify's own status/body (bad id, private playlist, etc.)
        # so it's visible in the browser network tab, not a blind 502
        body = e.read()
        self.send_response(e.code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _playlist(self, pid):
        """Fetch a public playlist's metadata + all track pages, and return a
        flat normalized track list in the same shape the webui's web-search
        rows already use — so the frontend can render it with webListHtml and
        run the import script per track. Public playlists only (Client
        Credentials has no user scope); private ones answer 404 from Spotify."""
        meta_q = urllib.parse.urlencode({"fields": "id,name,owner(display_name),images,tracks(total)"})
        try:
            meta = self._api_json(f"playlists/{pid}?{meta_q}")
        except urllib.error.HTTPError as e:
            return self._passthru_error(e)
        except Exception:
            return self._json(502, {"error": "Spotify request failed"})

        tracks = []
        offset = 0
        while True:
            page_q = urllib.parse.urlencode({
                "offset": offset, "limit": 100,
                "fields": "items(track(name,duration_ms,external_urls,artists(name,external_urls),album(name,images))),next",
            })
            try:
                page = self._api_json(f"playlists/{pid}/tracks?{page_q}")
            except urllib.error.HTTPError as e:
                if offset == 0:
                    return self._passthru_error(e)
                break  # partial page failure — return what we have
            except Exception:
                break
            for it in (page.get("items") or []):
                t = it.get("track") or {}
                if not t.get("name"):
                    continue  # skip removed/unavailable/local-file entries
                arts = t.get("artists") or []
                imgs = ((t.get("album") or {}).get("images")) or []
                tracks.append({
                    "src": "Spotify",
                    "title": t.get("name"),
                    "artist": arts[0]["name"] if arts else "",
                    "artistLink": ((arts[0].get("external_urls") or {}).get("spotify")) if arts else None,
                    "album": (t.get("album") or {}).get("name"),
                    "art": imgs[0]["url"] if imgs else None,
                    "link": (t.get("external_urls") or {}).get("spotify"),
                    "dur": round((t.get("duration_ms") or 0) / 1000),
                })
            if not page.get("next"):
                break
            offset += 100
            if offset > 5000:
                break  # safety cap for pathologically large playlists

        return self._json(200, {
            "id": pid,
            "name": meta.get("name") or "Spotify playlist",
            "owner": (meta.get("owner") or {}).get("display_name"),
            "image": ((meta.get("images") or [{}])[0].get("url")) if meta.get("images") else None,
            "total": (meta.get("tracks") or {}).get("total"),
            "tracks": tracks,
        })

    def do_GET(self):
        # YouTube exact-video resolver — independent of Spotify config.
        if self.path.startswith("/__yt"):
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            q = (qs.get("q") or [""])[0]
            vid = resolve_youtube(q)
            if vid:
                return self._json(200, {"videoId": vid, "url": "https://www.youtube.com/watch?v=" + vid})
            return self._json(404, {"error": "no video found"})
        if not CLIENT_ID or not CLIENT_SECRET:
            return self._json(503, {"error": "Spotify not configured (missing SPOTIFY_CLIENT_ID/SECRET)"})
        # Convenience endpoint (not a raw Spotify path): fetch + normalize a
        # whole public playlist so the frontend gets one flat track list.
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/playlist":
            qs = urllib.parse.parse_qs(parsed.query)
            pid = extract_playlist_id((qs.get("id") or [""])[0])
            if not pid:
                return self._json(400, {"error": "missing or invalid playlist id/url"})
            return self._playlist(pid)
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
