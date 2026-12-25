// 在背景執行辨識，畫面和按鈕不會卡住
// 第一個訊息決定用哪一種：gpu 是電腦版，用顯示卡算（不能寫在網址裡，離線快取會把它拿掉）
const warm = async () => { const c = new OffscreenCanvas(1600, 900); c.getContext('2d').fillRect(0, 0, 1600, 900); await Recog.run(c, 1600); const t = performance.now(); await Recog.run(c, 1600); return performance.now() - t; };
onmessage = async ({ data: { id, gpu, px, img, w, h, side, lit } }) => {
  let c = null;
  try {
    if (!px && !img) { importScripts(gpu ? 'ort/ort.webgpu.min.js' : 'ort/ort.wasm.min.js', 'recog.js'); if (!new OffscreenCanvas(1, 1).getContext('2d')) throw Error('no 2d'); await Recog.load(gpu); return postMessage({ id, boxes: gpu ? await warm() : 0 }); }
    c = new OffscreenCanvas(w, h); const x = c.getContext('2d', { willReadFrequently: true });
    if (img) { x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); img.close(); } else x.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
    postMessage({ id, boxes: await Recog.run(c, side, lit) });
    c.width = c.height = 0;
  } catch (e) { postMessage({ id, err: String(e && e.message || e) }); }
};
