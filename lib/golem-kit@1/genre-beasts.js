/*
 * genre-beasts.js: кто из врагов темы рисуется кодом и по каким выключателям (общее у шутера и вида сверху),
 * зверь на четырёх ногах для врага темы и его зона попадания в шутере. Без three и DOM (зовут симуляция и тесты).
 *
 *   castMode(T, 'fps' | 'arena' | 'city') -> 'all' | 'monsters' | null
 *     ?ghuman=1 | 0 в адресе сильнее всего; тема humans: false — выключено; humans: true — все люди и монстры кодом;
 *     без поля (Дима 01.12): шутер — зомби и звери кодом ('monsters'), арены вида сверху — все ('all'), город — все
 *     только у реализма (style: 'real'; мультяшные стили города на прежних фигурах), humans: false выключает.
 *   beastFoe(def) -> 'wolf' | 'cat' | 'bear' | 'boar' | null    зверь для врага темы ({ id, name, look, model })
 *   beastZone('wolf', 'toon') -> { cols, r, top, headF, headY, headR, front }   зона в метрах при size 1
 */
import { beastName, beastText, wordHit, isCreatureLook } from './genre-bestiary.js'
import { beastFrame, BEASTS } from './look3d-beast-skel.js'

/** Что рисовать кодом: 'all' (люди и монстры), 'monsters' (зомби и звери), null (прежние фигуры и модели). */
export function castMode(theme, where = 'fps', href) {
  const src = href !== undefined ? String(href || '') : (typeof location !== 'undefined' && location ? String(location.search || '') + String(location.hash || '') : '')
  const m = /[?&#]ghuman=([01])(?:&|$)/.exec(src)
  if (m) return m[1] === '1' ? 'all' : null
  const h = theme ? theme.humans : undefined
  if (h === false || h === 'off' || h === 0) return null
  if (where === 'city') return theme && theme.style === 'real' ? 'all' : null
  if (h === true || h === 'on' || h === 1) return 'all'
  return where === 'arena' ? 'all' : 'monsters'
}

// Слова имени и id врага -> вид зверя (как таблица бестиария: с начала слова, «$» — слово целиком).
const WORDS = [
  ['bear', 'медвед медвеж гризли шатун bear$ bears$ grizzly urso ursa'],
  ['boar', 'кабан вепр свин боров hog$ hogs$ boar$ boars$ warthog pig$ pigs$ javali porco'],
  ['cat', 'пантер ягуар леопард тигр лев$ львы$ льв рысь рыси$ пума пумы$ гепард барс кошк кот$ коты$ panther jaguar leopard tiger lion$ lions$ lioness lynx puma cougar cheetah sabertooth cat$ cats$ onca pantera tigre leao leoa felin'],
  ['wolf', 'волк волч варг оборот вервольф шакал гиен *пес$ *псы$ пса$ собак гонч лис$ лиса$ лисы$ лисиц койот хаски wolf wolves werewol warg jackal hyena dog$ dogs$ hound mastiff fox$ foxes$ coyote husky lobo lobisomem hiena cao$ caes$ cachorro raposa'],
]
// Модели бестиария, которые теперь рисует зверь кодом (названы темой).
const NAMED = { Wolf: 'wolf', Husky: 'wolf', Fox: 'wolf' }
/** Зверь кодом для врага темы или null. Фигуры из деталей и свой монстр бестиария (hue, scale, add) — прежние. */
export function beastFoe(def) {
  if (!def || typeof def !== 'object' || (Array.isArray(def.model) && def.model.length)) return null
  const look = def.look && typeof def.look === 'object' ? def.look : {}
  const text = beastText(def.name, def.id)
  const named = beastName(look.model)
  if (named) {
    if (look.hue !== undefined || look.scale || look.add || look.eyes || look.vary) return null
    if (named === 'Bull') return wordsOf(text) === 'boar' ? 'boar' : null
    return NAMED[named] || null
  }
  if (!isCreatureLook(look)) return null
  return wordsOf(text)
}
function wordsOf(text) {
  for (const [kind, words] of WORDS) for (const w of words.split(' ')) if (wordHit(text, w)) return kind
  return null
}

/** Зона попадания зверя вида kind в стиле style при size 1 (рост зверя — его nominal), метры. */
export function beastZone(kind, style = 'toon') {
  const F = beastFrame(style, kind), k = (BEASTS[kind] || BEASTS.wolf).nominal / F.height, z = F.zone
  return { cols: z.cols.map((c) => c * k), r: z.r * k, top: z.top * k, headF: z.headF * k, headY: z.headY * k, headR: z.headR * k, front: z.front * k }
}
