import { images, save } from './store.js';

const IMG_RE = /\.(jpe?g|png|webp|avif)$/i;
let bundledCache;

// Any image dropped into ext/wallpapers/ shows up; no list to maintain.
export async function bundled() {
  if (bundledCache) return bundledCache;
  let files = [];
  try {
    const root = await new Promise((res, rej) => chrome.runtime.getPackageDirectoryEntry(e => chrome.runtime.lastError ? rej() : res(e)));
    const dir = await new Promise((res, rej) => root.getDirectory('wallpapers', {}, res, rej));
    const reader = dir.createReader();
    for (;;) {
      const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      files.push(...batch.filter(e => e.isFile && IMG_RE.test(e.name)).map(e => e.name));
    }
  } catch {
    try { files = await (await fetch('wallpapers/index.json')).json(); } catch { files = []; }
  }
  files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return (bundledCache = files.map(f => ({ id: 'b:' + f, kind: 'bundled', name: f, src: 'wallpapers/' + encodeURIComponent(f) })));
}

const urls = new Map();
export function srcOf(item) {
  if (item.src) return item.src;
  if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(item.blob));
  return urls.get(item.id);
}

export async function library(state) {
  const own = await images.all().catch(() => []);
  return { bundled: await bundled(), photo: own.filter(i => i.kind === 'photo'), still: own.filter(i => i.kind === 'still') };
}

export async function pool(state) {
  const lib = await library(state);
  const s = state.wallpaper.sources;
  const list = [...(s.bundled ? lib.bundled : []), ...(s.photo ? lib.photo : []), ...(s.still ? lib.still : [])];
  return list.length ? list : lib.bundled;
}

export function applyLook(state) {
  const r = document.documentElement.style;
  r.setProperty('--wp-dim', state.wallpaper.dim);
  r.setProperty('--wp-blur', state.wallpaper.blur + 'px');
}

export async function paint(state, item) {
  const wall = document.getElementById('wall');
  const src = srcOf(item);
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return false; }
  wall.style.backgroundImage = `url("${src}")`;
  return true;
}

export async function next(state) {
  const list = await pool(state);
  if (!list.length) return;
  const wp = state.wallpaper;
  let pick;
  if (wp.mode === 'fixed') pick = list.find(i => i.id === wp.fixed) || list[0];
  else if (wp.mode === 'shuffle') {
    const others = list.filter(i => i.id !== wp.last);
    pick = (others.length ? others : list)[Math.floor(Math.random() * (others.length || list.length))];
  } else pick = list[(list.findIndex(i => i.id === wp.last) + 1) % list.length];
  wp.last = pick.id;
  save(state);
  if (!(await paint(state, pick))) {
    for (const alt of list) if (alt !== pick && await paint(state, alt)) break;
  }
  return pick;
}

// Downscale big uploads so IndexedDB stays small and new tabs decode fast.
export async function toBlob(source, maxW = 3840) {
  const bmp = await createImageBitmap(source);
  const scale = Math.min(1, maxW / bmp.width);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  return { blob: await c.convertToBlob({ type: 'image/webp', quality: 0.9 }), w, h };
}
