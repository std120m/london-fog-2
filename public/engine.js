// Движок правил «Лондонский туман» — общий для страницы и симуляции баланса.
(function (root) {
  'use strict';

  // ---------- Поле: «Туманный Лондон» ----------
  // Одна большая карта по картинке img/board.webp (1536×1024), 6 зон. Клетка на стыке зон принадлежит всем им.
  // Дороги образуют кольца, тупиков нет; берега Темзы связаны двумя мостами.
  const W = 1536, H = 1024;
  const ZONES = {
    park:     { name: 'Гайд-парк', color: '#5cb85a' },
    market:   { name: 'Рыночная площадь', color: '#e8b53a' },
    church:   { name: 'Приход Св. Луки', color: '#9a72d6' },
    cemetery: { name: 'Старое кладбище', color: '#3fb0a6' },
    slums:    { name: 'Трущобы', color: '#e0587f' },
    docks:    { name: 'Доки', color: '#e2733a' },
  };
  const NAMED = {
    P0: [80, 60, ['park']], P1: [300, 45, ['park']], P2: [505, 95, ['park', 'market']], P3: [95, 215, ['park']],
    P4: [400, 200, ['park']], P5: [240, 300, ['park']], P6: [505, 320, ['park', 'market']],
    M0: [660, 95, ['market']], M1: [590, 215, ['market']], M2: [760, 255, ['market']], M3: [905, 150, ['market', 'church']],
    M4: [700, 305, ['market']], M5: [950, 320, ['market', 'church']],
    C0: [1030, 70, ['church']], C1: [1250, 90, ['church']], C2: [1450, 60, ['church']], C3: [1150, 300, ['church']], C4: [1400, 260, ['church']],
    BL: [415, 445, ['park', 'cemetery', 'slums']], BR: [1235, 435, ['church', 'docks']],
    G0: [170, 520, ['cemetery']], G1: [110, 720, ['cemetery']], G2: [330, 690, ['cemetery']], G3: [250, 860, ['cemetery']],
    GS: [440, 560, ['cemetery', 'slums']], GS2: [440, 880, ['cemetery', 'slums']],
    S0: [650, 565, ['slums']], S1: [580, 760, ['slums']], S2: [790, 720, ['slums']], S3: [660, 950, ['slums']],
    SD: [870, 570, ['slums', 'docks']], SD2: [880, 940, ['slums', 'docks']],
    D0: [1110, 560, ['docks']], D1: [1290, 560, ['docks']], D2: [1300, 760, ['docks']], D3: [1450, 960, ['docks']], D4: [1100, 930, ['docks']],
  };
  const NAMED_EDGES = 'P0-P1 P1-P2 P0-P3 P3-P5 P5-P6 P6-P4 P4-P1 P2-M0 M0-M3 M0-M1 M1-P6 M1-M2 M2-M3 M2-M4 M4-P6 M4-M5 M5-C3 M3-C0 ' +
    'C0-C1 C1-C2 C1-C3 C2-C4 C3-C4 C3-BR BR-D1 P6-BL BL-GS ' +
    'GS-G0 G0-G1 G1-G3 G3-GS2 G2-G0 G2-G3 GS-S0 GS2-S1 S0-SD S0-S1 S1-S2 S2-SD S1-S3 S3-SD2 S2-SD2 GS2-S3 ' +
    'SD-D0 D0-D1 D1-D2 D2-D3 D3-D4 D4-SD2 D0-D2';
  const KEYS = Object.keys(NAMED), IDX = Object.fromEntries(KEYS.map((k, i) => [k, i]));
  const NODES = KEYS.map((k, i) => ({ id: i, key: k, x: NAMED[k][0], y: NAMED[k][1], zones: NAMED[k][2] }));
  const EDGE_LIST = NAMED_EDGES.trim().split(/\s+/).map(e => e.split('-').map(k => IDX[k]));
  const ADJ = NODES.map(() => []);
  for (const [a, b] of EDGE_LIST) { ADJ[a].push(b); ADJ[b].push(a); }
  // туман накрывает целые зоны и по кругу переходит в соседнюю
  const FOG_PATH = ['park', 'market', 'church', 'docks', 'slums', 'cemetery'];
  const FOG_START = ['church'];
  const BRIDGES = [[IDX.P6, IDX.BL], [IDX.BL, IDX.GS], [IDX.C3, IDX.BR], [IDX.BR, IDX.D1]];
  const START = { holmes: 'P5', watson: 'P0', dracula: 'D2', bride1: 'D1', bride2: 'D4', bride3: 'D3' };
  const BOARD = { w: W, h: H, nodes: NODES, edges: EDGE_LIST, adj: ADJ, zones: ZONES, fogPath: FOG_PATH, bridges: BRIDGES, image: 'img/board.webp', name: 'Туманный Лондон' };

  function dist(a, b) {
    if (a === b) return 0;
    const seen = new Set([a]); let fr = [a], d = 0;
    while (fr.length) {
      d++; const nx = [];
      for (const n of fr) for (const m of ADJ[n]) if (!seen.has(m)) { if (m === b) return d; seen.add(m); nx.push(m); }
      fr = nx;
    }
    return 99;
  }

  // ---------- Герои ----------
  const HEROES = {
    holmes: {
      name: 'Шерлок Холмс', color: '#2f6f8f',
      ability: 'Дедукция. В начале своего хода получите 1 улику (не больше 3). В бою можно тратить улики: каждая даёт +1 к значению вашей карты.',
      fighters: [
        { id: 'holmes', name: 'Холмс', hero: true, hp: 16, speed: 2, ranged: false, start: IDX.P5 },
        { id: 'watson', name: 'Ватсон', hero: false, hp: 8, speed: 2, ranged: true, start: IDX.P0 },
      ],
    },
    dracula: {
      name: 'Граф Дракула', color: '#9b2335',
      ability: 'Жажда крови. Когда Дракула наносит урон в бою, он лечит 1. Три бесплотные невесты сражаются рядом: сквозь них можно проходить.',
      fighters: [
        { id: 'dracula', name: 'Дракула', hero: true, hp: 13, speed: 2, ranged: false, start: IDX.D2 },
        { id: 'bride1', name: 'Алая невеста', hero: false, hp: 2, speed: 2, ranged: false, start: IDX.D1 },
        { id: 'bride2', name: 'Бледная невеста', hero: false, hp: 2, speed: 2, ranged: false, start: IDX.D4 },
        { id: 'bride3', name: 'Тёмная невеста', hero: false, hp: 2, speed: 2, ranged: false, start: IDX.D3 },
      ],
    },
  };

  // who: any | hero | side. type: atk | def | uni | trick
  const CARDS = {
    // Холмс
    cane:      { hero: 'holmes', n: 3, name: 'Удар тростью', type: 'atk', val: 4, who: 'any', text: '' },
    baritsu:   { hero: 'holmes', n: 2, name: 'Барицу', type: 'atk', val: 4, who: 'hero', text: 'Если противник не защищался: +2 к атаке.' },
    shot:      { hero: 'holmes', n: 2, name: 'Армейский револьвер', type: 'atk', val: 3, who: 'side', text: 'После боя возьмите 1 карту.' },
    cool:      { hero: 'holmes', n: 2, name: 'Хладнокровие', type: 'def', val: 4, who: 'any', text: '' },
    retreat:   { hero: 'holmes', n: 2, name: 'Уйти в тень', type: 'def', val: 2, who: 'any', text: 'После боя: +1 улика и возьмите 1 карту.' },
    logic:     { hero: 'holmes', n: 3, name: 'Логический вывод', type: 'uni', val: 2, who: 'any', text: 'После боя: +1 улика.' },
    violin:    { hero: 'holmes', n: 1, name: 'Скрипка на Бейкер-стрит', type: 'trick', val: 0, who: 'hero', text: 'Холмс лечит 2. +1 улика.' },
    informants:{ hero: 'holmes', n: 2, name: 'Нерегулярные части', type: 'trick', val: 0, who: 'any', text: 'Возьмите 2 карты.' },
    ambush:    { hero: 'holmes', n: 1, name: 'Выстрел из засады', type: 'trick', val: 0, who: 'side', target: true, text: 'Ватсон наносит 2 урона бойцу в 2 шагах от себя, не в тумане.' },
    // Дракула
    fangs:     { hero: 'dracula', n: 3, name: 'Клыки', type: 'atk', val: 3, who: 'hero', text: 'Если нанесён урон, жажда крови лечит на 1 больше.' },
    claws:     { hero: 'dracula', n: 2, name: 'Когти', type: 'atk', val: 3, who: 'any', text: '' },
    fogstrike: { hero: 'dracula', n: 2, name: 'Удар из тумана', type: 'atk', val: 3, who: 'any', text: 'Если атакующий стоит в тумане: +2 к атаке.' },
    might:     { hero: 'dracula', n: 1, name: 'Нечеловеческая сила', type: 'atk', val: 4, who: 'hero', text: 'После боя Дракула получает 1 урон.' },
    stone:     { hero: 'dracula', n: 2, name: 'Каменная плоть', type: 'def', val: 3, who: 'any', text: '' },
    mistform:  { hero: 'dracula', n: 1, name: 'Обратиться туманом', type: 'def', val: 0, who: 'hero', text: 'Отменяет весь урон. После боя Дракула переносится в ближайший свободный туман.' },
    servant:   { hero: 'dracula', n: 2, name: 'Объятия невест', type: 'def', val: 2, who: 'any', text: '+2 к защите, если рядом с защитником стоит невеста.' },
    gaze:      { hero: 'dracula', n: 3, name: 'Гипнотический взгляд', type: 'uni', val: 2, who: 'any', text: 'Если при атаке нанесён урон, противник сбрасывает случайную карту.' },
    bats:      { hero: 'dracula', n: 1, name: 'Стая летучих мышей', type: 'trick', val: 0, who: 'hero', text: '1 урон каждому врагу рядом с Дракулой.' },
    nightcall: { hero: 'dracula', n: 1, name: 'Зов ночи', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 1 карту. Дракула перемещается до 4 клеток.' },
  };

  const HAND = 5, ENERGY = 3, MAX_CLUES = 3;
  const COST = { move: 1, attack: 2, trick: 1 };

  // ---------- RNG ----------
  function rnd(s) { // mulberry32, state хранится в s.rng
    let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- Создание партии ----------
  function newGame(opts) {
    const o = Object.assign({ seed: Date.now() >>> 0, A: 'holmes', B: 'dracula', first: null }, opts || {});
    const s = { rng: o.seed >>> 0, players: {}, fighters: {}, fog: FOG_START.slice(), round: 1, log: [], winner: null, seq: 0 };
    for (const p of ['A', 'B']) {
      const hero = o[p];
      const deck = [];
      let k = 0;
      for (const [key, c] of Object.entries(CARDS)) if (c.hero === hero) for (let i = 0; i < c.n; i++) deck.push({ id: p + (k++), k: key });
      shuffle(s, deck);
      s.players[p] = { hero, deck, hand: deck.splice(0, HAND), discard: [], clues: 0 };
      for (const f of HEROES[hero].fighters) s.fighters[f.id] = { id: f.id, owner: p, name: f.name, hero: f.hero, hp: f.hp, max: f.hp, speed: f.speed, ranged: f.ranged, node: f.start, alive: true };
    }
    s.first = o.first || (rnd(s) < 0.5 ? 'A' : 'B');
    s.turn = s.first;
    s.energy = ENERGY;
    s.phase = 'main';
    s.movesThisTurn = 0;
    s.played = 0;
    log(s, `Партия началась. Первым ходит ${HEROES[s.players[s.first].hero].name}.`);
    startTurn(s, true);
    return s;
  }

  function log(s, t) { s.log.push(t); if (s.log.length > 60) s.log.shift(); }
  const other = p => (p === 'A' ? 'B' : 'A');
  const card = c => CARDS[c.k];
  const fightersOf = (s, p) => Object.values(s.fighters).filter(f => f.owner === p && f.alive);
  const heroOf = (s, p) => Object.values(s.fighters).find(f => f.owner === p && f.hero);
  const occupied = (s, n) => Object.values(s.fighters).some(f => f.alive && f.node === n);
  const inFog = (s, n) => NODES[n].zones.some(z => s.fog.includes(z));
  const fogNodes = s => NODES.filter(n => inFog(s, n.id)).map(n => n.id);
  function canUse(c, f) { return c.who === 'any' || (c.who === 'hero' ? f.hero : !f.hero); }

  function startTurn(s, first) {
    const P = s.players[s.turn];
    if (!first) s.energy = ENERGY;
    s.movesThisTurn = 0;
    s.played = 0;
    if (P.hero === 'holmes' && heroOf(s, s.turn).alive && P.clues < MAX_CLUES) P.clues++;
  }

  // ---------- Перемещение ----------
  function reachable(s, fid, speed) {
    const f = s.fighters[fid];
    const sp = speed == null ? f.speed : speed;
    const res = new Set([f.node]);
    let fr = [f.node];
    const seen = new Set([f.node]);
    for (let d = 0; d < sp; d++) {
      const nx = [];
      for (const n of fr) for (const m of ADJ[n]) {
        if (seen.has(m)) continue;
        const occ = Object.values(s.fighters).find(x => x.alive && x.node === m);
        if (occ && occ.owner !== f.owner && !/^bride/.test(occ.id)) continue; // через врагов нельзя, но невесты бесплотны
        seen.add(m); nx.push(m);
        if (!occ) res.add(m);
      }
      fr = nx;
    }
    return [...res];
  }

  function inRange(s, att, def) {
    if (!att.alive || !def.alive || att.owner === def.owner) return false;
    if (ADJ[att.node].includes(def.node)) return true;
    if (att.ranged && !inFog(s, def.node) && dist(att.node, def.node) <= 2) return true;
    return false;
  }

  // ---------- Значения в бою ----------
  function atkValue(s, cb, defCard) {
    const c = CARDS[cb.card.k];
    let v = c.val + (cb.clues || 0);
    if (cb.card.k === 'fogstrike' && inFog(s, s.fighters[cb.att].node)) v += 2;
    if (cb.card.k === 'baritsu' && !defCard) v += 2;
    return v;
  }
  function defValue(s, cb, defCard, clues) {
    if (!defCard) return clues || 0;
    const c = CARDS[defCard.k];
    let v = c.val + (clues || 0);
    if (defCard.k === 'servant') {
      const d = s.fighters[cb.def];
      if (Object.values(s.fighters).some(r => r.alive && /^bride/.test(r.id) && r.id !== d.id && ADJ[d.node].includes(r.node))) v += 2;
    }
    return v;
  }

  function damage(s, f, n, why) {
    if (!f.alive || n <= 0) return;
    f.hp = Math.max(0, f.hp - n);
    log(s, `${f.name} получает ${n} урона${why ? ' (' + why + ')' : ''}. Здоровье: ${f.hp}.`);
    if (f.hp === 0) {
      f.alive = false;
      log(s, `${f.name} выбывает из боя!`);
      if (f.hero) { s.winner = other(f.owner); s.phase = 'over'; log(s, `Победа: ${HEROES[s.players[s.winner].hero].name}!`); }
      
    }
  }
  function heal(s, f, n, why) {
    if (!f || !f.alive) return;
    const was = f.hp; f.hp = Math.min(f.max, f.hp + n);
    if (f.hp > was) log(s, `${f.name} лечит ${f.hp - was}${why ? ' (' + why + ')' : ''}.`);
  }
  function draw(s, p, n) {
    const P = s.players[p];
    for (let i = 0; i < n; i++) {
      if (!P.deck.length) { damage(s, heroOf(s, p), 1, 'колода пуста'); if (s.winner) return; continue; }
      P.hand.push(P.deck.pop());
    }
  }
  function discardCard(s, p, id) {
    const P = s.players[p];
    const i = P.hand.findIndex(c => c.id === id);
    if (i < 0) return null;
    const [c] = P.hand.splice(i, 1); P.discard.push(c);
    if (p === s.turn) s.played = (s.played || 0) + 1;
    return c;
  }

  // ---------- Допустимые действия ----------
  // Кто сейчас принимает решение
  function actor(s) { return s.phase === 'defend' ? s.combat.defPlayer : s.turn; }

  function legal(s, p) {
    const out = [];
    if (s.winner || actor(s) !== p) return out;
    const P = s.players[p];
    if (s.phase === 'defend') {
      const d = s.fighters[s.combat.def];
      out.push({ t: 'defend', card: null, clues: 0 });
      for (const c of P.hand) { const cd = card(c); if ((cd.type === 'def' || cd.type === 'uni') && canUse(cd, d)) out.push({ t: 'defend', card: c.id, clues: 0 }); }
      return out;
    }
    if (s.phase === 'move') {
      for (const fid of s.move.allowed) if (!s.move.moved.includes(fid) && s.fighters[fid].alive)
        for (const n of reachable(s, fid, s.move.speed)) if (n !== s.fighters[fid].node) out.push({ t: 'step', f: fid, to: n });
      out.push({ t: 'endMove' });
      return out;
    }
    // main
    if (s.energy >= COST.move) out.push({ t: 'move' });
    if (s.energy >= COST.attack) {
      for (const a of fightersOf(s, p)) for (const d of fightersOf(s, other(p))) if (inRange(s, a, d))
        for (const c of P.hand) { const cd = card(c); if ((cd.type === 'atk' || cd.type === 'uni') && canUse(cd, a)) out.push({ t: 'attack', f: a.id, target: d.id, card: c.id, clues: 0 }); }
    }
    if (s.energy >= COST.trick) {
      for (const c of P.hand) {
        const cd = card(c); if (cd.type !== 'trick') continue;
        const user = fightersOf(s, p).find(f => canUse(cd, f)); if (!user) continue;
        if (cd.target) { for (const t of trickTargets(s, c.k, user)) out.push({ t: 'trick', card: c.id, target: t }); }
        else out.push({ t: 'trick', card: c.id });
      }
    }
    out.push({ t: 'end' });
    return out;
  }

  function trickTargets(s, k, user) {
    if (k === 'ambush') return fightersOf(s, other(user.owner)).filter(d => !inFog(s, d.node) && dist(user.node, d.node) <= 2).map(d => d.id);
    return [];
  }

  // ---------- Применение действия (мутирует s) ----------
  function apply(s, p, a) {
    if (s.winner) throw new Error('Партия окончена');
    if (actor(s) !== p) throw new Error('Сейчас не ваше решение');
    const P = s.players[p];
    s.seq++;
    switch (a.t) {
      case 'move': {
        need(s.phase === 'main' && s.energy >= COST.move, 'Нет энергии');
        s.energy -= COST.move; s.movesThisTurn++;
        s.phase = 'move'; s.move = { allowed: fightersOf(s, p).map(f => f.id), moved: [], speed: null };
        break;
      }
      case 'step': {
        need(s.phase === 'move' && s.move.allowed.includes(a.f) && !s.move.moved.includes(a.f), 'Этот боец уже ходил');
        need(reachable(s, a.f, s.move.speed).includes(a.to), 'Туда не дойти');
        const f = s.fighters[a.f]; f.node = a.to; s.move.moved.push(a.f); log(s, `${f.name} перемещается.`);
        if (s.move.moved.length >= s.move.allowed.filter(id => s.fighters[id].alive).length) s.phase = 'main';
        break;
      }
      case 'endMove': { need(s.phase === 'move', ''); s.phase = 'main'; break; }
      case 'attack': {
        need(s.phase === 'main' && s.energy >= COST.attack, 'Нужно 2 энергии');
        const att = s.fighters[a.f], def = s.fighters[a.target];
        need(att && att.owner === p && def && inRange(s, att, def), 'Цель вне досягаемости');
        const c = P.hand.find(x => x.id === a.card); need(c, 'Нет карты');
        const cd = card(c); need((cd.type === 'atk' || cd.type === 'uni') && canUse(cd, att), 'Эта карта не для атаки этим бойцом');
        const clues = Math.max(0, Math.min(a.clues | 0, P.clues));
        P.clues -= clues;
        P.hand.splice(P.hand.indexOf(c), 1);
        s.energy -= COST.attack;
        s.combat = { att: att.id, def: def.id, card: c, clues, attPlayer: p, defPlayer: other(p) };
        s.phase = 'defend';
        log(s, `${att.name} атакует бойца ${def.name}.`);
        break;
      }
      case 'defend': {
        need(s.phase === 'defend', '');
        let dc = null;
        if (a.card) {
          dc = P.hand.find(x => x.id === a.card); need(dc, 'Нет карты');
          const cd = card(dc); need((cd.type === 'def' || cd.type === 'uni') && canUse(cd, s.fighters[s.combat.def]), 'Эта карта не для защиты');
          P.hand.splice(P.hand.indexOf(dc), 1);
        }
        const clues = Math.max(0, Math.min(a.clues | 0, P.clues)); P.clues -= clues;
        resolveCombat(s, dc, clues);
        break;
      }
      case 'trick': {
        need(s.phase === 'main' && s.energy >= COST.trick, 'Нет энергии');
        const c = P.hand.find(x => x.id === a.card); need(c, 'Нет карты');
        const cd = card(c); need(cd.type === 'trick', '');
        const user = fightersOf(s, p).find(f => canUse(cd, f)); need(user, 'Некому сыграть эту карту');
        if (cd.target) need(trickTargets(s, c.k, user).includes(a.target), 'Неверная цель');
        discardCard(s, p, c.id); s.energy -= COST.trick;
        log(s, `${HEROES[P.hero].name} играет «${cd.name}».`);
        trick(s, p, c.k, user, a);
        break;
      }
      case 'end': { need(s.phase === 'main', ''); endTurn(s); break; }
      default: throw new Error('Неизвестное действие');
    }
    return s;
  }
  function need(c, m) { if (!c) throw new Error(m || 'Нельзя'); }

  function trick(s, p, k, user, a) {
    const P = s.players[p];
    if (k === 'violin') { heal(s, user, 2); if (P.clues < MAX_CLUES) P.clues++; }
    if (k === 'informants') draw(s, p, 2);
    if (k === 'ambush') damage(s, s.fighters[a.target], 2, 'выстрел из засады');
    if (k === 'bats') for (const d of fightersOf(s, other(p))) if (ADJ[user.node].includes(d.node)) damage(s, d, 1, 'летучие мыши');
    if (k === 'nightcall') { draw(s, p, 1); if (!s.winner) { s.phase = 'move'; s.move = { allowed: [user.id], moved: [], speed: 4 }; } }
  }

  function resolveCombat(s, dc, dclues) {
    const cb = s.combat;
    const ap = cb.attPlayer, dp = cb.defPlayer;
    const att = s.fighters[cb.att], def = s.fighters[cb.def];
    const av = atkValue(s, cb, dc);
    const dv = defValue(s, cb, dc, dclues);
    const ac = CARDS[cb.card.k], dcd = dc ? CARDS[dc.k] : null;
    cb.reveal = { id: s.seq, att: cb.att, target: cb.def, atk: cb.card, def: dc, av, dv, aClues: cb.clues, dClues: dclues, dmg: 0 };
    log(s, `Вскрытие: «${ac.name}» (${av}) против ${dcd ? '«' + dcd.name + '» (' + dv + ')' : 'пустой защиты' + (dv ? ' (' + dv + ')' : '')}.`);
    let dmg = Math.max(0, av - dv);
    if (dc && dc.k === 'mistform') dmg = 0;
    cb.reveal.dmg = dmg;
    damage(s, def, dmg);
    // после боя
    if (!s.winner) {
      if (dmg > 0 && att.id === 'dracula') heal(s, att, cb.card.k === 'fangs' ? 2 : 1, 'жажда крови');
      const after = (c, p, f) => {
        if (!c) return;
        const Pp = s.players[p];
        if (c.k === 'logic' && Pp.clues < MAX_CLUES) Pp.clues++;
        if (c.k === 'retreat') { if (Pp.clues < MAX_CLUES) Pp.clues++; draw(s, p, 1); }
        if (c.k === 'shot') draw(s, p, 1);
        if (c.k === 'might') damage(s, f, 1, 'цена силы');
        if (c.k === 'gaze' && f === att && dmg > 0) {
          const H = s.players[dp].hand;
          if (H.length) { const i = Math.floor(rnd(s) * H.length); const [x] = H.splice(i, 1); s.players[dp].discard.push(x); log(s, `Гипноз: сброшена карта «${CARDS[x.k].name}».`); }
        }
        if (c.k === 'mistform' && def.alive) {
          const free = fogNodes(s).filter(n => !occupied(s, n) || n === def.node).sort((x, y) => dist(def.node, x) - dist(def.node, y));
          if (free.length) { def.node = free[0]; log(s, 'Дракула рассеивается и возникает в тумане.'); }
        }
      };
      after(cb.card, ap, att);
      if (!s.winner) after(dc, dp, def);
    }
    s.players[ap].discard.push(cb.card);
    if (dc) s.players[dp].discard.push(dc);
    s.lastCombat = cb.reveal;
    s.combat = null;
    if (!s.winner) s.phase = 'main';
  }

  function endTurn(s) {
    const p = s.turn;
    const P = s.players[p];
    if (P.hand.length < HAND) draw(s, p, HAND - P.hand.length);
    else if (!s.played && s.round >= 12 && P.hand.length) { // затянувшаяся партия: рука полная и за ход не сыграно ни одной карты — старая уходит в сброс
      const old = P.hand.shift(); P.discard.push(old);
      log(s, `${HEROES[P.hero].name}: за ход не сыграно ни одной карты, «${CARDS[old.k].name}» уходит в сброс.`);
      draw(s, p, 1);
    }
    if (s.winner) return;
    s.turn = other(p);
    if (s.turn === s.first) { // круг завершён — туман дрейфует
      s.round++;
      s.fog = s.fog.map(z => FOG_PATH[(FOG_PATH.indexOf(z) + 1) % FOG_PATH.length]);
      log(s, `Раунд ${s.round}. Туман ползёт дальше: ${s.fog.map(z => ZONES[z].name).join(" и ")}.`);
    }
    s.phase = 'main';
    startTurn(s, false);
  }

  // ---------- Бот ----------
  function bot(s, p, R) {
    R = R || Math.random;
    const P = s.players[p];
    const enemy = other(p);
    const eh = heroOf(s, enemy);
    const L = legal(s, p);
    if (!L.length) return null;
    if (s.phase === 'defend') {
      const d = s.fighters[s.combat.def];
      let best = null, bv = -1;
      for (const a of L) {
        if (!a.card) continue;
        const v = a.card ? defValue(s, s.combat, P.hand.find(c => c.id === a.card), 0) + (P.hand.find(c => c.id === a.card).k === 'mistform' ? 4 : 0) : 0;
        if (v > bv) { bv = v; best = a; }
      }
      const res = best ? Object.assign({}, best) : { t: 'defend', card: null, clues: 0 };
      if (P.clues >= 2 || (P.clues && d.hp <= 5)) res.clues = d.hero ? P.clues : 1;
      return res;
    }
    if (s.phase === 'move') {
      for (const fid of s.move.allowed) {
        if (s.move.moved.includes(fid) || !s.fighters[fid].alive) continue;
        const f = s.fighters[fid];
        const targets = fightersOf(s, enemy);
        const score = n => {
          const dh = dist(n, eh.node);
          let sc = f.ranged ? -Math.abs(dh - 2) * 2 - (dh === 1 ? 2 : 0) : -dh * 2;
          if (!f.ranged) sc -= Math.min(...targets.map(t => dist(n, t.node))) * 0.5;
          if (inFog(s, n) && P.hero === 'dracula') sc += 0.8;
          if (inFog(s, n) && f.ranged) sc += 0.3;
          return sc + R() * 0.1;
        };
        const opts = reachable(s, fid, s.move.speed);
        let bn = f.node, bs = score(f.node);
        for (const n of opts) { const sc = score(n); if (sc > bs) { bs = sc; bn = n; } }
        if (bn !== f.node) return { t: 'step', f: fid, to: bn };
        // не двигается — отмечаем через следующий шаг
      }
      return { t: 'endMove' };
    }
    // main
    const tricks = L.filter(a => a.t === 'trick');
    const pick = k => tricks.find(a => P.hand.find(c => c.id === a.card).k === k);
    const mh = heroOf(s, p);
    if (pick('violin') && mh.max - mh.hp >= 2) return pick('violin');
    const amb = tricks.filter(a => P.hand.find(c => c.id === a.card).k === 'ambush');
    if (amb.length) return amb.find(a => a.target === eh.id) || amb[0];
    if (pick('bats') && fightersOf(s, enemy).some(d => ADJ[mh.node].includes(d.node))) return pick('bats');
    const atks = L.filter(a => a.t === 'attack');
    if (atks.length) {
      let best = null, bv = -1;
      for (const a of atks) {
        const c = P.hand.find(x => x.id === a.card);
        let v = CARDS[c.k].val;
        if (c.k === 'fogstrike' && inFog(s, s.fighters[a.f].node)) v += 2;
        if (c.k === 'baritsu') v += 1;
        if (CARDS[c.k].type === 'uni') v -= 0.5;
        const t = s.fighters[a.target];
        v += t.hero ? 3 : (t.hp <= CARDS[c.k].val ? 1 : -1);
        if (v > bv) { bv = v; best = a; }
      }
      const res = Object.assign({}, best);
      if (P.clues && (P.clues >= 2 || s.fighters[res.target].hp <= 4)) res.clues = P.clues >= 3 ? 2 : 1;
      return res;
    }
    if (pick('informants') && P.hand.length <= 4) return pick('informants');
    if (s.movesThisTurn < 2 && L.some(a => a.t === 'move')) {
      // двигаемся, только если кто-то из бойцов не на позиции
      const anyAway = fightersOf(s, p).some(f => !fightersOf(s, enemy).some(d => inRange(s, f, d)));
      if (anyAway) {
        if (s.movesThisTurn === 0 && pick('nightcall') && dist(mh.node, eh.node) > 2) return pick('nightcall');
        return { t: 'move' };
      }
    }
    return { t: 'end' };
  }

  const api = { BOARD, HEROES, CARDS, HAND, ENERGY, COST, MAX_CLUES, newGame, legal, apply, bot, actor, reachable, inRange, dist, inFog, fogNodes, trickTargets, canUse, other, heroOf, fightersOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
