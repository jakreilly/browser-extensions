# Tabulated Tabs: system design

Started as a replacement for a third-party wallpaper new tab that kept the shortcuts people liked but added vendor links, a news ticker, install and uninstall tracking pages, and remote favicon lookups. Tabulated Tabs keeps the useful parts and drops the rest.

## 1. Requirements

Functional
- Keep: search box (Chrome default engine), shortcut tiles with custom icons, wallpaper rotation, clock.
- Leave out: vendor links, news tickers, install/uninstall tracking pages, remote fonts, remote favicon lookups.
- Add:
  - Shortcut **groups** (categories): create, rename, collapse, reorder, drag tiles between groups.
  - **Photo library**: images in `ext/wallpapers/` plus your own uploads (none ship with the extension); rotate / shuffle / fixed; dim and blur.
  - **Stills**: open a local video, scrub to a frame, save it as a wallpaper.
  - **Widgets** (Rainmeter-style): clock, date, CPU meter, RAM meter, weather, notes. Toggle each, drag anywhere, positions saved.
  - Appearance: accent colour, glass strength, tile size.
  - Backup: export / import everything as JSON (images included).

Non-functional
- New tab paints in under 100 ms with the cached wallpaper; no network on the critical path.
- Works offline. The only network call is weather (Open-Meteo, no key, no cookies) and only when that widget is on.
- No telemetry, no remote code, no remote fonts.
- One user, one machine. Scale is not a concern; storage is (images).

Constraints
- Chrome MV3: no inline scripts, no `eval`, CSP `script-src 'self'`.
- Chrome always shows its own "page controlled by <extension>" footer link on a custom new tab. The extension cannot remove it; it will show this extension's name instead.

## 2. High-level design

```
 newtab.html ──> app.js (boot)
                  ├─ store.js      settings + shortcuts  -> chrome.storage.local
                  │                image blobs           -> IndexedDB "tabula" / images
                  ├─ wallpaper.js  pick next image, paint, cache last objectURL key
                  ├─ shortcuts.js  groups + tiles + drag/drop + editor dialog
                  ├─ widgets.js    widget registry, drag layer, timers
                  │     ├─ clock/date   (1 s tick)
                  │     ├─ cpu/ram      chrome.system.cpu / .memory (2 s tick, only while visible)
                  │     ├─ weather      Open-Meteo, cached 30 min in storage
                  │     └─ notes        textarea, debounced save
                  └─ settings.js   drawer: Wallpapers | Stills | Widgets | Appearance | Backup
 bg.js            none (no service worker needed)
```

Data flow on new tab: read settings (one `storage.local.get`) -> paint wallpaper -> render groups -> mount enabled widgets. Everything after first paint is lazy.

## 3. Data model (chrome.storage.local key `tabula.v1`)

```
{
  version: 1,
  groups:   [{ id, name, collapsed, shortcuts: [{ id, name, url, icon? }] }],
  wallpaper:{ mode: "rotate"|"shuffle"|"fixed", fixed?: imageId, last?: imageId,
              dim: 0..0.8, blur: 0..20, sources: { bundled: bool, photos: bool, stills: bool } },
  widgets:  { [type]: { on: bool, x: 0..1, y: 0..1, opts: {} } },
  theme:    { accent: "#c9a46a", glass: 0..1, tile: 56..96 }
}
IndexedDB tabula / images: { id, kind: "photo"|"still", name, blob, w, h, added }
```

Icons for uploaded shortcuts are stored as data URLs inside the shortcut (capped at 256 KB after downscale to 128 px). Wallpaper blobs live in IndexedDB because storage.local values are JSON.

## 4. Key decisions and trade-offs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Patch an existing extension vs rebuild | Rebuild | Edit its files in place | Chrome marks edited store extensions "corrupted" and store updates overwrite edits. The rebuild is about 1 k lines. |
| Framework | Vanilla JS modules | React / jQuery | Zero build step, fastest new-tab paint, nothing to update. |
| Favicons | Chrome `favicon` permission (`/_favicon/`) | google.com/s2/favicons | Local, no request leaks your shortcut list. |
| CPU/RAM | `chrome.system.cpu/memory` | Native helper app | Built into Chrome, no install. Limits: no GPU, temps, disk or network meters. A native-messaging host could add those later. |
| Weather | Open-Meteo | OpenWeather | No key, no account. |
| Stills | `<video>` + canvas frame grab, local file only | Server-side ffmpeg | Fully offline; supports anything Chrome can decode (MP4/H.264, WebM, VP9, AV1). MKV/HEVC may not decode. |

## 5. What to revisit
- Native-messaging host for real Rainmeter-level meters (GPU, temps, disk, network, now-playing).
- Sync across PCs: storage.sync is 100 KB, so only groups and settings would sync, not images.
- Animated wallpapers (short looping video) once stills are proven.
