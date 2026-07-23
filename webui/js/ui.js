"use strict";
/* ================= UI actions ================= */
// Fire the import script for every Spotify-linked track in a list, one at a
// time (awaited in order; the scripted-proxy also serializes server-side, so
// a whole playlist never spawns a swarm of concurrent downloads — the script
// itself can only run one song at a time). With {like:true} each track is
// also added to the client-side Liked Songs list — this is what the playlist
// "Like" and "Cloud Download" buttons call. Skips (rather than re-firing)
// any track already mid-import elsewhere (S.importing, keyed by link), and
// re-checks the library fresh right before firing each one (findAlreadyLocal
// in search.js) in case it landed since this list was last rendered — either
// way, the same track never gets downloaded twice.
async function importPlaylistTracks(tracks, opts) {
  opts = opts || {};
  const list = (tracks || []).filter(t => t && t.link && t.src === 'Spotify' && !t.localSong);
  if (!list.length) { toast('No importable Spotify tracks here'); return; }
  // Drives the persistent progress banner (render.js) instead of a string of
  // toasts that overwrite each other and get missed entirely on a long
  // playlist — this is what was silently "doing nothing" from the user's
  // perspective on a 124-track import versus a 14-track one, even though
  // individual failures were being reported, just too fast/easy to miss.
  const batch = { total: list.length, links: new Set(list.map(t => t.link)), failed: [], expanded: false };
  S.playlistImportBatch = batch;
  let started = 0, skipped = 0, failed = 0, alreadyLocal = 0;
  for (const t of list) {
    const name = (t.artist ? t.artist + ' - ' : '') + (t.title || 'track');
    if (opts.like && !S.likedWeb.some(w => w.link === t.link)) {
      S.likedWeb.unshift({ link: t.link, title: t.title, artist: t.artist, album: t.album, art: t.art, dur: t.dur, src: t.src, artistLink: t.artistLink, preview: t.preview });
      t.liked = true;
    }
    if (S.importing.has(t.link)) { skipped++; markBatchResolved(t.link); render(); continue; }
    const already = await findAlreadyLocal(t.title, t.artist);
    if (already) {
      t.localSong = already;
      await graduatePendingLink(t.link, already);
      alreadyLocal++;
      markBatchResolved(t.link);
      render(); // row flips to the checkmark/cloud right away, not just at the end
      continue;
    }
    S.importing.set(t.link, Date.now() + importTimeoutMs(t.dur));
    render(); // row flips to the spinner right away, before waiting on the POST below
    try {
      const r = await importTrack(t.link, name);
      if (!r.ok) {
        S.importing.delete(t.link); failed++;
        markBatchResolved(t.link, { name, error: `couldn't start (HTTP ${r.status})` });
        render(); continue;
      }
    } catch (e) {
      S.importing.delete(t.link); failed++;
      markBatchResolved(t.link, { name, error: "couldn't reach the import service" });
      render(); continue;
    }
    // Left in batch.links — it's now queued server-side; markBatchResolved
    // fires later from processScriptedReports/the poll timeout once its
    // actual outcome (success or failure) is known.
    started++;
    saveImporting();
    render();
  }
  ensureImportPoll();
  if (opts.like) saveLikedWeb();
  render();
  const parts = [];
  if (started) parts.push(`${started} queued`);
  if (alreadyLocal) parts.push(`${alreadyLocal} already downloaded`);
  if (skipped) parts.push(`${skipped} already in progress`);
  if (failed) parts.push(`${failed} failed to start`);
  toast(parts.length ? parts.join(', ') : 'Nothing to import');
}
// Matches a parsed export list (parsePlaylistExport in search.js) against the
// real library with the same fuzzy title/artist matcher web search uses to
// flag "already in your library". Creates a real Navidrome playlist
// immediately with whatever matched (so it plays, looks, and behaves exactly
// like any other playlist right away — rename/public-private/delete all just
// work via the existing playlist menu); everything else is resolved to real
// Spotify metadata (+ a best-effort Deezer preview) via findSpotifyTrack/
// findDeezerPreview — the Search endpoint, unlike Playlist Details/Items,
// still works (see the "Spotify integration gotcha" in CLAUDE.md) — and
// tracked in S.pendingImports[playlistId] rather than downloaded right away.
// Nothing runs the import script until the user presses Cloud Download (or a
// row's own icon) on the resulting playlist page.
async function importPlaylistFromExport(name, rows, isPublic) {
  toast(`Matching ${rows.length} track${rows.length === 1 ? '' : 's'} against your library…`);
  const matchedIds = [];
  const pending = [];
  for (const row of rows) {
    let songs = [];
    try {
      const r = await sub('search3', { query: row.title, artistCount: 0, albumCount: 0, songCount: 10 });
      songs = (r.searchResult3 && r.searchResult3.song) || [];
    } catch (e) {}
    const local = findLocalMatch(songs, row.title, row.artist);
    if (local) { matchedIds.push(local.id); continue; }
    const sp = await findSpotifyTrack(row.title, row.artist);
    if (!sp || !sp.link) continue; // not in the library and not on Spotify either — nothing to show
    pending.push({
      src: 'Spotify', title: sp.title, artist: sp.artist, album: sp.album, art: sp.art, artistLink: sp.artistLink,
      link: sp.link, dur: sp.dur, preview: await findDeezerPreview(sp.title, sp.artist),
    });
  }
  if (!matchedIds.length && !pending.length) { toast(`None of ${rows.length} tracks were found in your library or on Spotify`); return; }
  let created;
  try {
    await sub('createPlaylist', { name });
    await loadSidebar();
    created = S.playlists.find(p => p.name === name);
    if (created) await sub('updatePlaylist', { playlistId: created.id, public: !!isPublic }).catch(() => {});
  } catch (e) { toast('Could not create playlist'); return; }
  if (!created) { toast('Playlist created, but could not add tracks'); return; }
  for (const id of matchedIds) {
    await sub('updatePlaylist', { playlistId: created.id, songIdToAdd: id }).catch(() => {});
  }
  await loadSidebar();
  if (pending.length) {
    S.pendingImports[created.id] = pending;
    savePendingImports();
  }
  toast(`Created "${name}" — ${matchedIds.length}/${rows.length} already in your library${pending.length ? `, ${pending.length} not downloaded yet` : ''}`);
  UI.openPlaylist(created);
}
const UI = {
  toggleSidebar: () => {
    if (isOverlay()) { S.sidebarOpen = !S.sidebarOpen; syncSidebar(); }
    else { S.sidebarCollapsed = !S.sidebarCollapsed; render(); }
  },
  closeSidebar: () => { S.sidebarOpen = false; syncSidebar(); },
  toggleAlbums: () => { S.albumsExpanded = !S.albumsExpanded; render(); },
  togglePlaylists: () => { S.playlistsExpanded = !S.playlistsExpanded; render(); },
  toggleAccount: () => { S.accountOpen = !S.accountOpen; render(); },
  toggleGenre: (g) => { const i = S.activeGenres.indexOf(g); if (i >= 0) S.activeGenres.splice(i, 1); else S.activeGenres.push(g); render(); },
  toggleQueue: () => { S.queueOpen = !S.queueOpen; S.menu = null; if (S.queueOpen) S.lyricsOpen = false; render(); },
  toggleLyrics: () => {
    S.lyricsOpen = !S.lyricsOpen;
    S.menu = null;
    if (S.lyricsOpen) {
      S.queueOpen = false;
      const cur = S.queue[S.qi];
      if (cur && (!S.lyrics || S.lyrics.songId !== cur.id)) fetchLyrics(cur);
    }
    render();
  },
  seekLyric: (startMs) => { if (audio.duration) audio.currentTime = startMs / 1000; },
  openNowPlaying: () => {
    if (!S.queue[S.qi]) return;
    S.nowPlayingOpen = true;
    S.lyricsOpen = false;
    const cur = S.queue[S.qi];
    if (cur && (!S.lyrics || S.lyrics.songId !== cur.id)) fetchLyrics(cur);
    render();
  },
  closeNowPlaying: () => { S.nowPlayingOpen = false; render(); },
  toggleBio: () => { S.bioExpanded = !S.bioExpanded; render(); },
  jumpQueue: (i) => { S.qi = i; startCurrent(); },
  queueMenu: (i, ev) => { ev.stopPropagation(); S.menu = { kind: 'queue', i, x: ev.clientX, y: ev.clientY }; renderMenuLayer(); },
  queueFavSong: (i) => { const s = S.queue[i]; S.menu = null; renderMenuLayer(); if (s && s.id) toggleFavSong(s.id); },
  queueShare: async (i) => {
    const s = S.queue[i]; S.menu = null; render();
    if (!s || !s.id) return;
    try {
      const r = await sub('createShare', { id: s.id });
      const url = r.shares && r.shares.share && r.shares.share[0] && r.shares.share[0].url;
      if (url) copyText(url, 'Share link copied'); else toast('Could not create share');
    } catch (e) { toast('Sharing not available'); }
  },
  queueDownload: (i) => { const s = S.queue[i]; S.menu = null; render(); if (s && s.id) triggerDownload(downloadUrl(s.id), (s.artist ? s.artist + ' - ' : '') + (s.title || 'track')); },
  queueAddToPlaylist: async (plId, i) => {
    const s = S.queue[i]; S.menu = null; render();
    if (!s || !s.id) return;
    try { await sub('updatePlaylist', { playlistId: plId, songIdToAdd: s.id }); await loadSidebar(); } catch (e) { console.warn(e); }
    render();
  },
  queueNewPlaylist: (i) => { S.menu = null; S.modal = { type: 'create', addSong: S.queue[i], public: false }; render(); const el = document.getElementById('sf-modal-input'); if (el) el.focus(); },
  toggleModalPublic: () => {
    if (!S.modal) return;
    S.modal.public = !S.modal.public;
    const isPublic = S.modal.public;
    // Update the toggle's DOM in place instead of a full render() — a
    // render() rebuilds the modal's <input>, wiping out whatever name the
    // user had already typed since it isn't tracked in S until submit.
    const track = document.getElementById('sf-pub-track');
    const thumb = document.getElementById('sf-pub-thumb');
    const iconOff = document.getElementById('sf-pub-icon-off');
    const iconOn = document.getElementById('sf-pub-icon-on');
    if (track) track.style.background = isPublic ? 'oklch(60% 0.2 340)' : 'oklch(30% 0.03 320)';
    if (thumb) thumb.style.left = isPublic ? '21px' : '3px';
    if (iconOff) iconOff.setAttribute('stroke', isPublic ? 'oklch(50% 0.02 320)' : '#fff');
    if (iconOn) iconOn.setAttribute('stroke', isPublic ? '#fff' : 'oklch(50% 0.02 320)');
  },
  setModalTab: (tab) => { if (S.modal) S.modal.tab = tab; render(); },
  togglePublicPlaylistShown: (id) => {
    const shown = loadShownPublicIds();
    if (shown.has(id)) shown.delete(id); else shown.add(id);
    saveShownPublicIds(shown);
    render();
  },
  removeFromQueue: (i) => {
    S.menu = null;
    if (i < 0 || i >= S.queue.length) { render(); return; }
    const wasCurrent = i === S.qi;
    S.queue.splice(i, 1);
    if (!S.queue.length) { S.qi = -1; audio.pause(); audio.removeAttribute('src'); S.isPlaying = false; }
    else if (wasCurrent) { if (S.qi >= S.queue.length) S.qi = S.queue.length - 1; startCurrent(); }
    else if (i < S.qi) { S.qi--; }
    saveQueueState();
    render();
  },
  songMenu: (i, ev) => { ev.stopPropagation(); S.menu = { kind: 'song', i, x: ev.clientX, y: ev.clientY }; renderMenuLayer(); },
  webMenu: (i, ev) => { ev.stopPropagation(); S.menu = { kind: 'websong', i, x: ev.clientX, y: ev.clientY }; renderMenuLayer(); },
  plMenu: (ev) => { ev.stopPropagation(); S.menu = { kind: 'playlist', x: ev.clientX, y: ev.clientY }; renderMenuLayer(); },
  menuFavSong: (i) => { const s = S.ctx[i]; S.menu = null; renderMenuLayer(); if (s) toggleFavSong(s.id); },
  shareSong: async (i) => {
    const s = S.ctx[i]; S.menu = null; render();
    if (!s) return;
    try {
      const r = await sub('createShare', { id: s.id });
      const url = r.shares && r.shares.share && r.shares.share[0] && r.shares.share[0].url;
      if (url) copyText(url, 'Share link copied'); else toast('Could not create share');
    } catch (e) { toast('Sharing not available'); }
  },
  downloadSong: (i) => { const s = S.ctx[i]; S.menu = null; render(); if (s) triggerDownload(downloadUrl(s.id), (s.artist ? s.artist + ' - ' : '') + (s.title || 'track')); },
  menuPlayWebLocal: (i) => { S.menu = null; UI.playWebLocal(i); },
  shareWeb: (i) => {
    const s = (S.webRes || [])[i]; S.menu = null; render();
    if (!s) return;
    const link = s.link || ('https://www.youtube.com/results?search_query=' + encodeURIComponent((s.artist || '') + ' ' + s.title));
    copyText(link, 'Track link copied');
  },
  downloadWeb: (i) => { const s = (S.webRes || [])[i]; S.menu = null; render(); if (s && s.preview) triggerDownload(s.preview, (s.artist ? s.artist + ' - ' : '') + (s.title || 'preview') + ' (preview)'); },
  openYouTube: async (artist, title) => {
    S.menu = null;
    const query = ((artist || '') + ' ' + (title || '')).trim();
    if (!query) return;
    const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query);
    const w = window.open('about:blank', '_blank'); // open synchronously so it isn't popup-blocked
    try {
      const r = await fetch('/ext/yt/resolve?' + new URLSearchParams({ q: query }));
      const j = r.ok ? await r.json() : null;
      const dest = (j && j.url) || searchUrl;
      if (w) w.location = dest; else window.open(dest, '_blank');
    } catch (e) {
      if (w) w.location = searchUrl; else window.open(searchUrl, '_blank');
    }
  },
  closeMenu: () => { S.menu = null; renderMenuLayer(); },
  closeModal: () => { S.modal = null; S.cropState = null; S.coverTarget = null; render(); },
  toggleImportBatchDetails: () => { if (S.playlistImportBatch) S.playlistImportBatch.expanded = !S.playlistImportBatch.expanded; render(); },
  dismissImportBatch: () => { S.playlistImportBatch = null; render(); },
  pickCover: (kind, id) => {
    S.coverTarget = { kind, id };
    const el = document.getElementById('sf-cover-file');
    if (el) el.click();
  },
  cropImgReady: () => { clampCropOffset(); applyCropTransform(); },
  cropDragStart: (ev) => {
    ev.preventDefault();
    const startX = ev.clientX, startY = ev.clientY;
    const begin = { x: S.cropState.offsetX, y: S.cropState.offsetY };
    const move = (e) => {
      S.cropState.offsetX = begin.x + (e.clientX - startX);
      S.cropState.offsetY = begin.y + (e.clientY - startY);
      clampCropOffset();
      applyCropTransform();
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  },
  cropZoom: (v) => { S.cropState.scale = Number(v) / 100; clampCropOffset(); applyCropTransform(); },
  removeCover: () => {
    if (S.coverTarget) saveCoverEntry(S.coverTarget.kind, S.coverTarget.id, null);
    S.modal = null; S.cropState = null; S.coverTarget = null;
    render();
    toast('Custom cover removed');
  },
  saveCrop: () => {
    const g = cropGeometry();
    const img = document.getElementById('sf-crop-img');
    if (!g || !img || !S.coverTarget) { S.modal = null; S.cropState = null; S.coverTarget = null; render(); return; }
    const left = (g.fw - g.effW) / 2 + S.cropState.offsetX;
    const top = (g.fh - g.effH) / 2 + S.cropState.offsetY;
    const perPx = g.nw / g.effW; // natural image px per displayed px
    const srcX = -left * perPx, srcY = -top * perPx, srcW = g.fw * perPx, srcH = g.fh * perPx;
    const OUT = 500;
    const canvas = document.createElement('canvas');
    canvas.width = OUT; canvas.height = OUT;
    canvas.getContext('2d').drawImage(img, srcX, srcY, srcW, srcH, 0, 0, OUT, OUT);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const ok = saveCoverEntry(S.coverTarget.kind, S.coverTarget.id, dataUrl);
    S.modal = null; S.cropState = null; S.coverTarget = null;
    render();
    if (ok) toast('Cover updated');
  },
  playNext: (i) => {
    const s = S.ctx[i]; S.menu = null;
    if (s) { if (!S.queue.length) { playQueue([s], 0); return; } S.queue.splice(S.qi + 1, 0, s); saveQueueState(); }
    render();
  },
  addQueue: (i) => {
    const s = S.ctx[i]; S.menu = null;
    if (s) {
      if (!S.queue.length) { playQueue([s], 0); return; }
      // Manually-queued songs go ahead of anything autoplay added on its own,
      // so a user pick never gets buried behind a pile of autoplay filler.
      let idx = S.queue.findIndex((x, qi) => qi > S.qi && x.viaAutoplay);
      if (idx === -1) idx = S.queue.length;
      S.queue.splice(idx, 0, s);
      saveQueueState();
    }
    render();
  },
  menuGoAlbum: (id) => { S.menu = null; UI.openAlbum(id); },
  menuGoArtist: (ar) => { S.menu = null; UI.openArtist(ar); },
  addToPlaylist: async (plId, i) => {
    const s = S.ctx[i]; S.menu = null; render();
    if (!s) return;
    try { await sub('updatePlaylist', { playlistId: plId, songIdToAdd: s.id }); await loadSidebar(); } catch (e) { console.warn(e); }
    render();
  },
  removeFromPlaylist: async (i) => {
    S.menu = null;
    try { await sub('updatePlaylist', { playlistId: S.view.playlist.id, songIndexToRemove: i }); await loadSidebar(); } catch (e) { console.warn(e); }
    loadView();
  },
  // Adds any web/search-result row to any playlist, downloaded or not — a
  // real song goes in immediately like any other library track; one that
  // isn't downloaded yet is tracked in S.pendingImports instead (shown as
  // that playlist's "Not downloaded yet" section) and graduates in on its
  // own once it's actually found (checkImportsAgainstLibrary in search.js).
  addWebToPlaylist: async (plId, i) => {
    S.menu = null;
    const s = (S.webRes || [])[i];
    if (!s) return;
    if (s.localSong) {
      try { await sub('updatePlaylist', { playlistId: plId, songIdToAdd: s.localSong.id }); await loadSidebar(); } catch (e) { console.warn(e); }
      render();
      return;
    }
    if (!s.link) { toast('Nothing to add'); return; }
    const list = S.pendingImports[plId] = S.pendingImports[plId] || [];
    if (list.some(t => t.link === s.link)) { toast('Already pending in that playlist'); return; }
    list.push({ src: 'Spotify', title: s.title, artist: s.artist, album: s.album, art: s.art, artistLink: s.artistLink, link: s.link, dur: s.dur, preview: s.preview });
    savePendingImports();
    toast('Added — will download when you use Cloud Download');
    render();
  },
  removePendingFromPlaylist: (i) => {
    S.menu = null;
    const s = (S.webRes || [])[i];
    const pl = S.view.kind === 'playlist' && S.view.playlist;
    if (!s || !pl) return;
    S.pendingImports[pl.id] = (S.pendingImports[pl.id] || []).filter(t => t.link !== s.link);
    savePendingImports();
    render();
  },
  openNewPlaylist: (addIdx) => { S.menu = null; S.modal = { type: 'create', addIdx, public: false, tab: 'new' }; render(); const el = document.getElementById('sf-modal-input'); if (el) el.focus(); },
  // Reads a chosen .csv/.json/.txt export file into the paste textarea (same
  // box you could've typed/pasted into directly) and pre-fills the playlist
  // name from the filename if it's still empty.
  handleImportFile: (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ta = document.getElementById('sf-file-text');
      if (ta) ta.value = reader.result;
      const nameEl = document.getElementById('sf-file-name');
      if (nameEl && !nameEl.value) nameEl.value = file.name.replace(/\.(csv|json|txt)$/i, '');
    };
    reader.readAsText(file);
  },
  importFromFile: () => {
    const name = (document.getElementById('sf-file-name').value || '').trim();
    const text = (document.getElementById('sf-file-text').value || '').trim();
    if (!name) { toast('Playlist name is required'); return; }
    if (!text) { toast('Paste or choose a file first'); return; }
    const rows = parsePlaylistExport(text);
    if (!rows.length) { toast('Could not find any tracks in that file'); return; }
    const isPublic = !!(S.modal && S.modal.public);
    S.modal = null;
    render();
    importPlaylistFromExport(name, rows, isPublic);
  },
  openRenamePlaylist: () => { S.menu = null; S.modal = { type: 'rename' }; render(); const el = document.getElementById('sf-modal-input'); if (el) el.focus(); },
  openDeletePlaylist: () => { S.menu = null; S.modal = { type: 'deletePl' }; render(); },
  togglePlaylistPublic: async () => {
    S.menu = null;
    const pl = S.playlists.find(p => p.id === S.view.playlist.id);
    if (!pl) return;
    const next = !pl.public;
    try {
      await sub('updatePlaylist', { playlistId: pl.id, public: next });
      await loadSidebar();
      toast(next ? 'Playlist is now public' : 'Playlist is now private');
    } catch (e) { toast('Could not change visibility'); }
    render();
  },
  openNewRadio: () => { S.modal = { type: 'radioCreate', station: null }; render(); const el = document.getElementById('sf-modal-input'); if (el) el.focus(); },
  openEditRadio: (i) => { const r = S.items[i]; S.menu = null; S.modal = { type: 'radioEdit', station: r }; render(); const el = document.getElementById('sf-modal-input'); if (el) el.focus(); },
  openDeleteRadio: (i) => { const r = S.items[i]; S.menu = null; S.modal = { type: 'radioDelete', station: r }; render(); },
  radioMenu: (i, ev) => { ev.stopPropagation(); S.menu = { kind: 'radio', i, x: ev.clientX, y: ev.clientY }; renderMenuLayer(); },
  confirmModal: async () => {
    const m = S.modal; if (!m) return;
    try {
      if (m.type === 'create') {
        const name = (document.getElementById('sf-modal-input').value || '').trim();
        if (!name) return;
        await sub('createPlaylist', { name });
        await loadSidebar();
        const created = S.playlists.find(p => p.name === name);
        if (created) {
          // Subsonic's createPlaylist has no public/private param, so the
          // modal's toggle is applied via a follow-up updatePlaylist call.
          const params = { playlistId: created.id, public: !!m.public };
          const addSong = m.addSong || (m.addIdx != null ? S.ctx[m.addIdx] : null);
          if (addSong && addSong.id) params.songIdToAdd = addSong.id;
          await sub('updatePlaylist', params).catch(() => {});
          await loadSidebar();
        }
      } else if (m.type === 'rename') {
        const name = (document.getElementById('sf-modal-input').value || '').trim();
        if (!name) return;
        await sub('updatePlaylist', { playlistId: S.view.playlist.id, name });
        S.view.playlist.name = name;
        await loadSidebar();
      } else if (m.type === 'deletePl') {
        await sub('deletePlaylist', { id: S.view.playlist.id });
        delete S.pendingImports[S.view.playlist.id];
        savePendingImports();
        await loadSidebar();
        S.modal = null;
        go({ kind: 'home', nav: 'home' });
        return;
      } else if (m.type === 'radioCreate' || m.type === 'radioEdit') {
        const name = (document.getElementById('sf-modal-input').value || '').trim();
        const streamUrl = (document.getElementById('sf-modal-input2').value || '').trim();
        const homePageUrl = (document.getElementById('sf-modal-input3').value || '').trim();
        if (!name || !streamUrl) { toast('Name and stream URL are required'); return; }
        if (m.type === 'radioCreate') await sub('createInternetRadioStation', { name, streamUrl, homepageUrl: homePageUrl });
        else await sub('updateInternetRadioStation', { id: m.station.id, name, streamUrl, homepageUrl: homePageUrl });
        loadView();
      } else if (m.type === 'radioDelete') {
        await sub('deleteInternetRadioStation', { id: m.station.id });
        loadView();
      }
    } catch (e) {
      console.warn(e);
      if (m.type && m.type.startsWith('radio')) toast('Could not save station — admin account required');
    }
    S.modal = null;
    render();
  },
  back: () => {
    if (!viewStack.length) return;
    S.view = viewStack.pop(); S.q = ''; S.searchRes = null; S.accountOpen = false;
    S.resetScroll = true;
    saveViewState();
    render(); loadView();
  },
  search: (q) => {
    S.q = q;
    const el = document.getElementById('sf-search'); const pos = el ? el.selectionStart : 0;
    if (q.trim()) {
      // Only re-render when *entering* the search view (first character). While
      // typing further, the native <input> already reflects the new text and
      // the debounced doSearch() will render results in 250ms — a full render()
      // per keystroke just churns the DOM and fights the caret for no benefit.
      const wasSearch = S.view.kind === 'search';
      if (!wasSearch) { S.searchReturn = S.view; S.view = { kind: 'search', nav: null }; }
      clearTimeout(searchTimer);
      searchTimer = setTimeout(doSearch, 250);
      if (!wasSearch) render();
    } else {
      // stay on the search view when the box is cleared — it shows recent searches
      S.searchRes = null; S.webRes = null; S.dzExtra = []; S.dzShown = false;
      render();
    }
    const el2 = document.getElementById('sf-search'); if (el2) { el2.focus(); el2.setSelectionRange(pos, pos); }
  },
  searchFocus: () => {
    if (S.view.kind === 'search' || S.q.trim() || !loadRecentSearches().length) return;
    S.searchReturn = S.view;
    viewStack.push(S.view);
    S.view = { kind: 'search', nav: null };
    render(); refocusSearch();
  },
  searchRecent: (q) => {
    S.q = q;
    if (S.view.kind !== 'search') { S.searchReturn = S.view; viewStack.push(S.view); S.view = { kind: 'search', nav: null }; }
    clearTimeout(searchTimer);
    doSearch();
    render(); refocusSearch();
  },
  removeRecent: (q, ev) => { if (ev) ev.stopPropagation(); removeRecentSearch(q); render(); },
  showDeezerExtra: () => {
    S.webRes = (S.webRes || []).concat(S.dzExtra || []);
    S.dzExtra = []; S.dzShown = true;
    render();
  },
  clearRecent: () => { if (S.auth) localStorage.removeItem('sf-recent-' + S.auth.u); render(); },
  playWebAt: (i) => {
    const s = (S.webRes || [])[i];
    if (!s || !s.preview) return;
    playQueue([{ id: null, webKey: s.preview, title: s.title + ' (preview)', artist: s.artist, album: s.album, streamOverride: s.preview, coverOverride: s.art }], 0);
  },
  playWebLocal: (i) => {
    const s = (S.webRes || [])[i];
    if (s && s.localSong) playQueue([s.localSong], 0);
  },
  likeWebSong: (i) => {
    const s = (S.webRes || [])[i];
    if (!s) return;
    s.liked = !s.liked;
    if (s.link) {
      if (s.liked) {
        S.justLikedWeb = s.link;
        if (!S.likedWeb.some(w => w.link === s.link)) {
          S.likedWeb.unshift({ link: s.link, title: s.title, artist: s.artist, album: s.album, art: s.art, dur: s.dur, src: s.src, artistLink: s.artistLink, preview: s.preview, localSong: s.localSong || null });
        }
      } else {
        S.likedWeb = S.likedWeb.filter(w => w.link !== s.link);
      }
      saveLikedWeb();
    }
    syncLocalFav(s.localSong, s.liked);
    if (s.liked && s.src === 'Spotify') startImport(s); // before render() so the icon shows loading immediately, not next render
    render();
    S.justLikedWeb = null; // one-shot pop animation — don't replay on later unrelated renders
  },
  importWebSong: (i) => {
    const s = (S.webRes || [])[i];
    if (!s || s.src !== 'Spotify') return;
    startImport(s);
    render();
  },
  importSpotify: () => {
    const el = document.getElementById('sf-spotify-url');
    const raw = (el && el.value || '').trim();
    if (!raw) return;
    S.modal = null;
    go({ kind: 'spotifyPlaylist', nav: null, spid: raw });
  },
  likePlaylist: async () => {
    const v = S.view;
    const isSpotify = v.kind === 'spotifyPlaylist';
    const key = isSpotify ? 'sp:' + ((S.spotifyPl && S.spotifyPl.id) || v.spid) : 'nd:' + v.playlist.id;
    const set = loadLikedPlaylists();
    const nowLiked = !set.has(key);
    if (nowLiked) set.add(key); else set.delete(key);
    saveLikedPlaylists(set);
    render();
    // Liking a Spotify playlist also pulls every track into your library.
    if (isSpotify && nowLiked && S.spotifyPl) await importPlaylistTracks(S.spotifyPl.tracks, { like: true });
  },
  cloudDownloadPlaylist: async () => {
    const v = S.view;
    if (v.kind === 'spotifyPlaylist' && S.spotifyPl) {
      await importPlaylistTracks(S.spotifyPl.tracks, { like: false });
      return;
    }
    if (v.kind === 'playlist') {
      const pending = S.pendingImports[v.playlist.id] || [];
      if (!pending.length) { toast('Nothing pending for this playlist'); return; }
      await importPlaylistTracks(pending, { like: false });
    }
  },
  unlikeWebAt: (i) => {
    const w = (S.likedWeb || [])[i];
    if (!w) return;
    S.likedWeb.splice(i, 1);
    saveLikedWeb();
    const match = (S.webRes || []).find(r => r.link === w.link);
    if (match) match.liked = false;
    syncLocalFav(w.localSong || (match && match.localSong), false);
    render();
  },
  playLikedWebAt: (i) => {
    const w = (S.likedWeb || [])[i];
    if (!w || !w.preview) return;
    playQueue([{ id: null, webKey: w.preview, title: w.title + ' (preview)', artist: w.artist, album: w.album, streamOverride: w.preview, coverOverride: w.art }], 0);
  },
  retryImportLikedAt: (i) => {
    const w = (S.likedWeb || [])[i];
    if (!w || w.src !== 'Spotify') return;
    startImport(w);
    render();
  },
  nav: (id) => {
    // 'radios' isn't in NAV_MAIN (moved to the account menu to keep the
    // sidebar music-focused) but is still a real top-level view, not an
    // album filter — so it needs its own direct-kind check here too.
    if (NAV_MAIN.some(l => l.id === id) || id === 'radios') go({ kind: id, nav: id });
    else go({ kind: 'albums', nav: id });
  },
  openPlaylist: (pl) => go({ kind: 'playlist', nav: null, playlist: pl }),
  openArtist: (ar) => { if (ar && ar.id) go({ kind: 'artist', nav: 'artists', artist: ar }); },
  openWebArtist: async (name, spotifyLink) => {
    if (!name) return;
    S.menu = null;
    const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    try {
      const r = await sub('search3', { query: name, artistCount: 5, albumCount: 0, songCount: 0 });
      const arts = (r.searchResult3 && r.searchResult3.artist) || [];
      const local = arts.find(a => norm(a.name) === norm(name));
      if (local) { UI.openArtist({ id: local.id, name: local.name }); return; }
    } catch (e) {}
    go({ kind: 'webartist', artist: { name, spotifyLink } });
  },
  openAlbum: (id) => go({ kind: 'album', nav: null, albumId: id }),
  openShares: () => go({ kind: 'shares', nav: null }),
  playAlbumById: (id, ev) => { if (ev) ev.stopPropagation(); playAlbumId(id); },
  playPlaylistById: async (id, ev) => {
    if (ev) ev.stopPropagation();
    try { const r = await sub('getPlaylist', { id }); const songs = (r.playlist && r.playlist.entry) || []; if (songs.length) playQueue(songs, 0); } catch (e) { console.warn(e); }
  },
  playCtx: (i) => { if (S.ctx && S.ctx.length) playQueue(S.ctx, i); },
  playCtxShuffled: () => {
    if (!S.ctx || !S.ctx.length) return;
    S.shuffleOn = true;
    playQueue(S.ctx, Math.floor(Math.random() * S.ctx.length));
  },
  playRadioAt: (i) => {
    const r = S.items[i];
    if (r) playQueue([{ id: null, title: r.name, artist: 'Internet radio', streamOverride: r.streamUrl }], 0);
  },
  favAlbum: (id, ev) => toggleFavAlbum(id, ev),
  favSong: (id, ev) => { if (ev) ev.stopPropagation(); toggleFavSong(id); },
  togglePlay, prev, next, toggleShuffle,
  toggleRepeat: () => {
    S.repeatMode = S.repeatMode === 'off' ? 'all' : S.repeatMode === 'all' ? 'one' : 'off';
    updatePlayerBar();
  },
  toggleMute: () => { S.muted = !S.muted; audio.muted = S.muted; savePrefs(); updatePlayerBar(); },
  barDragStart: () => {
    barDrag = true;
    // If the drag ends without a pointerup (touch scroll takes over, a
    // system dialog steals focus, etc.) barDrag would stay stuck true and
    // freeze the whole player bar — including play/pause — since
    // updatePlayerBar() no-ops while dragging. Release on whichever fires
    // first, and always release on the next pointerdown/window blur too.
    const release = () => {
      if (!barDrag) return;
      barDrag = false;
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
      updatePlayerBar();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    setTimeout(release, 10000); // hard backstop — no legitimate drag lasts this long
  },
  setVolume: (v) => {
    S.volume = Number(v); S.muted = false; audio.muted = false; audio.volume = S.volume / 100;
    const f = document.getElementById('sf-vol-fill'); if (f) f.style.width = S.volume + '%';
    const ic = document.getElementById('sf-vol-icon'); if (ic) ic.innerHTML = volIcon();
    savePrefs();
    if (!barDrag) updatePlayerBar();
  },
  toggleAutoplay: () => { S.autoplay = !S.autoplay; savePrefs(); updatePlayerBar(); toast(S.autoplay ? 'Autoplay on — similar music keeps playing' : 'Autoplay off'); },
  startRadioAt: (i) => { const s = S.ctx[i]; S.menu = null; render(); if (s && s.id) startRadio(s.id, s); },
  startRadioSeed: (id) => { if (id) startRadio(id, null); },
  playMoreLike: (i) => { const ml = S.home && S.home.moreLike; if (ml && ml.songs[i]) playQueue(ml.songs, i); },
  seek: (pct) => {
    if (audio.duration) audio.currentTime = (pct / 100) * audio.duration;
    const f = document.getElementById('sf-prog-fill'); if (f) f.style.width = pct + '%';
  },
  logout,
  doLogin: async () => {
    const u = document.getElementById('sf-user').value.trim();
    const p = document.getElementById('sf-pass').value;
    const err = document.getElementById('sf-err'); const btn = document.getElementById('sf-loginbtn');
    if (!u || !p) return;
    btn.textContent = 'SIGNING IN…'; btn.disabled = true;
    try { await login(u, p); await loadSidebar(); render(); loadView(); }
    catch (e) { err.style.display = 'block'; err.textContent = e.message; btn.textContent = 'SIGN IN'; btn.disabled = false; }
  },
};
window.UI = UI;
/* Re-render only when a width breakpoint actually changes. The mobile keyboard
   fires resize (height only) when an input gets focus — a full re-render there
   would destroy the focused input and make typing impossible. */
const bpKey = () => `${isPhone()}|${isOverlay()}|${vw() < 420}|${vw() < 1280}`;
let lastBp = bpKey();
window.addEventListener('resize', () => {
  const k = bpKey();
  if (k !== lastBp) { lastBp = k; render(); }
});
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || '')) ) { e.preventDefault(); togglePlay(); }
});
