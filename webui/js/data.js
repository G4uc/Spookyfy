"use strict";
/* ================= data loading ================= */
async function loadSidebar() {
  try { const r = await sub('getPlaylists'); S.playlists = (r.playlists && r.playlists.playlist) || []; } catch (e) { S.playlists = []; }
  try { const g = await sub('getGenres'); S.genres = ((g.genres && g.genres.genre) || []).map(x => x.value).filter(Boolean).slice(0, 12); } catch (e) { S.genres = []; }
  try {
    const st = await sub('getStarred2');
    const s2 = st.starred2 || {};
    (s2.song || []).forEach(s => S.favSongIds.add(s.id));
    (s2.album || []).forEach(a => S.favAlbumIds.add(a.id));
  } catch (e) {}
}
async function loadView() {
  const v = S.view;
  S.items = [];
  try {
    if (v.kind === 'home') {
      const seed = (S.history || [])[0];
      const [rec, add, fav, sim] = await Promise.all([
        sub('getAlbumList2', { type: 'recent', size: 12 }).catch(() => null),
        sub('getAlbumList2', { type: 'newest', size: 12 }).catch(() => null),
        sub('getAlbumList2', { type: 'starred', size: 12 }).catch(() => null),
        seed && seed.id ? sub('getSimilarSongs2', { id: seed.id, count: 12 }).catch(() => null) : Promise.resolve(null),
      ]);
      const pick = (r) => (r && r.albumList2 && r.albumList2.album) || [];
      S.home = { recent: pick(rec), newest: pick(add), starred: pick(fav) };
      const simSongs = ((sim && sim.similarSongs2 && sim.similarSongs2.song) || []).filter(s => s.id !== seed.id);
      S.home.moreLike = simSongs.length ? { artist: seed.artist, songs: simSongs } : null;
      S.home.starred.forEach(a => S.favAlbumIds.add(a.id));
    } else if (v.kind === 'albums') {
      const def = ALBUM_NAV.find(a => a.id === v.nav);
      const r = await sub('getAlbumList2', { type: def.type, size: 500 });
      S.items = (r.albumList2 && r.albumList2.album) || [];
      S.items.forEach(a => { if (a.starred) S.favAlbumIds.add(a.id); });
    } else if (v.kind === 'album') {
      const r = await sub('getAlbum', { id: v.albumId });
      S.detail = { info: r.album || {}, songs: (r.album && r.album.song) || [] };
    } else if (v.kind === 'artists') {
      const r = await sub('getArtists');
      S.items = ((r.artists && r.artists.index) || []).flatMap(ix => ix.artist || []);
    } else if (v.kind === 'artist') {
      const [r, info, sp] = await Promise.all([
        sub('getArtist', { id: v.artist.id }),
        sub('getArtistInfo2', { id: v.artist.id, count: 12 }).catch(() => null),
        fetch('/ext/spotify/search?' + new URLSearchParams({ q: v.artist.name, type: 'artist', limit: 1 })).then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      let top = [];
      try { const t = await sub('getTopSongs', { artist: v.artist.name, count: 5 }); top = (t.topSongs && t.topSongs.song) || []; } catch (e) {}
      const infoData = (info && info.artistInfo2) || null;
      const spData = (sp && sp.artists && sp.artists.items && sp.artists.items[0]) || null;
      const spImg = spData && spData.images && spData.images[0] && spData.images[0].url;
      S.artistDetail = {
        artist: { ...v.artist, ...(r.artist || {}) },
        albums: (r.artist && r.artist.album) || [],
        topSongs: top,
        bio: infoData && infoData.biography ? infoData.biography.replace(/<[^>]+>/g, '').trim() : '',
        image: spImg || (infoData && (infoData.largeImageUrl || infoData.mediumImageUrl)) || '',
        genres: (spData && spData.genres) || [],
        similar: (infoData && infoData.similarArtist) || [],
      };
    } else if (v.kind === 'webartist') {
      const [lf, sp] = await Promise.all([
        fetch('/ext/lastfm/?' + new URLSearchParams({ method: 'artist.getinfo', artist: v.artist.name, autocorrect: 1 })).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/ext/spotify/search?' + new URLSearchParams({ q: v.artist.name, type: 'artist', limit: 1 })).then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      const info = lf && lf.artist;
      const spData = (sp && sp.artists && sp.artists.items && sp.artists.items[0]) || null;
      const bioRaw = info && info.bio && info.bio.summary || '';
      S.webArtistDetail = {
        name: v.artist.name,
        image: (spData && spData.images && spData.images[0] && spData.images[0].url) || '',
        bio: bioRaw.replace(/<a[^>]*>.*?<\/a>/g, '').replace(/<[^>]+>/g, '').trim(),
        listeners: info && info.stats && Number(info.stats.listeners) || 0,
        similar: (info && info.similar && info.similar.artist) || [],
        spotifyLink: v.artist.spotifyLink || (spData && spData.external_urls && spData.external_urls.spotify) || '',
      };
    } else if (v.kind === 'liked') {
      const r = await sub('getStarred2');
      S.items = ((r.starred2 && r.starred2.song) || []);
      S.items.forEach(s => S.favSongIds.add(s.id));
    } else if (v.kind === 'radios') {
      const r = await sub('getInternetRadioStations');
      S.items = ((r.internetRadioStations && r.internetRadioStations.internetRadioStation) || []);
    } else if (v.kind === 'shares') {
      const r = await sub('getShares');
      S.items = ((r.shares && r.shares.share) || []);
    } else if (v.kind === 'playlist') {
      const r = await sub('getPlaylist', { id: v.playlist.id });
      S.items = (r.playlist && r.playlist.entry) || [];
    } else if (v.kind === 'spotifyPlaylist' && v.fileImport) {
      // Resolved client-side via Spotify Search, not the blocked Playlist
      // Details/Items endpoint (see the "Spotify integration gotcha" in
      // CLAUDE.md) — its tracks live in S.filePlaylists (persisted, see
      // persistence.js), not re-fetched from Spotify at all. A missing entry
      // means it was removed (UI.removeFilePlaylist) or the localStorage
      // entry is gone — same error state as a live fetch failing.
      S.spotifyPl = S.filePlaylists.find(p => p.id === v.spid) || { error: 0 };
      if (S.spotifyPl.tracks) S.spotifyPl.tracks.forEach(t => { t.liked = S.likedWeb.some(w => w.link === t.link); });
    } else if (v.kind === 'spotifyPlaylist') {
      S.spotifyPl = null; // show the loading state until the fetch resolves
      try {
        const resp = await fetch('/ext/spotify/playlist?' + new URLSearchParams({ id: v.spid }));
        if (!resp.ok) {
          S.spotifyPl = { error: resp.status };
        } else {
          const r = await resp.json();
          const tracks = (r.tracks || []).filter(t => t.link); // need a Spotify link to import
          tracks.forEach(t => { t.liked = S.likedWeb.some(w => w.link === t.link); });
          S.spotifyPl = { id: r.id, name: r.name, owner: r.owner, image: r.image, total: r.total, tracks };
        }
      } catch (e) {
        S.spotifyPl = { error: 0 }; // network/proxy unreachable — show the error state, not an endless spinner
      }
    }
  } catch (e) { console.warn('loadView', e); }
  render();
}
let viewStack = [];
function go(view) {
  viewStack.push(S.view);
  if (viewStack.length > 30) viewStack.shift();
  S.view = view; S.q = ''; S.searchRes = null; S.sidebarOpen = false; S.accountOpen = false;
  S.menu = null; S.modal = null; S.bioExpanded = false;
  S.resetScroll = true; // a real navigation should land at the top of the new view
  saveViewState();
  render(); loadView();
}
