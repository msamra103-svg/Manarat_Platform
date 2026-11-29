// الحفظ المحلي فقط (localStorage) — لا اتصال بأي خادم أو قاعدة بيانات.
// واجهة الدمج المستقبلية مع المنصة موثّقة في docs/INTEGRATION.md (رسائل postMessage).
const KEY = 'abuUbaidaLab.electricity.v1';

export const DEFAULT_SETTINGS = {
  quality: 'auto', volume: 0.6, muted: false, ambient: false,
  reduceMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  bigReadouts: true,
  showBoy: true,   // إظهار الطالب داخل المعمل (يمكن إخفاؤه من شاشة البداية أو الإعدادات)
};

export const DEFAULT_CFG = {
  missions: { m1: true, m2: true, m3: true, m4: true, m5: true, m6: true, m7: true, m8: true, m9: true },
  tools: { battery: true, supply: true, bulb3: true, bulb6: true, switch: true, resistor: true, ammeter: true, voltmeter: true, sample: true, wire: true },
  maxCells: 4, maxVolts: 12, resistors: [5, 10, 20, 50, 100], burnout: true,
  guidance: 'steps',            // none | request | steps
  requirePOE: true, requireClosing: true, minMeasures: 3, minSamples: 6,
  fault: 'random',
  groupMode: false, quickDrawer: false,
  questions: {},                // أسئلة ختامية يحررها المعلم لكل تجربة
};

function merge(def, val) {
  const out = Array.isArray(def) ? (Array.isArray(val) ? val.slice() : def.slice()) : Object.assign({}, def);
  if (Array.isArray(def)) return out;
  if (val && typeof val === 'object') for (const k of Object.keys(val)) {
    if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && k !== 'questions') out[k] = merge(def[k], val[k]); else out[k] = val[k];
  }
  return out;
}

export function loadStore() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
  raw = raw || {};
  return {
    settings: merge(DEFAULT_SETTINGS, raw.settings),
    cfg: merge(DEFAULT_CFG, raw.cfg),
    progress: raw.progress || {},     // { m1: {done, time, steps, attempts, hints, measures, shorts, got, total, at} }
    notebook: raw.notebook || [],     // سجل القياسات والملاحظات
    log: raw.log || [],               // آخر المحاولات (ملخص للمعلم)
  };
}
export function saveStore(s) {
  try { localStorage.setItem(KEY, JSON.stringify({ settings: s.settings, cfg: s.cfg, progress: s.progress, notebook: s.notebook.slice(-300), log: s.log.slice(-60) })); return true; } catch (e) { return false; }
}
export function clearStore() { try { localStorage.removeItem(KEY); } catch (e) {} }
export const STORE_KEY = KEY;
