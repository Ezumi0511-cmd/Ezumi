// 看牌桌：鏡頭裡除了自己的牌，其他牌也記住位置。原本空的地方多出一張，就是有人打牌
const Watch = (() => {
  let T = [], spots = [], marks = [], frame = 0, base = 0, fired = [], till = 0, before = 0, bad = 0, row = null;
  const reset = () => { till = performance.now() + 1000; bad = 0; row = null; T = []; spots = []; marks = []; base = 3; fired = []; };
  const mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
  const move = (m, p) => ({ x: m.a * p.x - m.b * p.y + m.u, y: m.b * p.x + m.a * p.y + m.v });
  /* 手會晃：先用認得的牌對齊前後兩幀，才知道哪張是新的 */
  function align(old, now, w) {
    const D = []; for (const p of old) for (const q of now) if (p.t === q.t) D.push({ x: q.x - p.x, y: q.y - p.y, k: p.k });
    let best = null; const list = D.length > 220 ? D.filter((_, i) => i % Math.ceil(D.length / 220) === 0) : D;
    for (const d of [{ x: 0, y: 0 }, ...list]) {
      let s = 0; for (const e of list) if (Math.hypot(e.x - d.x, e.y - d.y) < .3 * w) s += e.k;
      s *= 1 - Math.min(.3, .06 * Math.hypot(d.x, d.y) / w);          // 差不多時選移動較少的
      if (!best || s > best.s + 1e-9) best = { s, a: 1, b: 0, u: d.x, v: d.y };
    }
    if (!best) return null;
    for (const r of [.6, .5]) {
      const P = [];
      for (const p of old) { const z = move(best, p); let h = null; for (const q of now) if (q.t === p.t) { const e = Math.hypot(q.x - z.x, q.y - z.y); if (e < r * w && (!h || e < h.e)) h = { e, q }; } if (h) P.push([p, h.q]); }
      if (!P.length) return null;
      const n = P.length, mx = P.reduce((a, [p]) => a + p.x, 0) / n, my = P.reduce((a, [p]) => a + p.y, 0) / n, nx = P.reduce((a, [, q]) => a + q.x, 0) / n, ny = P.reduce((a, [, q]) => a + q.y, 0) / n;
      let a = 1, b = 0;
      if (n > 3) { let c = 0, s = 0, z = 0; for (const [p, q] of P) { const px = p.x - mx, py = p.y - my, qx = q.x - nx, qy = q.y - ny; c += px * qx + py * qy; s += px * qy - py * qx; z += px * px + py * py; } if (z > 9 * w * w) { a = c / z; b = s / z; } }
      best = { a, b, u: nx - a * mx + b * my, v: ny - b * mx - a * my, n };
    }
    return best.a > .7 && best.a < 1.4 ? best : null;
  }
  // 手牌那一排以外、大小合理的牌
  function outside(boxes, own, W, H) {
    const line = own.filter(q => q.line !== false), L = line.length ? line : own, w = mid(L.map(q => q.w)), l = mid(L.map(q => q.l)), mine = new Set(own);
    const o = mid(L.map(q => (q.a % Math.PI + Math.PI) % Math.PI)), up = { x: -Math.cos(o), y: -Math.sin(o) };       // 往牌桌的方向
    const along = (p, q) => Math.abs((p.x - q.x) * up.y - (p.y - q.y) * up.x), high = b => { const n = L.reduce((a, q) => along(b, q) < along(b, a) ? q : a); return (b.x - n.x) * up.x + (b.y - n.y) * up.y; };
    const out = boxes.filter(b => !mine.has(b) && b.t < 34 && b.w > .3 * w && b.w < 1.9 * w && b.p > .3 && high(b) > .8 * l && !Recog.cut(b, W, H));
    return { out, w, up, L };
  }
  // 誰打的：橫躺在左邊的是上家。看不出來就回傳空字串
  function from(b, g, out) {
    const cx = g.L.reduce((a, q) => a + q.x, 0) / g.L.length, cy = g.L.reduce((a, q) => a + q.y, 0) / g.L.length, rx = -g.up.y, ry = g.up.x;
    const pos = q => [(q.x - cx) * rx + (q.y - cy) * ry, (q.x - cx) * g.up.x + (q.y - cy) * g.up.y], [x, y] = pos(b), top = Math.max(...out.map(q => pos(q)[1]), 6 * g.w), dy = y - top / 2 - .4 * g.w;
    const flat = Math.abs(Math.cos(b.a) * g.up.x + Math.sin(b.a) * g.up.y) < .6;
    if (flat && Math.abs(x) > g.w) return x < 0 ? '上家' : '下家';
    if (Math.abs(x) > 4 * g.w && Math.abs(x) > 1.5 * Math.abs(dy)) return x < 0 ? '上家' : '下家';
    return !flat && dy > 1.2 * g.w && Math.abs(x) < 2.5 * g.w ? '對家' : '';
  }
  // 每一幀呼叫一次，回傳這次確定新打出來的牌 [{t, red, who, w}]
  // fixed：讀電腦畫面，牌桌不會晃，不必對齊
  function see(boxes, own, W, H, fixed = false) {
    // 每幀快慢差很多（手機一兩秒、電腦零點幾秒），「不見多久」以時間計：最多一幀算一次
    const tick = performance.now(), step = Math.min(1, (tick - before) / 1000); before = tick;
    frame++; const g = outside(boxes, own, W, H), now = g.out.concat(own).filter(q => q.p > .5), live = T.filter(q => q.away < 40);
    const old = [...live.filter(q => q.ok).map(q => ({ x: q.x, y: q.y, t: q.t, k: q.miss ? 1 : 2.5 })), ...marks];
    let m = old.length && !fixed ? align(old, now, g.w) : null;
    if (fixed) {                                   // 動畫蓋住牌桌時先不看；一直對不上才是換了一局或視窗移動
      const y = mid(g.L.map(q => q.y)), R = T.filter(q => q.ok && !q.miss), same = R.filter(q => now.some(b => Math.hypot(b.x - q.x, b.y - q.y) < .6 * q.w)).length;
      if (row && (Math.abs(row.y - y) > .5 * g.w || Math.abs(row.w / g.w - 1) > .15) || R.length > 2 && same < R.length * .35) { bad ||= tick; if (tick - bad < 1500) return []; reset(); } else bad = 0;
      row = { y, w: g.w };
    } else if (old.length && (!m || m.n < Math.min(4, old.length * .35))) { reset(); m = null; }                    // 鏡頭移開了：重新記一次，不當成新打的牌
    marks = own.map(q => ({ x: q.x, y: q.y, t: q.t, k: 1 }));
    if (m) { for (const q of T) Object.assign(q, move(m, q), { w: q.w * m.a }); for (const q of spots) Object.assign(q, move(m, q)); }
    const free = new Set(T), P = []; g.out.forEach((b, i) => T.forEach(q => { const d = Math.hypot(b.x - q.x, b.y - q.y) / Math.min(b.w, q.w); if (d < .6) P.push([d + (b.t === q.t ? 0 : .2), b, q]); }));
    const done = new Set(), news = []; P.sort((a, b) => a[0] - b[0]);
    const put = (q, b) => {
      // back：原本一直看得到、消失很久後又出現
      const back = q.ok && q.away > 8 && q.t === b.t && q.hits > 6 && q.hits / (frame - q.first - q.miss) > .8; Object.assign(q, { x: b.x, y: b.y, w: b.w, l: b.l, a: b.a, miss: 0, away: 0 }); q.hits++;
      if (q.ok && b.t !== q.t && b.p > .7) { q.odd = q.odd?.t === b.t ? { t: b.t, n: q.odd.n + 1 } : { t: b.t, n: 1 }; if (q.odd.n > 2) { Object.assign(q, { t: b.t, red: b.red, base: false, born: frame, fire: 'new', odd: null, hits: 3, p: b.p }); news.push(q); } }
      else if (q.ok) { q.odd = null; if (back) { q.born = frame; q.fire = 'new'; news.push(q); } }
      else { const v = q.v; v.set(b.t, (v.get(b.t) || 0) + b.p); q.sum++; const [t, s] = [...v].sort((x, y) => y[1] - x[1])[0]; q.t = t; q.p = s / q.sum; if (b.t === t) q.red = b.red; if (tick - q.at > 200 && (q.sum > (t === 33 ? 2 : 1) && q.p >= .78 || q.sum > 3 && q.p >= .6 || q.sum > 5 && q.p >= .4)) { q.ok = true; if (!q.base && (q.p >= .6 || t === 33)) { q.fire = 'new'; news.push(q); } } }
    };
    for (const [, b, q] of P) if (!done.has(b) && free.has(q)) { done.add(b); free.delete(q); put(q, b); }
    for (const q of free) { q.miss++; q.away += step; }
    for (const b of g.out) if (!done.has(b) && b.p > .4) { const q = { v: new Map(), sum: 0, hits: 0, miss: 0, away: 0, at: tick, born: frame, first: frame, base: base > 0 || tick < till || spots.some(s => s.n > 1 && Math.hypot(s.x - b.x, s.y - b.y) < .7 * b.w), ok: false, w: b.w }; T.push(q); put(q, b); }
    if (base) base--;
    // 頭像、圖示常常時有時無：同一個地方閃兩次以上，之後再出現也不當成有人打牌
    for (const q of T) if (q.miss === 1 && !q.ok) { const s = spots.find(s => Math.hypot(s.x - q.x, s.y - q.y) < .7 * q.w); if (s) s.n++; else spots.push({ x: q.x, y: q.y, n: q.base ? 2 : 1 }); }
    spots = spots.slice(-60); T = T.filter(q => q.ok ? q.away < 60 : q.miss < 2);
    // 一次多出整組的是別人吃碰亮的牌，不是打出來的；旁邊還有沒看清楚的就先等一下
    const out = [], near = (a, b) => a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 1.7 * Math.max(a.w, b.w), young = T.filter(q => frame - q.born < 7 && !q.base && !q.miss);
    for (const q of T.filter(q => q.fire === 'new')) {
      if (q.miss > 3) { q.fire = 0; continue; }
      if (young.some(z => !z.ok && near(z, q)) && frame - q.born < 6) continue;
      let set = [q]; for (let i = 0; i < 3; i++) for (const z of young) if (!set.includes(z) && set.some(s => near(s, z))) set.push(z);
      q.fire = 0; if (set.length > 2) { set.forEach(z => { z.fire = 0; }); continue; }
      const at = performance.now(); fired = fired.filter(f => at - f.at < (fixed ? 4000 : 10000));
      // 同一張先放大顯示、再飛進牌河：只算一次
      const same = fired.find(f => f.t === q.t && f.q !== q && !f.used && (f.q.miss || f.q.w / q.w > 1.2 || q.w / f.q.w > 1.2 || near(f.q, q)));
      if (same) { same.used = fixed; continue; }         // 再下一張同樣的牌就是別人打的
      fired.push({ t: q.t, q, at }); out.push({ t: q.t, red: q.red, who: from(q, g, g.out), w: q.w, q });
    }
    return out;
  }
  // 牌桌上看得到幾張：放大顯示的那張和牌河裡的是同一張，不重複算
  function counts() {
    const l = T.filter(q => q.ok && !q.miss && q.hits > 2), c = Array(34).fill(0); if (!l.length) return c;
    const w = mid(l.map(q => q.w)); for (const q of l) if (q.w < 1.35 * w || l.length < 4) c[q.t]++; return c;
  }
  return { see, reset, counts, all: () => T, busy: () => T.some(q => !q.ok && !q.base && !q.miss) || T.some(q => q.fire), size: () => T.filter(q => q.ok && !q.miss).length, list: () => T.filter(q => q.ok && !q.miss), last: () => fired.at(-1) };
})();
