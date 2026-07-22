"use strict";
/* ================= state ================= */
const S = {
  auth: null, // {u, st, sl}
  view: { kind: 'home', nav: 'home' },
  history: [],
  items: [], playlists: [], genres: [],
  home: null,          // {recent, newest, starred}
  detail: null,        // album page: {info, songs}
  artistDetail: null,  // artist page: {artist, topSongs, albums}
  webArtistDetail: null, // external (non-library) artist page: {name, image, bio, similar, spotifyLink}
  spotifyPl: null,     // imported Spotify playlist view: {id, name, owner, image, total, tracks[]} or {error}
  searchRes: null, searchReturn: null, webRes: null, webLoading: false, dzExtra: [], dzShown: false, spotifyStatus: 'ok',
  likedWeb: [], justLikedWeb: null, // web-search "Liked Songs" (persisted client-side, not real library songs)
  importing: new Map(), // link -> timeout deadline ms, running through .scripted awaiting a local match
  pendingImports: {}, // playlistId -> [{title, artist, album, art, link, dur, preview}] — real playlist tracks not
  // downloaded yet; see importPlaylistFromExport/UI.addWebToPlaylist in ui.js, checkImportsAgainstLibrary in search.js
  playlistImportBatch: null, // {total, links:Set<link>, failed:[{name,error}], expanded} — see importPlaylistTracks/
  // markBatchResolved in search.js; drives the persistent progress banner (banner.js) instead of easy-to-miss toasts
  q: '', activeGenres: [],
  accountOpen: false, albumsExpanded: true, playlistsExpanded: true,
  sidebarOpen: false, sidebarCollapsed: false, queueOpen: false, nowPlayingOpen: false,
  menu: null, modal: null,
  bioExpanded: false, lyricsOpen: false, lyrics: null,
  queue: [], qi: -1, ctx: [], origQueue: null,
  isPlaying: false, shuffleOn: false, repeatMode: 'off', // off | all | one
  autoplay: true,
  muted: false, volume: 65, progress: 0, elapsed: 0, duration: 0,
  favSongIds: new Set(), favAlbumIds: new Set(), scrobbled: false,
  ytResolving: null,
  covers: {}, coverTarget: null, cropState: null,
  resetScroll: false, // set by go()/back() so a real navigation starts at the top; in-place re-renders keep scroll
};
const NAV_MAIN = [
  { id:'home', label:'Home' },
  { id:'liked', label:'Liked Songs' },
  { id:'artists', label:'Artists' },
];
const ALBUM_NAV = [
  { id:'all', label:'All', type:'alphabeticalByName' },
  { id:'favourites', label:'Favourites', type:'starred' },
  { id:'recently-added', label:'Recently Added', type:'newest' },
  { id:'recently-played', label:'Recently Played', type:'recent' },
  { id:'most-played', label:'Most Played', type:'frequent' },
];
const ICONS = {
  home:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5L12 3l9 7.5"></path><path d="M5 9.5V21h5v-6h4v6h5V9.5"></path></svg>',
  target:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="3"></circle></svg>',
  shuffle:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>',
  heart:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>',
  plus:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="14" height="14" rx="2"></rect><line x1="10" y1="9" x2="10" y2="15"></line><line x1="7" y1="12" x2="13" y2="12"></line></svg>',
  clock:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="16" height="14" rx="2"></rect><path d="M8 3v4M15 3v4"></path></svg>',
  repeat:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>',
  mic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="12" rx="3"></rect><path d="M5 10a7 7 0 0 0 14 0M12 19v3"></path></svg>',
  radio:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="14" r="4"></circle><path d="M4 14a8 8 0 0 1 16 0"></path><path d="M2 9L14 2l8 4"></path></svg>',
  queue:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="6" x2="14" y2="6"></line><line x1="4" y1="12" x2="14" y2="12"></line><line x1="4" y1="18" x2="20" y2="18"></line><polygon points="17 5 22 8 17 11 17 5" fill="currentColor" stroke="none"></polygon></svg>',
  infinity:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.2 8.4C3.9 8.4 2 10 2 12s1.9 3.6 4.2 3.6c3.6 0 8-7.2 11.6-7.2 2.3 0 4.2 1.6 4.2 3.6s-1.9 3.6-4.2 3.6c-3.6 0-8-7.2-11.6-7.2z"></path></svg>',
};
const NAV_ICON = { home: ICONS.home, artists: ICONS.mic, liked: ICONS.heart, radios: ICONS.radio };
const ALB_ICON = { all: ICONS.target, favourites: ICONS.heart, 'recently-added': ICONS.plus, 'recently-played': ICONS.clock, 'most-played': ICONS.repeat };
