// Быстрые опыты с режимом «каждый сам за себя»: node tools/exp-ffa.js N board players 'js-изменения'
const E = require('../public/engine.js');
const N = +process.argv[2] || 20, board = process.argv[3] || 'london', n = +process.argv[4] || 3;
if (process.argv[5]) new Function('E', process.argv[5])(E);
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const H = E.HERO_IDS, win = {}, play = {}, seatW = {};
const combos = []; (function rec(st, cur) { if (cur.length === n) return combos.push(cur); for (let i = st; i < H.length; i++) rec(i + 1, cur.concat(H[i])); })(0, []);
const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p)));
let g = 0, first = 0, tot = 0; const pos = {};
for (const c of combos) for (const pm of perms(c)) for (let k = 0; k < N; k++) {
  const seed = 5000 + (g++) * 7919; const s = E.newGame({ seed, board, heroes: pm, mode: 'ffa' }); const R = mulberry(seed ^ 0x5bd1e995);
  const f0 = s.first; let i = 0; if (process.env.POST) new Function('s', 'E', process.env.POST)(s, E);
  while (!s.winner && i < 9000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); i++; }
  if (!s.winner) continue; tot++;
  for (const p of s.order) { const h = s.players[p].hero; play[h] = (play[h] || 0) + 1; }
  const wh = s.players[s.winner].hero; win[wh] = (win[wh] || 0) + 1; seatW[s.winner] = (seatW[s.winner] || 0) + 1; if (s.winner === f0) first++; const ix = (s.order.indexOf(s.winner) - s.order.indexOf(f0) + n) % n; pos[ix] = (pos[ix] || 0) + 1;
}
console.log(H.map(h => `${h} ${(100 * (win[h] || 0) / play[h]).toFixed(1)}`).join('  '), '| seats', Object.keys(seatW).sort().map(p => p + ' ' + (100 * seatW[p] / tot).toFixed(0)).join(' '), '| по очереди хода', Object.keys(pos).map(k => (100 * pos[k] / tot).toFixed(0)).join('/'));
