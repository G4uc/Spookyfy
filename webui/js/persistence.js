"use strict";
/* ================= per-user prefs & persistence ================= */
function loadPrefs() {
  if (!S.auth) return;
  try {
    const p = JSON.parse(localStorage.getItem('sf-prefs-' + S.auth.u));
    if (p) { if (typeof p.volume === 'number') S.volume = p.volume; S.muted = !!p.muted; if (typeof p.autoplay === 'boolean') S.autoplay = p.autoplay; }
  } catch (e) {}
  audio.volume = S.volume / 100; audio.muted = S.muted;
}
function savePrefs() {
  if (S.auth) localStorage.setItem('sf-prefs-' + S.auth.u, JSON.stringify({ volume: S.volume, muted: S.muted, autoplay: S.autoplay }));
}
function loadHistory() {
  if (!S.auth) { S.history = []; return; }
  try { S.history = JSON.parse(localStorage.getItem('sf-history-' + S.auth.u)) || []; } catch (e) { S.history = []; }
}
function pushHistory(song) {
  if (!S.auth || !song || !song.id) return; // only real library tracks (not web previews)
  S.history = (S.history || []).filter(s => s.id !== song.id);
  S.history.unshift({ id: song.id, title: song.title, artist: song.artist, album: song.album, albumId: song.albumId, artistId: song.artistId, coverArt: song.coverArt, duration: song.duration });
  if (S.history.length > 10) S.history.length = 10;
  localStorage.setItem('sf-history-' + S.auth.u, JSON.stringify(S.history));
}

/* ================= queue persistence (per-user, 24h idle expiry) ================= */
const QUEUE_TTL_MS = 24 * 60 * 60 * 1000;
function saveQueueState() {
  if (!S.auth) return;
  try {
    if (S.queue.length) localStorage.setItem('sf-queue-' + S.auth.u, JSON.stringify({ queue: S.queue, qi: S.qi, savedAt: Date.now() }));
    else localStorage.removeItem('sf-queue-' + S.auth.u);
  } catch (e) {}
}
function loadQueueState() {
  if (!S.auth) return;
  const key = 'sf-queue-' + S.auth.u;
  try {
    const raw = JSON.parse(localStorage.getItem(key));
    if (!raw || !Array.isArray(raw.queue) || !raw.queue.length) return;
    if (Date.now() - (raw.savedAt || 0) > QUEUE_TTL_MS) { localStorage.removeItem(key); return; } // idle too long — drop it
    S.queue = raw.queue;
    S.qi = Math.min(Math.max(raw.qi || 0, 0), S.queue.length - 1);
    const cur = S.queue[S.qi];
    if (cur) S.duration = cur.duration || 0; // show total time before playback resumes
  } catch (e) {}
}

/* ================= custom covers (per-user, persisted) ================= */
function loadCovers() {
  if (!S.auth) { S.covers = {}; return; }
  try { S.covers = JSON.parse(localStorage.getItem('sf-covers-' + S.auth.u)) || {}; } catch (e) { S.covers = {}; }
}
function saveCoverEntry(kind, id, dataUrl) {
  if (!S.auth) return true;
  const key = kind + ':' + id;
  const next = { ...S.covers };
  if (dataUrl) next[key] = dataUrl; else delete next[key];
  try {
    localStorage.setItem('sf-covers-' + S.auth.u, JSON.stringify(next));
    S.covers = next;
    return true;
  } catch (e) {
    toast('Could not save — storage is full');
    return false;
  }
}
function customCover(kind, id) { return (S.covers || {})[kind + ':' + id] || null; }

/* ================= liked web songs (per-user, persisted) ================= */
// Web-search results aren't real library songs, so they can't go through
// Subsonic's starred-songs API — this is a separate client-side list, shown
// as its own section on the Liked Songs page.
function loadLikedWeb() {
  if (!S.auth) { S.likedWeb = []; return; }
  try { S.likedWeb = JSON.parse(localStorage.getItem('sf-likedweb-' + S.auth.u)) || []; } catch (e) { S.likedWeb = []; }
}
function saveLikedWeb() {
  if (!S.auth) return;
  try { localStorage.setItem('sf-likedweb-' + S.auth.u, JSON.stringify(S.likedWeb)); } catch (e) {}
}

/* ================= liked playlists (per-user, persisted) ================= */
// Subsonic has no "star a playlist" API, so the ♥ on a playlist page is a
// purely client-side favourite, same storage style as liked web songs. Keyed
// by 'nd:<id>' for a local Navidrome playlist or 'sp:<id>' for an imported
// Spotify one, so the two id spaces never collide.
function loadLikedPlaylists() {
  if (!S.auth) return new Set();
  try { return new Set(JSON.parse(localStorage.getItem('sf-likedpl-' + S.auth.u)) || []); } catch (e) { return new Set(); }
}
function saveLikedPlaylists(set) {
  if (!S.auth) return;
  try { localStorage.setItem('sf-likedpl-' + S.auth.u, JSON.stringify([...set])); } catch (e) {}
}

/* ================= in-progress .scripted imports (per-user, persisted) ================= */
// Survives a refresh while a track is mid-import — cleared once a search
// finds the resulting local file, or once its own deadline passes without
// one (see webSearch()/ensureImportPoll()/importTimeoutMs() in search.js).
// Stored as link -> deadline ms so the timeout survives a refresh too.
function loadImporting() {
  if (!S.auth) { S.importing = new Map(); return; }
  try { S.importing = new Map(JSON.parse(localStorage.getItem('sf-importing-' + S.auth.u)) || []); } catch (e) { S.importing = new Map(); }
}
function saveImporting() {
  if (!S.auth) return;
  try { localStorage.setItem('sf-importing-' + S.auth.u, JSON.stringify([...S.importing])); } catch (e) {}
}

/* ================= shown public playlists (per-user, persisted) ================= */
function loadShownPublicIds() {
  if (!S.auth) return new Set();
  try { return new Set(JSON.parse(localStorage.getItem('sf-shownpl-' + S.auth.u)) || []); } catch (e) { return new Set(); }
}
function saveShownPublicIds(ids) {
  if (!S.auth) return;
  try { localStorage.setItem('sf-shownpl-' + S.auth.u, JSON.stringify([...ids])); } catch (e) {}
}

/* ================= last-view persistence (per-user) ================= */
// Lets a refresh land you back where you were instead of always on Home.
// Search is deliberately never persisted — it's a transient overlay, not a
// place you'd want to reopen to an empty box.
const VIEW_KINDS = ['home', 'albums', 'album', 'artists', 'artist', 'webartist', 'liked', 'radios', 'shares', 'playlist'];
// 'spotifyPlaylist' isn't in VIEW_KINDS above — a *live* one (pasted link)
// would just re-fire its now-blocked playlist fetch on restore, so those are
// rejected outright. A *file-imported* one (v.fileImport, see
// UI.importFromFile in ui.js) is fine to restore though — its tracks live in
// S.filePlaylists (persisted separately), not fetched from Spotify at all —
// so it gets a special-cased pass here instead of blanket exclusion.
function isValidView(v) { return !!v && (v.kind === 'spotifyPlaylist' ? !!v.fileImport : VIEW_KINDS.includes(v.kind)); }
function saveViewState() {
  if (!S.auth) return;
  let view = S.view;
  if (view.kind === 'search') view = S.searchReturn || { kind: 'home', nav: 'home' };
  const stack = (viewStack || []).filter(v => v.kind !== 'search');
  try { localStorage.setItem('sf-view-' + S.auth.u, JSON.stringify({ view, stack, savedAt: Date.now() })); } catch (e) {}
}
function loadViewState() {
  if (!S.auth) return;
  try {
    const raw = JSON.parse(localStorage.getItem('sf-view-' + S.auth.u));
    if (!raw || !isValidView(raw.view)) return;
    if (!Array.isArray(raw.stack) || !raw.stack.every(isValidView)) return;
    S.view = raw.view;
    viewStack = raw.stack;
  } catch (e) {}
}

/* ================= file-based playlist imports (per-user, persisted) ================= */
// See UI.importFromFile/importPlaylistFromExport in ui.js — each entry is the
// same shape as a live-fetched S.spotifyPl, so it survives a refresh and
// shows up in the sidebar without needing to re-upload/paste the export.
function loadFilePlaylists() {
  if (!S.auth) { S.filePlaylists = []; return; }
  try { S.filePlaylists = JSON.parse(localStorage.getItem('sf-fileplaylists-' + S.auth.u)) || []; } catch (e) { S.filePlaylists = []; }
}
function saveFilePlaylists() {
  if (!S.auth) return;
  try { localStorage.setItem('sf-fileplaylists-' + S.auth.u, JSON.stringify(S.filePlaylists)); } catch (e) {}
}
