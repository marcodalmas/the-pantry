// app.js — Schermate. Regole in model.js, archivio in store.js, condivisione in sync.js, fotocamera in scan.js.
import { DEPTS, DEPT_NAME, norm, guessDept, newId, parseList, parseEntry, similar, search, forecast, addPurchase, cleanEan, UNITS, readQty, cleanQty, showQty, stepQty, unitQty, times, byUse } from './model.js';
import { tint } from './colors.js';
import { Store } from './store.js';
import { Sync, makeInvite, readInvite } from './sync.js';
import { Scanner, lookup } from './scan.js';
import { swipe } from './swipe.js';

export const VERSION = '1.2.0';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const I = {
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="9.500"/><path d="M12 11v5.500"/><path d="M12 7.400h.01" stroke-width="2.800"/>', minus: '<path d="M5 12h14"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  code: '<path d="M4 6v12M8 6v12M11 6v12M15 6v12M17.5 6v12M21 6v12"/>', light: '<path d="M13 3 6 13h5l-1 8 8-11h-6z"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
};
const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

const store = new Store(), sync = new Sync();
let tab = 'lista', qtyOpen = '', invite = null, syncErr = '', busy = false;
const me = () => (localStorage.getItem('sp.me') || '').trim();
const shared = () => sync.active && sync.cfg.list.members.length > 1;

// ---------------------------------------------------------------- Dati
const order = () => {
  const m = store.get('m:depts'), all = DEPTS.map((d) => d[0]);
  const o = ((m && m.order) || []).filter((d) => all.includes(d));
  return [...o, ...all.filter((d) => !o.includes(d))];
};
const data = ({ id, ...d }) => d;
const setItems = (list) => store.put(list.map((i) => ({ id: i.id, kind: 'item', data: data(i) })));
const byName = (n) => { const k = norm(n); return store.items().find((i) => norm(i.name) === k); };
const undoable = (msg, before) => toast(msg, 'Annulla', () => glide(() => store.put(before)));
// Ogni ingresso in lista conta uno per «I più acquistati».
const withState = (i, state, extra) => ({ ...i, state, at: Date.now(), by: me(), ...(state !== 'ok' && (i.state || 'ok') === 'ok' ? { n: times(i) + 1 } : {}), ...extra });
// Tolto senza comprarlo: quell'ingresso non conta.
const takeOff = (i) => undoable(`${i.name}: tolto dalla lista`, setItems([withState(i, 'ok', { ...CLEAR(i), n: Math.max(0, times(i) - 1) })]));
function removeItem(id) {
  const i = store.get(id); if (!i) return;
  undoable(`${i.name}: eliminato`, store.put([{ id, kind: 'item', deleted: true }, ...store.all('code').filter((c) => c.data.item === id).map((c) => ({ id: c.id, kind: 'code', deleted: true }))]));
}

function need(item, qty) { return setItems([withState(item, 'need', { qty: qty || (item.state === 'ok' ? '' : item.qty) || '' })]); }
function toggleCart(item) { setItems([withState(item, item.state === 'cart' ? 'need' : 'cart')]); }
// A fine spesa quantità e nota «di questa volta» si azzerano; l'ultima quantità resta come suggerimento.
const CLEAR = (i) => ({ qty: '', once: '', last: i.qty || i.last || '' });
const setQty = (id, qty) => setItems([{ ...store.get(id), qty }]);
function finish(items) { const t = Date.now(); return setItems(items.map((i) => withState(i, 'ok', { ...CLEAR(i), hist: addPurchase(i.hist, i.at || t) }))); }
function createItem(name, state = 'need', qty = '') {
  name = name[0].toUpperCase() + name.slice(1);
  const it = { id: newId(), name: name.slice(0, 120), dept: guessDept(name), qty, note: '', state, at: Date.now(), by: me(), hist: [], n: state === 'ok' ? 0 : 1 };
  return { it, before: setItems([it]) };
}
function addText(raw) {
  const { name, qty } = parseEntry(raw, (n) => !!byName(n));
  if (!name) return;
  const ex = byName(name);
  if (ex && ex.state === 'need' && (!qty || qty === ex.qty)) return toast(`«${ex.name}» è già in lista`);
  const before = ex ? need(ex, qty) : createItem(name, 'need', qty).before;
  undoable(`${ex ? ex.name : name}${qty ? ` ${showQty(qty)}` : ''}: in lista`, before);
}

// ---------------------------------------------------------------- Lista e dispensa
const who = (i) => (shared() && i.by && i.by !== me() ? i.by : '');
function row(i, mode, flat) {
  const on = i.state !== 'ok', shop = mode === 'lista', id = esc(i.id), has = !!(i.note || i.once);
  const sub = shop ? [i.once, who(i)] : [on && (i.state === 'cart' || !flat) ? (i.state === 'cart' ? 'Nel carrello' : 'In lista') : '', flat && times(i) ? plural(times(i), 'volta', 'volte') : '', i.once];
  const label = shop ? (i.state === 'cart' ? 'Rimetti in lista' : 'Metti nel carrello') : on ? 'Togli dalla lista' : 'Metti in lista';
  return `<li class="${i.state === 'cart' && shop ? 'cart' : ''} ${on ? 'on' : ''} ${flat ? 'dept' : ''}" ${flat ? `style="${tint(i.dept)}"` : ''}><div class="front" data-row="${id}" data-mode="${mode}">
    <button class="go" data-${shop ? 'tick' : 'want'}="${id}" aria-label="${esc(i.name)}: ${label}">
      <span class="box ${shop ? '' : 'plus'}">${ic(shop || on ? 'check' : 'plus')}</span>
      <span><b>${esc(i.name)}</b>${sub.filter(Boolean).length ? `<em>${esc(sub.filter(Boolean).join(' · '))}</em>` : ''}</span>
    </button>${on ? `<button class="qb" data-qty="${id}" aria-expanded="${qtyOpen === i.id}" aria-label="Quantità di ${esc(i.name)}: ${esc(i.qty || 'non indicata')}"><span class="${i.qty ? 'qty' : 'noq'}">${esc(showQty(i.qty) || 'Qtà')}</span></button>` : ''}<button class="ico info ${has ? 'has' : ''}" data-edit="${id}" aria-label="${has ? 'Leggi le note' : 'Informazioni'}: ${esc(i.name)}">${ic('info')}</button></div></li>${on && qtyOpen === i.id ? stepper(i) : ''}`;
}
function stepper(i) {
  const q = readQty(i.qty), id = esc(i.id);
  return `<li class="step"><div class="count"><button data-step="-1" data-id="${id}" aria-label="Meno" ${i.qty ? '' : 'disabled'}>${ic('minus')}</button><output>${esc(showQty(i.qty) || '–')}</output><button data-step="1" data-id="${id}" aria-label="Più">${ic('plus')}</button></div>
    <div class="units">${!i.qty && i.last ? `<button data-set="${esc(i.last)}" data-id="${id}">Ultima volta ${esc(showQty(i.last))}</button>` : ''}${UNITS.map(([u, n]) => `<button data-unit="${u}" data-id="${id}" aria-pressed="${!!q && q.u === u}">${n}</button>`).join('')}</div></li>`;
}
const abc = (a, b) => a.name.localeCompare(b.name, 'it');
function groups(items, mode) {
  return order().map((d) => {
    const g = items.filter((i) => (DEPT_NAME[i.dept] ? i.dept : 'altro') === d).sort(abc);
    return g.length ? `<div class="dept" style="${tint(d)}"><h2 id="d-${d}">${DEPT_NAME[d]}</h2><ul>${g.map((i) => row(i, mode)).join('')}</ul></div>` : '';
  }).join('');
}
// Scelta per schermata, ricordata su questo dispositivo.
const sortOf = () => (localStorage.getItem('sp.sort.' + tab) === 'uso' ? 'uso' : 'reparti');
const sorter = () => `<div class="seg" role="group" aria-label="Ordina per">${[['reparti', 'Per reparto'], ['uso', 'I più acquistati']].map(([k, n]) => `<button data-sort="${k}" aria-pressed="${sortOf() === k}">${n}</button>`).join('')}</div>`;
const flatList = (items, mode) => `<ul class="flat">${items.map((i) => row(i, mode, true)).join('')}</ul>`;
const listing = (items, mode) => (sortOf() === 'uso' ? flatList(items.slice().sort(byUse), mode) : groups(items, mode));
const views = {
  lista(items) {
    const todo = items.filter((i) => i.state === 'need'), cart = items.filter((i) => i.state === 'cart').sort((a, b) => b.at - a.at);
    const soon = items.map((i) => ({ i, f: forecast(i) })).filter((x) => x.f && x.f.due).sort((a, b) => b.f.since / b.f.every - a.f.since / a.f.every).slice(0, 6);
    $('#title').textContent = todo.length ? plural(todo.length, 'cosa da prendere', 'cose da prendere') : cart.length ? 'Preso tutto' : 'The Pantry';
    if (!items.length) return `<div class="empty"><h2>${sync.active ? 'La lista è vuota' : 'La tua lista ti aspetta'}</h2><p>${sync.active ? 'Scrivi qui sopra la prima cosa da comprare.' : 'Accedi e trovi i tuoi prodotti già divisi per reparto.'}</p>
      <div class="acts">${sync.active ? '' : '<button class="btn" data-do="share">Accedi</button><button class="btn alt" data-do="invited">Ho un invito</button>'}</div><button class="link" data-do="import" style="margin-top:14px">Parti da una lista incollata</button></div>`;
    return `${todo.length > 1 ? sorter() : ''}${listing(todo, 'lista')}
      ${!todo.length && !cart.length ? '<div class="empty"><h2>Non manca niente</h2><p class="mute">Quando finisce qualcosa, scansiona la confezione prima di buttarla oppure scrivilo qui sopra.</p></div>' : ''}
      ${cart.length ? `<h2>Nel carrello <small>${cart.length}</small></h2><ul>${cart.map((i) => row(i, 'lista')).join('')}</ul><div class="acts"><button class="btn wide" data-do="finish">Spesa finita</button></div>` : ''}
      ${soon.length ? `<h2>Forse sta per finire</h2><ul>${soon.map(({ i, f }) => `<li><button class="go" data-want="${esc(i.id)}" aria-label="${esc(i.name)}: metti in lista"><span class="box plus">${ic('plus')}</span><span><b>${esc(i.name)}</b><em>Di solito ogni ${f.every} giorni, ne sono passati ${f.since}</em></span></button></li>`).join('')}</ul>` : ''}`;
  },
  dispensa(items) {
    $('#title').textContent = 'Dispensa';
    if (!items.length) return views.lista(items);
    // Come nelle liste di Note: quello che è da prendere sta in cima, l'ultimo scelto per primo.
    const on = items.filter((i) => i.state !== 'ok').sort((a, b) => b.at - a.at || byUse(a, b)), off = items.filter((i) => i.state === 'ok'), uso = sortOf() === 'uso';
    const used = order().filter((d) => off.some((i) => (DEPT_NAME[i.dept] ? i.dept : 'altro') === d));
    return `${sorter()}${uso ? '' : `<div class="jump" aria-label="Reparti">${used.map((d) => `<button data-jump="${d}" style="${tint(d)}">${DEPT_NAME[d]}</button>`).join('')}</div>`}
      ${on.length ? `<h2>In lista <small>${on.length}</small></h2>${flatList(on, 'dispensa')}` : ''}${uso && on.length && off.length ? '<h2>In dispensa</h2>' : ''}${listing(off, 'dispensa')}`;
  },
};
let waiting = false, rows = null;
function render() {
  // Mentre una riga è trascinata o aperta le novità aspettano: ridisegnare la chiuderebbe sotto il dito.
  if (rows && rows.busy()) { waiting = true; return renderStatus(); }
  waiting = false;
  const items = store.items(), left = $('.jump') ? $('.jump').scrollLeft : 0;
  $('#view').innerHTML = views[tab](items);
  if ($('.jump')) $('.jump').scrollLeft = left;
  document.querySelectorAll('nav [data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  renderStatus(); renderSugg();
}
// Esegue una modifica facendo scivolare le righe al nuovo posto. La riga «anchor» resta ferma sotto il dito.
function glide(change, id) {
  const all = () => new Map([...document.querySelectorAll('#view .front')].map((f) => [f.dataset.row, f.parentNode]));
  if ($('#view').hidden) return change();
  const was = new Map([...all()].map(([k, li]) => [k, li.getBoundingClientRect().top])), ids = [...was.keys()], n = ids.indexOf(id), y = scrollY;
  const out = change(), now = all();
  const anchor = n >= 0 && y > 0 && ids.slice(n + 1).find((k) => now.has(k));
  if (anchor) scrollTo(0, scrollY + now.get(anchor).getBoundingClientRect().top - was.get(anchor));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return out;
  const H = innerHeight;
  for (const [k, li] of now) {
    const to = li.getBoundingClientRect().top, from = was.get(k);
    if (from === undefined || Math.abs(from - to) < 1 || (Math.max(from, to) < -80) || Math.min(from, to) > H) continue;
    const me = k === id; if (me) li.classList.add('fly');
    const an = li.animate([{ transform: `translateY(${from - to}px)` }, { transform: 'none' }], { duration: me ? 380 : 260, easing: 'cubic-bezier(.3,.7,.2,1)' });
    if (me) an.onfinish = an.oncancel = () => li.classList.remove('fly');
  }
  return out;
}
function renderStatus() {
  const el = $('#status'), d = store.dirty().length;
  let t = '';
  if (sync.active) {
    const others = sync.cfg.list.members.filter((m) => m.id !== sync.cfg.list.me).map((m) => m.name || 'un\'altra persona');
    t = !navigator.onLine ? `Senza rete: ${d ? plural(d, 'modifica partirà', 'modifiche partiranno') + ' appena torna' : 'puoi continuare, aggiorno appena torna'}` : syncErr ? esc(syncErr) : others.length ? `Condivisa con ${esc(others.join(', '))}` : 'Salvata online. <button data-do="invite">Invita qualcuno</button>';
  } else if (store.items().length) t = 'Solo su questo telefono. <button data-do="share">Condividi</button>';
  el.innerHTML = t; el.hidden = !t;
}
function renderSugg() {
  const q = $('#q').value.trim(), el = $('#sugg');
  el.hidden = !q; $('#view').hidden = !!q;
  if (!q) return;
  const { name } = parseEntry(q, (n) => !!byName(n)), hits = search(name, store.items()).slice(0, 12);
  el.innerHTML = `<ul>${byName(name) ? '' : `<li><button class="go" data-do="addnew"><span class="box plus">${ic('plus')}</span><span><b>Aggiungi «${esc(q)}»</b><em>${DEPT_NAME[guessDept(name)]}</em></span></button></li>`}${hits.map((i) => row(i, 'dispensa')).join('')}</ul>`;
}

// ---------------------------------------------------------------- Messaggi e pannelli
let tt;
function toast(msg, act, fn) {
  const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`;
  // I pannelli aperti stanno sopra a tutto: il messaggio va dentro al pannello.
  (document.querySelector('dialog[open]') || document.body).append(el); el.hidden = false;
  if (act) $('button', el).onclick = () => { el.hidden = true; fn(); };
  clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, act ? 5500 : 3200);
}
const sheet = $('#sheet');
function open(title, html, bind) {
  if ($('#toast').parentNode === sheet) document.body.append($('#toast'));
  sheet.innerHTML = `<div><div class="head"><h2>${esc(title)}</h2><button class="ico" data-close aria-label="Chiudi">${ic('x')}</button></div>${html}</div>`;
  sheet.onclick = (e) => { if (e.target === sheet || e.target.closest('[data-close]')) sheet.close(); };
  sheet.onclose = null;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  if (bind) bind($('div', sheet));
}
sheet.addEventListener('close', () => document.body.append($('#toast')));
async function run(btn, fn) {
  const e = $('.err', sheet); if (e) e.textContent = '';
  if (btn) btn.disabled = true;
  try { await fn(); } catch (x) { if (e) e.textContent = x.message; else toast(x.message); } finally { if (btn) btn.disabled = false; }
}

const ago = (t) => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5 + .5); return d < 1 ? 'oggi' : d === 1 ? 'ieri' : `${d} giorni fa`; };
function editSheet(id) {
  const i = store.get(id); if (!i) return;
  const codes = store.all('code').filter((c) => c.data.item === id), h = i.hist || [], fc = forecast({ ...i, state: 'ok' });
  const facts = [h.length ? `Comprato ${ago(h[h.length - 1])}` : '', fc ? `di solito ogni ${fc.every} giorni` : '', i.last ? `l'ultima volta ${showQty(i.last)}` : ''].filter(Boolean).join(', ');
  open(i.name, `<form>${facts ? `<p class="mute">${esc(facts)}.</p>` : ''}
    <label>Nota sul prodotto<textarea class="in note" id="e-note" maxlength="300" placeholder="Marca, formato, dove si trova">${esc(i.note)}</textarea></label>
    ${i.state === 'ok' ? '' : `<label>Solo per questa volta<input class="in" id="e-once" value="${esc(i.once)}" maxlength="120" placeholder="Per esempio: solo se in offerta"></label><p class="small mute" style="margin-top:6px">Si legge subito sotto il nome e sparisce a spesa finita.</p>
    <label>Quantità<input class="in" id="e-qty" value="${esc(i.qty)}" maxlength="20" placeholder="Facoltativa: 2, 500 g, 1,5 l"></label>`}
    <details><summary>Nome, reparto e codici a barre</summary>
      <label>Nome<input class="in" id="e-name" value="${esc(i.name)}" maxlength="120"></label>
      <label>Reparto<select class="in" id="e-dept">${order().map((d) => `<option value="${d}"${d === i.dept ? ' selected' : ''}>${DEPT_NAME[d]}</option>`).join('')}</select></label>
      ${codes.length ? `<ul style="margin-top:10px">${codes.map((c) => `<li style="align-items:center"><span style="flex:1" class="small"><b>${esc(c.id.slice(2))}</b><br>${esc(c.data.label || 'Codice a barre')}</span><button type="button" class="link" data-unlink="${esc(c.id)}">Scollega</button></li>`).join('')}</ul>` : '<p class="small mute" style="margin-top:12px">Nessun codice a barre: si collega da solo alla prima scansione.</p>'}
      <button type="button" class="btn danger" id="e-del">Elimina prodotto</button></details>
    <button class="btn wide" style="margin-top:18px">Fatto</button></form>`, (el) => {
    const F = { note: '#e-note', once: '#e-once', qty: '#e-qty', name: '#e-name', dept: '#e-dept' }, val = (k) => { const x = $(F[k], el); if (!x) return i[k]; const v = x.value.trim(); return k === 'qty' ? cleanQty(v) : v; };
    let gone = false;
    // Si salva chiudendo, comunque si chiuda, e solo i campi cambiati: quelli che nel frattempo ha cambiato l'altro restano.
    sheet.onclose = () => {
      const cur = store.get(id); if (gone || !cur) return;
      const ch = {}; for (const k in F) { const v = val(k); if ((v || '') !== (i[k] || '') && (k !== 'name' || v)) ch[k] = v; }
      if (Object.keys(ch).length) setItems([{ ...cur, ...ch }]);
    };
    $('form', el).onsubmit = (e) => { e.preventDefault(); sheet.close(); };
    $('#e-del').onclick = () => { gone = true; sheet.close(); removeItem(id); };
    el.onclick = (e) => { const u = e.target.closest('[data-unlink]'); if (u) { store.put([{ id: u.dataset.unlink, kind: 'code', deleted: true }]); u.closest('li').remove(); } };
  });
}

function importSheet() {
  open('Incolla la lista', `<p>Da Note, WhatsApp o dove vuoi, un prodotto per riga. Con ✓ va in dispensa, con ◦ o senza segni tra le cose da prendere.</p>
    <textarea class="in" id="i-text" aria-label="Lista da incollare"></textarea><p id="i-sum" class="mute" style="margin-top:10px"></p><button class="btn wide" id="i-go" disabled>Aggiungi</button>`, () => {
    const calc = () => parseList($('#i-text').value).filter((r) => !byName(r.name));
    $('#i-text').oninput = () => {
      const all = parseList($('#i-text').value), l = calc(), n = l.filter((r) => r.state === 'need').length;
      $('#i-sum').textContent = all.length ? `${n} da prendere, ${l.length - n} in dispensa${all.length > l.length ? `, ${all.length - l.length} già presenti` : ''}.` : '';
      $('#i-go').disabled = !l.length;
    };
    $('#i-go').onclick = () => {
      const l = calc();
      const before = setItems(l.map((r, n) => ({ id: newId(), pos: n + 1, name: r.name, dept: guessDept(r.name), qty: '', note: r.note, state: r.state, at: Date.now(), by: me(), hist: [] })));
      sheet.close(); undoable(`${plural(l.length, 'prodotto aggiunto', 'prodotti aggiunti')}`, before);
    };
  });
}

// ---------------------------------------------------------------- Condivisione
const fillText = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copiato'); } catch { toast('Copia non riuscita: tieni premuto sul testo per copiarlo'); } };
function shareSheet() {
  if (sync.active) return settings();
  if (!sync.configured || (invite && invite.url !== sync.cfg.url)) return serverSheet();
  if (!sync.loggedIn) return loginSheet();
  joinSheet();
}
function invitedSheet() {
  open('Ho un invito', `<p>Incolla qui il messaggio che hai ricevuto, anche tutto intero.</p><textarea class="in" id="v-text" aria-label="Invito"></textarea><p class="err"></p><button class="btn wide" id="v-go">Continua</button>`, () => {
    $('#v-go').onclick = (e) => run(e.target, () => { const v = readInvite($('#v-text').value); if (!v) throw new Error('Qui dentro non trovo un invito: copia il messaggio completo, con il link.'); useInvite(v); });
  });
}
function useInvite(v) {
  if (sync.active && sync.cfg.list.code === v.code) { sheet.close(); return toast('Sei già in questa lista'); }
  invite = v; if (sync.cfg.url !== v.url || !sync.configured) sync.setServer(v.url, v.key);
  sync.loggedIn ? joinSheet() : loginSheet();
}
function serverSheet() {
  const h = sync.hint || {};
  open('Condividi la lista', `<p>${h.url ? 'Ho trovato il progetto Supabase che usi già per The Ledger: va bene quello.' : 'Serve il progetto Supabase di The Ledger: gli stessi due dati che trovi nelle sue impostazioni.'} Se invece ti hanno invitato, usa l'invito.</p>
    <form><label>Indirizzo del progetto<input class="in" id="s-url" value="${esc(h.url)}" placeholder="https://xxxx.supabase.co" autocapitalize="off" autocorrect="off" required></label>
    <label>Chiave pubblica (publishable o anon)<input class="in" id="s-key" value="${esc(h.key)}" autocapitalize="off" autocorrect="off" required></label><p class="err" style="margin-top:10px"></p>
    <div class="acts"><button class="btn">Continua</button><button type="button" class="link" id="s-inv">Ho un invito</button></div></form>`, (el) => {
    $('#s-inv').onclick = invitedSheet;
    $('form', el).onsubmit = (e) => { e.preventDefault(); run(e.submitter, () => { sync.setServer($('#s-url').value, $('#s-key').value); loginSheet(); }); };
  });
}
function loginSheet() {
  const ios = /iP(hone|ad)/.test(navigator.userAgent) && !navigator.standalone;
  open(invite ? 'Entra nella lista' : 'Accedi', `${invite && ios ? '<p><b>Prima aggiungi l\'app alla schermata Home</b> (Condividi, poi «Aggiungi alla schermata Home»). Aprila da lì, premi «Ho un invito» e incolla il messaggio: così resta collegata.</p>' : ''}
    <p>${invite ? 'Crea un account tuo, oppure accedi se ne hai già uno.' : 'Usa lo stesso account di The Ledger. Chi inviti avrà il suo: la tua password non serve a nessun altro.'}</p>
    <form><label>Il tuo nome<input class="in" id="l-name" value="${esc(me())}" autocomplete="given-name" maxlength="40" required></label>
    <label>Email<input class="in" id="l-mail" type="email" autocomplete="username" required></label>
    <label>Password<input class="in" id="l-pw" type="password" autocomplete="current-password" minlength="6" required></label><p class="err" style="margin-top:10px" role="alert"></p>
    <div class="acts"><button class="btn" name="in">Accedi</button><button class="btn alt" name="up">Crea account</button></div></form>`, (el) => {
    $('form', el).onsubmit = (e) => {
      e.preventDefault(); const up = e.submitter && e.submitter.name === 'up';
      run(e.submitter, async () => {
        localStorage.setItem('sp.me', $('#l-name').value.trim());
        const m = $('#l-mail').value.trim(), p = $('#l-pw').value;
        if (up) { if (!(await sync.signUp(m, p))) throw new Error('Account creato. Apri l\'email di conferma, poi torna qui e premi «Accedi».'); } else await sync.signIn(m, p);
        await joinSheet();
      });
    };
  });
}
async function joinSheet() {
  const go = async () => {
    const l = invite ? await sync.join(invite.code, me()) : (await sync.mine()) || (await sync.create(me()));
    await enter(l);
  };
  if (!me()) localStorage.setItem('sp.me', (sync.cfg.session.email || '').split('@')[0]);
  await go();
}
// Entrando in una lista i prodotti già sul telefono si uniscono, senza doppioni.
async function enter() {
  invite = null;
  if (location.hash) history.replaceState(null, '', location.pathname);
  const mine = store.recs; store.recs = {};
  try { await sync.pull(store); } catch (e) { store.recs = mine; sync.setList(null); throw e; }
  const have = new Map(store.items().map((i) => [norm(i.name), i.id])), map = {};
  const add = [];
  for (const r of Object.values(mine)) {
    if (r.deleted) continue;
    if (r.kind === 'item') { const k = have.get(norm(r.data.name)); if (k) map[r.id] = k; else if (!store.recs[r.id]) add.push(r); }
  }
  for (const r of Object.values(mine)) if (!r.deleted && r.kind !== 'item' && !store.recs[r.id]) add.push(r.kind === 'code' ? { ...r, data: { ...r.data, item: map[r.data.item] || r.data.item } } : r);
  if (add.length) store.put(add);
  store.persist(); render(); syncNow();
  const n = sync.cfg.list.members.length;
  if (n > 1) { sheet.close(); toast('Sei nella lista condivisa'); } else inviteSheet();
}
function inviteText() { return `Ti invito nella nostra lista della spesa.\n\n1. Apri il link in Safari e aggiungi la pagina alla schermata Home.\n2. Apri «The Pantry» dalla Home, premi «Ho un invito» e incolla tutto questo messaggio.\n\n${makeInvite(sync.cfg, sync.cfg.list.code)}`; }
function inviteSheet() {
  open('Invita', `<p>Manda questo messaggio. Chi ha il link può entrare nella lista, quindi mandalo solo a chi deve usarla. Serve anche per collegare un altro tuo dispositivo: lì accedi con il tuo account.</p>
    <textarea class="in" id="n-text" readonly aria-label="Messaggio di invito">${esc(inviteText())}</textarea><div class="acts">${navigator.share ? '<button class="btn" id="n-share">Invia</button>' : ''}<button class="btn ${navigator.share ? 'alt' : ''}" id="n-copy">Copia</button></div>`, () => {
    $('#n-copy').onclick = () => fillText(inviteText());
    if ($('#n-share')) $('#n-share').onclick = () => navigator.share({ text: inviteText() }).catch(() => {});
  });
}

let again = false, pushT;
async function syncNow() {
  if (!sync.active || !navigator.onLine) return renderStatus();
  if (busy) { again = true; return; }
  busy = true; const was = syncErr;
  try { const n = await sync.pull(store); await sync.push(store); syncErr = ''; if (n) { render(); if (sync.cfg.list.members.length < 2) refreshList(); } else if (was) renderStatus(); }
  catch (e) { syncErr = e.offline ? 'Database non raggiungibile: riprovo da solo' : e.message; renderStatus(); }
  busy = false; if (again) { again = false; syncNow(); }
}
store.onchange = () => { render(); clearTimeout(pushT); pushT = setTimeout(syncNow, 300); };
async function refreshList() {
  if (!sync.active) return;
  try { const l = await sync.mine(); if (!l) { toast('Non fai più parte della lista condivisa: i prodotti restano su questo telefono'); } render(); } catch {}
}

// ---------------------------------------------------------------- Impostazioni
function settings() {
  const l = sync.active && sync.cfg.list;
  open('Impostazioni', `
    <section style="border:0;margin:0"><h2>Condivisione</h2>${l ? `<ul>${l.members.map((m) => `<li style="align-items:center;min-height:50px"><span style="flex:1"><b>${esc(m.name || 'Senza nome')}</b>${m.id === l.me ? ' <span class="mute">(tu)</span>' : ''}</span>${l.owner === l.me && m.id !== l.me ? `<button class="link" data-kick="${esc(m.id)}" data-n="${esc(m.name)}">Togli</button>` : ''}</li>`).join('')}</ul>
      <div class="acts"><button class="btn" data-a="invite">Invita</button><button class="link" data-a="code">Annulla i vecchi inviti</button></div><p class="small mute" style="margin-top:12px">Account: ${esc(sync.cfg.session.email)}. <button class="link small" data-a="out">Esci da questo dispositivo</button></p>`
    : '<p>La lista è solo su questo telefono. Condividendola, ogni modifica arriva agli altri in pochi secondi.</p><div class="acts"><button class="btn" data-a="share">Condividi</button><button class="btn alt" data-a="invited">Ho un invito</button></div>'}</section>
    <section><h2>Ordine dei reparti</h2><p class="small mute">Mettili nell'ordine in cui giri il tuo supermercato.</p><ul class="ord"></ul></section>
    <section><h2>Lista</h2><div class="acts" style="margin-top:4px"><button class="btn alt" data-a="import">Incolla una lista</button><button class="btn alt" data-a="export">Copia la lista</button></div></section>
    <section><h2>Aggiornamenti</h2><p>Versione ${VERSION}</p><button class="btn alt" data-a="update">Cerca aggiornamenti</button><p class="small mute" style="margin-top:14px">I nomi letti dai codici a barre vengono da Open Food Facts: a quel sito arriva solo il numero del codice.</p></section>`, (el) => {
    const draw = () => { const o = order(); $('.ord', el).innerHTML = o.map((d, n) => `<li><span>${DEPT_NAME[d]}</span><button class="ico" data-mv="${n},-1" ${n ? '' : 'disabled'} aria-label="${DEPT_NAME[d]}: su">${ic('up')}</button><button class="ico" data-mv="${n},1" ${n < o.length - 1 ? '' : 'disabled'} aria-label="${DEPT_NAME[d]}: giù">${ic('down')}</button></li>`).join(''); };
    draw();
    el.onclick = (e) => {
      const mv = e.target.closest('[data-mv]'), k = e.target.closest('[data-kick]'), a = e.target.closest('[data-a]');
      if (mv) { const [n, s] = mv.dataset.mv.split(',').map(Number), o = order(); [o[n], o[n + s]] = [o[n + s], o[n]]; store.put([{ id: 'm:depts', kind: 'meta', data: { order: o } }]); draw(); }
      if (k) { if (k.dataset.ok) run(k, async () => { await sync.remove(k.dataset.kick); render(); settings(); }); else { k.dataset.ok = 1; k.textContent = `Togliere ${k.dataset.n}? Conferma`; } }
      if (!a) return;
      ({ invite: inviteSheet, share: shareSheet, invited: invitedSheet, import: importSheet,
        code: () => run(a, async () => { await sync.newCode(); toast('Fatto: gli inviti già mandati non valgono più'); }),
        out: () => { if (!a.dataset.ok) { a.dataset.ok = 1; a.textContent = store.dirty().length ? 'Ci sono modifiche non ancora inviate. Esci lo stesso' : 'Conferma uscita'; return; } sync.signOut(); render(); settings(); },
        export: () => { const s = store.items().sort(abc); fillText([...s.filter((i) => i.state !== 'ok').map((i) => '◦ ' + i.name + (i.qty ? ` ${showQty(i.qty)}` : '')), ...s.filter((i) => i.state === 'ok').map((i) => '✓ ' + i.name)].join('\n')); },
        update: () => checkUpdate(a) })[a.dataset.a]();
    };
  });
}
async function checkUpdate(b) {
  b.disabled = true;
  try {
    const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version;
    if (v === VERSION) toast('Hai già l\'ultima versione');
    else { toast(`Installo la versione ${v}…`); const r = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration()); if (r) await r.update().catch(() => {}); setTimeout(() => location.reload(), 900); }
  } catch { toast('Controllo non riuscito: serve la rete'); }
  b.disabled = false;
}

// ---------------------------------------------------------------- Scansione
const cam = $('#cam'); let scanner, mode = 'need', log = [], actx;
function beep() { try { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 1180; g.gain.value = .12; o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + .09); } catch {} if (navigator.vibrate) navigator.vibrate(60); }
function drawLog() {
  const el = $('.camlog ul', cam); if (!el) return;
  el.innerHTML = log.slice(0, 4).map((x, n) => `<li><span><b>${esc(x.name)}</b> <span class="mute">${x.what}</span></span><button class="link" data-undo="${n}">Annulla</button></li>`).join('');
}
function openCam() {
  log = []; try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {}
  const pick = () => cam.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  cam.innerHTML = `<div class="eye"><video playsinline muted></video><div class="camtop"><button class="ico" data-x aria-label="Chiudi">${ic('x')}</button><button class="ico" data-torch hidden aria-label="Torcia">${ic('light')}</button></div>
    <div class="mode"><button data-mode="need">È finito</button><button data-mode="cart">Nel carrello</button></div></div>
    <div class="camlog"><p class="msg small mute">Inquadra il codice a barre. Puoi scansionarne diversi di fila.</p><ul></ul><form><input class="in" id="c-code" inputmode="numeric" placeholder="Oppure scrivi il codice" aria-label="Codice a barre"><button class="btn">OK</button></form></div>`;
  pick(); cam.showModal();
  scanner = new Scanner($('video', cam), onCode);
  let lit = false;
  scanner.start().then(() => { if (scanner.hasTorch) $('[data-torch]', cam).hidden = false; }).catch((e) => { const m = $('.msg', cam); if (m) { m.textContent = e.message; m.className = 'msg err'; } });
  cam.onclick = (e) => {
    const m = e.target.closest('[data-mode]'), u = e.target.closest('[data-undo]');
    if (m) { mode = m.dataset.mode; pick(); }
    if (u) { const x = log.splice(+u.dataset.undo, 1)[0]; store.put(x.before); drawLog(); }
    if (e.target.closest('[data-torch]')) { lit = !lit; scanner.torch(lit).catch(() => {}); }
    if (e.target.closest('[data-x]')) cam.close();
  };
  $('form', cam).onsubmit = (e) => { e.preventDefault(); const c = cleanEan($('#c-code').value); if (!c) return toast('Codice non valido: controlla le cifre'); $('#c-code').value = ''; onCode(c); };
}
cam.addEventListener('close', () => { if (scanner) scanner.stop(); document.body.append($('#toast')); });
function act(item, extra = []) {
  const cur = store.get(item.id) || item;
  const same = cur.state === mode && !extra.length;
  if (same) return toast(`${cur.name}: già ${mode === 'need' ? 'in lista' : 'nel carrello'}`);
  const before = store.put([...extra, { id: cur.id, kind: 'item', data: data(withState(cur, mode)) }]);
  log.unshift({ name: cur.name, what: mode === 'need' ? 'in lista' : 'nel carrello', before }); drawLog();
}
async function onCode(ean) {
  const eye = $('.eye', cam); eye.classList.add('hit'); setTimeout(() => eye.classList.remove('hit'), 350); beep();
  const c = store.get('c:' + ean), known = c && store.get(c.item);
  if (known) return act(known);
  scanner.paused = true;
  open('Che prodotto è?', `<p class="mute">Cerco il codice ${ean}…</p>`);
  sheet.onclose = () => { scanner.paused = false; };
  const p = navigator.onLine ? await lookup(ean) : null;
  if (!sheet.open) return;
  const label = p ? [p.name, p.brand && !norm(p.name).includes(norm(p.brand)) ? p.brand : ''].filter(Boolean).join(', ') : '';
  const items = store.items(), hits = p ? similar(p.name || p.brand, items) : [];
  const link = (it) => { sheet.close(); act(it, [{ id: 'c:' + ean, kind: 'code', data: { item: it.id, label } }]); };
  open(label || 'Che prodotto è?', `<p>${label ? 'A quale voce della tua lista corrisponde?' : 'Questo codice non è nell\'archivio pubblico: scegli tu la voce.'} Te lo chiedo solo la prima volta.</p>
    <input class="in" id="k-q" placeholder="Cerca o scrivi un nome" aria-label="Cerca o scrivi un nome"><ul></ul>`, (el) => {
    sheet.onclose = () => { scanner.paused = false; };
    const draw = () => {
      const q = $('#k-q').value.trim(), list = q ? search(q, items).slice(0, 8) : hits, fresh = q || (p && p.name);
      $('ul', el).innerHTML = list.map((i) => `<li><button class="go" data-pick="${esc(i.id)}"><span class="box plus">${ic('check')}</span><span><b>${esc(i.name)}</b><em>${DEPT_NAME[i.dept] || 'Altro'}</em></span></button></li>`).join('')
        + (fresh && !byName(fresh) ? `<li><button class="go" data-new><span class="box plus">${ic('plus')}</span><span><b>Nuovo: «${esc(fresh)}»</b></span></button></li>` : '');
    };
    draw(); $('#k-q').oninput = draw;
    el.onclick = (e) => {
      const k = e.target.closest('[data-pick]');
      if (k) link(store.get(k.dataset.pick));
      if (e.target.closest('[data-new]')) { const name = ($('#k-q').value.trim() || p.name); link({ id: newId(), name, dept: guessDept(name), qty: '', note: '', hist: [] }); }
    };
  });
}

// ---------------------------------------------------------------- Comandi
document.addEventListener('click', (e) => {
  if (e.target.closest('dialog')) return;
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; $('#q').value = ''; render(); scrollTo(0, 0); }
  if (d.tick) glide(() => toggleCart(store.get(d.tick)), d.tick);
  if (d.want) { const i = store.get(d.want); if (i.state === 'ok') { const { qty } = parseEntry($('#q').value, (n) => !!byName(n)); const before = glide(() => need(i, qty), d.want); if ($('#q').value) { $('#q').value = ''; render(); } undoable(`${i.name}: in lista`, before); } else glide(() => takeOff(i), d.want); }
  if (d.qty) { qtyOpen = qtyOpen === d.qty ? '' : d.qty; render(); } else if (d.tick || d.tab || d.edit) { if (qtyOpen) { qtyOpen = ''; render(); } }
  if (d.id) { const q = store.get(d.id).qty; setQty(d.id, d.step ? stepQty(q, +d.step) : d.set ? d.set : unitQty(q, d.unit)); }
  if (d.sort) { localStorage.setItem('sp.sort.' + tab, d.sort); render(); scrollTo(0, 0); }
  if (d.edit) editSheet(d.edit);
  if (d.jump) { const t = $('#d-' + d.jump); scrollTo({ top: t.getBoundingClientRect().top + scrollY - $('header').offsetHeight - 10, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  if (d.do) ({ import: importSheet, invited: invitedSheet, share: shareSheet, invite: inviteSheet, addnew: () => $('#add').requestSubmit(),
    finish: () => { const c = store.items().filter((i) => i.state === 'cart'); undoable(`Spesa finita: ${plural(c.length, 'prodotto', 'prodotti')} in dispensa`, finish(c)); } })[d.do]();
});
$('#add').onsubmit = (e) => { e.preventDefault(); const v = $('#q').value.trim(); if (!v) return $('#q').focus(); $('#q').value = ''; v.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).forEach(addText); render(); };
$('#q').oninput = renderSugg;
$('#gear').onclick = () => { settings(); refreshList(); };
$('#scan').onclick = openCam;
$('#gear').innerHTML = ic('gear'); $('#addb').innerHTML = ic('plus'); $('#scan i').innerHTML = ic('code');

// In lista: «Togli» (anche col gesto lungo) rimanda in dispensa, «Elimina» cancella il prodotto. In dispensa solo «Elimina».
rows = swipe({
  actions: (id, mode) => { const del = { act: 'del', label: 'Elimina', cls: 'del' }; return mode === 'lista' ? [del, { act: 'off', label: 'Togli', cls: 'off' }] : [del]; },
  run: (act, id) => { const i = store.get(id); if (i) act === 'del' ? removeItem(id) : takeOff(i); },
  settled: () => { if (waiting) setTimeout(() => { if (!rows.busy()) render(); }, 220); },
});

// Chi dimentica «Spesa finita»: dopo 12 ore il carrello si chiude da solo.
function autoFinish() { const old = store.items().filter((i) => i.state === 'cart' && Date.now() - i.at > 432e5); if (old.length) finish(old); }
addEventListener('online', syncNow); addEventListener('offline', renderStatus);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { autoFinish(); syncNow(); } });
setInterval(() => { if (!document.hidden) syncNow(); }, 5000);
setInterval(() => { if (!document.hidden) refreshList(); }, 60000);

autoFinish(); render(); syncNow(); refreshList();
const fromLink = () => { const v = readInvite(location.hash); if (v) useInvite(v); };
fromLink(); addEventListener('hashchange', fromLink);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
