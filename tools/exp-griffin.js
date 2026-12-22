// Сетка гипотез про Гриффина: node tools/exp-griffin.js N fogReveal(1|0)
const E = require('../public/engine.js');
const N = +process.argv[2] || 150, fog = { '1': true, '0': false, o: 'outdoor' }[process.argv[3]];
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const G = E.HEROES.griffin.fighters[0];
for (const atk of (process.env.ATK ? [process.env.ATK === '1'] : [false, true])) for (const hp of (process.env.HP ? process.env.HP.split(',').map(Number) : [12, 14, 16, 18])) {
  E.RULES.fogReveal = fog; E.RULES.atkReveal = atk; G.hp = hp;
  const out = [];
  for (const board of ['london', 'manor']) for (const foe of ['holmes', 'dracula', 'jekyll']) {
    let w = 0, t = 0;
    for (const seat of [['griffin', foe], [foe, 'griffin']]) for (let g = 0; g < N; g++) {
      const seed = 70000 + g * 7919; const s = E.newGame({ seed, board, heroes: seat }); const R = mulberry(seed ^ 0x5bd1e995);
      let k = 0; while (!s.winner && k < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); k++; }
      if (s.winner) { t++; if (s.players[s.winner].hero === 'griffin') w++; }
    }
    out.push(`${board[0]}:${foe.slice(0, 3)} ${(100 * w / t).toFixed(0)}`);
  }
  console.log(`туман выдаёт=${fog === 'outdoor' ? 'на улице' : fog ? 'да' : 'нет'} атака выдаёт=${atk ? 'да' : 'нет'} hp=${hp} | Гриффин побеждает: ${out.join(' ')}`);
}
