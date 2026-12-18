import { save } from './store.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const hasSystem = () => typeof chrome !== 'undefined' && chrome.system?.cpu && chrome.system?.memory;

export const WIDGETS = {
  clock:   { label: 'Clock',   bare: true },
  date:    { label: 'Date',    bare: true },
  system:  { label: 'CPU and memory meters' },
  weather: { label: 'Weather' },
  notes:   { label: 'Notes' },
};

export const CLOCK_STYLES = { thin: 'Thin', regular: 'Regular', bold: 'Bold', mono: 'Monospace' };

// Date formats. Labels are drawn from today's date in Settings, so each option shows what it looks like.
export const DATE_FORMATS = {
  long:    { weekday: 'long', month: 'long', day: 'numeric' },
  full:    { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
  short:   { weekday: 'short', month: 'short', day: 'numeric' },
  numeric: { year: 'numeric', month: '2-digit', day: '2-digit' },
  iso:     null,                                   // 2026-12-18
  weekday: { weekday: 'long' },
};
export function formatDate(d, key) {
  if (key === 'iso') return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return new Intl.DateTimeFormat(undefined, DATE_FORMATS[key] || DATE_FORMATS.long).format(d);
}

export const SCALE = { min: 0.6, max: 2, step: 0.1 };
const clampScale = v => Math.round(Math.min(SCALE.max, Math.max(SCALE.min, v)) * 10) / 10;

// Each mount returns a cleanup function. Timers pause while the tab is hidden.
const mounts = {
  clock(node, state) {
    const o = state.widgetOpts;
    const t = el('div', 'w-clock style-' + (CLOCK_STYLES[o.clockStyle] ? o.clockStyle : 'thin'));
    node.append(t);
    const pad = n => String(n).padStart(2, '0');
    const tick = () => {
      const d = new Date();
      const h = o.h24 ? pad(d.getHours()) : (d.getHours() % 12 || 12);
      t.replaceChildren(`${h}:${pad(d.getMinutes())}`);
      if (o.seconds) t.append(el('span', 'sec', ':' + pad(d.getSeconds())));
      if (!o.h24 && o.ampm) t.append(el('small', null, d.getHours() >= 12 ? 'PM' : 'AM'));
    };
    return every(tick, 1000);
  },

  date(node, state) {
    const t = el('div', 'w-date');
    node.append(t);
    return every(() => { t.textContent = formatDate(new Date(), state.widgetOpts.dateFormat); }, 30_000);
  },

  system(node) {
    if (!hasSystem()) { node.append(el('div', 'w-label', 'Meters need the extension context')); return () => {}; }
    const meter = label => {
      const m = el('div', 'meter'); const val = el('span', 'val', '--'); const bar = el('div', 'bar'); const fill = el('i');
      bar.append(fill); m.append(el('span', 'w-label', label), val, bar); node.append(m);
      return { m, val, fill };
    };
    const cpu = meter('CPU'), ram = meter('Memory');
    const spark = document.createElement('canvas'); spark.className = 'spark'; spark.width = 360; spark.height = 56; node.append(spark);
    const hist = [];
    let prev;
    const tick = async () => {
      const info = await chrome.system.cpu.getInfo();
      const now = info.processors.map(p => p.usage);
      if (prev) {
        let used = 0, total = 0;
        now.forEach((u, i) => { const d = { t: u.total - prev[i].total, i: u.idle - prev[i].idle }; used += d.t - d.i; total += d.t; });
        const pct = total ? Math.round((used / total) * 100) : 0;
        cpu.val.textContent = pct + '%'; cpu.fill.style.width = pct + '%'; cpu.m.classList.toggle('hot', pct > 85);
        hist.push(pct); if (hist.length > 60) hist.shift(); drawSpark(spark, hist);
      }
      prev = now;
      const mem = await chrome.system.memory.getInfo();
      const used = mem.capacity - mem.availableCapacity, pct = Math.round((used / mem.capacity) * 100);
      ram.val.textContent = `${(used / 2 ** 30).toFixed(1)} / ${(mem.capacity / 2 ** 30).toFixed(0)} GB`;
      ram.fill.style.width = pct + '%'; ram.m.classList.toggle('hot', pct > 90);
    };
    return every(tick, 2000);
  },

  weather(node, state) {
    const o = state.widgetOpts;
    const box = el('div', 'w-weather'); node.append(box);
    if (o.lat == null) { box.append(el('div', 'w-label', 'Set a city in Settings \u203A Widgets')); return () => {}; }
    const show = w => {
      const unit = o.fahrenheit ? '\u00B0F' : '\u00B0C';
      const info = el('div');
      info.append(el('div', null, weatherText(w.weathercode)), el('div', 'w-label', o.city));
      box.replaceChildren(el('div', 'temp', Math.round(w.temperature) + unit), info);
    };
    const key = `wx:${o.lat},${o.lon},${o.fahrenheit}`;
    const load = async () => {
      const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (cached && Date.now() - cached.at < 30 * 60_000) return show(cached.w);
      try {
        const u = new URL('https://api.open-meteo.com/v1/forecast');
        u.search = new URLSearchParams({ latitude: o.lat, longitude: o.lon, current_weather: 'true', temperature_unit: o.fahrenheit ? 'fahrenheit' : 'celsius' });
        const w = (await (await fetch(u, { credentials: 'omit' })).json()).current_weather;
        sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), w }));
        show(w);
      } catch { box.replaceChildren(el('div', 'w-label', 'Weather unavailable')); }
    };
    return every(load, 30 * 60_000);
  },

  notes(node, state) {
    const ta = el('textarea'); ta.placeholder = 'Notes'; ta.value = state.widgetOpts.notes || ''; ta.spellcheck = true;
    ta.oninput = () => { state.widgetOpts.notes = ta.value; save(state); };
    ta.onmousedown = e => e.stopPropagation();    // allow selecting text while in layout mode
    node.append(el('div', 'w-label', 'Notes'), ta);
    return () => {};
  },
};

function every(fn, ms) {
  let id;
  const run = () => { fn(); clearInterval(id); id = setInterval(() => !document.hidden && fn(), ms); };
  const vis = () => { if (!document.hidden) fn(); };
  run(); document.addEventListener('visibilitychange', vis);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
}

function drawSpark(c, data) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim() || '#c9a46a';
  g.beginPath();
  data.forEach((v, i) => { const x = (i / 59) * w, y = h - (v / 100) * (h - 4) - 2; i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.strokeStyle = accent; g.lineWidth = 2; g.stroke();
  g.lineTo((data.length - 1) / 59 * w, h); g.lineTo(0, h); g.closePath();
  g.globalAlpha = .18; g.fillStyle = accent; g.fill(); g.globalAlpha = 1;
}

const WMO = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle',
  61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
const weatherText = c => WMO[c] || 'Weather';

export async function geocode(city) {
  const u = new URL('https://geocoding-api.open-meteo.com/v1/search');
  u.search = new URLSearchParams({ name: city, count: '1' });
  const r = (await (await fetch(u, { credentials: 'omit' })).json()).results?.[0];
  if (!r) throw new Error('City not found');
  return { lat: r.latitude, lon: r.longitude, city: [r.name, r.admin1, r.country_code].filter(Boolean).join(', ') };
}

// ---------- Layer: mount, position, drag ----------
export function initWidgets(state) {
  const layer = document.getElementById('widgets');
  const live = new Map();

  function place(node, cfg) {
    const r = node.getBoundingClientRect();
    node.style.left = Math.round(cfg.x * Math.max(0, innerWidth - r.width)) + 'px';
    node.style.top = Math.round(cfg.y * Math.max(0, innerHeight - r.height)) + 'px';
  }

  // Size: a scale transform from the top-left corner, so positions and drag maths stay in screen pixels.
  function applyScale(node, cfg) { node.style.transform = (cfg.scale ?? 1) === 1 ? '' : `scale(${cfg.scale})`; }

  function mount(type) {
    const cfg = state.widgets[type]; const def = WIDGETS[type];
    const node = el('div', 'widget w-' + type + (def.bare ? ' bare' : ''));
    node.dataset.type = type;
    applyScale(node, cfg);
    layer.append(node);
    const stop = mounts[type](node, state);
    live.set(type, { node, stop });
    requestAnimationFrame(() => place(node, cfg));
    node.onpointerdown = e => {
      if (!document.body.classList.contains('layout') || e.button !== 0) return;
      e.preventDefault(); node.setPointerCapture(e.pointerId);
      const r = node.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      node.onpointermove = m => {
        const x = Math.min(Math.max(0, m.clientX - dx), innerWidth - r.width);
        const y = Math.min(Math.max(0, m.clientY - dy), innerHeight - r.height);
        node.style.left = x + 'px'; node.style.top = y + 'px';
        cfg.x = innerWidth > r.width ? x / (innerWidth - r.width) : 0;
        cfg.y = innerHeight > r.height ? y / (innerHeight - r.height) : 0;
      };
      node.onpointerup = () => { node.onpointermove = node.onpointerup = null; save(state); };
    };
    // In layout mode the mouse wheel resizes a widget.
    node.onwheel = e => {
      if (!document.body.classList.contains('layout')) return;
      e.preventDefault();
      cfg.scale = clampScale((cfg.scale ?? 1) + (e.deltaY < 0 ? SCALE.step : -SCALE.step));
      applyScale(node, cfg); place(node, cfg); save(state);
      onScale?.(type, cfg.scale);
    };
  }

  function unmount(type) { const w = live.get(type); if (!w) return; w.stop(); w.node.remove(); live.delete(type); }

  function sync() {
    for (const type of Object.keys(WIDGETS)) {
      const on = state.widgets[type]?.on;
      if (on && !live.has(type)) mount(type);
      if (!on && live.has(type)) unmount(type);
    }
  }
  function remount(type) { if (live.has(type)) { unmount(type); mount(type); } }
  function rescale(type, v) {
    const cfg = state.widgets[type]; cfg.scale = clampScale(v); save(state);
    const w = live.get(type); if (w) { applyScale(w.node, cfg); place(w.node, cfg); }
  }
  let onScale;   // Settings listens so its sliders follow wheel changes

  addEventListener('resize', () => live.forEach((w, type) => place(w.node, state.widgets[type])));
  sync();
  return { sync, remount, rescale, onScale: fn => { onScale = fn; } };
}
