/*
 * look3d-cars.js: запечённые машины (папка golem-cars@1 рядом с набором; по мотивам slop-newyork, Mr.doob, MIT,
 * с разрешения автора). Только загрузка готовых .glb — генератора здесь нет (он в закрытой части сайта).
 *
 *   import { loadCarType, car, carFleet, CAR_KINDS } from '/lib/golem-kit@1/look3d-cars.js'
 *   await loadCarType(L, 'taxi')                   // шаблон (null, если папки нет); один раз на тип
 *   const c = car('taxi', { color: '#f2b40f', lights: true })   // одна машина для героя
 *   scene.add(c.root); c.update(dt, { speed, steer, brake, night, blink })   // м/с, руль −1..1 (+ вправо), 0..1, bool, 'l'|'r'|'both'
 *   c.setColor('#2a6fdb')
 *   const F = carFleet('sedan', 40)                // поток: каждая часть — один InstancedMesh на все машины
 *   scene.add(F.root); F.set(i, x, z, yaw, '#c03030'); F.hide(i); F.setNight(true); F.commit()
 *   carsOn(look)                                   // брать ли эти машины в стиле (toon lowpoly minimal anime real retro); ?gcars=0 — прежние
 *   await loadCarTypes(L, ['sedan', 'suv'])         // несколько типов разом: true, если пришёл хоть один
 *   const v = carRide('sedan', { length: 4.3, color })  // Group как у L.vehicle (userData.ride: колёса, крен) под размер машины игры
 * Типы: sedan, taxi, police, suv, pickup, van, minivan, bus; ещё coupe, sports, hatchback, limo, retro, jeep, buggy, truck,
 * ambulance, firetruck (CAR_KINDS_MORE). Своя машина игры (make_car): kind = 'm' + 12 знаков, файл made/<kind>.glb.
 * Нос в −z, колёса на y = 0, метры.
 * Узлы модели: body (краска), trim, lamp_head, lamp_brake, lamp_turn_l/_r, lamp_sign, lamp_bar_red/_blue,
 * wheel_fl/fr/rl/rr (поворот руля — rotation.y узла, вращение — rotation.x его ребёнка; у грузовика и пожарной задние
 * колёса сдвоенные: ребёнок — группа tyre_rl / tyre_rr с двумя шинами).
 */
export const CARS_DIR = 'golem-cars@1'
export const CAR_KINDS = ['sedan', 'taxi', 'police', 'suv', 'pickup', 'van', 'minivan', 'bus']
// Ещё типы (30.11): купе, спорткар, хэтчбек, лимузин, ретро, джип, багги, грузовик, скорая, пожарная.
export const CAR_KINDS_MORE = ['coupe', 'sports', 'hatchback', 'limo', 'retro', 'jeep', 'buggy', 'truck', 'ambulance', 'firetruck']
export const CAR_KINDS_ALL = CAR_KINDS.concat(CAR_KINDS_MORE)
// Своя машина игры от инструмента make_car: 'm' + 12 знаков, файл made/<id>.glb рядом с типами.
export const MADE_RE = /^m[0-9a-f]{12}$/
// Поток и легковые игры: без автобуса (он длиннее машины игры вдвое; только стоит у обочины, где влезает).
export const CAR_TRAFFIC = ['sedan', 'suv', 'minivan', 'taxi', 'police', 'pickup', 'van']
// Стили со своими машинами: neon — светящиеся контуры кузова набора, voxel — кубики (по снимкам прежние лучше).
export const CAR_STYLES_OFF = ['neon', 'voxel']
const urlOff = () => { try { return /[?&]gcars=0(&|$)/.test(String(globalThis.location && globalThis.location.search || '')) } catch (_) { return false } }
/** Брать ли машины Mr.doob: стиль не из CAR_STYLES_OFF и нет ?gcars=0 в адресе (стенд А/Б, запасной путь). */
export function carsOn(look, o = {}) {
  if (o.off || urlOff()) return false
  try { if (/[?&]gcars=1(&|$)/.test(String(globalThis.location && globalThis.location.search || ''))) return true } catch (_) {}
  const st = look && (look.style || look)
  return !CAR_STYLES_OFF.includes(st)
}

const gltfModule = () => import('three/addons/loaders/GLTFLoader.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/loaders/GLTFLoader.js', import.meta.url).href))
const held = (p) => (globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p)

/** Адрес папки машин: рядом с golem-kit@1 (lib/golem-cars@1/) или lib/ у страницы (архив игры). */
export function carsBase(here, doc) {
  const u = String(here || '').replace(/[?#].*$/, '')
  if (/\/golem-kit@[^/]+\/[^/]*$/.test(u)) return new URL('../' + CARS_DIR + '/', u).href
  try { return new URL('lib/' + CARS_DIR + '/', doc && doc.baseURI).href } catch (_) { return null }
}

let THREE = null, manP = null, Lref = null, envTex = null
const tpls = new Map(), loading = new Map()

/** Манифест папки (типы, размеры, колёса, фары) или null. */
export function loadCarsManifest(o = {}) {
  if (manP) return manP
  const base = o.base || carsBase(import.meta.url, typeof document !== 'undefined' ? document : null)
  manP = !base || typeof fetch !== 'function' ? Promise.resolve(null)
    : fetch(base + 'manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => (m ? { ...m, base } : null)).catch(() => null)
  return manP
}

// Краска поверх светлой текстуры: map — цвет при белой краске, R карты шероховатости — доля краски.
// Итог = map + доля * (краска * поправка − 1); у экземпляров краска — instanceColor, в пачке (look3d-multibatch) — цвет копии.
export function paintPatch(m, color) {
  m.userData.paint = { value: new THREE.Color(color || '#ffffff') }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = m.userData.paint
    sh.fragmentShader = 'uniform vec3 uPaint;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_ROUGHNESSMAP
  float pk = texture2D( roughnessMap, vRoughnessMapUv ).r;
#ifdef USE_COLOR
  vec3 pc = uPaint * vColor.rgb;
#else
  vec3 pc = uPaint;
#endif
  float pl = dot( pc, vec3( 0.299, 0.587, 0.114 ) );
  float wc = mix( 0.98, 0.84, smoothstep( 0.6, 0.92, pl ) ) / 0.84;
  diffuseColor.rgb = max( diffuseColor.rgb + pk * ( pc * wc - 1.0 ), vec3( 0.0 ) );
#endif`)
  }
  m.customProgramCacheKey = () => 'golem-car-paint'
  m.needsUpdate = true
}

/** Загрузить тип машины: шаблон { kind, info, scene } или null (папки нет / сеть). */
export function loadCarType(L, kind) {
  THREE = THREE || L.THREE || L
  if (L && L.scene) Lref = L
  if (tpls.has(kind)) return Promise.resolve(tpls.get(kind))
  if (loading.has(kind)) return loading.get(kind)
  const p = held((async () => {
    try {
      const man = await loadCarsManifest()
      // Своя машина игры (инструмент make_car): made/<id>.glb, её запись — в extras корневого узла
      const made = MADE_RE.test(kind)
      let info = made ? null : man && man.kinds && man.kinds[kind]
      if (!info && !made) return null
      const base = (man && man.base) || carsBase(import.meta.url, typeof document !== 'undefined' ? document : null)
      if (!base) return null
      const { GLTFLoader } = await gltfModule()
      const g = await new GLTFLoader().loadAsync(base + (made ? 'made/' + kind + '.glb' : info.file))
      if (made) {
        g.scene.traverse((n) => { if (!info && n.userData && n.userData.golemCar) info = n.userData.golemCar })
        if (!info) return null
      }
      g.scene.traverse((n) => {
        if (!n.isMesh) return
        n.castShadow = true
        if (n.material.name === 'paint') paintPatch(n.material, info.paint)
      })
      const tpl = { kind, info, scene: g.scene }
      tpls.set(kind, tpl)
      return tpl
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('golem-cars: машина ' + kind + ' не загрузилась', e && e.message ? e.message : e)
      return null
    }
  })())
  loading.set(kind, p)
  return p
}
export const carTemplate = (kind) => tpls.get(kind) || null
/**
 * Машины у обочины и на стоянках (предметы улиц): list [{ kind, x, z, y?, a (поворот), color?, s? }] — один carFleet
 * на тип (один вызов отрисовки на часть модели). o: { parent, night, shadows, turn (добавка к повороту: у моделей
 * Kenney нос в +z), fallback(items) — тип не загрузился }. Днём без стёкол фар (вызовы отрисовки). Промис со списком потоков.
 */
export function parkCars(L, list, o = {}) {
  const by = new Map()
  for (const c of list) { if (!by.has(c.kind)) by.set(c.kind, []); by.get(c.kind).push(c) }
  // maxKinds (телефон): лишние типы садятся в самые частые — каждый тип это свои вызовы отрисовки.
  if (o.maxKinds && by.size > o.maxKinds) {
    const order = [...by].sort((a, b) => b[1].length - a[1].length), keep = order.slice(0, o.maxKinds)
    order.slice(o.maxKinds).forEach(([, items], i) => keep[i % keep.length][1].push(...items.map((c) => ({ ...c, kind: keep[i % keep.length][0] }))))
    by.clear(); for (const [k, v] of keep) by.set(k, v)
  }
  return Promise.all([...by].map(async ([kind, items]) => {
    const tpl = await loadCarType(L, kind)
    const F = tpl && carFleet(kind, items.length, { shadows: o.shadows, lamps: !!o.night, cheap: o.cheap })
    if (!F) { if (o.fallback) o.fallback(items); return null }
    items.forEach((c, i) => F.set(i, c.x, c.z, (c.a || 0) + (o.turn || 0), c.color, c.y || 0, c.s || 1))
    if (o.night) F.setNight(true)
    F.commit()
    ;(o.parent || L.scene).add(F.root)
    return F
  }))
}
// Машины моделей Kenney (имена предметов улиц движков) -> типы Mr.doob.
export const KENNEY_CAR = { sedan: 'sedan', hatchback: 'minivan', suv: 'suv', van: 'van', taxi: 'taxi', police: 'police', 'sedan-sports': 'sedan', 'suv-luxury': 'suv', truck: 'pickup', 'delivery': 'van', ambulance: 'van', firetruck: 'van', 'race': 'sedan', 'race-future': 'sedan', 'garbage-truck': 'van', 'tractor': null }
export async function loadCarTypes(L, kinds) {
  const got = await Promise.all(kinds.map((k) => loadCarType(L, k)))
  return got.some(Boolean)
}

/**
 * Машина как у L.vehicle (look3d-ride.js): Group > масштаб под длину машины игры > кузов и колёса; userData.ride
 * с колёсами (руль rotation.y, вращение rotation.x ребёнка), кузов для крена — L.animate крутит и кренит сам.
 * o: { length (м, по умолчанию своя), color, night, touch (телефон: без своей тени и лака), dead (остов), police, truck }.
 * null, если тип не загружен.
 */
export function carRide(kind, o = {}) {
  const c = car(kind, { color: o.dead ? '#141414' : o.color || undefined, cheap: !!o.touch })
  if (!c) return null
  const k = (o.length || c.info.size[2]) / c.info.size[2]
  const root = new THREE.Group(), S = new THREE.Group(), body = new THREE.Group()
  S.scale.setScalar(k); root.add(S); S.add(body)
  for (const n of c.root.children.slice()) if (!/^wheel_/.test(n.name)) body.add(n)
  const wheels = []
  for (const w of c.wheels) { S.add(w.pivot); wheels.push({ pivot: w.pivot, mesh: w.spin, front: w.front, r: c.info.wheelR * k }) }
  const night = !!o.night
  c.update(0, { night, siren: false })
  root.traverse((n) => {
    if (!n.isMesh) return
    n.castShadow = !o.touch && !/^lamp_|^trim/.test(n.name)
    if (/^lamp_(head|brake|turn)/.test(n.name)) n.visible = night && !o.dead
    if (o.dead && n.material && n.material.name === 'paint') n.material.color.setScalar(0.25)
  })
  if (o.police && !o.dead) for (const nm of ['lamp_bar_red', 'lamp_bar_blue']) { const m = root.getObjectByName(nm); if (m) m.material.emissiveIntensity = 3 }
  const [, h, len] = c.info.size
  root.name = 'ride_' + kind
  root.userData.kind = 'vehicle'
  root.userData.model = kind
  root.userData.baked = true
  root.userData.roof = h * k
  root.userData.car = c
  root.userData.ride = {
    kind: o.truck ? 'truck' : 'car', body, lean: body, wheels, driver: null, bike: false,
    exhaust: [{ at: new THREE.Vector3(0.45 * k, 0.32 * k, len / 2 * k), dir: new THREE.Vector3(0, 0, 1) }],
    rear: wheels.filter((w) => !w.front).map((w) => new THREE.Vector3(w.pivot.position.x * k, 0.08, w.pivot.position.z * k)),
    speed: 0, steer: 0, roll: 0, pitch: 0, spin: 0, t: Math.random() * 9, prev: null, yaw: 0,
  }
  return root
}

/** Типы потока города (и тип героя model): true, если пришёл хоть один. */
export async function loadCityCars(L, model) {
  const kinds = CAR_TRAFFIC.slice()
  if (model && !kinds.includes(model) && CAR_KINDS.includes(model)) kinds.push(model)
  const got = await Promise.all(kinds.map((k) => loadCarType(L, k)))
  return got.some(Boolean)
}

// Отражения лака и стекла, если у сцены своего окружения нет: маленькое небо-градиент с «домами» у горизонта
function envFor() {
  if (envTex !== null) return envTex || null
  envTex = false
  const r = Lref && Lref.renderer
  if (!r || !THREE.PMREMGenerator || (Lref.scene && Lref.scene.environment)) return null
  try {
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 24, 12), pos = g.attributes.position, col = []
    const T = new THREE.Color('#5f88b8'), H = new THREE.Color('#dfe5ea'), D = new THREE.Color('#4d5054')
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50, c = y > 0 ? H.clone().lerp(T, Math.pow(y, 0.55)) : H.clone().lerp(D, Math.min(1, -y * 4)); col.push(c.r, c.g, c.b) }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, h = 6 + ((i * 37) % 9), b = new THREE.Mesh(new THREE.BoxGeometry(7, h, 1), new THREE.MeshBasicMaterial({ color: '#7d8794' }))
      b.position.set(Math.cos(a) * 30, h / 2 - 1, Math.sin(a) * 30); b.lookAt(0, h / 2 - 1, 0); s.add(b)
    }
    const pm = new THREE.PMREMGenerator(r)
    envTex = pm.fromScene(s, 0.03).texture
    pm.dispose()
  } catch (_) { envTex = false }
  return envTex || null
}
function withEnv(m) {
  const e = envFor()
  if (e && !m.envMap) { m.envMap = e; m.envMapIntensity = m.name === 'paint' ? 0.9 : 0.6; m.needsUpdate = true }
}

/** Свой шаблон из уже разобранной сцены .glb и записи манифеста (тесты, игры со своим загрузчиком). */
export function useCarTemplate(L, kind, scene, info) {
  THREE = THREE || L.THREE || L
  scene.traverse((n) => { if (n.isMesh && n.material && n.material.name === 'paint') paintPatch(n.material, info.paint) })
  const tpl = { kind, info, scene }
  tpls.set(kind, tpl)
  return tpl
}

const LAMP = { lamp_head: [0.3, 1], lamp_brake: [0.12, 0.4], lamp_sign: [0.35, 1] }

/**
 * Одна машина из загруженного шаблона: { root, wheels, update(dt, o), setColor(c), setLights(on), info } или null.
 * o.lights: две фары-прожектора ночью (дорого: только для героя); o.cheap: краска без лака (телефон).
 */
export function car(kind, o = {}) {
  const tpl = tpls.get(kind)
  if (!tpl) return null
  const root = tpl.scene.clone(true)
  root.name = 'car_' + kind
  const mats = {}
  root.traverse((n) => {
    if (!n.isMesh) return
    // Свои у машины только краска и фары (цвет, свечение); стёкла, отделка и колёса общие с шаблоном: меньше смен материала.
    if (n.material.name === 'paint' || /^lamp_/.test(n.material.name)) n.material = n.material.clone()
    // cheap (телефон): краска без второго слоя лака — MeshStandardMaterial с теми же картами
    if (o.cheap && n.material.name === 'paint') {
      const src = n.material
      n.material = new THREE.MeshStandardMaterial({ name: 'paint', map: src.map, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, roughness: 1, metalness: 0.85 })
    }
    if (n.material.name === 'paint') paintPatch(n.material, o.color || tpl.info.paint)
    if (n.material.name === 'paint' || n.material.name === 'wheel') withEnv(n.material)
    mats[n.material.name] = n.material
  })
  const peak = (name) => (tpl.info.lamps.materials[name] || {}).peak || 1
  const wheels = ['fl', 'fr', 'rl', 'rr'].map((k) => {
    const pivot = root.getObjectByName('wheel_' + k)
    return pivot && { pivot, spin: pivot.children[0], front: k[0] === 'f' }
  }).filter(Boolean)
  const r = tpl.info.wheelR
  let beams = null, t = 0
  function setLights(on) {
    if (!o.lights) return
    if (!beams && on) {
      beams = tpl.info.lamps.head.map(([x, y, z]) => {
        const s = new THREE.SpotLight('#fff4dc', 140, 40, 0.5, 0.55, 1.4)
        s.position.set(x, y, z - 0.05); s.target.position.set(x * 1.3, 0, z - 9)
        root.add(s, s.target)
        return s
      })
    }
    if (beams) for (const s of beams) s.visible = on
  }
  const state = { night: false }
  function update(dt, u = {}) {
    t += dt
    const v = u.speed || 0
    for (const w of wheels) {
      if (w.spin) w.spin.rotation.x -= (v / r) * dt
      if (w.front) w.pivot.rotation.y = -(u.steer || 0) * 0.55
    }
    const night = !!u.night
    if (night !== state.night) { state.night = night; setLights(night) }
    const lv = (name, day, nightV, extra = 0) => { if (mats[name]) mats[name].emissiveIntensity = peak(name) * ((night ? nightV : day) + extra) }
    lv('lamp_head', LAMP.lamp_head[0], LAMP.lamp_head[1])
    lv('lamp_brake', LAMP.lamp_brake[0], LAMP.lamp_brake[1], (u.brake || 0) * 1.2)
    lv('lamp_sign', LAMP.lamp_sign[0], LAMP.lamp_sign[1])
    const on = Math.floor(t * 3) % 2 === 0
    for (const s of ['l', 'r']) if (mats['lamp_turn_' + s]) mats['lamp_turn_' + s].emissiveIntensity = on && (u.blink === s || u.blink === 'both') ? peak('lamp_turn_' + s) : 0
    if (mats.lamp_bar_red) { const ph = (t * 1.75) % 1, st = (t * 10.5) % 1 > 0.45; mats.lamp_bar_red.emissiveIntensity = u.siren && ph < 0.5 && st ? 6 : 0; if (mats.lamp_bar_blue) mats.lamp_bar_blue.emissiveIntensity = u.siren && ph >= 0.5 && st ? 7 : 0 }
  }
  update(0, {})
  return {
    root, wheels, info: tpl.info, update, setLights,
    setColor(c) { if (mats.paint) mats.paint.userData.paint.value.set(c) }
  }
}

/**
 * Поток машин одного типа: каждая часть модели — один InstancedMesh на count машин (приём Mr.doob «один тип кузова —
 * один вызов»), цвет — instanceColor. { root, set(i, x, z, yaw, color?, y?), hide(i), spin(i, a), setNight(on), commit(), meshes }
 */
export function carFleet(kind, count, o = {}) {
  const tpl = tpls.get(kind)
  if (!tpl) return null
  const root = new THREE.Group()
  root.name = 'fleet_' + kind
  tpl.scene.updateMatrixWorld(true)
  const parts = [], wheelLocal = []
  let wheelGeo = null, wheelMat = null
  // Узел колеса (wheel_fl…) над шиной: у сдвоенных задних (грузовик) шины лежат в группе tyre_rl под ним
  const pivotOf = (n) => { for (let p = n.parent; p; p = p.parent) if (/^wheel_(fl|fr|rl|rr)$/.test(p.name)) return p; return null }
  tpl.scene.traverse((n) => {
    if (!n.isMesh) return
    const piv = pivotOf(n)
    if (piv) {
      wheelGeo = n.geometry; wheelMat = n.material
      const child = n.matrix.clone()
      for (let o = n.parent; o !== piv; o = o.parent) child.premultiply(o.matrix)
      wheelLocal.push({ pivot: piv.matrix.clone(), child })
      return
    }
    // lamps: false — без стёкол фар, стопов и поворотников (днём у стоящих машин; минус вызовы отрисовки, как в городе).
    if (o.lamps === false && /^lamp_(head|brake|turn)/.test(n.material.name)) return
    const src = n.material, isPaint = src.name === 'paint'
    // cheap (телефон): краска без лака — MeshStandardMaterial с теми же картами (меньше работы на кадр).
    const mat = isPaint ? (o.cheap ? new THREE.MeshStandardMaterial({ name: 'paint', map: src.map, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, roughness: 1, metalness: 0.85 }) : src.clone()) : src
    if (isPaint) { paintPatch(mat, '#ffffff'); withEnv(mat) }
    const im = new THREE.InstancedMesh(n.geometry, mat, count)
    im.name = n.name
    im.castShadow = o.shadows !== false
    im.frustumCulled = false
    parts.push({ im, local: n.matrixWorld.clone(), paint: n.material.name === 'paint' })
    root.add(im)
  })
  const wheels = wheelGeo ? new THREE.InstancedMesh(wheelGeo, wheelMat, count * wheelLocal.length) : null
  if (wheels) { wheels.name = 'wheels'; wheels.frustumCulled = false; wheels.castShadow = o.shadows !== false; root.add(wheels) }
  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), S = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  const pos = new THREE.Vector3(), pos2 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0)
  const spinA = new Float32Array(count)
  const paint = parts.find((p) => p.paint)
  function writeWheels(i) {
    if (!wheels) return
    wheelLocal.forEach((w, k) => {
      S.makeRotationX(spinA[i])
      T.multiplyMatrices(M, w.pivot).multiply(S).multiply(w.child)
      wheels.setMatrixAt(i * wheelLocal.length + k, T)
    })
  }
  function set(i, x, z, yaw = 0, color, y = 0, sc = 1) {
    M.compose(pos.set(x, y, z), q.setFromAxisAngle(up, yaw), sc === 1 ? one : pos2.setScalar(sc))
    for (const p of parts) p.im.setMatrixAt(i, T.multiplyMatrices(M, p.local))
    writeWheels(i)
    if (paint && color !== undefined) paint.im.setColorAt(i, col.set(color || tpl.info.paint))
  }
  function hide(i) {
    for (const p of parts) p.im.setMatrixAt(i, zero)
    if (wheels) for (let k = 0; k < wheelLocal.length; k++) wheels.setMatrixAt(i * wheelLocal.length + k, zero)
  }
  function spin(i, a) {
    spinA[i] = a
    for (const p of parts) if (p.paint) { p.im.getMatrixAt(i, T); M.multiplyMatrices(T, S.copy(p.local).invert()) }
    writeWheels(i)
  }
  function setNight(on) {
    for (const p of parts) {
      const m = p.im.material, k = LAMP[m.name], pk = (tpl.info.lamps.materials[m.name] || {}).peak
      if (k && pk) m.emissiveIntensity = pk * (on ? k[1] : k[0])
    }
  }
  function commit() {
    for (const p of parts) { p.im.instanceMatrix.needsUpdate = true; if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true }
    if (wheels) wheels.instanceMatrix.needsUpdate = true
  }
  for (let i = 0; i < count; i++) { hide(i); if (paint) paint.im.setColorAt(i, col.set(tpl.info.paint)) }
  commit()
  return { root, set, hide, spin, setNight, commit, count, kind, meshes: parts.map((p) => p.im).concat(wheels ? [wheels] : []), info: tpl.info }
}
