"use strict";
/* ================= player ================= */
const audio = new Audio();
audio.volume = S.volume / 100;
audio.addEventListener('timeupdate', () => {
  S.elapsed = audio.currentTime; S.duration = audio.duration || 0;
  S.progress = S.duration ? (audio.currentTime / S.duration) * 100 : 0;
  if (!S.scrobbled && S.duration > 30 && audio.currentTime > S.duration / 2) {
    S.scrobbled = true;
    const cur = S.queue[S.qi];
    if (cur && cur.id) fetch(subUrl('scrobble', { id: cur.id, submission: 'true' })).catch(() => {});
  }
  tickPlayerBar();
  updateLyricsHighlight();
});
audio.addEventListener('ended', async () => {
  if (S.repeatMode === 'one') { S.scrobbled = false; audio.currentTime = 0; audio.play().catch(() => {}); return; }
  // safety net: if autoplay is on and the pre-fetch didn't land yet, extend now
  if (S.autoplay && S.repeatMode === 'off' && S.qi === S.queue.length - 1) await extendQueue();
  next(true);
});
audio.addEventListener('play', () => { S.isPlaying = true; updatePlayerBar(); });
audio.addEventListener('pause', () => { S.isPlaying = false; updatePlayerBar(); });
let staleRetried = false;
audio.addEventListener('error', async () => {
  if (!audio.src) return; // no track loaded yet — not a real failure
  const cur = S.queue[S.qi];
  if (cur && cur.webKey) {
    // Deezer preview links are short-lived signed URLs — one that sat in a
    // search results list for a while may have expired by the time it's
    // clicked. One silent retry with a freshly-fetched URL before giving up.
    if (!staleRetried) {
      staleRetried = true;
      try {
        const title = (cur.title || '').replace(/\s*\(preview\)$/, '');
        const r = await fetch('/ext/deezer/search?' + new URLSearchParams({ q: `${cur.artist || ''} ${title}`.trim(), limit: 5 })).then(x => x.json());
        const hit = ((r && r.data) || []).find(x => x.preview);
        if (hit) { cur.webKey = hit.preview; cur.streamOverride = hit.preview; audio.src = hit.preview; audio.play().catch(() => {}); return; }
      } catch (e) {}
    }
    audio.pause();
    toast('This preview link expired — try the search again');
  } else if (cur && cur.id) {
    audio.pause();
    toast('Couldn’t play this track');
  }
});

function playQueue(songs, start) {
  // Starting playback elsewhere replaces the old queue, but anything the
  // user had manually queued up (not yet played) shouldn't just vanish —
  // only autoplay's own filler gets thrown away with the rest of the old
  // context.
  const carryOver = S.queue.slice(S.qi + 1).filter(s => !s.viaAutoplay);
  S.origQueue = null;
  if (S.shuffleOn && songs.length > 1) {
    S.origQueue = songs.slice();
    const first = songs[start];
    const rest = songs.filter((x, i) => i !== start);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    S.queue = [first, ...rest, ...carryOver]; S.qi = 0;
  } else {
    S.queue = songs.slice().concat(carryOver); S.qi = start;
  }
  startCurrent();
}
function startCurrent() {
  const cur = S.queue[S.qi];
  if (!cur) return;
  // The current song always sits at index 0 — whatever it skipped past
  // (played through, or jumped over by clicking further down the queue)
  // is dropped for good, not just hidden. Songs after it are untouched.
  if (S.qi > 0) { S.queue.splice(0, S.qi); S.qi = 0; }
  S.scrobbled = false;
  staleRetried = false;
  audio.src = cur.streamOverride || streamUrl(cur.id);
  audio.play().catch(e => console.warn(e));
  setMediaSession(cur);
  pushHistory(cur);
  fetchLyrics(cur);
  // pre-fetch more music while the last queued track plays, so autoplay is gapless
  if (S.autoplay && S.repeatMode === 'off' && S.qi === S.queue.length - 1 && cur.id) extendQueue();
  saveQueueState();
  render();
}

function setMediaSession(cur) {
  document.title = cur ? `${cur.title || cur.name || 'Playing'} · ${cur.artist || ''} — Spookyfi` : 'Spookyfi';
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: cur.title || cur.name || '', artist: cur.artist || '', album: cur.album || '',
      artwork: cur.coverOverride ? [{ src: cur.coverOverride, sizes: '300x300' }] : cur.coverArt ? [{ src: new URL(coverUrl(cur.coverArt, 300), location.origin).href, sizes: '300x300' }] : [],
    });
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', prev);
    navigator.mediaSession.setActionHandler('nexttrack', () => next());
  } catch (e) {}
}
function togglePlay() {
  if (!audio.src) { if (S.queue[S.qi]) startCurrent(); return; } // resume a queue restored from a page reload
  if (audio.paused) audio.play(); else audio.pause();
}
function next(fromEnded) {
  if (!S.queue.length) return;
  if (S.qi + 1 < S.queue.length) { S.qi++; startCurrent(); }
  else if (!fromEnded || S.repeatMode === 'all') { S.qi = 0; startCurrent(); }
}
function prev() {
  // The current song is always index 0 — anything before it was already
  // dropped from the queue, so there's nothing to go back to. Restart it.
  if (!S.queue.length || !S.queue[S.qi]) return;
  audio.currentTime = 0;
}
function toggleShuffle() {
  S.shuffleOn = !S.shuffleOn;
  if (S.shuffleOn) {
    if (S.queue.length > 1) {
      S.origQueue = S.queue.slice();
      const cur = S.queue[S.qi];
      const rest = S.queue.filter((x, i) => i !== S.qi);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      S.queue = [cur, ...rest]; S.qi = 0;
    }
  } else if (S.origQueue) {
    const cur = S.queue[S.qi];
    const idx = S.origQueue.indexOf(cur);
    S.queue = S.origQueue; S.qi = idx >= 0 ? idx : 0; S.origQueue = null;
  }
  saveQueueState();
  updatePlayerBar();
  if (S.queueOpen) render();
}
async function playAlbumId(id) {
  try {
    const r = await sub('getAlbum', { id });
    const songs = (r.album && r.album.song) || [];
    if (songs.length) playQueue(songs, 0);
  } catch (e) { console.warn(e); }
}
function fmt(sec) { sec = Math.round(sec || 0); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
// Navidrome (and the ID3 tags it reads) joins multiple artists with "/" —
// e.g. "The Weeknd/Daft Punk" — display-only, so it reads like a normal list.
function fmtArtist(artist) { return (artist || '').replace(/\//g, ', '); }

async function toggleFavSong(id) {
  const has = S.favSongIds.has(id);
  try { await sub(has ? 'unstar' : 'star', { id }); if (has) S.favSongIds.delete(id); else S.favSongIds.add(id); } catch (e) {}
  // Recolour just this song's hearts in place unless the current view is the
  // Liked Songs list, where the row itself must appear/disappear (full render).
  if (favViewNeedsRerender('song')) render();
  else refreshHearts('song:' + id, S.favSongIds.has(id));
}
// Keeps a web-search "like" and the real library favourite in sync once a
// web result and a local song are known to be the same track — otherwise
// liking a web result only ever touches the client-side likedWeb list, and
// the real library row (e.g. in the "Songs" search section) never reflects
// it, even after the track gets imported and matched locally.
async function syncLocalFav(localSong, liked) {
  if (!localSong || !localSong.id) return;
  const has = S.favSongIds.has(localSong.id);
  if (has === liked) return;
  try {
    await sub(liked ? 'star' : 'unstar', { id: localSong.id });
    if (liked) S.favSongIds.add(localSong.id); else S.favSongIds.delete(localSong.id);
    // Partial recolour instead of render() — this is also called in a loop by
    // webSearch() over every matched liked row, where a full render per row
    // would be wasteful. (On the Liked Songs view, membership is handled by
    // that view's own render path, not this sync.)
    refreshHearts('song:' + localSong.id, liked);
  } catch (e) {}
}
async function toggleFavAlbum(id, ev) {
  if (ev) ev.stopPropagation();
  const has = S.favAlbumIds.has(id);
  try { await sub(has ? 'unstar' : 'star', { albumId: id }); if (has) S.favAlbumIds.delete(id); else S.favAlbumIds.add(id); } catch (e) {}
  // Recolour just this album's hearts in place, except on views whose album
  // list is the starred set (home shelves / Favourites), where the card must
  // appear/disappear.
  if (favViewNeedsRerender('album')) render();
  else refreshHearts('album:' + id, S.favAlbumIds.has(id));
}
