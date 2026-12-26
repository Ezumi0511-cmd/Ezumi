// 日本麻將（四人、三人）規則：向聽與進張、役種、符數、點數。牌效率共用 engine.js。
const Riichi = (() => {
  const E = Engine, INF = 99, SETS = 4;
  // 三人麻將：沒有二到八萬、不能吃、北可以拔出來當寶牌（不是役牌）。x.kita 是拔了幾張
  let three = false; const mode = v => { three = !!v; }, isThree = () => three, GONE = [1, 2, 3, 4, 5, 6, 7];
  const YAO = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33], isYao = t => t >= 27 || t % 9 % 8 === 0;
  const GREEN = [19, 20, 21, 23, 25, 32];
  const name = t => t < 27 ? '一二三四五六七八九'[t % 9] + '萬筒索'[t / 9 | 0] : E.HON[t - 27];
  const isClosed = melds => melds.every(m => m.k === 'akong');
  // 寶牌指示牌的下一張才是寶牌
  const doraOf = t => three && t === 0 ? 8 : t < 27 ? (t % 9 === 8 ? t - 8 : t + 1) : t < 31 ? 27 + (t - 26) % 4 : { 33: 32, 32: 31, 31: 33 }[t];
  const yakuhai = x => [31, 32, 33, 27 + x.round, 27 + x.seat].filter((t, i, a) => a.indexOf(t) === i);

  /* ---------- 還差幾張 ---------- */
  function needPairs(c, lim) {                     // 七對子
    const l = []; for (let t = 0; t < 34; t++) if (lim[t] >= 2) l.push(Math.max(0, 2 - c[t]));
    return l.length < 7 ? INF : l.sort((a, b) => a - b).slice(0, 7).reduce((a, b) => a + b, 0);
  }
  function needKokushi(c, lim) {
    let n = 0, pair = INF;
    for (const t of YAO) { if (!lim[t]) return INF; n += c[t] ? 0 : 1; if (lim[t] >= 2) pair = Math.min(pair, c[t] >= 2 ? 0 : 1); }
    return n + pair;
  }
  // 指定某些面子一定要有，其餘自由；cap：超過就不用算
  function forced(c, lim, sets, groups, opt, cap = INF) {
    if (groups.length > sets) return INF;
    const use = new Map(); for (const g of groups) for (const t of E.meldTiles(g)) use.set(t, (use.get(t) || 0) + 1);
    let n = 0; for (const [t, k] of use) { if (lim[t] < k) return INF; n += Math.max(0, k - c[t]); }
    if (n >= cap) return INF;
    const d = c.slice(), l = lim.slice(); for (const [t, k] of use) { d[t] = Math.max(0, d[t] - k); l[t] -= k; }
    return n + E.need(d, l, sets - groups.length, opt);
  }
  const chi = t => ({ k: 'chi', t }), pon = t => ({ k: 'pon', t });
  const missing = (melds, groups) => groups.filter(g => !melds.some(m => m.t === g.t && (m.k === 'chi') === (g.k === 'chi')));
  const suitOf = t => t < 27 ? t / 9 | 0 : -1;
  const simpleLim = lim => lim.map((n, t) => isYao(t) ? 0 : n);
  // 已經吃碰的手牌一定要有役才能和，所以計算「離有役的和牌」還差幾張
  function openNeed(c, lim, melds, x) {
    const sets = SETS - melds.length, plain = E.need(c, lim, sets), yk = yakuhai(x);
    if (melds.some(m => m.k !== 'chi' && yk.includes(m.t))) return plain;
    let b = INF; const put = v => { if (v < b) b = v; };
    for (const t of yk) { put(forced(c, lim, sets, [pon(t)], {}, b)); if (b === plain) return b; }
    if (x.kuitan && melds.every(m => E.meldTiles(m).every(t => !isYao(t)))) { put(E.need(c, simpleLim(lim), sets, { noHonor: true })); if (b === plain) return b; }
    if (melds.every(m => m.k !== 'chi')) put(E.need(c, lim, sets, { pons: true }));
    const su = [...new Set(melds.map(m => suitOf(m.t)).filter(s => s >= 0))];
    if (su.length < 2) for (let s = 0; s < 3; s++) if (!su.length || su[0] === s) put(E.need(c, lim, sets, { suit: s }));
    if (b === plain) return b;
    if (melds.every(m => E.meldTiles(m).some(isYao))) put(E.need(c, lim, sets, { yao: true }));
    for (let a = 0; a < 7 && b > plain; a++) put(forced(c, lim, sets, missing(melds, [chi(a), chi(a + 9), chi(a + 18)]), {}, b));
    for (let s = 0; s < 27 && b > plain; s += 9) put(forced(c, lim, sets, missing(melds, [chi(s), chi(s + 3), chi(s + 6)]), {}, b));
    return b;
  }
  function closedNeed(c, lim, melds) {
    const n = E.need(c, lim, SETS - melds.length);
    return melds.length ? n : Math.min(n, needPairs(c, lim), needKokushi(c, lim));
  }
  const needFn = (melds, x) => isClosed(melds) ? (c, lim) => closedNeed(c, lim, melds) : (c, lim) => openNeed(c, lim, melds, x);

  // 和牌率校正：1,700 局模擬裡「引擎預估」與「實際和牌」的差距，依門清／已有役／還沒有役、還差幾張
  const FIT = { closed: [0, 0, 1.15, 1.56, 1.23, 1.23], yaku: [0, 0, 1.86, 2.35, 2.14], none: [0, 0, 2.02, 2.23, 1.04] };
  const FIT3 = { closed: [0, 0, 1, 1.2, .98, .9], yaku: [0, 0, 1.3, 1.22, 1.07], none: [0, 0, 1.41, 1.16, .52] };          // 三人：1,400 局模擬
  const fitOf = (melds, x) => (three ? FIT3 : FIT)[isClosed(melds) ? 'closed' : melds.some(m => m.k !== 'chi' && yakuhai(x).includes(m.t)) ? 'yaku' : 'none'];
  // 給 engine.js 的設定。mine：自己打過的牌（振聽）；keep：同機率時要留的牌
  function options(melds, x, mine, keep) {
    return {
      total: SETS, out: three ? 40 : 53, seats: three ? 3 : 4, keep, make: ms => needFn(ms, x), fn: needFn(melds, x), fitOf: ms => fitOf(ms, x), fit: fitOf(melds, x),
      ron: (c, list) => mine && list.some(a => mine[a.t]) ? 1 : three ? 1.7 : 2.05          // 振聽只能自摸
    };
  }
  // 可以走的役：還差幾張
  function routes(c, lim, melds, x) {
    const sets = SETS - melds.length, closed = isClosed(melds), out = [], add = (label, need, han) => need < 8 && out.push({ label, need, han });
    const simple = melds.every(m => E.meldTiles(m).every(t => !isYao(t))), noChi = melds.every(m => m.k !== 'chi');
    if (simple && (closed || x.kuitan)) add('斷么九', E.need(c, simpleLim(lim), sets, { noHonor: true }), 1);
    for (const t of yakuhai(x)) if (!melds.some(m => m.t === t) && c[t] >= 1) add('役牌 ' + name(t), forced(c, lim, sets, [pon(t)]), 1);
    if (noChi) add('對對和', E.need(c, lim, sets, { pons: true }), 2);
    if (!melds.length) { add('七對子', needPairs(c, lim), 2); add('國士無雙', needKokushi(c, lim), 13); }
    const su = [...new Set(melds.map(m => suitOf(m.t)).filter(s => s >= 0))], honor = melds.some(m => m.t >= 27);
    if (su.length < 2) for (let s = 0; s < 3; s++) if (!su.length || su[0] === s) {
      const h = E.need(c, lim, sets, { suit: s }), p = honor ? INF : E.need(c, lim, sets, { suit: s, noHonor: true });
      if (p <= h) add(name(s * 9)[1] + '子清一色', p, closed ? 6 : 5); else add(name(s * 9)[1] + '子混一色', h, closed ? 3 : 2);
    }
    let b = INF, at = 0; for (let a = 0; a < 7; a++) { const v = forced(c, lim, sets, missing(melds, [chi(a), chi(a + 9), chi(a + 18)])); if (v < b) { b = v; at = a; } }
    add(`三色同順 ${at + 1}${at + 2}${at + 3}`, b, closed ? 2 : 1);
    b = INF; for (let s = 0; s < 27; s += 9) { const v = forced(c, lim, sets, missing(melds, [chi(s), chi(s + 3), chi(s + 6)])); if (v < b) { b = v; at = s; } }
    add(name(at)[1] + '子一氣通貫', b, closed ? 2 : 1);
    if (melds.every(m => E.meldTiles(m).some(isYao))) add('混全帶么九', E.need(c, lim, sets, { yao: true }), closed ? 2 : 1);
    return out.sort((a, b) => a.need - b.need || b.han - a.han);
  }

  /* ---------- 役種與點數 ---------- */
  const up = (v, k) => Math.ceil(v / k - 1e-9) * k;
  // h：{c（含和的牌）, melds, win, red, dora:[指示牌], ura:[指示牌]}
  // x：{tsumo, riichi 0/1/2, ippatsu, last, rinshan, chankan, special, round, seat, kuitan, dbl, kiriage, kazoe, wind4}
  function score(h, x) {
    const { c, melds, win } = h, closed = isClosed(melds), sets = SETS - melds.length;
    if (E.total(c, melds) !== 14 || win === null || !c[win]) return { ok: false };
    const all = c.slice(); melds.forEach(m => E.meldTiles(m).forEach(t => all[t]++));
    const kinds = all.map((n, t) => n ? t : -1).filter(t => t >= 0), suits = new Set(kinds.map(suitOf)), honor = suits.delete(-1);
    const shapes = E.decompose(c).filter(d => d.sets.length === sets);
    const pairs = !melds.length && c.filter(n => n === 2).length === 7, kokushi = !melds.length && kinds.length === 13 && kinds.every(isYao);
    if (!shapes.length && !pairs && !kokushi) return { ok: false };
    const count = l => (l || []).reduce((a, t) => a + all[doraOf(t)] + (doraOf(t) === 30 ? kita : 0), 0), kita = three && x.kita || 0, bonus = [];
    const nd = count(h.dora), nu = x.riichi && closed ? count(h.ura) : 0;
    if (nd) bonus.push(['寶牌', nd]); if (h.red) bonus.push(['赤寶牌', h.red]); if (kita) bonus.push(['拔北', kita]); if (nu) bonus.push(['裏寶牌', nu]);

    const big = d => {                              // 役滿
      const Y = [], put = (n, m = 1) => Y.push([n, x.dbl ? m : 1]);
      if (x.special === 'tenhou' && closed && x.tsumo) put('天和'); if (x.special === 'chiihou' && closed && x.tsumo) put('地和');
      if (d === 'kokushi') { c[win] === 2 ? put('國士無雙十三面', 2) : put('國士無雙'); return Y; }
      if (!suits.size) put('字一色');
      if (d === 'pairs') return Y;
      const g = d.all.filter(s => s.k !== 'chi').map(s => s.t), w = g.filter(t => t >= 27 && t < 31).length;
      if (d.anko === 4) d.wait === 'pair' ? put('四暗刻單騎', 2) : put('四暗刻');
      if (g.filter(t => t >= 31).length === 3) put('大三元');
      if (w === 4) put('大四喜', 2); else if (w === 3 && d.pair >= 27 && d.pair < 31) put('小四喜');
      if (kinds.every(t => GREEN.includes(t))) put('綠一色');
      if (kinds.every(t => t < 27 && isYao(t))) put('清老頭');
      if (d.all.filter(s => s.k === 'kong' || s.k === 'akong').length === 4) put('四槓子');
      if (!melds.length && suits.size === 1 && !honor) {
        const s = kinds[0] - kinds[0] % 9, base = [3, 1, 1, 1, 1, 1, 1, 1, 3];
        if (base.every((n, i) => c[s + i] >= n)) base.every((n, i) => c[s + i] - (s + i === win ? 1 : 0) === n) ? put('純正九蓮寶燈', 2) : put('九蓮寶燈');
      }
      return Y;
    };
    const common = () => {
      const Y = [];
      if (closed && x.riichi) { Y.push(x.riichi === 2 ? ['兩立直', 2] : ['立直', 1]); if (x.ippatsu) Y.push(['一發', 1]); }
      if (closed && x.tsumo) Y.push(['門前清自摸和', 1]);
      if (x.last) Y.push([x.tsumo ? '海底摸月' : '河底撈魚', 1]);
      if (x.rinshan && x.tsumo) Y.push(['嶺上開花', 1]); if (x.chankan && !x.tsumo) Y.push(['搶槓', 1]);
      if (kinds.every(t => !isYao(t)) && (closed || x.kuitan)) Y.push(['斷么九', 1]);
      if (kinds.every(isYao)) Y.push(['混老頭', 2]);
      if (suits.size === 1) Y.push(honor ? ['混一色', closed ? 3 : 2] : ['清一色', closed ? 6 : 5]);
      return Y;
    };
    const finish = (Y, fu, top) => {
      const dealer = x.seat === 0;
      if (top.length) { const n = top.reduce((a, y) => a + y[1], 0); return { ok: true, yaku: top.map(y => [y[0], y[1] > 1 ? '兩倍役滿' : '役滿']), top: n, han: 13 * n, fu: 0, base: 8000 * n, limit: n > 1 ? n + ' 倍役滿' : '役滿', bonus: [], dealer }; }
      if (!Y.length) return { ok: true, none: true, yaku: [], bonus, han: 0, fu, base: 0, limit: '', dealer };
      const han = [...Y, ...bonus].reduce((a, y) => a + y[1], 0); let base = fu * 2 ** (2 + han), limit = '';
      if (han >= 13 && x.kazoe) { base = 8000; limit = '累計役滿'; } else if (han >= 11) { base = 6000; limit = '三倍滿'; } else if (han >= 8) { base = 4000; limit = '倍滿'; } else if (han >= 6) { base = 3000; limit = '跳滿'; }
      else if (han >= 5 || base >= 2000 || (x.kiriage && base >= 1920)) { base = 2000; limit = '滿貫'; }
      return { ok: true, yaku: Y, bonus, han, fu, base, limit, dealer };
    };
    let best = null;
    const keep = r => { const k = r.base * 1e6 + r.han * 1e3 + r.fu; if (!best || k > best.k) best = { ...r, k }; };
    if (kokushi) keep(finish([], 0, big('kokushi')));
    if (pairs) keep(finish([['七對子', 2], ...common()], 25, big('pairs')));
    const yk = yakuhai(x);
    for (const d of shapes) {
      const spots = d.sets.map((s, i) => E.meldTiles(s).includes(win) ? i : -2).filter(i => i >= 0); if (d.pair === win) spots.push(-1);
      for (const at of new Set(spots)) {
        const s = d.sets[at], L = d.sets.map((g, i) => ({ ...g, dark: x.tsumo || i !== at })), G = [...L, ...melds.map(m => ({ ...m, dark: m.k === 'akong' }))];
        const wait = !s ? 'pair' : s.k === 'pon' ? 'pon' : win === s.t + 1 || (win === s.t && s.t % 9 === 6) || (win === s.t + 2 && s.t % 9 === 0) ? 'mid' : 'open';
        const runs = G.filter(g => g.k === 'chi').map(g => g.t), trips = G.filter(g => g.k !== 'chi'), tt = trips.map(g => g.t), anko = trips.filter(g => g.dark).length, Y = common();
        const pinfu = closed && runs.length === 4 && !yk.includes(d.pair) && wait === 'open';
        if (pinfu) Y.push(['平和', 1]);
        for (const t of tt) { if (t >= 31) Y.push(['役牌 ' + name(t), 1]); if (t === 27 + x.round) Y.push(['場風 ' + name(t), 1]); if (t === 27 + x.seat) Y.push(['自風 ' + name(t), 1]); }
        if (closed) { const m = {}; runs.forEach(t => m[t] = (m[t] || 0) + 1); const n = Object.values(m).reduce((a, k) => a + (k >> 1), 0); if (n) Y.push(n === 2 ? ['二盃口', 3] : ['一盃口', 1]); }
        if ([0, 1, 2, 3, 4, 5, 6].some(a => [a, a + 9, a + 18].every(t => runs.includes(t)))) Y.push(['三色同順', closed ? 2 : 1]);
        if ([0, 9, 18].some(a => [a, a + 3, a + 6].every(t => runs.includes(t)))) Y.push(['一氣通貫', closed ? 2 : 1]);
        if ([0, 1, 2, 3, 4, 5, 6, 7, 8].some(a => [a, a + 9, a + 18].every(t => tt.includes(t)))) Y.push(['三色同刻', 2]);
        if (runs.length && isYao(d.pair) && G.every(g => E.meldTiles(g).some(isYao))) Y.push(honor ? ['混全帶么九', closed ? 2 : 1] : ['純全帶么九', closed ? 3 : 2]);
        if (trips.length === 4) Y.push(['對對和', 2]);
        if (anko === 3) Y.push(['三暗刻', 2]);
        if (trips.filter(g => g.k !== 'pon').length === 3) Y.push(['三槓子', 2]);
        if (tt.filter(t => t >= 31).length === 2 && d.pair >= 31) Y.push(['小三元', 2]);
        let fu;
        if (pinfu) fu = x.tsumo ? 20 : 30;
        else {
          fu = 20 + (x.tsumo ? 2 : closed ? 10 : 0) + (wait === 'pair' || wait === 'mid' ? 2 : 0);
          for (const g of trips) fu += 2 * (isYao(g.t) ? 2 : 1) * (g.dark ? 2 : 1) * (g.k === 'pon' ? 1 : 4);
          const dw = d.pair === 27 + x.round && d.pair === 27 + x.seat; if (yk.includes(d.pair)) fu += dw && x.wind4 ? 4 : 2;
          fu = Math.max(30, up(fu, 10));
        }
        keep(finish(Y, fu, big({ all: G, pair: d.pair, anko, wait })));
      }
    }
    return best;
  }
  // 各家支付。honba：本場；sticks：供託立直棒
  function payments(r, x) {
    const h = x.honba || 0, b = r.base, d = x.seat === 0, f = v => up(v, 100);
    let rows, sum;
    if (!x.tsumo) { sum = f(b * (d ? 6 : 4)) + 300 * h; rows = [['放銃的人', sum]]; if (three) { sum -= 100 * h; rows = [['放銃的人', sum]]; } }
    else if (d) { const p = f(b * 2) + 100 * h; sum = (three ? 2 : 3) * p; rows = [[three ? '兩家各付' : '三家各付', p]]; }
    else { const p = f(b * 2) + 100 * h, q = f(b) + 100 * h; sum = p + (three ? 1 : 2) * q; rows = [['莊家付', p], [three ? '另一位閒家付' : '兩位閒家各付', q]]; }          // 三人自摸：少一家付，不補（自摸損）
    return { rows, points: sum, total: sum + 1000 * (x.sticks || 0) };
  }
  return { SETS, mode, isThree, GONE, name, isYao, isClosed, doraOf, forced, missing, simpleLim, needFn, needPairs, needKokushi, openNeed, options, routes, score, payments, yakuhai };
})();
