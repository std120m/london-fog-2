// Эталон регрессии: детерминированные партии Холмс–Дракула на Лондоне и по 2 партии на каждое сочетание героев, поле и режим. Ловит любое случайное изменение правил или бота.
// node tools/baseline.js          — сравнить с tools/baseline.json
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
  // после каждого действия сверяем само состояние игры (не текст журнала): кто ходит, фаза, энергия,
  // здоровье и клетки бойцов, руки, колоды, сброс, улики, туман
  const snap = () => JSON.stringify([s.turn, s.phase, s.energy, s.round, s.fog,
    Object.values(s.fighters).map(f => [f.id, f.hp, f.node, f.alive]),
    Object.entries(s.players).map(([k, P]) => [k, P.hand.map(c => c.k), P.deck.length, P.discard.length, P.clues])]);
  while (!s.winner && steps < 3000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); steps++; h.update(snap()); }
  wins[s.winner]++; rounds += s.round;
  h.update(s.winner + '|' + s.round + '|' + steps + '\n');
}
const out = { games: N, holmes: wins.A, dracula: wins.B, avgRounds: +(rounds / N).toFixed(3), hash: h.digest('hex') };
// вторая часть: все герои, поля и режимы (по 2 партии на сочетание) — ловит изменения у новых героев и на новых полях
{
  const H = E.HERO_IDS, comb = (a, k) => (!k ? [[]] : a.length < k ? [] : [...comb(a.slice(1), k - 1).map(c => [a[0], ...c]), ...comb(a.slice(1), k)]);
  const x = crypto.createHash('sha256'); let n = 0;
  for (const board of Object.keys(E.BOARDS)) for (const [mode, k] of [['duel', 2], ['ffa', 3], ['ffa', 4], ['teams', 4]]) for (const c of comb(H, k)) for (let g = 0; g < 2; g++) {
    const heroes = g ? c.slice().reverse() : c, seed = 500 + n * 7919, s = E.newGame({ seed, board, heroes, mode }), R = mulberry(seed ^ 77);
    let st = 0;
    while (!s.winner && st++ < 8000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); }
    n++;
    x.update(JSON.stringify([board, mode, heroes, s.winners, s.round, st, Object.values(s.fighters).map(f => [f.id, f.hp, f.node])]) + '\n');
  }
  out.allGames = n; out.allHash = x.digest('hex');
}
const file = path.join(__dirname, 'baseline.json');
if (process.argv.includes('--write')) { fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); console.log('Эталон записан', out); }
else {
  const ref = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ok = ref.hash === out.hash && ref.allHash === out.allHash;
  if (ref.hash !== out.hash) console.log('изменилась пара Холмс–Дракула на Лондоне');
  if (ref.allHash !== out.allHash) console.log('изменились партии всех героев (все поля и режимы)');
  console.log(ok ? 'СОВПАДАЕТ с эталоном' : 'НЕ СОВПАДАЕТ с эталоном', out);
  if (!ok) { console.log('эталон:', ref); process.exit(1); }
}
