// 調色パレット 文字認識エンジン（PP-OCRv4 / PaddleOCR をブラウザで実行）
// バージョン: v0.12
// 改変履歴:
//   v0.12 (2026-12-03) 初版。文字領域の検出（DB）＋文字列認識（CTC）。縦向きの文字は回転して両方向を試す
// モデル: PaddleOCR PP-OCRv4（Apache License 2.0）、@gutenye/ocr-models 1.4.2 から取得
(function () {
  const ORT_VER = '1.30.0';
  const PP = { det: null, rec: null, keys: null, ready: null };

  PP.load = function () {
    if (PP.ready) return PP.ready;
    PP.ready = (async () => {
      if (!window.ort) throw new Error('文字認識ライブラリを読み込めませんでした');
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
      const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      const [det, rec, k] = await Promise.all([
        ort.InferenceSession.create('models/ch_PP-OCRv4_det_infer.onnx', o),
        ort.InferenceSession.create('models/ch_PP-OCRv4_rec_infer.onnx', o),
        fetch('models/ppocr_keys_v1.txt').then(r => r.text())
      ]);
      PP.det = det; PP.rec = rec;
      // 0番は空白（CTCのblank）、最後は半角スペース
      PP.keys = ['', ...k.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' '];
    })();
    PP.ready.catch(() => { PP.ready = null; });
    return PP.ready;
  };

  // 文字領域の検出：確率マップを二値化し、つながった領域ごとに枠を作る
  PP.detect = async function (src) {
    const W = src.width, H = src.height, s = Math.min(1, 960 / Math.max(W, H));
    const w = Math.max(32, Math.round(W * s / 32) * 32), h = Math.max(32, Math.round(H * s / 32) * 32);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, n = w * h, f = new Float32Array(3 * n);
    const M = [0.485, 0.456, 0.406], S = [0.229, 0.224, 0.225];
    for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) f[ch * n + i] = (d[i * 4 + ch] / 255 - M[ch]) / S[ch];
    const out = await PP.det.run({ [PP.det.inputNames[0]]: new ort.Tensor('float32', f, [1, 3, h, w]) });
    const p = out[PP.det.outputNames[0]].data, lab = new Uint8Array(n), st = new Int32Array(n), boxes = [];
    const sx = W / w, sy = H / h;
    for (let i = 0; i < n; i++) {
      if (lab[i] || p[i] <= 0.3) continue;
      let sp = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, sum = 0, cnt = 0; st[sp++] = i; lab[i] = 1;
      while (sp) {
        const k = st[--sp], xx = k % w, yy = (k / w) | 0; sum += p[k]; cnt++;
        if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
        if (xx > 0 && !lab[k - 1] && p[k - 1] > 0.3) { lab[k - 1] = 1; st[sp++] = k - 1; }
        if (xx < w - 1 && !lab[k + 1] && p[k + 1] > 0.3) { lab[k + 1] = 1; st[sp++] = k + 1; }
        if (yy > 0 && !lab[k - w] && p[k - w] > 0.3) { lab[k - w] = 1; st[sp++] = k - w; }
        if (yy < h - 1 && !lab[k + w] && p[k + w] > 0.3) { lab[k + w] = 1; st[sp++] = k + w; }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (Math.min(bw, bh) < 3 || sum / cnt < 0.6) continue;
      const dist = bw * bh * 1.5 / (2 * (bw + bh)); // 枠を少し広げる（PaddleOCRのunclip相当）
      const X0 = Math.max(0, (x0 - dist) * sx), Y0 = Math.max(0, (y0 - dist) * sy);
      const X1 = Math.min(W, (x1 + 1 + dist) * sx), Y1 = Math.min(H, (y1 + 1 + dist) * sy);
      boxes.push({ x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0 });
    }
    return boxes;
  };

  // 1つの枠の文字列を認識
  async function recOne(src, b, rot) {
    const H = 48, len = rot ? b.h : b.w, thick = rot ? b.w : b.h;
    const w = Math.min(1600, Math.max(16, Math.round(len * H / thick)));
    const c = document.createElement('canvas'); c.width = w; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (rot === 1) { x.translate(0, H); x.rotate(-Math.PI / 2); x.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, H, w); }
    else if (rot === -1) { x.translate(w, 0); x.rotate(Math.PI / 2); x.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, H, w); }
    else x.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, w, H);
    const d = x.getImageData(0, 0, w, H).data, n = w * H, f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) f[ch * n + i] = (d[i * 4 + ch] / 255 - 0.5) / 0.5;
    const o = await PP.rec.run({ [PP.rec.inputNames[0]]: new ort.Tensor('float32', f, [1, 3, H, w]) });
    const t = o[PP.rec.outputNames[0]], T = t.dims[1], C = t.dims[2], a = t.data;
    let s = '', last = -1, ps = 0, pc = 0;
    for (let i = 0; i < T; i++) {
      let bi = 0, bv = -1;
      for (let j = 0; j < C; j++) { const v = a[i * C + j]; if (v > bv) { bv = v; bi = j; } }
      if (bi !== 0 && bi !== last) { s += PP.keys[bi] || ''; ps += bv; pc++; }
      last = bi;
    }
    return { text: s.trim(), score: pc ? ps / pc : 0 };
  }

  // 画像全体を読む：枠ごとに認識し、縦長の枠は両方向に回して確からしい方を採用
  PP.read = async function (src, onProgress) {
    await PP.load();
    const boxes = await PP.detect(src), res = [];
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      let r = await recOne(src, b, 0);
      if (b.h > b.w * 1.5) {
        for (const rot of [1, -1]) { const r2 = await recOne(src, b, rot); if (r2.score > r.score) r = r2; }
      }
      if (r.text) res.push({ ...b, text: r.text, score: r.score });
      if (onProgress) onProgress(i + 1, boxes.length);
    }
    return res;
  };

  window.PPOCR = PP;
})();
