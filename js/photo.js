// ફોટા + રેફરન્સ વસ્તુ (ATM કાર્ડ / A4) થી માપ
import { dist, segments, polygonArea2D, sum } from './geometry.js';
import { t } from './i18n.js';

const HIT_R = 28;      // બિંદુ પકડવા માટેનું અંતર (px)
const TAP_MOVE = 10;   // આટલું ખસે તો ટેપ નહીં, pan ગણાય
const LOUPE = 130;     // બૃહદ્દર્શક કાચનું કદ

function drawLabel(c, text, x, y, k, bg) {
  c.font = `bold ${13 * k}px "Noto Sans Gujarati", system-ui, sans-serif`;
  const w = c.measureText(text).width + 14 * k, h = 22 * k;
  c.fillStyle = bg;
  c.beginPath();
  c.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + k);
}

export class PhotoMeasure {
  constructor({ canvas, loupe, formatLen, formatArea, onChange }) {
    Object.assign(this, { canvas, loupe, formatLen, formatArea, onChange });
    this.ctx = canvas.getContext('2d');
    this.lctx = loupe.getContext('2d');
    this.img = null;
    this.view = { s: 1, ox: 0, oy: 0 };
    this.step = 'ref';
    this.refPts = [];
    this.pts = [];
    this.closed = false;
    this.refLen = 0.0856;
    this.pointers = new Map();
    this.mode = null;
    canvas.addEventListener('pointerdown', e => this._down(e));
    canvas.addEventListener('pointermove', e => this._move(e));
    canvas.addEventListener('pointerup', e => this._up(e));
    canvas.addEventListener('pointercancel', e => this._up(e, true));
    new ResizeObserver(() => this._resize()).observe(canvas.parentElement);
  }

  setImage(img) {
    this.img = img;
    this.refPts = [];
    this.pts = [];
    this.closed = false;
    this.step = 'ref';
    this._fitted = false;
    this._resize();
    this._changed();
  }

  setStep(step) { this.step = step; this.draw(); this._changed(); }
  setRefLen(m) { this.refLen = m; this.draw(); this._changed(); }

  _resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    this.dpr = window.devicePixelRatio || 1;
    // ઉપરની પટ્ટી છુપાય/દેખાય ત્યારે ફોટો સ્ક્રીન પર એ જ જગ્યાએ રહે
    if (this._rect && this._fitted) {
      this.view.ox += this._rect.left - r.left;
      this.view.oy += this._rect.top - r.top;
    }
    this._rect = { left: r.left, top: r.top };
    this.cw = r.width;
    this.ch = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    if (this.img && !this._fitted) this.fit();
    this.draw();
  }

  fit() {
    const s = Math.min(this.cw / this.img.width, this.ch / this.img.height);
    this.fitS = s;
    this.view = { s, ox: (this.cw - this.img.width * s) / 2, oy: (this.ch - this.img.height * s) / 2 };
    this._fitted = true;
  }

  toImg(p) { return [(p[0] - this.view.ox) / this.view.s, (p[1] - this.view.oy) / this.view.s]; }
  toScr(p) { return [p[0] * this.view.s + this.view.ox, p[1] * this.view.s + this.view.oy]; }
  active() { return this.step === 'ref' ? this.refPts : this.pts; }

  // એક pixel = કેટલા મીટર
  mpp() {
    if (this.refPts.length < 2 || !(this.refLen > 0)) return null;
    const d = dist(this.refPts[0], this.refPts[1]);
    return d > 2 ? this.refLen / d : null;
  }

  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  _hit(pos) {
    let best = -1, bd = HIT_R;
    this.active().forEach((p, i) => {
      const d = dist(this.toScr(p), pos);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  _down(e) {
    if (!this.img) return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const pos = this._pos(e);
    this.pointers.set(e.pointerId, pos);
    if (this.pointers.size === 1) {
      const hit = this._hit(pos);
      if (hit >= 0) {
        this.mode = 'drag';
        this.dragIdx = hit;
        this._drawLoupe(this.active()[hit]);
      } else {
        this.mode = 'tap';
        this.start = pos;
      }
      this.last = pos;
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.mode = 'pinch';
      this.pinch = { d0: dist(a, b), m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v0: { ...this.view } };
      this._hideLoupe();
    }
  }

  _move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const pos = this._pos(e);
    this.pointers.set(e.pointerId, pos);
    if (this.mode === 'drag') {
      const p = this.active()[this.dragIdx];
      // આંગળી જેટલી ખસે તેટલું જ બિંદુ ખસે, એટલે આંગળી નીચે બિંદુ ઢંકાય નહીં
      p[0] += (pos[0] - this.last[0]) / this.view.s;
      p[1] += (pos[1] - this.last[1]) / this.view.s;
      this._clamp(p);
      this.last = pos;
      this.draw();
      this._drawLoupe(p);
      this._changed();
    } else if (this.mode === 'tap') {
      if (dist(pos, this.start) > TAP_MOVE) { this.mode = 'pan'; }
    }
    if (this.mode === 'pan') {
      this.view.ox += pos[0] - this.last[0];
      this.view.oy += pos[1] - this.last[1];
      this.last = pos;
      this.draw();
    } else if (this.mode === 'pinch' && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const { d0, m0, v0 } = this.pinch;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const s = Math.min(this.fitS * 15, Math.max(this.fitS * 0.5, v0.s * dist(a, b) / d0));
      const ip = [(m0[0] - v0.ox) / v0.s, (m0[1] - v0.oy) / v0.s];
      this.view = { s, ox: m[0] - ip[0] * s, oy: m[1] - ip[1] * s };
      this.draw();
    }
  }

  _up(e, cancelled = false) {
    if (!this.pointers.has(e.pointerId)) return;
    const pos = this._pos(e);
    this.pointers.delete(e.pointerId);
    if (this.mode === 'tap' && !cancelled) this._addPoint(this.toImg(pos));
    if (this.pointers.size === 0) {
      this.mode = null;
      this._hideLoupe();
    } else if (this.mode === 'pinch') {
      this.mode = 'pan';
      this.last = [...this.pointers.values()][0];
    }
  }

  _clamp(p) {
    p[0] = Math.min(this.img.width, Math.max(0, p[0]));
    p[1] = Math.min(this.img.height, Math.max(0, p[1]));
    return p;
  }

  _addPoint(p) {
    this._clamp(p);
    if (this.step === 'ref') {
      if (this.refPts.length >= 2) return;
      this.refPts.push(p);
    } else {
      if (this.closed) return;
      if (this.pts.length >= 3 && dist(this.toScr(this.pts[0]), this.toScr(p)) < HIT_R) {
        this.closed = true;
      } else {
        this.pts.push(p);
      }
    }
    if (navigator.vibrate) navigator.vibrate(15);
    this.draw();
    this._changed();
  }

  undo() {
    if (this.step === 'measure' && this.closed) this.closed = false;
    else this.active().pop();
    this.draw();
    this._changed();
  }

  clear() {
    if (this.step === 'ref') this.refPts = [];
    else { this.pts = []; this.closed = false; }
    this.draw();
    this._changed();
  }

  closeShape() {
    if (this.pts.length >= 3) { this.closed = true; this.draw(); this._changed(); }
  }

  summary() {
    const mpp = this.mpp();
    const segsPx = segments(this.pts, this.closed);
    const segs = mpp ? segsPx.map(d => d * mpp) : [];
    return {
      step: this.step, refCount: this.refPts.length, count: this.pts.length, closed: this.closed, mpp,
      segs, total: sum(segs), lastSeg: segs.length ? segs[segs.length - 1] : null,
      area: mpp && this.closed ? polygonArea2D(this.pts) * mpp * mpp : null
    };
  }

  // સાચવવા માટે: બિંદુઓ મીટરમાં (y ઊંધો, જેથી આકૃતિ ફોટા જેવી જ દેખાય)
  getResult() {
    const s = this.summary();
    const mpp = s.mpp || 0;
    return { pts: this.pts.map(p => [p[0] * mpp, -p[1] * mpp]), closed: this.closed, segs: s.segs, total: s.total, area: s.area };
  }

  _changed() { if (this.onChange) this.onChange(this.summary()); }

  draw() {
    const c = this.ctx, d = this.dpr || 1;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#111';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.img) return;
    const { s, ox, oy } = this.view;
    c.setTransform(d * s, 0, 0, d * s, d * ox, d * oy);
    c.imageSmoothingQuality = 'high';
    c.drawImage(this.img, 0, 0);
    c.setTransform(d, 0, 0, d, 0, 0);
    this._drawAnnotations(c, p => this.toScr(p), 1);
  }

  _drawAnnotations(c, map, k) {
    const mpp = this.mpp();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // રેફરન્સ (પીળો)
    if (this.refPts.length) {
      const R = this.refPts.map(map);
      const dim = this.step === 'measure';
      if (R.length === 2) {
        c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 6 * k;
        c.beginPath(); c.moveTo(...R[0]); c.lineTo(...R[1]); c.stroke();
        c.strokeStyle = dim ? 'rgba(250,204,21,.7)' : '#facc15'; c.lineWidth = 3 * k;
        c.beginPath(); c.moveTo(...R[0]); c.lineTo(...R[1]); c.stroke();
      }
      for (const p of R) {
        c.fillStyle = '#facc15'; c.strokeStyle = '#000'; c.lineWidth = 2 * k;
        c.beginPath(); c.arc(p[0], p[1], 7 * k, 0, Math.PI * 2); c.fill(); c.stroke();
      }
      if (R.length === 2) {
        drawLabel(c, `${t('reference')}: ${this.formatLen(this.refLen)}`, (R[0][0] + R[1][0]) / 2, (R[0][1] + R[1][1]) / 2 - 20 * k, k, 'rgba(161,98,7,.92)');
      }
    }

    // માપ (લીલો-વાદળી)
    if (this.pts.length) {
      const P = this.pts.map(map);
      const path = () => {
        c.beginPath();
        c.moveTo(...P[0]);
        for (let i = 1; i < P.length; i++) c.lineTo(...P[i]);
        if (this.closed) c.closePath();
      };
      if (this.closed) { path(); c.fillStyle = 'rgba(45,212,191,.28)'; c.fill(); }
      if (P.length > 1) {
        path(); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 6 * k; c.stroke();
        path(); c.strokeStyle = '#2dd4bf'; c.lineWidth = 3 * k; c.stroke();
      }
      P.forEach((p, i) => {
        c.fillStyle = i === 0 ? '#2dd4bf' : '#fff'; c.strokeStyle = '#0f766e'; c.lineWidth = 2.5 * k;
        c.beginPath(); c.arc(p[0], p[1], 7 * k, 0, Math.PI * 2); c.fill(); c.stroke();
      });
      if (mpp) {
        const segs = segments(this.pts, this.closed);
        segs.forEach((len, i) => {
          const a = P[i], b = P[(i + 1) % P.length];
          drawLabel(c, this.formatLen(len * mpp), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, k, 'rgba(0,0,0,.78)');
        });
        if (this.closed) {
          const cx = sum(P.map(p => p[0])) / P.length, cy = sum(P.map(p => p[1])) / P.length;
          drawLabel(c, this.formatArea(polygonArea2D(this.pts) * mpp * mpp), cx, cy, k * 1.2, 'rgba(15,118,110,.94)');
        }
      }
    }
  }

  _drawLoupe(p) {
    const L = this.loupe, d = this.dpr || 1, c = this.lctx;
    L.width = LOUPE * d;
    L.height = LOUPE * d;
    const zoom = this.view.s * 3;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = '#000';
    c.fillRect(0, 0, LOUPE, LOUPE);
    c.save();
    c.translate(LOUPE / 2, LOUPE / 2);
    c.scale(zoom, zoom);
    c.translate(-p[0], -p[1]);
    c.drawImage(this.img, 0, 0);
    c.restore();
    c.strokeStyle = '#ff3b30';
    c.lineWidth = 1.5;
    const m = LOUPE / 2;
    c.beginPath();
    c.moveTo(m, 10); c.lineTo(m, m - 5); c.moveTo(m, m + 5); c.lineTo(m, LOUPE - 10);
    c.moveTo(10, m); c.lineTo(m - 5, m); c.moveTo(m + 5, m); c.lineTo(LOUPE - 10, m);
    c.stroke();
    const [sx, sy] = this.toScr(p);
    L.classList.toggle('right', sx < LOUPE + 30 && sy < LOUPE + 30);
    L.classList.remove('hidden');
  }

  _hideLoupe() { this.loupe.classList.add('hidden'); }

  // સાચવવા માટે નાનો ફોટો, રેખાઓ સાથે
  exportJPEG(max = 640, quality = 0.7) {
    if (!this.img) return null;
    const s = Math.min(1, max / Math.max(this.img.width, this.img.height));
    const oc = document.createElement('canvas');
    oc.width = Math.round(this.img.width * s);
    oc.height = Math.round(this.img.height * s);
    const c = oc.getContext('2d');
    c.drawImage(this.img, 0, 0, oc.width, oc.height);
    this._drawAnnotations(c, p => [p[0] * s, p[1] * s], Math.max(1, oc.width / 400));
    return oc.toDataURL('image/jpeg', quality);
  }
}
