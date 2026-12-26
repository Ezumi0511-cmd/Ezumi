// 日麻的「大牌」打法：每條路線都估「和牌率 × 點數」，選平均得點最高的。只求和牌的打法在 engine.js
const Big = (() => {
  const E = Engine, R = Riichi, five = t => t < 27 && t % 9 === 4, suit = t => t / 9 | 0;
  const full = Array(34).fill(4);
  let OUT = 53, RON = 2.05, RON_RIICHI = 1.85, SEATS = 4;                    // 看不到又摸不到的張數、每巡看得到幾張；三人時會換
  // h：{c, melds, seen, mine, dora, red, x}。red：每門赤五 0 沒有、1 在手牌、2 在副露
  const redsOf = (h, c) => h.x.red ? h.red.filter((r, s) => r === 2 || r === 1 && c[s * 9 + 4]).length : 0;
  const plain = x => ({ ...x, tsumo: false, riichi: 0, ippatsu: false, last: false, rinshan: false, chankan: false, special: '' });
  // c 已含和的牌
  function score(h, c, win, riichi) { const r = R.score({ c, melds: h.melds, win, red: redsOf(h, c), dora: h.dora, ura: [] }, { ...h.xp, riichi: riichi ? 1 : 0 }); return r.ok && !r.none ? { pts: R.payments(r, h.xp).points, r } : null; }
  const worth = (h, t) => h.dora.filter(i => R.doraOf(i) === t).length + (five(t) && h.x.red && h.red[suit(t)] === 1 && h.c[t] === 1 ? 1 : 0);

  /* ---------- 路線 ---------- */
  function routes(h, c, lim) {
    const { melds, x } = h, sets = 4 - melds.length, closed = R.isClosed(melds), out = [{ id: 'fast', fn: R.needFn(melds, x), far: 0 }], put = (id, fn, far = 2) => out.push({ id, fn, far });
    const su = [...new Set(melds.filter(m => m.t < 27).map(m => suit(m.t)))], honor = melds.some(m => m.t > 26), best = (l, f) => l.map(v => [f(v)(c, lim), v]).sort((a, b) => a[0] - b[0])[0][1];
    if (su.length < 2) for (let s = 0; s < 3; s++) if (!su.length || su[0] === s) {
      put('mixed' + s, (d, l) => E.need(d, l, sets, { suit: s })); if (!honor) put('pure' + s, (d, l) => E.need(d, l, sets, { suit: s, noHonor: true }), 3);
    }
    if (melds.every(m => m.k !== 'chi')) put('pons', (d, l) => E.need(d, l, sets, { pons: true }));
    if (!melds.length) { put('pairs', R.needPairs, 1); put('kokushi', R.needKokushi, 3); }
    if (melds.every(m => E.meldTiles(m).every(t => !R.isYao(t))) && (closed || x.kuitan)) put('simple', (d, l) => E.need(d, R.simpleLim(l), sets, { noHonor: true }), 1);
    if (melds.every(m => E.meldTiles(m).some(R.isYao))) put('yao', (d, l) => E.need(d, l, sets, { yao: true }));
    const chi = t => ({ k: 'chi', t }), with3 = g => { const m = R.missing(melds, g); return (d, l) => R.forced(d, l, sets, m); };
    const three = a => with3([chi(a), chi(a + 9), chi(a + 18)]), line = s => with3([chi(s), chi(s + 3), chi(s + 6)]);
    put('three', three(best([0, 1, 2, 3, 4, 5, 6], three))); put('line', line(best([0, 9, 18], line)));
    const dr = [31, 32, 33], have = t => melds.some(m => m.t === t) ? 3 : Math.min(3, c[t]); if (dr.reduce((a, t) => a + have(t), 0) > 5) put('dragons', with3(dr.map(t => ({ k: 'pon', t }))), 3);
    return out;
  }

  /* ---------- 點數：照路線把牌補完幾次，用真正的算點 ---------- */
  let seed = 1; const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  function fill(h, c0, rem0, fn) {
    const c = c0.slice(), rem = rem0.slice(), way = []; let n = fn(c, E.limits(c, rem));
    for (let k = 0; k < 9 && n < 9; k++) {
      const lim = E.limits(c, rem), l = []; let sum = 0;
      for (let t = 0; t < 34; t++) if (rem[t]) { c[t]++; if (fn(c, lim) < n) { l.push(t); sum += rem[t]; } c[t]--; }
      if (!sum) return null;
      let v = rnd() * sum, t = l[0]; for (const q of l) { t = q; if ((v -= rem[q]) < 0) break; }
      c[t]++; rem[t]--; n--; way.push(sum);
      if (!n) return { c, win: t, way };
      let cut = -1, low = 99; for (let d = 0; d < 34; d++) if (c[d]) { c[d]--; const m = fn(c, E.limits(c, rem)); c[d]++; const z = m * 100 + worth(h, d) * 10 - (d > 26 ? 5 : Math.abs(d % 9 - 4)); if (cut < 0 || z < low) { low = z; cut = d; } }
      c[cut]--;
    }
    return null;
  }
  // 一步一步湊到和的機率。way：每一步的進張數
  const HAZ = .06, WIDE = 1.35;                    // 補牌時沒有挑進張最多的打法，實際會再寬一些
  function chain(way, U, T) {
    const last = Math.min(.95, way.at(-1) * RON / U); let f = Array.from({ length: T + 1 }, (_, t) => { const q = (1 - last) * (1 - HAZ); return t ? last * (1 - q ** t) / (1 - q) : 0; });
    for (let i = way.length - 2; i >= 0; i--) { const p = Math.min(.95, way[i] * (i ? WIDE : 1) / U), g = [0]; for (let t = 1; t <= T; t++) { let s = 0, k = 1; for (let j = 1; j <= t; j++) { s += k * p * (1 - HAZ) * f[t - j]; k *= (1 - p) * (1 - HAZ); } g.push(s); } f = g; }
    return f[T];
  }
  // 抽 K 種補完的結果。c 是 14 張時先打掉一張不退步的
  function draws(h, c, rem, fn, closed, K) {
    seed = 7; const out = [], n = c.reduce((a, b) => a + b, 0) % 3, need = fn(c, E.limits(c, rem)), l = [];
    if (n === 2) for (let t = 0; t < 34; t++) if (c[t]) { c[t]--; if (fn(c, E.limits(c, rem)) <= need) l.push(t); c[t]++; }
    for (let i = 0; i < K; i++) { const d = c.slice(); if (n === 2) { if (!l.length) break; d[l[rnd() * l.length | 0]]--; } const f = fill(h, d, rem, fn); if (!f) continue; const s = score(h, f.c, f.win, closed); out.push({ ...f, pts: s ? s.pts : 0, yaku: s ? s.r.yaku.map(y => y[0]) : [] }); }
    return out;
  }
  // 把抽樣合起來。first：這一手實際的進張數
  function mix(l, rem, first) {
    const [U, T] = E.turns(rem, { out: OUT, seats: SEATS }), seen = new Map(); let sum = 0, win = 0;
    for (const f of l) { sum += f.pts; win += chain(first ? [first, ...f.way.slice(1)] : f.way, U, T); for (const y of f.yaku) seen.set(y, (seen.get(y) || 0) + 1); }
    const n = l.length || 1; return { far: win / n, pts: sum / n, yaku: [...seen].filter(([, k]) => k * 2 > n).map(([y]) => y) };
  }
  const value = (h, c, rem, fn, closed, K) => mix(draws(h, c, rem, fn, closed, K), rem);
  // 聽牌：每張待牌直接算點，比較立直和不立直
  function ready(h, c, rem, a, out, o) {
    const closed = R.isClosed(h.melds), l = a.list.filter(q => q.n), free = !l.some(q => q.t === out || h.mine[q.t]), sum = f => l.reduce((s, q) => s + f(q), 0), names = new Map();
    const pt = (q, ri) => { const d = c.slice(); d[q.t]++; const s = score(h, d, q.t, ri); if (s && ri === closed) for (const [y] of s.r.yaku) names.set(y, (names.get(y) || 0) + q.n); return s ? s.pts : 0; };
    const way = (ri, k) => { const p = l.map(q => [q.n, pt(q, ri)]), x = p.reduce((s, [n, v]) => s + n * (v && free ? k : 1), 0), w = E.chance(x, rem, o); let v = p.reduce((s, [n, v]) => s + n * (v && free ? k : 1) * (v || (closed ? 1000 : 0)), 0) / (x || 1); return { win: w, pts: v, ev: w * v }; };
    const count = sum(q => q.n), dama = way(false, RON), ri = closed ? way(true, RON_RIICHI) : null, go = !!ri && (h.x.riichi || ri.ev - 60 > dama.ev), b = go ? ri : dama;       // 立直要先押 1000 點，沒和就收不回來
    return { ...b, need: 1, count, list: a.list, vs: ri && !h.x.riichi ? { riichi: ri.win, dama: dama.win, go, free, yaku: 1 } : null, yaku: [...names].filter(([y, n]) => n * 2 > count && (go || y !== '立直')).map(([y]) => y) };
  }

  // 一手 13 張：最好的路線。cut：這一手是打掉哪張來的
  const opt = (h, fn) => ({ total: 4, out: OUT, seats: SEATS, fn, ron: (c, l) => l.some(a => h.mine[a.t]) ? 1 : RON });
  const better = (a, b) => !b || a.ev > b.ev + 1e-9;
  function hold(h, c, rem, L, out = -1, b = null, K = 10) {
    const closed = R.isClosed(h.melds), sets = 4 - h.melds.length, lim = E.limits(c, rem);
    for (const r of L) {
      const n = r.fn(c, lim); if (n > r.top) continue;
      const o = opt(h, r.fn), q = n > 1 && value(h, c, rem, r.fn, closed, K); if (q && b && q.far * q.pts * 1.6 < b.ev) continue;          // 差太多就不必細算
      const a = n === 2 ? E.assess(c, rem, sets, o, false) : E.accepts(c, rem, sets, o); if (!a.count) continue;
      const v = n === 1 ? ready(h, c, rem, a, out, o) : { need: n, count: a.count, list: a.list, win: a.win, wait: a.wait, ...q };
      if (n > 2) v.win = v.far;
      if (n > 1) v.ev = v.win * v.pts; v.id = r.id; if (better(v, b)) b = v;
    }
    return b;
  }
  const prep = h => { h.xp = plain(h.x); [OUT, RON, RON_RIICHI, SEATS] = R.isThree() ? [40, 1.7, 1.55, 3] : [53, 2.05, 1.85, 4]; return E.remain(h.c, h.melds, h.seen); };
  // 只留離得夠近的路線
  function near(h, c, rem) { const lim = E.limits(c, rem), L = routes(h, c, lim); for (const r of L) r.n = r.fn(c, lim); const n = L[0].n < 9 ? L[0].n : Math.min(...L.map(r => r.n)); return L.filter(r => r.n < 7 && r.n <= n + r.far).map(r => ({ ...r, top: r.n })); }

  // 14 張：每種打法，平均得點最高的排第一
  const SURE = 1.1;                                // 大牌要明顯划算才追，免得被抽樣誤差騙
  function cuts(h, ban) {
    const rem = prep(h), c = h.c.slice(), sets = 4 - h.melds.length, closed = R.isClosed(h.melds), L = near(h, c, rem), out = new Map();
    const F = E.discards(h.c, h.melds, h.seen, { ...opt(h, R.needFn(h.melds, h.x)), keep: t => worth(h, t), ban }), low = F[0] ? F[0].need : 99;
    const put = (t, v) => { v.ev = v.ev ?? v.win * v.pts; if (!out.has(t) || v.ev * (v.id === 'fast' ? SURE : 1) > out.get(t).ev * (out.get(t).id === 'fast' ? SURE : 1)) out.set(t, { ...v, t }); };
    for (const r of L) {
      const fast = r.id === 'fast', S = Math.max(1, r.n) > 1 || fast && low > 1 ? draws(h, c, rem, r.fn, closed, fast ? 16 : 10) : [], l = [];
      if (fast) for (const f of F) { if (f.need <= low) l.push({ t: f.t, f, k: f.win }); }
      else for (let t = 0; t < 34; t++) if (c[t] && !ban?.includes(t)) { c[t]--; if (r.fn(c, E.limits(c, rem)) <= Math.max(1, r.n)) l.push({ t, k: E.accepts(c, rem, sets, opt(h, r.fn)).count + (worth(h, t) ? -.5 : 0) }); c[t]++; }
      l.sort((a, b) => b.k - a.k);
      for (const { t, f } of l.slice(0, fast ? 7 : 3)) {
        c[t]--; const n = fast ? f.need : Math.max(1, r.fn(c, E.limits(c, rem))), a = f || E.accepts(c, rem, sets, opt(h, r.fn));
        if (a.count) {
          if (n === 1) put(t, { ...ready(h, c, rem, a, t, opt(h, r.fn)), id: r.id });
          else { let fit = S.filter(q => q.c[t] <= c[t]); if (fit.length < 3) fit = draws(h, c, rem, r.fn, closed, 6); const m = mix(fit, rem, a.count), w = fast ? f.win : n === 2 ? E.assess(c, rem, sets, opt(h, r.fn), false).win : m.far; put(t, { need: n, count: a.count, list: a.list, wait: a.wait, win: w, pts: m.pts, yaku: m.yaku, id: r.id }); }
        }
        c[t]++;
      }
    }
    return [...out.values()].sort((a, b) => b.ev * (b.id === 'fast' ? SURE : 1) - a.ev * (a.id === 'fast' ? SURE : 1));
  }
  // 13 張等牌
  function wait(h) { const rem = prep(h), L = near(h, h.c, rem); return hold(h, h.c.slice(), rem, L); }
  // 別人打出 t：叫了之後的平均得點
  function claims(h, t, left, pass) {
    const out = [], call = (k, low, use) => {
      const c = h.c.slice(); for (const u of use) if (--c[u] < 0) return;
      const ms = [...h.melds, { k, t: low }], g = { ...h, c, melds: ms }, red = h.red.slice(); if (five(t) && h.hotRed) red[suit(t)] = 2; g.red = red;
      if (k === 'kong') { const v = wait(g); if (v) out.push({ ...v, k, low }); return; }
      const ban = k === 'chi' ? [t, low === t ? t + 3 : low + 2 === t ? t - 3 : t].filter(q => q >= 0 && suit(q) === suit(t)) : [t], b = cuts(g, ban)[0]; if (b) out.push({ ...b, k, low, cut: b.t });
    };
    if (h.melds.length < 4) { call('pon', t, [t, t]); call('kong', t, [t, t, t]); if (left && t < 27) for (let low = t - 2; low <= t; low++) if (low >= 0 && suit(low) === suit(t) && low % 9 < 7) call('chi', low, [low, low + 1, low + 2].filter(q => q !== t)); }
    pass = pass || wait(h) || { ev: 0, win: 0, pts: 0, need: 9, count: 0, list: [] };
    return [...out, { ...pass, k: 'pass' }].sort((a, b) => b.ev * (b.k === 'pass' ? 1.05 : 1) - a.ev * (a.k === 'pass' ? 1.05 : 1));
  }
  // 三人麻將，14 張裡有北：要不要拔。拔了多一番又補一張，除非北正好有用（雀頭，或已經有十種以上么九牌想湊國士），那就比平均得點
  function north(h, ban) {
    const c = h.c.slice(), far = !h.melds.length && c.filter((n, t) => n && R.isYao(t)).length < 10, fn = far ? (c, l) => Math.min(E.need(c, l, 4), R.needPairs(c, l)) : R.needFn(h.melds, h.x), lim = E.limits(c, prep(h)), n = fn(c, lim); if (!c[30] || !n) return false;
    c[30]--; if (fn(c, lim) <= n) return true;
    const a = wait({ ...h, c, x: { ...h.x, kita: (h.x.kita || 0) + 1 } }), b = cuts(h, ban)[0]; return !b || !!a && a.ev * 1.15 > b.ev;
  }
  /* 三人麻將的防守：有人立直時，每張牌會放銃的機率（現物、筋、字牌、么九分開估）。foes：[{river, ri}]；rem 是還沒看到的張數 */
  function danger(t, foes, rem) {
    let ok = 1; for (const f of foes) if (f.ri && !f.river.includes(t)) {
      const has = q => f.river.includes(q), n = t % 9;
      ok *= 1 - (t > 26 ? [.005, .02, .045, .06, .06][rem[t]] : n === 0 || n === 8 ? has(n ? t - 3 : t + 3) ? .025 : .07 : (n < 3 ? has(t + 3) : n > 5 ? has(t - 3) : has(t - 3) && has(t + 3)) ? .05 : n < 3 && has(t + 3) || n > 5 && has(t - 3) ? .05 : n === 1 || n === 7 ? .1 : .13);
    }
    return 1 - ok;
  }
  const LOSS = 7500;                               // 放銃平均要付的點數
  // 攻守合併：平均得點減去放銃的損失。沒有人立直時和 cuts 一樣
  function safe(h, D, foes, ban) {
    if (!foes.some(f => f.ri)) return D; const rem = E.remain(h.c, h.melds, h.seen), at = new Map(D.map(d => [d.t, d])), L = [];
    for (let t = 0; t < 34; t++) if (h.c[t] && !ban?.includes(t)) { const d = at.get(t) || { t, need: 9, count: 0, list: [], win: 0, pts: 0, ev: 0, id: 'fold' }; d.risk = danger(t, foes, rem); d.net = d.ev - d.risk * LOSS; L.push(d); }
    return L.sort((a, b) => b.net - a.net);
  }
  // 給人看的目標：由補完的牌決定，太遠時用路線的名字
  const NAMES = { mixed: '混一色', pure: '清一色', pons: '對對和', pairs: '七對子', kokushi: '國士無雙', simple: '斷么九', yao: '全帶么九', three: '三色同順', line: '一氣通貫', dragons: '大三元' };
  function label(v) { const l = (v.yaku || []).filter(y => !/立直|平和|一盃口/.test(y)); return (l.length ? l.slice(0, 2) : [NAMES[(v.id || '').replace(/\d/, '')] || (v.yaku || [])[0] || '先求和']).join('・'); }
  return { cuts, wait, claims, north, danger, safe, score, value, prep, label };
})();
