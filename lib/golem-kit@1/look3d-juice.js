/*
 * look3d-juice.js: сочный отклик для look3d.js. Каждый вызов L.juice даёт сразу картинку, звук и тряску:
 *   gain(at, n, { members }) и lose(at, n, { members }): «+N» и «−N» (бойцы выпрыгивают или разлетаются);
 *   pickup(at), levelUp(at), combo(n, at), pop(obj): подбор, новый уровень, комбо, появление;
 *   gun(kind) и shot(kind, { to }): оружие от первого лица (pistol rifle shotgun laser, по эпохе musket
 *     blunderbuss bow), отдача оружия и камеры, вспышка из ствола со светом, трассер (у мушкета круглая
 *     пуля и пороховой дым, у лука стрела без вспышки); impact(at, material, { normal, target }): искры,
 *     пыль или щепки по материалу, отметина, отметка у прицела, отбрасывание и вспышка цели;
 *   kill(target), hurt(amount), hitmark(), crosshair();
 *   damage(target, n, { crit, kind }): число урона над целью (look3d-dmg.js), hit, impact и kill с { damage }.
 * Стрельба и взрывы (стоп-кадр, замедление, следы на полу, обломки, гильзы, дым, ударная волна, толчок
 *   камеры; tankShot, hit, explosion) в look3d-boom.js, вызовы тоже в L.juice.
 * shatter(предмет, точка, { dir, kind }): предмет бьётся на куски по месту удара (look3d-shatter.js); mark(точка,
 *   нормаль, 'hole' | 'blood' | 'scorch' | 'crack', { size, on }): след по форме поверхности (look3d-decal.js).
 * Звуки берёт из audio.js (Golem.sound); без него из старого набора имён.
 */
import * as THREE from 'three'
import { makeBoom } from './look3d-boom.js'
import { makeDamage } from './look3d-dmg.js'
import { makeShatter } from './look3d-shatter.js'
import { makeDecals } from './look3d-decal.js'

const WEAPONS = {
  pistol: { kick: 0.07, rise: 0.22, cam: 0.022, shake: 0.06, flash: 0.34, tracer: 0.03, speed: 150, light: 7, rate: 0.22 },
  rifle: { kick: 0.045, rise: 0.1, cam: 0.012, shake: 0.04, flash: 0.28, tracer: 0.026, speed: 180, light: 5, rate: 0.09 },
  shotgun: { kick: 0.13, rise: 0.4, cam: 0.05, shake: 0.2, flash: 0.55, tracer: 0.022, speed: 130, light: 10, rate: 0.75, pellets: 7, spread: 0.07 },
  laser: { kick: 0.03, rise: 0.06, cam: 0.008, shake: 0.03, flash: 0.3, tracer: 0.045, speed: 0, light: 6, rate: 0.15, beam: true },
  // Кремнёвое ружьё: тяжёлая круглая пуля (короткий толстый трассер, seg его длина), белый пороховой
  // дым (smoke); у мушкетона пучок картечи.
  musket: { kick: 0.12, rise: 0.32, cam: 0.035, shake: 0.12, flash: 0.48, tracer: 0.05, seg: 0.12, speed: 75, light: 8, rate: 0.9, smoke: 1 },
  blunderbuss: { kick: 0.15, rise: 0.42, cam: 0.05, shake: 0.2, flash: 0.6, tracer: 0.035, seg: 0.08, speed: 65, light: 10, rate: 1, pellets: 6, spread: 0.08, smoke: 1.4 },
  // Лук и арбалет: стрела без вспышки, света и дыма.
  bow: { kick: 0.03, rise: 0.04, cam: 0.006, shake: 0.015, flash: 0, tracer: 0.022, seg: 0.7, speed: 45, light: 0, rate: 0.6, color: '#f1dfb8' },
}
// Пороховой дым: белые клубы.
const POWDER = ['#ffffff', '#f2efe8', '#dedad2']
// Модель оружия из деталей [форма, цвет, полуразмер, место, поворот, свечение]; ствол смотрит в −z.
const X = Math.PI / 2
function gunParts(kind, c) {
  const dark = '#2b2d36', metal = '#9aa3b5', wood = '#9a6438', glow = c.accent
  if (kind === 'rifle') return { muzzle: [0, 0.015, -0.6], parts: [
    ['box', dark, [0.045, 0.06, 0.26], [0, 0, -0.05]], ['cyl', metal, [0.018, 0.14, 0.018], [0, 0.015, -0.44], [X, 0, 0]],
    ['box', metal, [0.04, 0.035, 0.11], [0, -0.01, -0.3]], ['box', dark, [0.03, 0.09, 0.04], [0, -0.13, -0.12], [-0.25, 0, 0]],
    ['box', dark, [0.035, 0.05, 0.12], [0, -0.03, 0.27]], ['box', dark, [0.03, 0.07, 0.035], [0, -0.1, 0.08], [0.3, 0, 0]],
    ['box', metal, [0.012, 0.02, 0.03], [0, 0.075, -0.1]], ['box', glow, [0.046, 0.008, 0.15], [0, 0.035, -0.05], null, 1]] }
  if (kind === 'shotgun') return { muzzle: [0, 0.01, -0.57], parts: [
    ['cyl', metal, [0.025, 0.22, 0.025], [-0.026, 0.01, -0.33], [X, 0, 0]], ['cyl', metal, [0.025, 0.22, 0.025], [0.026, 0.01, -0.33], [X, 0, 0]],
    ['box', dark, [0.055, 0.05, 0.12], [0, 0, -0.04]], ['box', wood, [0.045, 0.035, 0.08], [0, -0.045, -0.3]],
    ['box', wood, [0.04, 0.06, 0.16], [0, -0.05, 0.2], [0.12, 0, 0]], ['torus', glow, [0.06, 0.06, 0.06], [0, 0.01, -0.5], null, 1]] }
  if (kind === 'laser') return { muzzle: [0, 0, -0.43], parts: [
    ['box', dark, [0.05, 0.06, 0.2], [0, 0, -0.08]], ['box', '#d9dde8', [0.035, 0.025, 0.2], [0, 0.07, -0.1]],
    ['cyl', metal, [0.035, 0.05, 0.035], [0, 0, -0.32], [X, 0, 0]], ['box', dark, [0.035, 0.08, 0.04], [0, -0.12, 0.02], [0.3, 0, 0]],
    ['torus', glow, [0.045, 0.045, 0.06], [0, 0, -0.29], null, 1], ['torus', glow, [0.045, 0.045, 0.06], [0, 0, -0.335], null, 1], ['torus', glow, [0.045, 0.045, 0.06], [0, 0, -0.38], null, 1]] }
  // Мушкет: деревянное ложе, длинный ствол, замок; у мушкетона раструб.
  if (kind === 'musket' || kind === 'blunderbuss') return { muzzle: [0, 0.02, -0.8], parts: [
    ['box', wood, [0.04, 0.05, 0.3], [0, -0.02, -0.08]], ['box', wood, [0.035, 0.075, 0.12], [0, -0.07, 0.3], [0.2, 0, 0]],
    ['cyl', dark, [0.018, 0.3, 0.018], [0, 0.02, -0.5], [X, 0, 0]], ['box', metal, [0.015, 0.03, 0.04], [0.035, 0.03, 0.02]],
    ...(kind === 'blunderbuss' ? [['cone', metal, [0.045, 0.06, 0.045], [0, 0.02, -0.79], [X, 0, 0]]] : [])] }
  // Лук: плечи вверх и вниз от рукояти, тетива к себе, стрела на тетиве.
  if (kind === 'bow') return { muzzle: [0, 0, -0.42], parts: [
    ['cyl', wood, [0.012, 0.2, 0.012], [0, 0.18, -0.05], [0.3, 0, 0]], ['cyl', wood, [0.012, 0.2, 0.012], [0, -0.18, -0.05], [-0.3, 0, 0]],
    ['box', dark, [0.02, 0.05, 0.02], [0, 0, -0.1]], ['cyl', '#f1e6cc', [0.003, 0.37, 0.003], [0, 0, 0.012]],
    ['cyl', '#e8d2a8', [0.005, 0.22, 0.005], [0, 0, -0.18], [X, 0, 0]]] }
  return { muzzle: [0, 0.005, -0.27], parts: [
    ['box', dark, [0.04, 0.045, 0.16], [0, 0, -0.06]], ['box', metal, [0.035, 0.02, 0.12], [0, -0.05, -0.04]],
    ['box', dark, [0.035, 0.08, 0.045], [0, -0.12, 0.05], [0.3, 0, 0]], ['cyl', metal, [0.018, 0.03, 0.018], [0, 0.005, -0.235], [X, 0, 0]],
    ['box', glow, [0.041, 0.006, 0.1], [0, 0.03, -0.06], null, 1]] }
}
// Попадание по материалу: частицы, отметина (null без неё), звук.
function materials(p, mix) {
  return {
    flesh: { burst: { colors: [p.danger, '#ffffff', p.danger], count: 12, speed: 4.5, life: 0.4, gravity: -10, size: 0.22, shape: 'dot' }, decal: null, sound: 'hit_flesh', puff: 0.9 },
    metal: { burst: { colors: ['#fff6c0', '#ffd34d', '#ffffff'], count: 18, speed: 8, life: 0.4, gravity: -16, size: 0.28, shape: 'spark', drag: 1 }, decal: '#24242c', sound: 'hit_metal', puff: 0.8 },
    wood: { burst: { colors: [p.wood, mix(p.wood, '#ffffff', 0.4), '#e8c48a'], count: 12, speed: 4.5, life: 0.7, gravity: -13, size: 0.34, shape: 'confetti' }, decal: '#3b2414', sound: 'hit_wood', puff: 1 },
    stone: { burst: { colors: ['#e2dccf', p.rock, '#ffffff'], count: 10, speed: 2.6, up: 1.2, life: 0.8, gravity: -3, size: 0.55, grow: 1.2, shape: 'dot', drag: 3 }, decal: '#1f1d22', sound: 'hit_stone', puff: 1.2 },
    energy: { burst: { colors: [p.accent, '#ffffff'], count: 14, speed: 6, life: 0.3, gravity: 0, size: 0.24, shape: 'spark' }, decal: p.accent, sound: 'hit_metal', puff: 1 },
  }
}
// Без audio.js: ближайшие имена старого набора.
const FALLBACK = { pistol: 'shoot', rifle: 'shoot', shotgun: 'explode', laser: 'shoot', musket: 'shoot', blunderbuss: 'explode', bow: 'click', reload: 'click', hit_flesh: 'hit', hit_metal: 'hit', hit_wood: 'hit', hit_stone: 'hit', kill: 'explode', hurt: 'hit', gain: 'powerup', loss: 'hit', spawn: 'coin', levelup: 'powerup', combo: 'coin', boss: 'explode', cannon: 'explode', casing: 'click', debris: 'hit' }
const WORDS = { ru: 'Новый уровень!', en: 'Level up!', pt: 'Subiu de nível!' }
const ease = (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2) // выход с перелётом

export function makeJuice(L) {
  const T = L.THREE || THREE, { scene, camera, fx } = L, p = L.palette
  const G = globalThis.Golem
  const doc = typeof document !== 'undefined' ? document : null
  const mix = (G && G.looks && G.looks.mix) || ((a) => a)
  const MAT = materials(p, mix)
  const reduced = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch (_) { return false } })()
  const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3()
  const pos = (at) => (at && at.isObject3D ? at.getWorldPosition(new T.Vector3()) : at && at.isVector3 ? at.clone() : Array.isArray(at) ? new T.Vector3(at[0] || 0, at[1] || 0, at[2] || 0) : camera.position.clone())

  // Звук с панорамой и громкостью по месту в кадре.
  function sfx(name, o, at) {
    const S = G && G.sound
    if (!S || (o && o.sound === false)) return
    const opt = Object.assign({}, o && o.snd)
    if (at) {
      camera.updateMatrixWorld()
      v1.copy(at).project(camera)
      if (v1.z < 1) opt.pan = Math.max(-1, Math.min(1, v1.x)) * 0.7
      opt.vol = (opt.vol || 1) * Math.max(0.3, Math.min(1, 1.6 / (1 + at.distanceTo(camera.position) * 0.06)))
    }
    if (S.has && S.has(name)) S.play(name, opt)
    else S.play(FALLBACK[name] || 'hit')
  }

  // ---------- текстуры и пулы ----------
  function canvasTex(draw) {
    if (!doc) return null
    const c = doc.createElement('canvas'); c.width = c.height = 64
    draw(c.getContext('2d'))
    const t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    return t
  }
  const soft = canvasTex((x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) })
  const star = canvasTex((x) => {
    x.translate(32, 32); x.fillStyle = '#fff'
    for (let i = 0; i < 6; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(-4, 0); x.lineTo(0, i % 2 ? -30 : -22); x.lineTo(4, 0); x.fill() }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 14); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-14, -14, 28, 28)
  })
  const mark = canvasTex((x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.9)'); g.addColorStop(0.7, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) })
  const fade = canvasTex((x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) })
  const add = (o) => Object.assign({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }, o)

  // Спрайты-вспышки (дульная вспышка, засветка, облачко попадания).
  const sprites = []
  function sprite(at, o) {
    let s = sprites.find((x) => !x.visible)
    if (!s) {
      if (sprites.length >= 16) s = sprites[0]
      else { s = new T.Sprite(new T.SpriteMaterial(add({ map: soft }))); s.renderOrder = 8; sprites.push(s) }
    }
    const parent = o.parent || scene
    if (s.parent !== parent) parent.add(s)
    s.visible = true
    s.position.copy(at)
    s.material.map = o.map || soft
    s.material.color.set(o.color || '#ffffff')
    s.material.blending = o.normal ? T.NormalBlending : T.AdditiveBlending
    s.material.rotation = Math.random() * Math.PI * 2
    s.material.opacity = o.opacity || 1
    s.material.depthTest = !o.top // вспышка взрыва поверх дыма и обломков
    s.userData.j = { t: 0, life: o.life || 0.08, s0: o.size || 0.3, s1: o.grow || o.size || 0.3, op: o.opacity || 1 }
    s.scale.setScalar(o.size || 0.3)
    return s
  }
  // Трассеры: тонкий светящийся цилиндр от ствола к цели.
  const trGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  const tracers = []
  function tracer(from, to, o) {
    let m = tracers.find((x) => !x.visible)
    if (!m) {
      if (tracers.length >= 24) m = tracers[0]
      else { m = new T.Mesh(trGeo, new T.MeshBasicMaterial(add({ color: '#ffffff' }))); m.renderOrder = 7; m.frustumCulled = false; scene.add(m); tracers.push(m) }
    }
    m.visible = true
    m.material.color.set(o.color || '#ffd27a')
    const d = to.distanceTo(from)
    m.userData.j = { a: from.clone(), b: to.clone(), d, t: 0, speed: o.speed || 0, w: o.w || 0.02, life: o.speed ? d / o.speed + 0.02 : 0.12, seg: Math.min(o.seg || 4, d * 0.35) }
    m.position.copy(from); m.lookAt(to)
    m.scale.set(o.w || 0.02, o.w || 0.02, o.speed ? 0.01 : d)
    m.material.opacity = 1
  }
  // Отметины: один InstancedMesh, старые уступают место новым и сжимаются перед уходом.
  const DECALS = 40
  const decals = new T.InstancedMesh(new T.CircleGeometry(1, 14), new T.MeshBasicMaterial({ map: mark, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }), DECALS)
  decals.frustumCulled = false
  decals.renderOrder = 2
  const dItems = []
  const m4 = new T.Matrix4(), q = new T.Quaternion(), zAxis = new T.Vector3(0, 0, 1), sc = new T.Vector3(), col = new T.Color()
  for (let i = 0; i < DECALS; i++) { decals.setMatrixAt(i, m4.makeScale(0, 0, 0)); decals.setColorAt(i, col.set('#000000')); dItems.push({ age: 99, life: 0, p: new T.Vector3(), n: new T.Vector3(0, 1, 0), s: 0 }) }
  scene.add(decals)
  let dNext = 0
  function decal(at, normal, color, size) {
    const it = dItems[dNext], i = dNext
    dNext = (dNext + 1) % DECALS
    it.age = 0; it.life = 6; it.s = size * (0.8 + Math.random() * 0.4)
    it.n.copy(normal || v1.copy(camera.position).sub(at)).normalize()
    it.p.copy(at).addScaledVector(it.n, 0.015)
    it.rot = Math.random() * Math.PI * 2
    decals.setColorAt(i, col.set(color))
    decals.instanceColor.needsUpdate = true
    writeDecal(i)
  }
  function writeDecal(i) {
    const it = dItems[i]
    const k = it.age >= it.life ? 0 : it.age > it.life - 0.6 ? (it.life - it.age) / 0.6 : Math.min(1, 0.4 + it.age * 12)
    q.setFromUnitVectors(zAxis, it.n).multiply(new T.Quaternion().setFromAxisAngle(zAxis, it.rot || 0))
    decals.setMatrixAt(i, m4.compose(it.p, q, sc.setScalar(it.s * k)))
    decals.instanceMatrix.needsUpdate = true
  }
  // Столб света (новый уровень, подбор): открытый цилиндр с градиентом вверх.
  const beamGeo = new T.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0)
  const beams = []
  function beam(at, o) {
    let b = beams.find((x) => !x.visible)
    if (!b) {
      if (beams.length >= 4) b = beams[0]
      else { b = new T.Mesh(beamGeo, new T.MeshBasicMaterial(add({ map: fade, side: T.DoubleSide }))); b.renderOrder = 6; scene.add(b); beams.push(b) }
    }
    b.visible = true
    b.position.copy(at)
    b.material.color.set(o.color || p.gold)
    b.userData.j = { t: 0, life: o.life || 1.2, r: o.r || 0.7, h: o.h || 6, op: o.op || 0.85 }
    b.scale.set(0.01, o.h || 6, 0.01)
  }
  // Прогрев (L.warm при загрузке): спрайт, трассер и столб света по одному спрятанными, пулы выстрелов и взрывов
  // look3d-boom.js целиком: шейдеры первого выстрела и взрыва собираются при загрузке, а не посреди игры.
  function warm() {
    if (!sprites.length) { const s = new T.Sprite(new T.SpriteMaterial(add({ map: soft }))); s.renderOrder = 8; s.visible = false; scene.add(s); sprites.push(s) }
    if (!tracers.length) { const m = new T.Mesh(trGeo, new T.MeshBasicMaterial(add({ color: '#ffffff' }))); m.renderOrder = 7; m.frustumCulled = false; m.visible = false; scene.add(m); tracers.push(m) }
    if (!beams.length) { const b = new T.Mesh(beamGeo, new T.MeshBasicMaterial(add({ map: fade, side: T.DoubleSide }))); b.renderOrder = 6; b.visible = false; scene.add(b); beams.push(b) }
    B.warm()
  }

  // ---------- DOM: прицел, отметка попадания, красная виньетка, вспышка ----------
  let css = false
  const ui = {}
  function el(cls, html) {
    if (!doc || !doc.body) return null
    if (!css) {
      css = true
      const s = doc.createElement('style')
      s.textContent = '.gj-ui{position:fixed;pointer-events:none;z-index:9350}.gj-cross{left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px}' +
        '.gj-mark{left:0;top:0;width:48px;height:48px;margin:-24px 0 0 -24px;opacity:0}.gj-tint{left:0;top:0;right:0;bottom:0;opacity:0}'
      ;(doc.head || doc.documentElement).appendChild(s)
    }
    const e = doc.createElement('div')
    e.className = 'gj-ui ' + cls
    if (html) e.innerHTML = html
    doc.body.appendChild(e)
    return e
  }
  const LINES = 'M0-14V-6M0 6V14M-14 0H-6M6 0H14'
  const svg = (d, color, w) => '<svg viewBox="-24 -24 48 48" width="100%" height="100%"><path d="' + d + '" stroke="rgba(0,0,0,.55)" stroke-width="' + (w + 2.5) + '" stroke-linecap="round"/><path d="' + d + '" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round"/></svg>'
  const tints = { k: 0, color: '', dur: 0.4 }
  function tint(color, amount, dur, edge) {
    if (!ui.tint) ui.tint = el('gj-tint')
    if (!ui.tint) return
    const c = color.replace('#', '')
    const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)).join(',')
    ui.tint.style.background = edge === false ? 'rgb(' + rgb + ')' : 'radial-gradient(ellipse at 50% 50%,rgba(' + rgb + ',0) 42%,rgba(' + rgb + ',.85) 100%)'
    tints.k = Math.min(1, Math.max(tints.k, amount)); tints.dur = dur || 0.4
  }
  let markT = 9, markKill = false, markAt = null
  function hitmark(o = {}) {
    if (!ui.mark) ui.mark = el('gj-mark')
    if (!ui.mark) return
    markKill = !!o.kill
    ui.mark.innerHTML = svg('M-15-15L-7-7M15-15L7-7M-15 15L-7 7M15 15L7 7', markKill ? '#ff3b3b' : '#ffffff', markKill ? 3.6 : 3)
    markAt = o.at ? (o.at.isVector3 || o.at.isObject3D ? pos(o.at) : o.at) : null
    markT = 0
  }
  let crossOn = false, spread = 0
  function crosshair(on = true) {
    if (on && !ui.cross) ui.cross = el('gj-cross', svg(LINES, (on && on.color) || '#ffffff', 2.2))
    crossOn = !!on
    if (ui.cross) ui.cross.style.display = on ? 'block' : 'none'
    return crossOn
  }

  // ---------- анимации ----------
  const anims = []
  function anim(life, fn, done) { anims.push({ t: 0, life, fn, done }) }
  const base = (o) => o.userData.gjBase || (o.userData.gjBase = o.scale.clone())
  // Появление: из точки с перелётом, подскок и белая вспышка.
  function pop(obj, o = {}) {
    if (!obj || !obj.isObject3D) return
    const b = base(obj), hop = o.hop === undefined ? 0.6 : o.hop
    let y = 0
    obj.scale.setScalar(0.0001)
    anim((o.delay || 0) + 0.38, (k, t) => {
      const lt = t - (o.delay || 0)
      if (lt < 0) return
      const kk = Math.min(1, lt / 0.38), s = Math.max(0.0001, ease(kk)), ny = hop * 4 * kk * (1 - kk)
      obj.scale.set(b.x * s, b.y * s, b.z * s)
      obj.position.y += ny - y; y = ny
      if (!obj.userData.gjFlashed) { obj.userData.gjFlashed = 1; fx.flash(obj, '#ffffff', 0.14) }
    }, () => { obj.scale.copy(b); obj.position.y -= y; obj.userData.gjFlashed = 0; delete obj.userData.gjBase })
    if (o.sound !== false && !o.quiet) sfx('spawn', o, pos(obj))
    if (o.dust !== false) fx.dust(pos(obj), { color: '#ffffff' })
  }
  // Разлёт с вращением, сжатие и удаление (бойцы при «−N», враг при гибели).
  function fling(obj, from, o = {}) {
    if (!obj || !obj.isObject3D) return
    const b = base(obj), at = pos(obj)
    const dir = o.dir ? o.dir.clone() : at.clone().sub(from).setY(0)
    if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5)
    dir.normalize().multiplyScalar((o.speed || 4) * (0.7 + Math.random() * 0.6))
    const vel = new T.Vector3(dir.x, (o.up || 5) * (0.8 + Math.random() * 0.4), dir.z), spin = new T.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14)
    const life = o.life || 0.75
    anim(life, (k, t, dt) => {
      vel.y -= 18 * dt
      obj.position.addScaledVector(vel, dt)
      obj.rotation.x += spin.x * dt; obj.rotation.y += spin.y * dt; obj.rotation.z += spin.z * dt
      const s = k < 0.55 ? 1 + (o.pop || 0) * Math.max(0, 1 - k * 6) : Math.max(0.0001, 1 - (k - 0.55) / 0.45)
      obj.scale.set(b.x * s, b.y * s, b.z * s)
    }, () => { if (o.remove !== false) L.remove(obj); else obj.scale.copy(b); delete obj.userData.gjBase })
  }
  // Отбрасывание цели: убывающая скорость, сдвиг прибавкой (игра двигает её дальше как хочет).
  function knock(obj, dir, power) {
    if (!obj || !obj.isObject3D || !power) return
    const vel = dir.clone().setY(0).normalize().multiplyScalar(power)
    anim(0.3, (k, t, dt) => { obj.position.addScaledVector(vel, dt); vel.multiplyScalar(Math.exp(-dt * 12)) })
  }

  // ---------- оружие ----------
  let gun = null, light = null, camKick = 0, camRoll = 0, applied = 0, appliedRoll = 0, time = 0
  function makeGun(kind, o = {}) {
    if (gun) { if (gun.mesh.parent) gun.mesh.parent.remove(gun.mesh) }
    // Детали в K раз крупнее, меш в K раз меньше: обводка стиля тонкая, как у больших предметов.
    const W = WEAPONS[kind] ? kind : 'pistol', def = gunParts(W, p), K = 25
    const mesh = L.model(def.parts.map(([sh, c, s, at, r, g]) => [sh, c, s.map((x) => x * K), at.map((x) => x * K), r, g]), { add: false })
    mesh.traverse((n) => { n.castShadow = false; n.receiveShadow = false })
    const muzzle = new T.Object3D()
    muzzle.position.set(...def.muzzle.map((x) => x * K))
    muzzle.scale.setScalar(K)
    mesh.add(muzzle)
    // o.rig: «рука» вида от первого лица движка fps (look3d-guns.js), узел под камерой; иначе сама камера.
    const holder = o.on || o.rig || camera
    if (!o.on && !camera.parent) scene.add(camera)
    const rest = new T.Vector3(...(o.offset || (o.on ? [0.32, 0.72, -0.25] : [0.25, -0.25, -0.66])))
    mesh.position.copy(rest)
    mesh.scale.setScalar((o.scale || (o.on ? 1.3 : 0.85)) / K)
    mesh.rotation.y = o.on ? 0 : 0.04
    holder.add(mesh)
    if (!light) { light = new T.PointLight('#ffcf8a', 0, 7, 2); scene.add(light) }
    gun = { kind: W, mesh, muzzle, rest, rec: 0, rt: 0, rd: 0, last: -9, fp: !o.on, ...WEAPONS[W] }
    // o.pose(gun, dt, time): позу оружия каждый кадр ставит «рука» (модель ствола, look3d-guns.js), а не update ниже.
    if (typeof o.pose === 'function') gun.pose = o.pose
    gun.ready = () => time - gun.last >= gun.rate && gun.rt <= 0
    gun.fire = (oo) => shot(gun.kind, oo)
    // reload(секунды): оружие уходит вниз и поворачивается, звук перезарядки; Promise до конца.
    gun.reload = (sec = 1) => { gun.rt = gun.rd = sec; sfx('reload', o); return new Promise((r) => setTimeout(r, sec * 1000)) }
    gun.set = (k) => makeGun(k, o)
    return gun
  }
  const tmpDir = new T.Vector3()
  // Выстрел: отдача, вспышка со светом, трассер (у дробовика пучок), звук. Без from стреляет оружие от первого лица.
  function shot(kind, o = {}) {
    const W = WEAPONS[kind] || (gun && WEAPONS[gun.kind]) || WEAPONS.pistol
    const name = WEAPONS[kind] ? kind : gun ? gun.kind : 'pistol'
    const mine = !o.from
    camera.updateMatrixWorld(true)
    const from = o.from ? pos(o.from) : gun && gun.kind === name ? gun.muzzle.getWorldPosition(new T.Vector3()) : camera.localToWorld(new T.Vector3(0.2, -0.2, -0.6))
    camera.getWorldDirection(tmpDir)
    const dir = o.dir ? o.dir.clone().normalize() : o.to ? pos(o.to).sub(from).normalize() : tmpDir.clone()
    const to = o.to ? pos(o.to) : from.clone().addScaledVector(dir, 60)
    if (mine && gun) { gun.rec = Math.min(1.8, gun.rec + 1); gun.last = time }
    if (mine && (!gun || gun.fp)) { camKick += W.cam * (reduced ? 0.3 : 1); camRoll += (Math.random() - 0.5) * W.cam * 0.6; spread = Math.min(1.5, spread + 0.6); fx.shake(W.shake, 0.12) }
    // Вспышка из ствола: звезда и большая засветка, у оружия от первого лица ещё свет (у лука нет).
    const fl = mine && gun ? { parent: gun.muzzle, at: v2.set(0, 0, -0.02) } : { parent: scene, at: from }
    const warm = name === 'laser' ? p.accent : '#ffd27a'
    if (W.flash) {
      sprite(fl.at, { parent: fl.parent, map: star, color: warm, size: W.flash, grow: W.flash * 1.3, life: 0.06 })
      sprite(fl.at, { parent: fl.parent, color: name === 'laser' ? p.accent : '#ffb347', size: W.flash * 2.4, grow: W.flash * 3, life: 0.09, opacity: 0.7 })
    }
    if (mine && light && W.light) { light.position.copy(from); light.color.set(warm); light.intensity = W.light; light.userData.k = W.light }
    const n = W.pellets || 1
    for (let i = 0; i < n; i++) {
      let end = to
      if (n > 1) { const d = to.distanceTo(from); end = to.clone().add(v3.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(d * W.spread)) }
      tracer(from, end, { color: W.beam ? p.accent : W.color || '#ffe2a0', w: W.tracer, speed: W.speed, seg: W.seg })
    }
    // Пороховой дым: белые клубы по стволу (мушкет, мушкетон).
    if (W.smoke) B.puff(from, dir, { count: 3, size: 0.3 * W.smoke, colors: POWDER, chunky: false })
    if (o.by && o.by.isObject3D) { fx.squash(o.by, 0.1); knock(o.by, dir.clone().negate(), 1.5) }
    sfx(name, o, mine ? null : from)
    return { from, to, dir }
  }

  // ---------- готовые отклики ----------
  // Попадание: частицы по материалу, облачко, отметина, у цели вспышка, сжатие и отбрасывание.
  function impact(at, material, o = {}) {
    const m = MAT[material] || MAT.stone, P = pos(at)
    fx.burst(P, Object.assign({}, m.burst, o.color && material === 'flesh' ? { colors: [o.color, '#ffffff'] } : null))
    sprite(P, { color: '#ffffff', size: 0.2, grow: m.puff * (o.size || 1), life: 0.28, opacity: material === 'energy' ? 1 : 0.75, normal: material !== 'energy' })
    if (m.decal && o.decal !== false && !o.target) decal(P, o.normal, m.decal, material === 'energy' ? 0.26 : 0.2)
    // Цель-толпа (L.crowd): вспыхивает один боец, толпу не двигаем (позиции у логики игры).
    if (o.target && o.target.userData.kind === 'crowd') { if (o.target.count) o.target.hit(Math.floor(Math.random() * o.target.count)) }
    else if (o.target) {
      fx.flash(o.target, '#ffffff', 0.08)
      fx.squash(o.target, 0.16)
      knock(o.target, o.dir || pos(o.target).sub(camera.position), o.knock === undefined ? 5 : o.knock)
      if (o.mark !== false) hitmark({ at: crossOn ? null : P })
    }
    if (material === 'energy') fx.ring(P, { color: p.accent, size: 1, life: 0.25 })
    sfx(m.sound, o, P)
    shown(o.target || P, o)
  }
  // Гибель врага: белая вспышка, раздувается и улетает с вращением, взрыв частиц, красная отметка.
  function kill(target, o = {}) {
    const P = pos(target)
    fx.flash(target, '#ffffff', 0.2)
    fx.burst(P, { colors: [o.color || p.danger, '#ffffff', p.gold], count: 26, speed: 7, life: 0.6, gravity: -9, size: 0.32, shape: 'spark' })
    fx.burst(P, { color: '#ffffff', count: 8, speed: 2, up: 1, life: 0.6, gravity: 1, size: 0.7, grow: 1.2, drag: 3 })
    fx.ring(P, { color: o.color || p.danger, size: 2.2, life: 0.35, y: 0.05 })
    sprite(P, { color: '#ffffff', size: 0.3, grow: 2.2, life: 0.25, opacity: 0.8 })
    fx.shake(o.shake === undefined ? 0.16 : o.shake, 0.2)
    if (o.mark !== false) hitmark({ kill: true, at: crossOn ? null : P })
    if (o.text) fx.text(P, o.text, { color: p.gold, size: 30 })
    shown(target, o)
    fling(target, o.from ? pos(o.from) : camera.position, { dir: o.dir, speed: 3, up: 4, pop: 0.3, life: 0.55, remove: o.remove })
    sfx('kill', o, P)
  }
  // Урон игроку: красные края экрана, тряска и рывок камеры, звук.
  function hurt(amount = 1, o = {}) {
    tint(o.color || '#ff1a1a', Math.min(1, 0.45 + amount * 0.2), 0.45)
    fx.shake(0.22 + Math.min(0.3, amount * 0.08), 0.3)
    camRoll += (Math.random() < 0.5 ? -1 : 1) * 0.04
    camKick -= 0.02
    sfx('hurt', o)
  }
  // «+N»: крупное число, искры, кольцо, бойцы выпрыгивают по очереди со вспышкой, звук выше на большем N.
  function gain(at, n = 1, o = {}) {
    const P = pos(at), big = Math.log2(n + 1)
    const color = o.color || '#69ff7e'
    fx.text(P, o.text || '+' + n, { color, size: Math.round(32 + Math.min(26, big * 6)), life: 1, lift: o.lift })
    fx.burst(P, { colors: [color, '#ffffff', p.gold], count: 12 + Math.min(24, n * 2), speed: 4 + Math.min(4, big), up: 2, life: 0.6, gravity: -6, size: 0.3, shape: 'star' })
    fx.ring(P, { color, size: 1.6 + Math.min(2.5, big * 0.5), life: 0.35, y: 0.05 })
    const list = [].concat(o.members || []).filter(Boolean)
    list.forEach((m, i) => (i < 40 ? pop(m, { delay: i * 0.03, quiet: true, dust: i < 8, hop: 0.5 }) : null))
    if (n >= 10) tint(color, 0.25, 0.35)
    fx.shake(0.05 + Math.min(0.12, n * 0.006), 0.15)
    sfx('gain', Object.assign({}, o, { snd: { n } }), P)
  }
  // «−N»: красное число, красные края, тряска, бойцы разлетаются и исчезают (набор сам убирает их со сцены).
  function lose(at, n = 1, o = {}) {
    const P = pos(at), big = Math.log2(n + 1)
    fx.text(P, o.text || '−' + n, { color: o.color || p.danger, size: Math.round(32 + Math.min(26, big * 6)), life: 1, lift: o.lift })
    fx.burst(P, { colors: [p.danger, '#ffffff', '#3a2a3a'], count: 14 + Math.min(20, n * 2), speed: 5, life: 0.5, gravity: -9, size: 0.3, shape: 'spark' })
    fx.ring(P, { color: p.danger, size: 2 + Math.min(2.5, big * 0.5), life: 0.4, y: 0.05 })
    ;[].concat(o.members || []).filter(Boolean).forEach((m) => fling(m, P, { speed: 4, up: 5, life: 0.8 }))
    tint(p.danger, Math.min(0.9, 0.6 + big * 0.08), 0.7)
    fx.shake(0.2 + Math.min(0.25, big * 0.05), 0.3)
    sfx('loss', Object.assign({}, o, { snd: { n } }), P)
  }
  function pickup(at, o = {}) {
    const P = pos(at)
    fx.pickup(P, { color: o.color, sound: false })
    beam(v1.copy(P).setY(P.y - 0.4), { color: o.color || p.gold, h: 1.5, r: 0.22, life: 0.4, op: 0.8 })
    if (o.text) fx.text(P, o.text, { color: '#ffffff', size: 28, lift: 0.9 })
    sfx(o.name || 'coin', o, P)
  }
  // Новый уровень: столб света, двойное кольцо, конфетти, крупная надпись, золотая вспышка, фанфары.
  function levelUp(at, o = {}) {
    const P = pos(at), gold = o.color || p.gold
    beam(v1.copy(P).setY(P.y - 0.2), { color: gold, h: 7, r: 0.55, life: 1.3, op: 0.75 })
    fx.ring(P, { color: gold, size: 3.4, life: 0.6, y: 0.06 })
    anim(0.18, () => {}, () => fx.ring(P, { color: '#ffffff', size: 2.2, life: 0.5, y: 0.06 }))
    fx.confetti(P, { sound: false })
    fx.burst(P, { colors: [gold, '#ffffff'], count: 22, speed: 3, up: 6, life: 1, gravity: -3, size: 0.3, shape: 'star' })
    if (o.target) { fx.flash(o.target, gold, 0.3); fx.squash(o.target, 0.3) }
    const lang = ((doc && doc.documentElement && doc.documentElement.lang) || 'ru').slice(0, 2)
    fx.text(P, o.text || WORDS[lang] || WORDS.en, { color: gold, size: 44, life: 1.5, lift: 2.4 })
    tint(gold, 0.35, 0.5)
    fx.shake(0.12, 0.25)
    const S = G && G.sound
    if (o.sound !== false && S && S.music && S.music.playing && S.music.cue) S.music.cue('level')
    else sfx('levelup', o)
  }
  function combo(n, at, o = {}) {
    const P = at ? pos(at) : camera.localToWorld(new T.Vector3(0, 0.4, -3))
    fx.text(P, o.text || 'x' + n, { color: o.color || ['#ffe45c', '#ffb02e', '#ff6b3d', '#ff3d8b', '#b25cff'][Math.min(4, Math.floor(n / 3))], size: Math.min(64, 30 + n * 3), life: 0.8 })
    fx.ring(P, { color: p.accent, size: 1.2, life: 0.25 })
    sfx('combo', Object.assign({}, o, { snd: { step: Math.max(0, n - 1) } }), at ? P : null)
  }

  // ---------- кадр ----------
  function update(dt) {
    time += dt
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i]
      a.t += dt
      const k = Math.min(1, a.t / a.life)
      try { a.fn(k, a.t, dt) } catch (_) {}
      if (k >= 1) { anims.splice(i, 1); try { if (a.done) a.done() } catch (_) {} }
    }
    for (const s of sprites) {
      if (!s.visible) continue
      const j = s.userData.j
      j.t += dt
      const k = j.t / j.life
      if (k >= 1) { s.visible = false; continue }
      s.scale.setScalar(j.s0 + (j.s1 - j.s0) * Math.sqrt(k))
      s.material.opacity = j.op * (1 - k * k)
    }
    for (const m of tracers) {
      if (!m.visible) continue
      const j = m.userData.j
      j.t += dt
      if (j.t >= j.life) { m.visible = false; continue }
      if (j.speed) {
        const head = Math.min(j.d, j.t * j.speed), tail = Math.max(0, head - j.seg)
        m.position.copy(j.a).lerp(j.b, tail / j.d)
        m.scale.z = Math.max(0.01, head - tail)
      } else { m.material.opacity = 1 - j.t / j.life; m.scale.x = m.scale.y = j.w * (1 - j.t / j.life * 0.6) }
    }
    for (let i = 0; i < DECALS; i++) { const it = dItems[i]; if (it.age > it.life) continue; it.age += dt; if (it.age < 0.1 || it.age > it.life - 0.6) writeDecal(i) }
    for (const b of beams) {
      if (!b.visible) continue
      const j = b.userData.j
      j.t += dt
      const k = j.t / j.life
      if (k >= 1) { b.visible = false; continue }
      const w = j.r * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) * 0.8)
      b.scale.set(w, j.h * (0.6 + 0.4 * Math.min(1, k * 4)), w)
      b.material.opacity = j.op * (k < 0.7 ? 1 : (1 - k) / 0.3)
      b.rotation.y += dt * 2
    }
    if (light && light.intensity > 0) { light.intensity *= Math.exp(-dt * 28); if (light.intensity < 0.05) light.intensity = 0 }
    if (gun) {
      gun.rec *= Math.exp(-dt * 13)
      if (gun.rt > 0) gun.rt = Math.max(0, gun.rt - dt)
      const r = gun.rec, rl = gun.rd && gun.rt > 0 ? Math.sin(Math.PI * (1 - gun.rt / gun.rd)) : 0
      if (gun.pose) gun.pose(gun, dt, time)
      else {
        const ax = G && G.input && G.input.axis ? G.input.axis() : { x: 0, y: 0 }
        const walk = Math.min(1, Math.hypot(ax.x, ax.y)), bob = Math.sin(time * 9) * 0.012 * walk
        gun.mesh.position.set(gun.rest.x + bob * 0.6, gun.rest.y + Math.abs(bob) - rl * 0.22 + r * gun.kick * 0.25, gun.rest.z + r * gun.kick)
        gun.mesh.rotation.set(r * gun.rise + rl * 0.5, gun.fp ? 0.04 : 0, rl * 0.9)
      }
    }
    camKick *= Math.exp(-dt * 12); camRoll *= Math.exp(-dt * 10)
    spread *= Math.exp(-dt * 10)
    tints.k = Math.max(0, tints.k - dt / tints.dur)
    if (ui.tint) ui.tint.style.opacity = Math.pow(tints.k, 1.5).toFixed(3)
  }
  // Перед отрисовкой: рывок камеры и места отметки и прицела; после: камера на место.
  function before(dt, w, h) {
    applied = reduced ? 0 : camKick; appliedRoll = reduced ? 0 : camRoll
    if (applied) camera.rotateX(applied)
    if (appliedRoll) camera.rotateZ(appliedRoll)
    if (ui.cross && crossOn) ui.cross.style.transform = 'scale(' + (1 + spread * 0.5).toFixed(3) + ')'
    if (ui.mark) {
      markT += dt
      const k = markT / (markKill ? 0.35 : 0.22)
      if (k >= 1) ui.mark.style.opacity = '0'
      else {
        let x = w / 2, y = h / 2
        if (markAt && markAt.isVector3) { v1.copy(markAt).project(camera); x = (v1.x * 0.5 + 0.5) * w; y = (-v1.y * 0.5 + 0.5) * h }
        else if (markAt && markAt.x !== undefined) { x = markAt.x; y = markAt.y }
        ui.mark.style.opacity = String(1 - k * k)
        ui.mark.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (k < 0.2 ? 0.6 + k * 3 : 1.2 - (k - 0.2) * 0.3).toFixed(3) + ')'
      }
    }
  }
  function after() {
    if (appliedRoll) camera.rotateZ(-appliedRoll)
    if (applied) camera.rotateX(-applied)
    applied = appliedRoll = 0
  }
  // Стрельба и взрывы (look3d-boom.js) на общих спрайтах, звуке и анимациях.
  const B = makeBoom(L, { sfx, sprite, knock, anim })
  // Числа урона (look3d-dmg.js); hit, impact и kill с { damage: n } тоже показывают число.
  const Dm = makeDamage(L, G, doc)
  function shown(target, o) { if (o && o.damage != null) Dm.damage(target, o.damage, { crit: o.crit, kind: o.kind }) }
  // Встраиваемся в кадр look3d: fx.update, fx.before и fx.after зовутся из L.render.
  const u0 = fx.update, b0 = fx.before, a0 = fx.after
  // Куски по месту удара (look3d-shatter.js) и следы по форме (look3d-decal.js): заводятся при первом вызове.
  let Sh = null, Dc = null
  const shatterOf = () => (Sh ??= makeShatter(L, { debris: B.debris }))
  const decalsOf = () => (Dc ??= makeDecals(L))
  fx.update = (dt) => { u0(dt); update(dt); B.update(dt); if (Sh) Sh.update(dt); if (Dc) Dc.update(dt) }
  fx.before = (dt, w, h) => { b0(dt, w, h); before(dt, w, h); B.before(dt, w, h); Dm.before(dt, w, h) }
  fx.after = () => { B.after(); after(); a0() }

  return {
    warm, gain, lose, pickup, levelUp, combo, pop, kill, hurt, impact, shot, hitmark, crosshair, tint, damage: Dm.damage,
    gun: (kind, o) => makeGun(kind, o),
    get weapon() { return gun },
    fling: (obj, from, o) => fling(obj, pos(from), o),
    beam: (at, o) => beam(pos(at), o || {}),
    weapons: Object.keys(WEAPONS),
    materials: Object.keys(MAT),
    hitstop: B.hitstop, slowmo: B.slowmo, muzzle: B.muzzle, puff: B.puff, sparks: B.sparks, trail: B.trail, shell: B.shell,
    debris: B.debris, shockwave: B.shockwave, stain: B.stain, kick: B.kick, zoom: B.zoom, recoil: B.recoil, glow: B.glow,
    tankShot: B.tankShot, hit: (target, dir, power, o) => { B.hit(target, dir, power, o); shown(target, o) }, explosion: B.explosion,
    shatter: (what, at, o) => shatterOf().shatter(what, at, o), mark: (at, normal, kind, o) => decalsOf().mark(at, normal, kind, o),
    get shatterer() { return shatterOf() }, get decals() { return decalsOf() },
  }
}
export { WEAPONS }
