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
  const storeKey = 'sf-covers-' + S.auth.u;
  // Cover images are base64 data URLs and share the ~5MB localStorage quota
  // with view/queue/import state. If they fill it, not just this save fails —
  // every *other* setItem (saveViewState, saveQueueState) starts throwing
  // silently, which is a latent way to break refresh-restore. So on a quota
  // error, evict the oldest cover(s) to make room and retry, keeping the small
  // critical keys writable. Object keys preserve insertion order, so the first
  // key is the least-recently-added; never evict the one we're setting now.
  let evicted = false;
  while (true) {
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
      S.covers = next;
      if (evicted) toast('Freed space by removing an older custom cover');
      return true;
    } catch (e) {
      const oldest = Object.keys(next).find(k => k !== key);
      if (!oldest) { toast('Could not save — storage is full'); return false; }
      delete next[oldest];
      evicted = true;
    }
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
// 'spotifyPlaylist' deliberately excluded — the modal tab that reached it
// (pasting a Spotify playlist link) is disabled (see components.js
// modalHtml), and excluding it here means a view persisted from before that
// change is rejected wholesale on load instead of being restored and
// immediately re-firing its now-blocked playlist fetch. File-based playlist
// import (UI.importFromFile in ui.js) lands on a normal 'playlist' view now,
// already covered below — it needs no special-casing here.
const VIEW_KINDS = ['home', 'albums', 'album', 'artists', 'artist', 'webartist', 'liked', 'radios', 'shares', 'playlist'];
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
    if (!raw || !raw.view) return;
    // Validate per-entry, not all-or-nothing. The old code rejected the entire
    // saved state (view + stack) if *any* stack entry — or the top view — was a
    // non-restorable kind (e.g. a 'spotifyPlaylist' import preview). That dumped
    // you to Home on refresh even when the page you were actually on (say, a
    // normal playlist) was perfectly restorable but a stray preview sat buried
    // in the back-stack. Now: drop only the bad stack frames, and if the top
    // view itself isn't restorable, fall back to the nearest valid view rather
    // than to Home.
    const stack = (Array.isArray(raw.stack) ? raw.stack : []).filter(v => v && VIEW_KINDS.includes(v.kind));
    if (VIEW_KINDS.includes(raw.view.kind)) {
      S.view = raw.view;
      viewStack = stack;
    } else if (stack.length) {
      S.view = stack.pop();
      viewStack = stack;
    }
  } catch (e) {}
}

/* ================= pending playlist imports (per-user, persisted) ================= */
// Real playlist tracks not downloaded yet — see importPlaylistFromExport and
// UI.addWebToPlaylist in ui.js, graduated into the real playlist (and
// removed from here) by checkImportsAgainstLibrary in search.js once found.
function loadPendingImports() {
  if (!S.auth) { S.pendingImports = {}; return; }
  try { S.pendingImports = JSON.parse(localStorage.getItem('sf-pendingimports-' + S.auth.u)) || {}; } catch (e) { S.pendingImports = {}; }
}
function savePendingImports() {
  if (!S.auth) return;
  try { localStorage.setItem('sf-pendingimports-' + S.auth.u, JSON.stringify(S.pendingImports)); } catch (e) {}
}
