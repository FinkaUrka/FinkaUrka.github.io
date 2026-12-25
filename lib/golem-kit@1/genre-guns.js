/*
 * genre-guns.js: какая модель ствола у оружия темы в виде от первого лица (движок genre-fps).
 *
 * Стволы: готовые модели (CC0, Quaternius Ultimate Guns) в папке lib/golem-models@1/guns рядом с набором;
 * показывает их look3d-guns.js. Здесь только разбор, без three и DOM (тесты зовут на node):
 *
 *   gunFor(weapon, era, mode) -> { model, hold, paint } | null    weapon: оружие темы после normalizeTheme
 *   gunModels(weapons, era, mode) -> ['Pistol', ...]              что загрузить до старта боя
 *   sightOf(weapon, pick) -> 'holo' | 'glow' | ... | null         прицел: поле sight темы, иначе слово в названии
 *   gunMode(адрес) -> 'on' | 'off'                                выключатель в адресе страницы (gguns=0)
 *
 * Подбор (таблица в shared/golemGunLib.ts, сюда приходит копией look3d-guns-data.js): слово в названии оружия
 * или в типе, как его написала тема («Обрез», revolver, smg, ak), иначе тип и эпоха сеттинга. Слово не уводит
 * оружие в чужой класс (typeHolds), слово эпохи (мушкет) делает оружие старинным в любом сеттинге.
 * Лук, арбалет, посох и оружие со своей моделью из деталей (model темы) остаются как были: null.
 * hold — хват (где модель стоит в кадре), paint — окраска: steel (наше время), future, old, deep, energy.
 */
import { GUNS } from './look3d-guns-data.js'

export { GUNS }
export const GUN_NAMES = Object.keys(GUNS.guns)
const flat = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const BY_FLAT = new Map(GUN_NAMES.map((n) => [flat(n), n]))
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const ERAS = ['old', 'now', 'future', 'deep']

// Имя модели ствола без учёта регистра, пробелов и подчёркиваний; нет такой: null.
export function gunName(v) {
  if (typeof v !== 'string' || !v.trim()) return null
  return BY_FLAT.get(flat(v)) || null
}

const PT = { á: 'a', à: 'a', â: 'a', ã: 'a', é: 'e', ê: 'e', í: 'i', ó: 'o', ô: 'o', õ: 'o', ú: 'u', ü: 'u', ç: 'c', ё: 'е' }
// Текст для поиска (как golemGunText в shared/golemGunLib.ts): нижний регистр, «ё» как «е», без диакритики,
// всё кроме букв и цифр — пробел; составные названия («пистолет-пулемёт», desert eagle) склеены в одно слово.
export function gunText(...parts) {
  const raw = parts.filter((p) => typeof p === 'string').join(' ').toLowerCase()
  let out = ''
  for (const ch of raw) out += PT[ch] || (/[a-zа-я0-9]/.test(ch) ? ch : ' ')
  let text = ' ' + out.replace(/\s+/g, ' ').trim() + ' '
  for (const [from, to] of GUNS.join) text = text.split(from + ' ').join(to)
  return text
}
// Слово таблицы в тексте: с начала слова; «*слово» — где угодно; «слово$» — слово целиком.
function wordHit(text, word) {
  const any = word.startsWith('*'), whole = word.endsWith('$')
  const w = word.slice(any ? 1 : 0, whole ? -1 : undefined)
  return !!w && text.includes((any ? '' : ' ') + w + (whole ? ' ' : ''))
}
function byWords(table, text, ok) {
  for (const [key, words] of table) {
    if (!ok(key)) continue
    for (const w of words.split(' ')) if (wordHit(text, w)) return key
  }
  return null
}

// Выключатель в адресе страницы (в строке запроса или в хвосте после #): gguns=0 | off — прежнее оружие из
// деталей. Без адреса (тесты): 'on'.
export function gunMode(href) {
  const src = href !== undefined ? String(href || '') : (typeof location !== 'undefined' && location ? String(location.href || '') : '')
  const m = /[?#&]gguns=([a-z0-9]+)/i.exec(src)
  if (!m) return 'on'
  const v = m[1].toLowerCase()
  return v === '0' || v === 'off' || v === 'no' ? 'off' : 'on'
}

// Модель ствола оружия темы. g: { type, ask, name, model } (ask — тип, как его написала тема), era: эпоха темы.
export function gunFor(g, era, mode = 'on') {
  if (!g || typeof g !== 'object' || mode === 'off') return null
  // Своя модель оружия из деталей (model темы) остаётся своей.
  if (Array.isArray(g.model) && g.model.length) return null
  const type = typeof g.type === 'string' ? g.type : '', byType = own(GUNS.byType, type)
  if (!byType) return null
  const text = gunText(g.ask, g.name), energy = GUNS.energy.includes(type)
  const e = (energy ? null : byWords(GUNS.eraWords, text, () => true)) || (ERAS.includes(era) ? era : 'now')
  const holds = own(GUNS.typeHolds, type) || []
  const known = (name) => !!own(GUNS.guns, name)
  const fits = (name) => known(name) && holds.includes(GUNS.guns[name].hold)
  const model = byWords(energy ? GUNS.energyWords : GUNS.words, text, fits) || (known(byType[e]) ? byType[e] : null)
  if (!model) return null
  return { model, hold: GUNS.guns[model].hold, paint: energy ? 'energy' : e === 'now' ? 'steel' : e }
}

// Прицел ствола в руке, как его называет тема (поле sight оружия). Вид look3d-guns.js SIGHTS: reflex — рамка
// коллиматора с красной точкой (вид 'rifle'), glow — без рамки, светящаяся мушка на стволе и две точки целика
// (живое и придуманное оружие: шипы, кислота, жало), none — без прицела, смотрят поверх ствола.
export const SIGHT_NAMES = ['iron', 'reflex', 'holo', 'ring', 'bead', 'scope', 'glow', 'none']
const SIGHT_KIND = { reflex: 'rifle' }
// Слова в названии оружия, когда тема прицел не задала (Дима 09.12: у всей плазмы был один голографический прицел).
// Порядок важен: первое совпадение.
const SIGHT_WORDS = [
  ['scope', 'оптик снайп прицельн scope sniper optic marksman luneta'],
  ['reflex', 'коллиматор reflex reddot colimador'],
  ['holo', 'голограф holo'],
  ['glow', 'шип игл жал кисл слиз яд плев споро органи био живо кост рог щупал клык spike needle sting acid slime venom toxic spit spore organic bio bone horn claw fang tentacle espinh veneno'],
]
// sightOf(weapon, pick) -> вид прицела look3d-guns.js или null (по модели, как было).
export function sightOf(g, pick) {
  if (!g || !pick) return null
  const own = typeof g.sight === 'string' ? g.sight : ''
  if (SIGHT_NAMES.includes(own)) return SIGHT_KIND[own] || own
  const text = gunText(g.ask, g.name)
  for (const [name, words] of SIGHT_WORDS) for (const w of words.split(' ')) if (wordHit(text, w)) return SIGHT_KIND[name] || name
  return null
}

// Модели для загрузки до старта: weapons — оружие темы.
export function gunModels(weapons, era, mode = 'on') {
  const out = []
  for (const g of weapons || []) { const p = gunFor(g, era, mode); if (p && !out.includes(p.model)) out.push(p.model) }
  return out
}
