// colors.js — Un colore per reparto: [di giorno, di notte].
const LOOK = {
  ortofrutta: ['#2f7d1f', '#8fd46a'], pane: ['#a8621f', '#e3a566'], banco: ['#a87000', '#f5c44a'], carne: ['#cf4455', '#ff8f98'],
  frigo: ['#2479b3', '#74bdec'], pasta: ['#c2570c', '#ff9d52'], cereali: ['#8d5f14', '#dcb269'], legumi: ['#5c7a12', '#b9d45c'], conserve: ['#cc2f20', '#ff8270'], condimenti: ['#6f6a0c', '#cfc64a'],
  dolci: ['#b2457f', '#f09cc8'], colazione: ['#a8452a', '#ff9a74'], bevande: ['#0e7d79', '#56d0c8'], surgelati: ['#2f6fc0', '#83bcff'],
  casa: ['#24785a', '#66cfa6'], persona: ['#7c50b5', '#c5a0f0'], altro: ['#6b6657', '#c4bda8'],
};
export const tint = (d) => { const [c, n] = LOOK[d] || LOOK.altro; return `--day:${c};--night:${n}`; };
