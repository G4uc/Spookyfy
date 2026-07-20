"use strict";
/* ================= autoplay + radio ================= */
let extending = false;
async function extendQueue() {
  if (extending) return 0;
  extending = true;
  let added = 0;
  try {
    const seed = [...S.queue].reverse().find(s => s.id);
    if (!seed) return 0;
    const have = new Set(S.queue.map(s => s.id).filter(Boolean));
    let pool = [];
    try { const r = await sub('getSimilarSongs2', { id: seed.id, count: 20 }); pool = ((r.similarSongs2 && r.similarSongs2.song) || []).filter(s => s.id && !have.has(s.id)); } catch (e) {}
    if (!pool.length && seed.artist) {
      try { const r = await sub('getTopSongs', { artist: seed.artist, count: 20 }); pool = ((r.topSongs && r.topSongs.song) || []).filter(s => s.id && !have.has(s.id)); } catch (e) {}
    }
    if (!pool.length) {
      try { const r = await sub('getRandomSongs', { size: 20 }); pool = ((r.randomSongs && r.randomSongs.song) || []).filter(s => s.id && !have.has(s.id)); } catch (e) {}
    }
    for (const s of pool.slice(0, 15)) { S.queue.push({ ...s, viaAutoplay: true }); added++; }
    if (added) { saveQueueState(); if (S.queueOpen) render(); else updatePlayerBar(); }
  } finally { extending = false; }
  return added;
}
async function startRadio(id, seedSong) {
  try {
    const r = await sub('getSimilarSongs2', { id, count: 50 });
    let songs = (r.similarSongs2 && r.similarSongs2.song) || [];
    if (seedSong) songs = [seedSong, ...songs.filter(s => s.id !== seedSong.id)];
    if (songs.length > (seedSong ? 1 : 0)) { playQueue(songs, 0); toast('Radio started'); return; }
  } catch (e) {}
  if (seedSong && seedSong.artist) {
    try {
      const r = await sub('getTopSongs', { artist: seedSong.artist, count: 30 });
      let songs = (r.topSongs && r.topSongs.song) || [];
      songs = [seedSong, ...songs.filter(s => s.id !== seedSong.id)];
      if (songs.length > 1) { playQueue(songs, 0); toast('Radio started from ' + seedSong.artist); return; }
    } catch (e) {}
  }
  toast('No similar songs yet — add a Last.fm API key on the server');
}
