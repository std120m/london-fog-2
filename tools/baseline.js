// Эталон регрессии: детерминированные партии Холмс–Дракула на Лондоне (как в 1.0).
// node tools/baseline.js          — сравнить с tools/baseline-1.0.json
// node tools/baseline.js --write  — записать эталон заново
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const E = require('../public/engine.js');
const N = 600;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h = crypto.createHash('sha256');
let wins = { A: 0, B: 0 }, rounds = 0;
for (let g = 0; g < N; g++) {
  const s = E.newGame({ seed: 1000 + g * 7919, A: 'holmes', B: 'dracula' });
  const R = mulberry(77 + g);
  let steps = 0;
  while (!s.winner && steps < 3000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); steps++; }
  wins[s.winner]++; rounds += s.round;
  h.update(s.winner + '|' + s.round + '|' + steps + '|' + s.log.join('\n') + '\n');
}
const out = { games: N, holmes: wins.A, dracula: wins.B, avgRounds: +(rounds / N).toFixed(3), hash: h.digest('hex') };
const file = path.join(__dirname, 'baseline-1.0.json');
if (process.argv.includes('--write')) { fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); console.log('Эталон записан', out); }
else {
  const ref = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ok = ref.hash === out.hash;
  console.log(ok ? 'СОВПАДАЕТ с 1.0' : 'НЕ СОВПАДАЕТ с 1.0', out);
  if (!ok) { console.log('эталон:', ref); process.exit(1); }
}
