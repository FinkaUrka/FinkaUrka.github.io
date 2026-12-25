/*
 * look3d-beast-look.js: внешность и характер зверя кодом (look3d-human.js, look3d-beast-skel.js) из сида и опций.
 *
 *   beastKindOf('panther') -> 'cat'           // слово -> вид зверя или null
 *   beastLook(7, { kind: 'wolf' }, 'toon')    // поля как у personLook: colors, mask, height, gait, acts…
 * Опции сильнее сида: color (шерсть), belly (брюхо и грудь), muzzle (морда), maneColor (цвет гривы), mane (грива, ёрш), spikes (шипы по
 * хребту), tusks (клыки кабана), eye (цвет глаз), glow (глаза светятся), height (м до макушки), build (slim | heavy).
 * Цвета шерсти по частям: skin — голова, ноги, бока; top — спина; bottom — брюхо и грудь; pack — морда; shoes — лапы;
 * hair — грива, кончик хвоста, ёрш; horn — клыки и когти. Без DOM и three.
 */
import { seeded } from './look3d-human-look.js'
import { BEASTS, BEAST_KINDS, isBeast } from './look3d-beast-skel.js'

export { BEAST_KINDS, isBeast }
// Куски зверя (биты маски: у зверя своё тело, номера кусков людей ему не нужны).
export const BPIECE = { mane: 0, spikes: 1, tusks: 2, fangs: 3 }

const ALIAS = {
  dog: 'wolf', hound: 'wolf', husky: 'wolf', fox: 'wolf', hyena: 'wolf', jackal: 'wolf', warg: 'wolf', werewolf: 'wolf', coyote: 'wolf', beast: 'wolf',
  panther: 'cat', jaguar: 'cat', leopard: 'cat', tiger: 'cat', lion: 'cat', lynx: 'cat', puma: 'cat', cougar: 'cat', cheetah: 'cat', bigcat: 'cat',
  grizzly: 'bear', bruin: 'bear',
  hog: 'boar', pig: 'boar', warthog: 'boar', swine: 'boar',
}
/** Вид зверя по слову (wolf, dog, panther, bear, boar…) или null. */
export const beastKindOf = (k) => { const s = String(k || '').toLowerCase(); return isBeast(s) ? s : ALIAS[s] || null }

const pick = (r, list) => list[Math.floor(r() * list.length) % list.length]
const range = (r, a, b) => a + (b - a) * r()
// Окрас: [шерсть, спина, брюхо, морда, грива/кончик хвоста, лапы]. Реализм приглушённый, мульт ярче.
const COATS = {
  wolf: {
    real: [['#7d7468', '#57504a', '#c9bda8', '#d6cbb8', '#3a3632', '#6a6056'], ['#3a3836', '#262524', '#5a5550', '#4a4744', '#1a1a1a', '#2c2b2a'], ['#8a6a4a', '#5a4632', '#d8c4a4', '#e0d0b4', '#3a2a1e', '#6a5038'], ['#c8c4bc', '#a8a49c', '#ebe8e2', '#f2efe8', '#8a8680', '#b8b4ac']],
    toon: [['#8f95a3', '#6a7080', '#e4e2dc', '#f1eee6', '#4a4f5c', '#5a5f6c'], ['#4a4a58', '#33333f', '#8a8a96', '#9a9aa6', '#22222a', '#33333d'], ['#c8763a', '#a85a28', '#f4e2c8', '#fff0dc', '#6a3a1e', '#7a4a2a'], ['#e8e6e0', '#c4c8d4', '#ffffff', '#ffffff', '#9aa0b0', '#c0c4d0']],
  },
  cat: {
    real: [['#2a2a2e', '#1e1e22', '#3a3a3e', '#36363a', '#141416', '#202024'], ['#b88a46', '#9a6e34', '#e8d8b8', '#eadcc0', '#3a2a18', '#8a6a3a'], ['#c06a2a', '#9a4e1e', '#efe2cc', '#f2e8d6', '#2a1a10', '#8a4a20'], ['#a8987a', '#8a7a5e', '#e2d8c4', '#e8e0ce', '#4a3e30', '#7a6a52']],
    toon: [['#3a3448', '#2a2436', '#5a5268', '#6a6278', '#1a1622', '#2a2436'], ['#e8a83a', '#c88a24', '#fff0cc', '#fff6e0', '#5a3a18', '#c08a30'], ['#f07a2a', '#d05a14', '#fff2dc', '#ffffff', '#2a1a10', '#c05a1a'], ['#d8c8a0', '#b8a880', '#fff6e0', '#ffffff', '#6a5a40', '#b8a478']],
  },
  bear: {
    real: [['#4a3424', '#3a281a', '#5a4230', '#6a5038', '#2a1c12', '#2e2016'], ['#2a2420', '#1e1a16', '#3a322c', '#5a4a3c', '#141210', '#1c1814'], ['#7a5a3a', '#5e4428', '#8a6a48', '#a08060', '#3a2a1a', '#4a3424']],
    toon: [['#7a5234', '#5e3e26', '#a8784e', '#d8b088', '#3a2614', '#4a301c'], ['#3a3440', '#2a2430', '#5a5260', '#a89888', '#1a161e', '#24202a'], ['#a87a4a', '#8a5e34', '#d8b080', '#f0d4a8', '#5a3e22', '#6a4a2a']],
  },
  boar: {
    real: [['#4a3a2e', '#3a2c22', '#5a4a3c', '#6a5446', '#1e1814', '#2a221c'], ['#5a4e44', '#423a32', '#6a5e52', '#7a6a5c', '#2a2420', '#2a2622'], ['#6a4a32', '#4e3624', '#7a5a42', '#8a6a52', '#2a1c12', '#30221a']],
    toon: [['#8a5a3e', '#6a4028', '#b07a5a', '#d89a7a', '#3a2418', '#3a2a20'], ['#6a5a68', '#4e4250', '#8a7a88', '#c09aa8', '#2a222c', '#3a3038'], ['#a86a4a', '#844e34', '#c88a68', '#f0a890', '#4a2a1a', '#4a3226']],
  },
}
const EYES = { real: ['#c8a040', '#b08a2a', '#8a6a2a', '#d8b850'], toon: ['#ffcf3a', '#ff8a2a', '#7ad04a', '#ff4a3a'] }

// Характер движения: stride длина шага, bounce пружинистость, low (кошка крадётся), heavy (медведь, кабан — тяжело),
// tail (как висит хвост), look (оглядывается).
function gaitOf(kind, r) {
  const g = { stride: range(r, 0.92, 1.06), bounce: range(r, 0.85, 1.1), look: r() * 50, low: 0, heavy: 0, sway: 0 }
  if (kind === 'cat') { g.low = 0.6; g.stride *= 1.08; g.sway = 0.4 }
  if (kind === 'bear') { g.heavy = 1; g.sway = 1; g.stride *= 0.9 }
  if (kind === 'boar') { g.heavy = 0.5; g.bounce *= 1.2; g.stride *= 0.85 }
  return g
}
// Удары вида: что значит «атака» (attack) и «удар сверху» (slam), длительность приёмов, с.
export const BEAST_ACTS = {
  wolf: { attack: 'bite', slam: 'leap', bite: 0.5, leap: 0.85, swipe: 0.6 },
  cat: { attack: 'swipe', slam: 'leap', bite: 0.5, leap: 0.8, swipe: 0.55 },
  bear: { attack: 'swipe', slam: 'rear', bite: 0.6, swipe: 0.7, rear: 1.0, leap: 0.9 },
  boar: { attack: 'gore', slam: 'gore', gore: 0.6, bite: 0.5, leap: 0.85 },
}

/** Внешность зверя: kind (вид или слово), опции сильнее сида. */
export function beastLook(seed, o = {}, style = 'toon') {
  const kind = beastKindOf(o.kind) || 'wolf'
  const r = seeded((+seed || 0) * 11 + 5)
  const st = style === 'real' || style === 'neon' ? 'real' : 'toon'
  const coat = pick(r, COATS[kind][st])
  const [fur, back, belly, muzzle, mane, paws] = coat
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null)
  const c = {
    skin: hex(o.color) || hex(o.skin) || fur, top: hex(o.color) ? shadeHex(o.color, 0.8) : back, bottom: hex(o.belly) || belly,
    pack: hex(o.muzzle) || muzzle, hair: hex(o.maneColor) || (kind === 'boar' ? mane : shadeHex(hex(o.color) || fur, kind === 'cat' ? 0.72 : 0.85)), shoes: paws, eye: hex(o.eye) || pick(r, EYES[st]),
    horn: kind === 'boar' ? '#efe6cc' : st === 'real' ? '#e8e0cc' : '#ffffff', accent: '#ffffff', gear: '#2a2a2a', shell: '#5a4a3a', glow: hex(o.glow) || '#ffd23f',
  }
  let mask = 0
  const on = (name, yes) => { if (yes) mask |= 1 << BPIECE[name] }
  const chance = (key, p) => (o[key] !== undefined ? !!o[key] : r() < p)
  on('mane', chance('mane', kind === 'boar' ? 1 : kind === 'wolf' ? 0.3 : kind === 'bear' ? 0.25 : 0.1))
  on('spikes', chance('spikes', 0))
  on('tusks', kind === 'boar' && chance('tusks', 1))
  on('fangs', chance('fangs', kind === 'boar' ? 0 : 1))
  const D = BEASTS[kind]
  const height = +o.height > 0 ? +o.height : D.nominal * range(r, 0.95, 1.05)
  const fat = o.build === 'heavy' ? 1 : o.build === 'slim' ? 0 : range(r, 0, kind === 'bear' || kind === 'boar' ? 0.7 : 0.4)
  const fem = o.build === 'slim' ? 1 : o.build === 'heavy' ? 0 : range(r, 0, 0.5)
  return {
    seed, style, kind, body: kind, beast: true, fem, fat, height, age: 'adult', headK: 1, hold: '',
    colors: c, mask, neck: 9, sleeve: 0, pants: 0, torn: 0, rot: 0, blood: 0, glowK: o.glow ? 1 : 0,
    acts: BEAST_ACTS[kind], gait: gaitOf(kind, r),
  }
}
function shadeHex(h, k) {
  const n = parseInt(h.slice(1), 16)
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('')
}
export const beastHas = (lk, name) => !!(lk.mask & (1 << BPIECE[name]))
