# Spookyfi 👻

Self-hosted Spotify alternative running on a Raspberry Pi 5, built on top of
[Navidrome](https://www.navidrome.org/) with a custom purple web frontend.

## What's inside

| Piece | What it does |
|---|---|
| `docker-compose.yml` | Runs Navidrome (music server) + nginx (Spookyfi frontend) |
| `webui/index.html` | The Spookyfi single-page app — custom purple/glass UI talking to Navidrome's Subsonic API (home shelves, album & artist pages, global search, playlists, liked songs, radios, favourites, queue panel, media-key/lock-screen integration, streaming, scrobbling) |
| `nginx/spookyfi.conf` | Serves the frontend at `/ui/` and proxies everything else to Navidrome |

## Setup

1. Put music in `/mnt/media/music` (`Artist/Album/track.mp3` layout works best).
2. `docker compose up -d`
3. Open `http://<host>:4533` once to create the Navidrome admin account.
4. Open `http://<host>:4534` — the Spookyfi UI — and log in with that account.

Port 4533 is stock Navidrome (admin UI), port 4534 is Spookyfi.

## Remote access

Exposed via Tailscale Funnel:

```bash
sudo tailscale funnel --bg --https=443 4534
```

Public URL: `https://<machine>.<tailnet>.ts.net`
