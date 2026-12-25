// Баланс всех героев во всех режимах и сочетаниях, параллельно на нескольких ядрах.
//   node tools/sim-all.js [партий на сочетание и поле] [duel,ffa3,ffa4,teams|all] [правки JSON] [номер серии]
// Правки для опытов (игру не меняют): '{"hp":{"helsing":14},"cards":{"stake":{"val":4}},"rules":{},"bot":{}}'
// Номер серии меняет набор партий: подбирать на одной серии, проверять на другой.
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const os = require('node:os');
const E = require('../public/engine.js');
const NAME = { holmes: 'Холмс', dracula: 'Дракула', griffin: 'Невидимка', jekyll: 'Джекил', helsing: 'Хельсинг', moriarty: 'Мориарти', dorian: 'Дориан' };
const mulberry = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const perms = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map(p => [x, ...p])));
const combos = (a, k) => (!k ? [[]] : a.length < k ? [] : [...combos(a.slice(1), k - 1).map(c => [a[0], ...c]), ...combos(a.slice(1), k)]);
function patch(fix) {
  for (const h in fix.hp || {}) for (const H of Object.values(E.HEROES)) for (const f of H.fighters) if (f.id === h) f.hp = fix.hp[h];
  Object.assign(E.RULES, fix.rules || {}); Object.assign(E.BOTW, fix.bot || {});
  for (const k in fix.cards || {}) Object.assign(E.CARDS[k], fix.cards[k]);
  for (const b in fix.seats || {}) Object.assign(E.BOARDS[b].seatSlots, fix.seats[b]); // {"seats":{"manor":{"3":[7,6,4]}}}
  for (const b in fix.teamSlots || {}) E.BOARDS[b].teamSlots = fix.teamSlots[b];
}

if (!isMainThread) {
  patch(workerData.fix);
  parentPort.on('message', j => {
    if (!j) return parentPort.close();
    const r = { key: j.key, games: 0, wins: {}, rounds: 0, stuck: 0, first: 0 };
    for (let i = 0; i < j.n; i++) {
      const g = j.from + i, seed = ((j.seed + g) * 2654435761) >>> 0, heroes = j.seats[g % j.seats.length];
      const s = E.newGame({ seed, board: j.board, heroes, mode: j.mode }), R = mulberry(seed ^ 0x9e3779b9);
      let st = 0;
      while (!s.winner && st++ < 8000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); }
      if (!s.winner) { r.stuck++; continue; }
      r.games++; r.rounds += s.round; if (s.winners.includes(s.first)) r.first++;
      for (const p of s.winners) { const h = s.players[p].hero; r.wins[h] = (r.wins[h] || 0) + 1; }
    }
    parentPort.postMessage(r);
  });
} else {
  const N = +process.argv[2] || 200, want = process.argv[3] || 'all', fix = JSON.parse(process.argv[4] || '{}'), series = +process.argv[5] || 0;
  const H = E.HERO_IDS, on = m => want === 'all' || want.split(',').includes(m), jobs = [], boards = process.env.BOARD ? [process.env.BOARD] : Object.keys(E.BOARDS);
  let seed = 1 + series * 50000017;
  const add = (key, board, seats, mode) => { for (let from = 0; from < N; from += 40) jobs.push({ key, board, seats, mode, n: Math.min(40, N - from), from, seed }); seed += N; };
  for (const b of boards) {
    if (on('duel')) for (const c of combos(H, 2)) add(`duel|${b}|${c.join('+')}`, b, perms(c), 'duel');
    for (const k of [3, 4]) if (on('ffa' + k)) for (const c of combos(H, k)) add(`ffa${k}|${b}|${c.join('+')}`, b, perms(c), 'ffa');
    if (on('teams')) for (const c of combos(H, 4)) for (const i of [1, 2, 3]) {
      const x = [c[0], c[i]], y = c.filter(h => !x.includes(h)), seats = [];
      for (const p of perms(x)) for (const q of perms(y)) seats.push([p[0], q[0], p[1], q[1]], [q[0], p[0], q[1], p[1]]);
      add(`teams|${b}|${x.join('+')}/${y.join('+')}`, b, seats, 'teams');
    }
  }
  if (process.env.ONLY) for (let i = jobs.length; i--;) if (!jobs[i].key.includes(process.env.ONLY)) jobs.splice(i, 1); // только сочетания с этим героем
  const nw = Math.max(1, Math.min(os.cpus().length - 2, 12)), T = {}, t0 = Date.now();
  let next = 0;
  Promise.all(Array.from({ length: nw }, () => new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: { fix } }), give = () => w.postMessage(jobs[next++] || null);
    w.on('message', r => { const t = T[r.key] = T[r.key] || { games: 0, wins: {}, rounds: 0, stuck: 0, first: 0 }; for (const k of ['games', 'rounds', 'stuck', 'first']) t[k] += r[k]; for (const h in r.wins) t.wins[h] = (t.wins[h] || 0) + r.wins[h]; give(); });
    w.on('error', no); w.on('exit', ok); give();
  }))).then(() => report(T, (Date.now() - t0) / 1000)).catch(e => { console.error(e); process.exit(1); });

  function report(T, sec) {
    if (process.env.OUT) require('node:fs').writeFileSync(process.env.OUT, JSON.stringify(T));
    const brief = !!process.env.BRIEF, f1 = x => (100 * x).toFixed(0).padStart(3), pad = (x, n) => String(x).padEnd(n);
    const rows = m => Object.entries(T).filter(([k]) => k.startsWith(m + '|')).map(([k, t]) => ({ b: k.split('|')[1], c: k.split('|')[2], t }));
    for (const m of ['duel', 'ffa3', 'ffa4', 'teams']) {
      const R = rows(m); if (!R.length) continue;
      const fair = { duel: .5, ffa3: 1 / 3, ffa4: .25, teams: .5 }[m], tol = { duel: .05, ffa3: .07, ffa4: .07, teams: .07 }[m];
      const share = [], per = {};
      for (const r of R) for (const side of m === 'teams' ? r.c.split('/') : r.c.split('+')) {
        const hs = side.split('+'), w = (r.t.wins[hs[0]] || 0) / r.t.games; share.push({ b: r.b, c: r.c, side, w });
        for (const h of hs) { const q = per[h] = per[h] || {}, z = q[r.b] = q[r.b] || [0, 0]; z[0] += w; z[1]++; }
      }
      const off = share.filter(x => Math.abs(x.w - fair) > tol + 1e-9), rms = Math.sqrt(share.reduce((a, x) => a + (x.w - fair) ** 2, 0) / share.length);
      console.log(`\n== ${m}: ровно ${f1(fair)}%; вне ±${Math.round(100 * tol)}: ${off.length} из ${share.length}; средний разброс ${(100 * rms).toFixed(1)}, без учёта случайности ${(100 * Math.sqrt(Math.max(0, rms * rms - fair * (1 - fair) / N))).toFixed(1)}; раундов ${(R.reduce((a, r) => a + r.t.rounds, 0) / R.reduce((a, r) => a + r.t.games, 0)).toFixed(1)}; первый побеждает ${f1(R.reduce((a, r) => a + r.t.first, 0) / R.reduce((a, r) => a + r.t.games, 0))}%; зависло ${R.reduce((a, r) => a + r.t.stuck, 0)}`);
      console.log('  в среднем: ' + H.filter(h => per[h]).map(h => `${NAME[h]} ${boards.map(b => f1(per[h][b][0] / per[h][b][1])).join('|')}`).join('  '));
      if (m === 'duel' && !process.env.ONLY) { console.log(pad('', 11) + H.map(h => pad(NAME[h], 10)).join('')); for (const a of H) console.log(pad(NAME[a], 11) + H.map(h => pad(h === a ? '   ·' : boards.map(b => f1(share.find(x => x.b === b && x.side === a && x.c.split('+').includes(h)).w)).join('|'), 10)).join('')); }
      else if (m === 'teams') { const P = {}; for (const x of share) { const q = P[x.side] = P[x.side] || {}; (q[x.b] = q[x.b] || []).push(x.w); } console.log('  пары: ' + Object.entries(P).map(([k, q]) => [k, boards.map(b => q[b].reduce((a, x) => a + x, 0) / q[b].length)]).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).map(([k, w]) => `${k.split('+').map(h => NAME[h]).join('+')} ${w.map(f1).join('|')}`).join('; ')); }
      if (!brief) { const w = share.sort((a, b) => b.w - a.w), show = x => `${f1(x.w)} ${x.b === 'manor' ? 'Ос' : 'Ло'} ${x.side.split('+').map(h => NAME[h]).join('+')} [${x.c.replace(/\w+/g, h => NAME[h])}]`; console.log('  выше всех: ' + w.slice(0, 8).map(show).join('; ')); if (m !== 'teams') console.log('  ниже всех: ' + w.slice(-8).map(show).join('; ')); }
    }
    console.log(`\n${sec.toFixed(0)} с, партий ${Object.values(T).reduce((a, t) => a + t.games, 0)}`);
  }
}
