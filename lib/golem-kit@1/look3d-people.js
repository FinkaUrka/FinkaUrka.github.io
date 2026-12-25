/*
 * look3d-people.js: люди для L.character (look3d-hero.js): человек, в броне, робот.
 *
 * Без вида L.character раньше давал пухлого зверька с круглыми ушами (look3d-hero.js, вид
 * creature), и герой игры выходил «медвежонком». Теперь по умолчанию человек: кожа, волосы,
 * одежда цвета color, штаны, обувь; телосложение build. Здесь только детали (P) и размеры;
 * склейку, суставы и анимацию делает look3d-hero.js тем же каркасом, что у зверька.
 *
 *   kind: 'human' (по умолчанию) | 'armored' (латы, шлем) | 'robot' | 'creature' (прежний зверёк)
 *   build: 'slim' | 'normal' | 'strong' | 'heavy' | 'small' (ребёнок, гном)
 *   skin, hair (цвет), hairStyle: 'short' | 'long' | 'ponytail' | 'bun' | 'spiky' | 'bald', beard,
 *   color (одежда, у брони накидка и плюмаж, у робота краска), pants, boot
 *   helmet: true | цвет | 'steel' 'knight' 'kettle' 'cap' 'hat' 'hood' 'visor' 'horned'; false у брони без шлема
 * Без DOM и three: тесты гоняют под node.
 */
import { P, mix, shade } from './look3d-base.js'

const INKY = '#1d1530'
const STEEL = '#c3cbd8', DARK = '#454a57', STRAW = '#c9a15e', HORN = '#f3ead8', OLIVE = '#5d6b3a'
const SKIN = '#f1c39b', HAIR = '#4a3123', BOOT = '#3b2c22', CLOTH = '#4a7fc8'
// Сеттинги, где броня и шлем «на эпоху» это скафандр со светящимся стеклом.
const SCIFI = { space: 1, cyberpunk: 1, retro: 1, underwater: 1 }

// Телосложение: h рост, w ширина, l толщина рук и ног, head голова; chest грудь, belly живот.
export const BUILDS = {
  normal: { h: 1, w: 1, l: 1, head: 1 },
  slim: { h: 1.04, w: 0.84, l: 0.8, head: 0.97 },
  strong: { h: 1.05, w: 1.16, l: 1.28, head: 0.96, chest: 1 },
  heavy: { h: 0.98, w: 1.24, l: 1.2, head: 1, belly: 1 },
  small: { h: 0.74, w: 0.9, l: 0.9, head: 1.1 },
}
export const KINDS = ['human', 'armored', 'robot', 'creature']
export const HAIR_STYLES = ['short', 'long', 'ponytail', 'bun', 'spiky', 'bald']
export const HELMET_KINDS = ['steel', 'knight', 'kettle', 'cap', 'hat', 'hood', 'visor', 'horned']
// Слова, которыми вид могут назвать по-другому.
const KIND_ALIAS = { person: 'human', man: 'human', woman: 'human', people: 'human', knight: 'armored', armor: 'armored', armour: 'armored', soldier: 'armored', android: 'robot', mech: 'robot', bot: 'robot', animal: 'creature', beast: 'creature', pet: 'creature' }

// Вид персонажа по опциям. Явный kind главнее; без него: shape 'blob' слайм, звериные уши, хвост
// или shape 'round' прежний зверёк (старые игры остаются как были), иначе человек.
export function kindOf(o = {}) {
  const k = KIND_ALIAS[o.kind] || o.kind
  if (k === 'blob' || o.shape === 'blob') return 'blob'
  if (KINDS.includes(k)) return k
  if (o.shape === 'round' || o.tail || o.ears === 'round' || o.ears === 'pointy' || o.ears === 'long') return 'creature'
  return 'human'
}

// Шлем по опции: цвет ('#...') это прежний стальной купол этого цвета; true шлем эпохи сеттинга.
function helmetKind(o, kind, setting) {
  const h = o.helmet
  if (h === false || h === 'none') return null
  if (typeof h === 'string' && HELMET_KINDS.includes(h)) return h
  if (typeof h === 'string' && h === 'helmet') return SCIFI[setting] ? 'visor' : setting === 'modern' ? 'army' : 'steel'
  if (kind === 'armored' && h === undefined) return SCIFI[setting] ? 'visor' : 'knight'
  if (h === true) return SCIFI[setting] ? 'visor' : setting === 'modern' ? 'army' : 'steel'
  if (typeof h === 'string') return 'steel'
  return null
}

// Детали головы относительно шеи (голова качается вокруг неё). c центр головы, R радиус.
function headParts(o, kind, f, setting) {
  const { c, R } = f, out = [], eyes = []
  const skin = o.skin || SKIN, hair = o.hair || HAIR, glow = o.glow
  const helm = helmetKind(o, kind, setting)
  const plume = o.plume || (kind === 'armored' ? o.color || o.accent : o.accent)
  if (kind === 'robot') {
    const paint = o.color || '#9aa8c0'
    out.push(P('box', paint, [R * 0.95, R * 0.86, R * 0.86], [0, c, 0]), P('flat', DARK, [R * 0.74, R * 0.3, 0.02], [0, c + 0.02, -R * 0.85]))
    for (const y of [-0.09, -0.12]) out.push(P('flat', shade(paint, -0.3), [0.07, 0.007, 0.01], [0, c + y, -R * 0.87]))
    for (const s of [-1, 1]) {
      out.push(P('cyl', DARK, [0.05, 0.025, 0.05], [s * R * 0.97, c, 0], [0, 0, Math.PI / 2]))
      eyes.push(P('flat', glow, [0.045, 0.022, 0.01], [s * 0.075, c + 0.02, -R * 0.89], null, 1))
    }
    out.push(P('cyl', DARK, [0.012, 0.07, 0.012], [0, c + R * 0.86 + 0.07, 0]), P('ball', glow, [0.035, 0.035, 0.035], [0, c + R * 0.86 + 0.16, 0], null, 1))
    return { out, eyes, eyeY: c + 0.02 }
  }
  const covered = helm === 'knight' || helm === 'visor'
  out.push(P('ball', skin, [R, R * 1.06, R * 0.98], [0, c, 0]))
  if (!covered) {
    // лицо: уши, нос, рот, брови; глаза отдельным мешем (моргают)
    for (const s of [-1, 1]) {
      if (o.ears === 'pointy') out.push(P('cone', skin, [0.035, 0.09, 0.025], [s * (R + 0.03), c + 0.04, 0.02], [0, 0, -s * 1.1]))
      else out.push(P('ball', skin, [0.035, 0.055, 0.03], [s * R * 0.98, c - 0.01, 0.01]))
      out.push(P('flat', o.beard || o.hairStyle === 'bald' ? shade(hair, -0.1) : hair, [0.045, 0.012, 0.012], [s * 0.09, c + 0.085, -R * 0.93], [0, 0, o.angry ? s * 0.38 : -s * 0.08]))
      eyes.push(P('ball', INKY, [0.033, 0.046, 0.025], [s * 0.09, c + 0.01, -R * 0.9]))
      eyes.push(P('ball', '#ffffff', [0.012, 0.014, 0.01], [s * 0.09 + 0.012, c + 0.028, -R * 0.9 - 0.022], null, 1))
    }
    out.push(P('ball', shade(skin, -0.07), [0.028, 0.038, 0.03], [0, c - 0.045, -R * 0.98]))
    if (o.beard) out.push(P('ball', o.beard === true ? hair : o.beard, [R * 0.74, R * 0.5, R * 0.52], [0, c - R * 0.62, -R * 0.52]))
    else if (o.angry) out.push(P('flat', '#8c4038', [0.04, 0.008, 0.01], [0, c - 0.11, -R * 0.88]))
    else out.push(P('smile', '#8c4038', [0.038, 0.03, 0.02], [0, c - 0.11, -R * 0.88]))
  }
  // волосы: под шлемом только то, что ниже него (хвост, длинные)
  const style = HAIR_STYLES.includes(o.hairStyle) ? o.hairStyle : 'short'
  if (!helm && style !== 'bald') {
    out.push(P('dome', hair, [R * 1.07, R * 1.12, R * 1.08], [0, c + 0.01, 0.012], [0.42, 0, 0]), P('ball', hair, [R * 1.03, R * 0.95, R * 0.82], [0, c + 0.01, R * 0.28]))
    if (style === 'spiky') for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; out.push(P('cone', hair, [0.06, 0.1, 0.06], [Math.sin(a) * R * 0.7, c + R * 1.02, Math.cos(a) * R * 0.25 - 0.02], [-0.3, 0, -a * 0.7])) }
    if (style === 'bun') out.push(P('ball', hair, [0.1, 0.09, 0.1], [0, c + R * 0.98, R * 0.45]))
  }
  if (style === 'long') out.push(P('ball', hair, [R * 0.95, R * 1.3, R * 0.45], [0, c - R * 0.55, R * 0.58]))
  if (style === 'ponytail') out.push(P('ball', hair, [0.06, 0.16, 0.06], [0, c - 0.08, R + 0.07], [0.5, 0, 0]), P('cyl', o.accent, [0.035, 0.02, 0.035], [0, c + 0.04, R + 0.02], [0.5, 0, 0]))
  // шлемы
  const top = c + R * 1.06
  if (helm === 'steel' || helm === 'horned' || helm === 'army') {
    const m = helm === 'army' ? mix(o.color || OLIVE, OLIVE, 0.75) : typeof o.helmet === 'string' && o.helmet[0] === '#' ? o.helmet : STEEL
    out.push(P('dome', m, [R * 1.14, R * 1.16, R * 1.14], [0, c + 0.01, 0]), P('torus', shade(m, -0.15), [R * 1.12, R * 1.12, R * 0.6], [0, c + 0.01, 0], [Math.PI / 2, 0, 0]))
    if (helm === 'steel') out.push(P('flat', shade(m, -0.1), [0.016, 0.065, 0.015], [0, c - 0.01, -R * 1.12]))
    if (helm === 'steel' && !o.horns) out.push(P('ball', plume, [0.04, 0.1, 0.13], [0, top + 0.07, 0.03]))
    if (helm === 'horned') for (const s of [-1, 1]) out.push(P('cone', HORN, [0.04, 0.11, 0.04], [s * R * 0.95, c + R * 0.7, 0], [0, 0, -s * 0.7]))
  } else if (helm === 'knight') {
    out.push(P('ball', STEEL, [R * 1.15, R * 1.2, R * 1.15], [0, c, 0]), P('flat', INKY, [R * 0.62, 0.016, 0.02], [0, c + 0.03, -R * 1.13]))
    out.push(P('flat', INKY, [0.012, 0.05, 0.02], [0, c - 0.05, -R * 1.12]), P('cyl', shade(STEEL, -0.15), [R * 1.17, 0.02, R * 1.17], [0, c - 0.06, 0]))
    if (!o.horns) out.push(P('ball', plume, [0.05, 0.14, 0.16], [0, top + 0.1, 0.06]))
  } else if (helm === 'kettle') {
    const m = mix(o.color || STEEL, STEEL, 0.6)
    out.push(P('dome', m, [R * 1.1, R * 0.9, R * 1.1], [0, c + 0.04, 0]), P('cyl', shade(STEEL, -0.18), [R * 1.65, 0.012, R * 1.65], [0, c + 0.04, 0]))
  } else if (helm === 'cap') {
    const m = o.color || o.accent
    out.push(P('dome', m, [R * 1.06, R * 0.78, R * 1.06], [0, c + 0.05, 0.01]), P('flat', shade(m, -0.25), [0.11, 0.01, 0.09], [0, c + 0.06, -R * 1.1]))
  } else if (helm === 'hat') {
    out.push(P('cyl', STRAW, [R * 1.75, 0.012, R * 1.75], [0, c + 0.1, 0]), P('cyl', shade(STRAW, -0.12), [R * 0.8, 0.09, R * 0.8], [0, c + 0.18, 0]))
  } else if (helm === 'hood') {
    const m = shade(o.color || '#5a4a6a', -0.3)
    out.push(P('dome', m, [R * 1.22, R * 1.25, R * 1.25], [0, c - 0.01, 0.02], [0.5, 0, 0]), P('ball', m, [R * 1.05, R * 0.9, R * 0.8], [0, c - R * 0.6, R * 0.4]))
  } else if (helm === 'visor') {
    const m = mix(o.color || STEEL, '#ffffff', 0.55)
    out.push(P('ball', m, [R * 1.2, R * 1.2, R * 1.2], [0, c, 0]), P('ball', glow, [R * 0.8, R * 0.42, R * 0.4], [0, c + 0.01, -R * 0.88], null, 1))
  }
  if (o.horns && helm !== 'horned') for (const s of [-1, 1]) out.push(P('cone', HORN, [0.04, 0.11, 0.04], [s * R * 0.8, c + R * 0.95, 0], [0, 0, -s * 0.6]))
  if (o.crown) {
    const y = c + R * (helm ? 1.2 : 1.12)
    out.push(P('cyl', o.accent, [0.14, 0.04, 0.14], [0, y, 0], null, 0.3))
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; out.push(P('cone', o.accent, [0.032, 0.055, 0.032], [Math.cos(a) * 0.115, y + 0.09, Math.sin(a) * 0.115], null, 0.3)) }
  }
  return { out, eyes, eyeY: c + 0.01 }
}

// Тело, руки и ноги. Руки и ноги: детали относительно сустава (плечо, бедро); s сторона.
function bodyParts(o, kind, f, setting) {
  const { w, l, h, hip, sh, B } = f
  const skin = o.skin || SKIN, sci = SCIFI[setting]
  const robot = kind === 'robot', armored = kind === 'armored'
  const cloth = o.color || (armored ? '#c43b3b' : CLOTH)
  const plate = armored ? (sci ? mix(cloth, '#e8ecf4', 0.62) : STEEL) : null
  const shirt = robot ? o.color || '#9aa8c0' : armored ? plate : cloth
  const pants = robot ? DARK : armored ? shade(plate, -0.12) : o.pants || mix(cloth, '#2a2d3a', 0.65)
  const boot = robot ? DARK : armored ? shade(plate, -0.3) : o.boot || BOOT
  const hand = robot ? DARK : armored ? shade(plate, -0.2) : skin
  const body = []
  if (robot) {
    body.push(P('box', shirt, [0.22 * w, 0.22 * h, 0.16 * w], [0, hip + 0.26 * h, 0]), P('box', DARK, [0.17 * w, 0.07, 0.12 * w], [0, hip + 0.01, 0]))
    body.push(P('flat', DARK, [0.1, 0.07, 0.01], [0, hip + 0.3 * h, -0.162 * w]), P('ball', o.glow, [0.025, 0.025, 0.025], [0.04, hip + 0.3 * h, -0.172 * w], null, 1))
    body.push(P('cyl', DARK, [0.05, 0.05, 0.05], [0, sh + 0.04, 0]))
  } else {
    body.push(P('ball', shirt, [0.24 * w, 0.27 * h, 0.165 * w], [0, hip + 0.24 * h, 0]), P('ball', shirt, [0.27 * w, 0.12, 0.16 * w], [0, sh - 0.04, 0]))
    body.push(P('ball', pants, [0.2 * w, 0.12, 0.15 * w], [0, hip + 0.02, 0]))
    if (B.chest) body.push(P('ball', shirt, [0.25 * w, 0.15, 0.17 * w], [0, hip + 0.36 * h, -0.015]))
    if (B.belly) body.push(P('ball', shirt, [0.23 * w, 0.2, 0.2 * w], [0, hip + 0.17 * h, -0.04]))
    const beltY = hip + 0.1 * h
    body.push(P('cyl', armored ? shade(plate, -0.35) : '#3a2a22', [0.212 * w, 0.03, (B.belly ? 0.2 : 0.152) * w], [0, beltY, B.belly ? -0.02 : 0]), P('flat', o.accent, [0.035, 0.025, 0.01], [0, beltY, -(B.belly ? 0.225 : 0.157) * w], null, 0.2))
    // накидка рыцаря цвета color поверх лат
    if (armored) body.push(P('box', cloth, [0.15 * w, 0.22 * h, 0.012], [0, hip + 0.18 * h, -(B.belly ? 0.235 : 0.168) * w]), P('flat', o.accent, [0.05, 0.05, 0.01], [0, hip + 0.28 * h, -(B.belly ? 0.25 : 0.182) * w], [0, 0, Math.PI / 4], 0.2))
    body.push(P('cyl', armored ? shade(plate, -0.1) : skin, [0.065, 0.06, 0.065], [0, sh + 0.04, 0]))
  }
  const legs = [-1, 1].map((s) => robot
    ? [P('cyl', DARK, [0.045 * l, hip * 0.42, 0.045 * l], [0, -hip * 0.42, 0]), P('box', shirt, [0.075 * l, 0.11 * h, 0.08 * l], [0, -hip * 0.62, -0.005]), P('box', DARK, [0.085 * l, 0.045, 0.13 * l], [0, -hip + 0.045, -0.035])]
    : [P('ball', pants, [0.085 * l, hip * 0.47, 0.09 * l], [0, -hip * 0.45, 0]), P('ball', boot, [0.09 * l, 0.07, 0.14 * l], [0, -hip + 0.07, -0.035])].concat(armored ? [P('ball', shade(plate, 0.08), [0.075 * l, 0.06, 0.07 * l], [0, -hip * 0.5, -0.06 * l])] : []))
  const arms = [-1, 1].map((s) => robot
    ? [P('ball', DARK, [0.075 * l, 0.075 * l, 0.075 * l], [0, 0, 0]), P('cyl', DARK, [0.04 * l, 0.2 * h, 0.04 * l], [s * 0.01, -0.2 * h, 0]), P('box', shirt, [0.055 * l, 0.1 * h, 0.06 * l], [s * 0.02, -0.3 * h, 0]), P('ball', hand, [0.055, 0.055, 0.055], [s * 0.025, -0.44 * h, 0])]
    : [P('ball', shirt, [0.07 * l, 0.22 * h, 0.07 * l], [s * 0.015, -0.2 * h, 0], [0, 0, s * 0.08]), P('ball', hand, [0.06 * l, 0.065, 0.06 * l], [s * 0.03, -0.44 * h, 0])].concat(armored ? [P('ball', shade(plate, 0.05), [0.11 * l, 0.085, 0.11 * l], [s * 0.01, 0.0, 0])] : []))
  return { body, legs, arms }
}

// Человек, в броне или робот по частям: { body, head, eyes, legs, arms } детали и размеры каркаса.
export function personParts(o, kind = 'human', setting) {
  const B = BUILDS[o.build] || BUILDS.normal
  const h = B.h, w = B.w, l = B.l
  const hip = 0.54 * h, sh = hip + 0.44 * h
  const R = 0.25 * B.head * (kind === 'robot' ? 1.02 : 1)
  const neck = sh + 0.03
  const c = sh + 0.05 + R * 1.08 - neck
  const f = { B, h, w, l, hip, sh, R, c }
  const hd = headParts(o, kind, f, setting)
  const bd = bodyParts(o, kind, f, setting)
  return {
    ...bd, head: hd.out, eyes: hd.eyes,
    hip, legX: 0.115 * w, shoulder: sh, armX: 0.25 * w + 0.05 * l, neck,
    // кисть правой руки от плеча; там оружие
    hand: [0.03, -0.45 * h, -0.02],
    eyeY: hd.eyeY, top: neck + c + R * 1.06,
    cape: { at: [0, sh - 0.02, 0.165 * w + (B.belly ? 0.04 : 0.02)], w: 0.24 * w, len: 0.38 * h },
    shield: [-0.1, -0.3 * h, -0.05],
    gear: B.h < 0.9 ? 0.82 : 1,
  }
}
