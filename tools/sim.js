// Симуляция баланса: бот против бота. node sim/sim.js [партий]
const E = require('../public/engine.js');
const N = +process.argv[2] || 4000;
let win = { holmes: 0, dracula: 0 }, firstWins = 0, rounds = 0, stuck = 0;
const byFirst = { holmes: [0, 0], dracula: [0, 0] };
for (let g = 0; g < N; g++) {
  const s = E.newGame({ seed: 1000 + g * 7919, A: 'holmes', B: 'dracula' });
  let steps = 0;
  while (!s.winner && steps < 3000) {
    const p = E.actor(s);
    const a = E.bot(s, p);
    E.apply(s, p, a);
    steps++;
  }
  if (!s.winner) { stuck++; continue; }
  const w = s.players[s.winner].hero;
  win[w]++;
  rounds += s.round;
  const fh = s.players[s.first].hero;
  byFirst[fh][0]++; if (w === fh) { byFirst[fh][1]++; firstWins++; }
}
const done = N - stuck;
console.log(`Партий: ${done} (зависло ${stuck})`);
console.log(`Холмс: ${(100 * win.holmes / done).toFixed(1)}%  Дракула: ${(100 * win.dracula / done).toFixed(1)}%`);
console.log(`Первый ход выигрывает: ${(100 * firstWins / done).toFixed(1)}%`);
for (const h of ['holmes', 'dracula']) console.log(`  ${h} ходит первым: побед ${(100 * byFirst[h][1] / byFirst[h][0]).toFixed(1)}%`);
console.log(`Средняя длина: ${(rounds / done).toFixed(1)} раундов`);
