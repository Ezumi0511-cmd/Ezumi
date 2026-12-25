// 台麻與日麻共用：牌面、相機、辨識流程、離線
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const zero = () => Array(34).fill(0);
const code = s => { const c = zero(); for (const g of s.split(' ')) for (const d of g.slice(0, -1)) c['mps'.indexOf(g.at(-1)) * 9 + +d - 1]++; return c; };
const say = (s, warn) => { $('st').textContent = s; $('st').className = warn ? 'warn' : 'soft'; };

/* ---------- 牌面 ---------- */
const BLUE = '#1c3f7a', RED = '#c3261b', GREEN = '#12724a';
const ch = (s, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" dominant-baseline="central" font-weight="700" font-family="'Tile Kai',serif">${s}</text>`;
const PIN = { 2: [[30, 22], [30, 58]], 3: [[15, 17], [30, 40], [45, 63]], 4: [[18, 22], [42, 22], [18, 58], [42, 58]], 5: [[16, 18], [44, 18], [30, 40], [16, 62], [44, 62]], 6: [[18, 17], [42, 17], [18, 43], [42, 43], [18, 64], [42, 64]], 7: [[13, 13], [30, 20], [47, 27], [18, 47], [42, 47], [18, 66], [42, 66]], 8: [[18, 13], [42, 13], [18, 31], [42, 31], [18, 49], [42, 49], [18, 67], [42, 67]], 9: [[13, 15], [30, 15], [47, 15], [13, 40], [30, 40], [47, 40], [13, 65], [30, 65], [47, 65]] };
const SOU = { ...PIN, 3: [[30, 21], [17, 58], [43, 58]], 6: [[13, 22], [30, 22], [47, 22], [13, 58], [30, 58], [47, 58]], 7: [[30, 14], [13, 40], [30, 40], [47, 40], [13, 65], [30, 65], [47, 65]], 8: [[9, 22], [23, 22], [37, 22], [51, 22], [9, 58], [23, 58], [37, 58], [51, 58]] };
function face(t, rd) {
  const n = t % 9 + 1;
  if (t < 9) return ch('一二三四五六七八九'[n - 1], 30, 23, 32, rd ? RED : BLUE) + ch('萬', 30, 57, 34, RED);
  if (t < 18) {
    if (n === 1) return `<circle cx="30" cy="40" r="22" fill="${GREEN}"/><circle cx="30" cy="40" r="17" fill="#fbf8ec"/><circle cx="30" cy="40" r="13" fill="${RED}"/><circle cx="30" cy="40" r="5" fill="#fbf8ec"/>`;
    const r = n === 2 ? 14 : n < 6 ? 10.5 : n === 6 ? 10 : 8.2;
    return PIN[n].map(([x, y], i) => {
      const f = rd ? RED : (n === 5 || n === 3) && y === 40 ? RED : n === 6 && i > 1 || n === 7 && i > 2 ? RED : n === 9 && y === 40 ? RED : i % 2 ? GREEN : BLUE;
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/><circle cx="${x}" cy="${y}" r="${r * .62}" fill="#fbf8ec"/><circle cx="${x}" cy="${y}" r="${r * .32}" fill="${f}"/>`;
    }).join('');
  }
  if (t < 27) {
    if (n === 1) return `<path d="M31 44C20 52 14 62 12 73c9-3 17-9 22-18z" fill="${GREEN}"/><path d="M34 46c-6 9-8 18-7 28 7-5 12-13 14-23z" fill="${BLUE}"/><path d="M22 30c8-6 22-4 25 8 2 10-8 18-18 15-9-3-13-16-7-23z" fill="${GREEN}"/><circle cx="25" cy="19" r="9" fill="${RED}"/><path d="M17 17 6 22l11 3z" fill="#d8961c"/><circle cx="23" cy="17" r="2" fill="#fff"/><path d="M27 11c1-5 5-7 8-7-1 4-2 6-5 9z" fill="${RED}"/><path d="M31 36c6-2 11 0 13 5-5 3-11 2-13-5z" fill="#fbf8ec"/>`;
    const h = n < 4 ? 14 : n < 7 ? 13 : n === 8 ? 14 : 10;
    return SOU[n].map(([x, y]) => {
      const f = rd ? RED : n === 5 && y === 40 || n === 7 && y === 14 || n === 9 && x === 30 ? RED : n === 2 || n === 4 || n === 6 ? (y > 40 ? BLUE : GREEN) : GREEN;
      const tilt = n === 8 && x > 9 && x < 51 ? (x < 30 ? 1 : -1) * (y < 40 ? 22 : -22) : 0;
      return `<g fill="${f}" transform="rotate(${tilt} ${x} ${y})"><rect x="${x - 3}" y="${y - h}" width="6" height="${2 * h}" rx="3"/><rect x="${x - 4.6}" y="${y - h}" width="9.2" height="4" rx="2"/><rect x="${x - 4.6}" y="${y - 2}" width="9.2" height="4" rx="2"/><rect x="${x - 4.6}" y="${y + h - 4}" width="9.2" height="4" rx="2"/></g>`;
    }).join('');
  }
  if (t < 34) return t === 33 ? `<rect x="11" y="14" width="38" height="52" rx="3" fill="none" stroke="${BLUE}" stroke-width="4"/><rect x="18" y="21" width="24" height="38" rx="2" fill="none" stroke="${BLUE}" stroke-width="1.6"/>` : ch(Engine.HON[t - 27], 30, 41, 48, t === 31 ? RED : t === 32 ? GREEN : BLUE);
  const f = t - 34;
  return ch(Engine.FLO[f], 34, 48, 40, f < 4 ? RED : BLUE) + `<text x="12" y="17" font-size="17" font-weight="700" fill="${GREEN}" text-anchor="middle" font-family="sans-serif">${f % 4 + 1}</text>`;
}
$('defs').innerHTML = Array.from({ length: 45 }, (_, t) => `<symbol id="t${t}" viewBox="0 0 60 80">${t < 42 ? face(t) : face((t - 42) * 9 + 4, true)}</symbol>`).join('');
let nm = t => t < 34 ? Engine.name(t) : Engine.FLO[t - 34];
const pic = t => `<svg viewBox="0 0 60 80" aria-hidden="true"><use href="#t${t}"/></svg>`;
const mini = t => `<span class="s" role="img" aria-label="${nm(t)}">${pic(t)}</span>`;

/* ---------- 辨識（全部在本機，優先在背景執行） ---------- */
let ready = false, worker = null, seq = 0;
const jobs = new Map(), wait = ms => new Promise(r => setTimeout(r, ms));
const ask = (m, tr = [], w = worker) => new Promise((ok, no) => { const id = ++seq; jobs.set(id, { ok, no, w }); w.postMessage({ id, ...m }, tr); });
const within = (p, ms) => { let z; return Promise.race([p, new Promise((_, no) => { z = setTimeout(() => no(Error('stuck')), ms); })]).finally(() => clearTimeout(z)); };
function hire(url) {
  const w = new Worker(url), fail = e => { for (const [id, j] of jobs) if (j.w === w) { jobs.delete(id); j.no(e); } };
  w.onmessage = ({ data: d }) => { const j = jobs.get(d.id); jobs.delete(d.id); if (j) d.err ? j.no(Error(d.err)) : j.ok(d.boxes); };
  w.onerror = e => fail(Error(e.message || 'worker')); w.quit = () => { w.terminate(); fail(Error('restart')); }; return w;
}
async function loadModel() {
  if (window.Worker && window.OffscreenCanvas) try {
    worker = hire('worker.js'); return await within(ask({}), 40000);
  } catch { worker?.quit(); worker = null; }
  await Recog.load();
}
// 背景辨識沒回應（手機記憶體不足時會被系統關掉）：整個重開
let reviving = null;
const revive = () => reviving ??= (async () => { worker?.quit(); worker = null; try { await loadModel(); } finally { reviving = null; } })();
async function see(c, side, lit = false) {
  let b;
  if (worker) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    b = await within(ask({ px: d.data.buffer, w: c.width, h: c.height, side, lit }, [d.data.buffer]), 15000);
  }
  else b = await Recog.run(c, side, lit);
  return tidy(b);
}
function tidy(b) {  for (const q of b) { if (!Page.flowers) { q.P[42] += q.P.subarray(34, 42).reduce((x, y) => x + y, 0) * .5; q.P.fill(0, 34, 42); } Taught.apply(q); Recog.label(q); }
  return b;
}

/* 電腦版：用顯示卡辨識，快很多。第一次要下載，下載好之前、或這台電腦不支援時，照舊用 CPU */
const Fast = (() => {
  let w = null, busy = false, tries = 0, ok = false;
  async function load() {
    if (w || busy || tries > 2 || !navigator.gpu || !window.Worker || !window.OffscreenCanvas) return; busy = true; tries++; let n = null;
    try {
      const a = await navigator.gpu.requestAdapter(); if (!a || a.isFallbackAdapter || a.info?.isFallbackAdapter) { tries = 9; return; }
      n = hire('worker.js'); if (await within(ask({ gpu: true }, [], n), 300000) > 400) { n.quit(); tries = 9; return; }      // 沒有比較快就不用
      w = n; ok = false;
    } catch (e) { console.warn(e); n?.quit(); } finally { busy = false; }
  }
  // 整個畫面直接交給背景程式，不經過這一頁
  async function see(src, W, H, side, lit = true) {
    const k = Math.min(1, 2560 / Math.max(W, H)), z = [Math.round(W * k), Math.round(H * k)], img = window.VideoFrame && src instanceof VideoFrame ? src.clone() : await createImageBitmap(src);
    const b = await within(ask({ img, w: z[0], h: z[1], side, lit }, [img], w), 8000); for (const q of b) { q.x /= k; q.y /= k; q.w /= k; q.l /= k; } return tidy(b);
  }
  // 第一次用之前和 CPU 的結果對照，有些顯示卡驅動會算錯
  async function check(c, side, b) {
    if (b.length < 6) return; const r = await see(c, c.width, c.height, side, false), same = b.filter(p => r.some(q => q.t === p.t && Math.hypot(q.x - p.x, q.y - p.y) < .5 * p.w)).length;
    if (same >= b.length * .8 && r.length < b.length * 1.3 + 2) ok = true; else { console.warn('gpu', same, b.length, r.length); tries = 9; drop(); }
  }
  function drop() { w?.quit(); w = null; ok = false; }
  return { load, see, check, drop, get on() { return ok; }, get ready() { return !!w; } };
})();

// 你更正過的牌：記住它的特徵，下次看到很像的就照你說的認
const Taught = {
  L: (() => { try { return JSON.parse(localStorage.getItem('mahjong-taught-2')) || []; } catch { return []; } })().map(([t, s]) => ({ t, s, f: Float32Array.from(atob(s), c => (c.charCodeAt(0) << 24 >> 24) / 127) })),
  save() { try { localStorage.setItem('mahjong-taught-2', JSON.stringify(this.L.map(q => [q.t, q.s]))); } catch {} },
  add(t, f) {
    if (!f) return false; const mx = Math.max(...f.map(Math.abs)) || 1, b = Int8Array.from(f, v => Math.round(v / mx * 127)), z = Math.hypot(...b);
    this.L.push({ t, s: btoa(String.fromCharCode(...new Uint8Array(b.buffer))), f: Float32Array.from(b, v => v / z) }); if (this.L.length > 80) this.L.shift(); this.save(); return true;
  },
  apply(b) {
    if (!this.L.length || !b.f) return; const z = Math.hypot(...b.f), best = new Map(); let m = 0;
    for (const q of this.L) { let s = 0, n = 0; for (let i = 0; i < q.f.length; i++) { s += q.f[i] * b.f[i]; n += q.f[i] * q.f[i]; } s /= z * Math.sqrt(n); best.set(q.t, Math.max(best.get(q.t) || 0, s)); m = Math.max(m, s); }
    const w = Math.min(1, Math.max(0, (m - TEACH[0]) / (TEACH[1] - TEACH[0]))) * .95; if (!w) return;
    let sum = 0; for (const s of best.values()) sum += Math.exp((s - m) * 60);
    for (let j = 0; j < 43; j++) b.P[j] *= 1 - w; for (const [t, s] of best) b.P[t] += w * Math.exp((s - m) * 60) / sum;
  },
  clear() { this.L = []; this.save(); },
};
const TEACH = [.86, .94];
const SURE = .6;

const setReady = on => { ready = on; for (const id of ['live', 'screen', 'file']) $(id).disabled = !on; $('pick').classList.toggle('off', !on); };
let Page;                                          // 由各玩法的頁面提供，見 startUI
function startUI(p) {
  Page = p; setReady(false); say('正在載入辨識模型…');
  loadModel().then(() => { setReady(true); say(''); }, () => say('辨識模型沒有載入。請連上網路重新開啟一次，或先用手動點牌。', true));
}

function grab(src, w, h, crop, max = 2600, c = document.createElement('canvas')) {
  const [sx, sy, sw, sh] = crop || [0, 0, w, h], k = Math.min(1, max / Math.max(sw, sh)), z = [Math.round(sw * k), Math.round(sh * k)];
  if (c.width !== z[0] || c.height !== z[1]) [c.width, c.height] = z;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
/* 照片：鏡頭不能用時的備案 */
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !ready) return;
  const url = URL.createObjectURL(f), im = new Image(), scope = Page.scope();
  let c = null;
  try { im.src = url; await im.decode(); c = grab(im, im.naturalWidth, im.naturalHeight); } catch { say('這張照片打不開，請改用 JPG 或 PNG。', true); }
  URL.revokeObjectURL(url); if (!c) return;
  setReady(false); preview(c, []); say('辨識中…'); await wait(30);
  try { let b = await see(c); b = scope === 'mine' ? ownTiles(b, c) : b; preview(c, b); Page.photo(b, scope); }
  catch (err) { console.error(err); say('這次沒有辨識成功，請換一張。', true); }
  setReady(true);
};
const fits = n => n === Page.base || n === Page.base + 1;
// 自己的牌：先看同一排夠不夠，不夠才把另外幾排（吃碰）算進來
function ownTiles(b, c) {
  const H = Page.sample() ? [] : Page.hand().c.flatMap((n, t) => Array(n).fill(t));
  const held = l => { if (!H.length || H.length > 5) return false; const h = H.slice(); let n = 0; for (const q of l) { const i = h.indexOf(q.t); if (i >= 0) { h.splice(i, 1); n++; } } return n >= Math.max(1, H.length - 3) && l.length - n <= 1 + (l.length > 5 ? 9 * (n === H.length) : 0); };
  let all = Recog.mine(b, c.width, c.height, cutMelds, held); const edge = all.edge, line = all.filter(q => q.line !== false);
  // 比手牌小的另一排，整排都是吃碰才算
  for (const l of Recog.groups(all.filter(q => q.small))) if (!cutMelds(l)) all = all.filter(q => !l.includes(q));
  const r = fits(Page.parse(line).n) ? line : all;
  return Object.assign(Recog.assign(r, Page.caps()), { edge });
}

// 把照片和辨識結果畫在一起，方便核對
function preview(src, boxes) {
  const c = $('thumb'); let x0 = 0, y0 = 0, x1 = src.width, y1 = src.height;
  if (boxes.length) { const m = Math.max(...boxes.map(b => b.l)); x0 = Math.max(0, Math.min(...boxes.map(b => b.x)) - m); y0 = Math.max(0, Math.min(...boxes.map(b => b.y)) - m); x1 = Math.min(x1, Math.max(...boxes.map(b => b.x)) + m); y1 = Math.min(y1, Math.max(...boxes.map(b => b.y)) + m); }
  const k = Math.min(1, 1200 / (x1 - x0)); c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
  const x = c.getContext('2d'); x.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  for (const b of boxes) {
    x.save(); x.translate((b.x - x0) * k, (b.y - y0) * k); x.rotate(b.a - Math.PI / 2);
    x.lineWidth = Math.max(2, b.w * k * .05); x.strokeStyle = b.p < SURE ? '#ffd25e' : '#2fe08d'; x.strokeRect(-b.w * k / 2, -b.l * k / 2, b.w * k, b.l * k); x.restore();
    const z = Math.max(11, b.w * k * .3); x.font = `700 ${z}px "PingFang TC","Microsoft JhengHei",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const px = (b.x - x0) * k, py = (b.y - y0) * k + b.l * k * .32, w = x.measureText(nm(b.red ? 42 + (b.t - 4) / 9 : b.t)).width + z * .4;
    x.fillStyle = '#06281fdd'; x.fillRect(px - w / 2, py - z * .65, w, z * 1.3); x.fillStyle = b.p < SURE ? '#ffd25e' : '#fff'; x.fillText(nm(b.red ? 42 + (b.t - 4) / 9 : b.t), px, py);
  }
  $('shot').hidden = false;
}

// 一堆三或四張若能組成吃、碰、槓就回傳它
function asMeld(l) {
  const t = l.map(b => b.t).sort((a, b) => a - b), a = t[0];
  if (t.every(q => q === a)) return t.length === 3 ? { k: 'pon', t: a } : t.length === 4 ? { k: 'kong', t: a } : null;
  return t.length === 3 && a < 27 && a % 9 <= 6 && t[1] === a + 1 && t[2] === a + 2 ? { k: 'chi', t: a } : null;
}

// 一整堆剛好都是吃碰槓時，拆成一組一組；不行就回傳 null
function cutMelds(l) {
  if (!l.length) return [];
  for (const n of [3, 4]) if (l.length >= n) { const m = asMeld(l.slice(0, n)), r = m && cutMelds(l.slice(n)); if (r) return [{ ...m, b: l.slice(0, n) }, ...r]; }
  return null;
}
// 把辨識結果分成手牌與吃碰槓。sets：面子數（台麻 5、日麻 4）；old：已記錄的吃碰，畫面裡看不全時用它補
// shown：畫面裡看到的組、fresh：其中還沒記錄的、up：碰變成槓的
function splitHand(boxes, sets, old = []) {
  const G = Recog.groups(boxes), like = b => boxes.filter(q => Math.abs(Math.cos(q.a - b.a)) > .7).length, ref = boxes.reduce((a, b) => !a || like(b) > like(a) ? b : a, null);
  const lie = b => Math.abs(Math.cos(b.a - ref.a)) < .6;                     // 橫放：日麻表示從別人那裡拿的
  const at = b => b.x * -Math.sin(ref.a) + b.y * Math.cos(ref.a), dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const melds = [], loose = [], left = old.slice();
  for (const l of G) {
    // 疊在橫牌上的第四張，排到它旁邊
    for (const b of l.slice()) if (lie(b)) { const u = l.find(q => q !== b && lie(q) && q.t === b.t && dist(q, b) < 1.4 * b.w && Math.abs(at(q) - at(b)) < .5 * b.w); if (u && l.indexOf(b) < l.indexOf(u)) { l.splice(l.indexOf(b), 1); l.splice(l.indexOf(u) + 1, 0, b); } }
  }
  const hid = l => l.length < 3 && l.every(b => b.t === l[0].t) && old.some(o => o.k === 'akong' && o.t === l[0].t);      // 已記錄的暗槓露出的一兩張
  const main = G.find(l => l.length % 3 && !cutMelds(l) && !hid(l)) || G.find(l => l.length % 3 && !asMeld(l)) || G.find(l => !cutMelds(l)) || G[0];
  // 吃碰緊貼著手牌：從兩端拆下「有橫牌的」或「已經記錄過的」
  const peel = (l, ok) => { for (const n of [4, 3]) if (l.length >= n) for (const w of [l.slice(-n), l.slice(0, n)]) { const m = asMeld(w); if (m && ok(m, w)) return { ...m, b: w }; } return null; };
  for (let l of G) {
    const all = l !== main && cutMelds(l);
    if (all) { melds.push(...all); continue; }
    for (let m; m = peel(l, (m, w) => w.some(lie) || left.some(o => o.t === m.t && (o.k === 'chi') === (m.k === 'chi') && w.length === Engine.meldTiles(o).length));) { l = l.filter(b => !m.b.includes(b)); melds.push(m); const i = left.findIndex(o => o.t === m.t && (o.k === 'chi') === (m.k === 'chi')); if (i >= 0) left.splice(i, 1); }
    loose.push(...l);
  }
  // 和記錄對照
  const miss = old.slice(), fresh = [], up = [];
  let shown = melds.slice(0, sets); for (const m of melds.slice(sets)) loose.push(...m.b);
  for (const m of shown) {
    if (m.b.some(lie)) m.side = true; if (m.b.some(b => b.red)) m.red = true;
    const i = miss.findIndex(o => o.t === m.t && (o.k === 'chi') === (m.k === 'chi')); if (i < 0) { fresh.push(m); continue; }
    const [o] = miss.splice(i, 1); if (o.k === 'pon' && m.k === 'kong') up.push(m.t); else m.k = o.k;
  }
  // 蓋著的暗槓：只看得到中間一兩張，或自己單獨放在旁邊
  const row = loose.concat(shown.flatMap(m => m.b)), gap = (l, s) => Math.min(9, ...row.filter(b => !l.includes(b) && Math.sign(at(b) - at(l[0])) === s).map(b => Math.min(...l.map(q => (Math.abs(at(b) - at(q)) - (b.w + q.w) / 2) / q.w))));
  const drop = l => l.forEach(b => loose.splice(loose.indexOf(b), 1)), free = l => l !== main && l.every(b => loose.includes(b)) && l.every(b => b.t === l[0].t);
  for (const o of miss.filter(o => o.k === 'akong')) { const l = G.find(l => free(l) && l[0].t === o.t); if (l) drop(l); }
  const total = () => loose.length + (shown.length + miss.length) * 3, pairs = G.filter(l => l.length === 2 && free(l) && loose.filter(b => b.t === l[0].t).length === 2);
  for (const l of pairs) {
    if (shown.length + miss.length >= sets) break;
    const n = total(), a = gap(l, -1), b = gap(l, 1), blank = Math.min(a, b) > .8 && Math.min(a, b) < 2.2;
    if (n === Page.base - 1 ? sets === 4 || blank : n === Page.base && blank) { drop(l); const m = { k: 'akong', t: l[0].t, b: l, red: l.some(b => b.red) }; shown.push(m); fresh.push(m); }
  }
  // 沒看到的吃碰：張數對得上才沿用
  let n = loose.length + shown.length * 3; const keep = miss.length && !fits(n) && fits(n + miss.length * 3) ? miss : [];
  const over = new Set(), used = zero(), hand = [], sure = [...shown.map(({ b, ...m }) => m), ...keep].filter(m => { const ts = Engine.meldTiles(m); if (ts.some(q => used[q] + ts.filter(z => z === q).length > 4)) { over.add(m.t); return false; } ts.forEach(q => used[q]++); return true; });
  for (const b of loose) { if (used[b.t] >= 4) over.add(b.t); else { used[b.t]++; hand.push(b); } }
  return { hand, melds: sure, over: [...over], groups: G, shown, fresh, up };
}

/* ---------- 離線 ---------- */
const native = !!window.Capacitor;                 // 原生 App 的檔案已在手機裡，不需要快取
if (native) $('off').textContent = '離線可用';
else {
  $('install').hidden = !/iPhone|iPad/.test(navigator.userAgent) || navigator.standalone === true;
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // 有新版就自動換上：正在即時辨識時不打斷，關掉之後才重新整理。手牌都有存，不會不見
    const old = !!navigator.serviceWorker.controller, look = r => r.update().catch(() => {}); let done = false;
    const swap = () => { if (done) return; if ($('cam').open) return setTimeout(swap, 1500); done = true; location.reload(); };
    if (old) navigator.serviceWorker.addEventListener('controllerchange', swap);
    navigator.serviceWorker.register('sw.js').then(r => { document.addEventListener('visibilitychange', () => { if (!document.hidden) look(r); }); setInterval(() => look(r), 6e5); }).catch(() => {});
    navigator.serviceWorker.ready.then(() => { $('off').textContent = '離線可用'; });
  }
}
