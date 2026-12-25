/*
 * look3d-boom.js: стрельба и взрывы для look3d-juice.js (шутер сверху, «танчики»). Всё в L.juice:
 *   hitstop(ms), slowmo(k, sec): стоп-кадр при попадании и замедление на добивании (Golem.time);
 *   muzzle(at, dir): направленная вспышка выстрела; puff(at, dir): дым из ствола; sparks(at, dir): искры;
 *   trail(obj): шлейф снаряда, пока он в сцене; shell(at, dir): гильза; debris(at, { dir }): обломки
 *   летят и отскакивают от пола; shockwave(at, { size }): кольцо по полу; stain(at, 'scorch' | 'paint' |
 *   'dent'): след на полу остаётся, самые старые плавно уходят; kick(dir, power): толчок камеры по
 *   направлению (отдача, взрыв); zoom(k): короткий наезд; recoil(obj, dir): откат ствола.
 *   Составные: tankShot(tank, dir), hit(target, dir, power), explosion(at, size).
 * Место: Object3D, Vector3 или [x, y, z]; направление: Vector3 или [x, y, z] (по полу y = 0).
 * Пулы на InstancedMesh и спрайтах: сколько ни стреляй, вызовов отрисовки столько же.
 */
import * as THREE from 'three'

// Сколько чего держим: следы по виду, искры, куски и гильзы, вспышки, кольца.
const LIMIT = { stain: 60, sparks: 140, pieces: 70, shells: 40, flashes: 8, rings: 6, glows: 4 }
const SMOKE_DAY = ['#dcd6cc', '#b3ada4', '#8f8982'], SMOKE_NIGHT = ['#6b6488', '#57516f', '#7d7699']
const HOT = ['#fff2a0', '#ffb020', '#ff6a1a']

export function makeBoom(L, J) {
  const T = L.THREE || THREE, { scene, camera, fx } = L, p = L.palette
  const G = globalThis.Golem
  const doc = typeof document !== 'undefined' ? document : null
  const mix = (G && G.looks && G.looks.mix) || ((a) => a)
  const low = L.quality === 'low', night = !!(L.look && L.look.night)
  const reduced = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch (_) { return false } })()
  const pos = (at) => (at && at.isObject3D ? at.getWorldPosition(new T.Vector3()) : at && at.isVector3 ? at.clone() : Array.isArray(at) ? new T.Vector3(+at[0] || 0, +at[1] || 0, +at[2] || 0) : new T.Vector3())
  const dirOf = (d) => (d && d.isVector3 ? d.clone() : Array.isArray(d) ? new T.Vector3(+d[0] || 0, +d[1] || 0, +d[2] || 0) : null)
  const floorAt = (x, z, o) => (o && o.floor !== undefined ? o.floor : L.heightAt ? L.heightAt(x, z) || 0 : 0)
  // Высота следа: у предмета пол под ним, у точки её y (или o.floor).
  const groundY = (at, P, o) => (o.floor !== undefined ? o.floor : at && at.isObject3D ? floorAt(P.x, P.z) : P.y)
  const smoke = night ? SMOKE_NIGHT : SMOKE_DAY
  const col = new T.Color(), m4 = new T.Matrix4(), q = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), sc = new T.Vector3()
  const ZERO = new T.Matrix4().makeScale(0, 0, 0)

  // ---------- время ----------
  const time = () => G && G.time
  function hitstop(ms = 60) { const t = time(); if (t && t.hitstop) t.hitstop(ms) }
  function slowmo(k = 0.3, sec = 0.3, back) { const t = time(); if (t && t.slowmo) t.slowmo(k, sec, back) }

  // ---------- текстуры (рисуются один раз, белые: цвет даёт материал) ----------
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  function tex(w, h, draw) {
    if (!doc) return null
    const c = doc.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d')
    if (x) draw(x, w, h)
    const t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    return t
  }
  const radial = (x, cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([k, c]) => g.addColorStop(k, c)); return g }
  const W = (a) => 'rgba(255,255,255,' + a + ')'
  const TX = {}
  const texOf = (k) => TX[k] || (TX[k] = DRAW[k]())
  const DRAW = {
    // Язык пламени вдоль +x от ствола и два боковых.
    flame: () => tex(128, 64, (x) => {
      x.translate(0, 32)
      const tongue = (len, wid) => {
        const g = x.createLinearGradient(0, 0, len, 0); g.addColorStop(0, W(1)); g.addColorStop(0.35, W(0.85)); g.addColorStop(1, W(0))
        x.fillStyle = g; x.beginPath(); x.moveTo(2, -wid); x.quadraticCurveTo(len * 0.45, -wid * 0.9, len, 0); x.quadraticCurveTo(len * 0.45, wid * 0.9, 2, wid); x.closePath(); x.fill()
      }
      tongue(124, 11)
      for (const a of [-0.85, 0.85]) { x.save(); x.translate(10, 0); x.rotate(a); tongue(52, 6); x.restore() }
      x.fillStyle = radial(x, 14, 0, 22, [[0, W(1)], [0.5, W(0.6)], [1, W(0)]]); x.fillRect(0, -32, 40, 64)
    }),
    soft: () => tex(64, 64, (x) => { x.fillStyle = radial(x, 32, 32, 32, [[0, W(1)], [0.35, W(0.5)], [1, W(0)]]); x.fillRect(0, 0, 64, 64) }),
    // Искра-чёрточка: голова справа яркая, хвост гаснет.
    streak: () => tex(64, 16, (x) => {
      const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, W(0)); g.addColorStop(0.35, W(1)); g.addColorStop(1, W(1))
      x.fillStyle = g; x.fillRect(0, 0, 64, 16)
      x.globalCompositeOperation = 'destination-in'
      const h = x.createLinearGradient(0, 0, 0, 16); h.addColorStop(0, W(0)); h.addColorStop(0.3, W(1)); h.addColorStop(0.7, W(1)); h.addColorStop(1, W(0))
      x.fillStyle = h; x.fillRect(0, 0, 64, 16)
    }),
    ring: () => tex(128, 128, (x) => { x.fillStyle = radial(x, 64, 64, 64, [[0, W(0)], [0.62, W(0)], [0.86, W(1)], [0.94, W(0.6)], [1, W(0)]]); x.fillRect(0, 0, 128, 128) }),
    // Гарь: пятна внахлёст с рваным краем и лучи копоти.
    scorch: () => tex(128, 128, (x) => {
      x.fillStyle = radial(x, 64, 64, 52, [[0, W(0.95)], [0.55, W(0.75)], [1, W(0)]]); x.fillRect(0, 0, 128, 128)
      for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = 18 + rnd() * 30, s = 8 + rnd() * 16; x.fillStyle = radial(x, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, [[0, W(0.7)], [1, W(0)]]); x.fillRect(0, 0, 128, 128) }
      x.strokeStyle = W(0.35); x.lineCap = 'round'
      for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, r0 = 26 + rnd() * 10, r1 = 46 + rnd() * 16; x.lineWidth = 2 + rnd() * 4; x.beginPath(); x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); x.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); x.stroke() }
    }),
    // Клякса: ядро, лепестки и брызги вокруг.
    paint: () => tex(128, 128, (x) => {
      x.fillStyle = W(1)
      const blob = (cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, 6.29); x.fill() }
      blob(64, 64, 24)
      for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = 16 + rnd() * 12; blob(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 8 + rnd() * 9) }
      for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, r = 40 + rnd() * 20; blob(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.5 + rnd() * 4) }
    }),
    // Вмятина: тёмный обод, дно светлее, блик с одной стороны (оттенки серого, цвет белый).
    dent: () => tex(128, 128, (x) => {
      x.fillStyle = radial(x, 64, 64, 56, [[0, 'rgba(90,84,78,.55)'], [0.6, 'rgba(40,36,34,.75)'], [0.78, 'rgba(25,22,20,.8)'], [0.86, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, 128, 128)
      x.fillStyle = radial(x, 50, 50, 30, [[0, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, 128, 128)
    }),
  }

  // ---------- следы на полу: InstancedMesh на вид, у каждого своя прозрачность ----------
  const STAIN = { scorch: { color: '#1c1714', y: 0.012 }, paint: { color: p.danger, y: 0.016 }, dent: { color: '#ffffff', y: 0.008 } }
  const layers = {}
  function layer(kind) {
    if (layers[kind]) return layers[kind]
    const n = LIMIT.stain, geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const alpha = new Float32Array(n)
    geo.setAttribute('aFade', new T.InstancedBufferAttribute(alpha, 1))
    const mat = new T.MeshBasicMaterial({ map: texOf(kind), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false })
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvFade = aFade;')
      sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= vFade;')
    }
    mat.customProgramCacheKey = () => 'golem-stain'
    const im = new T.InstancedMesh(geo, mat, n)
    im.frustumCulled = false; im.renderOrder = 1; im.receiveShadow = false
    const items = []
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, ZERO); im.setColorAt(i, col.set('#000000')); items.push({ on: false, age: 0, fade: -1, life: 0, a: 1, s: 1, rot: 0, p: new T.Vector3() }) }
    scene.add(im)
    return (layers[kind] = { im, items, alpha, next: 0, busy: 0 })
  }
  const FADE = 1.2
  function writeStain(Ly, i) {
    const it = Ly.items[i]
    let k = 0
    if (it.on) {
      const grow = Math.min(1, 0.55 + it.age * 9)
      const f = it.fade < 0 ? 1 : Math.max(0, 1 - it.fade / FADE)
      k = grow; Ly.alpha[i] = it.a * f
    } else Ly.alpha[i] = 0
    Ly.im.setMatrixAt(i, k ? m4.compose(it.p, q.setFromAxisAngle(v1.set(0, 1, 0), it.rot), sc.set(it.s * k, 1, it.s * k)) : ZERO)
  }
  // stain(место на полу, вид, { size, color, alpha, life }): остаётся; на месте 60-го по счёту плавно уходит самый старый.
  function stain(at, kind = 'scorch', o = {}) {
    const K = STAIN[kind] ? kind : 'scorch', Ly = layer(K), P = pos(at), n = LIMIT.stain
    const i = Ly.next, it = Ly.items[i]
    Ly.next = (i + 1) % n
    const ahead = Ly.items[(i + Math.max(4, Math.round(n / 6))) % n]
    if (ahead.on && ahead.fade < 0) ahead.fade = 0
    it.on = true; it.age = 0; it.fade = -1; it.life = o.life || 0
    it.a = o.alpha === undefined ? (K === 'paint' ? 0.92 : 0.85) : o.alpha
    it.s = (o.size || 1) * (0.85 + Math.random() * 0.3) * (K === 'dent' ? 0.8 : 1.4)
    it.rot = o.angle === undefined ? Math.random() * Math.PI * 2 : o.angle
    it.p.set(P.x, groundY(at, P, o) + STAIN[K].y, P.z)
    Ly.im.setColorAt(i, col.set(o.color || STAIN[K].color))
    Ly.im.instanceColor.needsUpdate = true
    writeStain(Ly, i)
    Ly.busy = 1
    return it
  }
  function updateStains(dt) {
    for (const kind in layers) {
      const Ly = layers[kind]
      if (!Ly.busy) continue
      let any = 0
      for (let i = 0; i < Ly.items.length; i++) {
        const it = Ly.items[i]
        if (!it.on) continue
        it.age += dt
        if (it.life && it.fade < 0 && it.age > it.life) it.fade = 0
        if (it.fade >= 0) { it.fade += dt; if (it.fade >= FADE) it.on = false }
        if (it.age < 0.12 || it.fade >= 0 || !it.on) { writeStain(Ly, i); any = 1 }
        if (it.on && it.life) any = 1
      }
      Ly.im.instanceMatrix.needsUpdate = true
      Ly.im.geometry.attributes.aFade.needsUpdate = true
      Ly.busy = any
    }
  }

  // ---------- искры-чёрточки: вытянуты по скорости, повёрнуты к камере ----------
  let sparkPool = null
  function sparkMesh() {
    if (sparkPool) return sparkPool
    const n = low ? 60 : LIMIT.sparks
    // Ночью искры светятся (сложение), днём яркие поверх земли (иначе на светлом их не видно).
    const im = new T.InstancedMesh(new T.PlaneGeometry(1, 1).translate(-0.5, 0, 0), new T.MeshBasicMaterial({ map: texOf('streak'), transparent: true, depthWrite: false, blending: night ? T.AdditiveBlending : T.NormalBlending, toneMapped: false, side: T.DoubleSide }), n)
    im.frustumCulled = false; im.renderOrder = 9
    const items = []
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, ZERO); im.setColorAt(i, col.set('#000000')); items.push({ t: 1, life: 0, p: new T.Vector3(), v: new T.Vector3(), c: new T.Color(), w: 0.05, len: 1, g: -14, drag: 2, floor: 0 }) }
    scene.add(im)
    return (sparkPool = { im, items, next: 0, live: 0 })
  }
  const up = new T.Vector3(0, 1, 0)
  // Случайное направление в конусе вокруг d (полуугол cone); без d: вверх полусферой.
  function inCone(out, d, cone) {
    if (!d) { out.set(Math.random() - 0.5, 0.25 + Math.random() * 0.75, Math.random() - 0.5); return out.normalize() }
    const a = v2.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(), b = v3.crossVectors(d, a)
    const ct = 1 - Math.random() * (1 - Math.cos(cone)), st = Math.sqrt(Math.max(0, 1 - ct * ct)), u = Math.random() * Math.PI * 2
    return out.copy(d).multiplyScalar(ct).addScaledVector(a, Math.cos(u) * st).addScaledVector(b, Math.sin(u) * st)
  }
  // sparks(место, направление, { count, speed, cone, colors, life, size, gravity })
  function sparks(at, dir, o = {}) {
    const S = sparkMesh(), P = pos(at), d = dirOf(dir), colors = [].concat(o.colors || o.color || HOT)
    if (d) d.normalize()
    const n = Math.round((o.count || 12) * (low ? 0.6 : 1)), fl = floorAt(P.x, P.z, o)
    for (let k = 0; k < n; k++) {
      const it = S.items[S.next]; S.next = (S.next + 1) % S.items.length
      it.t = 0; it.life = (o.life || 0.35) * (0.6 + Math.random() * 0.7)
      it.p.copy(P); inCone(it.v, d, o.cone === undefined ? 0.6 : o.cone).multiplyScalar((o.speed || 11) * (0.35 + Math.random() * 0.65))
      it.c.set(colors[k % colors.length]); it.w = 0.11 * (o.size || 1); it.len = o.size || 1; it.g = o.gravity === undefined ? -14 : o.gravity; it.drag = 2.5; it.floor = fl
    }
    S.live = 1
  }
  function updateSparks(dt) {
    const S = sparkPool
    if (!S || !S.live) return
    let any = 0
    camera.getWorldPosition(v3)
    const cam = v3.clone()
    for (let i = 0; i < S.items.length; i++) {
      const it = S.items[i]
      if (it.t >= it.life) continue
      it.t += dt
      if (it.t >= it.life) { S.im.setMatrixAt(i, ZERO); continue }
      any = 1
      it.v.multiplyScalar(Math.exp(-it.drag * dt)); it.v.y += it.g * dt
      it.p.addScaledVector(it.v, dt)
      if (it.p.y < it.floor + 0.02) { it.p.y = it.floor + 0.02; it.v.y = Math.abs(it.v.y) * 0.3; it.v.x *= 0.7; it.v.z *= 0.7 }
      const f = 1 - it.t / it.life, speed = it.v.length()
      const X = speed > 1e-4 ? v1.copy(it.v).divideScalar(speed) : v1.set(1, 0, 0)
      const Z = v2.copy(cam).sub(it.p); Z.addScaledVector(X, -Z.dot(X))
      if (Z.lengthSq() < 1e-8) Z.set(0, 1, 0).addScaledVector(X, -X.y)
      Z.normalize()
      const Y = sc.crossVectors(Z, X)
      m4.makeBasis(X, Y, Z)
      m4.scale(v3.set(Math.max(0.05, Math.min(1.2, speed * 0.05)) * it.len * (0.4 + 0.6 * f), it.w * (night ? 0.5 + 0.5 * f : f), 1))
      m4.setPosition(it.p)
      S.im.setMatrixAt(i, m4)
      S.im.setColorAt(i, night ? col.copy(it.c).multiplyScalar(f) : it.c)
    }
    S.im.instanceMatrix.needsUpdate = true
    if (S.im.instanceColor) S.im.instanceColor.needsUpdate = true
    S.live = any
  }

  // ---------- куски: обломки и гильзы, падают, отскакивают, лежат, тают ----------
  const pools = {}
  function piecePool(kind) {
    if (pools[kind]) return pools[kind]
    const n = kind === 'shell' ? LIMIT.shells : LIMIT.pieces
    let g = kind === 'shell' ? new T.CylinderGeometry(0.5, 0.5, 1, 8) : kind === 'plank' ? new T.BoxGeometry(1, 1, 1) : new T.DodecahedronGeometry(0.6, 0)
    if (!g.index) { const c = g.attributes.position.count, ix = new Uint32Array(c); for (let i = 0; i < c; i++) ix[i] = i; g.setIndex(new T.BufferAttribute(ix, 1)) }
    const mat = L.mat ? L.mat('#ffffff') : new T.MeshLambertMaterial({ color: '#ffffff' })
    const im = new T.InstancedMesh(g, mat, n)
    im.frustumCulled = false; im.castShadow = !low; im.receiveShadow = false
    const items = []
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, ZERO); im.setColorAt(i, col.set('#ffffff')); items.push({ on: false, t: 0, life: 0, p: new T.Vector3(), v: new T.Vector3(), q: new T.Quaternion(), w: new T.Vector3(), s: new T.Vector3(1, 1, 1), half: 0.1, floor: 0, rest: false, hits: 0, sound: null }) }
    scene.add(im)
    let hull = null
    if (L.parts && L.parts.hull) {
      if (!g.attributes.onrm) g.setAttribute('onrm', new T.BufferAttribute(g.attributes.normal.array.slice(), 3))
      hull = new T.InstancedMesh(g, L.parts.hull, n); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; hull.userData.hull = true; scene.add(hull)
    }
    return (pools[kind] = { im, hull, items, next: 0, live: 0, kind })
  }
  function spawnPiece(kind, P, vel, size, color, o) {
    const Pl = piecePool(kind), it = Pl.items[Pl.next], i = Pl.next
    Pl.next = (Pl.next + 1) % Pl.items.length
    it.on = true; it.t = 0; it.life = o.stay === undefined ? (kind === 'shell' ? 3 : 4) : o.stay
    it.p.copy(P); it.v.copy(vel); it.rest = false; it.hits = 0
    it.q.setFromEuler(new T.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6))
    it.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(kind === 'shell' ? 40 : 22)
    if (kind === 'shell') it.s.set(size * 0.4, size, size * 0.4)
    else it.s.set(size * (0.7 + Math.random() * 0.6), size * (0.5 + Math.random() * 0.5), size * (0.7 + Math.random() * 0.6))
    it.half = kind === 'shell' ? size * 0.2 : Math.min(it.s.x, it.s.y, it.s.z) * 0.5
    it.floor = floorAt(P.x, P.z, o)
    it.sound = o.sound === false ? null : kind === 'shell' ? 'casing' : null
    Pl.im.setColorAt(i, col.set(color))
    Pl.im.instanceColor.needsUpdate = true
    Pl.live = 1
  }
  const dq = new T.Quaternion(), ax = new T.Vector3()
  function updatePieces(dt) {
    for (const kind in pools) {
      const Pl = pools[kind]
      if (!Pl.live) continue
      let any = 0
      for (let i = 0; i < Pl.items.length; i++) {
        const it = Pl.items[i]
        if (!it.on) continue
        it.t += dt
        if (it.t >= it.life) { it.on = false; Pl.im.setMatrixAt(i, ZERO); continue }
        any = 1
        // Настоящая геометрия уровня (L.solid, look3d-collide.js): кусок отскакивает от стен, ящиков и ступеней.
        if (!it.rest && L.solid && L.solid.ready) solidPiece(it, dt, kind)
        else if (!it.rest) {
          it.v.y -= 22 * dt
          it.p.addScaledVector(it.v, dt)
          const wl = it.w.length()
          if (wl > 1e-3) { dq.setFromAxisAngle(ax.copy(it.w).divideScalar(wl), wl * dt); it.q.premultiply(dq) }
          if (it.p.y - it.half < it.floor) {
            it.p.y = it.floor + it.half
            if (it.v.y < -1.6) {
              it.v.y *= -0.38; it.v.x *= 0.62; it.v.z *= 0.62; it.w.multiplyScalar(0.55)
              if (!it.hits++ && it.sound) J.sfx(it.sound, { snd: { vol: 0.5 } }, it.p)
            } else {
              it.rest = true; it.v.set(0, 0, 0); it.w.set(0, 0, 0)
              // Гильза ложится на бок, кусок остаётся как упал.
              if (kind === 'shell') { it.q.setFromEuler(new T.Euler(Math.PI / 2, 0, Math.random() * Math.PI * 2, 'YXZ')) }
            }
          }
        }
        const fade = Math.min(1, (it.life - it.t) / 0.5)
        Pl.im.setMatrixAt(i, m4.compose(it.p, it.q, sc.copy(it.s).multiplyScalar(Math.max(0.0001, fade))))
      }
      Pl.im.instanceMatrix.needsUpdate = true
      Pl.live = any
    }
  }
  const SP = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: false }
  function solidPiece(it, dt, kind) {
    SP.x = it.p.x; SP.y = it.p.y; SP.z = it.p.z; SP.vx = it.v.x; SP.vy = it.v.y; SP.vz = it.v.z
    const hit = L.solid.ball(SP, dt, { r: Math.max(0.03, it.half), bounce: 0.38, fric: 0.4, grav: 22 })
    it.p.set(SP.x, SP.y, SP.z); it.v.set(SP.vx, SP.vy, SP.vz)
    const wl = it.w.length()
    if (wl > 1e-3) { dq.setFromAxisAngle(ax.copy(it.w).divideScalar(wl), wl * dt); it.q.premultiply(dq) }
    if (hit > 1.6) { it.w.multiplyScalar(0.55); if (!it.hits++ && it.sound) J.sfx(it.sound, { snd: { vol: 0.5 } }, it.p) }
    if (SP.ground && it.v.lengthSq() < 0.6) {
      it.rest = true; it.v.set(0, 0, 0); it.w.set(0, 0, 0)
      if (kind === 'shell') it.q.setFromEuler(new T.Euler(Math.PI / 2, 0, Math.random() * Math.PI * 2, 'YXZ'))
    }
  }
  // debris(место, { count, colors, size, speed, up, dir, cone, kind: 'rock' | 'plank', stay })
  function debris(at, o = {}) {
    const P = pos(at), d = dirOf(o.dir), colors = [].concat(o.colors || o.color || [p.rock, mix(p.rock, '#000000', 0.35), p.wood])
    if (d) d.setY(0).normalize()
    const n = Math.round((o.count || 8) * (low ? 0.6 : 1)), sp = o.speed || 6, size = o.size || 0.2
    for (let k = 0; k < n; k++) {
      const v = d ? inCone(new T.Vector3(), d, o.cone === undefined ? 1.2 : o.cone) : new T.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize()
      v.multiplyScalar(sp * (0.35 + Math.random() * 0.65)); v.y = (o.up === undefined ? 5 : o.up) * (0.5 + Math.random() * 0.7)
      spawnPiece(o.kind === 'plank' ? 'plank' : 'rock', P, v, size * (0.6 + Math.random() * 0.8), colors[k % colors.length], o)
    }
  }
  // shell(место, направление выброса, { size, color, speed }): гильза вбок, звенит о пол.
  function shell(at, dir, o = {}) {
    const P = pos(at), d = dirOf(dir) || new T.Vector3(1, 0, 0)
    d.setY(0).normalize()
    const v = d.multiplyScalar((o.speed || 3.5) * (0.8 + Math.random() * 0.4)).add(v1.set((Math.random() - 0.5) * 1.2, 3 + Math.random() * 1.5, (Math.random() - 0.5) * 1.2))
    spawnPiece('shell', P, v, (o.size || 1) * 0.16, o.color || '#e3b04b', o)
  }

  // ---------- вспышки ствола, свет на полу, кольца ----------
  const flashes = [], glows = [], rings = []
  function pooled(list, max, make) { let m = list.find((x) => !x.visible); if (!m) { if (list.length >= max) m = list[0]; else { m = make(); list.push(m) } } m.visible = true; return m }
  const flatGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const makeFlash = () => { const mm = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0, 0), new T.MeshBasicMaterial({ map: texOf('flame'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide })); mm.renderOrder = 10; mm.frustumCulled = false; scene.add(mm); return mm }
  const makeGlow = () => { const mm = new T.Mesh(flatGeo, new T.MeshBasicMaterial({ map: texOf('soft'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); mm.renderOrder = 3; mm.frustumCulled = false; scene.add(mm); return mm }
  const makeRing = () => { const mm = new T.Mesh(flatGeo, new T.MeshBasicMaterial({ map: texOf('ring'), transparent: true, depthWrite: false, toneMapped: false })); mm.renderOrder = 4; mm.frustumCulled = false; scene.add(mm); return mm }
  // warm(): все пулы сразу, а не при первом выстреле, обломке или следе (Дима 01.12: реализм «жёстко подвисает»): движок
  // зовёт L.warm() при загрузке, и шейдеры собираются тогда, а не посреди игры (первый обломок стоил до 0,4 с).
  function warm() {
    for (const k in STAIN) layer(k)
    sparkMesh()
    for (const k of ['rock', 'shell', 'plank']) piecePool(k)
    for (const [list, make] of [[flashes, makeFlash], [glows, makeGlow], [rings, makeRing]]) if (!list.length) { const m = make(); m.visible = false; list.push(m) }
  }
  // muzzle(место, направление, { size, color, life }): язык пламени по стволу и два боковых, белое ядро.
  function muzzle(at, dir, o = {}) {
    const P = pos(at), X = (dirOf(dir) || new T.Vector3(0, 0, -1)).normalize(), s = o.size || 1
    camera.getWorldPosition(v3)
    const Z = v2.copy(v3).sub(P); Z.addScaledVector(X, -Z.dot(X))
    if (Z.lengthSq() < 1e-8) Z.set(0, 1, 0).addScaledVector(X, -X.y)
    Z.normalize()
    const Y = sc.crossVectors(Z, X)
    const basis = new T.Matrix4().makeBasis(X, Y, Z)
    for (const [c, k] of [[o.color || '#ffc34d', 1], ['#ffffff', 0.5]]) {
      const m = pooled(flashes, LIMIT.flashes, makeFlash)
      m.position.copy(P); m.quaternion.setFromRotationMatrix(basis)
      m.material.color.set(c)
      m.userData.j = { t: 0, life: o.life || 0.075, len: 2.2 * s * k * (0.85 + Math.random() * 0.3), wid: 1.3 * s * k * (Math.random() < 0.5 ? -1 : 1) }
      m.scale.set(m.userData.j.len, m.userData.j.wid, 1)
    }
    J.sprite(P, { color: o.color || '#ffb347', size: 0.5 * s, grow: 1.6 * s, life: 0.1, opacity: 0.8 })
    if (o.ground !== false) glow(v1.set(P.x, floorAt(P.x, P.z, o), P.z).addScaledVector(X, 0.6 * s), { size: 2.6 * s, life: 0.12, color: '#ffb347' })
  }
  // Свет на полу без источника света (шейдеры не перестраиваются): мягкое пятно с добавлением.
  function glow(at, o = {}) {
    const P = pos(at)
    const m = pooled(glows, LIMIT.glows, makeGlow)
    m.position.set(P.x, P.y + 0.03, P.z)
    m.material.color.set(o.color || '#ffb347')
    m.userData.j = { t: 0, life: o.life || 0.3, size: o.size || 4, op: o.opacity || (night ? 1 : 0.7) }
    m.scale.setScalar(m.userData.j.size)
  }
  // shockwave(место, { size, color, life, dust }): яркое кольцо бежит по полу, за ним пыльное.
  function shockwave(at, o = {}) {
    const P = pos(at), y = groundY(at, P, o) + 0.04
    const go = (color, add, size, life, op) => {
      const m = pooled(rings, LIMIT.rings, makeRing)
      m.position.set(P.x, y, P.z)
      m.material.color.set(color); m.material.blending = add ? T.AdditiveBlending : T.NormalBlending
      m.userData.j = { t: 0, life, size, op }
      m.scale.setScalar(0.1)
    }
    const s = o.size || 4
    go(o.color || '#fff4d6', true, s, o.life || 0.32, 1)
    if (o.dust !== false) go(night ? '#8a84a8' : mix(p.path || '#d8c8a8', '#ffffff', 0.35), false, s * 1.35, (o.life || 0.32) * 2.2, 0.55)
  }
  function updateMeshes(dt) {
    for (const m of flashes) {
      if (!m.visible) continue
      const j = m.userData.j; j.t += dt
      const k = j.t / j.life
      if (k >= 1) { m.visible = false; continue }
      m.scale.set(j.len * (1 + k * 0.35), j.wid * (1 - k * 0.3), 1)
      m.material.opacity = 1 - k * k
    }
    for (const m of glows) {
      if (!m.visible) continue
      const j = m.userData.j; j.t += dt
      const k = j.t / j.life
      if (k >= 1) { m.visible = false; continue }
      m.material.opacity = j.op * (1 - k) * (1 - k)
    }
    for (const m of rings) {
      if (!m.visible) continue
      const j = m.userData.j; j.t += dt
      const k = j.t / j.life
      if (k >= 1) { m.visible = false; continue }
      m.scale.setScalar(0.1 + j.size * (1 - Math.pow(1 - k, 3)))
      m.material.opacity = j.op * Math.pow(1 - k, 1.5)
    }
  }

  // ---------- дым из ствола и шлейф снаряда ----------
  // puff(место, направление, { count, size, colors }): клубы конусом по стволу, расплываются и поднимаются.
  function puff(at, dir, o = {}) {
    const P = pos(at), d = dirOf(dir), s = o.size || 1, colors = o.colors || (o.color ? [o.color] : smoke)
    fx.burst(P, { dir: d || undefined, cone: o.cone === undefined ? 0.5 : o.cone, count: o.count || 9, speed: 3.6 * s, colors, size: 0.6 * s, grow: 2.4, life: 1.1, gravity: 0.7, drag: 3.2, spread: d ? undefined : 0.5 })
    if (fx.smoke && o.chunky !== false) fx.smoke(d ? v1.copy(P).addScaledVector(d.normalize(), 0.4 * s) : P, { count: 2, colors, size: 0.2 * s, speed: 0.6, up: 0.5, life: 0.7 })
  }
  const trails = []
  // trail(снаряд, { color, size, every }): дымный след, пока снаряд в сцене; вернёт функцию «остановить».
  function trail(obj, o = {}) {
    if (!obj || !obj.isObject3D) return () => {}
    const tr = { obj, last: obj.getWorldPosition(new T.Vector3()), acc: 0, o }
    trails.push(tr)
    return () => { const i = trails.indexOf(tr); if (i >= 0) trails.splice(i, 1) }
  }
  function updateTrails() {
    for (let i = trails.length - 1; i >= 0; i--) {
      const tr = trails[i], o = tr.o
      if (!tr.obj.parent) { trails.splice(i, 1); continue }
      const cur = tr.obj.getWorldPosition(v1), d = cur.distanceTo(tr.last), step = o.every || 0.3, s = o.size || 1
      if (d > 8) { tr.last.copy(cur); continue }
      tr.acc += d
      while (tr.acc >= step) {
        tr.acc -= step
        const at = v2.copy(tr.last).lerp(cur, 1 - tr.acc / Math.max(d, 1e-6))
        fx.burst(at, { count: 1, colors: o.colors || smoke, speed: 0.3, life: 0.55, gravity: 0.6, size: 0.3 * s, grow: 1.8, drag: 3 })
        if (o.hot !== false) fx.burst(at, { count: 1, colors: [o.color || '#ffd27a'], speed: 0, life: 0.14, gravity: 0, size: 0.24 * s, drag: 0 })
      }
      tr.last.copy(cur)
    }
  }

  // ---------- камера: толчок по направлению и наезд ----------
  const kOff = new T.Vector3(), kVel = new T.Vector3(), kApplied = new T.Vector3()
  let zoomK = 0, fov0 = 0, zoomed = false
  // kick(направление, сила): камера уходит по направлению (сила 1 около 0.3 единицы) и пружиной возвращается.
  function kick(dir, power = 0.3) {
    if (reduced) return
    const d = dirOf(dir)
    if (!d || d.lengthSq() < 1e-8) return
    kVel.addScaledVector(d.normalize(), power * 9)
  }
  function zoom(k = 0.03) { if (!reduced) zoomK = Math.min(0.12, zoomK + k) }
  function before(dt) {
    const K = 260, C = 17
    if (kVel.lengthSq() > 1e-8 || kOff.lengthSq() > 1e-8) {
      const n = dt > 0.02 ? 2 : 1, h = dt / n
      for (let i = 0; i < n; i++) { kVel.addScaledVector(kOff, -K * h).multiplyScalar(Math.max(0, 1 - C * h)); kOff.addScaledVector(kVel, h) }
      if (kOff.length() > 1.5) kOff.setLength(1.5)
      if (kOff.lengthSq() < 1e-8 && kVel.lengthSq() < 1e-6) { kOff.set(0, 0, 0); kVel.set(0, 0, 0) }
      camera.position.add(kOff); kApplied.copy(kOff)
    }
    zoomK *= Math.exp(-dt * 9)
    if (camera.isPerspectiveCamera && zoomK > 1e-4) { fov0 = camera.fov; camera.fov = fov0 * (1 - zoomK); camera.updateProjectionMatrix(); zoomed = true }
  }
  function after() {
    if (kApplied.lengthSq()) { camera.position.sub(kApplied); kApplied.set(0, 0, 0) }
    if (zoomed) { camera.fov = fov0; camera.updateProjectionMatrix(); zoomed = false }
  }

  // recoil(ствол, направление выстрела, сила): ствол рывком назад и плавно на место.
  function recoil(obj, dir, amount = 0.25) {
    if (!obj || !obj.isObject3D || !obj.parent) return
    const d = dirOf(dir) || new T.Vector3(0, 0, -1)
    obj.parent.updateMatrixWorld(true)
    const back = d.normalize().negate().transformDirection(new T.Matrix4().copy(obj.parent.matrixWorld).invert())
    const u = obj.userData
    if (!u.gjRec) u.gjRecBase = obj.position.clone()
    u.gjRec = (u.gjRec || 0) + 1
    J.anim(0.3, (k) => { const c = k < 0.12 ? k / 0.12 : Math.pow(1 - (k - 0.12) / 0.88, 2); obj.position.copy(u.gjRecBase).addScaledVector(back, amount * c) }, () => { if (--u.gjRec <= 0) { obj.position.copy(u.gjRecBase); u.gjRec = 0 } })
  }
  // Радиус и высота цели по её рамке: искры и обломки из её края к стрелку, клякса за ней.
  const box = new T.Box3(), bs = new T.Vector3()
  function sizeOf(obj) {
    if (!obj || !obj.isObject3D) return { r: 0.5, h: 1 }
    box.setFromObject(obj); box.getSize(bs)
    return isFinite(bs.x) && bs.x > 0 ? { r: Math.max(bs.x, bs.z) / 2, h: bs.y } : { r: 0.5, h: 1 }
  }
  function colorOf(obj) {
    let c = null
    if (obj && obj.traverse) obj.traverse((m) => { if (!c && m.isMesh && !m.userData.hull && m.material && m.material.color) c = '#' + m.material.color.getHexString() })
    return c || p.danger
  }

  // ---------- составные ----------
  // tankShot(танк, направление, { muzzle, barrel, bullet, size, shell, sound }): вспышка, дым, искры, откат
  // ствола и корпуса, толчок камеры назад, гильза вбок, след гари у ствола, шлейф снаряда bullet.
  function tankShot(tank, dir, o = {}) {
    const M = o.muzzle || (tank && tank.userData && tank.userData.muzzle) || tank, s = o.size || 1
    const d = dirOf(dir) || (M && M.isObject3D ? M.getWorldDirection(new T.Vector3()).negate() : new T.Vector3(0, 0, -1))
    d.normalize()
    const from = pos(M)
    if (M === tank) from.addScaledVector(d, 1.1 * s).setY(from.y + 0.6 * s)
    muzzle(from, d, { size: 1.3 * s })
    sparks(from, d, { count: 7, cone: 0.35, speed: 15, life: 0.25 })
    puff(from, d, { size: s, count: 6 })
    const side = new T.Vector3(-d.z, 0, d.x)
    puff(from, side, { size: 0.6 * s, count: 2, cone: 0.3, chunky: false })
    puff(from, side.clone().negate(), { size: 0.6 * s, count: 2, cone: 0.3, chunky: false })
    const barrel = o.barrel || (tank && tank.userData && tank.userData.barrel)
    if (barrel) recoil(barrel, d, 0.28 * s)
    if (tank && tank.isObject3D && o.knock !== false) { J.knock(tank, d.clone().negate(), 2.2 * s); fx.squash(tank, 0.06) }
    kick(d.clone().negate(), 0.45 * s)
    fx.shake(0.1 * s, 0.12)
    if (o.shell !== false) shell(v1.copy(from).addScaledVector(d, -1.1 * s), side, { size: 1.8 * s, speed: 3 })
    if (o.mark !== false) stain([from.x + d.x * 0.7 * s, floorAt(from.x, from.z, o), from.z + d.z * 0.7 * s], 'scorch', { size: 0.45 * s, alpha: 0.35, life: 8 })
    if (o.bullet) trail(o.bullet, { size: s })
    J.sfx(o.sound || 'cannon', o, from)
    return { from, dir: d }
  }
  // hit(цель, направление снаряда, сила, { at, material, color, stain, stop }): стоп-кадр, белая вспышка,
  // отброс, искры назад к стрелку, обломки вперёд, клякса на полу за целью, толчок камеры.
  function hit(target, dir, power = 1, o = {}) {
    const d = (dirOf(dir) || new T.Vector3(0, 0, -1)).setY(0).normalize(), k = Math.min(2, power)
    const real = target && target.isObject3D && target.userData.kind !== 'crowd', size = real ? sizeOf(target) : { r: 0.5, h: 1 }
    const base = pos(target), P = o.at ? pos(o.at) : base.clone().addScaledVector(d, -size.r * 0.8).setY(base.y + Math.min(1.2, size.h * 0.6))
    if (o.stop !== false) hitstop(o.stop || 40 + 25 * Math.min(1, k))
    if (real) { fx.flash(target, '#ffffff', 0.08 + 0.05 * k); fx.squash(target, 0.12 + 0.06 * k); J.knock(target, d, 2.5 * k) }
    const c = o.color || (real ? colorOf(target) : p.danger)
    sparks(P, d.clone().negate().setY(0.4), { count: Math.round(8 + 6 * k), cone: 1.1, speed: 10 })
    sparks(P, d, { count: 4, cone: 0.4, speed: 13, colors: ['#ffffff', c] })
    debris(P, { dir: d, count: Math.round(3 + 3 * k), colors: [c, mix(c, '#000000', 0.4), '#ffffff'], size: 0.17, speed: 5, up: 3.5, stay: 2.5 })
    J.sprite(P, { color: '#ffffff', size: 0.8 + 0.3 * k, grow: 1.4 + 0.4 * k, life: 0.12, opacity: 0.9, top: true })
    if (o.stain !== false) { const at = base.clone().addScaledVector(d, size.r + 0.4 + 0.2 * k); stain([at.x, floorAt(at.x, at.z, o), at.z], o.stain || 'paint', { color: c, size: 0.6 + 0.3 * k }) }
    kick(d, 0.18 * k); zoom(0.015 * k)
    fx.shake(0.06 + 0.06 * k, 0.15)
    J.sfx(o.sound || (o.material ? 'hit_' + o.material : 'hit_metal'), o, P)
  }
  // explosion(место, размер, { colors, stop, sound }): стоп-кадр, вспышка, огненный шар и дым, искры,
  // обломки, ударная волна, гарь и вмятина на полу, свет на полу, толчок камеры от взрыва, тряска.
  function explosion(at, size = 1, o = {}) {
    const P = pos(at), s = Math.max(0.3, Math.min(3, size)), fl = floorAt(P.x, P.z, o)
    if (P.y < fl + 0.3) P.y = fl + 0.3
    if (o.stop !== false) hitstop(o.stop || 45 + 35 * Math.min(1, s))
    // Вспышка сразу крупная: стоп-кадр держит самый яркий миг.
    J.sprite(P, { color: '#ffffff', size: 2.4 * s, grow: 3.6 * s, life: 0.14, opacity: 1, top: true })
    J.sprite(P, { color: '#ffb347', size: 3 * s, grow: 5.2 * s, life: 0.3, opacity: 0.85, top: true })
    glow([P.x, fl, P.z], { size: 8 * s, life: 0.45 })
    if (fx.smoke) {
      fx.smoke(P, { count: Math.round(8 * s), colors: ['#fff3b0', '#ffb347', '#ff6a2a'], size: 0.55 * s, speed: 5 * s, up: 1.4, life: 0.5 })
      // Тёмный дым чуть позже огня: в миг вспышки его нет.
      const at = P.clone()
      J.anim(0.1, () => {}, () => fx.smoke(at, { count: Math.round(9 * s), colors: night ? SMOKE_NIGHT : ['#77727b', '#97929b', '#615e66'], size: 0.42 * s, speed: 3.4 * s, up: 1.8, life: 1.2 }))
    }
    sparks(P, null, { count: Math.round(26 * s), speed: 16 * s, life: 0.55, gravity: -16, size: 1.2 })
    debris(P, { count: Math.round(14 * s), colors: o.colors, size: 0.28 * s, speed: 7.5 * s, up: 7 })
    shockwave([P.x, fl, P.z], { size: 5.5 * s, floor: fl })
    stain([P.x, fl, P.z], 'scorch', { size: 1.5 * s, floor: fl })
    stain([P.x, fl, P.z], 'dent', { size: 1.1 * s, floor: fl })
    const away = v1.copy(L.focus || camera.position).sub(P).setY(0)
    if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5)
    kick(away, 1.5 * s / (1 + away.length() * 0.05))
    zoom(0.035 * s)
    fx.shake(0.32 * s, 0.4)
    J.sfx(o.sound || 'explode', Object.assign({}, o, { snd: { vol: Math.min(1, 0.7 + 0.3 * s) } }), P)
    if (o.sound !== false) J.sfx('debris', { snd: { delay: 0.12, vol: 0.7 } }, P)
  }

  function update(dt) { updateStains(dt); updateSparks(dt); updatePieces(dt); updateMeshes(dt); updateTrails() }
  return { warm, hitstop, slowmo, muzzle, puff, sparks, trail, shell, debris, shockwave, stain, kick, zoom, recoil, glow, tankShot, hit, explosion, update, before, after, get pools() { return { layers, pools, sparks: sparkPool, trails } } }
}
