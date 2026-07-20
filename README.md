# Spookyfi 👻

Self-hosted Spotify alternative running on a Raspberry Pi 5, built on top of
[Navidrome](https://www.navidrome.org/) with a custom purple web frontend.

## What's inside

| Piece | What it does |
|---|---|
| `docker-compose.yml` | Runs Navidrome (music server) + nginx (Spookyfi frontend) |
| `webui/index.html` | The Spookyfi single-page app — custom purple/glass UI talking to Navidrome's Subsonic API (home shelves, album & artist pages with bio/"fans also like", global search, playlists, liked songs, in-app radio station management, favourites, queue + lyrics panels, media-key/lock-screen integration, streaming, scrobbling) |
| `nginx/spookyfi.conf` | Serves the frontend at `/ui/` and proxies everything else to Navidrome |

## Setup

1. Put music in `/mnt/media/music` (`Artist/Album/track.mp3` layout works best).
2. `docker compose up -d`
3. Open `http://<host>:4533` once to create the Navidrome admin account.
4. Open `http://<host>:4534` — the Spookyfi UI — and log in with that account.

Port 4533 is stock Navidrome (admin UI), port 4534 is Spookyfi.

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
