"use strict";
/* ================= search (global) ================= */
let searchTimer = null;
async function doSearch() {
  const q = S.q.trim();
  if (!q) return;
  saveRecentSearch(q);
  webSearch(); // web catalogs load in parallel; renders its section when done
  await refreshLibrarySearch(q);
  render(); refocusSearch();
}
// The "Songs"/"Artists"/"Albums" section of S.searchRes — split out from
// doSearch() so the import poll can refresh it too (it needs to reflect a
// freshly-imported track becoming a real library song, not just update
// webRes's own localSong matching) without re-bumping the recent-searches
// list on every poll tick.
async function refreshLibrarySearch(q) {
  try {
    const r = await sub('search3', { query: q, artistCount: 8, albumCount: 12, songCount: 25 });
    if (S.q.trim() !== q) return; // stale
    S.searchRes = r.searchResult3 || {};
  } catch (e) { S.searchRes = {}; }
}
// Shared fuzzy title/artist matcher — used by webSearch() to flag "already
// in your library" on results, and by checkImportsAgainstLibrary() to
// detect a completed import independently of what's currently on screen.
const normTrack = (t) => (t || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function findLocalMatch(libSongs, title, artist) {
  return libSongs.find(ls => normTrack(ls.title) === normTrack(title)
    && (normTrack(ls.artist).includes(normTrack(artist)) || normTrack(artist).includes(normTrack(ls.artist)))) || null;
}

/* ================= playlist-export import (file/paste -> matched playlist) ================= */
// Minimal CSV line splitter — handles double-quoted fields (with embedded
// commas and "" escaped quotes), which is all an Exportify-style export needs.
function parseCsvLine(line) {
  const out = []; let cur = ''; let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}
// Exportify (and similar tools) join multiple artists on a track into one
// field with ';' (its actual separator — confirmed against a real exported
// CSV) or sometimes ',' or '/'. Taking just the first for matching/searching
// mirrors how webSearch() already only uses x.artists[0].name from Spotify's
// own multi-artist array — a query or fuzzy-match built from the raw
// semicolon-joined blob is noisier than just the primary artist.
function primaryArtist(s) { return (s || '').split(/[;,/]/)[0].trim(); }
// Parses a pasted/uploaded playlist export — an Exportify-style CSV, a plain
// JSON array of track objects, or a manual "Artist - Title" per line — into
// a flat {title, artist, album} list. Column/key names are matched loosely
// (case-insensitive, common synonyms) since export tools vary their exact
// headers, and this never talks to Spotify itself — it just reads whatever
// text the user already exported/pasted, so it isn't subject to the
// Client-Credentials playlist-read restriction (see the "Spotify integration
// gotcha" in CLAUDE.md).
function parsePlaylistExport(text) {
  text = (text || '').trim();
  if (!text) return [];
  if (text[0] === '[') {
    try {
      const arr = JSON.parse(text);
      if (Array.isArray(arr)) {
        return arr.map(o => ({
          title: o.title || o.name || o.track || o['Track Name'] || o.Title || '',
          artist: primaryArtist(o.artist || o.artists || o['Artist Name(s)'] || o['Artist Name'] || o.Artist || ''),
          album: o.album || o['Album Name'] || o.Album || '',
        })).filter(r => r.title);
      }
    } catch (e) { /* not valid JSON — fall through to CSV/plain-text parsing */ }
  }
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  if (lines[0].includes(',')) {
    const rows = lines.map(parseCsvLine);
    const header = rows[0].map(h => h.trim().toLowerCase());
    const findCol = (...names) => header.findIndex(h => names.includes(h));
    const titleCol = findCol('track name', 'title', 'name', 'track');
    const artistCol = findCol('artist name(s)', 'artist name', 'artist', 'artists');
    const albumCol = findCol('album name', 'album');
    if (titleCol >= 0) {
      return rows.slice(1).map(r => ({
        title: (r[titleCol] || '').trim(),
        artist: primaryArtist(artistCol >= 0 ? r[artistCol] : ''),
        album: (albumCol >= 0 ? r[albumCol] : '').trim(),
      })).filter(r => r.title);
    }
  }
  return lines.map(l => {
    const m = l.match(/^(.*?)\s[-–]\s(.*)$/);
    return m ? { title: m[2].trim(), artist: primaryArtist(m[1]), album: '' } : { title: l.trim(), artist: '', album: '' };
  }).filter(r => r.title);
}
// Resolves one {title, artist} row from a playlist export to a real Spotify
// track via /ext/spotify/search — the Search endpoint isn't affected by the
// Playlist Details/Items restriction (see the "Spotify integration gotcha"
// in CLAUDE.md), so this is how a file-imported track that isn't in the
// library yet gets real metadata (same shape webSearch()'s own Spotify
// results use) without ever touching the blocked playlist endpoint or
// running the import script — that only happens if/when the user actually
// clicks to import it. Requires both a title AND artist match (not just the
// top hit) so the wrong song never gets shown/downloaded under the right
// one's name.
async function findSpotifyTrack(title, artist) {
  const q = `${artist ? artist + ' ' : ''}${title}`.trim();
  if (!q) return null;
  try {
    const r = await fetch('/ext/spotify/search?' + new URLSearchParams({ q, type: 'track', limit: 10 })).then(x => x.json());
    const items = (r && r.tracks && r.tracks.items) || [];
    for (const x of items) {
      const artistName = x.artists && x.artists[0] && x.artists[0].name;
      const titleMatch = normTrack(x.name) === normTrack(title);
      const artistMatch = !artist || (artistName && (normTrack(artistName).includes(normTrack(artist)) || normTrack(artist).includes(normTrack(artistName))));
      if (titleMatch && artistMatch) {
        return {
          title: x.name, artist: artistName, album: x.album && x.album.name,
          art: x.album && x.album.images && x.album.images[0] && x.album.images[0].url,
          link: x.external_urls && x.external_urls.spotify,
          dur: Math.round((x.duration_ms || 0) / 1000),
          artistLink: x.artists && x.artists[0] && x.artists[0].external_urls && x.artists[0].external_urls.spotify,
        };
      }
    }
  } catch (e) {}
  return null;
}
// Backfills a 30-second preview for a resolved Spotify track the same way
// webSearch() does for its own results — Spotify's API gives no preview audio
// for new apps, so it's a best-effort Deezer search matched by normTrack
// title equality. Returns null (not an error) if Deezer has nothing or the
// request fails; the row just shows "no preview" like any other web result.
async function findDeezerPreview(title, artist) {
  try {
    const r = await fetch('/ext/deezer/search?' + new URLSearchParams({ q: `${artist ? artist + ' ' : ''}${title}`.trim(), limit: 5 })).then(x => x.json());
    const hit = ((r && r.data) || []).find(x => normTrack(x.title) === normTrack(title) && x.preview);
    return hit ? hit.preview : null;
  } catch (e) { return null; }
}
// Short-lived cache of the *external* Spotify/Deezer responses only, keyed by
// query. Those are the expensive cross-service calls; the library match is
// always recomputed fresh (a live search3 below), so a track imported since
// the last search still shows as "on your server" — the cache never causes a
// stale local-match.
const webSearchCache = new Map(); // normQuery -> { sp, dz, spotifyStatus, ts }
const WEB_SEARCH_TTL = 60000;
async function webSearch() {
  const q = S.q.trim();
  if (!q) return;
  S.webLoading = true; render(); refocusSearch();
  const cacheKey = q.toLowerCase();
  const cached = webSearchCache.get(cacheKey);
  let sp, dz, lib;
  if (cached && Date.now() - cached.ts < WEB_SEARCH_TTL) {
    S.spotifyStatus = cached.spotifyStatus;
    sp = cached.sp; dz = cached.dz;
    lib = await sub('search3', { query: q, artistCount: 0, albumCount: 0, songCount: 100 }).catch(() => null);
  } else {
    S.spotifyStatus = 'ok';
    [sp, dz, lib] = await Promise.all([
      fetch('/ext/spotify/search?' + new URLSearchParams({ q, type: 'track', limit: 10 }))
        .then(r => { if (r.status === 503) { S.spotifyStatus = 'unconfigured'; return null; } if (!r.ok) { S.spotifyStatus = 'error'; return null; } return r.json(); })
        .catch(() => { S.spotifyStatus = 'error'; return null; }),
      fetch('/ext/deezer/search?' + new URLSearchParams({ q, limit: 20 })).then(r => r.json()).catch(() => null),
      sub('search3', { query: q, artistCount: 0, albumCount: 0, songCount: 100 }).catch(() => null),
    ]);
    webSearchCache.set(cacheKey, { sp, dz, spotifyStatus: S.spotifyStatus, ts: Date.now() });
    if (webSearchCache.size > 40) webSearchCache.delete(webSearchCache.keys().next().value);
  }
  if (S.q.trim() !== q) return; // stale response
  const libSongs = (lib && lib.searchResult3 && lib.searchResult3.song) || [];

  // Spotify has much better search relevance and artwork, so it's the primary
  // (and only default) result list. Its API gives no playable preview audio
  // for new apps, so previews are quietly backfilled from a Deezer search —
  // Deezer hits Spotify didn't already cover are held back rather than shown,
  // available on demand via the "Search Deezer too" button.
  const dzByKey = new Map();
  ((dz && dz.data) || []).forEach(x => dzByKey.set(normTrack(x.title) + '|' + normTrack(x.artist && x.artist.name), x));
  const res = [];
  ((sp && sp.tracks && sp.tracks.items) || []).forEach(x => {
    const artistName = x.artists && x.artists[0] && x.artists[0].name;
    const key = normTrack(x.name) + '|' + normTrack(artistName);
    const dzMatch = dzByKey.get(key);
    if (dzMatch) dzByKey.delete(key);
    res.push({
      src: 'Spotify', title: x.name, artist: artistName, album: x.album && x.album.name,
      art: x.album && x.album.images && x.album.images[0] && x.album.images[0].url,
      preview: dzMatch ? dzMatch.preview : null,
      link: x.external_urls && x.external_urls.spotify, dur: Math.round((x.duration_ms || 0) / 1000),
      artistLink: x.artists && x.artists[0] && x.artists[0].external_urls && x.artists[0].external_urls.spotify,
    });
  });
  const extra = [];
  dzByKey.forEach(x => extra.push({
    src: 'Deezer', title: x.title, artist: x.artist && x.artist.name, album: x.album && x.album.title,
    art: x.album && x.album.cover_medium, preview: x.preview, link: x.link, dur: x.duration,
    artistLink: x.artist && x.artist.link,
  }));
  const seen = new Set();
  const dedup = (list) => list.filter(r => {
    if (!r.title) return false;
    const k = (r.title + '|' + (r.artist || '')).toLowerCase();
    if (seen.has(k)) return false; seen.add(k); return true;
  });
  // Spotify-only by default — Deezer-only hits (no Spotify match) are held
  // back in S.dzExtra behind the "Search Deezer too" button rather than
  // shown automatically, unless the user already asked to see them for this
  // same search (S.dzShown stays true across the import poll's background
  // re-searches, so clicking the button doesn't get silently undone a few
  // seconds later).
  if (S.dzShown) {
    S.webRes = dedup(res.concat(extra));
    S.dzExtra = [];
  } else {
    S.webRes = dedup(res);
    S.dzExtra = dedup(extra);
  }
  S.webRes.forEach(r => {
    r.localSong = findLocalMatch(libSongs, r.title, r.artist);
    r.liked = S.likedWeb.some(w => w.link === r.link);
    if (r.localSong) {
      // Catches up a song liked (or sent through .scripted) before it had a
      // local match — the library row's own heart (a separate, real
      // Navidrome favourite) stops looking "unliked" once the two are known
      // to be the same track, and an in-progress import is done once the
      // file it produced is actually found.
      if (r.liked) {
        syncLocalFav(r.localSong, true);
        const rec = S.likedWeb.find(w => w.link === r.link);
        if (rec && !rec.localSong) { rec.localSong = r.localSong; saveLikedWeb(); }
      }
      if (S.importing.has(r.link)) { S.importing.delete(r.link); saveImporting(); }
    }
  });
  S.webLoading = false;
  render(); refocusSearch();
}

/* ================= .scripted import (link + name -> local file) ================= */
// This is purely a fallback safety net now that scripted-proxy reports real
// completion (see processScriptedReports below) — it only controls how long
// a track spins before the UI gives up and offers a retry for a script that
// never reports anything at all (crashed silently, older non-reporting
// version, etc). 60s base regardless of the song's own length (even a
// 1-minute track gets the full 60s — short songs aren't necessarily faster
// to fetch/convert), +30s for every 2 minutes beyond a 3-minute song.
function importTimeoutMs(durationSec) {
  const minutes = (durationSec || 180) / 60;
  const extra = Math.max(0, minutes - 3);
  return 60000 + 30000 * Math.ceil(extra / 2);
}
// One-off freshness check — used right before firing a new download (the 5s
// poll below might not have caught up yet if the file landed moments ago)
// so a track already in the library never gets queued a second time.
async function findAlreadyLocal(title, artist) {
  try {
    const r = await sub('search3', { query: title, artistCount: 0, albumCount: 0, songCount: 10 });
    return findLocalMatch((r.searchResult3 && r.searchResult3.song) || [], title, artist);
  } catch (e) { return null; }
}
// If `link` is tracked as a not-yet-downloaded track in any playlist's
// S.pendingImports list (see importPlaylistFromExport/UI.addWebToPlaylist in
// ui.js), adds `match` (the now-confirmed local song) to that real playlist
// and removes the pending entry. Shared by the poll below and by the
// pre-flight recheck in startImport/importPlaylistTracks.
async function graduatePendingLink(link, match) {
  for (const pid of Object.keys(S.pendingImports)) {
    const list = S.pendingImports[pid] || [];
    if (!list.some(t => t.link === link)) continue;
    try { await sub('updatePlaylist', { playlistId: pid, songIdToAdd: match.id }); } catch (e) {}
    S.pendingImports[pid] = list.filter(t => t.link !== link);
    savePendingImports();
    await loadSidebar();
    if (S.view.kind === 'playlist' && S.view.playlist.id === pid) loadView();
    return;
  }
}
async function startImport(s) {
  if (!s.link || s.localSong || S.importing.has(s.link)) return;
  // Flip the row to the spinner *before* any network round-trip. The old order
  // awaited findAlreadyLocal (a search3 call) first and only touched
  // S.importing afterwards, so the caller's render() ran while S.importing was
  // still empty — the spinner didn't appear until the next 5s poll tick, which
  // read to the user as a ~5s "nothing happens" delay on the click.
  S.importing.set(s.link, Date.now() + importTimeoutMs(s.dur));
  saveImporting();
  ensureImportPoll();
  render();
  // Now do the "already in the library?" check in the background — if it's
  // already there, undo the optimistic spinner and never fire the download,
  // preserving the no-duplicate-downloads guarantee.
  const already = await findAlreadyLocal(s.title, s.artist);
  if (already) {
    s.localSong = already;
    S.importing.delete(s.link);
    saveImporting();
    await graduatePendingLink(s.link, already);
    render();
    return;
  }
  const name = (s.artist ? s.artist + ' - ' : '') + (s.title || 'track');
  importTrack(s.link, name).then((r) => {
    if (!r.ok) { S.importing.delete(s.link); saveImporting(); toast('Import failed to start'); render(); }
  }).catch(() => { S.importing.delete(s.link); saveImporting(); toast('Import failed to start'); render(); });
}
// Finds every place a link might carry its own title/artist metadata — a
// liked-web record, a currently-rendered web row, or a playlist's pending
// import — independent of whether it's still tracked in S.importing (a link
// keeps these references even after its own timeout has already given up).
function findTrackRefsByLink(link) {
  const likedRec = (S.likedWeb || []).find(w => w.link === link);
  const webItem = (S.webRes || []).find(r => r.link === link);
  let pendingTrack = null;
  for (const pid of Object.keys(S.pendingImports)) {
    const hit = (S.pendingImports[pid] || []).find(t => t.link === link);
    if (hit) { pendingTrack = hit; break; }
  }
  return { likedRec, webItem, pendingTrack };
}
// Looks a link up against the library right now and, if found, applies the
// match everywhere it's referenced and graduates any pending playlist entry.
// Shared by the periodic poll (checkImportsAgainstLibrary) and by an
// immediate recheck the moment the script reports success
// (processScriptedReports) — the latter doesn't require the link to still
// be in S.importing, since the metadata it needs lives independently in
// S.webRes/S.likedWeb/S.pendingImports. Returns the matched song, or null.
async function resolveLinkAgainstLibrary(link) {
  const { likedRec, webItem, pendingTrack } = findTrackRefsByLink(link);
  const title = (likedRec && likedRec.title) || (webItem && webItem.title) || (pendingTrack && pendingTrack.title);
  const artist = (likedRec && likedRec.artist) || (webItem && webItem.artist) || (pendingTrack && pendingTrack.artist);
  if (!title) return null;
  const match = await findAlreadyLocal(title, artist);
  if (!match) return null;
  S.importing.delete(link);
  saveImporting();
  if (webItem) webItem.localSong = match;
  if (likedRec) {
    syncLocalFav(match, true);
    if (!likedRec.localSong) { likedRec.localSong = match; saveLikedWeb(); }
  }
  await graduatePendingLink(link, match);
  return match;
}
// Looks each pending import up by its own title/artist directly — unlike
// webSearch()'s matching (a side effect of whatever's currently typed in
// the search box), this doesn't depend on being on the search view at all,
// or on the box still holding the same query you liked/imported from. Without
// this, checking progress from the Liked Songs page (where the pending
// import also shows a spinner) never resolved: nothing was re-querying the
// library for it unless you happened to still be on the exact search that
// started it.
// Returns how many links it actually resolved (matched into the library) so
// the poll can render only when a row really flipped, instead of every tick.
async function checkImportsAgainstLibrary() {
  if (!S.importing.size) return 0;
  let resolved = 0;
  for (const link of [...S.importing.keys()]) {
    if (await resolveLinkAgainstLibrary(link)) resolved++;
  }
  return resolved;
}
// Fetches and clears whatever completion reports scripted-proxy has queued
// (see /reports in scripted-proxy/server.py) — either its own read of the
// script's subprocess exit code, or an explicit POST /report from a custom
// script. A "failed" report ends the guessing immediately (no need to wait
// out the full timeout for something already known to be dead). A "success"
// report triggers an *immediate* library recheck (resolveLinkAgainstLibrary)
// rather than waiting for the next scheduled tick — and does this even if
// this link's own timeout already expired and gave up tracking it (the
// title/artist it needs live independently in S.webRes/S.likedWeb/
// S.pendingImports, not in S.importing). If Navidrome hasn't scanned the
// file in yet, it re-arms a short extra window so the next couple of ticks
// keep trying instead of silently going back to "not downloaded" until
// something is clicked again.
// Removes `link` from the active playlist-import batch (if any) once it's
// resolved one way or the other, recording a failure reason when given one.
// Called from every place a link can finish: the immediate synchronous
// resolutions inside importPlaylistTracks itself, a "failed" report, a
// successful library match, and a timeout — see each call site below.
function markBatchResolved(link, failInfo) {
  const batch = S.playlistImportBatch;
  if (!batch || !batch.links.has(link)) return;
  batch.links.delete(link);
  if (failInfo) batch.failed.push(failInfo);
}
async function processScriptedReports() {
  let reports;
  try {
    const r = await fetch('/ext/scripted/reports').then(x => x.json());
    reports = (r && r.reports) || [];
  } catch (e) { return; }
  if (!reports.length) return;
  for (const rep of reports) {
    if (rep.status === 'failed') {
      const wasTracked = S.importing.delete(rep.link);
      if (wasTracked) saveImporting();
      const { likedRec, webItem, pendingTrack } = findTrackRefsByLink(rep.link);
      const name = (webItem && webItem.title) || (likedRec && likedRec.title) || (pendingTrack && pendingTrack.title) || 'Track';
      const errText = rep.error || 'unknown error';
      toast(`"${name}" import failed — ${errText}`);
      markBatchResolved(rep.link, { name, error: errText });
      continue;
    }
    const match = await resolveLinkAgainstLibrary(rep.link);
    if (!match) {
      S.importing.set(rep.link, Date.now() + 20000); // not scanned in yet — keep trying a bit longer
      saveImporting();
      ensureImportPoll();
    } else {
      markBatchResolved(rep.link);
    }
  }
  render();
}
// Runs every few seconds while something is importing, so a row flips from
// loading to "already on your server" on its own once Navidrome's file
// watcher scans the new track in — no manual re-search needed, and no
// requirement to be sitting on any particular page. Also times out anything
// still unmatched past its own deadline (see importTimeoutMs), reverting its
// row back to the download icon so it can be retried rather than spinning
// forever. Stops itself once nothing is left importing.
let importPollTimer = null;
function ensureImportPoll() {
  if (importPollTimer || !S.importing.size) return;
  importPollTimer = setInterval(async () => {
    if (!S.importing.size) { clearInterval(importPollTimer); importPollTimer = null; return; }
    await processScriptedReports();
    const now = Date.now();
    let timedOut = false;
    S.importing.forEach((deadline, link) => {
      if (now > deadline) {
        S.importing.delete(link);
        timedOut = true;
        const name = ((S.webRes || []).find(r => r.link === link) || (S.likedWeb || []).find(w => w.link === link) || {}).title || 'Track';
        toast(`"${name}" import timed out — try again`);
        markBatchResolved(link, { name, error: 'timed out (no response from the script)' });
      }
    });
    if (timedOut) saveImporting();
    // Only re-render when something visibly changed (a row matched into the
    // library, or a track timed out). The old code rendered every tick
    // unconditionally AND, on the search view, re-ran webSearch() +
    // refreshLibrarySearch() every 5s — which flashed the whole list to
    // "Searching…", dropped typing focus, closed open menus, and re-created
    // the spinner SVG from 0° so it visibly stuttered. That re-search was
    // redundant: resolveLinkAgainstLibrary (via checkImportsAgainstLibrary)
    // already flips the existing S.webRes rows to their local match without
    // needing to be on the search view, so a gated render is enough.
    const resolved = await checkImportsAgainstLibrary();
    if (resolved || timedOut) render();
  }, 5000);
}
function refocusSearch() {
  const el = document.getElementById('sf-search');
  if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
}

/* recent searches (per user) */
function loadRecentSearches() {
  if (!S.auth) return [];
  try { return JSON.parse(localStorage.getItem('sf-recent-' + S.auth.u)) || []; } catch (e) { return []; }
}
function saveRecentSearch(q) {
  if (!S.auth || q.length < 3) return;
  const ql = q.toLowerCase();
  // collapse typing prefixes ("da" -> "daft punk") into one entry
  let arr = loadRecentSearches().filter(x => { const xl = x.toLowerCase(); return xl !== ql && !ql.startsWith(xl) && !xl.startsWith(ql); });
  arr.unshift(q);
  if (arr.length > 10) arr.length = 10;
  localStorage.setItem('sf-recent-' + S.auth.u, JSON.stringify(arr));
}
function removeRecentSearch(q) {
  if (!S.auth) return;
  const arr = loadRecentSearches().filter(x => x !== q);
  localStorage.setItem('sf-recent-' + S.auth.u, JSON.stringify(arr));
}
