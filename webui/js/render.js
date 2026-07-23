"use strict";
/* ================= rendering ================= */
function visibleItems() {
  let items = S.items;
  if (S.view.kind === 'albums' && S.activeGenres.length) items = items.filter(a => S.activeGenres.includes(a.genre));
  return items;
}

function viewLabel() {
  const v = S.view;
  if (v.kind === 'home') return 'Home';
  if (v.kind === 'album') return (S.detail && S.detail.info.name) || 'Album';
  if (v.kind === 'artist') return v.artist.name;
  if (v.kind === 'webartist') return v.artist.name;
  if (v.kind === 'playlist') return v.playlist.name;
  if (v.kind === 'spotifyPlaylist') return (S.spotifyPl && S.spotifyPl.name) || 'Spotify playlist';
  if (v.kind === 'liked') return 'Liked Songs';
  if (v.kind === 'search') return 'Search';
  if (v.kind === 'shares') return 'Shares';
  if (v.kind === 'radios') return 'Radios';
  return (ALBUM_NAV.find(a => a.id === v.nav) || NAV_MAIN.find(a => a.id === v.nav) || {}).label || '';
}

function render() {
  if (!S.auth) { renderLogin(); return; }
  // Preserve scroll across the full-DOM rebuild: app.innerHTML recreates the
  // #sf-scroll container fresh (scrollTop 0), so an in-place action (favourite,
  // menu open/close, panel toggle) would otherwise jump the page to the top.
  // Real navigations (go()/back()) set S.resetScroll so they still start at top.
  const prevScroll = S.resetScroll ? 0 : (document.getElementById('sf-scroll') ? document.getElementById('sf-scroll').scrollTop : 0);
  const phone = isPhone(), overlay = isOverlay(), rail = !overlay && S.sidebarCollapsed;
  const playerH = phone ? 68 : 84;
  // On desktop, push the main content over instead of letting the queue/lyrics
  // side panel float on top of it — otherwise row text and controls underneath
  // (e.g. a song's ⋯ menu) end up hidden behind the panel instead of just
  // truncating. On phone the panel is already full-width, so there's nothing
  // to push.
  const sidePanelW = phone ? 0 : (S.queueOpen ? 340 : (S.lyricsOpen ? 400 : 0));
  // Sidebar only shows your own playlists plus other users' public ones
  // you've explicitly turned on via the "+ New playlist" > Existing tab —
  // everyone's public playlists don't clutter your sidebar by default.
  const shownPublicIds = loadShownPublicIds();
  const visiblePlaylists = S.playlists.filter(pl => pl.owner === S.auth.u || shownPublicIds.has(pl.id));
  const v = S.view;

  app.innerHTML = `
  <div style="width:100%;height:100vh;position:relative;display:flex;flex-direction:column;color:oklch(92% 0.01 320);overflow:hidden">
    <div style="height:56px;flex-shrink:0;position:relative;z-index:30;display:flex;align-items:center;justify-content:space-between;padding:0 20px;background:linear-gradient(180deg, oklch(26% 0.1 335 / 0.9), oklch(14% 0.04 330 / 0.9));border-bottom:1px solid oklch(30% 0.05 330 / 0.5);backdrop-filter:blur(10px)">
      <div style="display:flex;align-items:center;gap:10px">
        <button class="iconbtn" style="color:oklch(92% 0.01 320);padding:4px" aria-label="Menu" onclick="UI.toggleSidebar()">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
        </button>
        <button class="iconbtn" style="padding:4px;opacity:${viewStack.length ? 0.9 : 0.3}" aria-label="Back" onclick="UI.back()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><polyline points="14 6 8 12 14 18"></polyline></svg>
        </button>
        <div style="font-size:15px;font-weight:600;letter-spacing:0.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:${phone ? '120px' : '340px'}">${esc(viewLabel())}</div>
      </div>
      <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:9px">
        <div id="sf-eye" style="width:26px;height:26px;border-radius:50%;background:oklch(60% 0.2 340);position:relative;overflow:hidden;flex-shrink:0">
          <div id="sf-pupil" style="position:absolute;width:15px;height:15px;border-radius:50%;background:oklch(14% 0.04 330);top:5.5px;left:5.5px;transition:transform .12s ease-out"></div>
        </div>
        <div onclick="UI.nav('home')" style="font-size:17px;font-weight:700;letter-spacing:0.5px;color:#fff;cursor:pointer;display:${vw() < 420 ? 'none' : 'block'}">Spookyfi</div>
      </div>
      <div style="display:flex;align-items:center;gap:14px;position:relative">
        <div style="width:30px;height:30px;border-radius:50%;background:oklch(50% 0.2 335);display:flex;align-items:center;justify-content:center;cursor:pointer" onclick="UI.toggleAccount()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 4-6 8-6s8 2 8 6"></path></svg>
        </div>
        ${S.accountOpen ? `
        <div style="position:fixed;inset:0;z-index:29" onclick="UI.toggleAccount()"></div>
        <div style="position:absolute;top:40px;right:0;background:oklch(16% 0.05 330);border:1px solid oklch(30% 0.05 330);border-radius:10px;padding:6px;width:170px;box-shadow:0 10px 30px rgba(0,0,0,0.5);z-index:50">
          <div class="menu-row" style="padding:8px 10px;font-size:13px;border-radius:6px;color:oklch(70% 0.02 320)">${esc(S.auth.u)}</div>
          <div class="menu-row" style="padding:8px 10px;font-size:13px;border-radius:6px;cursor:pointer" onclick="UI.toggleAccount();UI.nav('radios')">Radios</div>
          <div class="menu-row" style="padding:8px 10px;font-size:13px;border-radius:6px;cursor:pointer" onclick="UI.openShares()">Shares</div>
          <div class="menu-row" style="padding:8px 10px;font-size:13px;border-radius:6px;cursor:pointer" onclick="window.open('/app/','_blank')">Admin (Navidrome)</div>
          <div class="menu-row" style="padding:8px 10px;font-size:13px;border-radius:6px;cursor:pointer;color:oklch(70% 0.15 20)" onclick="UI.logout()">Log out</div>
        </div>` : ''}
      </div>
    </div>

    ${S.playlistImportBatch ? importBatchBannerHtml() : ''}

    <div style="flex:1;display:flex;min-height:0;position:relative;z-index:31">
      ${overlay ? `<div id="sf-backdrop" onclick="UI.closeSidebar()" style="display:${S.sidebarOpen ? 'block' : 'none'};position:fixed;top:56px;bottom:${playerH}px;left:0;right:0;background:rgba(0,0,0,0.55);z-index:15"></div>` : ''}

      <div id="sf-sidebar" style="width:${overlay ? (phone ? '82%' : '270px') : (rail ? '64px' : '250px')};flex-shrink:0;background:oklch(16% 0.03 325 / 0.5);backdrop-filter:blur(28px) saturate(1.5);-webkit-backdrop-filter:blur(28px) saturate(1.5);border-right:1px solid oklch(50% 0.03 320 / 0.18);overflow-y:auto;overflow-x:hidden;padding:18px 0 90px;position:${overlay ? 'fixed' : 'relative'};top:${overlay ? '56px' : 'auto'};bottom:${overlay ? '0' : 'auto'};left:${overlay ? '0' : 'auto'};height:${overlay ? 'calc(100vh - 56px)' : 'auto'};z-index:20;transform:${overlay ? (S.sidebarOpen ? 'translateX(0)' : 'translateX(-105%)') : 'none'};transition:transform .25s ease;box-shadow:${overlay && S.sidebarOpen ? '10px 0 40px rgba(0,0,0,0.5)' : 'none'}">

        ${NAV_MAIN.map(it => `
          <div class="navitem ${v.nav === it.id ? 'active' : ''}" title="${it.label}" style="${rail ? 'justify-content:center;padding:9px 0' : ''}" onclick="UI.nav('${it.id}')">
            <span style="display:flex;width:18px;height:18px;flex-shrink:0">${NAV_ICON[it.id]}</span>${rail ? '' : it.label}
          </div>`).join('')}

        <div style="height:1px;background:oklch(25% 0.04 330 / 0.5);margin:14px 20px"></div>

        ${rail ? '' : `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 20px 12px;cursor:pointer" onclick="UI.toggleAlbums()">
          <div style="display:flex;align-items:center;gap:8px;color:oklch(95% 0.01 320);font-weight:700;font-size:14px;letter-spacing:0.3px;text-transform:uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5z"></path></svg>
            Albums
          </div>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="transform:rotate(${S.albumsExpanded ? 0 : -90}deg);transition:transform .15s"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </div>`}
        ${S.albumsExpanded || rail ? ALBUM_NAV.map(it => `
          <div class="navitem ${v.kind === 'albums' && v.nav === it.id ? 'active' : ''}" title="${it.label}" style="${rail ? 'justify-content:center;padding:9px 0' : ''}" onclick="UI.nav('${it.id}')">
            <span style="display:flex;width:18px;height:18px;flex-shrink:0">${ALB_ICON[it.id]}</span>${rail ? '' : it.label}
          </div>`).join('') : ''}

        <div style="height:1px;background:oklch(25% 0.04 330 / 0.5);margin:14px 20px"></div>

        ${rail ? '' : `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 20px 12px;cursor:pointer" onclick="UI.togglePlaylists()">
          <div style="display:flex;align-items:center;gap:8px;color:oklch(95% 0.01 320);font-weight:700;font-size:14px;letter-spacing:0.3px;text-transform:uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
            Playlists
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" style="cursor:pointer" onclick="event.stopPropagation();UI.openNewPlaylist(null)"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="transform:rotate(${S.playlistsExpanded ? 0 : -90}deg);transition:transform .15s"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </div>
        </div>`}
        ${S.playlistsExpanded || rail ? visiblePlaylists.map(pl => rail ? `
          <div class="plitem ${v.kind === 'playlist' && v.playlist.id === pl.id ? 'active' : ''}" title="${esc(pl.name)}" style="justify-content:center;padding:6px 0" onclick='UI.openPlaylist(${jsArg({ id: pl.id, name: pl.name })})'>
            <span style="width:28px;height:28px;border-radius:50%;background:oklch(30% 0.14 340);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:#fff;flex-shrink:0">${esc((pl.name || '?')[0].toUpperCase())}</span>
          </div>` : `
          <div class="plitem ${v.kind === 'playlist' && v.playlist.id === pl.id ? 'active' : ''}" onclick='UI.openPlaylist(${jsArg({ id: pl.id, name: pl.name })})'>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(pl.name)}${pl.owner !== S.auth.u ? ' <span style=\"color:oklch(55% 0.02 320);font-weight:400\">(shared)</span>' : ''}</span>
            <span style="font-size:11px;color:oklch(55% 0.02 320);flex-shrink:0">${pl.songCount || 0}</span>
          </div>`).join('') || (rail ? '' : '<div style="padding:4px 20px;font-size:12.5px;color:oklch(50% 0.02 320)">No playlists yet</div>') : ''}
      </div>

      <div id="sf-scroll" style="flex:1;display:flex;flex-direction:column;min-width:0;overflow-y:auto;padding-bottom:${playerH + 8}px;padding-right:${sidePanelW}px;transition:padding-right .2s ease">
        <div style="padding:24px 32px 8px;display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <div style="position:relative;flex:1;min-width:220px;max-width:420px">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="oklch(60% 0.02 320)" stroke-width="2" style="position:absolute;left:14px;top:50%;transform:translateY(-50%)"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <input id="sf-search" placeholder="What do you want to listen to?" value="${esc(S.q)}" oninput="UI.search(this.value)" onfocus="UI.searchFocus()" style="width:100%;background:oklch(20% 0.03 320 / 0.7);border:1px solid oklch(30% 0.04 330 / 0.6);border-radius:22px;padding:11px 16px 11px 40px;color:#fff;font-size:14px;outline:none" />
          </div>
          ${v.kind === 'radios' ? `<button class="chip" onclick="UI.openNewRadio()" style="display:flex;align-items:center;gap:6px">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>Add station</button>` : ''}
        </div>

        ${v.kind === 'albums' && S.genres.length ? `<div style="padding:8px 32px 8px;display:flex;gap:10px;flex-wrap:wrap">
          ${S.genres.map(g => `<button class="chip ${S.activeGenres.includes(g) ? 'on' : ''}" onclick='UI.toggleGenre(${jsArg(g)})'>${esc(g)}</button>`).join('')}
        </div>` : ''}

        <div style="padding:10px 32px 24px">${renderView(phone)}</div>
      </div>

      ${S.queueOpen ? `
      <div style="position:fixed;top:56px;bottom:${playerH}px;left:0;right:0;z-index:${S.nowPlayingOpen ? 36 : 21}" onclick="UI.toggleQueue()"></div>
      <div style="position:fixed;right:0;top:56px;bottom:${playerH}px;width:${phone ? '100%' : '340px'};z-index:${S.nowPlayingOpen ? 37 : 22};background:oklch(17% 0.03 325 / 0.5);backdrop-filter:blur(28px) saturate(1.5);-webkit-backdrop-filter:blur(28px) saturate(1.5);border-left:1px solid oklch(50% 0.03 320 / 0.18);overflow-y:auto;padding:14px 0">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 18px 10px">
          <div style="font-size:16px;font-weight:800;color:#fff">Queue</div>
          <button class="iconbtn" style="padding:4px" onclick="UI.toggleQueue()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg></button>
        </div>
        ${S.queue.length ? S.queue.map((s, i) => `
        ${s.viaAutoplay && (i === 0 || !S.queue[i - 1].viaAutoplay) ? `<div style="display:flex;align-items:center;gap:8px;padding:10px 18px 4px;font-size:11px;font-weight:700;letter-spacing:0.5px;color:oklch(65% 0.16 340);text-transform:uppercase">${ICONS.infinity} Autoplay</div>` : ''}
        <div class="songrow ${i === S.qi ? 'playing' : ''}" style="padding:8px 10px 8px 18px;${s.viaAutoplay && i !== S.qi ? 'opacity:.7' : ''}" onclick="UI.jumpQueue(${i})">
          <span style="width:18px;text-align:right;font-size:12px;color:oklch(60% 0.02 320);flex-shrink:0">${i + 1}</span>
          <div style="flex:1;min-width:0">
            <div style="font-size:13.5px;font-weight:600;color:${i === S.qi ? 'oklch(75% 0.18 340)' : '#fff'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title || s.name)}</div>
            <div style="font-size:12px;color:oklch(65% 0.02 320);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fmtArtist(s.artist))}</div>
          </div>
          ${s.viaAutoplay ? `<span title="Added by Autoplay" style="display:flex;flex-shrink:0;color:oklch(65% 0.16 340)">${ICONS.infinity.replace(/width="18" height="18"/, 'width="14" height="14"')}</span>` : ''}
          <div style="font-size:12px;color:oklch(60% 0.02 320);flex-shrink:0">${fmt(s.duration)}</div>
          <button class="iconbtn rowmenu" style="padding:4px;flex-shrink:0" aria-label="More" onclick="UI.queueMenu(${i}, event)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>
          </button>
        </div>`).join('') : '<div style="padding:10px 18px;font-size:13px;color:oklch(60% 0.02 320)">Queue is empty — play something.</div>'}
      </div>` : ''}
      ${S.lyricsOpen ? `
      <div style="position:fixed;top:56px;bottom:${playerH}px;left:0;right:0;z-index:21" onclick="UI.toggleLyrics()"></div>
      <div style="position:fixed;right:0;top:56px;bottom:${playerH}px;width:${phone ? '100%' : '400px'};z-index:22;background:oklch(17% 0.03 325 / 0.5);backdrop-filter:blur(28px) saturate(1.5);-webkit-backdrop-filter:blur(28px) saturate(1.5);border-left:1px solid oklch(50% 0.03 320 / 0.18);overflow-y:auto;padding:14px 0">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 18px 10px">
          <div style="font-size:16px;font-weight:800;color:#fff">Lyrics</div>
          <button class="iconbtn" style="padding:4px" onclick="UI.toggleLyrics()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg></button>
        </div>
        ${lyricsBodyHtml()}
      </div>` : ''}
      ${S.nowPlayingOpen ? nowPlayingHtml() : ''}
      ${S.modal ? modalHtml() : ''}
    </div>

    <div id="sf-player" style="height:${playerH}px;flex-shrink:0;position:relative;z-index:25;background:oklch(15% 0.03 325 / 0.5);backdrop-filter:blur(28px) saturate(1.5);-webkit-backdrop-filter:blur(28px) saturate(1.5);border-top:1px solid oklch(50% 0.03 320 / 0.18);display:flex;align-items:center;padding:0 14px;gap:14px"></div>
  </div>`;
  const sc = document.getElementById('sf-scroll');
  if (sc && prevScroll) sc.scrollTop = prevScroll;
  S.resetScroll = false;
  updatePlayerBar();
  renderMenuLayer(); // keep an open context menu in sync after a full render
  wireEye();
}

// Writes only the #sf-menu-layer node from S.menu, so opening/closing a context
// menu (songMenu/webMenu/queueMenu/plMenu/radioMenu/closeMenu) doesn't rebuild
// the whole list. menuHtml() reads S.ctx/S.webRes/S.queue/S.items, which the
// last full render already populated for the current view, so this is safe to
// call on its own without re-rendering.
function renderMenuLayer() {
  const layer = document.getElementById('sf-menu-layer');
  if (!layer) return;
  layer.innerHTML = S.menu ? menuHtml() : '';
}

function renderView(phone) {
  const v = S.view;
  const cardW = phone ? 'calc(50vw - 48px)' : (vw() < 1280 ? '170px' : '190px');

  if (v.kind === 'home') {
    if (!S.home) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Loading…</div>';
    const hist = S.history || [];
    const madeFor = S.playlists.filter(pl => /daily jams|weekly jams|weekly exploration|discover/i.test(pl.name || ''));
    const ownPls = S.playlists.filter(pl => !madeFor.includes(pl));
    // Quick-access grid: the handful of things you'd resume in one tap,
    // Spotify-home style — Liked Songs plus your playlists — above the
    // fuller shelves below rather than instead of them.
    const quickItems = [{
      name: 'Liked Songs',
      art: `<div style="width:100%;height:100%;background:linear-gradient(135deg, oklch(55% 0.16 280), oklch(68% 0.2 340));display:flex;align-items:center;justify-content:center"><svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg></div>`,
      onclick: 'UI.nav("liked")',
    }].concat(madeFor.concat(ownPls).slice(0, 7).map(pl => ({
      name: pl.name,
      art: `<img src="${esc(customCover('playlist', pl.id) || coverUrl(pl.coverArt || pl.id, 120))}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">`,
      onclick: `UI.openPlaylist(${jsArg({ id: pl.id, name: pl.name })})`,
    })));
    const quickGridHtml = `<div class="qgrid">${quickItems.map(quickTileHtml).join('')}</div>`;
    const madeForHtml = madeFor.length ? `<div class="sectitle">Made for you</div><div class="shelf">${madeFor.map(pl => playlistCardHtml(pl, cardW, true)).join('')}</div>` : '';
    const ml = S.home.moreLike;
    const mlHtml = ml ? `<div class="sectitle">More like ${esc(fmtArtist(ml.artist))}</div><div style="display:flex;flex-direction:column;gap:2px">` + ml.songs.slice(0, 8).map((s, i) => `
      <div class="songrow" onclick="UI.playMoreLike(${i})">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="color:oklch(70% 0.02 320);flex-shrink:0"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</div>
          <div style="font-size:12.5px;color:oklch(65% 0.02 320);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fmtArtist(s.artist))}${s.album ? ' · ' + esc(s.album) : ''}</div>
        </div>
        <div style="font-size:12.5px;color:oklch(60% 0.02 320);flex-shrink:0">${fmt(s.duration)}</div>
      </div>`).join('') + `</div>` : '';
    const histHtml = hist.length ? `<div class="sectitle">Recently played</div>` + songListHtml(hist.slice(0, 10), { showAlbum: true, halfWidth: !phone }) : '';
    const plHtml = ownPls.length ? `<div class="sectitle">Your playlists</div><div class="shelf">${ownPls.map(pl => playlistCardHtml(pl, cardW)).join('')}</div>` : '';
    const any = hist.length || S.playlists.length || ml || S.home.recent.length || S.home.newest.length || S.home.starred.length;
    if (!any) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Nothing here yet. Drop music into the library and it will appear.</div>';
    return quickGridHtml
      + madeForHtml
      + mlHtml
      + histHtml
      + plHtml
      + shelfHtml('Recently added', S.home.newest, cardW)
      + shelfHtml('Your favourites', S.home.starred, cardW);
  }

  if (v.kind === 'albums') {
    const items = visibleItems();
    if (!items.length) return `<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">${v.nav === 'favourites' ? 'No favourites yet — tap the heart on an album to save it here.' : 'No albums here yet.'}</div>`;
    return `<div style="display:flex;flex-wrap:wrap;gap:22px">` + items.map(a => cardHtml(a, cardW)).join('') + `</div>`;
  }

  if (v.kind === 'album') {
    if (!S.detail) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Loading…</div>';
    const al = S.detail.info, songs = S.detail.songs;
    const total = songs.reduce((t, s) => t + (s.duration || 0), 0);
    const coverSize = phone ? 140 : 210;
    const fav = S.favAlbumIds.has(al.id);
    return `
      <div style="display:flex;gap:26px;align-items:flex-end;flex-wrap:wrap;margin-bottom:6px">
        <div class="cover-edit" style="width:${coverSize}px;height:${coverSize}px;border-radius:10px;overflow:hidden;background:oklch(14% 0.03 325);box-shadow:0 14px 40px rgba(0,0,0,.55);flex-shrink:0;position:relative;cursor:pointer" onclick='UI.pickCover("album", ${jsArg(al.id)})' title="Change cover">
          <img src="${customCover('album', al.id) || coverUrl(al.coverArt || al.id, 400)}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">
          <div class="cover-edit-hint" style="position:absolute;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .15s">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
          </div>
        </div>
        <div style="min-width:200px;flex:1">
          <div style="font-size:11.5px;font-weight:700;letter-spacing:1px;color:oklch(70% 0.02 320);text-transform:uppercase">Album</div>
          <div style="font-size:${phone ? '26px' : '38px'};font-weight:800;color:#fff;line-height:1.1;margin:6px 0 10px">${esc(al.name)}</div>
          <div style="font-size:13.5px;color:oklch(75% 0.02 320)">
            <span style="color:#fff;font-weight:700;cursor:pointer" onclick='${al.artistId ? `UI.openArtist(${jsArg({ id: al.artistId, name: al.artist })})` : ''}'>${esc(fmtArtist(al.artist))}</span>
            ${al.year ? ' · ' + al.year : ''} · ${songs.length} songs · ${Math.max(1, Math.round(total / 60))} min
          </div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:18px;margin:18px 0 10px">
        <button class="bigplay" onclick="UI.playCtx(0)"><svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" style="margin-left:2px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg></button>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="oklch(75% 0.02 320)" stroke-width="2" stroke-linecap="round" style="cursor:pointer" onclick="UI.playCtxShuffled()">${ICONS.shuffle.replace(/<svg[^>]*>|<\/svg>/g, '')}</svg>
        ${heartBtnHtml(fav, `UI.favAlbum(${jsArg(al.id)})`, { size: 22, title: fav ? 'Remove from favourites' : 'Add to favourites', favKey: 'album:' + al.id })}
        <button onclick='UI.startRadioSeed(${jsArg(al.id)})' style="display:flex;align-items:center;gap:7px;background:transparent;border:1px solid oklch(35% 0.03 320);color:oklch(85% 0.02 320);padding:8px 16px;border-radius:18px;font-weight:700;font-size:12.5px;cursor:pointer">${ICONS.radio} Radio</button>
      </div>
      ${songListHtml(songs, { numbered: true })}`;
  }

  if (v.kind === 'artists') {
    if (!S.items.length) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">No artists yet.</div>';
    return `<div style="display:flex;flex-wrap:wrap;gap:20px">` + S.items.map(ar => artistHtml(ar, 120)).join('') + `</div>`;
  }

  if (v.kind === 'artist') {
    if (!S.artistDetail) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Loading…</div>';
    const ad = S.artistDetail, ar = ad.artist;
    const imgSize = phone ? 120 : 170;
    const heroImg = ad.image || (ar.coverArt ? coverUrl(ar.coverArt, 300) : '');
    const bioFull = ad.bio || '';
    const BIO_CLAMP = 280;
    const isLong = bioFull.length > BIO_CLAMP;
    const bioShort = isLong ? bioFull.slice(0, BIO_CLAMP).replace(/\s+\S*$/, '') + '…' : bioFull;
    return `
      <div style="display:flex;gap:26px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
        <div style="width:${imgSize}px;height:${imgSize}px;border-radius:50%;overflow:hidden;background:oklch(30% 0.14 340);display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:800;color:#fff;box-shadow:0 14px 40px rgba(0,0,0,.5);flex-shrink:0">
          ${heroImg ? `<img src="${esc(heroImg)}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">` : esc((ar.name || '?')[0])}
        </div>
        <div>
          <div style="font-size:11.5px;font-weight:700;letter-spacing:1px;color:oklch(70% 0.02 320);text-transform:uppercase">Artist</div>
          <div style="font-size:${phone ? '28px' : '42px'};font-weight:800;color:#fff;line-height:1.1;margin-top:6px">${esc(ar.name)}</div>
          <div style="font-size:13.5px;color:oklch(75% 0.02 320);margin-top:8px">${ad.albums.length} album${ad.albums.length === 1 ? '' : 's'}</div>
          ${ad.genres && ad.genres.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${ad.genres.slice(0, 5).map(g => `<span class="chip" style="cursor:default">${esc(g)}</span>`).join('')}</div>` : ''}
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:14px;margin:14px 0 6px">
        <button onclick='UI.startRadioSeed(${jsArg(ar.id)})' style="display:flex;align-items:center;gap:7px;background:transparent;border:1px solid oklch(35% 0.03 320);color:oklch(85% 0.02 320);padding:8px 16px;border-radius:18px;font-weight:700;font-size:12.5px;cursor:pointer">${ICONS.radio} Radio</button>
      </div>
      ${bioFull ? `<div style="max-width:720px;font-size:13.5px;line-height:1.55;color:oklch(80% 0.02 320);margin:6px 0 20px;white-space:pre-line">${esc(S.bioExpanded ? bioFull : bioShort)}${isLong ? ` <span style="color:oklch(78% 0.16 330);cursor:pointer;font-weight:600" onclick="UI.toggleBio()">${S.bioExpanded ? 'less' : 'more'}</span>` : ''}</div>` : ''}
      ${ad.topSongs.length ? `<div class="sectitle">Popular</div>` + songListHtml(ad.topSongs, { numbered: true, showAlbum: true }) : ''}
      <div class="sectitle">Albums</div>
      <div style="display:flex;flex-wrap:wrap;gap:22px">${ad.albums.map(a => cardHtml(a, cardW)).join('')}</div>
      ${ad.similar.length ? `<div class="sectitle">Fans also like</div><div class="shelf">${ad.similar.map(sa => fanArtistHtml(sa, 110)).join('')}</div>` : ''}`;
  }

  if (v.kind === 'webartist') {
    if (!S.webArtistDetail) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Loading…</div>';
    const wd = S.webArtistDetail;
    const imgSize = phone ? 120 : 170;
    const bioFull = wd.bio || '';
    const BIO_CLAMP = 280;
    const isLong = bioFull.length > BIO_CLAMP;
    const bioShort = isLong ? bioFull.slice(0, BIO_CLAMP).replace(/\s+\S*$/, '') + '…' : bioFull;
    return `
      <div style="display:flex;gap:26px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
        <div style="width:${imgSize}px;height:${imgSize}px;border-radius:50%;overflow:hidden;background:oklch(30% 0.14 340);display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:800;color:#fff;box-shadow:0 14px 40px rgba(0,0,0,.5);flex-shrink:0">
          ${wd.image ? `<img src="${esc(wd.image)}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">` : esc((wd.name || '?')[0])}
        </div>
        <div>
          <div style="font-size:11.5px;font-weight:700;letter-spacing:1px;color:oklch(70% 0.02 320);text-transform:uppercase">Artist · not in your library</div>
          <div style="font-size:${phone ? '28px' : '42px'};font-weight:800;color:#fff;line-height:1.1;margin-top:6px">${esc(wd.name)}</div>
          ${wd.listeners ? `<div style="font-size:13.5px;color:oklch(75% 0.02 320);margin-top:8px">${wd.listeners.toLocaleString()} listeners on Last.fm</div>` : ''}
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:14px;margin:14px 0 6px">
        <button onclick='UI.searchRecent(${jsArg(wd.name)})' style="display:flex;align-items:center;gap:7px;background:transparent;border:1px solid oklch(35% 0.03 320);color:oklch(85% 0.02 320);padding:8px 16px;border-radius:18px;font-weight:700;font-size:12.5px;cursor:pointer">View catalog</button>
        ${wd.spotifyLink ? `<a href="${esc(wd.spotifyLink)}" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:7px;background:transparent;border:1px solid oklch(35% 0.03 320);color:oklch(85% 0.02 320);padding:8px 16px;border-radius:18px;font-weight:700;font-size:12.5px;text-decoration:none">Open on Spotify</a>` : ''}
      </div>
      ${bioFull ? `<div style="max-width:720px;font-size:13.5px;line-height:1.55;color:oklch(80% 0.02 320);margin:6px 0 20px;white-space:pre-line">${esc(S.bioExpanded ? bioFull : bioShort)}${isLong ? ` <span style="color:oklch(78% 0.16 330);cursor:pointer;font-weight:600" onclick="UI.toggleBio()">${S.bioExpanded ? 'less' : 'more'}</span>` : ''}</div>` : `<div style="color:oklch(60% 0.02 320);font-size:13.5px;margin:6px 0 20px">No biography found — see README "Web search" to set up the Last.fm key.</div>`}
      ${wd.similar.length ? `<div class="sectitle">Fans also like</div><div class="shelf">${wd.similar.slice(0, 12).map(sa => webArtistCardHtml(sa, 110)).join('')}</div>` : ''}`;
  }

  if (v.kind === 'liked' || v.kind === 'playlist') {
    const songs = S.items;
    S.ctx = songs;
    const total = songs.reduce((t, s) => t + (s.duration || 0), 0);
    const title = v.kind === 'liked' ? 'Liked Songs' : v.playlist.name;
    const plMeta = v.kind === 'playlist' ? (S.playlists.find(p => p.id === v.playlist.id) || v.playlist) : null;
    // Tracks resolved (via a file import or "Add to playlist" on a web/Spotify
    // result) but not downloaded yet — see importPlaylistFromExport/
    // UI.addWebToPlaylist in ui.js. Graduates into the real song list above
    // (and out of here) once checkImportsAgainstLibrary (search.js) finds it.
    const pending = v.kind === 'playlist' ? (S.pendingImports[v.playlist.id] || []) : [];
    const coverSize = phone ? 150 : 200;
    const coverBox = v.kind === 'playlist' ? `
        <div class="cover-edit" style="width:${coverSize}px;height:${coverSize}px;border-radius:10px;overflow:hidden;background:oklch(14% 0.03 325);box-shadow:0 14px 40px rgba(0,0,0,.55);position:relative;cursor:pointer;margin-bottom:16px" onclick='UI.pickCover("playlist", ${jsArg(v.playlist.id)})' title="Change cover">
          <img src="${customCover('playlist', v.playlist.id) || coverUrl((plMeta && plMeta.coverArt) || v.playlist.id, 400)}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">
          <div class="cover-edit-hint" style="position:absolute;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .15s">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
          </div>
        </div>` : '';
    const metaLine = v.kind === 'playlist'
      ? [plMeta && plMeta.owner ? esc(plMeta.owner) : '', plMeta && plMeta.public ? 'Public' : 'Private', `${songs.length} song${songs.length === 1 ? '' : 's'}`, `${Math.round(total / 60)} min`].filter(Boolean).join(' · ')
      : `${songs.length} song${songs.length === 1 ? '' : 's'} · ${Math.round(total / 60)} min`;
    const hero = `
      <div style="margin:4px 0 18px">
        ${coverBox}
        <div style="font-size:26px;font-weight:800;color:#fff;margin-bottom:14px">${esc(title)}</div>
        <div style="display:flex;align-items:center;gap:18px;margin-bottom:12px">
          <button class="bigplay" onclick="UI.playCtx(0)" style="${songs.length ? '' : 'opacity:.35;pointer-events:none'}"><svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" style="margin-left:2px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg></button>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="oklch(75% 0.02 320)" stroke-width="2" stroke-linecap="round" style="cursor:pointer;${songs.length ? '' : 'opacity:.35;pointer-events:none'}" onclick="UI.playCtxShuffled()">${ICONS.shuffle.replace(/<svg[^>]*>|<\/svg>/g, '')}</svg>
          ${v.kind === 'playlist' ? `
          <button class="iconbtn" style="padding:4px" aria-label="Playlist options" onclick="UI.plMenu(event)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>
          </button>` : ''}
        </div>
        ${v.kind === 'playlist' ? playlistActionsHtml('playlist', 'nd:' + v.playlist.id, pending.length > 0) : ''}
        <div style="font-size:12.5px;color:oklch(68% 0.02 320);margin-top:8px">${metaLine}${pending.length ? ` · ${pending.length} not downloaded yet` : ''}</div>
      </div>`;
    const likedWebSection = v.kind === 'liked' ? webLikedListHtml(S.likedWeb) : '';
    let pendingSection = '';
    if (pending.length) {
      S.webRes = pending; // reuse the web-row handlers (likeWebSong/webMenu/importWebSong index into S.webRes)
      pendingSection = `<div class="sectitle" style="margin-top:26px">Not downloaded yet</div>` + webListHtml(pending.map((s, i) => ({ s, i })));
    }
    if (!songs.length) return hero + (likedWebSection || pendingSection || `<div style="color:oklch(60% 0.02 320);font-size:14px;padding:8px 4px">${v.kind === 'liked' ? 'Nothing liked yet — tap the heart on a song to save it here.' : 'No songs here yet — use ⋯ on any song to add it.'}</div>`);
    return hero + songListHtml(songs, { showAlbum: true }) + likedWebSection + pendingSection;
  }

  if (v.kind === 'spotifyPlaylist') {
    const pl = S.spotifyPl;
    if (!pl) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Loading…</div>';
    if (pl.error != null) {
      const msg = pl.error === 503 ? 'Spotify isn’t set up on this server — see README “Web search”.'
        : pl.error === 404 ? 'Playlist not found. Only public Spotify playlists can be imported — private ones need Spotify login (coming later).'
        : 'Couldn’t load that Spotify playlist.';
      return `<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">${esc(msg)}</div>`;
    }
    const tracks = pl.tracks || [];
    S.webRes = tracks; // reuse the web-row handlers (likeWebSong/webMenu/playWebAt index into S.webRes)
    const total = tracks.reduce((t, s) => t + (s.dur || 0), 0);
    const coverSize = phone ? 150 : 200;
    const meta = [pl.owner ? esc(pl.owner) : '', `${tracks.length} song${tracks.length === 1 ? '' : 's'}`, `${Math.round(total / 60)} min`].filter(Boolean).join(' · ');
    const hero = `
      <div style="margin:4px 0 18px">
        <div style="width:${coverSize}px;height:${coverSize}px;border-radius:10px;overflow:hidden;background:oklch(14% 0.03 325);box-shadow:0 14px 40px rgba(0,0,0,.55);margin-bottom:16px">
          ${pl.image ? `<img src="${esc(pl.image)}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">` : ''}
        </div>
        <div style="font-size:11.5px;font-weight:700;letter-spacing:1px;color:oklch(70% 0.02 320);text-transform:uppercase">Spotify playlist</div>
        <div style="font-size:26px;font-weight:800;color:#fff;margin:6px 0 14px">${esc(pl.name)}</div>
        ${playlistActionsHtml('spotifyPlaylist', 'sp:' + (pl.id || v.spid))}
        <div style="font-size:12.5px;color:oklch(68% 0.02 320);margin-top:8px">${meta}</div>
      </div>`;
    if (!tracks.length) return hero + `<div style="color:oklch(60% 0.02 320);font-size:14px;padding:8px 4px">No importable tracks in this playlist.</div>`;
    return hero + webListHtml(tracks.map((s, i) => ({ s, i })));
  }

  if (v.kind === 'radios') {
    if (!S.items.length) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">No radio stations yet — tap "Add station" above to create one.</div>';
    const curStream = (S.queue[S.qi] || {}).streamOverride;
    return `<div style="display:flex;flex-direction:column;gap:2px">` + S.items.map((r, i) => {
      let domain = '';
      try { domain = r.homePageUrl ? new URL(r.homePageUrl).hostname.replace(/^www\./, '') : ''; } catch (e) {}
      return `
      <div class="songrow ${curStream === r.streamUrl ? 'playing' : ''}" onclick="UI.playRadioAt(${i})">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="oklch(78% 0.16 340)" stroke-width="2" style="flex-shrink:0"><circle cx="12" cy="14" r="4"></circle><path d="M4 14a8 8 0 0 1 16 0"></path><path d="M2 9L14 2l8 4"></path></svg>
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}</div>
          ${domain ? `<div style="font-size:12px;color:oklch(60% 0.02 320);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(domain)}</div>` : ''}
        </div>
        <button class="iconbtn rowmenu" style="padding:4px;flex-shrink:0" aria-label="More" onclick="UI.radioMenu(${i}, event)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>
        </button>
      </div>`;
    }).join('') + `</div>`;
  }

  if (v.kind === 'shares') {
    if (!S.items.length) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">No shares yet.</div>';
    return `<div style="display:flex;flex-direction:column;gap:2px">` + S.items.map(sh => `
      <a class="songrow" href="${esc(sh.url)}" target="_blank" style="color:inherit">
        <div style="font-size:14px;font-weight:600;color:#fff">${esc(sh.description || sh.id)}</div>
      </a>`).join('') + `</div>`;
  }

  if (v.kind === 'search') {
    if (!S.q.trim()) {
      const rec = loadRecentSearches();
      if (!rec.length) return `<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Search your library and the web — full tracks from your server, 30-second previews for everything else.</div>`;
      return `<div class="sectitle">Recent searches</div>
        <div style="display:flex;flex-direction:column;gap:2px">` + rec.map(q => `
        <div class="songrow" style="padding:9px 14px" onclick='UI.searchRecent(${jsArg(q)})'>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="oklch(60% 0.02 320)" stroke-width="2" style="flex-shrink:0"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15.5 14"></polyline></svg>
          <div style="flex:1;min-width:0;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(q)}</div>
          <button class="iconbtn rowmenu" style="padding:4px;flex-shrink:0" aria-label="Remove" onclick='UI.removeRecent(${jsArg(q)}, event)'>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg>
          </button>
        </div>`).join('') + `</div>
        <div style="padding:14px 4px"><button class="chip" onclick="UI.clearRecent()">Clear recent searches</button></div>`;
    }
    const r = S.searchRes;
    const w = S.webRes || [];
    // Fully de-duped against the "Songs" section above: once a web result
    // has a local match it's dropped from here entirely, never shown twice.
    // Liking still isn't lost when that happens — syncLocalFav() (see
    // search.js/player.js) mirrors it onto the real library favourite, so
    // the "Songs" row's own heart carries it instead.
    const webPairs = w.map((s, i) => ({ s, i })).filter(p => !p.s.localSong).slice(0, 25);
    const artists = (r && r.artist) || [], albums = (r && r.album) || [], songs = (r && r.song) || [];
    if (!r && S.webLoading && !w.length) return '<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">Searching…</div>';
    let out = '';
    if (songs.length) out += `<div class="sectitle">Songs</div>` + songListHtml(songs.slice(0, 10), { showAlbum: true, showServerBadge: true });
    if (artists.length) out += `<div class="sectitle">Artists</div><div class="shelf">${artists.map(ar => artistHtml(ar, 110)).join('')}</div>`;
    if (albums.length) out += `<div class="sectitle">Albums</div><div class="shelf">${albums.map(a => cardHtml(a, cardW)).join('')}</div>`;
    const dzBtn = !S.dzShown && (S.dzExtra || []).length
      ? `<div style="padding:10px 4px 4px"><button class="chip" onclick="UI.showDeezerExtra()">Search Deezer too (${S.dzExtra.length} more result${S.dzExtra.length === 1 ? '' : 's'})</button></div>` : '';
    const spotifyNote = !S.webLoading && S.spotifyStatus !== 'ok'
      ? `<div style="font-size:12px;color:oklch(60% 0.1 40);padding:2px 4px 8px">${S.spotifyStatus === 'unconfigured' ? 'Spotify search isn’t set up on this server — see README "Web search".' : 'Couldn’t reach Spotify search right now.'}</div>` : '';
    if (S.webLoading && !w.length) out += `<div class="sectitle">From the web</div><div style="color:oklch(60% 0.02 320);font-size:14px;padding:6px 4px">Searching the web…</div>`;
    else if (webPairs.length) out += `<div class="sectitle">From the web</div>` + spotifyNote + webListHtml(webPairs) + dzBtn;
    else if (!S.webLoading && (dzBtn || spotifyNote)) out += `<div class="sectitle">From the web</div>` + spotifyNote + dzBtn;
    if (!out) out = `<div style="color:oklch(60% 0.02 320);font-size:14px;padding:20px 4px">No results for “${esc(S.q.trim())}”.</div>`;
    return out;
  }
  return '';
}


let barDrag = false;
function updatePlayerBar() {
  if (barDrag) return; // do not rebuild the bar while a slider is being dragged
  const el = document.getElementById('sf-player');
  if (!el) return;
  const phone = isPhone();
  const cur = S.queue[S.qi] || null;
  const artSize = phone ? 42 : 56;
  const favOn = cur && S.favSongIds.has(cur.id);
  const repColor = S.repeatMode !== 'off' ? 'oklch(65% 0.2 340)' : 'oklch(75% 0.02 320)';
  const lyricsAvail = currentHasLyrics(); // false → grey the lyrics icon; null (loading) stays normal
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;width:${phone ? 'auto' : '260px'};min-width:0;flex-shrink:0;${phone && cur ? 'cursor:pointer' : ''}" ${phone && cur ? `onclick="UI.openNowPlaying()"` : ''}>
      <div style="width:${artSize}px;height:${artSize}px;border-radius:6px;background:oklch(20% 0.05 330);flex-shrink:0;overflow:hidden">
        ${cur && cur.coverOverride ? `<img src="${esc(cur.coverOverride)}" style="width:100%;height:100%;object-fit:cover">` : cur && cur.coverArt ? `<img src="${coverUrl(cur.coverArt, 112)}" style="width:100%;height:100%;object-fit:cover">` : ''}
      </div>
      <div style="min-width:0">
        <div style="font-size:13.5px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:${cur && cur.albumId && !phone ? 'pointer' : 'default'}" ${cur && cur.albumId && !phone ? `onclick='event.stopPropagation();UI.openAlbum(${jsArg(cur.albumId)})'` : ''}>${cur ? esc(cur.title || cur.name) : 'Nothing playing'}</div>
        <div style="font-size:12.5px;color:oklch(65% 0.02 320);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:${cur && cur.artistId && !phone ? 'pointer' : 'default'}" ${cur && cur.artistId && !phone ? `onclick='event.stopPropagation();UI.openArtist(${jsArg({ id: cur.artistId, name: cur.artist })})'` : ''}>${cur ? esc(fmtArtist(cur.artist)) : 'Pick an album or song'}</div>
      </div>
      ${cur && cur.id ? heartBtnHtml(favOn, `UI.favSong(${jsArg(cur.id)})`, { size: 16, favKey: 'song:' + cur.id }) : ''}
    </div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;max-width:640px;margin:0 auto;min-width:0">
      <div style="display:flex;align-items:center;gap:${phone ? '16px' : '22px'}">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="color:${S.shuffleOn ? 'oklch(65% 0.2 340)' : 'oklch(75% 0.02 320)'};cursor:pointer;display:${phone ? 'none' : 'block'}" onclick="UI.toggleShuffle()">${ICONS.shuffle.replace(/<svg[^>]*>|<\/svg>/g, '')}</svg>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="color:oklch(75% 0.02 320);cursor:pointer" onclick="UI.prev()"><polygon points="19 20 9 12 19 4 19 20"></polygon><rect x="5" y="4" width="2" height="16"></rect></svg>
        <div id="sf-playbtn" style="width:34px;height:34px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0" onclick="UI.togglePlay()">
          ${S.isPlaying
            ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>'
            : '<svg width="14" height="14" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)" style="margin-left:2px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>'}
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="color:oklch(75% 0.02 320);cursor:pointer" onclick="UI.next()"><polygon points="5 4 15 12 5 20 5 4"></polygon><rect x="17" y="4" width="2" height="16"></rect></svg>
        <span style="position:relative;display:${phone ? 'none' : 'flex'};cursor:pointer" onclick="UI.toggleRepeat()">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${repColor}" stroke-width="2" stroke-linecap="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
          ${S.repeatMode === 'one' ? `<span style="position:absolute;top:4px;left:6.5px;font-size:8px;font-weight:800;color:${repColor}">1</span>` : ''}
        </span>
      </div>
      <div class="prog" style="display:flex;align-items:center;gap:10px;width:100%">
        <span id="sf-elapsed" style="font-size:11px;color:oklch(65% 0.02 320);width:34px;text-align:right;display:${phone ? 'none' : 'block'}">${fmt(S.elapsed)}</span>
        <div style="flex:1;position:relative;height:4px;display:flex;align-items:center">
          <div style="position:absolute;width:100%;height:4px;border-radius:2px;background:oklch(30% 0.03 320)"></div>
          <div id="sf-prog-fill" style="position:absolute;height:4px;border-radius:2px;background:oklch(60% 0.22 335);width:${S.progress}%"></div>
          <input type="range" min="0" max="100" value="${S.progress}" oninput="UI.seek(this.value)" onpointerdown="UI.barDragStart()" style="width:100%;position:relative;z-index:2" />
        </div>
        <span id="sf-duration" style="font-size:11px;color:oklch(65% 0.02 320);width:34px;display:${phone ? 'none' : 'block'}">${fmt(S.duration)}</span>
      </div>
    </div>
    <div style="display:${phone ? 'none' : 'flex'};align-items:center;gap:12px;width:240px;justify-content:flex-end;flex-shrink:0">
      <span title="Autoplay similar music when the queue ends" style="display:flex;cursor:pointer;color:${S.autoplay ? 'oklch(65% 0.2 340)' : 'oklch(75% 0.02 320)'}" onclick="UI.toggleAutoplay()">${ICONS.infinity}</span>
      <span title="${lyricsAvail === false ? 'No lyrics for this song' : 'Lyrics'}" style="display:flex;cursor:pointer;color:${S.lyricsOpen ? 'oklch(65% 0.2 340)' : lyricsAvail === false ? 'oklch(45% 0.02 320)' : 'oklch(75% 0.02 320)'}" onclick="UI.toggleLyrics()">${ICONS.mic}</span>
      <span style="display:flex;cursor:pointer;color:${S.queueOpen ? 'oklch(65% 0.2 340)' : 'oklch(75% 0.02 320)'}" onclick="UI.toggleQueue()">${ICONS.queue}</span>
      <span id="sf-vol-icon" style="display:flex;cursor:pointer;flex-shrink:0" onclick="UI.toggleMute()">${volIcon()}</span>
      <div class="prog" style="width:70px;flex-shrink:0;position:relative;height:4px;display:flex;align-items:center">
        <div style="position:absolute;width:100%;height:4px;border-radius:2px;background:oklch(30% 0.03 320)"></div>
        <div id="sf-vol-fill" style="position:absolute;height:4px;border-radius:2px;background:oklch(62% 0.2 340);width:${S.muted ? 0 : S.volume}%"></div>
        <input type="range" min="0" max="100" value="${S.muted ? 0 : S.volume}" oninput="UI.setVolume(this.value)" onpointerdown="UI.barDragStart()" style="width:100%;position:relative;z-index:2" />
      </div>
    </div>`;
  updateNowPlayingBar();
}

// Per-tick refresh of just the mini player bar's live bits (progress fill,
// elapsed/duration text, play-pause icon) — updated by id, WITHOUT rebuilding
// the bar's innerHTML. The full rebuild (updatePlayerBar) tears down every
// control node, so doing it on every timeupdate tick (~4x/sec) meant a click
// landing mid-swap on play/pause was silently dropped. This keeps the control
// nodes stable during playback; the full rebuild only runs on track/state
// changes (new song, play/pause, shuffle/repeat/volume/autoplay toggles).
function tickPlayerBar() {
  if (barDrag) return;
  if (!document.getElementById('sf-player')) return;
  const fill = document.getElementById('sf-prog-fill'); if (fill) fill.style.width = S.progress + '%';
  const el = document.getElementById('sf-elapsed'); if (el) el.textContent = fmt(S.elapsed);
  const dur = document.getElementById('sf-duration'); if (dur) dur.textContent = fmt(S.duration);
  const btn = document.getElementById('sf-playbtn');
  if (btn) btn.innerHTML = S.isPlaying
    ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>'
    : '<svg width="14" height="14" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)" style="margin-left:2px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>';
  updateNowPlayingBar();
}

// Flip every rendered instance of one favourite (a song or album heart, which
// can appear on a list row, the player bar, and the now-playing view at once)
// in place, WITHOUT a full render(). favKey is 'song:<id>' / 'album:<id>',
// matched against the data-favkey emitted by heartBtnHtml. Only the icon's
// colour/fill and the `on` class change; the title tooltip is left to correct
// itself on the next full render (a stale tooltip is harmless).
function refreshHearts(favKey, on) {
  const sel = '[data-favkey="' + (window.CSS && CSS.escape ? CSS.escape(favKey) : favKey) + '"]';
  document.querySelectorAll(sel).forEach(el => {
    el.classList.toggle('on', on);
    const svg = el.querySelector('svg');
    if (svg) {
      svg.setAttribute('fill', on ? 'oklch(62% 0.2 340)' : 'none');
      svg.setAttribute('stroke', on ? 'oklch(62% 0.2 340)' : 'oklch(75% 0.02 320)');
    }
  });
}
// True when the current view's item list is itself derived from favourite
// state, so toggling a heart must fully re-render to add/drop the row rather
// than just recolour the icon: the Liked Songs page (songs) and the starred
// album shelves (home, or the Favourites album list).
function favViewNeedsRerender(kind) {
  const v = S.view;
  if (kind === 'song') return v.kind === 'liked';
  if (kind === 'album') {
    if (v.kind === 'home') return true;
    if (v.kind === 'albums') { const def = ALBUM_NAV.find(a => a.id === v.nav); return !!(def && def.type === 'starred'); }
  }
  return false;
}
// Full-screen "Now Playing" view (phone mini-player tap target) has its own
// progress/play-pause elements that need the same per-tick refresh as the
// mini player, without a full render() on every timeupdate tick.
function updateNowPlayingBar() {
  if (!S.nowPlayingOpen || barDrag) return;
  const fill = document.getElementById('sf-np-prog-fill');
  if (fill) fill.style.width = S.progress + '%';
  const el = document.getElementById('sf-np-elapsed'); if (el) el.textContent = fmt(S.elapsed);
  const dur = document.getElementById('sf-np-duration'); if (dur) dur.textContent = fmt(S.duration);
  const btn = document.getElementById('sf-np-playbtn');
  if (btn) btn.innerHTML = S.isPlaying
    ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)" style="margin-left:3px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>';
}

function nowPlayingHtml() {
  const cur = S.queue[S.qi];
  if (!cur) return '';
  const favOn = cur.id && S.favSongIds.has(cur.id);
  const repColor = S.repeatMode !== 'off' ? 'oklch(70% 0.2 340)' : '#fff';
  const artUrl = cur.coverOverride || (cur.coverArt ? coverUrl(cur.coverArt, 600) : '');
  return `
  <div style="position:fixed;inset:0;z-index:35;background:linear-gradient(180deg, oklch(22% 0.09 335), oklch(9% 0.03 325) 55%);display:flex;flex-direction:column;overflow-y:auto">
    <div style="display:flex;align-items:center;justify-content:space-between;padding:18px 18px 6px;flex-shrink:0">
      <button class="iconbtn" style="padding:6px" aria-label="Close" onclick="UI.closeNowPlaying()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
      </button>
      <div style="text-align:center;min-width:0;padding:0 10px">
        <div style="font-size:10.5px;font-weight:700;letter-spacing:1px;color:oklch(70% 0.02 320);text-transform:uppercase">${cur.viaAutoplay ? 'Autoplay' : 'Now Playing'}</div>
        <div style="font-size:12.5px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px">${esc(cur.album || fmtArtist(cur.artist))}</div>
      </div>
      <button class="iconbtn" style="padding:6px" aria-label="More" onclick="UI.queueMenu(${S.qi}, event)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>
      </button>
    </div>
    <div style="padding:20px 28px 10px;display:flex;justify-content:center">
      <div style="width:min(320px, 78vw);aspect-ratio:1;border-radius:10px;overflow:hidden;background:oklch(24% 0.06 330);box-shadow:0 20px 60px rgba(0,0,0,.5);flex-shrink:0">
        ${artUrl ? `<img src="${esc(artUrl)}" style="width:100%;height:100%;object-fit:cover">` : ''}
      </div>
    </div>
    <div style="padding:14px 28px 0;display:flex;align-items:center;gap:14px">
      <div style="flex:1;min-width:0">
        <div style="font-size:21px;font-weight:800;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:${cur.albumId ? 'pointer' : 'default'}" ${cur.albumId ? `onclick='UI.closeNowPlaying();UI.openAlbum(${jsArg(cur.albumId)})'` : ''}>${esc(cur.title || cur.name || '')}</div>
        <div style="font-size:14.5px;color:oklch(70% 0.02 320);margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:${cur.artistId ? 'pointer' : 'default'}" ${cur.artistId ? `onclick='UI.closeNowPlaying();UI.openArtist(${jsArg({ id: cur.artistId, name: cur.artist })})'` : ''}>${esc(fmtArtist(cur.artist))}</div>
      </div>
      ${cur.id ? heartBtnHtml(favOn, `UI.favSong(${jsArg(cur.id)})`, { size: 22, favKey: 'song:' + cur.id }) : ''}
    </div>
    <div style="padding:22px 28px 0">
      <div class="prog" style="position:relative;height:4px;display:flex;align-items:center">
        <div style="position:absolute;width:100%;height:4px;border-radius:2px;background:oklch(35% 0.03 320)"></div>
        <div id="sf-np-prog-fill" style="position:absolute;height:4px;border-radius:2px;background:#fff;width:${S.progress}%"></div>
        <input type="range" min="0" max="100" value="${S.progress}" oninput="UI.seek(this.value)" onpointerdown="UI.barDragStart()" style="width:100%;position:relative;z-index:2" />
      </div>
      <div style="display:flex;justify-content:space-between;margin-top:6px">
        <span id="sf-np-elapsed" style="font-size:11.5px;color:oklch(70% 0.02 320)">${fmt(S.elapsed)}</span>
        <span id="sf-np-duration" style="font-size:11.5px;color:oklch(70% 0.02 320)">${fmt(S.duration)}</span>
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:26px;padding:22px 20px 8px">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="color:${S.shuffleOn ? 'oklch(70% 0.2 340)' : '#fff'};cursor:pointer" onclick="UI.toggleShuffle()">${ICONS.shuffle.replace(/<svg[^>]*>|<\/svg>/g, '')}</svg>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff" style="cursor:pointer" onclick="UI.prev()"><polygon points="19 20 9 12 19 4 19 20"></polygon><rect x="5" y="4" width="2" height="16"></rect></svg>
      <div id="sf-np-playbtn" style="width:56px;height:56px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0" onclick="UI.togglePlay()">
        ${S.isPlaying
          ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>'
          : '<svg width="20" height="20" viewBox="0 0 24 24" fill="oklch(15% 0.02 320)" style="margin-left:3px"><polygon points="5 3 21 12 5 21 5 3"></polygon></svg>'}
      </div>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff" style="cursor:pointer" onclick="UI.next()"><polygon points="5 4 15 12 5 20 5 4"></polygon><rect x="17" y="4" width="2" height="16"></rect></svg>
      <span style="position:relative;display:flex;cursor:pointer" onclick="UI.toggleRepeat()">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${repColor}" stroke-width="2" stroke-linecap="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
        ${S.repeatMode === 'one' ? `<span style="position:absolute;top:5px;left:7.5px;font-size:9px;font-weight:800;color:${repColor}">1</span>` : ''}
      </span>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:32px;padding:6px 20px 18px">
      <span title="Autoplay similar music when the queue ends" style="display:flex;cursor:pointer;color:${S.autoplay ? 'oklch(70% 0.2 340)' : 'oklch(75% 0.02 320)'}" onclick="UI.toggleAutoplay()">${ICONS.infinity}</span>
      <span title="Queue" style="display:flex;cursor:pointer;color:${S.queueOpen ? 'oklch(70% 0.2 340)' : 'oklch(75% 0.02 320)'}" onclick="UI.toggleQueue()">${ICONS.queue}</span>
    </div>
    <div style="flex:1;padding:6px 4px 30px;background:oklch(12% 0.03 325 / 0.35);margin-top:8px">
      <div style="padding:16px 24px 4px;font-size:15px;font-weight:800;color:#fff">Lyrics</div>
      ${lyricsBodyHtml()}
    </div>
  </div>`;
}

function renderLogin() {
  app.innerHTML = `
  <div style="width:100%;height:100vh;position:relative;display:flex;align-items:center;justify-content:center;color:oklch(92% 0.01 320)">
    <div style="position:relative;z-index:1;width:min(360px, 90vw);background:oklch(12% 0.03 325 / 0.85);backdrop-filter:blur(14px);border:1px solid oklch(28% 0.05 330 / 0.6);border-radius:16px;padding:34px 30px;box-shadow:0 20px 60px rgba(0,0,0,0.5)">
      <div style="display:flex;align-items:center;gap:10px;justify-content:center;margin-bottom:6px">
        <div id="sf-eye" style="width:34px;height:34px;border-radius:50%;background:oklch(60% 0.2 340);position:relative;overflow:hidden">
          <div id="sf-pupil" style="position:absolute;width:19px;height:19px;border-radius:50%;background:oklch(14% 0.04 330);top:7.5px;left:7.5px;transition:transform .12s"></div>
        </div>
        <div style="font-size:24px;font-weight:800;letter-spacing:0.5px;color:#fff">Spookyfi</div>
      </div>
      <div style="text-align:center;font-size:13px;color:oklch(65% 0.02 320);margin-bottom:24px">Your music. Your server. 👻</div>
      <div id="sf-err" style="display:none;background:oklch(30% 0.1 20 / 0.5);border:1px solid oklch(50% 0.15 20);color:oklch(85% 0.05 20);border-radius:8px;padding:9px 12px;font-size:13px;margin-bottom:14px"></div>
      <input id="sf-user" placeholder="Username" autocomplete="username" style="width:100%;background:oklch(20% 0.03 320 / 0.7);border:1px solid oklch(30% 0.04 330 / 0.6);border-radius:10px;padding:12px 14px;color:#fff;font-size:14px;outline:none;margin-bottom:12px" />
      <input id="sf-pass" placeholder="Password" type="password" autocomplete="current-password" style="width:100%;background:oklch(20% 0.03 320 / 0.7);border:1px solid oklch(30% 0.04 330 / 0.6);border-radius:10px;padding:12px 14px;color:#fff;font-size:14px;outline:none;margin-bottom:20px" />
      <button id="sf-loginbtn" onclick="UI.doLogin()" style="width:100%;background:oklch(60% 0.2 340);border:none;color:#fff;padding:13px;border-radius:22px;font-weight:700;font-size:14px;letter-spacing:0.4px;cursor:pointer">SIGN IN</button>
    </div>
  </div>`;
  wireEye();
  const pass = document.getElementById('sf-pass');
  pass.addEventListener('keydown', e => { if (e.key === 'Enter') UI.doLogin(); });
}

/* eye tracking + blink */
let eyeTimers = [], lastMouse = null;
function wireEye() {
  eyeTimers.forEach(clearTimeout); eyeTimers = [];
  const eye = document.getElementById('sf-eye'), pupil = document.getElementById('sf-pupil');
  if (!eye || !pupil) return;
  const base = (eye.offsetWidth - pupil.offsetWidth) / 2;
  const center = () => { pupil.style.top = base + 'px'; pupil.style.left = base + 'px'; };
  // On touch devices there is no hovering cursor to follow — keep the pupil centered and only blink.
  const isTouch = window.matchMedia('(hover: none)').matches || ('ontouchstart' in window);
  if (!isTouch) {
    let idleTimer = null;
    const look = (mx, my) => {
      const r = eye.getBoundingClientRect();
      if (!r.width) return;
      const dx = mx - (r.left + r.width / 2), dy = my - (r.top + r.height / 2);
      const d = Math.min(Math.hypot(dx, dy), 60), a = Math.atan2(dy, dx);
      pupil.style.top = (base + Math.sin(a) * d / 60 * base) + 'px';
      pupil.style.left = (base + Math.cos(a) * d / 60 * base) + 'px';
    };
    window.onmousemove = (e) => {
      lastMouse = { x: e.clientX, y: e.clientY };
      pupil.style.transition = 'transform .12s ease-out';
      look(e.clientX, e.clientY);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { // idle: drift back to center after 5s of no movement
        pupil.style.transition = 'top 1.2s ease, left 1.2s ease, transform .12s ease-out';
        center();
      }, 5000);
      eyeTimers.push(idleTimer);
    };
    if (lastMouse) look(lastMouse.x, lastMouse.y); // keep gaze across re-renders instead of snapping to center
  }
  // Poke: clicking the eye squishes + shakes it, then it recovers as if nothing happened.
  eye.style.cursor = 'pointer';
  eye.onclick = () => {
    eye.style.transition = 'transform .09s ease-out';
    pupil.style.transition = 'transform .09s ease-out';
    pupil.style.transform = 'scaleY(0.08)'; // squeeze shut
    let n = 0;
    const shake = setInterval(() => {
      eye.style.transform = `translateX(${[-3, 3, -2, 2, 0][n]}px) scale(0.9)`;
      if (++n >= 5) {
        clearInterval(shake);
        eye.style.transform = ''; pupil.style.transform = ''; // reopen, back to normal
      }
    }, 55);
    eyeTimers.push(shake);
  };
  const blink = () => {
    const t = setTimeout(() => {
      pupil.style.transform = 'scaleY(0.08)';
      const t2 = setTimeout(() => { pupil.style.transform = ''; }, 130);
      eyeTimers.push(t2); blink();
    }, 15000 + Math.random() * 10000);
    eyeTimers.push(t);
  };
  blink();
}

/* overlay open/close without a full re-render, so the slide animation plays */
function syncSidebar() {
  const sb = document.getElementById('sf-sidebar'), bd = document.getElementById('sf-backdrop');
  if (!sb) return;
  sb.style.transform = S.sidebarOpen ? 'translateX(0)' : 'translateX(-105%)';
  sb.style.boxShadow = S.sidebarOpen ? '10px 0 40px rgba(0,0,0,0.5)' : 'none';
  if (bd) bd.style.display = S.sidebarOpen ? 'block' : 'none';
}
