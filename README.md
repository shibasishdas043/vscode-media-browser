# Media Browser for Visual Studio Code

<div align="center">

**A blazing-fast, beautiful, and future-scalable media browser for images, videos, audio, SVGs, fonts, and 3D assets inside VS Code.**

[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)](https://www.typescriptlang.org/)
[![VS Code](https://img.shields.io/badge/VS%20Code-v1.85+-007ACC.svg)](https://code.visualstudio.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

</div>

---

## 🌟 Overview

Browsing media assets inside code repositories has always been clumsy—opening images in separate tabs one by one, with no audio or video preview, and no easy way to copy markdown or HTML tags.

**Media Browser** transforms your VS Code into an asset studio:
- ⚡ **Ultra-Fast & Lightweight**: Self-contained ~300KB bundle, zero lag, lazy thumbnail loading, instant fuzzy search.
- 🎨 **Sleek Native VS Code Design**: Glassmorphic UI with dynamic theme colors, fluid animations, custom scrollbars, and high-contrast support.
- 🗂️ **Universal Media Support**: Images, Videos, Audio, SVGs, Webfonts, and 3D models.
- 🔍 **Interactive Lightbox & Inspector**: Deep zoom, pan, rotate, flip, time scrubber, audio waveform visualizer, and live font specimen sandbox.
- 📋 **1-Click Snippet Exporters**: Copy as Markdown `![]()`, HTML `<img />`, CSS `background-image`, or relative/absolute path.
- 🔄 **Real-Time Disk Watcher**: Automatically detects newly added, edited, or deleted media files without needing manual refresh.

---

## 🚀 Quick Start & How to Open

### Method 1: Right-Click in Explorer
Right-click on any folder in the VS Code File Explorer and select **"Open in Media Browser"**.

### Method 2: Activity Bar
Click on the **Media Browser** icon in the VS Code Activity Bar (left sidebar) to browse your workspace folders and quick-open any asset folder.

### Method 3: Command Palette
Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on macOS) and type:
- `Media Browser: Open Workspace Media`
- `Media Browser: Browse Folder...`

### Method 4: Status Bar
Click the **`Media`** button on the bottom-right status bar for instant 1-click access.

---

## 🎬 Supported Media Types

| Category | Extensions | Features |
| :--- | :--- | :--- |
| **Images** | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`, `.bmp`, `.ico`, `.tiff`, `.apng` | Lazy loading, dimension badges, zoom (up to 500%), pan, rotate, flip, transparency checkerboard |
| **Vectors (SVG)** | `.svg` | Vector rendering, transparency switcher, and **SVG Source Code Inspector** with 1-click XML copy |
| **Videos** | `.mp4`, `.webm`, `.ogg`, `.mov`, `.mkv`, `.m4v` | Hover-to-preview mini video, custom player with scrubber, speed controls (0.5x–2x), volume, loop |
| **Audio** | `.mp3`, `.wav`, `.flac`, `.aac`, `.m4a`, `.oga` | Interactive soundwave visualizer, scrubber, volume control, inline play/pause |
| **Fonts** | `.ttf`, `.woff`, `.woff2`, `.otf` | Live `@font-face` specimen, interactive editable typography tester, character glyph sets |
| **3D & Models** | `.gltf`, `.glb`, `.obj`, `.stl` | 3D asset indicator with 1-click external editor launch |

---

## 💡 Key Features

### 1. Modern Grid & Detailed List Views
- **Card Grid View**: Responsive CSS grid with adjustable thumbnail sizes from 130px to 320px.
- **List View**: Detailed table with dimensions, format, file size, last modified timestamp, and quick action buttons.
- **Image Fit Toggle**: Switch between *Cover* (cropped) and *Contain* (letterboxed).
- **Transparency Checkerboard**: Toggle transparency pattern for PNGs and SVGs.

### 2. Instant Search & Filtering
- **Fuzzy Search**: Real-time filtering by file name and subpath.
- **Media Type Pills**: 1-click category filtering with asset counters (`All`, `Images`, `Videos`, `Audio`, `SVGs`, `Fonts`, `3D`).
- **Dynamic Extension Chips**: Shows distinct extensions found in the folder (`.png`, `.svg`, `.mp4`) for precise isolation.
- **Sorting Options**: Name (A-Z / Z-A), File Size (Largest / Smallest), Date Modified (Newest / Oldest), Media Type.

### 3. Fullscreen Lightbox & Inspector
Click any media card to open the fullscreen Lightbox modal:
- **Smooth Navigation**: Previous / Next buttons, plus `←` and `→` keyboard arrow keys.
- **Inspector Sidebar**:
  - File Name, Relative Path, Full Path
  - Image Dimensions (Width × Height), Aspect Ratio, Megapixels
  - File Size and MIME Type
  - Last Modified Date & Time
- **Export Snippets**:
  - `Copy Relative Path`
  - `Copy Markdown ![]()`
  - `Copy HTML <img />`
  - `Copy Full Path`
- **File Management**: Open in VS Code Editor, Reveal in File Explorer / OS, Move to Trash.

### 4. Interactive Font Typography Sandbox
Inspect web fonts (`.woff2`, `.ttf`, etc.) dynamically:
- Type in custom phrases to preview your typography in real-time.
- Adjust font size slider from 14px to 96px.
- View complete character sets: Uppercase, Lowercase, Numerals, Symbols.

---

## ⌨️ Keyboard Shortcuts (Inside Lightbox)

| Key | Action |
| :--- | :--- |
| `←` (Left Arrow) | Navigate to previous media file |
| `→` (Right Arrow) | Navigate to next media file |
| `Esc` | Close Lightbox |
| `+` / `Scroll Up` | Zoom in on images |
| `-` / `Scroll Down` | Zoom out on images |
| `Space` | Play / Pause video or audio |

---

## ⚙️ Extension Settings

Configure Media Browser behavior in VS Code Settings (`Ctrl+,`):

```json
{
  // Default view layout ("grid" or "list")
  "mediaBrowser.defaultView": "grid",

  // Default thumbnail size in pixels (130 to 320)
  "mediaBrowser.defaultThumbnailSize": 180,

  // Whether to recursively search subfolders by default
  "mediaBrowser.includeSubfoldersByDefault": false
}
```

---

## 📦 Architecture & Performance

- **Fast Scan Pipeline**: Optimized asynchronous filesystem traversal with exclusions for `node_modules`, `.git`, `.next`, `dist`, and build caches.
- **Webview Virtualization Ready**: Self-contained React 19 frontend compiled with `esbuild`, yielding a sub-300KB runtime footprint.
- **Decoupled Messaging**: Bi-directional asynchronous IPC ensures the VS Code UI thread never blocks during deep directory scans.

---

## 📄 License

MIT License. Designed with care for developers who love fast and beautiful tools.
