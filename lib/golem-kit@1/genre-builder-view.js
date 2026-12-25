/*
 * genre-builder-view.js: вид движка genre-builder.js на look3d. Участок клеток по сеттингу (вода набора у края,
 * лес и скалы пятнами, окружение полосой за краем), дороги одной склейкой с разметкой по соседям, постройки из
 * genre-builder-models.js (леса при стройке, крутятся мельницы, дым из труб), значки нужд над постройками, призрак
 * выбранной постройки под курсором, разбойники и удары бедствий. Камера: панорама и масштаб с плавным ходом;
 * вид по теме (camera, genre-camera.js): three4 сверху в три четверти с юга (как раньше), iso изометрия, top сверху.
 *
 * Камера по приёмам Kenney Starter Kit City Builder (MIT, (c) 2025 Kenney): цель и масштаб догоняются плавно
 * (lerp за delta * 8), масштаб ступенями между пределами, клетка под курсором по лучу на плоскость y = 0.
 */
import { makeWater } from './look3d-water.js'
import { waterOf } from './look3d-bridge.js'
import { modelOf, scaffoldParts } from './genre-builder-models.js'
import { F } from './genre-builder-sim.js'
import { P as part, mix, shade, rng } from './look3d-base.js'
import { CAM_VIEWS } from './genre-camera.js'
import { makeLife } from './genre-builder-life.js'
import { makeLife3d } from './genre-builder-life3d.js'
import { makeBatch, makeMultiBuild, multiBuildOn } from './genre-builder-batch.js'
import { multiBatchOf } from './look3d-multibatch.js'

export const CS = 2 // клетка в единицах мира: рост человечка набора около 1.3
const TREES = { medieval: ['pine', 'tree'], fantasy: ['mushroom', 'tree'], nature: ['tree', 'pine'], modern: ['tree', 'bush'], desert: ['cactus', 'acacia'], underwater: ['coral', 'seaweed'], space: ['crystal', 'crystal'], cyberpunk: ['tree', 'bush'], retro: ['palm', 'palm'] }
const OUTER = { medieval: ['pine', 'rock', 'bush', 'pine'], fantasy: ['tree', 'mushroom', 'crystal'], nature: ['tree', 'pine', 'bush', 'rock'], modern: ['tree', 'bush', 'tree', 'rock'], desert: ['mesa', 'cactus', 'acacia', 'rock'], underwater: ['coral', 'seaweed', 'rock'], space: ['rock', 'crystal', 'crater'], cyberpunk: ['building', 'lamp'], retro: ['palm', 'rock'] }
const SHOT = { old: 'bow', now: 'rifle', future: 'laser' }

export function makeView(L, T, sim) {
  const THREE = L.THREE, C = L.palette, J = L.juice, scene = L.scene, era = T.era
  const W = sim.map.W, H = sim.map.H, R = Math.hypot(W, H) * CS / 2
  const wx = (x) => (x - W / 2) * CS, wz = (z) => (z - H / 2) * CS
  const at3 = (x, z, y = 0) => [wx(x), y, wz(z)]
  const dummy = new THREE.Object3D()
  // Жизнь на улицах (genre-builder-life.js): жители, машины, службы, толпа, кровь; на телефоне и без видеокарты меньше.
  const life = makeLife(T, sim, { phone: !!(L.soft || (globalThis.Golem && (globalThis.Golem.isTouch || L.quality === 'low'))), seed: T.seed })
  const LV = makeLife3d(L, T, sim, life, { wx, wz, CS })

  // ---------- земля, вода, лес, окружение ----------
  if (L.look.hills && L.hills) L.hills({ area: R + 2 })
  L.sun.shadow.camera.left = L.sun.shadow.camera.bottom = -R - 4
  L.sun.shadow.camera.right = L.sun.shadow.camera.top = R + 4
  L.sun.shadow.camera.updateProjectionMatrix()
  // Предметы набора одним InstancedMesh на вид (как L.scenery): лес, скалы и полоса за краем участка.
  function instances(kind, list, seed) {
    if (!list.length || !L.parts) return
    const g = L.parts.geometry(kind, seed)
    const im = new THREE.InstancedMesh(g, g.userData.leafy ? L.parts.leafMaterial() : L.parts.materialFor(g), list.length)
    list.forEach(([x, z, s, r], i) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix) })
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false
    scene.add(im)
    const hg = g.userData.hullGeo || (g.userData.leafy ? null : g)
    if (L.parts.hull && hg) { const h = new THREE.InstancedMesh(hg, L.parts.hull, list.length); h.instanceMatrix = im.instanceMatrix; h.frustumCulled = false; scene.add(h) }
  }
  // Эпоха будущего в живом сеттинге (Марс в пустыне): вместо растений скалы и кристаллы.
  const alien = era === 'future' && !['cyberpunk', 'retro', 'space'].includes(T.setting)
  const kinds = alien ? ['crystal', 'rock'] : TREES[T.setting] || TREES.nature, rnd = rng(T.seed * 13 + 5)
  const trees = [[], []], rocks = []
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const t = sim.map.t[z * W + x], px = wx(x + 0.5) + (rnd() - 0.5) * 0.5, pz = wz(z + 0.5) + (rnd() - 0.5) * 0.5
    if (t === 2) trees[rnd() < 0.5 ? 0 : 1].push([px, pz, 0.75 + rnd() * 0.35, rnd() * 6])
    if (t === 3) rocks.push([px, pz, 0.9 + rnd() * 0.5, rnd() * 6])
  }
  instances(kinds[0], trees[0], 3); instances(kinds[1], trees[1], 4); instances('rock', rocks, 5)
  const side = T.map.water
  const wet = (x, z) => (side === 'south' && z > H * CS / 2 - 3) || (side === 'north' && z < -H * CS / 2 + 3) || (side === 'east' && x > W * CS / 2 - 3) || (side === 'west' && x < -W * CS / 2 + 3)
  const outer = alien ? ['mesa', 'rock', 'crater', 'rock'] : OUTER[T.setting] || OUTER.nature, band = outer.map(() => [])
  for (let i = 0; i < 150; i++) {
    const a = rnd() * Math.PI * 2, d = 1.5 + Math.pow(rnd(), 1.3) * 22, hw = W * CS / 2, hh = H * CS / 2
    const ex = Math.cos(a), ez = Math.sin(a), k = Math.min(hw / Math.max(1e-3, Math.abs(ex)), hh / Math.max(1e-3, Math.abs(ez)))
    const x = ex * k + ex * d, z = ez * k + ez * d
    // Крупные (столовая гора, дом, замок) дальше от края, чтобы не налезали на участок.
    const big = /mesa|building|castle/.test(outer[i % outer.length]) ? 6 : 0
    if (wet(x, z) || wet(x + ex * big, z + ez * big)) continue
    band[i % outer.length].push([x + ex * big, z + ez * big, 0.8 + rnd() * 0.6, rnd() * 6])
  }
  outer.forEach((k, i) => instances(k, band[i], 20 + i))
  // Вода набора (look3d-water.js) только над клетками воды и полосой за краем: своя сетка, волны по времени.
  let water = null
  if (side) {
    water = makeWater(L, { y: 0.1, color: waterOf(T.setting, C, L.look.night) })
    water.mesh.material.uniforms.uSwell.value = 0.25
    const pos = [], quad = (x0, z0, x1, z1, n) => {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = x0 + (x1 - x0) * i / n, b = z0 + (z1 - z0) * j / n, c = x0 + (x1 - x0) * (i + 1) / n, d = z0 + (z1 - z0) * (j + 1) / n
        pos.push(a, 0, b, a, 0, d, c, 0, b, c, 0, b, a, 0, d, c, 0, d)
      }
    }
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (sim.map.t[z * W + x] === 1) quad(wx(x), wz(z), wx(x + 1), wz(z + 1), 2)
    // За краем участка вода той же глубины, что у крайних клеток: берег без ступеньки на границе.
    const far = 150, hw = W * CS / 2, hh = H * CS / 2, wet1 = (x, z) => sim.map.t[z * W + x] === 1
    const deep = (fx) => { let n = 0; while (n < Math.max(W, H) && fx(n)) n++; return n * CS }
    if (side === 'south') { quad(-far, hh, far, hh + far, 30); quad(-far, hh - deep((k) => wet1(0, H - 1 - k)), -hw, hh, 12); quad(hw, hh - deep((k) => wet1(W - 1, H - 1 - k)), far, hh, 12) }
    if (side === 'north') { quad(-far, -hh - far, far, -hh, 30); quad(-far, -hh, -hw, -hh + deep((k) => wet1(0, k)), 12); quad(hw, -hh, far, -hh + deep((k) => wet1(W - 1, k)), 12) }
    if (side === 'east') { quad(hw, -far, hw + far, far, 30); quad(hw - deep((k) => wet1(W - 1 - k, 0)), -far, hw, -hh, 12); quad(hw - deep((k) => wet1(W - 1 - k, H - 1)), hh, hw, far, 12) }
    if (side === 'west') { quad(-hw - far, -far, -hw, far, 30); quad(-hw, -far, -hw + deep((k) => wet1(k, 0)), -hh, 12); quad(-hw, hh, -hw + deep((k) => wet1(k, H - 1)), far, 12) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    water.mesh.geometry.dispose(); water.mesh.geometry = g
  }

  // ---------- дороги: одна склейка, перестраивается при изменении ----------
  const roadCol = era === 'old' ? mix(C.path, '#8a6a4a', 0.15) : era === 'future' ? '#7d8396' : '#4b505b'
  let roadMesh = null, roadKey = ''
  function roads() {
    const list = sim.S.b.filter((b) => b.def.role === 'road'), key = list.map((b) => b.x + ',' + b.z + (b.prog < 1 ? '-' : '')).join(';')
    if (key === roadKey) return
    roadKey = key
    if (roadMesh) { scene.remove(roadMesh); roadMesh.geometry.dispose() }
    const ps = []
    const is = (x, z) => { const c = sim.cell(x, z); return c === '#' || c === 'H' }
    const lots = new Set(sim.S.lots || [])
    for (const b of list) {
      const x = wx(b.x + 0.5), z = wz(b.z + 0.5), col = b.prog < 1 ? mix(roadCol, '#ffffff', 0.3) : roadCol
      ps.push(part('flat', col, [1, 0.04, 1], [x, 0.04, z]))
      // Стоянка (стартовый посёлок): белые линии мест поперёк, без осевой.
      if (lots.has(b.z * W + b.x)) { for (const k of [-0.88, 0, 0.88]) ps.push(part('flat', '#f2efe6', [0.03, 0.012, 0.66], [x + k, 0.085, z])); continue }
      const n = [is(b.x, b.z - 1), is(b.x + 1, b.z), is(b.x, b.z + 1), is(b.x - 1, b.z)]
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]]
      dirs.forEach(([dx, dz], i) => {
        const along = dx !== 0
        if (n[i]) {
          if (era === 'now') ps.push(part('flat', '#f2efe6', along ? [0.22, 0.012, 0.05] : [0.05, 0.012, 0.22], [x + dx * 0.5, 0.085, z + dz * 0.5]))
          if (era === 'future') ps.push(part('flat', C.accent, along ? [0.4, 0.01, 0.03] : [0.03, 0.01, 0.4], [x + dx * 0.5, 0.085, z + dz * 0.5], null, 0.9))
        } else {
          const edge = era === 'old' ? shade(C.path, -0.18) : era === 'future' ? shade(roadCol, 0.25) : '#bfc1bc', w = era === 'old' ? 0.09 : 0.2
          ps.push(part('flat', edge, along ? [w, 0.07, 1] : [1, 0.07, w], [x + dx * (1 - w), 0.07, z + dz * (1 - w)]))
        }
      })
      if (era === 'old') for (let k = 0; k < 3; k++) ps.push(part('rock', shade(C.path, -0.1 - k * 0.04), [0.12, 0.04, 0.1], [x - 0.5 + k * 0.5, 0.08, z + ((k * 37) % 7 - 3) * 0.12]))
    }
    if (!ps.length) return
    const g = L.parts.merge(ps)
    roadMesh = new THREE.Mesh(g, L.parts.materialFor(g))
    roadMesh.receiveShadow = true
    scene.add(roadMesh)
  }

  // ---------- постройки ----------
  const models = {}, built = new Map(), scaffold = {}
  // Готовые постройки пачками по модели (genre-builder-batch.js): один вызов отрисовки на модель, не на дом.
  // ?gmbbuild=1: разные модели одной пачкой (look3d-multibatch.js), вызов на материал на весь город (проба: замер 03.12
  // на телефоне — вызовов меньше на четверть, кадр на 1–1,5 мс дольше, поэтому по умолчанию пачка на модель).
  const MBB = multiBuildOn() && multiBatchOf(L)
  const BT = MBB ? makeMultiBuild(MBB) : makeBatch(THREE, scene)
  const modelFor = (def) => models[def.id] || (models[def.id] = modelOf(def, era, C))
  const K1 = 1.15 // 1x1 чуть крупнее модели: занимает клетку
  function meshFor(def) {
    const m = modelFor(def), o = L.parts.mesh(m.parts, { key: 'gb-' + T.title + def.id })
    if (m.spin) { const s = L.parts.mesh(m.spin.parts, { key: 'gbs-' + T.title + def.id }); s.position.set(...m.spin.at); o.add(s); o.userData.spin = s; o.userData.axis = m.spin.axis; o.userData.speed = m.spin.speed }
    o.userData.top = m.top; o.userData.smoke = m.smoke
    o.scale.setScalar(def.size === 1 ? K1 : 1)
    return o
  }
  // Поворот построек у воды, леса и скал: перед смотрит на них.
  function faceOf(b) {
    if (b.def.place === 'land') return b.rot * Math.PI / 2
    const want = b.def.place === 'coast' ? '~' : b.def.place === 'forest' ? 'T' : 'R', s = b.def.size
    for (const [dx, dz, a] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) {
      for (let k = 0; k < s; k++) { const x = dx ? (dx > 0 ? b.x + s : b.x - 1) : b.x + k, z = dz ? (dz > 0 ? b.z + s : b.z - 1) : b.z + k; if (sim.cell(x, z) === want) return a }
    }
    return b.rot * Math.PI / 2
  }
  function addBuilding(b) {
    const o = meshFor(b.def), s = b.def.size
    o.position.set(wx(b.x + s / 2), 0, wz(b.z + s / 2))
    o.rotation.y = faceOf(b)
    o.userData.base = o.scale.x
    scene.add(o)
    const v = { o, b, prog: b.prog, icon: null, iconKey: '', smokeT: Math.random() * 2, fireT: 0 }
    if (b.prog < 1) {
      const sc = scaffold[s] || (scaffold[s] = L.parts.merge(scaffoldParts(s * CS / 2, C)))
      v.sc = new THREE.Mesh(sc, L.parts.material); v.sc.position.copy(o.position); scene.add(v.sc)
    }
    built.set(b.uid, v)
    return v
  }
  function dropBuilding(v) { BT.remove(v.o); scene.remove(v.o); if (v.sc) scene.remove(v.sc); if (v.icon) scene.remove(v.icon); built.delete(v.b.uid) }

  // Значки нужд: эмодзи на холсте, спрайт над постройкой.
  const iconTex = {}
  function iconSprite(ch) {
    let t = iconTex[ch]
    if (!t) {
      const c = document.createElement('canvas'); c.width = c.height = 64
      const x = c.getContext('2d')
      x.fillStyle = 'rgba(20,18,30,.78)'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill()
      x.strokeStyle = C.danger; x.lineWidth = 4; x.stroke()
      x.font = '34px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 32, 35)
      t = iconTex[ch] = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }))
    s.scale.setScalar(1.1); s.renderOrder = 8
    return s
  }
  const resIcon = (id) => (T.res.find((r) => r.id === id) || {}).icon || '!'
  function iconOf(b) {
    const f = b.flags
    if (f & F.dmg) return '🔥'
    if (f & F.build) return ''
    if (f & F.road) return '🚧'
    if (f & F.flow) { const k = sim.flows.find((r) => b.def.needs[r] && sim.S.ratio[r] < 1); return resIcon(k) }
    if (f & F.short) { const k = Object.keys(b.def.uses).find((r) => sim.S.res[r] < b.def.uses[r]); return k ? resIcon(k) : '' }
    if (f & F.staff && !b.staff) return '👷'
    return ''
  }

  // ---------- призрак выбранной постройки ----------
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 4; m.visible = false; scene.add(m); return m }
  const foot = flat(new THREE.PlaneGeometry(1, 1), '#4cd964', 0.35)
  const frame = flat(new THREE.RingGeometry(0.62, 0.71, 4, 1, Math.PI / 4), '#ffffff', 0.85)
  const reach = flat(new THREE.RingGeometry(0.96, 1, 64), C.accent, 0.7)
  const reachSq = flat(new THREE.RingGeometry(0.94, 1, 4, 1, Math.PI / 4), C.accent, 0.6)
  let ghost = null, ghostId = ''
  const ghostMats = {}
  function ghostMesh(def) {
    if (ghostId === def.id && ghost) return ghost
    if (ghost) scene.remove(ghost)
    ghostId = def.id
    ghost = def.role === 'road' ? new THREE.Mesh(new THREE.BoxGeometry(CS, 0.1, CS), new THREE.MeshBasicMaterial({ color: roadCol, transparent: true, opacity: 0.6 })) : meshFor(def)
    ghost.traverse((n) => { if (n.isMesh && !n.userData.hull) n.material = ghostMats[n.material.uuid] || (ghostMats[n.material.uuid] = new THREE.MeshBasicMaterial({ vertexColors: !!n.geometry.attributes.color, color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false })); else if (n.userData.hull) n.visible = false })
    scene.add(ghost)
    return ghost
  }
  // g: { def, x, z, rot, ok } или null; demolish: { x, z } красная клетка.
  function setGhost(g, demolish, time) {
    foot.visible = frame.visible = reach.visible = reachSq.visible = false
    if (ghost) ghost.visible = false
    const box = g || demolish
    if (!box) return
    const s = g ? g.def.size : 1, cx = wx(box.x + s / 2), cz = wz(box.z + s / 2)
    foot.visible = frame.visible = true
    foot.position.set(cx, 0.16, cz); frame.position.set(cx, 0.17, cz)
    foot.scale.setScalar(s * CS - 0.1); frame.scale.setScalar(s * CS)
    foot.material.color.set(demolish ? C.danger : g.ok ? '#4cd964' : C.danger)
    foot.material.opacity = 0.3 + Math.sin(time * 6) * 0.08
    if (!g) return
    const m = ghostMesh(g.def)
    m.visible = true
    m.position.set(cx, 0.02 + Math.sin(time * 4) * 0.04, cz)
    m.rotation.y = faceOf({ def: g.def, x: g.x, z: g.z, rot: g.rot })
    for (const mat of Object.values(ghostMats)) mat.color.set(g.ok ? '#ffffff' : '#ff8a8a')
    if (g.def.guard) { reach.visible = true; reach.position.set(cx, 0.18, cz); reach.scale.setScalar((g.def.guard + 0.5) * CS) }
    if (g.def.joy) { reachSq.visible = true; reachSq.position.set(cx, 0.18, cz); reachSq.scale.setScalar((g.def.joy + 1) * CS * 1.414) }
  }
  // Сетка участка: видна сильнее, пока выбран инструмент.
  const gridTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; x.strokeRect(1, 1, 62, 62)
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W, H); return t
  })()
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(W * CS, H * CS), new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }))
  grid.rotation.x = -Math.PI / 2; grid.position.y = 0.015; grid.renderOrder = 2
  scene.add(grid)

  // ---------- набег, бедствия ----------
  const foes = new Map(), marks = new Map()
  const foeRing = new THREE.RingGeometry(0.42, 0.56, 32), foeMat = new THREE.MeshBasicMaterial({ color: C.danger, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })
  function foeObj(f) {
    let o = foes.get(f.id)
    if (!o) {
      // Разбойник крупнее жителя и с красным кольцом: виден среди построек. Свой вид темы (foe.model): L.model,
      // перед смотрит в -z, при беге подпрыгивает.
      if (T.foe.model) { o = L.model(T.foe.model); o.scale.setScalar(1.4); o.play = () => o; o.userData.model = true } else o = L.character({ angry: true, ...T.foe.look, scale: 1.4 })
      o.play('run'); foes.set(f.id, o)
      const ring = new THREE.Mesh(foeRing, foeMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; ring.renderOrder = 4; o.add(ring)
    }
    return o
  }
  function mark(s) {
    const m = flat(new THREE.CircleGeometry(1, 40), C.danger, 0.25), e = flat(new THREE.RingGeometry(0.9, 1, 40), C.danger, 0.9)
    marks.set(s, { m, e, t: 0 })
  }
  function unmark(s) { const k = marks.get(s); if (!k) return; for (const m of [k.m, k.e]) { scene.remove(m); m.material.dispose() } marks.delete(s) }
  function strike(s, b, guarded) {
    unmark(s)
    const p = at3(s.x, s.z, 0.6)
    if (guarded) { L.fx.ring(p, { color: C.accent, size: 4, life: 0.6 }); J.beam(p, { color: C.accent, h: 4, r: 1.2, life: 0.5 }); return }
    if (s.kind === 'meteor') { J.explosion(p, 1.3); J.stain(p, 'scorch', { size: 2 }) }
    else if (s.kind === 'storm') { J.beam(p, { color: '#cfe8ff', h: 18, r: 0.35, life: 0.35 }); L.fx.burst(p, { colors: ['#ffffff', '#9fd4ff'], count: 18, speed: 6, life: 0.4, shape: 'spark' }); L.fx.shake(0.25, 0.3) }
    else if (s.kind === 'flood') { L.fx.burst(p, { colors: ['#9fd4ff', '#ffffff', '#3a7fd8'], count: 30, speed: 5, up: 4, life: 0.8, gravity: -9 }); L.fx.ring(p, { color: '#9fd4ff', size: 4, life: 0.6 }) }
    else if (s.kind === 'quake') { L.fx.shake(0.5, 0.6); L.fx.dust(p); L.fx.dust(at3(s.x + 0.5, s.z - 0.4)); J.shockwave(p, { size: 5 }) }
    else { L.fx.burst(p, { colors: ['#ffb347', '#ff6b2a', '#fff3b0'], count: 26, speed: 3, up: 5, life: 0.9, gravity: 2, shape: 'spark' }); L.fx.shake(0.2, 0.3) }
  }

  // ---------- камера: цель и масштаб догоняются плавно ----------
  const anchor = new THREE.Object3D(), target = new THREE.Vector3(), shown = new THREE.Vector3()
  scene.add(anchor)
  // Вид камеры темы: наклон и поворот вокруг вертикали (у прежнего вида поворот 0).
  const VIEW = CAM_VIEWS.builder[T.camera] || CAM_VIEWS.builder.three4, PITCH = VIEW.pitch, SY = Math.sin(VIEW.yaw), CY = Math.cos(VIEW.yaw), ZK = VIEW.zoom || 1
  const ZMIN = 12, ZMAX = Math.max(46, R * 2.1 * ZK)
  // Телефон в портрете: look3d сам отодвигает камеру, поэтому масштаб с начала ближе.
  let zoom = Math.min(ZMAX, R * ZK * (typeof innerWidth !== 'undefined' && innerWidth < innerHeight ? 1.75 : 1.55)), zoomTo = zoom, zoomShown = -1
  const lim = (v, a) => Math.max(-a, Math.min(a, v))
  const cam = {
    get zoom() { return zoomTo },
    pan(dx, dz) { target.x = lim(target.x + dx, W * CS / 2); target.z = lim(target.z + dz, H * CS / 2 + 2) },
    // Перетаскивание: точка земли, за которую взялись, остаётся под пальцем (сдвиг от показанной камеры).
    drag(dx, dz) { target.set(lim(shown.x + dx, W * CS / 2), 0, lim(shown.z + dz, H * CS / 2 + 2)); anchor.position.copy(target) },
    jump(x, z) { target.set(lim(x, W * CS / 2), 0, lim(z, H * CS / 2 + 2)); anchor.position.copy(target) },
    zoomBy(k) { zoomTo = Math.max(ZMIN, Math.min(ZMAX, zoomTo * k)) },
    // Курсор с клавиш ушёл к краю (снизу меню построек, туда запас меньше): камера к нему.
    // Отступ меряется в осях экрана (вправо и к камере): у повёрнутой камеры они не оси мира.
    follow(x, z) { const p = at3(x, z), dx = p[0] - target.x, dz = p[2] - target.z, sx = dx * CY - dz * SY, sz = dx * SY + dz * CY; if (Math.abs(sx) > zoom * 0.3 || sz > zoom * 0.08 || sz < -zoom * 0.22) cam.pan(dx, dz) },
    // Середина участка чуть выше середины экрана: снизу меню построек.
    center() { target.set(SY * CS * 1.5, 0, CY * CS * 1.5) },
  }
  function camStep(dt) {
    anchor.position.lerp(target, Math.min(1, dt * 8))
    zoom += (zoomTo - zoom) * Math.min(1, dt * 8)
    if (Math.abs(zoom - zoomShown) > 0.01) { zoomShown = zoom; L.follow(anchor, { offset: [SY * Math.cos(PITCH) * zoom, Math.sin(PITCH) * zoom, CY * Math.cos(PITCH) * zoom], look: [0, 0, 0], smooth: 1000, xFollow: 1 }) }
    shown.copy(anchor.position)
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
  // Точка земли под экранной точкой: в клетках (дробно) и в мире.
  function pick(cx, cy) {
    const r = L.renderer.domElement.getBoundingClientRect()
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, L.camera)
    if (!ray.ray.intersectPlane(plane, hit)) return null
    return { x: hit.x / CS + W / 2, z: hit.z / CS + H / 2, wx: hit.x, wz: hit.z }
  }

  // ---------- кадр ----------
  function sync(dt, time) {
    camStep(dt)
    if (water) water.mesh.material.uniforms.uTime.value += dt
    roads()
    const S = sim.S, seen = new Set()
    for (const b of S.b) {
      if (b.def.role === 'road') continue
      seen.add(b.uid)
      const v = built.get(b.uid) || addBuilding(b)
      if (b.prog < 1) v.o.scale.set(v.o.userData.base, v.o.userData.base * (0.12 + 0.88 * b.prog), v.o.userData.base)
      else if (v.sc) { scene.remove(v.sc); v.sc = null; v.o.scale.setScalar(v.o.userData.base); J.pop(v.o, { hop: 0.3 }) }
      if (b.prog >= 1 && !v.sc && !v.batch) v.batch = BT.add(v.o) ? 1 : -1
      const sp = v.o.userData.spin
      if (sp && b.active) sp.rotation[v.o.userData.axis] += dt * v.o.userData.speed * Math.max(0.3, b.eff)
      v.o.rotation.z = b.dmg ? 0.07 : 0
      if (b.dmg && (v.fireT -= dt) <= 0) { v.fireT = 0.25; L.fx.burst(at3(b.x + b.def.size / 2, b.z + b.def.size / 2, 1), { colors: ['#ffb347', '#ff6b2a'], count: 3, speed: 1, up: 2.5, life: 0.6, gravity: 2, size: 0.3, shape: 'spark' }); L.fx.smoke(at3(b.x + b.def.size / 2, b.z + b.def.size / 2, 1.6), { count: 1, color: '#4a4550' }) }
      const sm = v.o.userData.smoke
      if (sm && b.active && (v.smokeT -= dt) <= 0) { v.smokeT = 1.4; const p = new THREE.Vector3(...sm).multiplyScalar(v.o.userData.base); p.applyAxisAngle(new THREE.Vector3(0, 1, 0), v.o.rotation.y).add(v.o.position); L.fx.smoke([p.x, p.y, p.z], { count: 1 }) }
      const ic = iconOf(b)
      if (ic !== v.iconKey) { if (v.icon) scene.remove(v.icon); v.icon = ic ? iconSprite(ic) : null; v.iconKey = ic; if (v.icon) scene.add(v.icon) }
      if (v.icon) v.icon.position.set(v.o.position.x, v.o.userData.top * v.o.userData.base + 0.7 + Math.sin(time * 3 + b.uid) * 0.12, v.o.position.z)
    }
    for (const [id, v] of built) if (!seen.has(id)) dropBuilding(v)
    const fseen = new Set()
    for (const f of S.foes) {
      if (f.delay > 0) continue
      const o = foeObj(f)
      fseen.add(f.id)
      o.position.set(wx(f.x), o.userData.model ? Math.abs(Math.sin(time * 9 + f.id)) * 0.15 : 0, wz(f.z))
      if (f.face !== undefined) o.rotation.y = -f.face - Math.PI / 2
    }
    for (const [id, o] of foes) if (!fseen.has(id)) { foes.delete(id); if (o.parent && !o.userData.gjBase) L.remove(o) }
    BT.sync()
    LV.sync(dt, time)
    for (const [s, k] of marks) {
      k.t += dt
      const u = Math.min(1, k.t / 2.2), p = at3(s.x, s.z)
      k.m.visible = k.e.visible = true
      k.m.position.set(p[0], 0.2, p[2]); k.m.scale.setScalar(1.8 * u + 0.2); k.m.material.opacity = 0.15 + 0.2 * u
      k.e.position.set(p[0], 0.21, p[2]); k.e.scale.setScalar(2)
    }
  }
  function reset() {
    LV.reset()
    for (const v of [...built.values()]) dropBuilding(v)
    for (const o of foes.values()) L.remove(o)
    foes.clear()
    for (const s of [...marks.keys()]) unmark(s)
    roadKey = '_'
    cam.jump(SY * CS * 1.5, CY * CS * 1.5)
  }
  // Объект постройки в сцене (для отклика) и точка над ней.
  const objOf = (b) => (built.get(b.uid) || {}).o || null
  const top = (b) => at3(b.x + b.def.size / 2, b.z + b.def.size / 2, ((objOf(b) || { userData: { top: 1.5 } }).userData.top || 1.5) + 0.4)

  // Миниатюры построек для меню: рисуются один раз основным рендерером в угол холста и копируются.
  function thumbs(size = 96) {
    const out = {}, r = L.renderer, cv = r.domElement
    try {
      const sc = new THREE.Scene(), camT = new THREE.PerspectiveCamera(28, 1, 0.1, 200)
      sc.add(new THREE.HemisphereLight('#ffffff', '#666677', 2.2))
      const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(3, 6, 4); sc.add(sun)
      const pr = r.getPixelRatio(), px = Math.round(size * pr), c2 = document.createElement('canvas'); c2.width = c2.height = size
      const x2 = c2.getContext('2d'), old = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha()
      for (const def of T.defs) {
        const o = def.role === 'road' ? null : meshFor(def)
        if (!o) continue
        o.rotation.y = -0.5; sc.add(o)
        const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3()).length() * 1.75
        camT.position.set(c.x + d * 0.55, c.y + d * 0.5, c.z + d * 0.68); camT.lookAt(c)
        r.setScissorTest(true); r.setViewport(0, 0, size, size); r.setScissor(0, 0, size, size)
        r.setClearColor('#2a2f45', 1); r.clear(); r.render(sc, camT)
        x2.clearRect(0, 0, size, size); x2.drawImage(cv, 0, cv.height - px, px, px, 0, 0, size, size)
        out[def.id] = c2.toDataURL('image/png')
        sc.remove(o)
      }
      r.setScissorTest(false); r.setViewport(0, 0, cv.width / pr, cv.height / pr); r.setClearColor(old, oa)
    } catch (e) { console.warn('[builder] thumbs', e) }
    return out
  }

  // Свои предметы игры (game.add): в клетку (середина клетки, y над землёй), в сцену, если ещё не там; убрать.
  function put(o, p) {
    o.position.set(wx(p.x + 0.5), p.y || 0, wz(p.z + 0.5))
    if (!o.parent) scene.add(o)
    return o
  }
  const drop = (o) => L.remove(o)

  return { sync, reset, setGhost, pick, cam, objOf, top, at3, strike, mark, unmark, thumbs, grid, put, drop, shot: SHOT[era], foeOf: (f) => foes.get(f.id) || null, life }
}
