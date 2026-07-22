"use strict";
/* ================= api ================= */
function subUrl(method, params) {
  const p = new URLSearchParams({ u: S.auth.u, t: S.auth.st, s: S.auth.sl, v: '1.16.1', c: 'spookyfi', f: 'json', ...params });
  return `/rest/${method}?${p}`;
}
async function sub(method, params = {}) {
  const r = await fetch(subUrl(method, params));
  const j = await r.json();
  const sr = j['subsonic-response'];
  if (sr.status !== 'ok') throw new Error(sr.error ? sr.error.message : 'API error');
  return sr;
}
const coverUrl = (id, size) => subUrl('getCoverArt', { id, size });
const streamUrl = (id) => subUrl('stream', { id });
const downloadUrl = (id) => subUrl('download', { id });

let toastTimer = null;
function toast(msg) {
  let el = document.getElementById('sf-toast');
  if (!el) { el = document.createElement('div'); el.id = 'sf-toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.style.cssText = 'position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:200;background:oklch(20% 0.06 330);border:1px solid oklch(38% 0.08 335);color:#fff;font-size:13.5px;padding:11px 18px;border-radius:22px;box-shadow:0 10px 30px rgba(0,0,0,.5);opacity:1;transition:opacity .3s';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 2600);
}
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg || 'Copied link'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg || 'Copied link'); } catch (e2) { toast('Copy failed'); }
    ta.remove();
  }
}
function triggerDownload(url, name) {
  const a = document.createElement('a'); a.href = url; if (name) a.download = name; a.target = '_blank';
  document.body.appendChild(a); a.click(); a.remove();
}
// Fire the machine-configured track-import script for one track (Spotify link +
// display name). Server-side the scripted-proxy queues these and runs them one
// at a time; returns the fetch promise so callers can await for sequencing.
function importTrack(link, name) {
  return fetch('/ext/scripted/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ link, name }),
  });
}
