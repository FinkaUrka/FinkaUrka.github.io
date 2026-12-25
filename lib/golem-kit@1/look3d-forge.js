/*
 * look3d-forge.js: «кузница» — техника и предметы, собранные кодом, когда в библиотеке моделей нет подходящей
 * (Дима 28.11.2026: «научим агента так же делать»). Готовые постройки и кирпичики для своих. Приёмы — по мотивам
 * Lumina Fighter Jets / Zombies (luminabench.com, с разрешения автора): форма из профилей, краска на холсте
 * с рельефом и шероховатостью, подвижные части на шарнирах.
 *
 *   import { forge } from '/lib/golem-kit@1/look3d-forge.js'
 *   const F = forge(L)                            // L из look3d (нужны L.THREE и L.scene)
 *   const tank = F.tank({ camo: 'forest' })       // { root, update(dt, {speed, turn, turretYaw, gunPitch}), fire(), setCamo, size }
 *   // F.tank({ kind: 'light' | 'medium' | 'heavy' | 'destroyer', seed, camo: ['#d9772b', '#b85f1f'], shape }) — свой силуэт
 *   // у вида, зерно меняет пропорции и мелочи; без kind — прежний танк как был (подробности в look3d-tank.js)
 *   const plane = F.plane({ kind: 'jet' | 'prop' | 'heli' | 'ship' | 'creature', seed, camo, color, accent, style, quality }) // look3d-plane.js: { root, set(c), stores(n), muzzles, hard, exhaust, tips, eye, size, dispose }
 *   const car = F.car({ kind: 'taxi' })           // { root, ready, update(dt, {speed, steer, brake, night}), setColor, setLights }
 *   // F.car — запечённые модели golem-cars@1 (look3d-cars.js, по мотивам slop-newyork): возвращается сразу пустая группа,
 *   // модель докладывается в неё после загрузки (car.ready — обещание); прежняя проба кодом осталась кирпичиками F.loft, F.wheel.
 *   // кирпичики: F.profile, F.plate, F.loft, F.wheel, F.paint, F.mesh, F.group; F.cell(geo, color) — деталь на палитре мира
 *   // F.plating(L.parts.material, { scale: 1.6 }) — броня панелями (швы, фаски, заклёпки, решётки) поверх материала
 *   // стиля, без uv, узор едет с деталью и у InstancedMesh (look3d-forge-plate.js, Last Beacon 01.12.2026)
 *
 * Оси: нос в −z, y вверх, метры, низ на y = 0. Свой объект — одна группа (F.group), детали F.mesh(geo, mat, x, y, z, parent).
 */
import { buildTank, profileExtrude, plateExtrude, paintArmor, setRepeat, CAMO } from './look3d-tank.js'
import { loft, wheel, T } from './look3d-car.js'
import { loadCarType, car as bakedCar, CAR_KINDS, MADE_RE } from './look3d-cars.js'
import { platingMaterial } from './look3d-forge-plate.js'
import { cellMesh } from './look3d-palette.js'
import { makePlane } from './look3d-plane.js'

export function forge(L) {
  const THREE = L.THREE || L
  const scene = L.scene || null
  const hasDoc = typeof document !== 'undefined'
  const cache = new Map()

  /** Материалы по названию: краска брони (камуфляж или свои цвета), автоэмаль, металл, резина, стекло, хром, фара, огонь. */
  function paint(kind = 'metal', o = {}) {
    const key = kind + JSON.stringify(o)
    if (cache.has(key)) return cache.get(key)
    let m
    if (kind === 'armor') {
      m = new THREE.MeshStandardMaterial({ color: hasDoc ? '#ffffff' : (Array.isArray(o.colors) ? o.colors[0] : (CAMO[o.camo] || CAMO.desert)[0]), roughness: 1, metalness: 0.32 })
      if (hasDoc) { const tex = paintArmor(THREE, o.colors || o.camo || 'desert', o.seed ?? 7); setRepeat(tex, o.repeat ?? 0.26); Object.assign(m, tex); m.normalScale = new THREE.Vector2(0.9, 0.9) }
    } else if (kind === 'carpaint') m = new THREE.MeshPhysicalMaterial({ color: o.color || '#c81d25', metalness: o.metalness ?? 0.6, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04 })
    else if (kind === 'rubber') m = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.93 })
    else if (kind === 'glass') m = new THREE.MeshPhysicalMaterial({ color: o.color || '#0f171e', metalness: 0.2, roughness: 0.04, clearcoat: 1 })
    else if (kind === 'chrome') m = new THREE.MeshStandardMaterial({ color: '#e2e5e8', roughness: 0.1, metalness: 1 })
    else if (kind === 'lamp') m = new THREE.MeshStandardMaterial({ color: o.color || '#fff3d0', emissive: o.color || '#ffe9b0', emissiveIntensity: o.glow ?? 1.5, roughness: 0.3 })
    else if (kind === 'dark') m = new THREE.MeshStandardMaterial({ color: o.color || '#2b2926', roughness: 0.78, metalness: 0.45 })
    else m = new THREE.MeshStandardMaterial({ color: o.color || '#6c6a66', roughness: o.roughness ?? 0.45, metalness: o.metalness ?? 0.8 })
    cache.set(key, m)
    return m
  }

  const group = (parent) => { const g = new THREE.Group(); if (parent) parent.add(g); return g }
  function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? paint(mat) : mat)
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
    if (parent) parent.add(m)
    return m
  }

  /** Профиль сбоку [[z, y], …] (нос в −z), вытянутый по ширине: корпус, кабина, кузов, крыло. */
  const profile = (pts, width, bevel = 0.03) => profileExtrude(THREE, pts, width, bevel)
  /** Контур сверху [[x, f], …] (f вперёд), вытянутый вверх: башня, платформа, палуба. */
  const plate = (pts, height, bevel = 0.04) => plateExtrude(THREE, pts, height, bevel)
  /**
   * Гладкое тело по сечениям: таблицы [[z, значение], …] низа (bot), верха (top) и полуширины (hw); round — квадратность
   * сечения (2 — эллипс, 4–8 — скруглённый прямоугольник), tumble — сужение кверху. Для фюзеляжа, ракеты, лодки, капсулы.
   */
  function loftBody({ z0, z1, bot, top, hw, round = 4, tumble = 0.1, steps = 48, ring = 32 }) {
    return loft(THREE, z0, z1, steps, ring, (z) => {
      const b = T(bot, z), t = T(top, z)
      return { cy: (t + b) / 2, hh: Math.max(0.01, (t - b) / 2), hw: T(hw, z), tumble }
    }, () => 0, round)
  }
  /** Колесо (ось X): { root, spin } — крутите spin.rotation.x. */
  function wheelPart({ r = 0.35, w = 0.25, sport = false } = {}) {
    const mats = { tire: paint('rubber'), rim: paint('metal', { color: sport ? '#2b2d30' : '#c9cdd1', roughness: 0.25, metalness: 0.9 }), rimDark: paint('dark'), disc: paint('metal', { color: '#8a8b8d' }), caliper: paint('metal', { color: '#d4241c', roughness: 0.35, metalness: 0.2 }) }
    const wh = wheel(THREE, r, w, sport, mats)
    return { root: wh.g, spin: wh.spin }
  }

  /** Готовые постройки: эффекты (дым, пыль) сами ложатся в сцену L.scene. */
  function tank(o = {}) {
    const t = buildTank(THREE, o)
    if (scene) scene.add(t.fx)
    return t
  }
  /** Машина из запечённых моделей: группа сразу, модель — после загрузки (ready). Неизвестный тип → sedan. */
  function car(o = {}) {
    // прежние восемь типов или своя машина игры от make_car ('m' + 12 знаков). Новые типы 30.11 (coupe, truck…) здесь
    // нарочно не берутся: в опубликованных играх неизвестный тип давал седан, грузовик на его месте сломал бы вид
    const kind = CAR_KINDS.includes(o.kind) || MADE_RE.test(String(o.kind || '')) ? o.kind : 'sedan'
    const root = new THREE.Group()
    root.name = 'car_' + kind
    let c = null, color = o.color, lights = false
    const api = {
      root, kind,
      get model() { return c },
      update(dt, u = {}) { if (c) c.update(dt, { ...u, night: u.night ?? lights }) },
      setColor(v) { color = v; if (c) c.setColor(v) },
      setLights(on) { lights = !!on; if (c) c.setLights(lights) },
    }
    api.ready = loadCarType(L, kind).then(() => {
      c = bakedCar(kind, { color, lights: o.lights !== false })
      if (!c) return null
      root.add(c.root)
      c.setLights(lights)
      return api
    })
    return api
  }

  /** Летающая машина кодом (look3d-plane.js): истребитель, винтовой, вертолёт, звездолёт, дракон; нос в −z, метры. */
  function plane(o = {}) { return makePlane({ ...o }, THREE) }

  /** Броня панелями поверх материала стиля (look3d-forge-plate.js): копия base, общая на одни и те же настройки. */
  function plating(base, o = {}) {
    const key = 'plating' + (base && base.uuid) + JSON.stringify({ ...o, texture: o.texture ? o.texture.uuid : undefined })
    if (!cache.has(key)) cache.set(key, platingMaterial(THREE, base, o))
    return cache.get(key)
  }

  /** Деталь на палитре мира (look3d-palette.js): F.cell(geo, '#c8a060', x, y, z, parent) — цвет клеткой, материал один на мир. */
  function cell(geo, color, x = 0, y = 0, z = 0, parent) { const m = cellMesh(L, geo, color); m.position.set(x, y, z); if (parent) parent.add(m); return m }

  return { tank, car, plane, profile, plate, loft: loftBody, wheel: wheelPart, paint, mesh, group, plating, cell, THREE }
}
