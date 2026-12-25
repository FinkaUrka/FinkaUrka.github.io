/*
 * genre-fight-theme.js: тема движка «файтинг один на один» (genre-fight.js).
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, ростер бойцов (имя, вид, скорость,
 * сила, дальность, свои приёмы, своя связка), босс, арены, правила раундов, режимы, тексты, музыка, звуки.
 * normalizeTheme(raw) никогда не бросает: битое и пустое заменяет набором сеттинга и пишет замечания (warnings).
 * checkTheme(raw) то же для тестов и проверки агента. Без Phaser и DOM: тесты гоняют на голом node.
 * Чистка текста и пиксельных рисунков общая с «три в ряд» (genre-match3-theme.js).
 */
import { cleanText, cleanPix } from './genre-match3-theme.js'
import { SPECIALS, SLOTS, TYPES, KEYS, comboOk } from './genre-fight-moves.js'
import { cleanSounds } from './genre-sounds.js'
import { OUTFITS, HEADS, WEAPONS, SHIELDS } from './genre-fight-gear.js'

export { cleanText, cleanPix }
export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
export const MODES = ['ladder', 'versus', 'survival']
// Арены: что стоит на заднем плане (genre-fight-art.js) и какой пол.
export const ARENAS = ['dojo', 'street', 'temple', 'forest', 'castle', 'lab', 'ship', 'beach', 'cave', 'rooftop', 'ring', 'throne']
export const FLOORS = ['wood', 'stone', 'mat', 'asphalt', 'sand', 'metal', 'grass']
export const TIMES = ['day', 'dusk', 'night']
export const HAIR = ['spiky', 'bald', 'long', 'bun']
export const SOUND_KEYS = ['hit', 'heavy', 'block', 'whoosh', 'special', 'super', 'throw', 'stun', 'dash', 'jump', 'land', 'ko', 'round', 'fight', 'select', 'win', 'lose']

// Тексты по умолчанию; {n} {m} {name} подставляет движок. Без длинного тире.
export const TEXTS = {
  ru: {
    title: 'Арена бойцов', intro: 'Выбери бойца и пройди всех соперников', choose: 'Выбери бойца', p1: 'Игрок 1', p2: 'Игрок 2', cpu: 'Компьютер',
    ladder: 'Турнир', versus: 'Двое', survival: 'Выживание',
    ladderInfo: 'Соперник за соперником, в конце босс', versusInfo: 'Двое на одной клавиатуре или одном телефоне', survivalInfo: 'Сколько продержишься подряд',
    speed: 'Скорость', power: 'Сила', reach: 'Дальность', special: 'Приём', combo: 'Связка',
    round: 'Раунд {n}', final: 'Финальный раунд', fight: 'Бой!', ko: 'Нокаут!', perfect: 'Чистая победа!', timeup: 'Время!', draw: 'Ничья',
    wins: '{name} побеждает', youWin: 'Победа!', youLose: 'Поражение', next: 'Дальше', retry: 'Ещё раз', menu: 'В меню', go: 'В бой',
    foe: 'Соперник {n} из {m}', boss: 'Босс', beaten: 'Побеждено: {n} из {m}', winLadder: 'Все соперники повержены!', winSurvival: 'Ты выстоял до конца!', loseSurvival: 'Побеждено соперников: {n}',
    stun: 'Оглушён!', throw: 'Бросок!', counter: 'Контратака!', superReady: 'Супер готов!', superMove: 'Суперприём', score: 'Очки', vs: 'VS',
    keys: ['Стрелки или WASD: шаг, назад блок, вниз присед, вверх прыжок', 'J K: рука и нога, U I: сильные, L: приём, O: супер, H: бросок', '↓↘→ + рука: снаряд, →↓↘ + рука: апперкот, ↓↙← + нога: рывок, дважды вперёд: рывок'],
    duo: ['Игрок 1: WASD, F G удары, R T сильные, H приём, Y супер, Q бросок', 'Игрок 2: стрелки, < > удары, L ; сильные, / приём, \' супер, M бросок', 'Назад блок, дважды вперёд рывок'],
    touch: ['Джойстик: шаг, назад блок, вниз присед, вверх прыжок', 'Кнопки: удары, ✨ приём, ⚡ супер, 🤼 бросок', 'Дважды вперёд: рывок'],
    touch2: ['Телефон лёжа: каждый держит свою половину экрана', 'Стрелки: шаг и прыжок, кнопки: удары и приём', 'Назад блок, ⚡ супер при полной шкале'],
  },
  en: {
    title: 'Fighters Arena', intro: 'Pick a fighter and beat every rival', choose: 'Choose your fighter', p1: 'Player 1', p2: 'Player 2', cpu: 'CPU',
    ladder: 'Tournament', versus: 'Versus', survival: 'Survival',
    ladderInfo: 'Rival after rival, a boss at the end', versusInfo: 'Two players on one keyboard or one phone', survivalInfo: 'How long can you last in a row',
    speed: 'Speed', power: 'Power', reach: 'Reach', special: 'Move', combo: 'Combo',
    round: 'Round {n}', final: 'Final round', fight: 'Fight!', ko: 'K.O.', perfect: 'Perfect!', timeup: 'Time!', draw: 'Draw',
    wins: '{name} wins', youWin: 'You win!', youLose: 'You lose', next: 'Next', retry: 'Try again', menu: 'Menu', go: 'Fight',
    foe: 'Rival {n} of {m}', boss: 'Boss', beaten: 'Beaten: {n} of {m}', winLadder: 'Every rival is down!', winSurvival: 'You lasted to the end!', loseSurvival: 'Rivals beaten: {n}',
    stun: 'Dizzy!', throw: 'Throw!', counter: 'Counter!', superReady: 'Super ready!', superMove: 'Super move', score: 'Score', vs: 'VS',
    keys: ['Arrows or WASD: walk, back blocks, down crouches, up jumps', 'J K: punch and kick, U I: heavy, L: special, O: super, H: throw', '↓↘→ + punch: projectile, →↓↘ + punch: uppercut, ↓↙← + kick: rush, forward twice: dash'],
    duo: ['Player 1: WASD, F G hits, R T heavy, H special, Y super, Q throw', 'Player 2: arrows, < > hits, L ; heavy, / special, \' super, M throw', 'Back blocks, forward twice dashes'],
    touch: ['Stick: walk, back blocks, down crouches, up jumps', 'Buttons: hits, ✨ special, ⚡ super, 🤼 throw', 'Forward twice: dash'],
    touch2: ['Phone sideways: each player holds one half of the screen', 'Arrows: walk and jump, buttons: hits and special', 'Back blocks, ⚡ super when the bar is full'],
  },
  pt: {
    title: 'Arena de Lutadores', intro: 'Escolha um lutador e vença todos os rivais', choose: 'Escolha seu lutador', p1: 'Jogador 1', p2: 'Jogador 2', cpu: 'CPU',
    ladder: 'Torneio', versus: 'Duelo', survival: 'Sobrevivência',
    ladderInfo: 'Rival após rival, um chefe no final', versusInfo: 'Dois no mesmo teclado ou no mesmo celular', survivalInfo: 'Quanto tempo você aguenta seguido',
    speed: 'Velocidade', power: 'Força', reach: 'Alcance', special: 'Golpe', combo: 'Combo',
    round: 'Round {n}', final: 'Round final', fight: 'Lutem!', ko: 'K.O.', perfect: 'Perfeito!', timeup: 'Tempo!', draw: 'Empate',
    wins: '{name} vence', youWin: 'Vitória!', youLose: 'Derrota', next: 'Próximo', retry: 'De novo', menu: 'Menu', go: 'Lutar',
    foe: 'Rival {n} de {m}', boss: 'Chefe', beaten: 'Vencidos: {n} de {m}', winLadder: 'Todos os rivais caíram!', winSurvival: 'Você aguentou até o fim!', loseSurvival: 'Rivais vencidos: {n}',
    stun: 'Tonto!', throw: 'Arremesso!', counter: 'Contra-ataque!', superReady: 'Super pronto!', superMove: 'Supergolpe', score: 'Pontos', vs: 'VS',
    keys: ['Setas ou WASD: andar, trás defende, baixo agacha, cima pula', 'J K: soco e chute, U I: fortes, L: golpe, O: super, H: arremesso', '↓↘→ + soco: projétil, →↓↘ + soco: gancho, ↓↙← + chute: investida, frente duas vezes: avanço'],
    duo: ['Jogador 1: WASD, F G golpes, R T fortes, H golpe especial, Y super, Q arremesso', 'Jogador 2: setas, < > golpes, L ; fortes, / especial, \' super, M arremesso', 'Trás defende, frente duas vezes avança'],
    touch: ['Direcional: andar, trás defende, baixo agacha, cima pula', 'Botões: golpes, ✨ especial, ⚡ super, 🤼 arremesso', 'Frente duas vezes: avanço'],
    touch2: ['Celular deitado: cada jogador segura uma metade da tela', 'Setas: andar e pular, botões: golpes e especial', 'Trás defende, ⚡ super com a barra cheia'],
  },
}
// Ключи, которые тема может переписать своими словами.
export const TEXT_KEYS = ['intro', 'choose', 'fight', 'ko', 'perfect', 'boss', 'winLadder', 'winSurvival', 'youWin', 'youLose', 'ladder', 'versus', 'survival']

// Набор сеттинга: имена бойцов по языку, цвета вида, арены, музыка. Ростер по умолчанию: четыре разных типа.
const NAMES = { ru: ['Вихрь', 'Скала', 'Искра', 'Тень'], en: ['Gale', 'Boulder', 'Spark', 'Shade'], pt: ['Vento', 'Rocha', 'Faísca', 'Sombra'] }
const BOSS_NAME = { ru: 'Владыка', en: 'Overlord', pt: 'Soberano' }
const LOOKS = [
  { color: '#f3efe6', accent: '#d8343c', hair: '#1d1620', hairStyle: 'spiky' },
  { color: '#2e5a9c', pants: '#24477d', accent: '#f2b632', skin: '#d79a6c', hair: '#3a2416', hairStyle: 'bald', beard: true, build: 'heavy', band: false },
  { color: '#ffd23f', pants: '#3a3a48', accent: '#3fa7ff', skin: '#f1c39b', hair: '#e8562a', hairStyle: 'long' },
  { color: '#3a2d4f', pants: '#241b33', accent: '#b46cff', skin: '#c99a7a', hair: '#0f0c16', hairStyle: 'bun' },
]
const BOSS_LOOK = { color: '#5a1020', pants: '#2a0a12', accent: '#ffd23f', skin: '#b9866a', hair: '#f4f1ea', hairStyle: 'long', build: 'heavy', beard: true, band: false }
const KIT = {
  nature: { arenas: [['forest', 'grass', 'day'], ['beach', 'sand', 'dusk']], music: 'adventure' },
  medieval: { arenas: [['castle', 'stone', 'day'], ['throne', 'stone', 'night']], music: 'medieval' },
  fantasy: { arenas: [['temple', 'stone', 'dusk'], ['forest', 'grass', 'night']], music: 'epic' },
  cyberpunk: { arenas: [['street', 'asphalt', 'night'], ['rooftop', 'metal', 'night']], music: 'race' },
  retro: { arenas: [['street', 'asphalt', 'dusk'], ['ring', 'mat', 'night']], music: 'retro' },
  modern: { arenas: [['street', 'asphalt', 'day'], ['ring', 'mat', 'night']], music: 'hyper' },
  space: { arenas: [['lab', 'metal', 'night'], ['ship', 'metal', 'night']], music: 'space' },
  underwater: { arenas: [['cave', 'sand', 'day'], ['ship', 'wood', 'dusk']], music: 'adventure' },
  desert: { arenas: [['temple', 'sand', 'day'], ['throne', 'stone', 'dusk']], music: 'epic' },
}
const ARENA_NAME = {
  dojo: { ru: 'Додзё', en: 'Dojo', pt: 'Dojô' }, street: { ru: 'Улица', en: 'Street', pt: 'Rua' }, temple: { ru: 'Храм', en: 'Temple', pt: 'Templo' },
  forest: { ru: 'Лес', en: 'Forest', pt: 'Floresta' }, castle: { ru: 'Замок', en: 'Castle', pt: 'Castelo' }, lab: { ru: 'Лаборатория', en: 'Lab', pt: 'Laboratório' },
  ship: { ru: 'Палуба', en: 'Deck', pt: 'Convés' }, beach: { ru: 'Пляж', en: 'Beach', pt: 'Praia' }, cave: { ru: 'Пещера', en: 'Cave', pt: 'Caverna' },
  rooftop: { ru: 'Крыша', en: 'Rooftop', pt: 'Telhado' }, ring: { ru: 'Ринг', en: 'Ring', pt: 'Ringue' }, throne: { ru: 'Тронный зал', en: 'Throne hall', pt: 'Sala do trono' },
}
const ARENA_FLOOR = { dojo: 'mat', street: 'asphalt', temple: 'stone', forest: 'grass', castle: 'stone', lab: 'metal', ship: 'wood', beach: 'sand', cave: 'stone', rooftop: 'metal', ring: 'mat', throne: 'stone' }
const SPECIAL_NAME = {
  fireball: { ru: 'Огненный шар', en: 'Fireball', pt: 'Bola de fogo' }, bolt: { ru: 'Молния', en: 'Bolt', pt: 'Raio' }, orb: { ru: 'Сфера', en: 'Orb', pt: 'Orbe' },
  shuriken: { ru: 'Сюрикен', en: 'Shuriken', pt: 'Shuriken' }, uppercut: { ru: 'Апперкот', en: 'Uppercut', pt: 'Gancho' }, slam: { ru: 'Удар о землю', en: 'Ground slam', pt: 'Pancada' },
  flip: { ru: 'Сальто', en: 'Flip kick', pt: 'Mortal' }, rush: { ru: 'Рывок', en: 'Rush', pt: 'Investida' }, spin: { ru: 'Вихрь ног', en: 'Spin kick', pt: 'Pião' },
  charge: { ru: 'Таран', en: 'Charge', pt: 'Aríete' }, blink: { ru: 'Скачок', en: 'Blink', pt: 'Salto relâmpago' },
}
const COMBO_NAME = { ru: 'Связка', en: 'Chain', pt: 'Corrente' }
const TITLE_DASH = /[—–]/
const MAX_FIGHTERS = 16
// Вид бойца в 3D: наряд, голова, оружие, щит, пол. Не задано: движок угадывает по имени и приёмам (genre-fight-wear.js).
const WEAR = { outfit: OUTFITS, head: HEADS, weapon: WEAPONS, shield: SHIELDS, sex: ['male', 'female'] }

const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : undefined)

// Вид запасного бойца L.fighter: цвета #hex, причёска, сложение. Битое поле: по умолчанию и замечание.
const LOOK_COLORS = ['color', 'pants', 'skin', 'hair', 'accent', 'glove', 'boot']
function cleanLook(raw, def, warn, where) {
  const out = { ...def }
  if (raw === undefined) return out
  if (!isObj(raw)) { warn(where + ': an object is expected'); return out }
  for (const k of LOOK_COLORS) { const v = own(raw, k); if (v === undefined) continue; if (color(v)) out[k] = color(v); else warn(where + '.' + k + ': #hex expected') }
  const hs = own(raw, 'hairStyle')
  if (hs !== undefined) { if (pick(hs, HAIR)) out.hairStyle = hs; else warn(where + '.hairStyle: ' + HAIR.join(' ')) }
  const b = own(raw, 'build')
  if (b !== undefined) { if (b === 'heavy' || b === 'slim') out.build = b; else warn(where + '.build: slim heavy') }
  for (const k of ['band', 'beard']) { const v = own(raw, k); if (v !== undefined) out[k] = !!v }
  return out
}

// Свои приёмы: 1-3 вида из SPECIALS, не больше одного на место (снаряд, взлёт, рывок).
function cleanMoves(raw, def, warn, where) {
  if (raw === undefined) return def.slice()
  const list = Array.isArray(raw) ? raw : [raw]
  const out = [], used = new Set()
  for (const k of list.slice(0, 6)) {
    if (!pick(k, Object.keys(SPECIALS))) { warn(where + ': unknown "' + String(k).slice(0, 16) + '"'); continue }
    const slot = SPECIALS[k].slot
    if (used.has(slot)) { warn(where + ': "' + k + '" takes the ' + slot + ' slot twice'); continue }
    used.add(slot); out.push(k)
    if (out.length >= 3) break
  }
  if (!out.length) { warn(where + ': empty, defaults used'); return def.slice() }
  return out
}

// Своя связка: 3-4 нажатия, которые цепляются по правилам M.fighter (лёгкий в лёгкий или сильный, дальше приём).
function cleanCombo(raw, def, lang, warn, where) {
  if (raw === undefined) return { keys: def.slice(), name: COMBO_NAME[lang] }
  const o = Array.isArray(raw) ? { keys: raw } : isObj(raw) ? raw : null
  if (!o) { warn(where + ': a list of keys or { keys, name }'); return { keys: def.slice(), name: COMBO_NAME[lang] } }
  const keys = Array.isArray(o.keys) ? o.keys.slice(0, 5) : []
  const name = cleanText(o.name, 24) || COMBO_NAME[lang]
  if (keys.length < 3 || keys.length > 4 || !keys.every((k) => KEYS.includes(k))) { warn(where + '.keys: 3 or 4 of ' + KEYS.join(' ')); return { keys: def.slice(), name } }
  if (!comboOk(keys)) { warn(where + '.keys: light, then light or heavy, then sp or super'); return { keys: def.slice(), name } }
  return { keys, name }
}

function cleanFighter(raw, i, lang, warn, where, def) {
  const o = typeof raw === 'string' ? { name: raw } : isObj(raw) ? raw : null
  if (!o) { warn(where + ': skipped'); return null }
  const type = pick(o.type, TYPES) || (o.type !== undefined && warn(where + '.type: ' + TYPES.join(' ')), def.type)
  const base = TYPE_BASE[type]
  const stat = (k, a, b) => {
    const v = own(o, k)
    if (v === undefined) return base[k]
    if (typeof v !== 'number' || !isFinite(v) || v < a || v > b) warn(where + '.' + k + ': ' + a + ' to ' + b)
    return num(v, base[k], a, b)
  }
  const f = {
    name: cleanText(o.name, 18) || def.name, type,
    look: cleanLook(o.look, def.look, warn, where + '.look'),
    speed: stat('speed', 0.6, 1.5), power: stat('power', 0.6, 1.5), reach: stat('reach', 0.7, 1.4), hp: Math.round(stat('hp', 500, 2000)),
    moves: cleanMoves(o.moves, def.moves || base.moves, warn, where + '.moves'),
    special: cleanText(o.special, 24), combo: null,
    line: cleanText(o.line, 90), win: cleanText(o.win, 90),
  }
  for (const k of Object.keys(WEAR)) { const v = own(o, k); if (v === undefined) continue; if (pick(v, WEAR[k])) f[k] = v; else warn(where + '.' + k + ': ' + WEAR[k].join(' ')) }
  // Что во внешности задал автор: причёску и бороду запасного бойца 3D-вид на чужого не надевает.
  const lk = isObj(o.look) ? o.look : {}
  f.given = { hairStyle: own(lk, 'hairStyle') !== undefined || !o.name, beard: own(lk, 'beard') !== undefined || !o.name, build: own(lk, 'build') !== undefined || !o.name }
  if (!f.special) f.special = SPECIAL_NAME[f.moves[0]][lang]
  f.combo = cleanCombo(o.combo, base.combo, lang, warn, where + '.combo')
  // Свой рисунок бойца: art строками пикселей и pal (Golem.px); битый: вид look.
  if (o.art !== undefined) {
    const px = cleanPix(o.art, o.pal, warn, where + '.art')
    if (px) f.px = px; else warn(where + '.art: pixel rows with pal expected, default look used')
  }
  return f
}

// Типы бойцов: числа и приёмы по умолчанию (тема правит любое поле).
export const TYPE_BASE = {
  balanced: { speed: 1, power: 1, reach: 1, hp: 1000, moves: ['fireball', 'uppercut'], combo: ['lp', 'lp', 'hp', 'sp'] },
  rush: { speed: 1.25, power: 0.95, reach: 0.9, hp: 920, moves: ['rush', 'flip'], combo: ['lp', 'lk', 'hk', 'sp'] },
  zoner: { speed: 0.9, power: 0.95, reach: 1.15, hp: 950, moves: ['orb', 'uppercut'], combo: ['lk', 'hp', 'sp'] },
  grappler: { speed: 0.82, power: 1.15, reach: 1.05, hp: 1150, moves: ['charge', 'slam'], combo: ['lp', 'hp', 'sp'] },
}

function defaultFighter(i, lang) {
  const t = TYPES[i % TYPES.length]
  return { name: NAMES[lang][i % 4] + (i >= 4 ? ' ' + (Math.floor(i / 4) + 1) : ''), type: t, look: { ...LOOKS[i % LOOKS.length] }, moves: TYPE_BASE[t].moves }
}
function cleanRoster(raw, lang, warn) {
  const def = [0, 1, 2, 3].map((i) => defaultFighter(i, lang))
  const fallback = () => def.map((d, i) => cleanFighter({}, i, lang, () => {}, '', d))
  if (raw === undefined) return fallback()
  if (!Array.isArray(raw) || raw.length < 2) { warn('fighters: a list of 2 to 16 is expected, defaults used'); return fallback() }
  if (raw.length > MAX_FIGHTERS) warn('fighters: at most ' + MAX_FIGHTERS + ', the rest skipped')
  const out = []
  raw.slice(0, MAX_FIGHTERS).forEach((r, i) => { const f = cleanFighter(r, i, lang, warn, 'fighters[' + i + ']', defaultFighter(i, lang)); if (f) out.push(f) })
  while (out.length < 2) out.push(cleanFighter({}, out.length, lang, () => {}, '', defaultFighter(out.length, lang)))
  // Одинаковые имена путают меню и строки экрана: второе получает номер.
  const seen = new Map()
  for (const f of out) { const n = (seen.get(f.name) || 0) + 1; seen.set(f.name, n); if (n > 1) f.name = f.name.slice(0, 19 - String(n).length) + ' ' + n }
  return out
}
// Босс: свой боец с тремя приёмами (по одному на место), сильнее и крепче ростера.
function cleanBoss(raw, lang, warn) {
  const def = { name: BOSS_NAME[lang], type: 'balanced', look: { ...BOSS_LOOK }, moves: ['orb', 'slam', 'charge'] }
  if (raw !== undefined && !isObj(raw)) warn('boss: an object is expected')
  const o = isObj(raw) ? raw : {}
  const b = cleanFighter({ power: 1.2, hp: 1400, speed: 1.05, ...o }, 0, lang, warn, 'boss', def)
  // Пустые места босс добирает сам: у него все три вида приёмов.
  for (const slot of SLOTS) if (!b.moves.some((k) => SPECIALS[k].slot === slot)) b.moves.push(def.moves.find((k) => SPECIALS[k].slot === slot))
  b.boss = true
  return b
}

function cleanArenas(raw, kit, lang, warn) {
  const def = kit.arenas.map(([kind, floor, time]) => ({ name: ARENA_NAME[kind][lang], kind, floor, time, light: null }))
  if (raw === undefined) return def
  if (!Array.isArray(raw) || !raw.length) { warn('arenas: a list of 1 to 6 is expected, defaults used'); return def }
  const out = []
  raw.slice(0, 6).forEach((a, i) => {
    const o = typeof a === 'string' ? { kind: a } : isObj(a) ? a : null
    if (!o) return warn('arenas[' + i + ']: skipped')
    const kind = pick(o.kind, ARENAS) || (o.kind !== undefined && warn('arenas[' + i + '].kind: ' + ARENAS.join(' ')), def[i % def.length].kind)
    const floor = pick(o.floor, FLOORS) || (o.floor !== undefined && warn('arenas[' + i + '].floor: ' + FLOORS.join(' ')), ARENA_FLOOR[kind])
    const time = pick(o.time, TIMES) || (o.time !== undefined && warn('arenas[' + i + '].time: day dusk night'), def[i % def.length].time)
    const light = color(o.light) || (o.light !== undefined && warn('arenas[' + i + '].light: #hex expected'), null)
    out.push({ name: cleanText(o.name, 24) || ARENA_NAME[kind][lang], kind, floor, time, light })
  })
  return out.length ? out : def
}

// Правила раунда и режимов: побед в бою, секунд в раунде (0 без таймера), длина турнира с боссом, соперников в
// выживании и сколько здоровья возвращается между ними.
export const RULES = { rounds: [1, 3, 2], time: [20, 99, 60], ladder: [3, 8, 5], survival: [3, 12, 6], heal: [0, 1, 0.3] }
function cleanRules(raw, warn) {
  const out = {}
  const o = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('rules: an object is expected')
  for (const [k, [a, b, d]] of Object.entries(RULES)) {
    const v = own(o, k)
    if (k === 'time' && v === 0) { out.time = 0; continue }
    if (v !== undefined && (typeof v !== 'number' || !isFinite(v) || v < a || v > b)) warn('rules.' + k + ': ' + a + ' to ' + b + (k === 'time' ? ' or 0' : ''))
    out[k] = k === 'heal' ? num(v, d, a, b) : int(v, d, a, b)
  }
  return out
}

function keyList(raw, list, def, warn, where) {
  if (raw === undefined) return def.slice()
  if (!Array.isArray(raw)) { warn(where + ': a list is expected'); return def.slice() }
  const out = []
  for (const k of raw) { if (list.includes(k)) { if (!out.includes(k)) out.push(k) } else warn(where + ': unknown "' + String(k).slice(0, 20) + '"') }
  if (!out.length) { warn(where + ': empty, defaults used'); return def.slice() }
  return out
}

function normalize(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = pick(raw.lang, LANGS) || (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = pick(raw.style, STYLES) || (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = pick(raw.setting, SETTINGS) || (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'modern')
  const kit = KIT[setting], X = TEXTS[lang]
  const fighters = cleanRoster(raw.fighters, lang, warn)
  const boss = cleanBoss(raw.boss, lang, warn)
  const arenas = cleanArenas(raw.arenas, kit, lang, warn)
  const rules = cleanRules(raw.rules, warn)
  const modes = keyList(raw.modes, MODES, MODES, warn, 'modes')
  const difficulty = pick(raw.difficulty, ['easy', 'normal', 'hard']) || (raw.difficulty !== undefined && warn('difficulty: easy normal hard'), 'normal')
  const texts = { ...X }
  const tx = isObj(raw.texts) ? raw.texts : {}
  if (raw.texts !== undefined && !isObj(raw.texts)) warn('texts: an object is expected')
  for (const k of Object.keys(tx)) { if (!TEXT_KEYS.includes(k)) warn('texts.' + k.slice(0, 20) + ': unknown') }
  for (const k of TEXT_KEYS) if (own(tx, k) !== undefined) texts[k] = cleanText(tx[k], 90) || texts[k]
  const music = pick(raw.music, MOODS) || (/^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music))
  // Звук события: путь, список вариантов (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (!isObj(raw.sounds) && raw.sounds !== undefined) warn('sounds: an object is expected')
  const title = cleanText(raw.title, 60, true) || X.title
  if (typeof raw.title === 'string' && TITLE_DASH.test(raw.title)) warn('title: no long dash, a colon is used')
  const theme = {
    title, subtitle: cleanText(raw.subtitle, 90) || texts.intro, lang, style, setting, music, sounds,
    fighters, boss, arenas, rules, modes, difficulty, texts, seed: int(raw.seed, 7, 1, 1e6),
  }
  return { theme, warnings }
}

// Тема -> полная проверенная тема движка. Никогда не бросает: даже чужой объект с ловушками в полях.
export function normalizeTheme(raw) {
  try { return normalize(raw) } catch (e) {
    const r = normalize({})
    r.warnings.unshift('theme: unreadable (' + String(e && e.message).slice(0, 60) + '), defaults used')
    return r
  }
}
// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}
// Подстановка {n} {m} {name} в текст.
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))
export const specialName = (k, lang) => (SPECIAL_NAME[k] ? SPECIAL_NAME[k][lang] || SPECIAL_NAME[k].en : k)
