// Случайный поиск чисел новых героев: все дуэли с их участием на обоих полях к 50%.
// node tools/tune3.js [итераций] [партий на рассадку]   — печатает лучшее найденное
const E = require('../public/engine.js');
const IT = +process.argv[2] || 60, N = +process.argv[3] || 100, SEED = +process.argv[4] || 12345;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const C = E.CARDS, R0 = E.RULES, G = E.HEROES.griffin.fighters[0], J = E.HEROES.jekyll.fighters[0];
const P = {
  gHp: [12, 22, () => G.hp, x => G.hp = x], invDef: [0, 2, () => R0.invDef, x => R0.invDef = x], voidBonus: [0, 3, () => R0.voidBonus, x => R0.voidBonus = x],
  breathBonus: [1, 4, () => R0.breathBonus, x => R0.breathBonus = x], poker: [3, 5, () => C.poker.val, x => C.poker.val = x], void: [2, 4, () => C.void.val, x => C.void.val = x],
  slip: [2, 4, () => C.slip.val, x => C.slip.val = x], ihand: [1, 3, () => C.ihand.val, x => C.ihand.val = x],
  jHp: [13, 22, () => J.hp, x => J.hp = x], hydeAtk: [0, 2, () => R0.hydeAtk, x => R0.hydeAtk = x], trampleBonus: [0, 3, () => R0.trampleBonus, x => R0.trampleBonus = x],
  hcane: [4, 6, () => C.hcane.val, x => C.hcane.val = x], trample: [3, 5, () => C.trample.val, x => C.trample.val = x], fury: [2, 4, () => C.fury.val, x => C.fury.val = x],
  facade: [3, 5, () => C.facade.val, x => C.facade.val = x], method: [1, 3, () => C.method.val, x => C.method.val = x], door: [1, 3, () => C.door.val, x => C.door.val = x],
  hydeShot: [0, 3, () => R0.hydeShot, x => R0.hydeShot = x], hydeBlind: [0, 2, () => R0.hydeBlind, x => R0.hydeBlind = x], hydeSpeed: [2, 3, () => R0.hydeSpeed, x => R0.hydeSpeed = x], jekyllHand: [0, 2, () => R0.jekyllHand, x => R0.jekyllHand = x],
};
if (process.env.PRE) new Function('E', process.env.PRE)(E);
const H = ['holmes', 'dracula', 'griffin', 'jekyll'];
const pairs = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (H[j] === 'griffin' || H[j] === 'jekyll') pairs.push([H[i], H[j]]);
function evalAll() {
  let err = 0, worst = 0; const out = [];
  for (const board of ['london', 'manor']) for (const [a, b] of pairs) {
    let w = 0, t = 0;
    for (const seat of [[a, b], [b, a]]) for (let g = 0; g < N; g++) {
      const seed = g * 7919 + SEED; const s = E.newGame({ seed, board, heroes: seat }); const R = mulberry(seed ^ 0x5bd1e995);
      let k = 0; while (!s.winner && k < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); k++; }
      if (s.winner) { t++; if (s.players[s.winner].hero === a) w++; }
    }
    const r = w / t; err += (r - .5) ** 2; worst = Math.max(worst, Math.abs(r - .5)); out.push(`${board[0]}:${a.slice(0, 3)}-${b.slice(0, 3)} ${(100 * r).toFixed(0)}`);
  }
  return { err: err + worst * worst * 4, out };
}
const snap = () => Object.fromEntries(Object.entries(P).map(([k, p]) => [k, p[2]()]));
const load = v => { for (const k in v) P[k][3](v[k]); };
let cur = snap(), best = evalAll();
console.log('старт', best.err.toFixed(4), best.out.join(' '));
let seed = SEED; const rr = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
for (let it = 0; it < IT; it++) {
  const keys = Object.keys(P), trial = Object.assign({}, cur);
  const k1 = 1 + Math.floor(rr() * 3);
  for (let i = 0; i < k1; i++) { const k = keys[Math.floor(rr() * keys.length)], [lo, hi] = P[k]; trial[k] = Math.max(lo, Math.min(hi, trial[k] + (rr() < .5 ? -1 : 1))); }
  load(trial); const r = evalAll();
  if (r.err < best.err) { best = r; cur = trial; console.log(`#${it}`, r.err.toFixed(4), JSON.stringify(Object.fromEntries(Object.entries(cur).filter(([k, v]) => true))), '\n   ', r.out.join(' ')); }
  else load(cur);
}
console.log('ИТОГ', JSON.stringify(cur)); console.log('   ', best.out.join(' '));
