import argparse, math, random, time, numpy as np, torch, torch.nn.functional as F
from data import *; from nets import Detector
S = 640; G = S // 4
class DS(torch.utils.data.IterableDataset):
    def __init__(s, tiles, folder=None): s.folder = folder; s.b = {}; [s.b.setdefault(c, []).append(im) for _, c, im in tiles]
    def __iter__(s):
        k = torch.initial_seed() % 2**31; random.seed(k); np.random.seed(k); cv2.setNumThreads(0)
        if s.folder: from screen import Screen; z = Screen(s.folder)
        while True:
            im, Q = z.scene(s.b, S) if s.folder and random.random() < .55 else scene(s.b, S); h = np.zeros((G, G), np.float32); r = np.zeros((6, G, G), np.float32); m = np.zeros((G, G), np.float32)
            for cx, cy, lo, sh, an in Q:
                x, y = cx / 4, cy / 4; ix, iy = min(G - 1, int(x)), min(G - 1, int(y)); sg = max(.8, sh / 4 * .13); R = int(3 * sg) + 1
                xs = np.arange(max(0, ix - R), min(G, ix + R + 1)); ys = np.arange(max(0, iy - R), min(G, iy + R + 1))
                g = np.exp(-((xs[None] - ix) ** 2 + (ys[:, None] - iy) ** 2) / (2 * sg * sg)); w = np.ix_(ys, xs); h[w] = np.maximum(h[w], g)
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        jx, jy = ix + dx, iy + dy
                        if 0 <= jx < G and 0 <= jy < G: m[jy, jx] = 1; r[:, jy, jx] = (x - jx, y - jy, math.log(lo / 16), math.log(max(sh, 4) / 16), math.cos(2 * an), math.sin(2 * an))
            yield torch.from_numpy(im).permute(2, 0, 1), torch.from_numpy(h), torch.from_numpy(r), torch.from_numpy(m)
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('data'); p.add_argument('out'); p.add_argument('--all', action='store_true'); p.add_argument('--jp'); p.add_argument('--screen'); p.add_argument('--init'); p.add_argument('--steps', type=int, default=5000); a = p.parse_args()
    T = [t for t in load_tiles(a.data) if a.all or not held(t[0])] + font_tiles(); D = 'cuda'
    if a.jp: T += japanese(a.jp) + painted_fives(T)
    dl = iter(torch.utils.data.DataLoader(DS(T, a.screen), 16, num_workers=6, pin_memory=True, persistent_workers=True, prefetch_factor=3))
    net = Detector().to(D)
    if a.init: net.load_state_dict(torch.load(a.init))
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=.01); sch = torch.optim.lr_scheduler.OneCycleLR(opt, 1e-3 if a.init else 3e-3, a.steps, pct_start=.1); sca = torch.amp.GradScaler(); t0 = time.time(); acc = np.zeros(2)
    for i in range(a.steps):
        x, h, r, m = (v.to(D, non_blocking=True) for v in next(dl))
        with torch.autocast(D): o = net(x.float() / 255)
        o = o.float(); q = o[:, 0].clamp(1e-5, 1 - 1e-5); pos = (h == 1).float(); n = pos.sum().clamp(min=1)
        lh = -(pos * (1 - q) ** 2 * q.log() + (1 - pos) * (1 - h) ** 4 * q ** 2 * (1 - q).log()).sum() / n
        lr = (F.smooth_l1_loss(o[:, 1:], r, reduction='none', beta=.1).sum(1) * m).sum() / m.sum().clamp(min=1)
        opt.zero_grad(); sca.scale(lh + lr).backward(); sca.unscale_(opt); torch.nn.utils.clip_grad_norm_(net.parameters(), 10); sca.step(opt); sca.update(); sch.step(); acc += (lh.item(), lr.item())
        if i % 500 == 499: print(i + 1, 'heat %.3f reg %.3f' % tuple(acc / 500), f'{time.time() - t0:.0f}s', flush=True); acc[:] = 0; torch.save(net.state_dict(), a.out)
    import os; os._exit(0)
