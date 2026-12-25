/*
 * look3d-fx.js: эффекты отклика для look3d.js. Частицы (один Points на все), кольца,
 * взмах оружия, всплывающие числа (DOM поверх холста), тряска камеры, вспышка,
 * сжатие, ореол. Готовые наборы: hit, pickup, dust, boom, confetti; у каждого свой звук.
 */
import * as THREE from 'three'
import { CLAY_SQUASH } from './look3d-clay.js'
import { ownMaterial, mix as mix3 } from './look3d-parts.js'

const VERT = `
attribute float size; attribute float alpha; attribute float shape; attribute vec3 tint;
uniform float uScale;
varying vec3 vC; varying float vA; varying float vS;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
  vC = tint; vA = alpha; vS = shape;
}`
// shape: 0 мягкая точка, 1 искра-звёздочка, 2 пузырь, 3 квадратик конфетти.
const FRAG = `
varying vec3 vC; varying float vA; varying float vS;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p), a;
  if (vS < 0.5) a = smoothstep(1.0, 0.35, d);
  else if (vS < 1.5) a = max(smoothstep(0.5, 0.0, d), max(0.0, 1.0 - abs(p.x) * 7.0) * max(0.0, 1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 7.0) * max(0.0, 1.0 - abs(p.x)));
  else if (vS < 2.5) a = smoothstep(0.16, 0.0, abs(d - 0.78)) + smoothstep(0.3, 0.0, length(p - vec2(-0.3, 0.35))) * 0.8;
  else a = step(abs(p.x), 0.6) * step(abs(p.y), 0.35);
  a *= vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC, a);
}`

// Всплывающая надпись в пределах экрана w×h: центр x, y с половиной размера hw, hh (уже с масштабом)
// прижимается к краям с учётом выреза (safe: Golem.view.safe) и поднимается над джойстиком и кнопками
// (pads: Golem.view.pads). Точка мира за экраном остаётся за экраном: прижимаем, только когда за край
// вылезает сама надпись. → [x, y].
export function keepInView(x, y, hw, hh, w, h, safe, pads) {
  if (!(x >= 0 && x <= w && y >= 0 && y <= h)) return [x, y]
  const s = safe || {}
  const l = (s.left || 0) + 4, r = w - (s.right || 0) - 4, t = (s.top || 0) + 4, b = h - (s.bottom || 0) - 4
  x = r - l < hw * 2 ? (l + r) / 2 : Math.min(Math.max(x, l + hw), r - hw)
  y = b - t < hh * 2 ? (t + b) / 2 : Math.min(Math.max(y, t + hh), b - hh)
  if (pads) {
    const R = pads.right || {}, Lf = pads.left || {}
    if (R.w && x + hw > w - R.w && y + hh > h - R.h) y = Math.max(t + hh, h - R.h - hh)
    if (Lf.w && x - hw < Lf.w && y + hh > h - Lf.h) y = Math.max(t + hh, h - Lf.h - hh)
  }
  return [x, y]
}

export function makeFx(L) {
  const { scene, camera, THREE: T = THREE } = L
  const N = L.quality === 'low' ? 160 : 380
  const pos = new Float32Array(N * 3), tint = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), shape = new Float32Array(N)
  const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), drag = new Float32Array(N), s0 = new Float32Array(N), grow = new Float32Array(N)
  const geo = new T.BufferGeometry()
  const attr = (a, n) => { const b = new T.BufferAttribute(a, n); b.setUsage(T.DynamicDrawUsage); return b }
  geo.setAttribute('position', attr(pos, 3)); geo.setAttribute('tint', attr(tint, 3)); geo.setAttribute('size', attr(size, 1))
  geo.setAttribute('alpha', attr(alpha, 1)); geo.setAttribute('shape', attr(shape, 1))
  const mat = new T.ShaderMaterial({
    uniforms: { uScale: { value: 400 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: L.look.night ? T.AdditiveBlending : T.NormalBlending,
  })
  const points = new T.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  scene.add(points)
  let next = 0, alive = 0
  const col = new T.Color()
  const SHAPES = { dot: 0, spark: 1, star: 1, bubble: 2, confetti: 3 }
  const reduced = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch (_) { return false } })()

  // Место: Object3D, Vector3 или [x, y, z].
  const where = (at) => (at && at.isObject3D ? at.getWorldPosition(new T.Vector3()) : Array.isArray(at) ? new T.Vector3(+at[0] || 0, +at[1] || 0, +at[2] || 0) : at)
  // burst(место, { count, color или colors, speed, up, size, life, gravity, shape, spread, drag, grow, dir, cone })
  // dir (Vector3): вылет конусом вокруг направления, cone полуугол в радианах (0.5).
  const cd = new T.Vector3(), c1 = new T.Vector3(), c2 = new T.Vector3()
  function burst(at, o = {}) {
    const p = where(at)
    const n = Math.min(N, Math.round((o.count || 14) * (L.quality === 'low' ? 0.6 : 1)))
    const colors = [].concat(o.colors || o.color || '#ffffff')
    const cone = o.dir ? Math.cos(Math.min(Math.PI, o.cone === undefined ? 0.5 : o.cone)) : 0
    if (o.dir) { cd.copy(o.dir).normalize(); c1.set(Math.abs(cd.y) < 0.9 ? 0 : 1, Math.abs(cd.y) < 0.9 ? 1 : 0, 0).cross(cd).normalize(); c2.crossVectors(cd, c1) }
    for (let k = 0; k < n; k++) {
      const i = next; next = (next + 1) % N
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1) * (o.spread === undefined ? 1 : o.spread)
      const sp = (o.speed === undefined ? 4 : o.speed) * (0.45 + Math.random() * 0.55)
      vel[i * 3] = Math.sin(v) * Math.cos(u) * sp
      vel[i * 3 + 1] = Math.abs(Math.cos(v)) * sp * (o.down ? -1 : 1) + (o.up || 0)
      vel[i * 3 + 2] = Math.sin(v) * Math.sin(u) * sp
      if (o.dir) {
        const ct = 1 - Math.random() * (1 - cone), st = Math.sqrt(1 - ct * ct)
        const cu = Math.cos(u) * st, su = Math.sin(u) * st
        vel[i * 3] = (cd.x * ct + c1.x * cu + c2.x * su) * sp
        vel[i * 3 + 1] = (cd.y * ct + c1.y * cu + c2.y * su) * sp + (o.up || 0)
        vel[i * 3 + 2] = (cd.z * ct + c1.z * cu + c2.z * su) * sp
      }
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z
      col.set(colors[k % colors.length]).convertLinearToSRGB() // шейдер без перевода цвета: hex как есть
      tint[i * 3] = col.r; tint[i * 3 + 1] = col.g; tint[i * 3 + 2] = col.b
      max[i] = life[i] = (o.life || 0.6) * (0.7 + Math.random() * 0.5)
      s0[i] = size[i] = (o.size || 0.25) * (0.7 + Math.random() * 0.6)
      grav[i] = o.gravity === undefined ? -9 : o.gravity
      drag[i] = o.drag === undefined ? 2 : o.drag
      grow[i] = o.grow || 0
      shape[i] = SHAPES[o.shape] || 0
      alpha[i] = 1
    }
    alive = N
  }

  // Кольца-волны и взмах оружия.
  const rings = []
  function ring(at, o = {}) {
    const p = where(at)
    let r = rings.find((x) => !x.visible)
    if (!r) {
      if (rings.length > 6) r = rings[0]
      else { r = new T.Mesh(new T.RingGeometry(0.78, 1, 40), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide })); r.rotation.x = -Math.PI / 2; scene.add(r); rings.push(r) }
    }
    r.visible = true
    r.position.set(p.x, (o.y === undefined ? p.y : o.y) + 0.05, p.z)
    r.material.color.set(o.color || '#ffffff')
    r.userData.t = 0; r.userData.size = o.size || 1.6; r.userData.dur = o.life || 0.4
    r.scale.setScalar(0.1)
  }
  let slashMesh = null
  function slash(hero) {
    if (!slashMesh) {
      slashMesh = new T.Mesh(new T.RingGeometry(0.55, 0.95, 24, 1, -0.3, 2.4), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide, blending: T.AdditiveBlending }))
      slashMesh.rotation.set(-Math.PI / 2, 0, 0)
    }
    hero.add(slashMesh)
    slashMesh.position.set(0, 0.7, -0.15)
    slashMesh.userData.t = 0
    slashMesh.visible = true
  }

  // Всплывающие числа: DOM поверх холста, крупно и чётко на любом экране.
  const pops = []
  function text(at, str, o = {}) {
    const d = typeof document !== 'undefined' ? document : null
    if (!d || !d.body) return
    let e = pops.find((x) => !x.live)
    if (!e) {
      if (pops.length >= 14) e = pops[0]
      else { e = { el: d.createElement('div') }; e.el.className = 'golem-pop'; d.body.appendChild(e.el); pops.push(e) }
    }
    const p = where(at)
    e.live = true; e.t = 0; e.dur = o.life || 0.9; e.p = new T.Vector3(p.x, p.y + (o.lift === undefined ? 1.6 : o.lift), p.z)
    e.el.textContent = String(str)
    e.el.style.color = o.color || L.palette.gold
    e.el.style.fontSize = (o.size || 26) + 'px'
    e.el.style.display = 'block'
    e.w = e.h = -1 // размер надписи меряется в первом кадре (before)
  }
  const keepIn = (x, y, hw, hh, w, h) => {
    const gv = typeof window !== 'undefined' && window.Golem && window.Golem.view
    return keepInView(x, y, hw, hh, w, h, gv && gv.safe, gv && gv.pads)
  }

  // Тряска: смещение камеры на кадр отрисовки, игра его не видит.
  let shakeA = 0, shakeT = 0, shakeDur = 0.3
  const off = new T.Vector3()
  function shake(amount = 0.3, time = 0.3) { if (reduced) return; shakeA = Math.max(shakeA * (1 - shakeT / shakeDur), amount); shakeT = 0; shakeDur = time }

  // Вспышка: свой материал предмету (общий не трогаем), белый на time секунд.
  const flashes = new Set()
  function flash(obj, color = '#ffffff', time = 0.12) {
    if (obj.userData.anim) { obj.userData.anim.flash = time; return }
    // Объект вспыхивает сам (модель бестиария: общий материал вида, без копии материала на каждого врага).
    if (typeof obj.userData.flash === 'function') { obj.userData.flash(color, time); return }
    obj.traverse((m) => {
      if (!m.isMesh || m.userData.hull || !m.material.emissive) return
      if (!m.userData.ownMat) { m.material = ownMaterial(m.material); m.userData.ownMat = true }
      m.material.emissive.set(color)
      m.userData.flashT = time
      flashes.add(m)
    })
  }
  // Сжатие и растяжение: amount 0.25 по умолчанию; у персонажа через его анимацию.
  const squashes = new Set()
  // Пластилин (look3d-clay.js): сжатие сильнее.
  const sqK = L.look && L.look.clay ? CLAY_SQUASH : 1
  function squash(obj, amount = 0.25) {
    amount *= sqK
    if (obj.userData.anim) { obj.userData.anim.squash = amount; return }
    if (!obj.userData.baseScale) obj.userData.baseScale = obj.scale.clone()
    obj.userData.sq = amount
    squashes.add(obj)
  }
  // Ореол: спрайт с мягким пятном, свечение без постобработки.
  let glowTex = null
  function glow(obj, color, size = 1.4) {
    if (!glowTex && typeof document !== 'undefined') {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64
      const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = g; x.fillRect(0, 0, 64, 64)
      glowTex = new T.CanvasTexture(cv)
    }
    if (!glowTex) return null
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: color || L.palette.glow, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: L.look.night ? 0.9 : 0.55, toneMapped: false }))
    s.scale.setScalar(size)
    s.userData.hull = true
    obj.add(s)
    return s
  }

  // Дым и пыль гранёными кусками: пул многогранников одним InstancedMesh (и обводка в мультяшном).
  // smoke(машина | место, { color, count, size, up, life }): у машины из-под задних колёс.
  let puffs = null
  const PN = L.quality === 'low' ? 36 : 72
  function puffPool() {
    if (puffs) return puffs
    const g = new T.IcosahedronGeometry(1, L.look.geo === 'smooth' ? 1 : 0)
    if (!g.index) { const n = g.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new T.BufferAttribute(ix, 1)) }
    const mat = L.mat('#ffffff')
    const im = new T.InstancedMesh(g, mat, PN)
    im.frustumCulled = false; im.castShadow = false
    im.setColorAt(0, col.set('#ffffff'))
    scene.add(im)
    let hull = null
    if (L.parts && L.parts.hull) {
      if (!g.attributes.onrm) g.setAttribute('onrm', new T.BufferAttribute(g.attributes.normal.array.slice(), 3))
      hull = new T.InstancedMesh(g, L.parts.hull, PN); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; hull.userData.hull = true; scene.add(hull)
    }
    puffs = { im, hull, next: 0, live: 0, p: new Float32Array(PN * 3), v: new Float32Array(PN * 3), t: new Float32Array(PN), max: new Float32Array(PN), s: new Float32Array(PN), rot: new Float32Array(PN * 2) }
    for (let i = 0; i < PN; i++) im.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0))
    return puffs
  }
  const smokeColor = () => (L.look.night ? '#6b6488' : mix3(L.palette.path, '#ffffff', 0.45))
  function smoke(at, o = {}) {
    const pp = puffPool(), R = at && at.userData && at.userData.ride
    const pts = R ? R.rear.map((q) => at.localToWorld(q.clone())) : [where(at)]
    const n = o.count || 2, colors = [].concat(o.colors || o.color || smokeColor())
    const back = R ? new T.Vector3(0, 0, 1).applyQuaternion(at.getWorldQuaternion(new T.Quaternion())) : null
    for (const q of pts) for (let k = 0; k < n; k++) {
      const i = pp.next; pp.next = (pp.next + 1) % PN
      pp.p[i * 3] = q.x + (Math.random() - 0.5) * 0.3; pp.p[i * 3 + 1] = q.y + 0.1; pp.p[i * 3 + 2] = q.z + (Math.random() - 0.5) * 0.3
      const sp = o.speed === undefined ? 1.6 : o.speed
      pp.v[i * 3] = (Math.random() - 0.5) * sp + (back ? back.x * sp : 0); pp.v[i * 3 + 1] = (o.up === undefined ? 0.9 : o.up) * (0.6 + Math.random() * 0.6); pp.v[i * 3 + 2] = (Math.random() - 0.5) * sp + (back ? back.z * sp : 0)
      pp.t[i] = pp.max[i] = (o.life || 0.9) * (0.75 + Math.random() * 0.5)
      pp.s[i] = (o.size || 0.32) * (0.7 + Math.random() * 0.6)
      pp.rot[i * 2] = Math.random() * 6; pp.rot[i * 2 + 1] = (Math.random() - 0.5) * 4
      pp.im.setColorAt(i, col.set(colors[(k + i) % colors.length]))
    }
    pp.live = PN
    pp.im.instanceColor.needsUpdate = true
  }
  const pm = new T.Matrix4(), pq = new T.Quaternion(), pe = new T.Euler(), pv = new T.Vector3(), ps = new T.Vector3()
  function updatePuffs(dt) {
    if (!puffs || !puffs.live) return
    let any = 0
    const pp = puffs
    for (let i = 0; i < PN; i++) {
      if (pp.t[i] <= 0) continue
      pp.t[i] -= dt
      const k = Math.exp(-2.2 * dt)
      pp.v[i * 3] *= k; pp.v[i * 3 + 2] *= k; pp.v[i * 3 + 1] = pp.v[i * 3 + 1] * k + 0.6 * dt
      for (let a = 0; a < 3; a++) pp.p[i * 3 + a] += pp.v[i * 3 + a] * dt
      const f = 1 - Math.max(0, pp.t[i]) / pp.max[i]
      const sc = pp.t[i] <= 0 ? 0 : pp.s[i] * (0.5 + 1.6 * Math.sqrt(f)) * (f > 0.7 ? 1 - (f - 0.7) / 0.3 : 1)
      pp.rot[i * 2] += pp.rot[i * 2 + 1] * dt
      pp.im.setMatrixAt(i, pm.compose(pv.set(pp.p[i * 3], pp.p[i * 3 + 1], pp.p[i * 3 + 2]), pq.setFromEuler(pe.set(pp.rot[i * 2], pp.rot[i * 2] * 0.7, 0)), ps.setScalar(Math.max(0, sc))))
      if (pp.t[i] > 0) any++
    }
    pp.im.instanceMatrix.needsUpdate = true
    if (!any) pp.live = 0
  }

  // Пламя ускорения из выхлопных труб машины (или сзади предмета) на time секунд, с искрами.
  const flames = []
  let flameGeo = null
  function flameMesh() {
    if (!flameGeo) {
      flameGeo = new T.ConeGeometry(1, 1, L.look.geo === 'smooth' ? 10 : 6, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2)
      const n = flameGeo.attributes.position.count, c = new Float32Array(n * 3), tip = new T.Color('#ff5a1f'), base = new T.Color('#fff2a8')
      for (let i = 0; i < n; i++) { const z = flameGeo.attributes.position.getZ(i); const cc = base.clone().lerp(tip, Math.min(1, z)); c.set([cc.r, cc.g, cc.b], i * 3) }
      flameGeo.setAttribute('color', new T.BufferAttribute(c, 3))
    }
    const m = new T.Mesh(flameGeo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, blending: L.look.night ? T.AdditiveBlending : T.NormalBlending }))
    const core = new T.Mesh(flameGeo, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }))
    core.scale.set(0.45, 0.45, 0.55)
    m.add(core)
    m.userData.hull = true; core.userData.hull = true
    m.renderOrder = 4
    return m
  }
  function boost(target, time = 0.7, o = {}) {
    const R = target.userData && target.userData.ride
    const list = R ? R.exhaust : [{ at: new T.Vector3(0, 0.5, 0.6), dir: new T.Vector3(0, 0, 1) }]
    let f = flames.find((x) => x.target === target)
    if (!f) {
      f = { target, t: 0, meshes: list.map((e) => { const m = flameMesh(); m.position.copy(e.at); m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), e.dir); (R ? R.body : target).add(m); return m }), size: o.size || 1 }
      flames.push(f)
    }
    f.t = Math.max(f.t, time)
    for (const m of f.meshes) m.visible = true
    play('powerup', o)
  }
  function updateFlames(dt) {
    for (let j = flames.length - 1; j >= 0; j--) {
      const f = flames[j]
      f.t -= dt
      const k = f.t <= 0 ? 0 : Math.min(1, f.t / 0.15)
      for (const m of f.meshes) {
        m.visible = k > 0
        const fl = 0.75 + Math.random() * 0.5
        m.scale.set(0.11 * f.size * k * (0.9 + Math.random() * 0.2), 0.11 * f.size * k * (0.9 + Math.random() * 0.2), 0.7 * f.size * k * fl)
        if (k > 0 && Math.random() < dt * 14) burst(m.localToWorld(new T.Vector3(0, 0, 0.8)), { count: 1, colors: ['#fff2a8', '#ff8a2a'], speed: 1.5, life: 0.3, gravity: 0, size: 0.18, shape: 'spark' })
      }
      if (f.t <= 0) { for (const m of f.meshes) if (m.parent) m.parent.remove(m); flames.splice(j, 1) }
    }
  }

  const play = (name, o) => { if (o.sound !== false && globalThis.Golem) globalThis.Golem.sound.play(name) }
  const P = L.palette
  const presets = {
    hit(at, o = {}) { burst(at, { count: 14, colors: ['#ffffff', o.color || P.accent], speed: 6, life: 0.35, gravity: -3, size: 0.32, shape: 'spark' }); ring(at, { color: '#ffffff', size: 1.3, life: 0.25 }); shake(o.shake === undefined ? 0.18 : o.shake, 0.2); play('hit', o) },
    pickup(at, o = {}) { burst(at, { count: 12, colors: [o.color || P.gold, '#ffffff'], speed: 2.6, up: 2.5, life: 0.65, gravity: -2, size: 0.3, shape: 'star' }); ring(at, { color: o.color || P.gold, size: 1, life: 0.3 }); play('coin', o) },
    dust(at, o = {}) { burst(at, { count: 7, color: o.color || '#ffffff', speed: 1.4, up: 0.6, life: 0.5, gravity: 0.5, size: 0.42, grow: 0.9, spread: 0.6, drag: 4 }) },
    boom(at, o = {}) { burst(at, { count: 30, colors: ['#fff3b0', P.accent, P.danger, '#ffffff'], speed: 8, life: 0.7, gravity: -6, size: 0.45, shape: 'spark' }); burst(at, { count: 10, color: '#6b6478', speed: 2.5, up: 1.5, life: 0.9, gravity: 1, size: 0.8, grow: 0.8 }); ring(at, { color: P.accent, size: 3.2, life: 0.45 }); shake(o.shake === undefined ? 0.45 : o.shake, 0.4); play('explode', o) },
    confetti(at, o = {}) { burst(at, { count: 40, colors: [P.accent, P.danger, P.scenery, '#ffffff', P.glow], speed: 7, up: 4, life: 1.6, gravity: -7, size: 0.28, shape: 'confetti', drag: 1.5 }); play('win', o) },
  }

  function update(dt) {
    updatePuffs(dt)
    updateFlames(dt)
    if (alive) {
      let any = 0
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue
        life[i] -= dt
        if (life[i] <= 0) { alpha[i] = 0; size[i] = 0; continue }
        any++
        const k = Math.exp(-drag[i] * dt)
        vel[i * 3] *= k; vel[i * 3 + 2] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k + grav[i] * dt
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt
        const f = life[i] / max[i]
        alpha[i] = Math.min(1, f * 2.5)
        size[i] = s0[i] * (1 + grow[i] * (1 - f))
      }
      for (const n of ['position', 'tint', 'size', 'alpha', 'shape']) geo.attributes[n].needsUpdate = true
      if (!any) alive = 0
    }
    for (const r of rings) {
      if (!r.visible) continue
      r.userData.t += dt
      const k = r.userData.t / r.userData.dur
      if (k >= 1) { r.visible = false; continue }
      r.scale.setScalar(0.2 + r.userData.size * (1 - (1 - k) * (1 - k)))
      r.material.opacity = 0.9 * (1 - k)
    }
    if (slashMesh && slashMesh.visible) {
      slashMesh.userData.t += dt
      const k = slashMesh.userData.t / 0.22
      slashMesh.material.opacity = 0.85 * (1 - k)
      slashMesh.rotation.z = -1.2 + k * 2.4
      if (k >= 1) { slashMesh.visible = false; if (slashMesh.parent) slashMesh.parent.remove(slashMesh) }
    }
    for (const m of flashes) { m.userData.flashT -= dt; if (m.userData.flashT <= 0) { m.material.emissive.setScalar(0); flashes.delete(m) } }
    for (const o of squashes) {
      o.userData.sq *= Math.exp(-dt * 10)
      const s = o.userData.sq, b = o.userData.baseScale
      o.scale.set(b.x * (1 + s * 0.6), b.y * (1 - s), b.z * (1 + s * 0.6))
      if (s < 0.003) { o.scale.copy(b); squashes.delete(o) }
    }
  }

  // Перед отрисовкой: тряска и места чисел; после отрисовки камера возвращается.
  function before(dt, w, h) {
    mat.uniforms.uScale.value = (L.renderer.getPixelRatio() * h) / (2 * Math.tan((camera.fov * Math.PI) / 360))
    off.set(0, 0, 0)
    if (shakeA > 0) {
      shakeT += dt
      const k = Math.max(0, 1 - shakeT / shakeDur)
      if (k <= 0) shakeA = 0
      else { const a = shakeA * k * k; off.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 0.5); camera.position.add(off) }
    }
    const v = new T.Vector3()
    for (const e of pops) {
      if (!e.live) continue
      e.t += dt
      const k = e.t / e.dur
      if (k >= 1) { e.live = false; e.el.style.display = 'none'; continue }
      v.copy(e.p); v.y += k * 1.2
      v.project(camera)
      const behind = v.z > 1
      const s = k < 0.15 ? 0.4 + (k / 0.15) * 0.8 : 1.2 - Math.min(0.2, (k - 0.15) * 0.6)
      if (e.w < 0) { e.w = e.el.offsetWidth || 0; e.h = e.el.offsetHeight || 0 }
      const [x, y] = keepIn((v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h, (e.w * s) / 2, (e.h * s) / 2, w, h)
      e.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + s.toFixed(3) + ')'
      e.el.style.opacity = behind ? '0' : String(k > 0.7 ? (1 - k) / 0.3 : 1)
    }
  }
  function after() { if (off.lengthSq()) camera.position.sub(off) }

  return { burst, ring, slash, text, shake, flash, squash, glow, smoke, boost, ...presets, update, before, after }
}
