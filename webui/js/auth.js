"use strict";
/* ================= auth ================= */
function loadAuth() { try { S.auth = JSON.parse(localStorage.getItem('sf-auth')); } catch (e) { S.auth = null; } }
async function login(user, pass) {
  const r = await fetch('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: pass }) });
  if (!r.ok) throw new Error(r.status === 401 ? 'Wrong username or password' : 'Login failed (' + r.status + ')');
  const j = await r.json();
  S.auth = { u: user, st: j.subsonicToken, sl: j.subsonicSalt };
  localStorage.setItem('sf-auth', JSON.stringify(S.auth));
  loadPrefs();
  loadHistory();
  loadQueueState();
  loadCovers();
  loadLikedWeb();
  loadImporting();
  loadPendingImports();
  ensureImportPoll();
}
function logout() { localStorage.removeItem('sf-auth'); S.auth = null; render(); }
