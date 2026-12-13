const CACHE_NAME = "chess-3d-rust-v11";

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/pieces/neo/wp.png",
  "./assets/pieces/neo/wn.png",
  "./assets/pieces/neo/wb.png",
  "./assets/pieces/neo/wr.png",
  "./assets/pieces/neo/wq.png",
  "./assets/pieces/neo/wk.png",
  "./assets/pieces/neo/bp.png",
  "./assets/pieces/neo/bn.png",
  "./assets/pieces/neo/bb.png",
  "./assets/pieces/neo/br.png",
  "./assets/pieces/neo/bq.png",
  "./assets/pieces/neo/bk.png",
  "./css/style.css",
  "./js/app.js",
  "./js/wasm-bridge.js",
  "./js/sound.js",
  "./js/pieces3d.js",
  "./js/board2d.js",
  "./js/board3d.js",
  "./pkg/chess_engine.wasm",
  "./vendor/three/three.module.min.js",
  "./vendor/three/OrbitControls.js",
  "./vendor/three/RoomEnvironment.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isHeavyImmutableAsset(pathname) {
  return pathname.endsWith(".wasm") || pathname.includes("/vendor/");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Heavy WASM & vendored Three.js: cache-first for instant load
  if (isHeavyImmutableAsset(url.pathname)) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // App shell (HTML/CSS/JS/manifest): network-first when online so updates land right away,
  // with full offline fallback from cache.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return Response.error();
        })
      )
  );
});
