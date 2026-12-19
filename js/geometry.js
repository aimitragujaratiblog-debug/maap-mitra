// ગણિત: અંતર, ઘેરાવો, ક્ષેત્રફળ
export function dist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

export function segments(pts, closed) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) out.push(dist(pts[i], pts[i + 1]));
  if (closed && pts.length >= 3) out.push(dist(pts[pts.length - 1], pts[0]));
  return out;
}

export const sum = a => a.reduce((x, y) => x + y, 0);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// 3D બહુકોણનો normal (Newell method). લંબાઈ = 2 × ક્ષેત્રફળ
function newell(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [nx, ny, nz];
}

export function polygonArea3D(pts) {
  if (pts.length < 3) return 0;
  const n = newell(pts);
  return 0.5 * Math.hypot(n[0], n[1], n[2]);
}

export function polygonArea2D(pts) {
  if (pts.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

// બિંદુઓ જે સપાટી પર છે તેની દિશાઓ (u, v) અને normal (n)
export function planeBasis(pts) {
  const origin = pts[0];
  let u = null;
  for (let i = 1; i < pts.length; i++) {
    const d = sub(pts[i], origin);
    if (Math.hypot(d[0], d[1], d[2]) > 1e-6) { u = norm(d); break; }
  }
  if (!u) u = [1, 0, 0];
  const nw = pts.length >= 3 ? newell(pts) : [0, 0, 0];
  let n;
  if (Math.hypot(nw[0], nw[1], nw[2]) < 1e-9) {
    const ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    n = norm(cross(u, ref));
  } else {
    n = norm(nw);
  }
  // જમીન જેવી સપાટી હોય તો normal ઉપર તરફ રાખો, જેથી આકૃતિ ઉપરથી જોયા જેવી દેખાય
  if (n[1] < -0.5) n = [-n[0], -n[1], -n[2]];
  const k = dot(u, n);
  u = norm([u[0] - n[0] * k, u[1] - n[1] * k, u[2] - n[2] * k]);
  const v = cross(n, u);
  return { origin, u, v, n };
}

// 3D બિંદુઓને સપાટ (2D) આકૃતિમાં ફેરવો, મીટરમાં
export function projectTo2D(pts) {
  const { origin, u, v } = planeBasis(pts);
  return pts.map(p => { const d = sub(p, origin); return [dot(d, u), dot(d, v)]; });
}
