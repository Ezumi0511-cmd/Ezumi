// 即時辨識：鏡頭開著連續看，多幀一致才採用。流程：掃手牌 → 建議打哪張 → 等進牌 → 再建議
const Live = (() => {
  let stream = null, tok = 0, mode = null, hist = [], single = [], pick = null, claim = null, stale = null, gone = 0, src = [], drew = null, forced = [], lastOut = null, offer = null, offerKey = '', shown = [], news = '', wake = null, fails = 0, roi = null, since = 0;
  let now = null, expect = [], absorbed = [], heard = null, blind = [], extra = [], grace = null, stuck = 0, turnNo = 0, hint = { key: '', rows: [], done: true }, frozen = { t: -1, at: 0, n: 0 }, screen = false, said = '', shownHand = '', pip = null, frame = null, last = null;
  const base = () => Page.base, sum = c => c.reduce((a, b) => a + b, 0);
  const auto = () => { if (Page.sample()) return 'mine'; const n = Page.count(); return n === base() + 1 ? 'cut' : n === base() ? 'draw' : 'mine'; };
  const stage = () => mode || auto(), tileName = b => nm(b.red ? 42 + (b.t - 4) / 9 : b.t);
  const status = (s, warn) => { if ($('lmsg').textContent !== s) $('lmsg').textContent = s; $('lmsg').className = warn ? 'warn' : 'soft'; };
  function reset(m = null) { mode = m; hist = []; single = []; pick = claim = null; setOffer(null); gone = 0; stuck = 0; render(); }
  function flash(s) { news = s; const v = $('view'); v.classList.remove('hit'); void v.offsetWidth; v.classList.add('hit'); }

  /* ---------- 鏡頭 ---------- */
  // 讀電腦畫面時直接向系統拿最新一幀：這個分頁被遊戲蓋住時，<video> 會停止更新
  async function feed(my) {
    if (!window.MediaStreamTrackProcessor) return; let rd;
    try { rd = new MediaStreamTrackProcessor({ track: stream.getVideoTracks()[0].clone(), maxBufferSize: 1 }).readable.getReader(); while (my === tok) { const { value, done } = await rd.read(); if (done) break; frame?.close(); frame = value; } } catch (e) { console.warn(e); }
    frame?.close(); frame = null; rd?.cancel().catch(() => {});
  }
  const size = () => frame ? { videoWidth: frame.displayWidth, videoHeight: frame.displayHeight } : $('vid');
  // 分頁在背景時瀏覽器會把計時器拖慢到一分鐘一次，改由背景程式計時
  let clock = null; const nap = ms => !screen || !document.hidden ? wait(ms) : new Promise(r => { clock ??= new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(0),e.data)']))); clock.onmessage = r; clock.postMessage(ms); });
  // 讀電腦畫面時整個視窗都看，外框比例跟著視窗走
  function shape() { const v = size(), a = `${v.videoWidth} / ${v.videoHeight}`; if (screen && v.videoWidth && $('view').style.aspectRatio !== a) { $('view').style.aspectRatio = a; $('view').style.maxWidth = innerWidth < 900 ? `calc(62dvh * ${v.videoWidth / v.videoHeight})` : `calc(100dvh * ${v.videoWidth / v.videoHeight})`; } }
  function crop() {                                // 畫面上看得到的範圍就是辨識的範圍
    if (screen) { const v = size(); return [0, 0, v.videoWidth, v.videoHeight]; }
    const v = $('vid'), r = $('view').getBoundingClientRect(), k = Math.max(r.width / v.videoWidth, r.height / v.videoHeight), w = r.width / k, h = r.height / k;
    return [(v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h];
  }
  function overlay(boxes, W, H, river = [], hit = null) {
    const c = $('ov'), r = $('view').getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d'), k = w / W; x.clearRect(0, 0, w, h);
    // 牌河：淡框表示有在看；正在問要不要碰的那張用粗框
    const hot = hit ? river.reduce((a, q) => Math.hypot(q.x - hit.x, q.y - hit.y) < (a ? Math.hypot(a.x - hit.x, a.y - hit.y) : q.l) ? q : a, null) : claim?.auto ? river.filter(q => q.t === claim.t).sort((a, b) => b.born - a.born)[0] : null;
    for (const q of river) { x.save(); x.translate(q.x * k, q.y * k); x.rotate(q.a - Math.PI / 2); x.lineWidth = (q === hot ? 4 : 1) * d; x.strokeStyle = q === hot ? '#ffd25e' : '#ffffffa0'; x.strokeRect(-q.w * k / 2, -q.l * k / 2, q.w * k, q.l * k); x.restore(); }
    for (const b of boxes) {
      const col = b.p < SURE ? '#ffd25e' : '#2fe08d';
      x.save(); x.translate(b.x * k, b.y * k); x.rotate(b.a - Math.PI / 2); x.lineWidth = 2 * d; x.strokeStyle = col; x.strokeRect(-b.w * k / 2, -b.l * k / 2, b.w * k, b.l * k); x.restore();
      const z = Math.max(9 * d, Math.min(20 * d, b.w * k * .34)), s = tileName(b); x.font = `700 ${z}px "PingFang TC","Microsoft JhengHei",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const tw = x.measureText(s).width + z * .4, y = b.y * k - b.l * k / 2 - z * .75; x.fillStyle = '#06281fdd'; x.fillRect(b.x * k - tw / 2, y - z * .65, tw, z * 1.3); x.fillStyle = b.p < SURE ? '#ffd25e' : '#fff'; x.fillText(s, b.x * k, y);
    }
  }
  async function openCam() { return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } } }); }
  const openSrc = () => screen ? navigator.mediaDevices.getDisplayMedia({ audio: false, video: { width: { ideal: 2560 }, height: { ideal: 1440 }, frameRate: { ideal: 30 } } }) : openCam();
  async function start(kind) {
    screen = kind === 'screen'; $('cam').classList.toggle('screen', screen); if (!screen) $('view').style.aspectRatio = $('view').style.maxWidth = '';
    const my = ++tok; fails = 0; news = ''; Watch.reset(); last = null; now = null; roi = null; heard = null; expect = []; absorbed = []; frozen = { t: -1, at: performance.now(), n: 0 };
    try {
      stream = await openSrc(); if (my !== tok) return stop();
      if (screen) stream.getVideoTracks()[0].onended = () => { if (my === tok) { stop(); say('已停止分享畫面。'); } };
      $('vid').srcObject = stream; if (!$('cam').open) $('cam').showModal(); reset(null); status(screen ? '正在讀取畫面…' : '正在開鏡頭…');
      await Promise.race([$('vid').play().catch(() => {}), wait(4000)]);        // 有些瀏覽器不回應 play()，畫面有了就開始
    } catch (e) { stop(); if (kind === 'screen') return say('沒有選擇要讀取的視窗。再按一次「讀取電腦畫面」，選麻將遊戲的視窗。', true); return say(e && e.name === 'NotFoundError' ? '找不到相機，請改用照片或手動點牌。' : '相機沒有開啟。請在 iPhone 設定允許使用相機，或改用照片。', true); }
    if (my !== tok) return;
    navigator.wakeLock?.request('screen').then(w => { if (my === tok) wake = w; else w.release(); }, () => {});   // 不必等它
    if (screen) { said = shownHand = ''; Glance.reset(); $('lbody').innerHTML = '<div class="ans wait"><div><strong>等牌局開始</strong></div></div>'; $('lstrip').innerHTML = ''; feed(my); Fast.load(); }
    loop(my);
  }
  // 鏡頭畫面停住（來電、切換 App、系統收回鏡頭）：先叫它繼續播，不行就重開鏡頭
  async function thaw(my) {
    const v = $('vid'), at = performance.now(); if (v.currentTime !== frozen.t) { frozen = { t: v.currentTime, at, n: 0 }; return false; }
    if (at - frozen.at < 2500) return false;
    frozen.at = at; status('畫面停住了，正在恢復鏡頭…', true);
    if (frozen.n++ % 2 === 0) { await Promise.race([v.play().catch(() => {}), wait(1500)]); return true; }
    stream?.getTracks().forEach(t => t.stop()); const s = await openCam().catch(() => null); if (my !== tok) { s?.getTracks().forEach(t => t.stop()); return true; }
    if (s) { stream = s; v.srcObject = s; await Promise.race([v.play().catch(() => {}), wait(3000)]); } return true;
  }
  function stop() { tok++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('vid').srcObject = null; wake?.release?.().catch(() => {}); wake = null; pip?.close(); if ($('cam').open) $('cam').close(); Page?.draw(); }
  document.addEventListener('visibilitychange', async () => {     // 切回來時 iPhone 會把鏡頭停掉，自動接回
    if (screen || document.hidden || !stream || stream.getVideoTracks()[0]?.readyState === 'live') return;
    try { stream = await openCam(); $('vid').srcObject = stream; await $('vid').play(); } catch { stop(); }
  });
  // 任何一幀出錯都只跳過那一幀，不會讓辨識停掉
  async function loop(my) { while (my === tok) try { await turn(my); } catch (e) { console.error(e); hist = []; single = []; status('這一幀讀不出來，繼續看', true); await wait(300); } }
  const G = document.createElement('canvas');      // 重複使用同一張畫布，免得手機記憶體越吃越多
  async function turn(my) {
    const v = $('vid');
    if (screen) return watch(my);
    if (document.hidden) return wait(200); if (await thaw(my)) return;
    if (pick || claim && !claim.auto) { status(pick ? '選牌中，選好或按取消就會繼續看' : ''); return wait(120); }
    if (!v.videoWidth) return wait(120);
    const st = stage(), t0 = performance.now(), full = crop(), W = full[2], H = full[3], hand = st === 'mine' || st === 'cut' || st === 'draw';
    // 看牌桌要整個畫面、解析度高一點；看手牌只要那一條，快很多。兩種輪流，桌上有新牌時多看牌桌
    const board = (st === 'draw' || st === 'cut') && (turnNo++ % (st === 'cut' ? 4 : 2) === 0 || Watch.busy() && turnNo % 3 > 0);
    const zone = board ? [0, 0, 1, 1] : hand && roi && ++since < 5 ? roi : (since = 0, st === 'other' ? [.2, .12, .6, .76] : [0, 0, 1, 1]);
    const a = [full[0] + zone[0] * W, full[1] + zone[1] * H, zone[2] * W, zone[3] * H], g = grab(v, v.videoWidth, v.videoHeight, a, st === 'table' || board ? 1920 : 1500, G), k = zone[2] * W / g.width;
    let b; try { b = await see(g, st === 'table' || board ? 1120 : st === 'other' || st === 'dora' ? 480 : zone === roi ? 960 : 800); fails = 0; }
    catch (e) { console.error(e); if (++fails > 2 || e.message === 'stuck') { status('辨識卡住了，正在自動重新啟動…', true); await revive().catch(() => {}); fails = 0; } return wait(400); }
    if (my !== tok || st !== stage() || pick || claim && !claim.auto) return;
    const c = { width: W, height: H }; for (const q of b) { q.x = q.x * k + zone[0] * W; q.y = q.y * k + zone[1] * H; q.w *= k; q.l *= k; }
    now = null;
    if (hand) {
      const m = ownTiles(b, c);
      if (m.length > 3) { const l = Math.max(...m.map(q => q.l)), y0 = Math.max(0, Math.min(...m.map(q => q.y)) - l * 1.5), y1 = Math.min(H, Math.max(...m.map(q => q.y)) + l * 1.5); roi = (y1 - y0) < H * .7 ? [0, y0 / H, 1, (y1 - y0) / H] : null; } else { if (roi && zone === roi) since = 9; roi = null; }
    }
    ({ mine, cut: play, draw: play, other: play, table, dora })[st](b, c, st);
    if (board && now) look(b, c, st);
    await wait(Math.min(400, 30 + (performance.now() - t0) * .2));         // 留一點空檔，手機比較不燙
  }

  /* ---------- 電腦版 ---------- */
  // 每一幀看整個畫面，直接問 Glance 要答案。有顯示卡時約 0.15 秒一次，沒有就用 CPU
  async function watch(my) {
    shape(); const { videoWidth: W, videoHeight: H } = size(), src = frame || $('vid'), t0 = performance.now(); if (!W) return nap(120);
    let b;
    try {
      if (frame && last?.src === src) b = last.b;    // 畫面沒有更新：沿用上一次的結果
      else if (Fast.on) b = await Fast.see(src, W, H, 1600);
      else { const g = grab(src, W, H, null, 2560, G), k = W / g.width; b = await see(g, 1280, true); if (Fast.ready) await Fast.check(g, 1280, b).catch(Fast.drop); for (const q of b) { q.x *= k; q.y *= k; q.w *= k; q.l *= k; } }
      fails = 0;
    } catch (e) { console.error(e); if (Fast.on) { Fast.drop(); Fast.load(); return; } if (++fails > 2 || e.message === 'stuck') { status('辨識卡住了，正在自動重新啟動…', true); await revive().catch(() => {}); fails = 0; } return nap(400); }
    if (my !== tok) return;
    last = { src, b };
    const r = Glance.read(b.map(q => ({ ...q })), { width: W, height: H }, b.dealer, b.ask); overlay(r.own, W, H, r.river, r.hot); status(r.note, !!r.note);
    const say = r.html.replace(/\d+%/g, ''); if (say && say !== said) { said = say; $('lbody').innerHTML = r.html; }
    const h = strip(); if (h !== shownHand) { shownHand = h; $('lstrip').innerHTML = h; }
    return nap(Math.max(8, 100 - (performance.now() - t0)));
  }

  /* ---------- 看牌桌：別人打了什麼 ---------- */
  function look(b, c, st) {
    const at = performance.now(), news = Watch.see(b, now.own, c.width, c.height); expect = expect.filter(q => at - q.at < 20000); absorbed = absorbed.filter(q => at - q.at < 12000);
    for (const e of news) {
      const i = expect.findIndex(q => q.t === e.t); if (i >= 0) { expect.splice(i, 1); continue; }         // 我剛打的那張
      if (st !== 'draw' || stage() !== 'draw' || Page.rin() === 1 || now.lost.includes(e.t)) { absorbed.push({ t: e.t, at }); continue; }
      hear(e, at);
    }
    // 牌河自動記到「已看到」，剩餘張數才準。正在問要不要碰的那張先不算
    const n = Watch.counts(); if (claim?.auto) n[claim.t] = Math.max(0, n[claim.t] - 1);
    for (const m of Page.hand().melds) if (!now.p.shown.some(s => s.t === m.t && (s.k === 'chi') === (m.k === 'chi'))) { const ts = Engine.meldTiles(m); if (ts.every(t => n[t] >= (m.k === 'chi' ? 1 : 3))) ts.forEach(t => { if (n[t]) n[t]--; }); }
    if (Page.observe(n) && !pick && !claim) refresh();
  }
  // 同一手牌、同一張只算一次，提示才會馬上出來
  let memo = { key: '', m: new Map() };
  function calls(t, left = Page.left()) { const key = JSON.stringify(Page.hand()) + !!Page.isRiichi?.() + (Page.goal?.() || ''), k = t + '-' + left; if (memo.key !== key) memo = { key, m: new Map() }; if (!memo.m.has(k)) memo.m.set(k, Page.claim(t, left)); return memo.m.get(k); }
  const sent = t => { const i = absorbed.findIndex(q => q.t === t); if (i >= 0) absorbed.splice(i, 1); else expect.push({ t, at: performance.now() }); };
  function hear(e, at) {
    Page.setLeft(e.who === '' || e.who === '上家'); heard = { t: e.t, at }; const L = calls(e.t);
    if (L.some(q => q.k !== 'pass')) { claim = { t: e.t, red: e.red, p: 1, f: null, auto: true, who: e.who }; flash(`${e.who || '別人'}打 ${tileName(e)}`); }
    else { claim = null; news = `${e.who || '別人'}打 ${tileName(e)}，不能吃碰`; }
    render();
  }

  /* ---------- 每一步 ---------- */
  let pace = 400;                                  // 每幀大約幾毫秒，慢的手機就把記憶拉長
  const push = (l, b) => { const t = performance.now(); if (l.length) pace = pace * .7 + Math.min(3000, t - l.at(-1).t) * .3; l.push({ t, b }); while (l.length > 8 || t - l[0].t > Math.max(4000, pace * 9)) l.shift(); return l.map(q => q.b); };
  const minus = (a, b) => a.flatMap((n, t) => Array(Math.max(0, n - b[t])).fill(t));
  function mine(b, c) {
    const own = ownTiles(b, c); overlay(own, c.width, c.height);
    if (!own.length) { hist = []; setOffer(null); return status('把你的整排牌放進畫面'); }
    const f = Recog.fuse(push(hist, own), Page.caps()), p = Page.parse(f.boxes), low = Math.min(...f.boxes.map(q => q.p));
    if (fits(p.n) && !own.edge && (f.n >= (p.n === base() ? 4 : 3) && low >= SURE || f.n >= 6)) return take(p, f.boxes);
    status(own.edge ? `看到 ${p.n} 張，旁邊有牌被切到，拿遠一點` : fits(p.n) ? `看到 ${p.n} 張，拿穩，正在確認` : p.n < base() ? `看到 ${p.n} 張，還差 ${base() - p.n} 張` : `看到 ${p.n} 張，多了 ${p.n - base() - 1} 張，只留自己的牌`, own.edge || !fits(p.n));
    setOffer(!fits(p.n) && f.n >= 5 && p.n < base() ? { key: 'part' + p.n, html: btn('part', `先用這 ${p.n} 張，其他自己補`), run: () => { Page.setHand(p); src = f.boxes; reset(); } } : null);
  }
  function take(p, boxes, text) {
    Page.setHand(p); src = boxes.map(q => ({ t: q.t, p: q.p, f: q.f })); drew = null; forced = []; blind = []; extra = []; grace = null;
    flash(text || `認出 ${p.n} 張${p.g.unsure.length ? '，有「?」的請核對' : ''}`); stale = null; reset();
  }
  // 整排手牌都在畫面裡時，和記錄的手牌比較：少一張就是打出，多一張就是進牌
  function compare(b, c, st) {
    const H = Page.hand().c, nH = sum(H), own = ownTiles(b, c);
    if (own.length < (st === 'cut' && nH === 2 && H[own[0]?.t] ? 1 : 2) || own.length < nH - 5) return null;
    const f = Recog.fuse(push(hist, own), Page.caps()), p = Page.parse(f.boxes);
    let lost = minus(H, p.g.c), got = minus(p.g.c, H);
    for (const [from, to] of forced) if (lost.includes(to) && got.includes(from)) { lost.splice(lost.indexOf(to), 1); got.splice(got.indexOf(from), 1); }
    // 同一張這次看成別的：那張牌對原本的答案仍有一點把握，就當作沒變
    for (const l of lost.slice()) {
      let hit = null; for (const t of got) for (const q of f.boxes) if (q.t === t && q.P[l] > .04 && (!hit || q.P[l] > hit.v)) hit = { t, v: q.P[l] };
      if (hit) { lost.splice(lost.indexOf(l), 1); got.splice(got.indexOf(hit.t), 1); }
    }
    const take1 = (l, t) => { const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); return i >= 0; };
    // 你更正過的牌，鏡頭又認成第三種：照你說的
    for (const [, to] of forced) if (lost.length === 1 && got.length === 1 && lost[0] === to && !(f.boxes.filter(q => q.t === got[0]).some(q => q.p > .9))) { lost = []; got = []; }
    // 你手動補的牌鏡頭看不到（或一直認成別張）：記住它在手上，不要卡住
    if (grace && performance.now() > grace.till) grace = null;
    if (grace) for (const t of grace.t) take1(got, t);
    for (const q of blind.slice()) {
      if (!lost.includes(q.t)) { if (f.n > 3) blind.splice(blind.indexOf(q), 1); continue; }
      if (q.as === null && st === 'cut' && got.length === 1 && f.n > 2) q.as = got[0];      // 要打牌時不會多出牌：那就是鏡頭把它看成別張
      if (q.as === null) take1(lost, q.t); else if (got.includes(q.as)) { take1(lost, q.t); take1(got, q.as); }
    }
    for (const t of extra.slice()) if (!take1(got, t) && f.n > 3) take1(extra, t);
    // 三張本來就都在手上，只是排得比較開：不是吃碰，放回手牌
    const back = l => { for (const t of l) { const i = lost.indexOf(t); if (i >= 0) lost.splice(i, 1); } };
    const fresh = p.fresh.filter(m => { const ts = Engine.meldTiles(m), l = lost.slice(); if (ts.length < 4 && ts.every(t => { const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); return i >= 0; })) { back(ts); return false; } if (m.k === 'akong' && H[m.t] < 3) { back(m.b.map(q => q.t)); return false; } return true; });
    // 四張一起消失：蓋起來的暗槓，桌上可能還看得到一兩張
    for (let t = 0; t < 34; t++) if (H[t] === 4) { const n = lost.filter(x => x === t).length; if (n > 1) for (let i = n; i < 4; i++) lost.push(t); }
    return now = { own, n: f.n, p, lost: lost.sort((a, b) => a - b), got, fresh, up: p.up, boxes: f.boxes, edge: own.edge };
  }
  function play(b, c, st) {
    if (st === 'other' && auto() !== 'draw') { overlay([], c.width, c.height); return status(''); }
    const r = st === 'other' ? null : compare(b, c, st);
    if (st === 'draw') $('guide').hidden = !!r;
    if (r) {
      overlay(r.own, c.width, c.height, Watch.list()); single = []; if (++gone > 1) stale = null;
      const { lost, got, n, edge } = r, key = lost.length + '-' + got.length, at = t => r.boxes.filter(q => q.t === t).sort((x, y) => x.p - y.p)[0];
      if (st === 'cut') {
        if (key === '1-0' && !edge && !r.up.length && !canAdd(r, lost[0])) { if (n >= 4) return threw(lost[0], true); return status(`少了 ${nm(lost[0])}，確認中`); }
        if (key === '0-0' && !r.up.length) { stuck = 0; setOffer(null); return status('打出後會自動接下一步'); }
      } else {
        if (key === '0-1' && !r.up.length && !r.fresh.length) { const q = at(got[0]); if (n >= 3 && q.p >= .5) return drawn(q, true); if (n >= 7) which(q, st); return status(`多了 ${nm(got[0])}，確認中`); }
        if (key === '0-0' && !r.up.length) { stuck = 0; setOffer(null); const k = Watch.size(); return status(Page.rin() === 1 ? '等你補牌。手牌保持在畫面裡就好' : k ? `正在看牌桌（${k} 張），有人打牌會告訴你能不能碰` : '只看到你的手牌。把整張牌桌放進畫面，才能提示碰槓'); }
        if (key === '1-1' && !edge && !r.up.length && !canAdd(r, lost[0])) { if (n >= 6) { const q = at(got[0]); Page.drawn(q.t, q.red); src.push(q); Page.out(lost[0]); sent(lost[0]); flash(`你摸 ${tileName(q)}，打 ${nm(lost[0])}`); drew = null; return reset(); } return status('手牌有變，確認中'); }
      }
      if (!edge) {
        const all = guess(r, st), seen = r.fresh.length + r.up.length > 0; let o = all.filter(q => agrees(q, r));
        // 剛才看到別人打哪張，就知道是吃碰哪張；一對牌一起不見，也只可能是碰
        const h = heard && performance.now() - heard.at < 30000 ? heard.t : -1, by = o.filter(q => q.do[0][0] === 'call' && q.do[0][3] === h), one = by.length > 1 ? by.filter(q => !q.do.some(s => s[0] === 'out' && s[1] === h)) : by;
        if (one.length === 1) o = [{ ...one[0], sure: true }]; else if (o.length === 1 && n > 6) o[0].sure = true;
        if (o.length === 1 && (seen || o[0].sure)) { if (n >= (o[0].do.some(s => s[1] === 'add') ? 6 : 4)) return happen(o[0], at); return status(`${o[0].text}？確認中`); }
        const l = o.length ? o : all;
        if (l.length) { if (n < 4) return status('手牌有變，確認中'); setOffer({ key: 'call' + l.map(q => q.text).join(), html: `<p>${lost.length ? `少了 ${lost.map(nm).join('、')}` : ''}${got.length ? `${lost.length ? '，' : ''}多了 ${got.map(nm).join('、')}` : ''}。剛才是哪一種？</p>` + l.map((q, i) => btn('called', q.text, i)).join(''), run: i => happen(l[i], at) }); return status(''); }
      }
      if (n >= 7 && !edge && fits(r.p.n) && !forced.length && !blind.length && !r.fresh.some(m => m.b.some(q => q.small))) return take(r.p, r.boxes, '手牌和剛才不同，已重新讀取');
      // 一直對不起來就讓你決定，不要卡在這裡
      stuck ||= performance.now();
      if (performance.now() - stuck > 5000) setOffer({ key: 'stuck' + key + fits(r.p.n), html: '<p>畫面和記錄的手牌對不起來，要用哪一個？</p>' + btn('fix', '照記錄繼續', 1) + (fits(r.p.n) ? btn('fix', '照畫面的', '') : ''), run: v => { if (v) { lost.forEach((t, i) => blind.push({ t, as: got[i] ?? null })); extra.push(...got.slice(lost.length)); news = '照記錄繼續'; stuck = 0; hist = []; setOffer(null); render(); } else take(r.p, r.boxes, '已改用畫面上的手牌'); } });
      return status(edge ? '有牌被畫面切到，拿遠一點' : `和記錄的手牌不同：${[lost.length ? '少了 ' + lost.slice(0, 4).map(nm).join('、') : '', got.length ? '多了 ' + got.slice(0, 4).map(nm).join('、') : ''].filter(Boolean).join('，')}`, true);
    }
    hist = [];
    // 單獨一張：放在中間的框裡
    const W = c.width, H = c.height, near = b.filter(q => q.w > .11 * Math.min(W, H) && Math.abs(q.x - W / 2) < .24 * W && Math.abs(q.y - H / 2) < .3 * H && !Recog.cut(q, W, H)).sort((x, y) => Math.hypot(x.x - W / 2, x.y - H / 2) - Math.hypot(y.x - W / 2, y.y - H / 2))[0];
    overlay(near ? [near] : [], W, H);
    if (!near) { if (++gone > 1) { stale = null; single = []; } return status(st === 'cut' ? '' : st === 'other' ? '把別人打的那張放進中間的框' : '把摸進的那張放進中間的框，或讓整排牌都入鏡'); }
    if (st === 'cut') return status('');
    if (near.t === stale) return status(`這張 ${nm(near.t)} 已經算過，請換下一張`);
    gone = 0; const f = Recog.fuse(push(single, [near]), caps1()), q = f.boxes[0];
    if (!q) return;
    // 白板整張沒有圖案，把握度天生低：連看很多幀都是它、又沒有別的可能，就算數
    const blank = q.t === 33 && f.n >= 7 && q.p >= .4 && Math.max(...q.P.subarray(0, 33)) < .08;
    if (f.n >= 3 && q.p >= .75 || f.n >= 6 && q.p >= .55 || blank) return st === 'other' ? ask(q) : drawn(q);
    status(`像是 ${tileName(q)}，拿穩一點`);
    if (single.length >= 8) which(q, st);
  }
  // 這張最多還能有幾張：只扣自己手上的，牌河可能記錯，不拿來擋
  const caps1 = () => { const c = Page.caps(), h = Page.hand(); h.c.forEach((n, t) => { c[t] -= n; }); h.melds.forEach(m => Engine.meldTiles(m).forEach(t => { c[t]--; })); return c.map(n => Math.max(0, n)); };
  // 看不清楚就問，答案順便記住
  function which(q, st) {
    const top = Array.from(q.P.subarray(0, 42)).map((v, t) => [v, t]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(x => x[1]);
    setOffer({ key: 'top' + top.join(), html: '<p>看不太清楚，是哪一張？</p>' + top.map(t => btn('top', nm(t), t)).join('') + btn('type', '都不是'), run: t => { Taught.add(+t, q.f); const z = { ...q, t: +t, red: false }; st === 'other' ? ask(z) : drawn(z); } });
  }
  // 少了兩或三張：可能的吃碰（三張時其中一張是打出的）
  function called(lost) {
    const out = [], pair = (a, b, cut) => {
      const s = cut === undefined ? '' : `，打 ${nm(cut)}`; if (a > b) [a, b] = [b, a];
      if (a === b) out.push({ k: 'pon', low: a, t: a, out: cut, text: `碰 ${nm(a)}${s}` });
      else if (a < 27 && (a / 9 | 0) === (b / 9 | 0) && b - a <= 2) for (const low of [b - 2, b - 1, a]) if (low >= 0 && low <= a && low + 2 >= b && low % 9 <= 6 && (low / 9 | 0) === (a / 9 | 0) && !out.some(q => q.low === low && q.out === cut && q.k === 'chi')) out.push({ k: 'chi', low, t: [low, low + 1, low + 2].find(x => x !== a && x !== b), out: cut, text: `吃 ${[0, 1, 2].map(i => nm(low + i)).join('')}${s}` });
    };
    if (lost.length === 2) pair(...lost);
    else { if (lost[0] === lost[1] && lost[1] === lost[2]) out.push({ k: 'kong', low: lost[0], t: lost[0], text: `槓 ${nm(lost[0])}` }); [...new Set(lost)].forEach(t => { const l = lost.slice(); l.splice(l.indexOf(t), 1); pair(l[0], l[1], t); }); }
    return out.slice(0, 6);
  }
  // 碰過的牌又少一張：可能是打出，也可能是加槓。畫面裡那組碰還是三張就一定是打出
  const canAdd = (r, t) => !Page.just() && Page.hand().melds.some(m => m.k === 'pon' && m.t === t) && !r.p.shown.some(m => m.k === 'pon' && m.t === t);
  // 手牌的變化可能是哪些動作造成的：[{do: [[動作, …]], text, sure}]
  function guess(r, st) {
    const { lost, got } = r, out = [], H = Page.hand(), same = l => l.length && l.every(t => t === l[0]), g = got[0], uniq = [...new Set(lost)], less = (t, n = 1) => { const l = lost.slice(); for (let i = 0; i < n; i++) l.splice(l.indexOf(t), 1); return l; };
    const put = (steps, sure) => out.push({ do: steps, sure, text: steps.filter((s, i) => !(s[0] === 'draw' && steps[i + 1]?.[0] === 'kong' && s[1] === steps[i + 1][2])).map(([a, k, low, t]) => a === 'draw' ? `摸 ${nm(k)}` : a === 'out' ? `打 ${nm(k)}` : a === 'kong' ? `${k === 'add' ? '加槓' : '暗槓'} ${nm(low)}` : k === 'chi' ? `吃 ${[0, 1, 2].map(i => nm(low + i)).join('')}` : `${k === 'pon' ? '碰' : '明槓'} ${nm(t)}`).join('，') });
    if (got.length > 1 || lost.length > 6) return out;
    const room = H.melds.length < Page.sets, ponned = t => H.melds.some(m => m.k === 'pon' && m.t === t), tail = l => [...(got.length ? [['draw', g]] : []), ...l.map(t => ['out', t])];
    if (st === 'cut') {
      if (Page.just()) { if (lost.length === 1 && !got.length) put([['out', lost[0]]], true); return out; }
      for (const t of uniq) {
        const k = lost.filter(x => x === t).length;
        if (k === 4 && room) { const l = less(t, 4); if (l.length <= got.length) put([['kong', 'akong', t], ...tail(l)], true); }
        else if (ponned(t)) { const l = less(t); if (l.length <= got.length) put([['kong', 'add', t], ...tail(l)]); }
      }
      if (lost.length === 1 && !got.length) put([['out', lost[0]]]);
      return out;
    }
    if (!lost.length && !got.length) { for (const t of r.up) put([['draw', t], ['kong', 'add', t]], true); return out; }
    if (lost.length === 1 && got.length === 1) { put([['draw', g], ['out', lost[0]]]); if (ponned(lost[0])) put([['draw', g], ['kong', 'add', lost[0]]]); return out; }
    if (!lost.length && got.length === 1) { for (const t of r.up) put([['draw', t], ['kong', 'add', t], ['draw', g]]); return out; }
    if (!room) return out;
    for (const t of uniq) {
      const k = lost.filter(x => x === t).length;
      if (k === 4 && got.length && lost.length === 4) put([['draw', g], ['kong', 'akong', t]], true);
      if (k === 3 && less(t, 3).length <= got.length) { const l = less(t, 3); put([['call', 'kong', t, t], ...tail(l)]); put([['draw', t], ['kong', 'akong', t], ...tail(l)]); }
    }
    if (!got.length && (lost.length === 2 || lost.length === 3)) for (const q of called(lost)) if (q.k !== 'kong') put([['call', q.k, q.low, q.t], ...(q.out === undefined ? [] : [['out', q.out]])]);
    return out.slice(0, 7);
  }
  // 這個猜測和畫面裡亮出來的牌合不合
  function agrees(q, r) {
    const did = q.do.filter(s => s[0] === 'call' || s[0] === 'kong').map(s => s[0] === 'call' ? { k: s[1], t: s[2] } : { k: s[1], t: s[2] });
    for (const t of r.up) { const i = did.findIndex(m => m.k === 'add' && m.t === t); if (i < 0) return false; did.splice(i, 1); }
    for (const f of r.fresh) { const i = did.findIndex(m => m.t === f.t && (f.k === 'chi' || f.k === 'pon' ? m.k === f.k : f.k === 'akong' ? m.k === 'akong' : m.k === 'kong' || m.k === 'akong' && !f.side)); if (i < 0) return false; did.splice(i, 1); }
    return !did.some(m => m.k === 'add' && r.p.shown.some(s => s.k === 'pon' && s.t === m.t));
  }
  function happen(q, at) {
    Page.all(() => { for (const [a, k, low, t] of q.do) {
      if (a === 'draw') { const b = at(k); Page.drawn(k, b?.red); if (b) src.push(b); } else if (a === 'out') { Page.out(k); sent(k); } else if (a === 'kong') Page.kong(k, low); else Page.call(k, low, t);
    } });
    const last = q.do.at(-1); drew = last[0] === 'draw' ? { ...(at(last[1]) || { t: last[1], p: 1 }) } : null; lastOut = null; stale = null; if (q.do.some(s => s[0] === 'call')) heard = null; flash(q.text + rinNote()); reset();
  }
  const rinNote = () => Page.rin() === 1 ? `，要補一張牌${Page.setDora ? '。新的寶牌指示牌按「寶牌」掃' : ''}` : '';
  function drawn(q, seen) {
    if (seen && lastOut && lastOut.t === q.t && performance.now() - lastOut.at < 5000) { Page.undo(); lastOut = null; flash(`${nm(q.t)} 還在手上，剛才只是被擋住`); return reset(); }
    stale = q.t;
    if (q.t > 33) { Page.flower(q.t); flash(`補花 ${nm(q.t)}，再摸一張`); return reset(); }
    Page.drawn(q.t, q.red); drew = q; src.push({ t: q.t, p: q.p, f: q.f }); flash(`進牌 ${tileName(q)}`); reset();
  }
  function threw(t, seen) {
    lastOut = seen ? { t, at: performance.now() } : null; Page.out(t); sent(t); const i = src.findIndex(q => q.t === t); if (i >= 0) src.splice(i, 1);
    stale = seen ? null : drew?.t ?? null; drew = null; flash(`打出 ${nm(t)}`); reset();
  }
  function ask(q) { if (q.t > 33 || auto() !== 'draw') return; stale = q.t; claim = q; heard = { t: q.t, at: performance.now() }; flash(`別人打 ${tileName(q)}`); render(); }
  function table(b, c) {
    // 畫面裡如果也有自己的手牌就扣掉
    const own = Recog.mine(b, c.width, c.height).filter(q => q.line !== false), H = Page.hand().c.slice(); let same = 0; for (const q of own) if (H[q.t] > 0) { H[q.t]--; same++; }
    const l = (own.length > 4 && same >= own.length * .7 ? b.filter(q => !own.includes(q)) : b).filter(q => q.t < 34 && !Recog.cut(q, c.width, c.height));
    overlay(l, c.width, c.height); shown = l; status(l.length ? '從上方拍，讓牌河都入鏡' : '把牌河放進畫面'); if ($('ltake')) { $('ltake').disabled = !l.length; $('ltake').textContent = `記下這 ${l.length} 張`; }
  }
  function dora(b, c) {
    const W = c.width, H = c.height, l = b.filter(q => q.t < 34 && Math.abs(q.x - W / 2) < .36 * W && Math.abs(q.y - H / 2) < .3 * H && !Recog.cut(q, W, H)); overlay(l, W, H);
    if (!l.length || l.length > 5) { hist = []; return status(l.length ? '太多張了，靠近一點只拍指示牌' : '把翻開的指示牌放進中間的框'); }
    const f = Recog.fuse(push(hist, l), Page.caps()); if (f.n >= 4 && Math.min(...f.boxes.map(q => q.p)) >= SURE) { flash(Page.setDora(f.boxes)); return reset(); } status('拿穩，正在確認');
  }

  /* ---------- 下方面板 ---------- */
  const btn = (a, label, v = '', cls = '') => `<button data-l="${a}" data-v="${v}"${cls ? ` class="${cls}"` : ''}>${label}</button>`;
  function setOffer(o) { if ((o?.key || '') === offerKey && !!o === !!offer) { if (o) offer = o; return; } offer = o; offerKey = o?.key || ''; $('loffer').innerHTML = o ? o.html : ''; }
  const palette = () => `<div class="pal">${Page.tiles().filter(t => t < 34 || t > 41 || pick.kind !== 'hand').map(t => `<button class="t" data-l="tile" data-v="${t}" aria-label="${nm(t)}"${t === 34 || t === 42 ? ' style="grid-column-start:1"' : ''}>${pic(t)}</button>`).join('')}</div>`;
  function render() {
    $('lmodes').hidden = screen;
    if (screen) { $('guide').hidden = true; setOffer(null); $('lfoot').innerHTML = (window.documentPictureInPicture ? btn('pip', '浮動小窗', '', 'main') : '') + goalBtn() + btn('shot', '存訓練圖') + btn('end', '結束'); return; }
    const st = stage(), h = Page.sample() ? { faces: [], melds: [] } : Page.faces();
    $('lmodes').innerHTML = [['', '我的牌'], ['other', '別人打的'], ['table', '牌河'], ...(Page.setDora ? [['dora', '寶牌']] : [])].map(([k, l]) => `<button data-l="mode" data-v="${k}" aria-pressed="${(mode === 'mine' ? '' : mode || '') === k}">${l}</button>`).join('');
    $('guide').hidden = !['draw', 'other', 'dora'].includes(st);
    $('lstrip').innerHTML = h.faces.map(f => `<button class="t${f.last ? ' last' : ''}${f.q ? ' q' : ''}${pick && pick.kind === 'hand' && pick.f.t === f.t ? ' sel' : ''}" data-l="strip" data-v="${f.id}" data-n="${f.t}" aria-label="${nm(f.id)}${f.q ? '，請核對' : ''}">${pic(f.id)}</button>`).join('') + h.melds.map(l => `<span class="lm">${l.map(mini).join('')}</span>`).join('');
    const top = news ? `<p class="news">${esc(news)}</p>` : '';
    $('lbody').innerHTML = pick ? picker() : claim ? claimCard() : top + ({ mine: mineCard, cut: cutCard, draw: drawCard, other: () => auto() === 'draw' ? '<strong>別人打了什麼？</strong>' + leftSeg() : `<strong>${auto() === 'cut' ? '先打出一張' : '先看你的手牌'}</strong><p>手上剛好 ${base()} 張時，才能判斷要不要吃碰。</p>`, table: () => `<strong>拍牌河</strong><p>記下已經出現的牌，剩餘張數會更準。</p><button class="main" id="ltake" data-l="take" disabled>記下這 0 張</button>`, dora: () => '<strong>拍寶牌指示牌</strong>' })[st]();
    if (claim && !claim.auto) status(''); if (st === 'draw' && !pick && !claim) hints();
    $('lfoot').innerHTML = pick || claim && !claim.auto ? '' : goalBtn() + (st === 'draw' || st === 'other' && auto() === 'draw' ? btn('type', '用點的') : '') + (st === 'mine' ? btn('add', '自己補一張') : btn('rescan', '重掃手牌')) + btn('undo', '復原') + btn('new', '新的一局') + (Taught.L.length ? btn('forget', `忘記教過的 ${Taught.L.length} 張`) : '');
  }
  const leftSeg = () => Page.three?.() ? '' : `<div class="seg">${btn('left', '上家打的', 1).replace('<button', `<button aria-pressed="${Page.left()}"`)}${btn('left', '對家或下家').replace('<button', `<button aria-pressed="${!Page.left()}"`)}</div>`;
  const mineCard = () => { const n = Page.sample() ? 0 : Page.count(); return n && !fits(n) ? `<strong>${n < base() ? `還差 ${base() - n} 張` : `多了 ${n - base() - 1} 張`}</strong><p>重新對準整排牌，或點上面的牌修改。</p>` : '<strong>先看你的手牌</strong><p>整排牌放進畫面，認到就會自動繼續。</p>'; };
  function cutCard() {
    const a = Page.advice(), wrong = drew ? btn('wrong', '進牌認錯了') + (drew.t < 34 && mayCall(drew.t) ? btn('notdrawn', '不是摸的，是吃碰') : '') : '', K = a.kongs || [], best = K[0]?.best ? K[0] : null;
    if (a.win) return `<div class="lhero"><div><strong>${a.title}</strong><p>${a.text}</p></div></div><div class="row">${btn('score', '去算' + Page.unit, '', 'main')}${wrong}</div>`;
    const kong = q => btn('kong', `已${q.word}${q === best ? '' : `　${q.pct}`}`, `${q.k},${q.t}`, q === best ? 'main' : ''), others = K.filter(q => q !== best);
    if (best) return `<div class="lhero"><span class="t big">${pic(best.t)}</span><div><strong>${best.word}</strong>${a.ai || best.k === 'kita' ? '' : `<p>${gain('不槓', a.win1, best.word, best.win)}</p>`}<p>${best.info}</p></div></div><div class="row">${kong(best)}${wrong}</div><div class="row"><span class="soft">${best.k === 'kita' ? '不拔' : '不槓'}就打 ${nm(a.id)}</span>${btn('out', `${mini(a.id)}${a.pct}`, a.id)}${others.map(kong).join('')}</div>`;
    return `<div class="lhero"><span class="t big">${pic(a.id)}</span><div><strong>${a.riichi?.go ? '立直，' : ''}打 ${nm(a.id)}</strong><p>${a.text}</p></div></div><div class="row">${a.riichi ? btn('riichi', `已立直，打 ${nm(a.id)}`, a.id, a.riichi.go ? 'main' : '') : ''}${btn('out', a.riichi ? `打 ${nm(a.id)}，不立直` : `已打出 ${nm(a.id)}`, a.id, a.riichi?.go ? '' : 'main')}${wrong}</div>${a.alts.length ? `<div class="row"><span class="soft">我打了別張</span>${a.alts.map(q => btn('out', `${mini(q.id)}${q.pct}`, q.id)).join('')}</div>` : ''}${others.length ? `<div class="row"><span class="soft">也可以槓，但勝率沒有比較高</span>${others.map(kong).join('')}</div>` : ''}`;
  }
  const mayCall = t => { const c = Page.hand().c, n = i => i >= 0 && i < 27 && (i / 9 | 0) === (t / 9 | 0) && c[i] > 0; return c[t] > 2 || t < 27 && (n(t - 2) && n(t - 1) || n(t - 1) && n(t + 1) || n(t + 1) && n(t + 2)); };
  const drawCard = () => `<strong>${Page.rin() === 1 ? '補進哪一張？' : '下一張進牌？'}</strong><p id="lwait">${waitText()}</p>${Page.isRiichi?.() ? `<div class="row">${btn('declare', '其實沒有立直', '')}</div>` : Page.mayRiichi?.() ? `<div class="row">${btn('declare', '我剛才立直了', 1)}</div>` : ''}${Page.isRiichi?.() ? '' : `<div id="lcalls">${hintRows()}</div>`}`;
  const waitText = () => (Page.isRiichi?.() ? '立直中。' : '') + Page.waiting();
  // 叫牌前後的勝率比較
  const p1 = v => `${Math.max(v > 0 ? 1 : 0, Math.round(v * 100))}%`;
  // 實戰打法直接說推薦度，其他打法比較叫和不叫的勝率
  const versus = (pass, q, word) => q.ai === undefined ? gain('不叫', pass, word, q.win) : `${word}　推薦 ${p1(q.ai)}`;
  function gain(a, x, b, y) { const d = Math.round(y * 100) - Math.round(x * 100); return `${a} ${p1(x)} → <b class="${y > x ? 'up' : 'down'}">${b} ${p1(y)}</b>（${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}%` : '差不多'}）`; }
  function claimCard() {
    const r = calls(claim.t), best = r[0], pass = r.find(q => q.k === 'pass'), can = r.filter(q => q.k !== 'pass' && q.k !== 'win'), kinds = [...new Set(can.map(q => q.word[0]))].join('、');
    const head = best.k === 'win' ? best.word + '！' : best.k !== 'pass' ? `建議${best.word}` : can.length ? `可以${kinds}，但不建議` : '不能吃碰', who = claim.auto ? `${claim.who || '別人'}打 ${tileName(claim)}。` : '';
    const line = q => `<p>${versus(pass.win, q, q.word)}</p>`;
    // 自動看到的：直接給答案，不用按。你碰了、沒碰，鏡頭都會自己看
    if (claim.auto) {
      const call = best.k !== 'pass', words = { win: best.word, pon: '碰', kong: '槓', chi: best.word }, more = can.filter(q => q !== best);
      return `<div class="lhero call-now${call ? ' go' : ''}"><span class="t big">${pic(claim.red ? 42 + (claim.t - 4) / 9 : claim.t)}</span><div><strong>${call ? words[best.k] + '！' : `不要${kinds}`}</strong><p>${who}${best.k === 'win' ? best.info : ''}</p>${best.k === 'win' ? '' : (call ? [best] : can).map(line).join('')}${call && best.k !== 'win' ? `<p>${best.info}</p>` : ''}</div></div>${call && best.k !== 'win' ? more.map(q => `<p class="soft">${versus(pass.win, q, q.word)}</p>`).join('') : ''}<div class="row">${best.k === 'win' ? btn('claim', best.done, 0, 'main') : ''}${btn('reclaim', '認錯了')}</div>`;
    }
    return `<div class="lhero"><span class="t big">${pic(claim.red ? 42 + (claim.t - 4) / 9 : claim.t)}</span><div><strong>${head}</strong>${best.k === 'win' ? `<p>${who}${best.info}</p>` : `<p>${who}${can.length ? '勝率比較：' : ''}</p>` + can.map(line).join('')}</div></div><div class="row">${r.map((q, i) => btn('claim', q.done, i, i ? '' : 'main')).join('')}${btn('reclaim', '認錯了')}</div>${claim.t < 27 && !Page.isRiichi?.() ? leftSeg() : ''}${r.filter(q => q.k !== 'win').map(q => `<p class="soft"><b>${q.word}</b>　${q.info}</p>`).join('')}`;
  }
  /* 等牌時先列出能碰、能槓的牌：碰得到的機率、碰了勝率變多少。一張一張算，畫面不會卡 */
  const hintKey = () => { const h = Page.hand(); return JSON.stringify([h.c, h.melds, h.seen, h.mine]); };
  async function hints() {
    if (Page.isRiichi?.() || Page.sample()) return; const key = hintKey(); if (hint.key === key) return;
    const my = hint = { key, rows: hint.rows.filter(q => Page.hand().c[q.t] > 1), done: false }, rows = [], h = Page.hand().c.slice();
    for (let t = 0; t < 34; t++) if (h[t] > 1) {
      await wait(20); if (hint !== my || stage() !== 'draw') { if (hint === my) hint = { key: '', rows: [], done: true }; return; }
      const n = Page.appear(t); if (!n.n) continue; const L = calls(t, false), pass = L.find(q => q.k === 'pass'); for (const q of L) if (q.k === 'pon' || q.k === 'kong') rows.push({ t, k: q.k, word: q.word, win: q.win, ai: q.ai, pass: pass.win, best: L[0] === q, ...n });
    }
    my.rows = rows.sort((a, b) => b.best - a.best || (b.ai ?? b.win - b.pass) - (a.ai ?? a.win - a.pass)); my.done = true; if ($('lcalls')) $('lcalls').innerHTML = hintRows();
  }
  const hintRows = () => { const l = hint.rows; return `<h3>${l.length ? '別人打這些時' : hint.done ? '手上沒有能碰的牌' : '正在算能碰的牌…'}</h3>` + l.map(q => `<div class="call">${mini(q.t)}<span><b>${q.best ? '要' : '不要'}${q.k === 'pon' ? '碰' : '槓'}</b>　${q.ai === undefined ? gain('不叫', q.pass, q.k === 'pon' ? '碰' : '槓', q.win) : `推薦 ${p1(q.ai)}`}<small>剩 ${q.n} 張，${q.k === 'pon' ? '碰' : '槓'}得到約 ${p1(q.p)}</small></span></div>`).join(''); };
  function refresh() { if ($('lwait') && stage() === 'draw') { $('lwait').textContent = waitText(); hints(); } }
  const picker = () => `<strong>${{ hand: `${nm(pick.f?.id ?? 0)} 認錯了？選正確的牌`, draw: '進的是哪一張？', other: '別人打了哪一張？', add: '補哪一張？' }[pick.kind]}</strong>${palette()}<div class="row">${pick.kind === 'hand' ? (Page.count() === base() + 1 ? btn('out', `打出 ${nm(pick.f.id)}`, pick.f.id) : '') + btn('del', '刪除這張') : ''}${btn('cancel', '取消')}</div>`;
  const real = id => id > 41 ? (id - 42) * 9 + 4 : id;
  const learn = (from, to) => { const l = src.filter(q => q.t === from).sort((a, b) => a.p - b.p)[0]; if (!l) return; if (Taught.add(to, l.f)) news = `已改成 ${nm(to)}，下次看到會照這樣認`; l.t = to; l.p = 1; };
  // 按了「已打出」但牌還沒離手：幾秒內還看得到它，不當成又摸進一張
  const put = t => { sent(t); const i = blind.findIndex(q => q.t === t); if (i >= 0 && Page.hand().c[t] < 1) blind.splice(i, 1); else grace = { t: [t], till: performance.now() + 6000 }; };
  /* 電腦版：建議放進一個永遠在最上層的小窗，玩的時候不必切換視窗 */
  async function float() {
    if (pip) return pip.close();
    const w = pip = await documentPictureInPicture.requestWindow({ width: 360, height: 260 }), d = w.document, ids = ['lbody', 'lmsg'];
    for (const l of document.querySelectorAll('link[rel=stylesheet]')) { const k = d.createElement('link'); k.rel = 'stylesheet'; k.href = l.href; d.head.append(k); }
    d.body.style.cssText = 'padding:12px;background:var(--deep);overflow:auto'; const svg = $('defs').closest('svg').cloneNode(true); d.body.append(svg, ...ids.map(i => { const e = d.createElement(i === 'lmsg' ? 'p' : 'div'); e.id = i; return e; }));
    const copy = () => { for (const i of ids) { const e = d.getElementById(i); if (e.innerHTML !== $(i).innerHTML) e.innerHTML = $(i).innerHTML; e.className = $(i).className; } }, ob = new MutationObserver(copy);
    copy(); ids.forEach(i => ob.observe($(i), { childList: true, subtree: true, characterData: true, attributes: true }));
    d.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) act[b.dataset.l](b.dataset.v, b); });
    w.addEventListener('pagehide', () => { ob.disconnect(); pip = null; });
  }
  // 存下這一刻的原始畫面，之後可以拿來訓練辨識
  function shot() { const v = size(), c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(frame || $('vid'), 0, 0); c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `mahjong-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); c.width = 0; status('已存到「下載」資料夾'); }); }
  const goalBtn = () => Page.goal ? btn('goal', `打法：${Page.goal()}`) : '';
  const act = {
    // 打法：穩贏或大牌（只有日麻）
    goal: () => { Page.goal(true); said = ''; if (screen) Glance.again(); else { memo = { key: '' }; hint = { key: '', rows: [], done: false }; } render(); },
    end: () => stop(), pip: () => float().catch(e => { console.error(e); pip = null; status('這個瀏覽器不能開浮動小窗，請把兩個視窗並排', true); }), shot,
    mode: v => { news = ''; stale = null; reset(v || null); }, forget: () => { Taught.clear(); news = '已忘記你教過的牌'; render(); }, rescan: () => { news = ''; blind = []; extra = []; forced = []; reset('mine'); }, undo: () => { Page.undo(); drew = null; blind = []; extra = []; grace = null; news = '已復原'; reset(); }, new: () => { Page.clear(); src = []; forced = []; blind = []; extra = []; grace = null; expect = []; absorbed = []; heard = null; hint = { key: '', rows: [], done: true }; Watch.reset(); drew = null; news = ''; reset(); }, fix: v => offer?.run(v),
    type: () => { pick = { kind: stage() === 'other' ? 'other' : 'draw' }; render(); }, add: () => { if (Page.sample()) Page.clear(); pick = { kind: 'add' }; render(); }, cancel: () => { pick = null; render(); },
    strip: (v, b) => { pick = { kind: 'hand', f: { id: +v, t: +b.dataset.n } }; render(); },
    out: v => { const t = real(+v); pick = null; Page.out(t, +v > 41); put(t); const i = src.findIndex(q => q.t === t); if (i >= 0) src.splice(i, 1); stale = drew ? drew.t : t; drew = null; flash(`打出 ${nm(+v)}`); reset(); },
    del: () => { Page.del(pick.f.t, pick.f.id > 41); news = ''; reset(); },
    riichi: v => { const t = real(+v); Page.riichi(t, +v > 41); put(t); const i = src.findIndex(q => q.t === t); if (i >= 0) src.splice(i, 1); stale = drew ? drew.t : t; drew = null; flash(`立直，打 ${nm(+v)}`); reset(); },
    declare: v => { Page.declare(!!v); flash(v ? '已記下立直' : '已取消立直'); reset(); },
    kong: v => { const [k, t] = v.split(','); Page.kong(k, +t); grace = { t: Array(k === 'add' || k === 'kita' ? 1 : 4).fill(+t), till: performance.now() + 9000 }; drew = null; stale = null; flash(`${k === 'kita' ? '拔北' : `${k === 'add' ? '加槓' : '暗槓'} ${nm(+t)}`}${rinNote()}`); reset(); },
    notdrawn: () => { const q = drew; for (let i = 0; i < 6 && auto() === 'cut'; i++) Page.undo(); drew = null; stale = q.t; news = ''; reset(); claim = q; render(); },
    wrong: () => { const q = drew; pick = { kind: 'hand', f: { id: q.red ? 42 + (q.t - 4) / 9 : q.t, t: q.t } }; render(); },
    tile: v => {
      const id = +v, t = real(id), k = pick.kind; news = ''; if (t < 34 && k !== 'other') Page.free(t);      // 你選的一定算數
      if (k === 'hand') { const o = pick.f.t; if (t > 33) return; const e = Page.fix(o, t, id > 41); if (e) { news = ''; status(e, true); return; } if (t !== o) { learn(o, t); forced.push([o, t]); if (drew) drew = { ...drew, t, red: id > 41 }; } return reset(); }
      if (k === 'other') { pick = null; ask({ t, red: id > 41, p: 1, f: null }); return render(); }
      if (t < 34 && caps1()[t] < 1) return status(`${nm(t)} 你手上已經有四張了`, true);
      if (k === 'add') { if (t < 34 && Page.count() > base()) return status('張數已經夠了，先刪掉多的', true); if (t > 33) Page.flower(t); else { Page.drawn(t, id > 41); blind.push({ t, as: null }); } return reset(); }
      const as = now?.got[0] ?? null; drawn({ t, red: id > 41, p: 1, f: null }); if (t < 34) blind.push({ t, as: as === t ? null : as });
    },
    left: v => { Page.setLeft(!!v); render(); }, reclaim: () => { claim = null; pick = { kind: 'other' }; render(); },
    claim: v => { const q = calls(claim.t)[+v], t = claim.t, red = claim.red; claim = null; if (q.k === 'win') { Page.win(t); return stop(); } if (q.k === 'pass') { Page.skip(t); news = `${nm(t)} 記到牌河`; } else { const h = Page.hand().c.slice(); Page.call(q.k, q.low, t, red); heard = null; grace = { t: minus(h, Page.hand().c), till: performance.now() + 9000 }; news = q.word + rinNote(); } drew = null; reset(null); },
    take: () => { flash(Page.setTable(shown)); reset(); }, score: () => { Page.score(); stop(); },
    part: () => offer?.run(), called: v => offer?.run(+v), top: v => offer?.run(v),
  };
  $('cam').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { e.stopPropagation(); act[b.dataset.l](b.dataset.v, b); } });
  $('camX').onclick = stop; $('cam').addEventListener('cancel', e => { e.preventDefault(); stop(); });
  $('live').onclick = () => start();
  $('screen').hidden = !navigator.mediaDevices?.getDisplayMedia || /iPhone|iPad|Android/.test(navigator.userAgent); $('screen').onclick = () => start('screen');
  const strip = () => { const h = Page.sample() ? { faces: [], melds: [] } : Page.faces(); return h.faces.map(f => `<span class="t${f.last ? ' last' : ''}">${pic(f.id)}</span>`).join('') + h.melds.map(l => `<span class="lm">${l.map(mini).join('')}</span>`).join(''); };
  return { start, stop, quiet: () => screen && $('cam').open };
})();
