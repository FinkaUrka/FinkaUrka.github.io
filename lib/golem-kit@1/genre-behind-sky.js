/*
 * genre-behind-sky.js: время суток и погода движка genre-behind.js поверх look3d.
 *
 *   const lk = skyLook(G, T)            // до look3d: палитра сеттинга на время сборки и свет для look3d({ light })
 *   const L = look3d({ ..., light: lk.light }); lk.restore()
 *   const w = makeWeather(L, T)         // земля под погоду и частицы в воздухе у камеры: дождь, снег, пыль, листья, гроза
 *   w.update(dt)                         // в кадре до L.render
 *   weatherKinds(kinds, T), snowCap(g)   // окружение вида: без цветов и травы в снег, белые шапки сверху
 *
 * Палитра сеттинга подменяется только на время сборки вида (как своя земля у стройки): утро, вечер и ночь
 * перекрашивают небо, горизонт и землю, солнце ниже; дождь и гроза серее, земля, листва и грунт дороги темнее и
 * холоднее (мокрые), на земле лужи с отсветом неба; снег белит землю, туман и пыль ближе. Ночью look3d сам ставит
 * звёзды и свечение (night). Пыльца и светлячки сеттинга (look.air) в дождь и снег не летают.
 *
 * Снег (разбор игр 27.11: белая трасса посреди летнего луга с розовыми цветами): белой палитры мало. Землю гонки
 * look3d кладёт нарисованной травой библиотеки текстур (look3d-texlib.js), её цвет приводится к цвету палитры
 * множителем не больше 5 на канал, и белая палитра давала жёлто-зелёный луг, а цветы нарисованы в самой картинке.
 * Поэтому в снег у земли свой материал со снежной текстурой (makeWeather), цветы и трава окружения убираются
 * (weatherKinds), а у деревьев, кустов и камней всё, что смотрит вверх, белеет (snowCap).
 */
// Поправки палитры и света по времени суток и погоде.
const TIME = {
  dawn: { sky: '#7fa8e0', horizon: '#ffc6a8', sun: '#ffd6b0', ground: 0.12, light: { sun: [16, 70], warm: 0.55, sunK: 0.95 } },
  dusk: { sky: '#4a4c8f', horizon: '#ff9a6a', sun: '#ffab70', ground: 0.25, light: { sun: [12, -60], warm: 0.75, sunK: 0.9, hemiK: 0.85 } },
  night: { sky: '#0a0f2c', horizon: '#26315e', sun: '#9fb3ff', ground: 0.55, night: 1, stars: 1, light: { sun: [40, 60], sunK: 0.75, hemiK: 0.8 } },
}
// wet: насколько темнее и холоднее земля, листва и грунт (мокрые).
const WEATHER = {
  rain: { tint: '#5d6878', k: 0.5, wet: 0.4, light: { sunK: 0.7, fog: [0.55, 0.8] } },
  storm: { tint: '#3c4452', k: 0.65, wet: 0.5, light: { sunK: 0.55, hemiK: 0.85, fog: [0.45, 0.7] } },
  snow: { tint: '#dfe7ef', k: 0.35, snow: true, light: { sunK: 0.9, cool: 0.3, fog: [0.6, 0.85] } },
  fog: { tint: '#c9d1d9', k: 0.45, light: { fog: [0.28, 0.5] } },
  dust: { tint: '#d9a86a', k: 0.5, light: { warm: 0.4, fog: [0.35, 0.6] } },
  leaves: { light: {} },
  clear: { light: {} },
}
const NIGHTLY = { cyberpunk: 1, retro: 1, space: 1 }
// Снег (чуть голубее белого) и мокрая земля (тёмная сине-серая).
export const SNOW = '#eef3f8'
const WET = '#22303a'
// Окружение, которого в снег нет: цветы и трава под снегом.
const NO_SNOW = new Set(['flower', 'grass', 'drygrass'])

export function skyLook(G, T) {
  const S0 = G.looks && G.looks.settings ? G.looks.settings[T.setting] : null
  const keep = S0 ? { ...S0 } : null, mx = G.looks.mix
  const tm = TIME[T.time], wt = WEATHER[T.weather] || WEATHER.clear
  const timed = S0 && tm && !(T.time === 'night' && NIGHTLY[T.setting])
  if (timed) {
    S0.sky = tm.sky; S0.horizon = tm.horizon; S0.sun = tm.sun
    S0.ground = mx(S0.ground, '#0a0c18', tm.ground); S0.scenery = mx(S0.scenery, '#0a0c18', tm.ground * 0.6); S0.path = mx(S0.path, '#0a0c18', tm.ground * 0.7)
    if (tm.night) { S0.night = 1; S0.stars = 1; delete S0.clouds }
  }
  if (S0 && wt.tint) {
    S0.sky = mx(S0.sky, wt.tint, wt.k); S0.horizon = mx(S0.horizon, wt.tint, wt.k * 0.8)
    // Снег: земля почти белая (вечером и ночью белое темнее), грунт и обочина припорошены, листва чуть светлее
    // (белые шапки даёт snowCap).
    if (wt.snow) {
      const snow = timed ? mx(SNOW, '#0a0c18', tm.ground * 0.7) : SNOW
      S0.ground = mx(S0.ground, snow, 0.93); S0.scenery = mx(S0.scenery, snow, 0.12); S0.path = mx(S0.path, snow, 0.35)
      if (S0.leaf) S0.leaf = mx(S0.leaf, snow, 0.12)
    }
    // Дождь и гроза: земля, листва и грунт дороги темнее и холоднее.
    if (wt.wet) {
      S0.ground = mx(S0.ground, WET, wt.wet); S0.scenery = mx(S0.scenery, WET, wt.wet * 0.6); S0.path = mx(S0.path, WET, wt.wet * 0.8)
      if (S0.leaf) S0.leaf = mx(S0.leaf, WET, wt.wet * 0.6)
    }
    if (wt.snow || wt.wet) delete S0.air
  }
  const light = { ...(tm ? tm.light : {}), ...wt.light }
  return { light, restore() { if (S0 && keep) { for (const k of Object.keys(S0)) if (!(k in keep)) delete S0[k]; Object.assign(S0, keep) } } }
}

// Виды окружения под погоду: в снег без цветов и травы (вместо них камни, если камней не было).
export function weatherKinds(kinds, T) {
  if (!T || T.weather !== 'snow' || !Array.isArray(kinds)) return kinds
  const out = kinds.filter((k) => !NO_SNOW.has(k))
  if (out.length < kinds.length && !out.includes('rock')) out.push('rock')
  return out
}

// Снег на склейке деталей (look3d-parts.js merge: position, normal, color в линейном цвете): то, что смотрит
// вверх, белеет; у верхушки (ель, крона, вершина камня) снег гуще. Ствол и бока как были. Геометрия своя у
// каждого вызова L.parts.geometry, поэтому цвет меняется на месте. Без атрибутов ничего не делает.
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
const SNOW_LIN = [0, 2, 4].map((i) => lin(parseInt(SNOW.slice(1 + i, 3 + i), 16)))
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function snowCap(g, amount = 1) {
  const A = g && g.attributes, pos = A && A.position, nrm = A && A.normal, col = A && A.color
  if (!pos || !nrm || !col) return g
  let y0 = Infinity, y1 = -Infinity
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y }
  const h = y1 - y0 || 1
  for (let i = 0; i < pos.count; i++) {
    const ny = nrm.getY(i), t = (pos.getY(i) - y0) / h
    const k = Math.min(0.92, step(0.35, 0.8, ny) + (ny > 0.15 ? step(0.62, 0.95, t) * 0.8 : 0)) * amount
    if (k <= 0) continue
    col.setXYZ(i, col.getX(i) + (SNOW_LIN[0] - col.getX(i)) * k, col.getY(i) + (SNOW_LIN[1] - col.getY(i)) * k, col.getZ(i) + (SNOW_LIN[2] - col.getZ(i)) * k)
  }
  col.needsUpdate = true
  return g
}

// Случайность с зерном для рисунка земли (тот же рисунок каждый запуск).
function rnd(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
// Пятно с повтором по краям плитки S.
function blot(x, S, cx, cy, r, color, a) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const px = cx + dx, py = cy + dy
    if (px + r < 0 || px - r > S || py + r < 0 || py - r > S) continue
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.globalAlpha = a; x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2)
  }
  x.globalAlpha = 1
}
function canvasOf(S) { const d = globalThis.document; if (!d || !d.createElement) return null; const c = d.createElement('canvas'); c.width = c.height = S; return c.getContext && c.getContext('2d') ? c : null }

// Земля под погоду (только у вида с землёй look3d: гонка не на воде). Снег: свой материал стиля со снежной
// текстурой вместо травы библиотеки (её запоздавшая загрузка ляжет в старый материал и не покажется). Дождь и
// гроза: лужи слоем над землёй, рисунок привязан к миру (земля ездит за камерой шагом 8). -> { update } | null.
function weatherGround(L, T) {
  const g = L.ground, kind = T.weather
  // Стиль реализм (look3d-real.js): мокрость и лужи даёт сам материал пола (карта шероховатости), слой луж не нужен.
  if (L.real) return null
  if (!g || !g.material || !(kind === 'snow' || kind === 'rain' || kind === 'storm')) return null
  const THREE = L.THREE, p = L.palette, look = L.look, px = !!look.pixel, S = px ? 64 : 256, k = S / 256
  const size = (g.geometry && g.geometry.parameters && g.geometry.parameters.width) || 200
  const c = canvasOf(S)
  if (!c) return null
  const x = c.getContext('2d'), r = rnd(kind === 'snow' ? 23 : 41), mx = globalThis.Golem.looks.mix
  const texOf = (rep) => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4
    if (px) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter }
    t.repeat.set(rep, rep)
    return t
  }
  if (kind === 'snow') {
    // Сугробы: синеватые тени и светлые бугры крупными пятнами, блёстки, редкие камешки из-под снега. У рельефа
    // low-poly (look.hills) рисунок дают грани, пятна там слабее.
    const soft = look.hills ? 0.45 : 1
    x.fillStyle = p.ground; x.fillRect(0, 0, S, S)
    for (let i = 0; i < 26; i++) blot(x, S, r() * S, r() * S, (24 + r() * 46) * k, r() < 0.55 ? mx(p.ground, '#8fa6c4', 0.35) : '#ffffff', 0.4 * soft)
    for (let i = 0; i < 140; i++) { x.globalAlpha = 0.5 + r() * 0.5; x.fillStyle = '#ffffff'; x.fillRect(r() * S, r() * S, Math.max(1, 1.4 * k), Math.max(1, 1.4 * k)) }
    x.globalAlpha = 1
    for (let i = 0; i < 7; i++) { x.fillStyle = mx(p.rock || '#8a8f9a', '#3a3f4a', 0.3); x.beginPath(); x.ellipse(r() * S, r() * S, (1.5 + r() * 2) * k, (1 + r()) * k, r() * 3, 0, 7); x.fill() }
    const old = g.material, m = L.mat('#ffffff'), prev = m.onBeforeCompile
    // Как у земли look3d: без блика по краю у горизонта; рельеф low-poly (look3d-land.js) красит вершины.
    m.onBeforeCompile = (sh, rr) => { if (prev) prev.call(m, sh, rr); if (sh.uniforms.uRim) sh.uniforms.uRim.value = 0 }
    m.vertexColors = !!old.vertexColors
    m.map = texOf(old.userData.uvUnit === 8 ? 1 : size / 8)
    if (old.emissiveMap || look.night) { m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.3 }
    g.material = m
    return { update() {} }
  }
  // Лужи: пятна неба (отсвет) с тёмной кромкой на прозрачном; плоскость над землёй, дочерняя у земли.
  if (look.hills) return null
  const TILE = 20, sky = mx(p.sky, p.horizon, 0.45)
  for (let i = 0; i < 4; i++) {
    const cx = (0.15 + r() * 0.7) * S, cy = (0.15 + r() * 0.7) * S, rx = (10 + r() * 16) * k, ry = rx * (0.45 + r() * 0.35), a = r() * 3
    x.save(); x.translate(cx, cy); x.rotate(a)
    x.fillStyle = mx(sky, '#1c2430', 0.55); x.beginPath(); x.ellipse(0, 0, rx + 2 * k, ry + 2 * k, 0, 0, 7); x.ellipse(rx * 0.5, ry * 0.4, rx * 0.6 + 2 * k, ry * 0.7 + 2 * k, 0.4, 0, 7); x.fill()
    x.fillStyle = sky; x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, 7); x.ellipse(rx * 0.5, ry * 0.4, rx * 0.6, ry * 0.7, 0.4, 0, 7); x.fill()
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.ellipse(-rx * 0.3, -ry * 0.3, rx * 0.35, ry * 0.18, 0.2, 0, 7); x.fill()
    x.restore()
  }
  const tex = texOf(size / TILE)
  const pm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), pm)
  plane.position.z = 0.03
  plane.renderOrder = 1
  g.add(plane)
  return {
    update() {
      const ox = (g.position.x / TILE) % 1, oz = (-g.position.z / TILE) % 1
      if (tex.offset.x !== ox || tex.offset.y !== oz) tex.offset.set(ox, oz)
    },
  }
}

// Частицы погоды вокруг камеры (одна сетка точек или чёрточек, один вызов отрисовки) и земля под погоду.
export function makeWeather(L, T) {
  const THREE = L.THREE, kind = T.weather, cam = L.camera
  const ground = weatherGround(L, T)
  if (!['rain', 'storm', 'snow', 'dust', 'leaves'].includes(kind)) return { update() {} }
  const R = 22, H = 16
  const lines = kind === 'rain' || kind === 'storm'
  const n = Math.round((lines ? 700 : kind === 'snow' ? 600 : 260) * (L.quality === 'low' ? 0.5 : 1))
  const pos = new Float32Array(n * (lines ? 6 : 3)), seed = []
  for (let i = 0; i < n; i++) seed.push([(Math.random() - 0.5) * 2 * R, Math.random() * H, (Math.random() - 0.5) * 2 * R, Math.random() * 6.28])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const col = kind === 'snow' ? '#ffffff' : kind === 'dust' ? '#e6b878' : kind === 'leaves' ? (L.palette.leaf || '#e0902a') : '#b9c7dc'
  const mat = lines
    ? new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
    : new THREE.PointsMaterial({ color: col, size: kind === 'snow' ? 0.16 : kind === 'leaves' ? 0.22 : 0.12, transparent: true, opacity: kind === 'dust' ? 0.55 : 0.9, depthWrite: false, toneMapped: false })
  const obj = lines ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat)
  obj.frustumCulled = false
  L.scene.add(obj)
  const fall = kind === 'snow' ? 1.6 : kind === 'leaves' ? 1.2 : kind === 'dust' ? 0.3 : 22
  let t = 0, flash = 0, next = 4 + Math.random() * 5
  const hemi0 = L.hemi ? L.hemi.intensity : 0
  return {
    // at: середина окна частиц; без неё вокруг камеры (камера за спиной). Камера темы высоко над трассой: окно
    // вокруг машины или героя, иначе дождь шёл бы у объектива, а не над землёй.
    update(dt, at) {
      t += dt
      if (ground) ground.update()
      const cx = at ? at.x : cam.position.x, cy = at ? at.y + 6 : cam.position.y, cz = at ? at.z : cam.position.z
      for (let i = 0; i < n; i++) {
        const s = seed[i]
        s[1] -= fall * dt * (0.8 + (i % 5) * 0.08)
        if (kind === 'dust') { s[0] += dt * 5; s[1] += Math.sin(t + s[3]) * dt * 0.3 }
        if (kind === 'snow' || kind === 'leaves') { s[0] += Math.sin(t * 0.8 + s[3]) * dt * 0.6; s[2] += Math.cos(t * 0.6 + s[3]) * dt * 0.4 }
        if (s[1] < -2) s[1] += H
        // Вокруг камеры: ушедшее за край окна переходит на другую сторону.
        let x = s[0] - ((cx % (2 * R)) + 2 * R) % (2 * R), z = s[2] - ((cz % (2 * R)) + 2 * R) % (2 * R)
        x = ((x + R) % (2 * R) + 2 * R) % (2 * R) - R; z = ((z + R) % (2 * R) + 2 * R) % (2 * R) - R
        const px = cx + x, py = cy - 6 + s[1], pz = cz + z
        if (lines) { pos.set([px, py, pz, px + 0.05, py + 0.7, pz], i * 6) } else pos.set([px, py, pz], i * 3)
      }
      g.attributes.position.needsUpdate = true
      // Гроза: вспышка неба и гром.
      if (kind === 'storm' && L.hemi) {
        if ((next -= dt) <= 0) { next = 5 + Math.random() * 7; flash = 1; try { globalThis.Golem.sound.play('cannon', { vol: 0.35, pitch: 0.5 }) } catch (_) {} }
        flash = Math.max(0, flash - dt * 3)
        L.hemi.intensity = hemi0 * (1 + flash * 2.5 * (flash > 0.6 || flash < 0.3 ? 1 : 0.2))
      }
    },
  }
}
