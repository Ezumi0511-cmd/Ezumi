import torch, torch.nn as nn, torch.nn.functional as F
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
MEAN, STD = (.485, .456, .406), (.229, .224, .225)

class Norm(nn.Module):                      # 輸入 0-1 的 RGB，正規化放進模型，網頁端不必處理
    def __init__(s):
        super().__init__(); s.register_buffer('m', torch.tensor(MEAN).view(1, 3, 1, 1)); s.register_buffer('d', torch.tensor(STD).view(1, 3, 1, 1))
    def forward(s, x): return (x - s.m) / s.d

class Classifier(nn.Module):                # 42 種牌 + 1 個「不是牌」
    def __init__(s, pre=True):
        super().__init__(); s.n = Norm(); s.f = mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.DEFAULT if pre else None).features
        s.h = nn.Sequential(nn.Dropout(.2), nn.Linear(576, 43))
    def forward(s, x): return s.h(s.f(s.n(x)).mean((2, 3)))

def dw(i, o): return nn.Sequential(nn.Conv2d(i, i, 3, 1, 1, groups=i, bias=False), nn.BatchNorm2d(i), nn.ReLU(True), nn.Conv2d(i, o, 1, bias=False), nn.BatchNorm2d(o), nn.ReLU(True))
class Detector(nn.Module):                  # CenterNet：中心熱圖、偏移、長短邊、角度；步幅 4
    def __init__(s, pre=True, c=64):
        super().__init__(); s.n = Norm(); s.f = mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.DEFAULT if pre else None).features[:12]
        s.lat = nn.ModuleList(nn.Conv2d(i, c, 1) for i in (16, 24, 48, 96)); s.up = nn.ModuleList(dw(c, c) for _ in range(4))
        s.heat = nn.Sequential(dw(c, c), nn.Conv2d(c, 1, 1)); s.reg = nn.Sequential(dw(c, c), nn.Conv2d(c, 6, 1)); nn.init.constant_(s.heat[-1].bias, -4)
    def forward(s, x):
        x = s.n(x); L = []
        for i, m in enumerate(s.f):
            x = m(x)
            if i in (1, 3, 8, 11): L.append(x)
        y = None
        for i in (3, 2, 1, 0):
            y = s.lat[i](L[i]) if y is None else s.lat[i](L[i]) + F.interpolate(y, scale_factor=2., mode='nearest')
            y = s.up[i](y)
        return torch.cat([s.heat(y).sigmoid(), s.reg(y)], 1)
