"""電腦版麻將遊戲的牌桌：用遊戲截圖當底、截圖裡的牌面當素材，照同樣的視角把牌擺上去。
素材是使用者自己的截圖，不放進 repo。folder 裡要有 plate.png（空的牌桌）、buttons.png、art/（1m.png … C.png）"""
import math, random
from pathlib import Path
import cv2, numpy as np
from PIL import Image
CODE = {f'{i}{s}': k * 9 + i - 1 for k, s in enumerate('mps') for i in range(1, 10)} | {c: 27 + i for i, c in enumerate('ESWNCFP')}
AW, AH, L = 120, 176, 1.36
rd = lambda p: np.array(Image.open(p).convert('RGB'))
class Screen:
    def __init__(s, folder):
        f = Path(folder); s.plate = rd(f / 'plate.png'); s.btn = rd(f / 'buttons.png')
        s.art = {}
        for p in (f / 'art').glob('*.png'): s.art.setdefault(CODE[p.stem.split('_')[0]], []).append(cv2.resize(rd(p), (AW, AH), interpolation=cv2.INTER_CUBIC))
        # 牌面中心的實測位置 → 牌桌平面（單位：牌寬）
        P = [((-2.5, 1), (515.3, 368.4)), ((-1.5, 1), (555, 368.5)), ((2.5, -1), (705.8, 169.5)), ((1.5, -1), (670.8, 169.5)), (('l', -2.5), (477, 198.9)), (('l', -1.5), (473.8, 222.2)), (('r', 2.5), (770, 327.2)), (('r', 1.5), (765.5, 300))]
        best = None
        for a in np.arange(3, 6, .02):
            src = np.float32([(-a if p[0] == 'l' else a if p[0] == 'r' else p[0], p[1] if isinstance(p[0], str) else p[1] * a) for p, _ in P]); dst = np.float32([q for _, q in P])
            H, _ = cv2.findHomography(src, dst); e = np.abs(cv2.perspectiveTransform(src[None], H)[0] - dst).max()
            if best is None or e < best[0]: best = (e, a, H)
        s.err, s.a, s.H = best
    def scene(s, bank, S=640, full=False):
        im = s.plate.copy(); hh, ww = im.shape[:2]; Q = []; own = random.random() < .75
        def face():
            if own: return random.choice(s.art[random.choice(list(s.art))])
            c = random.choice(list(bank)); return cv2.resize(random.choice(bank[c]), (AW, AH))
        hsv = (np.random.uniform(.75, 1.25, 3) if random.random() < .5 else np.ones(3))
        im = np.clip(im * hsv, 0, 255).astype(np.uint8)
        if random.random() < .4: im[495:570, 575:1010] = s.btn
        def put(pts, thick, f, label=True, tint=None):
            pts = np.float32(pts); dv = np.float32([0, thick])
            for col, k in (((205, 126, 33), 1), ((178, 178, 176), .6)): cv2.fillConvexPoly(im, cv2.convexHull(np.concatenate([pts, pts + dv * k]).astype(np.int32)), col, cv2.LINE_AA)
            cv2.polylines(im, [cv2.convexHull(np.concatenate([pts, pts + dv]).astype(np.int32))], True, (30, 40, 60), 1, cv2.LINE_AA)
            M = cv2.getPerspectiveTransform(np.float32([[0, 0], [AW, 0], [AW, AH], [0, AH]]), pts); w = np.hypot(*(pts[1] - pts[0])); x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + 1, [ww, hh])
            if x1 - x0 < 3 or y1 - y0 < 3: return
            M = np.float32([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]]) @ M; k = max(1, int(AW / w * .5)); f = f.astype(np.float32)
            if tint is not None: f = f * tint
            if random.random() < .12:                      # 牌面偶爾閃過一道光、落下花瓣
                g = np.zeros((AH, AW), np.float32); x = random.randint(-40, AW); cv2.fillPoly(g, [np.int32([[x + 50, 0], [x + 50 + random.randint(8, 40), 0], [x + 20, AH], [x, AH]])], 1); f = f + g[..., None] * random.uniform(30, 160)
            f = cv2.blur(f, (k, k)) if k > 1 else f
            f = cv2.warpPerspective(f, M, (x1 - x0, y1 - y0), borderMode=cv2.BORDER_REPLICATE); m = cv2.warpPerspective(np.full((AH, AW), 1., np.float32), M, (x1 - x0, y1 - y0))[..., None]
            im[y0:y1, x0:x1] = np.clip(im[y0:y1, x0:x1] * (1 - m) + f * m, 0, 255)
            if label: Q.append(pts)
        J = np.eye(3); j = 6; J = cv2.getPerspectiveTransform(np.float32([[0, 0], [ww, 0], [ww, hh], [0, hh]]), np.float32([[0, 0], [ww, 0], [ww, hh], [0, hh]]) + np.random.uniform(-j, j, (4, 2)).astype(np.float32)); G = J @ s.H
        T = []                                            # (平面中心, 角度)
        rot = {0: lambda x, y: (x, y), 1: lambda x, y: (-y, x), 2: lambda x, y: (-x, -y), 3: lambda x, y: (y, -x)}     # 0 自己 1 上家 2 對家 3 下家
        for who in range(4):
            n = random.randint(0, 21); ri = random.randint(0, n) if random.random() < .35 else -1; x = -2.5; r = 0
            for i in range(n):
                if i and i % 6 == 0 and r < 2: r += 1; x = -2.5
                lie = i == ri; dx = (L - 1) / 2 if lie else 0
                T.append((*rot[who](x + dx, s.a + r * L + random.gauss(0, .02)), who + lie)); x += 1 + 2 * dx
            for k in range(random.choice([0, 0, 1, 2, 3])):    # 吃碰：放在各家的右手邊
                y = s.a + random.uniform(3.2, 6); x = random.uniform(1, 8) + k * 3.6; li = random.randint(0, 2)
                for i in range(3): T.append((*rot[who](x, y), who + (i == li))); x += 1.18
        used = []; T = [t for t in T if not any(abs(t[0] - u[0]) < .9 and abs(t[1] - u[1]) < .9 for u in used) and not used.append(t)]
        T.sort(key=lambda t: t[1]); hot = random.randrange(len(T)) if T and random.random() < .4 else -1
        for i, (x, y, q) in enumerate(T):
            a = q * math.pi / 2; c, sn = math.cos(a), math.sin(a); loc = np.float32([[-.5, -L / 2], [.5, -L / 2], [.5, L / 2], [-.5, L / 2]]) * .985 @ np.float32([[c, sn], [-sn, c]]) + np.float32([x, y])
            pts = cv2.perspectiveTransform(loc[None], G)[0]; sc = abs(np.diff(cv2.perspectiveTransform(np.float32([[[x, y], [x + 1, y]]]), G)[0][:, 0])[0])
            if i == hot:
                g = np.zeros((hh, ww), np.float32); b = pts + np.float32([0, .33 * sc]); mid = b.mean(0); cv2.polylines(g, [((b - mid) * 1.35 + mid).astype(np.int32)], True, 1, 3, cv2.LINE_AA); g = cv2.GaussianBlur(g, (0, 0), 1.5) + cv2.GaussianBlur(g, (0, 0), 5); k = (g * random.uniform(.2, 1.5)).clip(0, 1)[..., None]
                im = np.clip(im * (1 - k) + np.float32([200, 255, 205]) * k, 0, 255).astype(np.uint8)
                if random.random() < .5: t = pts.mean(0) - np.float32([0, sc * .9]); cv2.fillPoly(im, [np.int32([t + [-10, 0], t + [10, 0], t + [0, 11]])], (190, 235, 180), cv2.LINE_AA)
            put(pts, .36 * sc, face(), tint=np.float32([.55, .8, 1.02]) if random.random() < .06 else None)
        # 手牌與寶牌指示牌
        n = random.choice([1, 2, 4, 5, 7, 8, 10, 11, 13, 14, 13, 14]); x = 144; up = random.randrange(n) if random.random() < .4 else -1; cv2.rectangle(im, (130, 575), (1030, 695), im[575, 130].tolist(), -1); dim = random.random() < .08; keep = random.randrange(n)
        for i in range(n):
            if i == n - 1 and n % 3 == 2: x += 18
            y = 603 - (28 if i == up else 0); cv2.rectangle(im, (x, y - 9), (x + 59, y + 6), (205, 126, 33), -1); cv2.rectangle(im, (x, y - 5), (x + 59, y + 6), (190, 190, 188), -1)
            put([[x + 1, y], [x + 59, y], [x + 59, y + 88], [x + 1, y + 88]], 0, face(), tint=np.float32([.62] * 3) if dim and i != keep else None); x += 61
        for i in range(random.choice([1, 1, 1, 2, 3])): put([[19 + 36 * i, 31], [52 + 36 * i, 31], [52 + 36 * i, 80], [19 + 36 * i, 80]], 0, face())
        k = random.uniform(.75, 2.0); A = np.float32([[k, 0, 0], [0, k, 0]])
        if not full: A[0, 2] = -random.uniform(0, max(0, ww * k - S)); A[1, 2] = -random.uniform(0, max(0, hh * k - S))
        else: k = 1600 / ww; A = np.float32([[k, 0, 0], [0, k, 0]])
        out = cv2.warpAffine(im, A, (S, S) if not full else (1600, 896), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR, borderValue=(119,) * 3).astype(np.float32); quads = []
        for p in Q:
            p = p * k + A[:, 2]; c = p.mean(0)
            if 0 <= c[0] < out.shape[1] and 0 <= c[1] < out.shape[0]:
                up_, rt = (p[0] + p[1] - p[2] - p[3]) / 2, (p[1] + p[2] - p[0] - p[3]) / 2; quads.append((float(c[0]), float(c[1]), float(np.hypot(*up_)), float(np.hypot(*rt)), math.atan2(up_[1], up_[0])))
        if random.random() < .3 and not full:             # 出牌時的手擋住一部分
            c = np.random.randint(0, S, 2); r = random.randint(40, 110); m = np.zeros((S, S), np.uint8); cv2.ellipse(m, tuple(int(v) for v in c), (r, int(r * .7)), random.randint(0, 180), 0, 360, 1, -1); out[m > 0] = (252, 226, 214); quads = [q for q in quads if not m[int(q[1]), int(q[0])]]
        if random.random() < .5: out = out * np.random.uniform(.9, 1.08, 3)
        if random.random() < .3: out = cv2.GaussianBlur(out, (0, 0), random.uniform(.3, .9))
        out += np.random.randn(*out.shape[:2], 1) * random.uniform(0, 4); out = np.clip(out, 0, 255).astype(np.uint8)
        if random.random() < .5: out = cv2.imdecode(cv2.imencode('.jpg', out, [1, random.randint(60, 95)])[1], 1)
        return out, quads
if __name__ == '__main__':
    import sys
    s = Screen(sys.argv[1]); print('homography err px', s.err, 'a', s.a, 'art', len(s.art), 'missing', [k for k, v in CODE.items() if v not in s.art]); random.seed(3); np.random.seed(3)
    im, Q = s.scene({v: a for v, a in s.art.items()}, full=True)
    for cx, cy, lo, sh, an in Q: cv2.polylines(im, [cv2.boxPoints(((cx, cy), (lo, sh), math.degrees(an))).astype(np.int32)], True, (255, 0, 0), 1)
    Image.fromarray(im).save(sys.argv[2])
