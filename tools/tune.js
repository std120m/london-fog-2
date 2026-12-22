// node sim/tune.js '{"hp":{"dracula":14},"val":{"fangs":3}}'
const E = require('../public/engine.js');
const o = JSON.parse(process.argv[2] || '{}');
for (const [id, v] of Object.entries(o.hp || {})) for (const h of Object.values(E.HEROES)) for (const f of h.fighters) if (f.id === id) f.hp = v;
for (const [k, v] of Object.entries(o.val || {})) E.CARDS[k].val = v;
for (const [k, v] of Object.entries(o.n || {})) E.CARDS[k].n = v;
for (const [id, k] of Object.entries(o.start || {})) for (const h of Object.values(E.HEROES)) for (const f of h.fighters) if (f.id === id) f.start = E.BOARD.nodes.findIndex(n => n.key === k);
const N = o.N || 3000; let h = 0, d = 0, r = 0, fw = 0;
for (let g = 0; g < N; g++) { const s = E.newGame({ seed: 77 + g * 7919, A: 'holmes', B: 'dracula' });
  if (o.fog) s.fog = o.fog.slice();
  let st = 0; while (!s.winner && st++ < 3000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p)); }
  if (s.players[s.winner].hero === 'holmes') h++; else d++; r += s.round; if (s.winner === s.first) fw++; }
console.log(JSON.stringify(o), `Холмс ${(100*h/N).toFixed(1)}%  первый ${(100*fw/N).toFixed(1)}%  раундов ${(r/N).toFixed(1)}`);
