/*
 * genre-topdown-city-view.js: вид города движка genre-topdown.js (arena: 'city') на look3d.
 *
 * Земля тремя сетками: асфальт одной плоскостью, плиты кварталов и тротуаров, разметка (осевая, стоп-линии,
 * переходы, места парковки) одной склейкой. Дома каждого квартала одной склеенной сеткой (L.parts.mesh: стены с
 * текстурой набора, окна, вывески мест, неон ночью): вне кадра квартал не рисуется. Фонари и деревья (пальмы у
 * стиля vice) экземплярами. Машины L.vehicle и прохожие L.character только те, что в кадре, из пула (остальных
 * считает бой без вида). Метки: входы мест с вывеской, точка задания со столбом света, предметы сбора, круг
 * ограбления. Море и пляж с севера (city.sea). Камера за рулём отъезжает.
 * Бизнесы: вывеска с ценой цвета своего вида, у купленного золотая со знаком владельца; круг сделки у входа.
 * Светофоры (узлы плана с light): столбы с перекладинами одной склейкой, огни и полосы у стоп-линий экземплярами
 * (два вызова отрисовки на весь город), цвет меняется только при смене сигнала.
 * Камера behind (o.eye: genre-topdown-city-eyecam.js): дома и мелочи улицы с уровня глаз строит
 * genre-topdown-city-street.js, прохожие: люди библиотеки (модель Human, цвет одежды по виду, рост своей особи) и
 * фигуры набора, машины разных видов (спортивная, такси, фургон), в кадре те, что ближе reach и не за камерой.
 *   const cv = makeCityView(L, T, sim, { yawOf, anchor, touch, offset, look, reach, top, eye })   // камера темы: three4, top или behind
 *   cv.sync(dt, time, hero, halo)   // каждый кадр после своего героя; cv.reset() на новый забег
 */
import * as THREE from 'three'
import { P, tag, mix, shade } from './look3d-base.js'
import { ROAD, LANE, WALK, BX, BZ, EDGE, lightOf } from './genre-topdown-city-plan.js'
import { CAR_TONES } from './genre-topdown-city.js'
import { PED_LOOKS } from './genre-topdown-city-life.js'
import { BIZ_COLOR, OWNER } from './genre-topdown-city-theme.js'
import { makeStreet } from './genre-topdown-city-street.js'
import { EYE as EYE_K } from './genre-topdown-city-eye.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { beastMode } from './genre-bestiary.js'
import { loadCityLib } from './look3d-city-lib.js'
import { cityModels, bakedKindOf } from './genre-topdown-city-models.js'
import { loadCityCars, loadCarTypes, carsOn, carRide, carTemplate } from './look3d-cars.js'
import { humanCrowd } from './look3d-city-crowd.js'
import { makeCityFx } from './genre-topdown-city-fx.js'
import { realDress } from './look3d-real-stage.js'
import { multiBatchOf, batchTree } from './look3d-multibatch.js'
import { batchRide } from './look3d-multibatch-cars.js'

const STYLE = {
  modern: { walls: ['#d9d2c5', '#c9b8a3', '#b8c4cf', '#d8c3a5', '#a9b3bd'], cars: ['#c8352a', '#e8e4da', '#2f5fb0', '#2b2f38', '#9aa2b0', '#3a8a55', '#f2c230', '#e0772f'], roofs: ['#5d6470', '#6f6a66', '#4f5863', '#7a6f66'], tree: 'tree', neon: 0 },
  vice: { walls: ['#ff9eb5', '#7fe0d2', '#ffe08a', '#c9a0ff', '#fff1e0'], cars: ['#ff5fa2', '#2fd6c4', '#fff4e6', '#ffd23a', '#7a5cff', '#ff7a3d', '#e8e4da', '#22c7ff'], roofs: ['#f2e8d8', '#e58a6a', '#bfe8e0', '#f6d9e2'], tree: 'palm', neon: 1 },
  future: { walls: ['#3a4666', '#2f3a55', '#4a3f6e', '#33506b', '#2a3148'], cars: ['#22e8ff', '#ff2e93', '#b9a8ff', '#3a4060', '#ffe45c', '#19c39a', '#e8ecff', '#ff7a3d'], roofs: ['#232a40', '#2c2440', '#1f3040'], tree: 'tree', neon: 1 },
}
const PLACE_COLOR = { shop: '#f2c230', bank: '#3ad06a', hospital: '#ff5a5a', garage: '#3a9dff', home: '#c58bff', ...BIZ_COLOR }
const SIGNAL = [['#2fe36a', '#0c3318'], ['#ffc400', '#3a2f08'], ['#ff3b30', '#3a0f0d']]
const PLACE_ICON = { shop: '$', bank: '$$', hospital: '+', garage: '⚙', home: '⌂' }
const PEDS = [
  { color: '#d8574a', pants: '#2f3340', hairStyle: 'short', hair: '#3a2a1f' }, { color: '#4a8fd8', pants: '#3a3f4f', hairStyle: 'long', hair: '#e8c46a', build: 'slim' },
  { color: '#e8e4da', pants: '#5a4a3a', helmet: 'hat' }, { color: '#3a8a55', pants: '#2a2a33', hairStyle: 'bun', hair: '#2a1a10', build: 'slim' },
  { color: '#f2c230', pants: '#27477f', helmet: 'cap', build: 'heavy' }, { color: '#9a6fd8', pants: '#2f3340', hairStyle: 'ponytail', hair: '#7a3a1f' },
]
// Прохожие улицы с уровня глаз: виды от PED_LOOKS и дальше. Чётные: люди библиотеки (одежда, штаны, кожа),
// нечётные: фигуры набора своего вида.
// Одежда прохожих-людей [верх, низ, кожа]: городская, приглушённая (джинсы, белое, чёрное, хаки), без кукольной яркости.
const HUMANS = [['#e8e4da', '#3a4a6a', '#f1c39b'], ['#2a2d33', '#4a4f58', '#8a5a3a'], ['#b0473a', '#2f3340', '#d9a37a'], ['#6b7b4a', '#c9b8a3', '#f1c39b'], ['#3f5f8f', '#2a2a33', '#5a3a2a'], ['#d8c3a5', '#5a4a3a', '#e8b890'], ['#8a3a5a', '#30343c', '#f1c39b'], ['#7fa8c8', '#e8e4da', '#c58f6a']]
const EYE_PEDS = [
  { color: '#ffffff', pants: '#2f5fb0', hairStyle: 'long', hair: '#2a1a10', build: 'slim' }, { color: '#ff7a3d', pants: '#f4efe6', helmet: 'cap', hair: '#3a2a1f' },
  { color: '#2fd6c4', pants: '#2f3340', hairStyle: 'ponytail', hair: '#e8c46a', build: 'slim' }, { color: '#c8352a', pants: '#3a3f4f', hairStyle: 'bald', beard: true, build: 'heavy' },
  { color: '#7a5cff', pants: '#2a2a33', hairStyle: 'spiky', hair: '#ff5fa2' }, { color: '#f4efe6', pants: '#8a6a4a', helmet: 'hat', build: 'strong' },
]
const U = 8

// Склейка плоских прямоугольников: uv в метрах (единица U), цвет вершин по желанию.
function sheet() {
  const pos = [], uv = [], col = [], idx = [], c = new THREE.Color()
  return {
    rect(x0, z0, x1, z1, y, color) {
      const n = pos.length / 3
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0)
      uv.push(x0 / U, z0 / U, x0 / U, z1 / U, x1 / U, z1 / U, x1 / U, z0 / U)
      if (color) { c.set(color); for (let i = 0; i < 4; i++) col.push(c.r, c.g, c.b) }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    },
    // Плита высотой h с южным торцом (его видит камера).
    slab(x0, z0, x1, z1, h) {
      this.rect(x0, z0, x1, z1, h)
      const n = pos.length / 3
      pos.push(x0, h, z1, x0, 0, z1, x1, 0, z1, x1, h, z1)
      uv.push(x0 / U, 0, x0 / U, h / U, x1 / U, h / U, x1 / U, 0)
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    },
    build() {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      return g
    },
    get empty() { return !pos.length },
  }
}

// Машина аркады: высота, доворот кузова в заносе, наклон носа по трамплину и в полёте (порядок YXZ: тангаж вокруг
// своей поперечной оси; у машин без тангажа он ничего не меняет).
function arcadePose(v, car) {
  const sp = Math.max(4, Math.abs(car.v))
  const pitch = Math.max(-0.45, Math.min(0.45, Math.atan2(car.air ? car.vy * 0.5 : car.vyG || 0, sp)))
  v.position.y = car.y || 0
  v.rotation.order = 'YXZ'
  v.rotation.y -= car.look || 0
  v.rotation.x += (pitch - v.rotation.x) * 0.35
}

export function makeCityView(L, T, sim, o) {
  const scene = L.scene, PAL = L.palette, look = L.look, c = sim.layout.city, O = T.city, W = c.W, D = c.D, ST = STYLE[O.style] || STYLE.modern, night = L.real ? L.real.time === 'night' : !!look.night, EYE = !!o.eye
  const lib = L.texlib, yawOf = o.yawOf
  // Дым, следы шин, искры удара, полёт сбитого (genre-topdown-city-fx.js).
  const cfx = makeCityFx(L, { touch: o.touch })
  const heads = L.real && L.real.time !== 'day' && L.real.follow ? new THREE.Object3D() : null
  if (heads) { scene.add(heads); L.real.follow(heads, [0, 0, 0], { color: '#fff3dc', intensity: 26, distance: 15 }) }
  const rnd = (() => { let s = T.seed * 7919 + 13; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } })()

  // ---------- земля ----------
  const ground = (g, surf, color, y) => {
    const m = L.mat(color)
    if (surf) lib.paint(m, surf, color, U)
    const mesh = new THREE.Mesh(g, m)
    mesh.receiveShadow = true; mesh.position.y = y || 0
    scene.add(mesh)
    return mesh
  }
  // Асфальт и плитка набора; у ретро их нет (там сетка и шахматный пол: в городе рябят), улицы ровным цветом.
  const retro = look.setting === 'retro'
  const road = retro ? null : lib.forRoad('asphalt'), walkS = retro ? null : lib.forRoad('stone') || (look.setting === 'cyberpunk' ? lib.surface('ground') : null)
  const asphaltC = night ? mix(PAL.path, '#10121c', 0.5) : '#4b4f58', walkC = night ? mix(PAL.path, '#ffffff', 0.3) : '#b9b4aa'
  const M = 40
  { const s = sheet(); s.rect(-W - M, -D - M, W + M, D + M, 0.02); ground(s.build(), road, asphaltC) }
  const walk = sheet(), lawn = sheet(), sand = sheet(), marks = sheet()
  const WHITE = night ? '#cfd6ff' : '#f1efe6', YELLOW = '#f2c230'
  for (const b of c.blocks) {
    const x0 = b.x - BX / 2 - WALK, x1 = b.x + BX / 2 + WALK, z0 = b.z - BZ / 2 - WALK, z1 = b.z + BZ / 2 + WALK
    if (b.kind === 'parking') {
      // Парковка на асфальте: тротуар рамкой, места разметкой.
      walk.slab(x0, z0, x1, z0 + WALK, 0.16); walk.slab(x0, z1 - WALK, x1, z1, 0.16); walk.slab(x0, z0 + WALK, x0 + WALK, z1 - WALK, 0.16); walk.slab(x1 - WALK, z0 + WALK, x1, z1 - WALK, 0.16)
      for (const dz of [-3.2, 3.2]) for (let k = 0; k <= 4; k++) { const x = b.x - 8.4 + k * 4.2; marks.rect(x - 0.08, b.z + dz - 2.6, x + 0.08, b.z + dz + 2.6, 0.045, WHITE) }
    } else {
      walk.slab(x0, z0, x1, z1, 0.16)
      if (b.kind === 'park') lawn.slab(b.x - BX / 2, b.z - BZ / 2, b.x + BX / 2, b.z + BZ / 2, 0.2)
    }
  }
  // Тротуар по краю города.
  const wx = W - EDGE, wz = D - EDGE
  walk.slab(-W, -D, W, -wz, 0.16); walk.slab(-W, wz, W, D + 3, 0.16); walk.slab(-W - 3, -D, -wx, D + 3, 0.16); walk.slab(wx, -D, W + 3, D + 3, 0.16)
  // Пляж узкий: камера у северной улицы видит за ним воду.
  const BEACH = 4.5
  if (c.sea) sand.slab(-W - M, -D - BEACH, W + M, -D, 0.1)
  ground(walk.build(), walkS, walkC)
  if (!lawn.empty) ground(lawn.build(), look.setting === 'modern' || look.setting === 'nature' ? lib.surface('ground') : null, night ? mix(PAL.leaf || PAL.scenery, '#0a1a14', 0.5) : '#6fae5a')
  if (!sand.empty) ground(sand.build(), retro ? null : lib.forRoad('sand'), night ? mix('#f0d2a8', PAL.horizon, 0.3) : '#ead9a8')
  // Разметка: осевая штрихами, стоп-линии и переходы у каждого перекрёстка.
  for (const n of c.nodes) for (const id of n.nb) {
    const m = c.nodes[id]
    if (id < n.id) continue
    // u вдоль улицы от перекрёстка n, v поперёк. Полоса по ходу n -> m справа: у улицы вдоль x это v > 0, вдоль z: v < 0.
    const hz = m.x !== n.x, len = hz ? m.x - n.x : m.z - n.z, a0 = ROAD / 2 + 2.6, a1 = len - ROAD / 2 - 2.6, fs = hz ? 1 : -1
    const put = (u0, v0, u1, v1, col) => (hz ? marks.rect(n.x + u0, n.z + Math.min(v0, v1), n.x + u1, n.z + Math.max(v0, v1), 0.045, col) : marks.rect(n.x + Math.min(v0, v1), n.z + u0, n.x + Math.max(v0, v1), n.z + u1, 0.045, col))
    for (let u = a0 + 0.6; u + 2 < a1; u += 4.4) put(u, -0.08, u + 2, 0.08, YELLOW)
    // Стоп-линии: по ходу перед m, навстречу перед n; «зебры» у обоих перекрёстков.
    put(a1 - 0.3, fs * 0.15, a1, fs * (ROAD / 2 - 0.15), WHITE); put(a0, -fs * 0.15, a0 + 0.3, -fs * (ROAD / 2 - 0.15), WHITE)
    for (const u of [ROAD / 2 + 0.5, len - ROAD / 2 - 2.3]) for (let v = -ROAD / 2 + 0.3; v < ROAD / 2 - 0.4; v += 0.95) put(u, v, u + 1.8, v + 0.5, WHITE)
  }
  {
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, opacity: night ? 0.75 : 0.9 })
    scene.add(new THREE.Mesh(marks.build(), mm))
  }
  // Море с севера: вода за пляжем до горизонта.
  if (c.sea) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2 * (W + M) + 200, 220), new THREE.MeshBasicMaterial({ color: night ? mix(PAL.sky, '#2a7fd0', 0.45) : '#2fa3c8' }))
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.06, -D - BEACH - 110)
    scene.add(sea)
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(2 * (W + M), 0.7), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }))
    foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.08, -D - BEACH - 0.2)
    scene.add(foam)
  }

  // ---------- дома ----------
  const wallOf = (i) => (night ? shade(ST.walls[i % ST.walls.length], -0.5) : ST.walls[i % ST.walls.length])
  const lit = ['#ffd27a', PAL.accent, '#ffb0d0', '#9fe8ff'], glass = night ? '#1a1d2e' : mix(PAL.sky, '#1b2a44', 0.55)
  // Дом: коробка со стеной набора, карниз, окна южного фасада (его видит камера), детали крыши, неон.
  function house(out, x, z, hw, hd, h, tone, place, front) {
    const wall = wallOf(tone), y0 = 0.16
    out.push(...tag([P('box', wall, [hw - 0.06, h / 2, hd - 0.06], [x, y0 + h / 2, z]), P('flat', shade(wall, -0.2), [hw, 0.14, hd], [x, y0 + h + 0.1, z])], 'wall'))
    // Крыша: тёмная плита внутри парапета (без текстуры стены), надстройка и вентиляция.
    const roof = ST.roofs[tone % ST.roofs.length], rc = night ? shade(roof, -0.45) : roof
    out.push(P('flat', rc, [hw - 0.3, 0.06, hd - 0.3], [x, y0 + h + 0.26, z]))
    if (rnd() < 0.7) out.push(P('box', shade(rc, 0.18), [0.8, 0.4, 0.6], [x + (rnd() - 0.5) * (hw - 1.4), y0 + h + 0.66, z + (rnd() - 0.5) * (hd - 1.2)]))
    if (rnd() < 0.5) out.push(P('cyl', shade(rc, 0.3), [0.35, 0.22, 0.35], [x + (rnd() - 0.5) * (hw - 1.4), y0 + h + 0.5, z + (rnd() - 0.5) * (hd - 1.2)]))
    if (!front) return
    const zf = z + hd - 0.03, floors = Math.max(1, Math.floor((h - (place ? 3.2 : 1.4)) / 1.35)), cols = Math.max(1, Math.floor((hw * 2 - 0.7) / 1.25))
    for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) {
      const on = night && rnd() > 0.38
      out.push(P('flat', on ? lit[Math.floor(rnd() * lit.length)] : glass, [0.34, 0.4, 0.03], [x - hw + 0.95 + k * ((hw * 2 - 1.9) / Math.max(1, cols - 1)), y0 + (place ? 3.6 : 1.5) + f * 1.35, zf], null, on ? 0.95 : night ? 0 : 0.12))
    }
    if (place) {
      // Вход места: дверь, козырёк цвета места и светящаяся вывеска.
      const col = PLACE_COLOR[place]
      out.push(P('flat', '#20232c', [0.7, 1.05, 0.04], [x, y0 + 1.05, zf + 0.02]), P('box', col, [Math.min(hw - 0.4, 3.4), 0.1, 0.7], [x, y0 + 2.55, zf + 0.6], [0.22, 0, 0], night ? 0.5 : 0))
      for (const s of [-1, 1]) out.push(P('flat', glass, [0.9, 0.7, 0.03], [x + s * 2.1, y0 + 1.3, zf], null, night ? 0.6 : 0.15))
    } else if (ST.neon && night && rnd() < 0.7) out.push(P('flat', rnd() < 0.5 ? PAL.danger : PAL.accent, [0.14, Math.min(2, h * 0.3), 0.07], [x + (rnd() < 0.5 ? -1 : 1) * (hw - 0.5), y0 + h * 0.62, zf + 0.05], null, 1))
  }
  // Улица с уровня глаз: фасады со всех сторон, бордюры, мелочи, вывески, кольцо домов, чайки.
  const street = EYE ? makeStreet(L, T, sim, { walls: ST.walls, roofs: ST.roofs, night, touch: o.touch, neon: !!ST.neon || night, tree: ST.tree, forest: !!L.forest, placeColor: (k) => PLACE_COLOR[k] || PAL.accent }) : null
  for (const b of EYE ? [] : c.blocks) {
    if (!b.lots.length) continue
    const out = []
    for (const l of b.lots) house(out, l.x, l.z, l.hw, l.hd, l.h, l.tone, l.place, !!l.row)
    // Кварталы одной пачкой (look3d-multibatch.js): дом и обводка всех кварталов — вызов на материал.
    const g = L.parts.mesh(out, {})
    scene.add(g); batchTree(multiBatchOf(L), g)
  }
  // За краем города: ряд домов с севера (или пляж), запада и востока; с юга низкая ограда (не закрыть улицу).
  if (!EYE) {
    const out = []
    if (!c.sea) for (let x = -W - 4; x < W + 4; x += 10) house(out, x + 5, -D - 6.5, 4.8, 5, 5 + rnd() * 6, Math.floor(rnd() * 5), '', true)
    for (const s of [-1, 1]) for (let z = -D + 4; z < D - 2; z += 9.5) house(out, s * (W + 8), z + 4, 4.6, 4.5, 3 + rnd() * 3.5, Math.floor(rnd() * 5), '', true)
    out.push(...tag([P('box', wallOf(4), [W + 3, 0.5, 0.25], [0, 0.6, D + 3.4])], 'wall'))
    const g = L.parts.mesh(out, {})
    scene.add(g); batchTree(multiBatchOf(L), g)
  }

  // ---------- фонари и деревья экземплярами ----------
  function instanced(kind, list, y = 0.16) {
    if (!list.length) return
    const g = L.parts.geometry(kind, 7), m0 = g.userData.leafy ? L.parts.leafMaterial() : L.parts.materialFor(g), im = new THREE.InstancedMesh(g, street ? street.instMat(m0) : m0, list.length)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler()
    list.forEach(([x, z, k, ry], i) => { e.set(0, ry || 0, 0); im.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromEuler(e), s.setScalar(k || 1))) })
    im.castShadow = true
    scene.add(im)
    return im
  }
  const lamps = [], trees = []
  // С уровня глаз фонари перекрёстков ставит улица (мелочи плана: они твёрдые).
  for (const n of EYE ? [] : c.nodes) for (const [sx, sz] of [[1, -1], [-1, 1]]) lamps.push([n.x + sx * (ROAD / 2 + 0.6), n.z + sz * (ROAD / 2 + 0.6), 1.25])
  for (const t of sim.layout.covers) if (!t.prop) trees.push([t.x, t.z, 1 + rnd() * 0.3, rnd() * 6])
  if (c.sea) for (let x = -W + 3; x < W; x += 7) trees.push([x + rnd() * 2, -D - 1.3 - rnd() * 2.4, 1.1 + rnd() * 0.4, rnd() * 6])
  else for (let x = -W + 3; x < W; x += 9) trees.push([x, D + 5 + rnd() * 2, 1 + rnd() * 0.3, rnd() * 6])
  // Реализм: деревья настоящие (look3d-real-tree.js, L.forest): и мелочи плана, и деревья вида, породами, вблизи
  // дерево, вдали щит (Дима 01.12 вечером: «деревья всё равно какие-то квадраты»). Иначе прежние экземпляры.
  const woods = L.forest ? (c.props || []).filter((p) => p.kind === 'tree' || p.kind === 'palm').map((p) => [p.x, p.z, 0.85 + rnd() * 0.35, p.ry || rnd() * 6]).concat(trees) : []
  const forest = woods.length ? L.forest(woods, { kinds: ST.tree === 'palm' ? ['palm'] : ['linden', 'oak', 'birch'], touch: o.touch, y: 0.1 }) : null
  const lampIm = instanced('lamp', lamps), treeIm = forest ? null : instanced(ST.tree, trees, 0.1)
  // Реализм (look3d-real.js): фонари светят по-настоящему (лампа пула; днём не горят).
  if (L.real) for (const [x, z] of lamps) L.real.lamp([x, 3.3, z], { color: '#ffc98a', intensity: 14, distance: 13 })
  if (street) { street.track(lampIm, lamps, 0.16, 1.2); street.track(treeIm, trees, 0.1, 2.4) }

  // ---------- места ----------
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; scene.add(m); return m }
  const ringGeo = new THREE.RingGeometry(0.82, 1, 40), discGeo = new THREE.CircleGeometry(1, 32)
  function sign(text, color) {
    const cv = document.createElement('canvas')
    cv.width = 512; cv.height = 128
    const x = cv.getContext('2d')
    x.fillStyle = 'rgba(14,16,26,.88)'; x.beginPath(); x.roundRect ? x.roundRect(4, 4, 504, 120, 26) : x.rect(4, 4, 504, 120); x.fill()
    x.strokeStyle = color; x.lineWidth = 8; x.stroke()
    x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'
    let size = 70
    do { x.font = (look.weight || 700) + ' ' + size + 'px ' + (look.font || 'sans-serif'); size -= 4 } while (x.measureText(text).width > 470 && size > 26)
    x.fillText(text, 256, 68)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }))
    m.renderOrder = 4
    scene.add(m)
    return m
  }
  // Вывеска над входом, наклонена к камере (камера сверху: почти плашмя).
  // С уровня глаз вывеска стоит отвесно над витриной.
  const hang = (s, p) => { if (EYE) { s.position.set(p.door[0], 3.62, p.door[1] + 0.14); s.scale.setScalar(0.8); return s } s.position.set(p.door[0], 3.75, p.door[1] + 0.9); s.rotation.x = o.top ? -1.25 : -0.6; return s }
  const places = c.places.map((p) => {
    const biz = p.kind === 'biz', col = p.kind === 'home' ? PAL.accent : PLACE_COLOR[biz ? p.look : p.kind], ring = flat(ringGeo, col, 0.85), disc = flat(discGeo, col, 0.16)
    ring.position.set(p.x, 0.2, p.z); ring.scale.setScalar(p.r); disc.position.set(p.x, 0.19, p.z); disc.scale.setScalar(p.r)
    // С уровня глаз заливка круга почти не видна (вызов отрисовки на место): только кольцо.
    if (EYE) disc.visible = false
    // Бизнес: на вывеске цена; купленный получает вторую вывеску со знаком владельца (sync меняет их местами).
    return { p, ring, disc, col, s: hang(sign(biz ? p.name + ' $' + p.price : PLACE_ICON[p.kind] + ' ' + p.name, col), p), mine: null, own: false }
  })
  // Круг ограбления (красный) или сделки (золотой): растёт до края места.
  const robDisc = flat(discGeo, PAL.danger, 0.45)
  robDisc.visible = false

  // ---------- светофоры ----------
  // Въезд на перекрёсток: столб справа от полосы перед переходом, перекладина над полосой, три огня; полоса цвета
  // сигнала у стоп-линии (её видно и камере прямо сверху).
  const ways = []
  for (const n of c.nodes) if (n.light) for (const id of n.nb) {
    const m = c.nodes[id], ux = Math.sign(n.x - m.x), uz = Math.sign(n.z - m.z)
    ways.push({ n, ax: ux ? 0 : 1, ux, uz, rx: -uz, rz: ux, x: n.x - ux * (ROAD / 2 + 2.2), z: n.z - uz * (ROAD / 2 + 2.2) })
  }
  let lampMesh = null, lineMesh = null, lightKey = ''
  const tint = new THREE.Color()
  if (ways.length) {
    const out = [], pole = night ? '#2a2e3a' : '#3a3f4a', m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), at = new THREE.Vector3(), e = new THREE.Euler()
    lampMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.21, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), ways.length * 3)
    lineMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), ways.length)
    ways.forEach((w, i) => {
      const px = w.x + w.rx * (ROAD / 2 + 0.7), pz = w.z + w.rz * (ROAD / 2 + 0.7), hx = w.x + w.rx * LANE, hz = w.z + w.rz * LANE, along = (a, b) => (w.rx ? [a, 0.06, b] : [b, 0.06, a])
      out.push(P('cyl', pole, [0.09, 2.1, 0.09], [px, 2.26, pz]), P('box', pole, along(1.3, 0.06), [(px + hx) / 2, 4.3, (pz + hz) / 2]))
      out.push(P('box', '#15171d', w.rx ? [0.78, 0.26, 0.07] : [0.07, 0.26, 0.78], [hx, 4.3, hz]))
      // Огни вдоль перекладины: зелёный у столба, красный дальше всех.
      for (let k = 0; k < 3; k++) lampMesh.setMatrixAt(i * 3 + k, m4.compose(at.set(hx + w.rx * (0.5 - k * 0.5), 4.3, hz + w.rz * (0.5 - k * 0.5)), q.identity(), sc.setScalar(1)))
      e.set(-Math.PI / 2, 0, 0)
      lineMesh.setMatrixAt(i, m4.compose(at.set(w.x - w.ux * 0.75 + w.rx * LANE, 0.05, w.z - w.uz * 0.75 + w.rz * LANE), q.setFromEuler(e), sc.set(w.rx ? 2 * LANE - 0.3 : 0.55, w.rx ? 0.55 : 2 * LANE - 0.3, 1)))
    })
    const posts = L.parts.mesh(out, { outline: false, cast: !o.touch })
    lampMesh.frustumCulled = false; lineMesh.frustumCulled = false; lineMesh.renderOrder = 2
    scene.add(posts, lampMesh, lineMesh)
  }
  // Цвета огней: только когда сигнал сменился (перекрёстки двух фаз на две улицы: четыре значения).
  function signals(t) {
    if (!lampMesh) return
    const a = { off: 0 }, b = { off: c.nodes.find((n) => n.off) ? c.nodes.find((n) => n.off).off : 0 }, key = '' + lightOf(a, 0, t) + lightOf(a, 1, t) + lightOf(b, 0, t) + lightOf(b, 1, t)
    if (key === lightKey) return
    lightKey = key
    ways.forEach((w, i) => {
      const st = lightOf(w.n, w.ax, t)
      for (let k = 0; k < 3; k++) lampMesh.setColorAt(i * 3 + k, tint.set(SIGNAL[k][st === k ? 0 : 1]))
      lineMesh.setColorAt(i, tint.set(SIGNAL[st][0]))
    })
    lampMesh.instanceColor.needsUpdate = true; lineMesh.instanceColor.needsUpdate = true
  }
  signals(0)

  // ---------- метки заданий ----------
  const beamGeo = new THREE.CylinderGeometry(1, 1, 9, 20, 1, true)
  const markPool = []
  function markAt(i) {
    while (markPool.length <= i) {
      const ring = flat(ringGeo, PAL.gold, 0.9), beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: PAL.gold, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
      beam.position.y = 4.5; scene.add(beam)
      markPool.push({ ring, beam, gem: null })
    }
    return markPool[i]
  }

  // ---------- машины и прохожие из пула ----------
  // Люди кодом (o.cast, genre-humans.js): прохожие одной толпой look3d-human.js (дальние — дешёвой ступенью), их в кадре больше.
  const CAST = o.cast || null
  const carMax = EYE ? (o.touch ? 6 : 16) : o.touch ? 9 : 18, pedMax = CAST ? (EYE ? (o.touch ? 24 : 64) : o.touch ? 12 : 24) : EYE ? (o.touch ? 6 : 22) : o.touch ? 7 : 16
  // Люди библиотеки у прохожих (выключатель бестиария gbeast=0 в адресе: только фигуры набора).
  const BEAST = EYE && !CAST && beastMode() !== 'off' ? bestiaryOf(L) : null
  // Выключатель моделей города в адресе (gcity=0): дома, мелочи, машины, герой и толпа как до моделей (стенд А/Б).
  const cityOff = typeof location !== 'undefined' && /[?&]gcity=0/.test(location.search || '')
  if (BEAST) BEAST.preload(['Human', 'Woman'])
  // Вид машины улицы (только с уровня глаз): спортивная со спойлером, такси, фургон; полиция и своя как были.
  const variant = (car) => (!EYE || car.police || car.dead || car.own || car.kind === 'lorry' ? '' : car.kind === 'truck' ? (car.tone % 2 ? 'van' : '') : car.tone % 5 === 3 ? 'taxi' : car.tone % 4 === 1 ? 'sport' : '')
  const keyOf = (car) => car.kind + (car.model || '') + '|' + (car.dead ? 'x' : colorOf(car)) + (car.police ? 'p' : '') + variant(car)
  const carPools = {}, carOf = new Map(), pedPools = {}, pedOf = new Map(), dying = []
  const ownColor = O.car.color || PAL.accent
  // Пожарная красная, грузовик белый или в цвет потока.
  const colorOf = (car) => (car.police ? '#eef1f6' : car.model === 'firetruck' ? '#c81d25' : car.model === 'truck' && car.tone % 2 ? '#e9ebee' : car.own && car.tone < 0 ? ownColor : car.color || ST.cars[((car.tone % CAR_TONES) + CAR_TONES) % ST.cars.length])
  function carMesh(car) {
    const key = keyOf(car), pool = carPools[key] || (carPools[key] = []), vt = variant(car)
    let v = pool.pop()
    if (!v && CM) v = modelCar(car, vt)
    if (!v && BK) v = bakedTop(car, vt)
    if (!v) {
      const color = car.dead ? '#1c1c20' : vt === 'taxi' ? '#ffd23a' : vt === 'van' ? '#f4f1ea' : colorOf(car)
      v = L.vehicle({ kind: car.kind === 'lorry' ? 'truck' : car.kind, color, stripes: car.dead ? false : car.police ? '#2f5fd8' : vt === 'sport' ? '#ffffff' : vt === 'taxi' ? '#22252e' : car.kind === 'car' && car.tone % 3 === 0 ? undefined : false, spoiler: vt === 'sport', scale: car.kind === 'lorry' ? 1.3 : car.kind === 'truck' ? 1.05 : 1.12 })
      if (vt === 'taxi') v.userData.ride.body.add(L.parts.mesh([P('box', '#fff4c9', [0.32, 0.1, 0.14], [0, 1.45, 0.15], null, 0.8)], { key: 'taxitop', outline: false }))
      if (car.police && !car.dead) {
        // Мигалка на крыше.
        const bar = L.parts.mesh([P('box', '#ff2a3a', [0.24, 0.07, 0.13], [-0.27, 1.45, 0.3], null, 1), P('box', '#2a6bff', [0.24, 0.07, 0.13], [0.27, 1.45, 0.3], null, 1)], { key: 'copbar', outline: false })
        v.userData.ride.body.add(bar)
      }
      // Колёса сверху почти не видны: без своей тени и обводки. На телефоне четыре колеса одной склейкой
      // (не крутятся: сверху не видно), на машину вместо тринадцати вызовов отрисовки четыре.
      const R = v.userData.ride
      for (const w of R.wheels) { w.mesh.castShadow = false; for (const ch of w.mesh.children) if (ch.userData.hull) ch.visible = false }
      // Телефон с уровня глаз: у машин нет обводки и своей тени (пятно под кузовом остаётся), вызовов вдвое меньше.
      if (o.touch && EYE) v.traverse((n) => { if (n.isMesh) { n.castShadow = false; if (n.userData.hull) n.visible = false } })
      if (o.touch) {
        for (const w of R.wheels) w.pivot.visible = false
        const all = L.parts.mesh(R.wheels.map((w) => P('cyl', '#22252e', [w.r, 0.17, w.r], [w.pivot.position.x, w.pivot.position.y, w.pivot.position.z], [0, 0, Math.PI / 2])), { key: 'citywheels' + car.kind, outline: false, cast: false })
        v.add(all)
      }
    }
    if (EYE && !v.parent) { scene.add(v); L.animate(v) }
    v.visible = true; v.userData.key = key; v.userData.ride.prev = null
    // Запечённые машины пачками (look3d-multibatch-cars.js): кузов, отделка и колёса всех машин типа — вызов на материал.
    batchRide(multiBatchOf(L), v)
    return v
  }
  let pedSeed = 0
  function pedMesh(p) {
    const pool = pedPools[CAST ? 'h' : p.look] || (pedPools[CAST ? 'h' : p.look] = [])
    let m = pool.pop()
    if (!m && CAST) { m = CAST.actor({ seed: 101 + pedSeed++ * 7, scale: 1.1 }); m.userData.base = 1.1; m.userData.pool = 'h' }
    // Прохожим хватает пятна тени под ногами: настоящую тень не отбрасывают (вызовы прохода теней).
    // и на телефоне без обводки (у прохожего она стоит столько же вызовов отрисовки, сколько он сам).
    if (!m) {
      const fig = () => { const f = L.character({ ...(p.look < PED_LOOKS ? PEDS[p.look] : EYE_PEDS[(p.look - PED_LOOKS) % EYE_PEDS.length]) }); f.traverse((n) => { if (n.isMesh) { n.castShadow = false; if (o.touch && n.userData.hull) n.visible = false } }); return f }
      // С уровня глаз все ближние прохожие — люди библиотеки (мужчина и женщина Quaternius, одежда по виду): фигуры
      // набора Дима назвал «слепленными». Ближних немного (NEAR_R, pedMax), позы дальних реже (бюджет бестиария).
      const hu = BEAST && (cityOff ? p.look >= PED_LOOKS && p.look % (o.touch ? 4 : 2) === 2 % (o.touch ? 4 : 2) : p.look >= 0) ? HUMANS[(p.look >> 1) % HUMANS.length] : null
      m = hu ? BEAST.actor(p.look % 2 && !cityOff ? 'Woman' : 'Human', { color: hu[0], color2: hu[1], own: { skin: hu[2] }, fallback: fig }) : fig()
      m.userData.base = 1.1
    }
    if (EYE && !m.parent) { scene.add(m); if (!CAST) L.animate(m) }
    m.visible = true; m.position.y = 0; m.rotation.set(0, 0, 0); m.userData.look = CAST ? 'h' : p.look; m.userData.mode = ''
    if (CAST) m.play('idle')
    m.scale.setScalar(m.userData.base * (EYE ? p.tall || 1 : 1))
    return m
  }
  // С уровня глаз запас машин и прохожих вне сцены: обход дерева сцены каждый кадр (матрицы) в разы короче.
  // Дальние прохожие с уровня глаз: толпа набора (L.crowd) трёх цветов одежды, по 2-3 вызова отрисовки на цвет.
  const NEAR_R = o.touch ? 11 : 16, PER = o.touch ? 12 : 24
  const crowds = EYE && !CAST ? ['#e86a5a', '#4fb3d9', '#f2c230'].map((color, i) => L.crowd({ count: PER, max: PER, color, kind: 'soldier', helmet: 'none', weapon: 'none', cape: false, smooth: 0, seed: 11 + i })) : null
  let CK = 1
  if (crowds) {
    const im = crowds[0].children.find((n) => n.isInstancedMesh)
    im.geometry.computeBoundingBox()
    CK = 1.8 / Math.max(0.2, im.geometry.boundingBox.max.y - im.geometry.boundingBox.min.y)
    for (const g of crowds) { g.scale.setScalar(CK); if (o.touch) for (const n of g.children) if (n.userData.hull && n !== g.children[g.children.length - 1]) n.visible = false }
  }
  const used = [0, 0, 0], nearSet = new Set()
  // Дальние люди без скелета (look3d-city-crowd.js): пришли — фигуры толпы набора прячутся.
  let HC = null
  const farList = []
  if (crowds && BEAST && BEAST.base && !cityOff) {
    const url = (n) => (BEAST.info(n) ? BEAST.base + BEAST.info(n).file : null)
    humanCrowd(L, { urls: { Human: url('Human'), Woman: url('Woman') }, per: PER }).then((hc) => {
      if (!hc) return
      HC = hc; scene.add(hc.group)
      for (const g of crowds) g.visible = false
    })
  }
  function farPeds(nearList, inView, peds, time) {
    nearSet.clear(); for (const p of nearList) nearSet.add(p)
    if (HC) {
      farList.length = 0
      for (const p of peds) {
        if (nearSet.has(p) || !inView(p.x, p.z, 1)) continue
        const hu = HUMANS[(p.look >> 1) % HUMANS.length]
        farList.push({ x: p.x, y: 0.16, z: p.z, yaw: yawOf(p.a), run: p.st === 'stand' ? 0 : p.st === 'flee' ? 1 : 0.5, body: p.look % 2, top: hu[0], ph: (p.id * 0.618) % 1, tall: (p.tall || 1) * 1.02 })
      }
      HC.update(farList, time)
      return
    }
    used[0] = used[1] = used[2] = 0
    for (const p of peds) {
      if (nearSet.has(p) || !inView(p.x, p.z, 1)) continue
      const k = p.look % 3, g = crowds[k], i = used[k]
      if (i >= PER) continue
      used[k]++
      g.set(i, p.x / CK, p.z / CK, yawOf(p.a)); g.run(p.st === 'stand' ? 0 : p.st === 'flee' ? 1 : 0.5, i)
    }
    for (let k = 0; k < 3; k++) for (let i = used[k]; i < PER; i++) crowds[k].set(i, 1e4, 1e4)
  }
  const freeCar = (v) => { v.visible = false; carPools[v.userData.key].push(v); if (EYE && v.parent) v.parent.remove(v) }
  const freePed = (m) => { m.visible = false; pedPools[m.userData.look].push(m); if (EYE && m.parent) m.parent.remove(m) }
  // Машина из моделей города (golem-city@1): кузов и колёса набора в цвет машины; мигалка и шашка как у фигур.
  function modelCar(car, vt) {
    const v = CM.car(car, car.dead ? '' : vt === 'taxi' ? '' : colorOf(car), vt)
    if (!v) return null
    const roof = v.userData.roof - 1.42
    if (car.police && !car.dead && !v.userData.baked) {
      const bar = L.parts.mesh([P('box', '#ff2a3a', [0.24, 0.07, 0.13], [-0.27, 1.45 + roof, 0.3], null, 1), P('box', '#2a6bff', [0.24, 0.07, 0.13], [0.27, 1.45 + roof, 0.3], null, 1)], { key: 'copbar' + roof.toFixed(2), outline: false })
      v.userData.ride.body.add(bar)
    }
    // Телефон: колёса не крутятся (вызовов отрисовки вчетверо меньше не набрать без склейки, но тень не отбрасывают).
    if (o.touch) v.traverse((n) => { if (n.isMesh) n.castShadow = false })
    return v
  }
  // Модели города: экран загрузки ждёт их; пришли — дома, мелочи и машины из моделей (запас машин пересобирается).
  let CM = null
  // Машины: запечённые golem-cars@1 (выключатель gcars=0 в адресе — машины Kenney, стенд А/Б). Грузовик и пожарная
  // потока (вид lorry) — свои модели, качаются вместе с машинами.
  const carsOff = !carsOn(look), LORRY = ['truck', 'firetruck']
  if (EYE && street && beastMode() !== 'off' && !cityOff) Promise.all([loadCityLib(), carsOff ? null : loadCityCars(L, O.car.model), carsOff ? null : loadCarTypes(L, LORRY)]).then(([lib, cars]) => {
    if (!lib) return
    CM = cityModels(L, T, sim, { lib, cars, carModel: O.car.model, walls: ST.walls, style: O.style, night, touch: o.touch })
    street.upgrade(CM)
    // Реализм: дома и мелочи моделей пришли после общей одёжки мира — свои поверхности (кирпич, бетон, металл).
    if (L.real) { realDress(L, scene, { top: true, maps: 'asphalt' }); if (L.real.bake) L.real.bake() }
    for (const [id, v] of carOf) { freeCar(v); carOf.delete(id) }
    for (const k of Object.keys(carPools)) { for (const v of carPools[k]) if (v.parent) v.parent.remove(v); delete carPools[k] }
    for (const kind of ['car', 'truck']) for (let tone = 0; tone < Math.max(5, ST.cars.length); tone++) freeCar(carMesh({ kind, tone, color: '', police: false, dead: 0, own: false, hl: kind === 'car' ? 2.35 : 2.8, hw: kind === 'car' ? 1.1 : 1.15 }))
    for (const model of LORRY) freeCar(carMesh({ kind: 'lorry', model, tone: 1, color: '', police: false, dead: 0, own: false, hl: 3.3, hw: 1.25 }))
    // Полиция и остов тоже заранее, и прогрев (L.warm): шейдеры моделей, мигалок, дыма, следов шин, обломков и вспышек
    // собираются сейчас, а не при первом появлении (Дима 01.12: реализм «местами жёстко подвисает», кадр до 0,4 с).
    for (const s of [{ police: true, dead: 0 }, { police: false, dead: 20 }]) freeCar(carMesh({ kind: 'car', tone: 2, color: '', own: false, hl: 2.35, hw: 1.1, ...s }))
    if (L.warm) L.warm(Object.values(carPools).flat())
  })
  // Камеры сверху и три четверти: тоже машины Mr.doob (look3d-cars.js) под размер машины игры; прежние — gcars=0, neon, voxel.
  let BK = false
  function bakedTop(car, vt) {
    const kind = bakedKindOf(car, vt, car.own ? O.car.model : null)
    if (!carTemplate(kind)) return null
    const v = carRide(kind, { length: 2 * (car.hl || (car.kind === 'truck' ? 2.8 : 2.35)) - 0.1, color: car.dead ? '' : colorOf(car), night, touch: o.touch, dead: car.dead, police: car.police, truck: car.kind !== 'car' })
    if (v) { scene.add(v); L.animate(v) }
    return v
  }
  if (!EYE && !carsOff) Promise.all([loadCityCars(L, O.car.model), loadCarTypes(L, LORRY)]).then(([ok]) => {
    if (!ok) return
    BK = true
    for (const [id, v] of carOf) { freeCar(v); carOf.delete(id) }
    for (const k of Object.keys(carPools)) { for (const v of carPools[k]) if (v.parent) v.parent.remove(v); delete carPools[k] }
  })
  // Заранее по одной машине каждого вида и цвета, полицейская, остовы и прохожие всех видов: сборка их сеток
  // идёт под экраном загрузки, а не рывком посреди погони.
  for (const kind of ['car', 'truck']) {
    for (let tone = 0; tone < ST.cars.length; tone++) freeCar(carMesh({ kind, tone, color: '', police: false, dead: 0, own: false }))
    freeCar(carMesh({ kind, tone: 0, color: '', police: false, dead: 1, own: false }))
  }
  freeCar(carMesh({ kind: 'car', tone: 0, color: '', police: true, dead: 0, own: false }))
  freeCar(carMesh({ kind: O.car.kind, tone: -1, color: O.car.color, police: false, dead: 0, own: true }))
  for (let look = 0; look < (EYE ? PED_LOOKS * 2 : PED_LOOKS); look++) freePed(pedMesh({ look }))
  // Полиция и банда темы: сборка их фигур тоже заранее (сами фигуры ставит вид боя, здесь только прогрев).
  for (const k of CAST ? [] : Object.values(T.enemies)) if (!k.model) { try { L.remove(L.character({ angry: true, ...k.look })) } catch (_) {} }
  let zoom = 1
  // reach: сколько метров от цели камеры рисовать машины и прохожих [вбок, на север, на юг] (вид камеры темы).
  const base = o.offset, lookAt = o.look, RCH = o.reach || [23, 24, 13]
  const seen = new Set(), near = []

  function sync(dt, time, hero, halo) {
    const S = sim.S, K = S.city, H = S.hero, cx = o.anchor.position.x, cz = o.anchor.position.z
    // Свой герой за рулём не виден; камера отъезжает по скорости.
    const mine = K.car
    // Реализм ночью: фары своей машины светят на дорогу (лампа пула едет перед капотом).
    if (heads) { if (mine) heads.position.set(mine.x + Math.cos(mine.a) * (mine.hl + 3.5), 0.9, mine.z + Math.sin(mine.a) * (mine.hl + 3.5)); else heads.position.set(0, -100, 0) }
    hero.visible = !mine; halo.visible = !mine && !(H.down > 0)
    const zt = mine ? 1.2 + Math.min(1, Math.abs(mine.v) / 17) * 0.18 : 1
    if (!EYE && Math.abs(zt - zoom) > 0.004) { zoom += (zt - zoom) * Math.min(1, dt * 3); L.follow(o.anchor, { offset: base.map((v) => v * zoom), look: lookAt, smooth: 7, xFollow: 1 }) }
    const rx = RCH[0] * zoom, rzN = RCH[1] * zoom, rzS = RCH[2] * zoom
    // С уровня глаз: не дальше reach от камеры и не позади неё (чуть за спиной: обгоняющая машина видна сразу).
    const rig = EYE ? o.eye.rig : null, er = EYE ? (o.touch ? EYE_K.reachTouch : EYE_K.reach) : 0
    const inView = EYE
      ? (x, z, pad) => { const dx = x - rig.cam.x, dz = z - rig.cam.z; return dx * dx + dz * dz < (er + pad) * (er + pad) && dx * rig.fwd[0] + dz * rig.fwd[1] > -6 - pad }
      : (x, z, pad) => Math.abs(x - cx) < rx + pad && z - cz > -rzN - pad && z - cz < rzS + pad
    if (street) street.sync(dt, time, cx, cz, rig && rig.cam)
    if (forest) forest.update(L.camera)
    // Машины: ближние в кадре получают L.vehicle, ушедшие отдают его в пул.
    near.length = 0
    for (const car of K.cars) if (inView(car.x, car.z, 3)) near.push(car)
    if (near.length > carMax) near.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).length = carMax
    seen.clear()
    for (const car of near) {
      seen.add(car.id)
      let v = carOf.get(car.id)
      const key = keyOf(car)
      if (v && v.userData.key !== key) { freeCar(v); v = null }
      if (!v) { v = carMesh(car); carOf.set(car.id, v); v.position.set(car.x, 0, car.z); v.rotation.y = yawOf(car.a) }
      // Колёса: руль игры (car.wheel, + вправо по курсу; у look3d-ride + влево), вращение по ходу считает look3d-ride.
      v.position.set(car.x, 0, car.z); v.rotation.y = yawOf(car.a); v.steer = -(car.wheel || 0)
      // Аркада (genre-ballcar.js): высота, кузов в заносе повёрнут (car.look), нос по склону и полёту.
      if (car.y !== undefined) arcadePose(v, car)
      else if (v.rotation.x) v.rotation.x = 0
      if (car.police && !car.dead) { const bar = v.userData.ride.body.children[v.userData.ride.body.children.length - 1]; bar.visible = car.ctl !== 'cop' || Math.floor(time * 6) % 2 === 0 }
      // Пожарная на вызове: мигалка.
      if (car.model === 'firetruck' && v.userData.car && (car.siren || v.userData.siren)) { v.userData.car.update(dt, { night, siren: !!car.siren, steer: (car.wheel || 0) / 0.55 }); v.userData.siren = !!car.siren }
      // Дым у побитой, огонь у горящей, шины в заносе.
      cfx.car(car, dt, true)
    }
    for (const [id, v] of carOf) if (!seen.has(id)) { freeCar(v); carOf.delete(id) }
    // Прохожие. С уровня глаз полные фигуры только ближе NEAR_R к камере, дальние толпой (упрощение дальних).
    near.length = 0
    for (const p of K.peds) if (inView(p.x, p.z, 1) && (!EYE || CAST || (p.x - rig.cam.x) ** 2 + (p.z - rig.cam.z) ** 2 < NEAR_R * NEAR_R)) near.push(p)
    if (near.length > pedMax) near.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).length = pedMax
    if (crowds) farPeds(near, inView, K.peds, time)
    seen.clear()
    for (const p of near) {
      seen.add(p.id)
      let m = pedOf.get(p.id)
      if (!m) { m = pedMesh(p); pedOf.set(p.id, m); m.rotation.y = yawOf(p.a) }
      m.position.set(p.x, 0.16, p.z)
      let dy = yawOf(p.a) - m.rotation.y
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      m.rotation.y += dy * Math.min(1, dt * 10)
      const mode = p.st === 'flee' ? 'run' : p.st === 'stand' ? 'idle' : 'walk'
      if (m.userData.mode !== mode) { if (m.move) m.move(mode === 'run' ? 4.6 : mode === 'walk' ? p.sp || 1.5 : 0); else m.play(mode); m.userData.mode = mode }
    }
    for (const [id, m] of pedOf) if (!seen.has(id)) { pedOf.delete(id); if (downs.has(id)) { const e = downs.get(id); downs.delete(id); fall(m, e); dying.push({ m, t: 0, e }) } else freePed(m) }
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; if (d.e.hit && !CAST) cfx.fling(d.m, d.e, dt); if ((d.t += dt) > (d.e.hit ? 2.4 : 1.6)) { d.m.rotation.x = 0; freePed(d.m); dying.splice(i, 1) } }
    cfx.update(dt)
    // Телефон: пешим врагам (полиция, банда) хватает пятна тени, обводка и настоящая тень втрое множат вызовы
    // отрисовки в перестрелке.
    if (o.touch) for (const e of S.enemies) {
      const a = o.actorOf(e)
      if (a && !a.userData.cityLite) { a.userData.cityLite = true; a.traverse((n) => { if (n.isMesh) { n.castShadow = false; if (n.userData.hull) n.visible = false } }) }
    }
    // Места: на перезарядке бледнеют; свой бизнес: золотая вывеска со знаком владельца и золотой круг; круг ограбления и сделки.
    for (let i = 0; i < places.length; i++) {
      const q = places[i], cool = K.cool[i] > 0, own = q.p.kind === 'biz' && K.owned.includes(i)
      if (own !== q.own) {
        q.own = own
        if (own && !q.mine) q.mine = hang(sign(OWNER + ' ' + q.p.name, PAL.gold), q.p)
        if (q.mine) q.mine.visible = own
        q.s.visible = !own; q.ring.material.color.set(own ? PAL.gold : q.col); q.disc.material.color.set(own ? PAL.gold : q.col)
      }
      q.ring.material.opacity = cool ? 0.25 : 0.6 + 0.25 * Math.sin(time * 3 + i); q.disc.visible = !cool && !EYE; q.s.material.opacity = cool ? 0.45 : 1
    }
    const hold = K.rob || K.deal
    robDisc.visible = !!hold
    if (hold) { const p = c.places[hold.i]; robDisc.material.color.set(K.rob ? PAL.danger : PAL.gold); robDisc.position.set(p.x, 0.22, p.z); robDisc.scale.setScalar(Math.max(0.05, p.r * Math.min(1, hold.t / hold.need))) }
    signals(S.t)
    // С уровня глаз: кто вплотную к объективу, тот не рисуется (иначе полкадра закрывает спина полицейского).
    if (EYE) {
      const qx = rig.cam.x, qz = rig.cam.z, close = (x, z, r) => (x - qx) * (x - qx) + (z - qz) * (z - qz) < r * r
      for (const m of pedOf.values()) m.visible = !close(m.position.x, m.position.z, 1.3)
      for (const car of K.cars) { const v = car !== mine && carOf.get(car.id); if (v) v.visible = !close(car.x, car.z, car.hl + 0.5) }
      for (const e of S.enemies) { const a = o.actorOf(e); if (a) a.visible = !close(e.x, e.z, 1.2 + (e.size || 1) * 0.4) }
    }
    // Метки задания.
    const list = S.won || S.lost || !sim.goal.marks ? [] : sim.goal.marks()
    for (let i = 0; i < Math.max(list.length, markPool.length); i++) {
      const mk = markAt(i), it = list[i]
      mk.ring.visible = mk.beam.visible = !!it
      // Предмет сбора: кристалл над меткой.
      const item = !!it && it.kind === 'item'
      if (item && !mk.gem) mk.gem = L.prop('gem', { size: 1.5 })
      if (mk.gem) { mk.gem.visible = item; if (item) mk.gem.position.set(it.x, 1 + 0.15 * Math.sin(time * 3 + i), it.z) }
      if (!it) continue
      const col = it.kind === 'item' ? PAL.accent : it.kind === 'flee' ? '#3ad06a' : PAL.gold, r = it.kind === 'car' ? 2.6 : Math.max(1.2, it.r)
      mk.ring.material.color.set(col); mk.beam.material.color.set(col)
      mk.ring.position.set(it.x, 0.24, it.z); mk.ring.scale.setScalar(r * (1 + 0.06 * Math.sin(time * 5)))
      mk.beam.position.set(it.x, 4.5, it.z); mk.beam.scale.set(r * 0.45, 1, r * 0.45); mk.beam.material.opacity = 0.16 + 0.08 * Math.sin(time * 3)
    }
  }
  // Сбитый или убитый прохожий доигрывает падение (остальные ушедшие из кадра просто прячутся). Сбит машиной (e.vx, e.vz):
  // человек кодом падает рэгдоллом с толчком по её скорости, фигура и модель летят дугой (cfx.fling).
  const downs = new Map()
  function fall(m, e) {
    const sp = Math.hypot(e.vx || 0, e.vz || 0)
    e.hit = sp > 2
    if (CAST) { m.userData.from = e.hit ? { x: m.position.x - e.vx / sp, z: m.position.z - e.vz / sp } : sim.S.hero; m.userData.power = e.hit ? Math.min(4, 0.8 + sp / 5) : 0 }
    else if (e.hit) m.rotation.order = 'YXZ'
    m.play('die')
  }
  function reset() {
    for (const [id, v] of carOf) { freeCar(v); carOf.delete(id) }
    for (const [id, m] of pedOf) { freePed(m); pedOf.delete(id) }
    for (const d of dying) freePed(d.m)
    dying.length = 0; downs.clear(); robDisc.visible = false
  }
  return { sync, reset, down: (id, vx, vz) => { if (pedOf.has(id)) downs.set(id, { vx: vx || 0, vz: vz || 0 }) }, crash: (e, mine) => cfx.crash(e, mine), carOf: (id) => carOf.get(id) || null, get zoom() { return zoom } }
}
