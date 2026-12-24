"""用 raw-tiles 的裁切圖在 raw-images 找回每張牌的位置，產生整張照片的標準答案。"""
import sys, json, math
from data import *
from concurrent.futures import ThreadPoolExecutor
root, out = Path(sys.argv[1]), Path(sys.argv[2]); cv2.setNumThreads(1)
T = [(i, c) for i, c, _ in load_tiles(root)]; res = {}
def one(args):
    G, (i, c), k = args; f = next((root / 'raw-tiles').glob(f'{i}.*'), None)
    if f is None: return None
    t = np.array(Image.open(f).convert('L')); t = cv2.resize(t, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); b = None
    for rot in range(4):
        q = np.rot90(t, rot).copy()
        if q.shape[0] > G.shape[0] or q.shape[1] > G.shape[1]: continue
        _, v, _, p = cv2.minMaxLoc(cv2.matchTemplate(G, q, cv2.TM_CCOEFF_NORMED))
        if b is None or v > b[0]: b = (v, (p[0] + q.shape[1] / 2) / k, (p[1] + q.shape[0] / 2) / k, t.shape[1] / k, i, c)
    return b
for name in ('1-1', '1-2', '1-3', '1-4', '1-5', '1-6'):
    g = np.array(Image.open(root / 'raw-images' / f'{name}.jpg').convert('L')); k = .2; G = cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    with ThreadPoolExecutor(10) as ex: r = [x for x in ex.map(one, [(G, t, k) for t in T if t[0] <= 140]) if x and x[0] > .93]
    r.sort(reverse=True); keep = []
    for x in r:
        if all(math.hypot(x[1] - y[1], x[2] - y[2]) > .5 * x[3] for y in keep): keep.append(x)
    res[name] = [dict(x=x[1], y=x[2], w=x[3], id=x[4], c=x[5]) for x in keep]; print(name, g.shape, len(keep), 'min score %.3f' % min(x[0] for x in keep))
json.dump(res, open(out, 'w'))
