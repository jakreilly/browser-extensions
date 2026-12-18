# Tabulated Tabs

A new tab page for Chrome that keeps your shortcuts, sorts them into groups, and puts your own pictures and live widgets behind them.

![Tabulated Tabs with weather, CPU and memory, notes, and clock widgets over the default wallpaper](docs/screenshot.jpg)

- **Grouped shortcuts.** Make groups, rename them (double-click the name), collapse them, reorder them, and drag tiles between them. Custom icons are optional; otherwise Chrome's own cached site icon is used.
- **Your wallpapers.** Upload photos, or drop images into `ext/wallpapers/`. Rotate, shuffle or keep one, with dim and blur.
- **Video stills.** Open a video from your computer, step frame by frame, and save the frame as a wallpaper. Nothing is uploaded.
- **Widgets.** Clock, date, CPU and memory meters with a short history graph, weather, and notes. Drag them anywhere and size each one from 60% to 200%; positions and sizes are saved.
- **Clock and date.** Four clock styles (thin, regular, bold, monospace), 12 or 24 hours, seconds, AM/PM, and six date formats.
- **Look.** Dark, light, or match Windows; four local fonts; accent colour, glass strength, tile size, search bar on or off.
- **Search engine.** Chrome's default, Google, DuckDuckGo, Bing, Brave Search, or any https search address with `%s` for the words.
- **Backup.** Export and import everything, pictures included, as one JSON file.

It ships with one picture: an original dark abstract wallpaper, drawn by code in [tools/make-wallpaper.mjs](tools/make-wallpaper.mjs) (run it with another seed for a variation). Turn off **Bundled** in Settings > Wallpapers to use only your own pictures.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick `tabulated-tabs/ext`.
3. Open a new tab. If Chrome asks which new tab page to keep, keep **Tabulated Tabs**.

## Use

| Action | How |
|---|---|
| Settings | Gear (top right), `S`, or right-click empty space |
| Move widgets | Arrows button or `L`, then drag; `L` again to lock |
| Resize a widget | Settings > Widgets slider, or the mouse wheel over it while moving widgets |
| Next wallpaper | `W` |
| Focus search | `/` |
| Rename a group | Double-click its name (or focus it and press F2) |
| Move a shortcut | Drag it onto another tile or group |
| Edit or delete a shortcut | Hover, then the pencil |
| Add wallpapers | Settings > Wallpapers > Add photos, or drop images in `ext/wallpapers/` |
| Make a still | Settings > Stills > Open video, pause on a frame, Save still |
| Weather | Settings > Widgets > type a city |
| Clock style, date format | Settings > Widgets |
| Theme, font, search engine | Settings > Look |

## Permissions

| Permission | Used for |
|---|---|
| `storage`, `unlimitedStorage` | Your groups, settings and pictures, kept on this computer |
| `search` | Sending the search box to your default search engine |
| `favicon` | Site icons from Chrome's own cache, so your shortcut list is never sent anywhere |
| `system.cpu`, `system.memory` | The CPU and memory meters |

## Network calls

Only the weather widget goes online, and only when it is turned on: [Open-Meteo](https://open-meteo.com/) for the forecast and city lookup. No key, no account, no cookies. Searches go to the engine you pick, the same as typing in the address bar. Nothing else leaves your computer.

## Limits

- Chrome always shows its own "Customize Chrome" button and a footer naming the extension on a custom new tab. No extension can remove them.
- The meters cover CPU and memory only. GPU, temperatures, disk and network would need a small native helper app (see [DESIGN.md](DESIGN.md)).
- Stills work for any video Chrome can play (MP4/H.264, WebM, VP9, AV1). Some MKV or HEVC files may not decode.
