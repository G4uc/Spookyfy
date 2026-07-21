"use strict";
/* ================= search (global) ================= */
let searchTimer = null;
async function doSearch() {
  const q = S.q.trim();
  if (!q) return;
  saveRecentSearch(q);
  webSearch(); // web catalogs load in parallel; renders its section when done
  try {
    const r = await sub('search3', { query: q, artistCount: 8, albumCount: 12, songCount: 25 });
    if (S.q.trim() !== q) return; // stale
    S.searchRes = r.searchResult3 || {};
  } catch (e) { S.searchRes = {}; }
  render(); refocusSearch();
}
async function webSearch() {
  const q = S.q.trim();
  if (!q) return;
  S.webLoading = true; render(); refocusSearch();
  S.spotifyStatus = 'ok';
  const [sp, dz, lib] = await Promise.all([
    fetch('/ext/spotify/search?' + new URLSearchParams({ q, type: 'track', limit: 10 }))
      .then(r => { if (r.status === 503) { S.spotifyStatus = 'unconfigured'; return null; } if (!r.ok) { S.spotifyStatus = 'error'; return null; } return r.json(); })
      .catch(() => { S.spotifyStatus = 'error'; return null; }),
    fetch('/ext/deezer/search?' + new URLSearchParams({ q, limit: 20 })).then(r => r.json()).catch(() => null),
    sub('search3', { query: q, artistCount: 0, albumCount: 0, songCount: 100 }).catch(() => null),
  ]);
  if (S.q.trim() !== q) return; // stale response
  const libSongs = (lib && lib.searchResult3 && lib.searchResult3.song) || [];
  const norm = (t) => (t || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const findLocal = (title, artist) => libSongs.find(ls => norm(ls.title) === norm(title)
    && (norm(ls.artist).includes(norm(artist)) || norm(artist).includes(norm(ls.artist))));

  // Spotify has much better search relevance and artwork, so it's the primary
  // (and only default) result list. Its API gives no playable preview audio
  // for new apps, so previews are quietly backfilled from a Deezer search —
  // Deezer hits Spotify didn't already cover are held back rather than shown,
  // available on demand via the "Search Deezer too" button.
  const dzByKey = new Map();
  ((dz && dz.data) || []).forEach(x => dzByKey.set(norm(x.title) + '|' + norm(x.artist && x.artist.name), x));
  const res = [];
  ((sp && sp.tracks && sp.tracks.items) || []).forEach(x => {
    const artistName = x.artists && x.artists[0] && x.artists[0].name;
    const key = norm(x.name) + '|' + norm(artistName);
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
  // Merge Spotify + Deezer into one list so results still show when a track is
  // on only one service (or when Spotify is unreachable). Spotify-sourced rows
  // keep their real Spotify link; Deezer-only rows are shown too (YouTube-only).
  S.webRes = dedup(res.concat(extra));
  S.dzExtra = [];
  S.dzShown = true;
  S.webRes.forEach(r => {
    r.localSong = findLocal(r.title, r.artist) || null;
    r.liked = S.likedWeb.some(w => w.link === r.link);
  });
  S.webLoading = false;
  render(); refocusSearch();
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
