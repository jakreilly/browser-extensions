// Settings in chrome.storage.local (falls back to localStorage when opened as a plain page for preview).
// Image blobs in IndexedDB.

const KEY = 'tabula.v1';
const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage?.local;

export const uid = () => Math.random().toString(36).slice(2, 10);

export const DEFAULTS = () => ({
  version: 1,
  groups: [
    { id: uid(), name: 'Daily', collapsed: false, shortcuts: [
      { id: uid(), name: 'YouTube', url: 'https://www.youtube.com/', icon: '' },
      { id: uid(), name: 'ChatGPT', url: 'https://chatgpt.com/', icon: '' },
    ] },
  ],
  wallpaper: { mode: 'rotate', fixed: null, last: null, dim: 0.15, blur: 0, sources: { bundled: true, photo: true, still: true } },
  widgets: {
    clock:   { on: true,  x: 0.86, y: 0.80 },
    date:    { on: true,  x: 0.86, y: 0.74 },
    system:  { on: false, x: 0.03, y: 0.72 },
    weather: { on: false, x: 0.03, y: 0.06 },
    notes:   { on: false, x: 0.98, y: 0.40 },
  },
  widgetOpts: { city: '', lat: null, lon: null, fahrenheit: true, h24: false, notes: '' },
  theme: { accent: '#c9a46a', glass: 0.55, tile: 64, search: true },
});

function merge(base, saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return saved ?? base;
  const out = { ...base };
  for (const k of Object.keys(saved)) {
    out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) && base[k] !== null
      ? merge(base[k], saved[k]) : saved[k];
  }
  return out;
}

export async function load() {
  let saved;
  try {
    saved = hasChromeStorage ? (await chrome.storage.local.get(KEY))[KEY] : JSON.parse(localStorage.getItem(KEY));
  } catch { saved = null; }
  return merge(DEFAULTS(), saved || {});
}

let timer, pending;
export function save(state, now = false) {
  pending = state;
  clearTimeout(timer);
  const write = () => {
    const data = JSON.parse(JSON.stringify(pending));
    return hasChromeStorage ? chrome.storage.local.set({ [KEY]: data }) : localStorage.setItem(KEY, JSON.stringify(data));
  };
  if (now) return write();
  timer = setTimeout(write, 250);
}

// ---------- IndexedDB images ----------
let dbp;
function db() {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('tabula', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('images', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('images', mode);
    const out = fn(t.objectStore('images'));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}
export const images = {
  all: () => tx('readonly', s => s.getAll()),
  get: id => tx('readonly', s => s.get(id)),
  put: rec => tx('readwrite', s => s.put(rec)),
  del: id => tx('readwrite', s => s.delete(id)),
};
