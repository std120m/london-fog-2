'use strict';

// «Лондонский туман» — HTTP + SSE сервер без внешних зависимостей (Node.js >= 18).
// Раздаёт игру из public/ и держит комнаты для игры по сети.
// Сервер сам применяет каждый ход через тот же движок правил (public/engine.js),
// поэтому состояние партии у обоих игроков всегда одно и то же и подделать ход нельзя.
//
// Запуск:  node server.js            (0.0.0.0, PORT || 3200)
//
// API:
//   GET  /api/ping                          -> { app: 'london-fog' }
//   POST /api/rooms        { cid, cfg }     -> { code, seat }   cfg: { board ('london' | 'manor' | 'random' — жребий при старте), heroes[2..4], mode, bots:['B'..] }
//   POST /api/rooms/:code/join { cid }      -> { code, seat }   первое свободное место
//   Места: A–D; значение — cid игрока, 'bot' или null (ждём игрока). Ходы ботов делает сервер.
//   GET  /api/rooms/:code/events?cid=…      -> SSE, каждое событие: { state, seats }
//   POST /api/rooms/:code/action { cid, action } -> { ok: true, seq }

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const E = require('./public/engine.js');
const G = require('./gamelog.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_PORT = 3201; // ветка update-3 (новые герои); main — 3200, 1.0 — 3100. При слиянии в main вернуть 3200
const BODY_LIMIT = 16 * 1024;
const ROOM_TTL = 12 * 60 * 60 * 1000; // комната живёт 12 часов без ходов
const MAX_ROOMS = 500;
const BOT_DELAY = process.env.BOT_DELAY === undefined ? -1 : Number(process.env.BOT_DELAY); // для тестов: задержка хода бота, мс
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

/** @type {Map<string, {code:string, state:any, seats:Object<string,string|null>, created:number, touched:number, clients:Set<http.ServerResponse>, timer:any}>} */
const rooms = new Map();

function newCode() {
  for (;;) {
    let s = '';
    for (let i = 0; i < 5; i++) s += CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)];
    if (!rooms.has(s)) return s;
  }
}
const validCode = c => typeof c === 'string' && /^[A-Z0-9]{5}$/.test(c);
const validCid = c => typeof c === 'string' && /^[a-z0-9]{4,40}$/i.test(c);

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
const fail = (res, status, msg) => send(res, status, { error: msg });

function readJson(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Слишком большой запрос'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(Object.assign(new Error('Некорректный JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}

// каждому игроку — его взгляд на партию: чужие планы Мориарти закрыты
function payload(room, cid) { return JSON.stringify({ state: E.viewFor(room.state, seatOf(room, cid)), seats: room.seats, names: room.names || {}, created: room.created, lobby: room.lobby || null }); }
// имя игрока: до 16 видимых знаков, без управляющих символов
const cleanName = v => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
function broadcast(room) {
  for (const res of room.clients) res.write(`data: ${payload(room, res.cid)}\n\n`);
  botTurn(room);
}
const seatOf = (room, cid) => room.order.find(p => room.seats[p] === cid) || null;
const full = room => room.order.every(p => room.seats[p]);

// ходы ботов: сервер играет за места 'bot', когда все люди в сборе
function botTurn(room) {
  clearTimeout(room.timer);
  const s = room.state;
  if (!s || s.winner || !full(room)) return;
  const p = E.actor(s);
  if (room.seats[p] !== 'bot') return;
  room.timer = setTimeout(() => {
    if (room.state !== s) return;
    const next = structuredClone(s);
    let a = E.bot(next, p);
    if (!a) return;
    try { E.apply(next, p, a); }
    catch (e) { a = next.phase === 'defend' ? { t: 'defend', card: null } : next.phase === 'move' ? { t: 'endMove' } : next.phase === 'main' ? { t: 'end' } : E.legal(next, p)[0]; E.apply(next, p, a); }
    G.push(room.rec, p, a, true);
    room.state = next; room.touched = Date.now();
    if (next.winner) G.save(room.rec, next);
    broadcast(room);
  }, BOT_DELAY >= 0 ? BOT_DELAY : s.phase === 'defend' ? 900 : 800);
}

function sweep() {
  const now = Date.now();
  for (const [code, room] of rooms) if (now - room.touched > ROOM_TTL && room.clients.size === 0) { clearTimeout(room.timer); G.save(room.rec, room.state); rooms.delete(code); }
}
setInterval(sweep, 10 * 60 * 1000).unref();

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  if (parts[1] === 'ping' && req.method === 'GET') {
    // открывшему игру на самом компьютере (localhost) подсказываем адрес в домашней сети — для ссылки-приглашения
    const local = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '');
    const lan = local ? (process.env.LAN_URL || (lanAddrs()[0] ? `http://${lanAddrs()[0]}:${port}/` : null)) : null;
    return send(res, 200, { app: 'london-fog', rooms: rooms.size, lan });
  }
  // журнал партии, сыгранной в браузере (против бота или за одним экраном): сервер проигрывает его заново и сохраняет
  if (parts[1] === 'gamelog' && req.method === 'POST') {
    const b = await readJson(req, 2 * 1024 * 1024);
    try { return send(res, 200, { ok: true, id: G.fromClient(b) }); }
    catch (e) { return fail(res, 400, e.message || 'Журнал не принят'); }
  }

  if (parts[1] !== 'rooms') return fail(res, 404, 'Нет такого адреса');

  // создать комнату
  if (parts.length === 2 && req.method === 'POST') {
    const b = await readJson(req);
    if (!validCid(b.cid)) return fail(res, 400, 'Нет идентификатора игрока');
    const cfg = b.cfg && typeof b.cfg === 'object' ? b.cfg : {};
    sweep();
    if (rooms.size >= MAX_ROOMS) return fail(res, 503, 'Сервер переполнен, попробуйте позже');
    const board = E.BOARDS[cfg.board] || cfg.board === 'random' ? cfg.board : 'london', gmode = cfg.mode === 'teams' ? 'teams' : 'ffa';
    const bots = Array.isArray(cfg.bots) ? cfg.bots : [];
    let state = null, lobby = null, order, gopts = null;
    if (cfg.lobby) {
      // лобби: каждый выбирает героя сам; создатель задаёт поле, число мест, режим, своего героя и героев ботов
      const n = Math.min(4, Math.max(2, cfg.n | 0 || 2));
      if (gmode === 'teams' && n !== 4) return fail(res, 400, 'Режим «2 на 2» — только для четверых');
      order = E.SEATS.slice(0, n);
      const want = Array.isArray(cfg.heroes) ? cfg.heroes : [];
      const picks = {};
      for (const [i, p] of order.entries()) {
        const h = (p === 'A' || bots.includes(p)) && E.HERO_IDS.includes(want[i]) ? want[i] : null;
        picks[p] = h && !Object.values(picks).includes(h) ? h : null;
      }
      lobby = { board, mode: gmode, picks };
    } else {
      try {
        const heroes = Array.isArray(cfg.heroes) ? cfg.heroes.map(String).slice(0, 4) : ['holmes', 'dracula'];
        gopts = { seed: (Math.random() * 2 ** 32) >>> 0, board: E.pickBoard(board), heroes, mode: gmode };
        state = E.newGame(gopts);
        if (board === 'random') state.drawn = true;
      } catch (e) { return fail(res, 400, e.message || 'Неверные настройки партии'); }
      order = state.order;
    }
    const seats = {};
    for (const p of order) seats[p] = p !== 'A' && bots.includes(p) ? 'bot' : null;
    seats.A = b.cid;
    if (order.every(p => seats[p])) return fail(res, 400, 'Нужно хотя бы одно место для друга');
    const code = newCode();
    const now = Date.now();
    const names = {}; if (cleanName(b.name)) names.A = cleanName(b.name);
    const room = { code, board, state, lobby, order, seats, names, created: now, touched: now, clients: new Set(), timer: null, rec: state ? G.start(state, gopts, seats, 'online') : null };
    rooms.set(code, room);
    console.log(`  [${code}] комната создана: ${board}, ${order.length} места${lobby ? ', лобби' : ''}`);
    return send(res, 200, { code, seat: 'A' });
  }

  const code = String(parts[2] || '').toUpperCase();
  if (!validCode(code)) return fail(res, 400, 'Код — 5 букв и цифр');
  const room = rooms.get(code);
  if (!room) return fail(res, 404, `Комната ${code} не найдена`);

  // войти в комнату
  if (parts[3] === 'join' && req.method === 'POST') {
    const b = await readJson(req);
    if (!validCid(b.cid)) return fail(res, 400, 'Нет идентификатора игрока');
    let seat = seatOf(room, b.cid);
    // другая вкладка того же браузера: вернуть его прежнее место, если за него сейчас никто не подключён
    if (!seat && Array.isArray(b.alts)) for (const alt of b.alts.slice(0, 4)) {
      const s2 = validCid(alt) && seatOf(room, alt);
      if (s2 && ![...room.clients].some(r => r.cid === alt) && (b.resume || !room.order.some(p => !room.seats[p]))) return send(res, 200, { code, seat: s2, cid: alt });
    }
    if (!seat && b.resume) return fail(res, 409, 'Ваше место в этой комнате занято другой вкладкой');
    if (!seat) {
      seat = room.order.find(p => !room.seats[p]) || null;
      if (!seat) return fail(res, 409, 'В комнате нет свободных мест');
      room.seats[seat] = b.cid;
      if (cleanName(b.name)) room.names[seat] = cleanName(b.name); else delete room.names[seat];
      room.touched = Date.now();
      console.log(`  [${code}] игрок вошёл на место ${seat}`);
      broadcast(room);
    }
    if (cleanName(b.name) && room.names[seat] !== cleanName(b.name)) { room.names[seat] = cleanName(b.name); broadcast(room); }
    return send(res, 200, { code, seat });
  }

  // поток состояния
  if (parts[3] === 'events' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`retry: 2000\n\ndata: ${payload(room, url.searchParams.get('cid'))}\n\n`);
    res.cid = url.searchParams.get('cid');
    room.clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(ping); room.clients.delete(res); });
    return;
  }

  // лобби: выбрать героя (себе; создатель — ещё и ботам)
  if (parts[3] === 'pick' && req.method === 'POST') {
    const b = await readJson(req);
    const me = seatOf(room, b.cid);
    if (!me) return fail(res, 403, 'Вы не игрок этой комнаты');
    if (!room.lobby) return fail(res, 409, 'Партия уже началась');
    const seat = b.seat && b.seat !== me ? (me === 'A' && room.seats[b.seat] === 'bot' ? b.seat : null) : me;
    if (!seat) return fail(res, 403, 'Выбирать героя можно только себе (создатель — ещё и ботам)');
    const h = b.hero === null ? null : String(b.hero);
    const rnd = h === 'random'; // герой выпадет при старте
    if (h !== null && !rnd && !E.HERO_IDS.includes(h)) return fail(res, 400, 'Неизвестный герой');
    if (h !== null && !rnd && !E.heroesFor(room.order.length).includes(h)) return fail(res, 400, `${E.HEROES[h].name} не играет втроём`);
    if (h && !rnd && Object.entries(room.lobby.picks).some(([p, x]) => p !== seat && x === h)) return fail(res, 409, 'Этого героя уже выбрали');
    room.lobby.picks[seat] = h;
    room.touched = Date.now();
    broadcast(room);
    return send(res, 200, { ok: true });
  }

  // лобби: создатель начинает партию, когда все на местах и выбрали героев (ботам — свободные герои)
  if (parts[3] === 'start' && req.method === 'POST') {
    const b = await readJson(req);
    if (seatOf(room, b.cid) !== 'A') return fail(res, 403, 'Начать партию может только создатель комнаты');
    if (!room.lobby) return fail(res, 409, 'Партия уже началась');
    if (!full(room)) return fail(res, 409, 'Ещё не все игроки в комнате');
    const picks = Object.assign({}, room.lobby.picks);
    const wait = room.order.filter(p => room.seats[p] !== 'bot' && !picks[p]);
    if (wait.length) return fail(res, 409, 'Ещё не все выбрали героя');
    const lot = room.order.filter(p => picks[p] === 'random');
    for (const p of lot) picks[p] = null;
    for (const p of room.order) if (!picks[p]) { const free = E.heroesFor(room.order.length).filter(h => !Object.values(picks).includes(h)); picks[p] = free[Math.floor(Math.random() * free.length)]; }
    const gopts = { seed: (Math.random() * 2 ** 32) >>> 0, board: E.pickBoard(room.lobby.board), heroes: room.order.map(p => picks[p]), mode: room.lobby.mode };
    try { room.state = E.newGame(gopts); if (room.lobby.board === 'random') room.state.drawn = true; room.rec = G.start(room.state, gopts, room.seats, 'online'); }
    catch (e) { return fail(res, 400, e.message || 'Не удалось начать партию'); }
    room.lobby = null; room.lot = lot;
    room.touched = Date.now();
    console.log(`  [${code}] партия началась`);
    broadcast(room);
    return send(res, 200, { ok: true });
  }

  // ещё партия в той же комнате: после победы все возвращаются в лобби с теми же местами; люди сохраняют героев, боты возьмут оставшихся
  if (parts[3] === 'rematch' && req.method === 'POST') {
    const b = await readJson(req);
    if (!seatOf(room, b.cid)) return fail(res, 403, 'Вы не игрок этой комнаты');
    if (room.lobby) return send(res, 200, { ok: true });
    if (!room.state || !room.state.winner) return fail(res, 409, 'Партия ещё идёт');
    const s = room.state, picks = {};
    for (const p of room.order) picks[p] = room.seats[p] !== 'bot' && (room.lot || []).includes(p) ? 'random' : room.seats[p] !== 'bot' && s.players[p] ? s.players[p].hero : null;
    clearTimeout(room.timer);
    G.save(room.rec, s);
    room.lobby = { board: room.board, mode: s.mode === 'teams' ? 'teams' : 'ffa', picks };
    room.state = null; room.rec = null; room.touched = Date.now();
    console.log(`  [${code}] ещё партия: все в лобби`);
    broadcast(room);
    return send(res, 200, { ok: true });
  }

  // сделать ход
  if (parts[3] === 'action' && req.method === 'POST') {
    const b = await readJson(req);
    const seat = seatOf(room, b.cid);
    if (!seat) return fail(res, 403, 'Вы не игрок этой комнаты');
    if (!room.state) return fail(res, 409, 'Партия ещё не началась');
    if (!full(room)) return fail(res, 409, 'Ждём остальных игроков');
    if (!b.action || typeof b.action !== 'object' || typeof b.action.t !== 'string') return fail(res, 400, 'Нет действия');
    const next = structuredClone(room.state);
    try { E.apply(next, seat, b.action); }
    catch (e) { return send(res, 409, { error: e.message || 'Ход невозможен', state: E.viewFor(room.state, seat), seats: room.seats }); }
    G.push(room.rec, seat, b.action, false);
    room.state = next;
    room.touched = Date.now();
    broadcast(room);
    if (next.winner) { console.log(`  [${code}] партия окончена`); G.save(room.rec, next); }
    return send(res, 200, { ok: true, seq: next.seq });
  }

  return fail(res, 404, 'Нет такого адреса');
}

function serveStatic(req, res, url) {
  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { return fail(res, 400, 'Плохой адрес'); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return fail(res, 403, 'Нельзя');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Не найдено'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': ext === '.webp' ? 'public, max-age=86400' : 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'Метод не поддерживается');
    serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) fail(res, e.status || 500, e.status ? e.message : 'Ошибка сервера');
    if (!e.status) console.error(e);
  }
});

// адреса компьютера в домашней сети: без виртуальных адаптеров (WSL, Hyper-V, VPN-туннели), сначала 192.168.*
function lanAddrs() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vEthernet|WSL|Hyper-V|VirtualBox|VMware|tun|tap|wintun|wireguard|singbox|clash|zerotier|tailscale|hamachi|loopback|docker/i.test(name)) continue;
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) out.push(a.address);
  }
  return out.sort((a, b) => (b.startsWith('192.168') ? 1 : 0) - (a.startsWith('192.168') ? 1 : 0));
}

const port = process.env.PORT === undefined || process.env.PORT === '' ? DEFAULT_PORT : Number(process.env.PORT);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`Некорректный PORT: ${process.env.PORT}`);
  process.exit(1);
}
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Не удалось запустить сервер: порт ${port} уже занят.\n  Задайте другой: set PORT=3101 && node server.js\n`);
  else console.error(e);
  process.exit(1);
});
server.listen(port, '0.0.0.0', () => {
  const lan = lanAddrs();
  console.log(`\n  🎩  Лондонский туман 2.0 — сервер запущен\n\n  Локально:    http://localhost:${port}`);
  for (const ip of lan) console.log(`  В сети:      http://${ip}:${port}`);
  console.log(`\n  Откройте адрес в браузере, выберите героев и «Создать комнату»,\n  затем отправьте друзьям ссылку-приглашение.\n  Остановить сервер: Ctrl+C\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { for (const r of rooms.values()) for (const c of r.clients) c.end(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); });
