// સાચવેલા માપની નાની આકૃતિ (SVG) બનાવવી
import { fmtLen, fmtArea } from './units.js';

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function diagramSVG(item, { w = 320, h = 220, labels = true, lenUnit = 'cm', areaUnit = 'm2' } = {}) {
  const pts = item.pts || [];
  if (pts.length < 2) return '';
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = labels ? 36 : 10;
  const bw = maxX - minX, bh = maxY - minY;
  const sx = bw > 1e-9 ? (w - 2 * pad) / bw : Infinity;
  const sy = bh > 1e-9 ? (h - 2 * pad) / bh : Infinity;
  const s = isFinite(Math.min(sx, sy)) ? Math.min(sx, sy) : 1;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const P = pts.map(p => [w / 2 + (p[0] - cx) * s, h / 2 - (p[1] - cy) * s]);
  const str = P.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const sw = labels ? 3 : 4;

  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img">`;
  if (item.closed) {
    out += `<polygon points="${str}" fill="rgba(20,184,166,.18)" stroke="#0f766e" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else {
    out += `<polyline points="${str}" fill="none" stroke="#0f766e" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  for (const p of P) {
    out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${labels ? 4.5 : 3.5}" fill="#fff" stroke="#0f766e" stroke-width="2"/>`;
  }
  if (labels) {
    const segs = item.segs || [];
    const n = P.length;
    const txt = (x, y, text, size, color) =>
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="${size}" font-weight="700" fill="${color}" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${esc(text)}</text>`;
    segs.forEach((len, i) => {
      const a = P[i], b = P[(i + 1) % n];
      if (!a || !b) return;
      out += txt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, fmtLen(len, lenUnit), 12, '#10201e');
    });
    if (item.closed && item.area != null) {
      const c = P.reduce((acc, p) => [acc[0] + p[0] / n, acc[1] + p[1] / n], [0, 0]);
      out += txt(c[0], c[1], fmtArea(item.area, areaUnit), 15, '#0f766e');
    }
  }
  return out + '</svg>';
}
