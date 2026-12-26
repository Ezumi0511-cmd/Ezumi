// 台灣 16 張麻將引擎：進張計算、出牌建議、吃碰判斷、算台。
// 牌的編號：0-8 萬、9-17 筒、18-26 條、27-30 東南西北、31-33 中發白；花牌另用 0-7（春夏秋冬梅蘭菊竹，菊 3 竹 4 與牌面數字一致）。
const Engine = (() => {
  const INF = 99, SETS = 5;
  const NUM = '一二三四五六七八九', HON = '東南西北中發白', FLO = '春夏秋冬梅蘭菊竹';
  const name = t => t < 27 ? NUM[t % 9] + '萬筒條'[t / 9 | 0] : HON[t - 27];

  /* ---------- 還差幾張才胡（精確值） ---------- */
  // 每一門花色算出 table[m * 2 + p]：湊出 m 組面子、p 個眼，最少要補幾張。
  const memo = new Map();
  // mode：n 一般、p 只准刻子、y 每組都要帶么九（日麻的全帶）
  function suitTable(c, lim, o, mode = 'n') {
    let key = mode === 'n' ? 0 : mode === 'p' ? 1 : 2;       // 用數字當鍵，比字串快很多
    for (let i = 0; i < 9; i++) key = key * 25 + c[o + i] * 5 + lim[o + i];
    const hit = memo.get(key);
    if (hit) return hit;
    const at = (a, b, m, p) => ((a * 5 + b) * 6 + m) * 2 + p;
    let cur = new Uint8Array(300).fill(INF);
    cur[0] = 0;
    for (let i = 0; i < 9; i++) {
      const nxt = new Uint8Array(300).fill(INF), have = c[o + i], max = lim[o + i];
      const runs = mode === 'p' || i > 6 || (mode === 'y' && i % 6) ? 0 : 4, same = mode !== 'y' || i % 8 === 0 ? 2 : 1;
      for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) for (let m = 0; m <= SETS; m++) for (let p = 0; p < 2; p++) {
        const v = cur[at(a, b, m, p)];
        if (v === INF) continue;
        for (let n = 0; n <= runs && a + b + n <= max; n++)
          for (let k = 0; k < same; k++) for (let q = 0; q < Math.min(same, 2 - p); q++) {
            const used = a + b + n + 3 * k + 2 * q, sets = m + n + k;
            if (used > max || sets > SETS) continue;
            const j = at(b, n, sets, p + q), cost = v + Math.max(0, used - have);
            if (cost < nxt[j]) nxt[j] = cost;
          }
      }
      cur = nxt;
    }
    const out = cur.slice(0, 12);
    if (memo.size > 60000) memo.clear();
    memo.set(key, out);
    return out;
  }
  const memoH = new Map();
  function honorTable(c, lim) {
    let key = 0; for (let i = 27; i < 34; i++) key = key * 25 + c[i] * 5 + lim[i];
    const hit = memoH.get(key); if (hit) return hit;
    let cur = new Uint8Array(12).fill(INF);
    cur[0] = 0;
    for (let i = 27; i < 34; i++) {
      const nxt = cur.slice();
      for (let m = 0; m <= SETS; m++) for (let p = 0; p < 2; p++) {
        const v = cur[m * 2 + p];
        if (v === INF) continue;
        if (m < SETS && lim[i] >= 3) nxt[m * 2 + 2 + p] = Math.min(nxt[m * 2 + 2 + p], v + Math.max(0, 3 - c[i]));
        if (!p && lim[i] >= 2) nxt[m * 2 + 1] = Math.min(nxt[m * 2 + 1], v + Math.max(0, 2 - c[i]));
      }
      cur = nxt;
    }
    if (memoH.size > 30000) memoH.clear();
    memoH.set(key, cur);
    return cur;
  }
  function join(x, y) {
    const r = new Uint8Array(12).fill(INF);
    for (let i = 0; i < 12; i++) if (x[i] < INF)
      for (let j = 0; j + (i & ~1) < 12; j++) {
        if (y[j] === INF || (i & 1 && j & 1)) continue;
        const k = i + j;
        if (x[i] + y[j] < r[k]) r[k] = x[i] + y[j];
      }
    return r;
  }
  // 嚦咕嚦咕：七對加一刻
  function needLigu(c, lim) {
    let cur = new Uint8Array(16).fill(INF);
    cur[0] = 0;
    for (let i = 0; i < 34; i++) {
      const nxt = cur.slice();
      for (let p = 0; p < 8; p++) for (let t = 0; t < 2; t++) {
        const v = cur[p * 2 + t];
        if (v === INF) continue;
        const put = (n, j) => { if (lim[i] >= n) nxt[j] = Math.min(nxt[j], v + Math.max(0, n - c[i])); };
        if (p < 7) put(2, p * 2 + 2 + t);
        if (p < 6) put(4, p * 2 + 4 + t);
        if (!t) put(3, p * 2 + 1);
      }
      cur = nxt;
    }
    return cur[15];
  }
  // opt.suit：只准用這一門（加字牌）；opt.pons：只准刻子；opt.ligu：允許嚦咕嚦咕
  // opt.fn：由日麻提供的計算方式
  function need(c, lim, sets, opt = {}) {
    if (opt.fn) return opt.fn(c, lim);
    let acc = honorTable(c, lim);
    if (opt.noHonor) { acc = new Uint8Array(12).fill(INF); acc[0] = 0; }
    for (let s = 0; s < 3; s++)
      if (opt.suit === undefined || opt.suit === s) acc = join(acc, suitTable(c, lim, s * 9, opt.pons ? 'p' : opt.yao ? 'y' : 'n'));
    let r = acc[sets * 2 + 1];
    if (opt.ligu && sets === SETS) r = Math.min(r, needLigu(c, lim));
    return r;
  }

  /* ---------- 牌況 ---------- */
  const meldTiles = m => m.k === 'chi' ? [m.t, m.t + 1, m.t + 2] : Array(m.k === 'pon' ? 3 : 4).fill(m.t);
  function remain(c, melds, seen) {
    const r = Array(34).fill(4);
    for (let i = 0; i < 34; i++) r[i] -= c[i] + (seen[i] || 0);
    melds.forEach(m => meldTiles(m).forEach(t => r[t]--));
    return r.map(x => Math.max(0, x));
  }
  const limits = (c, rem) => c.map((n, i) => Math.min(4, n + rem[i]));
  const total = (c, melds) => c.reduce((a, b) => a + b, 0) + melds.length * 3;

  // 16 張：哪些牌能讓手牌前進一步
  function accepts(c, rem, sets, opt) {
    const lim = limits(c, rem), n = need(c, lim, sets, opt), list = [];
    let count = 0;
    for (let t = 0; t < 34; t++) if (rem[t] > 0) {
      c[t]++;
      if (need(c, lim, sets, opt) < n) { list.push({ t, n: rem[t] }); count += rem[t]; }
      c[t]--;
    }
    return { need: n, list, count };
  }
  /* ---------- 估計胡牌率 ----------
     只看能不能胡，不看大小。每巡的機率：自己摸到，加上別人打出來；同時每巡有 HAZ 的機會被別人先胡。
     數字是用來比較打法的估計值，不是精確機率。 */
  const HAZ = .06, RON = 2.05;
  function readyWin(x, U, T) {                    // x：等的張數 × 每巡看得到幾次
    if (T <= 0 || !x) return 0;
    const p = Math.min(.95, x / U), q = (1 - p) * (1 - HAZ);
    return p * (1 - q ** T) / (1 - q);
  }
  function step(f, T, next) { let s = 0, k = 1; for (let t = 1; t <= T; t++) { s += k * f * (1 - HAZ) * next(T - t); k *= (1 - f) * (1 - HAZ); } return s; }
  const TYPICAL = [0, 6, 17, 28, 40, 52, 60, 66];  // 各階段常見的進張數，用來估計還看不到的後段
  function farWin(n, count, U, T) { return n <= 1 ? readyWin(count * RON, U, T) : step(Math.min(.9, count / U), T, r => farWin(n - 1, TYPICAL[Math.min(7, n - 1)], U, r)); }
  const turns = (rem, opt) => { const U = Math.max(1, rem.reduce((a, b) => a + b, 0)); return [U, Math.max(1, Math.min(18, Math.round((U - (opt.out || 64)) / (opt.seats || 4))))]; };
  // 打完牌的手牌（16 或 13 張）：進張與估計胡牌率
  // 聽牌時的胡牌率。x：每張待牌乘上每巡看得到的機會後加總
  const chance = (x, rem, opt = {}) => readyWin(x, ...turns(rem, opt));
  /* 手上有 have 張 t 時，之後別家會打出來的機率。每巡機率由四家模擬牌局擬合（中間牌、一九、字牌分開），是估計值 */
  const OUT = { tw: [[.035, .092, .125], [.023, .028, .044], .007], jp: [[.026, .038, .08], [.02, .03, .039], .01] };
  function appear(t, have, rem, opt = {}) {
    if (!rem[t] || have < 2) return 0;
    const k = OUT[opt.fn ? 'jp' : 'tw'], y = t > 26 ? 2 : t % 9 % 8 ? 0 : 1, h = have > 2 ? y ? k[1][y] : k[2] : k[rem[t] > 1 ? 0 : 1][y];
    return 1 - (1 - h) ** turns(rem, opt)[1];
  }
  // extra：如果現在馬上能多摸一張（槓後補牌），靠這張前進而胡牌的機率
  function assess(c, rem, sets, opt = {}, deep = true) {
    const r = accepts(c, rem, sets, opt), [U, T] = turns(rem, opt), reach = (w, l) => w * (opt.ron ? opt.ron(c, l) : RON);
    if (r.need === 1) { r.win = readyWin(reach(r.count, r.list), U, T); r.extra = r.count / U; }
    else if (r.need === 2) {
      r.win = r.extra = 0; let sum = 0; const memoX = new Map();
      for (const a of r.list) {
        c[a.t]++; rem[a.t]--;
        let x = 0, w = 0;
        for (let d = 0; d < 34; d++) if (c[d]) {
          c[d]--;
          const n = accepts1(c, rem, sets, opt); if (n) { const y = reach(n.count, n.list); if (y > x || !w) { x = y; w = n.count; } }
          c[d]++;
        }
        c[a.t]--; rem[a.t]++;
        if (!memoX.has(x)) memoX.set(x, seriesFor(r.count / U, T, v => readyWin(x, U, v)));
        r.win += a.n / U * memoX.get(x); r.extra += a.n / U * readyWin(x, U, T); sum += a.n * w;
      }
      r.wait = r.count ? sum / r.count : 0;
    } else {
      r.win = farWin(r.need, r.count, U, T); r.extra = r.need > 14 ? 0 : r.count / U * farWin(r.need - 1, TYPICAL[Math.min(7, r.need - 1)], U, T);
      if (r.need === 3 && deep) {                  // 兩進聽：再往下看一層
        r.win = r.extra = 0;
        for (const a of r.list) {
          c[a.t]++; rem[a.t]--;
          let best = 0;
          for (let d = 0; d < 34; d++) if (c[d]) { c[d]--; if (need(c, limits(c, rem), sets, opt) === 2) best = Math.max(best, accepts(c, rem, sets, opt).count); c[d]++; }
          c[a.t]--; rem[a.t]++;
          r.win += a.n / U * seriesFor(r.count / U, T, v => farWin(2, best, U, v)); r.extra += a.n / U * farWin(2, best, U, T);
        }
      }
    }
    // 上面只算自己摸牌；fit 是模擬牌局量出來的校正（之後還能吃碰、換牌型）
    const k = opt.fit?.[r.need]; if (k) { r.win = 1 - (1 - r.win) ** k; r.extra = 1 - (1 - r.extra) ** k; }
    return r;
  }
  function accepts1(c, rem, sets, opt) { return need(c, limits(c, rem), sets, opt) === 1 ? accepts(c, rem, sets, opt) : null; }
  function seriesFor(f, T, next) { let s = 0, k = 1; for (let t = 1; t <= T; t++) { s += k * (1 - HAZ) * next(T - t); k *= (1 - Math.min(.95, f)) * (1 - HAZ); } return s; }

  // 摸牌後：每一種打法的結果，估計胡牌率最高的排第一。value(c, t) 只用來標示台數或點數，不影響排序
  function discards(c0, melds, seen, opt = {}, value) {
    const c = c0.slice(), sets = SETS - melds.length, rem = remain(c, melds, seen), out = [];
    const best = need(c, limits(c, rem), sets, opt), last = Math.max(best, 1);
    for (let t = 0; t < 34; t++) if (c[t] && !(opt.ban && opt.ban.includes(t))) {
      c[t]--; // 打出去的牌拿不回來，所以 rem 不加回
      const n = need(c, limits(c, rem), sets, opt), r = n <= last ? assess(c, rem, sets, opt, false) : { need: n, list: [], count: 0, win: 0 };
      r.t = t;
      if (r.need === 1 && value) for (const a of r.list) Object.assign(a, value(c, a.t));
      c[t]++;
      out.push(r);
    }
    // 胡牌率相同時：先丟價值低的，再丟字牌與靠邊的牌
    const edge = t => t >= 27 ? 9 : Math.abs(t % 9 - 4);
    const order = (a, b) => a.need - b.need || (Math.abs(b.win - a.win) > 1e-9 ? b.win - a.win : 0) || b.count - a.count || (opt.keep ? opt.keep(a.t) - opt.keep(b.t) : 0) || edge(b.t) - edge(a.t);
    out.sort(order);
    if (out[0] && out[0].need === 3) {             // 前幾名再細算一次
      for (const r of out.filter(r => r.need === 3).slice(0, 6)) { c[r.t]--; r.win = 10 + assess(c, rem, sets, opt, true).win; c[r.t]++; }
      out.sort(order); out.forEach(r => { if (r.win >= 10) r.win -= 10; });
    }
    return out;
  }
  // 槓完：先補一張，再打一張
  function afterKong(d, ms, seen, opt) {
    const o = opt.make ? { ...opt, fn: opt.make(ms), fit: opt.fitOf?.(ms) } : opt, rem = remain(d, ms, seen), r = assess(d, rem, SETS - ms.length, o), [U] = turns(rem, o);
    r.win = Math.min(.99, r.extra + (1 - r.count / U) * r.win); return r;
  }
  // 自己的回合能不能槓：手上有四張（暗槓），或碰過又拿到第四張（加槓）
  function kongs(c0, melds, seen, opt = {}) {
    const out = [];
    for (let t = 0; t < 34; t++) if (c0[t]) {
      const d = c0.slice(), i = melds.findIndex(m => m.k === 'pon' && m.t === t); let ms;
      if (c0[t] === 4 && melds.length < (opt.total || SETS)) { d[t] = 0; ms = [...melds, { k: 'akong', t }]; }
      else if (i >= 0) { d[t]--; ms = melds.map((m, j) => j === i ? { ...m, k: 'kong' } : m); }
      if (ms) out.push({ k: i >= 0 ? 'add' : 'akong', t, ...afterKong(d, ms, seen, opt) });
    }
    return out.sort((a, b) => b.win - a.win);
  }
  // 別人打出 t：胡、碰、槓、吃、過
  function claims(c0, melds, seen, t, left, opt, value) {
    const c = c0.slice(), sets = SETS - melds.length, rem = remain(c, melds, seen);
    const pass = assess(c, rem, sets, opt), out = [];
    c[t]++;
    const win = opt.win ? opt.win(c, t) : need(c, c.map(() => 4), sets, opt) === 0;
    c[t]--;
    if (win) out.push({ k: 'win', need: 0, count: 0, list: [] });
    const tryMeld = (k, low, use) => {
      const d = c.slice();
      for (const u of use) if (--d[u] < 0) return;
      const ms = [...melds, { k, t: low }], o = opt.make ? { ...opt, fn: opt.make(ms), fit: opt.fitOf?.(ms), ban: k === 'chi' ? [t, low === t ? t + 3 : low + 2 === t ? t - 3 : t].filter(x => x >= 0 && (x / 9 | 0) === (t / 9 | 0)) : [t] } : opt;
      if (k === 'kong') out.push({ k, low, ...afterKong(d, ms, seen, opt) });
      else { const b = discards(d, ms, seen, o, value && value(ms))[0]; if (b) out.push({ k, low, ...b, cut: b.t }); }
    };
    if (melds.length < (opt.total || SETS)) {
      tryMeld('pon', t, [t, t]);
      tryMeld('kong', t, [t, t, t]);
      if (left && t < 27) for (let low = t - 2; low <= t; low++)
        if (low >= 0 && (low / 9 | 0) === (t / 9 | 0) && low % 9 <= 6)
          tryMeld('chi', low, [low, low + 1, low + 2].filter(x => x !== t));
    }
    out.push({ k: 'pass', ...pass });
    // 只比估計胡牌率；差不多時不叫牌，留著門清比較靈活
    const val = x => x.k === 'win' ? 9 : x.win + (x.k === 'pass' ? .01 : 0);
    const pick = out.slice().sort((a, b) => val(b) - val(a))[0];
    return { options: out, pick };
  }
  // 大牌路線：離湊一色、清一色、碰碰胡還差幾張
  function routes(c, melds, seen) {
    const lim = limits(c, remain(c, melds, seen)), sets = SETS - melds.length, out = [];
    const suits = new Set(melds.filter(m => m.t < 27).map(m => m.t / 9 | 0)), honor = melds.some(m => m.t >= 27);
    if (suits.size < 2) for (let s = 0; s < 3; s++) if (!suits.size || suits.has(s)) {
      const mix = need(c, lim, sets, { suit: s }), pure = honor ? INF : need(c, lim, sets, { suit: s, noHonor: true });
      out.push({ id: 'mixed', label: '萬筒條'[s] + '子湊一色', need: mix });
      if (pure < INF) out.push({ id: 'pure', label: '萬筒條'[s] + '子清一色', need: pure });
    }
    if (!melds.some(m => m.k === 'chi')) out.push({ id: 'pons', label: '碰碰胡', need: need(c, lim, sets, { pons: true }) });
    return out;
  }

  /* ---------- 算台 ---------- */
  // 各地台數不同，全部可在頁面修改；0 代表不計。
  const RULES = [
    ['dealer', '莊家', 1, '莊家胡牌、放槍或被自摸'], ['streak', '連莊拉莊', 2, '每連一次加計的台數'],
    ['closed', '門清', 1, '沒有吃碰明槓，胡別人的牌'], ['self', '自摸', 1, '自己摸到胡牌'],
    ['closedSelf', '門清自摸', 3, '已包含門清與自摸'], ['round', '圈風', 1, '圈風刻子'], ['seat', '門風', 1, '門風刻子'],
    ['dragon', '三元牌', 1, '中、發、白每一刻'], ['flower', '花牌', 1, '對到自己門風的花，每張'],
    ['flowerKong', '花槓', 2, '春夏秋冬或梅蘭菊竹收齊'], ['single', '獨聽', 1, '只聽一種牌'],
    ['last', '海底撈月', 1, '摸最後一張自摸'], ['lastRon', '河底撈魚', 1, '胡最後一張打出的牌'],
    ['kongDraw', '槓上開花', 1, '補牌自摸'], ['robKong', '搶槓', 1, '胡別人加槓的牌'],
    ['allRuns', '平胡', 2, '五組順子、無字無花、雙頭聽、非自摸'], ['halfBeg', '半求人', 1, '全部吃碰，單吊自摸'],
    ['allBeg', '全求人', 2, '全部吃碰，單吊胡別人的牌'], ['anko3', '三暗刻', 2, ''], ['anko4', '四暗刻', 5, ''], ['anko5', '五暗刻', 8, ''],
    ['pons', '碰碰胡', 4, '五組刻子'], ['mixed', '湊一色', 4, '一門花色加字牌'], ['smallDragon', '小三元', 4, '不另計三元牌'],
    ['pure', '清一色', 8, ''], ['bigDragon', '大三元', 8, '不另計三元牌'], ['smallWind', '小四喜', 8, '不另計圈風門風'],
    ['bigWind', '大四喜', 16, '不另計圈風門風'], ['honors', '字一色', 16, '不另計碰碰胡'],
    ['flower8', '八仙過海', 8, '八張花收齊'], ['flower7', '七搶一', 8, '七張花搶第八張'], ['ligu', '嚦咕嚦咕', 8, '七對加一刻'],
    ['earthReady', '地聽', 4, ''], ['skyReady', '天聽', 8, ''], ['human', '人胡', 16, ''], ['earth', '地胡', 16, ''], ['heaven', '天胡', 24, ''],
    ['plain', '無字無花', 0, '部分牌局計 2 台'],
  ].map(([id, name, tai, note]) => ({ id, name, tai, note }));

  function decompose(c0) {
    const c = c0.slice(), out = [];
    const walk = (i, sets, pair) => {
      while (i < 34 && !c[i]) i++;
      if (i === 34) { if (pair !== null) out.push({ pair, sets: sets.slice() }); return; }
      if (pair === null && c[i] >= 2) { c[i] -= 2; walk(i, sets, i); c[i] += 2; }
      if (c[i] >= 3) { c[i] -= 3; sets.push({ k: 'pon', t: i }); walk(i, sets, pair); sets.pop(); c[i] += 3; }
      if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ k: 'chi', t: i }); walk(i, sets, pair); sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
      }
    };
    walk(0, [], null);
    return out;
  }
  // h: {c, melds, flowers[8], win}；x: {self, round, seat, dealer, streak, last, kongDraw, robKong, special, seeAll, ligu, tai{}, skip{}}
  function score(h, x) {
    const taiOf = id => x.tai && x.tai[id] !== undefined ? x.tai[id] : RULES.find(r => r.id === id).tai;
    const ruleName = id => RULES.find(r => r.id === id).name;
    const fl = h.flowers.map(Boolean), nf = fl.filter(Boolean).length;
    const finish = lines => {
      lines = lines.map(l => ({ ...l, name: l.name || ruleName(l.id), tai: taiOf(l.id) * (l.n || 1) })).filter(l => l.tai > 0);
      lines.forEach(l => l.off = !!(x.skip && x.skip[l.id]));
      return { lines, total: lines.reduce((a, l) => a + (l.off ? 0 : l.tai), 0) };
    };
    const seven = x.special === 'flower7';
    const flowerLines = [];
    if (nf === 8 && !seven) flowerLines.push({ id: 'flower8' });
    else if (!seven) [0, 4].forEach(o => {
      const four = fl.slice(o, o + 4), n = four.filter(Boolean).length;
      if (n === 4) flowerLines.push({ id: 'flowerKong', name: '花槓' + (o ? '（梅蘭菊竹）' : '（春夏秋冬）') });
      else if (x.seeAll ? n : four[x.seat]) flowerLines.push({
        id: 'flower', n: x.seeAll ? n : 1,
        name: '花牌 ' + (x.seeAll ? [...FLO.slice(o, o + 4)].filter((_, i) => four[i]).join('') : FLO[o + x.seat])
      });
    });
    if (seven) return { ok: true, ...finish([{ id: 'flower7' }]) };

    const sets = SETS - h.melds.length, c = h.c;
    const shapes = total(c, h.melds) === 17 ? decompose(c).filter(d => d.sets.length === sets) : [];
    const ligu = x.ligu && !h.melds.length && total(c, []) === 17 && needLigu(c, Array(34).fill(4)) === 0;
    if (!shapes.length && !ligu) return nf === 8 ? { ok: true, ...finish([{ id: 'flower8' }]) } : { ok: false };

    // 聽牌種類：只看牌型，自己手上已有四張的不算
    const w = c.slice(); w[h.win]--;
    const own = w.slice(); h.melds.forEach(m => meldTiles(m).forEach(t => own[t]++));
    const waits = [], full = Array(34).fill(4);
    for (let t = 0; t < 34; t++) if (own[t] < 4) { w[t]++; if (need(w, full, sets, { ligu: x.ligu }) === 0) waits.push(t); w[t]--; }

    const closed = h.melds.every(m => m.k === 'akong');
    const tiles = []; c.forEach((n, t) => { if (n) tiles.push(t); }); h.melds.forEach(m => tiles.push(m.t));
    const suits = new Set(tiles.filter(t => t < 27).map(t => t / 9 | 0)), hasHonor = tiles.some(t => t >= 27);
    const first = ['heaven', 'earth', 'human'].includes(x.special);
    const common = () => {
      const L = [];
      if (x.special) L.push({ id: x.special });
      if (!first) {
        if (closed && x.self) L.push({ id: 'closedSelf' });
        else if (closed) L.push({ id: 'closed' });
        else if (x.self) L.push({ id: 'self' });
        if (x.last) L.push({ id: x.self ? 'last' : 'lastRon' });
        if (x.kongDraw && x.self) L.push({ id: 'kongDraw' });
        if (x.robKong && !x.self) L.push({ id: 'robKong' });
      }
      L.push(...flowerLines);
      if (!suits.size) L.push({ id: 'honors' });
      else if (suits.size === 1) L.push({ id: hasHonor ? 'mixed' : 'pure' });
      if (!hasHonor && !nf) L.push({ id: 'plain' });
      return L;
    };
    let best = null;
    const keep = L => { const r = finish(L); if (!best || r.total > best.total) best = { ok: true, waits, ...r }; };
    for (const d of shapes) {
      // 胡的那張可能放在眼或任一組面子，取台數最高的解釋
      const spots = d.sets.map((s, i) => meldTiles(s).includes(h.win) ? i : -2).filter(i => i >= 0);
      if (d.pair === h.win) spots.push(-1);
      for (const at of new Set(spots)) {
        const L = common(), all = [...d.sets, ...h.melds], pons = all.filter(s => s.k !== 'chi').map(s => s.t);
        const winds = pons.filter(t => t >= 27 && t < 31), dragons = pons.filter(t => t >= 31);
        if (winds.length === 4) L.push({ id: 'bigWind' });
        else if (winds.length === 3 && d.pair >= 27 && d.pair < 31) L.push({ id: 'smallWind' });
        else {
          if (winds.includes(27 + x.round)) L.push({ id: 'round', name: '圈風 ' + HON[x.round] });
          if (winds.includes(27 + x.seat)) L.push({ id: 'seat', name: '門風 ' + HON[x.seat] });
          if (x.seeAll) winds.filter(t => t !== 27 + x.round && t !== 27 + x.seat).forEach(t => L.push({ id: 'seat', name: '風牌 ' + HON[t - 27] }));
        }
        if (dragons.length === 3) L.push({ id: 'bigDragon' });
        else if (dragons.length === 2 && d.pair >= 31) L.push({ id: 'smallDragon' });
        else dragons.forEach(t => L.push({ id: 'dragon', name: '三元牌 ' + HON[t - 27] }));
        const anko = d.sets.filter((s, i) => s.k === 'pon' && (x.self || i !== at)).length + h.melds.filter(m => m.k === 'akong').length;
        if (anko >= 3) L.push({ id: 'anko' + anko });
        if (pons.length === 5 && suits.size) L.push({ id: 'pons' });
        const beg = h.melds.length === 5 && h.melds.every(m => m.k !== 'akong');
        if (beg) L.push({ id: x.self ? 'halfBeg' : 'allBeg' });
        else if (waits.length === 1 && !first) L.push({ id: 'single' });
        const s = d.sets[at];
        const open = s && s.k === 'chi' && ((h.win === s.t && s.t % 9 !== 6) || (h.win === s.t + 2 && s.t % 9 !== 0));
        if (!pons.length && !hasHonor && !nf && !x.self && open && waits.length > 1) L.push({ id: 'allRuns' });
        keep(L);
      }
    }
    if (ligu) keep([...common().filter(l => l.id !== 'closed'), { id: 'ligu' }]);
    return best;
  }
  // 每家要付多少。dealer: none / me / loser
  function payments(r, x, base, unit) {
    const rule = id => x.tai && x.tai[id] !== undefined ? x.tai[id] : RULES.find(q => q.id === id).tai;
    const extra = rule('dealer') + rule('streak') * (x.streak || 0), pay = t => base + unit * t;
    const row = (who, d) => ({ who, tai: r.total + (d ? extra : 0), dealer: d ? extra : 0, pay: pay(r.total + (d ? extra : 0)) });
    if (!x.self) return [row(x.dealer === 'loser' ? '放槍的莊家' : '放槍的人', x.dealer !== 'none')];
    if (x.dealer === 'me') return [{ ...row('三家各付', true), times: 3 }];
    return [{ ...row('莊家', true), times: 1 }, { ...row('兩位閒家各付', false), times: 2 }];
  }
  return { assess, chance, turns, appear, name, HON, FLO, RULES, need, remain, limits, accepts, discards, claims, kongs, routes, score, payments, total, meldTiles, decompose };
})();
