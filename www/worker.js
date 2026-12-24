// 在背景執行辨識，畫面和按鈕不會卡住
importScripts('ort/ort.wasm.min.js', 'recog.js');
onmessage = async ({ data: { id, px, w, h, side } }) => {
  let c = null;
  try {
    if (!px) { if (!new OffscreenCanvas(1, 1).getContext('2d')) throw Error('no 2d'); await Recog.load(); return postMessage({ id }); }
    c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
    postMessage({ id, boxes: await Recog.run(c, side) });
    c.width = c.height = 0;
  } catch (e) { postMessage({ id, err: String(e && e.message || e) }); }
};
