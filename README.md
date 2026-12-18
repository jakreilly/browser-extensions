# browser-extensions

Standalone browser extensions. Each one lives in its own folder, has no build step and no dependencies, and loads straight into Chrome as an unpacked extension.

| Extension | What it does |
|---|---|
| [Tabulated Tabs](tabulated-tabs/) | A new tab page with grouped shortcuts, your own wallpapers and video stills, and Rainmeter-style widgets (clock, CPU and memory meters, weather, notes). |

## Rules for every extension here

- **No tracking.** No analytics, no install or uninstall pages, no remote code, no remote fonts. Network calls are listed in the extension's README.
- **Least permissions.** Ask only for what a feature uses, and say why in the README.
- **No third-party code or art.** Nothing copied from other extensions. Bundled art is original and made by a script in the extension's `tools/`. Pictures you add stay on your machine and are git-ignored.
- **Plain web platform.** Manifest V3, ES modules, no framework, no bundler. Every file in `ext/` is what Chrome runs.

## Layout

```
<extension>/
  README.md    install, use, permissions, network calls
  DESIGN.md    requirements, data model, trade-offs
  docs/        screenshots
  tools/       scripts that make bundled art
  ext/         the unpacked extension (manifest.json at its root)
```

## Install any of them

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the extension's `ext` folder.

## License

[MIT](LICENSE)
