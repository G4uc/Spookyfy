"use strict";
/* ================= cover crop tool ================= */
function handleCoverFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = ''; // let the same file be picked again later
  if (!file || !S.coverTarget) return;
  const reader = new FileReader();
  reader.onload = () => {
    S.cropState = { imgSrc: reader.result, scale: 1, offsetX: 0, offsetY: 0 };
    S.modal = { type: 'coverCrop' };
    render();
  };
  reader.readAsDataURL(file);
}
function cropGeometry() {
  const frame = document.getElementById('sf-crop-frame');
  const img = document.getElementById('sf-crop-img');
  if (!frame || !img || !img.naturalWidth || !S.cropState) return null;
  const fw = frame.clientWidth, fh = frame.clientHeight;
  const nw = img.naturalWidth, nh = img.naturalHeight;
  const baseScale = Math.max(fw / nw, fh / nh); // fit-cover at scale 1
  const scale = S.cropState.scale;
  return { fw, fh, nw, nh, effW: nw * baseScale * scale, effH: nh * baseScale * scale };
}
function clampCropOffset() {
  const g = cropGeometry();
  if (!g) return;
  const maxX = Math.max(0, (g.effW - g.fw) / 2), maxY = Math.max(0, (g.effH - g.fh) / 2);
  S.cropState.offsetX = Math.max(-maxX, Math.min(maxX, S.cropState.offsetX));
  S.cropState.offsetY = Math.max(-maxY, Math.min(maxY, S.cropState.offsetY));
}
function applyCropTransform() {
  const g = cropGeometry();
  const img = document.getElementById('sf-crop-img');
  if (!g || !img) return;
  img.style.width = g.effW + 'px';
  img.style.height = g.effH + 'px';
  img.style.left = ((g.fw - g.effW) / 2 + S.cropState.offsetX) + 'px';
  img.style.top = ((g.fh - g.effH) / 2 + S.cropState.offsetY) + 'px';
}
