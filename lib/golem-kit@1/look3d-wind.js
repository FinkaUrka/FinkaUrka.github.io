/*
 * look3d-wind.js: один ветер на весь мир (приём 3 задания bruno-look). По мотивам folio-2025 (Bruno Simon), MIT:
 * sources/Game/Wind.js (направление, сила, своё время, два слоя шума по месту), World/Leaves.js (листья на земле,
 * ветер и герой их гонят), World/WindLines.js (белые линии ветра). TSL переведён на GLSL, шум кодом (без текстуры).
 *
 *   const W = makeWind(L, { strength, angle })   // look3d.js сам: L.wind
 *   W.set(0.8, Math.PI * 0.6)                    // сила 0..1 и угол; качает траву, деревья, кусты, флаги, листья
 *
 * WIND_GLSL: windAt(xz) -> смещение по направлению ветра с порывами (тот же шум, что у листьев на земле).
 * swayMaterial(base, kind, h): копия материала с качанием верхушки (дерево, куст, пальма) или полотна (флаг).
 * Листья на земле (makeLeaves) — по ступени качества: только high. Линии ветра (makeLines) выключены везде
 * (WIND_TIERS: lines 0, Дима 01.12); код оставлен, чтобы вернуть одним числом.
 * DOM не нужен для униформ, шума и материалов: тесты гоняют модуль под node.
 */
import * as THREE from 'three'

// x, y: направление (по x и z мира), z: сила 0..1, w: своё время ветра (бежит быстрее при сильном ветре).
export const WIND_U = { uWind: { value: new THREE.Vector4(Math.sin(Math.PI * 0.6), Math.cos(Math.PI * 0.6), 0.5, 0) } }
// Сила по сеттингу: под водой течение слабое, в космосе ветра нет.
export const WIND_SET = { nature: 0.5, medieval: 0.5, fantasy: 0.45, desert: 0.6, modern: 0.4, retro: 0.4, cyberpunk: 0.3, underwater: 0.25, space: 0 }
// Сколько листьев на земле и линий ветра по ступени. Дима 01.12: на средней ступени их нет (скорость «Толпы» и «Стройки»).
// Дима 01.12 вечером (мульт-город: «откуда там опять ветерки»): линий ветра нет нигде, ни на одной ступени.
export const WIND_TIERS = { high: { leaves: 200, lines: 0 }, mid: { leaves: 0, lines: 0 }, low: { leaves: 0, lines: 0 } }
// Что качается: дерево и куст верхушкой (доля высоты, с которой начинается качание), флаг полотном.
export const SWAY = { tree: 0.35, pine: 0.3, palm: 0.4, acacia: 0.4, bush: 0, cactus: 0.6, seaweed: 0, coral: 0.5, flag: -1 }

// Шум значений кодом (как текстура perlin у Bruno: два слоя, второй крупнее и медленнее).
export const WIND_GLSL = `uniform vec4 uWind;
float gwHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float gwNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( gwHash( i ), gwHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gwHash( i + vec2( 0.0, 1.0 ) ), gwHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
vec2 windAt( vec2 xz ) {
  vec2 p = xz * 0.5;
  float n = gwNoise( p * 0.2 + uWind.xy * uWind.w ) - 0.5 + gwNoise( p * 0.1 + uWind.xy * uWind.w * 0.2 ) - 0.5;
  return uWind.xy * ( n * 1.6 + 0.3 ) * uWind.z;
}`
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
// То же в JS (листья на земле): смещение [x, z] в точке.
export function windAt(x, z) {
  const W = WIND_U.uWind.value, px = x * 0.5, pz = z * 0.5
  const n = noise(px * 0.2 + W.x * W.w, pz * 0.2 + W.y * W.w) - 0.5 + noise(px * 0.1 + W.x * W.w * 0.2, pz * 0.1 + W.y * W.w * 0.2) - 0.5
  const k = (n * 1.6 + 0.3) * W.z
  return [W.x * k, W.y * k]
}

// Качание: вершина в мире сдвигается по ветру в её корне (место предмета), сильнее к верхушке. Тени не качаются.
const SWAY_VERT = `vec4 gwW = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
gwW = batchingMatrix * gwW;
vec4 gwR = modelMatrix * batchingMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
#elif defined( USE_INSTANCING )
gwW = instanceMatrix * gwW;
vec4 gwR = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
#else
vec4 gwR = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
#endif
gwW = modelMatrix * gwW;
float gwK = clamp( ( transformed.y - uSwayH.x ) / max( 0.05, uSwayH.y - uSwayH.x ), 0.0, 1.0 );
gwW.xz += windAt( gwR.xz ) * gwK * gwK * uSwayH.z;
vec4 mvPosition = viewMatrix * gwW;
gl_Position = projectionMatrix * mvPosition;`
// Флаг: полотно (дальше от древка по x) волной поперёк и по ветру.
const FLAG_VERT = `{ float gwF = smoothstep( 0.04, 0.7, abs( transformed.x ) );
  transformed.z += sin( transformed.x * 9.0 - uWind.w * 90.0 ) * 0.07 * gwF * ( 0.3 + uWind.z );
  transformed.y += sin( transformed.x * 6.0 - uWind.w * 70.0 ) * 0.025 * gwF; }`

const swayCache = new Map()
// swayMaterial(base, kind, h): h высота предмета (от неё доля SWAY[kind]); один материал на base, вид и высоту.
export function swayMaterial(base, kind, h = 2) {
  const s = SWAY[kind]
  if (s === undefined || !base) return base
  const key = base.uuid + kind + (Math.round(h * 20) / 20)
  if (swayCache.has(key)) return swayCache.get(key)
  const m = base.clone()
  const prev = base.onBeforeCompile, k0 = base.customProgramCacheKey
  const flag = s < 0
  m.userData = { ...base.userData, sway: kind }
  if (base.userData.own) m.userData.own = () => m.clone()
  const sw = { value: new THREE.Vector3(h * Math.max(0, s), h, Math.min(0.55, 0.12 + h * 0.06)) }
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r)
    sh.uniforms.uWind = WIND_U.uWind
    sh.uniforms.uSwayH = sw
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + WIND_GLSL + '\nuniform vec3 uSwayH;')
    sh.vertexShader = flag ? sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FLAG_VERT) : sh.vertexShader.replace('#include <project_vertex>', SWAY_VERT)
  }
  m.customProgramCacheKey = function () { return (k0 ? k0.call(base) : '') + (flag ? '-flag' : '-sway') }
  swayCache.set(key, m)
  return m
}

// ---------- листья на земле ----------
// Лист: квадрат, сжатый к одному краю (как у Bruno), лежит плашмя; цвет по экземпляру (осенние тона палитры).
function leafGeo() {
  const g = new THREE.PlaneGeometry(1, 1)
  const a = g.attributes.position.array
  a[0] += 0.15; a[3] -= 0.15; a[6] += 0.15; a[9] -= 0.15
  g.rotateX(-Math.PI / 2)
  return g
}
export function makeLeaves(L, o = {}) {
  const THREE_ = THREE, look = L.look, p = look.palette
  const max = WIND_TIERS.high.leaves
  const mat = new THREE_.MeshLambertMaterial({ side: THREE_.DoubleSide })
  const mesh = new THREE_.InstancedMesh(leafGeo(), mat, max)
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = true
  mesh.userData.hull = true
  mesh.name = 'golem-leaves'
  const r = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(o.seed || 7)
  const tones = [p.leaf || p.scenery, p.wood, p.gold || p.accent, p.danger].filter(Boolean)
  const col = new THREE_.Color(), size = 22
  const S = []
  for (let i = 0; i < max; i++) {
    const t = tones[i % tones.length]
    col.set(t).lerp(new THREE_.Color('#a8682e'), 0.2 + r() * 0.35).multiplyScalar(0.62 + r() * 0.3)
    mesh.setColorAt(i, col)
    S.push({ x: (r() - 0.5) * size, y: 0, z: (r() - 0.5) * size, vx: 0, vy: 0, vz: 0, w: 0.1 + r() * 0.1, s: 0.12 + r() * 0.1, ry: r() * 6.3, ok: false })
  }
  let count = 0, mask = o.mask || null, on = true, tierName = 'mid'
  const m4 = new THREE_.Matrix4(), q = new THREE_.Quaternion(), e = new THREE_.Euler(), v3 = new THREE_.Vector3(), s3 = new THREE_.Vector3()
  const hero = new THREE_.Vector3(), heroV = new THREE_.Vector3()
  let heroOk = false
  const api = {
    mesh,
    get count() { return count },
    tier(t) { tierName = WIND_TIERS[t] ? t : tierName; count = on ? WIND_TIERS[tierName].leaves : 0; mesh.count = count; mesh.visible = count > 0; return api },
    // Выключить (карта сверху у защиты башнями и стройки: листья там мелкие крапинки, как грязь).
    set(v) { on = !!v; return api.tier(tierName) },
    mask(fn) { mask = fn || null; for (const l of S) l.ok = false; return api },
    update(dt, focus, heroPos) {
      if (!count || !focus) return
      if (heroPos) { if (heroOk) heroV.subVectors(heroPos, hero).divideScalar(Math.max(dt, 1e-3)); hero.copy(heroPos); heroOk = true }
      const W = WIND_U.uWind.value, hs = Math.min(8, heroV.length())
      for (let i = 0; i < count; i++) {
        const l = S[i]
        // Квадрат вокруг точки внимания: ушедший за край лист появляется на другом краю.
        let moved = false
        if (l.x - focus.x > size / 2) { l.x -= size; moved = true } else if (focus.x - l.x > size / 2) { l.x += size; moved = true }
        if (l.z - focus.z > size / 2) { l.z -= size; moved = true } else if (focus.z - l.z > size / 2) { l.z += size; moved = true }
        if (moved || !l.ok) { l.ok = true; l.hide = !!(mask && !mask(l.x, l.z)); l.y = 0; l.vx = l.vy = l.vz = 0 }
        if (l.hide) { m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue }
        // Ветер: порыв там, где шум ниже силы (как у Bruno), лёгкие листья летят дальше.
        const n = noise(l.x * 0.04 + W.x * W.w, l.z * 0.04 + W.y * W.w)
        const push = Math.max(0, W.z - n * 0.9) * l.w * 6
        l.vx += W.x * push * dt * 10; l.vz += W.y * push * dt * 10
        // Герой гонит листья с дороги: в стороны и вперёд по ходу.
        if (heroOk && hs > 0.6) {
          const dx = l.x - hero.x, dz = l.z - hero.z, d = Math.hypot(dx, dz)
          if (d < 1.3 && Math.abs(l.y - hero.y) < 1.5) { const k = (1.3 - d) / 1.3 * hs; l.vx += (dx / (d || 1) * 2 + heroV.x * 0.4) * k * dt * 6; l.vz += (dz / (d || 1) * 2 + heroV.z * 0.4) * k * dt * 6 }
        }
        const sp = Math.hypot(l.vx, l.vz)
        // Унесло ветром или героем на дорогу, в воду, на пол движка — лист пропадает (как трава, только где маска).
        if (mask && sp > 0.02 && !mask(l.x, l.z)) { l.hide = true; m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue }
        l.vy = Math.min(2, sp) * 0.9 * Math.max(0, 1 - l.y / 3) - 9.8 * l.w * 0.6
        const damp = Math.min(1, (l.y > 0.05 ? 1.5 : 2.6) * dt)
        l.vx *= 1 - damp; l.vz *= 1 - damp
        l.x += l.vx * dt; l.z += l.vz * dt; l.y = Math.max(0, l.y + l.vy * dt)
        const g = L.heightAt ? L.heightAt(l.x, l.z) : 0
        const fl = Math.min(1, l.y * 1.2)
        e.set(Math.sin(l.z * 3) * fl * 1.2, l.ry + l.x * 0.3 * fl, Math.sin(l.x * 3) * fl * 1.2)
        m4.compose(v3.set(l.x, g + 0.03 + l.y, l.z), q.setFromEuler(e), s3.setScalar(l.s))
        mesh.setMatrixAt(i, m4)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
  }
  return api
}

// ---------- линии ветра ----------
// Лента по волнистой кривой (WindLineGeometry у Bruno): ratio 0..1 вдоль; толщина растёт и гаснет по ходу progress.
function lineGeo(len = 7, n = 30) {
  const pts = []
  for (let i = 0; i < 4; i++) pts.push(new THREE.Vector3(0, (i % 2) - 0.5, -len / 2 + (i * len) / 3))
  const curve = new THREE.CatmullRomCurve3(pts), P = curve.getPoints(n)
  const pos = [], ratio = [], side = [], idx = []
  P.forEach((pt, i) => { for (const s of [-1, 1]) { pos.push(pt.x, pt.y, pt.z); ratio.push(i / n); side.push(s) } if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('ratio', new THREE.Float32BufferAttribute(ratio, 1))
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), len)
  return g
}
const LINE_VERT = `attribute float ratio; attribute float side; uniform float uProg; uniform float uThick; varying float vA;
#include <fog_pars_vertex>
void main() {
  float base = smoothstep( 0.0, 1.0, 1.0 - abs( ratio - 0.5 ) * 2.0 );
  float prog = smoothstep( 0.0, 1.0, 1.0 - abs( ratio - ( uProg * 3.0 - 1.0 ) ) );
  vec4 w = modelMatrix * vec4( position, 1.0 );
  w.xyz += normalize( vec3( 0.0, 1.0, -0.6 ) ) * side * uThick * base * prog;
  // У камеры линия гаснет: из-за спины она иначе широкой белой полосой через весь кадр.
  vA = base * prog * smoothstep( 5.0, 10.0, distance( w.xyz, cameraPosition ) );
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
const LINE_FRAG = `uniform vec3 uCol; varying float vA;
#include <fog_pars_fragment>
void main() { gl_FragColor = vec4( uCol, 0.75 * smoothstep( 0.0, 0.25, vA ) );
  #include <fog_fragment>
}`
export function makeLines(L, o = {}) {
  const geo = lineGeo()
  const pool = []
  for (let i = 0; i < WIND_TIERS.high.lines; i++) {
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uProg: { value: 0 }, uThick: { value: 0.07 }, uCol: { value: new THREE.Color(o.color || '#ffffff') } }]),
      vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geo, m)
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    mesh.userData.hull = true
    mesh.name = 'golem-windline'
    pool.push({ mesh, t: -1, dur: 4 })
  }
  let n = 0, wait = 0.6
  const r = Math.random
  return {
    pool,
    tier(t) { n = (WIND_TIERS[t] || WIND_TIERS.mid).lines; for (const l of pool.slice(n)) { l.mesh.visible = false; l.t = -1 } },
    update(dt, focus) {
      const W = WIND_U.uWind.value
      if (!n || !focus || W.z < 0.15) { for (const l of pool) l.mesh.visible = false; return }
      wait -= dt
      if (wait <= 0) {
        wait = (0.3 + r() * 1.7) / (0.5 + W.z)
        const l = pool.slice(0, n).find((x) => x.t < 0)
        if (l) {
          l.t = 0; l.dur = 2 + (1 - W.z) * 4
          const ang = Math.atan2(W.x, W.y), cam = L.camera ? L.camera.position : null
          // Место вокруг точки внимания, но не ближе 9 м к камере (вид из-за спины).
          let x = 0, z = 0
          for (let k = 0; k < 6; k++) { x = focus.x + (r() - 0.5) * 18; z = focus.z + (r() - 0.5) * 18 - 3; if (!cam || Math.hypot(x - cam.x, z - cam.z) > 9) break }
          l.mesh.position.set(x, 1.4 + r() * 1.6, z)
          l.mesh.rotation.set(0, ang, 0)
          l.mesh.visible = true
        }
      }
      for (const l of pool) {
        if (l.t < 0) continue
        l.t += dt
        const k = l.t / l.dur
        l.mesh.material.uniforms.uProg.value = k
        l.mesh.position.x += W.x * dt * 0.4; l.mesh.position.z += W.y * dt * 0.4
        if (k >= 1) { l.t = -1; l.mesh.visible = false }
      }
    },
  }
}

// makeWind(L, { strength, angle, leaves, lines }) -> { set, update(dt), tier(q), leaves, lines }
export function makeWind(L, o = {}) {
  const look = L.look, W = WIND_U.uWind.value
  const base = o.strength !== undefined ? +o.strength : WIND_SET[look.setting] !== undefined ? WIND_SET[look.setting] : 0.4
  W.z = Math.max(0, Math.min(1, base))
  const ang = o.angle !== undefined ? +o.angle : Math.PI * 0.6
  W.x = Math.sin(ang); W.y = Math.cos(ang)
  const api = {
    leaves: null, lines: null,
    get strength() { return W.z },
    set(k, a) { if (k !== undefined) W.z = Math.max(0, Math.min(1, +k || 0)); if (a !== undefined) { W.x = Math.sin(a); W.y = Math.cos(a) } return api },
    update(dt, focus, hero) {
      W.w = (W.w + dt * 0.1 * (0.3 + W.z)) % 1000
      if (api.leaves) api.leaves.update(dt, focus, hero)
      if (api.lines) api.lines.update(dt, focus)
    },
    tier(q) { if (api.leaves) api.leaves.tier(q); if (api.lines) api.lines.tier(q) },
  }
  return api
}
