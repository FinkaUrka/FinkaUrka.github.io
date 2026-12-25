/*
 * genre-flight-theme.js: тема движка полётов genre-flight.js (самолёты, вертолёты, космические истребители,
 * летающие существа). Проверка на входе: синонимы, пределы, значения по умолчанию и замечания для агента.
 * Без three и DOM: тесты на голом node (tests/golemGenreFlight*.test.mjs).
 *
 *   goal:   { type: dogfight | team | escort | strike | race | free | carrier,
 *             kills 1..40 (dogfight; по умолчанию все враги), time 30..900 (dogfight: продержаться; race: предел;
 *             escort: путь), size 2..8 (team: на сторону), score 3..80 (team: сбитых до победы),
 *             respawn 2..12 (team), targets 3..16 (strike), escort: bomber | convoy | ships (escort),
 *             count 1..4 (escort), rings 5..40 (race), laps 1..3 (race) }
 *   craft:  { kind: jet | prop | heli | ship | creature, seed, camo, color, accent, name, hp 40..400,
 *             missiles 0..12, bombs 0..12, flares 0..40, speed 0.6..1.5 }
 *   crafts: список до 4 таких же: в меню выбор машины (карточки), без него летит craft
 *   allies: число 0..7 или список [{ kind, seed, camo, color, name }]; enemies: число 0..12 или список (и ace: true)
 *   ground: { aa 0..12, sam 0..6 } зенитки и ракетные установки врага
 *   teams:  { us: { name, color }, them: { name, color } }
 *   world:  { kind: ocean | islands | fields | canyon | city | mountains | desert | snow | space,
 *             islands 0..1, trees 0..1, city 0..1, clouds 0..1, carrier, runway }
 *   difficulty: easy | normal | hard; lives 1..5; camera: behind | cockpit; invert: true (мышь как ручка: вниз = нос вверх)
 *   и общие: title, subtitle, lang, style, setting, time, weather, texts, sounds, music, seed, menu
 *
 * Никаких настоящих знаков, эмблем и названий настоящих машин: силуэты вымышленные, стороны различаются цветом.
 */
import { cleanSounds as cleanSoundMap } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'lowpoly', 'voxel', 'minimal', '8bit', '16bit', '32bit', 'anime', 'clay', 'neon', 'real']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const TIMES = ['day', 'dawn', 'dusk', 'night']
export const WEATHERS = ['clear', 'rain', 'snow', 'fog', 'dust', 'storm', 'leaves']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
export const FLIGHT_GOALS = ['dogfight', 'team', 'escort', 'strike', 'race', 'free', 'carrier']
export const CRAFTS = ['jet', 'prop', 'heli', 'ship', 'creature']
export const CAMOS = ['plain', 'forest', 'desert', 'sea', 'snow', 'night', 'stripes', 'splinter']
export const WORLDS = ['ocean', 'islands', 'fields', 'canyon', 'city', 'mountains', 'desert', 'snow', 'space']
export const ESCORTS = ['bomber', 'convoy', 'ships']
export const LEVELS = ['easy', 'normal', 'hard']
export const FLIGHT_CAMERAS = ['behind', 'cockpit']
// Первая строка подсказки, если мышь как ручка (invert: true). Дима 08.12.2026 попробовал инверсию по умолчанию:
// «управление стало хуже, верни как было» — по умолчанию прямая мышь, инверсия только по просьбе.
const MOUSE_STICK = { ru: 'Мышь: как ручка, на себя (вниз) = нос вверх. ЛКМ или пробел: пушка', en: 'Mouse: like a stick, pull back (down) for nose up. Left button or Space: guns', pt: 'Mouse: como um manche, puxe para baixo para subir o nariz. Botão esquerdo ou Espaço: canhão' }
export const FLIGHT_SOUND_KEYS = ['gun', 'missile', 'explode', 'hit', 'lock', 'warn', 'flare', 'bomb', 'kill', 'ring', 'boost', 'land', 'win', 'lose']
export const FLIGHT_TEXT_KEYS = [
  'win', 'lose', 'go', 'kill', 'destroyed', 'allyDown', 'stall', 'pullUp', 'locked', 'missileWarn', 'ring', 'landed',
  'targetDone', 'escortHit', 'escortLost', 'lastEnemy', 'timeUp', 'outOfArea', 'overheat', 'crashed',
]

const ALIAS = {
  goal: {
    dogfights: 'dogfight', fight: 'dogfight', combat: 'dogfight', battle: 'dogfight', deathmatch: 'dogfight', 'air combat': 'dogfight', survive: 'dogfight', kill: 'dogfight', kills: 'dogfight',
    teams: 'team', 'team battle': 'team', teamfight: 'team', squad: 'team', squadron: 'team', '5v5': 'team', tdm: 'team',
    escorts: 'escort', convoy: 'escort', protect: 'escort', defend: 'escort', bomber: 'escort',
    attack: 'strike', bombing: 'strike', ground: 'strike', 'ground attack': 'strike', raid: 'strike', bomb: 'strike', cas: 'strike',
    rings: 'race', ring: 'race', course: 'race', school: 'race', 'flight school': 'race', training: 'race', slalom: 'race', time: 'race', 'time trial': 'race',
    sandbox: 'free', explore: 'free', 'free flight': 'free', freeflight: 'free', cruise: 'free',
    landing: 'carrier', land: 'carrier', deck: 'carrier', runway: 'carrier',
  },
  craft: {
    plane: 'jet', fighter: 'jet', jetfighter: 'jet', 'fighter jet': 'jet', airplane: 'jet', aircraft: 'jet', interceptor: 'jet',
    propeller: 'prop', biplane: 'prop', warbird: 'prop', ww2: 'prop', 'prop plane': 'prop', propplane: 'prop', bomber: 'prop',
    helicopter: 'heli', chopper: 'heli', copter: 'heli', gunship: 'heli', rotor: 'heli',
    spaceship: 'ship', starfighter: 'ship', spacecraft: 'ship', space: 'ship', ufo: 'ship', 'space fighter': 'ship',
    dragon: 'creature', bird: 'creature', wyvern: 'creature', griffin: 'creature', beast: 'creature', monster: 'creature', phoenix: 'creature',
  },
  camo: { none: 'plain', solid: 'plain', grey: 'plain', gray: 'plain', green: 'forest', jungle: 'forest', woodland: 'forest', sand: 'desert', tan: 'desert', navy: 'sea', ocean: 'sea', blue: 'sea', arctic: 'snow', white: 'snow', winter: 'snow', black: 'night', dark: 'night', stealth: 'night', stripe: 'stripes', racing: 'stripes', tiger: 'stripes', digital: 'splinter', angular: 'splinter' },
  world: {
    sea: 'ocean', water: 'ocean', island: 'islands', archipelago: 'islands', tropics: 'islands', field: 'fields', farm: 'fields', plains: 'fields', countryside: 'fields', meadow: 'fields',
    canyons: 'canyon', valley: 'canyon', gorge: 'canyon', cities: 'city', town: 'city', urban: 'city', mountain: 'mountains', alps: 'mountains', peaks: 'mountains', hills: 'mountains',
    dunes: 'desert', sand: 'desert', arctic: 'snow', ice: 'snow', winter: 'snow', tundra: 'snow', planet: 'space', orbit: 'space', asteroids: 'space', stars: 'space',
  },
  escort: { plane: 'bomber', bombers: 'bomber', transport: 'bomber', cargo: 'bomber', trucks: 'convoy', truck: 'convoy', column: 'convoy', ship: 'ships', boats: 'ships', fleet: 'ships', boat: 'ships' },
}
const alias = (kind, v) => (typeof v === 'string' ? ALIAS[kind][v.trim().toLowerCase()] || v.trim().toLowerCase() : v)
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fin = (v) => typeof v === 'number' && isFinite(v)
const num = (v, d, a, b) => (fin(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const DASH = /\s*[—–]\s*/g
export function cleanText(v, max = 120, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
export function hashSeed(s) {
  let h = 2166136261
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0 }
  return 1 + (h % 999983)
}
function pick(raw, list, def, warn, where, kind) {
  if (raw === undefined) return def
  const v = kind ? alias(kind, raw) : raw
  if (list.includes(v)) return v
  warn(where + ': ' + list.join(' '))
  return def
}
// Число в пределах: не число или вне пределов даёт замечание (агент видит, что поправили).
function range(o, k, d, a, b, warn, where) {
  const v = o[k]
  if (v === undefined) return d
  if (!fin(v)) { warn(where + '.' + k + ': a number ' + a + '..' + b); return d }
  if (v < a || v > b) warn(where + '.' + k + ': ' + a + '..' + b)
  return Math.round(Math.min(b, Math.max(a, v)) * 100) / 100
}

// Что умеет каждый вид машины: оружие по умолчанию и запас.
export const CRAFT_KIT = {
  jet: { gun: 'cannon', missiles: 6, bombs: 2, flares: 30, hp: 100, ord: 'bomb' },
  prop: { gun: 'mg', missiles: 2, bombs: 4, flares: 10, hp: 90, ord: 'bomb' },
  heli: { gun: 'mg', missiles: 4, bombs: 12, flares: 24, hp: 120, ord: 'rocket' },
  ship: { gun: 'laser', missiles: 6, bombs: 6, flares: 20, hp: 110, ord: 'rocket' },
  creature: { gun: 'fire', missiles: 3, bombs: 6, flares: 8, hp: 130, ord: 'rocket' },
}
// Сеттинг и мир по виду машины (если тема их не дала).
const SETTING_OF = { jet: 'modern', prop: 'nature', heli: 'modern', ship: 'space', creature: 'fantasy' }
const WORLD_OF = { jet: 'islands', prop: 'fields', heli: 'fields', ship: 'space', creature: 'mountains' }
const WORLD_OF_SETTING = { space: 'space', desert: 'desert', fantasy: 'mountains', medieval: 'fields', cyberpunk: 'city', underwater: 'ocean' }
const CAMO_OF_WORLD = { ocean: 'sea', islands: 'sea', fields: 'forest', canyon: 'desert', city: 'plain', mountains: 'splinter', desert: 'desert', snow: 'snow', space: 'plain' }
export const TEAM_COLORS = ['#2f7de1', '#e8542a']

const NAMES = {
  ru: { us: 'Наше звено', them: 'Противник', allies: ['Сокол', 'Беркут', 'Стриж', 'Кречет', 'Буран', 'Гроза', 'Сапсан'], enemies: ['Шершень', 'Коготь', 'Тень', 'Гадюка', 'Ворон', 'Кобра', 'Призрак', 'Стервятник', 'Вихрь', 'Жало', 'Клинок', 'Оса'], ace: 'Ас', escort: 'Подопечный' },
  en: { us: 'Our wing', them: 'Enemy', allies: ['Falcon', 'Eagle', 'Swift', 'Kestrel', 'Blizzard', 'Storm', 'Peregrine'], enemies: ['Hornet', 'Talon', 'Shade', 'Viper', 'Raven', 'Cobra', 'Ghost', 'Vulture', 'Whirl', 'Sting', 'Blade', 'Wasp'], ace: 'Ace', escort: 'Escort' },
  pt: { us: 'Nossa esquadrilha', them: 'Inimigo', allies: ['Falcão', 'Águia', 'Andorinha', 'Peneireiro', 'Nevasca', 'Tempestade', 'Peregrino'], enemies: ['Vespa', 'Garra', 'Sombra', 'Víbora', 'Corvo', 'Cobra', 'Fantasma', 'Abutre', 'Rodamoinho', 'Ferrão', 'Lâmina', 'Marimbondo'], ace: 'Ás', escort: 'Escoltado' },
}

export const FLIGHT_TEXTS = {
  ru: {
    win: 'Победа!', lose: 'Поражение', go: 'В бой!', time: 'Время', score: 'Очки', best: 'Рекорд',
    goalDogfight: 'Собей врагов: {n}', goalSurvive: 'Продержись в воздухе {n} с', goalTeam: 'Командный бой {n} на {n}: первыми до {s} сбитых',
    goalEscort: 'Защити подопечных до конца пути', goalStrike: 'Уничтожь цели на земле: {n}', goalRace: 'Пролети все кольца: {n}', goalFree: 'Свободный полёт', goalCarrier: 'Посади машину на палубу',
    kmh: ' км/ч', mUnit: ' м', kmUnit: ' км', speed: 'Скорость', alt: 'Высота', thr: 'Тяга', kills: 'Сбито', targets: 'Цели', rings: 'Кольца', escort: 'Подопечные', missiles: 'Ракеты', bombs: 'Бомбы', rockets: 'НУРС', flares: 'Ловушки', heat: 'Нагрев', boostBar: 'Форсаж', stamina: 'Силы', hp: 'Прочность',
    kill: 'Сбит!', destroyed: 'Тебя сбили', allyDown: 'Союзник сбит', stall: 'СВАЛИВАНИЕ', pullUp: 'ВВЕРХ!', locked: 'ЗАХВАТ', lockOn: 'Враг взял на прицел', missileWarn: 'РАКЕТА!', ring: 'Кольцо', landed: 'Посадка!',
    targetDone: 'Цель уничтожена', escortHit: 'Подопечный под огнём', escortLost: 'Подопечный потерян', lastEnemy: 'Остался последний!', timeUp: 'Продержались!', outOfArea: 'Вернись в зону боя', overheat: 'Перегрев',
    crashed: 'Разбился', respawn: 'Возврат через {n} с', gear: 'Шасси', hook: 'Трос пойман', tooFast: 'Слишком быстро', lap: 'Круг', boost: 'Форсаж!', flaresOut: 'Ловушки!', reinforce: 'Подкрепление врага',
    craftJet: 'Истребитель', craftProp: 'Винтовой', craftHeli: 'Вертолёт', craftShip: 'Звездолёт', craftCreature: 'Дракон',
    keys: ['Мышь: куда лететь, машина сама доворачивает. ЛКМ или пробел: пушка', 'W и S: тяга, A и D: крен, Q и E: руль, Shift: форсаж', 'ПКМ или R: ракета (держи цель в круге до захвата), F: ловушки, B: бомба', 'C: вид из кабины, V: обзор, колесо: камера ближе и дальше'],
    keysHeli: ['Мышь: курс и прицел пулемёта. ЛКМ или пробел: огонь', 'W и S: вперёд и назад, A и D: вбок, E и Q: вверх и вниз, Shift: быстрее', 'ПКМ или R: ракета, B: НУРС, F: ловушки, C: кабина, колесо: камера'],
    touchHeli: ['Джойстик слева: вперёд, назад и вбок', 'Палец справа: курс, кнопки: огонь, ракета, НУРС, вверх, вниз'],
    touch: ['Джойстик слева: вверх поднимает нос, вбок даёт крен', 'Палец справа: куда лететь, ползунок у края: тяга, кнопки: огонь, ракета, ловушки, форсаж, бомба'],
  },
  en: {
    win: 'Victory!', lose: 'Defeat', go: 'Engage!', time: 'Time', score: 'Score', best: 'Best',
    goalDogfight: 'Shoot down enemies: {n}', goalSurvive: 'Stay alive for {n} s', goalTeam: 'Team battle {n} vs {n}: first to {s} kills',
    goalEscort: 'Protect the escort to the end of the route', goalStrike: 'Destroy ground targets: {n}', goalRace: 'Fly through all rings: {n}', goalFree: 'Free flight', goalCarrier: 'Land on the deck',
    kmh: ' km/h', mUnit: ' m', kmUnit: ' km', speed: 'Speed', alt: 'Alt', thr: 'Thr', kills: 'Kills', targets: 'Targets', rings: 'Rings', escort: 'Escort', missiles: 'Missiles', bombs: 'Bombs', rockets: 'Rockets', flares: 'Flares', heat: 'Heat', boostBar: 'Boost', stamina: 'Stamina', hp: 'Hull',
    kill: 'Splash one!', destroyed: 'You were shot down', allyDown: 'Ally down', stall: 'STALL', pullUp: 'PULL UP!', locked: 'LOCK', lockOn: 'Enemy lock!', missileWarn: 'MISSILE!', ring: 'Ring', landed: 'Touchdown!',
    targetDone: 'Target destroyed', escortHit: 'Escort under fire', escortLost: 'Escort lost', lastEnemy: 'One left!', timeUp: 'You made it!', outOfArea: 'Return to the combat area', overheat: 'Overheat',
    crashed: 'Crashed', respawn: 'Back in {n} s', gear: 'Gear', hook: 'Wire caught', tooFast: 'Too fast', lap: 'Lap', boost: 'Afterburner!', flaresOut: 'Flares!', reinforce: 'Enemy reinforcements',
    craftJet: 'Jet fighter', craftProp: 'Prop fighter', craftHeli: 'Helicopter', craftShip: 'Starfighter', craftCreature: 'Dragon',
    keys: ['Mouse: where to fly, the craft follows. Left button or Space: guns', 'W and S: throttle, A and D: roll, Q and E: rudder, Shift: afterburner', 'Right button or R: missile (keep the target in the circle until lock), F: flares, B: bomb', 'C: cockpit view, V: free look, wheel: camera nearer or farther'],
    keysHeli: ['Mouse: heading and gun aim. Left button or Space: fire', 'W and S: forward and back, A and D: strafe, E and Q: up and down, Shift: faster', 'Right button or R: missile, B: rockets, F: flares, C: cockpit, wheel: camera'],
    touchHeli: ['Left stick: forward, back and sideways', 'Right finger: heading, buttons: fire, missile, rockets, up, down'],
    touch: ['Left stick: up for nose up, sideways to roll', 'Right finger: where to fly, edge slider: throttle, buttons: fire, missile, flares, afterburner, bomb'],
  },
  pt: {
    win: 'Vitória!', lose: 'Derrota', go: 'Ao combate!', time: 'Tempo', score: 'Pontos', best: 'Recorde',
    goalDogfight: 'Derrube inimigos: {n}', goalSurvive: 'Sobreviva no ar por {n} s', goalTeam: 'Batalha em equipe {n} contra {n}: primeiro a {s} abates',
    goalEscort: 'Proteja a escolta até o fim da rota', goalStrike: 'Destrua alvos em terra: {n}', goalRace: 'Passe por todos os anéis: {n}', goalFree: 'Voo livre', goalCarrier: 'Pouse no convés',
    kmh: ' km/h', mUnit: ' m', kmUnit: ' km', speed: 'Velocidade', alt: 'Altitude', thr: 'Potência', kills: 'Abates', targets: 'Alvos', rings: 'Anéis', escort: 'Escolta', missiles: 'Mísseis', bombs: 'Bombas', rockets: 'Foguetes', flares: 'Flares', heat: 'Calor', boostBar: 'Pós-combustão', stamina: 'Fôlego', hp: 'Fuselagem',
    kill: 'Abatido!', destroyed: 'Você foi abatido', allyDown: 'Aliado abatido', stall: 'ESTOL', pullUp: 'SUBA!', locked: 'TRAVA', lockOn: 'Inimigo travou em você!', missileWarn: 'MÍSSIL!', ring: 'Anel', landed: 'Pouso!',
    targetDone: 'Alvo destruído', escortHit: 'Escolta sob fogo', escortLost: 'Escolta perdida', lastEnemy: 'Falta um!', timeUp: 'Você conseguiu!', outOfArea: 'Volte à área de combate', overheat: 'Superaquecido',
    crashed: 'Caiu', respawn: 'Volta em {n} s', gear: 'Trem de pouso', hook: 'Cabo preso', tooFast: 'Rápido demais', lap: 'Volta', boost: 'Pós-combustão!', flaresOut: 'Flares!', reinforce: 'Reforços inimigos',
    craftJet: 'Caça a jato', craftProp: 'Caça a hélice', craftHeli: 'Helicóptero', craftShip: 'Nave de combate', craftCreature: 'Dragão',
    keys: ['Mouse: para onde voar, a aeronave segue. Botão esquerdo ou Espaço: canhão', 'W e S: potência, A e D: rolagem, Q e E: leme, Shift: pós-combustão', 'Botão direito ou R: míssil (mantenha o alvo no círculo até travar), F: flares, B: bomba', 'C: vista da cabine, V: olhar livre, roda: câmera mais perto ou longe'],
    keysHeli: ['Mouse: direção e mira da metralhadora. Botão esquerdo ou Espaço: tiro', 'W e S: frente e ré, A e D: lateral, E e Q: subir e descer, Shift: mais rápido', 'Botão direito ou R: míssil, B: foguetes, F: flares, C: cabine, roda: câmera'],
    touchHeli: ['Analógico esquerdo: frente, ré e lateral', 'Dedo à direita: direção, botões: tiro, míssil, foguetes, subir, descer'],
    touch: ['Analógico esquerdo: para cima levanta o nariz, para o lado rola', 'Dedo à direita: para onde voar, controle na borda: potência, botões: tiro, míssil, flares, pós-combustão, bomba'],
  },
}

// Одна машина: вид, зерно, окраска, цвет, имя и запас оружия.
function cleanCraft(r, where, def, warn) {
  if (r !== undefined && !isObj(r)) warn(where + ': an object is expected')
  const o = isObj(r) ? r : {}
  const kind = pick(o.kind, CRAFTS, def.kind, warn, where + '.kind', 'craft')
  const kit = CRAFT_KIT[kind]
  const c = {
    kind, seed: int(o.seed, def.seed, 1, 1e6), camo: pick(o.camo, CAMOS, def.camo, warn, where + '.camo', 'camo'),
    color: color(o.color) || null, accent: color(o.accent) || null, name: cleanText(o.name, 24),
    hp: range(o, 'hp', kit.hp, 40, 400, warn, where), missiles: range(o, 'missiles', kit.missiles, 0, 12, warn, where),
    bombs: range(o, 'bombs', kit.bombs, 0, 12, warn, where), flares: range(o, 'flares', kit.flares, 0, 40, warn, where),
    speed: range(o, 'speed', 1, 0.6, 1.5, warn, where),
  }
  if (o.seed !== undefined && !fin(o.seed)) warn(where + '.seed: a number')
  if (o.color !== undefined && !c.color) warn(where + '.color: #rrggbb')
  for (const k of Object.keys(o)) if (!['kind', 'seed', 'camo', 'color', 'accent', 'name', 'hp', 'missiles', 'bombs', 'flares', 'speed', 'ace', 'boss'].includes(k)) warn(where + '.' + k.slice(0, 20) + ': unknown')
  for (const k of ['missiles', 'bombs', 'flares']) c[k] = Math.round(c[k])
  c.hp = Math.round(c.hp)
  return c
}
function craftList(raw, def, max, side, ctx, warn) {
  let list
  if (Array.isArray(raw)) { list = raw.slice(0, max); if (raw.length > max) warn(side + ': up to ' + max) }
  else if (raw === undefined) list = Array.from({ length: def }, () => ({}))
  else if (fin(raw)) { if (raw < 0 || raw > max) warn(side + ': 0..' + max); list = Array.from({ length: int(raw, def, 0, max) }, () => ({})) }
  else { warn(side + ': a list or a number'); list = Array.from({ length: def }, () => ({})) }
  const names = NAMES[ctx.lang][side]
  return list.map((r, i) => {
    const o = isObj(r) ? r : {}
    const c = cleanCraft(r, side + '[' + i + ']', { kind: ctx.kind, seed: (side === 'allies' ? 301 : 503) + i * 41, camo: side === 'allies' ? ctx.camo : ctx.foeCamo }, warn)
    if (!c.name) c.name = names[i % names.length]
    if (side === 'enemies' && (o.ace === true || o.boss === true)) { c.ace = true; if (!o.name) c.name = NAMES[ctx.lang].ace + ' ' + c.name }
    else if (o.ace !== undefined && o.ace !== false && side !== 'enemies') warn(side + '[' + i + '].ace: enemies only')
    return c
  })
}

// Цель полёта: тип и его числа.
function cleanGoal(raw, nEnemies, warn) {
  if (raw.goal !== undefined && !isObj(raw.goal)) warn('goal: an object is expected')
  const g = isObj(raw.goal) ? raw.goal : {}
  const type = pick(g.type, FLIGHT_GOALS, 'dogfight', warn, 'goal.type', 'goal')
  const goal = { type }
  const R = (k, d, a, b) => range(g, k, d, a, b, warn, 'goal')
  if (type === 'dogfight') { if (g.time !== undefined) goal.time = Math.round(R('time', 120, 30, 900)); goal.kills = Math.round(R('kills', 0, 1, 40)) }
  if (type === 'team') { goal.size = Math.round(R('size', 5, 2, 8)); goal.score = Math.round(R('score', goal.size * 3, 3, 80)); goal.respawn = Math.round(R('respawn', 5, 2, 12)); goal.time = Math.round(R('time', 360, 60, 900)) }
  if (type === 'escort') { goal.escort = pick(g.escort, ESCORTS, 'bomber', warn, 'goal.escort', 'escort'); goal.count = Math.round(R('count', 2, 1, 4)); goal.time = Math.round(R('time', 150, 60, 600)) }
  if (type === 'strike') goal.targets = Math.round(R('targets', 6, 3, 16))
  if (type === 'race') { goal.rings = Math.round(R('rings', 14, 5, 40)); goal.laps = Math.round(R('laps', 1, 1, 3)); goal.time = g.time === undefined ? 0 : Math.round(R('time', 120, 30, 900)) }
  const used = { dogfight: ['kills', 'time'], team: ['size', 'score', 'respawn', 'time'], escort: ['escort', 'count', 'time'], strike: ['targets'], race: ['rings', 'laps', 'time'], free: [], carrier: [] }[type]
  for (const k of Object.keys(g)) if (k !== 'type' && !used.includes(k)) warn('goal.' + k.slice(0, 20) + ': not used for ' + type)
  return goal
}

function cleanWorld(raw, kind, setting, warn) {
  if (raw.world !== undefined && !isObj(raw.world)) warn('world: an object is expected')
  const w = isObj(raw.world) ? raw.world : {}
  const wk = pick(w.kind, WORLDS, kind === 'ship' ? 'space' : WORLD_OF_SETTING[setting] || WORLD_OF[kind], warn, 'world.kind', 'world')
  const R = (k, d) => range(w, k, d, 0, 1, warn, 'world')
  const land = wk !== 'space'
  const world = {
    kind: wk,
    islands: R('islands', wk === 'islands' ? 0.7 : wk === 'ocean' ? 0.2 : 0),
    trees: R('trees', { fields: 0.6, mountains: 0.5, islands: 0.5, canyon: 0.05, city: 0.2, desert: 0.03, snow: 0.35, ocean: 0.3 }[wk] || 0),
    city: R('city', { city: 0.9, fields: 0.25, islands: 0.15 }[wk] || 0),
    clouds: R('clouds', wk === 'space' ? 0 : 0.6),
    carrier: w.carrier === undefined ? null : !!w.carrier,
    runway: w.runway === undefined ? null : !!w.runway,
  }
  if (!land) for (const k of ['islands', 'trees', 'city', 'carrier', 'runway']) if (w[k] !== undefined) warn('world.' + k + ': not used in space')
  for (const k of Object.keys(w)) if (!['kind', 'islands', 'trees', 'city', 'clouds', 'carrier', 'runway'].includes(k)) warn('world.' + k.slice(0, 20) + ': unknown')
  return world
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  // Машина: craft или первая из crafts.
  const crafts0 = Array.isArray(raw.crafts) ? raw.crafts.slice(0, 4) : null
  if (raw.crafts !== undefined && !Array.isArray(raw.crafts)) warn('crafts: a list of crafts')
  if (Array.isArray(raw.crafts) && raw.crafts.length > 4) warn('crafts: up to 4')
  const first = isObj(raw.craft) ? raw.craft : crafts0 && isObj(crafts0[0]) ? crafts0[0] : {}
  const kind0 = pick(first.kind, CRAFTS, 'jet', () => {}, '', 'craft')
  const style = STYLES.includes(raw.style) ? raw.style : (raw.style !== undefined && warn('style: ' + STYLES.join(' ')), kind0 === 'creature' ? 'toon' : 'real')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: ' + SETTINGS.join(' ')), SETTING_OF[kind0])
  if (raw.mode !== undefined && raw.mode !== 'flight' && !FLIGHT_GOALS.includes(alias('goal', raw.mode))) warn('mode: flight (the game type goes in goal.type)')
  // mode как тип цели: агент мог написать mode: 'dogfight' вместо goal.type.
  const rawGoal = isObj(raw.goal) ? raw.goal : raw.goal === undefined && typeof raw.mode === 'string' && FLIGHT_GOALS.includes(alias('goal', raw.mode)) ? { type: raw.mode } : raw.goal
  const world = cleanWorld(raw, kind0, setting, warn)
  const camo = CAMO_OF_WORLD[world.kind]
  const craft = cleanCraft(isObj(raw.craft) ? raw.craft : crafts0 ? crafts0[0] : raw.craft, isObj(raw.craft) || !crafts0 ? 'craft' : 'crafts[0]', { kind: kind0, seed: 7, camo }, warn)
  const crafts = crafts0 ? crafts0.map((c, i) => (i === 0 && !isObj(raw.craft) ? craft : cleanCraft(c, 'crafts[' + i + ']', { kind: kind0, seed: 7 + i * 13, camo }, warn))) : null
  if (crafts && isObj(raw.craft)) crafts.unshift(craft)
  if (crafts && crafts.length > 4) crafts.length = 4
  const goal = cleanGoal({ goal: rawGoal }, 0, warn)
  const type = goal.type
  const ctx = { lang, kind: kind0, camo, foeCamo: world.kind === 'space' ? 'night' : camo === 'sea' ? 'splinter' : 'desert' }
  const defEnemies = { dogfight: 4, team: goal.size || 5, escort: 5, strike: 2, race: 0, free: 0, carrier: 0 }[type]
  const defAllies = { dogfight: 1, team: (goal.size || 5) - 1, escort: 1, strike: 1, race: 0, free: 0, carrier: 0 }[type]
  let allies = craftList(raw.allies, defAllies, 7, 'allies', ctx, warn)
  let enemies = craftList(raw.enemies, defEnemies, 12, 'enemies', ctx, warn)
  // Командный бой: стороны ровно size (лишних срезаем, недостающих добавляем).
  if (type === 'team') {
    const n = goal.size
    while (enemies.length < n) enemies.push(craftList([{}], 1, 1, 'enemies', ctx, () => {})[0])
    while (allies.length < n - 1) allies.push(craftList([{}], 1, 1, 'allies', ctx, () => {})[0])
    if (enemies.length > n || allies.length > n - 1) warn('allies, enemies: team battle uses goal.size per side')
    enemies = enemies.slice(0, n).map((c, i) => ({ ...c, name: c.name || NAMES[lang].enemies[i] }))
    allies = allies.slice(0, n - 1)
  }
  if (type === 'dogfight' && !enemies.length) { warn('enemies: a dogfight needs at least one enemy'); enemies = craftList(1, 1, 12, 'enemies', ctx, () => {}) }
  if (type === 'dogfight' && !goal.kills) goal.kills = goal.time ? 0 : enemies.length
  if (type === 'dogfight' && goal.time && goal.kills === undefined) goal.kills = 0

  if (raw.ground !== undefined && !isObj(raw.ground)) warn('ground: { aa, sam }')
  const gr = isObj(raw.ground) ? raw.ground : {}
  const space = world.kind === 'space'
  const ground = {
    aa: Math.round(range(gr, 'aa', type === 'strike' ? 4 : 0, 0, 12, warn, 'ground')),
    sam: Math.round(range(gr, 'sam', type === 'strike' ? 1 : 0, 0, 6, warn, 'ground')),
  }
  for (const k of Object.keys(gr)) if (!['aa', 'sam'].includes(k)) warn('ground.' + k.slice(0, 20) + ': aa or sam')
  if (space && (ground.aa || ground.sam)) { if (raw.ground) warn('ground: no ground units in space, they guard nothing'); }
  if (type === 'escort' && space && goal.escort !== 'bomber') { warn('goal.escort: in space only bomber (a big ship)'); goal.escort = 'bomber' }
  if (type === 'escort' && !space && goal.escort === 'ships' && !['ocean', 'islands'].includes(world.kind)) { warn('goal.escort: ships need world ocean or islands'); goal.escort = 'convoy' }
  if (type === 'carrier' && space) warn('goal.type carrier: landing is for planes on a deck or runway, not in space')

  const t = isObj(raw.teams) ? raw.teams : {}
  if (raw.teams !== undefined && !isObj(raw.teams)) warn('teams: { us: { name, color }, them: { name, color } }')
  const side = (o, i) => { const s = isObj(o) ? o : {}; return { name: cleanText(s.name, 24) || NAMES[lang][i ? 'them' : 'us'], color: color(s.color) || TEAM_COLORS[i] } }
  const teams = { us: side(t.us, 0), them: side(t.them, 1) }

  const night = setting === 'space' || setting === 'cyberpunk'
  const time = pick(raw.time, TIMES, night ? 'night' : 'day', warn, 'time')
  const weather = pick(raw.weather, WEATHERS, 'clear', warn, 'weather')
  const difficulty = pick(raw.difficulty, LEVELS, 'normal', warn, 'difficulty')
  const lives = Math.round(range(raw, 'lives', 1, 1, 5, warn, 'theme'))
  const camera = pick(raw.camera, FLIGHT_CAMERAS, 'behind', warn, 'camera', null)
  // Мышь у самолёта прямая: вниз = нос вниз (по умолчанию); invert: true = как ручка, вниз = нос вверх.
  if (raw.invert !== undefined && typeof raw.invert !== 'boolean') warn('invert: true or false')
  const invert = raw.invert === true

  const tx = isObj(raw.texts) ? raw.texts : {}
  if (raw.texts !== undefined && !isObj(raw.texts)) warn('texts: an object is expected')
  const texts = { ...FLIGHT_TEXTS[lang] }
  if (invert) texts.keys = [MOUSE_STICK[lang]].concat(texts.keys.slice(1))
  for (const k of FLIGHT_TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 80) || texts[k]
  for (const k of Object.keys(tx)) if (!FLIGHT_TEXT_KEYS.includes(k) && k !== 'intro') warn('texts.' + String(k).slice(0, 20) + ': unknown, use ' + FLIGHT_TEXT_KEYS.join(' '))
  const intro = cleanText(tx.intro, 120)
  const defMusic = setting === 'space' ? 'space' : setting === 'medieval' || setting === 'fantasy' ? 'medieval' : type === 'race' ? 'race' : 'epic'
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), defMusic)
  const TITLES = { jet: { ru: 'Небесный бой', en: 'Sky Duel', pt: 'Duelo nos Céus' }, prop: { ru: 'Винты и крылья', en: 'Wings and Props', pt: 'Asas e Hélices' }, heli: { ru: 'Удар с воздуха', en: 'Rotor Strike', pt: 'Ataque de Rotor' }, ship: { ru: 'Звёздный бой', en: 'Star Duel', pt: 'Duelo Estelar' }, creature: { ru: 'Крылья дракона', en: 'Dragon Wings', pt: 'Asas do Dragão' } }
  const title = cleanText(raw.title, 60, true) || TITLES[kind0][lang]
  for (const k of ['arena', 'vehicle', 'track', 'level', 'hero', 'items', 'rivals', 'weapons']) if (raw[k] !== undefined) warn(k + ': not used by the flight engine')
  const sounds = cleanSoundMap(raw.sounds, FLIGHT_SOUND_KEYS, warn)
  const theme = {
    engine: 'flight', title, subtitle: cleanText(raw.subtitle, 90), intro, lang, style, setting, time, weather,
    goal, craft, crafts, allies, enemies, ground, teams, world, difficulty, lives, camera, invert,
    texts, music, sounds, menu: raw.menu,
    seed: raw.seed === undefined ? hashSeed(title + type) : int(raw.seed, 7, 1, 1e6),
  }
  if (raw.seed !== undefined && !fin(raw.seed)) warn('seed: a number')
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

// Строка цели на языке темы (меню, заставка, итог).
export function goalLine(T) {
  const X = T.texts, g = T.goal
  switch (g.type) {
    case 'dogfight': return g.time && !g.kills ? X.goalSurvive.replace('{n}', g.time) : X.goalDogfight.replace('{n}', g.kills)
    case 'team': return X.goalTeam.split('{n}').join(String(g.size)).replace('{s}', g.score)
    case 'escort': return X.goalEscort
    case 'strike': return X.goalStrike.replace('{n}', g.targets)
    case 'race': return X.goalRace.replace('{n}', g.rings * g.laps)
    case 'carrier': return X.goalCarrier
    default: return X.goalFree
  }
}
// Подпись вида машины (меню выбора, экран).
export function craftLabel(T, kind) {
  return T.texts['craft' + kind[0].toUpperCase() + kind.slice(1)] || kind
}
