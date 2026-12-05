# Chess Local - 2D & 3D Pass & Play (Rust WASM + Three.js)

A pure, zero-AI, offline-first **Local 2-Player Pass & Play 2D & 3D Chess** web application powered by a zero-dependency **Rust** rules engine compiled to **WebAssembly** (`wasm32-unknown-unknown`) with a crisp **2D SVG board** and **Three.js 3D board**.

## Features

- **Pure Zero-AI Rust Rules Referee (`src/`)**
  - Complete legal move generation (castling, en passant, promotions, pin & check detection) verified against `perft` suites.
  - Full draw and end-game rules (checkmate, stalemate, 50-move rule, threefold repetition with Zobrist hashing, insufficient material).
  - Full FEN & PGN parsing and export without any AI or evaluation overhead.
- **Instant 2D & 3D Dual Board Modes (`js/board2d.js`, `js/board3d.js`)**
  - **2D Classic Board:** High-contrast Staunton SVG vector pieces, square/corner coordinates, legal dots & capture rings, click or drag-and-drop moves, and right-click arrows/highlights.
  - **3D Perspective Board:** Procedural LatheGeometry Staunton pieces + 5 board themes & 4 piece materials with `RoomEnvironment` PBR lighting, parabolic arcs, particle bursts, and victory FX.
  - **3D Camera Rotation Lock (`Cam: Locked`):** Freeze camera orbit and zoom with one click so board pieces can be dragged and tapped without accidental camera spin.
  - Switch between `2D` and `3D` anytime mid-game while preserving position, move highlights, check indicators, and theme settings.
- **Timer & Stopwatch Modes**
  - **Stopwatch (No Limit):** Keeps active count-up clocks running per turn (`0:00`, `0:01`, ...) without ever flagging or stopping the match.
  - **Timed Modes:** Bullet (`1+0`, `2+1`), Blitz (`3+2`, `5+0`), and Rapid (`10+0`, `15+10`) countdowns with increment and Pause/Resume support.
- **Responsive Across Desktop, Tablet, & Mobile**
  - Adapts cleanly to wide desktops, tablets, narrow phones (`360px+`), and short landscape phone screens with `touch-action: none` piece controls.
- **Offline-First PWA (`sw.js`, `manifest.webmanifest`)**
  - Self-contained Three.js v0.170.0 modules in `vendor/three/` and inline SVG 2D pieces (zero external CDN requests).
  - Service Worker caches all HTML, CSS, JS, Three.js, and `pkg/chess_engine.wasm` so the entire game runs **100% offline** after the first visit.

## Project Structure

```text
.
|-- assets/icon.svg           # App icon / favicon
|-- css/style.css             # Responsive desktop & mobile UI styles
|-- js/
|   |-- app.js                # 2-player controller, 2D/3D switcher, timers, SW registration
|   |-- board2d.js            # Crisp 2D SVG board, drag-drop, arrows, FX
|   |-- board3d.js            # Three.js board, raycasting, camera lock, animations
|   |-- pieces3d.js           # Procedural 3D Staunton geometry & PBR materials
|   |-- sound.js              # Web Audio API move/capture/check/victory synthesizer
|   `-- wasm-bridge.js        # Direct JS <-> WASM memory bridge
|-- pkg/chess_engine.wasm     # Prebuilt release WebAssembly binary
|-- src/                      # Pure Rust chess rules & SAN/FEN/PGN crate
|-- vendor/three/             # Bundled Three.js v0.170.0 ES modules
|-- index.html                # Main entry point
|-- manifest.webmanifest      # PWA manifest
|-- sw.js                     # Offline-first Service Worker (v4)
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


---

*Crafted by **nadhif.rhmh***
