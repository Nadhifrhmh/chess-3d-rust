# 3D Chess Local - Rust WASM + Three.js

A pure, zero-AI, offline-first **Local 2-Player Pass & Play 3D Chess** web application powered by a zero-dependency **Rust** rules engine compiled to **WebAssembly** (`wasm32-unknown-unknown`) and rendered with **Three.js** PBR materials.

## Features

- **Pure Zero-AI Rust Rules Referee (`src/`)**
  - Complete legal move generation (castling, en passant, promotions, pin & check detection) verified against `perft` suites.
  - Full draw and end-game rules (checkmate, stalemate, 50-move rule, threefold repetition with Zobrist hashing, insufficient material).
  - Full FEN & PGN parsing and export without any AI or evaluation overhead.
- **Smooth Animated 3D Board & Staunton Pieces (`js/board3d.js`, `js/pieces3d.js`)**
  - Procedural LatheGeometry Staunton pieces + 5 board themes & 4 piece materials with `RoomEnvironment` PBR lighting.
  - Smooth parabolic arc moves, drag-and-drop tilt with dynamic shadow, click-to-move hover lift, capture particle bursts & shockwaves, promotion aura, check pulse ring, and celebratory victory FX.
  - Smooth spherical camera presets (`Classic`, `Top`, `Low`), flip board (`X`), optional **Auto-Flip Turn**, right-click square highlights & 3D arrows.
  - Built-in Web Audio API sound effects (`js/sound.js`).
- **2-Player Pass & Play Controls**
  - Editable White & Black player names, **Swap Sides**, **Undo Move**, **Offer Draw** / **Accept / Decline**, **Resign**, optional Blitz/Rapid clocks with **Pause / Resume**, and Move History scrubbing.
- **Offline-First PWA (`sw.js`, `manifest.webmanifest`)**
  - Self-contained Three.js v0.170.0 modules in `vendor/three/` (zero external CDN requests).
  - Cache-first Service Worker precaches HTML, CSS, JS, Three.js, and `pkg/chess_engine.wasm` so the entire game runs **100% offline** after the first visit.

## Project Structure

```text
.
|-- assets/icon.svg           # App icon / favicon
|-- css/style.css             # Responsive dark UI styles
|-- js/
|   |-- app.js                # 2-player game controller, clocks, UI state, SW registration
|   |-- board3d.js            # Three.js board, raycasting, animations, FX, arrows
|   |-- pieces3d.js           # Procedural 3D Staunton geometry & PBR materials
|   |-- sound.js              # Web Audio API move/capture/check/victory synthesizer
|   `-- wasm-bridge.js        # Direct JS <-> WASM memory bridge
|-- pkg/chess_engine.wasm     # Prebuilt release WebAssembly binary
|-- src/                      # Pure Rust chess rules & SAN/FEN/PGN crate
|-- vendor/three/             # Bundled Three.js v0.170.0 ES modules
|-- index.html                # Main entry point
|-- manifest.webmanifest      # PWA manifest
|-- sw.js                     # Offline-first Service Worker
|-- vercel.json               # Static headers (.wasm MIME + SW cache policy)
`-- Cargo.toml
```

## Local Development

Run Rust engine tests and rebuild the WASM binary:

```bash
cargo test --release
cargo build --target wasm32-unknown-unknown --release
cp target/wasm32-unknown-unknown/release/chess_engine.wasm pkg/chess_engine.wasm
```

Serve locally over any static HTTP server (required for ES modules and Service Workers):

```bash
python -m http.server 8080
```

Then open `http://localhost:8080/`.

## Deploying to Vercel

This repository is ready to deploy as a static site on Vercel with zero build-step dependencies (`pkg/chess_engine.wasm` is prebuilt and `vercel.json` configures `application/wasm` headers):

1. Import this repository in Vercel.
2. Keep **Framework Preset** as `Other`, **Build Command** empty, and **Output Directory** empty (root `.`).
3. Deploy.

## License

[MIT](LICENSE)
