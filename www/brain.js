// 自我對局練出來的模型：把牌桌整理成模型看的 58 層資料，再把答案翻回「打哪張、叫不叫」
// 模型裡的字牌順序是東南西北白發中，和 App 的中發白相反，所以 31 和 33 對調
const Brain = (() => {
  const E = Engine, R = Riichi, C = 58, A = 41, RIICHI = 34, CHI = 35, PON = 38, KAN = 39, PASS = 40;
  const sw = t => t === 31 ? 33 : t === 33 ? 31 : t, FULL = Array(34).fill(4), five = t => t < 27 && t % 9 === 4;
  // 向聽數（門清時含七對子、國士）
  const shan = (c, sets) => { const n = E.need(c, FULL, sets); return (sets < 4 ? n : Math.min(n, R.needPairs(c, FULL), R.needKokushi(c, FULL))) - 1; };
  const calls = t => t > 26 ? [] : [[t + 1, t + 2], [t - 1, t + 1], [t - 2, t - 1]].map(l => l.every(q => q >= 0 && (q / 9 | 0) === (t / 9 | 0)) ? l : null);
  /* s：{c 手牌, red 每門赤五在手上 0/1, melds, dora 指示牌, seat, round, rivers [自己,下家,對家,上家] 各家牌河（照打出的順序）,
         foes [下家,對家,上家] 的副露, ri [四家立直], tiles 牌山剩幾張, hot {t, red, from 1..3}, ban 不能打的牌, declared 剛宣告立直, mine 自己打過的牌（含被叫走的） } */
  function encode(s) {
    const o = new Uint8Array(C * 34), set = (k, t, v = 1) => { o[k * 34 + sw(t)] = v; }, all = (k, v = 1) => { if (v) o.fill(v, k * 34, k * 34 + 34); };
    const c = s.c.slice(), sets = 4 - s.melds.length, tiles = l => l.flatMap(E.meldTiles), count = l => { const n = Array(34).fill(0); for (const t of l) n[t]++; return n; }, own = count(tiles(s.melds)), left = FULL.slice();
    const seen = (t, n = 1) => { left[t] = Math.max(0, left[t] - n); };
    if (s.three) { for (const t of R.GONE) left[t] = 0; seen(30, s.kita || 0); }
    c.forEach((n, t) => { for (let k = 0; k < Math.min(4, n); k++) set(k, t); seen(t, n); });
    s.red.forEach((v, i) => { if (v === 1 && c[i * 9 + 4]) set(4, i * 9 + 4); });
    own.forEach((n, t) => { for (let k = 0; k < Math.min(4, n); k++) set(5 + k, t); seen(t, n); });
    for (const m of s.melds) if (m.k !== 'chi') set(9, m.t);
    const ind = count(s.dora); ind.forEach((n, t) => { if (n) { set(11, t, n); seen(t, n); const d = R.doraOf(t); o[10 * 34 + sw(d)] += n; } });
    set(12, 27 + s.seat); set(13, 27 + s.round);
    // 手機鏡頭分不出是誰打的：只知道哪些牌出現過（練習時有四分之一的牌局也是這樣遮住的）
    if (s.blind) { const n = count(s.rivers[0]); n.forEach((v, t) => { if (v) set(14, t, v); }); all(29, Math.min(20, s.rivers[0].length)); if (s.ri[0]) all(25); s.seen.forEach((v, t) => seen(t, v)); }
    else for (let r = 0; r < 4; r++) {
      const l = s.rivers[r], n = count(l); n.forEach((v, t) => { if (v) { set(14 + r, t, v); seen(t, v); } }); all(29 + r, Math.min(20, l.length)); if (s.ri[r]) all(25 + r);
      if (r) { count(tiles(s.foes[r - 1])).forEach((v, t) => { if (v) { set(17 + r, t, v); seen(t, v); } }); count(l.slice(0, 6)).forEach((v, t) => { if (v) set(20 + r, t, v); }); all(32 + r, s.foes[r - 1].length); }
    }
    left.forEach((n, t) => { if (n) set(24, t, n); }); all(53, Math.max(0, s.tiles));
    const total = c.reduce((a, b) => a + b, 0), turn = total % 3 === 2;
    if (!turn && s.hot) { set(36, s.hot.t); if (s.hot.red) set(4, s.hot.t); if (s.hot.from === 3 || s.hot.from && !s.blind) all(36 + s.hot.from); }
    if (turn) all(40); if (s.declared) all(41);
    const gain = base => { const l = []; for (let w = 0; w < 34; w++) if (left[w] && c[w] < 4) { c[w]++; if (shan(c, sets) < base) l.push(w); c[w]--; } return l; }, sum = l => l.reduce((a, t) => a + left[t], 0);
    let sh = 9; const uke = Array(34).fill(-1), after = Array(34).fill(9);
    if (turn) {
      for (let t = 0; t < 34; t++) if (c[t]) { c[t]--; after[t] = shan(c, sets); c[t]++; sh = Math.min(sh, after[t]); }
      for (let t = 0; t < 34; t++) if (after[t] === sh) { c[t]--; uke[t] = sum(gain(sh)); c[t]++; set(46, t); set(47, t, uke[t]); }
    } else {
      sh = shan(c, sets); const l = gain(sh); for (const t of l) set(48, t, left[t]); all(49, sum(l));
      if (!sh) { let bad = false; for (let t = 0; t < 34; t++) if (c[t] < 4) { c[t]++; if (shan(c, sets) === -1) { if (left[t]) set(50, t); if (s.mine[t]) bad = true; } c[t]--; } if (bad) all(51); }
    }
    all(42, Math.min(6, Math.max(0, sh))); if (sh < 3) all(43 + Math.max(0, sh)); if (R.isClosed(s.melds)) all(52);
    // 能做的事
    let ok = Array(A).fill(false);
    if (turn) {
      for (let t = 0; t < 34; t++) if (c[t] && !(s.ban || []).includes(t) && (!s.declared || after[t] === 0)) ok[sw(t)] = true;
      if (!s.declared && R.isClosed(s.melds) && !s.ri[0] && sh === 0 && s.tiles > 3) ok[RIICHI] = true;
      if (!s.declared && !(s.ban || []).length && s.tiles > 0 && c.some((n, t) => n === 4 || n && s.melds.some(m => m.k === 'pon' && m.t === t))) ok[KAN] = true;
    } else if (s.hot) {
      const t = s.hot.t; ok[PASS] = true;
      const drop = (l, i) => { const d = c.slice(); for (const q of l) d[q]--; if (shan(d, sets - 1) < sh) all(54 + i); };
      if (!s.ri[0] && s.tiles > 0 && sets > 0) {
        if (s.hot.from === 3 && !s.three) calls(t).forEach((l, i) => { if (l && l.every(q => c[q]) && canCut(c, l, t, i)) { ok[CHI + i] = true; drop(l, i); } });
        if (c[t] > 1) { ok[PON] = true; drop([t, t], 3); } if (c[t] > 2) ok[KAN] = true;
      }
    }
    return { o, ok, sh, after, uke };
  }
  // 吃完不能馬上打同一張或另一頭（喰い替え），沒有別的牌可打時就不能吃
  function canCut(c, l, t, i) { const d = c.slice(); for (const q of l) d[q]--; const ban = [t]; if (i === 0 && t % 9 < 6) ban.push(t + 3); if (i === 2 && t % 9 > 2) ban.push(t - 3); return d.some((n, q) => n && !ban.includes(q)); }
  /* ---------- 模型本體 ----------
     小型卷積網路，直接用 JavaScript 算，不必載入其他東西。權重是半精度，存在 model/brain.bin */
  let W = null, loading;
  const half = u => { const s = u >> 15 ? -1 : 1, e = u >> 10 & 31, m = u & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * m * 2 ** -24; };
  function parse(buf) {
    const n = new DataView(buf).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), h = new Uint16Array(buf.slice(4 + n)), out = { ...info }; let p = 0;
    for (const [k, len] of info.parts) { const a = out[k] = new Float32Array(len); for (let i = 0; i < len; i++) a[i] = half(h[p++]); }
    return out;
  }
  const load = (url = 'model/brain.bin') => loading ??= fetch(url).then(r => { if (!r.ok && r.status) throw Error(url); return r.arrayBuffer(); }).then(b => { W = parse(b); }).catch(e => { loading = null; throw e; });
  const ready = () => !!W, use = b => { W = parse(b); };
  // 寬度固定 34、左右各補一格零。整層都是零的輸入直接跳過
  function conv(x, ci, co, w, b) {
    const y = new Float32Array(co * 36), on = []; for (let i = 0; i < ci; i++) { let z = false; for (let t = i * 36 + 1; t < i * 36 + 35; t++) if (x[t]) { z = true; break; } if (z) on.push(i); }
    for (let o = 0; o < co; o++) {
      const at = o * 36; if (b) { const v = b[o]; for (let t = 1; t < 35; t++) y[at + t] = v; }
      for (const i of on) { const k = (o * ci + i) * 3, a = w[k], c = w[k + 1], d = w[k + 2], p = i * 36; for (let t = 1; t < 35; t++) y[at + t] += a * x[p + t - 1] + c * x[p + t] + d * x[p + t + 1]; }
    }
    return y;
  }
  const relu = x => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) if (x[i] > 0) y[i] = x[i]; return y; };
  const line = (x, w, b, n) => { const m = x.length, y = new Float32Array(n); for (let o = 0; o < n; o++) { let s = b[o]; const k = o * m; for (let i = 0; i < m; i++) s += w[k + i] * x[i]; y[o] = s; } return y; };
  const sig = v => 1 / (1 + Math.exp(-v));
  function net(o) {
    const c = W.c, x0 = new Float32Array((C + 16) * 36); for (let k = 0; k < C; k++) for (let t = 0; t < 34; t++) x0[k * 36 + t + 1] = o[k * 34 + t] / W.scale[k]; for (let k = 0; k < 16; k++) for (let t = 0; t < 34; t++) x0[(C + k) * 36 + t + 1] = W.pos[k * 34 + t];
    let x = conv(x0, C + 16, c, W['inp.weight'], W['inp.bias']); const avg = y => { const g = new Float32Array(c); for (let k = 0; k < c; k++) { let s = 0; for (let t = 1; t < 35; t++) s += y[k * 36 + t]; g[k] = s / 34; } return g; };
    for (let i = 0; i < W.b; i++) {
      const q = `b.${i}.`, y = conv(relu(conv(relu(x), c, c, W[q + 'c1.weight'])), c, c, W[q + 'c2.weight'], W[q + 'c2.bias']), g = line(relu(line(avg(y), W[q + 'f1.weight'], W[q + 'f1.bias'], c >> 2)), W[q + 'f2.weight'], W[q + 'f2.bias'], c);
      for (let k = 0; k < c; k++) { const s = sig(g[k]); for (let t = k * 36 + 1; t < k * 36 + 35; t++) x[t] += y[t] * s; }
    }
    let m = 0, v = 0; const n = c * 34; for (let k = 0; k < c; k++) for (let t = k * 36 + 1; t < k * 36 + 35; t++) m += x[t]; m /= n; for (let k = 0; k < c; k++) for (let t = k * 36 + 1; t < k * 36 + 35; t++) v += (x[t] - m) ** 2; v = Math.sqrt(v / n + 1e-5);
    for (let k = 0; k < c; k++) for (let t = k * 36 + 1; t < k * 36 + 35; t++) { const z = (x[t] - m) / v * W['nm.weight'][k] + W['nm.bias'][k]; x[t] = z > 0 ? z : 0; }
    const point = (w, b, n) => { const y = new Float32Array(n * 34); for (let o = 0; o < n; o++) for (let t = 0; t < 34; t++) { let s = b[o]; for (let k = 0; k < c; k++) s += w[o * c + k] * x[k * 36 + t + 1]; y[o * 34 + t] = s; } return y; };
    const sq = point(W['sq.weight'], W['sq.bias'], 16), f = new Float32Array(16 * 34 + c); f.set(sq); f.set(avg(x), 16 * 34); const h = relu(line(f, W['fc.weight'], W['fc.bias'], 256)), logit = new Float32Array(A); logit.set(point(W['tile.weight'], W['tile.bias'], 1)); logit.set(line(h, W['act.weight'], W['act.bias'], A - 34), 34);
    return { logit, v: line(h, W['v.weight'], W['v.bias'], 4), risk: point(W['dg.weight'], W['dg.bias'], 3).map(sig) };
  }
  /* 回傳 {best, list: [{a 動作, p 推薦度}], win 和牌率, deal 放銃率, pts 平均得失, risk(t) 打這張被榮和的機率（近似）} */
  function think(s) {
    const e = encode(s), r = net(e.o), acts = []; let top = -Infinity; e.ok.forEach((v, a) => { if (v && r.logit[a] > top) top = r.logit[a]; });
    let sum = 0; e.ok.forEach((v, a) => { if (v) { const p = Math.exp(r.logit[a] - top); sum += p; acts.push({ a, p }); } }); for (const q of acts) q.p /= sum;
    acts.sort((a, b) => b.p - a.p); return { ...e, best: acts[0]?.a, list: acts, win: sig(r.v[1]), deal: sig(r.v[2]), pts: r.v[0] * 4000, risk: t => 1 - [0, 1, 2].reduce((p, k) => p * (1 - r.risk[k * 34 + sw(t)]), 1), raw: r };
  }
  return { load, ready, use, think, C, A, RIICHI, CHI, PON, KAN, PASS, sw, encode, five };
})();
