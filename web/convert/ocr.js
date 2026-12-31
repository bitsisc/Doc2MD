// Αναγνώριση κειμένου σε εικόνες και σαρωμένες σελίδες, με το Tesseract, στη συσκευή.
import { fixChars, ocrWords } from './text.js';
import { assemble } from './pdf.js';

export function makeOcr(Tesseract, base, langs = 'ell+eng') {
  let worker, failed;
  const get = async () => {
    if (failed) throw failed;
    return worker ||= await Tesseract.createWorker(langs.split('+'), 1, {
      workerPath: base + 'tesseract/worker.min.js', corePath: base + 'tesseract/tesseract-core-simd-lstm.wasm.js',
      langPath: base + 'tessdata', gzip: true, workerBlobURL: false, cacheMethod: 'none',
    }).catch(e => { throw failed = e instanceof Error ? e : new Error(String(e)); });
  };
  async function read(img, k, signal) {
    const H = img.height;
    const w = await get(); signal?.throwIfAborted();
    // η ακύρωση κλείνει τον worker· ο επόμενος ανοίγει ξανά
    let stop; const aborted = new Promise((_, no) => signal?.addEventListener('abort', stop = () => { worker = null; w.terminate(); no(signal.reason); }));
    try {
      const { data } = await Promise.race([w.recognize(img, {}, { text: true, blocks: true }), aborted]);
      // λέξεις με θέση και μέγεθος, ώστε να περάσουν από την ίδια ανάλυση με το κανονικό PDF
      const L = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.confidence > 45 && /\p{L}{2}|\d/u.test(l.text));
      const size = l => (l.rowAttributes?.rowHeight || l.bbox.y1 - l.bbox.y0) * .8, hs = L.map(size).sort((a, b) => a - b), mid = hs[hs.length >> 1];
      return L.flatMap(l => {
        const h = Math.abs(size(l) / mid - 1) < .35 ? mid : size(l), W = l.words.filter(w => w.confidence > 25 && !/^[|\[\]~_—]+$/.test(w.text)), T = ocrWords(W.map(w => fixChars(w.text)));
        const y = x => l.baseline ? l.baseline.y0 + (l.baseline.y1 - l.baseline.y0) * ((x - l.baseline.x0) / (l.baseline.x1 - l.baseline.x0 || 1)) : l.bbox.y1;
        const cy = y((l.bbox.x0 + l.bbox.x1) / 2);
        return W.map((w, i) => ({ s: T[i], x: w.bbox.x0 * k, y: (H - cy) * k, w: (w.bbox.x1 - w.bbox.x0) * k, h: h * k, b: false }));
      });
    } finally { signal?.removeEventListener('abort', stop); }
  }
  return {
    async page(page, signal) {
      const v = page.getViewport({ scale: 1 }), scale = Math.min(300 / 72, 4200 / Math.max(v.width, v.height)), vp = page.getViewport({ scale });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await page.render({ canvas: c, viewport: vp, background: '#fff' }).promise;
      try { return await read(c, 1 / scale, signal); } finally { c.width = c.height = 0; }
    },
    async image(blob, signal) {
      const b = await createImageBitmap(blob, { imageOrientation: 'from-image' }), m = Math.max(b.width, b.height), k = m > 4200 ? 4200 / m : m < 1500 ? 2 : 1;
      const c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close();
      const z = 842 / Math.max(c.width, c.height);
      return assemble([{ w: c.width * z, h: c.height * z, items: await read(c, z, signal), H: [], V: [] }]);
    },
    close() { worker?.terminate(); worker = null; },
  };
}
