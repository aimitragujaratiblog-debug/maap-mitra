// માપ અને સેટિંગ ફોનના browser માં (localStorage) સાચવવા
const HISTORY_KEY = 'maapMitra.history.v1';
const SETTINGS_KEY = 'maapMitra.settings.v1';
const DEFAULTS = { lang: 'gu', lenUnit: 'cm', areaUnit: 'ft2' };

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function loadHistory() {
  try {
    const a = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(a) ? a : [];
  } catch { return []; }
}

function write(list) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); return true; }
  catch { return false; }
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// પરિણામ: 'ok' | 'nophoto' (ફોટો વગર સચવાયું) | 'full'
export function addItem(item) {
  const list = loadHistory();
  list.unshift(item);
  if (write(list)) return 'ok';
  if (item.photo) {
    item.photo = null;
    if (write(list)) return 'nophoto';
  }
  return 'full';
}

export function updateItem(id, patch) {
  const list = loadHistory();
  const i = list.findIndex(x => x.id === id);
  if (i < 0) return false;
  list[i] = { ...list[i], ...patch };
  return write(list);
}

export function deleteItem(id) {
  return write(loadHistory().filter(x => x.id !== id));
}
