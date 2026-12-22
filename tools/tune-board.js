// Подбор стартовых углов и начальной зоны тумана для поля на двоих: Холмс против Дракулы.
// node tools/tune-board.js manor [партий]
const E = require('../public/engine.js');
const id = process.argv[2] || 'manor', N = +process.argv[3] || 400;
const B = E.BOARDS[id];
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function rate(heroes, n) {
  let w = 0;
  for (let g = 0; g < n; g++) { const s = E.newGame({ seed: g * 7919 + 13, board: id, heroes }); const R = mulberry(g + 5); let k = 0; while (!s.winner && k < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); k++; } if (s.winner && s.players[s.winner].hero === heroes[0]) w++; }
  return w / n;
}
const orig = { slots: B.seatSlots[2].slice(), fog: B.fogStart.slice() };
const res = [];
for (let a = 0; a < B.starts.length; a++) for (let b = a + 1; b < B.starts.length; b++) for (const z of Object.keys(B.zones)) {
  B.seatSlots[2] = [a, b]; B.fogStart = [z];
  const hA = rate(['holmes', 'dracula'], N), hB = 1 - rate(['dracula', 'holmes'], N);
  res.push({ a, b, z, hA: +(100 * hA).toFixed(1), hB: +(100 * hB).toFixed(1), avg: +(50 * (hA + hB)).toFixed(1) });
}
B.seatSlots[2] = orig.slots; B.fogStart = orig.fog;
res.sort((x, y) => (Math.abs(x.avg - 50) + Math.abs(x.hA - x.hB) / 2) - (Math.abs(y.avg - 50) + Math.abs(y.hA - y.hB) / 2));
console.table(res.slice(0, 15));
