# 3D Chess - Rust WASM + Three.js

A responsive, offline-capable 3D Chess web application powered by a zero-dependency **Rust** chess engine compiled to **WebAssembly** (`wasm32-unknown-unknown`) and rendered with **Three.js** PBR materials.

## Features

- **Zero-Dependency Rust Engine (`src/`)**
  - Complete legal move generation (castling, en passant, promotions, pin & check detection) verified against `perft` suites.
  - Negamax + Alpha-Beta pruning, Iterative Deepening, Null Move Pruning, Late Move Reductions (LMR), Quiescence Search, Transposition Table with Zobrist hashing, MVV-LVA, Killer & History heuristics.
  - Tapered PeSTO-style piece-square evaluation, mobility, king safety, and passed-pawn bonuses.
  - Full draw detection (stalemate, 50-move rule, threefold repetition, insufficient material).
  - Non-blocking AI computation in a dedicated Web Worker (`js/ai-worker.js`).
- **3D PBR Board & Staunton Pieces (`js/board3d.js`, `js/pieces3d.js`)**
  - Procedural LatheGeometry Staunton pieces + procedural wood/marble/slate textures with `RoomEnvironment` IBL lighting.
  - Smooth piece animations, OrbitControls camera presets (`Standard`, `Top-Down`, `Low`), flip board (`X`), right-click square highlights & arrows, and 3D Hint arrows.
  - Built-in Web Audio API sound effects (`js/sound.js`).
- **Offline-First PWA (`sw.js`, `manifest.webmanifest`)**
  - Self-contained Three.js v0.170.0 modules in `vendor/three/` (zero external CDN requests).
  - Cache-first Service Worker precaches HTML, CSS, JS, Three.js, and `pkg/chess_engine.wasm` so the entire game and AI continue working **100% offline** after the first visit.
- **Game Tools**
  - Play vs AI (4 difficulty levels) or Local 2-Player, optional time controls, Undo/Resign, Move History navigation, Evaluation Bar, and FEN / PGN import & export.

## Project Structure

```text
.
|-- assets/icon.svg           # App icon / favicon
|-- css/style.css             # Responsive dark UI styles
|-- js/
|   |-- app.js                # Game controller, UI state, SW registration
|   |-- ai-worker.js          # Web Worker running Rust WASM AI search
|   |-- board3d.js            # Three.js board, raycasting, highlights, arrows
|   |-- pieces3d.js           # Procedural 3D Staunton geometry & PBR materials
|   |-- sound.js              # Web Audio API move/capture/check synthesizer
|   `-- wasm-bridge.js        # Direct JS <-> WASM memory bridge
|-- pkg/chess_engine.wasm     # Prebuilt release WebAssembly binary
|-- src/                      # Rust chess engine crate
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

Serve locally over any static HTTP server (required for ES modules, Web Workers, and Service Workers):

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
