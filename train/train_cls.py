import sys, time, argparse, random, numpy as np, torch, torch.nn.functional as F
from data import *; from nets import Classifier
p = argparse.ArgumentParser(); p.add_argument('data'); p.add_argument('out'); p.add_argument('--all', action='store_true'); p.add_argument('--extra'); p.add_argument('--jp'); p.add_argument('--screen'); p.add_argument('--init'); p.add_argument('--steps', type=int, default=5000); a = p.parse_args()
torch.manual_seed(1); np.random.seed(1); random.seed(1); D = 'cuda'; W, H = 64, 80
T = load_tiles(a.data); tr = [t for t in T if a.all or not held(t[0])] + font_tiles(); te = [t for t in T if held(t[0])]
if a.extra: z = np.load(a.extra); tr += [(5000, int(l), im) for l, im in zip(z['y'], z['x'])]
if a.jp: tr += japanese(a.jp) + painted_fives(tr)
if a.screen:                                               # 電腦遊戲的牌面（見 screen.py）
    from screen import CODE
    for f in (Path(a.screen) / 'art').glob('*.png'): tr += [(6000, CODE[f.stem.split('_')[0]], cv2.resize(np.array(Image.open(f).convert('RGB')), (TW, TH), interpolation=cv2.INTER_CUBIC))] * 14
X = torch.tensor(np.stack([t[2] for t in tr])).permute(0, 3, 1, 2).float().to(D) / 255; Y = np.array([t[1] for t in tr])
by = [np.where(Y == c)[0] for c in range(42)]; real = [i[[tr[j][0] < 9000 for j in i]] for i in by]
PIC = torch.tensor(np.stack([picture(W, H) for _ in range(3000)])).permute(0, 3, 1, 2).float().to(D) / 255   # 頭像、圖示 → 不是牌
if a.screen:                                               # 遊戲畫面裡不是牌的地方：分數、頭像、牌背、按鈕
    N = []
    for f, no in (('plate.png', (0, 15, 70, 90)), ('buttons.png', None)):
        z = np.array(Image.open(Path(a.screen) / f).convert('RGB')); z = z[:570]
        while len(N) < (1500 if no else 1900):
            w = random.randint(16, 60); h = int(w * random.uniform(.6, 1.8)); x, y = random.randint(0, z.shape[1] - w), random.randint(0, max(0, z.shape[0] - h))
            if y + h > z.shape[0] or no and x < no[2] and y < no[3]: continue
            c = z[y:y + h, x:x + w]
            if c.std() < 14: continue
            N.append(cv2.resize(np.rot90(c, random.randint(0, 3)).copy(), (W, H)))
    PIC[:len(N)] = torch.tensor(np.stack(N)).permute(0, 3, 1, 2).float().to(D) / 255
print('train', len(tr), 'test', len(te), 'min per class', min(map(len, by)))
R = lambda n, lo, hi: torch.empty(n, 1, 1, 1, device=D).uniform_(lo, hi)
def pick(cls): return torch.tensor([random.choice(real[c]) if random.random() < .85 else random.choice(by[c]) for c in cls], device=D)
def batch(n):
    y = np.random.randint(0, 42, n); nb = [pick(np.random.randint(0, 42, n)) for _ in range(2)]
    gap = 6; bg = torch.rand(n, 3, 1, 1, device=D); pad = 60
    cv = (bg + torch.randn(n, 3, TH + 2 * pad, 3 * TW + 2 * gap, device=D) * R(n, 0, .06)).clamp(0, 1)   # 左右各放一張鄰牌，模擬整排
    keep = (R(n, 0, 1) < .75).float()
    for i, idx in enumerate((nb[0], pick(y), nb[1])):
        x0 = i * (TW + gap); s = slice(x0, x0 + TW); k = 1. if i == 1 else keep
        cv[:, :, pad:pad + TH, s] = X[idx] * k + cv[:, :, pad:pad + TH, s] * (1 - k)
    ch, cw = cv.shape[2:]; q = torch.tensor([[-1., -1], [1, -1], [1, 1], [-1, 1]], device=D)
    neg = torch.rand(n, device=D) < .07; sc = R(n, .9, 1.16).view(n, 1); c = torch.randn(n, 2, device=D) * .045
    c[neg, 0] += torch.sign(torch.randn(int(neg.sum()), device=D)) * torch.empty(int(neg.sum()), device=D).uniform_(.75, 1.25)      # 切在兩張中間 → 不是牌
    r = torch.randn(n, device=D) * .07 + (torch.rand(n, device=D) < .5) * np.pi
    pts = q[None] * torch.stack([sc[:, 0] * torch.empty(n, device=D).uniform_(.94, 1.06), sc[:, 0]], 1)[:, None] + torch.randn(n, 4, 2, device=D) * .035
    side = (torch.rand(n, device=D) < .12) & ~neg                                                    # 橫放的牌用錯方向裁切 → 不是牌（一筒和白轉了還是一樣，除外）
    r = r + side * np.pi / 2; pts = torch.where(side[:, None, None], pts * torch.tensor([TH / 2, TW / 2], device=D), pts * torch.tensor([TW / 2, TH / 2], device=D)); cs, sn = r.cos(), r.sin()
    pts = torch.stack([pts[..., 0] * cs[:, None] - pts[..., 1] * sn[:, None], pts[..., 0] * sn[:, None] + pts[..., 1] * cs[:, None]], -1) + (c * torch.tensor([TW, TH], device=D))[:, None]
    pts = pts / torch.tensor([cw / 2, ch / 2], device=D)
    A = torch.zeros(n, 8, 8, device=D); b = pts.reshape(n, 8)
    for i in range(4):
        x, yy = q[i]; A[:, 2 * i, 0] = x; A[:, 2 * i, 1] = yy; A[:, 2 * i, 2] = 1; A[:, 2 * i + 1, 3] = x; A[:, 2 * i + 1, 4] = yy; A[:, 2 * i + 1, 5] = 1
        A[:, 2 * i, 6] = -x * pts[:, i, 0]; A[:, 2 * i, 7] = -yy * pts[:, i, 0]; A[:, 2 * i + 1, 6] = -x * pts[:, i, 1]; A[:, 2 * i + 1, 7] = -yy * pts[:, i, 1]
    h = torch.linalg.solve(A, b); h = torch.cat([h, torch.ones(n, 1, device=D)], 1).view(n, 3, 3)
    gy, gx = torch.meshgrid(torch.linspace(-1, 1, H, device=D), torch.linspace(-1, 1, W, device=D), indexing='ij'); g = torch.stack([gx, gy, torch.ones_like(gx)], -1).view(-1, 3)
    g = g @ h.transpose(1, 2); g = (g[..., :2] / g[..., 2:]).view(n, H, W, 2)
    x = F.grid_sample(cv, g, align_corners=False, padding_mode='border')
    s = random.choice([1, 1, .6, .45, .35, .28])                                                    # 遠拍時牌很小
    sy = s * random.choice([1, 1, .75, .55, .42])                                                        # 斜看時高度的細節更少
    if sy < 1: x = F.interpolate(F.interpolate(x, (max(12, int(H * sy)), max(12, int(W * s))), mode='area'), (H, W), mode='bilinear')
    if random.random() < .35: k = torch.tensor(motion(random.randint(3, 11)), device=D); x = F.conv2d(F.pad(x, (len(k) // 2,) * 4, mode='replicate'), k.expand(3, 1, -1, -1).contiguous(), groups=3)
    gray = x.mean(1, True); x = gray + (x - gray) * R(n, .15, 1.6)
    warm = (torch.rand(n, 1, 1, 1, device=D) < .35).float() * R(n, .2, 1); x = x * (1 - warm * torch.tensor([0., .13, .45], device=D).view(1, 3, 1, 1))   # 黃光
    x = x * (1 + torch.randn(n, 3, 1, 1, device=D) * .1); x = (x - .5) * R(n, .5, 1.4) + .5 + R(n, -.25, .15)
    gl = F.interpolate(torch.rand(n, 1, 4, 3, device=D), (H, W), mode='bicubic'); x = x * (1 - gl * R(n, 0, .45)) + (gl > .85).float() * R(n, -.4, .5).clamp(min=0) * gl
    if random.random() < .3: x = F.avg_pool2d(x, 3, 1, 1)
    x = (x + torch.randn_like(x) * R(n, 0, .06)).clamp(0, 1)
    Yt = torch.tensor(y, device=D).long(); Yt[neg] = 42; Yt[side & (Yt != 9) & (Yt != 33)] = 42
    art = torch.rand(n, device=D) < .05; x[art] = (PIC[torch.randint(0, len(PIC), (int(art.sum()),), device=D)] * R(int(art.sum()), .5, 1.1) + torch.randn(int(art.sum()), 3, H, W, device=D) * .03).clamp(0, 1); Yt[art] = 42
    solid = torch.rand(n, device=D) < .03; x[solid] = (torch.rand(int(solid.sum()), 3, 1, 1, device=D) * torch.tensor([.8, .75, .55], device=D).view(1, 3, 1, 1) + torch.randn(int(solid.sum()), 3, H, W, device=D) * .05).clamp(0, 1); Yt[solid] = 42
    return x, Yt
net = Classifier().to(D)
if a.init: net.load_state_dict(torch.load(a.init))
opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=.02); sch = torch.optim.lr_scheduler.OneCycleLR(opt, 1.2e-3 if a.init else 3e-3, a.steps, pct_start=.1); sca = torch.amp.GradScaler()
def test():
    net.eval(); X2 = torch.tensor(np.stack([t[2] for t in te])).permute(0, 3, 1, 2).float().to(D) / 255; y = np.array([t[1] for t in te]); o = []
    with torch.no_grad():
        for flip in (0, 1):
            x = F.interpolate(X2.flip(2, 3) if flip else X2, (H, W), mode='area'); o.append(net(x).argmax(1).cpu().numpy())
    net.train(); return [(f, te[i][0], NAMES[y[i]], (NAMES + ['非牌'])[o[f][i]]) for f in (0, 1) for i in np.where(o[f] != y)[0]]
t0 = time.time()
for i in range(a.steps):
    x, y = batch(256)
    with torch.autocast(D): l = F.cross_entropy(net(x), y, label_smoothing=.05)
    opt.zero_grad(); sca.scale(l).backward(); sca.step(opt); sca.update(); sch.step()
    if i % 1000 == 999 or i == a.steps - 1:
        e = test(); print(i + 1, f'loss {l.item():.3f} held-out {1 - len(e) / 2 / len(te):.4f}', f'{time.time() - t0:.0f}s', e[:14] if i == a.steps - 1 else '', flush=True); torch.save(net.state_dict(), a.out)
