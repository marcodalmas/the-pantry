// scan.js — Fotocamera e lettura del codice a barre. Il lettore (zxing) sta nell'app: funziona anche senza rete.
import { cleanEan } from './model.js';
let lib;
function load() {
  return lib = lib || new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/zxing-reader.js', import.meta.url).href;
    s.onload = () => {
      const Z = window.ZXingWASM;
      Z.prepareZXingModule({ overrides: { locateFile: (p, pre) => (p.endsWith('.wasm') ? new URL('./vendor/zxing_reader.wasm', import.meta.url).href : pre + p) }, fireImmediately: true }).then(() => ok(Z), no);
    };
    s.onerror = () => no(new Error('Lettore non caricato'));
    document.head.append(s);
  }).catch((e) => { lib = null; throw e; });
}
const OPT = { formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 1 };
export async function decode(img) {
  const Z = await load();
  for (const r of await Z.readBarcodes(img, OPT)) { const c = r.isValid !== false && cleanEan(r.text); if (c) return c; }
  return '';
}

export class Scanner {
  constructor(video, onCode) { this.v = video; this.on = onCode; this.last = {}; this.paused = false; }
  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Qui la fotocamera non è disponibile.');
    this.live = true;
    let st;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Fotocamera non autorizzata: consentila in Impostazioni del telefono, oppure scrivi il codice qui sotto.' : 'Fotocamera non disponibile: puoi scrivere il codice qui sotto.'); }
    if (!this.live) { st.getTracks().forEach((t) => t.stop()); return; }
    this.st = st; this.v.srcObject = st; await this.v.play().catch(() => {});
    this.track = st.getVideoTracks()[0];
    const cap = this.track.getCapabilities ? this.track.getCapabilities() : {};
    this.hasTorch = !!cap.torch;
    if (cap.focusMode && cap.focusMode.includes('continuous')) this.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    await load();
    this.cv = document.createElement('canvas'); this.cx = this.cv.getContext('2d', { willReadFrequently: true });
    this.loop();
  }
  async loop() {
    while (this.live) {
      const w = this.v.videoWidth, h = this.v.videoHeight;
      if (!this.paused && w && !document.hidden) {
        const cw = Math.min(w, h * 1.5), ch = Math.min(h, cw * .7), k = Math.min(1, 1000 / cw);
        this.cv.width = cw * k; this.cv.height = ch * k;
        this.cx.drawImage(this.v, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, this.cv.width, this.cv.height);
        try {
          const c = await decode(this.cx.getImageData(0, 0, this.cv.width, this.cv.height)), now = Date.now();
          // Lo stesso codice non conta due volte finché resta inquadrato.
          if (c && this.live && !this.paused) { const again = now - (this.last[c] || 0) < 2500; this.last[c] = now; if (!again) this.on(c); }
        } catch {}
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  torch(on) { return this.track && this.track.applyConstraints({ advanced: [{ torch: on }] }); }
  stop() { this.live = false; if (this.st) this.st.getTracks().forEach((t) => t.stop()); this.v.srcObject = null; }
}

// Nome del prodotto da Open Food Facts (archivio libero; comprende anche igiene, casa e animali).
export async function lookup(ean) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${ean}?product_type=all&fields=product_name_it,product_name,generic_name_it,brands`, { signal: c.signal });
    const p = (await r.json()).product;
    if (!p) return null;
    const name = String(p.product_name_it || p.product_name || p.generic_name_it || '').trim(), brand = String(p.brands || '').split(',')[0].trim();
    return name || brand ? { name: name.slice(0, 90), brand: brand.slice(0, 40) } : null;
  } catch { return null; } finally { clearTimeout(t); }
}
