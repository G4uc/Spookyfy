"use strict";
/* ================= boot ================= */
/* favicon: static eye, blinks once when you return to the tab */
const FAVICON_OPEN = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23b13bd6'/%3E%3Ccircle cx='16' cy='16' r='8.5' fill='%23241033'/%3E%3C/svg%3E";
const FAVICON_SHUT = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23b13bd6'/%3E%3Crect x='7' y='14.5' width='18' height='3' rx='1.5' fill='%23241033'/%3E%3C/svg%3E";
function setFavicon(href) { const el = document.getElementById('sf-favicon'); if (el) el.href = href; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  setFavicon(FAVICON_SHUT);
  setTimeout(() => setFavicon(FAVICON_OPEN), 150);
});

loadAuth();
loadViewState();
loadPrefs();
loadHistory();
loadQueueState();
loadCovers();
loadLikedWeb();
loadImporting();
loadPendingImports();
if (S.auth) {
  render();
  sub('ping').then(() => loadSidebar().then(loadView)).catch(() => { logout(); });
  ensureImportPoll();
} else {
  render();
}
