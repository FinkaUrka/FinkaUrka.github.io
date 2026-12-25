/*
 * genre-topdown-city-models.js: город с камерой из-за спины из настоящих моделей (golem-city@1, Kenney CC0; Дима
 * 28.11.2026: «все модельки жёстко видно, как они из фигурок слеплены»). Пришли модели — улица (genre-topdown-city-street.js)
 * прячет свои дома из квадов и мелочи из деталей и ставит модели; не пришли — остаётся как было.
 *
 *   pickHouses(cands, lotW, lotD, h, R, single)   // какие дома встанут на место плана (чистая, тесты)
 *   const M = cityModels(L, T, sim, { walls, night, touch, tree })   // после loadCityLib(): lib в o.lib
 *   M.houses()                // сетки кварталов, кольца и дальних высоток (квартал — один вызов отрисовки)
 *   M.props(list, instMat)    // мелочи улицы экземплярами по видам: { kind: InstancedMesh }
 *   M.car(car, color, variant) // машина: кузов и колёса (колёса крутит look3d-ride), как L.vehicle
 * Машины: запечённые модели golem-cars@1 (look3d-cars.js, по мотивам slop-newyork) — если загружены (o.cars);
 * иначе модели Kenney набора. Тип: bakedKindOf (полиция, такси, фургон/пикап, седан/SUV/минивэн, своя — O.car.model).
 *
 * Дом места плана (ширина lotW вдоль x, глубина lotD = 7 м): модель набора в масштабе по глубине, вдоль ширины
 * растянута не больше чем на 25 %; широкое место делится на два-три дома. Высота своя у модели (выбор ближе к высоте
 * места). Фасад к улице: южный ряд квартала смотрит на юг, северный на север. Стена (метка 1) в цвет стиля, стекло
 * (метка 3) ночью горит по окнам. Машина: длина и ширина машины игры (у набора кузов игрушечно широкий и высокий —
 * приводим к пропорциям настоящей), колёса круглые.
 */
import * as THREE from 'three'
import { mergeInto, tintSlot, lumOf } from './look3d-city-lib.js'
import { styleMaterial } from './look3d-parts.js'
import { rng } from './look3d-base.js'
import { carRide, carTemplate } from './look3d-cars.js'

const Y0 = 0.16
// Стены домов-моделей по стилю города: настоящая штукатурка и кирпич (у стиля фигур стены почти белые — дома набора
// с ними выходили одинаково белыми).
export const MODEL_WALLS = {
  modern: ['#c98f6a', '#e2d3b8', '#a85a44', '#d9c7a3', '#9fb0bf', '#e8e0d0', '#b99a7a', '#a9b89a'],
  vice: ['#ff9eb5', '#7fe0d2', '#ffe08a', '#c9a0ff', '#fff1e0', '#ffb98a', '#9fd9ff'],
  future: ['#3a4666', '#2f3a55', '#4a3f6e', '#33506b', '#5a6a8a', '#2a3148'],
}
// Реализм: стены домов [поверхность, тон] по месту.
export const REAL_WALLS = [['brick', '#8c5444'], ['concrete', '#8e8b86'], ['stone', '#b5a488'], ['brick', '#6f4a3c'], ['concrete', '#a9a49a'], ['paint', '#c2b8a6'], ['brick', '#9a6a52'], ['stone', '#9c9384']]
// Вид мелочи -> модели (чередуются по месту).
export const PROP_MODELS = {
  palm: ['palm', 'palm_short'], tree: ['tree', 'tree_oak'], lamp: ['lamp'], bench: ['bench'], bin: ['bin'], planter: ['planter'], pot: ['pot'],
  stall: ['stall_fruit', 'stall_flowers'], parasol: ['parasol'], dumpster: ['dumpster'], cone: ['cone'],
}
// Машина игры -> запечённый тип golem-cars@1 (own: model — тип, выбранный игрой для героя).
export function bakedKindOf(car, variant, model) {
  if (car.police) return 'police'
  if (car.own && model) return model
  if (car.kind === 'lorry') return car.model === 'firetruck' ? 'firetruck' : 'truck'
  if (variant === 'taxi') return 'taxi'
  const t = ((car.tone % 97) + 97) % 97
  if (car.kind === 'truck') return variant === 'van' || t % 2 ? 'van' : 'pickup'
  if (car.own) return 'sedan'
  return ['sedan', 'suv', 'sedan', 'minivan', 'suv'][t % 5]
}
// Машина игры -> модель набора: вид (car, truck) и вариант вида улицы.
export function carModelName(car, variant) {
  if (car.police) return 'police'
  if (variant === 'taxi') return 'taxi'
  if (car.kind === 'lorry') return 'truck'
  const t = ((car.tone % 97) + 97) % 97
  if (car.kind === 'truck') return variant === 'van' ? (t % 2 ? 'van' : 'delivery') : t % 3 === 0 ? 'delivery' : 'truck'
  if (variant === 'sport') return t % 2 ? 'sedan_sports' : 'hatchback'
  if (car.own) return 'sedan_sports'
  return ['sedan', 'suv', 'sedan', 'suv_luxury', 'hatchback'][t % 5]
}

/**
 * Дома на место: cands [{ name, w, d, h }] (метры модели), ширина и глубина места, желаемая высота h, R() зерно,
 * single — один дом (место с входом: вход посередине). -> [{ name, x, sx, u }] (x — середина куска от середины места).
 */
export function pickHouses(cands, lotW, lotD, h, R, single) {
  let best = null
  for (let n = 1; n <= (single ? 1 : 3); n++) {
    const pw = lotW / n, pieces = []
    let score = (n - 1) * 0.5, ok = true
    for (let k = 0; k < n; k++) {
      let pick = null, ps = 1e9
      for (const c of cands) {
        const u = lotD / c.d, f = pw / (c.w * u)
        if (f < 0.8 || f > 1.25) continue
        const s = Math.abs(Math.log(f)) * 2 + Math.abs(Math.log((c.h * u) / Math.max(3, h))) + R() * 0.7
        if (s < ps) { ps = s; pick = { name: c.name, x: -lotW / 2 + pw * (k + 0.5), sx: f, u } }
      }
      if (!pick) { ok = false; break }
      pieces.push(pick); score += ps
    }
    if (ok && (!best || score / n < best.score)) best = { pieces, score: score / n }
  }
  if (best) return best.pieces
  // Ничего не подошло: ближайший по пропорции растянут как есть.
  let c0 = cands[0], f0 = 1e9
  for (const c of cands) { const f = Math.abs(Math.log(lotW / (c.w * (lotD / c.d)))); if (f < f0) { f0 = f; c0 = c } }
  const u = lotD / c0.d
  return [{ name: c0.name, x: 0, sx: lotW / (c0.w * u), u }]
}

export function cityModels(L, T, sim, o) {
  const lib = o.lib, c = sim.layout.city, night = !!o.night, look = L.look, R = rng(T.seed * 977 + 31)
  const mat = styleMaterial(look)
  const cands = lib.names('houses').map((name) => { const i = lib.info(name); return { name, w: i.size[0], d: i.size[2], h: i.size[1] } })
  // Реализм (style: 'real'): стены настоящими поверхностями (кирпич, бетон, песчаник, штукатурка) приглушённых тонов,
  // стёкла тёмные, наличники и крыши бетоном; мелочи без мультяшной белизны (look3d-real.js, атрибут surf склейки).
  const RL = L.real || null
  const walls = RL ? REAL_WALLS.map((w) => w[1]) : MODEL_WALLS[o.style] || o.walls
  const wallSurf = (tone) => (RL ? RL.surfOf(REAL_WALLS[((tone % REAL_WALLS.length) + REAL_WALLS.length) % REAL_WALLS.length][0]) : 0)
  const GLASS = new THREE.Color('#26303a')
  const wallC = (tone) => new THREE.Color(walls[((tone % walls.length) + walls.length) % walls.length])
  const LIT = ['#ffcf8a', '#ffe2b0', '#bfe6ff', '#ffd9a0'].map((h) => new THREE.Color(h)), DARKGLASS = new THREE.Color('#1a2030')
  const hash = (a, b, d) => { let h = (a * 374761393 + b * 668265263 + d * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
  const DIM = night ? 0.55 : 1

  // Кусок дома -> запись склейки: матрица и перекраска.
  function piece(list, name, x, z, ry, sx, u, tone, id) {
    const geo = lib.geo(name), info = lib.info(name)
    if (!geo) return
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, Y0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx * u, u, u))
    const tint = wallC(tone), ml = info.lum || lumOf(info.main)
    list.push({
      geo, m,
      color(i, slot, rgb, px, py, pz) {
        if (slot === 1) { const l = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / ml; rgb[0] = tint.r * l; rgb[1] = tint.g * l; rgb[2] = tint.b * l }
        if (slot === 3 && RL && !night) { rgb[0] = GLASS.r; rgb[1] = GLASS.g; rgb[2] = GLASS.b; return }
        if (slot === 3 && night) {
          const on = hash(Math.floor(px / 1.7) + id, Math.floor(py / 1.45), Math.floor(pz / 1.7)) < 0.42, cc = on ? LIT[Math.floor(hash(id, py | 0, 7) * LIT.length)] : DARKGLASS
          rgb[0] = cc.r; rgb[1] = cc.g; rgb[2] = cc.b
          return
        }
        rgb[0] *= DIM; rgb[1] *= DIM; rgb[2] *= DIM
      },
      surf: RL ? (slot) => (slot === 1 ? wallSurf(tone) : slot === 3 ? 0 : 1) : null,
      glow: night ? (slot, px, py, pz) => (slot === 3 && hash(Math.floor(px / 1.7) + id, Math.floor(py / 1.45), Math.floor(pz / 1.7)) < 0.42 ? 1 : 0) : null,
    })
  }
  const meshOf = (list, cast = true) => {
    if (!list.length) return null
    const m = new THREE.Mesh(mergeInto(list), mat)
    m.castShadow = cast && !o.touch; m.receiveShadow = true
    return m
  }

  function houses() {
    const out = []
    let id = 1
    // Кварталы: место плана -> один-три дома набора.
    for (const b of c.blocks) {
      if (!b.lots.length) continue
      const list = []
      for (const l of b.lots) {
        const ry = l.row ? 0 : Math.PI, s = l.row ? 1 : -1
        const pcs = pickHouses(cands, l.hw * 2, l.hd * 2, l.h, R, !!l.place)
        for (const p of pcs) piece(list, p.name, l.x + p.x * s, l.z, ry, p.sx, p.u, l.tone + Math.floor(R() * 8), id++)
      }
      const m = meshOf(list)
      if (m) out.push(m)
    }
    // Кольцо домов за краем города: по стороне, кусками (вне кадра кусок не рисуется).
    const W = c.W, D = c.D, off = 3.2, dep = 9
    const ring = (x0, z0, x1, z1, nx, nz) => {
      const len = Math.hypot(x1 - x0, z1 - z0), along = Math.abs(x1 - x0) > Math.abs(z1 - z0), ux = along ? Math.sign(x1 - x0) : 0, uz = along ? 0 : Math.sign(z1 - z0)
      let s = 0, list = []
      // Фасад к городу: нормаль наружу (nx, nz) -> дом смотрит внутрь.
      const ry = Math.atan2(-nx, -nz)
      while (s < len - 4) {
        const w = Math.min(len - s, 9 + Math.floor(R() * 3) * 3), cx = x0 + ux * (s + w / 2) + nx * (dep / 2), cz = z0 + uz * (s + w / 2) + nz * (dep / 2)
        for (const p of pickHouses(cands, w, dep, 9 + R() * 12, R, false)) piece(list, p.name, cx + ux * p.x, cz + uz * p.x, ry, p.sx, p.u, Math.floor(R() * 5), id++)
        s += w
        if (list.length >= 6) { out.push(meshOf(list)); list = [] }
      }
      if (list.length) out.push(meshOf(list))
    }
    if (!c.sea) ring(-W - off - 9, -D - off, W + off + 9, -D - off, 0, -1)
    ring(-W - off - 9, D + off, W + off + 9, D + off, 0, 1)
    ring(-W - off, -D - (c.sea ? 0 : off), -W - off, D + off, -1, 0)
    ring(W + off, -D - (c.sea ? 0 : off), W + off, D + off, 1, 0)
    // Дальние высотки за кольцом (силуэт города над крышами), с моря их нет.
    const fars = lib.names('far')
    if (fars.length) {
      const list = [], gap = 26
      const sky = (x0, z0, x1, z1, nx, nz) => {
        const len = Math.hypot(x1 - x0, z1 - z0), ux = Math.sign(x1 - x0), uz = Math.sign(z1 - z0)
        for (let s = 0; s < len; s += 13 + R() * 8) {
          const name = fars[Math.floor(R() * fars.length)], k = 0.55 + R() * 0.5, d = gap + R() * 14
          piece(list, name, x0 + ux * s + nx * d, z0 + uz * s + nz * d, Math.floor(R() * 4) * Math.PI / 2, 1, k, Math.floor(R() * 5), id++)
        }
      }
      if (!c.sea) sky(-W - 40, -D, W + 40, -D, 0, -1)
      sky(-W - 40, D, W + 40, D, 0, 1); sky(-W, -D - 30, -W, D + 30, -1, 0); sky(W, -D - 30, W, D + 30, 1, 0)
      const m = meshOf(list, false)
      if (m) out.push(m)
    }
    return out.filter(Boolean)
  }

  // ---------- мелочи ----------
  function props(list, instMat) {
    const by = {}
    list.forEach((p, i) => {
      const names = PROP_MODELS[p.kind]
      if (!names) return
      const name = names[i % names.length]
      if (!lib.geo(name)) return
      ;(by[name] = by[name] || []).push([p.x, p.z, p.kind === 'palm' || p.kind === 'tree' ? 0.85 + hash(i, 3, 5) * 0.35 : 1, p.ry || 0])
    })
    const out = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    for (const [name, arr] of Object.entries(by)) {
      let g = lib.geo(name)
      if (night || RL) {
        g = g.clone()
        const C = g.attributes.color.array.slice()
        for (let k = 0; k < C.length; k += 3) {
          // Реализм: краски мелочей приглушены, белое (столбы фонарей, урны) — серый металл.
          if (RL) { const l = 0.2126 * C[k] + 0.7152 * C[k + 1] + 0.0722 * C[k + 2], top = l > 0.55 ? 0.38 / l : 1; for (let j = 0; j < 3; j++) C[k + j] = (C[k + j] + (l - C[k + j]) * 0.4) * top }
          if (night) for (let j = 0; j < 3; j++) C[k + j] *= 0.6
        }
        g.setAttribute('color', new THREE.BufferAttribute(C, 3))
      }
      const im = new THREE.InstancedMesh(g, instMat(mat), arr.length)
      arr.forEach(([x, z, k, ry], i) => im.setMatrixAt(i, m4.compose(at.set(x, Y0, z), q.setFromAxisAngle(up, ry), s.setScalar(k))))
      im.castShadow = !o.touch && name !== 'cone'; im.receiveShadow = false
      im.userData.list = arr
      out[name] = im
    }
    return out
  }

  // ---------- машины ----------
  const tinted = new Map()
  const bodyGeo = (name, color, dead) => {
    const key = name + '|' + color + (dead ? 'x' : '')
    if (tinted.has(key)) return tinted.get(key)
    const info = lib.info(name)
    let g = info.main && color && !dead ? tintSlot(lib.geo(name), new THREE.Color(color), info.lum || lumOf(info.main)) : lib.geo(name).clone()
    if (dead) { const C = g.attributes.color.array; for (let k = 0; k < C.length; k++) C[k] *= 0.12 }
    tinted.set(key, g)
    return g
  }
  // Размер машины игры: car { kind, hl, hw }. -> Group как у L.vehicle (userData.ride: body, wheels, ...).
  // Запечённая машина: один размер (по длине машины игры), колёса как у L.vehicle; фары-накладки видны только ночью.
  function bakedCar(spec, color, variant) {
    const kind = bakedKindOf(spec, variant, o.carModel)
    if (!carTemplate(kind)) return null
    return carRide(kind, { length: 2 * (spec.hl || 2.35) - 0.1, color, night, touch: o.touch, dead: spec.dead, police: spec.police, truck: spec.kind !== 'car' })
  }
  function car(spec, color, variant) {
    if (o.cars) { const b = bakedCar(spec, color, variant); if (b) return b }
    const name = carModelName(spec, variant), info = lib.info(name), geo = lib.geo(name)
    if (!info || !geo) return null
    const len = 2 * (spec.hl || 2.35) - 0.1, wid = 2 * (spec.hw || 1.1) - 0.25
    const sz = len / info.size[2], sx = wid / info.size[0], sy = Math.min(sz, (sx + sz) / 2 * 0.9)
    const root = new THREE.Group(), body = new THREE.Group()
    const bm = new THREE.Mesh(bodyGeo(name, color, spec.dead), mat)
    bm.scale.set(sx, sy, sz); bm.rotation.y = Math.PI
    bm.castShadow = !o.touch
    body.add(bm); root.add(body)
    const wheels = []
    const wg = lib.wheel(name), W = info.wheels
    if (wg && W) {
      const wk = Math.min(sy, sz)
      for (const [x, y, z, ry] of W.at) {
        const pivot = new THREE.Group()
        // Модель смотрит в +z, машина игры в -z: место колеса развёрнуто на пол-оборота.
        pivot.position.set(-x * sx, W.r * wk, -z * sz)
        const wm = new THREE.Mesh(wg, mat)
        wm.rotation.set(0, ry + Math.PI, 0); wm.scale.setScalar(wk)
        // Запаска на корме (у suv выше колёс): стоит на месте с кузовом, не крутится и не рулит.
        if (y > W.r * 1.6) { pivot.position.y = y * sy; pivot.add(wm); body.add(pivot); continue }
        pivot.add(wm); root.add(pivot)
        wheels.push({ pivot, mesh: wm, front: z > 0, r: W.r * wk })
      }
    }
    root.userData.kind = 'vehicle'
    root.userData.model = name
    root.userData.roof = info.size[1] * sy
    root.userData.ride = { kind: spec.kind !== 'car' ? 'truck' : 'car', body, lean: body, wheels, driver: null, bike: false, exhaust: [], rear: [], speed: 0, steer: 0, roll: 0, pitch: 0, spin: 0, t: Math.random() * 9, prev: null, yaw: 0 }
    return root
  }

  return { houses, props, car, material: mat }
}
