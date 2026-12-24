// 離線辨識：在手機裡跑兩個小模型。第一個找出每張牌的位置與角度，第二個判斷是哪一張。
const Recog = (() => {
  const CW = 64, CH = 80, N = 48;               // 分類輸入大小、一次最多幾張
  let det, cls, loading;
  const bytes = async u => { const r = await fetch(u); if (!r.ok && r.status !== 0) throw Error(u); return new Uint8Array(await r.arrayBuffer()); };
  function load() {
    return loading ??= (async () => {
      ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
      ort.env.wasm.wasmPaths = new URL('ort/', document.baseURI).href;
      const [w, d, c] = await Promise.all(['ort/ort-wasm-simd-threaded.wasm', 'model/det.onnx', 'model/cls.onnx'].map(bytes));
      ort.env.wasm.wasmBinary = w.buffer;
      const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      det = await ort.InferenceSession.create(d, o); cls = await ort.InferenceSession.create(c, o);
    })().catch(e => { loading = null; throw e; });
  }
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return [c, x]; };
  // 大幅縮小時逐次減半，避免細線條消失
  function resize(src, sx, sy, sw, sh, w, h) {
    let [c, x] = canvas(sw > 2 * w ? Math.ceil(sw / 2) : w, sh > 2 * h ? Math.ceil(sh / 2) : h);
    x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    while (c.width !== w || c.height !== h) {
      const nw = c.width > 2 * w ? Math.ceil(c.width / 2) : w, nh = c.height > 2 * h ? Math.ceil(c.height / 2) : h, [d, y] = canvas(nw, nh);
      y.drawImage(c, 0, 0, nw, nh); c = d;
    }
    return c;
  }
  function chw(data, out, off, n) { for (let i = 0; i < n; i++) { out[off + i] = data[i * 4] / 255; out[off + n + i] = data[i * 4 + 1] / 255; out[off + 2 * n + i] = data[i * 4 + 2] / 255; } }

  async function detect(src, [sx, sy, sw, sh], side) {
    const k = side / Math.max(sw, sh), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k)), W = Math.ceil(w / 32) * 32, H = Math.ceil(h / 32) * 32;
    const [c, x] = canvas(W, H); x.fillStyle = '#777'; x.fillRect(0, 0, W, H); x.drawImage(resize(src, sx, sy, sw, sh, w, h), 0, 0);
    const buf = new Float32Array(3 * W * H); chw(x.getImageData(0, 0, W, H).data, buf, 0, W * H);
    const o = (await det.run({ x: new ort.Tensor('float32', buf, [1, 3, H, W]) })).y.data, gw = W / 4, gh = H / 4, n = gw * gh, found = [];
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const p = j * gw + i, v = o[p];
      if (v < .3) continue;
      let top = true;
      for (let b = -1; b <= 1 && top; b++) for (let a = -1; a <= 1; a++) { const u = i + a, q = j + b; if (u >= 0 && q >= 0 && u < gw && q < gh && o[q * gw + u] > v) { top = false; break; } }
      if (!top) continue;
      const long = 16 * Math.exp(o[n * 3 + p]), short = 16 * Math.exp(o[n * 4 + p]);
      found.push({ s: v, x: (i + o[n + p]) * 4 / k + sx, y: (j + o[2 * n + p]) * 4 / k + sy, l: long / k, w: short / k, a: Math.atan2(o[6 * n + p], o[5 * n + p]) / 2, px: short });
    }
    const keep = [];
    for (const b of found.sort((a, b) => b.s - a.s)) if (keep.every(q => Math.hypot(q.x - b.x, q.y - b.y) > .55 * Math.min(q.w, b.w))) keep.push(b);
    return keep;
  }
  // 赤五：五筒五條看整張圖案是不是幾乎全紅；五萬的「萬」本來就是紅的，所以上下兩半都要紅（不受牌顛倒影響）
  function redFive(d, o, t) {
    const n = CW * CH, white = [0, 1, 2].map(k => { const v = Array.from(d.subarray(o + k * n, o + k * n + n)).sort((a, b) => a - b); return Math.max(.15, v[n * .85 | 0]); });
    const part = (y0, y1) => {
      let ink = 0, red = 0;
      for (let y = CH * y0 | 0; y < CH * y1; y++) for (let x = CW * .2 | 0; x < CW * .8; x++) {
        const [r, g, b] = [0, 1, 2].map(k => d[o + k * n + y * CW + x] / white[k]);
        if (Math.min(r, g, b) > .72) continue;
        ink++; if (r - Math.max(g, b) > .16) red++;
      }
      return ink > 20 ? red / ink : 0;
    };
    return t === 4 ? Math.min(part(.1, .4), part(.6, .9)) > .62 : part(.1, .9) > .72;
  }
  async function classify(src, boxes) {
    // 先縮到牌寬約 128 像素，再逐張轉正裁切；正放與倒放各算一次取平均
    const mw = boxes.map(b => b.w).sort((a, b) => a - b)[boxes.length >> 1], k = Math.min(1, 110 / mw);
    const img = k < 1 ? resize(src, 0, 0, src.width, src.height, Math.round(src.width * k), Math.round(src.height * k)) : src;
    const [, x] = canvas(CW, CH), m = CW * CH;
    for (let s = 0; s < boxes.length; s += N) {
      const part = boxes.slice(s, s + N), buf = new Float32Array(part.length * 2 * 3 * m);
      part.forEach((b, i) => {
        for (let f = 0; f < 2; f++) {
          x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#777'; x.fillRect(0, 0, CW, CH);
          x.translate(CW / 2, CH / 2); x.scale(CW / (b.w * k * 1.03), CH / (b.l * k * 1.03)); x.rotate(-(b.a - Math.PI / 2) + f * Math.PI);
          // 長邊是直的：先轉正再依牌的比例縮放
          x.drawImage(img, -b.x * k, -b.y * k);
          chw(x.getImageData(0, 0, CW, CH).data, buf, (i * 2 + f) * 3 * m, m);
        }
      });
      const o = (await cls.run({ x: new ort.Tensor('float32', buf, [part.length * 2, 3, CH, CW]) })).y.data;
      part.forEach((b, i) => {
        const p = new Float32Array(43);
        for (let f = 0; f < 2; f++) { const r = o.subarray((i * 2 + f) * 43, (i * 2 + f + 1) * 43), mx = Math.max(...r); let z = 0; for (const v of r) z += Math.exp(v - mx); r.forEach((v, j) => p[j] += Math.exp(v - mx) / z / 2); }
        const q = p.subarray(0, 42); b.t = q.indexOf(Math.max(...q)); b.p = p[b.t]; b.no = p[42];
        if (b.t < 27 && b.t % 9 === 4) b.red = redFive(buf, i * 2 * 3 * m, b.t);
      });
    }
    return boxes.filter(b => b.no < (b.s > .5 ? .9 : .5));   // 位置很確定時，只有非常肯定不是牌才丟掉
  }
  // 傳入 canvas，回傳 [{t, p, x, y, w, l, a}]
  async function run(src) {
    await load();
    const all = [0, 0, src.width, src.height];
    let b = await detect(src, all, 960);
    if (b.length) {                              // 牌太小或太大就對準有牌的範圍再看一次
      const px = b.map(q => q.px).sort((x, y) => x - y)[b.length >> 1];
      if (px < 34 || px > 85) {
        const m = Math.max(...b.map(q => q.l)), x0 = Math.max(0, Math.min(...b.map(q => q.x)) - m * 1.2), y0 = Math.max(0, Math.min(...b.map(q => q.y)) - m * 1.2);
        const x1 = Math.min(src.width, Math.max(...b.map(q => q.x)) + m * 1.2), y1 = Math.min(src.height, Math.max(...b.map(q => q.y)) + m * 1.2);
        const mw = b.map(q => q.w).sort((x, y) => x - y)[b.length >> 1], side = Math.min(1600, Math.max(320, Math.max(x1 - x0, y1 - y0) * 48 / mw));
        const c = await detect(src, [x0, y0, x1 - x0, y1 - y0], side); const sure = l => l.reduce((a, q) => a + q.s, 0) / (l.length || 1);
        // 牌太大時第一次常多框，不能用張數比較，改看平均把握程度
        if (px > 85 ? c.length && sure(c) > sure(b) - .05 : c.length >= b.length * .8) b = c;
      }
    } else b = await detect(src, all, 480);
    return b.length ? classify(src, b) : [];
  }
  // 依距離分堆：靠在一起的算同一堆，堆內由左到右排
  function groups(b) {
    const g = b.map((_, i) => i), f = i => g[i] === i ? i : g[i] = f(g[i]);
    b.forEach((p, i) => b.forEach((q, j) => {
      if (j <= i) return;
      const dx = q.x - p.x, dy = q.y - p.y, r = Math.hypot(dx, dy), al = Math.abs((dx * Math.cos(p.a) + dy * Math.sin(p.a)) / r);
      if (r < 1.32 * ((p.w + q.w) / 2 * (1 - al) + (p.l + q.l) / 2 * al)) g[f(i)] = f(j);
    }));
    const m = new Map(); b.forEach((p, i) => { const k = f(i); m.has(k) || m.set(k, []); m.get(k).push(p); });
    return [...m.values()].map(l => l.sort((p, q) => { const h = Math.min(p.l, q.l); return Math.abs(p.y - q.y) > h * .6 ? p.y - q.y : p.x - q.x; })).sort((p, q) => q.length - p.length);
  }
  return { load, run, groups };
})();
