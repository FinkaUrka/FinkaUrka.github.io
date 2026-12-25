/*
 * look3d-real-tree.js: настоящие деревья стиля «реализм» (Дима 01.12.2026 вечером, реализм-город: «деревья всё равно
 * какие-то квадраты» — гранёные кроны моделей golem-city@1 и шары-кроны деталей).
 *
 * Дерево кодом: ствол и ветви трубками с корой (сужаются, изгиб), крона из пучков листвы: в пучке три-четыре карточки
 * крест-накрест с рисунком листьев (атлас на холсте один раз, альфа-тест), нормали пучков от центра кроны (крона
 * освещается шаром, край лиственный). Породы: дуб, липа, берёза (белая кора), ель (лапы хвоей), пальма (вайи), куст.
 * Атлас светлый почти без цвета: цвет листвы и коры даёт палитра сеттинга (цвет вершин), как у look3d-leaf.js.
 *
 *   realLeafy(P, shade, look, rng)     // для look3d.js: { tree, pine, palm, bush, solid, material } вместо look3d-leaf.js
 *   realTreePieces(P, shade, c, r, kind) // детали одного дерева для склейки look3d-parts (kind: REAL_TREE_KINDS)
 *   makeRealForest(L, items, o)        // город: много деревьев, ступени дальности (вблизи модель, вдали щит-снимок)
 *     items [[x, z, размер, поворот], ...], o { kinds: ['linden', 'oak', 'birch'], touch, hide }
 *     -> { update(camera) каждый кадр, near, far (InstancedMesh по породам), count }
 * Дёшево: дерево ~700-900 треугольников, порода — один InstancedMesh вблизи и один щит вдали (look3d-toon-lod.js);
 * у камеры (вид из-за спины) дерево не рисуется, чтобы не закрывать кадр. Без DOM атласа нет (тесты под node: склейка
 * и раскладка без картинки).
 */
import * as THREE from 'three'
import { impostorGeometry, bakeImpostor, splitFar } from './look3d-toon-lod.js'

export const REAL_TREE_KINDS = ['oak', 'linden', 'birch', 'pine', 'palm', 'bush']
const S = 1024
// Прямоугольник холста (x0, y0, x1, y1, сверху вниз) -> uv [u0, v0, u1, v1] (текстура снизу вверх).
const rect = (x0, y0, x1, y1) => [x0 / S, 1 - y1 / S, x1 / S, 1 - y0 / S]
export const REAL_TREE_UV = {
  broad: rect(8, 8, 472, 472), needle: rect(520, 8, 984, 472), small: rect(8, 520, 472, 984),
  frond: rect(528, 520, 720, 1016), bark: rect(784, 528, 872, 1016), birch: rect(912, 528, 1000, 1016),
}
// Белая полоса (детали без текстуры).
export const REAL_TREE_SOLID = [1010 / S, 1 - 240 / S]

const g255 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)
const rgb = (r, g, b) => `rgb(${g255(r)},${g255(g)},${g255(b)})`

// Лист: заострённый на конце, шире к основанию (k — ширина), поворот a.
function leafPath(x, cx, cy, l, w, a) {
  x.save(); x.translate(cx, cy); x.rotate(a)
  x.beginPath(); x.moveTo(0, 0)
  x.bezierCurveTo(l * 0.25, -w, l * 0.7, -w * 0.8, l, 0)
  x.bezierCurveTo(l * 0.7, w * 0.8, l * 0.25, w, 0, 0)
  x.closePath()
}
// Пучок листьев на веточках: n листьев, длина l и ширина w, тон светлый с лёгкой разницей (зелень даёт вершина).
function clump(x, a, r, x0, y0, sz, o) {
  const C = sz / 2, cx = x0 + C, cy = y0 + C
  x.fillStyle = rgb(0.7, 0.72, 0.62); x.fillRect(x0, y0, sz, sz)
  // Веточки от середины низа наружу.
  const twigs = []
  for (let i = 0; i < o.twigs; i++) {
    const ang = -Math.PI / 2 + (r() - 0.5) * 2.6, len = sz * (0.3 + r() * 0.17)
    twigs.push([cx + (r() - 0.5) * sz * 0.1, cy + sz * 0.3, ang, len])
  }
  for (const [tx, ty, ang, len] of twigs) {
    for (const [ctx, col, wd] of [[x, rgb(0.36, 0.3, 0.24), o.twigW], [a, '#ffffff', o.twigW]]) {
      ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(tx, ty)
      ctx.quadraticCurveTo(tx + Math.cos(ang + 0.3) * len * 0.5, ty + Math.sin(ang + 0.3) * len * 0.5, tx + Math.cos(ang) * len, ty + Math.sin(ang) * len); ctx.stroke()
    }
  }
  const leaves = []
  for (let i = 0; i < o.n; i++) {
    const tw = twigs[i % twigs.length], t = 0.25 + r() * 0.8
    const px = tw[0] + Math.cos(tw[2]) * tw[3] * t + (r() - 0.5) * sz * 0.16, py = tw[1] + Math.sin(tw[2]) * tw[3] * t + (r() - 0.5) * sz * 0.16
    const d = Math.hypot(px - cx, py - cy)
    if (d > C * 0.92) continue
    leaves.push({ px, py, a: tw[2] + (r() - 0.5) * 2.2 + (o.droop ? 0.9 : 0), s: 0.75 + r() * 0.5, g: r(), d })
  }
  leaves.sort((p, q) => q.d - p.d)
  for (const lf of leaves) {
    const l = o.l * lf.s, w = o.w * lf.s, under = lf.g < 0.22
    const v = under ? 0.5 + lf.g * 0.6 : 0.72 + lf.g * 0.26 - (1 - lf.d / C) * 0.08
    leafPath(x, lf.px, lf.py, l, w, lf.a); x.fillStyle = rgb(v * (0.96 + lf.g * 0.06), v, v * (0.84 + lf.g * 0.1)); x.fill()
    x.strokeStyle = 'rgba(30,40,20,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(l * 0.05, 0); x.lineTo(l * 0.85, 0); x.stroke()
    if (o.serrate) { x.strokeStyle = 'rgba(20,30,10,0.25)'; x.stroke() }
    x.restore()
    leafPath(a, lf.px, lf.py, l, w, lf.a); a.fillStyle = '#ffffff'; a.fill(); a.restore()
  }
}
// Хвоя: веточки, по ним хвоинки парами вперёд под углом.
function needles(x, a, r, x0, y0, sz) {
  x.fillStyle = rgb(0.62, 0.66, 0.58); x.fillRect(x0, y0, sz, sz)
  const cx = x0 + sz / 2, base = y0 + sz * 0.96
  const twig = (sx, sy, ang, len, depth) => {
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len
    for (const [ctx, col] of [[x, rgb(0.4, 0.33, 0.26)], [a, '#ffffff']]) { ctx.strokeStyle = col; ctx.lineWidth = depth ? 2 : 4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke() }
    const n = Math.round(len / 5)
    for (let i = 1; i <= n; i++) {
      const t = i / n, px = sx + (ex - sx) * t, py = sy + (ey - sy) * t, nl = (16 + r() * 12) * (1 - t * 0.35)
      for (const sd of [-1, 1]) {
        const na = ang + sd * (0.55 + r() * 0.35), v = 0.6 + r() * 0.35
        const qx = px + Math.cos(na) * nl, qy = py + Math.sin(na) * nl
        x.strokeStyle = rgb(v * 0.95, v, v * 0.9); x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke()
        a.strokeStyle = '#ffffff'; a.lineWidth = 2.6; a.beginPath(); a.moveTo(px, py); a.lineTo(qx, qy); a.stroke()
      }
    }
    if (depth < 1) for (let k = 0; k < 6; k++) { const t = 0.15 + k * 0.13, s = k % 2 ? 1 : -1; twig(sx + (ex - sx) * t, sy + (ey - sy) * t, ang + s * (0.7 + r() * 0.3), len * (0.42 - k * 0.04), depth + 1) }
  }
  twig(cx, base, -Math.PI / 2, sz * 0.9, 0)
}
// Вайя пальмы: черешок по середине, листочки по обе стороны вперёд, к концу короче.
function frond(x, a, r, x0, y0, w, h) {
  x.fillStyle = rgb(0.66, 0.68, 0.56); x.fillRect(x0, y0, w, h)
  const cx = x0 + w / 2
  for (const [ctx, col] of [[x, rgb(0.55, 0.5, 0.36)], [a, '#ffffff']]) { ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx, y0 + h); ctx.lineTo(cx, y0 + 4); ctx.stroke() }
  for (let y = y0 + h - 16; y > y0 + 8; y -= 9) {
    const t = (y0 + h - y) / h, len = w * 0.48 * Math.sin(Math.PI * (0.12 + t * 0.8))
    for (const sd of [-1, 1]) {
      const v = 0.68 + r() * 0.28, ang = sd > 0 ? -0.5 - r() * 0.2 : Math.PI + 0.5 + r() * 0.2
      leafPath(x, cx, y, len, 5.5, ang); x.fillStyle = rgb(v, v, v * 0.88); x.fill(); x.restore()
      leafPath(a, cx, y, len, 5.5, ang); a.fillStyle = '#ffffff'; a.fill(); a.restore()
    }
  }
}
// Кора: светлая основа, волнистые тёмные борозды вдоль, поперечные трещинки; береста: белая, чёрные чёрточки.
function bark(x, a, r, x0, y0, w, h, birch) {
  x.fillStyle = birch ? rgb(0.93, 0.92, 0.88) : rgb(0.72, 0.7, 0.66); x.fillRect(x0, y0, w, h)
  a.fillStyle = '#ffffff'; a.fillRect(x0 - 8, y0 - 8, w + 16, h + 16)
  if (birch) {
    for (let i = 0; i < 70; i++) { const v = 0.08 + r() * 0.2, bw = 6 + r() * 30, bh = 1.5 + r() * 4; x.fillStyle = rgb(v, v, v); x.fillRect(x0 + r() * (w - bw), y0 + r() * h, bw, bh) }
    for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(40,36,30,0.45)'; x.beginPath(); x.ellipse(x0 + r() * w, y0 + r() * h, 6 + r() * 10, 10 + r() * 22, 0, 0, Math.PI * 2); x.fill() }
    return
  }
  for (let i = 0; i < 18; i++) {
    const bx = x0 + r() * w, wd = 2 + r() * 5, v = 0.28 + r() * 0.18
    x.strokeStyle = rgb(v, v * 0.95, v * 0.9); x.lineWidth = wd; x.beginPath()
    for (let y = y0; y <= y0 + h; y += 12) x.lineTo(bx + Math.sin(y * 0.045 + i * 1.7) * 4 + (r() - 0.5) * 2, y)
    x.stroke()
  }
  for (let i = 0; i < 60; i++) { const v = 0.3 + r() * 0.2; x.strokeStyle = rgb(v, v, v); x.lineWidth = 1 + r() * 2; const bx = x0 + r() * w, by = y0 + r() * h; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + 4 + r() * 10, by + (r() - 0.5) * 3); x.stroke() }
}

// Атлас: { map } (цвет и альфа, sRGB, мипы) или null без холста. Один на страницу.
let atlas = null
export function realTreeAtlas(rngFn) {
  if (atlas) return atlas
  const d = typeof document !== 'undefined' && document.createElement ? document : null
  if (!d) return null
  const mk = () => { const c = d.createElement('canvas'); c.width = c.height = S; return c }
  const col = mk(), alp = mk()
  const x = col.getContext('2d'), a = alp.getContext('2d')
  if (!x || !a || !x.getImageData) return null
  const r = rngFn(19)
  x.fillStyle = rgb(0.7, 0.72, 0.62); x.fillRect(0, 0, S, S)
  a.fillStyle = '#000000'; a.fillRect(0, 0, S, S)
  clump(x, a, r, 0, 0, 480, { n: 210, l: 46, w: 17, twigs: 7, twigW: 4 })
  needles(x, a, r, 512, 0, 480)
  clump(x, a, r, 0, 512, 480, { n: 260, l: 30, w: 13, twigs: 9, twigW: 2.5, droop: true, serrate: true })
  frond(x, a, r, 520, 512, 208, 512)
  bark(x, a, r, 776, 520, 104, 504, false)
  bark(x, a, r, 904, 520, 104, 504, true)
  x.fillStyle = '#ffffff'; x.fillRect(1000, 0, 24, 480); a.fillStyle = '#ffffff'; a.fillRect(1000, 0, 24, 480)
  const ci = x.getImageData(0, 0, S, S).data, ai = a.getImageData(0, 0, S, S).data
  const data = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++) {
    const src = y * S * 4, dst = (S - 1 - y) * S * 4
    for (let i = 0; i < S * 4; i += 4) { data[dst + i] = ci[src + i]; data[dst + i + 1] = ci[src + i + 1]; data[dst + i + 2] = ci[src + i + 2]; data[dst + i + 3] = ai[src + i] }
  }
  const map = new THREE.DataTexture(data, S, S)
  map.colorSpace = THREE.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  atlas = { map }
  return atlas
}

// ---------- геометрия ----------
// Накопитель вершин: положение, нормаль, uv (0..1 своего прямоугольника атласа), индексы.
function acc() { return { p: [], n: [], uv: [], i: [] } }
function geoOf(A) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2))
  g.setIndex(A.i)
  g.computeBoundingBox()
  return g
}
const V = (x, y, z) => new THREE.Vector3(x, y, z)
// Трубка по точкам pts с радиусами rad, sides граней; кора вдоль (v от 0 до 1 по длине, u по кругу).
function tube(A, pts, rad, sides) {
  const o = A.p.length / 3, t = new THREE.Vector3(), nx = new THREE.Vector3(), ny = new THREE.Vector3(), up = V(0, 1, 0)
  let len = 0
  const L = [0]
  for (let i = 1; i < pts.length; i++) { len += pts[i].distanceTo(pts[i - 1]); L.push(len) }
  for (let i = 0; i < pts.length; i++) {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize()
    nx.crossVectors(Math.abs(t.y) > 0.95 ? V(1, 0, 0) : up, t).normalize()
    ny.crossVectors(t, nx).normalize()
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, cx = Math.cos(a), sy = Math.sin(a)
      const ex = nx.x * cx + ny.x * sy, ey = nx.y * cx + ny.y * sy, ez = nx.z * cx + ny.z * sy
      A.p.push(pts[i].x + ex * rad[i], pts[i].y + ey * rad[i], pts[i].z + ez * rad[i])
      A.n.push(ex, ey, ez)
      A.uv.push(j / sides, len ? L[i] / len : 0)
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = o + i * (sides + 1) + j, b = a + sides + 1
    A.i.push(a, a + 1, b, a + 1, b + 1, b) // наружу (против часовой снаружи)
  }
}
// Карточка (обе стороны: свет одинаковый, сторона FrontSide): середина c, полуразмеры w и h, оси ux (вбок) и uy (вверх).
function card(A, c, ux, uy, w, h) {
  const nz = new THREE.Vector3().crossVectors(ux, uy).normalize()
  for (const sd of [1, -1]) {
    const o = A.p.length / 3
    for (const [sx, sy, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      const k = sd > 0 ? sx : -sx
      A.p.push(c.x + ux.x * w * k + uy.x * h * sy, c.y + ux.y * w * k + uy.y * h * sy, c.z + ux.z * w * k + uy.z * h * sy)
      A.n.push(nz.x * sd, nz.y * sd, nz.z * sd)
      A.uv.push(u, v)
    }
    A.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
}
// Пучок: три карточки крест-накрест с наклоном и одна почти лёжа.
function cluster(A, c, R, r) {
  const a0 = r() * Math.PI
  for (let k = 0; k < 3; k++) {
    const ang = a0 + (k * Math.PI) / 3, tilt = (r() - 0.5) * 0.6
    const ux = V(Math.cos(ang), 0, Math.sin(ang)), uy = V(-Math.sin(ang) * tilt, 1, Math.cos(ang) * tilt).normalize()
    card(A, c, ux, uy, R, R)
  }
  const ang = r() * Math.PI * 2
  card(A, V(c.x, c.y + R * 0.15, c.z), V(Math.cos(ang), 0, Math.sin(ang)), V(-Math.sin(ang), 0.35, Math.cos(ang)).normalize(), R * 0.95, R * 0.95)
}
// Ветка от точки a по направлению dir длиной len: изогнутая (к концу вверх или вниз на bend), радиус r0 -> r1.
function limb(B, a, dir, len, r0, r1, bend, sides, segs = 3) {
  const pts = [], rad = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    pts.push(V(a.x + dir.x * len * t, a.y + dir.y * len * t + bend * len * t * t, a.z + dir.z * len * t))
    rad.push(r0 + (r1 - r0) * t)
  }
  tube(B, pts, rad, sides)
  return pts
}
const dirOf = (az, el) => V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))

// Породы (единица — рост героя около 1,3; дерево деталей набора выше 3): ствол, ветви, пучки.
// Породы (единица — рост героя около 1,3; дерево деталей набора выше 3): ствол до кроны h, толщина r, крона —
// эллипсоид (полуоси rx, ry) с центром на высоте cy, пучков n (R — их размер), главных ветвей main, свисание droop.
const SPEC = {
  oak: { h: 1.1, r: 0.17, cy: 2.15, rx: 1.3, ry: 0.95, n: 30, R: [0.42, 0.58], main: 6, leaf: 'broad' },
  linden: { h: 1.35, r: 0.15, cy: 2.45, rx: 1.0, ry: 1.2, n: 30, R: [0.4, 0.55], main: 6, leaf: 'broad' },
  birch: { h: 1.5, r: 0.1, cy: 2.65, rx: 0.78, ry: 1.25, n: 34, R: [0.3, 0.4], main: 7, leaf: 'small', bark: 'birch', droop: 0.5, through: 1 },
}

// Детали одного дерева: [{ ...P(геометрия, цвет), uv: прямоугольник атласа, sph?, card? }]. c — палитра (leaf, wood).
export function realTreePieces(P, shade, c, r, kind = 'oak') {
  const B = acc(), out = []
  const leafGroups = [acc(), acc(), acc()]
  let crown = V(0, 2, 0)
  const jit = (a, b) => a + r() * (b - a)
  if (kind === 'pine') {
    // Ель: ствол до верха, мутовки лап (к верху короче), на лапе хвоя карточками вдоль, почти лёжа.
    const H = 3.6
    tube(B, [V(0, 0, 0), V(0.02, H * 0.5, 0.01), V(0, H, 0)], [0.14, 0.08, 0.015], 7)
    let w = 0
    for (let y = 0.55; y < H - 0.25; y += 0.3, w++) {
      const k = 1 - (y - 0.55) / (H - 0.6), n = 5, az0 = w * 0.9 + r()
      for (let b = 0; b < n; b++) {
        const az = az0 + (b / n) * Math.PI * 2, len = 0.25 + 1.15 * Math.pow(k, 0.95) * jit(0.85, 1.1)
        const d = dirOf(az, -0.18 - r() * 0.12), a = V(0, y, 0)
        if (len > 0.45) limb(B, a, d, len * 0.85, 0.035 * k + 0.01, 0.008, -0.05, 3, 1)
        const g = leafGroups[(w + b) % 3]
        // Хвоя: две карточки вдоль лапы, чуть свисает к концу.
        const mid = V(a.x + d.x * len * 0.55, a.y + d.y * len * 0.55 - 0.04, a.z + d.z * len * 0.55)
        const ux = V(d.x, d.y, d.z), side = V(-Math.sin(az), 0, Math.cos(az))
        card(g, mid, ux, V(side.x, 0.42, side.z).normalize(), len * 0.62, Math.max(0.26, len * 0.46))
        card(g, V(mid.x, mid.y + 0.04, mid.z), ux, V(0, 1, 0), len * 0.5, Math.max(0.14, len * 0.2))
      }
    }
    for (let k = 0; k < 2; k++) { const az = k * Math.PI / 2; card(leafGroups[k], V(0, H - 0.2, 0), V(Math.cos(az), 0, Math.sin(az)), V(0, 1, 0), 0.22, 0.42) }
    crown = V(0, H * 0.48, 0)
    out.push({ ...P(geoOf(B), c.wood, [1, 1, 1], [0, 0, 0]), uv: REAL_TREE_UV.bark })
    leafGroups.forEach((g, i) => out.push({ ...P(geoOf(g), shade(c.leaf, -0.12 + i * 0.05), [1, 1, 1], [0, 0, 0]), uv: REAL_TREE_UV.needle, sph: [crown.x, crown.y + 0.3, crown.z], card: true }))
    return out
  }
  if (kind === 'palm') {
    // Пальма: ствол дугой, на верху вайи лентой из четырёх кусков, свисают к концу.
    const H = 3.7, lean = 0.35 + r() * 0.25, az = r() * Math.PI * 2, lx = Math.cos(az), lz = Math.sin(az)
    const pts = [], rad = []
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V(lx * lean * t * t, H * t, lz * lean * t * t)); rad.push(0.16 - 0.05 * t) }
    tube(B, pts, rad, 7)
    const top = pts[6]
    const F = acc()
    const n = 10
    for (let f = 0; f < n; f++) {
      const fa = (f / n) * Math.PI * 2 + r() * 0.3, L = 1.5 + r() * 0.5, d = V(Math.cos(fa), 0, Math.sin(fa)), sd = V(-Math.sin(fa), 0, Math.cos(fa))
      const o = F.p.length / 3, segs = 4
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, w = 0.36 * Math.sin(Math.PI * Math.min(0.95, 0.08 + t * 0.9))
        const px = top.x + d.x * L * t, pz = top.z + d.z * L * t, py = top.y + 0.35 * Math.sin(t * 2.2) - 1.05 * t * t
        for (const s of [-1, 1]) { F.p.push(px + sd.x * w * s, py + 0.05 * (1 - t), pz + sd.z * w * s); F.n.push(0, 1, 0); F.uv.push(s < 0 ? 0 : 1, t) }
      }
      for (let i = 0; i < segs; i++) { const a = o + i * 2; F.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3) }
    }
    out.push({ ...P(geoOf(B), '#8a7d69', [1, 1, 1], [0, 0, 0]), uv: REAL_TREE_UV.bark })
    out.push({ ...P(geoOf(F), shade(c.leaf, -0.05), [1, 1, 1], [0, 0, 0]), uv: REAL_TREE_UV.frond, sph: [top.x, top.y - 0.6, top.z], card: true })
    return out
  }
  if (kind === 'bush') {
    const n = 8
    for (let k = 0; k < n; k++) {
      const az = (k / n) * Math.PI * 2 + r(), d = 0.15 + r() * 0.45, y = 0.35 + r() * 0.4
      const at = V(Math.cos(az) * d, y, Math.sin(az) * d)
      limb(B, V(0, 0, 0), at.clone().normalize(), at.length(), 0.03, 0.012, 0, 4, 1)
      cluster(leafGroups[k % 3], at, 0.34 + r() * 0.12, r)
    }
    cluster(leafGroups[0], V(0, 0.72, 0), 0.36, r)
    crown = V(0, 0.4, 0)
    out.push({ ...P(geoOf(B), c.wood, [1, 1, 1], [0, 0, 0]), uv: REAL_TREE_UV.bark })
    leafGroups.forEach((g, i) => out.push({ ...P(geoOf(g), shade(c.leaf, -0.04 + i * 0.06), [1, 1, 1], [0, 0, 0]), uv: REAL_TREE_UV.broad, sph: [crown.x, crown.y, crown.z], card: true }))
    return out
  }
  // Лиственное: ствол с изгибом до кроны; пучки по оболочке эллипсоида кроны (верх гуще) и немного внутри — крона
  // круглая и полная с любой стороны; главные ветви от ствола к частям кроны, тонкие веточки к пучкам.
  const sp = SPEC[kind] || SPEC.oak
  const lean = V((r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2)
  const C = V(lean.x * 2, sp.cy + jit(-0.1, 0.15), lean.z * 2)
  const top = sp.through ? V(C.x, C.y + sp.ry * 0.7, C.z) : V(lean.x, sp.h + jit(-0.05, 0.1), lean.z)
  tube(B, [V(0, 0, 0), V(lean.x * 0.4, top.y * 0.45, lean.z * 0.4), top], [sp.r * 1.15, sp.r * 0.85, sp.r * (sp.through ? 0.25 : 0.7)], 7)
  const centers = [], gold = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < sp.n; i++) {
    // Точки Фибоначчи по сфере, низ кроны реже (y от -0,55 до 1), часть внутрь (крона не пустая насквозь).
    const y = 1 - (i / (sp.n - 1)) * 1.55, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * gold + r() * 0.4
    const k = i % 5 === 4 ? 0.45 : jit(0.78, 1)
    centers.push([V(C.x + Math.cos(a) * rr * sp.rx * k, C.y + y * sp.ry * k, C.z + Math.sin(a) * rr * sp.rx * k), jit(sp.R[0], sp.R[1])])
  }
  // Главные ветви: к частям кроны (по кругу, вверх-наружу), с каждой тонкие веточки к ближним пучкам.
  const mains = []
  for (let m = 0; m < sp.main; m++) {
    const az = (m / sp.main) * Math.PI * 2 + r() * 0.5
    const from = sp.through ? V(lean.x, sp.h + (m / sp.main) * (top.y - sp.h) * 0.9, lean.z) : top
    const to = V(C.x + Math.cos(az) * sp.rx * 0.72, C.y + jit(-0.2, 0.45) * sp.ry - (sp.droop || 0) * 0.3, C.z + Math.sin(az) * sp.rx * 0.72)
    const d = to.clone().sub(from), len = d.length()
    mains.push(limb(B, from, d.normalize(), len, sp.r * 0.45, sp.r * 0.15, sp.droop ? -sp.droop * 0.4 : 0.05, 5))
  }
  for (const [p] of centers) {
    let best = null, bd = 1e9
    for (const pts of mains) for (const q of pts) { const dd = q.distanceToSquared(p); if (dd < bd) { bd = dd; best = q } }
    if (best && bd > 0.04) { const d = p.clone().sub(best), len = d.length() * 0.85; limb(B, best, d.normalize(), len, sp.r * 0.12, sp.r * 0.05, sp.droop ? -sp.droop * 0.3 : 0, 3, 1) }
  }
  let gi = 0
  for (const [p, R] of centers) cluster(leafGroups[gi++ % 3], p, R, r)
  crown = C
  const lt = sp.bark === 'birch' ? 0.1 : 0
  out.push({ ...P(geoOf(B), sp.bark === 'birch' ? '#d9d5cb' : c.wood, [1, 1, 1], [0, 0, 0]), uv: sp.bark === 'birch' ? REAL_TREE_UV.birch : REAL_TREE_UV.bark })
  leafGroups.forEach((g, i) => out.push({ ...P(geoOf(g), shade(c.leaf, -0.08 + i * 0.07 + lt), [1, 1, 1], [0, 0, 0]), uv: sp.leaf === 'small' ? REAL_TREE_UV.small : REAL_TREE_UV.broad, sph: [crown.x, crown.y - 0.25, crown.z], card: true }))
  return out
}

// Материал листвы и коры поверх материала стиля: атлас, альфа-тест, альфа на дальних мипах растёт (крона не тает).
export function realTreeMaterial(base, at) {
  const m = base.clone()
  const prev = base.onBeforeCompile
  m.onBeforeCompile = (sh, rr) => {
    if (prev) prev.call(m, sh, rr)
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', [
      '#ifdef USE_MAP',
      '{ vec2 dd = fwidth(vMapUv * ' + S.toFixed(1) + '); diffuseColor.a *= 1.0 + clamp(log2(max(dd.x, dd.y)), 0.0, 3.0) * 0.35; }',
      '#endif',
      '#include <alphatest_fragment>',
    ].join('\n'))
  }
  m.customProgramCacheKey = () => 'golem-real-tree-' + m.type
  m.userData = { ...base.userData, realSkip: true }
  m.alphaTest = 0.5
  if ('roughness' in m) { m.roughness = 0.88; m.metalness = 0 }
  if (at) m.map = at.map
  return m
}

// Для look3d.js в стиле «реализм»: деревья и кусты деталей набора — эти (L.prop, L.scenery, пачки, стройка, шутер).
export function realLeafy(P, shade, look, rngFn) {
  const broad = look.setting === 'nature' || look.setting === 'medieval' || look.setting === 'fantasy' ? 'oak' : 'linden'
  return {
    tree: (c, r) => realTreePieces(P, shade, c, r, broad),
    oak: (c, r) => realTreePieces(P, shade, c, r, 'oak'),
    linden: (c, r) => realTreePieces(P, shade, c, r, 'linden'),
    birch: (c, r) => realTreePieces(P, shade, c, r, 'birch'),
    pine: (c, r) => realTreePieces(P, shade, c, r, 'pine'),
    palm: (c, r) => realTreePieces(P, shade, c, r, 'palm'),
    bush: (c, r) => realTreePieces(P, shade, c, r, 'bush'),
    solid: REAL_TREE_SOLID,
    material: (base) => realTreeMaterial(base, realTreeAtlas(rngFn)),
  }
}

// Ступени дальности по качеству: ближе near (м) — дерево, дальше — щит; у камеры ближе hide (м) не рисуется.
export const FOREST_TIERS = { high: { near: 42 }, mid: { near: 30 }, low: { near: 20 } }

/**
 * Город: деревья items [[x, z, размер, поворот], ...] породами o.kinds по месту (через одно разные). Каждой породе
 * InstancedMesh вблизи (тень, не на телефоне) и щит вдали (снимок при сборке). update(camera) — раз в кадр: кто
 * перешёл порог, переписывает матрицы (без новых объектов). o.scale — множитель роста (у города дерево 6-7 м).
 */
export function makeRealForest(L, items, o = {}) {
  const kinds = o.kinds && o.kinds.length ? o.kinds : ['linden', 'oak', 'birch']
  const scene = L.scene, mat = L.parts.leafMaterial(), sc = o.scale || 1.8, Y = o.y || 0
  // Склейка породы деталями набора (look3d-parts geometry: uv атласа, цвет палитры, затенение низа), своё зерно.
  const groups = kinds.map((kind, vi) => ({ kind, g: L.parts.geometry(kind, 31 + vi * 17), items: [], far: [], el: [], near: null, imp: null }))
  items.forEach(([x, z, k, ry], i) => {
    const G = groups[(i * 7 + Math.floor(Math.abs(x * 3 + z))) % groups.length]
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, Y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0), new THREE.Vector3().setScalar((k || 1) * sc))
    G.items.push({ x, z }); G.far.push(0); G.el.push(m.elements.slice())
  })
  const light = { sky: L.hemi && L.hemi.color, ground: L.hemi && L.hemi.groundColor, hemi: L.hemi ? L.hemi.intensity : 1.6, sun: L.sun && L.sun.color, sunK: L.sun ? L.sun.intensity : 2.4 }
  for (const G of groups) {
    if (!G.items.length || !G.g) continue
    const n = G.items.length
    G.near = new THREE.InstancedMesh(G.g, mat, n)
    G.near.castShadow = !o.touch; G.near.receiveShadow = true
    G.near.userData.realSkip = true; G.near.userData.realDone = true; G.near.name = 'golem-real-tree'
    G.near.count = 0; G.near.frustumCulled = false
    scene.add(G.near)
    try {
      G.imp = new THREE.InstancedMesh(impostorGeometry(G.g.boundingBox), bakeImpostor(L.renderer, G.g, mat, light, o.touch ? 96 : 160), n)
      G.imp.material.alphaTest = 0.4
      G.imp.userData.realSkip = true; G.imp.userData.realDone = true; G.imp.name = 'golem-real-tree-far'
      G.imp.count = 0; G.imp.castShadow = false; G.imp.frustumCulled = false
      scene.add(G.imp)
    } catch (_) { G.imp = null }
  }
  const hide = o.hide || 2.6
  let lastX = 1e9, lastZ = 1e9, tierQ = ''
  function write(G, cam) {
    const A = G.near.instanceMatrix.array, B = G.imp ? G.imp.instanceMatrix.array : null
    let a = 0, b = 0
    for (let i = 0; i < G.items.length; i++) {
      const it = G.items[i]
      if (Math.abs(it.x - cam.x) < hide * sc * 0.6 && Math.abs(it.z - cam.z) < hide * sc * 0.6) continue
      if (G.far[i] && B) { B.set(G.el[i], b * 16); b++ } else if (!G.far[i]) { A.set(G.el[i], a * 16); a++ }
    }
    G.near.count = a; G.near.instanceMatrix.needsUpdate = true
    if (G.imp) { G.imp.count = b; G.imp.instanceMatrix.needsUpdate = true }
  }
  const api = {
    groups,
    get count() { return items.length },
    update(camera) {
      if (!camera) return
      const cam = camera.position, q = L.quality || 'high', d = (FOREST_TIERS[q] || FOREST_TIERS.mid).near
      const moved = Math.abs(cam.x - lastX) + Math.abs(cam.z - lastZ) > 0.5 || q !== tierQ
      if (!moved) return
      lastX = cam.x; lastZ = cam.z; tierQ = q
      for (const G of groups) {
        if (!G.near) continue
        splitFar(G.items, cam.x, cam.z, d * d, G.far)
        write(G, cam)
      }
    },
  }
  // L.forests: все леса сцены (стенды и тесты зовут update со своей камерой).
  ;(L.forests = L.forests || []).push(api)
  return api
}
