/*
 * genre-fps-tac-theme.js: theme of the tactical team mode of the first-person shooter (genre-fps.js).
 *
 *   const patch = tacOf(raw, ctx)   // null: the theme has no `tactical` field, nothing changes
 *
 * The mode is switched on by one theme field, `tactical` (an object or true). tacOf never throws: bad values fall
 * back to defaults and a warning is written through ctx.warn. It returns the parts of the normalized theme that the
 * mode replaces: { tac, weapons, allies, enemies, mix, objective, boss, hero, humans, texts }.
 *   tac        the settings of the match (mode, map, size, team, rounds, money, gear, callsigns ...)
 *   weapons    the shop catalog: entries of the usual weapon shape plus price, cls, slot, reward
 *   allies     team - 1 fighters of the hero's side, enemies: one entry "fighter of the other side"
 *   objective  { type: 'tac' } for rounds with the charge (genre-fps-tac.js); tdm and hold run in the old team module
 * No three and no DOM here, and no import of genre-fps-theme.js (it imports this file): the weapon and look
 * cleaners come in ctx = { lang, era, warn, gun(raw, i), cleanLook, cleanText, teams, weapons, allies, enemies,
 * hero, humans, texts }.
 */
export const TAC_MODES = ['bomb', 'tdm', 'hold']
export const TAC_MAPS = ['town', 'depot']
// Map sizes in cells of 2 m.
export const TAC_SIZES = { small: [44, 40], medium: [56, 52], large: [68, 60] }
export const TAC_LEVELS = ['easy', 'normal', 'hard']
export const TAC_MONEY = { start: 800, win: 3000, lose: 1400, streak: 500, kill: 300, plant: 300, defuse: 300, max: 12000 }
export const TAC_GEAR = { armor: 650, helmet: 350, grenade: 300, kit: 400 }
export const TAC_MAX_GUNS = 12
const MODE_ALIAS = { defuse: 'bomb', plant: 'bomb', demolition: 'bomb', deathmatch: 'tdm', team: 'tdm', point: 'hold', zone: 'hold', domination: 'hold', king: 'hold' }
const MAP_ALIAS = { city: 'town', streets: 'town', yard: 'town', factory: 'depot', warehouse: 'depot', garage: 'depot', port: 'depot' }
// The inner goal type of each mode: rounds with the charge have their own (genre-fps-tac.js), the rest is the old team module.
const MODE_GOAL = { bomb: 'tac', tdm: 'tdm', hold: 'domination' }
const SCORE = { bomb: 40, tdm: 40, hold: 200 }

// Weapon classes: slot of the loadout, the kill reward factor (money.kill x pay) and the price when a theme gave none.
export const TAC_CLASSES = {
  pistol: { slot: 'side', pay: 1, price: 500, ammo: 36 },
  smg: { slot: 'main', pay: 2, price: 1200, ammo: 90, spread: 0.03, range: 42, kick: 0.009, reload: 1.3 },
  rifle: { slot: 'main', pay: 1, price: 2700, ammo: 90 },
  shotgun: { slot: 'main', pay: 3, price: 1500, ammo: 28 },
  sniper: { slot: 'main', pay: 1 / 3, price: 3000, ammo: 20 },
}
const SMG_WORDS = ['smg', 'submachine', 'pdw', 'uzi']
// The default catalog. ask: hidden words that pick the gun model of the library (genre-guns.js reads ask and name);
// key: the default name in TAC_GUN_NAMES.
export const TAC_CATALOG = [
  { key: 'pistol', type: 'pistol', ask: 'pistol', cls: 'pistol', price: 0, damage: 24, rate: 5, mag: 12, reserve: 36 },
  { key: 'revolver', type: 'pistol', ask: 'revolver snub', cls: 'pistol', price: 600, damage: 55, rate: 1.8, mag: 6, reserve: 24 },
  { key: 'smg1', type: 'rifle', ask: 'smg', cls: 'smg', price: 1100, damage: 19, rate: 12, mag: 30, reserve: 90 },
  { key: 'smg2', type: 'rifle', ask: 'smg scorpion', cls: 'smg', price: 1400, damage: 21, rate: 11, mag: 25, reserve: 100 },
  { key: 'bullpup', type: 'rifle', ask: 'bullpup', cls: 'rifle', price: 2500, damage: 25, rate: 9.5, mag: 30, reserve: 90 },
  { key: 'carbine', type: 'rifle', ask: 'carbine', cls: 'rifle', price: 2700, damage: 27, rate: 9, mag: 30, reserve: 90 },
  { key: 'assault', type: 'rifle', ask: 'rifle', askOther: 'folding', cls: 'rifle', price: 3000, damage: 30, rate: 8, mag: 30, reserve: 90 },
  { key: 'shotgun', type: 'shotgun', ask: 'shotgun', cls: 'shotgun', price: 1500, damage: 11, rate: 1.2, mag: 7, reserve: 28 },
  { key: 'ranger', type: 'sniper', ask: 'marksman hunt', cls: 'sniper', price: 1800, damage: 70, rate: 1.4, mag: 10, reserve: 30 },
  { key: 'sniper', type: 'sniper', ask: 'sniper', cls: 'sniper', price: 4300, damage: 105, rate: 0.8, mag: 5, reserve: 20 },
]
export const TAC_GUN_NAMES = {
  ru: { pistol: 'Пистолет', revolver: 'Револьвер', smg1: 'ПП Оса', smg2: 'ПП Шершень', bullpup: 'Автомат Рысь', carbine: 'Карабин', assault: 'Штурмовая винтовка', shotgun: 'Дробовик', ranger: 'Егерь', sniper: 'Снайперская винтовка' },
  en: { pistol: 'Pistol', revolver: 'Revolver', smg1: 'Wasp SMG', smg2: 'Hornet SMG', bullpup: 'Lynx rifle', carbine: 'Carbine', assault: 'Assault rifle', shotgun: 'Shotgun', ranger: 'Ranger', sniper: 'Sniper rifle' },
  pt: { pistol: 'Pistola', revolver: 'Revólver', smg1: 'SMG Vespa', smg2: 'SMG Marimbondo', bullpup: 'Fuzil Lince', carbine: 'Carabina', assault: 'Fuzil de assalto', shotgun: 'Escopeta', ranger: 'Caçador', sniper: 'Rifle de precisão' },
}
// Default callsigns of the bots.
export const TAC_NAMES = {
  ru: { us: ['Сокол', 'Волк', 'Кедр', 'Гранит', 'Север'], them: ['Гром', 'Шторм', 'Клык', 'Ворон', 'Молот'] },
  en: { us: ['Falcon', 'Wolf', 'Cedar', 'Granite', 'North'], them: ['Thunder', 'Storm', 'Fang', 'Raven', 'Hammer'] },
  pt: { us: ['Falcão', 'Lobo', 'Cedro', 'Granito', 'Norte'], them: ['Trovão', 'Tormenta', 'Presa', 'Corvo', 'Martelo'] },
}

// Texts of the mode; a theme replaces any of them through texts.<key>. {n} {site} {team} {place} {name} are filled by the engine.
export const TAC_TEXTS = {
  ru: {
    tacAttack: 'Штурм', tacDefend: 'Защита', tacSiteA: 'Точка A', tacSiteB: 'Точка B', tacMid: 'Центр', tacLong: 'Длинная', tacShort: 'Короткая', tacYard: 'Двор', tacMarket: 'Рынок', tacGarage: 'Гараж',
    tacAlley: 'Переулок', tacBaseA: 'База штурма', tacBaseD: 'База защиты', tacTunnel: 'Проход', tacHall: 'Цех', tacRamp: 'Рампа', tacBack: 'Задворки',
    tacBuy: 'Закупка', tacShop: 'Магазин', tacRound: 'Раунд {n}', tacGo: 'В бой', tacCharge: 'Заряд', tacHasCharge: 'Заряд у вас', tacPlant: 'Установить заряд', tacPlanting: 'Установка',
    tacPlanted: 'Заряд установлен: {site}', tacDefuse: 'Обезвредить', tacDefusing: 'Обезвреживание', tacDefused: 'Заряд обезврежен', tacBlast: 'Заряд сработал', tacElim: 'Противник выбит', tacTime: 'Время вышло',
    tacWinRound: '{team}: раунд взят', tacHalf: 'Смена сторон', tacLast: 'Решающий раунд', tacMoney: '$', tacReward: '+{n}', tacNoMoney: 'Не хватает денег', tacKit: 'Набор сапёра', tacArmor: 'Броня',
    tacHelmet: 'Броня и шлем', tacNade: 'Граната', tacKnife: 'Нож',
    tacPistols: 'Пистолеты', tacSmgs: 'Пистолеты-пулемёты', tacRifles: 'Винтовки', tacHeavy: 'Тяжёлое', tacGear: 'Снаряжение', tacQuick: 'Быстрая закупка', tacClose: 'Закрыть',
    tacPlanA: 'Идём на A', tacPlanB: 'Идём на B', tacFollow: 'За мной', tacHoldPos: 'Держим позицию', tacSee: 'Вижу противника: {place}', tacCarry: 'Заряд у меня', tacCover: 'Прикрываю', tacRotate: 'Иду на {site}',
    tacDown: 'Потеряли бойца',
    tacSpectate: 'Наблюдение: {name}', tacNext: 'Следующий', tacWin: 'Победа', tacLose: 'Поражение', tacDraw: 'Ничья', tacBest: 'Лучший боец', tacAgain: 'Ещё матч', tacMenu: 'В меню', tacGold: 'Золото',
    tacKills: 'П', tacDeaths: 'С', tacEasy: 'Легко', tacNormal: 'Обычно', tacHard: 'Сложно', tacMode: 'Режим', tacMap: 'Карта', tacModeBomb: 'Заряд', tacModeTdm: 'Командный бой', tacModeHold: 'Удержание точек',
    tacMapTown: 'Квартал', tacMapDepot: 'Склады', tacSubTown: 'Бой {n} на {n} в городском квартале', tacSubDepot: 'Бой {n} на {n} среди складов',
    tacGoalAttack: 'Штурм: установите заряд на точке A или B', tacGoalDefend: 'Защита: не дайте установить заряд', tacDropped: 'Заряд на земле', tacCarrier: 'Заряд несёт {name}',
    tacStatDmg: 'Урон', tacStatRate: 'Темп', tacStatMag: 'Обойма', tacSaved: 'Оружие сохранено', tacUse: 'Действие', tacWiped: 'Отряд выбит',
    tacPrice: 'Цена', tacWeapon: 'Оружие', tacRadio: 'Рация', tacArmory: 'Оружие на выход', tacOverview: 'Обзор', tacGoldMatch: 'Золото за матч: +{n}', tacPaint: 'Раскраска',
    tacShield: 'Щит {n}', tacPaintBuy: 'Купить за {n}', tacPaintNeed: 'Не хватает {n}', tacPaintOn: 'Надета', tacPaintBought: 'Куплено: {name}',
  },
  en: {
    tacAttack: 'Attack', tacDefend: 'Defence', tacSiteA: 'Site A', tacSiteB: 'Site B', tacMid: 'Mid', tacLong: 'Long', tacShort: 'Short', tacYard: 'Yard', tacMarket: 'Market', tacGarage: 'Garage',
    tacAlley: 'Alley', tacBaseA: 'Attack base', tacBaseD: 'Defence base', tacTunnel: 'Passage', tacHall: 'Hall', tacRamp: 'Ramp', tacBack: 'Backstreet',
    tacBuy: 'Buy time', tacShop: 'Shop', tacRound: 'Round {n}', tacGo: 'Go', tacCharge: 'Charge', tacHasCharge: 'You carry the charge', tacPlant: 'Plant the charge', tacPlanting: 'Planting',
    tacPlanted: 'Charge planted: {site}', tacDefuse: 'Defuse', tacDefusing: 'Defusing', tacDefused: 'Charge defused', tacBlast: 'The charge went off', tacElim: 'Enemy team is out', tacTime: 'Time is up',
    tacWinRound: '{team}: round won', tacHalf: 'Sides swap', tacLast: 'Final round', tacMoney: '$', tacReward: '+{n}', tacNoMoney: 'Not enough money', tacKit: 'Defuse kit', tacArmor: 'Armor',
    tacHelmet: 'Armor and helmet', tacNade: 'Grenade', tacKnife: 'Knife',
    tacPistols: 'Pistols', tacSmgs: 'SMGs', tacRifles: 'Rifles', tacHeavy: 'Heavy', tacGear: 'Gear', tacQuick: 'Quick buy', tacClose: 'Close',
    tacPlanA: 'Going A', tacPlanB: 'Going B', tacFollow: 'Follow me', tacHoldPos: 'Hold position', tacSee: 'Enemy spotted: {place}', tacCarry: 'I have the charge', tacCover: 'Covering', tacRotate: 'Moving to {site}',
    tacDown: 'Man down',
    tacSpectate: 'Watching: {name}', tacNext: 'Next', tacWin: 'Victory', tacLose: 'Defeat', tacDraw: 'Draw', tacBest: 'Best fighter', tacAgain: 'Play again', tacMenu: 'Menu', tacGold: 'Gold',
    tacKills: 'K', tacDeaths: 'D', tacEasy: 'Easy', tacNormal: 'Normal', tacHard: 'Hard', tacMode: 'Mode', tacMap: 'Map', tacModeBomb: 'Charge', tacModeTdm: 'Team fight', tacModeHold: 'Hold the points',
    tacMapTown: 'Quarter', tacMapDepot: 'Depot', tacSubTown: '{n} on {n} in a city quarter', tacSubDepot: '{n} on {n} among the warehouses',
    tacGoalAttack: 'Attack: plant the charge at site A or B', tacGoalDefend: 'Defence: do not let them plant the charge', tacDropped: 'The charge is on the ground', tacCarrier: '{name} carries the charge',
    tacStatDmg: 'Damage', tacStatRate: 'Rate', tacStatMag: 'Magazine', tacSaved: 'Weapon kept', tacUse: 'Action', tacWiped: 'Squad is out',
    tacPrice: 'Price', tacWeapon: 'Weapon', tacRadio: 'Radio', tacArmory: 'Pick a weapon', tacOverview: 'Overview', tacGoldMatch: 'Gold for the match: +{n}', tacPaint: 'Paint',
    tacShield: 'Shield {n}', tacPaintBuy: 'Buy for {n}', tacPaintNeed: 'Need {n} more', tacPaintOn: 'In use', tacPaintBought: 'Bought: {name}',
  },
  pt: {
    tacAttack: 'Ataque', tacDefend: 'Defesa', tacSiteA: 'Ponto A', tacSiteB: 'Ponto B', tacMid: 'Centro', tacLong: 'Longa', tacShort: 'Curta', tacYard: 'Pátio', tacMarket: 'Mercado', tacGarage: 'Garagem',
    tacAlley: 'Beco', tacBaseA: 'Base de ataque', tacBaseD: 'Base de defesa', tacTunnel: 'Passagem', tacHall: 'Galpão', tacRamp: 'Rampa', tacBack: 'Fundos',
    tacBuy: 'Compras', tacShop: 'Loja', tacRound: 'Rodada {n}', tacGo: 'Ao combate', tacCharge: 'Carga', tacHasCharge: 'A carga está com você', tacPlant: 'Armar a carga', tacPlanting: 'Armando',
    tacPlanted: 'Carga armada: {site}', tacDefuse: 'Desarmar', tacDefusing: 'Desarmando', tacDefused: 'Carga desarmada', tacBlast: 'A carga explodiu', tacElim: 'Inimigos eliminados', tacTime: 'O tempo acabou',
    tacWinRound: '{team}: rodada vencida', tacHalf: 'Troca de lados', tacLast: 'Rodada decisiva', tacMoney: '$', tacReward: '+{n}', tacNoMoney: 'Dinheiro insuficiente', tacKit: 'Kit de desarme', tacArmor: 'Colete',
    tacHelmet: 'Colete e capacete', tacNade: 'Granada', tacKnife: 'Faca',
    tacPistols: 'Pistolas', tacSmgs: 'Submetralhadoras', tacRifles: 'Fuzis', tacHeavy: 'Pesadas', tacGear: 'Equipamento', tacQuick: 'Compra rápida', tacClose: 'Fechar',
    tacPlanA: 'Vamos para A', tacPlanB: 'Vamos para B', tacFollow: 'Sigam-me', tacHoldPos: 'Segurem a posição', tacSee: 'Inimigo à vista: {place}', tacCarry: 'A carga está comigo', tacCover: 'Dando cobertura',
    tacRotate: 'Indo para {site}', tacDown: 'Perdemos um',
    tacSpectate: 'Observando: {name}', tacNext: 'Próximo', tacWin: 'Vitória', tacLose: 'Derrota', tacDraw: 'Empate', tacBest: 'Melhor combatente', tacAgain: 'Jogar de novo', tacMenu: 'Menu', tacGold: 'Ouro',
    tacKills: 'A', tacDeaths: 'M', tacEasy: 'Fácil', tacNormal: 'Normal', tacHard: 'Difícil', tacMode: 'Modo', tacMap: 'Mapa', tacModeBomb: 'Carga', tacModeTdm: 'Combate em equipe', tacModeHold: 'Domínio dos pontos',
    tacMapTown: 'Bairro', tacMapDepot: 'Armazéns', tacSubTown: '{n} contra {n} num bairro da cidade', tacSubDepot: '{n} contra {n} entre os armazéns',
    tacGoalAttack: 'Ataque: arme a carga no ponto A ou B', tacGoalDefend: 'Defesa: não deixe armar a carga', tacDropped: 'A carga está no chão', tacCarrier: '{name} leva a carga',
    tacStatDmg: 'Dano', tacStatRate: 'Cadência', tacStatMag: 'Pente', tacSaved: 'Arma mantida', tacUse: 'Ação', tacWiped: 'Esquadrão fora',
    tacPrice: 'Preço', tacWeapon: 'Arma', tacRadio: 'Rádio', tacArmory: 'Escolha a arma', tacOverview: 'Visão geral', tacGoldMatch: 'Ouro da partida: +{n}', tacPaint: 'Pintura',
    tacShield: 'Escudo {n}', tacPaintBuy: 'Comprar por {n}', tacPaintNeed: 'Faltam {n}', tacPaintOn: 'Em uso', tacPaintBought: 'Comprada: {name}',
  },
}
export const TAC_TEXT_KEYS = Object.keys(TAC_TEXTS.en)

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const word = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '')

// One of the list, through the synonyms; unknown: the default and a warning.
function pick(v, list, alias, def, warn, path) {
  if (v === undefined || v === null) return def
  const w = word(v), k = Object.prototype.hasOwnProperty.call(alias, w) ? alias[w] : w
  if (list.includes(k)) return k
  warn(path + ': ' + list.join(' '))
  return def
}
function numbers(raw, def, lo, hi, warn, path) {
  const r = isObj(raw) ? raw : {}, out = {}
  if (raw !== undefined && !isObj(raw)) warn(path + ': { ' + Object.keys(def).join(', ') + ' } expected')
  for (const k of Object.keys(def)) {
    if (r[k] !== undefined && !(typeof r[k] === 'number' && isFinite(r[k]))) warn(path + '.' + k + ': a number')
    out[k] = int(r[k], def[k], lo, k === 'max' ? 50000 : hi)
  }
  return out
}
function callsigns(raw, def, clean) {
  const list = Array.isArray(raw) ? raw.map((s) => clean(s, 16)).filter(Boolean).slice(0, 5) : []
  for (let i = list.length; i < 5; i++) list.push(def.find((n) => !list.includes(n)) || def[i])
  return list
}

// Class of a cleaned weapon: by its engine type and the word the theme used for it.
export function tacClass(g) {
  if (g.type === 'pistol') return 'pistol'
  if (g.type === 'shotgun') return 'shotgun'
  if (g.type === 'sniper' || g.type === 'bow' || g.type === 'crossbow') return 'sniper'
  return SMG_WORDS.some((w) => String(g.ask || '').includes(w)) ? 'smg' : 'rifle'
}

// The catalog: weapons of the theme (already cleaned, prices from the raw entries) or the default ten.
function catalog(raw, ctx, money) {
  const own = Array.isArray(raw.weapons) && raw.weapons.length > 0
  let list
  if (own) {
    list = ctx.weapons.slice(0, TAC_MAX_GUNS).map((g, i) => {
      const r = isObj(raw.weapons[i]) ? raw.weapons[i] : {}, cls = tacClass(g)
      if (r.price !== undefined && !(typeof r.price === 'number' && isFinite(r.price))) ctx.warn('weapons[' + i + '].price: a number 0-9000')
      return { ...g, cls, price: int(r.price, TAC_CLASSES[cls].price, 0, 9000) }
    })
  } else {
    const names = TAC_GUN_NAMES[ctx.lang] || TAC_GUN_NAMES.en
    list = TAC_CATALOG.map((c, i) => ({
      ...ctx.gun({ type: c.type, name: names[c.key], damage: c.damage, rate: c.rate, mag: c.mag, reserve: c.reserve }, i),
      ask: c.askOther && ctx.era !== 'now' ? c.askOther : c.ask, cls: c.cls, price: c.price,
    }))
  }
  // The starting weapon: the first free pistol, else the cheapest pistol becomes free. No pistol at all: the default one is added.
  let side = list.find((g) => g.cls === 'pistol' && g.price === 0)
  if (!side) {
    side = list.filter((g) => g.cls === 'pistol').sort((a, b) => a.price - b.price)[0]
    if (!side) {
      const c = TAC_CATALOG[0]
      side = { ...ctx.gun({ type: c.type, name: (TAC_GUN_NAMES[ctx.lang] || TAC_GUN_NAMES.en)[c.key], damage: c.damage, rate: c.rate, mag: c.mag, reserve: c.reserve }, 0), ask: c.ask, cls: c.cls }
      list = [side, ...list.slice(0, TAC_MAX_GUNS - 1)]
      ctx.warn('weapons: the tactical catalog needs a pistol, the default one added')
    }
    side.price = 0
  }
  // The starting pistol goes first (the hero holds weapons[0]); the default long gun is the first rifle of the catalog.
  list = [side, ...list.filter((g) => g !== side)]
  const main = list.find((g) => g.cls === 'rifle') || list.find((g) => TAC_CLASSES[g.cls].slot === 'main') || null
  const out = list.map((g, i) => {
    const c = TAC_CLASSES[g.cls]
    return {
      ...g, id: 'g' + i, slot: c.slot, reward: Math.round(money.kill * c.pay),
      spread: c.spread || g.spread, range: c.range || g.range, kick: c.kick || g.kick, reload: c.reload || g.reload,
      // Rounds are about saving ammo: a theme gun with no reserve (endless by its engine type) gets the class reserve.
      reserve: g.reserve === Infinity ? Math.max(c.ammo, g.mag * 2) : g.reserve,
      // Team fight and hold (no shop there): the hero owns the starting pistol and the default long gun. Rounds with
      // the charge: the shop decides (genre-fps-tac-shop.js), `from` is not read.
      from: g === side || g === main ? 1 : 9,
    }
  })
  return { weapons: out, side: out[0].id, main: main ? out[list.indexOf(main)].id : null }
}

// The fighter of a side: a soldier in a helmet and body armor in the colour of the side.
const soldier = (color) => ({ kind: 'armored', color, helmet: 'steel', weapon: 'rifle' })

export function tacOf(raw, ctx) {
  const tr = raw && raw.tactical
  if (tr === undefined || tr === null || tr === false) return null
  const warn = ctx.warn, r = isObj(tr) ? tr : {}
  if (tr !== true && !isObj(tr)) warn('tactical: an object or true expected')
  const mode = pick(r.mode, TAC_MODES, MODE_ALIAS, 'bomb', warn, 'tactical.mode')
  const map = pick(r.map, TAC_MAPS, MAP_ALIAS, 'town', warn, 'tactical.map')
  let maps = Array.isArray(r.maps) ? [...new Set(r.maps.map((m) => pick(m, TAC_MAPS, MAP_ALIAS, '', warn, 'tactical.maps')).filter(Boolean))] : TAC_MAPS.slice()
  if (r.maps !== undefined && !Array.isArray(r.maps)) warn('tactical.maps: a list of ' + TAC_MAPS.join(' '))
  if (!maps.includes(map)) maps = [map, ...maps]
  const size = Object.keys(TAC_SIZES).includes(r.size) ? r.size : (r.size !== undefined && warn('tactical.size: small, medium or large'), 'medium')
  const flag = (v, d, path) => (typeof v === 'boolean' ? v : (v !== undefined && warn(path + ': true or false'), d))
  const money = numbers(r.money, TAC_MONEY, 0, 16000, warn, 'tactical.money')
  money.max = Math.max(1000, money.max)
  const names = isObj(r.names) ? r.names : {}, defNames = TAC_NAMES[ctx.lang] || TAC_NAMES.en
  if (r.names !== undefined && !isObj(r.names)) warn('tactical.names: { us: [...], them: [...] } expected')
  const tac = {
    mode, map, maps, size,
    team: int(r.team, 5, 2, 5),
    side: pick(r.side, ['attack', 'defend'], { attacker: 'attack', attackers: 'attack', defence: 'defend', defense: 'defend', defender: 'defend', defenders: 'defend' }, 'attack', warn, 'tactical.side'),
    rounds: int(r.rounds, 8, 2, 13), roundTime: int(r.roundTime, 100, 45, 180), buyTime: int(r.buyTime, 12, 5, 30), fuse: int(r.fuse, 40, 20, 60),
    swap: flag(r.swap, true, 'tactical.swap'),
    difficulty: pick(r.difficulty, TAC_LEVELS, { medium: 'normal', simple: 'easy', expert: 'hard' }, 'normal', warn, 'tactical.difficulty'),
    money, gear: numbers(r.gear, TAC_GEAR, 0, 5000, warn, 'tactical.gear'),
    names: { us: callsigns(names.us, defNames.us, ctx.cleanText), them: callsigns(names.them, defNames.them, ctx.cleanText) },
    score: int(r.score, SCORE[mode], 5, 500), time: int(r.time, 300, 60, 900),
    gold: flag(r.gold, true, 'tactical.gold'),
  }
  for (const k of ['team', 'rounds', 'roundTime', 'buyTime', 'fuse', 'score', 'time']) if (r[k] !== undefined && !(typeof r[k] === 'number' && isFinite(r[k]))) warn('tactical.' + k + ': a number')

  const cat = catalog(raw, ctx, money)
  // What the hero owns before the first purchase: ids of the catalog.
  tac.loadout = { side: cat.side, main: cat.main }
  // Allies: the list of the theme gives names and looks, the rest are made here. A callsign equal to the hero's name is skipped.
  const given = Array.isArray(raw.allies) ? ctx.allies : []
  const mine = String((ctx.hero && ctx.hero.name) || '').toLowerCase()
  const free = tac.names.us.filter((n) => String(n).toLowerCase() !== mine)
  const allies = []
  for (let i = 0; i < tac.team - 1; i++) {
    const a = given[i]
    allies.push(a ? { ...a, id: 'ally' + i } : { id: 'ally' + i, role: 'shooter', name: free[i % free.length], weapon: 'rifle', look: soldier(ctx.teams.us.color), model: null })
  }
  // The other side: one kind of fighter; its look is the first enemy of the theme when the theme gave enemies.
  const first = Array.isArray(raw.enemies) && isObj(raw.enemies[0]) ? Object.values(ctx.enemies)[0] : null
  const foe = {
    id: 'foe', role: 'shooter', name: ctx.teams.them.name, look: first && (Object.keys(first.look || {}).length || first.model) ? first.look : soldier(ctx.teams.them.color),
    model: first ? first.model : null, hp: 100, speed: 3.4, damage: 4, size: 1, shot: 'bullet', ...(first && first.blood ? { blood: first.blood } : {}),
  }
  const goal = mode === 'bomb' ? { type: 'tac', size: tac.team } : { type: MODE_GOAL[mode], size: tac.team, score: tac.score, time: tac.time, respawn: 5, wave: 0 }
  if (goal.type === 'domination') goal.points = 3
  const tx = isObj(raw.texts) ? raw.texts : {}, texts = { ...ctx.texts, ...(TAC_TEXTS[ctx.lang] || TAC_TEXTS.en) }
  for (const k of TAC_TEXT_KEYS) if (tx[k] !== undefined) texts[k] = ctx.cleanText(tx[k], 60) || texts[k]
  return {
    tac, weapons: cat.weapons, allies, enemies: { foe }, mix: { foe: 1 }, objective: goal, boss: null,
    hero: { ...ctx.hero, hp: 100, armor: 0, grenades: 0 },
    humans: ctx.humans === false ? false : true,
    texts,
  }
}
