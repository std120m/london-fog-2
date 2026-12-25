// Партии четырёх первых героев (Холмс, Дракула, Невидимка, Джекил) должны идти ход в ход как в основной версии — во всех режимах и на обоих полях.
//   node tools/check-old.js [путь к engine.js основной версии] [партий на сочетание]
const path = require('node:path');
const A = require(path.resolve(process.argv[2] || path.join(__dirname, '../../london-fog-2/public/engine.js'))), B = require('../public/engine.js'), N = +process.argv[3] || 60;
const H = ['holmes', 'dracula', 'griffin', 'jekyll'], rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pick = k => { const out = [], go = p => { if (p.length === k) return out.push(p); for (const h of H) if (!p.includes(h)) go([...p, h]); }; go([]); return out; };
const play = (E, o) => { const s = E.newGame(o), R = rng(o.seed ^ 0x9e3779b9), mv = []; let n = 0; while (!s.winner && n++ < 8000) { const p = E.actor(s), a = E.bot(s, p, R); mv.push(p + JSON.stringify(a)); E.apply(s, p, a); } return mv.join() + '|' + s.winner + '|' + Object.values(s.fighters).map(f => f.hp + '/' + f.max + '@' + f.node); };
let bad = 0;
for (const [mode, k] of [['duel', 2], ['ffa', 3], ['ffa', 4], ['teams', 4]]) for (const board of ['london', 'manor']) {
  let n = 0, d = 0;
  pick(k).forEach((heroes, i) => { for (let g = 0; g < Math.ceil(N * 4 / k / (k === 2 ? 2 : 4)); g++) { const o = { seed: (i * 1000 + g + 1) * 2654435761 >>> 0, board, heroes, mode }; n++; if (play(A, o) !== play(B, o)) d++; } });
  bad += d; console.log(`${mode}${k} ${board}: партий ${n}, отличаются ${d}`);
}
console.log(bad ? 'ЕСТЬ ОТЛИЧИЯ' : 'СТАРЫЕ ПАРТИИ НЕ ИЗМЕНИЛИСЬ'); process.exit(bad ? 1 : 0);
