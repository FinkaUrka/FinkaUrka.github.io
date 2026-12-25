/*
 * look3d-hero.js: персонаж из примитивов для look3d.js и его анимации.
 *
 * По умолчанию человек (look3d-people.js: человек, в броне, робот, телосложение build). Вид creature,
 * звериные уши или хвост: пухлый «чиби»-зверёк (большое тело и голова, глаза с бликами, щёки, уши);
 * shape 'blob': слайм. Рога, шлем, корона, плащ, щит и оружие у всех.
 * Анимации считаются кодом (без файлов): idle, run, attack, hit, cheer, die; в воздухе
 * поза прыжка сама, при приземлении сжатие. Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'
import { CLAY_SQUASH } from './look3d-clay.js'
import { P, mix, shade, ownMaterial } from './look3d-parts.js'
import { kindOf, personParts } from './look3d-people.js'

const METAL = '#bcc6d8'
const INKY = '#1d1530'
const IRON = '#4a4f5c', DARKGUN = '#2f3340'

// Части головы: лицо, уши, рога, шлем, корона. Голова: шар радиуса 0.46 с центром на высоте 1.12.
function headPieces(o, main, belly) {
  const out = [P('ball', main, [0.46, 0.44, 0.45], [0, 1.12, 0])]
  if (o.shape !== 'blob') {
    out.push(P('ball', belly, [0.24, 0.17, 0.12], [0, 1.02, -0.36]))
    out.push(P('ball', o.nose || '#ff8fa3', [0.06, 0.045, 0.05], [0, 1.09, -0.475]))
    out.push(P('smile', INKY, [0.055, 0.05, 0.03], [0, 0.985, -0.47]))
    for (const s of [-1, 1]) out.push(P('ball', '#ff9eb0', [0.085, 0.055, 0.035], [s * 0.27, 1.01, -0.34], null, 0.15))
  }
  const ex = o.helmet ? 0.37 : 0.3, ey = o.helmet ? 1.42 : 1.48
  for (const s of [-1, 1]) {
    if (o.ears === 'round') out.push(P('ball', main, [0.15, 0.15, 0.07], [s * ex, ey, 0.02]), P('ball', '#ffb3c1', [0.09, 0.09, 0.03], [s * ex, ey, -0.04]))
    else if (o.ears === 'pointy') out.push(P('cone', main, [0.13, 0.17, 0.08], [s * 0.27, ey + 0.08, 0], [0, 0, -s * 0.35]), P('cone', '#ffb3c1', [0.07, 0.1, 0.03], [s * 0.27, ey + 0.06, -0.05], [0, 0, -s * 0.35]))
    else if (o.ears === 'long') out.push(P('ball', main, [0.09, 0.3, 0.06], [s * 0.15, 1.78, 0.02], [0, 0, -s * 0.15]), P('ball', '#ffb3c1', [0.05, 0.22, 0.02], [s * 0.15, 1.78, -0.03], [0, 0, -s * 0.15]))
  }
  if (o.helmet) {
    const m = typeof o.helmet === 'string' ? o.helmet : METAL
    out.push(P('dome', m, [0.5, 0.48, 0.5], [0, 1.16, 0]), P('torus', shade(m, -0.15), [0.48, 0.48, 0.3], [0, 1.16, 0], [Math.PI / 2, 0, 0]))
    out.push(P('flat', shade(m, -0.1), [0.025, 0.1, 0.02], [0, 1.2, -0.5]))
    if (!o.horns) out.push(P('ball', o.plume || o.accent, [0.07, 0.16, 0.2], [0, 1.68, 0.05]))
  }
  if (o.horns) for (const s of [-1, 1]) out.push(P('cone', '#f3ead8', [0.07, 0.17, 0.07], [s * 0.36, 1.52, 0], [0, 0, -s * 0.75]))
  if (o.crown) {
    out.push(P('cyl', o.accent, [0.22, 0.06, 0.22], [0, 1.58, 0], null, 0.3))
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; out.push(P('cone', o.accent, [0.05, 0.08, 0.05], [Math.cos(a) * 0.18, 1.72, Math.sin(a) * 0.18], null, 0.3)) }
  }
  return out
}

function eyePieces(o) {
  const out = [], y = o.shape === 'blob' ? 0.62 : 1.17, z = o.shape === 'blob' ? -0.5 : -0.405
  for (const s of [-1, 1]) {
    out.push(P('ball', INKY, [0.085, 0.115, 0.05], [s * 0.17, y, z]))
    out.push(P('ball', '#ffffff', [0.03, 0.035, 0.02], [s * 0.17 + 0.03, y + 0.045, z - 0.04], null, 1))
    out.push(P('ball', '#ffffff', [0.015, 0.015, 0.01], [s * 0.17 - 0.025, y - 0.035, z - 0.045], null, 1))
    if (o.angry) out.push(P('flat', INKY, [0.1, 0.022, 0.02], [s * 0.17, y + 0.14, z - 0.02], [0, 0, s * 0.45]))
  }
  return out
}

function weaponPieces(kind, o) {
  if (kind === 'sword') return [
    P('cyl', o.wood, [0.03, 0.07, 0.03], [0, 0.03, 0]), P('ball', o.accent, [0.04, 0.04, 0.04], [0, -0.06, 0], null, 0.3),
    P('flat', o.accent, [0.13, 0.025, 0.045], [0, 0.11, 0], null, 0.2),
    P('box', '#e8eef8', [0.045, 0.3, 0.016], [0, 0.42, 0], null, 0.15), P('cone', '#e8eef8', [0.045, 0.06, 0.016], [0, 0.78, 0], null, 0.15),
  ]
  if (kind === 'axe') return [P('cyl', o.wood, [0.03, 0.34, 0.03], [0, 0.26, 0]), P('half', METAL, [0.16, 0.025, 0.16], [0.03, 0.52, 0], [0, 0, Math.PI / 2], 0.1)]
  if (kind === 'staff') return [P('cyl', o.wood, [0.025, 0.45, 0.025], [0, 0.3, 0]), P('oct', o.glow, [0.09, 0.12, 0.09], [0, 0.84, 0], null, 0.9)]
  if (kind === 'blaster') return [P('box', '#4a5168', [0.05, 0.08, 0.16], [0, 0.04, -0.1]), P('cyl', o.glow, [0.025, 0.06, 0.025], [0, 0.07, -0.28], [Math.PI / 2, 0, 0], 0.9)]
  // Ружья держит наискосок, как меч: приклад у кисти, ствол вверх и вперёд.
  if (kind === 'musket') return [
    P('box', o.wood, [0.035, 0.13, 0.045], [0, -0.05, 0]), P('box', o.wood, [0.028, 0.2, 0.034], [0, 0.26, 0]),
    P('cyl', IRON, [0.018, 0.3, 0.018], [0, 0.66, 0]), P('box', METAL, [0.02, 0.035, 0.022], [0.03, 0.1, 0], null, 0.1),
  ]
  if (kind === 'rifle') return [
    P('box', DARKGUN, [0.035, 0.17, 0.05], [0, 0.12, 0]), P('box', DARKGUN, [0.03, 0.08, 0.04], [0, -0.1, 0]),
    P('cyl', IRON, [0.015, 0.13, 0.015], [0, 0.42, 0]), P('box', DARKGUN, [0.025, 0.035, 0.06], [0, 0.1, -0.08]),
  ]
  if (kind === 'pistol') return [P('box', DARKGUN, [0.035, 0.045, 0.11], [0, 0.06, -0.07]), P('box', o.wood, [0.03, 0.06, 0.03], [0, 0, 0]), P('cyl', IRON, [0.014, 0.04, 0.014], [0, 0.07, -0.2], [Math.PI / 2, 0, 0])]
  // Лук: рукоять вперёд, плечи назад к концам, тетива сзади.
  if (kind === 'bow') return [
    P('box', DARKGUN, [0.025, 0.06, 0.03], [0, 0, -0.09]), P('cyl', o.wood, [0.02, 0.22, 0.02], [0, 0.2, -0.03], [0.3, 0, 0]),
    P('cyl', o.wood, [0.02, 0.22, 0.02], [0, -0.2, -0.03], [-0.3, 0, 0]), P('cyl', '#f1e6cc', [0.006, 0.41, 0.006], [0, 0, 0.035]),
  ]
  if (kind === 'crossbow') return [
    P('box', o.wood, [0.03, 0.035, 0.18], [0, 0.05, -0.12]), P('cyl', IRON, [0.015, 0.2, 0.015], [0, 0.06, -0.27], [0, 0, Math.PI / 2]),
    P('cyl', '#f1e6cc', [0.004, 0.19, 0.004], [0, 0.06, -0.2], [0, 0, Math.PI / 2]), P('cyl', METAL, [0.008, 0.1, 0.008], [0, 0.09, -0.22], [Math.PI / 2, 0, 0]),
  ]
  if (kind === 'spear') return [P('cyl', o.wood, [0.02, 0.6, 0.02], [0, 0.35, 0]), P('cone', '#e8eef8', [0.045, 0.11, 0.045], [0, 1.06, 0], null, 0.15), P('cyl', o.accent, [0.027, 0.02, 0.027], [0, 0.93, 0], null, 0.2)]
  return null
}

const easeOut = (t) => 1 - (1 - t) * (1 - t)

// Общий хвост сборки: каркас, анимация, тени, play, масштаб. eyeY: высота глаз (моргание).
function finish(root, R, mat, blob, eyeY, scale) {
  root.userData.rig = R
  root.userData.anim = { mode: 'idle', t: Math.random() * 10, shot: null, shotT: 0, squash: 0, wasAir: false, blink: 2, flash: 0, mat, blob, eyeY, onShot: null }
  root.userData.clay = !!(mat && mat.userData && mat.userData.look && mat.userData.look.clay)
  root.traverse((n) => { if (n.isMesh && !n.userData.hull) n.castShadow = n !== R.eyes })
  root.speed = 1
  root.ground = 0
  const SHOTS = { attack: 0.32, hit: 0.3, cheer: 0.9 }
  // play('run' | 'idle'): постоянная анимация; play('attack' | 'hit' | 'cheer'): один раз поверх; play('die'): лежит.
  root.play = (name) => {
    const a = root.userData.anim
    if (SHOTS[name]) {
      a.shot = name; a.shotT = 0
      if (name === 'hit') a.flash = 0.16
      if (a.onShot) a.onShot(name, root)
    } else if (name === 'die' || name === 'run' || name === 'idle' || name === 'walk') { a.mode = name; if (name !== 'die') a.dead = 0 }
    return root
  }
  if (scale) root.scale.setScalar(scale)
  return root
}

// Щит на левой руке: k размер.
const shieldPieces = (col, o) => [P('cyl', col, [0.24, 0.035, 0.24], [0, 0, 0], [0, 0, Math.PI / 2]), P('torus', o.accent, [0.24, 0.24, 0.24], [0, 0, 0], [0, Math.PI / 2, 0]), P('ball', o.accent, [0.06, 0.06, 0.06], [-0.04, 0, 0], null, 0.3)]

// Человек, в броне, робот (look3d-people.js) на том же каркасе: голова качается вокруг шеи,
// глаза на голове, оружие в кисти правой руки, щит на левой, плащ от плеч.
function buildPerson(parts, opts, kind) {
  const pal = parts.palette
  const o = { ...opts, accent: opts.accent || pal.gold || pal.accent, glow: pal.glow || pal.accent, wood: pal.wood }
  const f = personParts(o, kind, parts.look && parts.look.setting)
  const mat = ownMaterial(parts.material)
  const base = JSON.stringify({ ...opts, scale: 0, at: 0, add: 0 })
  let n = 0
  // Голова гладкая (на неё смотрят), тело, руки и ноги проще: треугольников не больше, чем у зверька.
  const mk = (pieces, outline = true, hi = true) => parts.mesh(pieces, { material: mat, hull: outline ? parts.hullChar : null, hi, key: 'person' + kind + base + n++ })
  const root = new THREE.Group()
  const rig = new THREE.Group()
  root.add(rig)
  const body = mk(f.body, true, false)
  rig.add(body)
  const head = new THREE.Group()
  head.position.y = f.neck
  head.add(mk(f.head))
  rig.add(head)
  const eyes = f.eyes.length ? mk(f.eyes, false, false) : new THREE.Group()
  head.add(eyes)
  const limb = (x, y, pieces) => { const g = new THREE.Group(); g.position.set(x, y, 0); g.add(mk(pieces, true, false)); rig.add(g); return g }
  const legs = [-1, 1].map((s, i) => limb(s * f.legX, f.hip, f.legs[i]))
  const arms = [-1, 1].map((s, i) => limb(s * f.armX, f.shoulder, f.arms[i]))
  const wp = o.weapon && weaponPieces(o.weapon, o)
  if (wp) { const w = mk(wp); w.position.set(...f.hand); w.rotation.x = -0.55; w.scale.setScalar(f.gear); arms[1].add(w) }
  if (o.shield) {
    const sh = mk(shieldPieces(typeof o.shield === 'string' ? o.shield : pal.danger, o))
    sh.position.set(...f.shield)
    sh.scale.setScalar(0.85 * f.gear)
    arms[0].add(sh)
  }
  let cape = null
  if (o.cape) {
    cape = new THREE.Group()
    cape.position.set(...f.cape.at)
    cape.add(mk([P('box', typeof o.cape === 'string' ? o.cape : pal.danger, [f.cape.w, f.cape.len, 0.025], [0, -f.cape.len, 0])]))
    rig.add(cape)
  }
  root.userData.kind = kind
  root.userData.hipY = f.hip
  return finish(root, { rig, body, head, eyes, legs, arms, cape }, mat, false, f.eyeY, o.scale)
}

// Персонаж: Group, у которого play(name), speed, ground; части лежат в userData.rig.
// Вид по опциям (look3d-people.js kindOf): человек по умолчанию, в броне, робот, зверёк, слайм.
export function buildHero(parts, opts = {}) {
  const kind = kindOf(opts)
  if (kind !== 'creature' && kind !== 'blob') return buildPerson(parts, opts, kind)
  if (kind === 'blob' && opts.shape !== 'blob') opts = { ...opts, shape: 'blob' }
  const pal = parts.palette
  const o = { ears: 'round', ...opts, accent: opts.accent || pal.gold || pal.accent, glow: pal.glow || pal.accent, wood: pal.wood }
  const main = o.color || '#f0a55a'
  const belly = o.belly || mix(main, '#fff8ec', 0.68)
  const mat = ownMaterial(parts.material)
  // Одинаковые персонажи (десять слаймов) делят геометрию: ключ из опций и номера детали.
  const base = JSON.stringify({ ...opts, scale: 0, at: 0, add: 0 })
  let n = 0
  const mk = (pieces, outline = true) => parts.mesh(pieces, { material: mat, hull: outline ? parts.hullChar : null, hi: true, key: 'hero' + base + n++ })
  const blob = o.shape === 'blob'

  const root = new THREE.Group()
  const rig = new THREE.Group()
  root.add(rig)
  const body = blob
    ? mk([P('ball', main, [0.58, 0.5, 0.58], [0, 0.5, 0]), P('ball', belly, [0.36, 0.28, 0.2], [0, 0.4, -0.42]), P('ball', '#ffffff', [0.12, 0.07, 0.05], [-0.25, 0.82, -0.36], [0, 0, 0.5], 1)])
    : mk([P('ball', main, [0.42, 0.38, 0.38], [0, 0.5, 0]), P('ball', belly, [0.3, 0.27, 0.1], [0, 0.48, -0.31]), P('ball', main, [0.09, 0.08, 0.08], [0, 0.32, 0.38])])
  rig.add(body)
  const head = blob ? null : mk(headPieces(o, main, belly))
  if (head) rig.add(head)
  if (blob && (o.horns || o.crown || o.helmet)) rig.add(mk(headPieces({ ...o, shape: 'blob', ears: 'none' }, main, belly).slice(1).map((pc) => ({ ...pc, p: [pc.p[0], pc.p[1] - 0.45, pc.p[2]] }))))
  const eyes = mk(eyePieces(o), false)
  eyes.castShadow = false
  rig.add(eyes)

  const limb = (x, y, pieces) => { const g = new THREE.Group(); g.position.set(x, y, 0); if (pieces) g.add(mk(pieces)); rig.add(g); return g }
  const legs = blob ? [] : [-1, 1].map((s) => limb(s * 0.18, 0.28, [P('ball', shade(main, -0.08), [0.13, 0.09, 0.17], [0, -0.2, -0.05])]))
  const arms = blob ? [] : [-1, 1].map((s) => limb(s * 0.38, 0.64, [P('ball', main, [0.1, 0.16, 0.1], [s * 0.05, -0.13, 0], [0, 0, s * 0.25]), P('ball', belly, [0.085, 0.085, 0.085], [s * 0.09, -0.28, 0])]))
  const wp = !blob && o.weapon && weaponPieces(o.weapon, o)
  if (wp) { const w = mk(wp); w.position.set(0.09, -0.3, -0.02); w.rotation.x = -0.55; arms[1].add(w) }
  if (!blob && o.shield) {
    const sh = mk(shieldPieces(typeof o.shield === 'string' ? o.shield : pal.danger, o))
    sh.position.set(-0.14, -0.26, -0.05)
    arms[0].add(sh)
  }
  let cape = null
  if (!blob && o.cape) {
    cape = new THREE.Group()
    cape.position.set(0, 0.86, 0.3)
    cape.add(mk([P('box', typeof o.cape === 'string' ? o.cape : pal.danger, [0.3, 0.34, 0.03], [0, -0.34, 0])]))
    rig.add(cape)
  }
  if (!blob && o.tail === 'long') rig.add(mk([P('ball', main, [0.07, 0.07, 0.2], [0, 0.4, 0.5], [0.6, 0, 0]), P('ball', belly, [0.06, 0.06, 0.06], [0, 0.55, 0.62])]))

  root.userData.kind = blob ? 'blob' : 'creature'
  // глаза зверька на 1.17, у слайма на 0.62 (1.17 × 0.53, как было)
  return finish(root, { rig, body, head, eyes, legs, arms, cape }, mat, blob, 1.17 * (blob ? 0.53 : 1), o.scale)
}

// Шаг анимации персонажа. dt в секундах.
export function animateHero(h, dt) {
  const a = h.userData.anim, R = h.userData.rig
  a.t += dt * (h.speed || 1)
  const air = h.position.y > (h.ground || 0) + 0.05
  if (a.wasAir && !air) a.squash = 0.28
  a.wasAir = air
  let legL = 0, legR = 0, armL = 0.15, armR = -0.15, armLz = 0, armRz = 0, bob = 0, lean = 0, turn = 0, cape = 0.15
  const t = a.t
  if (a.mode === 'die') {
    a.dead = Math.min(1, (a.dead || 0) + dt * 4)
  } else if (air) {
    legL = legR = -0.8; armLz = -2.2; armRz = 2.2; lean = -0.08; cape = 0.9
  } else if (a.mode === 'run' || a.mode === 'walk') {
    const f = a.mode === 'run' ? 12 : 7, k = a.mode === 'run' ? 1 : 0.55
    const s = Math.sin(t * f)
    legL = s * 0.95 * k; legR = -s * 0.95 * k; armL = -s * 0.8 * k; armR = s * 0.8 * k
    bob = Math.abs(Math.cos(t * f)) * 0.1 * k; lean = -0.2 * k; turn = s * 0.08 * k; cape = 0.5 + Math.abs(s) * 0.4
    if (a.blob) { bob = Math.abs(Math.sin(t * 7)) * 0.35; a.squash = Math.max(a.squash, bob < 0.05 ? 0.2 : 0) }
  } else {
    bob = Math.sin(t * 2.6) * 0.02; armL = 0.15 + Math.sin(t * 2.6) * 0.06; armR = -armL
  }
  if (a.shot) {
    a.shotT += dt
    const dur = a.shot === 'attack' ? 0.32 : a.shot === 'hit' ? 0.3 : 0.9, k = Math.min(1, a.shotT / dur)
    if (a.shot === 'attack') { armR = k < 0.25 ? -2.6 * (k / 0.25) : -2.6 + 3.8 * easeOut((k - 0.25) / 0.75); turn = -0.35 * Math.sin(k * Math.PI); lean -= 0.1 * Math.sin(k * Math.PI) }
    else if (a.shot === 'hit') { lean = 0.35 * Math.sin(k * Math.PI); a.squash = Math.max(a.squash, 0.18 * (1 - k)) }
    else { bob = Math.abs(Math.sin(k * Math.PI * 2)) * 0.4; armLz = -2.6; armRz = 2.6 }
    if (k >= 1) a.shot = null
  }
  a.squash *= Math.exp(-dt * 9)
  // Пластилин (look3d-clay.js): сжатие сильнее и вытягивание в полёте по скорости.
  const sqK = h.userData.clay ? CLAY_SQUASH : 1
  let sq = Math.min(0.5, a.squash * sqK)
  if (sqK > 1) { const vy = dt > 0 ? (h.position.y - (a.py === undefined ? h.position.y : a.py)) / dt : 0; a.py = h.position.y; if (air) sq = Math.min(sq, -Math.min(0.22, Math.abs(vy) * 0.035)) }
  R.rig.position.y = bob
  R.rig.rotation.set(lean, turn, a.mode === 'die' ? a.dead * 1.45 : 0)
  if (a.mode === 'die') R.rig.position.y = a.dead * 0.25
  R.rig.scale.set(1 + sq * 0.6, 1 - sq + (air ? 0.06 : 0), 1 + sq * 0.6)
  if (R.legs.length) {
    R.legs[0].rotation.x = legL; R.legs[1].rotation.x = legR
    R.arms[0].rotation.set(armL, 0, armLz); R.arms[1].rotation.set(armR, 0, armRz)
  }
  if (R.cape) R.cape.rotation.x = cape
  if (R.head) R.head.rotation.z = Math.sin(t * 1.3) * 0.04
  a.blink -= dt
  if (a.blink < 0) a.blink = 2 + Math.random() * 2.5
  R.eyes.scale.y = a.blink < 0.12 ? 0.15 : 1
  if (a.blink < 0.12) R.eyes.position.y = (a.eyeY || 1.17) * 0.85
  else R.eyes.position.y = 0
  a.flash = Math.max(0, a.flash - dt)
  a.mat.emissive.setScalar(a.flash > 0 ? 0.9 : 0)
}
