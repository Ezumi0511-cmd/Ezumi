// 由 build.py 產生，請勿手改
const V = 'mj-50ee731e3286', G = 'gpu-598ede0e', GPU = ["ort/ort-wasm-simd-threaded.asyncify.mjs", "ort/ort-wasm-simd-threaded.asyncify.wasm", "ort/ort.webgpu.min.js"], FILES = ["./", "big.js", "brain.js", "engine.js", "fonts/tile.woff2", "icons/180.png", "icons/192.png", "icons/512.png", "index.html", "live.js", "manifest.webmanifest", "model/brain.bin", "model/cls.onnx", "model/det.onnx", "ort/ort-wasm-simd-threaded.mjs", "ort/ort-wasm-simd-threaded.wasm", "ort/ort.wasm.min.js", "recog.js", "riichi.html", "riichi.js", "screen.js", "seats.js", "style.css", "ui.js", "watch.js", "worker.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('mj-') && n !== V || n.startsWith('gpu-') && n !== G).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (GPU.some(f => e.request.url.split('?')[0].endsWith('/' + f))) return e.respondWith(caches.open(G).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()).catch(() => {}); return r; }))));
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
