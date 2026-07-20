"use strict";
/* ================= dom helpers ================= */
const app = document.getElementById('app');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const jsArg = (v) => JSON.stringify(v === undefined ? null : v).replace(/'/g, "&#39;").replace(/</g, "&lt;");
const vw = () => window.innerWidth;
const isPhone = () => vw() < 700;
const isOverlay = () => vw() < 1024;
