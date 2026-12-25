// 電腦版：每一幀直接照畫面回答。不記流程、不用按，畫面換了答案就跟著換
// 14 張 → 打哪張；13 張又有人打出能叫的牌 → 碰不碰；其他時候 → 先列出哪些牌要叫
const Glance = (() => {
  const KEEP = 2600;                               // 發亮的框會一閃一閃，熄掉這麼久才算過去了
  let row, gone, cand, hand, hot, glows, hist, memo, plan, lost, held, said, riichi;
  const upright = b => Math.abs(Math.sin(b.a)) > .8, mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
  function reset() { row = null; gone = 0; cand = { key: '', n: 0 }; hand = null; hot = null; glows = false; hist = []; memo = new Map(); plan = null; lost = 0; held = ''; riichi = null; said = { key: '' }; Watch.reset(); if (!Page.sample()) Page.clear(); }

  /* ---------- 哪些是自己的牌 ---------- */
  // 視窗不會動：認過一次手牌的位置，之後就看同一個地方，剩幾張都找得到。右邊躺著的是吃碰槓
  function locate(b, c) {
    const L = b.filter(q => upright(q) && q.y > c.height * .7 && q.p > .5), top = Math.max(0, ...L.map(q => q.w * q.l)), big = L.filter(q => q.w * q.l > .75 * top), y = big.length && mid(big.map(q => q.y)), l = big.filter(q => Math.abs(q.y - y) < .5 * q.l);
    if (l.length && l.length % 3 && top > 1.5 * mid(b.map(q => q.w * q.l)) || l.length > 9) return { y: mid(l.map(q => q.y)), w: mid(l.map(q => q.w)), l: mid(l.map(q => q.l)) };
    const o = real(b, c).filter(q => q.line !== false && upright(q)); return o.length >= Page.base - 3 ? { y: mid(o.map(q => q.y)), w: mid(o.map(q => q.w)), l: mid(o.map(q => q.l)) } : null;
  }
  // 大廳擺飾的小牌、選單上的字也會排成一排，太小或沒把握的不算手牌
  const real = (b, c) => { const o = ownTiles(b, c); return o.length && mid(o.map(q => q.w)) > .02 * c.width && mid(o.map(q => q.p)) > .7 ? o : []; };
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
    if (!L.length) { gone ||= performance.now(); if (performance.now() - gone > 1500) { gone = 0; row = null; } return { own: [], p: null }; }
    gone = 0; const end = L.at(-1).x, M = b.filter(q => !L.includes(q) && q.t < 34 && q.x > end + .8 * row.w && q.w > .35 * row.w && Math.abs(q.y - row.y) < .8 * row.l).sort((p, q) => p.x - q.x), own = Recog.assign([...L, ...M], Page.caps());
    const m = sets(M); if (m && fits(L.length + m.length * 3)) return { own, p: Page.make(L, m) };
    const old = real(b, c), p = old.length ? Page.parse(old) : null;             // 吃碰放在別的地方的遊戲
    return p && fits(p.n) && p.hand.length >= L.length ? { own: old, p } : { own, p: null };
  }

  /* ---------- 桌上看得到的牌 ---------- */
  function table(b, own, c) {
    const top = row ? row.y - row.l : c.height * .8, l = b.filter(q => !own.includes(q) && q.t < 34 && q.p > .5 && q.y < top), seen = zero(), my = zero(); let lie = 0;
    for (const q of l) { const at = q.y > c.height * .5 && Math.abs(q.x / c.width - .5) < .13; if (at && !upright(q)) lie++; (at ? my : seen)[q.t]++; }
    hist.push({ seen, my, lie }); if (hist.length > 5) hist.shift();
    const m = k => zero().map((_, t) => mid(hist.map(h => h[k][t])));
    return { l, seen: m('seen'), my: m('my'), lie: mid(hist.map(h => +(h.lie === 1))) > 0 };
  }

  /* ---------- 別人剛打的牌 ---------- */
  const calls = (t, left) => { const k = held + t + left; if (!memo.has(k)) { if (memo.size > 400) memo.clear(); memo.set(k, Page.claim(t, left)); } return memo.get(k); };
  const can = l => l.some(q => q.k !== 'pass');
  function heard(b, own, c, at) {
    const events = Watch.see(b, own, c.width, c.height, true), q = b.filter(q => q.hot && !own.includes(q)).sort((x, y) => y.hot - x.hot)[0];
    if (q) {
      glows = true; if (!hot?.lit || Math.hypot(hot.x - q.x, hot.y - q.y) > .6 * q.w) hot = { x: q.x, y: q.y, lit: true, P: new Float32Array(43), n: 0, left: !upright(q) && q.x < c.width / 2 };
      hot.at = at; hot.n++; q.P.forEach((v, t) => { hot.P[t] += v; });
      // 遊戲只會在能叫的時候發亮，所以只從叫得到的牌裡選
      let best = -1; for (let t = 0; t < 34; t++) if (hot.P[t] > .02 * hot.n && (best < 0 || hot.P[t] > hot.P[best]) && can(calls(t, hot.left))) best = t;
      hot.t = best; hot.red = q.red && q.t === best;
    } else if (!glows && events.length) {          // 畫面卡住時會一次多出好幾張，先看能叫的那張
      const left = e => e.who === '上家' || e.who === '', e = events.filter(e => can(calls(e.t, left(e)))).at(-1) || events.at(-1); hot = { t: e.t, red: e.red, x: e.q.x, y: e.q.y, at: at + 5000, left: left(e) }; }
    if (hot && at - hot.at > KEEP) hot = null;
    return hot && hot.t >= 0 ? hot : null;
  }

  /* ---------- 答案 ---------- */
  // 同一個局面只回答一次，不會看到一半又改口；剛開始讀、牌河還沒看清楚時例外
  const once = (key, f) => { if (said.key !== key || hist.length < 5 || !said.set) said = { key, html: f(), set: hist.length > 4 }; return said.html; };
  const p1 = v => `${Math.max(v > 0 ? 1 : 0, Math.round(v * 100))}%`;
  const card = (tone, id, big, text = '') => `<div class="ans ${tone}">${id === null ? '' : `<span class="t big">${pic(id)}</span>`}<div><strong>${big}</strong>${text ? `<p>${text}</p>` : ''}</div></div>`;
  function cut() {
    const a = Page.advice(); if (a.win) return card('go', null, a.title, '');
    const k = a.kongs?.[0]; if (k?.best) return card('go', k.t, k.word, `勝率 ${p1(a.win1)} → ${p1(k.win)}`);
    return card('', a.id, `${a.riichi?.go ? '立直，' : ''}打 ${nm(a.id)}`, `勝率 ${a.pct}${a.riichi && !a.riichi.go ? '，不要立直' : ''}`);
  }
  function claim(h) {
    const L = calls(h.t, h.left), b = L[0], pass = L.find(q => q.k === 'pass'), id = h.red ? 42 + (h.t - 4) / 9 : h.t; if (!can(L)) return '';
    if (b.k === 'win') return card('go', id, '胡！');
    const o = L.filter(q => q.k !== 'pass' && q.k !== 'win'), show = q => ({ pon: '碰', kong: '槓', chi: '吃' }[q.k]), with3 = q => q.k === 'chi' ? `${[0, 1, 2].map(i => mini(q.low + i)).join('')}　` : '';
    if (b.k !== 'pass') return card('go', id, `${show(b)}！`, `${with3(b)}勝率 ${p1(pass.win)} → ${p1(b.win)}${b.cut === undefined ? '' : `，接著打 ${nm(b.cut)}`}`);
    return card('no', id, `不要${[...new Set(o.map(show))].join('、')}`, `勝率 ${p1(pass.win)}，叫了剩 ${p1(o[0].win)}`);
  }
  // 湊得成一對或順子才可能叫；聽牌時每張都要看能不能胡
  function maybe(t) { const c = hand.c, n = i => i >= 0 && (i / 9 | 0) === (t / 9 | 0) && c[i] > 0; return c[t] > 1 || t < 27 && (n(t - 2) && n(t - 1) || n(t - 1) && n(t + 1) || n(t + 1) && n(t + 2)) || calls(t, false)[0].k === 'win'; }
  // 等牌時先把「哪些牌要叫」算好，一幀只算一點，不會拖慢辨識。每次出完牌算一遍，到下次摸牌前不再變動
  function waiting(ms) {
    if (Page.isRiichi?.()) return card('wait', null, '立直中', '等胡牌');
    const full = hist.length > 4; if (plan?.of !== hand || plan.full !== full) plan = { of: hand, full, t: 0, l: [], old: plan?.hand === hand.key ? plan.old : null, hand: hand.key };
    for (const t0 = performance.now(); plan.t < 34 && performance.now() - t0 < ms; plan.t++) { const L = maybe(plan.t) && Page.appear(plan.t).n ? calls(plan.t, true) : []; if (L.length && L[0].k !== 'pass') plan.l.push({ t: plan.t, k: L[0].k }); }
    if (plan.t > 33) plan.old = plan.l;             // 算好之前先用上一次的
    const l = plan.old || [], word = { win: '胡', pon: '碰', kong: '槓', chi: '吃' };
    return card('wait', null, '等別人打牌') + (l.length ? `<p class="soft">可能要叫的牌：</p><div class="want">${l.map(q => `<span>${mini(q.t)}<b>${word[q.k]}</b></span>`).join('')}</div>` : !plan.old ? '' : '<p class="soft">目前沒有值得叫的牌</p>');
  }

  // 回傳 {own, river, hot, html, note}。html 是空的表示沿用上一個答案
  function read(b, c) {
    const at = performance.now(), { own, p } = mine(b, c), out = { own, river: [], hot: null, html: '', note: '' };
    if (p) {
      const key = JSON.stringify([p.g.c, p.g.melds.map(m => m.k + m.t).sort(), p.g.red]);
      cand = cand.key === key ? { key, n: cand.n + 1 } : { key, n: 1 };
      const sure = Math.min(...own.map(q => q.p)) > .8, extra = hand && p.n === Page.base + 1 && hand.n === Page.base && p.g.melds.length === hand.melds.length && p.g.c.every((n, t) => n >= hand.c[t]);
      if (key !== hand?.key && (cand.n > 1 || sure && extra)) {
        // 剛吃碰完，不能馬上打同一張
        if (hand && hot && p.n === Page.base + 1 && p.g.melds.length > hand.melds.length) { const m = p.g.melds.at(-1); if (m.k === 'pon' || m.k === 'chi') p.g.ban = [hot.t]; }
        Page.setHand(p); hand = { key, n: p.n, c: p.g.c.slice(), melds: p.g.melds.slice() }; hot = null;
      }
      lost = 0;
    } else lost ||= at;
    const t = table(b, own, c); out.river = t.l;
    if (hand && own.length && at - (lost || at) < 1500) {
      // 橫放的牌常被手或動畫遮住：手牌沒變就先當作還在立直
      if (riichi && (at - riichi.at > 6000 || !riichi.c.every((n, t) => hand.c[t] >= n))) riichi = null;
      const lie = t.lie || !!riichi; Page.look(t.seen, t.my, lie); held = JSON.stringify([hand.key, t.seen, t.my, lie]);
      if (t.lie && hand.n === Page.base && Page.isRiichi?.()) riichi = { c: hand.c, at };
      const h = hand.n === Page.base ? heard(b, own, c, at) : (Watch.see(b, own, c.width, c.height, true), null);
      out.hot = h; out.html = hand.n === Page.base + 1 ? once(hand.key, cut) : h && once(hand.key + h.t + h.left, () => claim(h)) || waiting(40);
    }
    if (lost && at - lost > 2000) { out.note = own.length ? `只看清楚 ${own.length} 張牌` : '沒看到你的手牌。遊戲視窗不要縮到最小'; if (at - lost > 6000) out.html = card('wait', null, '等牌局開始'); }
    return out;
  }
  return { read, reset };
})();
