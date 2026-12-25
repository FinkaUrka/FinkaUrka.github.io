/*
 * genre-match3-theme.js: тема движка «три в ряд с картой уровней» (genre-match3.js).
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, фишки, герой с репликами, карта,
 * цели и препятствия уровней, формы поля, предел ходов или времени, свои уровни, тексты, музыка, звуки.
 * normalizeTheme(raw) никогда не бросает: битое и пустое заменяет набором сеттинга и пишет замечания (warnings).
 * checkTheme(raw) то же для тестов и проверки агента. Без Phaser и DOM: тесты гоняют на голом node.
 */

import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
// Рисунки фишек: первые пять рисует look2d (gem heart star coin, monster из enemy), остальные genre-match3-art.js.
export const ARTS = ['gem', 'heart', 'star', 'coin', 'monster', 'candy', 'donut', 'drop', 'leaf', 'moon', 'shell', 'flower', 'crystal', 'block', 'orb', 'triangle', 'hexagon', 'apple', 'fish', 'planet', 'bolt', 'clover', 'cookie']
// Предметы, которые надо спустить вниз поля.
export const ITEMS = ['chest', 'key', 'acorn', 'cherry', 'egg', 'pearl', 'crown', 'potion']
export const GOALS = ['score', 'collect', 'ice', 'jelly', 'crate', 'drop']
export const OBSTACLES = ['ice', 'crate', 'chain', 'jelly']
// Формы поля (genre-match3-levels.js), у своего уровня ещё board: строки клеток.
export const SHAPES = ['rect', 'wide', 'tall', 'diamond', 'cross', 'hourglass', 'heart', 'ring', 'arch', 'stairs', 'twin']
export const HEROES = ['hero', 'monster', 'ship']
export const LIMITS = ['moves', 'time', 'mix']
export const CRATES = ['crate', 'rock', 'metal']
export const SOUND_KEYS = ['swap', 'bad', 'match', 'combo', 'line', 'bomb', 'color', 'ice', 'crate', 'chain', 'jelly', 'drop', 'shuffle', 'step', 'star', 'win', 'lose']
// Цель уровня -> какое препятствие ей нужно на поле.
export const GOAL_NEEDS = { ice: 'ice', jelly: 'jelly', crate: 'crate' }

// Тексты по умолчанию; {n} {name} {m} подставляет движок.
export const TEXTS = {
  ru: {
    level: 'Уровень {n}', moves: 'Ходы', time: 'Время', score: 'Очки', goals: 'Цели', stars: 'Звёзды', best: 'Лучшее',
    play: 'Играть', next: 'Дальше', retry: 'Ещё раз', map: 'К карте', replay: 'Переиграть',
    intro: 'Собирай ряды и веди героя по дороге', win: 'Дорога пройдена', cleared: 'Уровень пройден', outMoves: 'Ходы кончились', outTime: 'Время вышло',
    noMoves: 'Ходов нет, перемешиваю', finish: 'Финиш', total: 'Звёзд: {n} из {m}', bonus: 'Бонус',
    g_score: 'Набери {n} очков', g_collect: 'Собери {n}', g_ice: 'Разбей лёд: {n}', g_jelly: 'Очисти желе: {n}', g_crate: 'Разбей ящики: {n}', g_drop: 'Спусти вниз: {name}, {n}',
    ice: 'Лёд', jelly: 'Желе', crate: 'Ящики', chain: 'Цепи',
    keys: ['Перетащи фишку к соседней или нажми две подряд', 'Стрелки: рамка, пробел: взять, стрелка: поменять, H: подсказка', 'Четыре в ряд, угол и пять дают особые фишки'],
    touch: ['Проведи пальцем по фишке к соседней', 'Или коснись двух соседних фишек подряд, 💡 подсказка', 'Четыре в ряд, угол и пять дают особые фишки'],
    cheers: ['Отлично!', 'Здорово!', 'Супер!', 'Вот это да!', 'Красота!'],
  },
  en: {
    level: 'Level {n}', moves: 'Moves', time: 'Time', score: 'Score', goals: 'Goals', stars: 'Stars', best: 'Best',
    play: 'Play', next: 'Next', retry: 'Try again', map: 'To the map', replay: 'Replay',
    intro: 'Match rows and lead the hero down the road', win: 'The road is complete', cleared: 'Level complete', outMoves: 'Out of moves', outTime: 'Time is up',
    noMoves: 'No moves left, shuffling', finish: 'Finish', total: 'Stars: {n} of {m}', bonus: 'Bonus',
    g_score: 'Score {n} points', g_collect: 'Collect {n}', g_ice: 'Break the ice: {n}', g_jelly: 'Clear the jelly: {n}', g_crate: 'Break the crates: {n}', g_drop: 'Bring down: {name}, {n}',
    ice: 'Ice', jelly: 'Jelly', crate: 'Crates', chain: 'Chains',
    keys: ['Drag a piece to its neighbour or click two in a row', 'Arrows: frame, Space: pick, arrow: swap, H: hint', 'Four in a row, a corner and five make special pieces'],
    touch: ['Swipe a piece toward its neighbour', 'Or tap two neighbouring pieces in a row, 💡 hint', 'Four in a row, a corner and five make special pieces'],
    cheers: ['Great!', 'Sweet!', 'Awesome!', 'Wow!', 'Brilliant!'],
  },
  pt: {
    level: 'Nível {n}', moves: 'Jogadas', time: 'Tempo', score: 'Pontos', goals: 'Metas', stars: 'Estrelas', best: 'Recorde',
    play: 'Jogar', next: 'Próximo', retry: 'De novo', map: 'Ao mapa', replay: 'Jogar de novo',
    intro: 'Combine fileiras e leve o herói pela estrada', win: 'A estrada foi vencida', cleared: 'Nível concluído', outMoves: 'Acabaram as jogadas', outTime: 'O tempo acabou',
    noMoves: 'Sem jogadas, embaralhando', finish: 'Chegada', total: 'Estrelas: {n} de {m}', bonus: 'Bônus',
    g_score: 'Faça {n} pontos', g_collect: 'Junte {n}', g_ice: 'Quebre o gelo: {n}', g_jelly: 'Limpe a geleia: {n}', g_crate: 'Quebre as caixas: {n}', g_drop: 'Leve para baixo: {name}, {n}',
    ice: 'Gelo', jelly: 'Geleia', crate: 'Caixas', chain: 'Correntes',
    keys: ['Arraste uma peça até a vizinha ou clique em duas seguidas', 'Setas: moldura, espaço: pegar, seta: trocar, H: dica', 'Quatro em fila, um canto e cinco dão peças especiais'],
    touch: ['Deslize a peça até a vizinha', 'Ou toque em duas peças vizinhas seguidas, 💡 dica', 'Quatro em fila, um canto e cinco dão peças especiais'],
    cheers: ['Ótimo!', 'Que doce!', 'Incrível!', 'Uau!', 'Perfeito!'],
  },
}
// Ключи, которые тема может переписать своими словами.
const TEXT_KEYS = ['intro', 'win', 'cleared', 'outMoves', 'outTime', 'noMoves', 'finish', 'ice', 'jelly', 'crate', 'chain']
const LINES = {
  ru: ['Ну что, в путь? Первая остановка рядом.', 'Дорога вьётся дальше, не отставай.', 'Чувствую, впереди что-то интересное.', 'Половина пути позади!', 'Становится труднее, но мы справимся.', 'Ещё немного, и покажется цель.', 'Почти дошли, соберись!', 'Последний рывок!', 'Дальше вместе, шаг за шагом.', 'Тут хитро, присмотрись к полю.', 'Ты играешь всё лучше.', 'Финиш совсем близко!'],
  en: ['Ready to go? The first stop is near.', 'The road winds on, keep up.', 'I sense something exciting ahead.', 'Halfway there!', 'It gets harder, but we can do it.', 'A little more and we will see the goal.', 'Almost there, focus!', 'The final push!', 'Onward together, step by step.', 'This one is tricky, study the board.', 'You are getting better and better.', 'The finish is so close!'],
  pt: ['Vamos? A primeira parada está perto.', 'A estrada continua, não fique para trás.', 'Sinto algo emocionante adiante.', 'Metade do caminho!', 'Fica mais difícil, mas nós conseguimos.', 'Mais um pouco e veremos o destino.', 'Quase lá, concentração!', 'O último esforço!', 'Juntos, passo a passo.', 'Este é difícil, olhe bem o tabuleiro.', 'Você joga cada vez melhor.', 'A chegada está pertinho!'],
}
const WIN_LINE = { ru: 'Мы дошли! Спасибо, без тебя никак.', en: 'We made it! Could not have done it without you.', pt: 'Conseguimos! Sem você não daria.' }
const LOSE_LINE = { ru: 'Не беда, попробуем ещё раз.', en: 'No worries, let us try again.', pt: 'Tudo bem, vamos tentar de novo.' }
const HERO_NAME = { ru: 'Герой', en: 'Hero', pt: 'Herói' }

// Набор сеттинга: фишки [рисунок, цвет], герой, предмет, вид ящиков, препятствия, цвет желе.
const C6 = ['#ff5a6e', '#3fa7ff', '#5ccf54', '#ffd23f', '#b46cff', '#ff9a3c']
const KIT = {
  nature: { tiles: ['leaf', 'flower', 'apple', 'drop', 'clover', 'star'], hero: { kind: 'hero', color: '#f0a55a', ears: 'round' }, item: 'acorn', crate: 'crate', obstacles: ['jelly', 'crate', 'chain', 'ice'] },
  medieval: { tiles: ['coin', 'gem', 'heart', 'star', 'clover', 'orb'], hero: { kind: 'hero', color: '#c98a4b', ears: 'round', helmet: true, weapon: 'sword' }, item: 'crown', crate: 'crate', obstacles: ['crate', 'chain', 'ice', 'jelly'] },
  fantasy: { tiles: ['gem', 'heart', 'star', 'crystal', 'moon', 'flower'], hero: { kind: 'hero', color: '#f29ad0', ears: 'pointy' }, item: 'potion', crate: 'crate', obstacles: ['jelly', 'ice', 'chain', 'crate'] },
  cyberpunk: { tiles: ['bolt', 'hexagon', 'triangle', 'orb', 'block', 'crystal'], hero: { kind: 'monster', color: '#22e8ff' }, item: 'key', crate: 'metal', obstacles: ['chain', 'crate', 'ice', 'jelly'] },
  retro: { tiles: ['triangle', 'block', 'orb', 'star', 'heart', 'bolt'], hero: { kind: 'ship', color: '#ff8fb1' }, item: 'crown', crate: 'metal', obstacles: ['crate', 'chain', 'jelly', 'ice'] },
  modern: { tiles: ['candy', 'donut', 'cookie', 'heart', 'star', 'drop'], hero: { kind: 'hero', color: '#f0a55a', ears: 'long' }, item: 'cherry', crate: 'crate', obstacles: ['jelly', 'crate', 'ice', 'chain'] },
  space: { tiles: ['planet', 'crystal', 'star', 'bolt', 'orb', 'moon'], hero: { kind: 'ship', color: '#5ff3ff' }, item: 'egg', crate: 'rock', obstacles: ['ice', 'crate', 'chain', 'jelly'] },
  underwater: { tiles: ['shell', 'fish', 'drop', 'star', 'gem', 'orb'], hero: { kind: 'monster', color: '#ff7b8f' }, item: 'pearl', crate: 'rock', obstacles: ['jelly', 'crate', 'chain', 'ice'] },
  desert: { tiles: ['gem', 'coin', 'star', 'moon', 'drop', 'leaf'], hero: { kind: 'hero', color: '#e0b070', ears: 'pointy' }, item: 'chest', crate: 'rock', obstacles: ['crate', 'ice', 'chain', 'jelly'] },
}
const MUSIC = { nature: 'adventure', medieval: 'medieval', fantasy: 'adventure', cyberpunk: 'race', retro: 'retro', modern: 'hyper', space: 'space', underwater: 'adventure', desert: 'adventure' }
const TITLE = { ru: 'Дорога три в ряд', en: 'Match Road', pt: 'Estrada dos Trios' }

const DASH = /\s*[—–]\s*/g
const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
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
// Список ключей из набора: без повторов и чужих, пустой и битый -> def (с замечанием).
function keyList(raw, list, def, warn, where) {
  if (raw === undefined) return def.slice()
  if (!Array.isArray(raw)) { warn(where + ': a list is expected'); return def.slice() }
  const out = []
  for (const k of raw) { if (list.includes(k)) { if (!out.includes(k)) out.push(k) } else warn(where + ': unknown "' + String(k).slice(0, 20) + '"') }
  if (!out.length) { warn(where + ': empty, defaults used'); return def.slice() }
  return out
}

// Свой рисунок (фишка, герой, предмет): art строками пикселей (. и пробел пусто, остальное буквы палитры) и
// pal { буква: '#hex' }. Рисует genre-match3-art.js через Golem.px в стиле темы. Битый: null и замечание, тогда
// вид по умолчанию. { rows, pal, main } (main: самый частый цвет, для искр и вспышек).
export function cleanPix(rows, pal, warn, where) {
  if (!Array.isArray(rows)) return null
  if (rows.length < 4 || rows.length > 24 || !rows.every((r) => typeof r === 'string')) { warn(where + ': 4 to 24 rows of pixels'); return null }
  const w = Math.max(...rows.map((r) => r.length))
  if (w < 4 || w > 24) { warn(where + ': rows 4 to 24 pixels wide'); return null }
  const p = {}, pw = where.replace(/\.?art$/, '') + (where.endsWith('art') ? '.pal' : ' pal')
  if (isObj(pal)) {
    for (const [k, v] of Object.entries(pal).slice(0, 24)) {
      if (k.length === 1 && k !== '.' && k !== ' ' && color(v)) p[k] = color(v)
      else warn(pw + '.' + String(k).slice(0, 4) + ': one letter to a #hex colour')
    }
  } else warn(pw + ': { letter: #hex } expected')
  const n = {}, unknown = new Set()
  const out = rows.map((r) => r.padEnd(w, '.').split('').map((ch) => {
    if (ch === '.' || ch === ' ') return '.'
    if (own(p, ch)) { n[ch] = (n[ch] || 0) + 1; return ch }
    unknown.add(ch)
    return '.'
  }).join(''))
  if (unknown.size) warn(where + ': no colour in pal for "' + [...unknown].slice(0, 6).join('') + '"')
  const lit = Object.values(n).reduce((a, k) => a + k, 0)
  if (lit < 6) { warn(where + ': too few coloured pixels'); return null }
  const main = p[Object.keys(n).sort((a, b) => n[b] - n[a])[0]]
  return { rows: out, pal: p, main }
}

function cleanTiles(raw, kit, warn) {
  const def = kit.tiles.map((art, i) => ({ art, color: C6[i], name: '' }))
  if (raw === undefined) return def
  if (!Array.isArray(raw) || raw.length < 3) { warn('tiles: a list of 3 to 6 is expected, defaults used'); return def }
  const out = []
  raw.slice(0, 6).forEach((t, i) => {
    const o = typeof t === 'string' ? { art: t } : isObj(t) ? t : null
    if (!o) return warn('tiles[' + i + ']: skipped')
    // Свой рисунок фишки: art строками пикселей и pal; битый: рисунок набора на этом месте.
    const px = Array.isArray(o.art) ? cleanPix(o.art, o.pal, warn, 'tiles[' + i + '].art') : null
    if (Array.isArray(o.art) && !px) warn('tiles[' + i + '].art: default look used')
    const art = px ? def[i].art : pick(o.art, ARTS) || (o.art !== undefined && !Array.isArray(o.art) && warn('tiles[' + i + '].art: unknown "' + String(o.art).slice(0, 16) + '"'), def[i].art)
    const tile = { art, color: color(o.color) || (o.color !== undefined && warn('tiles[' + i + '].color: #hex expected'), px ? px.main : C6[i]), name: cleanText(o.name, 20) }
    if (px) tile.px = px
    out.push(tile)
  })
  while (out.length < 4) out.push(def[out.length])
  return out
}

function cleanHero(raw, kit, lang, warn) {
  const h = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('hero: an object is expected')
  const lk = isObj(h.look) ? h.look : {}
  const kind = pick(h.kind, HEROES) || (h.kind !== undefined && warn('hero.kind: hero monster ship'), kit.hero.kind)
  const look = { color: color(lk.color) || color(h.color) || kit.hero.color }
  if (kind === 'hero') {
    look.ears = pick(lk.ears, ['round', 'pointy', 'long', 'none']) || kit.hero.ears || 'round'
    if (lk.helmet !== undefined ? lk.helmet : kit.hero.helmet) look.helmet = color(lk.helmet) || true
    const wp = lk.weapon !== undefined ? lk.weapon : kit.hero.weapon
    if (wp === 'sword') look.weapon = 'sword'
  }
  if (kind === 'monster') look.horns = !!lk.horns
  const lines = Array.isArray(h.lines) ? h.lines.map((s) => cleanText(s, 110)).filter(Boolean).slice(0, 12) : []
  if (h.lines !== undefined && !Array.isArray(h.lines)) warn('hero.lines: a list of strings is expected')
  const cheers = Array.isArray(h.cheers) ? h.cheers.map((s) => cleanText(s, 24)).filter(Boolean).slice(0, 8) : []
  // Свой рисунок героя: art строками пикселей и pal (карта, окна, портрет); битый: герой kind и look.
  const px = h.art !== undefined ? cleanPix(h.art, h.pal, warn, 'hero.art') : null
  if (h.art !== undefined && !px) warn('hero.art: pixel rows with pal expected, default look used')
  const out = {
    name: cleanText(h.name, 24) || HERO_NAME[lang], kind, look,
    lines: lines.length ? lines : LINES[lang].slice(), win: cleanText(h.win, 110) || WIN_LINE[lang], lose: cleanText(h.lose, 110) || LOSE_LINE[lang],
    cheers: cheers.length ? cheers : TEXTS[lang].cheers.slice(),
  }
  if (px) out.px = px
  return out
}

// Доска своего уровня: строки из знаков. . клетка, _ дыра, i и I лёд в 1 и 2 слоя, c и C ящик в 1 и 2 удара,
// l цепь, j и J желе в 1 и 2 слоя, d предмет, который надо спустить.
const BOARD_CH = /^[._iIcCljJd]+$/
function cleanBoard(raw, warn, where) {
  if (raw === undefined) return null
  if (!Array.isArray(raw) || raw.length < 5 || raw.length > 9 || !raw.every((r) => typeof r === 'string')) { warn(where + ': 5 to 9 strings expected'); return null }
  const w = Math.max(...raw.map((r) => r.length))
  if (w < 5 || w > 9 || !raw.every((r) => BOARD_CH.test(r.replace(/ /g, '_')))) { warn(where + ': rows of 5 to 9 cells from . _ i I c C l j J d'); return null }
  const rows = raw.map((r) => r.replace(/ /g, '_').padEnd(w, '_'))
  if (rows.join('').replace(/_/g, '').length < 20) { warn(where + ': too few cells'); return null }
  return rows
}

function cleanGoal(g, i, j, tiles, warn) {
  const where = 'levels[' + i + '].goals[' + j + ']'
  if (!isObj(g)) { warn(where + ': skipped'); return null }
  const kind = pick(g.kind, GOALS)
  if (!kind) { warn(where + '.kind: score collect ice jelly crate drop'); return null }
  const out = { kind }
  if (g.n !== undefined) out.n = int(g.n, 10, 1, kind === 'score' ? 200000 : 80)
  if (kind === 'collect') out.tile = int(g.tile, 0, 0, tiles.length - 1)
  return out
}

function cleanLevels(raw, tiles, warn) {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) { warn('levels: a list is expected'); return [] }
  return raw.slice(0, 12).map((l, i) => {
    if (l === null || l === undefined) return null
    if (!isObj(l)) { warn('levels[' + i + ']: skipped'); return null }
    const out = {}
    if (l.goals !== undefined) {
      const gs = (Array.isArray(l.goals) ? l.goals : [l.goals]).slice(0, 2).map((g, j) => cleanGoal(g, i, j, tiles, warn)).filter(Boolean)
      if (gs.length) out.goals = gs
    }
    if (l.moves !== undefined) out.moves = int(l.moves, 20, 5, 60)
    if (l.time !== undefined) out.time = int(l.time, 90, 20, 300)
    if (l.shape !== undefined) { if (SHAPES.includes(l.shape)) out.shape = l.shape; else warn('levels[' + i + '].shape: unknown') }
    if (l.colors !== undefined) out.colors = int(l.colors, 5, 3, tiles.length)
    if (l.obstacles !== undefined) out.obstacles = keyList(l.obstacles, OBSTACLES, [], warn, 'levels[' + i + '].obstacles')
    const b = cleanBoard(l.board, warn, 'levels[' + i + '].board')
    if (b) out.board = b
    const line = cleanText(l.line, 110)
    if (line) out.line = line
    return out
  })
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = pick(raw.lang, LANGS) || (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = pick(raw.style, STYLES) || (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = pick(raw.setting, SETTINGS) || (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'fantasy')
  const kit = KIT[setting]
  const tiles = cleanTiles(raw.tiles, kit, warn)
  const hero = cleanHero(raw.hero, kit, lang, warn)
  const mp = isObj(raw.map) ? raw.map : {}
  if (raw.map !== undefined && !isObj(raw.map)) warn('map: an object is expected')
  const map = { levels: int(mp.levels, 8, 6, 12), finish: cleanText(mp.finish, 30), road: color(mp.road) || null }
  if (mp.levels !== undefined && (typeof mp.levels !== 'number' || mp.levels < 6 || mp.levels > 12)) warn('map.levels: 6 to 12')
  let obstacles = keyList(raw.obstacles, OBSTACLES, kit.obstacles, warn, 'obstacles')
  const goals = keyList(raw.goals, GOALS, ['collect', 'score', ...obstacles.filter((o) => o !== 'chain'), 'drop'], warn, 'goals')
  // Цель на лёд, желе, ящики сама приносит своё препятствие.
  for (const g of goals) if (GOAL_NEEDS[g] && !obstacles.includes(GOAL_NEEDS[g])) obstacles = obstacles.concat(GOAL_NEEDS[g])
  const shapes = keyList(raw.shapes, SHAPES, ['rect', 'diamond', 'heart', 'cross', 'ring', 'hourglass', 'arch', 'twin', 'stairs', 'wide', 'tall'], warn, 'shapes')
  const limit = pick(raw.limit, LIMITS) || (raw.limit !== undefined && warn('limit: moves time mix'), 'moves')
  const difficulty = pick(raw.difficulty, ['easy', 'normal', 'hard']) || (raw.difficulty !== undefined && warn('difficulty: easy normal hard'), 'normal')
  const dr = isObj(raw.drop) ? raw.drop : {}
  if (raw.drop !== undefined && !isObj(raw.drop)) warn('drop: an object is expected')
  // Предмет: готовый рисунок по имени или свой (art строками пикселей и pal); битый: предмет сеттинга.
  const dpx = Array.isArray(dr.art) ? cleanPix(dr.art, dr.pal, warn, 'drop.art') : null
  if (Array.isArray(dr.art) && !dpx) warn('drop.art: default look used')
  const drop = { art: pick(dr.art, ITEMS) || (dr.art !== undefined && !Array.isArray(dr.art) && warn('drop.art: chest key acorn cherry egg pearl crown potion'), kit.item), name: cleanText(dr.name, 24) }
  if (dpx) drop.px = dpx
  const texts = { ...TEXTS[lang] }
  const tx = isObj(raw.texts) ? raw.texts : {}
  if (raw.texts !== undefined && !isObj(raw.texts)) warn('texts: an object is expected')
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 120) || texts[k]
  if (!drop.name) drop.name = { chest: { ru: 'сундук', en: 'chest', pt: 'baú' }, key: { ru: 'ключ', en: 'key', pt: 'chave' }, acorn: { ru: 'жёлудь', en: 'acorn', pt: 'bolota' }, cherry: { ru: 'вишня', en: 'cherry', pt: 'cereja' }, egg: { ru: 'яйцо', en: 'egg', pt: 'ovo' }, pearl: { ru: 'жемчужина', en: 'pearl', pt: 'pérola' }, crown: { ru: 'корона', en: 'crown', pt: 'coroa' }, potion: { ru: 'зелье', en: 'potion', pt: 'poção' } }[drop.art][lang]
  if (!map.finish) map.finish = texts.finish
  const music = pick(raw.music, MOODS) || (/^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), MUSIC[setting]))
  // Звук события: путь, список вариантов (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (!isObj(raw.sounds) && raw.sounds !== undefined) warn('sounds: an object is expected')
  const theme = {
    title: cleanText(raw.title, 60, true) || TITLE[lang], subtitle: cleanText(raw.subtitle, 90), lang, style, setting, music, sounds,
    tiles, hero, map, goals, obstacles, shapes, limit, difficulty, drop,
    crate: pick(raw.crate, CRATES) || (raw.crate !== undefined && warn('crate: crate rock metal'), kit.crate),
    jelly: color(raw.jelly) || '#ff7ad9',
    levels: cleanLevels(raw.levels, tiles, warn), texts,
    seed: int(raw.seed, 7, 1, 1e6),
  }
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

// Подстановка {n} {name} {m} в текст.
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))
// Подпись цели: «Собери 20 (Леденец)».
export function goalText(T, g) {
  const X = T.texts
  const name = g.kind === 'collect' ? (T.tiles[g.tile] && T.tiles[g.tile].name) || '' : g.kind === 'drop' ? T.drop.name : ''
  const s = fill(X['g_' + g.kind], { n: g.n, name })
  return g.kind === 'collect' && name ? s + ' ' + name : s
}
