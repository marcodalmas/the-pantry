// swipe.js — Trascina una riga da destra a sinistra (dito, mouse o due dita sul trackpad) per scoprire le azioni.
// Trascinamento lungo: esegue subito l'azione principale, cioè l'ultima.
export function swipe({ actions, run, settled }) {
  let cur = null, open = null, block = false, wheelT = 0, mute = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const move = (s, x, anim) => { s.x = x; s.front.style.transition = anim && !calm.matches ? 'transform .18s ease-out' : 'none'; s.front.style.transform = x ? `translateX(${x}px)` : ''; };
  const close = (s) => { if (!s) return; if (open === s) open = null; move(s, 0, true); setTimeout(() => { if (open !== s && cur !== s) s.sw.remove(); }, 200); settled(); };
  function begin(front) {
    if (open && open.front === front) { open.from = open.x; return open; }
    const li = front.parentNode, acts = actions(front.dataset.row, front.dataset.mode);
    li.querySelectorAll('.sw').forEach((x) => x.remove());
    const sw = document.createElement('div'); sw.className = 'sw';
    for (const a of acts) { const b = document.createElement('button'); b.textContent = a.label; b.className = a.cls; b.dataset.act = a.act; sw.append(b); }
    li.prepend(sw);
    return { front, li, sw, id: front.dataset.row, acts, from: 0, x: 0, w: acts.length * 92 };
  }
  function drag(s, dx) {
    let x = Math.min(0, s.from + dx);
    move(s, Math.max(x, -s.li.offsetWidth), false);
    s.sw.classList.toggle('full', -s.x > s.li.offsetWidth * .62);
  }
  function end(s) {
    const full = -s.x > s.li.offsetWidth * .62, go = -s.x > (s.from ? s.w * .7 : s.w * .4);
    cur = null;
    if (full) { open = null; move(s, -s.li.offsetWidth, true); setTimeout(() => run(s.acts[s.acts.length - 1].act, s.id), calm.matches ? 0 : 160); }
    else if (go) { open = s; move(s, -s.w, true); } else { close(s); return; }
    settled();
  }
  let p = null;
  document.addEventListener('pointerdown', (e) => {
    block = false;
    if (open && !open.li.contains(e.target)) { close(open); block = true; } // un tocco altrove chiude e basta
    const front = e.target.closest('.front');
    p = front && e.isPrimary && e.button === 0 ? { front, x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  });
  document.addEventListener('pointermove', (e) => {
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!cur) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { p = null; return; }
      if (Math.abs(dx) < 10 || (dx > 0 && !(open && open.front === p.front))) return;
      cur = begin(p.front); if (open && open.front !== p.front) close(open);
      block = true; try { p.front.setPointerCapture(p.id); } catch {}
    }
    drag(cur, dx);
  });
  const up = (e) => { if (p && e.pointerId === p.id) { p = null; if (cur) { if (e.type === 'pointercancel') { const s = cur; cur = null; close(s); } else end(cur); } setTimeout(() => { block = false; }, 60); } };
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && open) { e.stopPropagation(); const s = open; open = null; run(b.dataset.act, s.id); return; }
    if (block) { block = false; e.preventDefault(); e.stopPropagation(); return; }
    if (open && e.target.closest('.front') === open.front) { e.preventDefault(); e.stopPropagation(); close(open); }
  }, true);
  // Trackpad del Mac: niente trascinamento lungo, solo apertura (l'inerzia lo farebbe scattare per sbaglio).
  document.addEventListener('wheel', (e) => {
    const front = e.target.closest && e.target.closest('.front');
    if (!front || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const now = Date.now(); if (now < mute) { mute = now + 150; return; }
    if (!cur) { if (e.deltaX < 0 && !(open && open.front === front)) return; if (open && open.front !== front) close(open); cur = begin(front); cur.dx = 0; }
    cur.dx -= e.deltaX; drag(cur, Math.max(cur.dx, -cur.w - cur.from));
    clearTimeout(wheelT);
    const s = cur, done = () => { if (cur === s) { end(s); mute = Date.now() + 150; } };
    if (s.x <= -s.w || (s.from && s.x === 0)) done(); else wheelT = setTimeout(done, 110);
  }, { passive: false });
  addEventListener('scroll', () => { if (open && !cur) close(open); }, { passive: true });
  return { busy: () => !!cur || !!open };
}
