/*
 * genre-topdown-city-theme.js: поля темы «город с машинами» движка genre-topdown.js (arena: 'city').
 *
 * Камера из-за спины (camera: 'behind'): city.eye = true, размер по умолчанию small (genre-topdown-city-eye.js).
 * Тема (данные агента): arena: { kind: 'city', size }, раздел city { style, traffic, people, police, cash, lives,
 * endless, places, car, businesses, lights } и цепочка заданий missions [{ type, name, pay, time, ... }]. Город сам строит кварталы,
 * дороги, поток машин, пешеходов, полицию и розыск (genre-topdown-city*.js); задания идут по очереди, после
 * последнего победа (endless: по кругу без победы). cityMode(raw) решает, город ли это; cleanCity(raw, ...)
 * никогда не бросает: битое заменяет значениями по умолчанию и пишет замечания.
 * Бизнесы (city.businesses: список { kind, name, price, income, every } или true: набор по размеру города; задание
 * buy без списка тоже даёт набор) и светофоры (city.lights: true или 'strict': проезд на красный при полиции даёт
 * звезду) включаются только своими полями: тема без них даёт тот же город, что и раньше.
 * Списки города отдельно от ARENAS, GOALS и SOUND_KEYS движка: те обязаны быть в основном описании для агента,
 * а оно у предела длины; город описан своим дополнением (server/utils/golemKitGenreCity.ts).
 * Без three и DOM: тесты гоняют на голом node (tests/golemGenreTopdownCity.test.mjs).
 */
export const CITY_STYLES = ['modern', 'vice', 'future']
// Размер города в кварталах (по x и по z).
export const CITY_SIZES = { small: [3, 2], medium: [4, 3], large: [6, 4] }
// Задания: доставка на время, гонка по точкам, ограбление с уходом в убежище, уйти от розыска, собрать предметы,
// разбить банду, угнать машину в гараж, накопить сумму, купить бизнес (владеть count бизнесами).
export const MISSIONS = ['deliver', 'race', 'heist', 'escape', 'collect', 'fight', 'steal', 'earn', 'buy']
export const PLACES = ['shop', 'bank', 'hospital', 'garage', 'home']
export const CITY_SOUND_KEYS = ['horn', 'siren', 'engine', 'crash', 'cash']
// (автобус не годится: машина героя по размеру легковой — вышел бы игрушечный)
export const CAR_MODELS = ['sedan', 'suv', 'taxi', 'police', 'pickup', 'van', 'minivan']
export const CITY_CARS = ['car', 'truck']
// Бизнесы: вид даёт имя, цвет вывески и цену с доходом по умолчанию (доход раз в every секунд).
export const BUSINESSES = ['cafe', 'store', 'gym', 'taxi', 'club', 'hotel']
export const BIZ_PRICE = { cafe: 400, store: 600, gym: 800, taxi: 1000, club: 1500, hotel: 2500 }
export const BIZ_EVERY = 20
// Цвет вывески, козырька и точки на карте по виду бизнеса; знак владельца на вывеске, карте и экране.
export const BIZ_COLOR = { cafe: '#ff9f43', store: '#5ad1e8', gym: '#9be05a', taxi: '#ffd23a', club: '#ff5fd0', hotel: '#b98cff' }
export const OWNER = '♛'
// Сколько входов вмещает город: по два на квартал домов (genre-topdown-city-plan.js).
export const CITY_SLOTS = { small: 10, medium: 18, large: 38 }
const BIZ_ALIAS = { shop: 'store', market: 'store', bar: 'club', disco: 'club', casino: 'club', restaurant: 'cafe', diner: 'cafe', pizzeria: 'cafe', motel: 'hotel', cab: 'taxi', cabs: 'taxi', fitness: 'gym' }
const BIZ_DEF = { small: ['cafe', 'store'], medium: ['cafe', 'store', 'club'], large: ['cafe', 'store', 'taxi', 'club'] }
const MISSION_ALIAS = { delivery: 'deliver', courier: 'deliver', taxi: 'deliver', checkpoints: 'race', checkpoint: 'race', robbery: 'heist', rob: 'heist', bank: 'heist', chase: 'escape', wanted: 'escape', flee: 'escape', pickup: 'collect', gather: 'collect', gang: 'fight', war: 'fight', kill: 'fight', carjack: 'steal', theft: 'steal', money: 'earn', cash: 'earn', own: 'buy', business: 'buy', invest: 'buy' }
const PLACE_ALIAS = { store: 'shop', market: 'shop', pharmacy: 'hospital', clinic: 'hospital', medic: 'hospital', repair: 'garage', service: 'garage', hideout: 'home', safehouse: 'home', house: 'home' }
// Боевые цели движка: тема с arena 'city' и такой целью без раздела city остаётся улицами (так было до города).
const COMBAT_GOALS = ['waves', 'wave', 'horde', 'survive', 'hold', 'timer', 'defend', 'protect', 'guard', 'escort', 'convoy', 'payload', 'exit', 'escape_key', 'key', 'explore', 'bossrush', 'bosses', 'boss']
const STYLE_BY_SETTING = { retro: 'vice', cyberpunk: 'future', space: 'future' }
const PAY = { deliver: 200, race: 300, heist: 500, escape: 250, collect: 300, fight: 400, steal: 350, earn: 0, buy: 0 }

export const CITY_TEXTS = {
  ru: {
    intro: 'Город твой. Бери машину и за дело', cash: 'Деньги', wantedUp: 'Розыск', escaped: 'Ты оторвался', lifeLost: 'Минус жизнь', lives: 'Жизни',
    done: 'Задание выполнено', failed: 'Не вышло. Ещё раз', free: 'Свободная игра', carFire: 'Машина горит! Выходи', noCash: 'Не хватает денег', healed: 'Здоровье в порядке', repaired: 'Машина как новая',
    robbing: 'Держись у входа', robbed: 'Касса твоя', jacked: 'Машина твоя', cop: 'Патрульный', swat: 'Спецназ', thug: 'Бандит', gunman: 'Стрелок', next: 'Задание {n} из {m}',
    shop: 'Магазин', bank: 'Банк', hospital: 'Больница', garage: 'Гараж', home: 'Убежище',
    deliver: 'Доставка', race: 'Гонка', heist: 'Ограбление', escape: 'Погоня', collect: 'Сбор', fight: 'Разборка', steal: 'Угон', earn: 'Заработок', buy: 'Своё дело',
    cafe: 'Кафе', store: 'Лавка', gym: 'Спортзал', taxi: 'Таксопарк', club: 'Клуб', hotel: 'Отель', bought: 'Теперь это твоё', income: 'Доход ${n} раз в {m} с', goBuy: 'Купи: {name}', owned: 'Бизнесы: {n} из {m}', redLight: 'Проезд на красный',
    pick: 'Забери груз', drop: 'Довези груз', toFinish: 'К точке {n} из {m}', goRob: 'Доберись: {name}', hide: 'Оторвись и в убежище', items: 'Собери: {n} из {m}', gang: 'Банда: {n} из {m}', takeCar: 'Угони машину', toGarage: 'Отгони в гараж', save: 'Накопи {n}',
    keys: ['E: сесть в машину и выйти', 'В машине WASD: куда ехать (назад с места: задом), пробел: ручник'], touch: ['Машина: кнопка сесть и выйти, стик рулит'],
    keysEye: ['Щелчок: мышь крутит камеру (и ← →), правая кнопка: прицел', 'E: машина; W газ, S тормоз и назад, A D руль, пробел: ручник'], touchEye: ['Палец справа: камера; в машине стик руль, педали газ и тормоз'],
  },
  en: {
    intro: 'The city is yours. Grab a car and go', cash: 'Cash', wantedUp: 'Wanted', escaped: 'You lost them', lifeLost: 'Life lost', lives: 'Lives',
    done: 'Mission complete', failed: 'Failed. Try again', free: 'Free roam', carFire: 'The car is on fire! Get out', noCash: 'Not enough cash', healed: 'Health restored', repaired: 'Car repaired',
    robbing: 'Hold the entrance', robbed: 'The cash is yours', jacked: 'The car is yours', cop: 'Patrol cop', swat: 'SWAT', thug: 'Thug', gunman: 'Gunman', next: 'Mission {n} of {m}',
    shop: 'Shop', bank: 'Bank', hospital: 'Hospital', garage: 'Garage', home: 'Hideout',
    deliver: 'Delivery', race: 'Race', heist: 'Heist', escape: 'Chase', collect: 'Pickup run', fight: 'Showdown', steal: 'Car theft', earn: 'Hustle', buy: 'Own business',
    cafe: 'Cafe', store: 'Store', gym: 'Gym', taxi: 'Taxi depot', club: 'Club', hotel: 'Hotel', bought: 'It is yours now', income: 'Pays ${n} every {m} s', goBuy: 'Buy: {name}', owned: 'Businesses: {n} of {m}', redLight: 'Ran a red light',
    pick: 'Pick up the cargo', drop: 'Deliver the cargo', toFinish: 'Checkpoint {n} of {m}', goRob: 'Get to: {name}', hide: 'Lose them and hide', items: 'Collect: {n} of {m}', gang: 'Gang: {n} of {m}', takeCar: 'Steal the car', toGarage: 'Drive it to the garage', save: 'Save up {n}',
    keys: ['E: enter and leave a car', 'In a car WASD: where to go (back from a stop: reverse), Space: handbrake'], touch: ['Car: the button gets in and out, the stick drives'],
    keysEye: ['Click: the mouse turns the camera (and ← →), right button: aim', 'E: car; W gas, S brake and reverse, A D steer, Space: handbrake'], touchEye: ['Drag right: camera; in a car the stick steers, pedals drive'],
  },
  pt: {
    intro: 'A cidade é sua. Pegue um carro e vá', cash: 'Dinheiro', wantedUp: 'Procurado', escaped: 'Você despistou', lifeLost: 'Menos uma vida', lives: 'Vidas',
    done: 'Missão cumprida', failed: 'Não deu. De novo', free: 'Jogo livre', carFire: 'O carro pegou fogo! Saia', noCash: 'Dinheiro insuficiente', healed: 'Saúde restaurada', repaired: 'Carro consertado',
    robbing: 'Segure a entrada', robbed: 'O caixa é seu', jacked: 'O carro é seu', cop: 'Patrulheiro', swat: 'Tropa de choque', thug: 'Bandido', gunman: 'Atirador', next: 'Missão {n} de {m}',
    shop: 'Loja', bank: 'Banco', hospital: 'Hospital', garage: 'Oficina', home: 'Esconderijo',
    deliver: 'Entrega', race: 'Corrida', heist: 'Assalto', escape: 'Perseguição', collect: 'Coleta', fight: 'Acerto de contas', steal: 'Roubo de carro', earn: 'Grana', buy: 'Negócio próprio',
    cafe: 'Café', store: 'Mercado', gym: 'Academia', taxi: 'Frota de táxi', club: 'Boate', hotel: 'Hotel', bought: 'Agora é seu', income: 'Rende ${n} a cada {m} s', goBuy: 'Compre: {name}', owned: 'Negócios: {n} de {m}', redLight: 'Furou o sinal vermelho',
    pick: 'Pegue a carga', drop: 'Entregue a carga', toFinish: 'Ponto {n} de {m}', goRob: 'Chegue em: {name}', hide: 'Despiste e se esconda', items: 'Colete: {n} de {m}', gang: 'Gangue: {n} de {m}', takeCar: 'Roube o carro', toGarage: 'Leve para a oficina', save: 'Junte {n}',
    keys: ['E: entrar e sair do carro', 'No carro WASD: para onde ir (para trás parado: ré), Espaço: freio'], touch: ['Carro: o botão entra e sai, o analógico dirige'],
    keysEye: ['Clique: o mouse gira a câmera (e ← →), botão direito: mirar', 'E: carro; W acelera, S freia e dá ré, A D viram, Espaço: freio'], touchEye: ['Arraste à direita: câmera; no carro analógico vira, pedais'],
  },
}
// Тексты города, которые тема может заменить своими (texts).
const TEXT_KEYS = ['escaped', 'lifeLost', 'done', 'failed', 'free', 'robbed', 'jacked', 'wantedUp', 'bought']

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const low = (v) => String(v || '').trim().toLowerCase()
const missionType = (v) => { const t = low(isObj(v) ? v.type || v.kind : v); return MISSIONS.includes(t) ? t : MISSION_ALIAS[t] && Object.prototype.hasOwnProperty.call(MISSION_ALIAS, t) ? MISSION_ALIAS[t] : '' }

// Город ли это: arena 'city' и (раздел city, задания, цель-задание или цели нет вовсе). Тема с arena 'city' и
// боевой целью без раздела city: прежние улицы.
export function cityMode(raw) {
  if (!isObj(raw)) return false
  const kind = low(typeof raw.arena === 'string' ? raw.arena : isObj(raw.arena) ? raw.arena.kind : '')
  if (kind !== 'city') return false
  if (isObj(raw.city) || Array.isArray(raw.missions)) return true
  const o = raw.objective, t = low(isObj(o) ? o.type : o)
  return !t || !COMBAT_GOALS.includes(t)
}

function cleanMission(raw, i, X, enemies, text, warn) {
  const r = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}, type = missionType(r)
  if (!type) { warn('missions[' + i + '].type: ' + MISSIONS.join(' ')); return null }
  const m = { type, name: text(r.name, 28) || X[type], pay: Math.round(num(r.pay, PAY[type], 0, 99999)) }
  if (type === 'deliver' || type === 'race' || type === 'collect') m.time = Math.round(num(r.time, 0, 20, 600))
  if (type === 'race') m.points = Math.round(num(r.points, 4, 2, 8))
  if (type === 'heist') m.place = r.place === 'shop' ? 'shop' : 'bank'
  if (type === 'escape') m.stars = Math.round(num(r.stars, 3, 1, 5))
  if (type === 'collect') { m.count = Math.round(num(r.count, 6, 3, 12)); m.item = text(r.item, 20) }
  if (type === 'fight') {
    m.count = Math.round(num(r.count, 8, 3, 20))
    const id = low(r.enemy).replace(/[^a-z0-9_]/g, '')
    m.enemy = id && Object.prototype.hasOwnProperty.call(enemies, id) ? id : ''
    if (r.enemy !== undefined && !m.enemy) warn('missions[' + i + '].enemy: no such enemy')
  }
  if (type === 'earn') m.cash = Math.round(num(r.cash, 1000, 50, 99999))
  // buy: владеть count бизнесами; без count (0): купить ещё один.
  if (type === 'buy') m.count = Math.round(num(r.count, 0, 1, 6))
  return m
}

// Враги города по умолчанию (тема своих не дала): бандит и стрелок эпохи. names и looks: набор эпохи темы.
export const cityFoes = (names, looks) => [{ id: 'thug', role: 'melee', name: names[1], look: looks[0] }, { id: 'gunman', role: 'shooter', name: names[3], look: looks[2] }]
// Полиция: патрульный и спецназ, если тема не дала врагов с такими id (тогда их вид и числа из темы).
const POLICE = {
  cop: { role: 'shooter', look: { kind: 'human', color: '#27477f', pants: '#1a2740', helmet: 'cap', weapon: 'pistol' }, hp: 50, speed: 3.4, damage: 8, size: 1 },
  swat: { role: 'tank', look: { kind: 'armored', build: 'heavy', color: '#22252e', helmet: 'visor', weapon: 'rifle' }, hp: 180, speed: 2.6, damage: 14, size: 1.2 },
}
export function addPolice(enemies, X, shot) {
  for (const id of ['cop', 'swat']) if (!Object.prototype.hasOwnProperty.call(enemies, id)) enemies[id] = { id, name: X[id], model: null, shot, blood: undefined, ...POLICE[id], look: { ...POLICE[id].look } }
}

/**
 * Раздел city и задания темы -> { city, objective, texts, arena }.
 * o: { lang, setting, enemies (уже с полицией), text: cleanText, warn, texts: тексты темы (raw.texts) }.
 */
export function cleanCity(raw, o) {
  const { lang, warn, text, enemies } = o, X = CITY_TEXTS[lang] || CITY_TEXTS.en
  const c = isObj(raw.city) ? raw.city : {}
  if (raw.city !== undefined && !isObj(raw.city)) warn('city: an object { style, traffic, ... } expected')
  const ar = isObj(raw.arena) ? raw.arena : {}
  // Камера из-за спины (o.camera 'behind'): улица с уровня глаз, по умолчанию малый город (с земли всё наполнено).
  const eye = o.camera === 'behind'
  const size = Object.prototype.hasOwnProperty.call(CITY_SIZES, ar.size) ? ar.size : (ar.size !== undefined && warn('arena.size: small medium large'), eye ? 'small' : 'medium')
  const style = CITY_STYLES.includes(c.style) ? c.style : (c.style !== undefined && warn('city.style: ' + CITY_STYLES.join(' ')), STYLE_BY_SETTING[o.setting] || 'modern')
  const texts = { ...X, keys: (eye ? X.keysEye : X.keys).slice(), touch: (eye ? X.touchEye : X.touch).slice() }
  const tx = isObj(o.texts) ? o.texts : {}
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = text(tx[k], 60) || texts[k]
  // Места: виды по порядку или { kind, name }; без списка набор по размеру города.
  const def = size === 'small' ? ['shop', 'bank', 'hospital', 'garage', 'home'] : ['shop', 'bank', 'hospital', 'garage', 'home', 'shop']
  const places = []
  for (const [i, p0] of (Array.isArray(c.places) && c.places.length ? c.places.slice(0, 8) : def).entries()) {
    const p = typeof p0 === 'string' ? { kind: p0 } : isObj(p0) ? p0 : {}
    let kind = low(p.kind || p.type)
    kind = Object.prototype.hasOwnProperty.call(PLACE_ALIAS, kind) ? PLACE_ALIAS[kind] : kind
    if (!PLACES.includes(kind)) { warn('city.places[' + i + ']: ' + PLACES.join(' ')); continue }
    places.push({ kind, name: text(p.name, 18) || texts[kind] })
  }
  if (c.places !== undefined && !Array.isArray(c.places)) warn('city.places: a list expected')
  for (const k of ['hospital', 'garage', 'home']) if (!places.some((p) => p.kind === k)) places.push({ kind: k, name: texts[k] })
  // Своя машина героя у старта (по желанию): вид и цвет.
  const cr = isObj(c.car) ? c.car : {}
  // model: вид машины героя из запечённых golem-cars@1 (только камера behind; look3d-cars.js CAR_KINDS)
  const car = { kind: CITY_CARS.includes(cr.kind) ? cr.kind : 'car', color: hex(cr.color) || '', model: CAR_MODELS.includes(cr.model) ? cr.model : '' }
  const city = {
    style, size, nx: CITY_SIZES[size][0], nz: CITY_SIZES[size][1],
    traffic: num(c.traffic, 1, 0, 2), people: num(c.people, 1, 0, 2), police: num(c.police === false ? 0 : c.police === true ? 1 : c.police, 1, 0, 2),
    cash: Math.round(num(c.cash, 0, 0, 99999)), lives: Math.round(num(c.lives, 3, 1, 9)), loot: num(c.loot, 1, 0.2, 5),
    sea: c.sea === undefined ? style === 'vice' : !!c.sea, endless: !!c.endless, places, car,
    gang: Object.keys(enemies).filter((id) => id !== 'cop' && id !== 'swat'),
  }
  if (eye) city.eye = true
  // Аркадная езда (genre-ballcar.js, genre-topdown-city-ramps.js): ручник подбрасывает машину, занос с подскоком,
  // трамплины в скверах и на своей парковке. Только полем: без него езда прежняя.
  if (c.arcade === true) city.arcade = true
  else if (c.arcade !== undefined && c.arcade !== false) warn('city.arcade: true or false')
  // Задания: список темы, одно задание целью (objective: 'heist') или цепочка по умолчанию.
  const ob = raw.objective, list = Array.isArray(raw.missions) ? raw.missions : isObj(ob) && Array.isArray(ob.missions) ? ob.missions : missionType(ob) ? [ob] : null
  if (raw.missions !== undefined && !Array.isArray(raw.missions)) warn('missions: a list expected')
  let missions = (list || []).slice(0, 12).map((m, i) => cleanMission(m, i, texts, enemies, text, warn)).filter(Boolean)
  if (missions.some((m) => m.type === 'heist' && m.place === 'bank') && !places.some((p) => p.kind === 'bank')) places.push({ kind: 'bank', name: texts.bank })
  if (missions.some((m) => m.type === 'heist' && m.place === 'shop') && !places.some((p) => p.kind === 'shop')) places.push({ kind: 'shop', name: texts.shop })
  // Без полиции розыска нет: задание «уйти от погони» не выполнить.
  if (!city.police && missions.some((m) => m.type === 'escape')) { warn('missions: escape needs city.police'); missions = missions.filter((m) => m.type !== 'escape') }
  if (!missions.length) missions = ['deliver', 'collect', 'heist'].map((t, i) => cleanMission(t, i, texts, enemies, text, warn))
  // Бизнесы: список темы, true или задание buy без списка: набор по размеру. Не больше, чем осталось входов.
  const bz = c.businesses, wantBuy = missions.some((m) => m.type === 'buy')
  if (bz !== undefined && bz !== true && bz !== false && !Array.isArray(bz)) warn('city.businesses: a list [{ kind, name, price, income }] expected')
  const room = Math.max(0, Math.min(6, CITY_SLOTS[size] - places.length))
  city.businesses = []
  for (const [i, b0] of (Array.isArray(bz) && bz.length ? bz : bz === true || (wantBuy && !Array.isArray(bz)) ? BIZ_DEF[size] : []).entries()) {
    const b = typeof b0 === 'string' ? { kind: b0 } : isObj(b0) ? b0 : {}
    let kind = low(b.kind || b.type)
    kind = Object.prototype.hasOwnProperty.call(BIZ_ALIAS, kind) ? BIZ_ALIAS[kind] : kind
    if (!BUSINESSES.includes(kind)) { if (kind || !isObj(b0)) warn('city.businesses[' + i + '].kind: ' + BUSINESSES.join(' ')); kind = BUSINESSES[i % BUSINESSES.length] }
    if (city.businesses.length >= room) { warn('city.businesses: no room for more than ' + room); break }
    const price = Math.round(num(b.price, BIZ_PRICE[kind], 50, 99999))
    city.businesses.push({ kind, name: text(b.name, 18) || texts[kind], price, income: Math.round(num(b.income, Math.max(5, Math.round(price / 40) * 5), 1, 99999)), every: Math.round(num(b.every, BIZ_EVERY, 5, 120)) })
  }
  if (wantBuy && !city.businesses.length) { warn('missions: buy needs city.businesses'); missions = missions.filter((m) => m.type !== 'buy'); if (!missions.length) missions = [cleanMission('earn', 0, texts, enemies, text, warn)] }
  for (const m of missions) if (m.type === 'buy') m.count = Math.min(m.count, city.businesses.length)
  // Светофоры: true или 'strict' (проезд на красный при полиции даёт звезду).
  // С уровня глаз светофоры по умолчанию есть (прохожие переходят на зелёный, поток ждёт): lights: false их убирает.
  city.lights = c.lights === 'strict' ? 2 : c.lights === true || (eye && c.lights === undefined) ? 1 : (c.lights !== undefined && c.lights !== false && warn('city.lights: true or strict'), 0)
  return { city, texts, objective: { type: 'city', missions, endless: city.endless } }
}
