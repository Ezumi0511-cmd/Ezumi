// 電腦版（雀魂四人桌）：桌上的牌分別是誰的。視角固定，所以看位置就知道
// 牌河每排六張，第三排放不下會一直往外排；立直宣告的那張橫著放；副露在各家的右手邊
const Seats = (() => {
  const mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1], upright = b => Math.abs(Math.sin(b.a)) > .72;
  //          自己               下家               對家               上家          [左, 右, 上, 下]
  const RIVER = [[.385, .72, .495, .725], [.592, .74, .13, .52], [.28, .6, .125, .275], [.262, .408, .245, .62]];
  const MELD = [null, [.785, .925, .02, .93], [.18, .53, 0, .085], [.035, .135, .33, .9]];
  // 排成各家出牌的順序。row：離中央第幾排；along：同一排裡的先後
  const ORDER = [q => [q.v, q.u], q => [q.u, -q.v], q => [-q.v, -q.u], q => [-q.u, q.v]];
  const inside = (q, [a, b, c, d]) => q.u > a && q.u < b && q.v > c && q.v < d;
  // 橫放的牌（立直）。白、一筒橫看直看都一樣，辨識模型分不出方向，所以要看長寬比：直放與橫放差很多
  const side = (q, who) => { const a = Math.log(q.long * 16 / (q.tall * 9)); return q.up === !!(who % 2) && (who % 2 ? a < -.13 : a > .42); };
  function rows(l, who) {
    if (!l.length) return []; const far = who % 2 ? q => q.long * .5 : q => q.tall * .5;
    // 透視會讓左右兩家的直排微斜，用同一排相鄰的牌接起來
    const P = l.map(q => ({ q, r: ORDER[who](q)[0], s: ORDER[who](q)[1] })).sort((a, b) => a.r - b.r), out = [];
    for (const p of P) { const near = out.map(R => [R, R.reduce((a, z) => Math.abs(z.s - p.s) < Math.abs(a.s - p.s) ? z : a)]).filter(([, z]) => Math.abs(z.r - p.r) < far(p.q)).sort((a, b) => Math.abs(a[1].r - p.r) - Math.abs(b[1].r - p.r))[0]; near ? near[0].push(p) : out.push([p]); }
    return out.sort((a, b) => a.reduce((s, p) => s + p.r, 0) / a.length - b.reduce((s, p) => s + p.r, 0) / b.length).map(R => R.sort((a, b) => a.s - b.s).map(p => p.q));
  }
  /* 回傳 {rivers: [自己,下家,對家,上家]（牌的編號，照順序）, ri: 誰立直, foes: [下家,對家,上家] 的副露} */
  function split(boxes, W, H) {
    const h = W * 9 / 16, y0 = Math.max(0, H - h), B = boxes.filter(q => q.t < 34 && q.p > .5).map(q => { const c = Math.abs(Math.cos(q.a)), s = Math.abs(Math.sin(q.a)); return { q, t: q.t, red: q.red, u: q.x / W, v: (q.y - y0) / h, long: (q.l * c + q.w * s) / W, tall: (q.l * s + q.w * c) / h, up: upright(q) }; });
    const R = RIVER.map((z, who) => rows(B.filter(q => inside(q, z)), who)), ri = R.map((l, who) => l.flat().some(q => side(q, who)));
    const rivers = R.map(l => l.flat().map(q => q.t)), foes = MELD.slice(1).map((z, i) => melds(B.filter(q => inside(q, z)), i + 1));
    for (const m of foes.flat()) if (m.k === 'akong' && rivers.some(l => l.includes(m.t))) m.k = 'pon';          // 橫放的那張沒認到的碰
    return { rivers, ri, foes, rows: R };
  }
  // 一長排的副露切成一組一組。叫來的那張橫著放，暗槓只露中間兩張
  function melds(l, who) {
    l = l.map(q => ({ ...q, s: who === 2 ? q.u : q.v })).sort((a, b) => a.s - b.s); const memo = new Map();
    const go = i => {
      if (i >= l.length) return { n: 0, l: [] }; if (memo.has(i)) return memo.get(i); let b = go(i + 1); b = { n: b.n + 3, l: b.l };          // 對不上的牌跳過
      const put = (k, m, cost = 0) => { const r = go(i + k), n = r.n + cost; if (n < b.n) b = { n, l: [m, ...r.l] }; }, t = l.slice(i, i + 4).map(q => q.t), s = t.slice(0, 3).sort((x, y) => x - y);
      if (t.length > 3 && t.every(x => x === t[0])) put(4, { k: 'kong', t: t[0] });
      if (s.length > 2) { if (s[0] === s[2]) put(3, { k: 'pon', t: s[0] }); else if (s[2] < 27 && s[1] === s[0] + 1 && s[2] === s[0] + 2 && (s[0] / 9 | 0) === (s[2] / 9 | 0)) put(3, { k: 'chi', t: s[0] }); }
      if (t.length > 1 && t[0] === t[1]) put(2, { k: 'akong', t: t[0] }, 1);
      memo.set(i, b); return b;
    };
    return go(0).l.slice(0, 4);
  }
  return { split, RIVER, MELD };
})();
