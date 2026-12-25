/*
 * look3d-leaf.js: лиственные деревья из карточек листвы (как в CIVIL WAR у Higgsfield).
 *
 * Атлас 512x512 рисуется на холсте один раз: пучок листьев с альфой (лист своим тоном и
 * выпуклостью, внутренние выше: пучок куполом), кора полосами, белый угол для деталей без
 * текстуры. Карта нормалей из высот (Собель, look3d-tex.js). Цвет даёт вершина (палитра
 * сеттинга), атлас только множит тон.
 * Дерево: ствол и ветви цилиндрами с корой, крона из пучков: в каждом 4 карточки крест-накрест
 * (обе стороны) и тёмное ядро, чтобы крона не просвечивала. Нормали карточек сферические от
 * центра кроны: крона освещается шаром (у toon ступенями), а край у неё лиственный.
 * Материал: alphaTest 0.5; на дальних мипах альфа растёт, поэтому листва не тает вдали.
 * Тени-заместители (look3d-shadow.js) запекают силуэт с дырами листвы (userData.leafMap).
 */
import * as THREE from 'three'
import { normalFrom } from './look3d-tex.js'

// Атлас: пучок 352x352 слева сверху, прозрачный зазор 32 до коры (столбец справа) и белой
// полосы снизу: на мипах до 1/32 кора не просачивается в край карточки.
const S = 512, LEAF = 352, GAP = 384
// Прямоугольники атласа в uv (холст сверху вниз, текстура снизу вверх).
export const LEAF_UV = [0, 1 - LEAF / S, LEAF / S, 1]
export const BARK_UV = [(GAP + 8) / S, 8 / S, (S - 8) / S, (S - 8) / S]
export const SOLID_UV = [GAP / 2 / S, (S - GAP) / 2 / S]

const shade = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)

// Лист-линза: острые концы, ширина w, длина l, поворот a.
function leafPath(x, cx, cy, l, w, a) {
  x.save(); x.translate(cx, cy); x.rotate(a)
  x.beginPath(); x.moveTo(-l / 2, 0); x.quadraticCurveTo(0, -w, l / 2, 0); x.quadraticCurveTo(0, w, -l / 2, 0); x.closePath()
}

// Атлас: { map (цвет и альфа, sRGB), normalMap } или null без холста (тесты под node).
const atlases = new Map()
export function leafAtlas(look, rng) {
  const d = typeof document !== 'undefined' && document.createElement ? document : null
  if (!d) return null
  const chunky = look.mat === 'toon'
  const key = chunky ? 'toon' : 'soft'
  if (atlases.has(key)) return atlases.get(key)
  const mk = () => { const c = d.createElement('canvas'); c.width = c.height = S; return c }
  const col = mk(), hgt = mk(), alp = mk()
  const x = col.getContext('2d'), h = hgt.getContext('2d'), a = alp.getContext('2d')
  if (!x || !h || !a || !x.getImageData) return null
  const r = rng(5)
  // Цвет: под листьями средний тон листвы (на мипах края не чернеют), альфа отдельно.
  x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, GAP, GAP)
  h.fillStyle = '#000000'; h.fillRect(0, 0, S, S)
  const R = LEAF * 0.44, C = LEAF / 2
  const n = chunky ? 42 : 140, L = chunky ? 70 : 34, W = chunky ? 30 : 14
  const leaves = []
  for (let i = 0; i < n; i++) {
    const ang = r() * Math.PI * 2, dist = Math.pow(r(), 0.7) * (R - L * 0.45)
    leaves.push({ px: C + Math.cos(ang) * dist, py: C + Math.sin(ang) * dist, rot: ang + (r() - 0.5) * 1.3, dist, s: 0.8 + r() * 0.4, g: r() })
  }
  // Сначала внешние: внутренние ложатся сверху, пучок выходит куполом.
  leaves.sort((p, q) => q.dist - p.dist)
  leaves.forEach((lf, i) => {
    const l = L * lf.s, w = W * lf.s, inner = 1 - lf.dist / R
    const g = shade(0.8 + lf.g * 0.2 - inner * 0.12)
    leafPath(x, lf.px, lf.py, l, w, lf.rot); x.fillStyle = `rgb(${g},${g},${g})`; x.fill()
    x.strokeStyle = `rgba(0,0,0,${chunky ? 0.22 : 0.16})`; x.lineWidth = chunky ? 2 : 1.2
    x.beginPath(); x.moveTo(-l * 0.42, 0); x.lineTo(l * 0.42, 0); x.stroke(); x.restore()
    leafPath(a, lf.px, lf.py, l, w, lf.rot); a.fillStyle = '#ffffff'; a.fill(); a.restore()
    // Высота: слой (внутренние выше) и выпуклость поперёк листа.
    const base = 0.25 + 0.5 * (i / n)
    leafPath(h, lf.px, lf.py, l, w, lf.rot)
    const gr = h.createLinearGradient(0, -w * 0.6, 0, w * 0.6)
    gr.addColorStop(0, `rgb(${shade(base)},${shade(base)},${shade(base)})`)
    gr.addColorStop(0.5, `rgb(${shade(base + 0.22)},${shade(base + 0.22)},${shade(base + 0.22)})`)
    gr.addColorStop(1, `rgb(${shade(base)},${shade(base)},${shade(base)})`)
    h.fillStyle = gr; h.fill(); h.restore()
  })
  // Кора: светлая основа, тёмные волнистые борозды вдоль ствола.
  x.fillStyle = '#d6d6d6'; x.fillRect(GAP, 0, S - GAP, S)
  h.fillStyle = '#b0b0b0'; h.fillRect(GAP, 0, S - GAP, S)
  for (let i = 0; i < 26; i++) {
    const x0 = GAP + 4 + r() * (S - GAP - 8), wd = 2 + r() * 4, g = shade(0.5 + r() * 0.2)
    for (const [ctx, c] of [[x, `rgb(${g},${g},${g})`], [h, '#202020']]) {
      ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.beginPath()
      for (let y = 0; y <= S; y += 16) ctx.lineTo(x0 + Math.sin(y * 0.05 + i) * 3, y)
      ctx.stroke()
    }
  }
  x.fillStyle = '#ffffff'; x.fillRect(0, GAP, GAP, S - GAP)
  h.fillStyle = '#808080'; h.fillRect(0, GAP, GAP, S - GAP)
  a.fillStyle = '#ffffff'; a.fillRect(GAP, 0, S - GAP, S); a.fillRect(0, GAP, GAP, S - GAP)

  // Цвет из одного холста, альфа из другого: DataTexture без премножения (холст его теряет).
  const ci = x.getImageData(0, 0, S, S).data, ai = a.getImageData(0, 0, S, S).data
  const data = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++) {
    const src = y * S * 4, dst = (S - 1 - y) * S * 4 // строки снизу вверх: как у CanvasTexture
    for (let i = 0; i < S * 4; i += 4) { data[dst + i] = ci[src + i]; data[dst + i + 1] = ci[src + i + 1]; data[dst + i + 2] = ci[src + i + 2]; data[dst + i + 3] = ai[src + i] }
  }
  const map = new THREE.DataTexture(data, S, S)
  map.colorSpace = THREE.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  const normalMap = normalFrom(hgt, 7, { wrap: false })
  const out = { map, normalMap }
  atlases.set(key, out)
  return out
}

// Карточка: два квадрата спиной к спине (свет с обеих сторон одинаковый, side FrontSide).
let card = null
function cardGeo() {
  if (card) return card
  const f = new THREE.PlaneGeometry(2, 2), b = new THREE.PlaneGeometry(2, 2).rotateY(Math.PI)
  const g = new THREE.BufferGeometry()
  for (const k of ['position', 'normal', 'uv']) {
    const A = f.attributes[k].array, B = b.attributes[k].array, out = new Float32Array(A.length + B.length)
    out.set(A); out.set(B, A.length)
    g.setAttribute(k, new THREE.BufferAttribute(out, f.attributes[k].itemSize))
  }
  const ia = f.index.array, n = f.attributes.position.count
  g.setIndex([...ia, ...Array.from(b.index.array, (v) => v + n)])
  g.computeBoundingBox()
  card = g
  return g
}
let core = null
const coreGeo = () => core || (core = new THREE.IcosahedronGeometry(1, 1))

const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3()

// Крона из пучков: clusters [[x, y, z, R], ...]. P: конструктор деталей из look3d-parts.js.
export function canopy(P, shade, leaf, clusters, r, o = {}) {
  const out = [], K = [0, 0, 0]
  let wsum = 0
  for (const [x, y, z, R] of clusters) { K[0] += x * R; K[1] += y * R; K[2] += z * R; wsum += R }
  K[0] /= wsum; K[1] /= wsum; K[2] /= wsum
  clusters.forEach(([x, y, z, R], i) => {
    const top = (y - K[1]) * 0.12
    const lc = shade(leaf, 0.08 + top + (r() - 0.5) * 0.1)
    // Ядро темнее: тень внутри кроны. Без обводки (её дают ствол и ветви).
    out.push({ ...P(coreGeo(), shade(leaf, -0.28), [R * 0.7, R * 0.64, R * 0.7], [x, y, z]), core: true })
    const sph = [K[0] * 0.6 + x * 0.4, K[1] * 0.6 + y * 0.4, K[2] * 0.6 + z * 0.4]
    const a0 = r() * Math.PI
    const s = R * (o.cardK || 1.18)
    for (let k = 0; k < 3; k++) out.push({ ...P(cardGeo(), lc, [s, s, s], [x, y, z], [(r() - 0.5) * 0.5, a0 + (k * Math.PI) / 3, (r() - 0.5) * 0.3]), uv: LEAF_UV, sph, card: true })
    out.push({ ...P(cardGeo(), shade(lc, 0.06), [s, s, s], [x, y + R * 0.1, z], [-Math.PI / 2 + (r() - 0.5) * 0.4, r() * 6, 0]), uv: LEAF_UV, sph, card: true })
  })
  return out
}

// Ветка цилиндром от точки a к точке b, толщина t.
export function branch(P, color, a, b, t) {
  tmpV.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = tmpV.length()
  tmpQ.setFromUnitVectors(Y, tmpV.normalize())
  tmpE.setFromQuaternion(tmpQ)
  return { ...P('cyl', color, [t, len / 2, t], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [tmpE.x, tmpE.y, tmpE.z]), uv: BARK_UV }
}

// Лиственное дерево и куст (PROPS.tree и PROPS.bush при look.leaves).
export function leafyTree(P, shade, c, r) {
  const j = () => (r() - 0.5) * 0.24
  const cl = [[j(), 2.15 + j(), j(), 1.0], [0.72 + j(), 1.8 + j(), 0.3, 0.74], [-0.64 + j(), 1.86 + j(), -0.3, 0.72], [0.12, 2.8 + j(), -0.1 + j(), 0.62], [-0.22 + j(), 2.0, 0.66, 0.6], [0.36, 2.16 + j(), -0.64, 0.58]]
  const out = [{ ...P('cyl', c.wood, [0.2, 0.8, 0.2], [0, 0.8, 0]), uv: BARK_UV }]
  for (const k of [1, 2, 5]) out.push(branch(P, shade(c.wood, 0.05), [0, 1.35, 0], [cl[k][0] * 0.8, cl[k][1] - 0.15, cl[k][2] * 0.8], 0.07))
  return out.concat(canopy(P, shade, c.leaf, cl, r))
}
export function leafyBush(P, shade, c, r) {
  return canopy(P, shade, c.leaf, [[0, 0.46, 0, 0.6], [0.5, 0.36, 0.12, 0.46], [-0.44, 0.36, -0.12, 0.44]], r, { cardK: 1.15 })
}

// Материал листвы поверх материала стиля: атлас, карта нормалей, alphaTest, альфа на мипах.
export function leafMaterial(base, atlas, o = {}) {
  const m = base.clone()
  const prev = base.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', [
      '#ifdef USE_MAP',
      '{ vec2 dd = fwidth(vMapUv * ' + S.toFixed(1) + '); diffuseColor.a *= 1.0 + clamp(log2(max(dd.x, dd.y)), 0.0, 3.0) * 0.3; }',
      '#endif',
      '#include <alphatest_fragment>',
    ].join('\n'))
  }
  m.customProgramCacheKey = () => 'golem-leaf-' + m.type
  m.userData.look = base.userData.look
  m.alphaTest = 0.5
  if (atlas) {
    m.map = atlas.map
    if (o.normal !== false) { m.normalMap = atlas.normalMap; m.normalScale = new THREE.Vector2(o.normal || 0.8, o.normal || 0.8) }
  }
  return m
}
