/*
 * genre-lane2d-theme.js: тема движка «дорога сверху» (genre-lane2d.js, Дима 03.12.2026: «Угонщик», гонки и «уворачивайся
 * от машин» сверху писались с нуля прямоугольниками). Три режима: гонка на время (mode: 'race'), уворачивайся с рекордом
 * ('dodge') и погоня с полицией ('chase', с угоном машин steal).
 *
 * Тему пишет агент-модель (данные, а не код): режим, цель, этапы, дорога (полосы, встречка), время суток и погода, своя
 * машина, трафик, полиция, подборы, препятствия, тексты, музыка, звуки. normalizeTheme(raw) никогда не бросает: битое и
 * пустое заменяет значениями режима и сеттинга и пишет замечания (warnings). checkTheme(raw) то же для тестов и агента.
 * Подсказки управления и кнопки телефона по возможностям темы (controlsOf). Без Phaser и DOM: тесты гоняют на голом node.
 */
import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'real', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'modern', 'desert', 'cyberpunk', 'retro', 'medieval', 'fantasy', 'space', 'underwater']
export const MOODS = ['race', 'hyper', 'retro', 'adventure', 'epic', 'horror', 'space']
export const MODES = ['race', 'dodge', 'chase']
export const GOALS = { race: ['time', 'distance'], dodge: ['endless', 'distance'], chase: ['escape', 'survive', 'steal'] }
// Машины набора сверху (look2d-props.js L.car, лист golem-sprites@1/cars.webp).
export const CARS = ['sedan', 'hatchback', 'suv', 'coupe', 'minivan', 'pickup', 'taxi', 'van', 'police', 'ambulance', 'firetruck', 'jeep', 'bus', 'truck']
// Длина машины в полосах (ширина полосы 1): автобус и грузовики длиннее.
export const CAR_LEN = { bus: 2.3, truck: 2.1, firetruck: 2.1, van: 1.55, minivan: 1.5, ambulance: 1.6, pickup: 1.5, suv: 1.45, jeep: 1.35 }
export const carLen = (kind) => CAR_LEN[kind] || 1.4
export const PICKUPS = ['nitro', 'fuel', 'repair', 'cash']
// Препятствия на дороге: конусы ремонта, масляные пятна (занос), бетонные блоки.
export const OBSTACLES = ['cones', 'oil', 'blocks']
export const TIMES = ['day', 'dusk', 'night']
export const WEATHERS = ['clear', 'rain', 'snow', 'fog']
// Обочина: лес, поле, город (дома), пустыня, снег, побережье.
export const ROADSIDES = ['forest', 'field', 'city', 'desert', 'snow', 'coast']
export const SOUND_KEYS = ['crash', 'pickup', 'nitro', 'steal', 'siren', 'horn', 'wreck', 'nearMiss', 'checkpoint', 'busted', 'win', 'lose', 'start']

// Тексты по умолчанию; {n} {t} {name} подставляет движок. Без длинного тире.
export const TEXTS = {
  ru: {
    stage: 'Этап {n}', speed: 'км/ч', meters: 'м', time: 'Время', best: 'Рекорд', score: 'Очки', cash: 'Деньги', fuel: 'Бензин', hp: 'Машина', nitro: 'Нитро',
    play: 'Поехали', next: 'Дальше', retry: 'Ещё раз', menu: 'В меню',
    cleared: 'Этап пройден', wrecked: 'Машина разбита', busted: 'Попался!', outTime: 'Время вышло', outFuel: 'Бензин кончился', win: 'Победа!', lose: 'Не вышло',
    newRecord: 'Новый рекорд!', record: 'Рекорд: {n} м', checkpoint: 'Отметка! +{n} с', nitroOn: 'Нитро!', fuelUp: 'Бензин!', repairUp: 'Ремонт!', nearMiss: 'Впритирку!',
    steal: 'Угнал: {name}', stealHint: 'Угнать', lostThem: 'Оторвался!', heat: 'Розыск {n}', roadblock: 'Впереди заслон!', police: 'Полиция на хвосте!', go: 'Поехали!', safe: 'Ты в укрытии!',
    intro_race: 'Гони вперёд, обгоняй трафик и успей до финиша', intro_dodge: 'Уворачивайся от машин и уезжай как можно дальше', intro_chase: 'Уходи от полиции, меняй машины на ходу',
    g_time: 'Проедь {n} м за {t} с', g_distance: 'Проедь {n} м', g_endless: 'Уедь как можно дальше', g_escape: 'Доберись до укрытия: {n} м', g_survive: 'Продержись {t} с', g_steal: 'Угони машин: {n}',
  },
  en: {
    stage: 'Stage {n}', speed: 'km/h', meters: 'm', time: 'Time', best: 'Best', score: 'Score', cash: 'Cash', fuel: 'Fuel', hp: 'Car', nitro: 'Nitro',
    play: 'Drive', next: 'Next', retry: 'Try again', menu: 'Menu',
    cleared: 'Stage complete', wrecked: 'Car wrecked', busted: 'Busted!', outTime: 'Time is up', outFuel: 'Out of fuel', win: 'Victory!', lose: 'Not this time',
    newRecord: 'New record!', record: 'Best: {n} m', checkpoint: 'Checkpoint! +{n} s', nitroOn: 'Nitro!', fuelUp: 'Fuel!', repairUp: 'Repaired!', nearMiss: 'Close call!',
    steal: 'Stole: {name}', stealHint: 'Steal', lostThem: 'Lost them!', heat: 'Wanted {n}', roadblock: 'Roadblock ahead!', police: 'Cops on your tail!', go: 'Go!', safe: 'You made it to the hideout!',
    intro_race: 'Floor it, overtake the traffic and beat the clock', intro_dodge: 'Dodge the cars and drive as far as you can', intro_chase: 'Lose the cops and swap cars on the run',
    g_time: 'Drive {n} m in {t} s', g_distance: 'Drive {n} m', g_endless: 'Drive as far as you can', g_escape: 'Reach the hideout: {n} m', g_survive: 'Hold out for {t} s', g_steal: 'Steal cars: {n}',
  },
  pt: {
    stage: 'Etapa {n}', speed: 'km/h', meters: 'm', time: 'Tempo', best: 'Recorde', score: 'Pontos', cash: 'Dinheiro', fuel: 'Combustível', hp: 'Carro', nitro: 'Nitro',
    play: 'Acelerar', next: 'Próxima', retry: 'De novo', menu: 'Menu',
    cleared: 'Etapa concluída', wrecked: 'Carro destruído', busted: 'Pego!', outTime: 'O tempo acabou', outFuel: 'Acabou a gasolina', win: 'Vitória!', lose: 'Não foi dessa vez',
    newRecord: 'Novo recorde!', record: 'Recorde: {n} m', checkpoint: 'Ponto! +{n} s', nitroOn: 'Nitro!', fuelUp: 'Gasolina!', repairUp: 'Consertado!', nearMiss: 'Por um triz!',
    steal: 'Roubou: {name}', stealHint: 'Roubar', lostThem: 'Despistou!', heat: 'Procurado {n}', roadblock: 'Bloqueio à frente!', police: 'Polícia na cola!', go: 'Vai!', safe: 'Chegou ao esconderijo!',
    intro_race: 'Acelere, ultrapasse o trânsito e vença o relógio', intro_dodge: 'Desvie dos carros e vá o mais longe possível', intro_chase: 'Fuja da polícia e troque de carro em movimento',
    g_time: 'Percorra {n} m em {t} s', g_distance: 'Percorra {n} m', g_endless: 'Vá o mais longe possível', g_escape: 'Chegue ao esconderijo: {n} m', g_survive: 'Aguente {t} s', g_steal: 'Roube carros: {n}',
  },
}
// Подсказки управления кусками (controlsOf собирает по возможностям темы).
export const CONTROLS = {
  ru: {
    steer: '← → или A D: руль, ↑ ↓: газ и тормоз', mouse: 'Мышь: зажми и веди, куда ехать', nitro: 'Shift или пробел: нитро', steal: 'E: угнать машину рядом (сбавь скорость)',
    dodge: 'Обгоняй, не врезайся, встречка даёт больше очков', cops: 'Полиция таранит: не сбавляй, не попадись', stick: 'Джойстик слева: руль, газ и тормоз',
    one: 'Кнопка справа: ', many: 'Кнопки справа: ', and: ' и ', b: { nitro: 'нитро', steal: 'угнать' },
  },
  en: {
    steer: '← → or A D: steer, ↑ ↓: gas and brake', mouse: 'Mouse: hold and lead the car', nitro: 'Shift or Space: nitro', steal: 'E: steal the car next to you (slow down)',
    dodge: 'Overtake, do not crash, the oncoming lane scores more', cops: 'Cops ram you: keep speed, do not get caught', stick: 'Left stick: steer, gas and brake',
    one: 'Right button: ', many: 'Right buttons: ', and: ' and ', b: { nitro: 'nitro', steal: 'steal' },
  },
  pt: {
    steer: '← → ou A D: direção, ↑ ↓: acelerar e frear', mouse: 'Mouse: segure e guie o carro', nitro: 'Shift ou espaço: nitro', steal: 'E: roubar o carro ao lado (reduza)',
    dodge: 'Ultrapasse sem bater, a contramão dá mais pontos', cops: 'A polícia bate: mantenha a velocidade, não seja pego', stick: 'Controle à esquerda: direção, acelerar e frear',
    one: 'Botão à direita: ', many: 'Botões à direita: ', and: ' e ', b: { nitro: 'nitro', steal: 'roubar' },
  },
}

// Кнопки телефона и подсказки управления: { buttons (Golem.touch), keys, touch }. Каждая кнопка есть в подсказке.
export function controlsOf(T) {
  const C = CONTROLS[T.lang] || CONTROLS.en
  const acts = [].concat(T.pickups.includes('nitro') ? ['nitro'] : [], T.steal ? ['steal'] : [])
  const list = (a) => (a.length === 2 ? a[0] + C.and + a[1] : a.join(', '))
  const btn = acts.length ? (acts.length > 1 ? C.many : C.one) + list(acts.map((a) => C.b[a])) : ''
  const last = T.police.on ? C.cops : C.dodge
  return {
    buttons: [].concat(T.pickups.includes('nitro') ? [{ action: 'nitro', icon: 'dash', size: 88 }] : [], T.steal ? [{ action: 'steal', icon: 'swap', size: 76 }] : []),
    keys: [C.steer + ', ' + C.mouse.charAt(0).toLowerCase() + C.mouse.slice(1)].concat(acts.length ? [[T.pickups.includes('nitro') ? C.nitro : '', T.steal ? C.steal : ''].filter(Boolean).join(', ')] : [], [last]),
    touch: [C.stick].concat(btn ? [btn] : [], [last]),
  }
}

const NAMES = {
  car: { ru: 'Моя машина', en: 'My car', pt: 'Meu carro' },
  police: { ru: 'Полиция', en: 'Police', pt: 'Polícia' },
  kind: {
    sedan: ['седан', 'sedan', 'sedã'], hatchback: ['хэтчбек', 'hatchback', 'hatch'], suv: ['внедорожник', 'SUV', 'SUV'], coupe: ['купе', 'coupe', 'cupê'],
    minivan: ['минивэн', 'minivan', 'minivan'], pickup: ['пикап', 'pickup', 'picape'], taxi: ['такси', 'taxi', 'táxi'], van: ['фургон', 'van', 'van'],
    police: ['полицейская', 'police car', 'viatura'], ambulance: ['скорая', 'ambulance', 'ambulância'], firetruck: ['пожарная', 'fire truck', 'caminhão de bombeiros'],
    jeep: ['джип', 'jeep', 'jipe'], bus: ['автобус', 'bus', 'ônibus'], truck: ['грузовик', 'truck', 'caminhão'],
  },
}
const LI = { ru: 0, en: 1, pt: 2 }
// Имя вида машины на языке игры («Угнал: такси»).
export const carName = (kind, lang) => (NAMES.kind[kind] || NAMES.kind.sedan)[LI[lang] || 0]
// Набор сеттинга: обочина, трафик, музыка, своя машина.
const KIT = {
  nature: { side: 'forest', traffic: ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'truck'], music: 'race', car: 'coupe' },
  modern: { side: 'city', traffic: ['sedan', 'taxi', 'hatchback', 'suv', 'minivan', 'van', 'bus', 'truck'], music: 'race', car: 'coupe' },
  desert: { side: 'desert', traffic: ['pickup', 'jeep', 'suv', 'truck', 'van'], music: 'adventure', car: 'jeep' },
  cyberpunk: { side: 'city', traffic: ['coupe', 'sedan', 'taxi', 'van', 'truck'], music: 'race', car: 'coupe' },
  retro: { side: 'coast', traffic: ['coupe', 'sedan', 'hatchback', 'van', 'bus'], music: 'retro', car: 'coupe' },
  medieval: { side: 'field', traffic: ['pickup', 'van', 'truck', 'jeep'], music: 'adventure', car: 'jeep' },
  fantasy: { side: 'forest', traffic: ['hatchback', 'van', 'minivan', 'pickup'], music: 'adventure', car: 'coupe' },
  space: { side: 'desert', traffic: ['van', 'truck', 'suv', 'coupe'], music: 'space', car: 'coupe' },
  underwater: { side: 'coast', traffic: ['van', 'minivan', 'sedan', 'bus'], music: 'adventure', car: 'sedan' },
}
const DEF_GOAL = { race: 'time', dodge: 'endless', chase: 'escape' }
const DEF_STAGES = { race: 3, dodge: 1, chase: 3 }
const DEF_PICKUPS = { race: ['nitro', 'cash'], dodge: ['nitro', 'repair', 'cash'], chase: ['nitro', 'repair', 'fuel', 'cash'] }
const DEF_OBST = { race: ['cones'], dodge: ['cones', 'oil'], chase: ['blocks'] }
const TITLE = { race: { ru: 'Гонка по шоссе', en: 'Highway Rush', pt: 'Corrida na Estrada' }, dodge: { ru: 'Не врежься!', en: 'Traffic Dodge', pt: 'Desvia!' }, chase: { ru: 'Угонщик', en: 'Getaway Driver', pt: 'Fuga Total' } }

const DASH = /\s*[—–]\s*/g
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : undefined)
// Видимый текст: без длинного тире, без разметки, не длиннее max.
export function cleanText(v, max = 120, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
function keyList(raw, list, def, warn, where) {
  if (raw === undefined) return def.slice()
  if (!Array.isArray(raw)) { warn(where + ': a list is expected'); return def.slice() }
  const out = []
  for (const k of raw) { if (list.includes(k)) { if (!out.includes(k)) out.push(k) } else warn(where + ': unknown "' + String(k).slice(0, 20) + '"') }
  return out
}
// Объект поля или пусто; не объект: замечание.
function obj(raw, k, warn) {
  if (raw[k] !== undefined && !isObj(raw[k])) warn(k + ': an object is expected')
  return isObj(raw[k]) ? raw[k] : {}
}

function cleanGoal(raw, mode, warn) {
  const g = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn('goal: an object { type } is expected')
  const type = pick(g.type, GOALS[mode]) || (g.type !== undefined && warn('goal.type: ' + GOALS[mode].join(' ') + ' for mode ' + mode), DEF_GOAL[mode])
  const out = { type }
  if (type === 'time' || type === 'distance' || type === 'escape') out.distance = int(g.distance, type === 'escape' ? 2200 : 2500, 600, 20000)
  if (type === 'time') out.time = int(g.time, Math.round(out.distance / 32), 20, 600)
  if (type === 'survive') out.time = int(g.time, 60, 20, 600)
  if (type === 'steal') out.count = int(g.count, 3, 1, 12)
  return out
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const mode = pick(raw.mode, MODES) || (raw.mode !== undefined && warn('mode: race dodge chase'), 'race')
  const lang = pick(raw.lang, LANGS) || (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = pick(raw.style, STYLES) || (raw.style !== undefined && warn('style: ' + STYLES.join(' ')), 'toon')
  const setting = pick(raw.setting, SETTINGS) || (raw.setting !== undefined && warn('setting: ' + SETTINGS.join(' ')), style === 'neon' ? 'cyberpunk' : 'modern')
  const kit = KIT[setting]
  const goal = cleanGoal(raw.goal, mode, warn)
  const stages = goal.type === 'endless' ? 1 : int(raw.stages, DEF_STAGES[mode], 1, 6)
  if (raw.stages !== undefined && (typeof raw.stages !== 'number' || raw.stages < 1 || raw.stages > 6)) warn('stages: 1 to 6')

  const rr = obj(raw, 'road', warn)
  const lanes = int(rr.lanes, mode === 'dodge' ? 4 : mode === 'chase' ? 4 : 4, 2, 6)
  if (rr.lanes !== undefined && (typeof rr.lanes !== 'number' || rr.lanes < 2 || rr.lanes > 6)) warn('road.lanes: 2 to 6')
  const oncoming = int(rr.oncoming, mode === 'dodge' ? 1 : 0, 0, lanes - 1)
  if (rr.oncoming !== undefined && (typeof rr.oncoming !== 'number' || rr.oncoming < 0 || rr.oncoming > lanes - 1)) warn('road.oncoming: 0 to lanes - 1')
  const road = {
    lanes, oncoming,
    side: pick(rr.side, ROADSIDES) || (rr.side !== undefined && warn('road.side: ' + ROADSIDES.join(' ')), kit.side),
    color: color(rr.color) || (rr.color !== undefined && warn('road.color: #hex expected'), null),
  }
  const time = pick(raw.time, TIMES) || (raw.time !== undefined && warn('time: day dusk night'), style === 'neon' || setting === 'cyberpunk' ? 'night' : 'day')
  const weather = pick(raw.weather, WEATHERS) || (raw.weather !== undefined && warn('weather: clear rain snow fog'), 'clear')

  const cr = obj(raw, 'car', warn)
  const car = {
    kind: pick(cr.kind, CARS) || (cr.kind !== undefined && warn('car.kind: ' + CARS.join(' ')), mode === 'chase' ? 'sedan' : kit.car),
    color: color(cr.color) || (cr.color !== undefined && warn('car.color: #hex expected'), mode === 'chase' ? null : '#e8412f'),
    name: cleanText(cr.name, 24),
    hp: int(cr.hp, 100, 30, 300), speed: num(cr.speed, 1, 0.6, 1.6), grip: num(cr.grip, 1, 0.5, 1.6),
  }
  if (!car.name) car.name = NAMES.kind[car.kind][LI[lang]]
  car.name = car.name.charAt(0).toUpperCase() + car.name.slice(1)

  const tr = obj(raw, 'traffic', warn)
  const traffic = {
    kinds: keyList(tr.kinds, CARS.filter((k) => k !== 'police'), kit.traffic, warn, 'traffic.kinds'),
    colors: Array.isArray(tr.colors) ? tr.colors.map(color).filter(Boolean).slice(0, 8) : (tr.colors !== undefined && warn('traffic.colors: a list of #hex'), []),
    density: pick(tr.density, ['low', 'normal', 'high']) || (tr.density !== undefined && warn('traffic.density: low normal high'), 'normal'),
    speed: num(tr.speed, 1, 0.5, 1.5),
  }
  if (!traffic.kinds.length) traffic.kinds = kit.traffic.slice()

  const pr = raw.police === false ? { on: false } : obj(raw, 'police', warn)
  const police = {
    on: pr.on === false ? false : pr.on === true || mode === 'chase' || isObj(raw.police) && pr.on !== false,
    kind: pick(pr.kind, CARS) || (pr.kind !== undefined && warn('police.kind: ' + CARS.join(' ')), 'police'),
    color: color(pr.color) || (pr.color !== undefined && warn('police.color: #hex expected'), null),
    name: cleanText(pr.name, 24) || NAMES.police[lang],
    heat: int(pr.heat, 1, 1, 5), roadblocks: pr.roadblocks === undefined ? mode === 'chase' : !!pr.roadblocks,
  }
  // Угон: в погоне по умолчанию, в других режимах по теме (steal: true).
  const steal = raw.steal === undefined ? mode === 'chase' : !!raw.steal
  if (raw.steal !== undefined && typeof raw.steal !== 'boolean') warn('steal: true or false')
  const pickups = keyList(raw.pickups, PICKUPS, DEF_PICKUPS[mode], warn, 'pickups')
  // Цель «угони N»: без угона не пройти.
  const stealOn = steal || goal.type === 'steal'
  const obstacles = keyList(raw.obstacles, OBSTACLES, DEF_OBST[mode], warn, 'obstacles')
  const difficulty = pick(raw.difficulty, ['easy', 'normal', 'hard']) || (raw.difficulty !== undefined && warn('difficulty: easy normal hard'), 'normal')

  const texts = { ...TEXTS[lang], intro: TEXTS[lang]['intro_' + mode] }
  const tx = obj(raw, 'texts', warn)
  const OWN = ['intro', 'win', 'lose', 'cleared', 'wrecked', 'busted', 'go', 'police', 'lostThem', 'safe', 'roadblock', 'nearMiss']
  for (const k of OWN) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 120) || texts[k]
  for (const k of Object.keys(tx)) if (!OWN.includes(k)) warn('texts.' + k.slice(0, 20) + ': unknown')
  const music = pick(raw.music, MOODS) || (/^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music))
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (raw.sounds !== undefined && !isObj(raw.sounds)) warn('sounds: an object is expected')
  const known = ['mode', 'title', 'subtitle', 'lang', 'style', 'setting', 'music', 'goal', 'stages', 'road', 'time', 'weather', 'car', 'traffic', 'police', 'steal', 'pickups', 'obstacles', 'difficulty', 'texts', 'sounds', 'seed', 'menu', 'light', 'post', 'noise', 'sprites', 'trees2d']
  for (const k of Object.keys(raw)) if (!known.includes(k)) warn(k.slice(0, 20) + ': unknown field')
  const theme = {
    mode, title: cleanText(raw.title, 60, true) || TITLE[mode][lang], subtitle: cleanText(raw.subtitle, 90), lang, style, setting, music, sounds,
    goal, stages, road, time, weather, car, traffic, police, steal: stealOn, pickups, obstacles, difficulty, texts, seed: int(raw.seed, 7, 1, 1e6),
  }
  const ctl = controlsOf(theme)
  texts.keys = ctl.keys
  texts.touch = ctl.touch
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

// Подстановка {n} {t} {name} в текст.
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))
// Метров в одной полосе пути (машина 1.4 полосы, около 4.5 м).
export const M_PER_UNIT = 3.2
// Цель этапа i: расстояние и время растут от этапа к этапу.
export function stageGoal(T, i) {
  const g = T.goal, k = 1 + i * 0.25
  return {
    type: g.type,
    distance: g.distance ? Math.round((g.distance * k) / 50) * 50 : 0,
    time: g.time ? Math.round(g.time * (g.type === 'time' ? k * 0.97 : k)) : 0,
    count: g.count ? g.count + i : 0,
  }
}
// Строка цели этапа на языке игры.
export function goalLine(T, i) {
  const s = stageGoal(T, i || 0), X = T.texts
  return fill(X['g_' + s.type], { n: s.type === 'steal' ? s.count : s.distance, t: s.time })
}
