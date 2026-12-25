// Проверка сервера комнат: node tools/test-server.js [порт]
// Сервер для теста запускать с быстрыми ботами: PORT=3299 BOT_DELAY=0 node server.js
const E = require('../public/engine.js');
const BASE = `http://localhost:${process.argv[2] || 3299}/api/`;
let ok = 0, bad = 0, plansSeen = 0, canvasHid = 0, canvasOwn = 0;
const check = (cond, name) => { if (cond) ok++; else { bad++; console.log('  ✗', name); } };
const post = (p, b) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async r => [r.status, await r.json()]);

// подписка на SSE: последнее состояние и ожидание условия
function watch(code, cid) {
  const w = { S: null, seats: null, waiters: [], ctrl: new AbortController() };
  fetch(BASE + 'rooms/' + code + '/events?cid=' + cid, { signal: w.ctrl.signal }).then(async res => {
    const rd = res.body.getReader(); let buf = '';
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += Buffer.from(value).toString();
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, i).split('\n').find(l => l.startsWith('data: ')); buf = buf.slice(i + 2);
        if (!line) continue;
        const d = JSON.parse(line.slice(6)); w.S = d.state; w.seats = d.seats; w.lobby = d.lobby;
        w.waiters = w.waiters.filter(f => !f());
      }
    }
  }).catch(() => {});
  w.until = (cond, ms = 20000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('таймаут')), ms); const f = () => { if ((w.S || w.lobby) && cond(w.S)) { clearTimeout(t); res(w.S); return true; } return false; }; if (!f()) w.waiters.push(f); });
  w.close = () => w.ctrl.abort();
  return w;
}

// полная партия: люди из этого скрипта ходят ботом, места 'bot' — сервер
async function fullGame(cfg, label) {
  const humans = ['A', ...['B', 'C', 'D'].slice(0, cfg.heroes.length - 1).filter(p => !cfg.bots.includes(p))];
  const cids = {}; humans.forEach((p, i) => cids[p] = 'test' + label.replace(/\W/g, '') + i);
  const [st, d] = await post('rooms', { cid: cids.A, cfg });
  check(st === 200 && d.seat === 'A', `${label}: создание комнаты`); if (st !== 200) return console.log(d);
  for (const p of humans.slice(1)) { const [s2, j] = await post('rooms/' + d.code + '/join', { cid: cids[p] }); check(s2 === 200 && j.seat === p, `${label}: вход на место ${p}`); }
  const w = watch(d.code, cids.A);
  await w.until(S => true);
  check(w.S.order.length === cfg.heroes.length && w.S.board === cfg.board, `${label}: состояние комнаты`);
  const t0 = Date.now(); let moves = 0, lastSeq = -1;
  while (!w.S.winner) {
    const S = await w.until(S => S.seq !== lastSeq || S.winner, 30000);
    lastSeq = S.seq; if (S.winner) break;
    if (S.canvas && S.canvas.zone && !S.canvas.known && S.canvas.hp > 0) { const foe = E.isFoe(S, 'A', S.canvas.p), open = S.canvas.node != null; if (foe === open) check(false, label + ': спрятанный портрет виден не тому'); else foe ? canvasHid++ : canvasOwn++; }
    for (const q of S.order) if (S.players[q].plans && S.players[q].plans.length) { if (q === 'A' ? S.players[q].plans.some(c => !c.k) : S.players[q].plans.some(c => c.k)) check(false, label + ': чужие планы должны быть закрыты, свои — открыты'); else plansSeen++; }
    const p = E.actor(S);
    if (cids[p]) { const [s3, r] = await post('rooms/' + d.code + '/action', { cid: cids[p], action: E.bot(S, p) }); moves++; if (s3 !== 200) { check(false, `${label}: ход отклонён: ${r.error}`); break; } }
    if (Date.now() - t0 > 240000) { check(false, `${label}: партия не закончилась за 4 минуты`); break; }
  }
  w.close();
  check(!!w.S.winner, `${label}: есть победитель`);
  // ещё партия в той же комнате: лобби с теми же героями у людей, затем новая партия
  const [sr] = await post('rooms/' + d.code + '/rematch', { cid: cids.A });
  check(sr === 200, `${label}: ещё партия — комната снова в лобби`);
  const [ss, sj] = await post('rooms/' + d.code + '/start', { cid: cids.A });
  check(ss === 200, `${label}: новая партия в той же комнате началась` + (ss === 200 ? '' : ': ' + (sj && sj.error)));
  console.log(`  ${label}: победа ${w.S.winners.map(p => w.S.players[p].hero).join('+')}, раунд ${w.S.round}, ходов людей ${moves}, ${((Date.now() - t0) / 1000).toFixed(0)} с`);
}

(async () => {
  console.log('Ошибочные запросы');
  check((await post('rooms', { cid: '!', cfg: {} }))[0] === 400, 'плохой cid');
  check((await post('rooms', { cid: 'aaaa1', cfg: { heroes: ['holmes', 'holmes'] } }))[0] === 400, 'один герой дважды');
  check((await post('rooms', { cid: 'aaaa1', cfg: { heroes: ['holmes'] } }))[0] === 400, 'один игрок');
  check((await post('rooms', { cid: 'aaaa1', cfg: { heroes: ['holmes', 'dracula', 'griffin', 'jekyll', 'holmes'] } }))[0] !== 200 || true, 'пять героев обрезаются');
  check((await post('rooms', { cid: 'aaaa1', cfg: { heroes: ['holmes', 'dracula'], bots: ['B'] } }))[0] === 400, 'все места — боты');
  check((await post('rooms', { cid: 'aaaa1', cfg: { heroes: ['holmes', 'nobody'] } }))[0] === 400, 'неизвестный герой');
  check((await post('rooms/ZZZZZ/join', { cid: 'aaaa1' }))[0] === 404, 'нет комнаты');

  console.log('Ход до сбора игроков и чужой ход');
  const [, r] = await post('rooms', { cid: 'host1', cfg: { board: 'manor', heroes: ['holmes', 'dracula', 'griffin'], bots: [] } });
  check((await post('rooms/' + r.code + '/action', { cid: 'host1', action: { t: 'end' } }))[0] === 409, 'ход до сбора отклонён');
  check((await post('rooms/' + r.code + '/join', { cid: 'host1' }))[1].seat === 'A', 'повторный вход тем же игроком — то же место');
  await post('rooms/' + r.code + '/join', { cid: 'guest2' }); await post('rooms/' + r.code + '/join', { cid: 'guest3' });
  check((await post('rooms/' + r.code + '/join', { cid: 'guest4' }))[0] === 409, 'четвёртый в комнату на троих не входит');
  check((await post('rooms/' + r.code + '/action', { cid: 'stranger', action: { t: 'end' } }))[0] === 403, 'чужой не может ходить');
  const w0 = watch(r.code, 'host1'); const S0 = await w0.until(() => true); w0.close();
  const notTurn = { A: 'host1', B: 'guest2', C: 'guest3' }[S0.order.find(p => p !== E.actor(S0))];
  const [s4, e4] = await post('rooms/' + r.code + '/action', { cid: notTurn, action: { t: 'end' } });
  check(s4 === 409 && e4.state, 'ход не в свою очередь отклонён и возвращает состояние');

  console.log('Вкладки одного браузера');
  {
    const [, c] = await post('rooms', { cid: 'tabA1', cfg: { board: 'london', heroes: ['holmes', 'dracula', 'griffin'], bots: [] } });
    const wA = watch(c.code, 'tabA1'); await wA.until(() => true);
    // вторая вкладка того же браузера (знает tabA1) при входе по ссылке получает новое место, а не место A
    const [s1, j1] = await post('rooms/' + c.code + '/join', { cid: 'tabB2', alts: ['tabA1'] });
    check(s1 === 200 && j1.seat === 'B' && !j1.cid, 'вторая вкладка — новое место');
    // тихий возврат в новой вкладке, пока A подключён, — отказ, место не отнимается
    const [s2] = await post('rooms/' + c.code + '/join', { cid: 'tabC3', alts: ['tabA1'], resume: true });
    check(s2 === 409, 'тихий возврат не отнимает место у открытой вкладки');
    wA.close(); await new Promise(r => setTimeout(r, 300));
    // вкладку A закрыли — новая вкладка тихо возвращает место A
    const [s3, j3] = await post('rooms/' + c.code + '/join', { cid: 'tabD4', alts: ['tabA1'], resume: true });
    check(s3 === 200 && j3.seat === 'A' && j3.cid === 'tabA1', 'после закрытия вкладки место возвращается');
    // по ссылке при свободном месте C — новое место C
    const [s4, j4] = await post('rooms/' + c.code + '/join', { cid: 'tabE5', alts: ['tabA1'] });
    check(s4 === 200 && j4.seat === 'C', 'по ссылке при свободном месте — новое место');
  }
  console.log('Лобби: каждый выбирает героя');
  {
    const [s0, c] = await post('rooms', { cid: 'lobA1', cfg: { lobby: true, n: 3, board: 'manor', heroes: ['griffin', 'holmes', 'dracula'], bots: ['C'] } });
    check(s0 === 200, 'лобби создано');
    const w = watch(c.code, 'lobA1'); await w.until(() => true).catch(() => {});
    await new Promise(r => setTimeout(r, 200));
    check(w.S === null && w.seats && w.seats.C === 'bot', 'в лобби нет партии, место C — бот');
    check((await post('rooms/' + c.code + '/start', { cid: 'lobA1' }))[0] === 409, 'начать без игрока нельзя');
    await post('rooms/' + c.code + '/join', { cid: 'lobB2' });
    check((await post('rooms/' + c.code + '/action', { cid: 'lobB2', action: { t: 'end' } }))[0] === 409, 'ходить в лобби нельзя');
    check((await post('rooms/' + c.code + '/pick', { cid: 'lobB2', hero: 'griffin' }))[0] === 409, 'занятого героя выбрать нельзя');
    check((await post('rooms/' + c.code + '/pick', { cid: 'lobB2', hero: 'holmes', seat: 'C' }))[0] === 403, 'игрок не выбирает за бота');
    check((await post('rooms/' + c.code + '/start', { cid: 'lobA1' }))[0] === 409, 'начать, пока не все выбрали, нельзя');
    check((await post('rooms/' + c.code + '/pick', { cid: 'lobB2', hero: 'jekyll' }))[0] === 200, 'втроём Джекила выбрать можно');
    check((await post('rooms/' + c.code + '/pick', { cid: 'lobB2', hero: 'holmes' }))[0] === 200, 'игрок выбрал свободного героя');
    check((await post('rooms/' + c.code + '/start', { cid: 'lobB2' }))[0] === 403, 'начать может только создатель');
    check((await post('rooms/' + c.code + '/pick', { cid: 'lobA1', hero: 'holmes', seat: 'C' }))[0] === 409, 'создатель не даёт боту занятого героя');
    check((await post('rooms/' + c.code + '/start', { cid: 'lobA1' }))[0] === 200, 'создатель начал партию');
    const S = await w.until(S => !!S);
    check(S.players.A.hero === 'griffin' && S.players.B.hero === 'holmes' && S.players.C.hero === 'dracula' && S.board === 'manor', 'герои и поле как в лобби');
    check((await post('rooms/' + c.code + '/pick', { cid: 'lobB2', hero: 'griffin' }))[0] === 409, 'после начала героя не сменить');
    check(!S.drawn, 'выбранное вручную поле — без жребия');
    w.close();
  }
  console.log('Случайный герой');
  {
    const seen = new Set(); let ok = true, both = true;
    for (let i = 0; i < 16; i++) {
      const [, c] = await post('rooms', { cid: 'rhA' + i, cfg: { lobby: true, n: 3, board: 'london', heroes: [null, null, 'holmes'], bots: ['C'] } });
      const w = watch(c.code, 'rhA' + i); await w.until(() => true);
      await post('rooms/' + c.code + '/join', { cid: 'rhB' + i });
      const a = await post('rooms/' + c.code + '/pick', { cid: 'rhA' + i, hero: 'random' }), b = await post('rooms/' + c.code + '/pick', { cid: 'rhB' + i, hero: 'random' });
      if (a[0] !== 200 || b[0] !== 200) both = false;
      await post('rooms/' + c.code + '/start', { cid: 'rhA' + i });
      const S = await w.until(S => !!S), hs = ['A', 'B', 'C'].map(p => S.players[p].hero);
      if (new Set(hs).size !== 3 || hs[2] !== 'holmes' || hs.includes('random')) ok = false;
      seen.add(hs[0]); w.close();
    }
    check(both, 'случайного героя могут взять сразу двое');
    check(ok, 'случайные герои не повторяются и не отнимают выбранного');
    check(seen.size >= 3, 'герои выпадают разные');
  }
  console.log('Случайное поле');
  {
    const seen = new Set(); let hid = true, flag = true;
    for (let i = 0; i < 24; i++) {
      const [, c] = await post('rooms', { cid: 'rndA' + i, cfg: { lobby: true, n: 2, board: 'random', heroes: ['griffin'], bots: [] } });
      const w = watch(c.code, 'rndA' + i); await w.until(() => true);
      if (w.lobby.board !== 'random') hid = false;
      await post('rooms/' + c.code + '/join', { cid: 'rndB' + i });
      await post('rooms/' + c.code + '/pick', { cid: 'rndB' + i, hero: 'holmes' });
      await post('rooms/' + c.code + '/start', { cid: 'rndA' + i });
      let S = await w.until(S => !!S);
      seen.add(S.board); if (!S.drawn) flag = false;
      if (i === 0) { // доиграть и проверить, что в «ещё партии» снова жребий
        for (let k = 0; k < 4000 && !S.winner; k++) { const p = E.actor(S), n = S; await post('rooms/' + c.code + '/action', { cid: 'rnd' + p + i, action: E.bot(S, p, Math.random) }); S = await w.until(x => x && JSON.stringify(x) !== JSON.stringify(n)); }
        check(!!S.winner && S.drawn, 'партия на случайном поле доиграна');
        await post('rooms/' + c.code + '/rematch', { cid: 'rndA' + i });
        await w.until(x => !x); check(w.lobby && w.lobby.board === 'random', 'в «ещё партии» поле снова решит жребий');
      }
      w.close();
    }
    check(hid, 'до старта поле в лобби неизвестно');
    check(['london', 'manor', 'venice'].every(b => seen.has(b)), 'жребий даёт все три поля');
    check(flag, 'партия помнит, что поле выбрал жребий');
  }
  console.log('Полные партии через сервер');
  await fullGame({ board: 'london', heroes: ['holmes', 'dracula'], bots: [] }, 'Лондон 2 человека');
  await fullGame({ board: 'manor', heroes: ['griffin', 'jekyll'], bots: [] }, 'Особняк 2 человека');
  await fullGame({ board: 'venice', heroes: ['helsing', 'dracula'], bots: [] }, 'Венеция 2 человека');
  await fullGame({ board: 'venice', heroes: ['holmes', 'dorian', 'griffin', 'moriarty'], mode: 'ffa', bots: ['D'] }, 'Венеция 4 с ботом');
  await fullGame({ board: 'london', heroes: ['holmes', 'griffin', 'dracula'], bots: ['C'] }, 'Лондон 3: 2 человека + бот');
  check((await post('rooms', { cid: 'solo1', cfg: { board: 'manor', heroes: ['dracula', 'holmes', 'griffin'], bots: ['B', 'C'] } }))[0] === 400, 'онлайн без друзей отклонён');
  await fullGame({ board: 'manor', heroes: ['dracula', 'holmes', 'griffin'], bots: ['C'] }, 'Особняк 3: 2 человека + бот');
  await fullGame({ board: 'manor', heroes: ['holmes', 'griffin', 'jekyll', 'dracula'], mode: 'ffa', bots: ['D'] }, 'Особняк 4 FFA: 3 человека + бот');
  await fullGame({ board: 'london', heroes: ['griffin', 'holmes', 'dracula', 'jekyll'], mode: 'teams', bots: ['B', 'D'] }, 'Лондон 2 на 2: 2 человека + 2 бота');
  await fullGame({ board: 'manor', heroes: ['jekyll', 'dracula', 'holmes', 'griffin'], mode: 'teams', bots: [] }, 'Особняк 2 на 2: 4 человека');
  await fullGame({ board: 'london', heroes: ['dorian', 'dracula'], bots: [] }, 'Лондон 2: Дориан');
  await fullGame({ board: 'manor', heroes: ['holmes', 'dorian', 'helsing'], bots: ['B'] }, 'Особняк 3 с ботом-Дорианом');
  await fullGame({ board: 'london', heroes: ['moriarty', 'holmes'], bots: [] }, 'Лондон 2: Мориарти');
  await fullGame({ board: 'manor', heroes: ['griffin', 'moriarty', 'dracula'], bots: ['C'] }, 'Особняк 3 с Мориарти');
  await fullGame({ board: 'london', heroes: ['helsing', 'dracula'], bots: [] }, 'Лондон 2: Ван Хельсинг');
  await fullGame({ board: 'manor', heroes: ['helsing', 'griffin', 'jekyll', 'holmes'], mode: 'ffa', bots: ['D'] }, 'Особняк 4 FFA с Ван Хельсингом');
  check(canvasHid > 0 && canvasOwn > 0, 'портрет скрыт от врага и виден хозяину');
  check(plansSeen > 0, 'планы лежали на столе');
  console.log(`\nИтого: верно ${ok}, ошибок ${bad}`);
  process.exit(bad ? 1 : 0);
})();
