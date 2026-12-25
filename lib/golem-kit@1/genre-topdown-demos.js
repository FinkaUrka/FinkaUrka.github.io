/*
 * genre-topdown-demos.js: темы стенда demo-genre-topdown.html?theme=... Доказывают, что вид, цель уровня, вид
 * арены, враги, оружие, тексты и музыка меняются только темой. Темы такие, какие пишет агент: данные, без кода.
 * Первые три волны на площади (zombie, castle, station), дальше по цели: outpost (defend, двор), convoy (escort,
 * улицы), escape (exit с ключом, комнаты), pass (survive, мост), titans (bossrush, площадь), temple (exit с
 * рычагом, мосты). Их же проверяют тесты (tests/golemGenreTopdown.test.mjs): каждая проходит checkTheme без
 * замечаний, бот проходит каждую до победы.
 * Город с бизнесами и светофорами: empire (city.businesses, city.lights, задания buy).
 * Улица с уровня глаз (camera 'behind'): boulevard (закат у моря, малый город).
 * Город с машинами (arena 'city', genre-topdown-city*.js) отдельным списком CITY_DEMOS: city (день, по-русски:
 * доставка, сбор, ограбление банка), night (будущее, по-английски: бесконечно, две жизни), vice (берег, пальмы,
 * неон, по-португальски). Их проверяет tests/golemGenreTopdownCity.test.mjs.
 */
export const DEMO_THEMES = {
  // Зомби в ночном городе, по-русски.
  zombie: {
    title: 'Мёртвая ночь', subtitle: 'Продержись на перекрёстке до рассвета', lang: 'ru', style: 'toon', setting: 'cyberpunk', music: 'horror',
    hero: { name: 'Макс', look: { kind: 'human', build: 'strong', color: '#e0772f', pants: '#2f3340', hairStyle: 'short', hair: '#3a2a1f', helmet: 'cap' }, hp: 100 },
    weapons: [{ type: 'pistol', name: 'Пистолет' }, { type: 'shotgun', name: 'Обрез', from: 2 }, { type: 'rifle', name: 'Автомат', from: 3 }],
    melee: { type: 'bat', name: 'Бита' },
    enemies: [
      { id: 'walker', name: 'Ходок', role: 'melee', hp: 60, speed: 3.2, blood: '#5f8f2a', look: { kind: 'human', skin: '#8fbf6a', color: '#5b4a3a', pants: '#3a3f4f', hairStyle: 'bald', angry: true } },
      { id: 'runner', name: 'Бегун', role: 'runner', blood: '#5f8f2a', look: { kind: 'human', build: 'slim', skin: '#a7c77f', color: '#7a2f2f', hairStyle: 'spiky', hair: '#2a2a2a', angry: true } },
      { id: 'spitter', name: 'Плевун', role: 'shooter', shot: 'spit', blood: '#7fbf2a', look: { kind: 'human', skin: '#9acb5a', color: '#4b5d3a', hairStyle: 'long', hair: '#4a3a2a', angry: true } },
      { id: 'bloater', name: 'Толстяк', role: 'bomber', blood: '#9acb2a', look: { kind: 'human', build: 'heavy', skin: '#b5c96a', color: '#8a6a3a', hairStyle: 'bald', angry: true } },
      { id: 'brute', name: 'Громила', role: 'tank', blood: '#5f8f2a', look: { kind: 'human', build: 'heavy', skin: '#7fa860', color: '#2f3340', hairStyle: 'bald', beard: '#3a3a2a', angry: true } },
    ],
    boss: { name: 'Мясник', size: 2.4, blood: '#5f8f2a', look: { kind: 'human', build: 'heavy', skin: '#86b061', color: '#6b1f1f', pants: '#2a2a33', hairStyle: 'bald', weapon: 'axe', angry: true }, minion: 'walker' },
    waves: [
      { walker: 20 },
      { walker: 24, runner: 4 },
      { walker: 26, spitter: 5, bloater: 3 },
      { walker: 30, runner: 4, spitter: 4, bloater: 4, brute: 2 },
      { walker: 10, runner: 2, spitter: 2, boss: true },
    ],
    balance: { alive: 26 },
    texts: { intro: 'Они идут со всех сторон', win: 'Рассвет! Город устоял', lose: 'Ночь забрала тебя', boss: 'Мясник вышел на охоту', bossDown: 'Мясник повержен', heal: 'Аптечка', ammo: 'Патроны' },
  },
  // Осада средневековой крепости, по-английски.
  castle: {
    title: 'Siege of Ravenhold', subtitle: 'Hold the courtyard until the warlord falls', lang: 'en', style: 'lowpoly', setting: 'medieval', music: 'medieval',
    hero: { name: 'Sir Aldric', look: { kind: 'armored', build: 'strong', color: '#2f5fb0', cape: '#1f3f80', shield: true } },
    weapons: [{ type: 'bow', name: 'Longbow' }, { type: 'crossbow', name: 'Crossbow', from: 3 }],
    melee: { type: 'sword', name: 'Sword' },
    enemies: [
      { id: 'raider', name: 'Raider', role: 'melee', look: { kind: 'human', color: '#6b4a2f', helmet: 'hood', weapon: 'sword', angry: true } },
      { id: 'berserker', name: 'Berserker', role: 'runner', look: { kind: 'human', build: 'strong', color: '#8c2f2f', helmet: 'horned', weapon: 'axe', beard: '#c9802f', angry: true } },
      { id: 'archer', name: 'Archer', role: 'shooter', shot: 'arrow', look: { kind: 'human', color: '#4f6b35', helmet: 'hood', weapon: 'bow' } },
      { id: 'firebrand', name: 'Firebrand', role: 'bomber', shot: 'fire', look: { kind: 'human', build: 'heavy', color: '#b8452a', hairStyle: 'bald', angry: true } },
      { id: 'ogre', name: 'Ogre', role: 'tank', look: { kind: 'human', build: 'heavy', skin: '#8aa05a', color: '#6b5a3a', hairStyle: 'bald', weapon: 'axe', angry: true } },
    ],
    boss: { name: 'The Black Warlord', size: 2.5, look: { kind: 'human', build: 'heavy', color: '#2a2a33', pants: '#1a1a22', boot: '#111111', helmet: 'horned', beard: '#3a2a1f', weapon: 'axe', cape: '#5a0f1a', angry: true }, minion: 'raider' },
    waves: [
      { raider: 16 },
      { raider: 20, berserker: 4 },
      { raider: 22, archer: 5, firebrand: 3 },
      { raider: 26, berserker: 4, archer: 4, firebrand: 4, ogre: 2 },
      { raider: 8, berserker: 2, archer: 2, boss: true },
    ],
    texts: { intro: 'The gates are breached. Hold the line!', win: 'Ravenhold stands', lose: 'The keep has fallen', boss: 'The Black Warlord enters the courtyard', heal: 'Healing herbs', ammo: 'Arrows' },
  },
  // Космическая станция, по-португальски.
  station: {
    title: 'Expurgo Orbital', subtitle: 'Limpe a estação antes que o núcleo desperte', lang: 'pt', style: 'toon', setting: 'space', music: 'space',
    hero: { name: 'Cabo Vega', look: { kind: 'human', build: 'strong', color: '#ff8a2a', pants: '#3a3f4f', helmet: 'visor' } },
    weapons: [{ type: 'blaster', name: 'Blaster' }, { type: 'plasma', name: 'Escopeta de plasma', from: 2 }, { type: 'launcher', name: 'Lança-foguetes', from: 4 }],
    melee: { type: 'knife', name: 'Lâmina' },
    enemies: [
      { id: 'drone', name: 'Drone', role: 'melee', look: { kind: 'robot', color: '#8a93a8' } },
      { id: 'dasher', name: 'Investidor', role: 'runner', look: { kind: 'robot', build: 'slim', color: '#d8554a' } },
      { id: 'gunner', name: 'Artilheiro', role: 'shooter', shot: 'orb', look: { kind: 'robot', color: '#5a6fd8', weapon: 'blaster' } },
      { id: 'mine', name: 'Mina viva', role: 'bomber', blood: '#ff8a2a', look: { kind: 'blob', color: '#ff8a2a', angry: true } },
      { id: 'mech', name: 'Blindado', role: 'tank', look: { kind: 'robot', build: 'heavy', color: '#4a4f5c' } },
    ],
    boss: { name: 'Núcleo Ômega', size: 2.6, shot: 'orb', look: { kind: 'robot', build: 'heavy', color: '#c43b5a', weapon: 'blaster', horns: true }, minion: 'drone' },
    waves: [
      { drone: 16 },
      { drone: 20, dasher: 4 },
      { drone: 22, gunner: 5, mine: 3 },
      { drone: 26, dasher: 4, gunner: 4, mine: 4, mech: 2 },
      { drone: 8, dasher: 2, gunner: 2, boss: true },
    ],
    texts: { intro: 'Os robôs tomaram a estação', win: 'Estação limpa', lose: 'Sinal perdido', boss: 'O núcleo despertou', heal: 'Kit médico', ammo: 'Células de energia' },
  },
  // Застава в пустыне: защитить генератор во дворе за стеной, по-русски.
  outpost: {
    title: 'Пыльный рубеж', subtitle: 'Банда идёт на заставу. Генератор должен работать', lang: 'ru', style: 'lowpoly', setting: 'desert', music: 'hyper',
    objective: { type: 'defend', name: 'Генератор', hp: 800 }, arena: { kind: 'yard' },
    hero: { name: 'Рейнджер', look: { kind: 'human', build: 'strong', color: '#c9802f', pants: '#4a3a2a', helmet: 'hat', hairStyle: 'short' } },
    weapons: [{ type: 'pistol', name: 'Револьвер' }, { type: 'shotgun', name: 'Дробовик', from: 2 }, { type: 'rifle', name: 'Карабин', from: 3 }],
    melee: { type: 'knife', name: 'Нож' },
    enemies: [
      { id: 'raider', name: 'Налётчик', role: 'melee', look: { kind: 'human', color: '#8a5a34', helmet: 'hood', angry: true } },
      { id: 'biker', name: 'Байкер', role: 'runner', look: { kind: 'human', build: 'slim', color: '#2f3340', helmet: 'cap', angry: true } },
      { id: 'sniper', name: 'Стрелок', role: 'shooter', look: { kind: 'human', color: '#6b5a4a', helmet: 'hat', weapon: 'rifle' } },
      { id: 'dynamite', name: 'Подрывник', role: 'bomber', look: { kind: 'human', build: 'heavy', color: '#b8452a', hairStyle: 'bald', angry: true } },
      { id: 'chief', name: 'Вожак', role: 'tank', look: { kind: 'human', build: 'heavy', color: '#3a2a20', hairStyle: 'bald', beard: true, angry: true } },
    ],
    waves: [
      { raider: 12, sniper: 3 },
      { raider: 14, sniper: 4, biker: 2, event: 'ambush' },
      { raider: 16, sniper: 5, dynamite: 3, event: 'elite' },
      { raider: 18, sniper: 5, biker: 3, chief: 1, event: 'brute' },
    ],
    texts: { intro: 'Держи двор, пока генератор шлёт сигнал', win: 'Помощь пришла. Застава устояла', lose: 'Застава пала' },
  },
  // Соляной обоз через деревню: довести повозку улицами, по-английски.
  convoy: {
    title: 'The Salt Road', subtitle: 'Bring the wagon through the burning village', lang: 'en', style: 'toon', setting: 'medieval', music: 'medieval',
    objective: { type: 'escort', name: 'Salt wagon', hp: 650 }, arena: { kind: 'streets' },
    hero: { name: 'Bram', look: { kind: 'armored', build: 'strong', color: '#4f6b35', cape: '#2f4a25', helmet: 'kettle' } },
    weapons: [{ type: 'bow', name: 'Longbow' }, { type: 'crossbow', name: 'Crossbow', from: 2 }],
    melee: { type: 'axe', name: 'Axe' },
    enemies: [
      { id: 'bandit', name: 'Bandit', role: 'melee', look: { kind: 'human', color: '#7a5236', helmet: 'hood', weapon: 'sword', angry: true } },
      { id: 'rammer', name: 'Ram-bearer', role: 'runner', look: { kind: 'human', build: 'strong', color: '#8c2f2f', helmet: 'horned', weapon: 'axe', angry: true } },
      { id: 'archer', name: 'Archer', role: 'shooter', shot: 'arrow', look: { kind: 'human', color: '#4f6b35', helmet: 'hood', weapon: 'bow' } },
      { id: 'torch', name: 'Torchman', role: 'bomber', shot: 'fire', look: { kind: 'human', build: 'heavy', color: '#b8452a', hairStyle: 'bald', angry: true } },
      { id: 'troll', name: 'Troll', role: 'tank', look: { kind: 'creature', build: 'heavy', color: '#6b7a4a', ears: 'pointy', angry: true } },
    ],
    mix: { bandit: 5, rammer: 3, archer: 1.5, torch: 1, troll: 0.6 },
    texts: { intro: 'Keep the wagon moving', win: 'The salt reached the keep', lose: 'The wagon burned' },
  },
  // Побег со станции: ключ-карта у капатаза, выход к капсуле через комнаты, по-португальски.
  escape: {
    title: 'Fuga da Kepler-9', subtitle: 'Tome o cartão do capataz e corra para a cápsula', lang: 'pt', style: 'neon', setting: 'space', music: 'space',
    objective: { type: 'exit', zones: 3, item: 'key', name: 'Cartão de acesso' }, arena: { kind: 'rooms' },
    hero: { name: 'Engenheira Rios', look: { kind: 'human', build: 'slim', color: '#2fa7d8', pants: '#2f3340', hairStyle: 'ponytail', hair: '#3a2a1f' } },
    weapons: [{ type: 'laser', name: 'Pistola laser' }, { type: 'plasma', name: 'Escopeta de plasma', from: 2 }],
    melee: { type: 'club', name: 'Chave inglesa' },
    enemies: [
      { id: 'crawler', name: 'Rastejador', role: 'melee', blood: '#7fbf2a', look: { kind: 'creature', color: '#4a6b3a', ears: 'none', angry: true } },
      { id: 'leaper', name: 'Saltador', role: 'runner', blood: '#7fbf2a', look: { kind: 'creature', build: 'slim', color: '#6b3a6b', ears: 'pointy', tail: 'long', angry: true } },
      { id: 'spitter', name: 'Cuspidor', role: 'shooter', shot: 'spit', blood: '#7fbf2a', look: { kind: 'creature', color: '#3a6b5a', ears: 'none' } },
      { id: 'pod', name: 'Casulo', role: 'bomber', blood: '#b45cf0', look: { kind: 'blob', color: '#b45cf0' } },
      { id: 'warden', name: 'Capataz', role: 'tank', look: { kind: 'robot', build: 'heavy', color: '#c43b5a' } },
    ],
    texts: { intro: 'A estação foi tomada', win: 'A cápsula partiu', lose: 'Ninguém escapou' },
  },
  // Мост над ущельем: продержаться две минуты против гоблинов, по-английски.
  pass: {
    title: 'Hold the Gorge', subtitle: 'Two minutes until the rangers arrive', lang: 'en', style: 'lowpoly', setting: 'fantasy', music: 'epic',
    objective: { type: 'survive', time: 120 }, arena: { kind: 'bridge' },
    hero: { name: 'Elowen', look: { kind: 'human', build: 'slim', color: '#2f8a5a', cape: '#1f5a3a', hairStyle: 'long', hair: '#e8c46a', ears: 'pointy' } },
    weapons: [{ type: 'bow', name: 'Elven bow' }, { type: 'staff', name: 'Storm staff', from: 3 }],
    melee: { type: 'sword', name: 'Blade' },
    enemies: [
      { id: 'goblin', name: 'Goblin', role: 'melee', look: { kind: 'creature', color: '#6b8a3a', ears: 'long', angry: true } },
      { id: 'warg', name: 'Warg', role: 'runner', look: { kind: 'creature', build: 'strong', color: '#5a5a66', ears: 'pointy', tail: 'long', angry: true } },
      { id: 'slinger', name: 'Slinger', role: 'shooter', shot: 'orb', look: { kind: 'creature', color: '#8a7a3a', ears: 'long', weapon: 'staff' } },
      { id: 'imp', name: 'Fire imp', role: 'bomber', shot: 'fire', look: { kind: 'blob', color: '#ff8a2a', horns: true } },
      { id: 'ogre', name: 'Ogre', role: 'tank', look: { kind: 'creature', build: 'heavy', color: '#7a6a4a', ears: 'round', angry: true } },
    ],
    texts: { win: 'The rangers are here', lose: 'The gorge is lost' },
  },
  // Титаны бездны: три босса подряд со своими приёмами, по-русски.
  titans: {
    title: 'Бездна титанов', subtitle: 'Три стража бездны, один за другим', lang: 'ru', style: 'toon', setting: 'underwater', music: 'epic',
    objective: 'bossrush', arena: { kind: 'open', size: 'large' },
    hero: { name: 'Марина', look: { kind: 'armored', color: '#2fc4b0', helmet: 'visor' } },
    weapons: [{ type: 'harpoon', name: 'Гарпун' }, { type: 'plasma', name: 'Импульсник', from: 2 }],
    melee: { type: 'spear', name: 'Трезубец' },
    enemies: [
      { id: 'crab', name: 'Крабик', role: 'melee', look: { kind: 'creature', color: '#e8644a', ears: 'none', angry: true } },
      { id: 'eel', name: 'Угорь', role: 'runner', look: { kind: 'creature', build: 'slim', color: '#3a6b5a', tail: 'long', ears: 'none' } },
    ],
    bosses: [
      { name: 'Краб-молот', size: 2.2, hp: 750, moves: ['slam', 'charge', 'summon'], minion: 'crab', look: { kind: 'creature', build: 'heavy', color: '#c43b2a', ears: 'none', horns: true, angry: true } },
      { name: 'Королева медуз', size: 2.3, hp: 900, moves: ['fan', 'ring', 'summon'], shot: 'orb', minion: 'eel', look: { kind: 'blob', color: '#b45cf0', crown: true } },
      { name: 'Кракен', size: 2.7, hp: 1150, moves: ['rain', 'slam', 'ring', 'charge'], minion: 'crab', look: { kind: 'creature', color: '#7a2fd0', ears: 'none', horns: true, angry: true } },
    ],
    texts: { intro: 'Три стража, один за другим', win: 'Бездна затихла', lose: 'Бездна забрала тебя' },
  },
  // Храм в джунглях: рычаг открывает ворота, мосты над пропастями, по-португальски.
  temple: {
    title: 'O Templo Perdido', subtitle: 'Puxe a alavanca e alcance a saída do templo', lang: 'pt', style: 'toon', setting: 'nature', music: 'adventure',
    objective: { type: 'exit', zones: 3, item: 'lever', name: 'Alavanca' }, arena: { kind: 'bridge' },
    hero: { name: 'Ana', look: { kind: 'human', color: '#c9802f', pants: '#4a3a2a', helmet: 'hat', hairStyle: 'ponytail', hair: '#2a1a10' } },
    weapons: [{ type: 'pistol', name: 'Pistola' }, { type: 'shotgun', name: 'Espingarda', from: 2 }],
    melee: { type: 'knife', name: 'Facão' },
    enemies: [
      { id: 'monkey', name: 'Macaco', role: 'melee', look: { kind: 'creature', color: '#8a5a34', ears: 'round', tail: 'long', angry: true } },
      { id: 'jaguar', name: 'Onça', role: 'runner', look: { kind: 'creature', build: 'slim', color: '#d8a23a', ears: 'round', tail: 'long', angry: true } },
      { id: 'blowgun', name: 'Zarabatana', role: 'shooter', shot: 'spit', look: { kind: 'human', color: '#4f6b35', helmet: 'hood' } },
      { id: 'idol', name: 'Ídolo', role: 'tank', look: { kind: 'robot', build: 'heavy', color: '#7a8a6a' } },
    ],
    texts: { intro: 'O templo desperta', win: 'Você escapou do templo', lose: 'O templo venceu' },
  },
}

// Город с машинами: темы, как их пишет агент по дополнению к описанию (server/utils/golemKitGenreCity.ts).
export const CITY_DEMOS = {
  // Просьба с прода: один город, один герой, машины едут сами, магазины и банк, здоровье и деньги. По-русски, день.
  city: {
    title: 'Большой куш', subtitle: 'Один город, одна машина и банк на углу', lang: 'ru', style: 'toon', setting: 'modern', music: 'hyper',
    arena: { kind: 'city', size: 'medium' },
    city: { style: 'modern', traffic: 1, people: 1, police: 1, cash: 50, lives: 3, places: [{ kind: 'shop', name: 'Продукты' }, { kind: 'bank', name: 'Банк' }, { kind: 'hospital', name: 'Аптека' }, { kind: 'garage', name: 'Гараж' }, { kind: 'home', name: 'Квартира' }, { kind: 'shop', name: 'Ломбард' }], car: { kind: 'car', color: '#e0772f' } },
    missions: [{ type: 'deliver', name: 'Срочная посылка', pay: 200 }, { type: 'collect', name: 'Тайники', item: 'Пакеты', count: 5, pay: 300 }, { type: 'heist', name: 'Банк на углу', place: 'bank', pay: 800 }],
    hero: { name: 'Макс', hp: 100, look: { kind: 'human', build: 'strong', color: '#3f6fb5', pants: '#2f3340', hairStyle: 'short', hair: '#3a2a1f' } },
    weapons: [{ type: 'pistol', name: 'Пистолет' }, { type: 'shotgun', name: 'Дробовик', from: 3 }], melee: { type: 'bat', name: 'Бита' },
    enemies: [
      { id: 'thug', name: 'Бандит', role: 'melee', look: { color: '#6b5a4a', hairStyle: 'spiky', angry: true } },
      { id: 'gunman', name: 'Стрелок', role: 'shooter', look: { color: '#3d4a5c', helmet: 'cap', weapon: 'pistol' } }],
    texts: { intro: 'Город твой. Бери машину и за дело', win: 'Город у тебя в кармане', lose: 'Город тебя переиграл' },
  },
  // Просьба с прода: телефон горизонтально, бесконечно, две жизни. Ночной город будущего, по-английски.
  night: {
    title: 'Neon Run', subtitle: 'Endless jobs in a city that never sleeps', lang: 'en', style: 'neon', setting: 'cyberpunk', music: 'retro',
    arena: { kind: 'city', size: 'large' },
    city: { style: 'future', traffic: 1.4, people: 1, police: 1, lives: 2, endless: true },
    missions: [{ type: 'steal', name: 'Hot wheels', pay: 300 }, { type: 'race', name: 'Midnight sprint', points: 4, pay: 350 }, { type: 'escape', name: 'Heat', stars: 3, pay: 400 }, { type: 'fight', name: 'Turf war', count: 8, pay: 450 }],
    hero: { name: 'Jax', look: { kind: 'human', build: 'slim', color: '#22e8ff', pants: '#24283f', hairStyle: 'spiky', hair: '#ff2e93' } },
    weapons: [{ type: 'pistol', name: 'Sidearm' }, { type: 'smg', name: 'SMG', from: 2 }], melee: { type: 'knife', name: 'Blade' },
    enemies: [
      { id: 'ganger', name: 'Ganger', role: 'melee', look: { color: '#ff2e93', hairStyle: 'spiky', angry: true } },
      { id: 'sniper', name: 'Gunner', role: 'shooter', look: { kind: 'robot', color: '#5a6fd8', weapon: 'blaster' }, shot: 'orb' }],
    texts: { intro: 'Take a car. The city pays', lose: 'Out of lives' },
  },
  // «Берег, пальмы, неон, закат»: стиль vice у моря, по-португальски.
  vice: {
    title: 'Costa Neon', subtitle: 'Praia, palmeiras e sirenes ao pôr do sol', lang: 'pt', style: 'toon', setting: 'retro', music: 'retro',
    arena: { kind: 'city', size: 'medium' },
    city: { style: 'vice', sea: true, traffic: 1.2, people: 1.2, police: 1, cash: 100, lives: 3, car: { kind: 'car', color: '#ff5fa2' } },
    missions: [{ type: 'race', name: 'Corrida na orla', points: 3, pay: 250 }, { type: 'heist', name: 'Joalheria', place: 'shop', pay: 600 }, { type: 'earn', name: 'Primeiro milhão', cash: 1200 }],
    hero: { name: 'Rico', look: { kind: 'human', build: 'normal', color: '#ff7ab0', pants: '#f4efe6', hairStyle: 'short', hair: '#2a1a10' } },
    weapons: [{ type: 'pistol', name: 'Pistola' }, { type: 'rifle', name: 'Fuzil', from: 2 }], melee: { type: 'bat', name: 'Taco' },
    texts: { intro: 'A orla é sua', win: 'A cidade é sua', lose: 'O sol se pôs para você' },
  },
  // «Как GTA 6»: улица с уровня глаз, камера из-за спины (camera 'behind'): малый город у моря на закате, неон,
  // пальмы, прохожие группами, светофоры по умолчанию. Основа будущей игры-примера.
  boulevard: {
    title: 'Неоновый бульвар', subtitle: 'Закат, пальмы, неон и полиция на хвосте', lang: 'ru', style: 'toon', setting: 'retro', music: 'retro', camera: 'behind',
    arena: { kind: 'city', size: 'small' },
    city: { style: 'vice', sea: true, traffic: 1.2, people: 1.6, police: 1, cash: 100, lives: 3, car: { kind: 'car', color: '#ff5fa2' }, places: [{ kind: 'shop', name: 'Лавка у пляжа' }, { kind: 'bank', name: 'Банк' }, { kind: 'hospital', name: 'Клиника' }, { kind: 'garage', name: 'Гараж' }, { kind: 'home', name: 'Мотель' }] },
    missions: [{ type: 'deliver', name: 'Пицца на пляж', pay: 200 }, { type: 'collect', name: 'Кассеты', item: 'Кассеты', count: 4, pay: 250 }, { type: 'heist', name: 'Лавка у пляжа', place: 'shop', pay: 500 }, { type: 'escape', name: 'Хвост', stars: 2, pay: 300 }],
    hero: { name: 'Тони', look: { kind: 'human', build: 'normal', color: '#2fd6c4', pants: '#f4efe6', hairStyle: 'short', hair: '#2a1a10' } },
    weapons: [{ type: 'pistol', name: 'Пистолет' }, { type: 'smg', name: 'Автомат', from: 3 }], melee: { type: 'bat', name: 'Бита' },
    texts: { intro: 'Бульвар твой. Бери машину', win: 'Бульвар у тебя в кармане', lose: 'Закат без тебя' },
  },
  // Просьба с прода: зарабатывать, грабить, покупать бизнесы. Светофоры (строгие: за красный при полиции звезда),
  // три бизнеса с доходом, цель: владеть двумя.
  empire: {
    title: 'Хозяин района', subtitle: 'Зарабатывай, скупай бизнесы и держи район', lang: 'ru', style: 'toon', setting: 'modern', music: 'hyper',
    arena: { kind: 'city', size: 'medium' },
    city: {
      style: 'modern', traffic: 1.2, people: 1, police: 1, cash: 300, lives: 3, lights: 'strict', car: { kind: 'car', color: '#2f9e6b' },
      businesses: [{ kind: 'cafe', name: 'Кофейня', price: 400, income: 60 }, { kind: 'taxi', name: 'Таксопарк', price: 900, income: 120 }, { kind: 'club', name: 'Клуб «Ночь»', price: 1500, income: 220 }],
    },
    missions: [{ type: 'deliver', name: 'Первые деньги', pay: 250 }, { type: 'buy', name: 'Своё дело' }, { type: 'heist', name: 'Касса магазина', place: 'shop', pay: 400 }, { type: 'buy', name: 'Хозяин района', count: 2, pay: 500 }],
    hero: { name: 'Гоша', hp: 100, look: { kind: 'human', build: 'strong', color: '#2f9e6b', pants: '#2f3340', hairStyle: 'short', hair: '#2a1a10' } },
    weapons: [{ type: 'pistol', name: 'Пистолет' }, { type: 'smg', name: 'Автомат', from: 3 }], melee: { type: 'bat', name: 'Бита' },
    texts: { intro: 'Район ждёт хозяина', win: 'Район твой', lose: 'Район остался чужим', bought: 'Теперь это твоё' },
  },
}
