/*
 * look3d-land.js: местность для look3d.js.
 *
 * - Гранёный рельеф: земля из треугольников, вершины сдвинуты шумом по миру, у каждой грани
 *   свой оттенок. Вдоль дороги ровная полоса |x| < flat, дальше холмы; у арены ровный круг.
 *   По умолчанию в стиле low-poly (look.hills), иначе look3d({ hills: true }). L.heightAt(x, z).
 * - Задник у горизонта: горы, город, столовые скалы и море гранями, без тумана (как слой неба).
 * - Обочина: перила и таблички поворота (L.road({ rails, signs })), мост (bridge) и дорога по
 *   краю обрыва (cliff). Вид моста и перил по сеттингу (look3d-bridge.js, look3d-set.js), под
 *   мостом вода с островами, пропасть, впадина или каньон: рельеф тот же, только ниже воды у моста.
 *   Всё бесконечное, едет за камерой InstancedMesh.
 */
import * as THREE from 'three'
import { P, mix, shade, rng } from './look3d-parts.js'
import { kitOf } from './look3d-set.js'
import { UNDER, bridgeParts, waterOf } from './look3d-bridge.js'
import { makeWater as waterSurface } from './look3d-water.js'
import { WORLD_U } from './look3d-world.js'

const SKYLINE = { nature: 'mountains', medieval: 'mountains', fantasy: 'mountains', retro: 'mountains', modern: 'city', cyberpunk: 'city', desert: 'mesa' }
const deg = Math.PI / 180
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h) }
function noise(x, z) {
  return 0.5 + 0.22 * Math.sin(x * 0.083 + Math.sin(z * 0.041) * 2.1) * Math.cos(z * 0.067 + x * 0.021) +
    0.16 * Math.sin(x * 0.19 + z * 0.13) + 0.12 * Math.sin(z * 0.23 - x * 0.11 + 1.3)
}

export function makeLand(L, opts = {}) {
  const { look, scene, camera, palette: p, parts } = L
  const fog = look.fog
  const C = new THREE.Color()
  const kit = kitOf(look)
  if (look.sunK) L.sun.intensity *= look.sunK
  if (look.hemiK) L.hemi.intensity *= look.hemiK

  // ---------- рельеф ----------
  const ground = L.ground
  let on = !!ground && (opts.hills !== undefined ? !!opts.hills : !!look.hills)
  // flat: ровно гарантированно (|x| < flat или круг арены), подъём начинается на 6 дальше.
  const cfg = { flat: 5, height: look.setting === 'desert' ? 2.6 : 7, area: 0, auto: true }
  const STEP = 4
  // Гладкие холмы: ровно у дороги (или в круге арены), дальше выше и выше.
  function smoothH(x, z) {
    const d = (cfg.area ? Math.hypot(x, z) - cfg.area : Math.abs(x) - cfg.flat) - 6
    if (d <= 0) return 0
    const t = Math.min(1, d / 12), ramp = t * t * (3 - 2 * t)
    return ramp * cfg.height * (0.35 + 0.9 * noise(x, z)) * (1 + Math.min(1.5, Math.max(0, d - 16) / 30))
  }
  // Под мостом (isle): у моста дно ниже воды или пропасть, дальше острова пятнами или берег.
  let isle = null
  function isleH(x, z) {
    const u = isle.u, d = Math.abs(x - isle.x) - isle.w2, t = smooth01(u.gap[0], u.gap[1], d)
    const b = noise(x * 0.9 + 40, z * 0.9 - 25)
    // Острова: холм там, где шум выше 0.55 (около 40% площади), вершины до top над водой.
    const top = u.isles ? u.water + Math.max(-5, Math.min(u.top, (b - 0.55) * 45)) : u.top * (0.35 + 0.65 * b)
    return u.bed + (top - u.bed) * t
  }
  // Вершина сетки рельефа по мировому номеру: сдвиг по x, z и высоте даёт неровные грани.
  const vx = [0, 0, 0], vb = [0, 0, 0], vc = [0, 0, 0]
  function vtx(ix, iz, out) {
    const x = ix * STEP + (hash(ix, iz) - 0.5) * 2.4, z = iz * STEP + (hash(iz + 17, ix - 5) - 0.5) * 2.4
    out[0] = x; out[2] = z
    if (isle) { out[1] = isleH(x, z) + (hash(ix * 3 + 1, iz * 7 - 2) - 0.5) * 0.9; return out }
    const h = smoothH(x, z)
    out[1] = h > 0 ? Math.max(0, h + (hash(ix * 3 + 1, iz * 7 - 2) - 0.5) * Math.min(1.6, 0.3 + h * 0.18)) : 0
    return out
  }
  const diag = (ci, cj) => hash(ci, cj + 3) < 0.5
  // Высота земли в точке: тот же треугольник, что в сетке (предметы стоят ровно на гранях).
  function heightAt(x, z) {
    if (!on) return 0
    // На мосту (и у его края) ровно 0: настил над водой, свои предметы стоят на нём.
    const d = isle ? Math.abs(x - isle.x) - isle.w2 - 0.6 : cfg.area ? Math.hypot(x, z) - cfg.area : Math.abs(x) - cfg.flat
    if (d < 0) return 0
    const fi = Math.floor(x / STEP), fj = Math.floor(z / STEP)
    for (let cj = fj - 1; cj <= fj + 1; cj++) for (let ci = fi - 1; ci <= fi + 1; ci++) {
      const tris = diag(ci, cj) ? [[0, 0, 0, 1, 1, 0], [1, 0, 0, 1, 1, 1]] : [[0, 0, 0, 1, 1, 1], [0, 0, 1, 1, 1, 0]]
      for (const t of tris) {
        vtx(ci + t[0], cj + t[1], vx); vtx(ci + t[2], cj + t[3], vb); vtx(ci + t[4], cj + t[5], vc)
        const den = (vb[2] - vc[2]) * (vx[0] - vc[0]) + (vc[0] - vb[0]) * (vx[2] - vc[2])
        if (Math.abs(den) < 1e-9) continue
        const w1 = ((vb[2] - vc[2]) * (x - vc[0]) + (vc[0] - vb[0]) * (z - vc[2])) / den
        const w2 = ((vc[2] - vx[2]) * (x - vc[0]) + (vx[0] - vc[0]) * (z - vc[2])) / den
        if (w1 >= -1e-6 && w2 >= -1e-6 && w1 + w2 <= 1 + 1e-6) return w1 * vx[1] + w2 * vb[1] + (1 - w1 - w2) * vc[1]
      }
    }
    return isle ? isleH(x, z) : smoothH(x, z)
  }
  // Суша ли в точке: окружение над водой и над пропастью у моста прячется.
  function dry(x, z) {
    if (!isle) return true
    if (Math.abs(x - isle.x) < isle.w2 + 0.6) return true
    return heightAt(x, z) > (isle.u.water != null ? isle.u.water + 0.5 : isle.u.top * 0.2 - 1)
  }
  let tGeo = null, bx = NaN, bz = NaN, dirty = true
  const S = ground ? ground.geometry.parameters.width || 200 : 0, n = Math.round(S / STEP)
  function buildTerrain() {
    if (!tGeo) {
      tGeo = new THREE.BufferGeometry()
      tGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * n * 18), 3))
      tGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * n * 18), 3))
      tGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * n * 18), 3))
      tGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * n * 12), 2))
      ground.geometry.dispose()
      ground.geometry = tGeo
      ground.rotation.set(0, 0, 0)
      const m = ground.material
      m.vertexColors = true
      // uv рельефа: 1 на 8 метров. Текстура библиотеки (look3d-texlib.js) повторяется по своей плитке.
      m.userData.uvUnit = 8
      const k = m.userData.texTile ? 8 / m.userData.texTile : 1
      if (m.map) m.map.repeat.set(k, k)
      if (m.normalMap && m.map) m.normalMap.repeat.copy(m.map.repeat)
      m.needsUpdate = true
    }
    bx = ground.position.x; bz = ground.position.z; dirty = false
    const gx = new Float32Array((n + 1) * (n + 1)), gz = new Float32Array(gx.length), gy = new Float32Array(gx.length)
    const x0 = bx - S / 2, z0 = bz - S / 2, i0 = Math.round(x0 / STEP), j0 = Math.round(z0 / STEP)
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = j * (n + 1) + i
      vtx(i0 + i, j0 + j, vx)
      gx[k] = vx[0]; gy[k] = vx[1]; gz[k] = vx[2]
    }
    const pos = tGeo.attributes.position.array, nrm = tGeo.attributes.normal.array, col = tGeo.attributes.color.array, uv = tGeo.attributes.uv.array
    // Острова у моста чуть светлее: трава на солнце, как на концепте, а не тёмный склон.
    const base = new THREE.Color(isle && isle.u.isles ? mix(p.ground, '#f2ffd0', 0.12) : p.ground), rock = new THREE.Color(p.rock || p.ground), hi = new THREE.Color(mix(p.ground, '#fff6d0', 0.25))
    const shore = new THREE.Color(mix(p.rock || p.ground, p.path, 0.3)), wl = isle && isle.u.water != null ? isle.u.water : -1e9
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nv = new THREE.Vector3()
    // Мягкие стили (не грани): нормали вершин по соседям сетки, острова и берега гладкие.
    const soft = isle && look.geo !== 'facet' && look.geo !== 'box'
    const vn = soft ? new Float32Array(gx.length * 3) : null
    if (soft) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = j * (n + 1) + i, l = j * (n + 1) + Math.max(0, i - 1), r = j * (n + 1) + Math.min(n, i + 1), u = Math.max(0, j - 1) * (n + 1) + i, dd = Math.min(n, j + 1) * (n + 1) + i
      nv.set(-(gy[r] - gy[l]) / (gx[r] - gx[l] || 1), 1, -(gy[dd] - gy[u]) / (gz[dd] - gz[u] || 1)).normalize()
      vn[k * 3] = nv.x; vn[k * 3 + 1] = nv.y; vn[k * 3 + 2] = nv.z
    }
    let o = 0
    const tri = (a, b, c, ci, cj, t) => {
      const ks = [a, b, c]
      e1.set(gx[b] - gx[a], gy[b] - gy[a], gz[b] - gz[a]); e2.set(gx[c] - gx[a], gy[c] - gy[a], gz[c] - gz[a])
      nv.crossVectors(e2, e1).normalize()
      if (nv.y < 0) nv.negate()
      const hAvg = (gy[a] + gy[b] + gy[c]) / 3, steep = 1 - nv.y
      C.copy(base).multiplyScalar(soft ? 0.97 + hash(ci + t * 7.3, cj) * 0.06 : 0.92 + hash(ci + t * 7.3, cj) * 0.14)
      if (steep > 0.18) C.lerp(rock, Math.min(0.55, (steep - 0.18) * 2.2))
      if (hAvg < wl + 0.9) C.lerp(shore, Math.min(0.85, (wl + 0.9 - hAvg) * 0.9))
      if (hAvg > 6) C.lerp(hi, Math.min(0.5, (hAvg - 6) / 20))
      for (const k of ks) {
        pos[o * 3] = gx[k] - bx; pos[o * 3 + 1] = gy[k]; pos[o * 3 + 2] = gz[k] - bz
        if (vn) { nrm[o * 3] = vn[k * 3]; nrm[o * 3 + 1] = vn[k * 3 + 1]; nrm[o * 3 + 2] = vn[k * 3 + 2] } else { nrm[o * 3] = nv.x; nrm[o * 3 + 1] = nv.y; nrm[o * 3 + 2] = nv.z }
        col[o * 3] = C.r; col[o * 3 + 1] = C.g; col[o * 3 + 2] = C.b
        uv[o * 2] = gx[k] / 8; uv[o * 2 + 1] = -gz[k] / 8
        o++
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1
      const ci = i0 + i, cj = j0 + j
      if (diag(ci, cj)) { tri(a, c, b, ci, cj, 0); tri(b, c, d, ci, cj, 1) } else { tri(a, c, d, ci, cj, 0); tri(a, d, b, ci, cj, 1) }
    }
    for (const k of ['position', 'normal', 'color', 'uv']) tGeo.attributes[k].needsUpdate = true
    tGeo.computeBoundingSphere()
    terrainVer++
  }
  let terrainVer = 0

  // ---------- задник: слой неба с горами, городом, скалами и морем ----------
  const R = 9
  let pos = [], col = []
  const at = (az, el) => [Math.sin(az) * R, Math.tan(el) * R, -Math.cos(az) * R]
  const tri3 = (a, b, c, hex) => { pos.push(...a, ...b, ...c); C.set(hex); for (let k = 0; k < 3; k++) col.push(C.r, C.g, C.b) }
  const quad = (az0, az1, e0, e1, hex, e0b, e1b) => { const a = at(az0, e0), b = at(az1, e0b === undefined ? e0 : e0b), c = at(az1, e1b === undefined ? e1 : e1b), d = at(az0, e1); tri3(a, b, c, hex); tri3(a, c, d, hex) }
  // Дымка задника к цвету горизонта look3d (L.horizon: туман и низ неба), шва с туманом нет.
  const haze = (hex, k) => mix(hex, L.horizon || p.horizon, k)
  let back = null, backSea = false
  // Задник вида kind (mountains, city, mesa) с морем у горизонта или без; мост над морем зовёт снова.
  function backdrop(kind, sea) {
  pos = []; col = []
  backSea = sea
  const r0 = rng(31)
  const foot = sea ? 0.2 * deg : -3 * deg
  if (sea) {
    const water = mix('#2a7fd4', p.sky, 0.25)
    for (let i = 0; i < 48; i++) {
      const a0 = (i / 48) * Math.PI * 2, a1 = ((i + 1) / 48) * Math.PI * 2
      quad(a0, a1, -4 * deg, 0.12 * deg, haze(water, isle ? 0.5 : 0.32)); quad(a0, a1, 0.12 * deg, 0.24 * deg, haze(mix(water, '#ffffff', 0.3), isle ? 0.6 : 0.4))
    }
  }
  if (kind === 'mountains') {
    const m = look.night ? mix(p.scenery, p.sky, 0.5) : mix(p.rock || p.scenery, '#5f7fa6', 0.45)
    for (const [n, lo, hiE, hz] of [[18, 2.6, 6.2, 0.62], [26, 1.2, 3.6, 0.42]]) {
      for (let i = 0; i < n; i++) {
        const c0 = ((i + r0() * 0.7) / n) * Math.PI * 2, hw = (0.8 + r0() * 0.7) * Math.PI / n, pk = (lo + r0() * (hiE - lo)) * deg, px = c0 + (r0() - 0.5) * hw * 0.5
        const base = haze(m, hz - r0() * 0.06), peak = at(px, pk), bl = at(c0 - hw, foot), br = at(c0 + hw, foot), bm = at(px, foot)
        tri3(bl, peak, bm, shade(base, 0.07)); tri3(bm, peak, br, shade(base, -0.07))
        if (pk > 4.4 * deg && !look.night && look.setting !== 'retro') { const t = 0.28, l = at(px - (px - c0 + hw) * t, pk - (pk - foot) * t), rr = at(px + (c0 + hw - px) * t, pk - (pk - foot) * t); tri3(l, peak, rr, haze('#ffffff', 0.25)) }
      }
    }
  } else if (kind === 'mesa') {
    const m = p.rock || p.scenery
    for (const [n, hz, lo, hiE] of [[10, 0.6, 1.6, 4.2], [14, 0.42, 0.8, 2.6]]) {
      for (let i = 0; i < n; i++) {
        const c0 = ((i + r0()) / n) * Math.PI * 2, hw = (0.5 + r0() * 0.9) * Math.PI / n, h = (lo + r0() * (hiE - lo)) * deg, tw = hw * (0.45 + r0() * 0.35)
        const bands = 3, cols = [haze(m, hz), haze(shade(m, -0.12), hz), haze(mix(m, p.ground, 0.4), hz)]
        for (let b = 0; b < bands; b++) {
          const e0 = foot + ((h - foot) * b) / bands, e1 = foot + ((h - foot) * (b + 1)) / bands
          const w0 = hw + (tw - hw) * (b / bands), w1 = hw + (tw - hw) * ((b + 1) / bands)
          const a = at(c0 - w0, e0), bb = at(c0 + w0, e0), cc = at(c0 + w1, e1), d = at(c0 - w1, e1)
          tri3(a, bb, cc, cols[b]); tri3(a, cc, d, shade(cols[b], 0.04))
        }
      }
    }
  } else if (kind === 'city') {
    const day = !look.night, wall = day ? mix(mix(p.scenery, '#9db3c9', 0.45), p.horizon, 0.5) : mix(p.sky, '#000000', 0.25)
    for (const [c0, w] of [[-0.45, 0.55], [0.35, 0.7], [2.5, 0.9], [-2.2, 0.6]]) {
      let a = c0 - w / 2
      while (a < c0 + w / 2) {
        const bw = (0.012 + r0() * 0.026), mid = 1 - Math.abs(a - c0) / (w / 2), h = (0.4 + r0() * 1.4 + mid * 2.2) * deg
        const tone = shade(wall, (r0() - 0.5) * 0.12)
        quad(a, a + bw, foot, h, tone); quad(a + bw, a + bw * 1.25, foot, h * 0.98, shade(tone, -0.1))
        if (!day) for (let wy = foot + 0.25 * deg; wy < h - 0.2 * deg; wy += 0.32 * deg) for (let wx = a + 0.003; wx < a + bw - 0.004; wx += 0.007) if (r0() < 0.35) quad(wx, wx + 0.0035, wy, wy + 0.14 * deg, r0() < 0.5 ? p.accent : '#ffd27a')
        if (r0() < 0.15) quad(a + bw * 0.45, a + bw * 0.55, h, h + 0.6 * deg, shade(tone, -0.05))
        a += bw * 1.25 + r0() * 0.01
      }
    }
  }
  if (!pos.length) return
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  if (back) { back.geometry.dispose(); back.geometry = g; return }
  // Задник первым, глубина у самой дальней плоскости (с записью): всё ближе ложится поверх, а небо
  // (последнее из непрозрачного, look3d-sky.js) только туда, где нет и задника. Порядок
  // треугольников прежний: дальние горы первыми.
  const bm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide })
  bm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * 0.99999;') }
  bm.customProgramCacheKey = () => 'golem-backdrop'
  back = new THREE.Mesh(g, bm)
  back.renderOrder = -9
  back.frustumCulled = false
  scene.add(back)
  }
  const backKind = opts.backdrop === false ? null : typeof opts.backdrop === 'string' ? opts.backdrop : (look.hills || opts.backdrop) ? SKYLINE[look.setting] : null
  backdrop(backKind, opts.sea !== undefined ? !!opts.sea : look.setting === 'modern' && !!backKind)

  // ---------- ряды вдоль дороги: отбойники, таблички, пролёты моста, стены обрыва ----------
  const rows = []
  const span = fog[1] + 10 + 18
  function row(geo, { xs, step, back: bk = 18, alt = false, cast = true, receive = false }) {
    const per = Math.ceil(span / step) + 1, n = alt ? per : per * xs.length
    // Мост и перила с метками поверхностей берут материал с текстурами библиотеки (look3d-texlib.js).
    const im = new THREE.InstancedMesh(geo, parts.materialFor ? parts.materialFor(geo) : parts.material, n)
    im.castShadow = cast; im.receiveShadow = receive; im.frustumCulled = false
    scene.add(im)
    let h = null
    if (parts.hull) { h = new THREE.InstancedMesh(geo, parts.hull, n); h.instanceMatrix = im.instanceMatrix; h.frustumCulled = false; scene.add(h) }
    const m4 = new THREE.Matrix4()
    const r = { im, last: NaN, update(cz) {
      const b = Math.floor(cz / step) * step
      if (b === r.last) return
      r.last = b
      let i = 0
      for (let k = 0; k < per; k++) {
        const z = b + bk - k * step, idx = Math.round(z / step)
        if (alt) im.setMatrixAt(i++, m4.makeTranslation(xs[((idx % xs.length) + xs.length) % xs.length], 0, z))
        else for (const x of xs) im.setMatrixAt(i++, m4.makeTranslation(x, 0, z))
      }
      im.instanceMatrix.needsUpdate = true
    } }
    rows.push(r)
    return r
  }

  let water = null
  // Стилизованная вода (look3d-water.js) на высоте y. keep: земля остаётся (острова и берега из
  // рельефа, по ним карта берега: мелководье и пена); пена и у опор моста и стен обрыва (ряды).
  function makeWater(y, keep) {
    // Полоса пены на предметах у воды (общий материал мира, look3d-world.js).
    WORLD_U.uWaterY.value = y
    if (water) { water.mesh.position.y = y; return }
    // Глубокая синяя вода, как у Puzzle Survive: светлее неба она выходила почти белой, как снег.
    water = waterSurface(L, { y, color: waterOf(look.setting, p, look.night), ground: keep ? ground : null, solids: () => rows.map((r) => r.im), version: () => terrainVer })
    L.waterSurface = water
    if (keep) return
    if (ground) ground.visible = false
    on = false
  }

  // Кусок обрыва длиной 8: бортик, полка под дорогой, каменная стена гранями до воды.
  function cliffGeo(W2, seed) {
    const r = rng(seed), out = [], depth = 13
    out.push(P('flat', shade(p.path, -0.12), [W2 + 0.6, 0.6, 4], [0, -0.62, 0]))
    for (const s of [-1, 1]) {
      out.push(P('flat', mix(p.path, '#ffffff', 0.25), [0.16, 0.14, 4.02], [s * (W2 + 0.12), 0.12, 0]))
      out.push(P('flat', mix(p.ground, p.leaf, 0.3), [0.5, 0.08, 4.02], [s * (W2 + 0.75), 0.02, 0]))
      for (let y = 0; y > -depth; y -= 2.6) for (let z = -3; z <= 3; z += 2.6) {
        const tone = shade(p.rock, (r() - 0.5) * 0.25 - (y < -6 ? 0.1 : 0))
        out.push(P('flat', tone, [0.5 + r() * 0.4, 1.4 + r() * 0.3, 1.4 + r() * 0.4], [s * (W2 + 1.15 + r() * 0.5 - y * 0.03), y - 1.2, z], [(r() - 0.5) * 0.2, (r() - 0.5) * 0.5, s * (r() - 0.5) * 0.25]))
      }
    }
    return parts.merge(out)
  }

  // Мост вида сеттинга (look3d-bridge.js) и что под ним: вода с островами, открытая вода,
  // пропасть, впадина на дне, каньон. Острова и берега из рельефа: земля опускается ниже воды у моста.
  function bridge(W2, x) {
    // opts.under ('open', 'sea', 'void'...) заменяет вид сеттинга: игра со своими островами берёт 'open'.
    const u = UNDER[opts.under || kit.under] || UNDER.open
    if (u.gap && ground && !isle) {
      isle = { u, x, w2: W2 }
      on = true
      if (u.water != null) makeWater(u.water, true)
      if (u.isles && u.water != null && opts.backdrop !== false && !backSea) backdrop(typeof opts.backdrop === 'string' ? opts.backdrop : SKYLINE[look.setting] || 'mountains', true)
    } else if (u.water != null) makeWater(u.water)
    else { if (ground) ground.visible = false; on = false }
    const r = row(parts.merge(bridgeParts(kit.bridge, parts.palette, W2, 48, rng(5), u)), { xs: [x], step: 48, back: 48, receive: true })
    r.im.receiveShadow = true
  }

  // road(mesh, opts): обочина у дороги из look3d (rails, signs, bridge, cliff).
  function road(mesh, o, width) {
    const W2 = width / 2, x = mesh.position.x
    cfg.flat = Math.max(cfg.flat, W2 + 1)
    dirty = true
    if (o.bridge) bridge(W2, x)
    else if (o.cliff) {
      makeWater(-12)
      row(cliffGeo(W2, 3), { xs: [x], step: 8, back: 24, receive: true })
    }
    if (o.rails) row(parts.geometry('rail', 5), { xs: [x - W2 - 0.45, x + W2 + 0.45], step: 4 })
    if (o.signs) row(parts.geometry('sign', 6), { xs: [x - W2 - 1.4, x + W2 + 1.4], step: 44, alt: true })
  }

  return {
    heightAt,
    dry,
    // Острова у моста: L.road сам сажает на них окружение сеттинга (KITS.isles).
    get isles() { return !!isle },
    kit,
    road,
    // Задник у горизонта (горы, город, скалы): L.sky прячет его, у панорамы свой дальний фон.
    get backdrop() { return back },
    water: makeWater,
    // Арена: ровный круг вместо полосы (scenery({ area }) зовёт сам, пока игра не задала рельеф).
    scenery(o) { if (on && o && o.area && cfg.auto) { cfg.area = (o.clear === undefined ? 4 : o.clear) + 1; dirty = true } },
    hills(o = {}) {
      if (o.on === false || o === false) on = false
      else if (ground) on = true
      Object.assign(cfg, o, { auto: false })
      dirty = true
    },
    update(dt, cz) {
      if (on && (dirty || ground.position.x !== bx || ground.position.z !== bz)) buildTerrain()
      if (back) back.position.copy(camera.position)
      for (const r of rows) r.update(cz)
      if (water) water.update(dt, camera.position.x, cz)
    },
  }
}
