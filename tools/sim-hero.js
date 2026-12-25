// Баланс одного героя против всех, параллельно на нескольких ядрах.
//   node tools/sim-hero.js <герой> [партий на рассадку] [duel|ffa3|ffa4|teams|all] [правки JSON]
// Правки для опытов (игру не меняют): '{"hp":14,"rules":{"wardMax":2},"cards":{"stake":{"val":4}}}'
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const os = require('node:os');
const E = require('../public/engine.js');
const NAME = { holmes: 'Холмс', dracula: 'Дракула', griffin: 'Невидимка', jekyll: 'Джекил', helsing: 'Хельсинг', moriarty: 'Мориарти', dorian: 'Дориан' };
const mulberry = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const perms = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map(p => [x, ...p])));
const combos = (a, k) => (!k ? [[]] : a.length < k ? [] : [...combos(a.slice(1), k - 1).map(c => [a[0], ...c]), ...combos(a.slice(1), k)]);

if (!isMainThread) {
  const { jobs, hero, fix } = workerData;
  if (fix.hp) E.HEROES[hero].fighters[0].hp = fix.hp;
  for (const f of E.HEROES[hero].fighters) if (fix.side && fix.side[f.id]) f.hp = fix.side[f.id];
  Object.assign(E.RULES, fix.rules || {}); Object.assign(E.BOTW, fix.bot || {});
  for (const k in fix.cards || {}) Object.assign(E.CARDS[k], fix.cards[k]);
  const out = [];
  for (const j of jobs) {
    const r = { key: j.key, games: 0, wins: {}, rounds: 0, stuck: 0, first: 0, dist: 0, hp: 0 };
    for (let i = 0; i < j.n; i++) {
      const seed = ((j.seed + i) * 2654435761) >>> 0;
      const s = E.newGame({ seed, board: j.board, heroes: j.heroes, mode: j.mode }), R = mulberry(seed ^ 0x9e3779b9);
      let st = 0;
      while (!s.winner && st++ < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); }
      if (!s.winner) { r.stuck++; continue; }
      r.games++; r.rounds += s.round; if (s.winners.includes(s.first)) r.first++;
      for (const p of s.winners) { const h = s.players[p].hero; r.wins[h] = (r.wins[h] || 0) + 1; }
    }
    out.push(r);
  }
  parentPort.postMessage(out);
} else {
  const hero = process.argv[2] || 'helsing', N = +process.argv[3] || 400, want = process.argv[4] || 'duel', fix = JSON.parse(process.argv[5] || '{}');
  const foes = E.HERO_IDS.filter(h => h !== hero), jobs = [];
  let seed = 1;
  const add = (key, board, heroes, mode, n) => { for (let left = n; left > 0; left -= 50) { jobs.push({ key, board, heroes, mode, n: Math.min(50, left), seed }); seed += 50; } };
  for (const board of Object.keys(E.BOARDS)) {
    if (/duel|all/.test(want)) for (const f of foes) for (const h of [[hero, f], [f, hero]]) add(`duel|${board}|${f}`, board, h, 'duel', N);
    for (const k of [3, 4]) if (want === 'ffa' + k || want === 'all') for (const c of combos(foes, k - 1)) for (const h of perms([hero, ...c])) add(`ffa${k}|${board}|${c.join('+')}`, board, h, 'ffa', Math.ceil(N / (k === 3 ? 6 : 12)));
    if (/teams|all/.test(want)) for (const m of foes) for (const e of combos(foes.filter(f => f !== m), 2)) for (const h of [[hero, e[0], m, e[1]], [e[0], hero, e[1], m]]) add(`teams|${board}|с ${NAME[m]} против ${e.map(x => NAME[x]).join('+')}`, board, h, 'teams', Math.ceil(N / 4));
  }
  const nw = Math.max(1, Math.min(os.cpus().length - 2, 12)), parts = Array.from({ length: nw }, () => []);
  jobs.forEach((j, i) => parts[i % nw].push(j));
  Promise.all(parts.filter(p => p.length).map(p => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { jobs: p, hero, fix } }); w.on('message', ok); w.on('error', no); }))).then(rs => {
    const T = {};
    for (const r of rs.flat()) { const t = T[r.key] = T[r.key] || { games: 0, wins: {}, rounds: 0, stuck: 0 }; t.games += r.games; t.rounds += r.rounds; t.stuck += r.stuck; for (const h in r.wins) t.wins[h] = (t.wins[h] || 0) + r.wins[h]; }
    const p = (a, b) => (100 * a / b).toFixed(1).padStart(5);
    for (const mode of ['duel', 'ffa3', 'ffa4', 'teams']) {
      const ks = [...new Set(Object.keys(T).filter(k => k.startsWith(mode)).map(k => k.split('|')[2]))]; if (!ks.length) continue;
      console.log(`-- ${mode}: доля побед, ${NAME[hero]} (Лондон | Особняк) --`);
      for (const k of ks) console.log((NAME[k] || k.split('+').map(x => NAME[x] || x).join('+')).padEnd(42) + Object.keys(E.BOARDS).map(b => { const t = T[`${mode}|${b}|${k}`]; return `${p(t.wins[hero] || 0, t.games)} (${(t.rounds / t.games).toFixed(1)} р.${t.stuck ? ', ЗАВИСЛО ' + t.stuck : ''})`; }).join(' | '));
      if (mode.startsWith('ffa')) for (const b of Object.keys(E.BOARDS)) { const W = {}, G = {}; for (const k of ks) { const t = T[`${mode}|${b}|${k}`]; for (const h of [hero, ...k.split('+')]) { G[h] = (G[h] || 0) + t.games; W[h] = (W[h] || 0) + (t.wins[h] || 0); } } console.log(`   всего ${b}: ` + Object.keys(G).map(h => `${NAME[h]} ${p(W[h], G[h]).trim()}`).join(', ')); }
    }
  }).catch(e => { console.error(e); process.exit(1); });
}
