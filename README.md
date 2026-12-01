<div align="center">

<img src="resources/icon.png" width="76" alt="Media Browser Icon" />

# Media Browser for Visual Studio Code

**A fast, lightweight, Explorer-style media studio inside VS Code for browsing images, videos, audio, SVGs, fonts, and 3D assets.**

[![Release](https://img.shields.io/github/v/release/shibasishdas043/vscode-media-browser?color=blue)](https://github.com/shibasishdas043/vscode-media-browser/releases)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![VS Code](https://img.shields.io/badge/VS%20Code-%5E1.75.0-007ACC.svg)](https://code.visualstudio.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

## Why Media Browser?

Opening image folders one tab at a time is slow and clunky. **Media Browser** gives you an instant visual gallery right inside a VS Code editor tab:

- **Virtualized Views & Smooth Scrolling** — Renders only visible rows so large folders with thousands of images stay responsive with minimal memory overhead.
- **Off-Thread WebP Thumbnail Pipeline** — Dedicated Web Workers resize thumbnails to WebP and store them in an LRU disk cache (`globalStorageUri/thumb-cache`), revealing thumbnails sequentially from top-left to bottom-right.
- **Explorer-Style Navigation** — Includes **Back / Forward** folder history (`Alt+Left` / `Alt+Right`), interactive **Breadcrumbs**, an expandable **Quick Navigation** drawer (`.. (Go Up)`, Workspace Roots, Subfolders), and a **pinned Root + horizontally scrollable Subfolder Strip** for 1-click sibling jumping.
- **Fullscreen Lightbox & Inspector** — Smooth `rAF`-driven image zoom (`20%–600%`), pan, rotate, flip, custom video/audio players, SVG source viewer, live font tester, and 1-click copy for paths, Markdown, or HTML.
- **Live Workspace Watcher** — Automatically refreshes when files are added, renamed, or deleted while ignoring `node_modules`, `.git`, build folders, and cache directories.

---

## Quick Start

Open Media Browser using any of these options:

1. **Status Bar:** Click **`Media`** in the bottom-right VS Code status bar for instant 1-click access.
2. **Explorer Context Menu:** Right-click any folder or media file in VS Code Explorer and select **Open in Media Browser**.
3. **Command Palette** (`Ctrl+Shift+P` / `Cmd+Shift+P`):
   - `Media Browser: Open Media Browser in Tab`
   - `Media Browser: Browse Folder...`
   - `Media Browser: Refresh Media`
   - `Media Browser: Clear Thumbnail Cache`

---

## Supported Media Types

| Category | Supported Extensions | Highlights |
| :--- | :--- | :--- |
| **Images** | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.avif`, `.tiff`, `.tif`, `.apng` | Cached WebP thumbnails, dimension badges, cover/contain fit, zoom (`20%–600%`), pan, rotate, flip |
| **Vectors** | `.svg` | Crisp vector preview, checkerboard toggle, built-in SVG source code inspector |
| **Videos** | `.mp4`, `.webm`, `.ogg`, `.mov`, `.mkv`, `.m4v` | Hover preview in grid, custom playback controls, scrubber, speed & volume |
| **Audio** | `.mp3`, `.wav`, `.flac`, `.aac`, `.m4a`, `.oga` | Inline card playback plus Lightbox audio player & scrubber |
| **Fonts** | `.ttf`, `.woff`, `.woff2`, `.otf` | Dynamic `@font-face` specimen preview, custom text tester, size slider, glyph set |
| **3D Models** | `.gltf`, `.glb`, `.obj`, `.stl` | Indexed card badge with 1-click **Open in VS Code** action |

---

## Browsing, Layouts & Sorting

### Explorer-Style View Menu
Switch anytime from the toolbar **View** dropdown:
- **Icon Sizes:** `Extra large icons`, `Large icons`, `Medium icons`, `Small icons`
- **Layouts:** `List` (compact multi-column), `Details` (tabular with type, size, modified date & quick actions), `Tiles`, `Content`

### Search, Filter & Deterministic Sorting
- **Search:** Instant filtering by filename or relative path.
- **Filter Dropdown:** Isolate categories (`Images`, `Videos`, `Audio`, `SVGs`, `Fonts`, `3D Models`) or individual extensions (`.jpg`, `.png`, etc.).
- **Sort Dropdown** (persisted across reloads):
  - `Name (A–Z)` / `Name (Z–A)` — Natural numeric ordering (`img1`, `img2`, `img10`) with path tie-breaking
  - `Size (Largest)` / `Size (Smallest)`
  - `Newest` / `Oldest`
  - `Type` — Grouped by media type and extension, then sorted naturally by name

### Anchored Root & History Navigation
- Opening a folder via **Choose Folder**, **Quick Navigation**, or **Breadcrumbs** anchors it as your active **Root** in the horizontal bar and resets **Backward (`←`)** history so going back stops cleanly at that root.
- Click sibling chips in the horizontally scrollable subfolder strip (mouse wheel scrolling supported) to jump directly between subfolders without losing your anchored root.

---

## Keyboard & Mouse Shortcuts

### Browser View
| Shortcut | Action |
| :--- | :--- |
| `Alt + ←` / Mouse Back (`Button 4`) | Go back to previous folder (stops at active root) |
| `Alt + →` / Mouse Forward (`Button 5`) | Go forward in folder history |

### Inside Lightbox
| Shortcut | Action |
| :--- | :--- |
| `←` / `→` | Previous / Next item in current filtered & sorted list |
| `I` | Toggle Inspector sidebar |
| `Esc` | Close Lightbox |
| `Mouse Wheel` | Smooth zoom (`20%–600%`) |
| `Click + Drag` | Pan zoomed image |

---

## Extension Settings

Configure Media Browser in VS Code Settings (`Ctrl+,`):

```json
{
  "mediaBrowser.defaultView": "grid",
  "mediaBrowser.defaultThumbnailSize": 180,
  "mediaBrowser.includeSubfoldersByDefault": false,
  "mediaBrowser.storageFolderName": "storage"
}
```

| Setting | Default | Description |
| :--- | :--- | :--- |
| `mediaBrowser.defaultView` | `"grid"` | Initial view style (`"grid"` or `"list"`) |
| `mediaBrowser.defaultThumbnailSize` | `180` | Default thumbnail grid width in pixels |
| `mediaBrowser.includeSubfoldersByDefault` | `false` | Scan subfolders recursively by default |
| `mediaBrowser.storageFolderName` | `"storage"` | Storage root folder name used when computing relative paths |

---

## Development & Packaging

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended)
- [Visual Studio Code](https://code.visualstudio.com/) (`^1.75.0`)

### Commands

```bash
# Clone the repository
git clone https://github.com/shibasishdas043/vscode-media-browser.git
cd vscode-media-browser

# Install dependencies
npm install

# Development compile / watch
npm run compile
npm run watch

# Production bundle + TypeScript check
npx tsc --noEmit
npm run build

# Run unit & integration tests (36 tests)
npm test

# Package latest VSIX (automatically prunes older .vsix files)
npm run package
```

To install the generated `.vsix` locally:

```bash
code --install-extension media-browser-<version>.vsix --force
```

---

## Project Structure

```text
├── resources/             # Extension pixel-art icon & SVG assets
├── sample-media/          # Fixture assets used by automated scanner tests
├── scripts/
│   ├── generate-samples.js
│   └── package-vsix.js    # Packages current VSIX and removes stale .vsix builds
├── src/
│   ├── constants/         # Supported media extensions & MIME mappings
│   ├── services/          # File scanner, watcher, operations & LRU thumbnail cache
│   ├── utils/             # Formatting helpers
│   ├── views/             # Webview panel controller & CSP HTML template
│   └── webview/           # React 19 UI (virtualizer, views, lightbox, worker)
└── tests/
    └── test-suite.js      # Node test suite compiled via esbuild
```

---

## License

MIT
