/*
 * genre-behind-theme.js: тема движка «камера за спиной» (genre-behind.js): гонка (mode: 'race') и
 * 3D-платформер (mode: 'platform').
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, время суток и погода, цель,
 * у гонки транспорт, трасса и соперники, у платформера герой, уровень, враги и предметы, тексты, музыка,
 * звуки; у гонки ещё weapons (боевая гонка, genre-behind-war-theme.js). normalizeTheme(raw) никогда не бросает:
 * битое и пустое заменяет значениями по умолчанию эпохи
 * сеттинга и пишет замечания (warnings). checkTheme(raw) то же для тестов и проверки агента.
 * Без three и DOM: тесты гоняют на голом node (tests/golemGenreBehind.test.mjs).
 */
import { cleanModel } from './genre-topdown-hooks.js'
import { cleanBeast } from './genre-bestiary.js'
import { cleanSounds as cleanSoundMap } from './genre-sounds.js'
import { cleanCamera } from './genre-camera.js'
import { cleanWeapons, warTexts, WAR_SOUND_KEYS, WAR_TEXT_KEYS } from './genre-behind-war-theme.js'
// Бой на технике (mode: 'battle', genre-behind-battle-theme.js): отдельный режим, в MODES не входит (гонка и платформер прежние).
import { cleanBattle, battleTexts, battleGoalLine, battleModeOf, BATTLE_SOUND_KEYS, BATTLE_TEXT_KEYS } from './genre-behind-battle-theme.js'

export const MODES = ['race', 'platform']
// Камера (genre-camera.js): behind за спиной (как раньше), iso изометрия, top сверху; у обоих режимов.
export const CAMERAS = ['behind', 'iso', 'top']
export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'lowpoly', 'voxel', 'minimal', '8bit', '16bit', '32bit', 'anime', 'clay', 'neon']
// Реализм (look3d-real.js через look3d-real-stage.js): поверхности, свет по времени суток, фонари, вспышки.
export const STYLES_REAL = [...STYLES, 'real']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
// Время суток и погода: свет, небо, туман и частицы в воздухе (genre-behind-sky.js).
export const TIMES = ['day', 'dawn', 'dusk', 'night']
export const WEATHERS = ['clear', 'rain', 'snow', 'fog', 'dust', 'storm', 'leaves']
// Гонка: цель (обогнать за N кругов, на время по отметкам, уйти от погони), транспорт, форма трассы, покрытие.
export const RACE_GOALS = ['race', 'time', 'escape']
export const VEHICLES = ['car', 'kart', 'truck', 'bike', 'wagon', 'boat', 'hover']
// Кузов легковой (look3d-ride.js CAR_BODIES), Дима 28.11.2026: тема выбирает сама; без поля игрок спорткар, соперники по кругу.
export const BODIES = ['sport', 'muscle', 'coupe', 'pickup']
export const SHAPES = ['oval', 'circuit', 'snake', 'triangle', 'wild']
export const SURFACES = ['asphalt', 'dirt', 'sand', 'snow', 'stone', 'neon', 'metal', 'ice', 'water']
export const PICKUPS = ['boost', 'coin', 'repair']
export const LEVELS = ['easy', 'normal', 'hard']
// Платформер: цель (собрать N, до выхода или вершины, на время), форма уровня, что внизу, вид платформ, враги.
export const PLAT_GOALS = ['collect', 'exit', 'time']
export const LAYOUTS = ['line', 'zigzag', 'spiral', 'islands']
export const FLOORS = ['lava', 'water', 'abyss', 'poison', 'clouds']
export const BLOCKS = ['grass', 'stone', 'wood', 'metal', 'cloud', 'crystal', 'ice', 'sand']
export const FOES = ['walker', 'hopper', 'flyer', 'spiky']
export const ITEMS = ['gem', 'coin', 'star', 'heart', 'crystal', 'shell']
export const SOUND_KEYS = ['go', 'boost', 'drift', 'crash', 'pickup', 'lap', 'checkpoint', 'jump', 'land', 'stomp', 'hurt', 'fall', 'win', 'lose']
// Эпоха сеттинга: транспорт, покрытие, враги и платформы по умолчанию.
export const ERA = { medieval: 'old', fantasy: 'old', nature: 'now', modern: 'now', desert: 'now', underwater: 'now', cyberpunk: 'future', retro: 'future', space: 'future' }

// Другие слова агента для тех же значений.
const ALIAS = {
  mode: { racing: 'race', racer: 'race', driving: 'race', drive: 'race', platformer: 'platform', platforms: 'platform', jump: 'platform', obby: 'platform', parkour: 'platform' },
  body: { sports: 'sport', sportscar: 'sport', supercar: 'sport', racer: 'sport', musclecar: 'muscle', classic: 'muscle', retro: 'muscle', sedan: 'coupe', hatchback: 'coupe', city: 'coupe', truck: 'pickup', ute: 'pickup' },
  vehicle: { motorcycle: 'bike', moto: 'bike', motorbike: 'bike', scooter: 'bike', buggy: 'car', jeep: 'truck', van: 'truck', cart: 'wagon', carriage: 'wagon', chariot: 'wagon', horse: 'wagon', ship: 'boat', yacht: 'boat', speedboat: 'boat', hovercraft: 'hover', spaceship: 'hover', ship3: 'hover', glider: 'hover' },
  shape: { ring: 'oval', loop: 'oval', stadium: 'oval', road: 'circuit', rally: 'snake', winding: 'snake', twisty: 'snake', tri: 'triangle', random: 'wild', crazy: 'wild' },
  goal: { laps: 'race', place: 'race', overtake: 'race', clock: 'time', checkpoints: 'time', timer: 'time', chase: 'escape', police: 'escape', flee: 'escape', gather: 'collect', items: 'collect', coins: 'collect', top: 'exit', summit: 'exit', door: 'exit', finish: 'exit', speedrun: 'time' },
  layout: { path: 'line', straight: 'line', zig: 'zigzag', tower: 'spiral', climb: 'spiral', island: 'islands', sky: 'islands' },
  floor: { magma: 'lava', fire: 'lava', sea: 'water', ocean: 'water', void: 'abyss', pit: 'abyss', chasm: 'abyss', acid: 'poison', slime: 'poison', sky: 'clouds', cloud: 'clouds' },
}
const alias = (kind, v) => (typeof v === 'string' ? ALIAS[kind][v.trim().toLowerCase()] || v.trim().toLowerCase() : v)

// Тексты по умолчанию; {n} {m} {place} {name} подставляет движок.
export const TEXTS = {
  ru: {
    win: 'Победа!', lose: 'Не вышло', go: 'Вперёд!', score: 'Очки', time: 'Время',
    lap: 'Круг', finalLap: 'Последний круг!', place: 'Место', speed: 'км/ч', nitro: 'Нитро', best: 'Лучший круг',
    goalRace: 'Приди {place}: кругов {m}', goalTime: 'Успей к финишу: отметки дают время, кругов {m}', goalEscape: 'Уйди от погони: кругов {m}',
    places: ['первым', 'в первой двойке', 'в первой тройке'], placeN: '{n}-е место', finish: 'Финиш', timeUp: 'Время вышло', bonus: '+{n} с',
    checkpoint: 'Отметка', boost: 'Ускорение!', drift: 'Занос!', wrong: 'Не туда!', caught: 'Поймали!', escaped: 'Ушёл от погони!', hit: 'Задели!',
    chase: 'Погоня близко!', crash: 'Удар!', repair: 'Починка',
    goalCollect: 'Собери {n}: {name}', goalExit: 'Доберись до выхода', goalTop: 'Поднимись на вершину', goalClock: 'Доберись до выхода за {n} с',
    items: 'кристаллы', exit: 'Выход', top: 'Вершина', save: 'Контрольная точка', fell: 'Упал!', hurt: 'Ой!', allItems: 'Всё собрано!', lives: 'Жизни',
    keysRace: ['Стрелки или WASD: газ, тормоз, руль', 'Пробел: занос, Shift: ускорение'],
    touchRace: ['◀ ▶ слева: руль, газ сам', 'Справа: ускорение, занос, тормоз'],
    keysPlat: ['Стрелки или WASD: бег', 'Пробел: прыжок, ещё раз в воздухе: двойной', 'Q и E: повернуть камеру'],
    touchPlat: ['Джойстик: бег', 'Кнопка: прыжок, ещё раз в воздухе: двойной'],
    netWait: 'Ждём старт', netResults: 'Итоги заезда', netRacing: 'едет', netOut: 'сошёл',
  },
  en: {
    win: 'Victory!', lose: 'Not this time', go: 'GO!', score: 'Score', time: 'Time',
    lap: 'Lap', finalLap: 'Final lap!', place: 'Place', speed: 'km/h', nitro: 'Nitro', best: 'Best lap',
    goalRace: 'Finish {place}: {m} laps', goalTime: 'Beat the clock: checkpoints add time, {m} laps', goalEscape: 'Escape the chase: {m} laps',
    places: ['first', 'in the top two', 'in the top three'], placeN: 'Place {n}', finish: 'Finish', timeUp: 'Time is up', bonus: '+{n} s',
    checkpoint: 'Checkpoint', boost: 'Boost!', drift: 'Drift!', wrong: 'Wrong way!', caught: 'Caught!', escaped: 'You got away!', hit: 'Hit!',
    chase: 'They are close!', crash: 'Crash!', repair: 'Repair',
    goalCollect: 'Collect {n} {name}', goalExit: 'Reach the exit', goalTop: 'Climb to the top', goalClock: 'Reach the exit in {n} s',
    items: 'gems', exit: 'Exit', top: 'Summit', save: 'Checkpoint', fell: 'You fell!', hurt: 'Ouch!', allItems: 'All collected!', lives: 'Lives',
    keysRace: ['Arrows or WASD: gas, brake, steer', 'Space: drift, Shift: boost'],
    touchRace: ['◀ ▶ on the left: steer, gas is automatic', 'Right: boost, drift, brake'],
    keysPlat: ['Arrows or WASD: run', 'Space: jump, again in the air: double jump', 'Q and E: turn the camera'],
    touchPlat: ['Joystick: run', 'Button: jump, again in the air: double jump'],
    netWait: 'Waiting for the start', netResults: 'Race results', netRacing: 'racing', netOut: 'out',
  },
  pt: {
    win: 'Vitória!', lose: 'Não deu', go: 'JÁ!', score: 'Pontos', time: 'Tempo',
    lap: 'Volta', finalLap: 'Última volta!', place: 'Posição', speed: 'km/h', nitro: 'Nitro', best: 'Melhor volta',
    goalRace: 'Chegue {place}: {m} voltas', goalTime: 'Corra contra o relógio: marcos dão tempo, {m} voltas', goalEscape: 'Fuja da perseguição: {m} voltas',
    places: ['em primeiro', 'entre os dois primeiros', 'entre os três primeiros'], placeN: '{n}º lugar', finish: 'Chegada', timeUp: 'Acabou o tempo', bonus: '+{n} s',
    checkpoint: 'Marco', boost: 'Turbo!', drift: 'Derrapagem!', wrong: 'Contramão!', caught: 'Pegaram você!', escaped: 'Você escapou!', hit: 'Batida!',
    chase: 'Estão perto!', crash: 'Pancada!', repair: 'Conserto',
    goalCollect: 'Colete {n}: {name}', goalExit: 'Chegue à saída', goalTop: 'Suba até o topo', goalClock: 'Chegue à saída em {n} s',
    items: 'cristais', exit: 'Saída', top: 'Topo', save: 'Ponto de controle', fell: 'Caiu!', hurt: 'Ai!', allItems: 'Tudo coletado!', lives: 'Vidas',
    keysRace: ['Setas ou WASD: acelerar, frear, virar', 'Espaço: derrapar, Shift: turbo'],
    touchRace: ['◀ ▶ à esquerda: direção, acelera sozinho', 'Direita: turbo, derrapar, frear'],
    keysPlat: ['Setas ou WASD: correr', 'Espaço: pular, de novo no ar: pulo duplo', 'Q e E: girar a câmera'],
    touchPlat: ['Joystick: correr', 'Botão: pular, de novo no ar: pulo duplo'],
    netWait: 'Aguardando a largada', netResults: 'Resultado da corrida', netRacing: 'correndo', netOut: 'fora',
  },
}
// Что тема может переписать своими словами.
const TEXT_KEYS = ['win', 'lose', 'go', 'finish', 'finalLap', 'checkpoint', 'caught', 'escaped', 'timeUp', 'chase', 'items', 'exit', 'top', 'save', 'fell', 'allItems']
// Соперники по умолчанию: имена и цвета.
const RIVAL_NAMES = {
  ru: ['Вихрь', 'Молния', 'Барон', 'Ракета', 'Комета'],
  en: ['Blaze', 'Viper', 'Baron', 'Rocket', 'Comet'],
  pt: ['Raio', 'Víbora', 'Barão', 'Foguete', 'Cometa'],
}
const RIVAL_COLORS = ['#3a8dff', '#ffc93c', '#2ec4b6', '#9b6bff', '#f27a3a']
const CHASER = { ru: 'Погоня', en: 'Pursuers', pt: 'Perseguidores' }
// Транспорт и покрытие по сеттингу; враги и платформы по эпохе.
const VEHICLE_OF = { medieval: 'wagon', fantasy: 'wagon', nature: 'kart', modern: 'car', desert: 'truck', underwater: 'boat', cyberpunk: 'hover', retro: 'car', space: 'hover' }
const SURFACE_OF = { medieval: 'stone', fantasy: 'stone', nature: 'dirt', modern: 'asphalt', desert: 'sand', underwater: 'water', cyberpunk: 'neon', retro: 'neon', space: 'metal' }
const BLOCK_OF = { medieval: 'stone', fantasy: 'crystal', nature: 'grass', modern: 'metal', desert: 'sand', underwater: 'stone', cyberpunk: 'metal', retro: 'metal', space: 'metal' }
const FLOOR_OF = { medieval: 'lava', fantasy: 'clouds', nature: 'water', modern: 'abyss', desert: 'lava', underwater: 'abyss', cyberpunk: 'abyss', retro: 'abyss', space: 'abyss' }
// Враги по умолчанию (вид L.character) по виду и эпохе; список врагов эпохи: первым тот, на кого прыгают.
const FOE_LOOKS = {
  walker: { old: { shape: 'blob', color: '#6fbf3a' }, now: { kind: 'creature', color: '#c4683f', ears: 'round' }, future: { kind: 'robot', color: '#c43b5a' } },
  hopper: { old: { shape: 'blob', color: '#e85a7a' }, now: { shape: 'blob', color: '#e85a7a' }, future: { kind: 'robot', color: '#e8a03a', build: 'small' } },
  flyer: { old: { kind: 'creature', color: '#7a5ab8', ears: 'pointy' }, now: { kind: 'creature', color: '#5a8ab8', ears: 'long' }, future: { kind: 'robot', color: '#3a8dff', build: 'small' } },
  spiky: { old: { kind: 'creature', color: '#8a3a5a', ears: 'pointy', horns: true }, now: { kind: 'creature', color: '#6a4a8a', ears: 'pointy', horns: true }, future: { kind: 'robot', color: '#ff2e93', horns: true } },
}
const FOE_DEFAULT = { old: ['walker', 'spiky'], now: ['walker', 'hopper'], future: ['walker', 'flyer'] }
const FOE_NAMES = { walker: { ru: 'Бродяга', en: 'Walker', pt: 'Andarilho' }, hopper: { ru: 'Прыгун', en: 'Hopper', pt: 'Saltador' }, flyer: { ru: 'Летун', en: 'Flyer', pt: 'Voador' }, spiky: { ru: 'Колючка', en: 'Spiky', pt: 'Espinhoso' } }
const HERO_OF = { old: { color: '#2f6fd8', hairStyle: 'short', cape: true }, now: { color: '#e8443a', hairStyle: 'spiky' }, future: { color: '#2ec4b6', helmet: true } }
const SIZE = { small: 0.75, medium: 1, large: 1.3 }

const DASH = /\s*[—–]\s*/g
const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
// Видимый текст: без длинного тире, без разметки, не длиннее max.
export function cleanText(v, max = 120, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
const iconOf = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= 4 && !/[<>]/.test(v) ? v.trim() : '')
// Зерно из названия: разные игры без своего seed получают разные трассы и уровни.
export function hashSeed(s) {
  let h = 2166136261
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0 }
  return 1 + (h % 999983)
}
// Выбор из списка с подсказкой: известное значение, синоним или значение по умолчанию с замечанием.
function pick(raw, list, def, warn, where, kind) {
  if (raw === undefined) return def
  const v = kind ? alias(kind, raw) : raw
  if (list.includes(v)) return v
  warn(where + ': ' + list.join(' '))
  return def
}

// Вид персонажа L.character: только простые ключи и цвета.
export function pickLook(l) {
  const o = {}
  if (!isObj(l)) return o
  for (const k of ['kind', 'build', 'hairStyle', 'helmet', 'weapon', 'ears', 'shape', 'tail']) if (typeof l[k] === 'string' && /^[a-z]{2,10}$/.test(l[k])) o[k] = l[k]
  for (const k of ['color', 'skin', 'hair', 'pants', 'boot']) if (color(l[k])) o[k] = color(l[k])
  for (const k of ['angry', 'horns', 'cape', 'beard', 'crown', 'shield']) if (l[k] !== undefined) o[k] = color(l[k]) || !!l[k]
  if (l.helmet === true) o.helmet = true
  // Модель бестиария: model — имя из библиотеки, color2 и size (genre-bestiary.js).
  return Object.assign(o, cleanBeast(l))
}

// Звук события: путь или список вариантов (genre-sounds.js). more: события боевой гонки (weapons).
function cleanSounds(raw, warn, more) {
  if (raw === undefined) return {}
  if (!isObj(raw)) { warn('sounds: an object is expected'); return {} }
  return cleanSoundMap(raw, more ? SOUND_KEYS.concat(more) : SOUND_KEYS, warn)
}

// ---------- гонка ----------
function cleanRace(raw, ctx, warn) {
  const { lang, setting, era } = ctx
  const g = isObj(raw.goal) ? raw.goal : {}
  if (raw.goal !== undefined && !isObj(raw.goal)) warn('goal: an object is expected')
  const type = pick(g.type, RACE_GOALS, 'race', warn, 'goal.type', 'goal')
  const goal = { type, laps: int(g.laps, type === 'race' ? 3 : 2, 1, 6) }
  if (type === 'race') goal.place = int(g.place, 1, 1, 3)
  if (type === 'time') { goal.time = int(g.time, 0, 10, 300); goal.bonus = int(g.bonus, 0, 1, 60) }
  if (type === 'escape') { goal.chasers = int(g.chasers, 2, 1, 4); goal.hits = int(g.hits, 3, 1, 9) }

  const v = isObj(raw.vehicle) ? raw.vehicle : {}
  if (raw.vehicle !== undefined && !isObj(raw.vehicle)) warn('vehicle: an object is expected')
  const kind = pick(v.kind, VEHICLES, VEHICLE_OF[setting] || 'car', warn, 'vehicle.kind', 'vehicle')
  // Свой вид из деталей L.model: машина целиком (model, нос в -z) или водитель на машине набора (driver.model).
  const model = cleanModel(v.model, warn, 'vehicle.model')
  const driverModel = isObj(v.driver) ? cleanModel(v.driver.model, warn, 'vehicle.driver.model') : null
  if (model && isObj(v.driver)) warn('vehicle.driver: not used with vehicle.model, put the driver into the parts')
  const body = pick(v.body, BODIES, null, warn, 'vehicle.body', 'body')
  const vehicle = { kind, body, color: color(v.color) || (era === 'old' ? '#a0522d' : '#e8443a'), name: cleanText(v.name, 24), driver: pickLook(v.driver), model, driverModel: model ? null : driverModel }

  const t = isObj(raw.track) ? raw.track : {}
  if (raw.track !== undefined && !isObj(raw.track)) warn('track: an object is expected')
  let surface = pick(t.surface, SURFACES, kind === 'boat' ? 'water' : SURFACE_OF[setting] || 'asphalt', warn, 'track.surface')
  // Лодка ходит только по воде, а по воде только лодка: без подстановки замечание.
  if (kind === 'boat' && surface !== 'water') { if (t.surface !== undefined) warn('track.surface: a boat races on water'); surface = 'water' }
  if (kind !== 'boat' && surface === 'water') { warn('track.surface: water is for vehicle.kind boat'); surface = SURFACE_OF[setting] === 'water' ? 'sand' : SURFACE_OF[setting] || 'asphalt' }
  const flat = surface === 'water'
  const track = {
    shape: pick(t.shape, SHAPES, 'circuit', warn, 'track.shape', 'shape'),
    size: own(SIZE, t.size) || (t.size !== undefined && warn('track.size: small medium large'), 1),
    width: num(t.width, kind === 'boat' ? 15 : 13, 9, 20),
    hills: flat ? 0 : num(t.hills, 0.35, 0, 1),
    ramps: flat ? 0 : int(t.ramps, 1, 0, 4),
    boosts: int(t.boosts, 2, 0, 6),
    obstacles: num(t.obstacles, 0.25, 0, 1),
    rails: t.rails === undefined ? surface !== 'sand' && surface !== 'dirt' && surface !== 'snow' : !!t.rails,
    surface,
    color: color(t.color) || null,
  }
  if (flat && (t.hills || t.ramps)) warn('track: water has no hills or ramps')
  // Подскок на заносе (genre-behind-race.js, приём машины-шара genre-ballcar.js): только полем, без него гонка прежняя.
  if (t.hop === true && !flat) track.hop = true
  else if (t.hop !== undefined && t.hop !== false) warn('track.hop: true or false (not on water)')

  const level = pick(raw.difficulty, LEVELS, 'normal', warn, 'difficulty')
  const rv = raw.rivals
  let list = []
  if (Array.isArray(rv)) list = rv.slice(0, 5)
  else if (typeof rv === 'number' && isFinite(rv)) list = Array.from({ length: int(rv, 3, 0, 5) }, () => ({}))
  else { if (rv !== undefined) warn('rivals: a list or a number'); list = type === 'race' ? [{}, {}, {}] : type === 'time' ? [] : [{}] }
  const rivals = []
  list.forEach((r, i) => {
    if (!isObj(r)) { warn('rivals[' + i + ']: an object is expected'); r = {} }
    rivals.push({ name: cleanText(r.name, 18) || RIVAL_NAMES[lang][i], color: color(r.color) || RIVAL_COLORS[i], kind: pick(r.kind, VEHICLES.filter((k) => (k === 'boat') === (kind === 'boat')), kind, warn, 'rivals[' + i + '].kind', 'vehicle'), body: pick(r.body, BODIES, null, warn, 'rivals[' + i + '].body', 'body'), model: cleanModel(r.model, warn, 'rivals[' + i + '].model') })
  })
  // Обогнать некого: обычная гонка с одним соперником.
  if (type === 'race' && !rivals.length) { warn('rivals: a race needs at least one rival'); rivals.push({ name: RIVAL_NAMES[lang][0], color: RIVAL_COLORS[0], kind, model: null }) }
  if (goal.place > rivals.length + 1) goal.place = rivals.length + 1

  const c = isObj(raw.chaser) ? raw.chaser : {}
  const chaser = { name: cleanText(c.name, 24) || CHASER[lang], kind: pick(c.kind, VEHICLES.filter((k) => (k === 'boat') === (kind === 'boat')), kind === 'boat' ? 'boat' : kind === 'wagon' ? 'wagon' : kind === 'hover' ? 'hover' : 'car', warn, 'chaser.kind', 'vehicle'), color: color(c.color) || '#2b3a8f', siren: c.siren === undefined ? era !== 'old' : !!c.siren, model: cleanModel(c.model, warn, 'chaser.model') }

  let pickups = Array.isArray(raw.pickups) ? raw.pickups.filter((p) => { const ok = PICKUPS.includes(p); if (!ok) warn('pickups: boost coin repair'); return ok }) : null
  if (raw.pickups !== undefined && !Array.isArray(raw.pickups)) warn('pickups: a list is expected')
  if (!pickups) pickups = type === 'escape' ? ['boost', 'coin', 'repair'] : ['boost', 'coin']
  // Боевая гонка: оружие из ящиков на трассе (genre-behind-war-theme.js); без поля оружия нет.
  return { goal, vehicle, track, rivals, level, chaser, pickups: [...new Set(pickups)], weapons: cleanWeapons(raw.weapons, warn) }
}

// ---------- платформер ----------
function cleanPlatform(raw, ctx, warn) {
  const { lang, setting, era } = ctx
  const g = isObj(raw.goal) ? raw.goal : {}
  if (raw.goal !== undefined && !isObj(raw.goal)) warn('goal: an object is expected')
  const type = pick(g.type, PLAT_GOALS, 'collect', warn, 'goal.type', 'goal')
  const lv = isObj(raw.level) ? raw.level : {}
  if (raw.level !== undefined && !isObj(raw.level)) warn('level: an object is expected')
  const level = {
    layout: pick(lv.layout, LAYOUTS, 'line', warn, 'level.layout', 'layout'),
    length: int(lv.length, 12, 6, 24),
    floor: pick(lv.floor, FLOORS, FLOOR_OF[setting] || 'abyss', warn, 'level.floor', 'floor'),
    block: pick(lv.block, BLOCKS, BLOCK_OF[setting] || 'grass', warn, 'level.block'),
    moving: num(lv.moving, 0.3, 0, 1), falling: num(lv.falling, 0.25, 0, 1), spikes: num(lv.spikes, 0.3, 0, 1), foes: num(lv.foes, 0.4, 0, 1),
    color: color(lv.color) || null,
  }
  const goal = { type }
  if (type === 'collect') goal.count = int(g.count, level.length, 1, 60)
  if (type === 'time') goal.time = int(g.time, 20 + level.length * 6, 15, 600)

  const h = isObj(raw.hero) ? raw.hero : {}
  if (raw.hero !== undefined && !isObj(raw.hero)) warn('hero: an object is expected')
  const hero = { name: cleanText(h.name, 24), look: { ...HERO_OF[era], ...pickLook(isObj(h.look) ? h.look : h) }, model: cleanModel(h.model, warn, 'hero.model') }
  delete hero.look.shape

  const ev = raw.enemies
  const foes = []
  const list = Array.isArray(ev) ? ev.slice(0, 3) : FOE_DEFAULT[era].map((kind) => ({ kind }))
  if (ev !== undefined && !Array.isArray(ev)) warn('enemies: a list is expected')
  list.forEach((e, i) => {
    if (!isObj(e)) return warn('enemies[' + i + ']: an object is expected')
    const kind = pick(e.kind, FOES, i === 0 ? 'walker' : 'hopper', warn, 'enemies[' + i + '].kind')
    // Свой вид врага целиком (без смешения с видом по умолчанию: робот не станет слаймом).
    const look = isObj(e.look) && Object.keys(pickLook(e.look)).length ? pickLook(e.look) : { ...FOE_LOOKS[kind][era] }
    foes.push({ kind, name: cleanText(e.name, 20) || FOE_NAMES[kind][lang], look: { angry: true, ...look }, model: cleanModel(e.model, warn, 'enemies[' + i + '].model'), speed: num(e.speed, 1, 0.5, 2) })
  })
  // На кого прыгать: без топчущегося врага цель «прыгни на голову» теряется, колючка одна не ходит.
  if (level.foes > 0 && foes.length && !foes.some((f) => f.kind !== 'spiky')) foes.unshift({ kind: 'walker', name: FOE_NAMES.walker[lang], look: { angry: true, ...FOE_LOOKS.walker[era] }, model: null, speed: 1 })

  const it = isObj(raw.items) ? raw.items : {}
  if (raw.items !== undefined && !isObj(raw.items)) warn('items: an object is expected')
  const items = {
    kind: pick(it.kind, ITEMS, era === 'old' ? 'gem' : era === 'future' ? 'crystal' : setting === 'underwater' ? 'shell' : 'star', warn, 'items.kind'),
    name: cleanText(it.name, 24) || TEXTS[lang].items, icon: iconOf(it.icon) || '', color: color(it.color) || null,
  }
  if (!items.icon) items.icon = { gem: '💎', coin: '🪙', star: '⭐', heart: '❤', crystal: '🔷', shell: '🐚' }[items.kind]
  return { goal, level, hero, foes, items, lives: int(raw.lives, 3, 1, 9) }
}

// Сетевая гонка (genre-behind-net.js) и бой на технике (genre-behind-battle-net.js, люди вместе против ботов):
// online { max: 2..4 } (true: до 4, число: max). Не погоня: погоня полиции одна на игрока, общую пришлось бы
// считать хозяину за всех. Нет поля: одиночная игра, null.
function cleanOnline(v, mode, goal, warn) {
  if (v === undefined || v === null || v === false) return null
  if (mode !== 'race' && mode !== 'battle') { warn('online: only for mode race or battle'); return null }
  if (mode === 'race' && goal && goal.type === 'escape') { warn('online: not for goal escape, the chase is solo'); return null }
  const o = v === true ? {} : typeof v === 'number' ? { max: v } : isObj(v) ? v : null
  if (!o) { warn('online: { max: 2..4 } expected'); return null }
  if (o.max !== undefined && !(typeof o.max === 'number' && isFinite(o.max))) warn('online.max: 2..4')
  return { max: int(o.max, 4, 2, 4) }
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = STYLES_REAL.includes(raw.style) ? raw.style : (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'nature')
  // Режим из поля mode, иначе по полям темы: уровень и герой у платформера, трасса и транспорт у гонки.
  let mode = raw.mode === undefined ? (raw.arena ? 'battle' : raw.level || raw.hero || raw.items || raw.enemies ? 'platform' : 'race') : battleModeOf(raw.mode) ? 'battle' : alias('mode', raw.mode)
  if (!MODES.includes(mode) && mode !== 'battle') { warn('mode: race, platform or battle'); mode = 'race' }
  const battle = mode === 'battle'
  const era = ERA[setting]
  const ctx = { lang, setting, era }
  const body = battle ? cleanBattle(raw, ctx, warn) : mode === 'race' ? cleanRace(raw, ctx, warn) : cleanPlatform(raw, ctx, warn)
  const weapons = body.weapons || null
  if (mode !== 'race' && raw.weapons) warn('weapons: only for mode race')
  const night = setting === 'cyberpunk' || setting === 'retro' || setting === 'space' || style === 'neon'
  const time = pick(raw.time, TIMES, night ? 'night' : 'day', warn, 'time')
  const weather = pick(raw.weather, WEATHERS, 'clear', warn, 'weather')
  const tx = isObj(raw.texts) ? raw.texts : {}
  if (raw.texts !== undefined && !isObj(raw.texts)) warn('texts: an object is expected')
  const texts = weapons ? { ...TEXTS[lang], ...warTexts(lang, weapons) } : battle ? { ...TEXTS[lang], ...battleTexts(lang) } : { ...TEXTS[lang] }
  const textKeys = weapons ? TEXT_KEYS.concat(WAR_TEXT_KEYS) : battle ? TEXT_KEYS.concat(BATTLE_TEXT_KEYS) : TEXT_KEYS
  for (const k of textKeys) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 80) || texts[k]
  for (const k of Object.keys(tx)) if (!textKeys.includes(k) && k !== 'intro') warn('texts.' + String(k).slice(0, 20) + ': unknown')
  const intro = cleanText(tx.intro, 120)
  const defMusic = battle ? (era === 'old' ? 'medieval' : 'epic') : mode === 'race' ? (era === 'old' ? 'medieval' : 'race') : era === 'old' ? 'medieval' : era === 'future' ? 'space' : 'adventure'
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), defMusic)
  const title = cleanText(raw.title, 60, true) || (battle ? (body.vehicle.kind === 'tank' ? { ru: 'Танковый бой', en: 'Steel Clash', pt: 'Batalha de Aço' } : { ru: 'Арена машин', en: 'Scrap Arena', pt: 'Arena de Sucata' }) : mode === 'race' ? { ru: 'Гонка', en: 'Grand Race', pt: 'Grande Corrida' } : { ru: 'Прыжок к вершине', en: 'Leap Up', pt: 'Salto ao Topo' })[lang]
  const theme = {
    mode, title, subtitle: cleanText(raw.subtitle, 90), intro, lang, style, setting, era, time, weather,
    ...body, weapons, texts, music, sounds: cleanSounds(raw.sounds, warn, weapons ? WAR_SOUND_KEYS : battle ? BATTLE_SOUND_KEYS : null),
    seed: raw.seed === undefined ? hashSeed(title + mode) : int(raw.seed, 7, 1, 1e6),
    // Вида в три четверти у движка нет: ближайший к нему вид сверху.
    // Бой только из-за спины: башня смотрит туда, куда камера.
    camera: battle ? (raw.camera !== undefined && raw.camera !== 'behind' && warn('camera: mode battle is behind only'), 'behind') : cleanCamera(raw.camera, CAMERAS, 'behind', warn, { three4: 'top' }),
    online: cleanOnline(raw.online, mode, body.goal, warn),
  }
  if (raw.seed !== undefined && !(typeof raw.seed === 'number' && isFinite(raw.seed))) warn('seed: a number')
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
  if (T.mode === 'battle') return battleGoalLine(T)
  if (T.mode === 'race') {
    if (g.type === 'time') return X.goalTime.replace('{m}', g.laps)
    if (g.type === 'escape') return X.goalEscape.replace('{m}', g.laps)
    return X.goalRace.replace('{place}', X.places[g.place - 1]).replace('{m}', g.laps)
  }
  if (g.type === 'collect') return X.goalCollect.replace('{n}', g.count).replace('{name}', T.items.name)
  if (g.type === 'time') return X.goalClock.replace('{n}', g.time)
  return T.level.layout === 'spiral' ? X.goalTop : X.goalExit
}
