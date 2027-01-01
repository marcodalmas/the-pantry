// model.js — Regole dell'app, senza schermo né rete: reparti, lettura delle liste, ricerca, previsioni.

// Nell'ordine in cui di solito si gira il supermercato. L'ordine si cambia dalle impostazioni.
export const DEPTS = [
  ['ortofrutta', 'Frutta e verdura'],
  ['pane', 'Pane e forno'],
  ['banco', 'Salumi e formaggi'],
  ['carne', 'Carne e pesce'],
  ['frigo', 'Latte, uova e freschi'],
  ['pasta', 'Pasta'],
  ['cereali', 'Riso e cereali'],
  ['legumi', 'Legumi'],
  ['conserve', 'Scatolame e sughi'],
  ['condimenti', 'Olio, aceto e spezie'],
  ['dolci', 'Farine, semi e dolci'],
  ['colazione', 'Colazione e snack'],
  ['bevande', 'Bevande'],
  ['surgelati', 'Surgelati'],
  ['casa', 'Casa e pulizia'],
  ['persona', 'Igiene e salute'],
  ['altro', 'Altro'],
];
export const DEPT_NAME = Object.fromEntries(DEPTS);

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’'`]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

// Vince la prima regola che corrisponde: le più specifiche stanno sopra.
const RULES = [
  ['altro', /\bcani?\b|\bgatt[oi]\b|olio motore|per auto\b|batteri[ae]\b|pennarell|\bdas\b|quadern|lampadin/],
  ['persona', /dentifric|spazzolin|deodorante|shampoo|balsamo|bagnoschiuma|collutor|burrocacao|burocacao|cerott|garza|vea crema|amuchina|sapone mani|fazzolett|assorbent|pannolin|rasoi|cotton fioc|crema (mani|viso|solare)/],
  ['casa', /detersiv|ammorbident|brillantant|lavastovigl|spugn|guanti|carta igienica|carta da forno|asciugon|tovagliol|pellicola|alluminio|sacchetti|mono ?uso|vaschette|panni\b|mr muscolo|sgrassator|anitra|candeggina|acqua demineralizzata|rimozione pesticidi|\bpiatti\b|bicchieri/],
  ['surgelati', /surgelat|congelat|gelato|ghiacci/],
  ['bevande', /\bbirr[ae]\b|radler|\bfanta\b|coca cola|schweppes|succo|frullato|\bvino\b|prosecco|^acqua\b|aranciata|\bte freddo\b/],
  ['conserve', /in vaso|in scatola|sott ?acet|sott ?olio|sciroppat|ajvar|\bsugo\b|salsa di pomodoro|passata|pelati\b|acciughe|olive|capperi|pomodori secchi|cipolline|uova di lompo|zuppa|farciture|dado|condiriso|condipasta|minestrone/],
  ['condimenti', /\bolio\b|aceto\b|ketchup|senape|maionese|salsa di soia|wasabi|\bkren\b|\bmiso\b|\bsale\b|\bpepe\b|curry|curcuma|paprika|origano|granulare|lievito alimentare/],
  ['frigo', /hot dog veg|hamburger veg|nuggets|tofu|tempeh|seitan|yogurt|\blatte\b|\buova\b|burro$|panna|pasta ?a? sfoglia|gnocchi|fruttolo|cordon bleu/],
  ['colazione', /caffe|camomilla|\bte\b|tisana|muesli|fiocchi|cereali|avena|marmellata|miele|nutella|crema di|burro di|fette biscottate|biscott|cioccolato\b(?!.*gocce)|caramell|liquirizia|popcorn|bagigi|anacardi|mandorle|noci\b|datteri|uva sultanina|sciroppo d acero|patatine/],
  ['dolci', /farina|lievito|zucchero|vaniglia|gocce di|semi d|tapioca|amido|bicarbonato|starter|germe di|pangrattato/],
  ['pasta', /\bpasta\b|spaghett|penne\b|fusilli|lasagn/],
  ['legumi', /lenticchi|legumi|\bceci\b|fagioli|\bfave\b|bocconcini di soia/],
  ['cereali', /\briso\b|cous ?cous|farro|orzo|grano saraceno|quinoa|polenta|bulgur|miglio/],
  ['pane', /\bpane\b|grissini|piadin|focacci|crackers?|pizz/],
  ['banco', /prosciutto|affettato|salame|mortadella|speck|bresaola|mozzarella|gorgonzola|grana|parmigiano|feta|provolone|formaggio|ricotta|stracchino|pecorino/],
  ['carne', /pollo|tacchino|gallina|manzo|maiale|macinato|salsicci|hamburger|polpo|pesce|salmone|sgombro|tonno|frutti di mare|orata|branzino|gamber/],
  ['ortofrutta', /frutta|verdura|avocado|limon|mango|aranc|agrumi|mele|banan|uva|castagn|more\b|funghi|rucola|rughiel|ravanell|sedano|carot|patat|cipoll|scalogno|aglio|zucc|pomodor|insalat|spinaci|carciof|barbabiet|pannocch|basilico|prezzemolo|coriandolo|erba cipollina|zenzero/],
];
// "Cioccolato fondente in gocce" resta nei dolci, "Lievito alimentare" nelle spezie: gestito dall'ordine qui sopra.
export function guessDept(name) {
  const n = norm(name);
  if (/gocce di cioccolat/.test(n)) return 'dolci';
  if (/sale .*lavastovigl|aceto .*low cost/.test(n)) return 'casa';
  if (/^pomodorini/.test(n)) return 'ortofrutta';
  if (/zuppa di legumi/.test(n)) return 'legumi';
  if (/^avena/.test(n)) return 'cereali';
  if (/^starter/.test(n)) return 'dolci';
  if (/semi di (girasole|mais)/.test(n) && /olio/.test(n)) return 'condimenti';
  for (const [d, re] of RULES) if (re.test(n)) return d;
  return 'altro';
}

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// Legge una lista incollata (Note, WhatsApp, Freeform…). ✓ = già in casa, ◦ o nessun segno = da prendere.
const DONE = /^\s*(?:[✓✔☑✅]\ufe0f?|[-*]?\s*\[[xX]\])\s*/u;
const TODO = /^\s*(?:[-*]?\s*\[\s?\]|[◦○◯☐▢⬜•·▪‣*–—-])\ufe0f?\s*/u;
export function parseList(text) {
  const rows = String(text || '').split(/\r?\n/).map((raw) => {
    if (!raw.trim()) return null;
    if (DONE.test(raw)) return { mark: 'ok', name: raw.replace(DONE, '').trim() };
    if (TODO.test(raw)) return { mark: 'need', name: raw.replace(TODO, '').trim() };
    return { mark: '', name: raw.trim() };
  }).filter((r) => r && r.name);
  const marked = rows.some((r) => r.mark);
  const out = [], seen = new Set();
  for (const r of rows) {
    if (marked && !r.mark) continue; // titoli come «Lista della spesa»
    const k = norm(r.name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    // «Cibo per cani (scatola arancione)»: quello tra parentesi in fondo è una nota.
    const m = r.name.match(/^(.+?)\s*\(([^()]+)\)$/);
    out.push({ name: (m ? m[1] : r.name).slice(0, 120), note: m ? m[2][0].toUpperCase() + m[2].slice(1) : '', state: r.mark === 'ok' ? 'ok' : 'need' });
  }
  return out;
}

// ---- Quantità: facoltativa. «2» = due pezzi, oppure «500 g», «1,5 l», «2 conf.»; un testo libero resta com'è.
const UNIT = { g: 'g', gr: 'g', grammi: 'g', kg: 'kg', chili: 'kg', chilo: 'kg', l: 'l', lt: 'l', litri: 'l', litro: 'l', ml: 'ml', conf: 'conf.', confezioni: 'conf.', confezione: 'conf.', pz: '', pezzi: '', pezzo: '' };
const U = Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|');
export const UNITS = [['', 'pezzi'], ['conf.', 'conf.'], ['g', 'g'], ['kg', 'kg'], ['l', 'litri']];
const START = { '': 2, 'conf.': 2, g: 500, kg: 1, l: 1, ml: 500 }, STEP = { '': 1, 'conf.': 1, g: 100, kg: .5, l: .5, ml: 100 };
export function readQty(s) {
  const m = String(s || '').trim().toLowerCase().match(new RegExp(`^[x×]?\\s*(\\d{1,5}(?:[.,]\\d{1,2})?)\\s*(?:(${U})\\.?)?$`));
  return m ? { n: parseFloat(m[1].replace(',', '.')), u: UNIT[m[2]] || '' } : null;
}
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const join = (n, u) => num(n) + (u ? ' ' + u : '');
export const cleanQty = (s) => { const q = readQty(s); return q ? (q.n > 0 ? join(q.n, q.u) : '') : String(s || '').trim().slice(0, 20); };
export const showQty = (s) => { const q = readQty(s); return q && !q.u ? '×' + num(q.n) : String(s || ''); };
// Il + da vuoto parte da due (uno è sottinteso); il − sotto il minimo la toglie.
export function stepQty(s, dir) {
  const q = readQty(s);
  if (!q) return dir > 0 ? '2' : '';
  const n = q.n + dir * STEP[q.u];
  return n > 0 ? join(n, q.u) : '';
}
export function unitQty(s, u) {
  const q = readQty(s), count = (x) => x === '' || x === 'conf.';
  return join(q && (q.u === u || (count(q.u) && count(u))) ? q.n : START[u], u);
}

// Quantità scritta insieme al nome: «latte x2», «farina 500 g», «500 g di farina», «2 latte».
// Un numero senza unità vale solo se il resto è un prodotto già noto (così «12 Batterie AA» resta un nome).
export function parseEntry(raw, known) {
  const s = String(raw).trim().replace(/\s+/g, ' ');
  if (known(s)) return { name: s, qty: '' };
  const num = '\\d{1,5}(?:[.,]\\d{1,2})?';
  let m = s.match(/^(.+?)\s+[x×]\s*(\d{1,3})$/i) || s.match(new RegExp(`^(.+?)\\s+(${num}\\s*(?:${U})\\.?)$`, 'i'));
  if (m) return { name: m[1].trim(), qty: cleanQty(m[2]) };
  m = s.match(new RegExp(`^(${num}\\s*(?:${U})\\.?)\\s+(?:di\\s+|d['’])?(.+)$`, 'i'));
  if (m) return { name: m[2].trim(), qty: cleanQty(m[1]) };
  m = s.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i);
  if (m && known(m[2])) return { name: m[2], qty: m[1] };
  m = s.match(/^(.+?)\s+(\d{1,3})$/);
  if (m && known(m[1])) return { name: m[1], qty: m[2] };
  return { name: s, qty: '' };
}

const STOP = new Set(['di', 'da', 'al', 'alla', 'per', 'con', 'in', 'e', 'il', 'la', 'lo', 'le', 'gli', 'i', 'del', 'della', 'dei', 'a', 'd', 'g', 'kg', 'ml', 'cl', 'l']);
const stem = (w) => (w.length > 3 ? w.replace(/[aeiou]$/, '') : w);
const words = (s) => norm(s).split(' ').filter((w) => w && !STOP.has(w)).map(stem);

// Somiglianza tra il nome letto dal codice a barre e i prodotti di casa.
export function similar(name, items, max = 5) {
  const a = words(name);
  if (!a.length) return [];
  return items.map((it) => {
    const b = words(it.name);
    let hit = 0;
    b.forEach((w, i) => { if (a.includes(w)) hit += i === 0 ? 1.5 : 1; else if (w.length > 4 && a.some((x) => x.length > 4 && (x.startsWith(w) || w.startsWith(x)))) hit += .6; });
    return { it, score: b.length ? hit / (b.length + .5) + hit * .05 : 0 };
  }).filter((x) => x.score >= .4).sort((x, y) => y.score - x.score || x.it.name.length - y.it.name.length).slice(0, max).map((x) => x.it);
}

export function search(q, items) {
  const t = norm(q).split(' ').filter(Boolean);
  if (!t.length) return items;
  return items.map((it) => {
    const n = norm(it.name), ws = n.split(' ');
    if (!t.every((x) => n.includes(x))) return null;
    return { it, s: (n === t.join(' ') ? 0 : n.startsWith(t[0]) ? 1 : ws.some((w) => w.startsWith(t[0])) ? 2 : 3) };
  }).filter(Boolean).sort((a, b) => a.s - b.s || a.it.name.localeCompare(b.it.name, 'it')).map((x) => x.it);
}

// Previsione: dopo almeno 3 acquisti confronta i giorni passati con l'intervallo abituale (mediana).
const DAY = 864e5;
export function forecast(item, now = Date.now()) {
  const h = item.hist || [];
  if (item.state !== 'ok' || h.length < 3) return null;
  const gaps = h.slice(1).map((t, i) => (t - h[i]) / DAY).sort((a, b) => a - b);
  const m = gaps.length >> 1, every = gaps.length % 2 ? gaps[m] : (gaps[m - 1] + gaps[m]) / 2;
  const since = (now - h[h.length - 1]) / DAY;
  if (every < 2) return null;
  return { every: Math.round(every), since: Math.floor(since), due: since >= every * .9 };
}
// Un acquisto per giorno al massimo; si tengono gli ultimi 12.
export function addPurchase(hist, t) {
  const h = (hist || []).slice();
  if (h.length && t - h[h.length - 1] < DAY / 2) return h;
  h.push(t);
  return h.slice(-12);
}

// I più acquistati: quante volte il prodotto è finito in lista. Finché i conteggi sono pochi pesa anche il posto che aveva
// nella lista di partenza (da 5 volte «in dote» per il primo a zero per l'ultimo).
export const times = (i) => i.n ?? (i.hist || []).length;
const startPos = (i) => { const m = /^lista-(\d+)$/.exec(i.id || ''); return m ? +m[1] : i.pos || 0; };
const weight = (i) => { const p = startPos(i); return times(i) + (p ? Math.max(0, 5 * (1 - p / 240)) : 0); };
export const byUse = (a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name, 'it');

// EAN-13, EAN-8, UPC-A: controlla la cifra finale e riporta tutto a una forma sola.
export function cleanEan(raw) {
  let s = String(raw || '').replace(/\D/g, '');
  if (s.length === 12) s = '0' + s;
  if (s.length !== 13 && s.length !== 8) return '';
  const d = [...s].map(Number), c = d.pop();
  const sum = d.reverse().reduce((t, n, i) => t + n * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === c ? s : '';
}
