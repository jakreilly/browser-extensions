import { save, uid } from './store.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function normalizeUrl(value) {
  const t = value.trim();
  const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t);
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname || u.username || u.password) throw new Error('Enter a valid http or https address.');
  return u.href;
}

function faviconFor(url) {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    const u = new URL(chrome.runtime.getURL('/_favicon/'));
    u.searchParams.set('pageUrl', url); u.searchParams.set('size', '64');
    return u.href;
  }
  return '';
}

async function iconFromFile(file) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 4 * 1024 * 1024) throw new Error('Use a PNG, JPG, WebP or GIF up to 4 MB.');
  if (file.type === 'image/gif' && file.size < 512 * 1024) {      // keep small GIFs animated
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  const bmp = await createImageBitmap(file);
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const k = Math.max(s / bmp.width, s / bmp.height);
  const w = bmp.width * k, h = bmp.height * k;
  c.getContext('2d').drawImage(bmp, (s - w) / 2, (s - h) / 2, w, h);
  return c.toDataURL('image/webp', 0.9);
}

export function initShortcuts(state) {
  const root = $('groups');
  const dlg = $('scDialog');
  let editing = null;        // { groupId, id } or null for new
  let pendingIcon;           // undefined = unchanged, '' = reset, string = new
  let drag = null;           // { groupId, id }

  const groupOf = id => state.groups.find(g => g.id === id);
  const commit = () => { save(state); render(); };

  function tileIcon(sc) {
    const box = el('span', 'tile-icon');
    const letter = el('span', null, sc.name.slice(0, 1).toUpperCase());
    const src = sc.icon || faviconFor(sc.url);
    if (src) {
      const img = el('img'); img.alt = ''; img.src = src;
      if (sc.icon?.startsWith('data:')) img.className = 'full';
      img.onload = () => letter.remove();
      img.onerror = () => img.remove();
      box.append(letter, img);
    } else box.append(letter);
    return box;
  }

  function renderGroup(g) {
    const sec = el('section', 'group' + (g.collapsed ? ' collapsed' : ''));
    sec.dataset.id = g.id;

    const head = el('div', 'group-head');
    const chev = el('button', 'icon-btn sm chev', '\u25BE'); chev.type = 'button';
    chev.title = g.collapsed ? 'Expand' : 'Collapse'; chev.setAttribute('aria-expanded', String(!g.collapsed));
    chev.onclick = () => { g.collapsed = !g.collapsed; commit(); };
    const name = el('span', 'group-name', g.name); name.tabIndex = 0; name.title = 'Double-click to rename';
    const startRename = () => {
      name.contentEditable = 'true'; name.focus();
      document.getSelection().selectAllChildren(name);
    };
    name.ondblclick = startRename;
    name.onkeydown = e => {
      if (name.isContentEditable && e.key === 'Enter') { e.preventDefault(); name.blur(); }
      else if (!name.isContentEditable && e.key === 'F2') startRename();
    };
    name.onblur = () => {
      if (!name.isContentEditable) return;
      name.contentEditable = 'false';
      const v = name.textContent.trim().slice(0, 40);
      if (v && v !== g.name) { g.name = v; commit(); } else name.textContent = g.name;
    };
    const tools = el('span', 'group-tools');
    const mk = (label, title, fn) => { const b = el('button', 'icon-btn sm', label); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.onclick = fn; return b; };
    const i = state.groups.indexOf(g);
    tools.append(
      mk('\u2190', 'Move group left', () => { if (i > 0) { state.groups.splice(i - 1, 0, ...state.groups.splice(i, 1)); commit(); } }),
      mk('\u2192', 'Move group right', () => { if (i < state.groups.length - 1) { state.groups.splice(i + 1, 0, ...state.groups.splice(i, 1)); commit(); } }),
      mk('\u2715', 'Delete group', () => {
        if (state.groups.length === 1) return alert('Keep at least one group.');
        if (g.shortcuts.length && !confirm(`Delete "${g.name}"? Its ${g.shortcuts.length} shortcut(s) move to the first other group.`)) return;
        state.groups.splice(i, 1);
        state.groups[0].shortcuts.push(...g.shortcuts);
        commit();
      }),
    );
    head.append(chev, name, tools);

    const tiles = el('div', 'tiles');
    for (const sc of g.shortcuts) {
      const a = el('a', 'tile'); a.href = sc.url; a.title = sc.name; a.draggable = true; a.dataset.id = sc.id;
      a.append(tileIcon(sc), el('span', 'tile-label', sc.name));
      const edit = el('button', 'tile-edit', '\u270E'); edit.type = 'button'; edit.title = 'Edit ' + sc.name; edit.setAttribute('aria-label', edit.title);
      edit.onclick = e => { e.preventDefault(); e.stopPropagation(); open(g.id, sc.id); };
      a.append(edit);
      a.ondragstart = e => { drag = { groupId: g.id, id: sc.id }; a.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/uri-list', sc.url); };
      a.ondragend = () => { a.classList.remove('dragging'); drag = null; root.querySelectorAll('.drop').forEach(n => n.classList.remove('drop')); };
      tiles.append(a);
    }
    const add = el('button', 'tile add'); add.type = 'button'; add.title = 'Add shortcut to ' + g.name;
    const plus = el('span', 'tile-icon', '+');
    add.append(plus, el('span', 'tile-label', 'Add'));
    add.onclick = () => open(g.id, null);
    tiles.append(add);

    // Drop: onto a tile = insert before it; onto empty group space = append.
    sec.ondragover = e => { if (!drag) return; e.preventDefault(); sec.classList.add('drop'); };
    sec.ondragleave = e => { if (!sec.contains(e.relatedTarget)) sec.classList.remove('drop'); };
    sec.ondrop = e => {
      if (!drag) return; e.preventDefault();
      const from = groupOf(drag.groupId); const idx = from.shortcuts.findIndex(s => s.id === drag.id);
      const [item] = from.shortcuts.splice(idx, 1);
      const target = e.target.closest('.tile[data-id]');
      const at = target ? g.shortcuts.findIndex(s => s.id === target.dataset.id) : -1;
      at >= 0 ? g.shortcuts.splice(at, 0, item) : g.shortcuts.push(item);
      commit();
    };

    sec.append(head, tiles);
    return sec;
  }

  function render() {
    root.replaceChildren(...state.groups.map(renderGroup));
    const addG = el('button', 'btn ghost', '+ Group'); addG.id = 'addGroup'; addG.type = 'button';
    addG.onclick = () => {
      state.groups.push({ id: uid(), name: 'New group', collapsed: false, shortcuts: [] });
      commit();
      root.querySelector('.group:last-of-type .group-name')?.dispatchEvent(new MouseEvent('dblclick'));
    };
    root.append(addG);
  }

  // ---------- Editor ----------
  function preview() {
    const icon = pendingIcon !== undefined ? pendingIcon : editing?.icon;
    const name = $('scName').value || '+';
    let url = ''; try { url = normalizeUrl($('scUrl').value); } catch {}
    const t = tileIcon({ name, url: url || 'https://example.invalid/', icon: url || icon ? icon || '' : '' });
    if (!url && !icon) t.querySelector('img')?.remove();
    $('scPreview').replaceChildren(...t.childNodes);
    $('scIconReset').hidden = !icon;
  }

  function open(groupId, id) {
    const g = groupOf(groupId); const sc = id ? g.shortcuts.find(s => s.id === id) : null;
    editing = sc ? { groupId, id, icon: sc.icon } : { groupId, id: null, icon: '' };
    pendingIcon = undefined;
    $('scForm').reset(); $('scError').textContent = '';
    $('scTitle').textContent = sc ? 'Edit shortcut' : 'Add shortcut';
    $('scName').value = sc?.name || ''; $('scUrl').value = sc?.url || '';
    $('scGroup').replaceChildren(...state.groups.map(x => { const o = el('option', null, x.name); o.value = x.id; o.selected = x.id === groupId; return o; }));
    $('scDelete').hidden = !sc;
    preview();
    dlg.showModal(); $('scName').focus();
  }

  $('scName').oninput = preview;
  $('scUrl').onchange = preview;
  $('scIcon').onchange = async () => {
    const f = $('scIcon').files[0]; if (!f) return;
    try { pendingIcon = await iconFromFile(f); preview(); } catch (e) { $('scError').textContent = e.message; }
  };
  $('scIconReset').onclick = () => { pendingIcon = ''; $('scIcon').value = ''; preview(); };
  $('scDelete').onclick = () => {
    const g = groupOf(editing.groupId); g.shortcuts = g.shortcuts.filter(s => s.id !== editing.id);
    dlg.close(); commit();
  };
  dlg.querySelectorAll('[data-close]').forEach(b => b.onclick = () => dlg.close());
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  $('scForm').onsubmit = e => {
    e.preventDefault();
    try {
      const name = $('scName').value.trim(); if (!name) throw new Error('Enter a name.');
      const url = normalizeUrl($('scUrl').value);
      const icon = pendingIcon !== undefined ? pendingIcon : editing.icon;
      const item = { id: editing.id || uid(), name: name.slice(0, 32), url, icon: icon || '' };
      const from = groupOf(editing.groupId), to = groupOf($('scGroup').value) || from;
      const idx = from.shortcuts.findIndex(s => s.id === item.id);
      if (idx >= 0 && from === to) from.shortcuts[idx] = item;
      else { if (idx >= 0) from.shortcuts.splice(idx, 1); to.shortcuts.push(item); }
      dlg.close(); commit();
    } catch (err) { $('scError').textContent = err.message; }
  };

  render();
  return { render };
}
