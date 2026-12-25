/*
 * genre-monster.js: «свой монстр» (docs/golem-engine-godot-2026-11-27.md, этап 4) — поля темы, которые делают из
 * модели бестиария своего врага: цвет, размер, пропорции, насадки, глаза и разброс особей. Здесь только разбор и
 * расчёты, без three и DOM (тесты зовут на node); рисует look3d-monster.js, зовёт look3d-bestiary.js.
 *
 *   look: { model: 'Wolf', color: '#3f8f4a', color2: '#d8c8a0', size: 1.3,      было с этапа 2
 *           hue: 40,                    поворот оттенка всей модели в градусах (запасной путь, когда двух цветов мало)
 *           eyes: '#ff3020',            цвет глаз, глаза светятся (у модели без своих глаз поле молчит)
 *           skin: '#8a5a3c',            цвет кожи (у модели с меткой кожи: человек Human; у остальных поле молчит)
 *           scale: { head: 1.3, body: 1.1, arms: 1.2, legs: 0.8, tall: 0.9, wide: 1.2 },   пропорции, 0.6-1.8
 *           add: ['horns', { part: 'spikes', color: '#222222', size: 1.3 }],               насадки, до ADD_MAX
 *           vary: 0.5 }                 разброс особей одного вида: 0 — клоны, 1 — сильный; без поля VARY
 *
 * Все поля необязательные; без них враг выглядит как на этапе 2 (кроме лёгкого разброса особей, он включён
 * всегда: хвост адреса gvary=0 выключает).
 *
 *   cleanOwn(look, warn, where) -> { hue, eyes, skin, scale, add, vary }   только годные поля; битое — замечание
 *   keepOwn(spec) -> 'k1'             номер набора полей: едет в имени модели 'Wolf#k1' через виды движков
 *   ownOf('k1') -> spec | null        набор полей по номеру (look3d-bestiary.js)
 *   splitName('Wolf#k1') -> ['Wolf', 'k1']
 *   varyOf(номер особи, vary) -> { tall, wide, tone, light, hue }   чем эта особь отличается от соседей
 *   hitScale(rel, size, spec) -> число >= 1   во сколько раз зона попадания выше человеческой
 */
export const PARTS = ['horns', 'horn', 'tusks', 'crest', 'crown', 'helmet', 'spikes', 'armor', 'wings', 'tail']
export const SCALE_KEYS = ['head', 'body', 'arms', 'legs', 'tall', 'wide']
export const SCALE_MIN = 0.6, SCALE_MAX = 1.8
export const ADD_MAX = 4
// Разброс особей по умолчанию: рост ±5 %, ширина ±3 %, тон ±10 % яркости и ±6° оттенка. Виден в толпе, по одному
// врагу незаметен.
export const VARY = 0.3
// Тоны особи: [яркость, поворот оттенка в градусах] при vary = VARY; первый — без правки. Тонов три: у каждого
// своя копия цветов вершин вида (материал общий), а число разных геометрий в кадре стоит кадров (замер 28.11.2026,
// 40 врагов четырёх видов, процессор замедлен вчетверо: пять тонов −4 % кадров пустой сцены, один тон −1 %).
export const TONES = [[1, 0], [0.9, 6], [1.1, -6]]
const TALL_SPREAD = 0.05, WIDE_SPREAD = 0.03

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim().toLowerCase() : undefined)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const r2 = (v) => Math.round(v * 100) / 100
const flat = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '')
// Слова насадок, которые модель пишет вместо наших: единственное число, синонимы.
const PART_ALIAS = { spike: 'spikes', spines: 'spikes', thorns: 'spikes', wing: 'wings', tusk: 'tusks', fangs: 'tusks', fang: 'tusks', armour: 'armor', plates: 'armor', helm: 'helmet', mohawk: 'crest', fin: 'crest', antlers: 'horns', unicorn: 'horn' }
export function partName(v) {
  const n = flat(v)
  // Только свои ключи таблицы: слово «constructor» от модели не должно стать насадкой.
  return PARTS.includes(n) ? n : Object.prototype.hasOwnProperty.call(PART_ALIAS, n) ? PART_ALIAS[n] : null
}

// Поля «своего монстра» из сырого look темы: только годные, в одном виде (ключ кэша зависит от записи).
export function cleanOwn(raw, warn, where = 'look') {
  const o = {}
  if (!isObj(raw)) return o
  const say = (msg) => { if (warn) warn(where + '.' + msg) }
  if (raw.hue !== undefined) {
    if (typeof raw.hue === 'number' && isFinite(raw.hue)) { const h = Math.round(((raw.hue % 360) + 540) % 360 - 180); if (h) o.hue = h } else say('hue: degrees, a number -180..180')
  }
  if (raw.eyes !== undefined) { const c = hex(raw.eyes); if (c) o.eyes = c; else say('eyes: not a #hex color') }
  // Кожа — привычное поле вида персонажа: битое значение уже отметил разбор вида движка.
  if (raw.skin !== undefined) { const c = hex(raw.skin); if (c) o.skin = c }
  if (raw.scale !== undefined) {
    if (isObj(raw.scale)) {
      const s = {}
      for (const k of Object.keys(raw.scale)) {
        const v = raw.scale[k]
        if (!SCALE_KEYS.includes(k)) { say('scale.' + String(k).slice(0, 16) + ': unknown, use ' + SCALE_KEYS.join(' ')); continue }
        if (typeof v !== 'number' || !isFinite(v)) { say('scale.' + k + ': a number ' + SCALE_MIN + '-' + SCALE_MAX); continue }
        const c = r2(clamp(v, SCALE_MIN, SCALE_MAX))
        if (c !== 1) s[k] = c
      }
      // Порядок ключей свой: одна и та же запись даёт один ключ кэша.
      const keys = SCALE_KEYS.filter((k) => s[k] !== undefined)
      if (keys.length) o.scale = Object.fromEntries(keys.map((k) => [k, s[k]]))
    } else say('scale: an object { ' + SCALE_KEYS.join(', ') + ' } of numbers ' + SCALE_MIN + '-' + SCALE_MAX + ' (the whole size is look.size)')
  }
  if (raw.add !== undefined) {
    const list = typeof raw.add === 'string' || isObj(raw.add) ? [raw.add] : Array.isArray(raw.add) ? raw.add : null
    if (!list) say('add: a list of parts: ' + PARTS.join(' '))
    else {
      const out = []
      for (const it of list) {
        const name = partName(isObj(it) ? it.part || it.kind || it.name : it)
        if (!name) { say('add: no part "' + String(isObj(it) ? it.part : it).slice(0, 20) + '", parts: ' + PARTS.join(' ')); continue }
        if (out.some((p) => p.part === name)) continue
        if (out.length >= ADD_MAX) { say('add: at most ' + ADD_MAX + ' parts'); break }
        const p = { part: name }
        if (isObj(it)) {
          if (it.color !== undefined) { const c = hex(it.color); if (c) p.color = c; else say('add.' + name + '.color: not a #hex color') }
          if (it.size !== undefined) { if (typeof it.size === 'number' && isFinite(it.size)) { const s = r2(clamp(it.size, 0.5, 2)); if (s !== 1) p.size = s } else say('add.' + name + '.size: a number 0.5-2') }
        }
        out.push(p)
      }
      if (out.length) o.add = out
    }
  }
  // Привычные поля вида персонажа у модели значат насадку: horns: true, crown: true, helmet: true или '#цвет'.
  for (const k of ['horns', 'crown', 'helmet']) {
    const v = raw[k], c = k === 'helmet' ? hex(v) : undefined
    if (v !== true && !c) continue
    const list = o.add || []
    if (list.some((p) => p.part === k) || list.length >= ADD_MAX) continue
    list.push(c ? { part: k, color: c } : { part: k })
    o.add = list
  }
  if (raw.vary !== undefined) { if (typeof raw.vary === 'number' && isFinite(raw.vary)) o.vary = r2(clamp(raw.vary, 0, 1)); else say('vary: a number 0-1') }
  return o
}

// Есть ли в наборе полей что-нибудь.
export const hasOwn = (spec) => isObj(spec) && Object.keys(spec).length > 0
// Запись набора полей одной строкой (ключ кэша геометрий и реестра).
export const ownKey = (spec) => (hasOwn(spec) ? JSON.stringify(spec) : '')

// Реестр наборов полей. Виды движков передают бестиарию только имя модели, цвета и размер, поэтому набор полей
// едет номером в имени: beastFor даёт model: 'Wolf#k1', L.bestiary.actor находит набор по номеру. Наборов столько,
// сколько разных видов врагов в теме.
const byKey = new Map(), byId = new Map()
export function keepOwn(spec) {
  const key = ownKey(spec)
  if (!key) return ''
  let id = byKey.get(key)
  if (!id) { id = 'k' + (byKey.size + 1); byKey.set(key, id); byId.set(id, spec) }
  return id
}
export const ownOf = (id) => byId.get(id) || null
// 'Wolf#k1' -> ['Wolf', 'k1']; имя без номера -> [имя, ''].
export function splitName(v) {
  const s = typeof v === 'string' ? v : ''
  const i = s.indexOf('#')
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]
}

// Случайное число 0..1 по целому номеру (одно и то же для особи при каждом запуске: запись боя сходится).
function hash(n, salt) {
  let x = (Math.imul((n | 0) + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35)) >>> 0
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12; x = Math.imul(x, 0x297a2d39) >>> 0; x ^= x >>> 15
  return (x >>> 0) / 4294967296
}

// Чем особь отличается от соседей своего вида: рост и ширина (множители), тон (номер из TONES), его яркость и
// поворот оттенка. vary: 0 — клон, VARY — по умолчанию, 1 — сильный разброс.
export function varyOf(id, vary = VARY) {
  const v = typeof vary === 'number' && isFinite(vary) ? clamp(vary, 0, 1) : VARY
  if (!(v > 0)) return { tall: 1, wide: 1, tone: 0, light: 1, hue: 0 }
  const k = v / VARY, tone = Math.floor(hash(id, 3) * TONES.length) % TONES.length
  return {
    tall: r2(1 + (hash(id, 1) * 2 - 1) * TALL_SPREAD * k), wide: r2(1 + (hash(id, 2) * 2 - 1) * WIDE_SPREAD * k), tone,
    light: clamp(1 + (TONES[tone][0] - 1) * k, 0.55, 1.45), hue: Math.round(TONES[tone][1] * k),
  }
}

// Зона попадания врага. Движок считает её по человеку (fps: цилиндр ростом 1,75 м × size врага). Модель выше:
// rel (рост модели к человеку) × look.size × scale.tall. Зона растёт вместе с моделью, меньше человеческой не
// становится (мелкого врага и так трудно выцелить). -> множитель 1..4.
export function hitScale(rel, size, spec) {
  const tall = spec && spec.scale && spec.scale.tall > 0 ? spec.scale.tall : 1
  const k = (rel > 0 ? rel : 1) * (size > 0 ? size : 1) * tall
  return k > 1 ? Math.min(4, r2(k)) : 1
}

// Поворот оттенка цвета [r, g, b] (линейные 0..1) на deg градусов вокруг серой оси; яркость остаётся.
export function hueMatrix(deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ]
}
export function rotateHue(rgb, m) {
  const [r, g, b] = rgb
  return [clamp(m[0] * r + m[1] * g + m[2] * b, 0, 1), clamp(m[3] * r + m[4] * g + m[5] * b, 0, 1), clamp(m[6] * r + m[7] * g + m[8] * b, 0, 1)]
}
