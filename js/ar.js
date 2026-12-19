// લાઇવ કેમેરા (WebXR AR) થી માપ
// ફક્ત Android + Chrome + ARCore વાળા ફોનમાં ચાલે છે.
import * as THREE from '../lib/three.min.js';
import { planeBasis, polygonArea3D } from './geometry.js';

const UP = new THREE.Vector3(0, 1, 0);
const ACCENT = 0x2dd4bf;
const LABEL_W = 320, LABEL_H = 96;
const HIT_GRACE_MS = 700;  // સપાટી આટલો સમય ખોવાય તો પણ છેલ્લી જગ્યા વાપરો
const PENDING_MS = 2000;   // સપાટી ન હોય ત્યારે ＋ દબાવો તો આટલી રાહ જુઓ

function placeSegment(mesh, a, b, radius = 0.0025) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.scale.set(radius, Math.max(len, 1e-4), radius);
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(UP, d.normalize());
}

// 3D માં તરતું લેબલ (જેમ કે "45.2 સેમી")
class Label {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = LABEL_W;
    this.canvas.height = LABEL_H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.sprite.renderOrder = 10;
    this.text = null;
  }
  set(text, accent = false) {
    if (text === this.text) return;
    this.text = text;
    const c = this.canvas.getContext('2d');
    c.clearRect(0, 0, LABEL_W, LABEL_H);
    c.font = 'bold 46px "Noto Sans Gujarati", system-ui, sans-serif';
    const w = Math.min(LABEL_W - 8, c.measureText(text).width + 44);
    c.fillStyle = accent ? 'rgba(15,118,110,.94)' : 'rgba(0,0,0,.78)';
    c.beginPath();
    c.roundRect((LABEL_W - w) / 2, 8, w, LABEL_H - 16, (LABEL_H - 16) / 2);
    c.fill();
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, LABEL_W / 2, LABEL_H / 2 + 2, LABEL_W - 40);
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.sprite.material.dispose(); }
}

export class ARMeasure {
  constructor({ overlay, onChange, onEnd, onNotice, formatLen, formatArea }) {
    Object.assign(this, { overlay, onChange, onEnd, onNotice, formatLen, formatArea });
    this._tmpMat = new THREE.Matrix4();
    this._rawPos = new THREE.Vector3();
    this._smoothPos = new THREE.Vector3();
    this._hasHit = false;
    this._lastHitAt = 0;
    this._pendingAt = 0;
    this.points = [];
    this.closed = false;
    this.tracking = false;
    this.snap = false;
    this.hitPos = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.labels = [];
    this._lastKey = '';
    this._loop = this._loop.bind(this);
    this._onEnd = this._onEnd.bind(this);
    this._onSelect = () => this.addPoint();
    this._block = e => e.preventDefault(); // overlay પરના બટન દબાવતાં બિંદુ ન મુકાય
  }

  async start() {
    try {
      this.session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: this.overlay }
      });
      this.session.addEventListener('end', this._onEnd);
      this._setup();
      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(this.session);
      this.refSpace = this.renderer.xr.getReferenceSpace();
      const viewer = await this.session.requestReferenceSpace('viewer');
      this.hitSource = await this.session.requestHitTestSource({ space: viewer });
      if (this.session.domOverlayState) this.overlay.addEventListener('beforexrselect', this._block);
      else this.session.addEventListener('select', this._onSelect); // overlay ન હોય તો સ્ક્રીન ટેપથી બિંદુ
      this.renderer.setAnimationLoop(this._loop);
    } catch (e) {
      this._failed = true;
      if (this.session) { try { await this.session.end(); } catch { /* already ended */ } }
      this._cleanup();
      throw e;
    }
  }

  _setup() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(window.innerWidth, window.innerHeight);
    r.xr.enabled = true;
    r.domElement.className = 'ar-canvas';
    document.body.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 40);

    // સપાટી પરનું ગોળ નિશાન
    const retMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide });
    this.reticle = new THREE.Group();
    this.reticle.add(new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 48).rotateX(-Math.PI / 2), retMat));
    this.reticle.add(new THREE.Mesh(new THREE.CircleGeometry(0.005, 24).rotateX(-Math.PI / 2), retMat));
    this.reticle.children.forEach(m => { m.renderOrder = 5; });
    this.reticle.matrixAutoUpdate = false;
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    this.pointGeo = new THREE.SphereGeometry(0.007, 16, 12);
    this.pointMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.firstMat = new THREE.MeshBasicMaterial({ color: ACCENT });
    this.segGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
    this.segMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.prevMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
    this.fillMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });

    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.preview = new THREE.Mesh(this.segGeo, this.prevMat);
    this.preview.visible = false;
    this.scene.add(this.preview);
    this.previewLabel = new Label();
    this.previewLabel.sprite.visible = false;
    this.scene.add(this.previewLabel.sprite);
  }

  _loop(time, frame) {
    if (!frame || !this.refSpace) return;
    const vp = frame.getViewerPose(this.refSpace);
    if (vp) { const p = vp.transform.position; this.camPos.set(p.x, p.y, p.z); }

    let hp = null;
    if (this.hitSource) {
      const hits = frame.getHitTestResults(this.hitSource);
      if (hits.length) hp = hits[0].getPose(this.refSpace);
    }
    const now = performance.now();
    if (hp) {
      this._tmpMat.fromArray(hp.transform.matrix);
      this._rawPos.setFromMatrixPosition(this._tmpMat);
      // નિશાન ધ્રૂજે નહીં એ માટે નાની હલચલ સરખી કરો (smoothing); મોટી હલચલમાં સીધું ખસે
      if (this._hasHit && this._rawPos.distanceTo(this._smoothPos) < 0.05) this._smoothPos.lerp(this._rawPos, 0.45);
      else this._smoothPos.copy(this._rawPos);
      this._tmpMat.setPosition(this._smoothPos);
      this.reticle.matrix.copy(this._tmpMat);
      this._hasHit = true;
      this._lastHitAt = now;
    }
    // સપાટી થોડી ક્ષણ માટે ખોવાય (એક-બે frame) તો છેલ્લી જગ્યા યાદ રાખો
    this.tracking = this._hasHit && now - this._lastHitAt < HIT_GRACE_MS;
    if (this.tracking) this.hitPos.copy(this._smoothPos);

    const P = this.points, n = P.length;
    // પહેલા બિંદુની નજીક (4 સેમી) આવો તો ત્યાં ચોંટી જાય, જેથી આકાર બંધ થાય
    this.snap = false;
    if (this.tracking && !this.closed && n >= 3 && this.hitPos.distanceTo(P[0]) < 0.04) {
      this.snap = true;
      this.hitPos.copy(P[0]);
      this.reticle.matrix.setPosition(P[0]);
    }
    this.reticle.visible = this.tracking && !this.closed;

    // સપાટી ન હતી ત્યારે ＋ દબાવ્યું હોય, તો સપાટી મળતાં જ બિંદુ મૂકો
    if (this._pendingAt) {
      if (this.tracking) { this._pendingAt = 0; this.addPoint(); }
      else if (now - this._pendingAt > PENDING_MS) { this._pendingAt = 0; if (this.onNotice) this.onNotice('notracking'); }
    }

    if (this.tracking && !this.closed && n > 0) {
      placeSegment(this.preview, P[n - 1], this.hitPos, 0.002);
      this.preview.visible = true;
      this.previewLabel.set(this.formatLen(P[n - 1].distanceTo(this.hitPos)));
      this.previewLabel.sprite.position.copy(P[n - 1]).add(this.hitPos).multiplyScalar(0.5);
      this.previewLabel.sprite.position.y += 0.015;
      this.previewLabel.sprite.visible = true;
    } else {
      this.preview.visible = false;
      this.previewLabel.sprite.visible = false;
    }

    // લેબલ દૂરથી પણ સરખા કદના દેખાય
    const scaleLabel = s => {
      const d = Math.max(0.15, s.position.distanceTo(this.camPos));
      const h = d * 0.045;
      s.scale.set(h * LABEL_W / LABEL_H, h, 1);
    };
    this.labels.forEach(l => scaleLabel(l.sprite));
    if (this.previewLabel.sprite.visible) scaleLabel(this.previewLabel.sprite);

    this._emit();
    this.renderer.render(this.scene, this.camera);
  }

  _rebuild() {
    this.labels.forEach(l => l.dispose());
    this.labels = [];
    if (this.fill) { this.fill.geometry.dispose(); this.fill = null; }
    this.group.clear();

    const P = this.points, n = P.length;
    P.forEach((p, i) => {
      const m = new THREE.Mesh(this.pointGeo, i === 0 ? this.firstMat : this.pointMat);
      m.position.copy(p);
      this.group.add(m);
    });
    const segCount = this.closed ? n : n - 1;
    for (let i = 0; i < segCount; i++) {
      const a = P[i], b = P[(i + 1) % n];
      const m = new THREE.Mesh(this.segGeo, this.segMat);
      placeSegment(m, a, b);
      this.group.add(m);
      const lab = new Label();
      lab.set(this.formatLen(a.distanceTo(b)));
      lab.sprite.position.copy(a).add(b).multiplyScalar(0.5);
      lab.sprite.position.y += 0.015;
      this.group.add(lab.sprite);
      this.labels.push(lab);
    }
    if (this.closed && n >= 3) {
      const arr = P.map(p => p.toArray());
      const { origin, u, v, n: nn } = planeBasis(arr);
      const shape = new THREE.Shape(arr.map(p => {
        const d = [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]];
        return new THREE.Vector2(d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * v[0] + d[1] * v[1] + d[2] * v[2]);
      }));
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.fillMat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...nn))
        .setPosition(new THREE.Vector3(...origin));
      this.group.add(mesh);
      this.fill = mesh;

      const lab = new Label();
      lab.set(this.formatArea(this.area()), true);
      const c = new THREE.Vector3();
      P.forEach(p => c.add(p));
      lab.sprite.position.copy(c.multiplyScalar(1 / n));
      lab.sprite.position.y += 0.02;
      this.group.add(lab.sprite);
      this.labels.push(lab);
    }
    this._emit(true);
  }

  _segs() {
    const P = this.points, n = P.length, out = [];
    for (let i = 0; i < n - 1; i++) out.push(P[i].distanceTo(P[i + 1]));
    if (this.closed && n >= 3) out.push(P[n - 1].distanceTo(P[0]));
    return out;
  }

  area() { return this.closed ? polygonArea3D(this.points.map(p => p.toArray())) : null; }

  summary() {
    const n = this.points.length;
    const segs = this._segs();
    const live = this.tracking && !this.closed && n > 0 ? this.points[n - 1].distanceTo(this.hitPos) : null;
    return {
      count: n, closed: this.closed, tracking: this.tracking, snap: this.snap, live, pending: !!this._pendingAt,
      segs, total: segs.reduce((a, b) => a + b, 0), lastSeg: segs.length ? segs[segs.length - 1] : null,
      area: this.area()
    };
  }

  _emit(force = false) {
    const s = this.summary();
    const key = `${s.count}|${s.closed}|${s.tracking}|${s.snap}|${s.pending}|${s.live == null ? '-' : Math.round(s.live * 1000)}`;
    if (force || key !== this._lastKey) { this._lastKey = key; this.onChange && this.onChange(s); }
  }

  addPoint() {
    if (this.closed) return 'closed';
    if (!this.tracking) { this._pendingAt = performance.now(); return 'pending'; }
    if (this.snap) { this.closeShape(); return 'closed'; }
    const last = this.points[this.points.length - 1];
    if (last && last.distanceTo(this.hitPos) < 0.005) return 'same';
    this.points.push(this.hitPos.clone());
    if (navigator.vibrate) navigator.vibrate(20);
    this._rebuild();
    return 'ok';
  }

  closeShape() {
    if (this.closed || this.points.length < 3) return;
    this.closed = true;
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    this._rebuild();
  }

  undo() {
    if (this.closed) this.closed = false;
    else this.points.pop();
    this._rebuild();
  }

  clear() {
    this.points = [];
    this.closed = false;
    this._rebuild();
  }

  refreshLabels() { if (this.group) this._rebuild(); }

  getResult() {
    const s = this.summary();
    return { pts: this.points.map(p => p.toArray()), closed: this.closed, segs: s.segs, total: s.total, area: s.area };
  }

  end() { if (this.session) this.session.end().catch(() => {}); }

  _onEnd() {
    this._cleanup();
    if (!this._failed && this.onEnd) this.onEnd();
  }

  _cleanup() {
    if (this._cleaned) return;
    this._cleaned = true;
    this.overlay.removeEventListener('beforexrselect', this._block);
    if (this.renderer) this.renderer.setAnimationLoop(null);
    if (this.hitSource) { try { this.hitSource.cancel(); } catch { /* ignore */ } }
    this.labels.forEach(l => l.dispose());
    if (this.previewLabel) this.previewLabel.dispose();
    if (this.scene) {
      this.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && o.material.dispose) o.material.dispose();
      });
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
