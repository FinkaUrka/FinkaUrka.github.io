/*
 * genre-behind-battle-theme.js: тема боя на технике движка genre-behind.js (mode: 'battle'): танки и машины с
 * оружием, вид из-за спины, башня смотрит туда, куда камера. Проверку общих полей (язык, стиль, время, погода,
 * тексты, звуки) делает genre-behind-theme.js, здесь только поля боя:
 *
 *   goal:     { type: destroy | team (size 3..6) | capture (time 20..90) | waves (waves 2..6) | survive (time 60..300)
 *               | domination (points 1..3) } и поля матча (limit, overtime, respawn, tickets, repair, hitReset, both,
 *               radius), см. matchGoal; garage: [light, medium, heavy, destroyer] классы на выбор в меню
 *   season:   summer | autumn | winter | random (по умолчанию зима на снежной арене, иначе лето)
 *   vehicle:  { kind: tank | car | truck | buggy, class: light | medium | heavy | destroyer, gun: cannon | mg | rockets,
 *               color, name, seed, hp, model }
 *   allies:   число 0..5 или список [{ name, kind, class, gun, color, seed, style }]
 *             style (характер бота): sniper (держит дальность, бьёт из укрытия) | scout (быстрый обход, засвет) |
 *             brawler (лезет в упор, не отступает); без него по классу: лёгкий scout, истребитель sniper, тяжёлый brawler
 *   enemies:  число 1..8 или список (то же и boss: true)
 *   teams:    { us: { name, color }, them: { name, color } } цвета команд красят всю технику
 *   arena:    { kind: field | town | desert | canyon | snow | ruins | industrial, size: small | medium | large,
 *               cover 0..1, hills 0..1, buildings 0..1, breakable: true | false (ящики, бочки, стенки ломаются) }
 *   difficulty: easy | normal | hard; pickups: [repair, ammo, speed]
 *   modules:  true (по умолчанию) | false: поломки модулей танка (гусеница, двигатель, башня, орудие), см. genre-behind-battle-armor.js
 *   shells:   true (по умолчанию) | false: выбор снаряда у пушки танка игрока (1 бронебойный, 2 фугасный, 3 подкалиберный)
 *   progress: true (по умолчанию) | false: опыт, уровень и медали между боями (Golem.store), genre-behind-battle-progress.js
 *
 * Без three и DOM: тесты на голом node (tests/golemGenreBehindBattle.test.mjs). Никаких знаков настоящих армий:
 * техника вымышленная, команды различаются цветом.
 */
import { cleanModel } from './genre-topdown-hooks.js'

export const BATTLE_GOALS = ['destroy', 'team', 'capture', 'waves', 'survive', 'domination']
export const BATTLE_KINDS = ['tank', 'car', 'truck', 'buggy']
export const TANK_CLASSES = ['light', 'medium', 'heavy', 'destroyer']
export const GUNS = ['cannon', 'mg', 'rockets']
export const ARENAS = ['field', 'town', 'desert', 'canyon', 'snow', 'ruins', 'industrial']
export const BATTLE_PICKUPS = ['repair', 'ammo', 'speed']
// Время года мира: земля, листва, снег на кронах и камнях, голые деревья, камуфляж техники. random: своё на каждую загрузку.
export const SEASONS = ['summer', 'autumn', 'winter', 'random']
const SEASON_ALIAS = { fall: 'autumn', spring: 'summer', snow: 'winter', snowy: 'winter', cold: 'winter', warm: 'summer', any: 'random' }
// Какое время года будет в этом бою (random выбирает из трёх).
export function seasonOf(T, rnd = Math.random) {
  const s = T && T.season
  if (s === 'summer' || s === 'autumn' || s === 'winter') return s
  if (s === 'random') return ['summer', 'autumn', 'winter'][Math.min(2, Math.floor(rnd() * 3))]
  return T && T.arena && T.arena.kind === 'snow' ? 'winter' : 'summer'
}
export const BATTLE_SOUND_KEYS = ['fire', 'explode', 'hit', 'reload', 'kill']
export const BATTLE_TEXT_KEYS = ['destroyed', 'kill', 'capturing', 'baseDone', 'wave', 'lastEnemy', 'hitYou', 'allyDown', 'timeUp', 'backIn', 'overtime', 'draw', 'baseLosing', 'pointTaken', 'pointLost', 'streak', 'timeWin']
export const BATTLE_ALIASES = ['battle', 'combat', 'tanks', 'tank', 'arena', 'deathmatch', 'war', 'battles', 'vehicles']

const ALIAS = {
  goal: { deathmatch: 'destroy', kill: 'destroy', kills: 'destroy', elimination: 'destroy', eliminate: 'destroy', all: 'destroy', teams: 'team', teamfight: 'team', squad: 'team', 'team battle': 'team', base: 'capture', flag: 'capture', point: 'capture', conquest: 'capture', points: 'domination', dom: 'domination', control: 'domination', wave: 'waves', horde: 'waves', endless: 'survive', hold: 'survive', defend: 'survive', timer: 'survive' },
  kind: { tanks: 'tank', armor: 'tank', armour: 'tank', mbt: 'tank', panzer: 'tank', vehicle: 'car', auto: 'car', sedan: 'car', jeep: 'truck', pickup: 'truck', van: 'truck', lorry: 'truck', apc: 'truck', 'dune buggy': 'buggy', dunebuggy: 'buggy', kart: 'buggy', rover: 'buggy', quad: 'buggy' },
  class: { scout: 'light', fast: 'light', small: 'light', main: 'medium', mbt: 'medium', standard: 'medium', assault: 'heavy', big: 'heavy', super: 'heavy', td: 'destroyer', 'tank destroyer': 'destroyer', sniper: 'destroyer', artillery: 'destroyer', spg: 'destroyer' },
  gun: { gun: 'cannon', main: 'cannon', shell: 'cannon', shells: 'cannon', machinegun: 'mg', 'machine gun': 'mg', minigun: 'mg', autocannon: 'mg', gatling: 'mg', rocket: 'rockets', missile: 'rockets', missiles: 'rockets', launcher: 'rockets' },
  arena: { city: 'town', village: 'town', urban: 'town', streets: 'town', plains: 'field', meadow: 'field', grass: 'field', steppe: 'field', dunes: 'desert', sand: 'desert', wasteland: 'desert', valley: 'canyon', mountains: 'canyon', rocks: 'canyon', winter: 'snow', ice: 'snow', tundra: 'snow', ruin: 'ruins', destroyed: 'ruins', factory: 'industrial', port: 'industrial', docks: 'industrial', plant: 'industrial', base: 'industrial' },
}
const alias = (kind, v) => (typeof v === 'string' ? ALIAS[kind][v.trim().toLowerCase()] || v.trim().toLowerCase() : v)

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s*[\u2014\u2013]\s*/g, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '')
function pick(raw, list, def, warn, where, kind) {
  if (raw === undefined) return def
  const v = kind ? alias(kind, raw) : raw
  if (list.includes(v)) return v
  warn(where + ': ' + list.join(' '))
  return def
}

// Арена по сеттингу, цвета команд по умолчанию (оранжевые против синих), имена машин.
const ARENA_OF = { desert: 'desert', modern: 'town', nature: 'field', medieval: 'ruins', fantasy: 'canyon', cyberpunk: 'industrial', retro: 'industrial', space: 'canyon', underwater: 'field' }
const BUILD_OF = { town: 0.8, ruins: 0.6, industrial: 0.7, field: 0.2, desert: 0.2, canyon: 0.1, snow: 0.25 }
// Половина стороны карты, м. 08.12.2026 Дима: «карту нужно больше» (было 70, 95, 125): средняя 400 м, большая 600 м.
const HALF = { small: 120, medium: 200, large: 300 }
export const TEAM_COLORS = ['#e8742a', '#2f7de1']
const GUN_OF = { tank: 'cannon', car: 'mg', truck: 'cannon', buggy: 'mg' }
const CLASS_ROLL = ['medium', 'light', 'heavy', 'medium', 'destroyer', 'light', 'heavy', 'medium']
const NAMES = {
  ru: { us: 'Наши', them: 'Противник', allies: ['Гром', 'Сокол', 'Ястреб', 'Кремень', 'Буран'], enemies: ['Шершень', 'Коготь', 'Тень', 'Молот', 'Волк', 'Кобра', 'Призрак', 'Бизон'], boss: 'Вожак' },
  en: { us: 'Our team', them: 'Enemy', allies: ['Thunder', 'Falcon', 'Hawk', 'Flint', 'Blizzard'], enemies: ['Hornet', 'Claw', 'Shade', 'Hammer', 'Wolf', 'Cobra', 'Ghost', 'Bison'], boss: 'Warlord' },
  pt: { us: 'Nossa equipe', them: 'Inimigos', allies: ['Trovão', 'Falcão', 'Gavião', 'Pedra', 'Nevasca'], enemies: ['Vespa', 'Garra', 'Sombra', 'Martelo', 'Lobo', 'Cobra', 'Fantasma', 'Bisão'], boss: 'Chefão' },
}

// Тексты боя (поверх текстов гонки: win, lose, go, time, score).
export const BATTLE_TEXTS = {
  ru: {
    modEngine: 'Двигатель повреждён', modTurret: 'Башня заклинила', modGun: 'Орудие повреждено', modTrack: 'Гусеница', modEngineS: 'Двигатель', modTurretS: 'Башня', modGunS: 'Орудие', modFixed: 'Модули починены', spotted: 'Вас заметили!', scope: 'Прицел', shellAp: 'Бронебойный', shellHe: 'Фугасный', shellApcr: 'Подкалиберный', shellApS: 'ББ', shellHeS: 'ОФ', shellApcrS: 'БП', noShell: 'Нет таких снарядов', level: 'Уровень', xpGain: '+{n} опыта', levelUp: 'Новый уровень!', medals: 'Медали', medalFirst: 'Первый удар', medalAce: 'Мастер боя', medalSniper: 'Снайпер', medalWall: 'Стальная стена', medalBreaker: 'Разрушитель', medalClean: 'Без потерь',
    goalDestroy: 'Подбей всех врагов: {n}', goalTeam: 'Командный бой: {n} на {n}', goalCapture: 'Захвати базу врага или подбей всех', goalWaves: 'Отбей волн: {n}', goalSurvive: 'Продержись {n} с',
    kills: 'Подбито', hp: 'Броня', reload: 'Перезарядка', ready: 'Готово', enemiesLeft: 'Врагов', alliesLeft: 'Союзников', wave: 'Волна', base: 'Захват',
    capturing: 'Захват базы!', baseDone: 'База захвачена!', destroyed: 'Подбит!', kill: 'Враг подбит!', allyDown: 'Союзник подбит', hitYou: 'Попадание!', lastEnemy: 'Остался последний!', timeUp: 'Продержались!',
    repair: 'Ремонт', ricochet: 'Рикошет', track: 'Гусеница сбита', ammo: 'Снаряды', speedUp: 'Рывок', front: 'Лоб', rear: 'В корму!', boost: 'Рывок!', meters: ' м',
    goalDomination: 'Удержи точки: {n}', you: 'Вы', assist: 'Помощь +50', multi2: 'Двойное!', multi3: 'Тройное!', multiN: '{n} подряд!', streak: 'Серия: {n}',
    netHost: 'Ждём хозяина комнаты', netJoin: '{name} в бою', netLeave: '{name} вышел из боя',
    killedBy: 'Подбил: {name}', backIn: 'Снова в бою через {n}', back: 'Снова в бою!', shield: 'Защита', baseLosing: 'Нашу базу захватывают!', baseLost: 'База потеряна',
    capReset: 'Захват сбит', pointTaken: 'Точка {n} наша', pointLost: 'Точка {n} потеряна', pointTaking: 'Берём точку {n}', overtime: 'Овертайм!', overtimeSub: 'Первый подбитый решает',
    draw: 'Ничья', tickets: 'Запас', best: 'Лучший: {name}', colKills: 'Подб.', colDeaths: 'Пот.', colAssists: 'Пом.', colDamage: 'Урон', colCap: 'Захв.',
    garage: 'Ангар', clsLight: 'Лёгкий', clsMedium: 'Средний', clsHeavy: 'Тяжёлый', clsDestroyer: 'Истребитель', statSpeed: 'Скорость', statDmg: 'Урон', kmh: ' км/ч',
    repairing: 'Ремонт на базе', timeWin: 'Время вышло',
    gunCannon: 'пушка', gunMg: 'пулемёт', gunRockets: 'ракеты', kindCar: 'машина', kindTruck: 'грузовик', kindBuggy: 'багги',
    keysBattle: ['WASD: ход и поворот корпуса', 'Мышь: камера и башня, ЛКМ или пробел: выстрел', 'Shift: рывок, ПКМ или Z: прицел, колесо: камера ближе и дальше (в прицеле: кратность), щелчок по игре: захват мыши', '1, 2, 3: бронебойный, фугасный, подкалиберный снаряд'],
    touchBattle: ['Джойстик слева: ход', 'Палец справа: прицел, кнопка: выстрел'],
  },
  en: {
    modEngine: 'Engine damaged', modTurret: 'Turret jammed', modGun: 'Gun damaged', modTrack: 'Track', modEngineS: 'Engine', modTurretS: 'Turret', modGunS: 'Gun', modFixed: 'Modules repaired', spotted: 'You are spotted!', scope: 'Scope', shellAp: 'Armor-piercing', shellHe: 'High-explosive', shellApcr: 'Sabot', shellApS: 'AP', shellHeS: 'HE', shellApcrS: 'APCR', noShell: 'No such shells left', level: 'Level', xpGain: '+{n} XP', levelUp: 'New level!', medals: 'Medals', medalFirst: 'First strike', medalAce: 'Battle master', medalSniper: 'Sniper', medalWall: 'Steel wall', medalBreaker: 'Wrecker', medalClean: 'No losses',
    goalDestroy: 'Destroy all enemies: {n}', goalTeam: 'Team battle: {n} vs {n}', goalCapture: 'Capture the enemy base or destroy them all', goalWaves: 'Hold off {n} waves', goalSurvive: 'Survive {n} s',
    kills: 'Kills', hp: 'Armor', reload: 'Reloading', ready: 'Ready', enemiesLeft: 'Enemies', alliesLeft: 'Allies', wave: 'Wave', base: 'Capture',
    capturing: 'Capturing the base!', baseDone: 'Base captured!', destroyed: 'Destroyed!', kill: 'Enemy destroyed!', allyDown: 'Ally down', hitYou: 'Hit!', lastEnemy: 'One left!', timeUp: 'You held out!',
    repair: 'Repair', ricochet: 'Ricochet', track: 'Track hit', ammo: 'Ammo', speedUp: 'Boost', front: 'Front', rear: 'Rear hit!', boost: 'Boost!', meters: ' m',
    goalDomination: 'Hold the points: {n}', you: 'You', assist: 'Assist +50', multi2: 'Double kill!', multi3: 'Triple kill!', multiN: '{n} in a row!', streak: 'Streak: {n}',
    netHost: 'Waiting for the room host', netJoin: '{name} joined the battle', netLeave: '{name} left the battle',
    killedBy: 'Destroyed by {name}', backIn: 'Back in {n}', back: 'Back in action!', shield: 'Shield', baseLosing: 'Our base is being captured!', baseLost: 'Base lost',
    capReset: 'Capture reset', pointTaken: 'Point {n} is ours', pointLost: 'Point {n} lost', pointTaking: 'Taking point {n}', overtime: 'Overtime!', overtimeSub: 'Next kill wins',
    draw: 'Draw', tickets: 'Tickets', best: 'Best: {name}', colKills: 'K', colDeaths: 'D', colAssists: 'A', colDamage: 'DMG', colCap: 'CAP',
    garage: 'Garage', clsLight: 'Light', clsMedium: 'Medium', clsHeavy: 'Heavy', clsDestroyer: 'Destroyer', statSpeed: 'Speed', statDmg: 'Damage', kmh: ' km/h',
    repairing: 'Repairing at base', timeWin: "Time's up",
    gunCannon: 'cannon', gunMg: 'machine gun', gunRockets: 'rockets', kindCar: 'car', kindTruck: 'truck', kindBuggy: 'buggy',
    keysBattle: ['WASD: drive and turn the hull', 'Mouse: camera and turret, left button or Space: fire', 'Shift: boost, right button or Z: scope, wheel: camera nearer or farther (in the scope: zoom), click the game to lock the mouse', '1, 2, 3: armor-piercing, high-explosive, sabot shell'],
    touchBattle: ['Left stick: drive', 'Right side: aim, button: fire'],
  },
  pt: {
    modEngine: 'Motor danificado', modTurret: 'Torre travada', modGun: 'Canhão danificado', modTrack: 'Esteira', modEngineS: 'Motor', modTurretS: 'Torre', modGunS: 'Canhão', modFixed: 'Módulos reparados', spotted: 'Você foi avistado!', scope: 'Mira', shellAp: 'Perfurante', shellHe: 'Explosivo', shellApcr: 'Subcalibre', shellApS: 'PF', shellHeS: 'EX', shellApcrS: 'SC', noShell: 'Sem esses projéteis', level: 'Nível', xpGain: '+{n} XP', levelUp: 'Novo nível!', medals: 'Medalhas', medalFirst: 'Primeiro golpe', medalAce: 'Mestre da batalha', medalSniper: 'Atirador', medalWall: 'Muralha de aço', medalBreaker: 'Demolidor', medalClean: 'Sem perdas',
    goalDestroy: 'Destrua todos os inimigos: {n}', goalTeam: 'Batalha em equipe: {n} contra {n}', goalCapture: 'Capture a base inimiga ou destrua todos', goalWaves: 'Resista a {n} ondas', goalSurvive: 'Sobreviva {n} s',
    kills: 'Abates', hp: 'Blindagem', reload: 'Recarregando', ready: 'Pronto', enemiesLeft: 'Inimigos', alliesLeft: 'Aliados', wave: 'Onda', base: 'Captura',
    capturing: 'Capturando a base!', baseDone: 'Base capturada!', destroyed: 'Destruído!', kill: 'Inimigo destruído!', allyDown: 'Aliado abatido', hitYou: 'Atingido!', lastEnemy: 'Falta um!', timeUp: 'Vocês resistiram!',
    repair: 'Reparo', ricochet: 'Ricochete', track: 'Esteira atingida', ammo: 'Munição', speedUp: 'Impulso', front: 'Frente', rear: 'Na traseira!', boost: 'Impulso!', meters: ' m',
    goalDomination: 'Domine os pontos: {n}', you: 'Você', assist: 'Assistência +50', multi2: 'Abate duplo!', multi3: 'Abate triplo!', multiN: '{n} seguidos!', streak: 'Sequência: {n}',
    netHost: 'Aguardando o anfitrião', netJoin: '{name} entrou na batalha', netLeave: '{name} saiu da batalha',
    killedBy: 'Destruído por {name}', backIn: 'De volta em {n}', back: 'De volta à luta!', shield: 'Escudo', baseLosing: 'Nossa base está sendo capturada!', baseLost: 'Base perdida',
    capReset: 'Captura zerada', pointTaken: 'O ponto {n} é nosso', pointLost: 'Ponto {n} perdido', pointTaking: 'Tomando o ponto {n}', overtime: 'Prorrogação!', overtimeSub: 'O próximo abate decide',
    draw: 'Empate', tickets: 'Reforços', best: 'Melhor: {name}', colKills: 'Ab', colDeaths: 'M', colAssists: 'As', colDamage: 'Dano', colCap: 'Capt',
    garage: 'Garagem', clsLight: 'Leve', clsMedium: 'Médio', clsHeavy: 'Pesado', clsDestroyer: 'Caça-tanques', statSpeed: 'Velocidade', statDmg: 'Dano', kmh: ' km/h',
    repairing: 'Reparando na base', timeWin: 'Tempo esgotado',
    gunCannon: 'canhão', gunMg: 'metralhadora', gunRockets: 'foguetes', kindCar: 'carro', kindTruck: 'caminhão', kindBuggy: 'buggy',
    keysBattle: ['WASD: dirigir e girar o casco', 'Mouse: câmera e torre, botão esquerdo ou Espaço: atirar', 'Shift: impulso, botão direito ou Z: mira, roda: câmera mais perto ou longe (na mira: zoom), clique no jogo para prender o mouse', '1, 2, 3: projétil perfurante, explosivo, subcalibre'],
    touchBattle: ['Analógico esquerdo: dirigir', 'Lado direito: mirar, botão: atirar'],
  },
}

// Одна машина списка (союзник или враг): вид, класс, орудие, цвет, зерно вида, у врага ещё boss.
export const BOT_STYLES = ['sniper', 'scout', 'brawler']
function cleanUnit(r, i, side, ctx, warn) {
  const where = side + '[' + i + ']'
  if (!isObj(r)) { warn(where + ': an object is expected'); r = {} }
  const kind = pick(r.kind, BATTLE_KINDS, ctx.kind, warn, where + '.kind', 'kind')
  const cls = kind === 'tank' ? pick(r.class, TANK_CLASSES, CLASS_ROLL[(i + (side === 'allies' ? 3 : 0)) % CLASS_ROLL.length], warn, where + '.class', 'class') : 'medium'
  if (kind !== 'tank' && r.class !== undefined && !TANK_CLASSES.includes(alias('class', r.class))) warn(where + '.class: ' + TANK_CLASSES.join(' '))
  const u = {
    name: text(r.name, 18) || NAMES[ctx.lang][side][i % NAMES[ctx.lang][side].length],
    kind, class: cls,
    gun: pick(r.gun, GUNS, kind === 'tank' ? 'cannon' : GUN_OF[kind], warn, where + '.gun', 'gun'),
    color: color(r.color) || null,
    seed: int(r.seed, (side === 'allies' ? 101 : 211) + i * 37, 1, 1e6),
  }
  if (r.style !== undefined) { if (BOT_STYLES.includes(r.style)) u.style = r.style; else warn(where + '.style: ' + BOT_STYLES.join(' ')) }
  if (side === 'enemies' && r.boss === true) { u.boss = true; if (r.name === undefined) u.name = NAMES[ctx.lang].boss; if (kind === 'tank' && r.class === undefined) u.class = 'heavy' }
  else if (r.boss !== undefined && r.boss !== false) warn(where + '.boss: true or false (enemies only)')
  return u
}
function unitList(raw, def, max, min, side, ctx, warn) {
  let list
  if (Array.isArray(raw)) list = raw.slice(0, max)
  else if (typeof raw === 'number' && isFinite(raw)) list = Array.from({ length: int(raw, def, min, max) }, () => ({}))
  else { if (raw !== undefined) warn(side + ': a list or a number'); list = Array.from({ length: def }, () => ({})) }
  if (Array.isArray(raw) && raw.length > max) warn(side + ': up to ' + max)
  while (list.length < min) list.push({})
  return list.map((r, i) => cleanUnit(r, i, side, ctx, warn))
}

// Поля матча (только новые; без них цель ведёт себя как раньше). goal.match = true, если есть хоть одно, и всегда
// у domination:
//   limit 120..600 с (0 без предела), overtime: true (30 с до первого подбитого), respawn 3..20 с или true (8),
//   tickets 10..60 (с respawn), repair: true (ремонт на своей базе);
//   capture: hitReset 0..1, both: true (враг берёт и нашу базу), radius 10..25 (13);
//   domination: points 1..3 (3), tickets 60..300 (150), radius, respawn (8 по умолчанию).
const MATCH_GOALS = ['team', 'capture', 'destroy', 'domination']
const RESPAWN_GOALS = ['team', 'capture', 'domination']
function matchGoal(g, goal, warn) {
  const type = goal.type, has = (k) => g[k] !== undefined
  const isNum = (k) => typeof g[k] === 'number' && isFinite(g[k])
  const only = (k, list) => { if (!has(k) || list.includes(type)) return true; warn('goal.' + k + ': ' + list.join(' ') + ' only'); return false }
  const flag = (k) => { if (!has(k)) return false; if (typeof g[k] !== 'boolean') { warn('goal.' + k + ': true or false'); return false } return g[k] }
  if (only('limit', MATCH_GOALS) && has('limit')) {
    if (!isNum('limit')) warn('goal.limit: seconds 120..600 or 0')
    else if (g.limit > 0) goal.limit = int(g.limit, 300, 120, 600)
  }
  if (only('overtime', MATCH_GOALS) && flag('overtime')) goal.overtime = true
  if (only('repair', MATCH_GOALS) && flag('repair')) goal.repair = true
  if (only('respawn', RESPAWN_GOALS) && has('respawn')) {
    if (g.respawn === true) goal.respawn = 8
    else if (isNum('respawn')) goal.respawn = int(g.respawn, 8, 3, 20)
    else if (g.respawn !== false) warn('goal.respawn: seconds 3..20 or true')
  }
  if (type === 'domination') {
    goal.points = int(g.points, 3, 1, 3)
    goal.tickets = int(g.tickets, 150, 60, 300)
    goal.respawn = goal.respawn || 8
    goal.time = 25
    if (has('points') && !isNum('points')) warn('goal.points: 1..3')
    if (has('tickets') && !isNum('tickets')) warn('goal.tickets: 60..300')
  } else if (only('tickets', RESPAWN_GOALS) && has('tickets')) {
    if (!isNum('tickets')) warn('goal.tickets: 10..60')
    else if (!goal.respawn) warn('goal.tickets: needs respawn')
    else goal.tickets = int(g.tickets, 30, 10, 60)
  }
  if (only('hitReset', ['capture']) && has('hitReset')) { if (isNum('hitReset')) { if (g.hitReset > 0) goal.hitReset = num(g.hitReset, 0, 0, 1) } else warn('goal.hitReset: 0..1') }
  if (only('both', ['capture']) && flag('both')) goal.both = true
  if (only('radius', ['capture', 'domination']) && has('radius')) { if (isNum('radius')) goal.radius = int(g.radius, 13, 10, 25); else warn('goal.radius: 10..25') }
  if (type === 'domination' && !goal.radius) goal.radius = 13
  const any = goal.limit || goal.overtime || goal.repair || goal.respawn || goal.tickets || goal.hitReset || goal.both || goal.radius
  if (!any && type !== 'domination') return
  goal.match = true
  // С возвращением без запаса и без предела времени бой не кончится: предел 5 минут.
  if (goal.respawn && !goal.tickets && !goal.limit && type === 'team') goal.limit = 300
}

// Ангар: классы танков на выбор в меню (не меньше двух, только у танка).
function cleanGarage(raw, kind, warn) {
  if (raw === undefined) return null
  if (!Array.isArray(raw)) { warn('garage: a list of tank classes'); return null }
  if (kind !== 'tank') { warn('garage: only for vehicle kind tank'); return null }
  const list = []
  for (const c of raw) {
    const v = alias('class', c)
    if (TANK_CLASSES.includes(v)) { if (!list.includes(v)) list.push(v) } else warn('garage: ' + TANK_CLASSES.join(' '))
  }
  if (list.length < 2) { warn('garage: at least two classes'); return null }
  return list
}

// Поля боя; ctx: { lang, setting, era }. Возвращает части темы, общий нормализатор кладёт их в тему.
export function cleanBattle(raw, ctx, warn) {
  const { lang, setting } = ctx
  const g = isObj(raw.goal) ? raw.goal : {}
  if (raw.goal !== undefined && !isObj(raw.goal)) warn('goal: an object is expected')
  // conquest с полем points это точки (domination), без него прежний захват базы.
  const rawType = typeof g.type === 'string' && g.type.trim().toLowerCase() === 'conquest' && g.points !== undefined ? 'domination' : g.type
  const type = pick(rawType, BATTLE_GOALS, 'destroy', warn, 'goal.type', 'goal')
  const goal = { type }
  if (type === 'team') goal.size = int(g.size, 4, 3, 6)
  if (type === 'capture') goal.time = int(g.time, 35, 20, 90)
  if (type === 'waves') goal.waves = int(g.waves, 3, 2, 6)
  if (type === 'survive') goal.time = int(g.time, 120, 60, 300)
  matchGoal(g, goal, warn)

  const v = isObj(raw.vehicle) ? raw.vehicle : {}
  if (raw.vehicle !== undefined && !isObj(raw.vehicle)) warn('vehicle: an object is expected')
  const kind = pick(v.kind, BATTLE_KINDS, 'tank', warn, 'vehicle.kind', 'kind')
  const cls = kind === 'tank' ? pick(v.class, TANK_CLASSES, 'medium', warn, 'vehicle.class', 'class') : 'medium'
  if (kind !== 'tank' && v.class !== undefined) warn('vehicle.class: only for kind tank')
  const model = cleanModel(v.model, warn, 'vehicle.model')
  if (model && kind === 'tank') warn('vehicle.model: tanks are built by the engine, use class and seed')
  const vehicle = {
    kind, class: cls, gun: pick(v.gun, GUNS, GUN_OF[kind], warn, 'vehicle.gun', 'gun'),
    color: color(v.color) || null, name: text(v.name, 24), seed: int(v.seed, 7, 1, 1e6),
    hp: v.hp === undefined ? 0 : int(v.hp, 0, 100, 5000), model: kind === 'tank' ? null : model,
  }
  if (v.hp !== undefined && !(typeof v.hp === 'number' && isFinite(v.hp))) warn('vehicle.hp: a number 100..5000')

  const t = isObj(raw.teams) ? raw.teams : {}
  if (raw.teams !== undefined && !isObj(raw.teams)) warn('teams: { us: { name, color }, them: { name, color } }')
  const side = (o, i) => { const s = isObj(o) ? o : {}; if (o !== undefined && !isObj(o)) warn('teams.' + (i ? 'them' : 'us') + ': an object is expected'); return { name: text(s.name, 24) || NAMES[lang][i ? 'them' : 'us'], color: color(s.color) || TEAM_COLORS[i] } }
  const teams = { us: side(t.us, 0), them: side(t.them, 1) }

  const ctxU = { lang, kind }
  const defEnemies = type === 'team' ? goal.size : type === 'domination' ? 5 : type === 'waves' ? 3 : type === 'survive' ? 3 : 4
  const defAllies = type === 'team' ? goal.size - 1 : type === 'domination' ? 4 : type === 'capture' ? 2 : type === 'waves' ? 1 : 0
  const allies = unitList(raw.allies, defAllies, 5, 0, 'allies', ctxU, warn)
  const enemies = unitList(raw.enemies, defEnemies, 8, 1, 'enemies', ctxU, warn)
  // boss: true рядом с enemies: вожак в конец списка (или последний враг становится вожаком, если мест нет).
  if (raw.boss === true && !enemies.some((e) => e.boss)) {
    if (enemies.length < 8) enemies.push(cleanUnit({ boss: true }, enemies.length, 'enemies', ctxU, warn))
    else enemies[enemies.length - 1] = cleanUnit({ ...raw.enemies[enemies.length - 1], boss: true }, enemies.length - 1, 'enemies', ctxU, warn)
  } else if (raw.boss !== undefined && typeof raw.boss !== 'boolean') warn('boss: true or false')

  const a = isObj(raw.arena) ? raw.arena : {}
  if (raw.arena !== undefined && !isObj(raw.arena)) warn('arena: an object is expected')
  const ak = pick(a.kind, ARENAS, ARENA_OF[setting] || 'field', warn, 'arena.kind', 'arena')
  const size = a.size === undefined ? (enemies.length + allies.length > 7 ? 'large' : 'medium') : pick(a.size, Object.keys(HALF), 'medium', warn, 'arena.size')
  const arena = {
    // Волны и «продержаться»: враги идут к нам раз за разом, карта на 30 % теснее (иначе каждая волна долго едет).
    kind: ak, size, half: Math.round(HALF[size] * (type === 'waves' || type === 'survive' ? 0.7 : 1)),
    cover: num(a.cover, 0.5, 0, 1), hills: num(a.hills, ak === 'canyon' ? 0.55 : ak === 'town' || ak === 'industrial' ? 0.1 : 0.35, 0, 1),
    buildings: num(a.buildings, BUILD_OF[ak], 0, 1),
    // Разрушаемые укрытия (ящики, бочки, брёвна, стенки, остовы): по умолчанию да.
    breakable: a.breakable !== false,
  }
  for (const k of ['cover', 'hills', 'buildings']) if (a[k] !== undefined && !(typeof a[k] === 'number' && isFinite(a[k]))) warn('arena.' + k + ': a number 0..1')
  if (a.breakable !== undefined && typeof a.breakable !== 'boolean') warn('arena.breakable: true or false')

  const level = pick(raw.difficulty, ['easy', 'normal', 'hard'], 'normal', warn, 'difficulty')
  let pickups = Array.isArray(raw.pickups) ? raw.pickups.filter((p) => { const ok = BATTLE_PICKUPS.includes(p); if (!ok) warn('pickups: ' + BATTLE_PICKUPS.join(' ')); return ok }) : null
  if (raw.pickups !== undefined && !Array.isArray(raw.pickups)) warn('pickups: a list is expected')
  if (!pickups) pickups = ['repair', 'ammo']
  for (const k of ['track', 'rivals', 'chaser', 'level', 'hero', 'items']) if (raw[k] !== undefined) warn(k + ': not used in mode battle')
  const garage = cleanGarage(raw.garage, kind, warn)
  // Время года: по умолчанию зима на снежной арене, иначе лето (как было).
  const sRaw = typeof raw.season === 'string' ? SEASON_ALIAS[raw.season.trim().toLowerCase()] || raw.season.trim().toLowerCase() : raw.season
  const season = pick(sRaw, SEASONS, ak === 'snow' ? 'winter' : 'summer', warn, 'season')
  // Поломки модулей (genre-behind-battle-armor.js): по умолчанию да; modules: false оставляет только сбитую гусеницу.
  if (raw.modules !== undefined && typeof raw.modules !== 'boolean') warn('modules: true or false')
  const modules = raw.modules !== false
  // Снаряды пушки танка игрока (бронебойный, фугасный, подкалиберный; genre-behind-battle-armor.js): по умолчанию да.
  if (raw.shells !== undefined && typeof raw.shells !== 'boolean') warn('shells: true or false')
  const shells = raw.shells !== false
  // Уровень и награды между боями (genre-behind-battle-progress.js): по умолчанию да.
  if (raw.progress !== undefined && typeof raw.progress !== 'boolean') warn('progress: true or false')
  const progress = raw.progress !== false
  return { goal, vehicle, allies, enemies, teams, arena, level, pickups: [...new Set(pickups)], garage, season, modules, shells, progress }
}

export function battleTexts(lang) { return { ...BATTLE_TEXTS[lang] } }

export function battleGoalLine(T) {
  const X = T.texts, g = T.goal
  if (g.type === 'team') return X.goalTeam.split('{n}').join(String(g.size))
  if (g.type === 'capture') return X.goalCapture
  if (g.type === 'waves') return X.goalWaves.replace('{n}', g.waves)
  if (g.type === 'survive') return X.goalSurvive.replace('{n}', g.time)
  if (g.type === 'domination') return X.goalDomination.replace('{n}', g.points)
  return X.goalDestroy.replace('{n}', T.enemies.length)
}

export function battleModeOf(v) { return typeof v === 'string' && BATTLE_ALIASES.includes(v.trim().toLowerCase()) }
