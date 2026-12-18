import { save, images, uid, DEFAULTS } from './store.js';
import { library, srcOf, paint, applyLook, toBlob } from './wallpaper.js';
import { WIDGETS, geocode } from './widgets.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function applyTheme(state) {
  const r = document.documentElement.style, t = state.theme;
  const hex = t.accent.replace('#', '');
  r.setProperty('--accent-rgb', [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' '));
  r.setProperty('--glass', t.glass);
  r.setProperty('--tile', t.tile + 'px');
  $('search').hidden = !t.search;
}

export function initSettings(state, { shortcuts, widgets }) {
  const drawer = $('drawer');

  // ---------- Tabs ----------
  drawer.querySelectorAll('[role=tab]').forEach(tab => tab.onclick = () => {
    drawer.querySelectorAll('[role=tab]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    drawer.querySelectorAll('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== tab.dataset.tab);
  });
  drawer.querySelector('[data-close]').onclick = () => drawer.close();
  drawer.onclick = e => { if (e.target === drawer) drawer.close(); };
  const open = () => { fill(); drawer.showModal(); };
  $('settingsBtn').onclick = open;

  // ---------- Wallpapers ----------
  const wp = state.wallpaper;
  $('wpMode').onchange = e => { wp.mode = e.target.value; if (wp.mode === 'fixed') wp.fixed = wp.last; save(state); renderGrid(); };
  for (const [id, k] of [['srcBundled', 'bundled'], ['srcPhoto', 'photo'], ['srcStill', 'still']])
    $(id).onchange = e => { wp.sources[k] = e.target.checked; save(state); };
  $('wpDim').oninput = e => { wp.dim = +e.target.value; applyLook(state); save(state); };
  $('wpBlur').oninput = e => { wp.blur = +e.target.value; applyLook(state); save(state); };
  $('wpUpload').onchange = async e => {
    for (const f of e.target.files) {
      try { const { blob, w, h } = await toBlob(f); await images.put({ id: 'p:' + uid(), kind: 'photo', name: f.name, blob, w, h, added: Date.now() }); }
      catch { /* skip unreadable file */ }
    }
    e.target.value = ''; renderGrid();
  };

  async function renderGrid() {
    const lib = await library(state);
    const grid = $('wpGrid'); grid.replaceChildren();
    for (const [title, list] of [['My photos', lib.photo], ['Stills', lib.still], ['Bundled', lib.bundled]]) {
      if (!list.length) continue;
      grid.append(el('h3', null, `${title} (${list.length})`));
      for (const item of list) {
        const b = el('button'); b.type = 'button'; b.title = item.name;
        b.setAttribute('aria-pressed', String(wp.mode === 'fixed' && wp.fixed === item.id));
        const img = el('img'); img.loading = 'lazy'; img.alt = ''; img.src = srcOf(item);
        b.append(img);
        b.onclick = async () => { wp.mode = 'fixed'; wp.fixed = wp.last = item.id; $('wpMode').value = 'fixed'; save(state); await paint(state, item); renderGrid(); };
        if (item.kind !== 'bundled') b.oncontextmenu = async e => {
          e.preventDefault();
          if (!confirm(`Remove "${item.name}" from your library?`)) return;
          await images.del(item.id); if (wp.fixed === item.id) wp.fixed = null; save(state); renderGrid();
        };
        grid.append(b);
      }
    }
    if (!grid.children.length) grid.append(el('p', 'hint', "No wallpapers yet. Upload photos, grab a still from a video, or drop images into the extension's wallpapers folder."));
  }

  // ---------- Stills ----------
  const v = $('stPlayer');
  let videoUrl;
  $('stVideo').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = URL.createObjectURL(f); v.src = videoUrl; v.dataset.name = f.name;
    v.hidden = false; $('stControls').hidden = false; $('stStatus').textContent = 'Pause on the frame you want, then Save still.';
  };
  v.onerror = () => { $('stStatus').textContent = 'Chrome cannot decode this video (MKV/HEVC often fail). Try MP4 (H.264) or WebM.'; };
  const step = dir => { v.pause(); v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + dir / 24)); };
  $('stBack').onclick = () => step(-1);
  $('stFwd').onclick = () => step(1);
  $('stGrab').onclick = async () => {
    if (!v.videoWidth) return;
    v.pause();
    const c = new OffscreenCanvas(v.videoWidth, v.videoHeight);
    c.getContext('2d').drawImage(v, 0, 0);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.92 });
    const t = v.currentTime, stamp = `${Math.floor(t / 60)}m${String(Math.floor(t % 60)).padStart(2, '0')}s`;
    await images.put({ id: 's:' + uid(), kind: 'still', name: `${v.dataset.name} @ ${stamp}`, blob, w: v.videoWidth, h: v.videoHeight, added: Date.now() });
    $('stStatus').textContent = `Saved still at ${stamp} (${v.videoWidth}\u00D7${v.videoHeight}). It is in Wallpapers \u203A Stills.`;
    renderGrid();
  };

  // ---------- Widgets ----------
  const o = state.widgetOpts;
  function renderWidgetList() {
    $('wgList').replaceChildren(...Object.entries(WIDGETS).map(([type, def]) => {
      const l = el('label', 'check'); const c = el('input'); c.type = 'checkbox'; c.checked = !!state.widgets[type]?.on;
      c.onchange = () => { state.widgets[type].on = c.checked; save(state); widgets.sync(); };
      l.append(c, def.label); return l;
    }));
  }
  $('wgCity').onchange = async e => {
    const q = e.target.value.trim(); if (!q) return;
    try { Object.assign(o, await geocode(q)); e.target.value = o.city; state.widgets.weather.on = true; save(state); renderWidgetList(); widgets.sync(); widgets.remount('weather'); }
    catch (err) { e.target.value = ''; e.target.placeholder = err.message; }
  };
  $('wgFahrenheit').onchange = e => { o.fahrenheit = e.target.checked; save(state); widgets.remount('weather'); };
  $('wg24h').onchange = e => { o.h24 = e.target.checked; save(state); widgets.remount('clock'); };

  // ---------- Look ----------
  const t = state.theme;
  $('lkAccent').oninput = e => { t.accent = e.target.value; applyTheme(state); save(state); };
  $('lkGlass').oninput = e => { t.glass = +e.target.value; applyTheme(state); save(state); };
  $('lkTile').oninput = e => { t.tile = +e.target.value; applyTheme(state); save(state); };
  $('lkSearch').onchange = e => { t.search = e.target.checked; applyTheme(state); save(state); };

  // ---------- Backup ----------
  const toData = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  $('bkExport').onclick = async () => {
    const own = await images.all();
    const pics = await Promise.all(own.map(async i => ({ ...i, blob: await toData(i.blob) })));
    const file = new Blob([JSON.stringify({ app: 'tabula', state, images: pics })], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(file); a.download = `tabulated-tabs-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    $('bkStatus').textContent = `Exported ${state.groups.length} groups and ${pics.length} pictures.`;
  };
  $('bkImport').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      // Also accept the old extension's shortcut list: [{name,url,icon}]
      if (Array.isArray(data)) {
        state.groups.push({ id: uid(), name: 'Imported', collapsed: false, shortcuts: data.filter(x => x?.name && x?.url).map(x => ({ id: uid(), name: String(x.name).slice(0, 32), url: x.url, icon: x.icon?.startsWith?.('data:') ? x.icon : '' })) });
      } else if (data.app === 'tabula') {
        Object.assign(state, { ...DEFAULTS(), ...data.state });
        for (const i of data.images || []) await images.put({ ...i, blob: await (await fetch(i.blob)).blob() });
      } else throw new Error('Not a Tabulated Tabs backup');
      await save(state, true); location.reload();
    } catch (err) { $('bkStatus').textContent = 'Import failed: ' + err.message; }
  };

  function fill() {
    $('wpMode').value = wp.mode; $('srcBundled').checked = wp.sources.bundled; $('srcPhoto').checked = wp.sources.photo; $('srcStill').checked = wp.sources.still;
    $('wpDim').value = wp.dim; $('wpBlur').value = wp.blur;
    $('wgCity').value = o.city || ''; $('wgFahrenheit').checked = o.fahrenheit; $('wg24h').checked = o.h24;
    $('lkAccent').value = t.accent; $('lkGlass').value = t.glass; $('lkTile').value = t.tile; $('lkSearch').checked = t.search;
    renderWidgetList(); renderGrid();
  }

  return { open };
}
