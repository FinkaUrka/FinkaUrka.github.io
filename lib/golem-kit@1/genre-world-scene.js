/*
 * genre-world-scene.js: неподвижная часть мира движка «3D-мир из-за спины» на look3d (genre-world-view.js).
 *
 *   const sc = makeWorldScene(L, T, W, lib, { touch })
 *   sc.update(dt, camera)     // погода у камеры, рябь воды, фонари ночью
 *   sc.solidAt                // для камеры: стены и дома (пружина у стен)
 *
 * Земля L.ground и покрытия поверх (дорожки, асфальт, площадка, поле, песок) с текстурами библиотеки сеттинга;
 * озёра — свой диск воды с бликом; модели мира (golem-world@1, golem-city@1) склейкой по участкам 16 м: участок —
 * один вызов отрисовки, вне кадра не рисуется; стена дома (метка 1) в цвет tint; свои детали вида (колодец, вышка,
 * ворота, кольца, качели) склеены из простых тел. Модели не пришли: запасные фигуры по размерам из SIZE.
 * Ночью головы фонарей светятся (точки с мягким краем) и у ближних к герою фонарей свой свет (2-4 источника).
 * Погода: дождь (косые штрихи у камеры), снег (хлопья), туман (дымка ближе), пасмурно (солнце тусклее).
 */
import * as THREE from 'three'
import { mergeInto, lumOf } from './look3d-city-lib.js'
import { styleMaterial } from './look3d-parts.js'
import { SIZE } from './genre-world-gen.js'
import { carsOn, parkCars, KENNEY_CAR } from './look3d-cars.js'
import { multiBatchOf } from './look3d-multibatch.js'

const CHUNK = 16
const SURF = {
  path: { tex: ['stone', 'tiles'], color: '#b9b0a0', y: 0.02 }, plaza: { tex: ['tiles', 'stone'], color: '#c8c0b2', y: 0.025 },
  dirt: { tex: ['dirt', 'sand'], color: '#8a7458', y: 0.015 }, asphalt: { tex: ['asphalt'], color: '#4b4f58', y: 0.02 }, sand: { tex: ['sand', 'dirt'], color: '#d8c49a', y: 0.022 },
  court: { tex: [], color: '#b5553a', y: 0.03 }, field: { tex: ['dirt'], color: '#6d5434', y: 0.018 }, wood: { tex: ['planks'], color: '#8a6a4a', y: 0.05 },
}

// Простые тела своих деталей: [вид, цвет, размер [x, y, z], место [x, y, z], поворот y].
function procParts(name) {
  const W = '#8a6a4a', D = '#5a4330', S = '#9a968c', M = '#6a6e74', R = '#b0473a'
  switch (name) {
    case 'p:well': return [['cyl', S, [1.1, 0.8, 1.1], [0, 0.4, 0]], ['cyl', '#2a3440', [0.85, 0.05, 0.85], [0, 0.79, 0]], ['box', W, [0.12, 1.9, 0.12], [-0.9, 1.0, 0]], ['box', W, [0.12, 1.9, 0.12], [0.9, 1.0, 0]], ['box', D, [2.1, 0.1, 0.1], [0, 1.85, 0]], ['roof', R, [2.4, 0.7, 1.6], [0, 2.25, 0]], ['cyl', '#6a5a4a', [0.18, 0.3, 0.18], [0.2, 1.3, 0]]]
    case 'p:tower': return [...[-1, 1].flatMap((a) => [-1, 1].map((b) => ['box', W, [0.2, 6, 0.2], [a * 1.2, 3, b * 1.2]])), ['box', D, [3, 0.2, 3], [0, 5.4, 0]], ['box', W, [3, 0.9, 0.1], [0, 5.95, 1.45]], ['box', W, [3, 0.9, 0.1], [0, 5.95, -1.45]], ['box', W, [0.1, 0.9, 3], [1.45, 5.95, 0]], ['box', W, [0.1, 0.9, 3], [-1.45, 5.95, 0]], ['roof', '#5a5f4a', [3.4, 1, 3.4], [0, 7.2, 0]], ['box', '#ffe9a0', [0.3, 0.25, 0.3], [1.3, 6.5, 1.3]]]
    case 'p:goal': return [['box', '#f2f2f2', [0.1, 2.1, 0.1], [-1.55, 1.05, 0]], ['box', '#f2f2f2', [0.1, 2.1, 0.1], [1.55, 1.05, 0]], ['box', '#f2f2f2', [3.2, 0.1, 0.1], [0, 2.1, 0]], ['box', '#d8d8d8', [3.1, 2, 0.04], [0, 1.05, -0.55]]]
    case 'p:hoop': return [['cyl', M, [0.08, 3.1, 0.08], [0, 1.55, -0.3]], ['box', '#f4f4f4', [1.1, 0.75, 0.06], [0, 3.1, 0]], ['box', '#c83a2a', [0.45, 0.04, 0.45], [0, 2.8, 0.3]]]
    case 'p:door': return [['box', '#5a4a3a', [2.4, 2.2, 0.25], [0, 1.1, 0]], ['box', '#3a2e24', [0.12, 0.12, 0.1], [0.8, 1.1, 0.18]]]
    case 'p:lever': return [['box', M, [0.5, 0.3, 0.3], [0, 0.15, 0]], ['cyl', '#c8352a', [0.05, 0.9, 0.05], [0, 0.6, 0]]]
    case 'p:slide': return [['box', '#e0b030', [0.1, 2.2, 0.1], [-0.6, 1.1, 1.6]], ['box', '#e0b030', [0.1, 2.2, 0.1], [0.6, 1.1, 1.6]], ['box', '#3a8ad0', [1.3, 0.1, 1.3], [0, 2.2, 1.4]], ['ramp', '#d84a3a', [1, 0.1, 3.2], [0, 1.15, -0.4]]]
    case 'p:swing': return [['box', M, [0.1, 2.4, 0.1], [-1.5, 1.2, -0.6]], ['box', M, [0.1, 2.4, 0.1], [-1.5, 1.2, 0.6]], ['box', M, [0.1, 2.4, 0.1], [1.5, 1.2, -0.6]], ['box', M, [0.1, 2.4, 0.1], [1.5, 1.2, 0.6]], ['box', M, [3.1, 0.1, 0.1], [0, 2.35, 0]], ['box', '#c83a2a', [0.5, 0.05, 0.25], [-0.6, 0.55, 0]], ['box', '#3a8ad0', [0.5, 0.05, 0.25], [0.6, 0.55, 0]]]
    case 'p:bike': return [['box', M, [3.4, 0.06, 0.06], [0, 0.85, 0]], ...[-1.4, -0.7, 0, 0.7, 1.4].map((x) => ['box', M, [0.05, 0.8, 0.5], [x, 0.4, 0]])]
    case 'p:flag': return [['cyl', '#c8ccd2', [0.06, 6, 0.06], [0, 3, 0]], ['box', '#c83a3a', [1.4, 0.9, 0.03], [0.72, 5.4, 0]]]
    case 'p:booth': return [['box', '#d8d2c4', [2, 2.3, 2], [0, 1.15, 0]], ['box', '#6a8ab0', [1.6, 0.8, 0.05], [0, 1.5, 1.01]], ['box', '#4a5a4a', [2.3, 0.15, 2.3], [0, 2.35, 0]]]
    case 'key': return [['ring', '#f2c230', [0.12, 0.12, 0.03], [0, 0.42, 0]], ['box', '#f2c230', [0.05, 0.3, 0.04], [0, 0.22, 0]], ['box', '#f2c230', [0.12, 0.04, 0.04], [0.06, 0.1, 0]]]
    default: return null
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3()
function primGeo(kind, size) {
  let g
  if (kind === 'cyl') g = new THREE.CylinderGeometry(size[0], size[0], size[1], 10)
  else if (kind === 'roof') { g = new THREE.CylinderGeometry(0.0, 0.72, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(size[0], size[1], size[2]) }
  else if (kind === 'ring') g = new THREE.TorusGeometry(size[0], size[2], 6, 12)
  else if (kind === 'ramp') { g = new THREE.BoxGeometry(size[0], size[1], size[2]); g.rotateX(0.62) }
  else g = new THREE.BoxGeometry(size[0], size[1], size[2])
  return g.index ? g.toNonIndexed() : g
}
/** Своя деталь -> BufferGeometry с цветами вершин и меткой _slot (для склейки mergeInto). */
export function procGeometry(name) {
  const parts = procParts(name)
  if (!parts) return null
  const list = []
  for (const [kind, color, size, at, ry] of parts) {
    const g = primGeo(kind, kind === 'roof' ? [1, 1, 1] : size)
    if (kind === 'roof') g.scale(size[0], size[1], size[2])
    const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_slot', new THREE.BufferAttribute(new Uint8Array(n), 1))
    list.push({ geo: g, m: new THREE.Matrix4().compose(_v.set(at[0], at[1], at[2]), _q.setFromEuler(_e.set(0, ry || 0, 0)), _s.set(1, 1, 1)) })
  }
  return withSlot(mergeInto(list))
}
// Склейка без метки _slot (mergeInto её не пишет): нули, чтобы склеивать дальше.
const withSlot = (g) => { g.setAttribute('_slot', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count), 1)); return g }
// Запасная фигура модели без библиотеки: коробка по размеру (дерево — ствол и крона).
const fallbackCache = new Map()
function fallbackGeo(name) {
  if (fallbackCache.has(name)) return fallbackCache.get(name)
  const s = SIZE[name] || [1, 1, 1], tree = /tree|pine/.test(name)
  const parts = tree ? [['cyl', '#6a4e38', [0.18, s[1] * 0.4, 0.18], [0, s[1] * 0.2, 0]], ['cyl', '#3f7a32', [s[0] * 0.4, s[1] * 0.65, s[0] * 0.4], [0, s[1] * 0.65, 0]]]
    : [['box', /grave|stone|crypt|wall|obelisk/.test(name) ? '#9a968c' : /house|cottage|hangar/.test(name) ? '#d8c7a3' : '#8a7a62', s, [0, s[1] / 2, 0]]]
  const list = parts.map(([k, c, z, at]) => { const g = primGeo(k, z), n = g.attributes.position.count, col = new Float32Array(n * 3), cc = new THREE.Color(c); for (let i = 0; i < n; i++) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_slot', new THREE.BufferAttribute(new Uint8Array(n), 1)); return { geo: g, m: new THREE.Matrix4().setPosition(at[0], at[1], at[2]) } })
  const g = withSlot(mergeInto(list))
  fallbackCache.set(name, g)
  return g
}

export function makeWorldScene(L, T, W, lib, o = {}) {
  const scene = L.scene, look = L.look, touch = !!o.touch, night = T.world.time === 'night', dusk = T.world.time === 'dusk'
  const H = W.half, texlib = L.texlib
  const geoOf = (name) => (name.startsWith('p:') ? procGeometry(name) : (lib && lib.geo(name)) || fallbackGeo(name))
  const procCache = new Map(), geoCached = (n) => { if (!n.startsWith('p:')) return geoOf(n); if (!procCache.has(n)) procCache.set(n, procGeometry(n)); return procCache.get(n) }
  // ---------- земля ----------
  if (L.ground && L.ground.material) {
    // Ночью земля набора светится своей текстурой (emissiveMap): у мира свет от фонарей и луны, свечение почти гасим.
    if (L.ground.material.emissiveMap) L.ground.material.emissiveIntensity = night ? 0.04 : L.ground.material.emissiveIntensity
    const gc = { grass: T.kind.ground, dirt: '#a08a62' }[W.base] || T.kind.ground
    const c = new THREE.Color(night ? '#3a4a3a' : gc)
    if (W.base === 'dirt') { L.ground.material.color.copy(new THREE.Color(night ? '#4a4434' : '#a89a6e')) }
    else if (T.world.weather === 'snow') L.ground.material.color.set('#e8eef2')
    else L.ground.material.color.lerp(c, 0.55)
  }
  // Покрытия: по виду одна склейка.
  const sheets = new Map()
  const sheetOf = (s) => { if (!sheets.has(s)) sheets.set(s, { pos: [], uv: [], idx: [] }); return sheets.get(s) }
  const quad = (sh, a, b, c, d, y) => { const n = sh.pos.length / 3; for (const p of [a, b, c, d]) { sh.pos.push(p[0], y, p[1]); sh.uv.push(p[0] / 4, p[1] / 4) } sh.idx.push(n, n + 1, n + 2, n, n + 2, n + 3) }
  for (const p of W.patches) {
    const sf = SURF[p.s]
    if (!sf) continue
    const sh = sheetOf(p.s), y = sf.y
    if (p.pts) {
      for (let i = 1; i < p.pts.length; i++) {
        const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * p.w / 2, nz = dx / l * p.w / 2
        quad(sh, [ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz], y)
        // Кружок на стыке: дорожка без зазубрин.
        const n0 = sh.pos.length / 3; sh.pos.push(bx, y, bz); sh.uv.push(bx / 4, bz / 4)
        for (let k = 0; k <= 10; k++) { const a = k / 10 * 6.283; sh.pos.push(bx + Math.cos(a) * p.w / 2, y, bz + Math.sin(a) * p.w / 2); sh.uv.push((bx + Math.cos(a) * p.w / 2) / 4, (bz + Math.sin(a) * p.w / 2) / 4); if (k) sh.idx.push(n0, n0 + k + 1, n0 + k) }
      }
    } else if (p.r != null) {
      const n0 = sh.pos.length / 3, seg = 28
      sh.pos.push(p.x, y, p.z); sh.uv.push(p.x / 4, p.z / 4)
      for (let k = 0; k <= seg; k++) { const a = k / seg * 6.283, x = p.x + Math.cos(a) * p.r, z = p.z + Math.sin(a) * p.r; sh.pos.push(x, y, z); sh.uv.push(x / 4, z / 4); if (k) sh.idx.push(n0, n0 + k + 1, n0 + k) }
    } else quad(sh, [p.x0, p.z0], [p.x0, p.z1], [p.x1, p.z1], [p.x1, p.z0], y)
  }
  for (const [s, sh] of sheets) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(sh.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(sh.uv, 2)); g.setIndex(sh.idx); g.computeVertexNormals()
    const sf = SURF[s], color = night ? new THREE.Color(sf.color).multiplyScalar(0.42).getStyle() : sf.color
    const m = L.mat(color)
    m.polygonOffset = true; m.polygonOffsetFactor = -1 - sf.y * 40; m.polygonOffsetUnits = -2
    const surf = texlib && sf.tex.map((k) => texlib.forRoad(k)).find(Boolean)
    if (surf) texlib.paint(m, surf, color, 4)
    const mesh = new THREE.Mesh(g, m)
    mesh.receiveShadow = true; mesh.matrixAutoUpdate = false
    scene.add(mesh)
  }
  // Разметка: линии площадки, осевая улицы, тёмная яма свежей могилы.
  const marks = []
  for (const p of W.patches) {
    if (p.s === 'lines') {
      const w = p.x1 - p.x0, d = p.z1 - p.z0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, t = 0.09
      marks.push([cx, p.z0 + 0.3, w - 0.6, t], [cx, p.z1 - 0.3, w - 0.6, t], [p.x0 + 0.3, cz, t, d - 0.6], [p.x1 - 0.3, cz, t, d - 0.6], [cx, cz, w - 0.6, t])
    } else if (p.s === 'roadlines') for (let x = p.x0 + 1; x < p.x1; x += 4) marks.push([x, (p.z0 + p.z1) / 2, 2, 0.14])
  }
  if (marks.length) {
    const list = marks.map(([x, z, w, d]) => ({ geo: (() => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).toNonIndexed(), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(night ? 0.5 : 0.92), 3)); g.setAttribute('_slot', new THREE.BufferAttribute(new Uint8Array(n), 1)); return g })(), m: new THREE.Matrix4().setPosition(x, 0.045, z) }))
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    scene.add(new THREE.Mesh(mergeInto(list), mm))
  }
  for (const p of W.patches) if (p.s === 'pit') { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#231a12', polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); m.scale.z = 1.7; m.position.set(p.x, 0.05, p.z); scene.add(m) }
  // ---------- вода ----------
  const waters = []
  for (const w of W.water) {
    const shore = new THREE.Mesh(new THREE.RingGeometry(w.r * 0.97, w.r + 0.9, 40).rotateX(-Math.PI / 2), L.mat(night ? '#3a3428' : '#8a7a58'))
    shore.position.set(w.x, 0.028, w.z); shore.receiveShadow = true; scene.add(shore)
    const g = new THREE.CircleGeometry(w.r, 40).rotateX(-Math.PI / 2), n = g.attributes.position.count, col = new Float32Array(n * 3)
    const deep = new THREE.Color(night ? '#0e2234' : '#2a5f7a'), edge = new THREE.Color(night ? '#1c3a4a' : '#5aa0a8')
    for (let i = 0; i < n; i++) { const x = g.attributes.position.getX(i), z = g.attributes.position.getZ(i), k = Math.min(1, Math.hypot(x, z) / w.r); const c = deep.clone().lerp(edge, k * k); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: new THREE.Color(night ? '#556080' : '#ffffff'), transparent: true, opacity: 0.94 })
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(w.x, 0.06, w.z); mesh.receiveShadow = true
    scene.add(mesh); waters.push(mesh)
  }
  // ---------- модели склейкой по участкам ----------
  const mat = styleMaterial(look)
  const chunks = new Map(), rimChunks = new Map()
  const DIM = night ? 0.62 : dusk ? 0.86 : 1
  let di = 0
  // Машины улиц (c:sedan…): модели Mr.doob потоком на тип (look3d-cars.js); не пришли или ?gcars=0 — прежние Kenney.
  const parked = [], carsOk = carsOn(look)
  for (const d of W.decor) {
    di++
    // Телефон: мелочи у земли и дальнее кольцо окраины через раз (треугольники).
    if (touch && di % 2 && (/^(flower_|grass$|mushroom|candles|rocks_grave|lily|reeds|crop_)/.test(d.m) || Math.abs(d.x) > H + 6 || Math.abs(d.z) > H + 6)) continue
    const ck = carsOk && d.m.startsWith('c:') && KENNEY_CAR[d.m.slice(2)]
    if (ck) { parked.push({ kind: ck, x: d.x, y: d.y || 0, z: d.z, a: d.a || 0, color: d.tint || null, d }); continue }
    const geo = geoCached(d.m)
    if (!geo) continue
    const out = Math.abs(d.x) > H + 1 || Math.abs(d.z) > H + 1
    const key = Math.floor(d.x / CHUNK) + ',' + Math.floor(d.z / CHUNK)
    const map = out ? rimChunks : chunks
    if (!map.has(key)) map.set(key, [])
    const m = new THREE.Matrix4().compose(_v.set(d.x, d.y || 0, d.z), _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.a || 0), _s.set(d.s || 1, d.s || 1, d.s || 1))
    const info = lib && lib.info(d.m), tint = d.tint ? new THREE.Color(d.tint) : null, ml = info ? info.lum || lumOf(info.main) : 0.8
    map.get(key).push({
      geo, m,
      color(i, slot, rgb) {
        if (tint && slot === 1) { const l = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / ml; rgb[0] = tint.r * l; rgb[1] = tint.g * l; rgb[2] = tint.b * l }
        if (night && slot === 3) { rgb[0] = 0.9; rgb[1] = 0.65; rgb[2] = 0.3; return }
        rgb[0] *= DIM; rgb[1] *= DIM; rgb[2] *= DIM
      },
      glow: night ? (slot) => (slot === 3 ? 1 : 0) : null,
    })
  }
  let tris = 0
  // Участки одной пачкой (look3d-multibatch.js): все склейки — один вызов отрисовки, вдали упрощённые; ?gmb=0 — по вызову.
  const MB = multiBatchOf(L)
  for (const [map, cast] of [[chunks, !touch], [rimChunks, false]]) for (const list of map.values()) {
    const g = mergeInto(list), mesh = new THREE.Mesh(g, mat)
    mesh.castShadow = cast; mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false; mesh.updateMatrix()
    scene.add(mesh); tris += g.index.count / 3
    if (MB) MB.add(mesh)
  }
  if (parked.length) parkCars(L, parked, { cheap: L.quality !== 'high', maxKinds: L.quality === 'high' ? 0 : 3, night, shadows: !touch && L.quality === 'high', turn: Math.PI, fallback: (items) => {
    const list = []
    for (const { d } of items) {
      const geo = geoCached(d.m), info = lib && lib.info(d.m), tint = d.tint ? new THREE.Color(d.tint) : null, ml = info ? info.lum || lumOf(info.main) : 0.8
      if (geo) list.push({ geo, m: new THREE.Matrix4().compose(_v.set(d.x, d.y || 0, d.z), _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.a || 0), _s.set(1, 1, 1)), color(i, slot, rgb) { if (tint && slot === 1) { const l = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / ml; rgb[0] = tint.r * l; rgb[1] = tint.g * l; rgb[2] = tint.b * l } rgb[0] *= DIM; rgb[1] *= DIM; rgb[2] *= DIM } })
    }
    if (list.length) { const m = new THREE.Mesh(mergeInto(list), mat); m.castShadow = !touch; m.receiveShadow = true; scene.add(m) }
  } })
  // ---------- фонари ночью ----------
  const lampLights = []
  // Для воздуха набора (look3d-atmos.js autoAtmos): время суток, фонари с ореолом, ровный пол мокнет ночью и в дождь.
  L.time = T.world.time
  if (night || dusk) for (const l of W.lamps) L.lamp && L.lamp([l.x, l.h * 0.92, l.z])
  if (night || T.world.weather === 'rain') L.wetFloor = { y: 0.035, rain: T.world.weather === 'rain' }
  if (night || dusk) {
    const pos = new Float32Array(W.lamps.length * 3)
    W.lamps.forEach((l, i) => { pos[i * 3] = l.x; pos[i * 3 + 1] = l.h * 0.92; pos[i * 3 + 2] = l.z })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const cv = document.createElement('canvas'); cv.width = cv.height = 64
    const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.25, 'rgba(255,210,140,.55)'); gr.addColorStop(1, 'rgba(255,180,100,0)')
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64)
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: night ? 2.6 : 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#ffd9a0' }))
    scene.add(pts)
    for (let i = 0; i < (touch ? 2 : 4) && W.lamps.length; i++) { const p = new THREE.PointLight('#ffcf8a', night ? 14 : 6, 14, 1.6); p.position.set(0, -50, 0); scene.add(p); lampLights.push(p) }
  }
  // ---------- погода ----------
  const wx = T.world.weather
  let rain = null, snow = null
  if (wx === 'rain' || wx === 'snow') {
    const n = touch ? 500 : 1100, R = 22, pos = new Float32Array(n * (wx === 'rain' ? 6 : 3))
    for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 2 * R, y = Math.random() * 14, z = (Math.random() - 0.5) * 2 * R; if (wx === 'rain') pos.set([x, y, z, x + 0.06, y + 0.55, z + 0.03], i * 6); else pos.set([x, y, z], i * 3) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    if (wx === 'rain') { rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: night ? '#7a8aa0' : '#c8d4e0', transparent: true, opacity: 0.45, depthWrite: false })); rain.frustumCulled = false; scene.add(rain) }
    else { snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.9, depthWrite: false })); snow.frustumCulled = false; scene.add(snow) }
  }
  let t = 0, lightT = 0
  function update(dt, cam, hero) {
    t += dt
    for (const w of waters) w.material.specular.setScalar(night ? 0.3 : 0.75 + Math.sin(t * 1.3) * 0.15)
    const P = rain || snow
    if (P) {
      const a = P.geometry.attributes.position.array, st = rain ? 6 : 3, fall = (rain ? 16 : 1.2) * dt
      for (let i = 0; i < a.length; i += st) {
        a[i + 1] -= fall; if (rain) a[i + 4] -= fall
        if (snow) { a[i] += Math.sin(t + i) * dt * 0.3 }
        if (a[i + 1] < 0) { const x = cam.position.x + (Math.random() - 0.5) * 44, z = cam.position.z + (Math.random() - 0.5) * 44, y = 12 + Math.random() * 3; a[i] = x; a[i + 1] = y; a[i + 2] = z; if (rain) { a[i + 3] = x + 0.06; a[i + 4] = y + 0.55; a[i + 5] = z + 0.03 } }
      }
      P.geometry.attributes.position.needsUpdate = true
    }
    // Свет ближних фонарей раз в полсекунды.
    if (lampLights.length && (lightT -= dt) <= 0 && hero) {
      lightT = 0.5
      const near = W.lamps.map((l) => ({ l, d: (l.x - hero.x) ** 2 + (l.z - hero.z) ** 2 })).sort((a, b) => a.d - b.d)
      lampLights.forEach((p, i) => { const q = near[i]; if (q) p.position.set(q.l.x, q.l.h * 0.85, q.l.z) })
    }
  }
  return { update, tris, chunks: chunks.size + rimChunks.size, geoOf: geoCached, procGeometry }
}
