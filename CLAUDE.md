# Spookyfi — project notes for Claude

Self-hosted Spotify alternative on a Raspberry Pi 5: Navidrome backend + a
custom purple web frontend, fronted by nginx, exposed via Tailscale Funnel.

## Layout
- `docker-compose.yml` — Navidrome (port 4533) + nginx `spookyfi-ui` (port 4534)
- `webui/index.html` — the Spookyfi single-page app (all UI + logic, no build step)
- `nginx/spookyfi.conf` — serves the frontend at `/ui/`, proxies `/rest`, `/auth`,
  `/app`, `/ext/itunes`, `/ext/deezer` to the right place
- `navidrome/data/` — runtime DB/cache, git-ignored
- `.env` — git-ignored, holds `LASTFM_APIKEY`/`LASTFM_SECRET` (see below). Never
  commit this file or paste real keys into a place that gets committed.
- `navidrome-win/` — git-ignored local Windows dev setup (see below)

## What's implemented (webui/index.html)
Spotify-style pages: Home (recently played, "Made for you", "More like
<artist>", your playlists, recently-added/favourite album shelves), album and
artist detail pages (artist page has bio with expand/collapse and a "Fans
also like" shelf from `getArtistInfo2`), unified library+web search with
recent-search history, Liked Songs, playlists (create/rename/delete/add/
remove songs, all via in-app UI), in-app radio-station management
(create/edit/delete, admin-only), a song ⋯ context menu (favourite, queue,
radio, share, download, add to playlist), a queue side panel, and a lyrics
side panel (synced line-by-line when available via the lyrics plugin, plain
text fallback, empty state otherwise). Autoplay keeps similar music playing
when the queue ends; "Start radio" seeds a fresh queue from any song/album/
artist. All of it talks to Navidrome's Subsonic/OpenSubsonic API — no
backend code of our own, the whole app is this one HTML file.

## Recommendation/plugin dependencies (see README "Recommendations")
These are server-side, not code changes here — the frontend already calls
the right endpoints and just does something better once these exist:
- **Last.fm agent** — `.env` with `LASTFM_APIKEY`/`LASTFM_SECRET`, read by
  `docker-compose.yml` via `${LASTFM_APIKEY:-}`. Lights up `getSimilarSongs2`,
  `getTopSongs`, `getArtistInfo2` (bio/images/similar artists).
- **ListenBrainz Daily/Weekly Jams** — `navidrome-listenbrainz-daily-playlist`
  plugin; its output playlists are auto-detected by name (regex match on
  "daily jams|weekly jams|weekly exploration|discover") and shown in the
  Home "Made for you" shelf.
- **Lyrics** — [navidrome-lyrics-plugin](https://github.com/J0R6IT0/navidrome-lyrics-plugin)
  (`.ndp` + `ND_PLUGINS_ENABLED`). The UI calls `getLyricsBySongId` first
  (structured/synced), falls back to legacy `getLyrics` (plain text), then
  shows an empty state — all three paths work with or without the plugin
  installed, so this is optional, not a hard dependency.
- **AudioMuse-AI** (later, bigger lift) — sonic-analysis alternative to
  Last.fm, same endpoints (`ND_AGENTS=audiomuseai`), zero frontend changes.

## Working notes (Pi)
- `webui/` is live-mounted into nginx, so editing `webui/index.html` needs **no
  restart** — just reload the browser. Only `docker compose` changes or
  `nginx/spookyfi.conf` edits need `docker compose restart spookyfi-ui`.
- `docker` commands need `sudo` here, and the passwordless window expires — if a
  restart is required, ask the user to run it.
- The frontend talks to Navidrome's Subsonic API (`/rest/...`); external catalog
  search proxies through `/ext/itunes` and `/ext/deezer`.

## Local Windows dev setup (`navidrome-win/`, git-ignored)
For testing without the Pi:
- `navidrome.exe` — real Navidrome binary; run with `ND_MUSICFOLDER`/
  `ND_DATAFOLDER` pointed at `music-test/` (a small generated tagged-WAV
  library, also git-ignored) and `ND_LASTFM_APIKEY`/`ND_LASTFM_SECRET` from
  `.env` if testing recommendations. Listens on 4533.
- `spookyfi_proxy.py` — minimal Python stand-in for `nginx/spookyfi.conf`:
  serves `webui/index.html` at `/` and proxies `/rest`, `/auth`, `/app`,
  `/ext/itunes`, `/ext/deezer` to Navidrome. Listens on 4534 (matches the Pi's
  port numbering).
- `mock_server.py` — a fully fake backend (no real Navidrome needed) with an
  in-memory library, playlists, radios, similar-songs, and lyrics fixtures —
  useful for fast UI iteration and browser-based testing. Login `test`/`test`.
  Listens on 4599. This is the one to reach for when verifying a UI change
  end-to-end before touching the real stack.

## ALWAYS: push a changelog to git after changes
After completing any change to this project, commit and push to
`origin/main` (https://github.com/G4uc/Spookyfy) without waiting to be asked:

```bash
git add -A && git commit -m "<concise summary of what changed and why>" && git push origin main
```

Write a real changelog-style message (what changed, user-facing effect), not a
generic one. End commit messages with the standard
`Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` trailer.

Never `git add`/commit `.env`, `navidrome-win/`, or `music-test/` — they're
git-ignored on purpose (secrets and local-only test fixtures).
