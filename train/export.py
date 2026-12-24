"""匯出 ONNX：python export.py 偵測.pt 分類.pt 輸出資料夾"""
import sys, numpy as np, torch, onnx, onnxruntime as rt, pathlib
from nets import Detector, Classifier
o = pathlib.Path(sys.argv[3]); o.mkdir(parents=True, exist_ok=True)
for cls, w, name, x, ax in ((Detector, sys.argv[1], 'det', torch.rand(1, 3, 256, 320), {'x': {2: 'h', 3: 'w'}, 'y': {2: 'a', 3: 'b'}}), (Classifier, sys.argv[2], 'cls', torch.rand(3, 3, 80, 64), {'x': {0: 'n'}, 'y': {0: 'n'}})):
    m = cls(pre=False); m.load_state_dict(torch.load(w, map_location='cpu')); m.eval(); p = str(o / f'{name}.onnx')
    torch.onnx.export(m, x, p, input_names=['x'], output_names=['y'], dynamic_axes=ax, opset_version=17, dynamo=False); onnx.checker.check_model(p)
    z = torch.rand(1, 3, 640, 960) if name == 'det' else torch.rand(34, 3, 80, 64)
    with torch.no_grad(): d = np.abs(m(z).numpy() - rt.InferenceSession(p, providers=['CPUExecutionProvider']).run(None, {'x': z.numpy()})[0]).max()
    print(name, round(pathlib.Path(p).stat().st_size / 1e6, 2), 'MB max diff', float(d))
