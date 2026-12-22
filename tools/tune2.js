// Подбор чисел новых героев покоординатным спуском: все дуэли с их участием на обоих полях к 50%.
// node tools/tune2.js [партий на рассадку]
const E = require('../public/engine.js');
const N = +process.argv[2] || 150;
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const P = {
  gHp: { v: 17, opts: [13, 14, 15, 16, 17, 18, 19, 20], set: x => E.HEROES.griffin.fighters[0].hp = x },
  invDef: { v: 1, opts: [0, 1, 2], set: x => E.RULES.invDef = x },
  voidBonus: { v: 2, opts: [1, 2, 3], set: x => E.RULES.voidBonus = x },
  fogReveal: { v: true, opts: [true, false], set: x => E.RULES.fogReveal = x },
  jHp: { v: 17, opts: [14, 15, 16, 17, 18, 19, 20, 21, 22], set: x => E.HEROES.jekyll.fighters[0].hp = x },
  hydeArmor: { v: 1, opts: [0, 1], set: x => E.RULES.hydeArmor = x },
  hydeAtk: { v: 1, opts: [0, 1], set: x => E.RULES.hydeAtk = x },
  jekyllHand: { v: 1, opts: [0, 1], set: x => E.RULES.jekyllHand = x },
};
const pairs = [['holmes', 'griffin'], ['dracula', 'griffin'], ['holmes', 'jekyll'], ['dracula', 'jekyll'], ['griffin', 'jekyll']];
function evalAll(n) {
  for (const k in P) P[k].set(P[k].v);
  let err = 0; const out = [];
  for (const board of ['london', 'manor']) for (const [a, b] of pairs) {
    let w = 0, t = 0;
    for (const seat of [[a, b], [b, a]]) for (let g = 0; g < n; g++) {
      const seed = g * 7919 + 31; const s = E.newGame({ seed, board, heroes: seat }); const R = mulberry(seed);
      let k = 0; while (!s.winner && k < 6000) { const p = E.actor(s); E.apply(s, p, E.bot(s, p, R)); k++; }
      if (s.winner) { t++; if (s.players[s.winner].hero === a) w++; }
    }
    const r = w / t; err += (r - .5) ** 2; out.push(`${board[0]}:${a.slice(0, 3)}-${b.slice(0, 3)} ${(100 * r).toFixed(0)}`);
  }
  return { err, out };
}
let best = evalAll(N);
console.log('старт', best.err.toFixed(4), best.out.join(' '));
for (let round = 0; round < 3; round++) {
  let improved = false;
  for (const k in P) {
    let bestV = P[k].v;
    for (const o of P[k].opts) {
      if (o === bestV) continue;
      const keep = P[k].v; P[k].v = o; const r = evalAll(N);
      if (r.err < best.err - 1e-4) { best = r; bestV = o; improved = true; console.log(`${k}=${o}`, r.err.toFixed(4), r.out.join(' ')); }
      P[k].v = keep === bestV ? keep : bestV;
    }
    P[k].v = bestV;
  }
  if (!improved) break;
}
console.log('итог', Object.fromEntries(Object.entries(P).map(([k, x]) => [k, x.v])), best.err.toFixed(4), best.out.join(' '));
