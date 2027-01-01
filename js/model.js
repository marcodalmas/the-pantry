// model.js — Regole dell'app, senza schermo né rete: reparti, lettura delle liste, ricerca, previsioni.

// Nell'ordine in cui di solito si gira il supermercato. L'ordine si cambia dalle impostazioni.
export const DEPTS = [
  ['ortofrutta', 'Frutta e verdura'],
  ['pane', 'Pane e forno'],
  ['banco', 'Salumi e formaggi'],
  ['carne', 'Carne e pesce'],
  ['frigo', 'Latte, uova e freschi'],
  ['pasta', 'Pasta, riso e legumi'],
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
  ['pasta', /\bpasta\b|\briso\b|lenticchi|legumi|cous ?cous|farro|orzo|grano saraceno|ceci|fagioli|bocconcini di soia|quinoa|polenta/],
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
    out.push({ name: r.name.slice(0, 120), state: r.mark === 'ok' ? 'ok' : 'need' });
  }
  return out;
}

// «latte x2», «latte ×2» oppure «2 latte»: la quantità davanti vale solo se il resto è un prodotto già noto
// (così «12 Batterie AA» resta un nome).
export function parseEntry(raw, known) {
  const s = String(raw).trim().replace(/\s+/g, ' ');
  let m = s.match(/^(.+?)\s*[x×]\s*(\d{1,3})$/i);
  if (m && /\s/.test(s)) return { name: m[1].trim(), qty: m[2] };
  m = s.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i);
  if (m && known(m[2])) return { name: m[2], qty: m[1] };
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

// EAN-13, EAN-8, UPC-A: controlla la cifra finale e riporta tutto a una forma sola.
export function cleanEan(raw) {
  let s = String(raw || '').replace(/\D/g, '');
  if (s.length === 12) s = '0' + s;
  if (s.length !== 13 && s.length !== 8) return '';
  const d = [...s].map(Number), c = d.pop();
  const sum = d.reverse().reduce((t, n, i) => t + n * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === c ? s : '';
}
