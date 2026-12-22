// Подбор стартов дуэли на поле по всем 6 парам героев: node tools/tune-duel-slots.js board N
const E = require('../public/engine.js');
const board = process.argv[2] || 'manor', N = +process.argv[3] || 60;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const B = E.BOARDS[board], H = E.HERO_IDS;
if (process.env.FOG) B.fogStart = process.env.FOG.split(',');
const pairs = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) pairs.push([H[i], H[j]]);
const uniq = []; B.starts.forEach((s, i) => { if (!uniq.some(j => B.starts[j][0] === s[0])) uniq.push(i); });
const only = process.env.SLOTS ? process.env.SLOTS.split(';').map(x => x.split(',').map(Number)) : null;
const res = [];
for (const a of uniq) for (const b of uniq) {
  if (a === b) continue;
  if (only && !only.some(x => x[0] === a && x[1] === b)) continue;
  B.seatSlots[2] = [a, b];
  const out = []; let err = 0, worst = 0;
  for (const [x, y] of pairs) {
    let w = 0, t = 0;
    for (const seat of [[x, y], [y, x]]) for (let g = 0; g < N; g++) {
      const seed = 4000 + g * 7919; const s = E.newGame({ seed, board, heroes: seat }); const R = mulberry(seed ^ 0x5bd1e995);
      let k = 0; while (!s.winner && k < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); k++; }
      if (s.winner) { t++; if (s.players[s.winner].hero === x) w++; }
    }
    const r = w / t; err += (r - .5) ** 2; worst = Math.max(worst, Math.abs(r - .5)); out.push(`${x.slice(0, 3)}-${y.slice(0, 3)} ${(100 * r).toFixed(0)}`);
  }
  res.push([worst, `${a},${b}`, out.join(' ')]);
  console.log(`${a},${b}  худшая ${(50 + 100 * worst).toFixed(0)}  ${out.join(' ')}`);
}
res.sort((p, q) => p[0] - q[0]);
console.log('лучшие:\n' + res.slice(0, 6).map(r => r[1] + '  ' + r[2]).join('\n'));
