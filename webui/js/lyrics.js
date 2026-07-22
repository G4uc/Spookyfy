"use strict";
/* ================= lyrics ================= */
const lyricsCache = new Map();
async function fetchLyrics(cur) {
  const showing = () => S.lyricsOpen || S.nowPlayingOpen;
  if (!cur) { S.lyrics = null; return; }
  if (!cur.id) { S.lyrics = { songId: null, none: true, msg: 'Live audio — no lyrics.' }; if (showing()) render(); return; }
  if (lyricsCache.has(cur.id)) { S.lyrics = lyricsCache.get(cur.id); if (showing()) render(); return; }
  if (showing()) { S.lyrics = { songId: cur.id, loading: true }; render(); }
  let result = { songId: cur.id, none: true, msg: 'No lyrics found for this song.' };
  try {
    const r = await sub('getLyricsBySongId', { id: cur.id });
    const list = (r.lyricsList && r.lyricsList.structuredLyrics) || [];
    const synced = list.find(l => l.synced) || list[0];
    if (synced && synced.line && synced.line.length) {
      result = { songId: cur.id, synced: !!synced.synced, lines: synced.line.map(l => ({ start: l.start || 0, value: l.value || '' })), activeIdx: -1 };
    }
  } catch (e) {}
  if (result.none) {
    try {
      const r2 = await sub('getLyrics', { artist: cur.artist, title: cur.title });
      const text = r2.lyrics && (typeof r2.lyrics === 'string' ? r2.lyrics : r2.lyrics.value);
      if (text) result = { songId: cur.id, text };
    } catch (e) {}
  }
  if (lyricsCache.size >= 20) lyricsCache.delete(lyricsCache.keys().next().value);
  lyricsCache.set(cur.id, result);
  if ((S.queue[S.qi] || {}).id === cur.id) { S.lyrics = result; if (showing()) render(); else updatePlayerBar(); }
}
// Whether the *currently playing* song has lyrics available.
//   true  — synced lines or plain text were found
//   false — fetch finished and there are none (or it's live/radio audio)
//   null  — not known yet (still loading, or S.lyrics is for another song)
// null is treated as "assume available" by the player bar so the icon doesn't
// flash grey during the brief fetch.
function currentHasLyrics() {
  const cur = S.queue[S.qi];
  const l = S.lyrics;
  if (!cur || !l || l.songId !== (cur.id || null)) return null;
  if (l.none) return false;
  return !!(l.lines || l.text);
}
function updateLyricsHighlight() {
  const l = S.lyrics;
  if (!(S.lyricsOpen || S.nowPlayingOpen) || !l || !l.lines) return;
  const t = audio.currentTime * 1000;
  let idx = -1;
  for (let i = 0; i < l.lines.length; i++) { if (l.lines[i].start <= t) idx = i; else break; }
  if (idx === l.activeIdx) return;
  const prevEl = document.getElementById('sf-lyr-' + l.activeIdx);
  if (prevEl) { prevEl.style.color = 'oklch(55% 0.02 320)'; prevEl.style.fontSize = '15px'; prevEl.style.fontWeight = '500'; }
  l.activeIdx = idx;
  const curEl = document.getElementById('sf-lyr-' + idx);
  if (curEl) {
    curEl.style.color = '#fff'; curEl.style.fontSize = '19px'; curEl.style.fontWeight = '800';
    curEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}
