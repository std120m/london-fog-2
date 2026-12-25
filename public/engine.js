// Движок правил «Лондонский туман» — общий для страницы, сервера и симуляции баланса.
(function (root) {
  'use strict';

  // ---------- Поля ----------
  // Клетка на стыке зон принадлежит всем им. starts — стартовые углы: [герой, помощник1, помощник2, помощник3].
  // newSlots[n] — то же, если за столом есть новый герой (Хельсинг, Мориарти, Дориан); партии четырёх первых героев не меняются.
  // seatSlots[n] — какой угол занимает каждое место (A, B, C, D) в партии на n игроков.
  function makeBoard(d) {
    const KEYS = Object.keys(d.named), IDX = Object.fromEntries(KEYS.map((k, i) => [k, i]));
    const nodes = KEYS.map((k, i) => ({ id: i, key: k, x: d.named[k][0], y: d.named[k][1], zones: d.named[k][2] }));
    const pair = s => s.trim().split(/\s+/).filter(Boolean).map(e => e.split('-').map(k => { if (!(k in IDX)) throw new Error('Нет клетки ' + k); return IDX[k]; }));
    const edges = pair(d.edges);
    const links = (d.links || []).map(l => Object.assign({}, l, { a: IDX[l.a], b: IDX[l.b] }));
    for (const l of links) edges.push([l.a, l.b]);
    const adj = nodes.map(() => []);
    for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
    const D = nodes.map((_, a) => { const r = nodes.map(() => 99); r[a] = 0; let fr = [a], k = 0; while (fr.length) { k++; const nx = []; for (const n of fr) for (const m of adj[n]) if (r[m] === 99 && m !== a) { r[m] = k; nx.push(m); } fr = nx; } return r; });
    const secret = new Set(links.filter(l => l.heroOnly).flatMap(l => [l.a + '-' + l.b, l.b + '-' + l.a]));
    return {
      id: d.id, name: d.name, w: d.w, h: d.h, image: d.image, zones: d.zones, nodes, edges, adj, D, idx: IDX,
      links, secret, fogPath: d.fogPath, fogStart: d.fogStart, fogStartMany: d.fogStartMany || d.fogStart, fogName: d.fogName || 'туман', labels: d.labels || {}, seals: d.seals || {}, walls: !!d.walls,
      outdoor: new Set(d.outdoor || Object.keys(d.zones)),
      bridges: (d.bridges || []).map(([a, b]) => [IDX[a], IDX[b]]),
      starts: d.starts.map(s => s.map(k => IDX[k])), seatSlots: d.seatSlots, newSlots: d.newSlots, teamSlots: d.teamSlots, heroSlots: d.heroSlots, heroInit: d.heroInit,
    };
  }

  // «Туманный Лондон»: картинка img/board.webp (1536×1024), 6 зон, дороги образуют кольца, берега Темзы связаны двумя мостами.
  const LONDON = makeBoard({
    id: 'london', name: 'Туманный Лондон', w: 1536, h: 1024, image: 'img/board.webp',
    zones: {
      park:     { name: 'Гайд-парк', color: '#5cb85a' },
      market:   { name: 'Рыночная площадь', color: '#e8b53a' },
      church:   { name: 'Приход Св. Луки', color: '#9a72d6' },
      cemetery: { name: 'Старое кладбище', color: '#3fb0a6' },
      slums:    { name: 'Трущобы', color: '#e0587f' },
      docks:    { name: 'Доки', color: '#e2733a' },
    },
    named: {
      P0: [80, 60, ['park']], P1: [300, 45, ['park']], P2: [505, 95, ['park', 'market']], P3: [95, 215, ['park']],
      P4: [400, 200, ['park']], P5: [240, 300, ['park']], P6: [505, 320, ['park', 'market']],
      M0: [660, 95, ['market']], M1: [590, 215, ['market']], M2: [782, 237, ['market']], M3: [905, 150, ['market', 'church']],
      M4: [678, 323, ['market']], M5: [950, 320, ['market', 'church']],
      C0: [1030, 70, ['church']], C1: [1250, 90, ['church']], C2: [1450, 60, ['church']], C3: [1150, 300, ['church']], C4: [1400, 260, ['church']],
      BL: [413, 436, ['park', 'cemetery', 'slums']], BR: [1235, 435, ['church', 'docks']],
      G0: [170, 520, ['cemetery']], G1: [110, 720, ['cemetery']], G2: [330, 690, ['cemetery']], G3: [250, 860, ['cemetery']],
      GS: [442, 569, ['cemetery', 'slums']], GS2: [440, 880, ['cemetery', 'slums']],
      S0: [650, 565, ['slums']], S1: [580, 760, ['slums']], S2: [790, 720, ['slums']], S3: [660, 950, ['slums']],
      SD: [870, 570, ['slums', 'docks']], SD2: [880, 940, ['slums', 'docks']],
      D0: [1110, 560, ['docks']], D1: [1290, 560, ['docks']], D2: [1300, 760, ['docks']], D3: [1450, 960, ['docks']], D4: [1100, 930, ['docks']],
    },
    edges: 'P0-P1 P1-P2 P0-P3 P3-P5 P5-P6 P6-P4 P4-P1 P2-M0 M0-M3 M0-M1 M1-P6 M1-M2 M2-M3 M2-M4 M4-P6 M4-M5 M5-C3 M3-C0 ' +
      'C0-C1 C1-C2 C1-C3 C2-C4 C3-C4 C3-BR BR-D1 P6-BL BL-GS ' +
      'GS-G0 G0-G1 G1-G3 G3-GS2 G2-G0 G2-G3 GS-S0 GS2-S1 S0-SD S0-S1 S1-S2 S2-SD S1-S3 S3-SD2 S2-SD2 GS2-S3 ' +
      'SD-D0 D0-D1 D1-D2 D2-D3 D3-D4 D4-SD2 D0-D2',
    bridges: [['P6', 'BL'], ['BL', 'GS'], ['C3', 'BR'], ['BR', 'D1']],
    fogPath: ['park', 'market', 'church', 'docks', 'slums', 'cemetery'], fogStart: ['church'],
    // углы: 0 парк, 1 доки, 2 приход, 3 кладбище. Партия на двоих — ровно расстановка 1.0.
    // 0–3 — старты 1.0; 4–8 — для 3–4 игроков: герои на равных расстояниях друг от друга
    starts: [['P5', 'P0', 'P3', 'P1'], ['D2', 'D1', 'D4', 'D3'], ['C4', 'C2', 'C1', 'C0'], ['G2', 'G1', 'G3', 'G0'],
      ['G3', 'G2', 'G1', 'GS2'], ['D1', 'D2', 'D0', 'BR'], ['P3', 'P5', 'P0', 'P1'], ['M3', 'M0', 'M2', 'C0'], ['G0', 'G1', 'G2', 'GS']],
    seatSlots: { 2: [0, 1], 3: [5, 0, 2], 4: [4, 6, 7, 5] }, newSlots: { 3: [5, 6, 7], 4: [5, 7, 3, 0] }, teamSlots: [7, 8, 6, 5],
    // вчетвером у каждого героя свой угол и своё место в очереди хода
    heroSlots: { 4: { holmes: 3, dracula: 2, griffin: 1, jekyll: 0 } }, heroInit: { 4: ['holmes', 'griffin', 'dracula', 'jekyll'] },
  });

  // «Особняк»: картинка img/board-manor.webp (1536×1024). Дом — сверху (в нём сумрак), сад — снизу (там туман).
  // Наверху (галерея, кабинет, спальня) — по парадной лестнице, по чёрной лестнице из кухни и по плющу с балкона.
  const MANOR = makeBoard({
    id: 'manor', name: 'Особняк', w: 1536, h: 1024, image: 'img/board-manor.webp', walls: true,
    zones: {
      kitchen:  { name: 'Кухня', color: '#e8b53a' },
      library:  { name: 'Библиотека', color: '#c0733a' },
      hall:     { name: 'Холл', color: '#e0587f' },
      gallery:  { name: 'Галерея', color: '#9a72d6' },
      study:    { name: 'Кабинет', color: '#4fa3d8' },
      bedroom:  { name: 'Спальня', color: '#3fb0a6' },
      conserv:  { name: 'Оранжерея', color: '#9fd25a' },
      maze:     { name: 'Лабиринт', color: '#5cb85a' },
      yard:     { name: 'Двор', color: '#d8cfa0' },
    },
    outdoor: ['maze', 'yard'],
    named: {
      K0: [181, 171, ['kitchen']], K1: [304, 110, ['kitchen']], K2: [428, 166, ['kitchen']],
      W0: [50, 204, ['maze']], W1: [50, 440, ['maze']],
      L0: [150, 320, ['library']], L1: [290, 365, ['library']], L2: [440, 301, ['library']], L3: [419, 436, ['library']],
      H0: [576, 296, ['hall']], H1: [601, 429, ['hall']], H2: [770, 395, ['hall']], H3: [945, 290, ['hall']], H4: [930, 425, ['hall']],
      ST: [770, 258, ['hall', 'gallery']], HP: [776, 551, ['hall', 'yard']],
      GA0: [562, 148, ['gallery']], GA1: [770, 122, ['gallery']], GA2: [957, 150, ['gallery']],
      S0: [1088, 115, ['study']], S1: [1205, 195, ['study']], S2: [1360, 135, ['study']],
      B0: [1090, 300, ['bedroom']], B1: [1329, 329, ['bedroom']], BA: [1461, 296, ['bedroom', 'yard']],
      C0: [1100, 500, ['conserv']], C1: [1280, 500, ['conserv']],
      IV: [1450, 560, ['yard']], F0: [698, 662, ['yard']], F1: [905, 690, ['yard']], F2: [790, 827, ['yard']], GT: [780, 963, ['yard']],
      Y5: [1110, 680, ['yard']], CH: [1310, 805, ['yard']], Y6: [1120, 890, ['yard']], Y7: [1460, 885, ['yard']],
      MZ0: [110, 630, ['maze']], MZ1: [330, 615, ['maze']], MZ2: [565, 637, ['maze']], MZ3: [215, 770, ['maze']],
      MZ4: [449, 756, ['maze']], MZ5: [491, 884, ['maze']], MZ6: [140, 885, ['maze']],
    },
    edges: 'K0-K1 K1-K2 K0-K2 K0-W0 W0-W1 W1-L0 W1-MZ0 K2-H0 L0-L1 L1-L2 L0-L3 L1-L3 L2-L3 L2-K2 L3-H1 ' +
      'H0-H1 H1-H2 H0-H2 H2-H4 H3-H4 H3-H2 H2-ST ST-GA1 H2-HP H4-C0 GA0-GA1 GA1-GA2 GA2-S0 GA2-B0 ' +
      'S0-S1 S1-S2 S0-S2 S1-B0 B0-B1 B1-BA C0-C1 C1-IV C0-Y5 IV-Y7 ' +
      'HP-F0 HP-F1 F0-F2 F1-F2 F2-GT F1-Y5 Y5-CH CH-Y7 CH-Y6 Y6-GT ' +
      'F0-MZ2 MZ0-MZ1 MZ1-MZ2 MZ0-MZ3 MZ1-MZ4 MZ3-MZ4 MZ4-MZ5 MZ3-MZ6 MZ6-MZ5 MZ5-F2',
    links: [
      { a: 'K2', b: 'GA0', kind: 'stairs', name: 'Чёрная лестница' },
      { a: 'BA', b: 'IV', kind: 'ivy', name: 'Плющ под балконом' },
      { a: 'L1', b: 'CH', kind: 'secret', name: 'Потайной ход', heroOnly: true },
    ],
    fogPath: ['hall', 'yard', 'conserv', 'bedroom', 'study', 'gallery', 'kitchen', 'library', 'maze'], fogStart: ['gallery'],
    // углы: 0 кухня, 1 каретный сарай, 2 кабинет, 3 лабиринт
    // 0–3 — старты дуэли и запасные; 4–7 — кухня, кабинет, оранжерея, лабиринт: попарно в 6 шагах (для 3–4 игроков)
    starts: [['K0', 'K1', 'W0', 'K2'], ['CH', 'Y7', 'Y6', 'Y5'], ['S2', 'S1', 'S0', 'B1'], ['MZ3', 'MZ6', 'MZ0', 'MZ4'],
      ['K1', 'K0', 'K2', 'W0'], ['S2', 'S1', 'S0', 'B1'], ['C1', 'C0', 'IV', 'Y5'], ['MZ2', 'MZ1', 'MZ4', 'F0']],
    seatSlots: { 2: [6, 3], 3: [7, 6, 4], 4: [2, 6, 7, 0] }, newSlots: { 3: [5, 1, 3], 4: [3, 1, 4, 2] }, teamSlots: [6, 4, 7, 5],
    heroSlots: { 4: { holmes: 2, dracula: 6, griffin: 7, jekyll: 0 } }, heroInit: { 4: ['holmes', 'griffin', 'dracula', 'jekyll'] },
  });

  // «Венецианский карнавал»: картинка img/board-venice.webp (1536×1024). Вместо тумана — толпа в масках, через каналы возят гондолы.
  // Толпа одна в дуэли и две при 3–4 игроках (fogStartMany): так ровнее шансы героев.
  const VENICE = makeBoard({
    id: 'venice', name: 'Венецианский карнавал', w: 1536, h: 1024, image: 'img/board-venice.webp', fogName: 'толпа',
    zones: {
      cann: { name: 'Каннареджо', color: '#5cb85a' },
      rialto: { name: 'Риальто', color: '#e8b53a' },
      isle: { name: 'Сан-Микеле', color: '#9a72d6' },
      arsenal: { name: 'Арсенал', color: '#e2733a' },
      marco: { name: 'Сан-Марко', color: '#e0587f' },
      polo: { name: 'Сан-Поло', color: '#4fa3d8' },
      dorso: { name: 'Дорсодуро', color: '#3fb0a6' },
    },
    named: {
      A0: [95, 95, ['cann']], A1: [255, 70, ['cann']], A2: [105, 250, ['cann']], A3: [345, 185, ['cann']], A4: [455, 105, ['cann', 'rialto']],
      R0: [665, 85, ['rialto']], R1: [600, 215, ['rialto']], R2: [825, 120, ['rialto']], R3: [800, 305, ['rialto', 'marco']], RB: [632, 400, ['rialto', 'polo']],
      I0: [1010, 130, ['isle']], I1: [1190, 65, ['isle']], I2: [1430, 115, ['isle']], I3: [1330, 250, ['isle']], I4: [1120, 235, ['isle']],
      M0: [990, 332, ['marco']], M1: [855, 455, ['marco']], M2: [975, 455, ['marco']], M3: [890, 625, ['marco']], M4: [1180, 380, ['marco', 'arsenal']], M5: [1085, 660, ['marco', 'arsenal']],
      S0: [1375, 372, ['arsenal']], S1: [1295, 480, ['arsenal']], S2: [1440, 570, ['arsenal']], S3: [1260, 610, ['arsenal']], S4: [1410, 860, ['arsenal']], S5: [1205, 845, ['arsenal']],
      P0: [55, 420, ['polo']], P1: [330, 395, ['polo']], P2: [480, 475, ['polo']], P3: [175, 600, ['polo']], P4: [590, 585, ['polo']], P5: [385, 645, ['polo', 'dorso']],
      D0: [130, 725, ['dorso']], D1: [300, 905, ['dorso']], D2: [465, 830, ['dorso']], D3: [660, 775, ['dorso']], D4: [605, 930, ['dorso']], DB: [862, 800, ['dorso', 'marco']],
    },
    edges: 'A0-A1 A0-A2 A1-A3 A2-A3 A1-A4 A3-A4 A4-R0 A4-R1 R0-R2 R0-R1 R1-R3 R2-R3 R1-RB RB-P2 RB-P4 R3-M0 R3-M1 R2-I0 I0-I1 I1-I2 ' +
      'I2-I3 I3-I4 I4-I0 M0-M4 M0-M2 M1-M2 M1-M3 M3-M5 M4-S1 M4-S0 S0-S1 S0-S2 S1-S3 S2-S3 S2-S4 S4-S5 S3-S5 M5-S3 M5-S5 P0-P1 ' +
      'P1-P2 P0-P3 P1-P3 P3-P5 P2-P5 P4-P5 P3-D0 D0-D1 D1-D2 P5-D2 D3-P4 D1-D4 D3-D4 D4-DB DB-M3 DB-D3',
    links: [
      { a: 'A2', b: 'P0', kind: 'gondola', name: 'Гондола' },
      { a: 'I3', b: 'S0', kind: 'gondola', name: 'Гондола' },
      { a: 'P4', b: 'M1', kind: 'gondola', name: 'Гондола' },
    ],
    labels: { cann: [207, 150], rialto: [725, 185], isle: [1225, 165], arsenal: [1325, 720], marco: [990, 548], polo: [325, 530], dorso: [325, 780] }, // таблички районов
    seals: { cann: [207, 209], rialto: [745, 119], isle: [1225, 224], arsenal: [1325, 780], marco: [990, 608], polo: [318, 590], dorso: [325, 720] }, // медальоны карнавала
    bridges: [['R1', 'RB'], ['RB', 'P2'], ['D4', 'DB'], ['DB', 'M3'], ['R2', 'I0']],
    fogPath: ['cann', 'rialto', 'isle', 'arsenal', 'marco', 'dorso', 'polo'], fogStart: ['cann'], fogStartMany: ['cann', 'marco'],
    // 0–1 дуэль, 2–4 втроём, 5–8 вчетвером (по очереди хода), 9–12 «2 на 2»
    starts: [['I4', 'I0', 'I3', 'R2'],
      ['A0', 'A1', 'A2', 'A3'],
      ['M4', 'M0', 'S0', 'S1'],
      ['A1', 'A0', 'A3', 'A4'],
      ['D3', 'P4', 'D4', 'DB'],
      ['S4', 'S2', 'S0', 'S5'],
      ['P5', 'P2', 'P4', 'RB'],
      ['I2', 'I1', 'I3', 'I0'],
      ['R0', 'R1', 'R2', 'A4'],
      ['A0', 'A1', 'A2', 'A3'],
      ['S4', 'S2', 'S5', 'S3'],
      ['I2', 'I1', 'I3', 'I0'],
      ['D1', 'D0', 'D2', 'D4']],
    seatSlots: { 2: [0, 1], 3: [2, 3, 4], 4: [5, 6, 7, 8] }, newSlots: { 3: [2, 3, 4], 4: [5, 6, 7, 8] }, teamSlots: [9, 10, 11, 12],
  });

  const BOARDS = { london: LONDON, manor: MANOR, venice: VENICE };
  const BOARD = LONDON; // для старого кода
  // 'random' — жребий: поле тянут в самом начале партии, когда герои уже выбраны
  const pickBoard = id => { const all = Object.keys(BOARDS); return id === 'random' ? all[Math.floor(Math.random() * all.length)] : id; };
  const bd = s => BOARDS[s.board || 'london'];
  function dist(a, b, s) { return (s && s.board ? bd(s) : LONDON).D[a][b]; }

  // ---------- Герои ----------
  const HEROES = {
    holmes: {
      name: 'Шерлок Холмс', color: '#2f6f8f',
      ability: 'Дедукция. В начале своего хода получите 1 улику (не больше 3). В бою можно тратить улики: каждая даёт +1 к значению вашей карты.',
      fighters: [
        { id: 'holmes', name: 'Холмс', hero: true, hp: 16, speed: 2, ranged: false },
        { id: 'watson', name: 'Ватсон', hero: false, hp: 8, speed: 2, ranged: true },
      ],
    },
    dracula: {
      name: 'Граф Дракула', color: '#9b2335',
      ability: 'Жажда крови. Когда Дракула наносит урон в бою, он лечит 1. Три бесплотные невесты сражаются рядом: сквозь них можно проходить.',
      fighters: [
        { id: 'dracula', name: 'Дракула', hero: true, hp: 13, speed: 2, ranged: false },
        { id: 'bride1', name: 'Алая невеста', hero: false, hp: 2, speed: 2, ranged: false },
        { id: 'bride2', name: 'Бледная невеста', hero: false, hp: 2, speed: 2, ranged: false },
        { id: 'bride3', name: 'Тёмная невеста', hero: false, hp: 2, speed: 2, ranged: false },
      ],
    },
    griffin: {
      name: 'Человек-невидимка', color: '#3f8f9b',
      ability: 'Невидимость. В начале своего хода Гриффин становится невидимым: его нельзя атаковать издалека и выбирать целью приёмов, а в ближнем бою к его защите +1. Раскрывается до своего хода, если атаковал или получил урон. В тумане его видно, в сумраке — нет.',
      fighters: [{ id: 'griffin', name: 'Гриффин', hero: true, hp: 15, speed: 2, ranged: false }],
    },
    jekyll: {
      name: 'Джекил и Хайд', color: '#7a8f2f',
      ability: 'Двойная природа. Джекил: скорость 2, добирает руку до 6. Хайд: скорость 3, +2 к своим атакам, выстрелы издалека ранят его на 3 меньше. Раз за ход облик можно сменить бесплатно. Раненый в бою Джекил в начале своего хода сам становится Хайдом.',
      fighters: [{ id: 'jekyll', name: 'Джекил', hero: true, hp: 16, speed: 2, ranged: false, forms: true }],
    },
    helsing: {
      name: 'Ван Хельсинг', color: '#a8743a',
      ability: 'Капкан. Раз в ход бесплатно поставьте капкан на свободную клетку в 2 шагах (на поле не больше 3). Враг, вошедший в капкан, останавливается, и в него можно стрелять даже в тумане. Когда враг выбирается, капкан снимается. Ван Хельсинг стреляет на 2 клетки; после выстрела издалека револьвер нужно перезарядить за 1 фонарь. Вплотную он бьёт и без патронов.',
      fighters: [{ id: 'helsing', name: 'Ван Хельсинг', hero: true, hp: 13, speed: 2, ranged: true }],
    },
    moriarty: {
      name: 'Профессор Мориарти', color: '#5b4a8a',
      ability: 'Паутина. Карты-планы кладутся на стол рубашкой вверх за 1 фонарь, не больше двух. План срабатывает сам, когда враг в свой ход выполнит его условие; Мориарти берёт 1 карту. Снайпер стреляет на 2 клетки, а если в этот ход не ходил — на 3.',
      fighters: [
        { id: 'moriarty', name: 'Мориарти', hero: true, hp: 11, speed: 2, ranged: false },
        { id: 'sniper', name: 'Снайпер', hero: false, hp: 5, speed: 2, ranged: true },
        { id: 'strangler', name: 'Душитель', hero: false, hp: 2, speed: 2, ranged: false },
        { id: 'brute', name: 'Громила', hero: false, hp: 3, speed: 2, ranged: false },
      ],
    },
    dorian: {
      name: 'Дориан Грей', color: '#8a6d3b',
      ability: 'Портрет. До начала партии спрячьте портрет на поле: соперники видят только район. Пока он цел, до 2 урона из каждой раны от врага уходит в портрет. Грех (сильные карты) портит портрет, а если его нет — ранит самого Дориана. Враг рядом с портретом находит его и может портить.',
      fighters: [{ id: 'dorian', name: 'Дориан', hero: true, hp: 13, speed: 2, ranged: false }],
    },
  };
  const HERO_IDS = Object.keys(HEROES);

  // who: any | hero | side | jekyll | hyde. type: atk | def | uni | trick
  const CARDS = {
    // Холмс
    cane:      { hero: 'holmes', n: 3, name: 'Удар тростью', type: 'atk', val: 3, who: 'any', text: '' },
    baritsu:   { hero: 'holmes', n: 2, name: 'Барицу', type: 'atk', val: 4, who: 'hero', text: 'Если противник не защищался: +2.' },
    shot:      { hero: 'holmes', n: 2, name: 'Армейский револьвер', type: 'atk', val: 2, who: 'side', text: 'После боя возьмите 1 карту.' },
    cool:      { hero: 'holmes', n: 2, name: 'Хладнокровие', type: 'def', val: 4, who: 'any', text: '' },
    retreat:   { hero: 'holmes', n: 2, name: 'Уйти в тень', type: 'def', val: 2, who: 'any', text: 'После боя: +1 улика и возьмите 1 карту.' },
    logic:     { hero: 'holmes', n: 3, name: 'Логический вывод', type: 'uni', val: 2, who: 'any', text: 'После боя: +1 улика.' },
    violin:    { hero: 'holmes', n: 1, name: 'Скрипка на Бейкер-стрит', type: 'trick', val: 0, who: 'hero', text: 'Холмс лечит 2. +1 улика.' },
    informants:{ hero: 'holmes', n: 2, name: 'Нерегулярные части', type: 'trick', val: 0, who: 'any', text: 'Возьмите 2 карты.' },
    boxing:    { hero: 'holmes', n: 3, name: 'Английский бокс', type: 'atk', val: 2, who: 'any', text: 'Если боец в этот ход не ходил: +2.' },
    disguise:  { hero: 'holmes', n: 2, name: 'Маскировка', type: 'def', val: 2, who: 'hero', text: 'После боя: Холмс отходит до 2 клеток.' },
    toby:      { hero: 'holmes', n: 1, name: 'Ищейка Тоби', type: 'trick', val: 0, who: 'any', text: 'Гриффин виден до конца круга. Нет Гриффина — возьмите 1 карту.' },
    drill:     { hero: 'holmes', n: 2, name: 'Военная выучка', type: 'def', val: 3, who: 'side', text: 'Если рядом с Ватсоном Холмс: +2.' },
    cipher:    { hero: 'holmes', n: 2, name: 'Пляшущие человечки', type: 'trick', val: 0, who: 'any', text: 'Возьмите 1 карту. +1 улика.' },
    deduce:    { hero: 'holmes', n: 2, name: 'Дедукция', type: 'uni', val: 2, who: 'any', text: '' },
    ambush:    { hero: 'holmes', n: 1, name: 'Выстрел из засады', type: 'trick', val: 0, who: 'side', target: true, text: 'Ватсон: 2 урона бойцу в 2 шагах от себя, не в тумане.' },
    // Дракула
    fangs:     { hero: 'dracula', n: 3, name: 'Клыки', type: 'atk', val: 3, who: 'hero', text: 'Если ранили: жажда крови лечит на 1 больше.' },
    claws:     { hero: 'dracula', n: 2, name: 'Когти', type: 'atk', val: 2, who: 'any', text: '' },
    fogstrike: { hero: 'dracula', n: 2, name: 'Удар из тумана', type: 'atk', val: 3, who: 'any', text: 'Если атакующий в тумане: +2.' },
    might:     { hero: 'dracula', n: 1, name: 'Нечеловеческая сила', type: 'atk', val: 4, who: 'hero', text: 'После боя Дракула получает 1 урон.' },
    stone:     { hero: 'dracula', n: 2, name: 'Каменная плоть', type: 'def', val: 3, who: 'any', text: '' },
    mistform:  { hero: 'dracula', n: 1, name: 'Обратиться туманом', type: 'def', val: 0, who: 'hero', text: 'Отменяет весь урон. После боя Дракула уходит в ближайший свободный туман.' },
    servant:   { hero: 'dracula', n: 2, name: 'Объятия невест', type: 'def', val: 2, who: 'any', text: 'Если рядом с защитником невеста: +2.' },
    gaze:      { hero: 'dracula', n: 3, name: 'Гипнотический взгляд', type: 'uni', val: 3, who: 'any', text: 'Если ранили: противник сбрасывает случайную карту.' },
    bats:      { hero: 'dracula', n: 1, name: 'Стая летучих мышей', type: 'trick', val: 0, who: 'hero', text: '1 урон каждому врагу рядом с Дракулой.' },
    nightcall: { hero: 'dracula', n: 1, name: 'Зов ночи', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 1 карту. Дракула идёт до 4 клеток.' },
    bridebite: { hero: 'dracula', n: 3, name: 'Укус невесты', type: 'atk', val: 2, who: 'any', text: 'Если невеста ранила: Дракула лечит 1.' },
    batform:   { hero: 'dracula', n: 2, name: 'Обличье летучей мыши', type: 'atk', val: 5, who: 'hero', text: 'Если Дракула прошёл в этот ход 2+ клетки: +2.' },
    tempest:   { hero: 'dracula', n: 2, name: 'Власть над стихией', type: 'def', val: 2, who: 'any', text: 'Если защитник в тумане: +2.' },
    coffin:    { hero: 'dracula', n: 1, name: 'Сон в гробу', type: 'trick', val: 0, who: 'hero', text: 'Дракула лечит 3 в тумане, иначе 1.' },
    thrall:    { hero: 'dracula', n: 2, name: 'Верный слуга', type: 'trick', val: 0, who: 'any', text: 'Возьмите 2 карты.' },
    darkwill:  { hero: 'dracula', n: 2, name: 'Тёмная воля', type: 'uni', val: 3, who: 'any', text: '' },
    // Человек-невидимка
    void:      { hero: 'griffin', n: 3, name: 'Удар из пустоты', type: 'atk', val: 3, who: 'hero', text: 'Если Гриффин невидим: +2.' },
    poker:     { hero: 'griffin', n: 3, name: 'Кочерга', type: 'atk', val: 4, who: 'hero', text: '' },
    ihand:     { hero: 'griffin', n: 3, name: 'Невидимая рука', type: 'uni', val: 1, who: 'hero', text: 'Если Гриффин невидим: +1.' },
    breath:    { hero: 'griffin', n: 2, name: 'Задержать дыхание', type: 'def', val: 1, who: 'hero', text: 'Если Гриффин невидим: +3.' },
    slip:      { hero: 'griffin', n: 2, name: 'Скользнуть мимо', type: 'def', val: 2, who: 'hero', text: 'После боя: Гриффин отходит на 1 клетку.' },
    haunt:     { hero: 'griffin', n: 1, name: 'Наваждение в Айпинге', type: 'trick', val: 0, who: 'hero', target: true, text: '1 урон бойцу в 2 шагах; хозяин сбрасывает карту наугад.' },
    strip:     { hero: 'griffin', n: 1, name: 'Сбросить одежду', type: 'trick', val: 0, who: 'hero', text: 'После атаки, если здоровья меньше половины: лечит 2 и исчезает до вашего хода.' },
    money:     { hero: 'griffin', n: 2, name: 'Украденные деньги', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 2 карты.' },
    terror:    { hero: 'griffin', n: 1, name: 'Царство террора', type: 'trick', val: 0, who: 'hero', text: 'Следующая атака Гриффина в этот ход: +2.' },
    rock:      { hero: 'griffin', n: 3, name: 'Брошенный камень', type: 'atk', val: 3, who: 'hero', text: 'Атака по врагу в 2 клетках, не в тумане.' },
    madrage:   { hero: 'griffin', n: 2, name: 'Ярость безумца', type: 'atk', val: 3, who: 'hero', text: 'Если Гриффин виден: +2.' },
    bandage:   { hero: 'griffin', n: 2, name: 'Окровавленные бинты', type: 'def', val: 2, who: 'hero', text: 'Если Гриффин виден: +2.' },
    accomplice:{ hero: 'griffin', n: 2, name: 'Тайный сообщник', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 2 карты, сбросьте самую старую в руке.' },
    empty:     { hero: 'griffin', n: 1, name: 'Подножка', type: 'def', val: 2, who: 'hero', text: '' },
    coldcalc:  { hero: 'griffin', n: 2, name: 'Холодный расчёт', type: 'uni', val: 2, who: 'hero', text: '' },
    // Джекил и Хайд
    hcane:     { hero: 'jekyll', n: 2, name: 'Тяжёлая трость', type: 'atk', val: 4, who: 'hyde', text: '' },
    trample:   { hero: 'jekyll', n: 3, name: 'Растоптать', type: 'atk', val: 3, who: 'hyde', text: 'Против помощника: +2 к атаке.' },
    fury:      { hero: 'jekyll', n: 2, name: 'Звериная ярость', type: 'uni', val: 2, who: 'hyde', text: 'Если у Хайда меньше половины здоровья: +2.' },
    facade:    { hero: 'jekyll', n: 3, name: 'Респектабельный фасад', type: 'def', val: 3, who: 'jekyll', text: '' },
    method:    { hero: 'jekyll', n: 2, name: 'Научный метод', type: 'uni', val: 1, who: 'jekyll', text: '+2 в защите. После боя возьмите 1 карту.' },
    will:      { hero: 'jekyll', n: 1, name: 'Завещание', type: 'trick', val: 0, who: 'jekyll', text: 'Джекил лечит 2. Возьмите 1 карту.' },
    elixir:    { hero: 'jekyll', n: 2, name: 'Эликсир', type: 'trick', val: 0, who: 'jekyll', text: 'Джекил становится Хайдом и идёт до 3 клеток.' },
    salt:      { hero: 'jekyll', n: 1, name: 'Белая соль', type: 'trick', val: 0, who: 'any', text: 'Смените облик бесплатно. Возьмите 1 карту.' },
    nightwalk: { hero: 'jekyll', n: 3, name: 'Ночная прогулка', type: 'atk', val: 6, who: 'hyde', text: 'Если рядом с целью нет её союзников: +2.' },
    bloodnight:{ hero: 'jekyll', n: 1, name: 'Кровавая ночь', type: 'atk', val: 4, who: 'hyde', text: 'После боя Хайд получает 1 урон.' },
    friend:    { hero: 'jekyll', n: 2, name: 'Верный друг', type: 'def', val: 2, who: 'jekyll', text: 'После боя возьмите 1 карту.' },
    lab:       { hero: 'jekyll', n: 2, name: 'Лаборатория', type: 'trick', val: 0, who: 'jekyll', text: 'Возьмите 2 карты.' },
    letter:    { hero: 'jekyll', n: 2, name: 'Письмо доктору', type: 'trick', val: 0, who: 'any', text: 'Лечит 1. Смените облик бесплатно (это смена облика за ход).' },
    double:    { hero: 'jekyll', n: 2, name: 'Двойная жизнь', type: 'uni', val: 4, who: 'any', text: '' },
    door:      { hero: 'jekyll', n: 2, name: 'Дверь в переулке', type: 'def', val: 2, who: 'any', text: 'После боя: отойдите до 2 клеток.' },
    // Ван Хельсинг
    revolver:  { hero: 'helsing', n: 2, name: 'Револьвер профессора', type: 'atk', val: 3, who: 'hero', text: '' },
    stake:     { hero: 'helsing', n: 2, name: 'Кол и молоток', type: 'atk', val: 5, who: 'hero', text: 'Только по врагу на соседней клетке.' },
    hknife:    { hero: 'helsing', n: 2, name: 'Охотничий нож', type: 'atk', val: 3, who: 'hero', text: 'Если цель в капкане: +2.' },
    nest:      { hero: 'helsing', n: 3, name: 'Слуги не спасут', type: 'atk', val: 3, who: 'hero', text: 'Если у врага на поле есть помощник: +2.' },
    wary:      { hero: 'helsing', n: 2, name: 'Осторожный охотник', type: 'atk', val: 3, who: 'hero', text: 'После боя: Ван Хельсинг отходит на 1 клетку.' },
    openmind:  { hero: 'helsing', n: 3, name: 'Открытый разум', type: 'uni', val: 2, who: 'hero', text: 'После боя возьмите 1 карту, напарник лечит 2.' },
    crucifix:  { hero: 'helsing', n: 2, name: 'Серебряное распятие', type: 'uni', val: 2, who: 'hero', text: 'В защите от соседнего врага: +2.' },
    garlic:    { hero: 'helsing', n: 3, name: 'В укрытии', type: 'def', val: 3, who: 'hero', text: 'От выстрела издалека: +2.' },
    campfire:  { hero: 'helsing', n: 2, name: 'Венок из чеснока', type: 'def', val: 2, cap: 1, who: 'hero', text: 'Урон не больше 1. После боя соседний атакующий отступает на 1 клетку.' },
    physician: { hero: 'helsing', n: 2, name: 'Опыт врача', type: 'def', val: 2, who: 'hero', text: 'После боя возьмите 1 карту.' },
    satchel:   { hero: 'helsing', n: 1, name: 'Саквояж профессора', type: 'trick', val: 0, who: 'hero', text: 'Ван Хельсинг и его напарник лечат по 2.' },
    telegram:  { hero: 'helsing', n: 2, name: 'Телеграмма в Амстердам', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 2 карты.' },
    timetable: { hero: 'helsing', n: 1, name: 'Расписание поездов', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 1 карту. Ван Хельсинг идёт до 3 клеток.' },
    flowers:   { hero: 'helsing', n: 2, name: 'Расставить капканы', type: 'trick', val: 0, who: 'hero', text: 'Поставьте до 2 капканов в 3 шагах от Ван Хельсинга.' },
    wildrose:  { hero: 'helsing', n: 1, name: 'Стальные челюсти', type: 'trick', val: 0, who: 'hero', text: '1 урон каждому врагу в капкане.' },
    // Профессор Мориарти. type: plan — лежит на столе рубашкой вверх и срабатывает в ход врага
    alley:     { hero: 'moriarty', n: 2, name: 'Засада в переулке', type: 'plan', val: 0, who: 'any', text: 'Враг закончил шаг рядом с вашим подручным: 2 урона этому врагу.' },
    decoy:     { hero: 'moriarty', n: 2, name: 'Подставное лицо', type: 'plan', val: 0, who: 'any', text: 'Враг атакует Мориарти: удар принимает подручный в 3 шагах, они меняются местами.' },
    van:       { hero: 'moriarty', n: 1, name: 'Фургон без кучера', type: 'plan', val: 0, who: 'any', text: 'Вражеский герой прошёл за одно перемещение 2+ клетки: 2 урона ему.' },
    bribe:     { hero: 'moriarty', n: 1, name: 'Подкуп', type: 'plan', val: 0, who: 'any', text: 'Враг сыграл приём: приём не действует, карта и фонарь потеряны.' },
    arson:     { hero: 'moriarty', n: 1, name: 'Поджог', type: 'plan', val: 0, who: 'any', text: 'Враг ранил в бою вашего бойца: 1 урон атакующему, хозяин сбрасывает карту наугад.' },
    airgun:    { hero: 'moriarty', n: 1, name: 'Духовое ружьё', type: 'atk', val: 3, who: 'sniper', text: 'Если цель не на соседней клетке: +1.' },
    bludgeon:  { hero: 'moriarty', n: 4, name: 'Дубинка', type: 'atk', val: 5, who: 'any', text: 'Только по врагу на соседней клетке.' },
    garrote:   { hero: 'moriarty', n: 3, name: 'Удушающий захват', type: 'atk', val: 3, who: 'side', text: 'Только вплотную. Если рядом с целью другой ваш подручный: +2.' },
    sureshot:  { hero: 'moriarty', n: 1, name: 'Выстрел наверняка', type: 'atk', val: 3, who: 'sniper', text: 'Если у цели меньше половины здоровья: +2.' },
    falls:     { hero: 'moriarty', n: 1, name: 'Схватка у водопада', type: 'atk', val: 4, who: 'hero', text: 'Только вплотную. Если ранили: цель и Мориарти получают ещё по 1 урону.' },
    asteroid:  { hero: 'moriarty', n: 2, name: 'Динамика астероида', type: 'uni', val: 2, who: 'any', text: 'После боя возьмите 1 карту.' },
    spider:    { hero: 'moriarty', n: 2, name: 'Паук в паутине', type: 'uni', val: 2, who: 'any', text: '+1 за каждый ваш план на столе.' },
    alibi:     { hero: 'moriarty', n: 3, name: 'Алиби', type: 'def', val: 3, who: 'any', text: '' },
    mutual:    { hero: 'moriarty', n: 2, name: 'Круговая порука', type: 'def', val: 3, who: 'any', text: '+1 за каждого вашего бойца рядом с защитником, не больше +2.' },
    recruit:   { hero: 'moriarty', n: 1, name: 'Вербовка', type: 'trick', val: 0, who: 'hero', text: 'Верните Душителя или Громилу с 2 здоровья рядом с Мориарти. Оба живы — возьмите 1 карту.' },
    agents:    { hero: 'moriarty', n: 1, name: 'Донесения агентов', type: 'trick', val: 0, who: 'any', text: 'Возьмите 2 карты.' },
    visit:     { hero: 'moriarty', n: 2, name: 'Визит с предупреждением', type: 'trick', val: 0, who: 'hero', target: true, text: 'Выберите врага: он сбрасывает карту наугад. Возьмите 1 карту.' },
    // Дориан Грей
    murder:    { hero: 'dorian', n: 2, name: 'Убийство художника', type: 'atk', val: 6, who: 'hero', text: 'Грех: портрет теряет 1.' },
    outburst:  { hero: 'dorian', n: 3, name: 'Порыв ярости', type: 'atk', val: 4, who: 'hero', text: '' },
    smile:     { hero: 'dorian', n: 3, name: 'Обезоруживающая улыбка', type: 'atk', val: 3, who: 'hero', text: 'Текст карты защиты не действует.' },
    infamy:    { hero: 'dorian', n: 2, name: 'Дурная слава', type: 'atk', val: 3, who: 'hero', text: 'Если у портрета 3 прочности или меньше: +2.' },
    youth:     { hero: 'dorian', n: 3, name: 'Вечная молодость', type: 'uni', val: 3, who: 'hero', text: 'После боя: если Дориан один против нескольких героев, он лечит 1.' },
    aphorism:  { hero: 'dorian', n: 3, name: 'Афоризм лорда Генри', type: 'uni', val: 2, who: 'hero', text: 'После боя возьмите 1 карту. Один против нескольких героев — ещё и лечит 1.' },
    manners:   { hero: 'dorian', n: 1, name: 'Безупречные манеры', type: 'def', val: 3, who: 'hero', text: '' },
    boyface:   { hero: 'dorian', n: 3, name: 'Лицо юноши', type: 'def', val: 2, cap: 1, who: 'hero', text: 'Рука врага дрогнет: урон не больше 1.' },
    crowd:     { hero: 'dorian', n: 3, name: 'Сквозь толпу гостей', type: 'def', val: 3, cap: 2, who: 'hero', text: 'Урон не больше 2. После боя: поменяйтесь местами с соседним атакующим.' },
    invite:    { hero: 'dorian', n: 3, name: 'Приглашение на приём', type: 'trick', val: 0, who: 'hero', target: true, text: 'Передвиньте врага в 3 шагах от Дориана на 1–2 клетки.' },
    attic:     { hero: 'dorian', n: 1, name: 'Запертая комната', type: 'trick', val: 0, who: 'hero', text: 'Перенесите портрет до 3 клеток: он снова спрятан.' },
    opium:     { hero: 'dorian', n: 1, name: 'Опиумный притон', type: 'trick', val: 0, who: 'hero', text: 'Дориан лечит 3. Грех: портрет теряет 1.' },
    blackmail: { hero: 'dorian', n: 1, name: 'Письмо Алану Кэмпбеллу', type: 'trick', val: 0, who: 'hero', text: 'Возьмите 2 карты.' },
    yellow:    { hero: 'dorian', n: 1, name: 'Жёлтая книга', type: 'trick', val: 0, who: 'hero', target: true, text: 'Враг в 2 шагах сбрасывает карту наугад, вы берёте 1. Грех: портрет теряет 1.' },
  };

  const HAND = 5, ENERGY = 3, MAX_CLUES = 3;
  // числа новых механик (подобраны симуляцией, tools/tune2.js)
  const RULES = { 
    invDef: 1, voidBonus: 2, ihandBonus: 1, breathBonus: 3, fogReveal: false, hydeAtk: 2, hydeArmor: 0, hydeSpeed: 3, jekyllHand: 1, freeShift: true, trampleBonus: 2, duelCode: false, hydeShot: 3, atkReveal: false, hydeBlind: 1, stripHeal: 2, stripAfter: 'attack', batsSee: true, stripReturn: 'own', placeMin: 0, stripHurt: 'half', seenLap: 'round', calm: 0, slotByOrder: true, cordon: true, cordonDelay: 1, cordonDmg: 2, cordonLeave: 1, cordonSpare: 0.5, cordonBy: 'idle', cordonIdle: 1, heroCorners: true, ban3: [],
    canvasHp: 7, canvasFar: 4, canvasShield: 2, inviteRange: 3, invitePush: 2, spoilHero: 3, spoilSide: 2, spoilShock: 2, atticRange: 3, sniperRange: 3, planMax: 2, planBlind: true, wardMax: 3, wardRange: 2 }; // капканы: сколько на поле и как далеко ставить
  const COST = { move: 1, attack: 2, trick: 1, transform: 1, reload: 1, plan: 1, spoil: 1 };
  const NEW_HEROES = ['helsing', 'moriarty', 'dorian'];
  const SEATS = ['A', 'B', 'C', 'D'];

  // ---------- RNG ----------
  function rnd(s) { // mulberry32, state хранится в s.rng
    let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- Создание партии ----------
  // opts: { seed, board: 'london'|'manor', heroes: ['holmes','dracula',...] | A,B,C,D, mode: 'duel'|'ffa'|'teams', first }

  function newGame(opts) {
    const o = Object.assign({ seed: Date.now() >>> 0, board: 'london', mode: null, first: null }, opts || {});
    let heroes = o.heroes;
    if (!heroes) { heroes = []; for (const p of SEATS) if (o[p]) heroes.push(o[p]); if (!heroes.length) heroes = ['holmes', 'dracula']; }
    const n = heroes.length;
    if (n < 2 || n > 4) throw new Error('Нужно от 2 до 4 игроков');
    if (new Set(heroes).size !== n) throw new Error('Один герой не может играть за двоих');
    for (const h of heroes) if (!HEROES[h]) throw new Error('Нет героя ' + h);
    if (n === 3) for (const h of heroes) if ((RULES.ban3 || []).includes(h)) throw new Error(`${HEROES[h].name} не играет втроём`);
    if (!BOARDS[o.board]) throw new Error('Нет поля ' + o.board);
    const mode = n === 2 ? 'duel' : (o.mode === 'teams' && n === 4 ? 'teams' : 'ffa');
    const order = SEATS.slice(0, n);
    const B = BOARDS[o.board];
    const seatSlots = (heroes.some(h => NEW_HEROES.includes(h)) && B.newSlots[n]) || B.seatSlots[n];
    const s = { rng: o.seed >>> 0, board: o.board, mode, order, team: {}, players: {}, fighters: {}, fog: (n > 2 ? B.fogStartMany : B.fogStart).slice(), round: 1, log: [], winner: null, winners: null, seq: 0, wards: [] };
    order.forEach((p, i) => { s.team[p] = mode === 'teams' ? (i % 2 ? 'B' : 'A') : p; });
    order.forEach((p, i) => {
      const hero = heroes[i];
      const deck = [];
      let k = 0;
      for (const [key, c] of Object.entries(CARDS)) if (c.hero === hero) for (let j = 0; j < c.n; j++) deck.push({ id: p + (k++), k: key });
      shuffle(s, deck);
      s.players[p] = { hero, deck, hand: deck.splice(0, HAND), discard: [], clues: 0, out: false };
      if (hero === 'griffin') s.players[p].seen = false;
      if (hero === 'helsing') s.players[p].loaded = true;
      if (hero === 'moriarty') s.players[p].plans = []; // планы на столе: [{ id, k }], старший первым
      const slot = B.starts[(mode === 'teams' ? B.teamSlots : seatSlots)[i]];
      HEROES[hero].fighters.forEach((f, j) => {
        const F = s.fighters[f.id] = { id: f.id, owner: p, name: f.name, hero: f.hero, hp: f.hp, max: f.hp, speed: f.speed, ranged: f.ranged, node: slot[j], alive: true };
        if (f.forms) F.form = 'jekyll';
      });
    });
    s.first = o.first || order[Math.floor(rnd(s) * n)];
    // 3–4 игрока: углы раздаются по очереди хода — первым выходит тот, кому дальше всех идти до гущи событий
    if (RULES.slotByOrder && n > 2 && mode !== 'teams') {
      const fi = order.indexOf(s.first);
      order.forEach((p, i) => { const slot = B.starts[seatSlots[(i - fi + n) % n]]; let j = 0; for (const f of HEROES[s.players[p].hero].fighters) s.fighters[f.id].node = slot[j++]; });
    }
    // опыт: у каждого героя свой стартовый угол (heroSlots[n][герой])
    // свои углы заданы не для всех героев: если в партии есть новый герой, остаётся общая раздача по очереди хода
    const corners = RULES.heroCorners && B.heroSlots && B.heroSlots[n] && n > 2 && mode !== 'teams' && heroes.every(h => B.heroSlots[n][h] != null);
    if (corners) {
      order.forEach(p => { const slot = B.starts[B.heroSlots[n][s.players[p].hero]]; let j = 0; for (const f of HEROES[s.players[p].hero].fighters) s.fighters[f.id].node = slot[j++]; });
      // и своя очередь хода: герои ходят в порядке heroInit[n]
      if (B.heroInit && B.heroInit[n]) { const I = B.heroInit[n]; s.order = order.slice().sort((a, b) => I.indexOf(s.players[a].hero) - I.indexOf(s.players[b].hero)); s.first = s.order[0]; }
    }
    s.turn = s.first;
    s.energy = ENERGY;
    s.phase = 'main';
    s.movesThisTurn = 0;
    s.played = 0;
    log(s, `Партия началась. Первым ходит ${HEROES[s.players[s.first].hero].name}.`);
    if (n > 2) {
      const nm = q => HEROES[s.players[q].hero].name;
      const seq = s.order.slice(s.order.indexOf(s.first)).concat(s.order.slice(0, s.order.indexOf(s.first))).map(nm).join(' → ');
      const tm = t => order.filter(q => s.team[q] === t).map(q => heroOf(s, q).name).join(' и ');
      const why = mode === 'teams' ? `Команда 1: ${tm('A')}; команда 2: ${tm('B')}. Первого выбрал жребий, команды ходят по очереди.` : corners && B.heroInit && B.heroInit[n] ? 'Вчетвером у каждого героя своё место в очереди и свой угол поля.' : 'Первого выбрал жребий; кто ходит раньше, начинает дальше от остальных.';
      ev(s, 'start', `Порядок хода: ${seq}. ${why}`, order.slice());
    }
    startTurn(s, true);
    const dg = order.find(p => s.players[p].hero === 'dorian');
    if (dg) { s.canvas = { p: dg, node: null, zone: null, hp: RULES.canvasHp, max: RULES.canvasHp, known: false, cleared: [] }; s.phase = 'hide'; s.placer = dg; }
    return s;
  }

  function log(s, t) { s.log.push(t); if (s.log.length > 60) s.log.shift(); }
  // Важные события для всплывашек интерфейса (на игру не влияют): kind, текст, кого касается, кто вызвал
  function ev(s, kind, text, who, extra) {
    if (!s.events) s.events = [];
    s.evN = (s.evN || 0) + 1;
    s.events.push(Object.assign({ n: s.evN, kind, text, who: who || [], by: s.turn, round: s.round }, extra || {}));
    if (s.events.length > 30) s.events.shift();
  }
  const card = c => CARDS[c.k];
  const seatsOf = s => s.order || ['A', 'B'];
  // кто может играть в партии на n игроков: втроём Джекил не играет (в схватке на троих он заметно сильнее остальных)
  const heroesFor = n => (n === 3 ? HERO_IDS.filter(h => !(RULES.ban3 || []).includes(h)) : HERO_IDS);
  const isFoe = (s, p, q) => (s.team ? s.team[p] !== s.team[q] : p !== q);
  // «Соперник» для партии на двоих (старый интерфейс)
  const other = (p, s) => { if (s && s.order && s.order.length > 2) throw new Error('other() только для двоих'); return p === 'A' ? 'B' : 'A'; };
  const fightersOf = (s, p) => Object.values(s.fighters).filter(f => f.owner === p && f.alive && !f.away);
  const foesOf = (s, p) => Object.values(s.fighters).filter(f => f.alive && !f.away && isFoe(s, p, f.owner));
  const heroOf = (s, p) => Object.values(s.fighters).find(f => f.owner === p && f.hero);
  const occupied = (s, n) => Object.values(s.fighters).some(f => f.alive && !f.away && f.node === n);
  const inFog = (s, n) => bd(s).nodes[n].zones.some(z => s.fog.includes(z));
  const fogNodes = s => bd(s).nodes.filter(n => inFog(s, n.id)).map(n => n.id);
  // на улице туман, в доме сумрак, на карнавале толпа
  const outdoorFog = (s, n) => bd(s).nodes[n].zones.some(z => s.fog.includes(z) && bd(s).outdoor.has(z));
  // Гриффина выдаёт подвижная зона (туман или сумрак)
  // fogReveal: true — выдаёт любой туман и сумрак, 'outdoor' — только туман на улице, false — не выдаёт ничего
  const revealFog = (s, n) => (RULES.fogReveal === 'outdoor' ? outdoorFog(s, n) : RULES.fogReveal ? inFog(s, n) : false);
  const fogWord = (b, z) => (BOARDS[b || 'london'].outdoor.has(z) ? BOARDS[b || 'london'].fogName : 'сумрак');
  // ---------- Капканы Ван Хельсинга ----------
  // s.wards: [{ node, p, on }] по порядку постановки; on — враг, который сейчас стоит в капкане
  const wardFor = (s, owner, node) => (s.wards || []).find(w => w.node === node && isFoe(s, w.p, owner));
  // боец стоит во вражеском капкане: обнаружен, туман его не прячет (но невидимку издалека всё равно не достать)
  const exposed = (s, f) => !!(f && f.alive && !f.away && wardFor(s, f.owner, f.node));
  const hiddenByFog = (s, f) => inFog(s, f.node) && !exposed(s, f);
  function wardNodes(s, p, range) {
    const h = heroOf(s, p); if (!h || !h.alive || h.away) return [];
    return bd(s).nodes.map(n => n.id).filter(n => dist(h.node, n, s) <= range && !occupied(s, n) && !(s.wards || []).some(w => w.node === n));
  }
  function putWard(s, p, node) {
    const W = s.wards || (s.wards = []);
    if (W.some(w => w.node === node)) return false;
    W.push({ node, p });
    const mine = W.filter(w => w.p === p);
    if (mine.length > RULES.wardMax) W.splice(W.indexOf(mine[0]), 1);
    return true;
  }
  // после каждого действия: враг ушёл из капкана — капкан снят; враг вошёл — отмечаем
  function syncWards(s) {
    if (!s.wards || !s.wards.length) return;
    s.wards = s.wards.filter(w => {
      if (s.players[w.p].out) return false;
      const f = Object.values(s.fighters).find(x => x.alive && !x.away && x.node === w.node && isFoe(s, w.p, x.owner));
      if (w.on && (!f || f.id !== w.on)) return false;
      if (f && !w.on) { w.on = f.id; log(s, `${f.name} попадает в капкан: дальше в это перемещение не пройти, и туман не прячет.`); }
      return true;
    });
  }
  // ---------- Портрет Дориана ----------
  // s.canvas: { p, node, zone, hp, max, known, cleared } — known: соперники знают клетку; cleared: клетки, где они уже искали
  const canvasOf = (s, p) => (s.canvas && s.canvas.p === p && s.canvas.hp > 0 ? s.canvas : null);
  // где спрятать: не ближе canvasFar шагов от вражеских героев и не рядом с их помощниками; при переноске — до 3 клеток от прежнего места
  function hideNodes(s) {
    const c = s.canvas, foes = foesOf(s, c.p), all = bd(s).nodes.map(n => n.id);
    if (c.node != null) {
      const near = all.filter(n => dist(c.node, n, s) <= RULES.atticRange), ok = near.filter(n => foes.every(f => dist(n, f.node, s) > 1));
      return ok.length ? ok : near;
    }
    for (let far = RULES.canvasFar; far > 0; far--) { const ok = all.filter(n => foes.every(f => dist(n, f.node, s) >= (f.hero ? far : 2))); if (ok.length) return ok; }
    return all;
  }
  // враг встал на клетку портрета или рядом — портрет найден
  function syncCanvas(s) {
    const c = s.canvas; if (!c || c.known || c.hp <= 0 || c.node == null || s.phase === 'hide' || s.winner) return;
    const foes = foesOf(s, c.p), f = foes.find(x => dist(x.node, c.node, s) <= 1);
    if (f) {
      c.known = true; const x = `${f.name} находит портрет Дориана Грея.`;
      log(s, x); ev(s, 'canvas', x, seatsOf(s).filter(q => !s.players[q].out), { res: [`Рядом с портретом его можно портить: 1 фонарь, раз в ход. Прочность: ${c.hp}.`] });
      return;
    }
    for (const x of foes) for (const n of [x.node].concat(bd(s).adj[x.node])) if (!c.cleared.includes(n)) c.cleared.push(n);
  }
  const canvasGone = (s, why) => { const t = `Портрет Дориана Грея уничтожен${why}.`; log(s, t); ev(s, 'canvas', t, seatsOf(s).filter(q => !s.players[q].out)); };
  // грех: портит портрет, а если его нет — ранит самого Дориана
  function sin(s, p) {
    const c = canvasOf(s, p);
    if (!c) return damage(s, heroOf(s, p), 1, 'цена греха');
    c.hp--; log(s, `Грех портит портрет. Прочность: ${c.hp}.`);
    if (!c.hp) canvasGone(s, ' грехами Дориана');
  }
  // кто из бойцов игрока p может портить портрет
  function spoilers(s, p) {
    const c = s.canvas;
    if (!c || c.hp <= 0 || !c.known || c.node == null || !isFoe(s, p, c.p) || s.players[c.p].out) return [];
    return fightersOf(s, p).filter(f => dist(f.node, c.node, s) <= 1);
  }
  const canSpoil = (s, p) => s.phase === 'main' && s.turn === p && !s.spoiled && s.energy >= COST.spoil && spoilers(s, p).length > 0;

  // ---------- Планы Мориарти ----------
  // событие в ход врага p: срабатывает один план — подходящий, который лежит дольше
  const PLAN_ON = { alley: 'step', van: 'step', decoy: 'attack', bribe: 'trick', arson: 'wound' };
  // живой герой напарника в «2 на 2»; в остальных режимах его нет
  const mateHero = (s, p) => Object.values(s.fighters).find(x => x.hero && x.alive && x.owner !== p && !isFoe(s, p, x.owner));
  // один против нескольких героев: втроём и вчетвером, а в «2 на 2» — если напарник выбыл
  const alone = (s, p) => !mateHero(s, p) && foesOf(s, p).filter(x => x.hero).length > 1;
  const besideSide = (s, q, node) => fightersOf(s, q).some(x => !x.hero && bd(s).adj[node].includes(x.node));
  const decoyFor = (s, q) => { const h = heroOf(s, q); return fightersOf(s, q).filter(x => !x.hero && dist(x.node, h.node, s) <= 3).sort((a, b) => dist(a.node, h.node, s) - dist(b.node, h.node, s) || b.hp - a.hp)[0]; };
  function planFits(s, q, k, on, x) {
    if (PLAN_ON[k] !== on) return false;
    if ((k === 'alley' || k === 'van') && RULES.planBlind && invisible(s, x.f)) return false; // невидимку не заметили
    if (k === 'alley') return besideSide(s, q, x.f.node);
    if (k === 'van') return x.f.hero && x.len >= 2;
    if (k === 'decoy') return x.def.owner === q && x.def.hero && !!decoyFor(s, q);
    if (k === 'arson') return x.def.owner === q;
    return true;
  }
  function firePlan(s, p, on, x) {
    if (s.winner) return null;
    for (const q of seatsOf(s)) {
      const Q = s.players[q];
      if (!Q.plans || Q.out || !isFoe(s, p, q)) continue;
      const pl = Q.plans.find(c => planFits(s, q, c.k, on, x)); if (!pl) continue;
      Q.plans.splice(Q.plans.indexOf(pl), 1); Q.discard.push(pl);
      const nm = `План Мориарти: «${CARDS[pl.k].name}»`, res = [];
      log(s, `${nm} срабатывает.`);
      if (cordonOn(s)) (s.lastHit || (s.lastHit = {}))[q] = s.round; // план — тоже нападение
      const hurt = (f, n) => { const was = f.hp; s.quietDmg = true; try { hit(s, q, f, n, CARDS[pl.k].name.toLowerCase()); } finally { s.quietDmg = false; } res.push(`${f.name}: −${was - f.hp} здоровья${f.alive ? '' : ', выбывает'}`); };
      if (pl.k === 'alley' || pl.k === 'van') hurt(x.f, 2);
      if (pl.k === 'bribe') res.push(`Приём «${CARDS[x.k].name}» не действует.`);
      if (pl.k === 'decoy') {
        const d = decoyFor(s, q), n = d.node; d.node = x.def.node; x.def.node = n; s.combat.def = d.id; delete s.combat.defInv;
        res.push(`${d.name} принимает удар вместо Мориарти.`); log(s, `${d.name} принимает удар, Мориарти ускользает.`);
      }
      if (pl.k === 'arson') { hurt(x.att, 1); if (!s.winner && !s.players[p].out) { if (s.players[p].hand.length) res.push('Сброшена карта наугад.'); discardRandom(s, p, 'Поджог'); } }
      if (!s.winner && Q.deck.length) draw(s, q, 1);
      ev(s, 'plan', nm, [p, q], { card: pl.k, res });
      return pl.k;
    }
    return null;
  }
  const canPlan = (s, p) => s.phase === 'main' && s.turn === p && !!s.players[p].plans && s.players[p].plans.length < RULES.planMax && s.energy >= COST.plan;
  // состояние глазами игрока p: чужие планы закрыты
  function viewFor(s, p) {
    if (s && s.canvas && !s.canvas.known && s.canvas.hp > 0 && s.canvas.node != null && (!s.players[p] || isFoe(s, p, s.canvas.p))) s = Object.assign({}, s, { canvas: Object.assign({}, s.canvas, { node: null }) });
    if (!s || !s.players || !Object.keys(s.players).some(q => s.players[q].plans && s.players[q].plans.length && (!s.players[p] || isFoe(s, p, q)))) return s;
    const v = Object.assign({}, s, { players: Object.assign({}, s.players) });
    for (const q in s.players) if (s.players[q].plans && (!s.players[p] || isFoe(s, p, q))) v.players[q] = Object.assign({}, s.players[q], { plans: s.players[q].plans.map(() => ({ id: null, k: null })) });
    return v;
  }
  function canUse(c, f) {
    if (c.who === 'any') return true;
    if (c.who === 'hero') return f.hero;
    if (c.who === 'side') return !f.hero;
    if (c.who === 'sniper') return f.id === 'sniper';
    if (c.who === 'jekyll' || c.who === 'hyde') return f.form === c.who;
    return false;
  }
  // Гриффин невидим?
  function invisible(s, f) {
    const G = f && s.players[f.owner];
    // раненый Гриффин на виду, пока ход не вернётся к ранившему ('own' — кроме собственного хода)
    const seen = G && G.seen && !(RULES.seenLap === 'own' && s.turn === f.owner && G.seenUntil && G.seenUntil !== f.owner);
    if (!f || f.id !== 'griffin' || !f.alive || f.away || seen || revealFog(s, f.node)) return false;
    return true;
  }
  // линия видимости для стрельбы: в доме — только в пределах одной комнаты, на улице — свободно
  function los(s, a, b) {
    const B = bd(s);
    if (!B.walls) return true;
    const za = B.nodes[a].zones, zb = B.nodes[b].zones;
    if (za.some(z => zb.includes(z))) return true;
    return za.some(z => B.outdoor.has(z)) && zb.some(z => B.outdoor.has(z));
  }
  const handLimit = (s, p) => { const h = heroOf(s, p); return h && h.form === 'jekyll' ? HAND + RULES.jekyllHand : HAND; };
  function setForm(s, f, form, why) {
    if (!f || !f.form || f.form === form) return;
    f.form = form; f.speed = form === 'hyde' ? RULES.hydeSpeed : 2; f.name = form === 'hyde' ? 'Хайд' : 'Джекил';
    log(s, form === 'hyde' ? `Джекил превращается в Хайда${why ? ' (' + why + ')' : ''}.` : `Хайд снова становится Джекилом${why ? ' (' + why + ')' : ''}.`);
  }

  // Кодекс дуэлянта (каждый сам за себя): героя, которого атаковал соперник, до его следующего хода не трогают другие
  // сумерки: первые RULES.calm кругов партии на 3–4 игроков никто не нападает — все выслеживают друг друга
  const calmNow = s => RULES.calm && seatsOf(s).length > 2 && s.round <= RULES.calm;
  const HARM = new Set(['visit', 'yellow', 'invite', 'ambush', 'haunt', 'bats', 'wildrose']);
  const claimOn = s => RULES.duelCode && seatsOf(s).length > 2 && s.mode !== 'teams';
  const claimedBy = (s, d, p) => !!(claimOn(s) && d.hero && s.claim && s.claim[d.owner] && s.claim[d.owner] !== p && !s.players[s.claim[d.owner]].out);
  // «Сбросить одежду» нельзя первым действием: только после атаки ('attack') или после любого действия ('action')
  // куда может вернуться Гриффин: свободная клетка не ближе placeMin шагов к вражескому герою (если таких нет — любая свободная)
  function placeNodes(s, p) {
    const free = bd(s).nodes.map(n => n.id).filter(n => !occupied(s, n));
    const foes = foesOf(s, p).filter(f => f.hero);
    const far = free.filter(n => foes.every(f => dist(n, f.node, s) >= RULES.placeMin));
    return far.length ? far : free;
  }
  // stripHurt: 0 — без условия; 'recent' — ранен после своего прошлого хода или меньше половины здоровья; 'half' — только меньше половины
  function stripHurtOk(s) {
    const h = heroOf(s, s.turn), P = s.players[s.turn];
    if (!RULES.stripHurt || !h) return true;
    const low = h.hp * 2 < h.max;
    return RULES.stripHurt === 'half' ? low : low || !!P.hurt;
  }
  const stripOk = s => (RULES.stripAfter === 'attack' ? !!s.attacked : s.energy < ENERGY) && stripHurtOk(s);
  function startTurn(s, first) {
    const P = s.players[s.turn];
    if (s.claim) for (const o in s.claim) if (s.claim[o] === s.turn) delete s.claim[o];
    if (!first) s.energy = ENERGY;
    s.movesThisTurn = 0;
    s.played = 0;
    s.buff = null;
    s.walk = {};
    s.shifted = false;
    s.attacked = false;
    s.warded = false;
    s.spoiled = false;
    const h = heroOf(s, s.turn);
    // Гриффин после «Сбросить одежду» возвращается: в начале своего хода ('own') или хода следующего игрока ('next')
    for (const g of Object.values(s.fighters)) if (g.away && g.alive && (RULES.stripReturn === 'next' || g.owner === s.turn)) {
      s.phase = 'place'; s.placer = g.owner; log(s, `${g.name} где-то рядом… Куда он вернётся?`); break;
    }
    if (P.hero === 'holmes' && h.alive && P.clues < MAX_CLUES) P.clues++;
    if (RULES.seenLap) for (const q in s.players) {
      const G = s.players[q]; if (!G.seenUntil) continue;
      // 'own'/'round': до начала хода ранившего; 'lap': ещё и весь следующий ход ранившего
      if (G.seenPassed || s.players[G.seenUntil].out || (G.seenUntil === s.turn && RULES.seenLap !== 'lap')) { G.seen = false; G.seenUntil = null; G.seenPassed = false; }
      else if (G.seenUntil === s.turn) G.seenPassed = true;
    }
    else if (P.hero === 'griffin') P.seen = false;
    if (h.form === 'jekyll' && P.rage) { setForm(s, h, 'hyde', 'рана будит зверя'); ev(s, 'form', 'Рана будит зверя: раненый Джекил в начале хода сам становится Хайдом. Вернуть облик можно кнопкой «Стать Джекилом» (бесплатно, раз за ход).', [s.turn]); }
    P.rage = false;
  }

  // ---------- Перемещение ----------
  function reachable(s, fid, speed) {
    const B = bd(s), f = s.fighters[fid];
    const sp = speed == null ? f.speed : speed;
    const res = new Set([f.node]);
    let fr = [f.node];
    const seen = new Set([f.node]);
    for (let d = 0; d < sp; d++) {
      const nx = [];
      for (const n of fr) for (const m of B.adj[n]) {
        if (seen.has(m)) continue;
        if (!f.hero && B.secret.has(n + '-' + m)) continue; // потайной ход — только для героев
        const occ = Object.values(s.fighters).find(x => x.alive && !x.away && x.node === m);
        if (occ && isFoe(s, f.owner, occ.owner) && !/^bride/.test(occ.id)) continue; // через врагов нельзя, но невесты бесплотны
        seen.add(m); nx.push(m);
        if (!occ) res.add(m);
        if (wardFor(s, f.owner, m)) nx.pop(); // вражеский капкан: войти можно, пройти дальше — нет
      }
      fr = nx;
    }
    return [...res];
  }

  // «Брошенный камень»: Гриффин бьёт врага в 2 клетках, если тот не в тумане и виден
  function rockOk(s, att, def) {
    return att.id === 'griffin' && att.alive && def.alive && !att.away && !def.away && isFoe(s, att.owner, def.owner) && !hiddenByFog(s, def) && dist(att.node, def.node, s) <= 2 && los(s, att.node, def.node) && !invisible(s, def);
  }
  // Снайпер с места (в этот ход не ходил) бьёт на 3 клетки
  const shotRange = (s, f) => (f.id === 'sniper' && !(s.walk && s.walk[f.id]) ? RULES.sniperRange : 2);
  function inRange(s, att, def) {
    if (!att.alive || !def.alive || att.away || def.away || !isFoe(s, att.owner, def.owner)) return false;
    if (bd(s).adj[att.node].includes(def.node)) return true;
    if (att.ranged && s.players[att.owner].loaded !== false && !hiddenByFog(s, def) && dist(att.node, def.node, s) <= shotRange(s, att) && los(s, att.node, def.node) && !invisible(s, def)) return true;
    return false;
  }

  // ---------- Значения в бою ----------
  // Сила удара и защиты по слагаемым: [[число, откуда]] — для расклада в окне боя
  function atkParts(s, cb, defCard) {
    const c = CARDS[cb.card.k], out = [[c.val + tuneOf(c, 'atk'), 'карта']];
    const a = s.fighters[cb.att], d = s.fighters[cb.def];
    if (cb.clues) out.push([cb.clues, 'улики']);
    if (cb.buff) out.push([cb.buff, 'Царство террора']);
    if (cb.card.k === 'fogstrike' && inFog(s, a.node)) out.push([2, 'из тумана']);
    if (cb.card.k === 'baritsu' && !defCard) out.push([2, 'противник не защищался']);
    if (cb.card.k === 'void' && cb.attInv) out.push([RULES.voidBonus, 'Гриффин невидим']);
    if (cb.card.k === 'ihand' && cb.attInv) out.push([RULES.ihandBonus, 'Гриффин невидим']);
    if (cb.card.k === 'trample' && d && !d.hero) out.push([RULES.trampleBonus, 'против помощника']);
    if (cb.card.k === 'fury' && a.hp * 2 < a.max) out.push([2, 'меньше половины здоровья']);
    if (cb.card.k === 'boxing' && !(s.walk && s.walk[a.id])) out.push([2, 'боец не ходил']);
    if (cb.card.k === 'batform' && ((s.walk && s.walk[a.id]) || 0) >= 2) out.push([2, 'налетел издалека']);
    if (cb.card.k === 'madrage' && !cb.attInv) out.push([2, 'Гриффин виден']);
    if (cb.card.k === 'nightwalk' && d && !allyNear(s, d)) out.push([2, 'цель одна']);
    if (cb.card.k === 'hknife' && exposed(s, d)) out.push([2, 'цель в капкане']);
    if (cb.card.k === 'nest' && hasSide(s, d)) out.push([2, 'у врага есть помощники']);
    if (cb.card.k === 'infamy') { const c = canvasOf(s, a.owner); if (!c || c.hp <= 3) out.push([2, 'слухи о портрете']); }
    if (cb.card.k === 'airgun' && d && !bd(s).adj[a.node].includes(d.node)) out.push([1, 'выстрел издалека']);
    if (cb.card.k === 'garrote' && d && pairNear(s, a, d)) out.push([2, 'нападают вдвоём']);
    if (cb.card.k === 'sureshot' && d && d.hp * 2 < d.max) out.push([2, 'цель ранена']);
    if (cb.card.k === 'spider' && plansOf(s, a)) out.push([plansOf(s, a), 'планы на столе']);
    if (a.form === 'hyde') { const h = RULES.hydeAtk - (cb.defInv ? RULES.hydeBlind : 0); if (h) out.push([h, 'сила Хайда']); }
    return out;
  }
  const plansOf = (s, f) => (s.players[f.owner].plans || []).length;
  const pairNear = (s, a, d) => fightersOf(s, a.owner).some(x => !x.hero && x.id !== a.id && bd(s).adj[d.node].includes(x.node));
  // у хозяина бойца есть живой помощник (для «Слуги не спасут»)
  const hasSide = (s, d) => Object.values(s.fighters).some(x => x.alive && !x.away && !x.hero && x.owner === d.owner);
  // рядом с бойцом стоит его союзник (для «Ночной прогулки»)
  const allyNear = (s, d) => Object.values(s.fighters).some(r => r.alive && !r.away && r.id !== d.id && !isFoe(s, d.owner, r.owner) && bd(s).adj[d.node].includes(r.node));
  // подбор баланса (только для симуляций): RULES.tune[герой] = { atk, def } прибавляется к числу на карте
  const tuneOf = (c, k) => (RULES.tune && RULES.tune[c.hero] && RULES.tune[c.hero][k]) || 0;
  function atkValue(s, cb, defCard) { return atkParts(s, cb, defCard).reduce((x, p) => x + p[0], 0); }
  function defParts(s, cb, defCard, clues) {
    const out = [];
    if (defCard) out.push([CARDS[defCard.k].val + tuneOf(CARDS[defCard.k], 'def'), 'карта']);
    if (clues) out.push([clues, 'улики']);
    if (cb.defInv && RULES.invDef) out.push([RULES.invDef, 'невидимку трудно ударить']);
    if (!defCard) return out;
    if (cb.card && cb.card.k === 'smile') return out; // улыбка обезоруживает: текст карты защиты не действует
    const d = s.fighters[cb.def];
    if (defCard.k === 'servant' && Object.values(s.fighters).some(r => r.alive && /^bride/.test(r.id) && r.id !== d.id && r.owner === d.owner && bd(s).adj[d.node].includes(r.node))) out.push([2, 'невеста рядом']);
    if (defCard.k === 'fury' && d.hp * 2 < d.max) out.push([2, 'меньше половины здоровья']);
    if (defCard.k === 'breath' && cb.defInv) out.push([RULES.breathBonus, 'Гриффин невидим']);
    if (defCard.k === 'ihand' && cb.defInv) out.push([RULES.ihandBonus, 'Гриффин невидим']);
    if (defCard.k === 'drill' && Object.values(s.fighters).some(r => r.alive && !r.away && r.id === 'holmes' && r.owner === d.owner && bd(s).adj[d.node].includes(r.node))) out.push([2, 'Холмс рядом']);
    if (defCard.k === 'tempest' && inFog(s, d.node)) out.push([2, 'в тумане']);
    if (defCard.k === 'method') out.push([2, 'осторожность доктора']);
    if (defCard.k === 'garlic' && dist(s.fighters[cb.att].node, d.node, s) > 1) out.push([2, 'укрылся от выстрела']);
    if (defCard.k === 'crucifix' && bd(s).adj[d.node].includes(s.fighters[cb.att].node)) out.push([2, 'враг вплотную']);
    if (defCard.k === 'spider' && plansOf(s, d)) out.push([plansOf(s, d), 'планы на столе']);
    if (defCard.k === 'mutual') { const m = Math.min(2, fightersOf(s, d.owner).filter(x => x.id !== d.id && bd(s).adj[d.node].includes(x.node)).length); if (m) out.push([m, 'свои рядом']); }
    if (defCard.k === 'bandage' && !cb.defInv) out.push([2, 'Гриффин виден']);
    return out;
  }
  function defValue(s, cb, defCard, clues) { return defParts(s, cb, defCard, clues).reduce((x, p) => x + p[0], 0); }

  // by — чей это удар (враг): нужен портрету Дориана
  let SRC = null;
  function hit(s, by, f, n, why) { SRC = by; try { damage(s, f, n, why); } finally { SRC = null; } }
  function damage(s, f, n, why) {
    if (!f.alive || n <= 0) return;
    if (cordonOn(s) && f.owner !== s.turn && isFoe(s, s.turn, f.owner)) {
      if (s.cordonAt == null) {
        s.cordonAt = s.round + RULES.cordonDelay;
        const t = 'Пролилась первая кровь. Со следующего круга полиция начнёт оцеплять районы — там, где прячется тот, кто дольше всех ни на кого не нападал.';
        log(s, t); ev(s, 'cordon', t, seatsOf(s).filter(q => !s.players[q].out));
      }
      (s.lastHit || (s.lastHit = {}))[s.turn] = s.round;
    }
    const cv = f.id === 'dorian' && SRC && isFoe(s, SRC, f.owner) ? canvasOf(s, f.owner) : null;
    if (cv) {
      const k = Math.min(n, cv.hp, RULES.canvasShield); n -= k; cv.hp -= k;
      log(s, `Портрет принимает ${k} урона. Прочность: ${cv.hp}.`);
      if (!cv.hp) canvasGone(s, '');
      if (!n) return;
    }
    f.hp = Math.max(0, f.hp - n);
    log(s, `${f.name} получает ${n} урона${why ? ' (' + why + ')' : ''}. Здоровье: ${f.hp}.`);
    if (why && !s.quietDmg) ev(s, 'dmg', `${f.name} получает ${n} урона: ${why}. Здоровье: ${f.hp}.`, [f.owner]);
    if (f.id === 'griffin') {
      const G = s.players[f.owner];
      G.seen = true; if (s.turn !== f.owner) G.hurt = true;
      // раненый виден целый круг: пока ход не вернётся к тому, в чей ход его ранили
      if (RULES.seenLap) { G.seenUntil = s.turn; G.seenPassed = false; }
    }
    if (f.form === 'jekyll' && s.combat && s.combat.def === f.id) s.players[f.owner].rage = true;
    if (f.hp === 0) {
      f.alive = false;
      log(s, `${f.name} выбывает из боя!`);
      ev(s, 'dead', `${f.name} выбывает из боя!`, [f.owner]);
      if (f.hero) eliminate(s, f.owner);
    }
  }
  // герой пал: игрок выбывает вместе с помощниками; если осталась одна сторона — победа
  function eliminate(s, p) {
    const P = s.players[p];
    P.out = true;
    if (seatsOf(s).length === 2) { s.winner = other(p); s.winners = [s.winner]; s.phase = 'over'; log(s, `Победа: ${HEROES[s.players[s.winner].hero].name}!`); return; }
    for (const f of Object.values(s.fighters)) if (f.owner === p && f.alive) { f.alive = false; log(s, `${f.name} покидает поле.`); }
    log(s, `${HEROES[P.hero].name} выбывает из партии.`);
    ev(s, 'out', `${HEROES[P.hero].name} выбывает из партии.`, [p]);
    const alive = seatsOf(s).filter(q => !s.players[q].out);
    const teams = new Set(alive.map(q => s.team[q]));
    if (teams.size <= 1) {
      const t = s.team[alive[0]];
      s.winners = seatsOf(s).filter(q => s.team[q] === t);
      s.winner = alive[0];
      s.phase = 'over';
      log(s, `Победа: ${s.winners.map(q => HEROES[s.players[q].hero].name).join(' и ')}!`);
    }
  }
  // оцепление (3–4 игрока, каждый сам за себя): после первой крови Скотленд-Ярд каждый круг закрывает район —
  // там, где прячется самый далёкий от схватки герой, — и сгоняет всех к месту боя; последний район не закрывают
  const cordonOn = s => RULES.cordon && seatsOf(s).length > 2 && s.mode !== 'teams';
  // везде полиция «оцепляет»: и улицы, и сад, и комнаты особняка
  const OUTDOOR = { yard: 1, maze: 1, conserv: 1 };
  const cordonVerb = (s, z) => (s.board !== 'manor' ? 'оцепила район' : OUTDOOR[z] ? 'оцепила' : 'оцепила комнату');
  // кого полиция ищет сейчас: герой, дольше всех ни на кого не нападавший (при равенстве — дальше всех от остальных)
  function cordonSuspect(s) {
    if (!cordonOn(s) || s.cordonAt == null) return null;
    const B = bd(s), closed = s.cordon || [];
    if (Object.keys(B.zones).filter(z => !closed.includes(z)).length <= RULES.cordonLeave) return null;
    const hs = seatsOf(s).filter(q => !s.players[q].out).map(q => heroOf(s, q)).filter(h => h && h.alive && !h.away);
    if (hs.length < 2) return null;
    const iso = h => hs.reduce((a, o) => a + (o === h ? 0 : B.D[h.node][o.node]), 0);
    const last = h => (s.lastHit && s.lastHit[h.owner]) || 0;
    const rs = RULES.cordonBy === 'idle' ? h => -last(h) * 100 + iso(h) : iso;
    return hs.reduce((a, h) => (rs(h) > rs(a) ? h : a));
  }
  function cordonStep(s) {
    const B = bd(s), closed = s.cordon || (s.cordon = []);
    const open = Object.keys(B.zones).filter(z => !closed.includes(z));
    if (open.length <= RULES.cordonLeave) return;
    const hs = seatsOf(s).filter(q => !s.players[q].out).map(q => heroOf(s, q)).filter(h => h && h.alive && !h.away);
    if (hs.length < 2) return;
    const iso = h => hs.reduce((a, o) => a + (o === h ? 0 : B.D[h.node][o.node]), 0);
    // беглец — тот, кто дольше всех никого не атаковал (при равенстве — кто дальше от остальных)
    const last = h => (s.lastHit && s.lastHit[h.owner]) || 0;
    const rs = RULES.cordonBy === 'idle' ? h => -last(h) * 100 + iso(h) : iso;
    const run = hs.reduce((a, h) => (rs(h) > rs(a) ? h : a));
    const zd = (z, h) => Math.min(...B.nodes.filter(n => n.zones.includes(z)).map(n => B.D[n.id][h.node]));
    const sc = z => zd(z, run) - RULES.cordonSpare * Math.min(...hs.filter(h => h !== run).map(h => zd(z, h)));
    const z = open.sort((a, b) => sc(a) - sc(b))[0];
    closed.push(z);
    // карнавал не разгоняют: беглеца ищут под масками, поэтому перекрывают только выходы
    const why = B.fogName === 'толпа' && s.fog.includes(z) ? ' Беглеца ищут под масками: выходы перекрыты, а праздник внутри продолжается.' : '';
    const txt = `Полиция ${cordonVerb(s, z)} «${B.zones[z].name}».${why} Кто закончит там ход, ни на кого не напав в этом круге, потеряет ${RULES.cordonDmg} здоровья.`;
    log(s, txt);
    ev(s, 'cordon', txt, seatsOf(s).filter(q => !s.players[q].out), { zone: z, suspect: run.owner });
  }
  function cordonedZones(s) { return cordonOn(s) ? s.cordon || [] : []; }
  // оцепление грозит игроку p в этой клетке: урон есть и p давно ни на кого не нападал
  const cordonIdle = (s, p) => !RULES.cordonIdle || ((s.lastHit && s.lastHit[p]) || 0) <= s.round - RULES.cordonIdle;
  const cordonRisk = (s, p, node) => RULES.cordonDmg > 0 && cordonIdle(s, p) && cordoned(s, node);
  function cordoned(s, node) { const cz = cordonedZones(s); return cz.length > 0 && bd(s).nodes[node].zones.every(z => cz.includes(z)); }
  function heal(s, f, n, why) {
    if (!f || !f.alive) return;
    const was = f.hp; f.hp = Math.min(f.max, f.hp + n);
    if (f.hp > was) log(s, `${f.name} лечит ${f.hp - was}${why ? ' (' + why + ')' : ''}.`);
  }
  function draw(s, p, n) {
    const P = s.players[p];
    let miss = 0;
    for (let i = 0; i < n; i++) { if (!P.deck.length) { miss++; continue; } P.hand.push(P.deck.pop()); }
    // колода кончилась: каждая карта, которую нечем добрать, — 1 урон герою
    if (miss) damage(s, heroOf(s, p), miss, miss === 1 ? 'колода пуста, не хватило 1 карты' : `колода пуста, не хватило ${miss} карт`);
  }
  function discardCard(s, p, id) {
    const P = s.players[p];
    const i = P.hand.findIndex(c => c.id === id);
    if (i < 0) return null;
    const [c] = P.hand.splice(i, 1); P.discard.push(c);
    if (p === s.turn) s.played = (s.played || 0) + 1;
    return c;
  }
  function discardRandom(s, p, why) {
    const H = s.players[p].hand;
    if (!H.length) return;
    const i = Math.floor(rnd(s) * H.length); const [x] = H.splice(i, 1); s.players[p].discard.push(x);
    log(s, `${why}: сброшена карта «${CARDS[x.k].name}».`);
  }
  // отойти от атакующего (автоматически): клетка подальше от него
  function retreat(s, f, steps, from) {
    if (!f.alive) return;
    let best = f.node, bd0 = dist(from, f.node, s);
    for (const n of reachable(s, f.id, steps)) { const d = dist(from, n, s); if (d > bd0) { bd0 = d; best = n; } }
    if (best !== f.node) { f.node = best; log(s, `${f.name} отходит.`); }
  }

  // ---------- Допустимые действия ----------
  // Кто сейчас принимает решение
  function actor(s) { return s.phase === 'defend' ? s.combat.defPlayer : s.phase === 'place' || s.phase === 'hide' ? s.placer || s.turn : s.turn; }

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
    if (s.phase === 'place') {
      const h = heroOf(s, p);
      for (const n of placeNodes(s, p)) out.push({ t: 'place', f: h.id, to: n });
      return out;
    }
    if (s.phase === 'hide') { for (const n of hideNodes(s)) out.push({ t: 'hide', to: n }); return out; }
    if (s.phase === 'push') { for (const n of reachable(s, s.push.f, s.push.range)) if (n !== s.fighters[s.push.f].node) out.push({ t: 'push', to: n }); out.push({ t: 'endPush' }); return out; }
    if (s.phase === 'ward') {
      for (const n of wardNodes(s, p, s.wardStep.range)) out.push({ t: 'ward', to: n });
      out.push({ t: 'endWard' });
      return out;
    }
    if (s.phase === 'move') {
      for (const fid of s.move.allowed) if (!s.move.moved.includes(fid) && s.fighters[fid].alive)
        for (const n of reachable(s, fid, s.move.speed)) if (n !== s.fighters[fid].node) out.push({ t: 'step', f: fid, to: n });
      out.push({ t: 'endMove' });
      if (s.move.paid && !s.move.moved.length) out.push({ t: 'cancelMove' });
      return out;
    }
    // main
    if (s.energy >= COST.move) out.push({ t: 'move' });
    if (s.energy >= COST.attack && !calmNow(s)) {
      for (const a of fightersOf(s, p)) for (const d of foesOf(s, p)) {
        if (claimedBy(s, d, p)) continue;
        const near = inRange(s, a, d), far = !near && rockOk(s, a, d);
        if (!near && !far) continue;
        for (const c of P.hand) { const cd = card(c); if ((cd.type === 'atk' || cd.type === 'uni') && canUse(cd, a) && (near || c.k === 'rock') && cardReach(s, c.k, a, d)) out.push({ t: 'attack', f: a.id, target: d.id, card: c.id, clues: 0 }); }
      }
    }
    if (s.energy >= COST.trick) {
      for (const c of P.hand) {
        const cd = card(c); if (cd.type !== 'trick') continue;
        const user = fightersOf(s, p).find(f => canUse(cd, f)); if (!user) continue;
        if (c.k === 'strip' && !stripOk(s)) continue;
        if (c.k === 'wildrose' && !onWards(s, p).length) continue;
        if (c.k === 'attic' && !canvasOf(s, p)) continue;
        if (HARM.has(c.k) && calmNow(s)) continue;
        if (cd.target) { for (const t of trickTargets(s, c.k, user)) out.push({ t: 'trick', card: c.id, target: t }); }
        else out.push({ t: 'trick', card: c.id });
      }
    }
    const h = heroOf(s, p);
    if (h && h.alive && h.form && !s.shifted && (RULES.freeShift || s.energy >= COST.transform)) out.push({ t: 'transform' });
    if (canReload(s, p)) out.push({ t: 'reload' });
    if (canSpoil(s, p)) for (const f of spoilers(s, p)) out.push({ t: 'spoil', f: f.id });
    if (canPlan(s, p)) for (const c of P.hand) if (card(c).type === 'plan') out.push({ t: 'plan', card: c.id });
    if (canWard(s, p)) for (const n of wardNodes(s, p, RULES.wardRange)) out.push({ t: 'ward', to: n });
    out.push({ t: 'end' });
    return out;
  }
  const canReload = (s, p) => s.phase === 'main' && s.turn === p && s.players[p].loaded === false && s.energy >= COST.reload;
  const canWard = (s, p) => s.phase === 'main' && s.turn === p && s.players[p].hero === 'helsing' && !s.warded;
  // враги, стоящие в капканах игрока p
  const onWards = (s, p) => foesOf(s, p).filter(f => (s.wards || []).some(w => w.p === p && w.node === f.node));
  // этим бьют только вплотную, даже если боец умеет стрелять
  const MELEE = new Set(['stake', 'bludgeon', 'garrote', 'falls']);
  const cardReach = (s, k, a, d) => !MELEE.has(k) || bd(s).adj[a.node].includes(d.node);

  function trickTargets(s, k, user) {
    if (k === 'visit') return foesOf(s, user.owner).filter(d => d.hero && !invisible(s, d)).map(d => d.id);
    if (k === 'ambush' || k === 'haunt' || k === 'yellow' || k === 'invite') return foesOf(s, user.owner).filter(d => !hiddenByFog(s, d) && dist(user.node, d.node, s) <= (k === 'invite' ? RULES.inviteRange : 2) && los(s, user.node, d.node) && !invisible(s, d)).map(d => d.id);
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
        s.phase = 'move'; s.move = { allowed: fightersOf(s, p).map(f => f.id), moved: [], speed: null, paid: true };
        break;
      }
      case 'step': {
        need(s.phase === 'move' && s.move.allowed.includes(a.f) && !s.move.moved.includes(a.f), 'Этот боец уже ходил');
        need(reachable(s, a.f, s.move.speed).includes(a.to), 'Туда не дойти');
        const f = s.fighters[a.f]; (s.walk || (s.walk = {}))[a.f] = (s.walk[a.f] || 0) + dist(f.node, a.to, s); const len = dist(f.node, a.to, s); f.node = a.to; s.move.moved.push(a.f); log(s, `${f.name} перемещается.`);
        firePlan(s, p, 'step', { f, len });
        if (!s.winner && !s.move.allowed.some(id => s.fighters[id].alive && !s.move.moved.includes(id))) s.phase = 'main';
        break;
      }
      case 'endMove': { need(s.phase === 'move', ''); s.phase = 'main'; break; }
      case 'cancelMove': {
        // передумал идти: пока никто не сделал шаг, фонарь возвращается
        need(s.phase === 'move' && s.move.paid && !s.move.moved.length, 'Уже кто-то пошёл — отменить нельзя');
        s.energy += COST.move; s.movesThisTurn--; s.phase = 'main'; s.move = null;
        break;
      }
      case 'attack': {
        need(s.phase === 'main' && s.energy >= COST.attack, 'Нужно 2 энергии');
        need(!calmNow(s), 'Сумерки: в первом круге не нападают');
        const att = s.fighters[a.f], def = s.fighters[a.target];
        const c = P.hand.find(x => x.id === a.card); need(c, 'Нет карты');
        need(att && att.owner === p && def && (inRange(s, att, def) || (c.k === 'rock' && rockOk(s, att, def))), 'Цель вне досягаемости');
        const cd = card(c); need((cd.type === 'atk' || cd.type === 'uni') && canUse(cd, att), 'Эта карта не для атаки этим бойцом');
        need(cardReach(s, c.k, att, def), 'Этой картой бьют только вплотную');
        if (cordonOn(s) && isFoe(s, p, def.owner)) (s.lastHit || (s.lastHit = {}))[p] = s.round;
        // выстрел издалека разряжает револьвер; удар вплотную — нет
        if (att.id === 'helsing' && !bd(s).adj[att.node].includes(def.node)) P.loaded = false;
        const clues = Math.max(0, Math.min(a.clues | 0, P.clues));
        P.clues -= clues;
        P.hand.splice(P.hand.indexOf(c), 1);
        s.energy -= COST.attack;
        s.combat = { att: att.id, def: def.id, card: c, clues, attPlayer: p, defPlayer: def.owner };
        if (claimOn(s) && def.hero) { s.claim = s.claim || {}; s.claim[def.owner] = p; }
        s.attacked = true;
        if (invisible(s, att)) s.combat.attInv = true;
        if (RULES.atkReveal && att.id === 'griffin') s.players[att.owner].seen = true; // атакой Гриффин выдаёт себя
        if (invisible(s, def)) s.combat.defInv = true;
        if (s.buff && s.buff.p === p) { s.combat.buff = s.buff.atk; s.buff = null; }
        s.phase = 'defend';
        log(s, `${att.name} атакует бойца ${def.name}.`);
        firePlan(s, p, 'attack', { att, def });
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
        need(!(HARM.has(c.k) && calmNow(s)), 'Сумерки: в первом круге не нападают');
        const user = fightersOf(s, p).find(f => canUse(cd, f)); need(user, 'Некому сыграть эту карту');
        if (cd.target) need(trickTargets(s, c.k, user).includes(a.target), 'Неверная цель');
        if (c.k === 'wildrose') need(onWards(s, p).length, 'В капканах нет врагов');
        if (c.k === 'attic') need(canvasOf(s, p), 'Портрета больше нет');
        if (c.k === 'strip') need(stripOk(s), RULES.stripAfter === 'attack' ? 'Сначала атакуйте в этот ход' : 'Не первым действием хода');
        discardCard(s, p, c.id); s.energy -= COST.trick;
        log(s, `${HEROES[P.hero].name} играет «${cd.name}».`);
        if (firePlan(s, p, 'trick', { k: c.k })) break;
        const before = Object.fromEntries(Object.values(s.fighters).map(f => [f.id, f.hp]));
        s.quietDmg = true;
        SRC = p; const cv0 = s.canvas ? s.canvas.hp : 0;
        try { trick(s, p, c.k, user, a); } finally { s.quietDmg = false; SRC = null; }
        const res = [], hit = [p];
        for (const f of Object.values(s.fighters)) {
          const d = f.hp - before[f.id];
          if (d < 0) { res.push(`${f.name}: −${-d} здоровья${f.alive ? '' : ', выбывает'}`); hit.push(f.owner); }
          if (d > 0) res.push(`${f.name}: +${d} здоровья`);
        }
        if (s.canvas && s.canvas.hp < cv0) res.push(`Портрет Дориана: −${cv0 - s.canvas.hp} прочности`);
        if (c.k === 'bats' && !res.some(r => r.includes('−'))) res.push('Рядом с Дракулой нет врагов — никого не задело.');
        ev(s, 'trick', `${HEROES[P.hero].name} играет «${cd.name}»`, [...new Set(hit)], { card: c.k, res });
        break;
      }
      case 'transform': {
        need(s.phase === 'main' && !s.shifted, 'Облик уже менялся в этот ход');
        need(RULES.freeShift || s.energy >= COST.transform, 'Нет энергии');
        const h = heroOf(s, p); need(h && h.alive && h.form, 'Этот герой не меняет облик');
        if (!RULES.freeShift) s.energy -= COST.transform;
        s.shifted = true;
        setForm(s, h, h.form === 'jekyll' ? 'hyde' : 'jekyll');
        break;
      }
      case 'place': {
        need(s.phase === 'place', '');
        const h = heroOf(s, p); need(h && h.away && placeNodes(s, p).includes(a.to), `Нельзя: занято или ближе ${RULES.placeMin} шагов к врагу`);
        h.node = a.to; h.away = false; s.phase = 'main'; s.placer = null;
        log(s, `${h.name} появляется снова.`);
        ev(s, 'appear', `${h.name} появляется снова — невидимым.`, [p]);
        break;
      }
      case 'hide': {
        need(s.phase === 'hide' && hideNodes(s).includes(a.to), 'Здесь портрет не спрятать');
        const c = s.canvas, z = bd(s).nodes[a.to].zones[0];
        c.node = a.to; c.zone = z; c.known = false; c.cleared = [];
        s.phase = 'main'; s.placer = null;
        const x = `Дориан прячет портрет. Район: ${bd(s).zones[z].name}.`; log(s, x);
        ev(s, 'canvas', x, seatsOf(s).filter(q => q !== p && !s.players[q].out));
        break;
      }
      case 'push': {
        const d = s.phase === 'push' && s.fighters[s.push.f]; need(d && a.to !== d.node && reachable(s, d.id, s.push.range).includes(a.to), 'Сюда не передвинуть');
        d.node = a.to; s.phase = 'main'; s.push = null; log(s, `${d.name} не может отказать Дориану и переходит на другую клетку.`);
        break;
      }
      case 'endPush': { need(s.phase === 'push', ''); s.phase = 'main'; s.push = null; break; }
      case 'spoil': {
        need(canSpoil(s, p), 'Портрет сейчас не испортить');
        const f = spoilers(s, p).find(x => x.id === a.f); need(f, 'Этот боец не рядом с портретом');
        const c = s.canvas, k = Math.min(c.hp, f.hero ? RULES.spoilHero : RULES.spoilSide);
        s.energy -= COST.spoil; s.spoiled = true; c.hp -= k;
        if (cordonOn(s)) (s.lastHit || (s.lastHit = {}))[p] = s.round;
        const x = `${f.name} портит портрет: −${k}. Прочность: ${c.hp}.`; log(s, x);
        if (c.hp) ev(s, 'canvas', x, [p, c.p]);
        else { canvasGone(s, ''); damage(s, heroOf(s, c.p), RULES.spoilShock, 'портрет уничтожен, годы возвращаются'); }
        break;
      }
      case 'plan': {
        need(canPlan(s, p), 'Сейчас план не положить');
        const c = P.hand.find(x => x.id === a.card); need(c && card(c).type === 'plan', 'Это не план');
        P.hand.splice(P.hand.indexOf(c), 1); P.plans.push(c); s.energy -= COST.plan; s.played = (s.played || 0) + 1;
        log(s, `${heroOf(s, p).name} кладёт на стол план рубашкой вверх.`);
        break;
      }
      case 'reload': {
        need(canReload(s, p), 'Перезаряжать сейчас нечего');
        s.energy -= COST.reload; P.loaded = true;
        log(s, `${heroOf(s, p).name} перезаряжает револьвер.`);
        break;
      }
      case 'ward': {
        const big = s.phase === 'ward';
        need(big || canWard(s, p), 'Капкан уже поставлен в этот ход');
        need(wardNodes(s, p, big ? s.wardStep.range : RULES.wardRange).includes(a.to), 'Сюда капкан не поставить');
        putWard(s, p, a.to);
        log(s, `${heroOf(s, p).name} ставит капкан.`);
        if (!big) s.warded = true;
        else if (--s.wardStep.left <= 0 || !wardNodes(s, p, s.wardStep.range).length) { s.phase = 'main'; s.wardStep = null; }
        break;
      }
      case 'endWard': { need(s.phase === 'ward', ''); s.phase = 'main'; s.wardStep = null; break; }
      case 'end': { need(s.phase === 'main', ''); endTurn(s); break; }
      default: throw new Error('Неизвестное действие');
    }
    syncWards(s);
    syncCanvas(s);
    // игрок выбыл в свой ход (например, от «колода пуста») — ход переходит дальше
    if (!s.winner && s.players[s.turn].out) { s.phase = 'main'; s.combat = null; s.move = null; passTurn(s); }
    return s;
  }
  function need(c, m) { if (!c) throw new Error(m || 'Нельзя'); }

  function trick(s, p, k, user, a) {
    const P = s.players[p];
    const adj = bd(s).adj;
    if (k === 'violin') { heal(s, user, 2); if (P.clues < MAX_CLUES) P.clues++; }
    if (k === 'informants') draw(s, p, 2);
    if (k === 'ambush') damage(s, s.fighters[a.target], 2, 'выстрел из засады');
    if (k === 'bats') for (const d of foesOf(s, p)) if (adj[user.node].includes(d.node) && (RULES.batsSee || !invisible(s, d))) damage(s, d, 1, 'летучие мыши');
    if (k === 'nightcall') { draw(s, p, 1); if (!s.winner && !P.out) { s.phase = 'move'; s.move = { allowed: [user.id], moved: [], speed: 4 }; } }
    if (k === 'haunt') { const t = s.fighters[a.target]; damage(s, t, 1, 'летящая мебель'); if (!s.winner && !s.players[t.owner].out) discardRandom(s, t.owner, 'Наваждение'); }
    if (k === 'strip') { heal(s, user, RULES.stripHeal); user.away = true; log(s, `${user.name} сбрасывает одежду и исчезает с поля.`); ev(s, 'vanish', `${user.name} исчез с поля и вернётся в начале своего хода.`, []); }
    if (k === 'money') draw(s, p, 2);
    if (k === 'toby') {
      const gs = foesOf(s, p).filter(f => f.id === 'griffin');
      if (!gs.length) draw(s, p, 1);
      for (const g of gs) { const G = s.players[g.owner]; G.seen = true; G.seenUntil = s.turn; G.seenPassed = false; log(s, 'Тоби берёт след: Гриффина видно до конца круга.'); }
    }
    if (k === 'cipher') { draw(s, p, 1); if (P.clues < MAX_CLUES) P.clues++; }
    if (k === 'coffin') heal(s, user, inFog(s, user.node) ? 3 : 1, 'сон в гробу');
    if (k === 'thrall' || k === 'lab') draw(s, p, 2);
    if (k === 'accomplice') { draw(s, p, 2); if (!s.winner && !P.out && P.hand.length) { const x = P.hand.shift(); P.discard.push(x); log(s, `В сброс уходит «${CARDS[x.k].name}».`); } }
    if (k === 'letter') { heal(s, user, 1); if (!s.shifted) { s.shifted = true; setForm(s, user, user.form === 'jekyll' ? 'hyde' : 'jekyll', 'письмо доктору'); } }
    if (k === 'satchel') { heal(s, user, 2); heal(s, mateHero(s, p), 2, 'помощь Ван Хельсинга'); }
    if (k === 'agents' || k === 'blackmail') draw(s, p, 2);
    if (k === 'opium') { heal(s, user, 3); sin(s, p); }
    if (k === 'yellow') { discardRandom(s, s.fighters[a.target].owner, 'Жёлтая книга'); draw(s, p, 1); if (!s.winner && !P.out) sin(s, p); }
    if (k === 'invite' && reachable(s, a.target, RULES.invitePush).length > 1) { s.phase = 'push'; s.push = { f: a.target, range: RULES.invitePush }; }
    if (k === 'attic') { s.phase = 'hide'; s.placer = p; }
    if (k === 'visit') { discardRandom(s, s.fighters[a.target].owner, 'Визит с предупреждением'); draw(s, p, 1); }
    if (k === 'recruit') {
      const x = ['strangler', 'brute'].map(id => s.fighters[id]).find(q => q && !q.alive);
      const free = adj[user.node].filter(n => !occupied(s, n));
      if (x && free.length) {
        const near = n => Math.min(...foesOf(s, p).map(d => dist(n, d.node, s)));
        x.alive = true; x.hp = 2; x.node = free.sort((m, n) => near(m) - near(n))[0];
        log(s, `${x.name}: на место пойманного встаёт другой.`);
      } else draw(s, p, 1);
    }
    if (k === 'telegram') draw(s, p, 2);
    if (k === 'timetable') { draw(s, p, 1); if (!s.winner && !P.out) { s.phase = 'move'; s.move = { allowed: [user.id], moved: [], speed: 3 }; } }
    if (k === 'flowers' && wardNodes(s, p, 3).length) { s.phase = 'ward'; s.wardStep = { left: 2, range: 3 }; }
    if (k === 'wildrose') for (const d of onWards(s, p)) { if (s.winner) break; damage(s, d, 1, 'стальные челюсти'); }
    if (k === 'terror') s.buff = { p, atk: 2 };
    if (k === 'will') { heal(s, user, 2); draw(s, p, 1); }
    if (k === 'elixir') { setForm(s, user, 'hyde', 'эликсир'); s.phase = 'move'; s.move = { allowed: [user.id], moved: [], speed: 3 }; }
    if (k === 'salt') { setForm(s, user, user.form === 'jekyll' ? 'hyde' : 'jekyll', 'белая соль'); draw(s, p, 1); }
  }

  function resolveCombat(s, dc, dclues) {
    const cb = s.combat;
    const ap = cb.attPlayer, dp = cb.defPlayer;
    const att = s.fighters[cb.att], def = s.fighters[cb.def];
    const av = atkValue(s, cb, dc);
    const dv = defValue(s, cb, dc, dclues);
    const ac = CARDS[cb.card.k], dcd = dc ? CARDS[dc.k] : null;
    cb.reveal = { id: s.seq, att: cb.att, target: cb.def, atk: cb.card, def: dc, av, dv, aClues: cb.clues, dClues: dclues, dmg: 0 };
    cb.reveal.aParts = atkParts(s, cb, dc); cb.reveal.dParts = defParts(s, cb, dc, dclues);
    if (cb.attInv) cb.reveal.attInv = true;
    if (cb.defInv) cb.reveal.defInv = true;
    log(s, `Вскрытие: «${ac.name}» (${av}) против ${dcd ? '«' + dcd.name + '» (' + dv + ')' : 'пустой защиты' + (dv ? ' (' + dv + ')' : '')}.`);
    let dmg = Math.max(0, av - dv);
    if (def.form === 'hyde') dmg = Math.max(0, dmg - RULES.hydeArmor - (dist(att.node, def.node, s) > 1 ? RULES.hydeShot : 0)); // толстая шкура Хайда
    const raw = Math.max(0, av - dv), mute = cb.card.k === 'smile'; // текст защиты не действует
    if (dc && dc.k === 'mistform' && !mute) dmg = 0;
    if (dcd && dcd.cap != null && !mute) dmg = Math.min(dmg, dcd.cap);
    if (dmg < raw) cb.reveal.cut = dc && dc.k === 'mistform' && !mute ? 'туман отменил весь урон' : dcd && dcd.cap != null && !mute && dmg === dcd.cap ? `«${dcd.name}»: урон не больше ${dcd.cap}` : `шкура Хайда: −${raw - dmg} от выстрела издалека`;
    cb.reveal.dmg = dmg;
    const cvHp = s.canvas ? s.canvas.hp : 0;
    hit(s, ap, def, dmg);
    if (s.canvas && s.canvas.hp < cvHp) { cb.reveal.canvas = cvHp - s.canvas.hp; cb.reveal.dmg = dmg - cb.reveal.canvas; cb.reveal.cut = (cb.reveal.cut ? cb.reveal.cut + '; ' : '') + `${cb.reveal.canvas} урона принял портрет`; }
    // после боя
    if (!s.winner) {
      if (dmg > 0 && att.id === 'dracula' && att.alive) heal(s, att, cb.card.k === 'fangs' ? 2 : 1, 'жажда крови');
      const after = (c, p, f) => {
        if (!c || s.players[p].out) return;
        const Pp = s.players[p];
        if (c.k === 'logic' && Pp.clues < MAX_CLUES) Pp.clues++;
        if (c.k === 'retreat') { if (Pp.clues < MAX_CLUES) Pp.clues++; draw(s, p, 1); }
        if (c.k === 'shot') draw(s, p, 1);
        if (c.k === 'might') damage(s, f, 1, 'цена силы');
        if (c.k === 'gaze' && f === att && dmg > 0 && !s.players[dp].out) {
          const H = s.players[dp].hand;
          if (H.length) { const i = Math.floor(rnd(s) * H.length); const [x] = H.splice(i, 1); s.players[dp].discard.push(x); log(s, `Гипноз: сброшена карта «${CARDS[x.k].name}».`); }
        }
        if (c.k === 'mistform' && def.alive) {
          const free = fogNodes(s).filter(n => !occupied(s, n) || n === def.node).sort((x, y) => dist(def.node, x, s) - dist(def.node, y, s));
          if (free.length) { def.node = free[0]; log(s, 'Дракула рассеивается и возникает в тумане.'); }
        }
        if (c.k === 'method') draw(s, p, 1);
        if (c.k === 'slip' && f === def) retreat(s, def, 1, att.node);
        if (c.k === 'door' && f === def) retreat(s, def, 2, att.node);
        if (c.k === 'disguise' && f === def) retreat(s, def, 2, att.node);
        if (c.k === 'friend') draw(s, p, 1);
        if (c.k === 'openmind' || c.k === 'physician') draw(s, p, 1);
        if (c.k === 'openmind') heal(s, mateHero(s, p), 2, 'помощь Ван Хельсинга');
        if ((c.k === 'aphorism' || c.k === 'youth') && alone(s, p)) heal(s, f, 1);
        if (c.k === 'asteroid' || c.k === 'aphorism') draw(s, p, 1);
        if (c.k === 'murder') sin(s, p);
        if (c.k === 'crowd' && f === def && att.alive && def.alive && bd(s).adj[def.node].includes(att.node)) { const n = def.node; def.node = att.node; att.node = n; log(s, 'Дориан проскальзывает мимо и меняется местами с атакующим.'); }
        if (c.k === 'falls' && f === att && dmg > 0) { if (def.alive) hit(s, p, def, 1, 'падение в водопад'); if (!s.winner) damage(s, att, 1, 'падение в водопад'); }
        if (c.k === 'wary' && f === att) retreat(s, att, 1, def.node);
        if (c.k === 'campfire' && f === def && att.alive && bd(s).adj[def.node].includes(att.node)) retreat(s, att, 1, def.node);
        if (c.k === 'bloodnight' && f === att) damage(s, f, 1, 'цена ярости');
        if (c.k === 'bridebite' && f === att && /^bride/.test(att.id) && dmg > 0) { const dr = s.fighters.dracula; if (dr && dr.alive) heal(s, dr, 1, 'укус невесты'); }
      };
      after(cb.card, ap, att);
      if (!s.winner && !mute) after(dc, dp, def);
    }
    s.players[ap].discard.push(cb.card);
    if (dc) s.players[dp].discard.push(dc);
    s.lastCombat = cb.reveal;
    s.combat = null;
    if (!s.winner) s.phase = 'main';
    if (dmg > 0 && !s.winner && att.alive && !s.players[ap].out) firePlan(s, ap, 'wound', { att, def });
  }

  function endTurn(s) {
    const p = s.turn;
    const P = s.players[p];
    if (seatsOf(s).length > 2 && s.mode !== 'teams') {
      const h = heroOf(s, p);
      // оцепление: герой, закончивший ход в оцеплённом районе, получает урон
      // полиция не лезет в драку: хватает только тех, кто давно ни на кого не нападал
      if (h && h.alive && !h.away && cordonRisk(s, p, h.node)) {
        damage(s, h, RULES.cordonDmg, 'оцепление — закончил ход в закрытом районе, ни на кого не напав');
        if (s.winner) return;
      }
    }
    P.hurt = false;
    const lim = handLimit(s, p);
    if (P.hand.length < lim) draw(s, p, lim - P.hand.length);
    else if (!s.played && s.round >= 12 && P.hand.length) { // затянувшаяся партия: рука полная и за ход не сыграно ни одной карты — старая уходит в сброс
      const old = P.hand.shift(); P.discard.push(old);
      log(s, `${HEROES[P.hero].name}: за ход не сыграно ни одной карты, «${CARDS[old.k].name}» уходит в сброс.`);
      ev(s, 'stale', `Затянувшаяся партия: за ход вы не сыграли ни одной карты, поэтому самая старая — «${CARDS[old.k].name}» — ушла в сброс, взята новая.`, [p]);
      draw(s, p, 1);
    }
    if (s.winner) return;
    passTurn(s);
  }
  // ход переходит к следующему живому игроку; полный круг — туман дрейфует
  function passTurn(s) {
    const order = seatsOf(s), n = order.length, fi = order.indexOf(s.first);
    let i = order.indexOf(s.turn), wrapped = false;
    do { i = (i + 1) % n; if (i === fi) wrapped = true; } while (s.players[order[i]].out);
    s.turn = order[i];
    if (wrapped) {
      s.round++;
      const B = bd(s);
      s.fog = s.fog.map(z => B.fogPath[(B.fogPath.indexOf(z) + 1) % B.fogPath.length]);
      const w = fogWord(s.board, s.fog[0]);
      log(s, `Раунд ${s.round}. ${w[0].toUpperCase() + w.slice(1)} ${w === 'толпа' ? 'перетекает' : 'ползёт'} дальше: ${s.fog.map(z => B.zones[z].name).join(" и ")}.${w === 'толпа' && cordonedZones(s).some(z => s.fog.includes(z)) ? ' Через посты полиции праздник пропускают, но под маски заглядывают.' : ''}`);
      if (s.cordonAt != null && s.round >= s.cordonAt && cordonOn(s)) cordonStep(s);
    }
    s.phase = 'main';
    startTurn(s, false);
  }

  // ---------- Бот: Ван Хельсинг ----------
  // насколько хороша клетка n: пока есть чем стрелять — на расстоянии выстрела, иначе подальше от врагов
  function hunterSpot(s, p, f, n, eh, foes, ffa, energy) {
    const en = energy == null ? s.energy : energy;
    const armed = en >= COST.attack && s.players[p].hand.some(c => ['atk', 'uni'].includes(CARDS[c.k].type));
    const was = f.node; let hit = false, sc = 0;
    f.node = n; try { hit = inRange(s, f, eh); } finally { f.node = was; }
    const dh = dist(n, eh.node, s), near = Math.min(...foes.map(d => dist(n, d.node, s)));
    const best = eh.form === 'hyde' ? 1 : 2; // Хайда выстрелы издалека почти не ранят — по нему бьём вплотную
    if (armed) sc += (hit ? 8 : 0) - Math.abs(dh - best) * 2;
    else sc += Math.min(near, 4) * 2 - Math.max(0, dh - 4) * 2; // ближе 4 шагов враг успеет дойти и ударить
    if (inFog(s, n)) sc += 0.2;
    sc += bd(s).adj[n].length * 0.15; // не в тупик
    if (cordonRisk(s, p, n)) sc -= 12;
    if (ffa) for (const d of foes) if (d.hero && d !== eh && dist(n, d.node, s) <= 3) sc -= 2;
    return sc;
  }
  // капкан ставим туда, где он сильнее всего мешает врагам подойти: считаем, как близко они доберутся за одно перемещение
  function botWard(s, p, foes, L, R) {
    const h = heroOf(s, p), W = s.wards || (s.wards = []);
    const thr = foes.filter(d => dist(d.node, h.node, s) <= 6);
    if (!thr.length) return null;
    const val = () => thr.reduce((x, d) => {
      const rs = reachable(s, d.id), m = Math.min(...rs.map(n => dist(n, h.node, s)));
      return x + (d.hero ? 2 : 1) * (Math.min(m, 3) * 3 - rs.filter(n => dist(n, h.node, s) <= 2 && !wardFor(s, d.owner, n)).length * 0.3);
    }, 0);
    let best = null, bs = -1e9;
    for (const a of L) {
      if (a.t !== 'ward') continue;
      const keep = s.wards; s.wards = keep.slice(); putWard(s, p, a.to);
      const v = val() + R() * 0.1; s.wards = keep;
      if (v > bs) { bs = v; best = a; }
    }
    return best;
  }

  // ---------- Бот: портрет Дориана ----------
  // куда идти за портретом: известная клетка или ещё не обысканные клетки района (точное место бот не подглядывает)
  function canvasGoals(s, p) {
    const c = s.canvas;
    if (!c || c.hp <= 0 || !c.zone || !isFoe(s, p, c.p) || s.players[c.p].out) return [];
    if (c.known) return [c.node];
    return bd(s).nodes.filter(n => n.zones[0] === c.zone && !c.cleared.includes(n.id)).map(n => n.id);
  }
  function botHide(s, p, L, R) {
    const c = s.canvas, foes = foesOf(s, p), mh = heroOf(s, p); let best = L[0], bs = -1e9;
    for (const a of L) {
      const ds = foes.map(f => dist(a.to, f.node, s) + (f.hero ? 0 : 1)), z = bd(s).nodes[a.to].zones[0];
      const size = bd(s).nodes.filter(n => n.zones[0] === z).length; // большой район обыскивать дольше
      const v = Math.min(...ds) * 1.5 + size * 0.3 - bd(s).adj[a.to].length * 0.3 - dist(a.to, mh.node, s) * 0.2 + R() * 2;
      if (v > bs) { bs = v; best = a; }
    }
    return best;
  }
  function botPush(s, p, L, eh, R) {
    const d = s.fighters[s.push.f], mh = heroOf(s, p); let best = { t: 'endPush' }, bs = -1e9;
    const want = s.energy >= COST.attack && s.players[p].hand.some(c => ['atk', 'uni'].includes(CARDS[c.k].type)) ? 1 : 9;
    for (const a of L) if (a.t === 'push') { const v = -Math.abs(dist(a.to, mh.node, s) - want) - (canvasOf(s, p) ? 0.3 * Math.max(0, 3 - dist(a.to, s.canvas.node, s)) : 0) + R() * 0.1; if (v > bs) { bs = v; best = a; } }
    return best;
  }

  // ---------- Бот: Мориарти ----------
  // профессор держится за спинами подручных, Снайпер — на расстоянии выстрела, остальные идут в бой
  function webSpot(s, p, f, n, eh, foes, ffa) {
    const side = fightersOf(s, p).filter(x => !x.hero), dh = dist(n, eh.node, s), near = Math.min(...foes.map(d => dist(n, d.node, s)));
    let sc = bd(s).adj[n].length * 0.1;
    if (f.hero && side.length) {
      sc += Math.min(near, BOTW.webFar) * 2 - Math.max(0, dh - BOTW.webFar) * 1.5;
      if (s.players[p].hand.some(c => CARDS[c.k].type === 'atk' && canUse(CARDS[c.k], f)) && s.energy >= COST.attack && dh === 1 && eh.hp <= 4) sc += 12;
    } else if (f.id === 'sniper') {
      const was = f.node, wk = s.walk; if (n !== was) s.walk = Object.assign({}, wk, { sniper: 1 });
      f.node = n; let hit; try { hit = foes.some(d => inRange(s, f, d)); if (inRange(s, f, eh)) sc += 3; } finally { f.node = was; s.walk = wk; }
      const best = eh.form === 'hyde' ? 1 : 2; // Хайда пули почти не берут — по нему бьют вплотную
      sc += (hit ? 5 : 0) - Math.abs(dh - best) * 2 - (near === 1 && best > 1 ? 3 : 0);
    } else sc -= dh * 2 + near * 0.5;
    if (f.hero && cordonRisk(s, p, n)) sc -= 12;
    if (n !== f.node && wardFor(s, p, n)) sc -= 0.7;
    if (ffa && f.hero) for (const d of foes) if (d.hero && d !== eh && dist(n, d.node, s) <= 3) sc -= 2;
    return sc;
  }
  const PLAN_PREF = { decoy: 3, alley: 2.5, van: 2.2, arson: 2, bribe: 1.5 };
  function botPlan(s, p, L, foes, mh, R) {
    let best = null, bs = -1;
    for (const a of L) if (a.t === 'plan') {
      const k = s.players[p].hand.find(c => c.id === a.card).k;
      const v = PLAN_PREF[k] - (s.players[p].plans.some(c => c.k === k) ? 1.5 : 0) + (k === 'decoy' && !decoyFor(s, p) ? -2 : 0) + (k === 'alley' && fightersOf(s, p).length < 2 ? -3 : 0) + R() * 0.8;
      if (v > bs) { bs = v; best = a; }
    }
    return best;
  }

  // ---------- Бот ----------
  const BOTW = { leader: 0, jitter: 1, crowd: 3, crowdR: 4, hunter: 2, web: { 3: 1, 4: 0.5 }, reload: 'last', webFar: 3, canvasSide: 3, canvasHero: -1 }; // hunter: насколько охотнее в схватке идут на стрелка, который иначе отсиживается в стороне; web — то же про Мориарти
  function bot(s, p, R) {
    R = R || Math.random;
    const P = s.players[p];
    const B = bd(s), ADJ = B.adj;
    const foes = foesOf(s, p);
    const mh = heroOf(s, p);
    const ffa = seatsOf(s).length > 2 && s.mode !== 'teams';
    // главная цель: ближайший (и послабее) вражеский герой
    let eh = null, ebest = 1e9;
    for (const q of seatsOf(s)) {
      if (!isFoe(s, p, q) || s.players[q].out) continue;
      const h = heroOf(s, q); if (!h || !h.alive || h.away) continue;
      // на двоих добиваем слабого; в схватке «каждый сам за себя» бьём лидера, чтобы он не ушёл в отрыв
      const sc = dist(mh.node, h.node, s) + (ffa ? -(h.id === 'helsing' ? BOTW.hunter : h.id === 'moriarty' ? BOTW.web[seatsOf(s).length] || 0 : 0) - h.hp * BOTW.leader + R() * BOTW.jitter : h.hp * 0.15);
      if (sc < ebest) { ebest = sc; eh = h; }
    }
    const L = legal(s, p);
    if (!L.length) return null;
    if (s.phase === 'defend') {
      const d = s.fighters[s.combat.def];
      let best = null, bv = -1;
      for (const a of L) {
        if (!a.card) continue;
        const c = P.hand.find(x => x.id === a.card);
        const v = defValue(s, Object.assign({}, s.combat, { card: null }), c, 0) + (c.k === 'mistform' ? 4 : 0) + (CARDS[c.k].cap != null ? 1.5 : 0);
        if (v > bv) { bv = v; best = a; }
      }
      const res = best ? Object.assign({}, best) : { t: 'defend', card: null, clues: 0 };
      if (P.clues >= 2 || (P.clues && d.hp <= 5)) res.clues = d.hero ? P.clues : 1;
      return res;
    }
    if (s.phase === 'place') {
      // вернуться рядом с целью, но не туда, где достанут сразу несколько врагов
      let best = L[0], bs = -1e9;
      for (const a of L) {
        let sc = R() * 0.1;
        if (eh) sc -= Math.abs(dist(a.to, eh.node, s) - 1) * 2;
        sc -= foes.filter(d => d.hero && dist(a.to, d.node, s) <= 2).length > 1 ? 3 : 0;
        if (sc > bs) { bs = sc; best = a; }
      }
      return best;
    }
    if (s.phase === 'hide') return botHide(s, p, L, R);
    if (s.phase === 'push') return botPush(s, p, L, eh, R);
    if (!eh) return s.phase === 'move' ? { t: 'endMove' } : s.phase === 'ward' ? { t: 'endWard' } : { t: 'end' };
    if (s.phase === 'ward') return botWard(s, p, foes, L, R) || { t: 'endWard' };
    if (s.phase === 'move') {
      const foeHeroes = seatsOf(s).filter(q => isFoe(s, p, q) && !s.players[q].out).map(q => heroOf(s, q)).filter(h => h && h.alive && !h.away);
      for (const fid of s.move.allowed) {
        if (s.move.moved.includes(fid) || !s.fighters[fid].alive) continue;
        const f = s.fighters[fid];
        // портрет Дориана: идём к нему, если он ближе самого Дориана (помощники — охотнее)
        const goals = eh.id === 'dorian' ? canvasGoals(s, p) : [], gd = n => Math.max(1, Math.min(...goals.map(g => dist(n, g, s))));
        const seek = goals.length && f.id !== 'sniper' && !(P.hero === 'moriarty' && f.hero) && gd(f.node) <= dist(f.node, eh.node, s) + (f.hero ? BOTW.canvasHero : BOTW.canvasSide);
        const score = n => {
          if (seek) return -gd(n) * 2 - dist(n, eh.node, s) * 0.4 - (f.hero && cordonRisk(s, p, n) ? 12 : 0) + R() * 0.1;
          const dh = dist(n, eh.node, s);
          if (P.hero === 'moriarty') return webSpot(s, p, f, n, eh, foes, ffa) + R() * 0.1;
          if (f.id === 'helsing') return hunterSpot(s, p, f, n, eh, foes, ffa) + R() * 0.1;
          let sc = f.ranged ? -Math.abs(dh - 2) * 2 - (dh === 1 ? 2 : 0) : -dh * 2;
          if (!f.ranged) sc -= Math.min(...foes.map(t => dist(n, t.node, s))) * 0.5;
          if (f.hero && cordonRisk(s, p, n)) sc -= 12;
          if (n !== f.node && wardFor(s, p, n)) sc -= 0.7;
          if (inFog(s, n) && P.hero === 'dracula') sc += 0.8;
          if (inFog(s, n) && f.ranged) sc += 0.3;
          if (f.id === 'griffin' && revealFog(s, n)) sc -= 0.8;
          // втроём-вчетвером не лезем туда, где достанут сразу несколько врагов
          if (ffa && f.hero && BOTW.crowd) { let k = 0; for (const h of foeHeroes) if (dist(n, h.node, s) <= BOTW.crowdR) k++; if (k > 1) sc -= BOTW.crowd * (k - 1); }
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
    const handK = k => P.hand.some(c => c.k === k);
    if (pick('violin') && mh.max - mh.hp >= 2) return pick('violin');
    const amb = tricks.filter(a => P.hand.find(c => c.id === a.card).k === 'ambush');
    if (amb.length) return amb.find(a => a.target === eh.id) || amb[0];
    if (pick('bats') && foes.some(d => ADJ[mh.node].includes(d.node) && (RULES.batsSee || !invisible(s, d)))) return pick('bats');
    // новые герои
    if (pick('opium') && mh.max - mh.hp >= 3 && (canvasOf(s, p) || mh.hp > 1)) return pick('opium');
    const tgt = k => tricks.filter(a => P.hand.find(c => c.id === a.card).k === k);
    if (tgt('yellow').length && s.energy !== 2 && s.players[eh.owner].hand.length) return tgt('yellow').find(a => a.target === eh.id) || tgt('yellow')[0];
    if (s.energy === 3 && P.hand.some(c => ['atk', 'uni'].includes(CARDS[c.k].type)) && !ADJ[mh.node].includes(eh.node)) { const i = tgt('invite').find(a => a.target === eh.id); if (i) return i; } // подозвать врага и ударить
    if (s.energy === 1 && mh.hp <= 5) { const i = tgt('invite').find(a => ADJ[mh.node].includes(s.fighters[a.target].node)); if (i) return i; } // спровадить
    if (pick('attic') && s.energy !== 2 && s.canvas.known && foes.some(d => dist(d.node, s.canvas.node, s) <= 3)) return pick('attic');
    if (pick('recruit') && ['strangler', 'brute'].some(id => s.fighters[id] && !s.fighters[id].alive) && ADJ[mh.node].some(n => !occupied(s, n))) return pick('recruit');
    if (pick('visit') && s.energy !== 2) return tricks.find(a => a.target === eh.id && P.hand.find(c => c.id === a.card).k === 'visit') || pick('visit');
    if (pick('satchel') && [mh, mateHero(s, p)].some(x => x && x.max - x.hp >= 2)) return pick('satchel');
    if (pick('wildrose')) return pick('wildrose');
    if (pick('will') && mh.max - mh.hp >= 2) return pick('will');
    if (pick('coffin') && mh.max - mh.hp >= (inFog(s, mh.node) ? 3 : 6)) return pick('coffin');
    if (pick('toby') && foes.some(d => d.id === 'griffin' && invisible(s, d) && fightersOf(s, p).some(f => dist(f.node, d.node, s) <= 3)) && s.energy >= 3) return pick('toby');
    if (pick('toby') && !foes.some(d => d.id === 'griffin') && P.hand.length <= 4) return pick('toby');
    const hnt = tricks.filter(a => P.hand.find(c => c.id === a.card).k === 'haunt');
    if (hnt.length) return hnt.find(a => a.target === eh.id) || hnt[0];
    if (mh.form) {
      const hydeAtk = P.hand.filter(c => CARDS[c.k].who === 'hyde' && CARDS[c.k].type !== 'def').length;
      const jekCards = P.hand.filter(c => CARDS[c.k].who === 'jekyll').length;
      const dh = dist(mh.node, eh.node, s), canShift = L.some(a => a.t === 'transform');
      // в бой — Хайдом, если есть чем бить; издалека и без атак — Джекилом (добор и защита)
      if (mh.form === 'jekyll' && hydeAtk >= 1 && dh <= (s.energy >= 3 ? 5 : 1)) {
        if (pick('elixir') && dh > 1) return pick('elixir');
        if (pick('letter')) return pick('letter'); // смена облика даром и ещё лечение — выгоднее обычной смены
        if (pick('salt')) return pick('salt');
        if (canShift) return { t: 'transform' };
      }
      if (mh.form === 'hyde' && canShift && (hydeAtk === 0 || dh > 5) && s.energy < 3 && jekCards >= 2) return pick('letter') || { t: 'transform' };
    }
    if (P.loaded === false && s.energy === 3) {
      // разряжен: перезарядить и сразу выстрелить, если цель на расстоянии выстрела, а вплотную бить некого
      P.loaded = true; const shot = inRange(s, mh, eh); P.loaded = false;
      if (shot && !L.some(a => a.t === 'attack' && a.target === eh.id) && P.hand.some(c => ['atk', 'uni'].includes(CARDS[c.k].type))) return { t: 'reload' };
    }
    const atks = L.filter(a => a.t === 'attack');
    // портрет: портим, если на удар по врагу хватит и после или бить некого
    const sp = L.filter(a => a.t === 'spoil');
    if (sp.length && (s.energy !== 2 || !atks.length)) return sp.find(a => s.fighters[a.f].hero) || sp[0];
    if (atks.length) {
      if (pick('terror') && s.energy >= 3 && atks.some(a => a.f === 'griffin')) return pick('terror');
      let best = null, bv = -1e9;
      for (const a of atks) {
        const c = P.hand.find(x => x.id === a.card);
        let v = CARDS[c.k].val;
        if (c.k === 'fogstrike' && inFog(s, s.fighters[a.f].node)) v += 2;
        if (c.k === 'baritsu') v += 1;
        if (c.k === 'void' && invisible(s, s.fighters[a.f])) v += 2;
        if (c.k === 'trample' && !s.fighters[a.target].hero) v += 2;
        if (c.k === 'fury' && mh.hp * 2 < mh.max) v += 2;
        if (c.k === 'boxing' && !(s.walk && s.walk[a.f])) v += 2;
        if (c.k === 'batform' && ((s.walk && s.walk[a.f]) || 0) >= 2) v += 2;
        if (c.k === 'madrage' && !invisible(s, s.fighters[a.f])) v += 2;
        if (c.k === 'nightwalk' && !allyNear(s, s.fighters[a.target])) v += 2;
        if (c.k === 'bloodnight') v -= 0.5;
        if (c.k === 'infamy' && !(canvasOf(s, p) && s.canvas.hp > 3)) v += 2;
        if (c.k === 'murder') v -= canvasOf(s, p) ? 0.5 : 1.5;
        if (c.k === 'hknife' && exposed(s, s.fighters[a.target])) v += 2;
        if (c.k === 'wary') v += 0.5;
        if (c.k === 'nest' && hasSide(s, s.fighters[a.target])) v += 2;
        if (CARDS[c.k].hero === 'moriarty') { const A = s.fighters[a.f], D = s.fighters[a.target]; v = atkValue(s, { att: a.f, def: a.target, card: c }, null) - (c.k === 'falls' && mh.hp <= 3 ? 4 : 0) + (A.id === 'sniper' ? 0.3 : 0) - (D.form === 'hyde' && dist(A.node, D.node, s) > 1 ? RULES.hydeShot : 0) - (A.hero && D.hero && mh.hp <= 4 ? 0.5 : 0); }
        if (CARDS[c.k].type === 'uni') v -= 0.5;
        const t = s.fighters[a.target];
        v += t.hero ? 3 : (t.hp <= CARDS[c.k].val ? 1 : -1);
        if (t.hero && t !== eh) v -= 0.5;
        if (v > bv) { bv = v; best = a; }
      }
      const res = Object.assign({}, best);
      if (P.clues && (P.clues >= 2 || s.fighters[res.target].hp <= 4)) res.clues = P.clues >= 3 ? 2 : 1;
      return res;
    }
    if (pick('strip') && (mh.hp < mh.max || foes.some(d => d.hero && dist(mh.node, d.node, s) <= 2))) return pick('strip'); // ударил — и исчез
    if (pick('informants') && P.hand.length <= 4) return pick('informants');
    if (pick('money') && P.hand.length <= 4) return pick('money');
    for (const k of ['thrall', 'lab', 'accomplice', 'cipher', 'telegram', 'blackmail']) if (pick(k) && !((k === 'telegram' || k === 'blackmail') && P.deck.length < 8) && P.hand.length <= 4) return pick(k);
    if (P.hero === 'moriarty') {
      const reach = () => fightersOf(s, p).some(f => reachable(s, f.id).some(n => { const w = f.node, wk = s.walk; f.node = n; s.walk = Object.assign({}, wk, { [f.id]: 1 }); try { return foes.some(d => inRange(s, f, d)); } finally { f.node = w; s.walk = wk; } }));
      const pl = botPlan(s, p, L, foes, mh, R), canGo = L.some(a => a.t === 'move');
      const armed = P.hand.some(c => ['atk', 'uni'].includes(CARDS[c.k].type));
      // подойти и ударить; если в этот ход не достать — сперва плести паутину
      if (s.energy === 3 && canGo && armed && reach()) return { t: 'move' };
      if (pl) return pl;
      for (const k of ['agents']) if (pick(k) && P.hand.length <= 4 && P.deck.length >= 8) return pick(k);
      if (canGo && s.movesThisTurn < 2) {
        const gain = fightersOf(s, p).some(f => { const here = webSpot(s, p, f, f.node, eh, foes, ffa); return reachable(s, f.id).some(n => webSpot(s, p, f, n, eh, foes, ffa) > here + 0.6); });
        if (gain) return { t: 'move' };
      }
      return { t: 'end' };
    }
    if (P.hero === 'helsing') {
      // стрелок: подойти на выстрел, а после выстрела — отойти, если рядом враг
      const near = Math.min(...foes.map(d => dist(mh.node, d.node, s)));
      const canGo = s.movesThisTurn < 2 && L.some(a => a.t === 'move');
      const better = () => { const here = hunterSpot(s, p, mh, mh.node, eh, foes, ffa, s.energy - COST.move); return reachable(s, mh.id).some(n => hunterSpot(s, p, mh, n, eh, foes, ffa, s.energy - COST.move) > here + 0.5); };
      if (P.loaded === false && s.energy >= 1 && (BOTW.reload === 'first' || (BOTW.reload === 'far' && near > 1) || !canGo)) return { t: 'reload' };
      if (pick('flowers') && s.energy !== 2 && near <= 5 && (s.wards || []).length <= 1) return pick('flowers');
      if (canGo && better()) return s.movesThisTurn === 0 && s.energy === 3 && pick('timetable') && dist(mh.node, eh.node, s) > 4 ? pick('timetable') : { t: 'move' };
      if (P.loaded === false && s.energy >= 1) return { t: 'reload' };
      if (pick('flowers') && near <= 5) return pick('flowers');
      if (canWard(s, p)) { const w = botWard(s, p, foes, L, R); if (w) return w; }
      return { t: 'end' };
    }
    if (s.movesThisTurn < 2 && L.some(a => a.t === 'move')) {
      // двигаемся, только если кто-то из бойцов не на позиции
      const goals = eh.id === 'dorian' ? canvasGoals(s, p) : [];
      const anyAway = (goals.length && !spoilers(s, p).length) || fightersOf(s, p).some(f => !foes.some(d => inRange(s, f, d))) || (mh && mh.alive && cordonRisk(s, p, mh.node));
      if (anyAway) {
        if (s.movesThisTurn === 0 && pick('nightcall') && dist(mh.node, eh.node, s) > 2) return pick('nightcall');
        return { t: 'move' };
      }
    }
    return { t: 'end' };
  }

  const api = {
    BOARD, BOARDS, pickBoard, RULES, cordoned, cordonedZones, cordonRisk, cordonIdle, cordonSuspect, cordonOn, cordonVerb, heroesFor, HEROES, HERO_IDS, CARDS, HAND, ENERGY, COST, MAX_CLUES, SEATS,
    newGame, legal, apply, bot, placeNodes, BOTW, claimedBy, actor, reachable, inRange, dist, inFog, outdoorFog, revealFog, fogWord, fogNodes, trickTargets, canUse, other,
    heroOf, fightersOf, foesOf, isFoe, invisible, exposed, wardFor, wardNodes, canWard, canReload, canPlan, viewFor, hideNodes, canvasOf, canvasGoals, spoilers, canSpoil, los, shotRange, hiddenByFog, handLimit, seatsOf, board: bd, _damage: damage,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
