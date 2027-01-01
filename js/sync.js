// sync.js — Condivisione tramite Supabase (API REST standard, nessuna libreria).
const LS = 'sp.sync', T = 'spesa_records';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };

// Accetta l'indirizzo in qualsiasi forma, anche quello della dashboard.
export function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { throw new Error('Indirizzo non valido: deve essere tipo https://xxxx.supabase.co'); }
  const d = u.pathname.match(/\/project\/([a-z0-9]{10,})/i);
  if (/(^|\.)supabase\.com$/i.test(u.hostname)) { if (d) return `https://${d[1].toLowerCase()}.supabase.co`; throw new Error('Serve l\'indirizzo del progetto, tipo https://xxxx.supabase.co'); }
  return u.origin;
}

// L'invito contiene indirizzo del progetto, chiave pubblica e codice della lista. Mai password.
const b64 = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function makeInvite(cfg, code) {
  return `${location.origin}${location.pathname}#i=${b64(JSON.stringify({ u: cfg.url, k: cfg.key, c: code }))}`;
}
export function readInvite(text) {
  const m = String(text || '').match(/#i=([\w-]{20,})/);
  if (!m) return null;
  try {
    const j = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
    const url = normalizeUrl(j.u), local = /^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname);
    if (!local && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return null;
    return j.k && j.c ? { url, key: String(j.k), code: String(j.c) } : null;
  } catch { return null; }
}

const IT = [
  [/invalid login credentials/i, 'Email o password non corretti.'],
  [/already registered/i, 'Esiste già un account con questa email: premi «Accedi».'],
  [/password should be/i, 'La password è troppo corta: almeno 6 caratteri.'],
  [/not confirmed/i, 'Prima conferma l\'email: trovi il messaggio nella posta.'],
  [/validate email|invalid.*email/i, 'Indirizzo email non valido.'],
  [/rate limit|too many/i, 'Troppi tentativi ravvicinati: riprova tra qualche minuto.'],
  [/signups? not allowed/i, 'Nel progetto Supabase le nuove iscrizioni sono disattivate: riattivale in Authentication.'],
  [/failed to fetch|load failed|network/i, 'Connessione assente.'],
  [/could not find the (table|function)|does not exist/i, 'Tabelle della spesa non trovate: esegui supabase.sql nel progetto.'],
];
const it = (m) => { for (const [re, t] of IT) if (re.test(m)) return new Error(t); return new Error(m); };

export class Sync {
  constructor() {
    this.cfg = read(LS);
    // Stesso sito di The Ledger: propone indirizzo e chiave del suo progetto, mai la sua sessione.
    if (!this.cfg.url) { const b = read('bp.sync'); if (b.url && b.key) this.hint = { url: b.url, key: b.key }; }
  }
  get configured() { return !!(this.cfg.url && this.cfg.key); }
  get loggedIn() { return !!this.cfg.session; }
  get active() { return this.loggedIn && !!this.cfg.list; }
  save() { localStorage.setItem(LS, JSON.stringify(this.cfg)); }
  setServer(url, key) {
    const u = normalizeUrl(url), k = String(key).trim();
    if (!k) throw new Error('Manca la chiave pubblica del progetto.');
    if (/^sb_secret_/.test(k)) throw new Error('Questa è la chiave segreta: serve quella «publishable».');
    if (this.cfg.url !== u) this.cfg = {};
    Object.assign(this.cfg, { url: u, key: k }); this.save();
  }
  async _fetch(path, opts) {
    let r; try { r = await fetch(this.cfg.url + path, opts); } catch (e) { throw Object.assign(it('failed to fetch'), { offline: true }); }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
    if (!r.ok) throw Object.assign(it((j && (j.error_description || j.msg || j.message)) || `Errore ${r.status}`), { status: r.status });
    return j;
  }
  _auth(path, body) {
    return this._fetch('/auth/v1/' + path, { method: 'POST', headers: { apikey: this.cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
  _session(j) {
    if (!j || !j.access_token) return false;
    this.cfg.session = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000, uid: j.user && j.user.id, email: j.user && j.user.email };
    this.save(); return true;
  }
  async signUp(email, password) { return this._session(await this._auth('signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { email, password })); }
  async signIn(email, password) { this._session(await this._auth('token?grant_type=password', { email, password })); }
  signOut() { const { url, key } = this.cfg; this.cfg = { url, key }; this.save(); }
  async _token() {
    const s = this.cfg.session;
    if (!s) throw new Error('Accesso non effettuato');
    if (Date.now() > s.exp) {
      // Un solo rinnovo alla volta: il gettone di rinnovo vale una volta sola.
      this._ref = this._ref || this._auth('token?grant_type=refresh_token', { refresh_token: s.refresh }).then((j) => this._session(j)).finally(() => { this._ref = null; });
      try { await this._ref; } catch (e) { if (e.status === 400 || e.status === 401) { delete this.cfg.session; this.save(); throw new Error('Accesso scaduto: rientra da Impostazioni.'); } throw e; }
    }
    return this.cfg.session.access;
  }
  async _rest(path, opts = {}) {
    const token = await this._token();
    return this._fetch('/rest/v1/' + path, { ...opts, headers: { apikey: this.cfg.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  }
  rpc(fn, args) { return this._rest('rpc/' + fn, { method: 'POST', body: JSON.stringify(args || {}) }); }
  setList(l) {
    if (!l) { delete this.cfg.list; delete this.cfg.cursor; } else {
      if (!this.cfg.list || this.cfg.list.id !== l.id) delete this.cfg.cursor;
      this.cfg.list = l;
    }
    this.save(); return l;
  }
  async mine() { return this.setList(await this.rpc('spesa_mine')); }
  async create(me) { return this.setList(await this.rpc('spesa_create', { p_me: me })); }
  async join(code, me) { return this.setList(await this.rpc('spesa_join', { p_code: code, p_me: me })); }
  async newCode() { return this.setList(await this.rpc('spesa_new_code', { p_list: this.cfg.list.id })); }
  async remove(uid) { await this.rpc('spesa_remove', { p_list: this.cfg.list.id, p_user: uid }); return this.mine(); }

  async pull(store) {
    let n = 0, cur = this.cfg.cursor || '1970-01-01T00:00:00Z';
    const list = this.cfg.list.id;
    // Si rilegge qualche secondo indietro: una scrittura lenta può comparire dopo una più recente.
    let from = new Date(Math.max(0, Date.parse(cur) - 10000)).toISOString();
    for (;;) {
      const rows = await this._rest(`${T}?select=id,kind,data,updated,deleted,server_ts&list_id=eq.${list}&server_ts=gt.${encodeURIComponent(from)}&order=server_ts.asc&limit=500`);
      if (!rows.length) break;
      n += store.merge(rows);
      from = cur = rows[rows.length - 1].server_ts;
      if (rows.length < 500) break;
    }
    if (this.cfg.cursor !== cur) { this.cfg.cursor = cur; this.save(); }
    return n;
  }
  async push(store) {
    const list = this.cfg.list.id, d = store.dirty().map((r) => ({ ...r }));
    for (let i = 0; i < d.length; i += 200) {
      const b = d.slice(i, i + 200);
      await this._rest(`${T}?on_conflict=list_id,id`, {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(b.map((r) => ({ list_id: list, id: r.id, kind: r.kind, data: r.data, updated: r.updated, deleted: r.deleted }))),
      });
      store.markSynced(b);
    }
    return d.length;
  }
}
