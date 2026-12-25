/*
 * genre-bestiary.js: какая модель бестиария у врага темы (общее у движков genre-fps, genre-topdown, genre-behind).
 *
 * Бестиарий: готовые модели монстров с анимацией (CC0, Quaternius) в папке lib/golem-models@1 рядом с набором;
 * показывает их look3d-bestiary.js (L.bestiary). Здесь только разбор, без three и DOM (тесты зовут на node):
 *
 *   look: { model: 'Wolf', color: '#5a4a3a', color2: '#d8c8a0', size: 1.2 }   поле темы у врага и босса
 *   look: { model: 'Wolf', hue, eyes, skin, scale: { head, ... }, add: ['horns'], vary }   свой монстр (genre-monster.js)
 *   beastName('wolf') -> 'Wolf' | null          имя модели без учёта регистра, пробелов и подчёркиваний
 *   beastFor(def, mode) -> { model, color, color2, size } | null     def: { id, name, look, model } врага темы;
 *                          у своего монстра model: 'Wolf#k1' (номер набора полей) и own: набор полей
 *   beastHit(def) -> 1..4                       во сколько раз зона попадания врага выше человеческой
 *   beastModels(defs, mode) -> ['Wolf', ...]    что загрузить до старта боя
 *   beastMode(адрес) -> 'on' | 'off' | 'all'    выключатель в адресе страницы
 *   tintOf('#101010') -> '#454545'              цвет перекраски не темнее предела (модель не станет силуэтом)
 *
 * Старые игры (решение Димы 27.11.2026): зверёк набора (kind: 'creature' или вид без kind со звериными ушами или
 * хвостом, look3d-people.js kindOf) меняется на модель по слову в имени или id врага (таблица BESTIARY.words из
 * shared/golemModelLib.ts: волк -> Wolf, скелет -> Skeleton), нет слова — по полям вида (рога -> демон, худой ->
 * гуманоид, тяжёлый -> громила), иначе остаётся прежний зверёк. Люди, роботы, слаймы и фигуры из деталей (model)
 * не меняются. Хвост адреса: gbeast=0 — всё как было (кроме моделей, названных темой), gbeast=all — менять и
 * фигуры из деталей, если имя врага есть в таблице.
 */
import { BESTIARY } from './look3d-bestiary-data.js'
import { cleanOwn, hitScale, keepOwn, splitName } from './genre-monster.js'

export { BESTIARY }
export const BEAST_NAMES = Object.keys(BESTIARY.models)
const flat = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const BY_FLAT = new Map(BEAST_NAMES.map((n) => [flat(n), n]))

// Имя модели библиотеки: 'Blue_Demon', 'blue demon', 'bluedemon' -> 'Blue_Demon'; нет такой: null.
// Номер набора полей своего монстра после '#' ('Wolf#k1') в имя не входит.
export function beastName(v) {
  if (typeof v !== 'string' || !v.trim()) return null
  return BY_FLAT.get(flat(splitName(v)[0])) || null
}

const PT = { á: 'a', à: 'a', â: 'a', ã: 'a', é: 'e', ê: 'e', í: 'i', ó: 'o', ô: 'o', õ: 'o', ú: 'u', ü: 'u', ç: 'c', ё: 'е' }
// Текст для поиска по таблице (как golemModelText в shared/golemModelLib.ts): нижний регистр, «ё» как «е»,
// без диакритики, всё кроме букв и цифр — пробел, пробелы по краям.
export function beastText(...parts) {
  const raw = parts.filter((p) => typeof p === 'string').join(' ').toLowerCase()
  let out = ''
  for (const ch of raw) out += PT[ch] || (/[a-zа-я0-9]/.test(ch) ? ch : ' ')
  return ' ' + out.replace(/\s+/g, ' ').trim() + ' '
}
// Слово таблицы в тексте: с начала слова; «*слово» — где угодно; «слово$» — слово целиком.
export function wordHit(text, word) {
  const any = word.startsWith('*'), whole = word.endsWith('$')
  const w = word.slice(any ? 1 : 0, whole ? -1 : undefined)
  return !!w && text.includes((any ? '' : ' ') + w + (whole ? ' ' : ''))
}
// Модель по словам имени и id: первая строка таблицы с совпадением.
export function beastByWords(text) {
  for (const [model, words] of BESTIARY.words) {
    if (!BESTIARY.models[model]) continue
    for (const w of words.split(' ')) if (wordHit(text, w)) return model
  }
  return null
}
// Модель по полям вида: рога, худой, тяжёлый.
export function beastByLook(look) {
  if (!look) return null
  const L = BESTIARY.byLook
  const pick = look.horns ? L.horns : look.build === 'slim' ? L.slim : look.build === 'heavy' || look.build === 'strong' ? L.heavy : null
  return pick && BESTIARY.models[pick] ? pick : null
}
// Вид даёт зверька набора (как kindOf в look3d-people.js): kind creature или без kind звериные уши, хвост, shape round.
export function isCreatureLook(look) {
  if (!look || typeof look !== 'object') return false
  if (look.kind === 'blob' || look.shape === 'blob') return false
  if (look.kind) return look.kind === 'creature'
  return look.shape === 'round' || !!look.tail || look.ears === 'round' || look.ears === 'pointy' || look.ears === 'long'
}

// Выключатель в адресе страницы (в строке запроса или в хвосте после #): gbeast=0 | off — как было, gbeast=all —
// менять и фигуры из деталей. Без адреса (тесты): 'on'.
export function beastMode(href) {
  const src = href !== undefined ? String(href || '') : (typeof location !== 'undefined' && location ? String(location.href || '') : '')
  const m = /[?#&]gbeast=([a-z0-9]+)/i.exec(src)
  if (!m) return 'on'
  const v = m[1].toLowerCase()
  return v === '0' || v === 'off' || v === 'no' ? 'off' : v === 'all' ? 'all' : 'on'
}

const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)

// ---------- цвет перекраски ----------
// Цвет темы красит главный материал модели целиком. Тёмный цвет (чёрный волк, «тень», тёмно-синий демон) делал из
// модели тёмный силуэт без граней и деталей; у модели с текстурой цвет ещё и множился на картинку (снимок замера
// 28.11.2026: зомби в fps почти чёрные). Нижний предел: цвет остаётся того же тона, но не темнее TINT_MIN по
// светлоте HSL и TINT_LUMA по яркости (синий и красный при той же светлоте темнее зелёного).
export const TINT_MIN = 0.27, TINT_LUMA = 0.04
const rgbOf = (c) => { let h = c.slice(1); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] }
const hexOf = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
function hslOf([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (d < 1e-6) return [0, 0, l]
  const s = d / (l > 0.5 ? 2 - max - min : max + min)
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : max === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6
  return [h, s, l]
}
function rgbOfHsl(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p }
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)]
}
// Яркость цвета '#hex' (линейная, 0..1); не цвет: -1.
export function lumaOf(color) {
  const c = hex(color)
  if (!c) return -1
  const [r, g, b] = rgbOf(c)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
// Цвет перекраски из цвета темы: '#rrggbb' не темнее предела; не цвет: undefined.
export function tintOf(color) {
  const c = hex(color)
  if (!c) return undefined
  const rgb = rgbOf(c)
  let [h, s, l] = hslOf(rgb), out = hexOf(rgb)
  if (l < TINT_MIN) { l = TINT_MIN; out = hexOf(rgbOfHsl(h, s, l)) }
  for (let i = 0; i < 24 && lumaOf(out) < TINT_LUMA; i++) { l += 0.02; out = hexOf(rgbOfHsl(h, s, l)) }
  return out
}

// Поля вида для модели библиотеки из сырого look темы: { model, color2, size } и поля своего монстра (hue, eyes,
// scale, add, vary: genre-monster.js) или пусто. Битое поле: замечание.
export function cleanBeast(raw, warn, where) {
  const o = {}
  // Только строка: у героя без look поле model того же объекта — список деталей L.model, это не имя модели.
  if (!raw || typeof raw !== 'object' || typeof raw.model !== 'string') return o
  const name = beastName(raw.model)
  if (!name) { if (warn) warn(where + '.model: no library model "' + String(raw.model).slice(0, 24) + '" (names are in the model list of the kit)'); return o }
  o.model = name
  if (raw.color2 !== undefined) { const c = hex(raw.color2); if (c) o.color2 = c; else if (warn) warn(where + '.color2: not a #hex color') }
  if (raw.size !== undefined) { if (typeof raw.size === 'number' && isFinite(raw.size)) o.size = Math.min(3, Math.max(0.4, raw.size)); else if (warn) warn(where + '.size: a number 0.4-3') }
  return Object.assign(o, cleanOwn(raw, warn, where))
}

// Модель врага темы: названная темой (look.model) всегда; иначе по правилам старых игр (см. шапку файла).
export function beastFor(def, mode = 'on') {
  if (!def || typeof def !== 'object') return null
  const look = def.look && typeof def.look === 'object' ? def.look : {}
  const named = beastName(look.model)
  if (named) {
    const out = { model: named, color: hex(look.color), color2: hex(look.color2), size: typeof look.size === 'number' ? look.size : 1, named: true }
    // Свой монстр: набор полей едет номером в имени модели (виды движков передают бестиарию только имя и цвета).
    const own = cleanOwn(look), id = keepOwn(own)
    if (id) { out.model = named + '#' + id; out.own = own }
    return out
  }
  if (mode === 'off') return null
  const parts = Array.isArray(def.model) && def.model.length > 0
  if (parts && mode !== 'all') return null
  if (!parts && !isCreatureLook(look)) return null
  const model = beastByWords(beastText(def.name, def.id)) || (parts ? null : beastByLook(look))
  if (!model) return null
  // Цвет зверька темы красит главный материал модели; у фигуры из деталей цвета свои, модель остаётся родной.
  return { model, color: parts ? undefined : hex(look.color), color2: undefined, size: 1, named: false }
}

// Модели для загрузки до старта: defs — враги и боссы темы.
export function beastModels(defs, mode = 'on') {
  const out = []
  for (const d of defs || []) { const b = beastFor(d, mode), n = b && beastName(b.model); if (n && !out.includes(n)) out.push(n) }
  return out
}

// Зона попадания врага темы относительно человеческой (движки считают её по росту человека на size врага):
// своя модель темы выше человека — зона растёт с ней (genre-monster.js hitScale); иначе 1, как было.
export function beastHit(def, mode = 'on') {
  const b = beastFor(def, mode)
  if (!b || !b.named) return 1
  const m = BESTIARY.models[beastName(b.model)]
  return m ? hitScale(m.rel, b.size, b.own) : 1
}

// Вид запасной фигуры: look без полей модели библиотеки (L.character их не знает).
export function plainLook(look) {
  const o = { ...(look || {}) }
  delete o.model; delete o.color2; delete o.size
  delete o.hue; delete o.eyes; delete o.scale; delete o.add; delete o.vary
  return o
}
