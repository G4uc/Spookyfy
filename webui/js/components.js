"use strict";
/* ================= render components ================= */
// Persistent playlist-import progress bar (see S.playlistImportBatch,
// importPlaylistTracks/markBatchResolved in ui.js/search.js) — replaces
// relying on toasts alone, which overwrite each other and are easy to miss
// entirely on a long playlist (e.g. 124 tracks vs 14). Stays visible across
// renders until dismissed, showing live progress and any failures with
// their actual error text instead of going quiet with no feedback.
function importBatchBannerHtml() {
  const b = S.playlistImportBatch;
  if (!b) return '';
  const resolved = b.total - b.links.size;
  const failCount = b.failed.length;
  const active = b.links.size > 0;
  const failList = b.expanded ? `
    <div style="max-height:180px;overflow-y:auto;margin-top:8px;padding-top:8px;border-top:1px solid oklch(30% 0.05 330 / 0.6);display:flex;flex-direction:column;gap:3px">
      ${b.failed.map(f => `<div style="font-size:12.5px;color:oklch(78% 0.14 25)">${esc(f.name)} — ${esc(f.error)}</div>`).join('')}
    </div>` : '';
  return `
    <div style="padding:10px 20px;background:oklch(18% 0.05 330 / 0.92);border-bottom:1px solid oklch(30% 0.05 330 / 0.5);font-size:13.5px;color:#fff;position:relative;z-index:31">
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <span>${active ? 'Importing playlist' : 'Playlist import finished'}: ${resolved}/${b.total}${failCount ? ` · <span style="color:oklch(78% 0.14 25)">${failCount} failed</span>` : ''}</span>
        ${failCount ? `<span style="cursor:pointer;text-decoration:underline;opacity:.85" onclick="UI.toggleImportBatchDetails()">${b.expanded ? 'Hide' : 'Show'} failures</span>` : ''}
        <span style="margin-left:auto;cursor:pointer;opacity:.7;padding:2px 4px" onclick="UI.dismissImportBatch()" aria-label="Dismiss">✕</span>
      </div>
      ${failList}
    </div>`;
}
function cardHtml(a, w) {
  const playing = S.queue.length && S.queue[S.qi] && S.queue[S.qi].albumId === a.id;
  return `
    <div class="card ${playing ? 'playing' : ''}" style="width:${w}" onclick='UI.openAlbum(${jsArg(a.id)})'>
      <div style="width:100%;aspect-ratio:1;position:relative;background:oklch(14% 0.03 325)">
        <img src="${customCover('album', a.id) || coverUrl(a.coverArt || a.id, 300)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block" onerror="this.style.display='none'">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="${S.favAlbumIds.has(a.id) ? 'oklch(62% 0.2 340)' : 'none'}" stroke="#fff" stroke-width="1.8" style="position:absolute;top:8px;right:8px;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))" onclick='UI.favAlbum(${jsArg(a.id)}, event)'><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>
        <div class="hoverplay" onclick='UI.playAlbumById(${jsArg(a.id)}, event)'>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff" style="margin-left:2px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>
        </div>
      </div>
      <div style="padding:12px 14px 14px">
        <div style="font-weight:700;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.name)}</div>
        <div style="font-size:13px;color:oklch(68% 0.02 320);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fmtArtist(a.artist))}</div>
      </div>
    </div>`;
}
function artistHtml(ar, size) {
  return `
    <div style="width:${size + 20}px;text-align:center;cursor:pointer;flex-shrink:0" onclick='UI.openArtist(${jsArg({ id: ar.id, name: ar.name })})'>
      <div style="width:${size}px;height:${size}px;border-radius:50%;background:oklch(30% 0.14 340);margin:0 auto 10px;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:700;color:#fff;overflow:hidden">
        ${ar.coverArt ? `<img src="${coverUrl(ar.coverArt, 240)}" loading="lazy" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : esc((ar.name || '?')[0])}
      </div>
      <div style="font-size:13.5px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ar.name)}</div>
    </div>`;
}
function fanArtistHtml(sa, size) {
  const onclick = sa.id
    ? `UI.openArtist(${jsArg({ id: sa.id, name: sa.name })})`
    : `UI.openWebArtist(${jsArg(sa.name)})`;
  return `
    <div style="width:${size + 20}px;text-align:center;flex-shrink:0;cursor:pointer" onclick='${onclick}'>
      <div style="width:${size}px;height:${size}px;border-radius:50%;background:oklch(30% 0.14 340);margin:0 auto 10px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;color:#fff;overflow:hidden">
        ${sa.coverArt ? `<img src="${coverUrl(sa.coverArt, 240)}" loading="lazy" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : esc((sa.name || '?')[0])}
      </div>
      <div style="font-size:13px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sa.name)}</div>
    </div>`;
}
function webArtistCardHtml(sa, size) {
  const name = sa.name || '';
  return `
    <div style="width:${size + 20}px;text-align:center;flex-shrink:0;cursor:pointer" onclick='UI.openWebArtist(${jsArg(name)})'>
      <div style="width:${size}px;height:${size}px;border-radius:50%;background:oklch(30% 0.14 340);margin:0 auto 10px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;color:#fff;overflow:hidden">
        ${esc((name || '?')[0])}
      </div>
      <div style="font-size:13px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(name)}</div>
    </div>`;
}
function songRowHtml(s, i, opts) {
  opts = opts || {};
  const cur = S.queue[S.qi];
  const isCur = cur && cur.id === s.id;
  const fav = S.favSongIds.has(s.id);
  return `
    <div class="songrow ${isCur ? 'playing' : ''}" onclick="UI.playCtx(${i})">
      ${opts.numbered
        ? `<span style="width:22px;text-align:right;font-size:13px;color:${isCur ? 'oklch(75% 0.18 340)' : 'oklch(60% 0.02 320)'};flex-shrink:0">${i + 1}</span>`
        : `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="color:oklch(70% 0.02 320);flex-shrink:0"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>`}
      <div style="width:40px;height:40px;border-radius:6px;background:oklch(20% 0.05 330);flex-shrink:0;overflow:hidden">
        ${s.coverArt || s.albumId ? `<img src="${coverUrl(s.coverArt || s.albumId, 80)}" loading="lazy" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}
      </div>
      <div style="flex:1;min-width:0">
        <div style="font-size:14px;font-weight:600;color:${isCur ? 'oklch(75% 0.18 340)' : '#fff'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</div>
        <div style="font-size:12.5px;color:oklch(65% 0.02 320);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.artistId ? `<span style="cursor:pointer" onclick='event.stopPropagation();UI.menuGoArtist(${jsArg({ id: s.artistId, name: s.artist })})'>${esc(fmtArtist(s.artist))}</span>` : esc(fmtArtist(s.artist))}${opts.showAlbum && s.album ? ' · ' + esc(s.album) : ''}</div>
      </div>
      <div style="font-size:12.5px;color:oklch(60% 0.02 320);flex-shrink:0;width:38px;text-align:right">${fmt(s.duration)}</div>
      ${heartBtnHtml(fav, `UI.favSong(${jsArg(s.id)})`, { size: 16, favKey: 'song:' + s.id })}
      ${opts.showServerBadge ? `<span title="Already on your server" style="display:flex;flex-shrink:0;padding:4px;color:oklch(72% 0.17 160)">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"></circle><polyline points="8 12 11 15 16 9"></polyline></svg>
      </span>` : ''}
      <button class="iconbtn" style="padding:4px;flex-shrink:0" aria-label="More" onclick="UI.songMenu(${i}, event)">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>
      </button>
    </div>`;
}
function songListHtml(songs, opts) {
  opts = opts || {};
  S.ctx = songs;
  // min(50vw,100%): stays pinned to half the viewport (doesn't shift when a
  // side panel's own push-over resizes this container) unless that panel
  // actually eats enough space that half-the-viewport would run under it —
  // only then does 100% (the now-narrower container) win and it shrinks to fit.
  const wrap = opts.halfWidth ? 'display:flex;flex-direction:column;gap:2px;max-width:min(50vw,100%)' : 'display:flex;flex-direction:column;gap:2px';
  return `<div style="${wrap}">` + songs.map((s, i) => songRowHtml(s, i, opts)).join('') + `</div>`;
}
function shelfHtml(title, albums, cardW) {
  if (!albums.length) return '';
  return `<div class="sectitle">${title}</div><div class="shelf">${albums.map(a => cardHtml(a, cardW)).join('')}</div>`;
}
function playlistCardHtml(pl, w, accent) {
  return `
    <div class="card" style="width:${w}${accent ? ';border-color:oklch(45% 0.14 340 / 0.8)' : ''}" onclick='UI.openPlaylist(${jsArg({ id: pl.id, name: pl.name })})'>
      <div style="width:100%;aspect-ratio:1;position:relative;background:${accent ? 'linear-gradient(135deg, oklch(35% 0.16 345), oklch(20% 0.1 300))' : 'oklch(14% 0.03 325)'}">
        <img src="${customCover('playlist', pl.id) || coverUrl(pl.coverArt || pl.id, 300)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block" onerror="this.style.display='none'">
        <div class="hoverplay" onclick='UI.playPlaylistById(${jsArg(pl.id)}, event)'>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff" style="margin-left:2px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>
        </div>
      </div>
      <div style="padding:12px 14px 14px">
        <div style="font-weight:700;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(pl.name)}</div>
        <div style="font-size:13px;color:oklch(68% 0.02 320);margin-top:3px">${pl.songCount || 0} songs</div>
      </div>
    </div>`;
}
function quickTileHtml(item) {
  return `
    <div class="qtile" onclick='${item.onclick}'>
      <div class="qtile-art">${item.art}</div>
      <div class="qtile-name">${esc(item.name)}</div>
    </div>`;
}
function menuHtml() {
  const m = S.menu;
  const W = 240;
  const x = Math.max(6, Math.min(m.x, vw() - W - 10));
  // Flip the menu to open upward (anchored to the click point's bottom)
  // when there isn't enough room below it before the fixed player bar —
  // otherwise it hangs off the bottom of the screen and overlaps the
  // player controls instead of just scrolling within its own space.
  const playerH = isPhone() ? 68 : 84;
  const spaceBelow = window.innerHeight - playerH - m.y - 10;
  const spaceAbove = m.y - 60;
  const openAbove = spaceBelow < 260 && spaceAbove > spaceBelow;
  const maxH = Math.max(120, openAbove ? spaceAbove : spaceBelow);
  const posStyle = openAbove
    ? `bottom:${Math.max(6, window.innerHeight - m.y)}px;top:auto`
    : `top:${Math.max(60, m.y)}px;bottom:auto`;
  let items = '';
  if (m.kind === 'song') {
    const s = S.ctx[m.i];
    if (!s) return '';
    const liked = S.favSongIds.has(s.id);
    items += `<div class="ctxrow" onclick="UI.menuFavSong(${m.i})">${liked
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="oklch(62% 0.2 340)" stroke="oklch(62% 0.2 340)" stroke-width="1.6" style="vertical-align:-3px;margin-right:9px"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>Remove from favourites'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="vertical-align:-3px;margin-right:9px"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>Add to favourites'}</div>`;
    items += `<div class="ctxrow" onclick="UI.playNext(${m.i})">Play next</div>`;
    items += `<div class="ctxrow" onclick="UI.addQueue(${m.i})">Add to queue</div>`;
    items += `<div class="ctxrow" onclick="UI.startRadioAt(${m.i})">Start radio</div>`;
    if (s.albumId) items += `<div class="ctxrow" onclick='UI.menuGoAlbum(${jsArg(s.albumId)})'>Go to album</div>`;
    if (s.artistId) items += `<div class="ctxrow" onclick='UI.menuGoArtist(${jsArg({ id: s.artistId, name: s.artist })})'>Go to artist</div>`;
    items += `<div class="ctxrow" onclick="UI.shareSong(${m.i})">Share link</div>`;
    items += `<div class="ctxrow" onclick="UI.downloadSong(${m.i})"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:9px"><path d="M12 3v12"></path><polyline points="7 11 12 16 17 11"></polyline><line x1="5" y1="20" x2="19" y2="20"></line></svg>Download</div>`;
    if (S.view.kind === 'playlist') items += `<div class="ctxrow" style="color:oklch(72% 0.14 20)" onclick="UI.removeFromPlaylist(${m.i})">Remove from this playlist</div>`;
    items += `<div style="height:1px;background:oklch(30% 0.04 330);margin:6px 4px"></div>
      <div style="padding:7px 14px 3px;font-size:11px;font-weight:700;letter-spacing:0.5px;color:oklch(60% 0.02 320);text-transform:uppercase">Add to playlist</div>`;
    items += S.playlists.length ? S.playlists.map(pl => `<div class="ctxrow" onclick='UI.addToPlaylist(${jsArg(pl.id)}, ${m.i})'>${esc(pl.name)}</div>`).join('') : '';
    items += `<div class="ctxrow" style="color:oklch(78% 0.16 330)" onclick="UI.openNewPlaylist(${m.i})">+ New playlist…</div>`;
  } else if (m.kind === 'queue') {
    // Reads S.queue directly (not S.ctx) — the queue panel overlays whatever
    // the main view is, and render() re-derives S.ctx from that main view on
    // every call, so a S.ctx-based lookup here would get clobbered the
    // instant the menu opens and always resolve to the wrong song.
    const s = S.queue[m.i];
    if (!s) return '';
    items += `<div class="ctxrow" onclick="UI.jumpQueue(${m.i})">Play now</div>`;
    if (s.id) {
      const liked = S.favSongIds.has(s.id);
      items += `<div class="ctxrow" onclick="UI.queueFavSong(${m.i})">${liked
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="oklch(62% 0.2 340)" stroke="oklch(62% 0.2 340)" stroke-width="1.6" style="vertical-align:-3px;margin-right:9px"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>Remove from favourites'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="vertical-align:-3px;margin-right:9px"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>Add to favourites'}</div>`;
    }
    if (s.albumId) items += `<div class="ctxrow" onclick='UI.menuGoAlbum(${jsArg(s.albumId)})'>Go to album</div>`;
    if (s.artistId) items += `<div class="ctxrow" onclick='UI.menuGoArtist(${jsArg({ id: s.artistId, name: s.artist })})'>Go to artist</div>`;
    if (s.id) items += `<div class="ctxrow" onclick="UI.queueShare(${m.i})">Share link</div>`;
    if (s.id) items += `<div class="ctxrow" onclick="UI.queueDownload(${m.i})"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:9px"><path d="M12 3v12"></path><polyline points="7 11 12 16 17 11"></polyline><line x1="5" y1="20" x2="19" y2="20"></line></svg>Download</div>`;
    items += `<div class="ctxrow" style="color:oklch(72% 0.14 20)" onclick="UI.removeFromQueue(${m.i})">Remove from queue</div>`;
    if (s.id) {
      items += `<div style="height:1px;background:oklch(30% 0.04 330);margin:6px 4px"></div>
        <div style="padding:7px 14px 3px;font-size:11px;font-weight:700;letter-spacing:0.5px;color:oklch(60% 0.02 320);text-transform:uppercase">Add to playlist</div>`;
      items += S.playlists.length ? S.playlists.map(pl => `<div class="ctxrow" onclick='UI.queueAddToPlaylist(${jsArg(pl.id)}, ${m.i})'>${esc(pl.name)}</div>`).join('') : '';
      items += `<div class="ctxrow" style="color:oklch(78% 0.16 330)" onclick="UI.queueNewPlaylist(${m.i})">+ New playlist…</div>`;
    }
  } else if (m.kind === 'websong') {
    const s = (S.webRes || [])[m.i];
    if (!s) return '';
    if (s.preview) items += `<div class="ctxrow" onclick="UI.playWebAt(${m.i})">Play preview</div>`;
    if (s.localSong) items += `<div class="ctxrow" style="color:oklch(72% 0.17 160)" onclick="UI.menuPlayWebLocal(${m.i})">Play full track (on your server)</div>`;
    if (s.artist) items += `<div class="ctxrow" onclick='UI.openWebArtist(${jsArg(s.artist)}, ${jsArg(s.artistLink)})'>Go to artist</div>`;
    items += `<div class="ctxrow" onclick="UI.shareWeb(${m.i})">Share link</div>`;
    if (s.preview) items += `<div class="ctxrow" onclick="UI.downloadWeb(${m.i})"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:9px"><path d="M12 3v12"></path><polyline points="7 11 12 16 17 11"></polyline><line x1="5" y1="20" x2="19" y2="20"></line></svg>Download preview</div>`;
    items += `<div class="ctxrow" onclick='UI.openYouTube(${jsArg(s.artist)}, ${jsArg(s.title)})'>Open on YouTube</div>`;
    items += `<a class="ctxrow" style="display:block;color:inherit;text-decoration:none" href="${esc((s.src === 'Spotify' && s.link) ? s.link : 'https://open.spotify.com/search/' + encodeURIComponent((s.artist || '') + ' ' + s.title))}" target="_blank" rel="noopener" onclick="UI.closeMenu()">Open on Spotify</a>`;
    // A pending (not-yet-downloaded) row viewed on the playlist it's pending
    // for can be pulled back out directly — mirrors the real song menu's
    // "Remove from this playlist" below.
    if (S.view.kind === 'playlist' && !s.localSong && (S.pendingImports[S.view.playlist.id] || []).some(t => t.link === s.link)) {
      items += `<div class="ctxrow" style="color:oklch(72% 0.14 20)" onclick="UI.removePendingFromPlaylist(${m.i})">Remove from this playlist</div>`;
    }
    if (s.link || s.localSong) {
      items += `<div style="height:1px;background:oklch(30% 0.04 330);margin:6px 4px"></div>
        <div style="padding:7px 14px 3px;font-size:11px;font-weight:700;letter-spacing:0.5px;color:oklch(60% 0.02 320);text-transform:uppercase">Add to playlist</div>`;
      items += S.playlists.length ? S.playlists.map(pl => `<div class="ctxrow" onclick='UI.addWebToPlaylist(${jsArg(pl.id)}, ${m.i})'>${esc(pl.name)}</div>`).join('') : '';
    }
  } else if (m.kind === 'playlist') {
    const plMeta = S.playlists.find(p => p.id === S.view.playlist.id) || {};
    items += `<div class="ctxrow" onclick="UI.openRenamePlaylist()">Rename</div>`;
    items += `<div class="ctxrow" onclick="UI.togglePlaylistPublic()">${plMeta.public ? 'Make private' : 'Make public'}</div>`;
    items += `<div class="ctxrow" style="color:oklch(72% 0.14 20)" onclick="UI.openDeletePlaylist()">Delete playlist</div>`;
  } else if (m.kind === 'radio') {
    const r = S.items[m.i];
    if (!r) return '';
    items += `<div class="ctxrow" onclick="UI.openEditRadio(${m.i})">Edit</div>`;
    items += `<div class="ctxrow" style="color:oklch(72% 0.14 20)" onclick="UI.openDeleteRadio(${m.i})">Delete</div>`;
  }
  return `
    <div style="position:fixed;inset:0;z-index:60" onclick="UI.closeMenu()"></div>
    <div style="position:fixed;left:${x}px;${posStyle};z-index:61;width:${W}px;max-height:${maxH}px;overflow-y:auto;background:oklch(16% 0.05 330);border:1px solid oklch(30% 0.05 330);border-radius:10px;padding:6px;box-shadow:0 12px 34px rgba(0,0,0,0.55)">${items}</div>`;
}
function modalHtml() {
  const m = S.modal;
  if (m.type === 'create') {
    const tab = m.tab || 'new';
    const inputStyle = "width:100%;background:oklch(20% 0.03 320 / 0.7);border:1px solid oklch(30% 0.04 330 / 0.6);border-radius:10px;padding:11px 13px;color:#fff;font-size:14px;outline:none;margin-bottom:10px";
    const tabBtn = (id, label) => `<button onclick="UI.setModalTab('${id}')" style="flex:1;padding:9px 0;font-size:12.5px;font-weight:700;border:none;background:transparent;color:${tab === id ? '#fff' : 'oklch(60% 0.02 320)'};border-bottom:2px solid ${tab === id ? 'oklch(60% 0.2 340)' : 'transparent'};cursor:pointer">${label}</button>`;
    const isPublic = !!m.public;
    const newTabBody = `
      <input id="sf-modal-input" placeholder="Playlist name" onkeydown="if(event.key==='Enter')UI.confirmModal()" style="${inputStyle}" />
      <div style="display:flex;align-items:center;gap:10px;margin:2px 0 18px">
        <svg id="sf-pub-icon-off" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${isPublic ? 'oklch(50% 0.02 320)' : '#fff'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c1-3 4-5 9-5s8 2 9 5"></path><circle cx="7" cy="14" r="3"></circle><circle cx="17" cy="14" r="3"></circle><line x1="10" y1="14" x2="14" y2="14"></line></svg>
        <div id="sf-pub-track" onclick="UI.toggleModalPublic()" style="width:42px;height:24px;border-radius:12px;background:${isPublic ? 'oklch(60% 0.2 340)' : 'oklch(30% 0.03 320)'};position:relative;cursor:pointer;transition:background .15s;flex-shrink:0">
          <div id="sf-pub-thumb" style="width:18px;height:18px;border-radius:50%;background:#fff;position:absolute;top:3px;left:${isPublic ? '21px' : '3px'};transition:left .15s"></div>
        </div>
        <svg id="sf-pub-icon-on" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${isPublic ? '#fff' : 'oklch(50% 0.02 320)'}" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><line x1="3" y1="12" x2="21" y2="12"></line><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"></path></svg>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button onclick="UI.closeModal()" style="background:transparent;border:1px solid oklch(35% 0.03 320);color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Cancel</button>
        <button onclick="UI.confirmModal()" style="background:oklch(60% 0.2 340);border:none;color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Create</button>
      </div>`;
    const others = S.playlists.filter(p => p.owner !== S.auth.u && p.public);
    const shown = loadShownPublicIds();
    const existingTabBody = (others.length ? `
      <div class="pl-scroll" style="max-height:${others.length > 6 ? '324px' : 'none'};overflow-y:${others.length > 6 ? 'auto' : 'visible'};margin-bottom:14px">
        ${others.map(p => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 2px">
          <div style="min-width:0">
            <div style="font-size:13.5px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</div>
            <div style="font-size:11.5px;color:oklch(60% 0.02 320)">by ${esc(p.owner)} · ${p.songCount || 0} songs</div>
          </div>
          <div onclick='UI.togglePublicPlaylistShown(${jsArg(p.id)})' style="width:38px;height:22px;border-radius:11px;background:${shown.has(p.id) ? 'oklch(60% 0.2 340)' : 'oklch(30% 0.03 320)'};position:relative;cursor:pointer;flex-shrink:0;transition:background .15s">
            <div style="width:16px;height:16px;border-radius:50%;background:#fff;position:absolute;top:3px;left:${shown.has(p.id) ? '19px' : '3px'};transition:left .15s"></div>
          </div>
        </div>`).join('')}
      </div>
      <div style="font-size:11.5px;color:oklch(55% 0.02 320);margin-bottom:14px">Turn one on to add it to your sidebar.</div>`
      : `<div style="font-size:13px;color:oklch(60% 0.02 320);padding:16px 2px 20px">No public playlists from other users yet.</div>`) +
      `<div style="display:flex;justify-content:flex-end"><button onclick="UI.closeModal()" style="background:transparent;border:1px solid oklch(35% 0.03 320);color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Close</button></div>`;
    // Spotify-playlist-import tab (live API) is disabled: as of Spotify's
    // Feb 2026 Developer Mode restrictions, the Playlist Details/Items
    // endpoints 403 for every playlist (not just private ones) under Client
    // Credentials — confirmed empirically against multiple public playlist
    // links. Actually importing one live needs full Spotify user OAuth
    // (login/consent/token storage), which is a real feature to build later,
    // not a quick fix — see spotify-proxy/server.py's own /playlist endpoint
    // and UI.importSpotify/UI.cloudDownloadPlaylist in ui.js, still in place
    // and ready to re-wire once that lands.
    //
    // In the meantime, the "Import" tab below covers the "Export Metadata +
    // Match to Your Library" workaround: paste/upload a playlist export
    // (Exportify CSV, a JSON track list, or manual "Artist - Title" lines —
    // see parsePlaylistExport in search.js). It creates a real Navidrome
    // playlist right away (with the same public/private toggle as "New")
    // from whatever's already matched in the library (same fuzzy matcher web
    // search uses); everything else is resolved to real Spotify metadata + a
    // best-effort Deezer preview via findSpotifyTrack/findDeezerPreview
    // (Search still works, unlike Playlist Details/Items) and tracked in
    // S.pendingImports, shown as a "Not downloaded yet" section on the new
    // playlist page — see importPlaylistFromExport in ui.js. Nothing runs
    // the import script until the user presses Cloud Download (or a row's
    // own icon) there.
    const fileTabBody = `
      <input id="sf-file-name" placeholder="Playlist name" style="${inputStyle}" />
      <div style="display:flex;align-items:center;gap:10px;margin:2px 0 12px">
        <svg id="sf-pub-icon-off" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${isPublic ? 'oklch(50% 0.02 320)' : '#fff'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c1-3 4-5 9-5s8 2 9 5"></path><circle cx="7" cy="14" r="3"></circle><circle cx="17" cy="14" r="3"></circle><line x1="10" y1="14" x2="14" y2="14"></line></svg>
        <div id="sf-pub-track" onclick="UI.toggleModalPublic()" style="width:42px;height:24px;border-radius:12px;background:${isPublic ? 'oklch(60% 0.2 340)' : 'oklch(30% 0.03 320)'};position:relative;cursor:pointer;transition:background .15s;flex-shrink:0">
          <div id="sf-pub-thumb" style="width:18px;height:18px;border-radius:50%;background:#fff;position:absolute;top:3px;left:${isPublic ? '21px' : '3px'};transition:left .15s"></div>
        </div>
        <svg id="sf-pub-icon-on" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${isPublic ? '#fff' : 'oklch(50% 0.02 320)'}" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><line x1="3" y1="12" x2="21" y2="12"></line><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"></path></svg>
      </div>
      <label style="display:block;text-align:center;background:transparent;border:1px dashed oklch(40% 0.04 330);color:oklch(75% 0.02 320);padding:9px 0;border-radius:10px;font-size:12.5px;font-weight:600;cursor:pointer;margin-bottom:10px">
        Choose file (.csv / .json / .txt)
        <input type="file" id="sf-file-input" accept=".csv,.json,.txt" style="display:none" onchange="UI.handleImportFile(event)">
      </label>
      <textarea id="sf-file-text" placeholder="...or paste an Exportify CSV, a JSON track list, or one &quot;Artist - Title&quot; per line" style="${inputStyle};height:90px;resize:vertical;font-family:inherit;font-size:12.5px"></textarea>
      <div style="font-size:11.5px;color:oklch(58% 0.02 320);margin:2px 0 18px;line-height:1.5">Creates a real playlist right away from whatever's already in your library — use the Cloud Download button on its page to fetch the rest, one at a time. Export from <a href="https://exportify.net" target="_blank" rel="noopener" style="color:oklch(70% 0.15 330)">exportify.net</a> (or paste "Artist - Title" lines) to get a list.</div>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button onclick="UI.closeModal()" style="background:transparent;border:1px solid oklch(35% 0.03 320);color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Cancel</button>
        <button onclick="UI.importFromFile()" style="background:oklch(60% 0.2 340);border:none;color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Import</button>
      </div>`;
    const body = tab === 'existing' ? existingTabBody : tab === 'file' ? fileTabBody : newTabBody;
    return `
    <div style="position:fixed;inset:0;z-index:70;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center" onclick="UI.closeModal()">
      <div style="width:min(360px,90vw);background:oklch(20% 0.04 328 / 0.55);backdrop-filter:blur(28px) saturate(1.5);-webkit-backdrop-filter:blur(28px) saturate(1.5);border:1px solid oklch(50% 0.03 320 / 0.18);border-radius:14px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,0.6)" onclick="event.stopPropagation()">
        <div style="font-size:17px;font-weight:800;color:#fff;margin-bottom:14px">Playlists</div>
        <div style="display:flex;border-bottom:1px solid oklch(28% 0.04 330);margin-bottom:16px">${tabBtn('new', 'New')}${tabBtn('existing', 'Existing')}${tabBtn('file', 'Import')}</div>
        ${body}
      </div>
    </div>`;
  }
  if (m.type === 'coverCrop') {
    const cs = S.cropState || { scale: 1 };
    return `
    <div style="position:fixed;inset:0;z-index:70;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center" onclick="UI.closeModal()">
      <div style="width:min(340px,90vw);background:oklch(14% 0.04 328);border:1px solid oklch(30% 0.05 330);border-radius:14px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,0.6)" onclick="event.stopPropagation()">
        <div style="font-size:17px;font-weight:800;color:#fff;margin-bottom:6px">Adjust cover</div>
        <div style="font-size:12.5px;color:oklch(65% 0.02 320);margin-bottom:14px">Drag to reposition, use the slider to zoom.</div>
        <div id="sf-crop-frame" style="width:280px;height:280px;max-width:100%;border-radius:10px;overflow:hidden;background:#000;position:relative;margin:0 auto 16px;cursor:grab;touch-action:none;user-select:none" onpointerdown="UI.cropDragStart(event)">
          <img id="sf-crop-img" src="${cs.imgSrc}" draggable="false" onload="UI.cropImgReady()" style="position:absolute;pointer-events:none;user-select:none">
        </div>
        <input type="range" min="100" max="300" value="${Math.round(cs.scale * 100)}" oninput="UI.cropZoom(this.value)" style="width:100%;margin-bottom:18px">
        <div style="display:flex;justify-content:space-between;gap:10px">
          <button onclick="UI.removeCover()" style="background:transparent;border:1px solid oklch(35% 0.03 320);color:oklch(72% 0.14 20);padding:9px 14px;border-radius:18px;font-weight:700;font-size:12.5px;cursor:pointer">Remove cover</button>
          <div style="display:flex;gap:10px">
            <button onclick="UI.closeModal()" style="background:transparent;border:1px solid oklch(35% 0.03 320);color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Cancel</button>
            <button onclick="UI.saveCrop()" style="background:oklch(60% 0.2 340);border:none;color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Save</button>
          </div>
        </div>
      </div>
    </div>`;
  }
  const inputStyle = "width:100%;background:oklch(20% 0.03 320 / 0.7);border:1px solid oklch(30% 0.04 330 / 0.6);border-radius:10px;padding:11px 13px;color:#fff;font-size:14px;outline:none;margin-bottom:10px";
  const titles = {
    create: 'New playlist', rename: 'Rename playlist', deletePl: 'Delete playlist',
    radioCreate: 'Add radio station', radioEdit: 'Edit radio station', radioDelete: 'Delete radio station',
  };
  const danger = m.type === 'deletePl' || m.type === 'radioDelete';
  const confirmLabel = danger ? 'Delete' : (m.type === 'rename' || m.type === 'radioEdit') ? 'Save' : 'Create';
  let body;
  if (m.type === 'rename') {
    body = `<input id="sf-modal-input" value="${S.view.playlist ? esc(S.view.playlist.name) : ''}" placeholder="Playlist name" onkeydown="if(event.key==='Enter')UI.confirmModal()" style="${inputStyle};margin-bottom:16px" />`;
  } else if (m.type === 'radioCreate' || m.type === 'radioEdit') {
    const st = m.station || {};
    body = `
      <input id="sf-modal-input" value="${esc(st.name || '')}" placeholder="Station name" onkeydown="if(event.key==='Enter')UI.confirmModal()" style="${inputStyle}" />
      <input id="sf-modal-input2" value="${esc(st.streamUrl || '')}" placeholder="Stream URL (http://...)" onkeydown="if(event.key==='Enter')UI.confirmModal()" style="${inputStyle}" />
      <input id="sf-modal-input3" value="${esc(st.homePageUrl || '')}" placeholder="Homepage URL (optional)" onkeydown="if(event.key==='Enter')UI.confirmModal()" style="${inputStyle};margin-bottom:16px" />`;
  } else if (m.type === 'deletePl') {
    body = `<div style="font-size:13.5px;color:oklch(75% 0.02 320);margin-bottom:16px">Delete “${esc(S.view.playlist ? S.view.playlist.name : '')}”? This can’t be undone.</div>`;
  } else if (m.type === 'radioDelete') {
    body = `<div style="font-size:13.5px;color:oklch(75% 0.02 320);margin-bottom:16px">Delete “${esc(m.station ? m.station.name : '')}”? This can’t be undone.</div>`;
  }
  return `
  <div style="position:fixed;inset:0;z-index:70;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center" onclick="UI.closeModal()">
    <div style="width:min(360px,90vw);background:oklch(14% 0.04 328);border:1px solid oklch(30% 0.05 330);border-radius:14px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,0.6)" onclick="event.stopPropagation()">
      <div style="font-size:17px;font-weight:800;color:#fff;margin-bottom:14px">${titles[m.type] || ''}</div>
      ${body}
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button onclick="UI.closeModal()" style="background:transparent;border:1px solid oklch(35% 0.03 320);color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">Cancel</button>
        <button onclick="UI.confirmModal()" style="background:${danger ? 'oklch(55% 0.18 25)' : 'oklch(60% 0.2 340)'};border:none;color:#fff;padding:9px 18px;border-radius:18px;font-weight:700;font-size:13px;cursor:pointer">${confirmLabel}</button>
      </div>
    </div>
  </div>`;
}

function lyricsBodyHtml() {
  const l = S.lyrics;
  if (!l) return `<div style="padding:20px 18px;color:oklch(60% 0.02 320);font-size:13.5px">Play a song to see lyrics.</div>`;
  if (l.loading) return `<div style="padding:20px 18px;color:oklch(60% 0.02 320);font-size:13.5px">Loading lyrics…</div>`;
  if (l.none) return `<div style="padding:20px 18px;color:oklch(60% 0.02 320);font-size:13.5px">${esc(l.msg || 'No lyrics found for this song.')}</div>`;
  if (l.lines) {
    return `<div style="padding:6px 18px 40px;display:flex;flex-direction:column;gap:14px">` + l.lines.map((ln, i) => `
      <div id="sf-lyr-${i}" onclick="UI.seekLyric(${ln.start})" style="font-size:15px;font-weight:500;color:oklch(55% 0.02 320);cursor:pointer;transition:color .2s,font-size .2s;line-height:1.4">${esc(ln.value) || '&nbsp;'}</div>`).join('') + `</div>`;
  }
  return `<div style="padding:20px 18px;white-space:pre-line;font-size:14.5px;line-height:1.7;color:oklch(85% 0.02 320)">${esc(l.text)}</div>`;
}


// One heart button used everywhere — library song rows, the player bar, the
// full-screen now-playing view, and web/search rows — so the like control
// looks and animates identically across the whole app (the search-page style
// the user asked to standardize on). Filled = solid pink (no grey outline);
// hover scales, click pops. Options:
//   size     px (default 15)
//   pop      true → one-shot heartPop animation (just-clicked feedback)
//   rowHover true → adds .rowheart so .songrow CSS hides it until row hover
//            (stays visible once filled via .rowheart.on)
//   title    tooltip
// onClick is the JS to run; event.stopPropagation() is always prepended.
function heartBtnHtml(filled, onClick, opts) {
  opts = opts || {};
  const size = opts.size || 15;
  const title = opts.title || (filled ? 'Remove from Liked Songs' : 'Add to Liked Songs');
  const cls = 'heart-btn' + (opts.pop ? ' pop' : '') + (opts.rowHover ? ' rowheart' : '') + (filled ? ' on' : '');
  // data-favkey ('song:<id>' / 'album:<id>') lets refreshHearts() flip every
  // instance of this favourite in place after a star/unstar, instead of a full
  // render() rebuilding the whole list just to recolour one icon.
  const favAttr = opts.favKey ? ` data-favkey="${esc(opts.favKey)}"` : '';
  return `<span class="${cls}"${favAttr} title="${esc(title)}" onclick='event.stopPropagation();${onClick}' style="display:flex;flex-shrink:0;padding:4px;cursor:pointer">
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${filled ? 'oklch(62% 0.2 340)' : 'none'}" stroke="${filled ? 'oklch(62% 0.2 340)' : 'oklch(75% 0.02 320)'}" stroke-width="1.8"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>
          </span>`;
}
// The three playlist action buttons, shown on both local Navidrome playlists
// and imported Spotify playlists. Semantics differ by kind:
//   Like          — favourites the playlist itself (client-side, no Subsonic
//                   playlist-star API exists). On a Spotify playlist it ALSO
//                   kicks off the sequential import of every track.
//   Cloud Download — runs the import script for every not-yet-downloaded
//                   track, one at a time. Enabled on Spotify playlists, and
//                   on any real playlist that has pending imports
//                   (S.pendingImports — see importPlaylistFromExport/
//                   UI.addWebToPlaylist in ui.js); disabled otherwise, since
//                   there'd be nothing left to fetch.
//   Download       — export a zip (desktop) / save on-device (future .apk).
//                   Disabled everywhere for now.
function playlistActionsHtml(kind, likedKey, hasPending) {
  const liked = loadLikedPlaylists().has(likedKey);
  const isSpotify = kind === 'spotifyPlaylist';
  const heartIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="${liked ? 'oklch(62% 0.2 340)' : 'none'}" stroke="${liked ? 'oklch(62% 0.2 340)' : 'currentColor'}" stroke-width="1.8"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>`;
  const cloudIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4 4 0 0 1-.5-7.97A5 5 0 0 1 16 9a3.5 3.5 0 0 1 1 6.86"></path><polyline points="9 14 12 17 15 14"></polyline><line x1="12" y1="10.5" x2="12" y2="17"></line></svg>`;
  const dlIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;
  const btn = (label, icon, onClick, enabled, title) => `<button title="${esc(title || label)}"${enabled ? '' : ' disabled'} ${enabled ? `onclick='${onClick}'` : ''} style="display:flex;align-items:center;gap:7px;background:transparent;border:1px solid oklch(35% 0.03 320 / ${enabled ? '1' : '0.5'});color:${enabled ? 'oklch(88% 0.02 320)' : 'oklch(48% 0.02 320)'};padding:8px 15px;border-radius:18px;font-weight:700;font-size:12.5px;${enabled ? 'cursor:pointer' : 'cursor:default;opacity:.55;pointer-events:none'}">${icon}${label}</button>`;
  const cloudEnabled = isSpotify || !!hasPending;
  return `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:2px 0 4px">
      ${btn(liked ? 'Liked' : 'Like', heartIcon, 'UI.likePlaylist()', true, liked ? 'Unlike this playlist' : (isSpotify ? 'Like + import every track' : 'Like this playlist'))}
      ${btn('Cloud Download', cloudIcon, 'UI.cloudDownloadPlaylist()', cloudEnabled, cloudEnabled ? 'Import every track into your library, one at a time' : 'These tracks are already in your library')}
      ${btn('Download', dlIcon, '', false, 'Coming soon — export a zip / save on-device')}
    </div>`;
}
// Web/search-row heart — delegates to the shared button, adding the just-liked
// pop feedback (S.justLikedWeb is cleared right after the render that consumes
// it, so it never replays on an unrelated re-render).
function webHeartIconHtml(s, onClick, title) {
  return heartBtnHtml(!!s.liked, onClick, { pop: S.justLikedWeb && s.link === S.justLikedWeb, title });
}

function webArtistBitHtml(s) {
  return s.artist
    ? `<span style="cursor:pointer" onclick='event.stopPropagation();UI.openWebArtist(${jsArg(s.artist)}, ${jsArg(s.artistLink)})'>${esc(s.artist)}</span>`
    : '';
}

// Three states for a Spotify-sourced row that isn't in the library yet:
// a cloud-download icon to kick off the .scripted import, a spinner while
// it's running (S.importing, persisted so it survives a refresh), then it
// becomes a solid green cloud once webSearch()'s next pass finds the
// resulting file — same cloud silhouette as the not-downloaded icon, filled
// instead of outlined, so "done" reads as a natural progression of "pending"
// rather than an unrelated icon. Non-Spotify rows (no link to import from)
// and already-local rows get no button / the plain cloud respectively.
// onPlayLocal/onImportClick are passed in (rather than built from an index)
// since callers index into different arrays (S.webRes vs S.likedWeb).
function webImportIconHtml(s, onPlayLocal, onImportClick) {
  if (s.localSong) {
    return `<span title="Already on your server — play the full track" onclick='event.stopPropagation();${onPlayLocal}' style="display:flex;flex-shrink:0;padding:4px;cursor:pointer;color:oklch(72% 0.17 160)">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"></path></svg>
          </span>`;
  }
  if (s.src !== 'Spotify' || !s.link) return '';
  if (S.importing.has(s.link)) {
    return `<span title="Importing…" style="display:flex;flex-shrink:0;padding:4px;color:oklch(70% 0.02 320)">
            <svg class="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9" opacity=".25"></circle><path d="M21 12a9 9 0 0 0-9-9"></path></svg>
          </span>`;
  }
  return `<span title="Add to your library" onclick='event.stopPropagation();${onImportClick}' style="display:flex;flex-shrink:0;padding:4px;cursor:pointer;color:oklch(75% 0.02 320)">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 17a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 18 10a4 4 0 0 1 1 7.87"></path><polyline points="8 17 12 21 16 17"></polyline><line x1="12" y1="12" x2="12" y2="21"></line></svg>
          </span>`;
}

function webListHtml(pairs) {
  const curWebKey = (S.queue[S.qi] || {}).webKey;
  return `<div style="display:flex;flex-direction:column;gap:2px">` + pairs.map(({ s, i }) => {
    return `
        <div class="songrow ${curWebKey === s.preview ? 'playing' : ''}" style="${s.preview ? '' : 'cursor:default'}" onclick="${s.preview ? `UI.playWebAt(${i})` : ''}">
          <div style="width:40px;height:40px;border-radius:6px;background:oklch(20% 0.05 330);flex-shrink:0;overflow:hidden">
            ${s.art ? `<img src="${esc(s.art)}" loading="lazy" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}
          </div>
          <div style="flex:1;min-width:0">
            <div style="font-size:14px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</div>
            <div style="font-size:12.5px;color:oklch(65% 0.02 320);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${webArtistBitHtml(s)}${s.album ? ' · ' + esc(s.album) : ''} · <span style="color:oklch(55% 0.06 330)">${s.src}</span>${s.preview ? '' : ' · <span style="color:oklch(55% 0.02 320)">no preview</span>'}</div>
          </div>
          <div style="font-size:12.5px;color:oklch(60% 0.02 320);flex-shrink:0;width:38px;text-align:right;display:${isPhone() ? 'none' : 'block'}">${fmt(s.dur)}</div>
          ${webHeartIconHtml(s, `UI.likeWebSong(${i})`, 'Add to Liked Songs')}
          ${webImportIconHtml(s, `UI.playWebLocal(${i})`, `UI.importWebSong(${i})`)}
          <button class="iconbtn" style="padding:4px;flex-shrink:0" aria-label="More" onclick="UI.webMenu(${i}, event)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>
          </button>
        </div>`;
  }).join('') + `</div>
        <div style="color:oklch(50% 0.02 320);font-size:12px;padding:14px 4px">Web rows play a 30-second preview when one's available — full tracks open in YouTube / Spotify from the ⋯ menu.</div>`;
}

function webLikedListHtml(items) {
  // Once a liked web track is confirmed local (webSearch() backfills
  // rec.localSong when it finds the match), it's a real favourited library
  // song now — it already shows in the real Liked Songs list above, so it
  // "graduates" out of this shadow list instead of appearing in both.
  const pending = items.map((rec, i) => ({ rec, i })).filter(p => !p.rec.localSong);
  if (!pending.length) return '';
  const curWebKey = (S.queue[S.qi] || {}).webKey;
  return `<div class="sectitle" style="margin-top:26px">Liked from the web</div>
      <div style="display:flex;flex-direction:column;gap:2px">` + pending.map(({ rec, i }) => {
    const s = { ...rec, liked: true }; // everything in this list is, by definition, liked
    return `
        <div class="songrow ${curWebKey === s.preview ? 'playing' : ''}" style="${s.preview ? '' : 'cursor:default'}" onclick="${s.preview ? `UI.playLikedWebAt(${i})` : ''}">
          <div style="width:40px;height:40px;border-radius:6px;background:oklch(20% 0.05 330);flex-shrink:0;overflow:hidden">
            ${s.art ? `<img src="${esc(s.art)}" loading="lazy" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}
          </div>
          <div style="flex:1;min-width:0">
            <div style="font-size:14px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</div>
            <div style="font-size:12.5px;color:oklch(65% 0.02 320);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${webArtistBitHtml(s)}${s.album ? ' · ' + esc(s.album) : ''} · <span style="color:oklch(55% 0.06 330)">${s.src}</span>${s.preview ? '' : ' · <span style="color:oklch(55% 0.02 320)">no preview</span>'}</div>
          </div>
          <div style="font-size:12.5px;color:oklch(60% 0.02 320);flex-shrink:0;width:38px;text-align:right;display:${isPhone() ? 'none' : 'block'}">${fmt(s.dur)}</div>
          ${webHeartIconHtml(s, `UI.unlikeWebAt(${i})`, 'Remove from Liked Songs')}
          ${webImportIconHtml(s, `UI.playLikedWebAt(${i})`, `UI.retryImportLikedAt(${i})`)}
        </div>`;
  }).join('') + `</div>`;
}

function volIcon() {
  const off = S.muted || S.volume === 0;
  const spk = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>';
  const w1 = '<path d="M15.5 8.5a5 5 0 0 1 0 7"></path>';
  const w2 = '<path d="M18.5 5.5a9.5 9.5 0 0 1 0 13"></path>';
  const x = '<line x1="15.5" y1="9.5" x2="20.5" y2="14.5"></line><line x1="20.5" y1="9.5" x2="15.5" y2="14.5"></line>';
  const inner = off ? spk + x : S.volume < 50 ? spk + w1 : spk + w1 + w2;
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="oklch(75% 0.02 320)" stroke-width="2" stroke-linecap="round">${inner}</svg>`;
}

