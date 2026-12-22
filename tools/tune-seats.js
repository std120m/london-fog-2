// Подбор стартовых мест для 3–4 игроков: node tools/tune-seats.js board n N [teams]
// Первым ходит место A. Печатает разброс побед по местам для каждой раскладки.
const E = require('../public/engine.js');
const board = process.argv[2] || 'london', n = +process.argv[3] || 3, N = +process.argv[4] || 4, mode = process.argv[5] || 'ffa';
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p)));
const H = E.HERO_IDS;
const combos = []; (function rec(st, cur) { if (cur.length === n) return combos.push(cur); for (let i = st; i < H.length; i++) rec(i + 1, cur.concat(H[i])); })(0, []);
const slotsAll = []; for (const p of perms([0, 1, 2, 3])) { const k = p.slice(0, n).join(); if (!slotsAll.some(x => x.join() === k)) slotsAll.push(p.slice(0, n)); }
const only = process.env.SLOTS ? process.env.SLOTS.split(';').map(x => x.split(',').map(Number)) : slotsAll;
const res = [];
for (const sl of only) {
  E.BOARDS[board].seatSlots[n] = sl;
  const w = {}; let tot = 0, g = 0;
  for (const c of combos) for (const pm of perms(c)) for (let k = 0; k < N; k++) {
    const seed = 777 + (g++) * 7919; const s = E.newGame({ seed, board, heroes: pm, mode, first: process.env.FIRST === 'rand' ? null : 'A' }); const R = mulberry(seed ^ 0x5bd1e995);
    if (process.env.POST) new Function('s', 'E', process.env.POST)(s, E);
    let i = 0; while (!s.winner && i < 9000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); i++; }
    if (!s.winner) continue; tot++;
    const key = mode === 'teams' ? s.team[s.winner] : s.winner; w[key] = (w[key] || 0) + 1;
  }
  const keys = mode === 'teams' ? ['A', 'B'] : s0(n);
  const r = keys.map(p => 100 * (w[p] || 0) / tot);
  res.push([Math.max(...r) - Math.min(...r), sl.join(','), r.map(x => x.toFixed(0)).join('/')]);
  console.log(sl.join(','), r.map(x => x.toFixed(0)).join('/'));
}
function s0(n) { return E.SEATS.slice(0, n); }
res.sort((a, b) => a[0] - b[0]);
console.log('лучшие:', res.slice(0, 5).map(x => x[1] + ' (' + x[2] + ')').join('  '));
