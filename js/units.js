// એકમ (units) બદલવા અને બતાવવા માટે. અંદર બધું મીટર / ચો.મીટરમાં રહે છે.
import { t } from './i18n.js';

export const LENGTH_UNITS = ['cm', 'm', 'mm', 'in', 'ft', 'ftin'];
export const AREA_UNITS = ['ft2', 'm2', 'cm2', 'vaar'];

const LEN_FACTOR = { mm: 1000, cm: 100, m: 1, in: 39.37007874015748, ft: 3.280839895013123 };
const LEN_DEC = { mm: 0, cm: 1, m: 2, in: 1, ft: 2 };
// 1 વાર = 1 ચો.વાર (square yard) = 9 ચો.ફૂટ = 0.83612736 ચો.મીટર
const AREA_FACTOR = { cm2: 10000, m2: 1, ft2: 10.763910416709722, vaar: 1 / 0.83612736 };
const AREA_DEC = { cm2: 0, m2: 2, ft2: 1, vaar: 2 };

function num(v, d) {
  return v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function unitLabel(u) { return t('u_' + u); }

export function fmtLen(m, unit) {
  if (m == null || !isFinite(m)) return '--';
  if (unit === 'ftin') {
    let inches = Math.round(m * 39.37007874015748 * 2) / 2; // અડધા ઇંચ સુધી
    const ft = Math.floor(inches / 12);
    inches = inches - ft * 12;
    const inStr = inches % 1 ? inches.toFixed(1) : String(inches);
    return ft > 0 ? `${ft}′ ${inStr}″` : `${inStr}″`;
  }
  const u = LEN_FACTOR[unit] ? unit : 'cm';
  const v = m * LEN_FACTOR[u];
  // નાની સંખ્યામાં એક દશાંશ વધારે (જેમ કે 8.56 સેમી)
  const d = LEN_DEC[u] + (u !== 'mm' && u !== 'm' && Math.abs(v) < 10 ? 1 : 0);
  return `${num(v, d)} ${unitLabel(u)}`;
}

export function fmtArea(m2, unit) {
  if (m2 == null || !isFinite(m2)) return '--';
  const u = AREA_FACTOR[unit] ? unit : 'm2';
  const v = m2 * AREA_FACTOR[u];
  const a = Math.abs(v);
  // નાનું ક્ષેત્રફળ હોય તો વધારે દશાંશ બતાવો (0.1 ને બદલે 0.097)
  const d = Math.max(AREA_DEC[u], a === 0 || a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3);
  return `${num(v, d)} ${unitLabel(u)}`;
}

export function nextUnit(list, cur) {
  const i = list.indexOf(cur);
  return list[(i + 1) % list.length];
}
