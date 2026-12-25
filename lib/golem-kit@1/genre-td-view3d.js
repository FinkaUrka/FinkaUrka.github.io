/*
 * genre-td-view3d.js: 3D-вид движка «защита башнями» на look3d: дорога и места под башни (по одному InstancedMesh),
 * украшения сеттинга и окружение кольцом, база и вход, башни (genre-td-towers3d.js; голова поворачивается к цели,
 * отдача), враги моделями бестиария (летающие над дорогой), полоски здоровья одним InstancedMesh к камере, снаряды
 * одним InstancedMesh, лучи и молнии, вспышки L.fx. Камера темы: iso (по умолчанию) или top, масштаб и сдвиг.
 *
 *   const V = makeView3d(L, T, sim)   // canvas, pick, screenOf, cam, sync, draw, feel, select, reset, shake
 */
import { towerParts, baseParts } from './genre-td-towers3d.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { ISO_ANGLE } from './genre-iso.js'
import { ROAD, PLOT } from './genre-td-map.js'
import { shadeFrame, shadeAt } from './look3d-camera.js'
import { keepOwn } from './genre-monster.js'
import { P as part } from './look3d-parts.js'
import { buildGround } from './genre-td-ground3d.js'
import { kitTower } from './genre-td-kit3d.js'

export const CS = 2
const SCENERY = { medieval: ['pine', 'rock', 'bush', 'tree'], fantasy: ['tree', 'mushroom', 'crystal'], nature: ['tree', 'pine', 'bush', 'rock'], modern: ['tree', 'bush', 'building', 'lamp'], desert: ['cactus', 'rock', 'acacia', 'mesa'], underwater: ['coral', 'seaweed', 'rock', 'shell'], space: ['rock', 'crystal', 'crater'], cyberpunk: ['building', 'lamp', 'crate'], retro: ['palm', 'rock', 'crystal'] }
const INSIDE = { medieval: ['pine', 'rock', 'bush'], fantasy: ['mushroom', 'crystal', 'tree'], nature: ['tree', 'bush', 'rock'], modern: ['tree', 'bush', 'lamp'], desert: ['cactus', 'rock'], underwater: ['coral', 'seaweed', 'shell'], space: ['rock', 'crystal'], cyberpunk: ['crate', 'lamp'], retro: ['palm', 'rock'] }
const MAXE = 120, MAXS = 160

export function makeView3d(L, T, sim, lib = null) {
  const THREE = L.THREE, P = L.palette, scene = L.scene, M = sim.M, W = M.W, H = M.H
  const wx = (x) => (x - W / 2) * CS, wz = (y) => (y - H / 2) * CS
  const dummy = new THREE.Object3D(), col = new THREE.Color()
  if (L.ground && T.map.ground) L.ground.material.color.set(T.map.ground)

  // ---------- карта ----------
  const cells = (kind) => { const out = []; for (let k = 0; k < W * H; k++) if (M.cell[k] === kind || (kind === ROAD && M.cell[k] === 4)) out.push(k); return out }
  const roadCells = cells(ROAD), plotCells = cells(PLOT)
  // Дорога лентой со скруглёнными поворотами и бордюром, площадки под башни, трава и камни (genre-td-ground3d.js).
  const G0 = buildGround(L, T, M, CS, lib)
  // Окружение кольцом за краем карты и украшения на дальних клетках: пачками (batch: true, look3d-batch.js), один вызов
  // отрисовки на вид, поэтому их до 60 (было не больше 22 отдельными предметами).
  const R = Math.hypot(W, H) * CS / 2
  try { L.scenery({ area: R * 2 + 34, clear: R + 2, kinds: SCENERY[T.setting] || SCENERY.nature }) } catch (_) {}
  const inside = INSIDE[T.setting] || INSIDE.nature
  if (!G0.kitDecor) M.decor.filter((d, i) => i % Math.max(1, Math.ceil(M.decor.length / 60)) === 0).forEach((d) => {
    const p = L.prop(inside[Math.floor(d.v * 97) % inside.length], { at: [wx(d.x + 0.5), 0, wz(d.y + 0.5)], size: 0.7 + d.v * 0.4, batch: true })
    p.rotation.y = d.v * 6
  })
  const base = L.model(baseParts(T.era, P), { at: [wx(M.base[0] + 0.5), 0, wz(M.base[1] + 0.5)] })
  base.scale.setScalar(0.9)
  const gates = M.paths.map((p) => {
    const [x, y] = p.cells[0], g = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.16, 8, 24), new THREE.MeshBasicMaterial({ color: P.danger, toneMapped: false }))
    const [nx, ny] = p.cells[1] || [x + 1, y]
    g.position.set(wx(x + 0.5), 0.9, wz(y + 0.5)); g.rotation.y = Math.atan2(nx - x, ny - y)
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), new THREE.MeshBasicMaterial({ color: P.danger, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }))
    pad.rotation.x = -Math.PI / 2; pad.position.set(wx(x + 0.5), 0.1, wz(y + 0.5)); scene.add(pad)
    scene.add(g)
    return g
  })

  // ---------- выделение: клетка и круг дальности ----------
  const selCell = new THREE.Mesh(new THREE.PlaneGeometry(CS * 0.96, CS * 0.96), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false }))
  selCell.rotation.x = -Math.PI / 2; selCell.renderOrder = 2; selCell.visible = false
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }))
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }))
  for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.visible = false; scene.add(m) }
  scene.add(selCell)
  function select(s) {
    selCell.visible = !!s
    ring.visible = disc.visible = !!(s && s.range)
    if (!s) return
    selCell.position.set(wx(s.x + 0.5), 0.14, wz(s.y + 0.5))
    selCell.material.color.set(s.ok === false ? '#ff5050' : '#ffffff')
    if (s.range) { for (const m of [ring, disc]) { m.position.set(wx(s.x + 0.5), 0.16, wz(s.y + 0.5)); m.scale.setScalar(s.range * CS) } }
  }

  // ---------- башни ----------
  const towers = new Map()
  function addTower(t) {
    const tc = (T.towers.find((x) => x.id === t.kind) || {}).color
    const kt = T.era === 'old' ? kitTower(L, lib, t.kind, t.lv, tc, T) : null
    const tp = kt || towerParts(t.kind, t.lv, T.era, tc, P)
    const g = new THREE.Group()
    let b, h
    if (kt) {
      // Башня из частей Kenney (genre-td-kit3d.js): этажи одной склейкой, голова-орудие отдельно.
      b = new THREE.Mesh(kt.base, L.parts.material); b.castShadow = true; b.receiveShadow = true
      h = new THREE.Mesh(kt.head, L.parts.material); h.castShadow = L.quality === 'high'
    } else {
      // Геометрия башни одна на вид и уровень (склейка один раз); голова без тени, её обводка только на высоком качестве.
      const key = 'td|' + t.kind + '|' + t.lv + '|' + T.era + '|' + (tc || '')
      b = L.parts.mesh(() => tp.base.map((a) => part(...a)), { key: key + '|b' })
      h = L.parts.mesh(() => tp.head.map((a) => part(...a)), { key: key + '|h', cast: false, outline: L.quality === 'high' })
    }
    h.position.y = tp.headY
    h.rotation.order = 'YXZ'
    g.add(b, h)
    g.position.set(wx(t.cx), 0, wz(t.cy))
    g.userData.k = 1.12
    scene.add(g)
    const v = { g, head: h, lv: t.lv, spin: tp.spin, kick: 0, pop: 0.35, muzzle: tp.muzzle || [0, 0.18, -(tp.reach || 0.85)], flash: 0, headY: tp.headY }
    towers.set(t.uid, v)
    return v
  }
  function dropTower(uid) { const v = towers.get(uid); if (v) { scene.remove(v.g); towers.delete(uid) } }

  // ---------- враги: модели бестиария ----------
  const BEAST = bestiaryOf(L), actors = new Map(), pools = {}, dying = []
  try { BEAST.preload([...new Set(T.enemies.map((e) => e.model))]) } catch (_) {}
  const keyOf = (e) => e.def.model + (e.role === 'mini' ? '#m' : e.role === 'boss' ? '#b' : '') + (e.def.color || '')
  function fallback(e) {
    const c = e.def.color || P.danger
    return () => L.model(e.fly ? [['ball', c, [0.35, 0.3, 0.35], [0, 0.8, 0]], ['box', c, [0.5, 0.04, 0.18], [0, 0.85, 0]], ['ball', '#ffffff', [0.08, 0.08, 0.08], [0.12, 0.9, -0.28]]] : [['ball', c, [0.32, 0.4, 0.32], [0, 0.45, 0]], ['ball', c, [0.24, 0.24, 0.24], [0, 1, 0]], ['ball', '#ffffff', [0.07, 0.07, 0.07], [0.09, 1.04, -0.2]], ['ball', '#ffffff', [0.07, 0.07, 0.07], [-0.09, 1.04, -0.2]]], { add: false })
  }
  function enemyActor(e) {
    const key = keyOf(e), pool = pools[key] || (pools[key] = [])
    let o = pool.pop()
    if (o) { o.visible = true; o.scale.setScalar(o.userData.base); o.play && o.play('run') } else {
      const info = BEAST.info(e.def.model)
      const own = e.def.own && Object.keys(e.def.own).length ? keepOwn(e.def.own) : ''
      o = BEAST.actor(e.def.model + (own ? '#' + own : ''), { height: 1.9, color: e.def.color || undefined, color2: e.def.color2 || undefined, size: e.size, fallback: fallback(e) })
      o.userData.base = 1
      o.userData.lift = e.fly && info && !info.fly ? 1.2 : 0
      if (e.role === 'boss') L.glow(o, P.danger, 1.6)
    }
    o.userData.key = key
    actors.set(e.uid, o)
    return o
  }
  function release(o) { o.visible = false; (pools[o.userData.key] || (pools[o.userData.key] = [])).push(o) }

  // ---------- полоски здоровья и снаряды: по одному InstancedMesh ----------
  const bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, depthWrite: false, toneMapped: false, transparent: true }), MAXE * 2)
  bars.renderOrder = 10; bars.frustumCulled = false; bars.count = 0
  bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXE * 2 * 3), 3)
  scene.add(bars)
  const shots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), MAXS)
  shots.frustumCulled = false; shots.count = 0
  shots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 3), 3)
  scene.add(shots)
  const shotD0 = new Map()
  const SHOT_COL = { bullet: T.era === 'future' ? P.accent : '#ffe08a', shell: '#2a2a2a', ice: '#bff0ff', glob: '#8fe04a' }
  const SHOT_R = { bullet: 0.07, shell: 0.16, ice: 0.13, glob: 0.13 }
  // Вспышки у дула: один InstancedMesh (шар без света, складывается с фоном), до 48 сразу.
  const MAXF = 48
  const flashes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), MAXF)
  flashes.frustumCulled = false; flashes.count = 0; flashes.renderOrder = 5
  flashes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 3), 3)
  scene.add(flashes)
  const FLASH_COL = { bullet: T.era === 'future' ? P.accent || '#5ff3ff' : '#ffd27a', shell: '#ffb04a', ice: '#bff0ff', glob: '#9aff6a', beam: T.era === 'future' ? P.accent || '#5ff3ff' : '#fff2b0' }
  const mz = new THREE.Vector3()
  // Лучи (снайпер) и молнии (цепь): набор тонких коробок с затуханием.
  const rays = []
  for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); m.visible = false; m.userData.life = 0; scene.add(m); rays.push(m) }
  const va = new THREE.Vector3(), vb = new THREE.Vector3()
  function ray(a, b, color, w, life) {
    const m = rays.find((r) => !r.visible) || rays[0]
    va.set(...a); vb.set(...b)
    m.position.copy(va).add(vb).multiplyScalar(0.5)
    m.lookAt(vb); m.scale.set(w, w, va.distanceTo(vb))
    m.material.color.set(color); m.material.opacity = 1
    m.visible = true; m.userData.life = m.userData.max = life
  }

  // ---------- камера ----------
  const anchor = new THREE.Object3D(), target = new THREE.Vector3(), shown = new THREE.Vector3()
  scene.add(anchor)
  const TOP = T.camera === 'top'
  let portrait = innerHeight > innerWidth * 1.1
  // Наклон: в портрете iso круче (узкий экран: карта по ширине, а по высоте место есть — круче значит крупнее).
  const pitchOf = () => (TOP ? 1.36 : portrait ? 1.12 : 0.92)
  let PITCH = pitchOf()
  // Вписывание: вся карта (дорога и места под башни с краями, верх базы и башен) заполняет кадр под верхней полосой.
  // Угол поворота подбирается под форму карты и экрана: сверху — 0 или 90°, в iso — от 7° до 83° (вид остаётся
  // косым, но длинная сторона карты ложится вдоль длинной стороны экрана, а не ромбом с пустыми углами).
  const probe = L.camera.clone(), pv = new THREE.Vector3(), pg = new THREE.Vector3()
  let bx0 = W, by0 = H, bx1 = 0, by1 = 0
  for (const k of roadCells.concat(plotCells)) { const x = k % W, y = Math.floor(k / W); bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x + 1); by1 = Math.max(by1, y + 1) }
  if (bx1 <= bx0) { bx0 = 0; by0 = 0; bx1 = W; by1 = H }
  const box = [wx(bx0), wz(by0), wx(bx1), wz(by1)], mid = new THREE.Vector3((box[0] + box[2]) / 2, 0, (box[1] + box[3]) / 2)
  // Углы рамки на земле и на высоте башни (верх дальних башен не срезается полосой), верх базы.
  const fitPts = [[wx(M.base[0] + 0.5), 3, wz(M.base[1] + 0.5)]]
  for (const x of [box[0], box[2]]) for (const z of [box[1], box[3]]) { fitPts.push([x, 0, z]); fitPts.push([x, 1.6, z]) }
  const YAWS = TOP ? [0, Math.PI / 2] : (() => { const a = []; for (let v = 0.12; v <= Math.PI / 2 - 0.12 + 1e-6; v += 0.0665) a.push(v); return a })()
  let fit = { key: '', d: 30, yaw: TOP ? 0 : ISO_ANGLE, c: mid.clone() }
  // L.follow в портрете сам отодвигает камеру (far, как в look3d.js): дальность считаем в его единицах.
  let farK = 1
  function place(c, yw, d0) {
    const d = d0 * farK
    probe.position.set(c.x + Math.sin(yw) * Math.cos(PITCH) * d, Math.sin(PITCH) * d, c.z + Math.cos(yw) * Math.cos(PITCH) * d)
    probe.lookAt(c.x, 0, c.z); probe.updateMatrixWorld()
  }
  function fitDist() {
    portrait = innerHeight > innerWidth * 1.1
    PITCH = pitchOf()
    const key = innerWidth + 'x' + innerHeight
    if (fit.key === key) return fit.d
    const a = innerWidth / Math.max(1, innerHeight)
    farK = a < 1 ? Math.min(1.9, 1.2 / a) : 1
    probe.aspect = a; probe.updateProjectionMatrix()
    // Место под карту в долях экрана: сверху полоса HUD (в портрете она в два ряда), по краям небольшой запас.
    const top = 1 - 2 * ((portrait ? 104 : 54) + 6) / Math.max(1, innerHeight), bot = -1 + 2 * 10 / Math.max(1, innerHeight), side = 1 - 2 * 10 / Math.max(1, innerWidth)
    const ndcY = (top + bot) / 2
    const span = (c, yw, d) => {
      place(c, yw, d)
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9
      for (const [x, y, z] of fitPts) { pv.set(x, y, z).project(probe); x0 = Math.min(x0, pv.x); x1 = Math.max(x1, pv.x); y0 = Math.min(y0, pv.y); y1 = Math.max(y1, pv.y) }
      return [x0, x1, y0, y1]
    }
    const ok = (c, yw, d) => { const s = span(c, yw, d); return s[0] >= -side && s[1] <= side && s[2] >= bot && s[3] <= top }
    const onGround = (nx, ny) => { pv.set(nx, ny, 0.5).unproject(probe).sub(probe.position).normalize(); const t = -probe.position.y / (pv.y || -1e-6); return pg.copy(probe.position).addScaledVector(pv, t) }
    let best = null
    for (const yw of YAWS) {
      const c = mid.clone()
      let d = 160
      // Дальность бинарным поиском, затем сдвиг центра, чтобы карта стояла посередине свободного места; дважды.
      for (let pass = 0; pass < 3; pass++) {
        let lo = 3, hi = 200
        for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (ok(c, yw, m)) hi = m; else lo = m }
        d = hi
        if (pass === 2) break
        const s = span(c, yw, d), now = onGround((s[0] + s[1]) / 2, (s[2] + s[3]) / 2).clone(), want = onGround(0, ndcY).clone()
        c.x += now.x - want.x; c.z += now.z - want.z
      }
      // Вид ближе к iso (45°) чуть в приоритете: тот же размер карты на экране — берём более косой угол.
      const score = d * (1 + 0.04 * Math.abs(yw - ISO_ANGLE) * (TOP ? 0 : 1))
      if (!best || score < best.score) best = { score, d, yaw: yw, c }
    }
    fit = { key, d: best.d, yaw: best.yaw, c: best.c }
    return fit.d
  }
  const yawNow = () => (fitDist(), fit.yaw)
  let dist = fitDist(), distTo = dist, shownDist = -1, yaw = yawNow()
  shadeFrame(L, Math.max(W, H) * CS * 0.7)
  const lim = (v, a) => Math.max(-a, Math.min(a, v))
  function clampT() { target.x = lim(target.x, W * CS / 2); target.z = lim(target.z, H * CS / 2) }
  const ray0 = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
  function ground(cx, cy) {
    const r = L.renderer.domElement.getBoundingClientRect()
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    ray0.setFromCamera(ndc, L.camera)
    return ray0.ray.intersectPlane(plane, hit) ? hit.clone() : null
  }
  function pick(cx, cy) { const p = ground(cx, cy); return p ? { x: p.x / CS + W / 2, y: p.z / CS + H / 2 } : { x: -1, y: -1 } }
  const sp = new THREE.Vector3()
  function screenOf(x, y) {
    sp.set(wx(x), 0.6, wz(y)).project(L.camera)
    const r = L.renderer.domElement.getBoundingClientRect()
    return { x: r.left + (sp.x + 1) / 2 * r.width, y: r.top + (1 - sp.y) / 2 * r.height }
  }
  const cam = {
    get zoom() { return dist },
    get fit() { return { d: fit.d, yaw: fit.yaw } },
    zoomAt(k, cx, cy) {
      const before = ground(cx, cy)
      distTo = Math.max(Math.min(10, fitDist() * 0.6), Math.min(fitDist() * 1.5, distTo / k))
      if (before) { target.lerp(new THREE.Vector3(before.x, 0, before.z), k > 1 ? 0.12 : 0); clampT() }
    },
    panPx(dx, dy) {
      const cx = innerWidth / 2, cy = innerHeight / 2, a = ground(cx, cy), b = ground(cx + dx, cy + dy)
      if (a && b) { target.x -= b.x - a.x; target.z -= b.z - a.z; clampT(); anchor.position.copy(target) }
    },
    center() { distTo = fitDist(); target.copy(fit.c) },
  }
  function camStep(dt) {
    anchor.position.lerp(target, Math.min(1, dt * 8))
    dist += (distTo - dist) * Math.min(1, dt * 8)
    const y = yawNow()
    if (Math.abs(dist - shownDist) > 0.01 || y !== yaw) {
      yaw = y; shownDist = dist
      L.follow(anchor, { offset: [Math.sin(yaw) * Math.cos(PITCH) * dist, Math.sin(PITCH) * dist, Math.cos(yaw) * Math.cos(PITCH) * dist], look: [0, 0, 0], smooth: 1000, xFollow: 1 })
    }
    shown.copy(anchor.position)
    shadeAt(L, shown.x, shown.z)
  }
  addEventListener('resize', () => { const y0 = fit.yaw; fitDist(); if (fit.yaw !== y0) return cam.center(); distTo = Math.min(distTo, fitDist() * 1.5); if (Math.abs(distTo - fitDist()) < fitDist() * 0.3) distTo = fitDist() })

  // ---------- отклик ----------
  const at3 = (x, y, h = 0.8) => new THREE.Vector3(wx(x), h, wz(y))
  let shakeT = 0
  function feel(e) {
    switch (e.type) {
      case 'build': { const v = addTower(e.t); v.pop = 0.4; L.fx.dust(at3(e.t.cx, e.t.cy, 0.2)); L.fx.ring(at3(e.t.cx, e.t.cy, 0.2), { color: P.accent, size: 1.6, life: 0.35 }); break }
      case 'upgrade': { dropTower(e.t.uid); const v = addTower(e.t); v.pop = 0.5; L.fx.burst(at3(e.t.cx, e.t.cy, 1.6), { colors: [P.gold || '#ffd24a', '#ffffff'], count: 16, speed: 3, up: 3, life: 0.7, shape: 'star', gravity: -4 }); break }
      case 'sell': dropTower(e.t.uid); L.fx.burst(at3(e.t.cx, e.t.cy, 0.8), { colors: [P.gold || '#ffd24a', '#d8d2c4'], count: 14, speed: 3, up: 3, life: 0.6 }); break
      case 'shot': {
        const v = towers.get(e.t.uid)
        if (v && e.kind !== 'arc') { v.kick = 0.12; v.flash = 0.07; v.fcol = FLASH_COL[e.kind] || '#ffd27a' }
        if (e.kind === 'beam') {
          if (v) { mz.set(...v.muzzle); v.head.localToWorld(mz) } else mz.set(wx(e.t.cx), 1.9, wz(e.t.cy))
          ray([mz.x, mz.y, mz.z], [wx(e.e.x), 0.7, wz(e.e.y)], T.era === 'future' ? P.accent : '#fff6c8', 0.07, 0.16)
        }
        break
      }
      case 'chain': for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], m = [(a[0] + b[0]) / 2 + (Math.random() - 0.5) * 0.4, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * 0.4]; const ya = i === 1 ? 2 : 0.8; ray([wx(a[0]), ya, wz(a[1])], [wx(m[0]), 1.1, wz(m[1])], '#c8b8ff', 0.08, 0.2); ray([wx(m[0]), 1.1, wz(m[1])], [wx(b[0]), 0.8, wz(b[1])], '#c8b8ff', 0.08, 0.2) } break
      case 'land': {
        const s = e.s, p = at3(s.tx, s.ty, 0.3)
        shotD0.delete(s.uid)
        if (s.kind === 'shell') { L.fx.burst(p, { colors: ['#fff3b0', '#ffb347', '#6b6478'], count: 14, speed: 4, up: 2, life: 0.5, gravity: -6, shape: 'spark' }); L.fx.ring(p, { color: '#ffb347', size: s.t.st.splash * CS, life: 0.35 }) }
        else if (s.kind === 'ice') L.fx.ring(p, { color: '#bff0ff', size: s.t.st.splash * CS, life: 0.3 })
        else if (s.kind === 'glob') L.fx.burst(p, { color: '#8fe04a', count: 6, speed: 1.5, up: 1, life: 0.4 })
        break
      }
      case 'kill': {
        const o = actors.get(e.e.uid)
        if (o) { actors.delete(e.e.uid); o.play && o.play('die'); dying.push({ o, t: 0 }) }
        L.fx.burst(at3(e.e.x, e.e.y, 0.8), { colors: [e.e.def.color || P.danger, '#ffffff'], count: e.e.role === 'boss' ? 30 : 8, speed: 3, up: 2, life: 0.45 })
        if (e.e.role === 'boss') shakeT = 0.4
        break
      }
      case 'leak': { const o = actors.get(e.e.uid); if (o) { actors.delete(e.e.uid); release(o) } L.fx.ring(at3(M.base[0] + 0.5, M.base[1] + 0.5, 0.3), { color: P.danger, size: 3, life: 0.4 }); break }
      case 'heal': L.fx.ring(at3(e.e.x, e.e.y, 0.2), { color: '#8dff9a', size: 3, life: 0.4 }); break
    }
  }
  const shake = (t) => { shakeT = Math.max(shakeT, t); if (L.fx.shake) L.fx.shake(0.25, t) }

  // ---------- кадр ----------
  const camQ = new THREE.Quaternion()
  function sync(dt, t) {
    camStep(dt)
    const S = sim.S
    for (const g of gates) g.rotation.z += dt * 1.5
    // Башни: голова к цели, отдача, вращение, появление, вспышка у дула.
    let nf = 0
    for (const tw of S.towers) {
      const v = towers.get(tw.uid) || addTower(tw)
      if (v.spin) v.head.rotation.y += dt * v.spin
      else v.head.rotation.y = -tw.aim - Math.PI / 2
      if (v.kick > 0) v.kick -= dt
      // Отдача: голова откатывается назад от цели и задирается, затем возвращается.
      const k = v.kick > 0 ? v.kick / 0.12 : 0
      v.head.position.x = Math.cos(tw.aim) * -0.16 * k; v.head.position.z = Math.sin(tw.aim) * -0.16 * k
      if (!v.spin) v.head.rotation.x = k * 0.22
      if (v.flash > 0) {
        v.flash -= dt
        if (nf < MAXF) {
          mz.set(...v.muzzle); v.head.updateWorldMatrix(true, false); v.head.localToWorld(mz)
          const q = Math.max(0, v.flash / 0.07)
          dummy.quaternion.identity(); dummy.position.copy(mz); dummy.scale.setScalar((0.12 + 0.2 * q) * (0.8 + Math.random() * 0.4) * (v.lv >= 3 ? 1.25 : 1)); dummy.updateMatrix()
          flashes.setMatrixAt(nf, dummy.matrix); flashes.setColorAt(nf++, col.set(v.fcol || '#ffd27a'))
        }
      }
      if (v.pop > 0) { v.pop -= dt; const q = Math.max(0, v.pop); v.g.scale.set(1.12 * (1 + q * 0.5), 1.12 * (1 - q * 0.6), 1.12 * (1 + q * 0.5)) } else v.g.scale.setScalar(1.12)
    }
    flashes.count = nf
    if (nf) { flashes.instanceMatrix.needsUpdate = true; if (flashes.instanceColor) flashes.instanceColor.needsUpdate = true }
    if (towers.size > S.towers.length) for (const uid of [...towers.keys()]) if (!S.towers.some((x) => x.uid === uid)) dropTower(uid)
    // Враги.
    let nb = 0
    camQ.copy(L.camera.quaternion)
    for (const e of S.enemies) {
      const o = actors.get(e.uid) || enemyActor(e)
      o.position.set(wx(e.x), o.userData.lift || 0, wz(e.y))
      o.rotation.y = -Math.atan2(e.dy, e.dx) - Math.PI / 2
      if (o.move) o.move(e.speed * CS * (1 - e.slow) * S.speed * 0.8)
      if ((e.hp < e.max || e.role === 'boss') && nb < MAXE * 2 - 1) {
        const q = Math.max(0, e.hp / e.max), w = (e.role === 'boss' ? 1.6 : 0.9), y = (e.fly ? 2.6 : 1.9) * Math.max(0.8, e.size)
        dummy.quaternion.copy(camQ); dummy.scale.set(w + 0.08, 0.16, 1); dummy.position.set(wx(e.x), y, wz(e.y)); dummy.updateMatrix()
        bars.setMatrixAt(nb, dummy.matrix); bars.setColorAt(nb++, col.set('#101010'))
        dummy.scale.set(w * q, 0.1, 1); dummy.translateX(-(w - w * q) / 2); dummy.translateZ(0.01); dummy.updateMatrix()
        bars.setMatrixAt(nb, dummy.matrix); bars.setColorAt(nb++, col.set(q > 0.5 ? '#5ee05a' : q > 0.25 ? '#ffd23a' : '#ff4a4a'))
      }
    }
    bars.count = nb
    bars.instanceMatrix.needsUpdate = true
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; d.t += dt; if (d.t > 0.7) d.o.position.y -= dt * 1.5; if (d.t > 1.1) { release(d.o); dying.splice(i, 1) } }
    // Снаряды: пушка летит дугой.
    let ns = 0
    for (const s of S.shots) {
      if (ns >= MAXS) break
      if (!shotD0.has(s.uid)) shotD0.set(s.uid, Math.hypot(s.tx - s.x, s.ty - s.y) + 0.01)
      const d0 = shotD0.get(s.uid), left = Math.hypot(s.tx - s.x, s.ty - s.y), f = Math.max(0, Math.min(1, 1 - left / d0))
      const y = s.kind === 'shell' ? 1.3 + Math.sin(f * Math.PI) * Math.min(3, d0 * 0.9) : 1.5 - f * 0.7
      const r = SHOT_R[s.kind] || 0.08
      dummy.quaternion.identity(); dummy.position.set(wx(s.x), y, wz(s.y)); dummy.scale.setScalar(r); dummy.updateMatrix()
      shots.setMatrixAt(ns, dummy.matrix); shots.setColorAt(ns++, col.set(SHOT_COL[s.kind] || '#ffffff'))
    }
    shots.count = ns
    shots.instanceMatrix.needsUpdate = true
    if (shots.instanceColor) shots.instanceColor.needsUpdate = true
    for (const m of rays) if (m.visible) { m.userData.life -= dt; m.material.opacity = Math.max(0, m.userData.life / m.userData.max); if (m.userData.life <= 0) m.visible = false }
    if (shakeT > 0) shakeT -= dt
    void t
  }
  function reset() {
    for (const uid of [...towers.keys()]) dropTower(uid)
    for (const [, o] of actors) release(o)
    actors.clear()
    for (const d of dying) release(d.o)
    dying.length = 0
    shotD0.clear()
    select(null)
    cam.center()
  }
  cam.center()
  return { canvas: L.renderer.domElement, pick, screenOf, cam, sync, draw: () => L.render(), feel, select, reset, shake, get rot() { return false }, palette: P }
}
