/*
 * genre-topdown-stage.js: вид арены и цели уровня для genre-topdown-view.js (look3d).
 * buildBlocks: кварталы улиц (дома с крышами, город из домов или роща и скалы по сеттингу), стены двора и
 * комнат, башни и ворота двора, пропасть с мостом и перилами, запертая дверь выхода.
 * makeGoalView: объект защиты с кольцом прочности, груз (повозка, грузовик, тягач, батискаф или союзник) с
 * дорожкой пути, ключ над громилой или на земле, рычаг, выход со столбом света, стрелка к цели у ног героя.
 */
// Кварталы по сеттингу: предметы на крыше дома или роща вместо дома.
const ROOF = { medieval: ['barrel', 'crate'], fantasy: ['crystal', 'mushroom'], space: ['crate', 'crystal'], retro: ['crate', 'barrel'], cyberpunk: ['lamp', 'crate'], modern: ['crate', 'lamp'] }
const GROVE = { nature: ['pine', 'tree', 'bush'], desert: ['rock', 'cactus', 'rock'], underwater: ['coral', 'rock', 'seaweed'] }
const CITY = { modern: 1, cyberpunk: 1 }

export function buildBlocks(L, T, LAY, dec) {
  const THREE = L.THREE, P = L.palette, mix = (a, b, k) => (globalThis.Golem.looks.mix ? globalThis.Golem.looks.mix(a, b, k) : a)
  const wc = dec.wallColor, out = { door: null }
  // Неподвижные повторяющиеся предметы (камни, роща, мелочь на крышах, перила) идут пачками: batch: true (look3d-batch.js).
  // Город рисует свои кварталы сам (genre-topdown-city-view.js).
  if (LAY.city) return out
  let k = 0
  for (const b of LAY.blocks) {
    if (b.door) continue
    if (b.low) {
      // Пропасть: река на природе и в старине, каньон в пустыне, иначе тёмный провал; по кромке у моста камни.
      const deep = { nature: '#2a5f74', medieval: '#2a5f74', fantasy: '#2f4778', desert: '#5a3220' }[T.setting] || mix(P.ground, '#000000', 0.8)
      const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 2, b.d * 2), new THREE.MeshBasicMaterial({ color: deep }))
      m.rotation.x = -Math.PI / 2; m.position.set(b.x, 0.025, b.z); m.renderOrder = 1
      L.scene.add(m)
      const ez = b.z > 0 ? b.z - b.d + 0.35 : b.z + b.d - 0.35
      for (let x = b.x - b.w + 0.8; x < b.x + b.w; x += 2.4) L.prop('rock', { at: [x, 0, ez], size: 0.5 + ((k++ * 7) % 3) * 0.1, batch: true }).rotation.y = x
      continue
    }
    if (!b.house) {
      // Стена двора, комнат или между зонами: низкая (камера видит за ней), кусками до 4 м.
      const along = b.w > b.d, len = (along ? b.w : b.d) * 2, n = Math.max(1, Math.ceil(len / 4)), seg = len / n
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + seg * (i + 0.5)
        L.prop('wall', { w: along ? seg + 0.04 : b.w * 2, h: 1.7, d: along ? b.d * 2 : seg + 0.04, at: [b.x + (along ? t : 0), 0, b.z + (along ? 0 : t)], color: wc })
      }
      continue
    }
    const grove = GROVE[T.setting]
    if (grove) {
      // Роща, скалы или риф на низком основании.
      L.prop('wall', { w: b.w * 2, h: 0.5, d: b.d * 2, at: [b.x, 0, b.z], color: mix(P.rock, P.leaf, 0.3) })
      for (let x = b.x - b.w + 1.1; x < b.x + b.w - 0.5; x += 2.2) for (let z = b.z - b.d + 1.1; z < b.z + b.d - 0.5; z += 2.2) {
        const kind = grove[k++ % grove.length]
        L.prop(kind, { at: [x + ((k * 13) % 5) * 0.1, 0.5, z], size: kind === 'rock' ? 0.9 : 1 + ((k * 7) % 4) * 0.1, batch: true }).rotation.y = k * 1.9
      }
    } else if (CITY[T.setting]) {
      // Город: тротуар и низкие дома с окнами по клеткам квартала.
      L.prop('wall', { w: b.w * 2 + 0.4, h: 0.18, d: b.d * 2 + 0.4, at: [b.x, 0, b.z], color: mix(P.path || P.ground, '#ffffff', 0.15) })
      const nx = Math.max(1, Math.round(b.w * 2 / 4.2)), nz = Math.max(1, Math.round(b.d * 2 / 4.2)), cw = b.w * 2 / nx, cd = b.d * 2 / nz, s = Math.min(cw, cd) / 2 / 2.8
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) L.prop('building', { at: [b.x - b.w + cw * (i + 0.5), 0.18, b.z - b.d + cd * (j + 0.5)], size: s, h: (1.1 + ((k++ * 5) % 4) * 0.15) / s })
    } else if (T.era === 'old') {
      // Деревня: дома с двускатными крышами и трубами по клеткам квартала на каменном основании.
      L.prop('wall', { w: b.w * 2, h: 0.4, d: b.d * 2, at: [b.x, 0, b.z], color: wc })
      const nx = Math.max(1, Math.round(b.w * 2 / 4.4)), nz = Math.max(1, Math.round(b.d * 2 / 4.4)), cw = b.w * 2 / nx, cd = b.d * 2 / nz
      const roofs = [P.danger, mix(P.danger, P.wood, 0.5), P.wood], walls = [mix(P.rock, '#ffffff', 0.35), mix(P.wood, '#ffffff', 0.5), mix(P.scenery, '#ffffff', 0.45)]
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++, k++) {
        const hw = cw / 2 - 0.35 - (k % 3) * 0.12, hd = cd / 2 - 0.35, h = 0.7 + ((k * 7) % 4) * 0.13, rc = roofs[k % 3], y = 2 * h + hd * 0.3
        L.model([['box', walls[(k * 2) % 3], [hw, h, hd], [0, h, 0]], ['box', rc, [hw + 0.2, 0.09, hd * 0.6], [0, y, -hd * 0.5], [-0.55, 0, 0]], ['box', rc, [hw + 0.2, 0.09, hd * 0.6], [0, y, hd * 0.5], [0.55, 0, 0]], ['box', '#5a4a40', [0.2, 0.35, 0.2], [hw * 0.5, y + 0.2, -hd * 0.25]]], { at: [b.x - b.w + cw * (i + 0.5), 0.4, b.z - b.d + cd * (j + 0.5)] })
      }
    } else {
      // Дом-квартал: стена и предметы на крыше.
      L.prop('wall', { w: b.w * 2, h: 2.2, d: b.d * 2, at: [b.x, 0, b.z], color: wc })
      const roof = ROOF[T.setting] || ['crate']
      for (let x = b.x - b.w + 1.2; x < b.x + b.w - 0.6; x += 3.4) for (let z = b.z - b.d + 1.2; z < b.z + b.d - 0.6; z += 3.4) L.prop(roof[k++ % roof.length], { at: [x, 2.2, z], size: 0.75, batch: true }).rotation.y = k
    }
  }
  // Мост: настил над пропастью и перила по краям.
  if (LAY.kind === 'bridge') for (let i = 0; i < LAY.n; i++) {
    const cx = -LAY.w + LAY.hs * (2 * i + 1), bx = LAY.hs * 0.42, old = T.era === 'old' || T.era === 'deep'
    L.prop('wall', { w: bx * 2 + 1.4, h: 0.1, d: 5.4, at: [cx, 0, 0], color: old ? P.wood : '#6b7385' })
    for (let x = cx - bx; x <= cx + bx; x += old ? 2.3 : 2.7) for (const z of [-2.75, 2.75]) { const o = L.prop(old ? 'log' : 'rail', { at: [x, 0, z], size: old ? 0.5 : 1, batch: true }); o.rotation.y = old ? 0 : Math.PI / 2 }
  }
  // Двор: башни по углам стены и ворота в проходах.
  if (LAY.kind === 'yard') {
    for (let i = 0; i < LAY.n; i++) { const cx = -LAY.w + LAY.hs * (2 * i + 1), rw = LAY.hs * 0.58, rd = LAY.d * 0.62; if (dec.towers) for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.prop('tower', { at: [cx + sx * rw, 0, sz * rd], size: 0.6 }) }
    for (const g of LAY.blocks.gaps || []) { const o = L.prop('gate', { w: 3.4, at: [g[0], 0, g[1]] }); if (g[2]) o.rotation.y = Math.PI / 2 }
  }
  // Дверь выхода: ворота и решётка цвета опасности (решётка уходит, когда дверь открыта).
  if (LAY.door) {
    const b = LAY.door
    L.prop('gate', { w: b.d * 2 + 0.4, at: [b.x, 0, b.z] }).rotation.y = Math.PI / 2
    out.door = L.prop('wall', { w: b.w * 1.2, h: 1.9, d: b.d * 2, at: [b.x, 0, b.z], color: P.danger })
    L.glow(out.door, P.danger, 1.8)
  }
  return out
}

// Объект защиты по сеттингу: знамя, кристалл, генератор, реактор, жемчужина (L.model).
function defendParts(T, P) {
  if (T.setting === 'medieval') return [['cyl', '#8a8378', [1.1, 0.3, 1.1], [0, 0.3, 0]], ['cyl', P.wood, [0.09, 1.8, 0.09], [0, 2.3, 0]], ['box', P.danger, [0.75, 0.5, 0.04], [0.8, 3.4, 0]], ['box', P.gold, [0.78, 0.06, 0.05], [0.8, 2.9, 0]], ['ball', P.gold, [0.16, 0.16, 0.16], [0, 4.15, 0], null, 1]]
  if (T.setting === 'fantasy') return [['cyl', '#7d7f9a', [1.1, 0.3, 1.1], [0, 0.3, 0]], ['oct', P.accent, [0.6, 1.4, 0.6], [0, 2, 0], null, 0.8], ['oct', '#ffffff', [0.25, 0.6, 0.25], [0.5, 1.2, 0.2], [0, 0, 0.4], 0.8]]
  if (T.setting === 'underwater') return [['half', '#e8d6c0', [1.1, 0.5, 1.1], [0, 0.25, 0], [Math.PI / 2, 0, 0]], ['ball', '#f8f4ff', [0.5, 0.5, 0.5], [0, 0.75, 0], null, 1]]
  if (T.era === 'future') return [['cyl', '#4a5168', [1.15, 0.35, 1.15], [0, 0.35, 0]], ['cyl', '#2f3340', [0.35, 0.6, 0.35], [0, 1.1, 0]], ['ball', P.accent, [0.6, 0.6, 0.6], [0, 1.9, 0], null, 1], ['torus', '#c3cbd8', [0.95, 0.95, 0.5], [0, 1.9, 0], [Math.PI / 2, 0, 0]]]
  return [['box', '#4a4f5c', [1, 0.6, 0.7], [0, 0.6, 0]], ['cyl', '#2f3340', [0.28, 0.45, 0.28], [0.5, 1.6, 0]], ['box', P.accent, [0.7, 0.08, 0.72], [0, 0.95, 0], null, 1], ['box', '#f4c34a', [1.02, 0.06, 0.72], [0, 0.3, 0]]]
}
// Груз по сеттингу (смотрит в -z): повозка, батискаф, тягач; в городе и на природе грузовик (L.vehicle).
function cargoParts(T, P) {
  if (T.setting === 'underwater') return [['ball', '#f4c34a', [0.9, 0.8, 1.25], [0, 1, 0]], ['ball', '#7fd8ff', [0.36, 0.36, 0.12], [0, 1.15, -1.18], null, 0.8], ['cone', '#c98a2a', [0.3, 0.45, 0.3], [0, 1, 1.35], [Math.PI / 2, 0, 0]], ['box', '#4a4f5c', [0.7, 0.12, 0.9], [0, 0.18, 0]]]
  if (T.era === 'old') {
    const out = [['box', P.wood, [0.75, 0.32, 1.15], [0, 0.78, 0]], ['half', '#efe6cc', [0.74, 0.68, 1.05], [0, 1.1, 0], [Math.PI / 2, 0, 0]]]
    for (const x of [-0.82, 0.82]) for (const z of [-0.75, 0.75]) out.push(['cyl', '#3a2a20', [0.42, 0.07, 0.42], [x, 0.42, z], [0, 0, Math.PI / 2]])
    return out
  }
  if (T.era === 'future') return [['box', '#59607a', [0.85, 0.42, 1.3], [0, 0.85, 0]], ['box', P.accent, [0.87, 0.06, 1.32], [0, 0.7, 0], null, 1], ['box', '#2f3340', [0.6, 0.3, 0.5], [0, 1.4, -0.6]], ['cyl', P.accent, [0.35, 0.05, 0.35], [0, 0.3, 0.7], null, 1], ['cyl', P.accent, [0.35, 0.05, 0.35], [0, 0.3, -0.7], null, 1]]
  return null
}
// Ключ (старина) или ключ-карта, рычаг: L.model.
const keyParts = (T, P) => (T.era === 'old' || T.era === 'deep'
  ? [['torus', P.gold, [0.22, 0.22, 0.3], [0, 0, -0.32], null, 0.6], ['box', P.gold, [0.05, 0.05, 0.42], [0, 0, 0.12]], ['box', P.gold, [0.05, 0.14, 0.05], [0, -0.12, 0.42]], ['box', P.gold, [0.05, 0.1, 0.05], [0, -0.1, 0.26]]]
  : [['box', P.accent, [0.34, 0.03, 0.22], [0, 0, 0], null, 0.9], ['box', '#ffffff', [0.3, 0.035, 0.05], [0, 0, -0.08], null, 0.6]])

export function makeGoalView(L, T, sim, yawOf) {
  const THREE = L.THREE, P = L.palette, scene = L.scene, G = T.objective, LAY = sim.layout, type = G.type
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; scene.add(m); return m }
  const beamOf = (color, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.position.y = 4.5; scene.add(m); return m }
  let obj = null, ally = false, ring = null, key = null, lever = null, stick = null, pad = null, beam = null, kbeam = null, hitT = 0
  const dashes = []
  if (type === 'defend') {
    obj = G.model ? L.model(G.model) : L.model(defendParts(T, P))
    obj.scale.setScalar(G.model ? 1.4 : 1)
    ring = flat(new THREE.RingGeometry(1.45, 1.7, 48), '#2fd06a', 0.85)
  } else if (type === 'escort') {
    const parts = cargoParts(T, P)
    if (G.look) { obj = L.character({ ...G.look }); obj.scale.setScalar(1.2); ally = true }
    else if (G.model) obj = L.model(G.model)
    else if (parts) obj = L.model(parts)
    else { obj = L.vehicle({ kind: 'truck', color: P.accent }); obj.scale.setScalar(0.62) }
    // Дорожка пути: штрихи каждые 1,6 м, пройденные гаснут.
    const geo = new THREE.PlaneGeometry(0.22, 0.7), path = LAY.path
    let d0 = 0
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0])
      for (let s = 0.8; s < l; s += 1.6) { const m = flat(geo, P.accent, 0.5); m.position.set(a[0] + (b[0] - a[0]) * s / l, 0.04, a[1] + (b[1] - a[1]) * s / l); m.rotation.z = -ang + Math.PI / 2; m.userData.d = d0 + s; dashes.push(m) }
      d0 += l
    }
    const end = path[path.length - 1]
    pad = flat(new THREE.RingGeometry(1.3, 1.7, 40), P.accent, 0.8); pad.position.set(end[0], 0.05, end[1])
    beam = beamOf(P.accent, 0.9); beam.position.x = end[0]; beam.position.z = end[1]
  } else if (type === 'exit') {
    if (G.item === 'lever') {
      lever = L.model([['box', '#4a4f5c', [0.45, 0.3, 0.35], [0, 0.3, 0]], ['box', P.danger, [0.47, 0.05, 0.37], [0, 0.45, 0], null, 0.6]], { at: [LAY.key[0], 0, LAY.key[1]] })
      stick = L.model([['cyl', '#c3cbd8', [0.06, 0.6, 0.06], [0, 0.6, 0]], ['ball', P.danger, [0.15, 0.15, 0.15], [0, 1.2, 0], null, 0.9]], { at: [LAY.key[0], 0.55, LAY.key[1]] })
    } else { key = L.model(keyParts(T, P)); key.scale.setScalar(1.6); L.glow(key, P.gold, 2.4) }
    kbeam = beamOf(P.gold, 0.55)
    pad = flat(new THREE.CircleGeometry(1.7, 40), P.accent, 0.35); pad.position.set(LAY.exit[0], 0.05, LAY.exit[1])
    beam = beamOf(P.danger, 1); beam.position.x = LAY.exit[0]; beam.position.z = LAY.exit[1]
  }
  // Стрелка к цели у ног героя, когда цель далеко.
  const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(-0.3, -0.2, 0), new THREE.Vector3(0.3, -0.2, 0)])
  const arrow = flat(tri, P.gold, 0.9)
  arrow.visible = false

  function sync(dt, time) {
    const S = sim.S, O = S.obj, H = S.hero
    if (obj && O) {
      obj.visible = O.hp > 0
      obj.position.set(O.x, 0, O.z)
      if (type === 'escort') {
        obj.rotation.y = yawOf(O.face || 0)
        if (ally && obj.play) obj.play(O.moving ? 'run' : 'idle')
        for (const m of dashes) m.visible = m.userData.d > O.prog
      }
      if (ring) { const k = O.hp / O.max; ring.position.set(O.x, 0.05, O.z); ring.material.color.set(k > 0.5 ? '#2fd06a' : k > 0.25 ? '#ffb02e' : P.danger); ring.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(time * (k < 0.3 ? 8 : 2))) }
      if (hitT > 0) hitT -= dt
    }
    if (key) {
      const up = S.keyAt && sim.goal.snap().keeper
      key.visible = !S.key
      key.position.set(S.keyAt[0], up ? 4.2 : 1 + Math.sin(time * 3) * 0.15, S.keyAt[1]); key.rotation.y = time * 2
    }
    if (stick) stick.rotation.z = S.key ? -0.7 : S.pull > 0 ? 0.7 - 1.4 * (1 - S.pull / 6) : 0.7
    if (kbeam) { kbeam.visible = !S.key; kbeam.position.x = S.keyAt[0]; kbeam.position.z = S.keyAt[1] }
    if (beam) { beam.material.color.set(type === 'exit' && !S.key ? P.danger : P.accent); beam.material.opacity = 0.16 + 0.08 * Math.sin(time * 3) }
    // Стрелка: к ключу, выходу, грузу или объекту, если до них больше 8 м.
    const a = type === 'waves' || type === 'survive' || type === 'bossrush' || S.won || S.lost ? null : sim.goal.anchor()
    const dx = a ? a[0] - H.x : 0, dz = a ? a[1] - H.z : 0, d = Math.hypot(dx, dz)
    arrow.visible = !!a && d > 8
    if (arrow.visible) { arrow.position.set(H.x + dx / d * 1.35, 0.07, H.z + dz / d * 1.35); arrow.rotation.z = -Math.atan2(dz, dx) - Math.PI / 2; arrow.material.opacity = 0.6 + 0.35 * Math.abs(Math.sin(time * 4)) }
  }
  return {
    sync,
    // Удар по объекту: вспышка не чаще раза в 0,15 с.
    hit() { if (obj && hitT <= 0) { hitT = 0.15; L.fx.flash(obj, P.danger, 0.12) } },
    get obj() { return obj },
  }
}
