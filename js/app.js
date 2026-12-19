// માપ મિત્ર: મુખ્ય ફાઇલ, જે બધી સ્ક્રીન અને બટનને જોડે છે
import { t, setLang } from './i18n.js';
import { fmtLen, fmtArea, LENGTH_UNITS, AREA_UNITS, unitLabel, nextUnit } from './units.js';
import { projectTo2D } from './geometry.js';
import * as store from './storage.js';
import { diagramSVG, esc } from './diagram.js';
import { toast, openDialog, closeAllDialogs, confirmDialog, setOverlayRoot } from './ui.js';
import { fileToCanvas, fileToJpeg } from './image.js';
import { PhotoMeasure } from './photo.js';

const $ = s => document.querySelector(s);
const settings = store.loadSettings();
const L = m => fmtLen(m, settings.lenUnit);
const A = m2 => fmtArea(m2, settings.areaUnit);

// ================= સ્ક્રીન બદલવી =================
let current = 'home';
function show(name, push = true) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  current = name;
  if (push && name !== 'home') history.pushState({ s: name }, '');
  if (name === 'history') renderHistory();
  if (name === 'home') updateHomeBadge();
  window.scrollTo(0, 0);
}
window.addEventListener('popstate', () => { closeAllDialogs(); show('home', false); });
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => history.back()));

function renderStatic() {
  setLang(settings.lang);
  $('#tips-list').innerHTML = t('tips').map(x => `<li>${esc(x)}</li>`).join('');
  updateHomeBadge();
  renderARStatus();
  if (current === 'history') renderHistory();
  if (photo.img) { photo.draw(); updatePhotoUI(photo.summary()); }
}

function updateHomeBadge() {
  const n = store.loadHistory().length;
  const b = $('#history-count');
  b.textContent = n;
  b.classList.toggle('hidden', n === 0);
}

// ================= સેટિંગ =================
function openSettings() {
  const opt = (list, cur, label) => list.map(u => `<option value="${u}" ${u === cur ? 'selected' : ''}>${esc(label(u))}</option>`).join('');
  const body = `
    <div class="field"><label>${esc(t('language'))}</label>
      <select id="set-lang">
        <option value="gu" ${settings.lang === 'gu' ? 'selected' : ''}>ગુજરાતી</option>
        <option value="en" ${settings.lang === 'en' ? 'selected' : ''}>English</option>
      </select></div>
    <div class="field"><label>${esc(t('lengthUnit'))}</label>
      <select id="set-len">${opt(LENGTH_UNITS, settings.lenUnit, unitLabel)}</select></div>
    <div class="field"><label>${esc(t('areaUnit'))}</label>
      <select id="set-area">${opt(AREA_UNITS, settings.areaUnit, unitLabel)}</select></div>`;
  const d = openDialog({ title: '⚙️ ' + t('settings'), body, actions: [{ label: t('ok'), cls: 'pri' }] });
  const apply = () => {
    settings.lang = d.el.querySelector('#set-lang').value;
    settings.lenUnit = d.el.querySelector('#set-len').value;
    settings.areaUnit = d.el.querySelector('#set-area').value;
    store.saveSettings(settings);
    renderStatic();
  };
  d.el.querySelector('#set-lang').addEventListener('change', () => { apply(); d.close(); openSettings(); });
  d.el.querySelector('#set-len').addEventListener('change', apply);
  d.el.querySelector('#set-area').addEventListener('change', apply);
}
$('#btn-settings').addEventListener('click', openSettings);

// ================= સાચવવું =================
function defaultName() {
  const d = new Date();
  return `${t('measurement')} ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
}

function valueText(it) {
  return it.closed && it.area != null ? A(it.area) : L(it.total);
}

function saveDialog(data, after) {
  const def = defaultName();
  const summary = data.closed && data.area != null
    ? `${t('area')}: <b>${esc(A(data.area))}</b><br>${t('perimeter')}: <b>${esc(L(data.total))}</b>`
    : `${t('length')}: <b>${esc(L(data.total))}</b>`;
  const d = openDialog({
    title: '💾 ' + t('saveTitle'),
    body: `<div class="field"><label for="save-name">${esc(t('name'))}</label><input type="text" id="save-name" maxlength="60" autocomplete="off"></div><p>${summary}</p>`,
    actions: [
      { label: t('cancel') },
      {
        label: t('save'), cls: 'pri', onClick: el => {
          const name = el.querySelector('#save-name').value.trim() || def;
          const item = { id: store.newId(), name, date: new Date().toISOString(), ...data };
          const res = store.addItem(item);
          if (res === 'full') { toast(t('storageFull'), 3500); return false; }
          toast(res === 'nophoto' ? t('savedNoPhoto') : t('saved'));
          updateHomeBadge();
          if (after) after();
        }
      }
    ]
  });
  const inp = d.el.querySelector('#save-name');
  inp.value = def;
}

// ================= AR (લાઇવ કેમેરા) =================
let arSupported = false;
let arModule = null;
let ar = null;

async function checkAR() {
  if (!window.isSecureContext) return 'nohttps';
  if (!navigator.xr) return 'no';
  try {
    if (await navigator.xr.isSessionSupported('immersive-ar')) return 'yes';
  } catch { /* ignore */ }
  return 'no';
}

let arState = 'checking';
function renderARStatus() {
  const el = $('#ar-status');
  const card = $('#btn-ar');
  el.classList.remove('hidden', 'ok');
  card.classList.toggle('disabled-look', arState !== 'yes' && arState !== 'checking');
  if (arState === 'checking') { el.textContent = t('arChecking'); el.classList.add('ok'); return; }
  if (arState === 'yes') { el.textContent = t('arOk'); el.classList.add('ok'); return; }
  el.innerHTML = `${esc(arState === 'nohttps' ? t('needHttps') : t('arNo'))} <button type="button" class="linkish" id="ar-help-link">${esc(t('arHelpTitle'))}</button>`;
  $('#ar-help-link').addEventListener('click', showARHelp);
}

function showARHelp() {
  openDialog({
    title: t('arHelpTitle'),
    body: `<ol>${t('arHelp').map(x => `<li>${esc(x)}</li>`).join('')}</ol>`,
    actions: [
      { label: t('close') },
      { label: t('photoStart'), cls: 'pri', onClick: () => show('photo') }
    ]
  });
}

async function startAR() {
  if (!arSupported) { showARHelp(); return; }
  if (ar) return;
  const overlay = $('#ar-overlay');
  overlay.classList.remove('hidden');
  setOverlayRoot(overlay);
  try {
    if (!arModule) arModule = await import('./ar.js');
    ar = new arModule.ARMeasure({ overlay, onChange: updateAROverlay, onEnd: onAREnd, onNotice: onARNotice, formatLen: L, formatArea: A });
    updateAROverlay(ar.summary());
    await ar.start();
  } catch (err) {
    console.error(err);
    onAREnd();
    openDialog({
      title: t('arErrorTitle'),
      body: `<p>${esc(t('arErrorBody'))}</p><p class="muted small">${esc((err && (err.name + ': ' + err.message)) || err)}</p>`,
      actions: [{ label: t('ok'), cls: 'pri' }]
    });
  }
}

function onAREnd() {
  $('#ar-overlay').classList.add('hidden');
  document.querySelectorAll('#ar-overlay .dlg-back, #ar-overlay .toast').forEach(e => e.remove());
  setOverlayRoot(null);
  ar = null;
  updateHomeBadge();
}

function updateAROverlay(s) {
  let main = '--', sub = '', hint = '';
  if (s.closed) {
    main = A(s.area);
    sub = `${t('perimeter')}: ${L(s.total)}`;
    hint = t('closedHint');
  } else if (s.count === 0) {
    hint = s.pending ? t('waitHint') : s.tracking ? t('readyHint') : t('scanHint');
  } else {
    main = s.live != null ? L(s.live) : L(s.lastSeg);
    if (s.count >= 2) sub = `${t('total')}: ${L(s.total)}`;
    if (s.pending) hint = t('waitHint');
    else if (!s.tracking) hint = t('lostHint');
    else if (s.snap) hint = t('snapHint');
    else if (s.count === 1) hint = t('nextHint');
    else if (s.count >= 3) hint = t('closeHint');
    else hint = t('moreHint');
  }
  $('#ar-main').textContent = main;
  $('#ar-sub').textContent = sub;
  $('#ar-hint').textContent = hint;
  $('#ar-unit').textContent = unitLabel(s.closed ? settings.areaUnit : settings.lenUnit);
  // ＋ બટન ક્યારેય disable ન કરો: નહીં તો દબાવતી વખતે બંધ થઈ જાય અને ટેપ ખોવાઈ જાય
  const add = $('#ar-add');
  add.disabled = false;
  add.classList.toggle('waiting', !s.tracking || s.pending);
  add.classList.toggle('done', s.closed);
  $('#ar-undo').disabled = s.count === 0;
  $('#ar-clear').disabled = s.count === 0;
  $('#ar-close').disabled = s.closed || s.count < 3;
  $('#ar-save').disabled = s.count < 2;
}

$('#btn-ar').addEventListener('click', startAR);
$('#ar-exit').addEventListener('click', () => ar && ar.end());
function onARNotice(kind) {
  if (kind === 'notracking') toast(t('scanHint'));
}

// 'click' ને બદલે 'pointerdown': આંગળી અડે કે તરત બિંદુ મુકાય
$('#ar-add').addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!ar) return;
  const btn = e.currentTarget;
  btn.classList.remove('pressed');
  void btn.offsetWidth;
  btn.classList.add('pressed');
  const wasClosed = ar.closed;
  const r = ar.addPoint();
  if (wasClosed) toast(t('closedHint'));
  else if (r === 'same') toast(t('sameHint'));
});
$('#ar-add').addEventListener('click', e => e.preventDefault());
$('#ar-undo').addEventListener('click', () => ar && ar.undo());
$('#ar-clear').addEventListener('click', () => ar && ar.clear());
$('#ar-close').addEventListener('click', () => ar && ar.closeShape());
$('#ar-unit').addEventListener('click', () => {
  if (!ar) return;
  const s = ar.summary();
  if (s.closed) settings.areaUnit = nextUnit(AREA_UNITS, settings.areaUnit);
  else settings.lenUnit = nextUnit(LENGTH_UNITS, settings.lenUnit);
  store.saveSettings(settings);
  ar.refreshLabels();
  updateAROverlay(ar.summary());
});
$('#ar-save').addEventListener('click', () => {
  if (!ar) return;
  const r = ar.getResult();
  if (r.pts.length < 2) return;
  saveDialog({
    mode: 'ar', pts: projectTo2D(r.pts), closed: r.closed, segs: r.segs, total: r.total,
    area: r.closed ? r.area : null, photo: null
  }, () => ar && ar.clear());
});

// ================= ફોટાથી માપ =================
const photo = new PhotoMeasure({
  canvas: $('#photo-canvas'), loupe: $('#loupe'), formatLen: L, formatArea: A, onChange: updatePhotoUI
});

function readRefLen() {
  const v = $('#ref-type').value;
  if (v === 'custom') {
    const cm = parseFloat($('#ref-custom').value);
    return cm > 0 ? cm / 100 : 0;
  }
  return parseFloat(v);
}

function updatePhotoUI(s) {
  const ref = s.step === 'ref';
  $('#photo-step-text').textContent = ref ? t('refStep') : t('measureStep');
  $('#ref-row').classList.toggle('hidden', !ref);
  const vis = (id, on) => $(id).classList.toggle('hidden', !on);
  vis('#ph-change', ref);
  vis('#ph-next', ref);
  vis('#ph-refback', !ref);
  vis('#ph-close', !ref);
  vis('#ph-save', !ref);
  $('#ph-next').disabled = !(s.refCount === 2 && s.mpp);
  const n = ref ? s.refCount : s.count;
  $('#ph-undo').disabled = n === 0;
  $('#ph-clear').disabled = n === 0;
  $('#ph-close').disabled = s.closed || s.count < 3;
  $('#ph-save').disabled = s.count < 2;

  let html = '';
  if (ref) {
    html = s.refCount === 2 && s.mpp
      ? `${esc(t('reference'))} = ${esc(L(photo.refLen))}`
      : `<small>${esc(t('refPoints'))}: ${s.refCount} / 2</small>`;
  } else if (s.closed) {
    html = `${esc(A(s.area))}<small>${esc(t('perimeter'))}: ${esc(L(s.total))}</small>`;
  } else if (s.count >= 2) {
    html = `${esc(L(s.lastSeg))}${s.count > 2 ? `<small>${esc(t('total'))}: ${esc(L(s.total))}</small>` : ''}`;
  } else {
    html = `<small>${esc(t('photoWarn'))}</small>`;
  }
  $('#photo-readout').innerHTML = html;
}

async function onPhotoFile(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const c = await fileToCanvas(file, 2048);
    $('#photo-pick').classList.add('hidden');
    $('#photo-work').classList.remove('hidden');
    photo.setRefLen(readRefLen());
    photo.setImage(c);
  } catch {
    toast(t('photoLoadError'));
  }
}

$('#btn-photo').addEventListener('click', () => {
  show('photo');
  if (!photo.img) {
    $('#photo-pick').classList.remove('hidden');
    $('#photo-work').classList.add('hidden');
  }
});
$('#in-camera').addEventListener('change', onPhotoFile);
$('#in-gallery').addEventListener('change', onPhotoFile);
$('#ref-type').addEventListener('change', () => {
  $('#ref-custom').classList.toggle('hidden', $('#ref-type').value !== 'custom');
  if ($('#ref-type').value === 'custom') $('#ref-custom').focus();
  photo.setRefLen(readRefLen());
});
$('#ref-custom').addEventListener('input', () => photo.setRefLen(readRefLen()));
$('#ph-change').addEventListener('click', () => {
  photo.img = null;
  $('#photo-work').classList.add('hidden');
  $('#photo-pick').classList.remove('hidden');
});
$('#ph-next').addEventListener('click', () => {
  if (!photo.mpp()) { toast(t('refNeed')); return; }
  photo.setStep('measure');
});
$('#ph-refback').addEventListener('click', () => photo.setStep('ref'));
$('#ph-undo').addEventListener('click', () => photo.undo());
$('#ph-clear').addEventListener('click', () => photo.clear());
$('#ph-close').addEventListener('click', () => photo.closeShape());
$('#ph-save').addEventListener('click', () => {
  const r = photo.getResult();
  if (r.pts.length < 2) return;
  saveDialog({ mode: 'photo', ...r, photo: photo.exportJPEG(640, 0.7) });
});

// ================= જૂના માપ (History) =================
function renderHistory() {
  const list = store.loadHistory();
  const box = $('#hist-list');
  if (!list.length) {
    box.innerHTML = `<div class="empty"><div class="big-emoji">📏</div><p>${esc(t('emptyHistory'))}<br>${esc(t('emptyHistory2'))}</p></div>`;
    return;
  }
  box.innerHTML = list.map(it => `
    <button class="hist-item" type="button" data-id="${esc(it.id)}">
      <span class="hist-thumb">${it.photo ? `<img src="${it.photo}" alt="">` : diagramSVG(it, { w: 100, h: 100, labels: false })}</span>
      <span class="hist-info">
        <div class="hist-name">${esc(it.name)}</div>
        <div class="hist-val">${esc(valueText(it))}</div>
        <div class="hist-date">${esc(new Date(it.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))} · ${esc(it.mode === 'ar' ? t('methodAR') : t('methodPhoto'))}</div>
      </span>
    </button>`).join('');
  box.querySelectorAll('.hist-item').forEach(b => b.addEventListener('click', () => openDetail(b.dataset.id)));
}

function shareText(it) {
  const lines = [it.name];
  if (it.closed && it.area != null) {
    lines.push(`${t('area')}: ${A(it.area)}`, `${t('perimeter')}: ${L(it.total)}`);
  } else {
    lines.push(`${t('length')}: ${L(it.total)}`);
  }
  if (it.segs && it.segs.length > 1) lines.push(`${t('segments')}: ${it.segs.map((s, i) => `${i + 1}) ${L(s)}`).join(', ')}`);
  lines.push(`— ${t('appName')}`);
  return lines.join('\n');
}

let pendingPhotoFor = null;

function openDetail(id) {
  const it = store.loadHistory().find(x => x.id === id);
  if (!it) return;
  const rows = [];
  if (it.closed && it.area != null) {
    rows.push([t('area'), A(it.area)], [t('perimeter'), L(it.total)]);
  } else {
    rows.push([t('length'), L(it.total)]);
  }
  if (it.segs && it.segs.length > 1) rows.push([t('segments'), String(it.segs.length)]);
  rows.push([t('method'), it.mode === 'ar' ? t('methodAR') : t('methodPhoto')]);
  rows.push([t('date'), new Date(it.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })]);

  const body = `
    ${it.photo ? `<img class="detail-photo" src="${it.photo}" alt="">` : ''}
    <div class="detail-diagram">${diagramSVG(it, { w: 340, h: 240, labels: true, lenUnit: settings.lenUnit, areaUnit: settings.areaUnit })}</div>
    <dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;

  const actions = [
    {
      label: '📤 ' + t('share'), cls: 'pri', onClick: async () => {
        const text = shareText(it);
        try {
          if (navigator.share) await navigator.share({ title: it.name, text });
          else { await navigator.clipboard.writeText(text); toast(t('copied')); }
        } catch { /* user cancelled */ }
        return false;
      }
    },
    {
      label: '✏️ ' + t('rename'), onClick: () => { renameDialog(it); }
    }
  ];
  if (!it.photo) {
    actions.push({ label: '📷 ' + t('addPhoto'), onClick: () => { pendingPhotoFor = it.id; $('#in-hist-photo').click(); } });
  }
  actions.push(
    {
      label: '🗑 ' + t('del'), cls: 'danger', onClick: async () => {
        if (await confirmDialog(t('confirmDelete'), t('del'), t('cancel'))) {
          store.deleteItem(it.id);
          toast(t('deleted'));
          renderHistory();
          updateHomeBadge();
        }
      }
    },
    { label: t('close') }
  );
  openDialog({ title: it.name, body, actions });
}

function renameDialog(it) {
  const d = openDialog({
    title: '✏️ ' + t('rename'),
    body: `<div class="field"><input type="text" id="rename-input" maxlength="60" autocomplete="off"></div>`,
    actions: [
      { label: t('cancel') },
      {
        label: t('save'), cls: 'pri', onClick: el => {
          const name = el.querySelector('#rename-input').value.trim();
          if (!name) return false;
          store.updateItem(it.id, { name });
          renderHistory();
        }
      }
    ]
  });
  const inp = d.el.querySelector('#rename-input');
  inp.value = it.name;
  inp.focus();
}

$('#in-hist-photo').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file || !pendingPhotoFor) return;
  try {
    const dataUrl = await fileToJpeg(file, 640, 0.7);
    if (store.updateItem(pendingPhotoFor, { photo: dataUrl })) toast(t('saved'));
    else toast(t('storageFull'), 3500);
    renderHistory();
  } catch {
    toast(t('photoLoadError'));
  }
  pendingPhotoFor = null;
});

$('#btn-history').addEventListener('click', () => show('history'));

// ================= શરૂઆત =================
// App (APK) ની અંદર કે install કરેલી app માં "ડાઉનલોડ" બટન ન બતાવો
const inApp = new URLSearchParams(location.search).get('source') === 'app'
  || document.referrer.startsWith('android-app://')
  || window.matchMedia('(display-mode: standalone)').matches;
if (/Android/i.test(navigator.userAgent) && !inApp) $('#apk-link').classList.remove('hidden');
renderStatic();
checkAR().then(state => {
  arState = state;
  arSupported = state === 'yes';
  renderARStatus();
  // AR નો કોડ પહેલેથી લોડ કરી રાખો, જેથી બટન દબાવતાં તરત ચાલુ થાય
  if (arSupported) import('./ar.js').then(m => { arModule = m; }).catch(() => {});
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
