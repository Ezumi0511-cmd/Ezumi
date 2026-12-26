// 電腦版：每一幀直接照畫面回答。不記流程、不用按，畫面換了答案就跟著換
// 14 張 → 打哪張；13 張又有人打出能叫的牌 → 碰不碰；其他時候 → 先列出哪些牌要叫
const Glance = (() => {
  const KEEP = 2600;                               // 發亮的框會一閃一閃，熄掉這麼久才算過去了
  let row, gone, cand, hand, hot, glows, hist, memo, plan, lost, held, said, riichi, info, left0, ask, asked, fresh, shaky = '';
  const upright = b => Math.abs(Math.sin(b.a)) > .8, mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
  function reset() { row = null; gone = 0; cand = { key: '', n: 0 }; hand = null; hot = null; glows = false; hist = []; lock = [0, 0, 0, 0]; memo = new Map(); plan = null; lost = 0; held = ''; riichi = null; info = {}; left0 = null; shaky = ''; ask = asked = fresh = null; said = { key: '' }; Watch.reset(); if (!Page.sample()) Page.clear(); }

  /* ---------- 哪些是自己的牌 ---------- */
  // 視窗不會動：認過一次手牌的位置，之後就看同一個地方，剩幾張都找得到。右邊躺著的是吃碰槓
  function locate(b, c) {
    const L = b.filter(q => upright(q) && q.y > c.height * .7 && q.p > .5), top = Math.max(0, ...L.map(q => q.w * q.l)), big = L.filter(q => q.w * q.l > .75 * top), y = big.length && mid(big.map(q => q.y)), l = big.filter(q => Math.abs(q.y - y) < .5 * q.l);
    if (l.length && l.length % 3 && top > 1.5 * mid(b.map(q => q.w * q.l)) || l.length > 9) return { y: mid(l.map(q => q.y)), w: mid(l.map(q => q.w)), l: mid(l.map(q => q.l)) };
    const o = real(b, c).filter(q => q.line !== false && upright(q)); return o.length >= Page.base - 3 ? { y: mid(o.map(q => q.y)), w: mid(o.map(q => q.w)), l: mid(o.map(q => q.l)) } : null;
  }
  // 大廳擺飾的小牌、選單上的字也會排成一排，太小或沒把握的不算手牌
  const real = (b, c) => { const o = ownTiles(b, c); return o.length && mid(o.map(q => q.w)) > .02 * c.width && mid(o.map(q => q.p)) > .7 && mid(o.map(q => q.y)) > .55 * c.height ? o : []; };
  // 由左到右切成一組一組；暗槓只看得到中間兩張
  function sets(l) {
    if (!l.length) return [];
    for (const n of [3, 4, 2]) { const w = l.slice(0, n); if (w.length < n) continue; const m = n > 2 ? asMeld(w) : w[0].t === w[1].t ? { k: 'akong', t: w[0].t } : null, r = m && sets(l.slice(n)); if (r) return [{ ...m, red: w.some(q => q.red) }, ...r]; }
    return null;
  }
  // 回傳 {own, p}；p 是讀懂的手牌，張數不對時是 null
  function mine(b, c) {
    row ??= locate(b, c); if (!row) return { own: [], p: null };
    const L = b.filter(q => upright(q) && Math.abs(q.w / row.w - 1) < .22 && Math.abs(q.l / row.l - 1) < .22 && q.y > row.y - .5 * row.l && q.y < row.y + .3 * row.l && !Recog.cut(q, c.width, c.height)).sort((p, q) => p.x - q.x);
    for (let i = 1; i < L.length;) if (L[i].x - L[i - 1].x < .55 * row.w) L.splice(L[i].p < L[i - 1].p ? i : i - 1, 1); else i++;          // 同一張認了兩次
    if (!L.length) { gone ||= performance.now(); if (performance.now() - gone > 1500) { gone = 0; row = null; } return { own: [], p: null }; }
    gone = 0; row.x1 = L.at(-1).x + .8 * row.w; const end = L.at(-1).x, M = b.filter(q => !L.includes(q) && q.t < 34 && q.x > end + .8 * row.w && q.w > .35 * row.w && Math.abs(q.y - row.y) < .8 * row.l).sort((p, q) => p.x - q.x), own = Recog.assign([...L, ...M], Page.caps());
    if (Page.three?.()) for (let i = M.length; i--;) if (M[i].t === 30) M.splice(i, 1);          // 三人麻將拔出來的北，不是吃碰
    const m = sets(M), gaps = holes(L); if (!gaps && m && fits(L.length + m.length * 3)) return { own, p: Page.make(L, m) };
    const old = real(b, c), p = old.length ? Page.parse(old) : null;             // 吃碰放在別的地方的遊戲
    return p && !gaps && fits(p.n) && L.every(q => old.some(z => z.x === q.x && z.y === q.y)) ? { own: old, p } : { own, p: null, rough: () => rough(L, M, gaps) };
  }

  /* ---------- 張數對不上 ---------- */
  // 手牌排得很整齊：中間空一格，就是有一張沒看到。最左邊的位置固定不變
  function holes(L) {
    const x = L.map(q => q.x), d = x.slice(1).map((v, i) => v - x[i]), step = d.length > 2 ? mid(d) : row.w * 1.03; left0 = left0 === null ? x[0] : Math.min(left0, x[0]);
    return d.reduce((a, v) => a + Math.max(0, Math.round(v / step - .25) - 1), 0) + Math.max(0, Math.round((x[0] - left0) / step));
  }
  // 副露認得不完整：照機率挑最像的 k 組。每組三張（槓四張，暗槓只露兩張），容許漏看或多看一張
  function guess(M, k) {
    const cost = (q, t) => -Math.log(Math.max(.003, q.P[t])), memo = new Map();
    const one = l => {
      let b = null; const put = (v, k, t) => { if (!b || v < b.v) b = { v, k, t }; };
      for (let t = 0; t < 34; t++) { const s = l.reduce((a, q) => a + cost(q, t), 0); if (l.length === 3) put(s, 'pon', t); else if (l.length === 4) put(s, 'kong', t); else { put(s + 3, 'akong', t); put(s + 4, 'pon', t); } }
      if (l.length < 4) for (let t = 0; t < 27; t++) if (t % 9 < 7) { const f = (i, u) => i === l.length ? 0 : Math.min(...[0, 1, 2].filter(z => !(u >> z & 1)).map(z => cost(l[i], t + z) + f(i + 1, u | 1 << z))); put(f(0, 0) + (l.length < 3 ? 4 : 0), 'chi', t); }
      return { ...b, red: l.some(q => q.red) };
    };
    const go = (i, n) => {
      if (!n) return { v: (M.length - i) * 5, l: [] }; if (M.length - i < 2 * n) return null;
      const key = i * 9 + n; if (memo.has(key)) return memo.get(key); let b = null;
      for (const z of [3, 4, 2]) if (i + z <= M.length) { const g = one(M.slice(i, i + z)), r = go(i + z, n - 1); if (r && (!b || g.v + r.v < b.v)) b = { v: g.v + r.v, l: [g, ...r.l] }; }
      const r = go(i + 1, n); if (r && (!b || r.v + 5 < b.v)) b = { v: r.v + 5, l: r.l };                    // 多看到的一張
      memo.set(key, b); return b;
    };
    return go(0, k)?.l.map(({ k, t, red }) => ({ k, t, red })) || null;
  }
  // 照樣給答案：先算有幾組副露，再用上一手補沒看到的牌；補不出來的先當一張沒用的牌
  function rough(L, M, gaps) {
    L = L.slice(); if (L.length > Page.base + 1) L = L.slice().sort((a, b) => b.p - a.p).slice(0, Page.base + 1).sort((a, b) => a.x - b.x);
    let n = L.length + gaps; if (n > Page.base + 1) { gaps = Math.max(0, Page.base + 1 - L.length); n = L.length + gaps; }
    if ((Page.base - n) % 3 === 1) { gaps++; n++; }                                       // 少一張但看不出在哪
    const k = Math.floor((Page.base + 1 - n) / 3), was = hand && hand.melds.length === k ? hand.melds : null; if (k < 0 || !k && M.length > 5 || L.length < 1) return null;
    const m = !k ? [] : M.length >= 2 * k ? guess(M, k) : was; if (!m) return null;
    let miss = gaps; const have = zero(), fill = []; for (const q of L) have[q.t]++;
    if (miss && hand) { const gone = hand.c.flatMap((v, t) => hand.blank.includes(t) ? [] : Array(Math.max(0, v - have[t])).fill(t)); if (gone.length === miss) { gone.forEach(t => fill.push({ t, p: .5 })); miss = 0; } }
    if (miss > 3) return null;
    const p = Page.make([...L.slice(0, -1), ...fill, ...L.slice(-1)], m, miss); return fits(p.n) ? { ...p, miss } : null;
  }

  /* ---------- 桌上看得到的牌 ---------- */
  const most = l => { const n = {}; for (const v of l) n[v] = (n[v] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };
  function table(b, own, c) {
    // 左上角翻開的是寶牌指示牌（認得出雀魂的面板時才這樣看）
    const top = row ? row.y - row.l : c.height * .8, sign = info.soul ? b.filter(q => q.t < 34 && q.p > .6 && upright(q) && q.x < .17 * c.width && q.y < .17 * c.height) : [], l = b.filter(q => !own.includes(q) && !sign.includes(q) && q.t < 34 && q.p > .5 && q.y < top), seen = zero(), my = zero(), three = Page.three?.(); let lie = 0, kita = three && row ? own.filter(q => q.t === 30 && q.x > row.x1).length : 0;
    for (const q of l) { if (three && q.t === 30 && upright(q) && q.y > c.height * .5 && q.x > c.width * .45) { kita++; continue; } const at = q.y > c.height * .5 && Math.abs(q.x / c.width - .5) < .13; if (at && !upright(q)) lie++; (at ? my : seen)[q.t]++; }
    hist.push({ seen, my, lie, kita, dora: sign.map(q => q.t).sort((x, y) => x - y).join(), seats: info.soul && Page.goal && performance.now() - info.at < 300 ? Seats.split(l, c.width, c.height) : null }); if (hist.length > 5) hist.shift();
    const m = k => zero().map((_, t) => mid(hist.map(h => h[k][t])));
    const who = seats();
    return { l, seats: who, seen: m('seen'), my: m('my'), kita: mid(hist.map(h => h.kita)), lie: who ? who.ri[0] : mid(hist.map(h => +(h.lie === 1))) > 0, dora: most(hist.map(h => h.dora)).split(',').filter(Boolean).map(Number) };
  }

  /* ---------- 別人剛打的牌 ---------- */
  const calls = (t, left, more = {}) => { const k = held + t + left + (Page.goal?.() === '實戰' ? more.from || '' : '') + (more.red ? 'r' : ''); if (!memo.has(k)) { if (memo.size > 400) memo.clear(); memo.set(k, Page.claim(t, left, { ...more, all: true })); } return memo.get(k); };
  const can = l => l.some(q => q.k !== 'pass');
  /* ---------- 哪張是誰的 ---------- */
  // 每家各自用最近幾幀投票，偶爾漏看一張也不受影響。看到橫放的牌就記住立直，直到那家的牌河清空
  let lock = [0, 0, 0, 0];
  function seats() {
    const H = hist.map(h => h.seats).filter(Boolean); if (!H.length) return null; const vote = f => JSON.parse(most(H.map(h => JSON.stringify(f(h))).reverse()));
    const rivers = [0, 1, 2, 3].map(i => vote(h => h.rivers[i])), foes = [0, 1, 2].map(i => vote(h => h.foes[i]));
    for (let i = 0; i < 4; i++) { if (rivers[i].length < lock[i] - 1 || !rivers[i].length) lock[i] = 0; if (H.filter(h => h.ri[i]).length * 2 > H.length && H.length > 2 || lock[i]) lock[i] = Math.max(lock[i], rivers[i].length); }
    return { rivers, foes, ri: lock.map(n => n > 0) };
  }
  // 牌在誰的牌河裡：1 下家、2 對家、3 上家
  const whose = (q, c) => { const h = c.width * 9 / 16, u = q.x / c.width, v = (q.y - Math.max(0, c.height - h)) / h, i = Seats.RIVER.findIndex(([x0, x1, y0, y1], i) => i && u > x0 && u < x1 && v > y0 && v < y1); return i > 0 ? i : 0; };
  // 雀魂：畫面有「吃、碰、槓、和」的按鈕才能叫，而且一定要回答。按鈕說能叫什麼，就只比較那幾種
  const byGame = () => info.soul && ask !== undefined;
  const may = k => k === 'pass' || !byGame() || !!asked && (asked[k] || k === 'kong' && asked.other);
  function heard(b, own, c, at, who) {
    const h = near(b, own, c, at); if (!byGame()) return h;
    if (ask && (ask.chi || ask.pon || ask.win || ask.other)) asked = { ...ask, at, from: asked?.from || at }; else if (asked && at - asked.at > 350) asked = null;
    if (!asked) return null;
    // 發亮的那張最準；看不到框就找各家牌河的最後一張，剛打出來的優先
    const left = !!asked.chi, fit = t => t >= 0 && calls(t, left).some(q => q.k !== 'pass' && may(q.k)), last = who ? [3, 2, 1].map(i => ({ t: who.rivers[i].at(-1) ?? -1, from: i })) : [];
    const P = hot?.lit ? [...hot.P].map((v, t) => [v, t]).filter(([v, t]) => t < 34 && v > .02 * hot.n && fit(t)).sort((x, y) => y[0] - x[0])[0] : null;
    const q = P ? { ...hot, t: P[1] } : (asked.chi ? last.slice(0, 1) : last.filter(q => q.t === fresh?.t && at - fresh.at < 6000).concat(last)).find(q => fit(q.t)) || (fresh && at - fresh.at < 6000 && fit(fresh.t) ? fresh : null);
    if (q) { asked.q = { ...q, left, red: !!q.red }; return asked.q; }
    return asked.q || (at - asked.from > 700 ? { t: -1 } : null);
  }
  function near(b, own, c, at) {
    const events = Watch.see(b, own, c.width, c.height, true), q = b.filter(q => q.hot && !own.includes(q)).sort((x, y) => y.hot - x.hot)[0];
    if (events.length) { const e = events.at(-1); fresh = { t: e.t, red: e.red, at, x: e.q.x, y: e.q.y, from: whose(e.q, c) }; }
    if (q) {
      glows = true; if (!hot?.lit || Math.hypot(hot.x - q.x, hot.y - q.y) > .6 * q.w) hot = { x: q.x, y: q.y, lit: true, P: new Float32Array(43), n: 0, left: !upright(q) && q.x < c.width / 2, from: whose(q, c) };
      hot.at = at; hot.n++; q.P.forEach((v, t) => { hot.P[t] += v; });
      // 遊戲只會在能叫的時候發亮，所以只從叫得到的牌裡選
      let best = -1; for (let t = 0; t < 34; t++) if (hot.P[t] > .02 * hot.n && (best < 0 || hot.P[t] > hot.P[best]) && can(calls(t, hot.left))) best = t;
      hot.t = best; hot.red = q.red && q.t === best;
    } else if (!glows && events.length) {          // 畫面卡住時會一次多出好幾張，先看能叫的那張
      const left = e => e.who === '上家' || e.who === '', e = events.filter(e => can(calls(e.t, left(e)))).at(-1) || events.at(-1); hot = { t: e.t, red: e.red, x: e.q.x, y: e.q.y, at: at + 5000, left: left(e), from: whose(e.q, c) }; }
    if (hot && at - hot.at > KEEP) hot = null;
    return hot && hot.t >= 0 ? hot : null;
  }

  /* ---------- 答案 ---------- */
  // 同一個局面只回答一次，不會看到一半又改口；剛開始讀、牌河還沒看清楚時例外
  const once = (key, f) => { if (said.key !== key || hist.length < 5 || !said.set) said = { key, html: f(), set: hist.length > 4 }; return said.html; };
  const p1 = v => `${Math.max(v > 0 ? 1 : 0, Math.round(v * 100))}%`;
  const card = (tone, id, big, text = '') => `<div class="ans ${tone}">${id === null ? '' : `<span class="t big">${pic(id)}</span>`}<div><strong>${big}</strong>${text ? `<p>${text}</p>` : ''}</div></div>`;
  function cut() {
    if (byGame() && ask) {
      if (ask.tsumo) return card('go', null, '自摸！');
      const n = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33].filter(t => hand.c[t]).length;            // 九種九牌
      if (ask.other && n > 8 && n < 11 && !hand.melds.length && !Page.hand().mine.some(Boolean)) return card('go', null, '流局', `有 ${n} 種么九牌，重來比較好`);
    }
    const a = Page.advice(); if (a.win) return card('go', null, a.title, '');
    const k = a.kongs?.[0]; if (k?.best) return card('go', k.t, k.word, k.k === 'kita' ? '多一番，再補一張' : a.ai ? '' : `勝率 ${p1(a.win1)} → ${p1(k.win)}`);
    if (a.ai) return card(a.ai.risk > .1 ? 'no' : '', a.id, `${a.riichi?.go ? '立直，' : ''}打 ${nm(a.id)}`, `勝率 ${a.pct}・放銃 ${p1(a.ai.deal)}${a.ai.risk >= .05 ? `<br>這張有 ${p1(a.ai.risk)} 會放銃` : ''}`);
    return card('', a.id, `${a.riichi?.go ? '立直，' : ''}打 ${nm(a.id)}`, `${a.goal ? a.goal + '<br>' : ''}勝率 ${a.pct}${a.riichi && !a.riichi.go ? '，不要立直' : ''}`);
  }
  function claim(h) {
    if (h.t < 0) return card('no', null, '跳過', '看不清楚是哪張牌');
    if (byGame() && asked?.win) return card('go', h.t, '胡！');
    const L = calls(h.t, h.left, h).filter(q => may(q.k)), b = L[0], pass = L.find(q => q.k === 'pass'), id = h.red ? 42 + (h.t - 4) / 9 : h.t; if (!can(L)) return '';
    if (b.k === 'win') return card('go', id, '胡！');
    const o = L.filter(q => q.k !== 'pass' && q.k !== 'win'), show = q => ({ pon: '碰', kong: '槓', chi: '吃' }[q.k]), with3 = q => q.k === 'chi' ? `${[0, 1, 2].map(i => mini(q.low + i)).join('')}　` : '';
    if (b.ai !== undefined) return b.k === 'pass' ? card('no', id, `不要${[...new Set(o.map(show))].join('、')}`, `推薦 ${p1(b.ai)}`) : card('go', id, `${show(b)}！`, `${with3(b)}推薦 ${p1(b.ai)}${b.cut === undefined ? '' : `，接著打 ${nm(b.cut)}`}`);
    if (b.k !== 'pass') return card('go', id, `${show(b)}！`, `${with3(b)}${b.goal ? b.goal + '<br>' : ''}勝率 ${p1(pass.win)} → ${p1(b.win)}${b.cut === undefined ? '' : `，接著打 ${nm(b.cut)}`}`);
    return card('no', id, `不要${[...new Set(o.map(show))].join('、')}`, pass.goal && !o.some(q => q.goal) ? `${pass.goal}<br>叫了很難和牌` : pass.goal ? `${pass.goal}<br>叫了約 ${o.find(q => q.goal).goal.split('約 ').at(-1)}` : `勝率 ${p1(pass.win)}，叫了剩 ${p1(o[0].win)}`);
  }
  // 湊得成一對或順子才可能叫；聽牌時每張都要看能不能胡
  function maybe(t) { const c = hand.c, n = i => i >= 0 && (i / 9 | 0) === (t / 9 | 0) && c[i] > 0; return c[t] > 1 || t < 27 && (n(t - 2) && n(t - 1) || n(t - 1) && n(t + 1) || n(t + 1) && n(t + 2)) || calls(t, false)[0].k === 'win'; }
  // 等牌時先把「哪些牌要叫」算好，一幀只算一點，不會拖慢辨識。每次出完牌算一遍，到下次摸牌前不再變動
  function waiting(ms) {
    if (Page.isRiichi?.()) return card('wait', null, '立直中', '等胡牌');
    const full = hist.length > 4; if (plan?.of !== hand || plan.full !== full) plan = { of: hand, full, t: 0, l: [], old: plan?.hand === hand.key ? plan.old : null, hand: hand.key };
    for (const t0 = performance.now(); plan.t < 34 && performance.now() - t0 < ms; plan.t++) { const L = maybe(plan.t) && Page.appear(plan.t).n ? calls(plan.t, true) : []; if (L.length && L[0].k !== 'pass') plan.l.push({ t: plan.t, k: L[0].k }); }
    if (plan.t > 33) plan.old = plan.l;             // 算好之前先用上一次的
    if (byGame()) return card('wait', null, '等別人打牌');          // 先算好放著，按鈕一出來就能馬上回答
    const l = plan.old || [], word = { win: '胡', pon: '碰', kong: '槓', chi: '吃' };
    return card('wait', null, '等別人打牌') + (l.length ? `<p class="soft">可能要叫的牌：</p><div class="want">${l.map(q => `<span>${mini(q.t)}<b>${word[q.k]}</b></span>`).join('')}</div>` : !plan.old ? '' : '<p class="soft">目前沒有值得叫的牌</p>');
  }

  // 回傳 {own, river, hot, html, note}。html 是空的表示沿用上一個答案
  function read(b, c, dealer, buttons) {
    ask = buttons;
    const at = performance.now(), m = mine(b, c), own = m.own; let p = m.p, blur = false;
    const out0 = { own: [], river: [], hot: null, html: '', note: '' };
    // 一直對不上就用猜的，好過不回答；看清楚了會馬上換回來
    if (!p && m.rough && at - (lost || at) > 500) { p = m.rough(); blur = !!p; }
    if (dealer !== undefined) {
      // 三人麻將：一角是空的。連續看到三次才換規則
      const gap = dealer >> 2, L = [0, 1, 2, 3].filter(i => !gap || i !== gap), s = (L.length - L.indexOf(dealer & 3)) % L.length;
      info.gap = info.g === gap ? (info.gap || 0) + 1 : 1; info.g = gap; if (info.gap > 2 && Page.three?.(gap)) { hand = hot = asked = plan = null; memo.clear(); hist = []; }
      info.soul = true; info.n = info.s === s ? (info.n || 0) + 1 : 1; info.s = s; info.at = at; if (info.n > 2) info.seat = s;
    }
    // 雀魂的中央面板不見了：在結算、大廳或看別人胡牌，畫面上的牌不是你的
    if (info.soul && at - info.at > 1200) { p = null; blur = false; hot = null; lost ||= at; if (at - info.at > 2500) { hand = null; return { ...out0, html: card('wait', null, '等牌局開始') }; } }
    const out = { own, river: [], hot: null, html: '', note: '' };
    if (p) {
      const key = JSON.stringify([p.g.c, p.g.melds.map(m => m.k + m.t).sort(), p.g.red]);
      cand = cand.key === key ? { key, n: cand.n + 1 } : { key, n: 1 };
      const sure = Math.min(...own.map(q => q.p)) > .8, extra = hand && p.n === Page.base + 1 && hand.n === Page.base && p.g.melds.length === hand.melds.length && p.g.c.every((n, t) => n >= hand.c[t]);
      if (key !== hand?.key && (cand.n > 1 || sure && extra && !blur)) {
        // 剛吃碰完，不能馬上打同一張
        if (hand && hot && p.n === Page.base + 1 && p.g.melds.length > hand.melds.length) { const m = p.g.melds.at(-1); if (m.k === 'pon' || m.k === 'chi') p.g.ban = [hot.t]; }
        Page.setHand(p); hand = { key, n: p.n, c: p.g.c.slice(), melds: p.g.melds.slice(), blank: p.g.blank || [] }; hot = null; asked = null;
      }
      if (blur) { shaky = p.miss ? `有 ${p.miss} 張看不清楚，先照看得到的牌建議` : '有牌看不清楚，照最像的牌建議'; } else { lost = 0; shaky = ''; }
    } else lost ||= at;
    const t = table(b, own, c); out.river = t.l;
    if (hand && own.length && (blur || at - (lost || at) < 1500)) {
      // 橫放的牌常被手或動畫遮住：手牌沒變就先當作還在立直
      if (riichi && (at - riichi.at > 6000 || !riichi.c.every((n, t) => hand.c[t] >= n))) riichi = null;
      const lie = t.lie || !!riichi; Page.look(t.seen, t.my, lie, { dora: t.dora, seat: info.seat, table: t.seats, kita: t.kita }); held = JSON.stringify([hand.key, t.seen, t.my, lie, t.dora, info.seat, Page.goal?.(), t.seats, t.kita]);
      if (t.lie && hand.n === Page.base && Page.isRiichi?.()) riichi = { c: hand.c, at };
      const h = hand.n === Page.base ? heard(b, own, c, at, t.seats) : (Watch.see(b, own, c.width, c.height, true), null);
      out.hot = h; out.html = hand.n === Page.base + 1 ? once(hand.key + JSON.stringify(byGame() && ask || 0), cut) : h && once(hand.key + h.t + h.left + (asked ? JSON.stringify([asked.chi, asked.pon, asked.win]) : ''), () => claim(h)) || waiting(40);
    }
    // 遊戲給了「和」或「自摸」，手牌看不清楚也照樣喊
    if (byGame() && (ask?.win || ask?.tsumo)) out.html = card('go', null, ask.win ? '胡！' : '自摸！');
    if (blur) out.note = shaky; else if (lost && at - lost > 2000) { out.note = own.length ? `只看清楚 ${own.length} 張牌` : '沒看到你的手牌。遊戲視窗不要縮到最小'; if (at - lost > 6000) out.html = card('wait', null, '等牌局開始'); }
    return out;
  }
  // 換了打法：同一個局面重新算
  const again = () => { said = { key: '' }; plan = null; };
  return { read, reset, again };
})();
