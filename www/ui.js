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

/* ---------- 拍照與辨識（全部在本機） ---------- */
$('native').hidden = !matchMedia('(pointer:coarse)').matches;
let ready = false;
const setReady = on => { ready = on; for (const id of ['live', 'snap', 'file']) $(id).disabled = !on; for (const id of ['native', 'pick']) $(id).classList.toggle('off', !on); };
let Page;                                          // { scope(), hint(), wide(), apply(boxes, scope) }
function startUI(p) {
  Page = p; setReady(false); say('正在載入辨識模型…');
  Recog.load().then(() => { setReady(true); say(Page.hint()); }, () => say('辨識模型沒有載入。請連上網路重新開啟一次，或先用手動點牌。', true));
}

function grab(src, w, h, crop) {
  const [sx, sy, sw, sh] = crop || [0, 0, w, h], k = Math.min(1, 2600 / Math.max(sw, sh)), c = document.createElement('canvas');
  c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
async function fromFile(input) {
  const f = input.files[0]; input.value = '';
  if (!f || !ready) return;
  const url = URL.createObjectURL(f), im = new Image();
  let c = null;
  try { im.src = url; await im.decode(); c = grab(im, im.naturalWidth, im.naturalHeight); } catch { say('這張照片打不開，請改用 JPG 或 PNG。', true); }
  URL.revokeObjectURL(url);
  if (c) await recognise(c);
}
$('snap').onchange = e => fromFile(e.target);
$('file').onchange = e => fromFile(e.target);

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
const SURE = .6;
async function recognise(src) {
  const scope = Page.scope();
  setReady(false); preview(src, []); say('辨識中…');
  await new Promise(r => setTimeout(r, 30));
  try { const b = await Recog.run(src); preview(src, b); Page.apply(b, scope); }
  catch (e) { console.error(e); say('這次沒有辨識成功，請再拍一張。', true); }
  setReady(true);
}
/* 即時相機 */
let stream = null;
const closeCam = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; $('vid').srcObject = null; if ($('cam').open) $('cam').close(); };
function frame() {
  // 取景框：手牌用寬扁框，桌面用整個畫面
  const v = $('vid'), box = $('view').getBoundingClientRect(), k = Math.min(box.width / v.videoWidth, box.height / v.videoHeight) || 1;
  const w = v.videoWidth * k, h = v.videoHeight * k, fw = w * .96, fh = Page.wide() ? Math.min(h * .9, fw * .42) : h * .96;
  const x = (box.width - fw) / 2, y = (box.height - fh) / 2;
  Object.assign($('frame').style, { left: x + 'px', top: y + 'px', width: fw + 'px', height: fh + 'px' });
  return [(x - (box.width - w) / 2) / k, (y - (box.height - h) / 2) / k, fw / k, fh / k];
}
$('live').onclick = async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } } });
    $('vid').srcObject = stream; $('camNote').textContent = Page.wide() ? '把整排牌放進黃框' : '把牌河放進黃框';
    $('cam').showModal(); await $('vid').play(); frame();
  } catch (e) { closeCam(); say(e && e.name === 'NotFoundError' ? '找不到相機，請改用「選照片」。' : '相機沒有開啟。請在 iPhone 設定允許使用相機，或改用「選照片」。', true); }
};
$('vid').onresize = frame; addEventListener('resize', () => stream && frame());
$('camX').onclick = closeCam; $('cam').addEventListener('close', closeCam);
$('camGo').onclick = () => {
  const v = $('vid'); if (!v.videoWidth) return;
  const c = grab(v, v.videoWidth, v.videoHeight, frame()); closeCam(); recognise(c);
};

// 一堆三或四張若能組成吃、碰、槓就回傳它
function asMeld(l) {
  const t = l.map(b => b.t).sort((a, b) => a - b), a = t[0];
  if (t.every(q => q === a)) return t.length === 3 ? { k: 'pon', t: a } : t.length === 4 ? { k: 'kong', t: a } : null;
  return t.length === 3 && a < 27 && a % 9 <= 6 && t[1] === a + 1 && t[2] === a + 2 ? { k: 'chi', t: a } : null;
}

// 把辨識結果分成手牌與吃碰槓。sets：面子數（台麻 5、日麻 4）
function splitHand(boxes, sets) {
  const over = new Set(), used = zero(), melds = [], hand = [], G = Recog.groups(boxes);
  // 手牌張數除以 3 一定有餘數，用它分辨哪一堆是手牌
  const main = G.find(l => l.length % 3 && !asMeld(l)) || G.find(l => l.length % 3) || G[0], rest = [];
  for (const l of G) {
    const parts = []; if (l !== main && l.length % 3 === 0) for (let i = 0; i < l.length; i += 3) parts.push(l.slice(i, i + 3)); else parts.push(l);
    const ms = l === main ? [null] : parts.map(asMeld);
    if (!ms.every(Boolean) || melds.length + ms.length > sets) { rest.push(...l); continue; }
    ms.forEach((m, i) => { const ts = Engine.meldTiles(m); if (ts.some(q => used[q] + ts.filter(z => z === q).length > 4)) { over.add(m.t); return; } ts.forEach(q => used[q]++); if (parts[i].some(b => b.red)) m.red = true; melds.push(m); });
  }
  for (const b of rest) { if (used[b.t] >= 4) over.add(b.t); else { used[b.t]++; hand.push(b); } }
  return { hand, melds, over: [...over], groups: G };
}

/* ---------- 離線 ---------- */
const native = !!window.Capacitor;                 // 原生 App 的檔案已在手機裡，不需要快取
if (native) $('off').textContent = '離線可用';
else {
  $('install').hidden = !/iPhone|iPad/.test(navigator.userAgent) || navigator.standalone === true;
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.ready.then(() => { $('off').textContent = '離線可用'; });
  }
}
