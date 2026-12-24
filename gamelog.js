// Журналы партий с людьми: настройки, сид и все ходы (кто ходил — человек или бот, через сколько мс от начала).
// Движок детерминирован, поэтому по журналу партию можно проиграть заново ход в ход (tools/games-report.js так и делает).
// Файлы: games/ГГГГ-ММ-ДД/<id>.json (папка в .gitignore). Имён и адресов игроков здесь нет — только места A–D.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const E = require('./public/engine.js');

const DIR = process.env.GAMES_DIR ? path.resolve(process.env.GAMES_DIR) : path.join(__dirname, 'games');
// версия баланса: по ней в отчёте отделяют партии, сыгранные до и после правок карт
const ENGINE = crypto.createHash('sha1').update(fs.readFileSync(path.join(__dirname, 'public', 'engine.js'))).digest('hex').slice(0, 8);
const MAX_ACTIONS = 20000;

function start(state, opts, who, source) {
  return {
    v: 1, id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), engine: ENGINE, source,
    started: new Date().toISOString(), t0: Date.now(),
    setup: { seed: opts.seed, board: opts.board, mode: state.mode, heroes: Object.fromEntries(state.order.map(p => [p, state.players[p].hero])) },
    seats: Object.fromEntries(state.order.map(p => [p, who[p] === 'bot' ? 'bot' : 'human'])),
    actions: [],
  };
}
function push(rec, seat, action, bot) {
  if (rec && rec.actions.length < MAX_ACTIONS) rec.actions.push([seat, action, bot ? 1 : 0, Date.now() - rec.t0]);
}
function summary(s) {
  return {
    winner: s.winner || null, winnerHero: (s.players[s.winner] || {}).hero || null,
    winTeam: s.mode === 'teams' && s.winner ? (s.team[s.winner] || s.winner) : undefined,
    round: s.round,
    fighters: Object.fromEntries(Object.values(s.fighters).map(f => [f.id, { owner: f.owner, hp: f.hp, max: f.max, alive: f.alive }])),
  };
}
// сохранить; партию без единого хода человека не пишем (это бот против бота)
function save(rec, state, status) {
  if (!rec || rec.saved) return null;
  if (!rec.actions.some(a => !a[2]) || rec.actions.length < 4) return null;
  rec.saved = true;
  const out = Object.assign({}, rec, { status: status || (state && state.winner ? 'finished' : 'abandoned'), ended: new Date().toISOString(), result: state ? summary(state) : null });
  delete out.t0; delete out.saved;
  try {
    const day = path.join(DIR, out.started.slice(0, 10));
    fs.mkdirSync(day, { recursive: true });
    fs.writeFileSync(path.join(day, out.id + '.json'), JSON.stringify(out));
    return out.id;
  } catch (e) { console.error('  не удалось сохранить журнал партии:', e.message); return null; }
}
// проиграть журнал заново; бросает ошибку, если ход не проходит
function replay(rec, onAction) {
  const s = E.newGame({ seed: rec.setup.seed, board: rec.setup.board, mode: rec.setup.mode, heroes: E.SEATS.filter(p => p in rec.setup.heroes).map(p => rec.setup.heroes[p]) });
  for (const [i, [p, a]] of rec.actions.entries()) {
    if (onAction) onAction(s, p, a, i);
    E.apply(s, p, a);
  }
  return s;
}
// журнал партии, сыгранной в браузере (против бота или за одним экраном): проверяем, что он честно проигрывается
function fromClient(body) {
  const r = body && body.rec;
  if (!r || typeof r !== 'object' || !r.setup || !Array.isArray(r.actions) || r.actions.length > MAX_ACTIONS) throw new Error('Нет журнала');
  const rec = {
    v: 1, id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), engine: ENGINE, source: 'local',
    started: typeof r.started === 'string' ? r.started.slice(0, 30) : new Date().toISOString(), t0: Date.now(),
    setup: { seed: r.setup.seed >>> 0, board: String(r.setup.board), mode: String(r.setup.mode), heroes: {} },
    seats: {}, actions: [],
  };
  for (const p of E.SEATS) if (r.setup.heroes && r.setup.heroes[p]) rec.setup.heroes[p] = String(r.setup.heroes[p]);
  for (const p of Object.keys(rec.setup.heroes)) rec.seats[p] = r.seats && r.seats[p] === 'bot' ? 'bot' : 'human';
  for (const a of r.actions) {
    if (!Array.isArray(a) || !E.SEATS.includes(a[0]) || !a[1] || typeof a[1].t !== 'string') throw new Error('Плохой ход в журнале');
    rec.actions.push([a[0], a[1], a[2] ? 1 : 0, Number(a[3]) || 0]);
  }
  if (r.engine && r.engine !== ENGINE) throw new Error('Журнал от другой версии игры');
  const s = replay(rec);
  return save(rec, s);
}

module.exports = { start, push, save, replay, fromClient, ENGINE, DIR };
