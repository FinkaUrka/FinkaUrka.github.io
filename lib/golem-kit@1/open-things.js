// Things of the open kit (open.js) that the picture family has no file for: guns, a treasure chest, a potion, a video card, a portal...
// SVG strings in a 64x64 box with soft gradients, the same light as the pictures (from the upper left). Guns point right.
import { bestOf, tokens, fold } from './open-words.js'

const grad = (id, a, b, v) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (v ? 0 : 1) + '" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>'
const DEFS = '<defs>' + grad('ogm', '#8d93a8', '#4a4d63', 1) + grad('ogd', '#5f6278', '#2c2b3d', 1) + grad('ogw', '#d08a52', '#8a4a2c') + grad('ogy', '#ffdf6b', '#f09a1e') + grad('ogr', '#ff6b6b', '#c92a4e') + grad('ogb', '#6ec3ff', '#2b62e0') + grad('ogg', '#7ee29a', '#1f9a5c') + grad('ogp', '#c08aff', '#5f35d6') + '</defs>'
const r = (x, y, w, h, q, f, more) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + q + '" fill="' + f + '"' + (more || '') + '/>'
const p = (d, f, more) => '<path d="' + d + '" fill="' + f + '"' + (more || '') + '/>'
const c = (x, y, q, f, more) => '<circle cx="' + x + '" cy="' + y + '" r="' + q + '" fill="' + f + '"' + (more || '') + '/>'
const shine = (x, y, w, h) => r(x, y, w, h, h / 2, '#ffffff', ' opacity=".45"')

// id: [words, body, grip point of a hand (for weapons)]
const THINGS = {
  pistol: ['пистолет револьвер пушк ствол оруж pistol gun handgun revolver weapon pistola arma', r(10, 18, 46, 14, 4, 'url(#ogm)') + r(12, 30, 34, 6, 2, 'url(#ogd)') + p('M12 34h16l-4 20q-1 3-4 3h-8q-4 0-3-4Z', 'url(#ogw)') + p('M28 36h12q0 10-9 10h-5', 'none', ' stroke="#3a3a4e" stroke-width="3"') + r(52, 21, 7, 8, 2, '#3a3a4e') + shine(14, 20, 26, 3), [20, 46]],
  rifle: ['автомат винтовк калаш калашник rifle ak assault fuzil', r(2, 26, 16, 11, 3, 'url(#ogw)') + r(16, 23, 26, 12, 3, 'url(#ogm)') + r(40, 26, 14, 6, 2, 'url(#ogw)') + r(52, 27, 11, 4, 2, 'url(#ogd)') + p('M30 34h9q-1 11-9 17l-5-4q5-6 5-13Z', 'url(#ogd)') + p('M18 34h8l-3 13h-7Z', 'url(#ogw)') + r(22, 18, 12, 5, 2, 'url(#ogd)') + shine(18, 25, 20, 2.6), [21, 42]],
  shotgun: ['дробовик ружь shotgun espingarda', p('M2 28l16-3v9l-13 9Z', 'url(#ogw)') + r(17, 24, 15, 10, 3, 'url(#ogm)') + r(30, 24, 32, 4, 2, 'url(#ogd)') + r(30, 29, 29, 4, 2, 'url(#ogm)') + r(36, 28, 13, 7, 3, 'url(#ogw)') + p('M20 34h7l-3 8h-6Z', 'url(#ogw)') + shine(32, 25, 24, 1.8), [22, 38]],
  sniper: ['снайперк снайперскаявинт sniperrifle', p('M1 29l15-3v9l-12 7Z', 'url(#ogg)') + r(15, 25, 20, 9, 3, 'url(#ogg)') + r(34, 28, 29, 4, 2, 'url(#ogd)') + r(16, 16, 22, 7, 3.5, 'url(#ogd)') + r(20, 22, 3, 4, 0, '#3a3a4e') + r(31, 22, 3, 4, 0, '#3a3a4e') + c(37, 19.5, 2.6, '#8fd6ff') + r(26, 33, 6, 9, 1.5, 'url(#ogd)') + p('M17 34h7l-3 9h-6Z', 'url(#ogd)'), [19, 39]],
  smg: ['пулемет узи smg machinegun metralhadora', r(8, 22, 36, 13, 4, 'url(#ogm)') + r(43, 25, 17, 5, 2, 'url(#ogd)') + p('M16 34h10l-3 18h-9Z', 'url(#ogd)') + r(30, 34, 7, 20, 2, 'url(#ogd)') + shine(12, 24, 22, 3), [20, 44]],
  laser: ['бластер лазер blaster laser raygun', p('M6 24h34l8 5-8 7H6Z', 'url(#ogp)') + r(46, 26, 10, 7, 3.5, 'url(#ogb)') + c(58, 29.5, 4.5, '#9df0ff') + p('M12 35h12l-4 17q-1 3-4 3h-6q-4 0-3-4Z', 'url(#ogd)') + r(14, 18, 16, 6, 3, 'url(#ogb)') + shine(10, 26, 24, 3), [17, 46]],
  chest: ['сундук клад сокровищ ларец chest treasure baú tesouro', p('M8 30q0-18 14-18h20q14 0 14 18Z', 'url(#ogw)') + r(8, 29, 48, 25, 4, 'url(#ogw)') + r(8, 28, 48, 5, 1, '#5f3320') + r(14, 12, 6, 42, 1, 'url(#ogy)') + r(44, 12, 6, 42, 1, 'url(#ogy)') + r(26, 25, 12, 14, 3, 'url(#ogy)') + c(32, 31, 2.4, '#5f3320') + r(31, 31, 2, 5, 1, '#5f3320') + p('M22 17q10-4 20 0', 'none', ' stroke="#fff" stroke-opacity=".4" stroke-width="3" stroke-linecap="round"')],
  potion: ['зелье настойк бутыл potion elixir poção', p('M26 8h12v14q14 5 14 20a20 18 0 0 1-40 0q0-15 14-20Z', '#dff4ff', ' opacity=".75"') + p('M15 38q17-7 34 0a17 16 0 0 1-34 4Z', 'url(#ogp)') + c(25, 46, 3, '#e3ccff') + c(36, 42, 2.2, '#e3ccff') + c(33, 50, 1.8, '#e3ccff') + r(24, 4, 16, 8, 3, 'url(#ogw)') + p('M19 34q2-7 8-9', 'none', ' stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".9"')],
  gpu: ['видеокарт видюх gpu videocard graphicscard placadevídeo', r(4, 18, 56, 26, 4, 'url(#ogd)') + r(4, 18, 56, 6, 3, 'url(#ogg)') + c(20, 33, 9, '#1d1c2b') + c(44, 33, 9, '#1d1c2b') + [20, 44].map((x) => [0, 60, 120, 180, 240, 300].map((a) => '<path d="M' + x + ' 33q5-2 5-7" stroke="#8d93a8" stroke-width="2.6" fill="none" stroke-linecap="round" transform="rotate(' + a + ' ' + x + ' 33)"/>').join('')).join('') + r(10, 44, 30, 5, 1, 'url(#ogy)') + r(1, 14, 4, 36, 1.5, '#b9c0d0')],
  portal: ['портал телепорт portal teleport', '<ellipse cx="32" cy="32" rx="21" ry="29" fill="url(#ogp)"/><ellipse cx="32" cy="32" rx="15" ry="23" fill="url(#ogb)"/><ellipse cx="32" cy="32" rx="8" ry="15" fill="#c9f6ff"/>' + p('M18 22q8-12 20-8M46 42q-7 13-19 9', 'none', ' stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"')],
  spike: ['шип шипы колюч spike thorn espinho', p('M2 56L12 22 22 56ZM22 56L32 12 42 56ZM42 56L52 22 62 56Z', 'url(#ogm)') + p('M12 22l3 10-5 14ZM32 12l4 14-6 18ZM52 22l3 10-5 14Z', '#fff', ' opacity=".35"') + r(1, 53, 62, 6, 2, '#3a3a4e')],
  fireball: ['фаербол огненныйшар fireball boladefogo', p('M60 14Q44 10 30 16Q8 24 8 40a17 17 0 0 0 34 2Q44 30 60 14Z', 'url(#ogr)') + p('M50 18Q38 18 28 24Q14 31 14 41a11 11 0 0 0 22 1Q38 30 50 18Z', 'url(#ogy)') + c(25, 42, 6, '#fff3b8')],
  bullet: ['пуля пули патрон снаряд bullet ammo bala munição', p('M8 24h30q16 0 20 8q-4 8-20 8H8Z', 'url(#ogy)') + r(6, 22, 10, 20, 2, 'url(#ogw)') + shine(20, 27, 24, 3)],
  crate: ['деревянныйящик crate wooden caixote', r(6, 8, 52, 50, 4, 'url(#ogw)') + r(12, 14, 40, 38, 2, '#b06c40') + p('M14 16L50 50M50 16L14 50', 'none', ' stroke="#e0a468" stroke-width="7"') + r(6, 8, 52, 7, 3, '#e0a468') + r(6, 51, 52, 7, 3, '#a05c34')],
  pitchfork: ['вилы pitchfork forcado', r(29, 20, 6, 44, 3, '#7a4a2a') + p('M14 4q-2 18 8 20h20q10-2 8-20M32 2v24', 'none', ' stroke="#f2b02a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"'), [32, 46]],
  sack: ['мешок мешоч sack saco', p('M20 20q12 6 24 0q14 16 12 28q-2 10-24 10T8 48q-2-12 12-28Z', 'url(#ogw)') + p('M18 10q14 8 28 0l-4 11q-10 4-20 0Z', '#d9a066') + r(20, 18, 24, 5, 2.5, 'url(#ogy)')],
}

const rows = Object.keys(THINGS).map((id) => ({ id, words: THINGS[id][0].split(' ') }))
export const thingIds = () => rows.map((q) => q.id)
/** Full SVG of a thing or ''. */
export const thingSvg = (id) => (THINGS[id] ? '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">' + DEFS + THINGS[id][1] + '</svg>' : '')
/** The point of a weapon a hand holds, in 0..1 of the box, or null. */
export const gripOf = (id) => (THINGS[id] && THINGS[id][2] ? { x: THINGS[id][2][0] / 64, y: THINGS[id][2][1] / 64 } : null)
/** { id, score } for a phrase or null. */
export function thingOf(raw) {
  const s = fold(raw).trim()
  if (THINGS[s]) return { id: s, score: 99 }
  const words = tokens(s)
  for (let i = 0; i < words.length; i++) {
    const two = i + 1 < words.length ? bestOf(rows, words[i] + words[i + 1]) : null, one = bestOf(rows, words[i]), b = two && two.score > words[i].length + 1 ? two : one
    if (b) return { id: b.row.id, score: b.score, at: i }
  }
  return null
}
