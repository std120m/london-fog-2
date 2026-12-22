// Опыт с дуэлями: node tools/exp-duel.js N 'пары через запятую (hol-jek,…)' 'js-изменения'
const E = require('../public/engine.js');
const N = +process.argv[2] || 200;
const FULL = { hol: 'holmes', dra: 'dracula', gri: 'griffin', jek: 'jekyll' };
const pairs = (process.argv[3] || 'hol-jek,dra-jek,gri-jek').split(',').map(x => x.split('-').map(k => FULL[k]));
if (process.argv[4]) new Function('E', process.argv[4])(E);
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const out = [];
for (const board of ['london', 'manor']) for (const [a, b] of pairs) {
  let w = 0, t = 0;
  for (const seat of [[a, b], [b, a]]) for (let g = 0; g < N; g++) {
    const seed = 90000 + g * 7919; const s = E.newGame({ seed, board, heroes: seat }); const R = mulberry(seed ^ 0x5bd1e995);
    let k = 0; while (!s.winner && k < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); k++; }
    if (s.winner) { t++; if (s.players[s.winner].hero === a) w++; }
  }
  out.push(`${board[0]}:${a.slice(0, 3)}-${b.slice(0, 3)} ${(100 * w / t).toFixed(1)}`);
}
console.log(out.join('  '));
