"""更新 www/sw.js：列出所有檔案並用內容雜湊當版本，改過檔案後執行一次。"""
import hashlib, json, pathlib
W = pathlib.Path(__file__).parent / 'www'
fs = sorted(p for p in W.rglob('*') if p.is_file() and p.name != 'sw.js' and not p.name.startswith('.'))
GPU = {'ort/ort.webgpu.min.js', 'ort/ort-wasm-simd-threaded.asyncify.mjs', 'ort/ort-wasm-simd-threaded.asyncify.wasm'}      # 只有電腦版用：不預先下載，用到才存
g = hashlib.sha256(b''.join((W / f).read_bytes() for f in sorted(GPU))).hexdigest()[:8]
fs = [p for p in fs if p.relative_to(W).as_posix() not in GPU]
v = hashlib.sha256(b''.join(p.relative_to(W).as_posix().encode() + p.read_bytes() for p in fs)).hexdigest()[:12]
L = ['./'] + [p.relative_to(W).as_posix() for p in fs]
(W / 'sw.js').write_text(f'''// 由 build.py 產生，請勿手改
const V = 'mj-{v}', G = 'gpu-{g}', GPU = {json.dumps(sorted(GPU))}, FILES = {json.dumps(L, ensure_ascii=False)};
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, {{ cache: 'reload' }})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('mj-') && n !== V || n.startsWith('gpu-') && n !== G).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (GPU.some(f => e.request.url.split('?')[0].endsWith('/' + f))) return e.respondWith(caches.open(G).then(c => c.match(e.request, {{ ignoreSearch: true }}).then(r => r || fetch(e.request).then(r => {{ if (r.ok) c.put(e.request, r.clone()).catch(() => {{}}); return r; }}))));
  e.respondWith(caches.open(V).then(c => c.match(e.request, {{ ignoreSearch: true }})).then(r => r || fetch(e.request)));
}});
''', 'utf-8', newline='\n')
print(v, len(L), 'files', round(sum(p.stat().st_size for p in fs) / 1e6, 1), 'MB')
