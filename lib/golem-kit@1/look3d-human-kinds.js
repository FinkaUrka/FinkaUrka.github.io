/*
 * look3d-human-kinds.js: монстры на скелете людей кодом (look3d-human.js): вид, тело, внешность и характер движения.
 *
 *   monsterLook(7, { kind: 'zombie' }, 'toon')   // как personLook, плюс kind, body, torn, rot, blood, glowK, acts
 *   kindOf('orc') -> 'brute'                     // слово -> вид (KINDS)
 *
 * Виды: human (человек), zombie (тело человека: рваная одежда, кожа в пятнах, кровь, шаркает с вытянутыми руками,
 * бросок), brute (чудище: мощный корпус и длинные руки, рога, когти, горб, хвост, панцирь, шипы, клыки), robot (робот
 * и андроид: броня, суставы, светящиеся глаза или визор, антенна), alien (пришелец: вытянутая голова, тонкие руки и
 * ноги, большие светящиеся глаза, светящиеся пятна), blob (слизень: студень на коротких ногах, глаза, шипы).
 * Звери на четырёх ногах — свой скелет и тело (look3d-beast-*.js), в той же толпе H: H.add({ kind: 'wolf' | 'cat' | 'bear' | 'boar' }).
 * Тело вида (геометрия и пропорции): body — human у человека и зомби (одна пачка с людьми), у остальных своё.
 * Опции сильнее сида: horns, claws, hump, tail, shell, spikes, tusks, antenna, android (true | false), torn, blood
 * (0..1), skin, color, pants, horn (цвет рогов и когтей), shell (цвет панциря), glow (цвет свечения), eye, height,
 * head (размер головы 0,75..1,4).
 * Без DOM и three.
 */
import { personLook, seeded, PIECE } from './look3d-human-look.js'

export const KINDS = ['human', 'zombie', 'brute', 'robot', 'alien', 'blob']
// Куски монстров (биты маски после кусков людей PIECE).
// helm — голова-шлем робота с визором (у андроида её нет: лицо android).
export const MPIECE = { horns: 12, claws: 13, hump: 14, tail: 15, shell: 16, spikes: 17, tusks: 18, antenna: 19, android: 20, helm: 22 }
export const MONSTER_PARTS = Object.keys(MPIECE)
// Тело вида: зомби в одной пачке с людьми.
export const BODY_OF = { human: 'human', zombie: 'human', brute: 'brute', robot: 'robot', alien: 'alien', blob: 'blob' }

const ALIAS = {
  person: 'human', civilian: 'human', soldier: 'human', armored: 'human', man: 'human', woman: 'human',
  undead: 'zombie', walker: 'zombie', ghoul: 'zombie', corpse: 'zombie',
  monster: 'brute', creature: 'brute', demon: 'brute', orc: 'brute', ogre: 'brute', troll: 'brute', giant: 'brute', mutant: 'brute', goblin: 'brute',
  android: 'robot', droid: 'robot', mech: 'robot', bot: 'robot', cyborg: 'robot', golem: 'robot',
  martian: 'alien', xeno: 'alien', grey: 'alien',
  slime: 'blob', jelly: 'blob', ooze: 'blob',
}
export const kindOf = (k) => { const s = String(k || '').toLowerCase(); return KINDS.includes(s) ? s : ALIAS[s] || 'human' }
export const isMonster = (k) => kindOf(k) !== 'human'

const pick = (r, list) => list[Math.floor(r() * list.length) % list.length]
const range = (r, a, b) => a + (b - a) * r()
const chance = (o, key, r, p) => (o[key] !== undefined ? !!o[key] : r() < p)

// Палитры видов по стилю (реализм приглушённый; остальные стили — мульт).
const PAL = {
  zombie: {
    skin: { real: ['#8d9a7c', '#9ba48c', '#7f8b6c', '#a4a08b', '#8b8e7d'], toon: ['#9fd07c', '#a9d48e', '#8fc46e', '#b6d99c', '#a2bb8c'] },
    eye: { real: ['#d9d3b4', '#c9c49a'], toon: ['#f5f2c0', '#ff5a4a'] },
  },
  brute: {
    // мульт темнее и злее (Дима 01.12: не «добрый огр»)
    skin: { real: ['#5f6b45', '#7a3d2e', '#5a4a40', '#6c6a58', '#4f5a62'], toon: ['#5e8a3a', '#a8402e', '#5e4686', '#6e5e3a', '#3a6e7a'] },
    horn: { real: ['#d9ccb0', '#3a302a', '#8a7a62'], toon: ['#f2e6c8', '#3a2e2a', '#e0c070'] },
    shell: { real: ['#4a3d30', '#3a4a3a', '#5a4a3a'], toon: ['#6a4a2e', '#3e6a4a', '#7a3a5a'] },
    glow: { real: ['#ffcf3a', '#ff4a2a'], toon: ['#ffe14a', '#ff3a2a', '#ff3a2a'] },
    bottom: { real: ['#3a3026', '#4a3e30', '#2c2a28'], toon: ['#6b4a2e', '#4a3a5a', '#3a4a2e'] },
  },
  alien: {
    skin: { real: ['#8f9a90', '#9ba1a8', '#7d8c7a', '#aaa49a'], toon: ['#8fd88a', '#9ab8ec', '#c4a0ea', '#7ad8c8', '#e0e0e6'] },
    glow: { real: ['#7affc8', '#5ad0ff'], toon: ['#5affb0', '#4ae0ff', '#ff6af0', '#c8ff4a'] },
  },
  robot: {
    paint: { real: ['#5a6068', '#8a8f96', '#3a3f46', '#6b5a3a', '#7a2f2a'], toon: ['#5a6fd8', '#e6e9ee', '#e0a030', '#d24a3a', '#3fae8a'] },
    metal: { real: ['#2a2d33', '#3a3a3e'], toon: ['#3a3f4c', '#2c2f38'] },
    glow: { real: ['#4af0ff', '#ff3a2a', '#ffd23f'], toon: ['#4af0ff', '#ff4a4a', '#7aff5a', '#ffd23f'] },
  },
  blob: {
    skin: { real: ['#6fae4a', '#8a5ab0', '#c86a8a', '#4aa8b0'], toon: ['#7fd860', '#b45cf0', '#ff7ab0', '#4ad0d8', '#ffb43a'] },
    glow: { real: ['#e8ff9a'], toon: ['#fff6a0', '#ffffff'] },
  },
}
const ps = (st) => (st === 'real' ? 'real' : 'toon')
// Цвет одежды зомби: грязнее и бледнее (смесь с серо-бурым).
function dirty(hex, k = 0.45) {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], d = [96, 88, 72]
  return '#' + c.map((v, i) => Math.round(v + (d[i] - v) * k).toString(16).padStart(2, '0')).join('')
}

// Характер движения вида (поверх походки людей, look3d-human-monster-motion.js). limp: волочит ногу limpS,
// reach: руки вперёд (зомби), wide: стойка шире, stiff: без дыхания и оглядки (робот), wobble: студень.
function gaitOf(kind, r, g) {
  if (kind === 'zombie') return { ...g, hunch: range(r, 0.22, 0.34), tilt: (r() < 0.5 ? -1 : 1) * range(r, 0.15, 0.35), swing: 0.25, stride: range(r, 0.7, 0.84), bounce: 0.55, limp: range(r, 0.6, 0.9), limpS: r() < 0.5 ? 0 : 1, reach: range(r, 0.65, 1), lurch: range(r, 0.7, 1.2) }
  if (kind === 'brute') return { ...g, hunch: range(r, 0.32, 0.44), swing: range(r, 1.1, 1.4), stride: range(r, 0.85, 0.95), bounce: 0.6, wide: 1.45, arms: 0.12 }
  if (kind === 'alien') return { ...g, hunch: range(r, 0, 0.08), swing: 0.45, stride: 1.08, bounce: 0.35, tilt: range(r, -0.2, 0.2), glide: 1 }
  if (kind === 'robot') return { ...g, hunch: 0, tilt: 0, swing: 0.7, stride: 1, bounce: 0.25, stiff: 1, arms: 0.05 }
  if (kind === 'blob') return { ...g, hunch: 0, tilt: 0, swing: 0.4, stride: 0.8, bounce: 2.2, wobble: 1 }
  return g
}
// Удары вида: что значит «атака» (attack) у монстра, длительность приёмов, с.
export const KIND_ACTS = {
  zombie: { attack: 'lunge', lunge: 0.9, claw: 0.6, slam: 1.0 },
  brute: { attack: 'claw', claw: 0.62, slam: 1.0 },
  alien: { attack: 'claw', claw: 0.5, slam: 0.9 },
  robot: { slam: 0.9 },
  blob: { attack: 'slam', slam: 0.7 },
}

/**
 * Внешность монстра (или человека) из сида и опций. kind: вид (kindOf). Возвращает поля personLook и kind, body,
 * torn, rot, blood, glowK, acts (KIND_ACTS вида).
 */
export function monsterLook(seed, o = {}, style = 'toon') {
  const kind = kindOf(o.kind)
  const human = { ...o, kind: o.kind === 'soldier' || o.kind === 'armored' ? 'soldier' : undefined }
  const r = seeded((+seed || 0) * 7 + 13)
  const st = ps(style)
  const P = PAL[kind]
  if (kind === 'human') return { ...personLook(seed, human, style), kind, body: 'human', torn: 0, rot: 0, blood: 0, glowK: 0, acts: null }
  // Монстрам по умолчанию без причёски (чудище, пришелец, робот, слизень), зомби с волосами.
  const base = personLook(seed, { ...human, hair: o.hair || (kind === 'zombie' ? undefined : 'bald'), beard: o.beard !== undefined ? o.beard : kind === 'zombie' ? undefined : false, backpack: o.backpack || false, cap: o.cap || false, helmet: o.helmet !== undefined ? o.helmet : kind === 'zombie' ? undefined : false }, style)
  const lk = { ...base, kind, body: BODY_OF[kind], torn: 0, rot: 0, blood: 0, glowK: 0, acts: KIND_ACTS[kind] || null, headK: 1, age: 'adult' }
  const c = { ...base.colors, horn: '#e8dcc0', shell: '#5a4a3a', glow: '#ffd23f' }
  let mask = base.mask
  const on = (name, yes) => { if (yes) mask |= 1 << MPIECE[name]; else mask &= ~(1 << MPIECE[name]) }
  if (kind === 'zombie') {
    c.skin = o.skin || pick(r, P.skin[st])
    c.eye = o.eye || pick(r, P.eye[st])
    if (!o.color) c.top = dirty(c.top)
    if (!o.pants) c.bottom = dirty(c.bottom, 0.35)
    lk.torn = clamp01(o.torn !== undefined ? +o.torn : range(r, 0.6, 1))
    lk.rot = range(r, 0.6, 1)
    lk.blood = clamp01(o.blood !== undefined ? +o.blood : st === 'real' ? range(r, 0.5, 0.9) : range(r, 0.25, 0.5))
    if (!(+o.height > 0)) lk.height = base.height * range(r, 0.97, 1.02)
  } else if (kind === 'brute') {
    c.skin = o.skin || o.color || pick(r, P.skin[st])
    c.horn = o.horn || pick(r, P.horn[st]); c.shell = o.shell || pick(r, P.shell[st]); c.glow = o.glow || o.eye || pick(r, P.glow[st])
    c.bottom = o.pants || pick(r, P.bottom[st])
    c.shoes = c.skin // босые ступни
    c.hair = shade(c.skin, 0.3) // брови тёмные
    const armor = o.top === 'armor'
    if (!armor) { c.top = c.skin; lk.neck = 0.24; lk.sleeve = 0; lk.top = 'none'; mask &= ~(1 << PIECE.jacket) }
    lk.bottom = o.bottom === 'pants' ? 'pants' : 'shorts'; lk.pants = lk.bottom === 'pants' ? 1 : 0.42
    mask &= ~(1 << PIECE.skirt)
    on('horns', chance(o, 'horns', r, 0.6)); on('claws', chance(o, 'claws', r, 0.75)); on('hump', chance(o, 'hump', r, 0.4))
    on('tail', chance(o, 'tail', r, 0.35)); on('shell', chance(o, 'shell', r, 0.22)); on('spikes', chance(o, 'spikes', r, 0.45)); on('tusks', chance(o, 'tusks', r, 0.75))
    lk.fem = o.gender ? base.fem : 0
    lk.fat = o.build ? base.fat : range(r, 0.15, 0.6)
    if (!(+o.height > 0)) lk.height = range(r, 1.95, 2.35)
  } else if (kind === 'alien') {
    c.skin = o.skin || o.color || pick(r, P.skin[st]); c.glow = o.glow || o.eye || pick(r, P.glow[st])
    // без одежды: кожа везде; top: 'suit' или цвет color при top — комбинезон
    if (o.top) { c.top = o.color || c.top; c.bottom = o.pants || c.top; lk.neck = 0.9; lk.sleeve = 0.97; lk.pants = 1 } else { lk.neck = -1; lk.sleeve = 0; lk.pants = 0; c.top = c.bottom = c.skin }
    mask &= ~(1 << PIECE.skirt) & ~(1 << PIECE.jacket)
    c.shoes = o.top ? c.top : c.skin
    on('claws', chance(o, 'claws', r, 0.3)); on('horns', chance(o, 'horns', r, 0.1)); on('spikes', chance(o, 'spikes', r, 0.15)); on('tail', chance(o, 'tail', r, 0.12))
    lk.glowK = 1
    lk.fat = 0
    if (!(+o.height > 0)) lk.height = r() < 0.35 ? range(r, 1.25, 1.5) : range(r, 1.7, 2.0)
  } else if (kind === 'robot') {
    c.top = o.color || pick(r, P.paint[st]); c.bottom = o.pants || c.top; c.gear = o.gear || pick(r, P.metal[st])
    c.glow = o.glow || o.eye || pick(r, P.glow[st]); c.accent = c.glow; c.skin = o.skin || (st === 'real' ? '#c4c8cd' : '#dfe2e7')
    mask = 0
    const android = chance(o, 'android', r, 0.3)
    on('antenna', chance(o, 'antenna', r, 0.3)); on('android', android); on('helm', !android)
    lk.glowK = 1; lk.fem = o.gender ? base.fem : 0
    if (!(+o.height > 0)) lk.height = range(r, 1.75, 2.05) * (o.build === 'heavy' ? 1.12 : 1)
  } else if (kind === 'blob') {
    c.skin = o.skin || o.color || pick(r, P.skin[st]); c.glow = o.glow || o.eye || pick(r, P.glow[st]); c.top = c.bottom = c.skin
    mask = 0
    on('spikes', chance(o, 'spikes', r, 0.25) || !!o.horns)
    lk.fem = 0; lk.fat = o.build === 'heavy' ? 1 : range(r, 0, 0.6)
    if (!(+o.height > 0)) lk.height = range(r, 1.0, 1.4)
  }
  if (+o.height > 0) lk.height = +o.height
  lk.colors = c
  lk.mask = mask
  lk.gait = gaitOf(kind, r, base.gait)
  return lk
}
function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : +x || 0 }
export const hasPart = (lk, name) => !!(lk.mask & (1 << MPIECE[name]))
// Темнее цвет '#rrggbb' в k раз (брови чудища).
function shade(hex, k) { const n = parseInt(String(hex).slice(1), 16) || 0; return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('') }
