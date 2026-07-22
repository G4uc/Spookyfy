#!/bin/bash
# Brings the stack up with settings.conf actually applied — `docker compose
# up -d` alone ignores settings.conf (it's not the magic `.env` filename
# compose auto-loads), so MUSIC_DIR/SCRIPTED_PATH/ports silently fall back
# to their committed defaults otherwise. Run this instead, both for
# first-time setup and after every `git pull` (settings.conf or
# docker-compose.yml may have changed, and changed bind-mount sources like
# SCRIPTED_PATH need a recreate, not just a restart, to take effect).
#
# Sourcing both files into the shell (rather than `docker compose
# --env-file settings.conf`) matters: --env-file REPLACES the default .env
# lookup rather than adding to it, which would silently drop
# SPOTIFY_CLIENT_ID/SPOTIFY_CLIENT_SECRET/LASTFM_APIKEY/LASTFM_SECRET (they
# live in .env, not settings.conf) and break Spotify/Last.fm.
set -e
cd "$(dirname "$0")"
set -a
source settings.conf
[ -f .env ] && source .env
set +a
docker compose up -d
