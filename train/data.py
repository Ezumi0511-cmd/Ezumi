"""牌面素材與合成場景。資料：Camerash/mahjong-dataset（MIT）。"""
import csv, math, random
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

TW, TH = 120, 160
NAMES = [n + s for s in '萬筒條' for n in '一二三四五六七八九'] + list('東南西北中發白') + list('春夏秋冬梅蘭菊竹')
FIX = {133: 8, 350: 9}                       # 資料集裡標錯的兩張
HOLD = [(1, 140), (504, 545)]                # 整副保留作測試：手機實拍的第 1 副、花色特殊的第 11 副
held = lambda i: any(a <= i <= b for a, b in HOLD)

def to_index(lab):                           # 資料集 1-42 → App 的 0-41
    if lab <= 9: return 8 + lab
    if lab <= 18: return 8 + lab
    if lab <= 27: return lab - 19
    return lab - 1

def load_tiles(root):
    root, out = Path(root), []
    for r in csv.DictReader(open(root / 'tiles-data' / 'data.csv', encoding='utf-8-sig')):
        i = int(r['image-name'].split('.')[0]); p = root / 'tiles-resized' / r['image-name']
        if not p.exists(): continue
        im = np.array(Image.open(p).convert('RGB').resize((TW, TH), Image.LANCZOS))
        out.append((i, to_index(FIX.get(i, int(r['label']))), im))
    return out

def font_tiles():
    """用系統字型補上不同寫法（五/伍、萬/万）的萬子與字牌，以及全白的白板。"""
    out, W = [], Path('C:/Windows/Fonts')
    fonts = [f for f in ('kaiu.ttf', 'msjhbd.ttc', 'mingliu.ttc', 'msyhbd.ttc') if (W / f).exists()]
    for f in fonts:
        for c in list(range(9)) + list(range(27, 33)):
            for v in range(2):
                bg = tuple(int(x) for x in np.clip(np.array([244, 240, 226]) + np.random.randint(-14, 11, 3), 0, 255))
                im = Image.new('RGB', (TW, TH), bg); d = ImageDraw.Draw(im)
                ink = random.choice([(20, 60, 170), (25, 25, 30)])
                def put(s, y, size, col): d.text((TW / 2, y), s, font=ImageFont.truetype(str(W / f), size), fill=col, anchor='mm', stroke_width=random.randint(0, 2), stroke_fill=col)
                if c < 9:
                    put(('一二三四伍六七八九' if v else '一二三四五六七八九')[c], 48, 54, ink); put('萬' if v or c % 2 else '万', 110, 58, (190, 30, 30))
                else: put(NAMES[c], 80, 88, {31: (200, 30, 30), 32: (20, 120, 60)}.get(c, ink))
                out.append((9000, c, np.array(im)))
    for _ in range(4):
        out.append((9001, 33, np.full((TH, TW, 3), np.clip(np.array([242, 238, 224]) + np.random.randint(-14, 12, 3), 0, 255), np.uint8)))
    return out

def japanese(folder):
    """日式牌面（FluffyStuff/riichi-mahjong-tiles，CC0）轉成的 PNG，檔名為「類別_序號.png」；另加全白的「白」。"""
    out = []
    for f in sorted(Path(folder).glob('*.png')):
        a = np.array(Image.open(f).convert('RGBA').resize((TW, TH), Image.LANCZOS)).astype(np.float32); c = int(f.stem.split('_')[0])
        for _ in range(3):
            bg = np.array([246, 242, 228]) + np.random.randint(-18, 9, 3) + np.random.randint(-6, 6); k = a[..., 3:] / 255
            out.append((8000, c, np.clip(a[..., :3] * k + bg * (1 - k), 0, 255).astype(np.uint8)))
    for _ in range(14):
        im = np.full((TH, TW, 3), np.array([244, 240, 226]) + np.random.randint(-22, 11, 3), np.float32) + np.linspace(-1, 1, TH)[:, None, None] * np.random.uniform(-12, 12)
        e = np.random.randint(1, 5); im[:e] *= .85; im[-e:] *= .8; im[:, :e] *= .9; im[:, -e:] *= .85
        out.append((8000, 33, np.clip(im, 0, 255).astype(np.uint8)))
    return out

def painted_fives(tiles):
    """把普通的五染紅，讓模型認得赤五仍是五。"""
    out = []
    for i, c, im in tiles:
        if c not in (4, 13, 22) or i >= 9000: continue
        v = im.astype(np.float32); lo, hi = v.min(2), v.max(2); m = (lo < 150) | (hi - lo > 60); z = np.minimum(lo, 150)
        v[m] = np.stack([np.maximum(170, hi), z * .45, z * .45], 2)[m]; out.append((8500, c, v.astype(np.uint8)))
    return random.sample(out, min(len(out), 36))

# ---------- 合成牌桌 ----------
def background(S):
    base = np.array(random.choice([(20, 90, 60), (25, 70, 120), (110, 30, 35), (120, 85, 50), (200, 190, 175), (60, 60, 65), (170, 130, 90), (225, 225, 228), (40, 110, 90)]), np.float32) + np.random.randn(3) * 18
    k = random.choice([2, 4, 9, 30])
    n = cv2.resize(np.random.randn(max(2, S // (k * random.choice([1, 1, 12]))), max(2, S // k), 1).astype(np.float32), (S, S))[..., None] * random.uniform(2, 16)
    g = np.linspace(-1, 1, S, dtype=np.float32); g = g[None, :, None] * random.uniform(-35, 35) + g[:, None, None] * random.uniform(-35, 35)
    im = np.clip(base + n + g, 0, 255).astype(np.uint8).copy()
    for _ in range(random.choice([0, 0, 2, 6, 12])):       # 雜物：不是牌的東西
        c = tuple(int(x) for x in np.random.randint(0, 256, 3)); x, y = np.random.randint(0, S, 2).tolist(); s = random.randint(8, 160)
        t = random.random()
        if t < .3: cv2.circle(im, (x, y), s // 2, c, random.choice([-1, 2, 5]))
        elif t < .6: cv2.fillPoly(im, [cv2.boxPoints(((x, y), (s, random.randint(6, 200)), random.uniform(0, 90))).astype(np.int32)], c)
        elif t < .8: cv2.line(im, (x, y), tuple(np.random.randint(0, S, 2).tolist()), c, random.randint(1, 12))
        else: cv2.putText(im, ''.join(random.choices('ABC019#XYZ', k=4)), (x, y), 0, random.uniform(.4, 2), c, 2)
    return im

_m = np.zeros((TH, TW), np.uint8); cv2.rectangle(_m, (9, 0), (TW - 10, TH - 1), 255, -1); cv2.rectangle(_m, (0, 9), (TW - 1, TH - 10), 255, -1)
for _p in ((9, 9), (TW - 10, 9), (9, TH - 10), (TW - 10, TH - 10)): cv2.circle(_m, _p, 9, 255, -1)
MASK = _m

def picture(w, h):
    """像頭像、圖示的彩色圖塊：有圓角、有臉有色塊，但不是牌。"""
    n = random.choice([2, 3, 4, 6]); f = cv2.resize(np.random.randint(0, 256, (n, n, 3)).astype(np.uint8), (w, h), interpolation=random.choice([cv2.INTER_CUBIC, cv2.INTER_LINEAR, cv2.INTER_NEAREST]))
    if random.random() < .6:                               # 膚色圓臉、頭髮、眼睛
        skin = (random.randint(225, 255), random.randint(195, 235), random.randint(170, 215)); hair = tuple(np.random.randint(0, 256, 3).tolist()); c = (int(w * random.uniform(.4, .6)), int(h * random.uniform(.45, .65))); r = int(min(w, h) * random.uniform(.25, .42))
        cv2.circle(f, (c[0], c[1] - r // 3), int(r * 1.25), hair, -1); cv2.circle(f, c, r, skin, -1); cv2.ellipse(f, (c[0], c[1] - r // 2), (r, r // 2), 0, 180, 360, hair, -1)
        for k in (-1, 1): cv2.circle(f, (c[0] + k * r // 2, c[1] + r // 8), max(1, r // 6), tuple(np.random.randint(0, 200, 3).tolist()), -1)
    elif random.random() < .5:                             # 有字的按鈕。不可用淺底加圓圈或留白，那就像一筒和白
        cv2.putText(f, random.choice(['OK', '12', 'x2', 'VIP', '168']), (w // 8, h * 2 // 3), 0, w / 60, tuple(np.random.randint(0, 256, 3).tolist()), 2)
    return f

def motion(n):
    """手晃的線性模糊核。"""
    n += 1 - n % 2; k = np.zeros((n, n), np.float32); a = random.uniform(0, math.pi); r = n // 2
    cv2.line(k, (round(r - r * math.cos(a)), round(r - r * math.sin(a))), (round(r + r * math.cos(a)), round(r + r * math.sin(a))), 1.)
    return k / k.sum()

def scene(bank, S=640):
    """回傳影像與每張正面牌的 (cx, cy, 長邊, 短邊, 長軸角度)。bank：{類別: [圖…]}"""
    im = background(S); used = np.zeros((S // 4, S // 4), np.uint8); quads = []
    style = random.random(); near = random.random() < .8
    w0 = random.uniform(26, 62) if style < .55 else random.uniform(17, 40) if style < .85 else random.uniform(50, 130)
    back = tuple(int(x) for x in np.clip(np.array(random.choice([(20, 130, 80), (30, 90, 180), (230, 160, 40), (200, 60, 50), (190, 150, 90)])) + np.random.randint(-20, 20, 3), 0, 255))
    sides = random.random() < .75
    H = np.eye(3)
    if random.random() < .75:                                # 鏡頭透視
        j = S * random.uniform(0, .16); src = np.float32([[0, 0], [S, 0], [S, S], [0, S]])
        H = cv2.getPerspectiveTransform(src, src + np.random.uniform(-j, j, (4, 2)).astype(np.float32))
        im = cv2.warpPerspective(im, H, (S, S), borderMode=cv2.BORDER_REFLECT)
    allowed = list(bank)
    for _ in range(random.choice([0, 1, 2, 5])):             # 和牌差不多大的頭像與圖示
        w = max(10, int(w0 * random.uniform(.7, 1.7))); h = int(w * random.uniform(.9, 1.4)); x, y = random.randint(0, max(1, S - w - 1)), random.randint(0, max(1, S - h - 1))
        im[y:y + h, x:x + w] = picture(w, h)[:S - y, :S - x]; used[y // 4:(y + h) // 4, x // 4:(x + w) // 4] = 1
    for _ in range(random.randint(1, 7) if style < .85 else random.randint(1, 4)):
        slant = random.random() < .4                         # 牌立著、鏡頭斜看：牌面被壓扁，甚至比寬還矮
        w = w0 * random.uniform(.92, 1.08); h = w * (random.uniform(.68, 1.2) if slant else random.uniform(1.18, 1.5))
        cols, rows = random.choice([(random.randint(8, 18), 1), (random.randint(8, 18), 1), (random.randint(1, 6), 1), (random.randint(3, 9), random.randint(2, 4)), (1, 1)])
        gap = random.choice([0, 0, random.uniform(0, w * .12), random.uniform(0, w * .6)]); rg = random.uniform(0, h * .3)
        a = random.choice([0, 0, 0, 90, 180, 270]) + random.gauss(0, 7) if random.random() < .85 else random.uniform(0, 360)
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); ox, oy = random.uniform(-.05, 1.05) * S, random.uniform(0, 1) * S
        L = cols * (w + gap); ox, oy = (S / 2 + random.uniform(-.2, .2) * S, oy) if abs(s) < .5 and L > S * .5 else (ox, oy)
        group = []
        for r in range(rows):
            for q in range(cols):
                x = (q - (cols - 1) / 2) * (w + gap); y = (r - (rows - 1) / 2) * (h + rg) + random.gauss(0, h * .012)
                t = math.radians(random.gauss(0, 1.2) + (180 if random.random() < .12 else 0) + (90 if gap > w * .3 and random.random() < .1 else 0))
                loc = np.float32([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
                loc = loc @ np.float32([[math.cos(t), math.sin(t)], [-math.sin(t), math.cos(t)]]) + np.float32([x, y])
                pts = loc @ np.float32([[c, s], [-s, c]]) + np.float32([ox, oy])
                pts = cv2.perspectiveTransform(pts[None], H)[0].astype(np.float32)
                ctr = pts.mean(0)
                if not (-w < ctr[0] < S + w and -w < ctr[1] < S + w): continue
                chk = np.zeros_like(used); cv2.fillConvexPoly(chk, (((pts - ctr) * .84 + ctr) / 4).astype(np.int32), 1)
                if (chk & used).any(): continue
                group.append(pts)
        for pts in group: cv2.fillConvexPoly(used, (pts / 4).astype(np.int32), 1)
        if sides:                                           # 牌的厚度：整組先畫側面，再畫牌面
            dv = np.float32([0, (1 if near else -1) * (w * random.uniform(.2, .7) if slant else h * random.uniform(.12, .3))])
            for col, k in ((back, 1), ((214, 206, 186), .55)):
                for pts in group: cv2.fillConvexPoly(im, cv2.convexHull(np.concatenate([pts, pts + dv * k]).astype(np.int32)), col)
        for pts in group:
                ctr = pts.mean(0)
                M = cv2.getPerspectiveTransform(np.float32([[0, 0], [TW, 0], [TW, TH], [0, TH]]), pts)
                x0, y0 = np.floor(pts.min(0)).astype(int); x1, y1 = np.ceil(pts.max(0)).astype(int)
                x0, y0, x1, y1 = max(0, x0), max(0, y0), min(S, x1), min(S, y1)
                if x1 - x0 < 2 or y1 - y0 < 2: continue
                M = np.float32([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]]) @ M
                down = random.random() < .06
                face = np.full((TH, TW, 3), back, np.uint8) if down else random.choice(bank[random.choice(allowed)])
                k = max(1, int(TW / w * .7)); face = cv2.blur(face, (k, k)) if k > 1 else face
                f = cv2.warpPerspective(face, M, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) * random.uniform(.93, 1.05)
                m = cv2.warpPerspective(MASK, M, (x1 - x0, y1 - y0))[..., None].astype(np.float32) / 255
                im[y0:y1, x0:x1] = np.clip(im[y0:y1, x0:x1] * (1 - m) + f * m, 0, 255)
                if not down and 0 <= ctr[0] < S and 0 <= ctr[1] < S:
                    up = (pts[0] + pts[1] - pts[2] - pts[3]) / 2; rt = (pts[1] + pts[2] - pts[0] - pts[3]) / 2
                    quads.append((ctr[0], ctr[1], float(np.hypot(*up)), float(np.hypot(*rt)), math.atan2(up[1], up[0])))
    f = im.astype(np.float32)                                # 光線、模糊、雜訊、壓縮
    if random.random() < .5:
        sh = cv2.resize(np.random.uniform(.55, 1.15, (random.randint(2, 4),) * 2).astype(np.float32), (S, S), interpolation=cv2.INTER_CUBIC)[..., None]; f *= sh
    for _ in range(random.choice([0, 0, 1, 3])):
        g = np.zeros((S, S), np.float32); cv2.ellipse(g, tuple(np.random.randint(0, S, 2).tolist()), (random.randint(8, 70), random.randint(4, 30)), random.randint(0, 180), 0, 360, 1, -1)
        f += cv2.GaussianBlur(g, (0, 0), random.uniform(3, 14))[..., None] * random.uniform(40, 200)
    f = (f * np.random.uniform(.82, 1.14, 3) - 128) * random.uniform(.65, 1.3) + 128 + random.uniform(-45, 30)
    if random.random() < .35: f = f * np.array([random.uniform(1, 1.1), random.uniform(.84, .98), random.uniform(.5, .85)])   # 黃光
    if random.random() < .5: f = cv2.GaussianBlur(f, (0, 0), random.uniform(.3, 1.3))
    if random.random() < .3: f = cv2.filter2D(f, -1, motion(random.randint(3, max(4, int(w0 * .16)))))
    if random.random() < .15:                                # 拍螢幕的摩爾紋
        yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); t = random.uniform(0, math.pi); f *= 1 + random.uniform(.02, .1) * np.sin((xx * math.cos(t) + yy * math.sin(t)) * random.uniform(.15, 2.5))[..., None] * np.random.uniform(.4, 1, 3).astype(np.float32)
    f += np.random.randn(S, S, 1) * random.uniform(0, 9)
    im = np.clip(f, 0, 255).astype(np.uint8)
    if random.random() < .6: im = cv2.imdecode(cv2.imencode('.jpg', im, [1, random.randint(35, 92)])[1], 1)
    return im, quads
