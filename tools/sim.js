// Симуляция баланса: боты играют все сочетания героев.
//   node tools/sim.js [партий на расстановку] [поле] [режим]
//   поле: london | manor | all (по умолчанию all);  режим: duel | ffa3 | ffa4 | teams | all
// Каждое сочетание играется при всех рассадках по местам, чтобы убрать влияние угла и места.
const E = require('../public/engine.js');
const N = +process.argv[2] || 200;
const boards = !process.argv[3] || process.argv[3] === 'all' ? Object.keys(E.BOARDS) : [process.argv[3]];
const modes = !process.argv[4] || process.argv[4] === 'all' ? ['duel', 'ffa3', 'ffa4', 'teams'] : [process.argv[4]];
const H = E.HERO_IDS;
const NAME = { holmes: 'Холмс', dracula: 'Дракула', griffin: 'Невидимка', jekyll: 'Джекил', helsing: 'Хельсинг', moriarty: 'Мориарти', dorian: 'Дориан' };
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '—');

function perms(a) { if (a.length <= 1) return [a]; const r = []; a.forEach((x, i) => { for (const p of perms(a.filter((_, j) => j !== i))) r.push([x, ...p]); }); return r; }
function combos(a, k) { if (!k) return [[]]; if (a.length < k) return []; const [x, ...rest] = a; return [...combos(rest, k - 1).map(c => [x, ...c]), ...combos(rest, k)]; }
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let seedBase = 1;
function play(board, heroes, mode) {
  const seed = (seedBase++ * 2654435761) >>> 0;
  const s = E.newGame({ seed, board, heroes, mode });
  const R = mulberry(seed ^ 0x9e3779b9);
  let steps = 0;
  while (!s.winner && steps < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); steps++; }
  return s;
}

for (const board of boards) {
  console.log(`\n========== ${E.BOARDS[board].name} ==========`);
  for (const mode of modes) {
    const stat = {}; let stuck = 0, games = 0, rounds = 0, first = 0;
    const seatWin = {}, seatGames = {};
    const add = (k, w) => { stat[k] = stat[k] || [0, 0]; stat[k][0] += w ? 1 : 0; stat[k][1]++; };
    const run = (heroes, m) => {
      for (let i = 0; i < N; i++) {
        const s = play(board, heroes, m);
        if (!s.winner) { stuck++; continue; }
        games++; rounds += s.round;
        if (s.winners.includes(s.first)) first++;
        s.order.forEach((p, j) => { seatGames[p] = (seatGames[p] || 0) + 1; if (s.winners.includes(p)) seatWin[p] = (seatWin[p] || 0) + 1; });
        return s;
      }
    };
    const runMany = (heroes, m, cb) => { for (let i = 0; i < N; i++) { const s = play(board, heroes, m); if (!s.winner) { stuck++; continue; } games++; rounds += s.round; if (s.winners.includes(s.first)) first++; s.order.forEach(p => { seatGames[p] = (seatGames[p] || 0) + 1; if (s.winners.includes(p)) seatWin[p] = (seatWin[p] || 0) + 1; }); cb(s); } };
    if (mode === 'duel') {
      console.log('\n-- Дуэли (доля побед первого в паре, обе рассадки) --');
      for (const [a, b] of combos(H, 2)) {
        const k = a + ' vs ' + b;
        for (const seat of [[a, b], [b, a]]) runMany(seat, 'duel', s => { add(k, s.players[s.winner].hero === a); add(k + ' @' + seat[0], s.players[s.winner].hero === a); });
        const [w, t] = stat[k], [w1, t1] = stat[k + ' @' + a], [w2, t2] = stat[k + ' @' + b];
        const v = 100 * w / t, flag = v < 45 || v > 55 ? '  <-- вне 45–55' : '';
        console.log(`${NAME[a].padEnd(10)} против ${NAME[b].padEnd(10)} ${pct(w, t).padStart(6)}   (${NAME[a]} на месте A: ${pct(w1, t1)}, на месте B: ${pct(w2, t2)})${flag}`);
      }
    } else if (mode === 'ffa3' || mode === 'ffa4') {
      const k = mode === 'ffa3' ? 3 : 4;
      console.log(`\n-- Каждый сам за себя, ${k} игрока (цель ${k === 3 ? '28–38' : '20–30'}%) --`);
      for (const c of combos(H, k)) for (const seat of perms(c)) runMany(seat, 'ffa', s => { for (const p of s.order) add(s.players[p].hero, s.winner === p); });
      for (const h of H) if (stat[h]) console.log(`${NAME[h].padEnd(10)} ${pct(...stat[h])}`);
    } else if (mode === 'teams') {
      console.log('\n-- 2 на 2 (доля побед первой команды) --');
      for (const t1 of combos(H, 2).filter(c => c.includes(H[0]))) {
        const t2 = H.filter(h => !t1.includes(h)), key = `${NAME[t1[0]]}+${NAME[t1[1]]} против ${NAME[t2[0]]}+${NAME[t2[1]]}`;
        for (const [x, y] of [t1, [t1[1], t1[0]]]) for (const [u, v] of [t2, [t2[1], t2[0]]]) for (const seat of [[x, u, y, v], [u, x, v, y]])
          runMany(seat, 'teams', s => add(key, t1.includes(s.players[s.winner].hero)));
        const [w, t] = stat[key], vv = 100 * w / t;
        console.log(`${key.padEnd(44)} ${pct(w, t)}${vv < 45 || vv > 55 ? '  <-- вне 45–55' : ''}`);
      }
    }
    console.log(`партий ${games}, зависло ${stuck}, в среднем ${(rounds / games).toFixed(1)} раунда, первый ход побеждает ${pct(first, games)}`);
    console.log('места: ' + Object.keys(seatGames).sort().map(p => `${p} ${pct(seatWin[p] || 0, seatGames[p])}`).join(', '));
  }
}
