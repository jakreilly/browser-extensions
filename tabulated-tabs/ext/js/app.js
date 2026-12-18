import { load } from './store.js';
import { next as nextWallpaper, applyLook } from './wallpaper.js';
import { initShortcuts } from './shortcuts.js';
import { initWidgets } from './widgets.js';
import { initSettings, applyTheme, searchUrl } from './settings.js';

const state = await load();
applyTheme(state);
applyLook(state);
nextWallpaper(state);

const shortcuts = initShortcuts(state);
const widgets = initWidgets(state);
const settings = initSettings(state, { shortcuts, widgets });

// Search with the engine picked in Settings > Look, or Chrome's default engine
// (Google when previewed outside the extension).
document.getElementById('search').onsubmit = e => {
  e.preventDefault();
  const text = document.getElementById('q').value.trim();
  if (!text) return;
  const url = searchUrl(state.theme, text);
  if (url) location.href = url;
  else if (typeof chrome !== 'undefined' && chrome.search?.query) chrome.search.query({ text, disposition: 'CURRENT_TAB' });
  else location.href = 'https://www.google.com/search?q=' + encodeURIComponent(text);
};

const layoutBtn = document.getElementById('layoutBtn');
const toggleLayout = () => {
  const on = document.body.classList.toggle('layout');
  layoutBtn.setAttribute('aria-pressed', String(on));
};
layoutBtn.onclick = toggleLayout;

// Right-click empty space: settings. Keys: S settings, L layout, W next wallpaper (only when not typing).
document.addEventListener('contextmenu', e => {
  if (e.target === document.body || ['stage', 'wall'].includes(e.target.id) || e.target.id === 'widgets') { e.preventDefault(); settings.open(); }
});
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input, textarea, select, [contenteditable="true"], dialog')) return;
  if (e.key === 's') settings.open();
  else if (e.key === 'l') toggleLayout();
  else if (e.key === 'w') nextWallpaper(state);
  else if (e.key === '/') { e.preventDefault(); document.getElementById('q').focus(); }
});
