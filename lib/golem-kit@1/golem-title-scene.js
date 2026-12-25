/*
 * golem-title-scene.js: живой фон главного меню Golem (golem-title.js). Ставит golem-kit.js рядом с собой.
 * Пока стоит меню, игра не идёт (цикл на паузе), но сцена рисуется; фон медленно двигает камеру:
 *   Golem.title.orbit(L или () => L, { mode, amp, period, y, dist }) — 3D (look3d): камера плавно облетает точку, куда
 *     смотрит (mode 'orbit', по умолчанию), или поворачивается на месте (mode 'look', вид от первого лица).
 *     Камеру игры не трогает: сдвиг только на время кадра (обёртка L.render), потом всё как было.
 *   Golem.title.drift() — по умолчанию у любой игры (и у 2D: камера Phaser на паузе не перерисовывается): холст
 *     игры медленно приближается и плывёт (CSS).
 * Любой фон: { start(), stop() }; функция fn(dt, t) тоже годится (зовётся каждый кадр меню).
 * Без движения при prefers-reduced-motion.
 *
 * Golem.title.hangar(L или () => L, { lib, ring, orbit }) — ангар лобби (раскладка 'hangar'): тёмный цех (стена с окнами,
 *   балки, лампы с тёплыми конусами света, ящики и бочки у стен), круг с жёлтым кольцом, на нём модель из
 *   mainMenu.preview(item, side). Пока стоит меню, L.render рисует ангар вместо сцены игры (тем же renderer);
 *   свет: полусфера и один прожектор (на 'high' с тенью, на 'mid' и 'high' ещё контровой), конусы и пятна нарисованы.
 *   lib: модели набора ({ geo(name) } от loadWorldLib(['camp']) или его обещание): ящики, бочки, поддоны, контейнер;
 *   без них простые фигуры. Меню зовёт show(key, make), thumb(key, make, cb(canvas)), frame(el), turn(dx), hold(on).
 *   fallback: облёт камеры игры (лобби без круга).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G._titleScene) return
  const doc = root.document
  const now = () => (root.performance ? root.performance.now() : Date.now())
  const warn = (where, e) => { try { console.warn('[golem-kit] title ' + where, e) } catch (_) {} }
  const raf = (f) => (root.requestAnimationFrame ? root.requestAnimationFrame(f) : setTimeout(() => f(now()), 16))
  const caf = (id) => { try { if (root.cancelAnimationFrame) root.cancelAnimationFrame(id); else clearTimeout(id) } catch (_) {} }
  const still = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) } catch (_) { return false } }
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  // Плавное качание от нуля: в первый кадр меню вид как в игре, без скачка.
  const sway = (t, period) => Math.sin((t * 2 * Math.PI) / period)

  // Сдвиг камеры three.js на угол a: облёт вокруг точки взгляда (на земле y или на расстоянии dist) или поворот на месте.
  function turnCamera(cam, a, o) {
    const p = cam.position, q = cam.quaternion
    if (o.mode === 'look') {
      const h = a / 2, s = Math.sin(h), c = Math.cos(h)
      // q = qY(a) * q: поворот вокруг вертикали мира.
      const x = q.x, y = q.y, z = q.z, w = q.w
      q.set(c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y)
      return
    }
    // Взгляд камеры: -Z, повёрнутый кватернионом.
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w
    const dx = -2 * (qx * qz + qw * qy), dy = -2 * (qy * qz - qw * qx), dz = -(1 - 2 * (qx * qx + qy * qy))
    let dist = num(o.dist, 12)
    if (dy < -0.08) dist = Math.max(2, Math.min(60, (num(o.y, 0) - p.y) / dy))
    const tx = p.x + dx * dist, ty = p.y + dy * dist, tz = p.z + dz * dist
    const rx = p.x - tx, rz = p.z - tz, ca = Math.cos(a), sa = Math.sin(a)
    p.x = tx + rx * ca + rz * sa
    p.z = tz - rx * sa + rz * ca
    if (typeof cam.lookAt === 'function') cam.lookAt(tx, ty, tz)
  }

  // L: вид look3d или функция, которая его вернёт (движок строит вид позже flow).
  function orbit(view, opts) {
    const o = Object.assign({ mode: 'orbit', period: 28 }, opts || {})
    const amp = num(o.amp, o.mode === 'look' ? 0.28 : 0.42)
    let orig = null, t0 = 0, L = null
    return {
      start() {
        try { L = typeof view === 'function' ? view() : view } catch (_) { L = null }
        if (orig || still() || !L || typeof L.render !== 'function' || !L.camera || !L.camera.position) return
        const cam = L.camera, me = this
        // Своя исходная функция и свой флаг у каждой обёртки: если поверх обернул кто-то ещё (look3d-real),
        // снять её нельзя, и после stop она просто передаёт кадр дальше.
        const base = L.render, live = { on: true }
        orig = base
        me._live = live
        t0 = now()
        const p0 = cam.position.clone(), q0 = cam.quaternion.clone()
        L.render = function () {
          if (!live.on) return base.apply(this, arguments)
          p0.copy(cam.position); q0.copy(cam.quaternion)
          try { turnCamera(cam, amp * sway((now() - t0) / 1000, o.period), o) } catch (e) { warn('orbit', e) }
          try { return base.apply(this, arguments) } finally { cam.position.copy(p0); cam.quaternion.copy(q0); try { cam.updateMatrixWorld() } catch (_) {} }
        }
        me._wrap = L.render
      },
      stop() {
        if (!orig) return
        if (this._live) this._live.on = false
        if (L.render === this._wrap) L.render = orig
        orig = null
      },
    }
  }

  // По умолчанию: самый большой холст страницы медленно приближается и плывёт (до 5 %), потом всё как было.
  function bigCanvas() {
    let best = null, area = 0
    try {
      for (const c of doc.querySelectorAll('canvas')) {
        const r = c.getBoundingClientRect(), a = r.width * r.height
        if (a > area) { area = a; best = c }
      }
    } catch (_) {}
    return best
  }
  function drift(opts) {
    const o = Object.assign({ period: 30, zoom: 0.05 }, opts || {})
    let id = 0, cv = null, was = null
    return {
      start() {
        if (id || still()) return
        cv = bigCanvas()
        if (!cv || !cv.style) return
        was = { t: cv.style.transform, o: cv.style.transformOrigin }
        cv.style.transformOrigin = '50% 50%'
        const t0 = now()
        const tick = () => {
          id = raf(tick)
          const t = (now() - t0) / 1000, k = (1 - Math.cos((t * 2 * Math.PI) / o.period)) / 2
          cv.style.transform = 'scale(' + (1 + o.zoom * k).toFixed(4) + ') translateX(' + (sway(t, o.period * 1.7) * 1.2).toFixed(3) + '%)'
        }
        id = raf(tick)
      },
      stop() {
        if (!id) return
        caf(id); id = 0
        if (cv && was) { cv.style.transform = was.t; cv.style.transformOrigin = was.o }
      },
    }
  }

  // Функция fn(dt, t) от движка: зовём каждый кадр, пока стоит меню.
  function each(fn) {
    let id = 0, last = 0, t0 = 0
    return {
      start() {
        if (id) return
        t0 = last = now()
        const tick = () => {
          id = raf(tick)
          const n = now()
          try { fn(Math.min(0.1, (n - last) / 1000), (n - t0) / 1000) } catch (e) { warn('scene', e) }
          last = n
        }
        id = raf(tick)
      },
      stop() { if (id) { caf(id); id = 0 } },
    }
  }
  // ---------- ангар лобби ----------

  // Холсты для текстур ангара (только браузер; без document — материалы без карт).
  function paint(w, h, fn) {
    try {
      if (!doc || !doc.createElement) return null
      const c = doc.createElement('canvas')
      c.width = w; c.height = h
      const g = c.getContext && c.getContext('2d')
      if (!g) return null
      fn(g, w, h)
      return c
    } catch (e) { warn('hangar paint', e); return null }
  }
  function texOf(THREE, cv, rep) {
    if (!cv) return null
    const t = new THREE.CanvasTexture(cv)
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]) }
    return t
  }
  const lcg = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const radial = (stops) => (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    stops.forEach(([a, c]) => r.addColorStop(a, c))
    g.fillStyle = r; g.fillRect(0, 0, w, h)
  }
  // Бетонный пол: плиты 2,5 м со швами, крапины и тёмные пятна масла.
  function floorPaint(g, w, h) {
    const rnd = lcg(7)
    g.fillStyle = '#77716a'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) { const v = Math.round(40 + rnd() * 120); g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.09)'; g.fillRect(rnd() * w, rnd() * h, 2, 2) }
    for (let i = 0; i < 5; i++) {
      const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 50, gr = g.createRadialGradient(x, y, 0, x, y, r)
      gr.addColorStop(0, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2
    for (let k = 0; k <= w; k += w / 4) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke() }
  }
  // Профлист стены: вертикальные гофры и шов посередине.
  function wallPaint(g, w, h) {
    g.fillStyle = '#6a655e'; g.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(255,255,255,.07)'); gr.addColorStop(0.5, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(255,255,255,.04)'); g.fillStyle = gr; g.fillRect(x, 0, 16, h) }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h / 2 - 2, w, 4)
  }
  // Окно под крышей: рама и шесть стёкол, сверху светлее.
  function windowPaint(g, w, h) {
    g.fillStyle = '#0d141c'; g.fillRect(0, 0, w, h)
    const cw = (w - 16) / 3, ch = (h - 14) / 2
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = 4 + i * (cw + 4), y = 4 + j * (ch + 6), gr = g.createLinearGradient(0, y, 0, y + ch)
      gr.addColorStop(0, '#a9c6e4'); gr.addColorStop(1, '#4f6d8e'); g.fillStyle = gr; g.fillRect(x, y, cw, ch)
    }
  }
  // Доски ящика: рамка, четыре доски, раскос.
  function woodPaint(g, w, h) {
    g.fillStyle = '#9a7244'; g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2
    for (let y = h / 4; y < h; y += h / 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
    g.strokeStyle = '#5a3f22'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12)
    g.beginPath(); g.moveTo(10, h - 10); g.lineTo(w - 10, 10); g.stroke()
  }
  // Конус света: светится по оси (к краям силуэта гаснет), сверху ярче, к полу в ноль; складывается со сценой.
  const CONE_VS = 'varying vec3 vN; varying vec3 vV; varying float vY; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }'
  const CONE_FS = 'uniform vec3 color; uniform float power; varying vec3 vN; varying vec3 vV; varying float vY; void main() { float rim = abs(dot(normalize(vN), normalize(vV))); float a = rim * rim * pow(vY, 2.2) * (1.0 - smoothstep(0.88, 1.0, vY)) * power; gl_FragColor = vec4(color * a, 1.0); }'

  // Модель из preview в подставке: по центру круга, низом на круг; r и h для камеры, w для тени.
  function fit(THREE, ob) {
    const hold = new THREE.Group()
    hold.add(ob)
    ob.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(ob)
    if (b.isEmpty()) b.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1))
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3())
    ob.position.x -= c.x; ob.position.z -= c.z; ob.position.y -= b.min.y
    hold.userData = { r: Math.max(1, 0.5 * Math.hypot(sz.x, sz.y, sz.z)), h: sz.y, w: Math.max(1, sz.x, sz.z) }
    ob.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true } })
    return hold
  }

  // Цех: пол, стены с окнами, балки и колонны, лампы с конусами света и пятнами, круг с кольцом. 1-2 настоящих света.
  function hangarWorld(L, tier, ring) {
    const THREE = L.THREE, low = tier === 'low', high = tier === 'high'
    const S = new THREE.Scene(), bg = new THREE.Color('#17130f')
    S.background = bg
    S.fog = new THREE.Fog(bg, 36, 95)
    if (L.scene && L.scene.environment) { S.environment = L.scene.environment; if ('environmentIntensity' in S) S.environmentIntensity = 0.3 }
    const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0.1 }, o))
    const glow = (map, opacity) => new THREE.MeshBasicMaterial({ map, color: '#ffffff', transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || S).add(m); return m }
    const inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); S.add(m); return m }

    // Свет: тёплая полусфера (цех читается целиком), слабая подсветка спереди, мягкий прожектор над кругом
    // (камуфляж не выгорает), на mid и high холодный контровой сзади.
    S.add(new THREE.HemisphereLight('#e3d5bf', '#4a3f33', 2.1))
    const fill = new THREE.DirectionalLight('#ffe6c8', 0.75)
    fill.position.set(5, 8, 16)
    S.add(fill)
    const spot = new THREE.SpotLight('#ffe2bc', 150, 0, 0.45, 0.85, 2)
    spot.position.set(1.5, 13.5, 4); spot.target.position.set(0, 0.6, 0)
    S.add(spot, spot.target)
    if (high && L.renderer.shadowMap && L.renderer.shadowMap.enabled) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005; spot.shadow.camera.near = 4; spot.shadow.camera.far = 30 }
    if (!low) { const rim = new THREE.DirectionalLight('#9dbcff', 0.6); rim.position.set(-7, 6, -12); S.add(rim) }

    const floorMap = low ? null : texOf(THREE, paint(512, 512, floorPaint), [6, 6])
    const floor = add(new THREE.PlaneGeometry(90, 90), std({ color: floorMap ? '#ffffff' : '#6b665e', map: floorMap, roughness: 0.92 }), 0, 0, 0)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    const wallMap = low ? null : texOf(THREE, paint(256, 256, wallPaint), [14, 4])
    const wallMat = std({ color: wallMap ? '#ffffff' : '#5d5952', map: wallMap, roughness: 0.75, metalness: 0.25 })
    add(new THREE.BoxGeometry(64, 18, 0.6), wallMat, 0, 9, -17)
    ;[-27, 27].forEach((x) => add(new THREE.BoxGeometry(0.6, 18, 48), wallMat, x, 9, 6))
    // Окна под крышей светятся сами (без тумана), между ними тёмно-красные полотнища на стене.
    const winMat = new THREE.MeshBasicMaterial({ color: '#c4d6ea', map: texOf(THREE, paint(128, 96, windowPaint)), fog: false })
    inst(new THREE.PlaneGeometry(4.2, 3), winMat, [-21, -15, -9, -3, 3, 9, 15, 21].map((x) => [x, 12.6, -16.66]))
    inst(new THREE.PlaneGeometry(2.4, 5.6), std({ color: '#8c2b22', roughness: 0.9 }), [-18, -6, 6, 18].map((x) => [x, 6.4, -16.66]))
    const iron = std({ color: '#3b3a39', roughness: 0.6, metalness: 0.5 })
    inst(new THREE.BoxGeometry(56, 0.6, 0.5), iron, [-14, -8, -2, 4, 10].map((z) => [0, 15, z]))
    inst(new THREE.BoxGeometry(0.9, 18, 0.9), iron, [-24, -18, -12, -6, 0, 6, 12, 18, 24].map((x) => [x, 9, -16.4]))

    // Круг: тёмный диск, жёлтое кольцо на полу и тонкое внешнее (по размеру танка).
    add(new THREE.CylinderGeometry(4.2, 4.3, 0.18, 64), std({ color: '#2c2d30', roughness: 0.45, metalness: 0.55 }), 0, 0.09, 0).receiveShadow = true
    const flat = (geo, color, y) => { const m = add(geo, new THREE.MeshBasicMaterial({ color }), 0, y, 0); m.rotation.x = -Math.PI / 2; return m }
    flat(new THREE.RingGeometry(4.55, 4.95, 96), ring || '#f2be1a', 0.015)
    flat(new THREE.RingGeometry(5.4, 5.5, 96), '#7a6316', 0.012)

    // Лампы: трос, абажур, яркая лампа с ореолом, мягкий конус (шейдер, гаснет к краям и к полу), пятно на полу.
    const coneMat = new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color('#ffd9a0') }, power: { value: 0.3 } }, vertexShader: CONE_VS, fragmentShader: CONE_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    const poolTex = texOf(THREE, paint(128, 128, radial([[0, '#4a3b24'], [0.45, '#1e1810'], [1, '#000000']])))
    const haloTex = texOf(THREE, paint(64, 64, radial([[0, 'rgba(255,240,210,1)'], [0.25, 'rgba(255,214,150,.45)'], [1, 'rgba(255,200,120,0)']])))
    const shade = std({ color: '#55565a', roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide })
    const bulb = new THREE.MeshBasicMaterial({ color: '#fff6dc', fog: false })
    const pool = glow(poolTex, 0.7)
    const LY = 8.6, LH = 8.3
    ;(low ? [[0, -4]] : [[-7.5, -3.5], [0, -5.5], [7.5, -3.5]]).forEach(([x, z]) => {
      add(new THREE.CylinderGeometry(0.03, 0.03, 15 - LY, 6), iron, x, (15 + LY) / 2 + 0.35, z)
      add(new THREE.ConeGeometry(1.1, 0.8, 24, 1, true), shade, x, LY + 0.4, z)
      add(new THREE.SphereGeometry(0.26, 16, 10), bulb, x, LY + 0.05, z)
      if (haloTex) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); h.position.set(x, LY, z); h.scale.setScalar(2.6); S.add(h) }
      add(new THREE.ConeGeometry(3.6, LH, 40, 1, true), coneMat, x, LY - LH / 2, z)
      add(new THREE.PlaneGeometry(8, 8), pool, x, 0.02, z).rotation.x = -Math.PI / 2
    })
    // Мягкая тень под моделью (вместо тени от прожектора на low и mid).
    const blob = add(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texOf(THREE, paint(128, 128, radial([[0, 'rgba(0,0,0,.75)'], [0.6, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]))), transparent: true, depthWrite: false }), 0, 0.185, 0)
    blob.rotation.x = -Math.PI / 2
    const pivot = new THREE.Group(), thumb = new THREE.Group(), props = new THREE.Group()
    pivot.position.y = thumb.position.y = 0.18
    thumb.rotation.y = 0.75
    S.add(pivot, thumb, props)
    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 200), tcam = new THREE.PerspectiveCamera(34, 1.6, 0.1, 200)
    return { THREE, scene: S, cam, tcam, pivot, thumb, props, blob, tier, wallMap, v2: new THREE.Vector2(), v4: new THREE.Vector4(), s4: new THREE.Vector4() }
  }

  // Ящики, бочки, поддоны и контейнер у стен: модели набора (lib) или простые фигуры. Число по качеству.
  const PROPS = [
    [-22, -14.2, 'crate', 0.2], [-20.2, -14.4, 'crateBig', 0], [-17.6, -15, 'barrel', 0], [21, -14.4, 'container', 0], [17, -14.6, 'crate', 0.4], [-24, -4, 'barrel', 0],
    [-16.6, -15.3, 'barrel', 0], [-17.1, -14.1, 'barrel', 0], [15.6, -15, 'barrel', 0], [-23.4, 2, 'crateBig', 1.57], [24, 0, 'crate', 0.1], [-10, -15.4, 'pallet', 0],
    [-22, -14.2, 'crate', 0.5, 1.3], [17, -14.6, 'crate', 0.1, 1.3], [-24, -2.8, 'barrel', 0], [23.5, 1.5, 'barrel', 0], [10, -15.2, 'crate', 0.7], [24, 0, 'crate', 0.6, 1.3],
  ]
  const PROP = { crate: ['crate', 1.3, 1.3, 1.3], crateBig: ['crate_large', 1.6, 2.1, 1.6], barrel: ['barrel', 1.3, 0.9, 0.9], container: ['container_a', 2.6, 6, 2.4], pallet: ['pallet', 0.16, 1.2, 1] }
  function dressProps(W, lib) {
    const THREE = W.THREE, g = W.props
    while (g.children.length) g.remove(g.children[0])
    const n = W.tier === 'low' ? 6 : W.tier === 'mid' ? 12 : PROPS.length
    const libMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
    const wood = texOf(THREE, paint(128, 128, woodPaint))
    const mats = { crate: new THREE.MeshStandardMaterial({ color: wood ? '#ffffff' : '#7d5a33', map: wood, roughness: 0.9 }), barrel: ['#56663a', '#7e3426', '#3d5a78'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.45 })), container: new THREE.MeshStandardMaterial({ color: W.wallMap ? '#c0563f' : '#7a2e22', map: W.wallMap, roughness: 0.7, metalness: 0.4 }) }
    const geos = { crate: new THREE.BoxGeometry(1, 1, 1), barrel: new THREE.CylinderGeometry(0.5, 0.5, 1, 16) }
    PROPS.slice(0, n).forEach(([x, z, kind, rot, y], i) => {
      const [name, h, w, d] = PROP[kind], at = new THREE.Group()
      at.position.set(x, y || 0, z); at.rotation.y = rot
      const geo = lib && lib.geo ? lib.geo(name) : null
      let m
      if (geo) {
        if (!geo.boundingBox) geo.computeBoundingBox()
        const b = geo.boundingBox, k = h / Math.max(0.01, b.max.y - b.min.y)
        m = new THREE.Mesh(geo, geo.getAttribute('color') ? libMat : mats.crate)
        m.scale.setScalar(k)
        m.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k)
      } else {
        m = new THREE.Mesh(kind === 'barrel' ? geos.barrel : geos.crate, kind === 'barrel' ? mats.barrel[i % 3] : kind === 'container' ? mats.container : mats.crate)
        m.scale.set(w, h, d)
        m.position.y = h / 2
      }
      m.castShadow = m.receiveShadow = true
      at.add(m)
      g.add(at)
    })
  }

  // Ангар лобби: пока стоит меню, L.render рисует цех и модель на круге тем же renderer (второго WebGL нет).
  function hangar(view, opts) {
    const o = Object.assign({}, opts || {})
    const getL = () => { try { return typeof view === 'function' ? view() : view } catch (_) { return null } }
    const SPIN = 0.32
    let L = null, W = null, orig = null, wrap = null, live = null, last = 0, lib = null, stageEl = null
    let cur = null, want = null, yaw = 0.65, vel = SPIN, held = false, dist = 0, pop = 1
    const objs = new Map(), shots = new Map(), queue = []
    if (o.lib && typeof o.lib.then === 'function') o.lib.then((v) => { lib = v || null; if (W) dressProps(W, lib) }, (e) => warn('hangar lib', e))
    else if (o.lib) lib = o.lib
    function holder(key, make) {
      if (objs.has(key)) return objs.get(key)
      let h = null
      try { const ob = make(); if (ob && ob.isObject3D) h = fit(W.THREE, ob) } catch (e) { warn('hangar preview', e) }
      objs.set(key, h)
      return h
    }
    function put(h) {
      if (cur === h) return
      if (cur && cur.parent === W.pivot) W.pivot.remove(cur)
      cur = h
      if (h) { W.pivot.add(h); pop = 0 }
    }
    // Значок карточки: модель рисуется в углу холста, копия уходит в маленький холст; следующий кадр ангара её закрывает.
    function shoot(key, make) {
      const h = holder(key, make)
      if (!h || !doc) return null
      const R = L.renderer, gl = R.domElement, pr = R.getPixelRatio(), tw = 160, th = 100, was = h.parent, main = W.pivot.visible
      W.thumb.add(h)
      h.scale.setScalar(1)
      W.pivot.visible = false; W.blob.visible = false
      const cam = W.tcam, u = h.userData, d = u.r / Math.sin((cam.fov * Math.PI) / 360) * 1.05
      cam.position.set(0, u.h * 0.45 + d * 0.3, d * 0.95)
      cam.lookAt(0, u.h * 0.42, 0)
      R.getViewport(W.v4); R.getScissor(W.s4)
      const st = R.getScissorTest()
      let out = null
      try {
        R.setViewport(0, 0, tw, th); R.setScissor(0, 0, tw, th); R.setScissorTest(true)
        R.render(W.scene, cam)
        out = doc.createElement('canvas')
        out.width = Math.round(tw * pr); out.height = Math.round(th * pr)
        out.getContext('2d').drawImage(gl, 0, gl.height - out.height, out.width, out.height, 0, 0, out.width, out.height)
      } catch (e) { warn('hangar thumb', e); out = null }
      R.setViewport(W.v4); R.setScissor(W.s4); R.setScissorTest(st)
      W.pivot.visible = main; W.blob.visible = true
      if (was && was !== W.thumb) was.add(h)
      else W.thumb.remove(h)
      return out
    }
    // Камера: модель по центру места под неё (stage), радиус модели ~40 % меньшей стороны места.
    function aim(dt) {
      const R = L.renderer, cam = W.cam, size = R.getSize(W.v2), Wd = size.x || 1, Hd = size.y || 1
      let cx = Wd / 2, cy = Hd / 2, sw = Wd, sh = Hd
      if (stageEl && stageEl.getBoundingClientRect && R.domElement.getBoundingClientRect) {
        const a = stageEl.getBoundingClientRect(), b = R.domElement.getBoundingClientRect()
        const kx = b.width ? Wd / b.width : 1, ky = b.height ? Hd / b.height : 1
        if (a.width > 40 && a.height > 40) { cx = (a.left + a.width / 2 - b.left) * kx; cy = (a.top + a.height / 2 - b.top) * ky; sw = a.width * kx; sh = a.height * ky }
      }
      const r = cur ? cur.userData.r : 3.5, h = cur ? cur.userData.h : 2.4
      const d = Math.min(46, Math.max(7, (r * Hd) / (0.95 * Math.min(sw, sh * 1.2) * Math.tan((cam.fov * Math.PI) / 360))))
      dist = dist ? dist + (d - dist) * Math.min(1, dt * 3) : d
      cam.position.set(dist * 0.17, h * 0.42 + dist * 0.33, dist * 0.93)
      cam.lookAt(0, h * 0.42, 0)
      cam.aspect = Wd / Hd
      cam.setViewOffset(Wd, Hd, Wd / 2 - cx, Hd / 2 - cy, Wd, Hd)
      cam.updateProjectionMatrix()
    }
    function step(dt) {
      if (want) { put(holder(want.key, want.make)); want = null }
      if (queue.length) {
        const j = queue.shift(), cv = shoot(j.key, j.make)
        shots.set(j.key, cv)
        j.cbs.forEach((cb) => { try { cb(cv) } catch (e) { warn('hangar thumb', e) } })
      }
      if (!held) vel += ((still() ? 0 : SPIN) - vel) * Math.min(1, dt * 1.2)
      yaw += vel * dt
      W.pivot.rotation.y = yaw
      if (cur) { pop = Math.min(1, pop + dt * 3.5); cur.scale.setScalar(0.92 + 0.08 * (1 - Math.pow(1 - pop, 3))) }
      W.blob.scale.setScalar((cur ? cur.userData.w : 6) * 1.3)
      aim(dt)
    }
    return {
      hangar: true,
      fallback: orbit(view, o.orbit),
      start() {
        L = getL()
        if (orig || !L || !L.THREE || !L.renderer || typeof L.render !== 'function') return
        const tier = (G.quality && G.quality.tier) || 'mid'
        if (!W || W.tier !== tier) {
          const keep = cur
          if (W && keep) W.pivot.remove(keep)
          W = hangarWorld(L, tier, o.ring)
          dressProps(W, lib)
          cur = null
          if (keep) put(keep)
        }
        // Как у orbit: обёртка помнит свою исходную функцию, после stop передаёт кадр дальше (поверх мог обернуть look3d-real).
        const base = L.render, on = { v: true }
        orig = base
        live = on
        last = 0
        const R = L.renderer
        wrap = L.render = function () {
          if (!on.v) return base.apply(this, arguments)
          const n = now(), dt = last ? Math.min(0.05, (n - last) / 1000) : 1 / 60
          last = n
          try { step(dt) } catch (e) { warn('hangar', e) }
          return R.render(W.scene, W.cam)
        }
      },
      stop() {
        if (!orig) return
        if (live) live.v = false
        if (L.render === wrap) L.render = orig
        orig = null; wrap = null; live = null
      },
      // Модель на круг: make() -> THREE.Object3D зовётся один раз на ключ (сторона и выбор), ставится в кадре.
      show(key, make) { want = { key: String(key), make } },
      thumb(key, make, cb) {
        key = String(key)
        if (shots.has(key)) { cb(shots.get(key)); return }
        const j = queue.find((x) => x.key === key)
        if (j) j.cbs.push(cb)
        else queue.push({ key, make, cbs: [cb] })
      },
      frame(el) { stageEl = el || null },
      turn(dx) { const a = (+dx || 0) * 0.01; yaw += a; vel = Math.max(-5, Math.min(5, a * 60)) },
      hold(on) { held = !!on },
      get model() { return cur },
    }
  }

  // Что движок дал в mainMenu.scene: { start, stop }, функцию или ничего (тогда drift). false — без фона.
  function backdrop(s) {
    if (s === false) return null
    if (s && typeof s.start === 'function') return s
    if (typeof s === 'function') return each(s)
    return drift()
  }

  G._titleScene = { orbit, drift, backdrop, turnCamera, hangar }
})(typeof window !== 'undefined' ? window : globalThis)
