# Spookyfi — project notes for Claude

Self-hosted Spotify alternative on a Raspberry Pi 5: Navidrome backend + a
custom purple web frontend, fronted by nginx, exposed via Tailscale Funnel.

## Layout
- `docker-compose.yml` — Navidrome (port 4533) + nginx `spookyfi-ui` (port 4534)
- `webui/index.html` — the Spookyfi single-page app (all UI + logic, no build step)
- `nginx/spookyfi.conf` — serves the frontend at `/ui/`, proxies `/rest`, `/auth`,
  `/app`, `/ext/itunes`, `/ext/deezer` to the right place
- `navidrome/data/` — runtime DB/cache, git-ignored

## Working notes
- `webui/` is live-mounted into nginx, so editing `webui/index.html` needs **no
  restart** — just reload the browser. Only `docker compose` changes or
  `nginx/spookyfi.conf` edits need `docker compose restart spookyfi-ui`.
- `docker` commands need `sudo` here, and the passwordless window expires — if a
  restart is required, ask the user to run it.
- The frontend talks to Navidrome's Subsonic API (`/rest/...`); external catalog
  search proxies through `/ext/itunes` and `/ext/deezer`.

## ALWAYS: push a changelog to git after changes
After completing any change to this project, commit and push to
`origin/main` (https://github.com/G4uc/Spookyfy) without waiting to be asked:

```bash
git add -A && git commit -m "<concise summary of what changed and why>" && git push origin main
```

Write a real changelog-style message (what changed, user-facing effect), not a
generic one. End commit messages with the standard
`Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` trailer.
