// Lectura de captures al mateix dispositiu: la imatge no s'envia enlloc.
let worker;
async function engine() {
  if (!globalThis.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); ko(Error('No s\'ha pogut carregar el lector. Revisa la connexió.')); }; document.head.append(s); });
  const base = new URL('ocr/', location.href).href;
  const w = await Tesseract.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base, workerBlobURL: false });
  await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w;
}
export async function readImage(file) {
  const img = await createImageBitmap(file), k = Math.min(2, 4000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  const x = c.getContext('2d'); x.filter = 'grayscale(1)'; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  worker ??= engine().catch(e => { worker = null; throw e; });
  return (await (await worker).recognize(c)).data.text;
}
