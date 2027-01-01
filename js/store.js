// store.js — Archivio sul telefono: l'app funziona anche senza rete e senza account.
const KEY = 'sp.data';
export class Store {
  constructor() {
    try { this.recs = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { this.recs = {}; }
    this.onchange = () => {};
  }
  persist() { try { localStorage.setItem(KEY, JSON.stringify(this.recs)); return true; } catch { return false; } }
  all(kind) { return Object.values(this.recs).filter((r) => r.kind === kind && !r.deleted); }
  items() { return this.all('item').map((r) => ({ id: r.id, ...r.data })); }
  get(id) { const r = this.recs[id]; return r && !r.deleted ? { id, ...r.data } : null; }
  // Scrive una o più voci in un colpo solo e restituisce com'erano, per «Annulla».
  put(list) {
    const before = [];
    for (const { id, kind, data, deleted } of list) {
      const old = this.recs[id];
      before.push(old ? { id, kind: old.kind, data: old.data, deleted: old.deleted } : { id, kind, data: data || {}, deleted: true });
      this.recs[id] = { id, kind, data: data || (old && old.data) || {}, deleted: !!deleted, updated: Math.max(Date.now(), old ? old.updated + 1 : 0), dirty: 1 };
    }
    this.persist(); this.onchange();
    return before;
  }
  dirty() { return Object.values(this.recs).filter((r) => r.dirty); }
  // Novità dal database: vince la più recente.
  merge(rows) {
    let n = 0;
    for (const r of rows) {
      const cur = this.recs[r.id], u = Number(r.updated);
      if (cur && cur.updated >= u) continue;
      this.recs[r.id] = { id: r.id, kind: r.kind, data: r.data, deleted: r.deleted, updated: u, dirty: 0 };
      n++;
    }
    if (n) this.persist();
    return n;
  }
  markSynced(rows) {
    for (const r of rows) { const c = this.recs[r.id]; if (c && c.updated === r.updated) c.dirty = 0; }
    this.persist();
  }
}
