/*
 * genre-fight-view3d.js: 3D-вид файтинга: арена и бойцы на three.js рисуются в свой холст, холст лежит картинкой под
 * всеми слоями Phaser (удары, снаряды, числа, экран остаются как были, палитра ретро проходит и по 3D). Плоскость
 * боя z = 0 совпадает с координатами механики точно: 100 единиц = рост бойца 1,83 м.
 *
 *   const E = await load3d(T, { soft })            // null, если 3D не поднялось: движок остаётся на рисованных бойцах
 *   E.face(fighter, 160)                           // холст с портретом
 *   const V = E.attach(scene, lay, eng)            // слой сцены: V.arena(a), V.fighter(f, i), V.frame(dt, camX, F), V.feel(e)
 */
import { loadPeople } from './genre-fight-pack.js'
import { makeRig } from './genre-fight-rig.js'
import { bakePoses, makeActor } from './genre-fight-pose.js'
import { makeFabrics } from './genre-fight-cloth.js'
import { makeWardrobe, castOf, WEAPONS, SHIELDS } from './genre-fight-wear.js'
import { buildStage } from './genre-fight-stage.js'
import { kindOf, fxOf } from './genre-fight-moves.js'
import { ARENA_W } from './genre-fight-session.js'

export const U = 0.0183 // метров в единице механики
const FOV = 28, EDGE = 28, YAW = 1.36, CY = 0.92, CAM_Z = 9 // запас по краям на тряску камеры, разворот к зрителю, центр тела
// Сцена светлее там, где стиль сам темнит (виньетка неона) или палитра бедная (8 бит).
const GAIN = { neon: 1.5, '8bit': 1.5, lowpoly: 1.15 }
const PIXEL = { '8bit': 1, '16bit': 1, '32bit': 1, pixel: 1 }

export async function load3d(T, o = {}) {
  if (typeof WebGL2RenderingContext === 'undefined' || typeof DecompressionStream === 'undefined') return null
  const K = await loadPeople(), THREE = K.THREE
  let R
  try { R = new THREE.WebGLRenderer({ antialias: !o.soft && !PIXEL[T.style], alpha: true, powerPreference: 'high-performance' }) } catch (e) { console.warn('[fight] 3d: ' + e.message); return null }
  // Дальше что-то не дошло: контекст видеокарты освобождаем, игра идёт с рисованными бойцами.
  try { return await build(T, o, K, R) } catch (e) { R.dispose(); R.forceContextLoss(); throw e }
}
async function build(T, o, K, R) {
  const THREE = K.THREE, low = !!(o.soft || o.low)
  R.toneMapping = THREE.ACESFilmicToneMapping
  R.shadowMap.enabled = !low; R.shadowMap.type = THREE.PCFSoftShadowMap
  const F = makeFabrics(THREE), D = makeWardrobe(K, F), solo = makeRig(K, 'male'), bakes = { 0: bakePoses(K, solo) }
  const bakeFor = (two) => { const k = two == null ? 0 : Math.round(two * 50) / 50; return bakes[k] || (bakes[k] = bakePoses(K, solo, k)) }
  const E = { K, THREE, R, D, T, cast: castOf(T), soft: !!o.soft, bodies: new Map(), stages: new Map(), lost: false }
  // 3D сломалось посреди игры: E.onFail ставит движок, он собирает сцену заново с рисованными бойцами.
  E.fail = (e) => { if (E.failed) return; E.failed = E.lost = true; console.warn('[fight] 3d off: ' + ((e && e.message) || e)); if (E.onFail) E.onFail() }
  R.domElement.addEventListener('webglcontextlost', () => { E.lost = true })
  E.body = (f, slot) => body(E, bakeFor, f, slot)
  E.face = (f, px) => face(E, f, px)
  E.stage = (a) => {
    const k = [a.kind, a.floor, a.time, a.light].join()
    if (!E.stages.has(k)) {
      const p = buildStage(K, R, a, { setting: T.setting, soft: low }); E.stages.set(k, p); p.catch(() => E.stages.delete(k))
      // В памяти не больше трёх арен: самая старая уходит.
      if (E.stages.size > 3) { const old = [...E.stages.keys()].find((x) => x !== k && x !== E.now); if (old) { E.stages.get(old).then((s) => s.dispose()).catch(() => {}); E.stages.delete(old) } }
    }
    return E.stages.get(k)
  }
  E.keyOf = (a) => [a.kind, a.floor, a.time, a.light].join()
  E.attach = (scene, lay, eng) => attach(E, scene, lay, eng)
  const first = T.arenas[0]
  await E.stage(first)
  for (const f of [...T.fighters, T.boss]) E.body(f, 0)
  await K.people.ready()
  return E
}

// ---------- боец: наряд, оружие в руке, сцепка с позами ----------
function body(E, bakeFor, f, slot) {
  const key = (f.boss ? 'boss:' : '') + f.name + ':' + slot
  if (E.bodies.has(key)) return E.bodies.get(key)
  const { THREE: T, D } = E
  // Бой с самим собой: у второго цвета наоборот.
  const look = slot ? { ...f, look: { ...f.look, color: f.look.accent, accent: f.look.color, pants: undefined } } : f
  const d = D.dress(look, E.T, E.cast.get(f)), rig = d.rig
  let W = null, shield = null, hand = null, actor = null
  const holder = new T.Group(), spin = new T.Group(), inner = new T.Group()
  holder.add(spin); spin.position.y = CY; spin.add(inner); inner.position.y = -CY; inner.rotation.y = YAW; inner.add(d.group)
  const wide = d.group.userData.wide || 1; d.group.scale.set(wide, 1, wide)
  const align = new T.Quaternion(), zero = new T.Vector3(), x0 = new T.Vector3(), z0 = new T.Vector3(), meshes = []
  // Оружие и щит в руки: в начале и посреди боя (act.weapon).
  function arm(w, s) {
    if (W) W.mesh.removeFromParent()
    if (shield) shield.mesh.removeFromParent()
    W = w; shield = s
    const B = bakeFor(W ? W.two : null), side = W && W.bow ? 'l' : 'r', a = B.axis[side].clone()
    hand = rig.bone['hand_' + side]; actor = makeActor(B, { weapon: W ? (W.bow ? 'bow' : W.kind) : '' })
    if (W) grip(side, a)
    if (shield) { d.group.add(shield.mesh); shield.mesh.rotation.set(0, -0.75, 0) }
    meshes.length = 0
    holder.traverse((o) => { if (o.isMesh) meshes.push([o, o.material]) })
  }
  // Рукоять в согнутых пальцах.
  function grip(side, a) {
    rig.set(bakeFor(W.two).pose.stand); d.group.updateMatrixWorld(true)
    const p = new T.Vector3(), q = new T.Vector3(); let n = 0
    for (const s of ['index', 'middle', 'ring', 'pinky']) for (const i of [1, 2, 3]) { p.add(hand.worldToLocal(rig.bone[s + '_0' + i + '_' + side].getWorldPosition(q))); n++ }
    zero.copy(p.divideScalar(n)); align.setFromUnitVectors(new T.Vector3(0, 1, 0), a); x0.set(1, 0, 0).applyQuaternion(align); z0.set(0, 0, 1).applyQuaternion(align)
    if (W.two > 0) zero.addScaledVector(a, -W.two)
    W.mesh.position.copy(zero); W.mesh.quaternion.copy(align); hand.add(W.mesh)
  }
  arm(d.weapon, d.shield)
  const white = new T.MeshBasicMaterial({ color: '#fff3dc' })
  const c = new T.Vector3(), inv = new T.Matrix4(), q = new T.Quaternion(), tip = new T.Vector3(), low = new T.Vector3()
  let roll = 0, flashEnd = 0, lastX = null, speed = 0
  const o = {
    holder, dress: d, fighter: f, slot,
    get actor() { return actor }, get weapon() { return W },
    /** Другое оружие в руки: вид из WEAPONS и щит из SHIELDS. */
    arm(kind, sh) { o.calm(); arm(d.arm(kind), d.arm(sh)) },
    // Новый бой: родное оружие, если своё меняли.
    home() { if (W !== d.weapon || shield !== d.shield) { o.calm(); arm(d.weapon, d.shield) } },
    calm() { if (flashEnd) for (const m of meshes) m[0].material = m[1]; flashEnd = 0 },
    // Белая вспышка короткая и по настоящим часам: на замедлении добивания боец не застывает белым.
    flash(ms) { if (!flashEnd) for (const m of meshes) m[0].material = white; flashEnd = performance.now() + Math.min(45, ms) },
    /** p: боец механики, dt: секунды, kind: вид приёма, sc: сжатие от ударов (зона Phaser). */
    step(p, dt, kind, sc) {
      if (flashEnd && performance.now() > flashEnd) o.calm()
      const r = actor.step(p, dt, kind), f1 = p.face || 1, x = p.x * U
      rig.set(r.pose)
      speed = lastX == null || !dt ? 0 : speed * 0.7 + (((x - lastX) * f1) / dt) * 0.3; lastX = x
      holder.position.set(x, (p.y || 0) * U, p.st === 'attack' ? 0.12 : LOW[p.st] ? -0.12 : 0)
      holder.scale.set(f1 * (sc ? sc.x : 1), sc ? sc.y : 1, 1)
      spin.rotation.set(0, 0, 0); if (r.spinX) spin.rotation.z = r.spinX; if (r.spinY) spin.rotation.y = r.spinY
      holder.updateMatrixWorld(true)
      if (W && !W.round) {
        // Клинок плоской стороной к зрителю: ребром он пропадает из вида.
        c.set(0, 0, 1).transformDirection(inv.copy(hand.matrixWorld).invert())
        let t = Math.atan2(c.dot(x0), c.dot(z0)); while (t - roll > Math.PI / 2) t -= Math.PI; while (t - roll < -Math.PI / 2) t += Math.PI
        if (W.bow) t = roll
        roll += (t - roll) * Math.min(1, dt * 14 + 0.02); W.mesh.quaternion.copy(align).multiply(q.setFromAxisAngle(UPV(T), roll)); W.mesh.updateMatrixWorld(true)
      }
      if (shield) {
        // Щит на левой руке перед корпусом: на махе ногой не уходит за голову.
        const m = shield.mesh, g = d.group; g.worldToLocal(rig.bone.hand_l.getWorldPosition(m.position)); g.worldToLocal(rig.bone.spine_02.getWorldPosition(c))
        m.position.x -= 0.05; m.position.y = Math.min(m.position.y - 0.04, c.y + 0.12); m.position.z = Math.max(m.position.z + 0.07, c.z + 0.2); m.updateMatrixWorld(true)
      }
      for (const b of d.ribbons) b.step(Math.min(dt || 0.001, 0.05), speed)
      return r
    },
    /** Концы клинка в мире: для следа удара. */
    blade() { if (!W) return null; low.set(0, W.len * 0.35, 0); tip.set(0, W.len, 0); const k = W.mesh.scale.x || 1; low.divideScalar(k); tip.divideScalar(k); W.mesh.localToWorld(low); W.mesh.localToWorld(tip); return [low, tip] },
  }
  E.bodies.set(key, o)
  return o
}
const LOW = { fall: 1, down: 1, ko: 1, hit: 1 }
let upv = null
const UPV = (T) => upv || (upv = new T.Vector3(0, 1, 0))

// ---------- портрет ----------
function face(E, f, px) {
  const { THREE: T, R } = E, b = E.body(f, 0), S = new T.Scene(), cam = new T.PerspectiveCamera(22, 1, 0.1, 20), N = px * 2, acc = f.look.accent || '#d8343c'
  const key = new T.DirectionalLight('#fff4e4', 3.2), rim = new T.DirectionalLight(acc, 4), back = new T.DirectionalLight('#9fc0ff', 2)
  key.position.set(-1.5, 2.5, 4); rim.position.set(3, 2, -2.5); back.position.set(-3, 1.5, -2.5); S.add(key, rim, back, new T.HemisphereLight('#dfe8ff', '#6a5548', 1.1))
  let held = null
  const keep = b.holder.parent, p = { st: 'stand', face: 1, x: 0, y: 0, at: 0 }
  S.add(b.holder); for (let i = 0; i < 24; i++) b.step(p, 1 / 30, '')
  b.holder.rotation.y = -0.95; b.holder.updateMatrixWorld(true)
  // Оружие в сторону от лица.
  if (b.weapon) { const m = b.weapon.mesh; held = m.quaternion.clone(); const q = m.parent.getWorldQuaternion(new T.Quaternion()); m.quaternion.premultiply(q.clone().invert().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.6)).multiply(q)); m.updateMatrixWorld(true) }
  const h = b.dress.rig.bone.Head.getWorldPosition(new T.Vector3())
  cam.position.set(h.x + 0.02, h.y + 0.02, h.z + 2.35); cam.lookAt(h.x + 0.02, h.y - 0.02, h.z)
  const st = E.lastEnv; if (st) { S.environment = st; S.environmentIntensity = 0.7 }
  const sh = R.shadowMap.enabled; R.shadowMap.enabled = false
  R.setPixelRatio(1); R.setSize(N, N, false); R.setClearColor(0, 0); R.toneMappingExposure = 1.15; R.render(S, cam)
  const c = document.createElement('canvas'); c.width = c.height = px
  const g = c.getContext('2d'), q = g.createRadialGradient(px * 0.5, px * 0.4, px * 0.05, px * 0.5, px * 0.5, px * 0.75)
  q.addColorStop(0, mix(acc, '#ffffff', 0.15)); q.addColorStop(0.55, mix(acc, '#14121c', 0.55)); q.addColorStop(1, '#14121c'); g.fillStyle = q; g.fillRect(0, 0, px, px); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, 0, px, px)
  R.shadowMap.enabled = sh; b.holder.rotation.y = 0; if (held) b.weapon.mesh.quaternion.copy(held); S.remove(b.holder); if (keep) keep.add(b.holder)
  return c
}
const mix = (a, b, t) => { const h = (s) => { s = s.replace('#', ''); if (s.length === 3) s = s.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) }, x = h(a), y = h(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})` }

// ---------- слой сцены Phaser ----------
let serial = 0
function attach(E, scene, lay, eng) {
  const { THREE: T, R } = E, Ph = globalThis.Phaser, pix = !!PIXEL[E.T.style], W = lay.W + EDGE * 2, H = lay.H + EDGE * 2, gl = scene.game.renderer && scene.game.renderer.gl
  // Точек на пиксель игры: пиксельный стиль крупной сеткой, без видеокарты вдвое реже.
  const small = E.T.style === 'pixel' ? Math.max(0.2, Math.min(1, 230 / lay.H)) : E.soft ? Math.min(0.5, 300 / lay.H) : 1, rw = Math.round(W * small), rh = Math.round(H * small)
  R.setPixelRatio(1); R.setSize(rw, rh, false); R.setClearColor(0, 1)
  const key = 'fight3d' + ++serial, copy = gl ? null : document.createElement('canvas')
  if (copy) { copy.width = rw; copy.height = rh }
  const tex = copy ? scene.textures.addCanvas(key, copy) : scene.textures.create(key, R.domElement, rw, rh), ctx = copy && copy.getContext('2d')
  if (!copy) tex.add('__BASE', 0, 0, 0, rw, rh)
  if (pix) { try { tex.setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} }
  const img = scene.add.image(-EDGE, -EDGE, key).setOrigin(0, 0).setScrollFactor(0).setDepth(-100).setDisplaySize(W, H)
  const S = new T.Scene(), ppm = lay.S / U, Hm = H / ppm, cam = new T.PerspectiveCamera(FOV, W / H, 0.1, 160), root = new T.Group()
  root.position.x = (ARENA_W * U) / 2; S.add(root)
  cam.position.set(0, (lay.floorY - lay.H / 2) / ppm, Hm / 2 / Math.tan((FOV * Math.PI) / 360))
  const shade = new T.MeshBasicMaterial({ color: '#000000', transparent: true, depthWrite: false, opacity: 0.5, map: dot(T) }), spots = [0, 1].map(() => { const m = new T.Mesh(new T.PlaneGeometry(1.5, 0.75), shade.clone()); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.visible = false; S.add(m); return m })
  let stage = null, now = [null, null], t = 0, rest = 0, want = ''
  const trails = [0, 1].map(() => trail(T, S))
  function use(s) {
    if (stage && stage !== s) root.remove(stage.group)
    // Рисованное небо look2d под 3D не видно: не тратим на него кадр. Виньетка стиля прячет бойцов у краёв.
    if (!stage) { for (const c of scene.children.list) if (c.depth < -900) c.setVisible(false); const vg = lay.post && lay.post.fx && lay.post.fx.vignette; if (vg) vg.strength = Math.min(vg.strength, 0.18) }
    stage = s; root.add(s.group)
    // В высоком окне камера дальше: дымка отступает вместе с ней, иначе бойцы тонут.
    const far = Math.max(0, cam.position.z - CAM_Z); S.fog = new T.Fog(s.fog.color, s.fog.near + far, s.fog.far + far); S.environment = E.lastEnv = s.env; S.environmentIntensity = s.envI; R.toneMappingExposure = s.exposure * (GAIN[E.T.style] || 1)
  }
  const V = {
    img, cam, scene3: S, three: T,
    get stage() { return stage },
    /** Арена темы: собирается сама, до готовности видна прежняя. */
    arena(a) {
      want = E.now = E.keyOf(a); const k = want
      E.stage(a).then((s) => { if (k === want && !V.dead) use(s) }).catch((e) => console.warn('[fight] arena: ' + e.message))
      return { destroy() {} }
    },
    /** Арена следующего боя заранее. */
    soon(a) { if (a && !E.soft) E.stage(a).catch(() => {}) },
    fighter(f, i) {
      const twin = i && now[0] && now[0].b.fighter === f, b = E.body(f, twin ? 1 : 0), spr = scene.add.zone(0, 0, 1, 1)
      S.add(b.holder); b.home()
      const rec = { b, spr, p: null, fi: f }
      now[i] = rec; spots[i].visible = true
      return {
        spr, d3: true,
        sync(p, x, fy) { rec.p = p; spr.setPosition(x, fy - (p.y || 0) * lay.S) },
        flash: (ms) => b.flash(ms), setDepth() {},
        destroy() { S.remove(b.holder); spr.destroy(); trails[i].clear(); if (now[i] === rec) { now[i] = null; spots[i].visible = false } },
        bow: () => !!(b.weapon && b.weapon.bow), arm: (w, s) => (WEAPONS.includes(w) ? (b.arm(w, SHIELDS.includes(s) ? s : 'none'), true) : false),
        get top() { return spr.y - 100 * lay.S },
      }
    },
    fail: E.fail,
    feel(e) {
      const r = now[e.to === undefined ? e.who : e.to]
      if (!r) return
      if (e.type === 'hit') r.b.actor.hit(e.y > 62 ? 'hitH' : 'hitB'); else if (e.type === 'dash') r.b.actor.dash(e.dir)
    },
    frame(dt, camX) {
      t += dt
      if (E.lost) return E.fail('context lost')
      if (!stage || V.dead) return
      try { draw(dt, camX) } catch (e) { E.fail(e) }
    },
    clear() { for (const s of spots) s.visible = false },
    destroy() {
      if (V.dead) return
      V.dead = true
      if (stage) root.remove(stage.group)
      for (const r of now) if (r) S.remove(r.b.holder)
      for (const m of spots) { m.geometry.dispose(); m.material.dispose() }
      for (const x of trails) x.dispose()
      shade.map.dispose(); shade.dispose()
      if (scene.textures && scene.textures.exists(key)) scene.textures.remove(key)
    },
  }
  function draw(dt, camX) {
      for (let i = 0; i < 2; i++) {
        const r = now[i]
        if (!r || !r.p) continue
        const p = r.p, n = p.move && p.move.n, sc = r.spr.scaleX === 1 && r.spr.scaleY === 1 ? null : { x: r.spr.scaleX, y: r.spr.scaleY }, s = r.b.step(p, dt, n === 'super' ? fxOf(r.fi, 'super') : n ? kindOf(r.fi, n) : '', sc), air = Math.min(1, (p.y || 0) / 170)
        spots[i].position.x = p.x * U; spots[i].material.opacity = 0.5 * (1 - air * 0.7); spots[i].scale.setScalar(LOW[p.st] && p.st !== 'hit' ? 1.35 : 1 - air * 0.4)
        trails[i].step(s.trail ? r.b.blade() : null, r.b.dress.colors.accent, dt)
      }
      // Без видеокарты 3D берёт не больше четверти времени: чем дольше рисуется кадр, тем реже он обновляется.
      const t0 = performance.now()
      if (E.soft && t0 < rest) return
      stage.step(t, dt)
      cam.position.x = (camX + lay.W / 2) / ppm
      R.render(S, cam)
      if (ctx) { ctx.drawImage(R.domElement, 0, 0); tex.refresh() } else tex.source[0].update()
      rest = t0 + Math.min(400, Math.max(45, (performance.now() - t0) * 4))
  }
  scene.events.once('shutdown', V.destroy)
  return V
}
function dot(T) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(0.5, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) }
// След клинка: лента по последним кадрам, гаснет к хвосту.
function trail(T, S) {
  const N = 12, pos = new Float32Array(N * 6), col = new Float32Array(N * 6), g = new T.BufferGeometry(), idx = [], L = [], c = new T.Color()
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(idx)
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false, toneMapped: false })); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; S.add(m)
  return {
    clear() { L.length = 0; m.visible = false },
    dispose() { g.dispose(); m.material.dispose() },
    step(b, accent, dt) {
      // След живёт 0,12 секунды при любой частоте кадров.
      for (const e of L) e[2] += dt
      if (b) L.unshift([b[0].clone(), b[1].clone(), 0])
      while (L.length && (L.length > N || L[L.length - 1][2] > 0.12)) L.pop()
      m.visible = L.length > 2
      if (!m.visible) return
      c.set(accent)
      for (let i = 0; i < N; i++) { const e = L[Math.min(i, L.length - 1)], k = Math.max(0, 1 - i / Math.min(N, L.length)) ** 1.6 * 0.75; e[0].toArray(pos, i * 6); e[1].toArray(pos, i * 6 + 3); for (let j = 0; j < 2; j++) { const w = j ? 0.55 : 0.05, o = i * 6 + j * 3; col[o] = (c.r * (1 - w) + w) * k * (j ? 1 : 0.35); col[o + 1] = (c.g * (1 - w) + w) * k * (j ? 1 : 0.35); col[o + 2] = (c.b * (1 - w) + w) * k * (j ? 1 : 0.35) } }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true
    },
  }
}
