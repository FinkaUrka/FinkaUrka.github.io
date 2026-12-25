// Words of the open kit (open.js): a word or a phrase from the request (ru, en, pt) or an emoji -> a picture, a person, a place.
// Nothing here draws. An unknown word gives null and is reported to the agent: no silent stand-in.
import { PICS } from './open-pics.js'

const RU_END = ['', 'а', 'я', 'у', 'ю', 'е', 'и', 'ы', 'о', 'ь', 'ой', 'ей', 'ом', 'ем', 'ём', 'ам', 'ям', 'ах', 'ях', 'ов', 'ев', 'ами', 'ями', 'ка', 'ки', 'ку', 'ке', 'кой', 'ок', 'ик', 'ики', 'ика', 'ек', 'ый', 'ий', 'ая', 'ое', 'ые', 'ие', 'ого', 'ому', 'ым', 'им', 'ых', 'их', 'ую', 'ец', 'цы', 'ца', 'ью', 'ия', 'ии', 'ние', 'ость', 'ный', 'ная', 'ные', 'ной', 'ность', 'очек', 'очка', 'очки', 'онок', 'онка', 'онки', 'няя', 'еток', 'ят', 'ята', 'енок', 'ёнок']
const LAT_END = ['', 's', 'es', 'a', 'o', 'as', 'os', 'y', 'ies', 'ed', 'ing', 'inho', 'inha', 'zinho', 'zinha', 'ão', 'ões']
const RU = new Set(RU_END), LAT = new Set(LAT_END)
const SAME = { '🐱': 'cat', '😺': 'cat', '🐶': 'dog', '🐷': 'pig', '🐮': 'cow', '🐰': 'rabbit', '🐭': 'mouse', '🐯': 'tiger', '🐴': 'horse', '🐵': 'monkey', '🐻‍❄️': 'polarbear', '🐲': 'dragonhead', '🐳': 'whale', '🐋': 'whale', '🐓': 'rooster', '🐑': 'sheep', '🕊': 'pigeon', '♥': 'heart', '💕': 'pinkheart', '💗': 'heart', '💓': 'heart', '💘': 'heart', '💙': 'heart', '💚': 'heart', '💛': 'heart', '💜': 'heart', '🧡': 'heart', '🖤': 'heart', '🤍': 'heart', '🩷': 'heart', '😀': 'smile', '😃': 'smile', '😁': 'smile', '😆': 'smile', '🙂': 'smile', '😊': 'smile', '😢': 'cryf', '😠': 'angryf', '🤬': 'angryf', '😴': 'sleepf', '💳': 'card', '🏎': 'racecar', '🏍': 'motorcycle', '🗺': 'map', '🕒': 'watch', '🕐': 'watch', '⏳': 'hourglass', '⏲': 'timer', '🧨': 'dynamite', '🏁': 'finish', '⛳': 'flag', '🚀': 'rocket', '🍏': 'greenapple', '📕': 'book', '📗': 'book', '📘': 'book', '📚': 'book', '🔥': 'fire', '✨': 'sparkles', '💫': 'sparkles', '🌟': 'glowstar', '🥫': 'can', '🔊': 'speaker', '🔉': 'speaker', '🔈': 'speaker', '🔇': 'mute', '🔒': 'lock', '🔓': 'unlock', '🗝': 'oldkey', '👊': 'fist', '🤛': 'fist', '🤜': 'fist', '🛍': 'shopbag', '📦': 'box', '🧰': 'toolbox', '❓': 'question', '❔': 'question', '❗': 'exclaim', '✅': 'check', '✔': 'check', '❌': 'cross', '🚫': 'no', '🌊': 'wave', '💦': 'splash', '☢': 'radioactive', '☣': 'biohazard', '⚛': 'atom', '⚠': 'warning', '⚔': 'swords', '🗡': 'sword', '🛡': 'shield', '🔨': 'hammer', '⚒': 'hammer', '🛠': 'wrench', '⚙': 'gear', '🏠': 'house', '🏰': 'castle', '🖥': 'computer', '🎮': 'console', '🕹': 'joystick', '🛏': 'bed', '🛋': 'sofa', '🖼': 'picture', '🕯': 'candle', '🎄': 'xmastree', '☕': 'coffee', '🍵': 'coffee', '🍷': 'wine', '🍹': 'cocktail', '🍸': 'cocktail' }

const bare = (g) => String(g).replace(/\uFE0F/g, '')
const list = PICS.trim().split('\n').map((line) => {
  const [id, kind, w, h, color, emoji, words] = line.split('|')
  return { id, kind, w: +w, h: +h, color: '#' + color, emoji, words: (words || '').split(' ').filter(Boolean) }
})
const byId = new Map(list.map((p) => [p.id, p]))
const byEmoji = new Map(list.map((p) => [p.emoji, p]))
Object.keys(SAME).forEach((g) => { const p = byId.get(SAME[g]); if (p) byEmoji.set(bare(g), p) })

export const fold = (s) => String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').normalize('NFC')
export const tokens = (s) => fold(s).match(/[\p{L}\p{N}]+/gu) || []

// Score of a stem against a word: the length of the stem, 0 when it does not fit (the rest must be a known ending).
export function fits(stem, word) {
  const whole = stem[0] === '=', st = fold(whole ? stem.slice(1) : stem)
  if (word === st) return st.length + 0.5
  if (whole || !word.startsWith(st)) return 0
  const rest = word.slice(st.length), cyr = /[а-я]/.test(st)
  if (cyr ? st.length >= 6 || RU.has(rest) : LAT.has(rest)) return st.length
  return 0
}
/** Best row of a table [{ words }] for one word: the longest stem wins. */
export function bestOf(table, word) {
  let top = 0, hit = null
  for (const row of table) for (const st of row.words) { const k = fits(st, word); if (k > top) { top = k; hit = row } }
  return hit ? { row: hit, score: top } : null
}

const FIGURE = new Set(['b', 'w', 's', 'm', 'h', 'v'])
export const isFigure = (p) => !!p && FIGURE.has(p.kind)
export const picById = (id) => byId.get(String(id)) || null
export const picIds = () => list.map((p) => p.id)

/** Picture row for an id, an emoji or a phrase; null when nothing fits. o.figure: only beings and vehicles. */
export function picOf(raw, o) {
  const s = String(raw == null ? '' : raw).trim()
  if (!s) return null
  const direct = byId.get(s.toLowerCase()) || byEmoji.get(bare(s))
  if (direct && !(o && o.figure && !isFigure(direct))) return direct
  const chars = s.match(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu) || []
  for (const g of chars) { const p = byEmoji.get(bare(g)); if (p && !(o && o.figure && !isFigure(p))) return p }
  const words = tokens(s)
  // Two words as one first («летучая мышь», "hot dog"), then single words in order: the first noun names the thing.
  const pool = o && o.figure ? list.filter(isFigure) : list
  let first = null
  for (let i = 0; i < words.length; i++) {
    const two = i + 1 < words.length ? bestOf(pool, words[i] + words[i + 1]) : null
    if (two && two.score > words[i].length + 1) return two.row
    const one = byId.get(words[i]) && pool.includes(byId.get(words[i])) ? { row: byId.get(words[i]), score: 99 } : bestOf(pool, words[i])
    if (one && !first) first = one.row
    else if (one && first && !isFigure(first) && isFigure(one.row) && !/^[a-z]/.test(words[i])) first = first.kind === 'n' ? first : one.row
  }
  return first
}

// ---------- places ----------
const PLACES = [
  ['bedroom', 'спальн детскаякомн bedroom quarto'], ['room', 'комнат гостин квартир room apartment sala'], ['kitchen', 'кухн кулинар готов варк повар kitchen cooking cozinha'],
  ['lab', 'лаборатор стенд химич физик эксперимент опыт lab laboratory experiment laboratório'], ['school', 'школ класс урок учител school classroom escola aula'],
  ['office', 'офис кабинет работ office escritório'], ['shop', 'магазин лавк ларёк кафе ресторан бар рынок shop store cafe restaurant market loja mercado'],
  ['street', 'улиц двор город район street city town rua cidade'], ['park', 'парк поле луг полян ферм деревн трава park field meadow farm village campo fazenda'],
  ['forest', 'лес джунгл тайг чащ forest jungle woods floresta selva'], ['beach', 'пляж берег остров beach island praia ilha'], ['sea', 'море морск океан подвод аквариум sea ocean underwater mar oceano'],
  ['desert', 'пустын саванн песок desert savanna deserto'], ['snow', 'зим снег ледян северн winter snow ice inverno neve'], ['mountains', 'гор скал mountain montanha'],
  ['hell', 'ад ада аду аде преисподн огнен лав демон hell inferno lava'], ['dungeon', 'подземел пещер катакомб темниц шахт dungeon cave mine masmorra caverna'],
  ['castle', 'замок замк крепост дворец тронн castle palace castelo'], ['space', 'космос космич галактик планет space galaxy espaço'], ['night', 'ноч ночн night noite'],
  ['arena', 'арен ринг турнир стадион arena ring stadium estádio'], ['stage', 'сцен концерт театр stage concert theatre palco'], ['garage', 'гараж мастерск автосервис завод garage workshop factory garagem'],
].map(([id, w]) => ({ id, words: w.split(' ') }))
export const placeIds = () => PLACES.map((p) => p.id)
export function placeOf(raw) {
  const s = fold(raw).trim()
  if (!s) return null
  const same = PLACES.find((p) => p.id === s)
  if (same) return same.id
  // The main noun: the first one in ru («кухня ресторана»), the last one before "of / in / de" in en and pt ("restaurant kitchen").
  const hits = (part) => tokens(part).map((w) => bestOf(PLACES, w)).filter(Boolean).map((b) => b.row.id)
  for (const part of s.split(/\s+(?:of|in|at|with|do|da|de|no|na|com)\s+/)) { const h = hits(part); if (h.length) return /[а-я]/.test(part) ? h[0] : h[h.length - 1] }
  return null
}
