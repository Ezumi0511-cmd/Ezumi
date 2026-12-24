"""替未標籤的牌自動標記，輸出 npz 與供人工檢查的總覽圖。用法：pseudo.py 資料 分類.pt 輸出.npz 總覽.jpg [要剔除的編號…]"""
import sys, torch, torch.nn.functional as F
from data import *; from nets import Classifier
root = Path(sys.argv[1]); drop = set(map(int, sys.argv[5:])); net = Classifier(False); net.load_state_dict(torch.load(sys.argv[2])); net.eval()
fs = sorted((f for f in (root / 'untagged-tiles').iterdir() if f.stem.isdigit()), key=lambda f: int(f.stem)); X = np.stack([np.array(Image.open(f).convert('RGB').resize((TW, TH), Image.LANCZOS)) for f in fs])
x = F.interpolate(torch.tensor(X).permute(0, 3, 1, 2).float() / 255, (80, 64), mode='area')
with torch.no_grad(): p = torch.cat([sum(net(v).softmax(1) for v in (b, b.flip(2, 3), F.interpolate(b[:, :, 2:-2, 2:-2], (80, 64), mode='bilinear'))) / 3 for b in x.split(128)]).numpy()
y, c = p.argmax(1), p.max(1); ok = [i for i in range(len(fs)) if y[i] < 42 and c[i] > .6 and int(fs[i].stem) not in drop]
np.savez_compressed(sys.argv[3], x=X[ok], y=y[ok]); print('kept', len(ok), 'of', len(fs))
f = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 13); w, h, C = 44, 72, 34; rows = []
for k in range(42):
    l = [i for i in ok if y[i] == k]; rows += [(k, l[a:a + C]) for a in range(0, max(1, len(l)), C)]
S = Image.new('RGB', (C * w + 50, len(rows) * h), 'white'); d = ImageDraw.Draw(S)
for r, (k, l) in enumerate(rows):
    d.text((2, r * h + 25), NAMES[k], font=f, fill='red')
    for q, i in enumerate(l): S.paste(Image.fromarray(X[i]).resize((42, 56)), (50 + q * w, r * h + 14)); d.text((50 + q * w, r * h), fs[i].stem, font=f, fill='black')
S.save(sys.argv[4], quality=88)
