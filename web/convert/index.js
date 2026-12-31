// Ο κοινός μετατροπέας: αρχείο → Markdown. Ίδιος στο Doc2MD (Windows) και στο TeachersMakeApps.
// Κάθε βιβλιοθήκη φορτώνει μόνο όταν χρειαστεί. Το αρχείο δεν φεύγει από τη συσκευή.
const V = new URL('../vendor/', import.meta.url).href;
const once = f => { let p; return () => p ||= f().catch(e => { p = null; throw e; }); };
const script = (src, name) => once(() => new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = V + src; s.onload = () => ok(window[name]); s.onerror = () => no(new Error('load ' + src)); document.head.append(s);
}));
const pdfjs = once(async () => { const m = await import(V + 'pdfjs/pdf.min.mjs'); m.GlobalWorkerOptions.workerSrc = V + 'pdfjs/pdf.worker.min.mjs'; return m; });
const mammoth = script('mammoth.browser.min.js', 'mammoth');
const ocr = once(async () => { const [{ makeOcr }, T] = await Promise.all([import('./ocr.js'), import(V + 'tesseract/tesseract.esm.min.js')]); return makeOcr(T.default || T, V); });

export const ACCEPT = '.pdf,.docx,.odt,.jpg,.jpeg,.png,.bmp,.webp';

export class ConvertError extends Error { constructor(code, cause) { super(code, { cause }); this.code = code; } }

export async function convert(file, { onProgress = () => {}, signal } = {}) {
  const data = new Uint8Array(await file.arrayBuffer()), ext = (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  const sig = String.fromCharCode(...data.subarray(0, 5)), zip = sig.startsWith('PK');
  let md;
  try {
    if (sig === '%PDF-' || ext === 'pdf') {
      const { convertPdf } = await import('./pdf.js');
      md = await convertPdf(await pdfjs(), data, { onProgress, signal, assets: V + 'pdfjs/', ocr: async (page, s) => (await ocr()).page(page, s) });
    } else if (ext === 'docx' && zip) {
      const { convertDocx } = await import('./docx.js'); md = await convertDocx(await mammoth(), data);
    } else if (ext === 'odt' && zip) {
      const [{ convertOdt }, { unzipSync }] = await Promise.all([import('./odt.js'), import(V + 'fflate.js')]); md = convertOdt(unzipSync, data);
    } else if (/^(jpe?g|png|bmp|webp)$/.test(ext)) {
      onProgress(1, 1, true); md = await (await ocr()).image(file, signal);
    } else throw new ConvertError(ext === 'doc' ? 'doc' : 'format');
  } catch (e) {
    if (signal?.aborted) throw new ConvertError('aborted');
    if (e instanceof ConvertError) throw e;
    throw new ConvertError(e?.name === 'PasswordException' ? 'password' : 'broken', e);
  }
  if (signal?.aborted) throw new ConvertError('aborted');
  if (!md.trim()) throw new ConvertError('empty');
  return md;
}
