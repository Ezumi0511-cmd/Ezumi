// 離線辨識：在手機裡跑兩個小模型。第一個找出每張牌的位置與角度，第二個判斷是哪一張。
const Recog = (() => {
  const CW = 64, CH = 80, N = 48, TURN = 0;               // 分類輸入大小、一次最多幾張
  let det, cls, loading;
  const base = typeof document === 'undefined' ? self.location.href : document.baseURI;
  const bytes = async u => { const r = await fetch(u); if (!r.ok && r.status !== 0) throw Error(u); return new Uint8Array(await r.arrayBuffer()); };
  function load(gpu = false) {                     // gpu：電腦版用顯示卡算，手機用 CPU
    return loading ??= (async () => {
      ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
      ort.env.wasm.wasmPaths = new URL('ort/', base).href;
      const [w, d, c] = await Promise.all([`ort/ort-wasm-simd-threaded${gpu ? '.asyncify' : ''}.wasm`, 'model/det.onnx', 'model/cls.onnx'].map(bytes));
      ort.env.wasm.wasmBinary = w.buffer;
      const o = { executionProviders: [gpu ? 'webgpu' : 'wasm'], graphOptimizationLevel: 'all' };
      det = await ort.InferenceSession.create(d, o); cls = await ort.InferenceSession.create(c, o);
    })().catch(e => { loading = null; throw e; });
  }
  let made = [];
  const canvas = (w, h) => { const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas'); c.width = w; c.height = h; made.push(c); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return [c, x]; };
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
  // 回傳 [五萬, 五筒, 五條] 是不是紅的
  const lv = new Uint32Array(256);
  function redFive(d, o) {
    const n = CW * CH, white = [0, 1, 2].map(k => {                       // 第 85% 亮的值當作白色（像素只有 256 階，用計數不必排序）
      lv.fill(0); for (let i = o + k * n, e = i + n; i < e; i++) lv[Math.round(d[i] * 255)]++;
      let left = (n * .85 | 0) + 1, v = 0; while ((left -= lv[v]) > 0) v++; return Math.max(.15, v / 255);
    });
    const part = (y0, y1) => {
      let ink = 0, red = 0;
      for (let y = CH * y0 | 0; y < CH * y1; y++) for (let x = CW * .2 | 0; x < CW * .8; x++) {
        const i = o + y * CW + x, r = d[i] / white[0], g = d[i + n] / white[1], b = d[i + 2 * n] / white[2];
        if (Math.min(r, g, b) > .72) continue;
        ink++; if (r - Math.max(g, b) > .16) red++;
      }
      return ink > 20 ? red / ink : 0;
    };
    const all = part(.1, .9) > .72; return [Math.min(part(.1, .4), part(.6, .9)) > .62, all, all];
  }
  // 逐張轉正裁切；正放與倒放各算一次取平均。turn：改用轉 90 度的方向（牌被壓扁時長短邊會看反）
  async function read(img, k, boxes, turn) {
    const [, x] = canvas(CW, CH), m = CW * CH, out = [];
    for (let s = 0; s < boxes.length; s += N) {
      const part = boxes.slice(s, s + N), buf = new Float32Array(part.length * 2 * 3 * m);
      part.forEach((b, i) => {
        const a = b.a + (turn ? Math.PI / 2 : 0), w = turn ? b.l : b.w, l = turn ? b.w : b.l;
        x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#777'; x.fillRect(0, 0, CW, CH);
        x.translate(CW / 2, CH / 2); x.scale(CW / (w * k * 1.03), CH / (l * k * 1.03)); x.rotate(-(a - Math.PI / 2));
        x.drawImage(img, -b.x * k, -b.y * k);
        const p = i * 6 * m; chw(x.getImageData(0, 0, CW, CH).data, buf, p, m);
        for (let q = 0; q < 3; q++) for (let j = 0; j < m; j++) buf[p + (3 + q) * m + j] = buf[p + (q + 1) * m - 1 - j];      // 倒放：整張反過來
      });
      const r = await cls.run({ x: new ort.Tensor('float32', buf, [part.length * 2, 3, CH, CW]) }), o = r.y.data, F = r.f.data, d = F.length / part.length / 2;
      part.forEach((b, i) => {
        const P = new Float32Array(43), f = new Float32Array(d);
        for (let q = 0; q < 2; q++) { const v = o.subarray((i * 2 + q) * 43, (i * 2 + q + 1) * 43), mx = Math.max(...v); let z = 0; for (const u of v) z += Math.exp(u - mx); v.forEach((u, j) => P[j] += Math.exp(u - mx) / z / 2); for (let j = 0; j < d; j++) f[j] += F[(i * 2 + q) * d + j]; }
        const z = Math.hypot(...f); for (let j = 0; j < d; j++) f[j] /= z;
        out.push({ P, f, red: redFive(buf, i * 2 * 3 * m) });
      });
    }
    return out;
  }
  const top = P => { let t = 0; for (let j = 1; j < 42; j++) if (P[j] > P[t]) t = j; return t; };
  const label = b => { b.t = top(b.P); b.p = b.P[b.t]; b.no = b.P[42]; b.red = b.t < 27 && b.t % 9 === 4 && b.reds[b.t / 9 | 0]; return b; };
  async function classify(src, boxes) {
    // 先縮到牌寬約 110 像素
    const mw = mid(boxes.map(b => b.w)), k = Math.min(1, 110 / mw);
    const img = k < 1 ? resize(src, 0, 0, src.width, src.height, Math.round(src.width * k), Math.round(src.height * k)) : src;
    (await read(img, k, boxes)).forEach((r, i) => label(Object.assign(boxes[i], { P: r.P, f: r.f, reds: r.red })));
    // 看起來比寬還矮的牌：可能是斜看被壓扁，也可能是橫放（方向差 90 度）。兩種都認，取可信的
    const odd = boxes.filter(b => b.l < b.w * 1.15);
    if (odd.length) (await read(img, k, odd, true)).forEach((r, i) => { const b = odd[i], sure = P => P[top(P)] - P[42]; if (sure(r.P) > sure(b.P) + (b.p < .6 ? .15 : TURN)) label(Object.assign(b, { P: r.P, f: r.f, reds: r.red, a: b.a + Math.PI / 2, w: b.l, l: b.w })); });
    // 位置很確定是牌時，「不是牌」的比重調低，全白的「白」才不會被當成不確定
    return boxes.filter(b => b.no < (b.s > .5 ? .97 : .5)).map(b => { if (b.s <= .5) return b; const z = 1 - b.P[42] * .75; for (let j = 0; j < 42; j++) b.P[j] /= z; b.P[42] *= .25 / z; return label(b); });
  }
  const mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
  // 傳入 canvas，回傳 [{t, p, x, y, w, l, a, P, f}]。side：第一次偵測的長邊像素
  // lit：順便找發亮的牌（電腦版），b.hot 越大越亮
  async function run(src, side, lit = false) {
    await load(); made = [];
    try { let b = await scan(src, side); if (lit) b = await refit(src, b); if (lit) Object.assign(b, glow(src, b)); return b; } finally { for (const c of made) if (c !== src) c.width = c.height = 0; made = []; }     // 立刻釋放，不等回收
  }
  // 雀魂：剛打出的牌有發亮的框，會讓偵測把框看大、認不出是什麼。視角固定，牌河的牌有多大是已知的，就用正確的大小、上下各試幾個位置重切再認
  // 每家：[左, 右, 上, 下]（16:9 畫面的比例），牌寬與牌長 = 前項 + 後項 × 高度（除以畫面寬）
  const RIVER = [[.385, .72, .495, .725, .0254, .0096, .0138, .029], [.592, .74, .13, .52, .0132, .0175, .0291, .0227], [.28, .6, .125, .275, .0314, -.0229, .0401, -.0772], [.262, .408, .245, .62, .0127, .0193, .0308, .0185]];
  async function refit(src, boxes) {
    const W = src.width, H = src.height, h = W * 9 / 16; if (H < h * .97) return boxes; const y0 = Math.max(0, H - h), C = [];
    for (const q of boxes) if (q.p < .75) RIVER.forEach(([a, b, c, d, w0, w1, l0, l1], i) => {
      const u = q.x / W, v = (q.y - y0) / h; if (u < a || u > b || v < c || v > d) return; const w = (w0 + w1 * v) * W, l = (l0 + l1 * v) * W, up = i % 2 === 0, X = up ? w : l, Y = up ? l : w;
      for (let y = -.72; y < .4; y += .13) { C.push({ q, s: q.s, x: q.x, y: q.y + y * Y, w, l, a: up ? Math.PI / 2 : 0 }); C.push({ q, s: q.s, x: q.x, y: q.y + y * Y, w: .74 * X, l: Y / .74, a: Math.PI / 2, turn: !up }, { q, s: q.s, x: q.x, y: q.y + y * Y, w: Y * .74, l: X / .74, a: 0, turn: up }); }
    });
    if (!C.length) return boxes; const use = C.filter(c => c.turn !== false).slice(0, 2 * N); (await read(src, 1, use)).forEach((r, i) => label(Object.assign(use[i], { P: r.P, f: r.f, reds: r.red })));
    for (const q of new Set(use.map(c => c.q))) { const b = use.filter(c => c.q === q && c.t < 34).sort((a, b) => b.p - a.p)[0]; if (!b || b.p < .8 || b.p < q.p + .15) continue; const again = boxes.some(z => z !== q && z.p > .75 && Math.hypot(z.x - b.x, z.y - b.y) < .5 * b.w); boxes = boxes.filter(z => z !== q); if (!again) { delete b.q; delete b.turn; boxes.push(b); } }
    return boxes;
  }
  // 遊戲會用發亮的框圈出剛打出的那張牌（顏色依造型不同，有綠有黃）：找發亮的線，看它圍住哪一張
  function glow(src, boxes) {
    const k = Math.min(1, 1280 / Math.max(src.width, src.height)), W = Math.round(src.width * k), H = Math.round(src.height * k), [, x] = canvas(W, H); x.drawImage(src, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, on = new Uint8Array(W * H), S = [];
    for (let i = 0, p = 0; p < on.length; p++, i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (g > 165 && g - r > 24 && g - b > 8 && b > 80 || g > 225 && r > 220 && g - b > 28 && b > 110 && Math.abs(r - g) < 20) on[p] = 1; }
    for (let p = 0; p < on.length; p++) if (on[p] === 1) {
      let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; S.push(p); on[p] = 2;
      while (S.length) { const q = S.pop(), a = q % W, b = q / W | 0; n++; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const r = q + v * W + u; if (a + u >= 0 && a + u < W && on[r] === 1) { on[r] = 2; S.push(r); } } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (n < 40 || h < 10) continue;
      let best = null; const cx = (x0 + x1) / 2 / k, cy = (y0 + y1) / 2 / k, side = w < .5 * h;
      if (!side && (w < 16 || n > .55 * w * h)) continue;
      for (const q of boxes) { const c = Math.abs(Math.cos(q.a)), s = Math.abs(Math.sin(q.a)), bw = q.l * c + q.w * s, bh = q.l * s + q.w * c, g = Math.abs(q.y + .45 * bh - cy) / bh, e = Math.hypot((q.x - cx) / bw, g);          // 框貼著桌面，比牌面低約半張
        // 框被旁邊的牌擋住，只露出左邊或右邊那一條
        if (side) { if (h / k > .8 * bh && h / k < 2 * bh && Math.abs(Math.abs(q.x - cx) - .5 * bw) < .25 * bw && g < .45 && (!best || g < best.e)) best = { q, e: g }; }
        else if (w / k > .9 * bw && w / k < 2.1 * bw && h / k > .6 * bh && h / k < 3 * bh && Math.abs(q.x - cx) < .35 * bw && q.y < cy + .35 * bh && q.y > cy - 1.1 * bh && (!best || e < best.e)) best = { q, e }; }
      if (best) best.q.hot = Math.max(best.q.hot || 0, n / (w + h));
    }
    return { dealer: dealer(d, W, H), ask: ask(d, W, H) };
  }
  // 雀魂能叫牌時，下方一定有「跳過」，左邊依序是吃、碰、槓、和、立直、自摸、拔北、流局。能不能叫由遊戲說了算，不用猜
  // SKIP：「跳過」兩個字縮成 36×16 的明暗。按鈕用底色分辨；認不出底色的算 other（多半是槓）
  const SKIP = [...'lljhisngqntkfggggpifggipukfffffffffflkffguujrmupffggfssflhmluneffffffffflkghkuuiqlumtjffehfdlhtnunfiheeefffehigltvpsskvuuledeojdhkrjulfiheddeffeggdopuejqmvvsedfpuggdlhlnsfghgcddeeeggdelukespvovscjtqcdkehpevmehgdcdeeejjdnkvkqllwopmddcplggqotfwleeffccdeehgbpiwsucmxhmcgfbkregglnmxkdccfdcceeijbtvnkgcgtmkkebqwkcjbdmwygccdeeccdemkbuhnfabfcsxtbddfefhhgcfrgbdcbddddflha9bafjjjgbiibhfffecabgkogacccddddelheedjjjjiihedggggffffecbabcbcddddbdjgfdjjjiihhhgggffffeeeeeddddccddddcdgihghhhggffffeeeeedddddddcccccccccccgfeddccdeddccccccbcccbbbbbbbbbbcbbbbgffeeeeeddeeeddcccbbcdcbbccccccccbcb'].map(c => parseInt(c, 36) - 17), NORM = Math.hypot(...SKIP);
  const HUE = { chi: [24, 77, 46], pon: [15, 66, 95], riichi: [121, 40, 15], win: [98, 21, 21], tsumo: [93, 20, 35], kita: [104, 32, 63] };
  function ask(d, W, H) {
    const h = W * 9 / 16; if (H < h * .97) return undefined; let y0 = 0, top = 0;
    for (const y of new Set([0, Math.max(0, Math.round(H - h)), Math.max(0, Math.round((H - h) * .9))])) {
      const g = new Float32Array(576), l = .632 * W, t = y + .722 * h, w = .113 * W / 36, v = .09 * h / 16; let m = 0;
      for (let j = 0; j < 16; j++) for (let i = 0; i < 36; i++) { let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const k = (Math.min(H - 1, t + (j + (b + .5) / 4) * v | 0) * W + (l + (i + (a + .5) / 4) * w | 0)) * 4; s += .3 * d[k] + .59 * d[k + 1] + .11 * d[k + 2]; } g[j * 36 + i] = s; m += s / 576; }
      let xy = 0, xx = 0; for (let i = 0; i < 576; i++) { xy += (g[i] - m) * SKIP[i]; xx += (g[i] - m) ** 2; } const c = xy / (Math.sqrt(xx) * NORM || 1); if (c > top) { top = c; y0 = y; }
    }
    if (top < .74) return null; const out = { n: 0 };
    for (let k = 0; k < 4; k++) {
      const C = [[], [], []]; for (let y = -5; y < 6; y++) for (let x = -7; x < 8; x++) { const i = ((y0 + .783 * h + y | 0) * W + ((.5645 - .1535 * k) * W + x | 0)) * 4; C.forEach((l, j) => l.push(d[i + j])); }
      let hi = 0, n = 0; for (let y = .735; y < .79; y += .003) for (let x = .497; x < .56; x += .002) { const i = ((y0 + y * h | 0) * W + ((x - .1535 * k) * W | 0)) * 4; n++; if (Math.max(d[i], d[i + 1], d[i + 2]) > 185) hi++; }
      const c = C.map(mid), e = Object.entries(HUE).map(([id, q]) => [id, Math.hypot(...q.map((v, j) => v - c[j]))]).sort((a, b) => a[1] - b[1])[0], known = e[1] < 26;
      if (k && (hi < .12 * n || k > 1 && !known)) break;                   // 沒有字，左邊就沒有按鈕了
      out[known ? e[0] : 'other'] = true; out.n++;
    }
    return out;
  }
  // 雀魂中央面板四個角寫著各家的風：莊家（東）是紅底，其他是深藍底。回傳莊家在哪：0 自己、1 下家、2 對家、3 上家
  // 結算和大廳看不到這四格，會回傳 undefined。遊戲畫面是 16:9，視窗上方可能多一條標題列
  const CORNER = [[.429, .476], [.571, .475], [.565, .31], [.436, .31]];
  function dealer(d, W, H) {
    const h = W * 9 / 16; if (H < h * .97) return undefined;
    for (const y0 of new Set([0, Math.max(0, Math.round(H - h)), Math.max(0, Math.round((H - h) * .9))])) {
      const f = CORNER.map(([u, v]) => {
        let red = 0, navy = 0, n = 0, lo = 255, hi = 0;
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const x = Math.round(W * (u + a * .0026)), y = Math.round(y0 + h * (v + b * .0032)), i = (y * W + x) * 4, R = d[i], G = d[i + 1], B = d[i + 2]; n++; lo = Math.min(lo, G); hi = Math.max(hi, G); if (R > 110 && G < 85 && B < 95) red++; else if (R < 75 && G < 75 && B > R + 12 && B < 130 && B > 40) navy++; }
        return { red: red / n, navy: navy / n, blank: hi - lo < 14 && hi < 110 };
      }), k = f.findIndex(q => q.red > .35);
      if (k >= 0 && f.filter(q => q.navy > .35).length > 1) return k + 4 * Math.max(0, f.findIndex(q => q.blank));        // 三人麻將有一角是空的：再加 4 × 空的那一角
    }
    return undefined;
  }
  async function scan(src, side = 960) {
    const all = [0, 0, src.width, src.height];
    let b = await detect(src, all, side);
    if (b.length) {                              // 牌太小或太大就對準有牌的範圍再看一次
      const px = mid(b.map(q => q.px));
      if (px < 34 || px > 85) {
        const m = Math.max(...b.map(q => q.l)), x0 = Math.max(0, Math.min(...b.map(q => q.x)) - m * 1.2), y0 = Math.max(0, Math.min(...b.map(q => q.y)) - m * 1.2);
        const x1 = Math.min(src.width, Math.max(...b.map(q => q.x)) + m * 1.2), y1 = Math.min(src.height, Math.max(...b.map(q => q.y)) + m * 1.2);
        const z = Math.min(1600, Math.max(320, Math.max(x1 - x0, y1 - y0) * 48 / mid(b.map(q => q.w))));
        const c = await detect(src, [x0, y0, x1 - x0, y1 - y0], z), sure = l => l.reduce((a, q) => a + q.s, 0) / (l.length || 1);
        // 牌太大時第一次常多框，不能用張數比較，改看平均把握程度
        if (px > 85 ? c.length && sure(c) > sure(b) - .05 : c.length >= b.length * .8) b = c;
      }
    } else b = await detect(src, all, 480);
    if (b.length && b.length < 5) {              // 只有一兩張時多半是近拍：縮小再看，避免一張大牌被切成幾塊
      const big = Math.max(...b.map(q => q.w)) / Math.max(src.width, src.height);
      for (const z of [side * .5, side * .28]) if (big * z > 28) for (const q of await detect(src, all, Math.max(224, Math.round(z)))) {
        const inside = b.filter(p => Math.abs(p.x - q.x) < q.l * .5 && Math.abs(p.y - q.y) < q.l * .5);
        if (!inside.length || inside.every(p => p.w * p.l < q.w * q.l * .7) || inside.length === 1 && q.s > inside[0].s + .05) if (q.s > (inside.length ? .35 : .5)) b = b.filter(p => !inside.includes(p)).concat(q);
      }
    }
    return b.length ? classify(src, b) : [];
  }
  // 只留自己的牌：同一排、大小相近。頭像、別人的牌、露出一半的牌都不算
  // called：這一堆是不是整堆都是吃碰
  // held：這一排看起來是不是記錄中的手牌（手牌只剩幾張時才用得到）
  function mine(boxes, W, H, called = () => false, held = () => false) {
    if (boxes.length < 3) return boxes.filter(b => !cut(b, W, H));
    // 依「和誰並排」分排：沿牌的左右方向，中心高度差不到半張
    const side = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, up = Math.abs(dx * Math.cos(p.a) + dy * Math.sin(p.a)), z = q.w / p.w * (q.l / p.l); return z > .5 && z < 2 && up < .5 * Math.min(p.l, q.l) && Math.hypot(dx, dy) < 2.6 * Math.max(p.w, q.w); };
    const g = boxes.map((_, i) => i), f = i => g[i] === i ? i : g[i] = f(g[i]);
    boxes.forEach((p, i) => boxes.forEach((q, j) => { if (j > i && side(p, q) && side(q, p)) g[f(i)] = f(j); }));
    const rows = new Map(); boxes.forEach((b, i) => { const k = f(i); rows.has(k) || rows.set(k, []); rows.get(k).push(b); });
    // 照片裡最像手牌的一排：張數多、牌大
    const L = [...rows.values()], area = l => mid(l.map(b => b.w * b.l)), big = l => l.reduce((a, l) => !a || l.length * Math.sqrt(area(l)) > a.length * Math.sqrt(area(a)) ? l : a, null);
    let main = big(L); const out = l => l.length > 2 && groups(l).every(called);
    // 吃碰多了以後，那一排會比手牌長：改找旁邊牌一樣大或更大的那排
    const top = Math.max(...L.map(area)), stand = b => boxes.filter(q => Math.abs(Math.cos(q.a - b.a)) > .7).length * 2 >= boxes.length;
    const mineToo = L.filter(l => area(l) > .7 * top && l.every(stand) && held(l));      // 牌河的牌比較小、鳴牌有橫放的，都不是手牌
    const alt = mineToo.length && !mineToo.includes(main) && big(mineToo) || out(main) && big(L.filter(l => l !== main && !out(l) && area(l) > .9 * area(main) && Math.abs(mid(l.map(b => b.y)) - mid(main.map(b => b.y))) < 4 * mid(main.map(b => b.l))));
    if (alt) main = alt; else if (main.length < 3) return boxes.filter(b => !cut(b, W, H));
    const A = area(main), v = main.map(b => b.a), up = v[v.length >> 1], ux = Math.cos(up), uy = Math.sin(up), ml = mid(main.map(b => b.l)), hi = b => b.x * ux + b.y * uy;
    // 手牌只剩幾張時，連同旁邊的吃碰一起推算整排的斜度
    const fit = main.length > 4 ? main : L.filter(l => l === main || area(l) / A > .55 && area(l) / A < 1.8 && l.every(b => Math.abs(hi(b) - hi(main[0])) < .7 * ml)).flat();
    const xs = fit.map(b => b.x * -uy + b.y * ux), n = fit.length, my = fit.reduce((a, b) => a + hi(b), 0) / n, mx = xs.reduce((a, b) => a + b, 0) / n;
    const vx = xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1, k = fit.reduce((a, b, i) => a + (xs[i] - mx) * (hi(b) - my), 0) / vx;
    let edge = false;
    const keep = L.flatMap(l => {
      const z = area(l) / A, off = b => Math.abs(b.x * ux + b.y * uy - my - k * (b.x * -uy + b.y * ux - mx)) < .55 * ml;
      // 日麻加槓：第四張橫著疊在橫放的那張旁邊，比手牌那排高
      const lie = l.every(b => Math.abs(Math.cos(b.a - up)) < .6), line = l === main || z > .55 && z < 1.8 && (l.every(off) || l.length === 2 && lie && l[0].t === l[1].t && l.some(off));
      if (!line && !(l.length >= 3 && z > .4 && z < 1.35)) return [];       // 另外一整排：差不多大才可能是手牌，較小的只可能是吃碰
      return l.filter(b => { b.line = line; b.small = !line && z <= .78; if (!cut(b, W, H)) return true; if (line) edge = true; return false; });
    });
    keep.edge = edge; return keep;                                         // edge：手牌這排有牌被畫面切到
  }
  // 牌有沒有被畫面邊緣切到
  const cut = (b, W, H) => { const c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a)), hx = (b.l * c + b.w * s) / 2, hy = (b.l * s + b.w * c) / 2; return b.x - hx < -.12 * b.w || b.y - hy < -.12 * b.w || b.x + hx > W + .12 * b.w || b.y + hy > H + .12 * b.w; };

  /* ---------- 多幀投票 ---------- */
  // caps[t]：這種牌最多還能有幾張。把握高的先選，超過張數就改用次高的
  function assign(boxes, caps) {
    const left = caps.slice(), order = boxes.map((_, i) => i).sort((a, b) => boxes[b].p - boxes[a].p);
    for (const i of order) {
      const b = boxes[i]; let t = -1, z = 1e-6;
      for (let j = 0; j < 42; j++) { if (left[j] > 0) { z += b.P[j]; if (t < 0 || b.P[j] > b.P[t]) t = j; } }
      if (t < 0) continue;
      left[t]--; b.t = t; b.p = b.P[t] / (z + b.P[42]); b.red = t < 27 && t % 9 === 4 && !!b.reds[t / 9 | 0];
    }
    return boxes;
  }
  const flat = b => groups(b).flat();
  // frames：最近幾幀的牌。張數與分堆相同的幀逐張平均；回傳 {boxes, n: 參與的幀數}
  function fuse(frames, caps) {
    const T = new Map();
    for (const f of frames) { if (!f.length) continue; const g = groups(f), s = f.length + ''; T.has(s) || T.set(s, []); T.get(s).push(g.flat()); }
    let best = null; for (const l of T.values()) if (!best || l.length >= best.length) best = l;
    if (!best) return { boxes: [], n: 0 };
    const last = T.get((frames.at(-1) || []).length + ''); if (last && last.length >= 3) best = last;      // 張數剛變時，新的連續看到三次就換新的
    const now = best.at(-1).map(b => ({ ...b, P: new Float32Array(43), f: new Float32Array(b.f.length), reds: [0, 0, 0] })), use = [];
    // 逐張平均前先依位置對應同一張牌（橫放的牌會讓排列順序變動）；位置對不上才看順序
    const ref = best.at(-1), near = f => {
      const D = f.map((b, i) => b.t === ref[i].t ? [ref[i].x - b.x, ref[i].y - b.y] : null).filter(Boolean); if (D.length < f.length * .4) return null;
      const dx = mid(D.map(d => d[0])), dy = mid(D.map(d => d[1])), left = new Set(f), out = [];
      for (const r of ref) { let h = null, e = .6 * r.w; for (const b of left) { const d = Math.hypot(b.x + dx - r.x, b.y + dy - r.y); if (d < e) { e = d; h = b; } } if (!h) return null; left.delete(h); out.push(h); }
      return out;
    };
    for (const f of best) { const o = near(f) || f; let same = 0; o.forEach((b, i) => { if (b.t === ref[i].t) same++; }); if (same >= f.length * .7) use.push(o); }
    for (const f of use) f.forEach((b, i) => { const q = now[i]; for (let j = 0; j < 43; j++) q.P[j] += b.P[j] / use.length; for (let j = 0; j < q.f.length; j++) q.f[j] += b.f[j] / use.length; b.reds.forEach((r, j) => q.reds[j] += r / use.length); });
    for (const q of now) { q.reds = q.reds.map(r => r > .5); label(q); }
    return { boxes: assign(now, caps), n: use.length };
  }
  // 依距離分堆：靠在一起的算同一堆，堆內由左到右排
  function groups(b) {
    const g = b.map((_, i) => i), f = i => g[i] === i ? i : g[i] = f(g[i]);
    b.forEach((p, i) => b.forEach((q, j) => {
      if (j <= i) return;
      const dx = q.x - p.x, dy = q.y - p.y, r = Math.hypot(dx, dy), al = z => Math.abs((dx * Math.cos(z.a) + dy * Math.sin(z.a)) / r), ext = z => (z.w * (1 - al(z)) + z.l * al(z)) / 2;
      if (r < ext(p) + ext(q) + .32 * Math.min(ext(p), ext(q)) * 2) g[f(i)] = f(j);
    }));
    const m = new Map(); b.forEach((p, i) => { const k = f(i); m.has(k) || m.set(k, []); m.get(k).push(p); });
    return [...m.values()].map(l => l.sort((p, q) => { const h = Math.min(p.l, q.l); return Math.abs(p.y - q.y) > h * .6 ? p.y - q.y : p.x - q.x; })).sort((p, q) => q.length - p.length);
  }
  return { load, run, groups, mine, cut, fuse, assign, label };
})();
