# Spookyfi 👻

Self-hosted Spotify alternative running on a Raspberry Pi 5, built on top of
[Navidrome](https://www.navidrome.org/) with a custom purple web frontend.

## What's inside

| Piece | What it does |
|---|---|
| `docker-compose.yml` | Runs Navidrome (music server) + a Spotify proxy + nginx (Spookyfi frontend) |
| `webui/` | The Spookyfi single-page app — custom purple/glass UI talking to Navidrome's Subsonic API (home shelves, album & artist pages with bio/"fans also like", global search across your library + Spotify + Deezer, playlists, liked songs, in-app radio station management, favourites, queue + lyrics panels, media-key/lock-screen integration, streaming, scrobbling). No build step: `index.html` + `css/styles.css` + plain `js/*.js` files loaded as ordered classic scripts |
| `nginx/spookyfi.conf` | Serves the frontend at `/ui/`, proxies `/ext/spotify`, `/ext/deezer` and `/ext/lastfm`, and sends everything else to Navidrome |
| `spotify-proxy/` | Tiny stdlib-only Python service: gets a Spotify Client Credentials token and forwards catalog requests (search, artists, albums) with it attached — no user login, no access to any Spotify account |
| `lastfm-proxy/` | Tiny stdlib-only Python service: forwards artist bio/similar-artist lookups to Last.fm with the API key attached, so web-search artists who aren't in your library still get a proper profile page |

## Setup

1. Put music in `/mnt/media/music` (`Artist/Album/track.mp3` layout works
   best). Different path or ports? Edit `settings.conf` — see below — rather
   than `docker-compose.yml` directly.
2. `./up.sh`
3. Open `http://<host>:4533` once to create the Navidrome admin account.
4. Open `http://<host>:4534` — the Spookyfi UI — and log in with that account.

Port 4533 is stock Navidrome (admin UI), port 4534 is Spookyfi.

### `settings.conf`

Non-secret, shared config (music library path, host ports, the track-import
script path) lives in `settings.conf` at the project root, not hardcoded in
`docker-compose.yml`. It's committed to git with working defaults, so a
fresh clone needs no setup.

`docker-compose.yml` falls back to these same defaults on its own
(`${MUSIC_DIR:-/mnt/media/music}` etc.), so it works even if this file is
never touched. But a bare `docker compose up -d` **ignores** `settings.conf`
— it's not the magic `.env` filename compose auto-loads — so a changed value
silently has no effect unless you run:

```bash
./up.sh
```

which sources both `settings.conf` and `.env` into the shell before calling
`docker compose up -d`. Don't use `docker compose --env-file settings.conf
up -d` instead — `--env-file` *replaces* the default `.env` lookup rather
than adding to it, which silently drops `SPOTIFY_CLIENT_ID`/
`SPOTIFY_CLIENT_SECRET`/`LASTFM_APIKEY`/`LASTFM_SECRET` (they live in `.env`,
not `settings.conf`) and breaks Spotify/Last.fm. **Always re-run `./up.sh`
after a `git pull`**, not just `docker compose restart` — changed bind-mount
sources (like `SCRIPTED_PATH`) only take effect on container recreation, not
a plain restart.

## Recommendations ("the algorithm")

The UI has autoplay (queue ends → similar songs keep playing), per-song/artist/album
radio, and a "Made for you" home shelf. They get smarter in three steps:

1. **Last.fm key** (5 min, biggest win): get a free API key at https://www.last.fm/api,
   then create a git-ignored `.env` file next to `docker-compose.yml`:
   ```
   LASTFM_APIKEY=your-key
   LASTFM_SECRET=your-secret
   ```
   and restart (`docker compose up -d`). Never commit the key — the repo is public.
   Similar songs, artist radio, and artist "Popular" light up instantly. Until then,
   autoplay falls back to same-artist / random library tracks.
2. **Discover Weekly**: make a ListenBrainz account, put the token in Navidrome
   (Settings → Scrobbling), tag the library with MusicBrainz Picard, set
   `ND_PLUGINS_ENABLED: "true"` and install the
   [listenbrainz-daily-playlist plugin](https://github.com/kgarner7/navidrome-listenbrainz-daily-playlist)
   (`.ndp` into `/data/plugins`, needs Navidrome ≥ 0.63).
   Daily Jams / Weekly Jams / Weekly Exploration playlists appear on Home under
   "Made for you" automatically.
3. **Sonic analysis** (optional, later): [AudioMuse-AI](https://github.com/NeptuneHub/AudioMuse-AI)
   + its Navidrome plugin (`ND_AGENTS=audiomuseai`) answers the same endpoints from
   actual audio analysis — no UI changes needed. Needs a Pi 5 with 8 GB RAM.
4. **Lyrics** (synced, Spotify-style panel in the UI): install the
   [navidrome-lyrics-plugin](https://github.com/J0R6IT0/navidrome-lyrics-plugin)
   (`.ndp` into `/data/plugins`, needs Navidrome ≥ 0.63) — it fetches lyrics from
   LRCLIB and other providers. Set `ND_PLUGINS_ENABLED: "true"`, add the plugin
   name to `LyricsPriority` in its config, restart, then enable it in the admin
   Plugins page. The UI's lyrics panel (mic icon in the player bar) shows synced,
   line-by-line lyrics when available, plain text otherwise, or a friendly empty
   state if nothing was found for that track.

## Web search (Spotify + Deezer)

The search page's "From the web" section queries Spotify (for relevance and
artwork — iTunes used to return junk like movies for generic queries) and
Deezer (for playable 30-second previews, since Spotify's API gives none to
new apps). Matching tracks get merged so a Spotify hit shows Deezer's preview
when one exists; the rest just link out to Spotify/YouTube. Artist pages also
pull a better photo from Spotify when available.

Needs a free Spotify app: create one at https://developer.spotify.com/dashboard
(Client Credentials flow — no redirect URI, no user login, no access to
anyone's account or playlists), then add to the git-ignored `.env`:
```
SPOTIFY_CLIENT_ID=your-id
SPOTIFY_CLIENT_SECRET=your-secret
```
and `docker compose up -d`. Without it, web search silently falls back to
Deezer-only results.

Spotify's Developer Mode (as of Feb 2026) caps `limit` at 10 per search
request and no longer returns related-artists, top-tracks-by-artist,
genres, or popularity for new apps — the frontend already works within
those limits, just don't raise the `limit` param past 10 if you touch
`webSearch()` in `webui/index.html`, or Spotify returns a 400.

Clicking an artist name anywhere in search results opens an in-app profile
page rather than sending you to Spotify. If that artist is already in your
library it's the full local artist page (albums, radio, etc.); otherwise
it's a lighter page backed by Last.fm (bio, listener count, "Fans also
like") with a Spotify-sourced photo when available, plus a "View catalog"
button that re-runs the search so you can still find/play their tracks.
This needs the same Last.fm key as the Recommendations section above —
without it, that page just shows the photo/name with no bio.

## Radio stations

Managed entirely from the app now — sign in as an admin, go to **Radios**, and
use "Add station" or the ⋯ menu on any station to edit/delete. No need to go
through the Navidrome admin UI anymore.

## Remote access

Exposed via Tailscale Funnel:

```bash
sudo tailscale funnel --bg --https=443 4534
```

Public URL: `https://<machine>.<tailnet>.ts.net`
