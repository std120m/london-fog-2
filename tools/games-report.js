// Отчёт по журналам партий с людьми (games/**/*.json).
// node tools/games-report.js                — все партии текущей версии баланса
// node tools/games-report.js --all          — все партии всех версий
// node tools/games-report.js --dir <папка>  — журналы из другой папки
// Каждую партию проигрываем заново по сиду и ходам: так видно, какие карты люди держали и разыгрывали.
const fs = require('fs'), path = require('path');
const E = require('../public/engine.js');
const G = require('../gamelog.js');

const args = process.argv.slice(2);
const ALL = args.includes('--all');
const DIR = args.includes('--dir') ? path.resolve(args[args.indexOf('--dir') + 1]) : G.DIR;
const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
const name = h => (E.HEROES[h] ? E.HEROES[h].name : h);
const modeName = (n, m) => (n === 2 ? 'дуэль' : m === 'teams' ? '2 на 2' : n + ' игрока');

function files(d) {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.json') ? [path.join(d, e.name)] : []);
}

const recs = [];
for (const f of files(DIR)) { try { recs.push(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch (e) { console.log('не прочитан:', f); } }
const use = recs.filter(r => ALL || r.engine === G.ENGINE);
console.log(`Журналов: ${recs.length}, в отчёте: ${use.length}${ALL ? ' (все версии)' : ` (версия баланса ${G.ENGINE}; остальные — с --all)`}`);
if (!use.length) { console.log('Пока нечего считать: сыграйте партию против бота или онлайн.'); process.exit(0); }

const modes = {}, heroes = {}, cards = {}, quit = {};
let broken = 0, finished = 0, rounds = 0, minutes = 0, firstWins = 0, firstN = 0;
for (const r of use) {
  const n = Object.keys(r.setup.heroes).length, mk = modeName(n, r.setup.mode);
  const m = modes[mk] || (modes[mk] = { games: 0, done: 0, rounds: 0 }); m.games++;
  let s; const seen = new Set();
  const card = k => cards[k] || (cards[k] = { held: 0, played: 0 });
  try {
    s = G.replay(r, (st, p, a) => {
      // карты в руках людей: каждая конкретная карта считается один раз за партию
      for (const q of Object.keys(r.seats)) if (r.seats[q] === 'human' && st.players[q]) for (const c of st.players[q].hand) if (!seen.has(q + c.id)) { seen.add(q + c.id); card(c.k).held++; }
      if (r.seats[p] !== 'human' || !a.card) return;
      const c = st.players[p].hand.find(c => c.id === a.card); if (c) card(c.k).played++;
    });
  } catch (e) { broken++; continue; }
  if (r.status !== 'finished' || !s.winner) { for (const p of Object.keys(r.seats)) if (r.seats[p] === 'human') quit[s.round] = (quit[s.round] || 0) + 1; continue; }
  finished++; m.done++; m.rounds += s.round; rounds += s.round;
  const last = r.actions[r.actions.length - 1]; if (last) minutes += last[3] / 60000;
  const winTeam = s.team[s.winner] || s.winner;
  for (const p of Object.keys(r.setup.heroes)) {
    const h = r.setup.heroes[p], who = r.seats[p];
    const x = heroes[h] || (heroes[h] = { human: 0, humanWin: 0, bot: 0, botWin: 0 });
    const won = s.team[p] === winTeam;
    if (who === 'human') { x.human++; if (won) x.humanWin++; } else { x.bot++; if (won) x.botWin++; }
  }
  if (n === 2) { firstN++; if (s.team[s.first || s.order[0]] === winTeam) firstWins++; }
}

console.log(`\nДоиграно: ${finished}, брошено: ${use.length - finished - broken}${broken ? `, не проигрались (другая версия правил): ${broken}` : ''}`);
if (finished) console.log(`Средняя партия: ${(rounds / finished).toFixed(1)} раунда, ${(minutes / finished).toFixed(0)} мин`);
console.log('\nПо режимам:');
for (const [k, m] of Object.entries(modes)) console.log(`  ${k}: партий ${m.games}, доиграно ${m.done}${m.done ? `, раундов в среднем ${(m.rounds / m.done).toFixed(1)}` : ''}`);
if (firstN) console.log(`  дуэли: первый ходивший выиграл ${pct(firstWins, firstN)} из ${firstN}`);

console.log('\nГерои (доигранные партии):');
for (const h of E.HERO_IDS) { const x = heroes[h]; if (!x) continue; console.log(`  ${name(h).padEnd(18)} человек: ${x.humanWin}/${x.human} (${pct(x.humanWin, x.human)})   бот: ${x.botWin}/${x.bot} (${pct(x.botWin, x.bot)})`); }

console.log('\nКарты у людей: сколько раз карта приходила в руку → сколько раз её сыграли (самые неиграемые сверху)');
for (const h of E.HERO_IDS) {
  const ks = Object.keys(E.CARDS).filter(k => E.CARDS[k].hero === h && cards[k]);
  if (!ks.length) continue;
  console.log(`  ${name(h)}:`);
  const row = k => { const x = cards[k]; return { k, held: x.held, played: x.played, rate: x.held ? x.played / x.held : 0 }; };
  for (const x of ks.map(row).sort((a, b) => a.rate - b.rate)) console.log(`    ${E.CARDS[x.k].name.padEnd(26)} пришла ${String(x.held).padStart(4)}  сыграна ${String(x.played).padStart(4)}  (${pct(x.played, x.held)})`);
  const never = Object.keys(E.CARDS).filter(k => E.CARDS[k].hero === h && !cards[k]);
  if (never.length) console.log(`    ни разу не встретилась: ${never.map(k => E.CARDS[k].name).join(', ')}`);
}
if (Object.keys(quit).length) console.log('\nБрошенные партии, раунд выхода: ' + Object.entries(quit).map(([r, n]) => `${r}: ${n}`).join(', '));
