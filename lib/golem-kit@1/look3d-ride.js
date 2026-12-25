/*
 * look3d-ride.js: машины для look3d.js. L.vehicle({ kind: 'car' | 'kart' | 'truck' | 'bike', color, stripes, spoiler, body }).
 * body у легковой: coupe (по умолчанию) | muscle | sport | pickup (CAR_BODIES).
 *
 * Кузов склеен из деталей стиля (в low-poly гранёный профиль с фасками, в мультяшном
 * скруглённые коробки с обводкой, в неоне тёмный кузов со светящимися полосами).
 * Игра только двигает машину (position, rotation.y): колёса крутятся, передние
 * поворачивают, кузов кренится и приседает сами по её движению. Без DOM: тесты под node.
 */
import * as THREE from 'three'
import { P, mix, shade } from './look3d-parts.js'
import { buildHero } from './look3d-hero.js'

const DARK = '#22252e'
const GLASS = '#27324a'
const TAIL = '#ff3348'
const HEAD = '#fff3c9'

// Профиль кузова сбоку [[z, y], ...] (перед в -z), вытянутый на ширину 2 * halfW вдоль x, с фаской.
// segs: ступени фаски (1 гранёная, 3 скруглённая). Готовые профили по ключу: та же форма не строится заново.
const profiles = new Map()
// taper: [y0, y1, k] заужение кверху: выше y0 ширина плавно уменьшается до доли k на y1 (плечи кузова, наклон стёкол).
function profileGeo(pts, halfW, bevel, segs = 1, taper = null) {
  const key = JSON.stringify([pts, halfW, bevel, segs, taper])
  if (profiles.has(key)) return profiles.get(key)
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))
  const depth = Math.max(0.01, halfW * 2 - bevel * 2)
  const g = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, curveSegments: 1, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: segs })
  g.translate(0, 0, -depth / 2)
  g.rotateY(-Math.PI / 2)
  if (taper) {
    const [y0, y1, k] = taper, pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) { const t = Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0))); pos.setX(i, pos.getX(i) * (1 - (1 - k) * t * t * (3 - 2 * t))) }
    g.computeVertexNormals()
  }
  profiles.set(key, g)
  return g
}

// Колесо: шина, диск, ступица. Ось вдоль x, центр в нуле. Шина десятигранная в low-poly, круглая иначе.
const tyres = new Map()
function wheelPieces(r, hw, rim, segs) {
  let g = tyres.get(segs)
  if (!g) { g = new THREE.CylinderGeometry(1, 1, 2, segs); tyres.set(segs, g) }
  return [
    P(g, DARK, [r, hw, r], [0, 0, 0], [0, 0, Math.PI / 2]),
    P(g, rim, [r * 0.58, hw * 1.08, r * 0.58], [0, 0, 0], [0, 0, Math.PI / 2]),
    P('hex', shade(rim, -0.25), [r * 0.2, hw * 1.16, r * 0.2], [0, 0, 0], [0, 0, Math.PI / 2]),
  ]
}

const hexLight = (col, s, p, glow) => P('hex', col, [s, 0.03, s], p, [Math.PI / 2, 0, 0], glow)

// Детали кузова по виду. Возвращает { pieces, wheels: [[x, y, z, r, hw, front]], exhaust: [[x, y, z, dx, dy, dz]], seat }.
// Силуэты легковой машины (Дима 28.11.2026: «машинки будто сильно кубические»): профиль кузова сбоку со скошенным
// капотом и багажником и вырезами колёсных арок, стеклянный верх уже кузова с покатыми стёклами и крышей цвета
// кузова. body: [[z, y], ...] от переднего бампера по днищу назад и поверху вперёд (перед в -z), cab: стёкла,
// roof: крыша поверх стёкол; hood и trunk: отрезки для полос; wheels: [z, r] передней и задней оси; lamp: высота фар.
const BODIES = {
  coupe: { w: 0.96, body: [[-2.1, 0.36], [2.08, 0.36], [2.14, 0.7], [1.95, 0.86], [1.2, 0.92], [-1.05, 0.86], [-1.92, 0.76], [-2.16, 0.6]],
    cab: [[-1.05, 0.86], [1.2, 0.92], [0.82, 1.3], [-0.22, 1.33]], roof: [[-0.2, 1.3], [0.8, 1.27], [0.77, 1.35], [-0.18, 1.38]],
    hood: [[-1.92, 0.76], [-1.05, 0.86]], trunk: [[1.2, 0.92], [1.95, 0.86]], wheels: [[-1.32, 0.4], [1.35, 0.42]], lamp: 0.66, tail: 0.74 },
  muscle: { w: 1.0, body: [[-2.22, 0.38], [2.16, 0.38], [2.2, 0.8], [2.02, 0.92], [0.95, 0.94], [-0.95, 0.9], [-2.02, 0.84], [-2.24, 0.64]],
    cab: [[-0.95, 0.9], [0.95, 0.94], [0.62, 1.24], [-0.18, 1.26]], roof: [[-0.16, 1.23], [0.6, 1.21], [0.58, 1.29], [-0.14, 1.31]],
    hood: [[-2.02, 0.84], [-0.95, 0.9]], trunk: [[0.95, 0.94], [2.02, 0.92]], wheels: [[-1.4, 0.42], [1.38, 0.45]], lamp: 0.7, tail: 0.8, scoop: true },
  sport: { w: 0.98, body: [[-2.15, 0.32], [2.1, 0.32], [2.14, 0.68], [1.75, 0.8], [0.9, 0.84], [-1.2, 0.7], [-2.18, 0.5]],
    cab: [[-1.2, 0.7], [0.9, 0.84], [0.48, 1.12], [-0.22, 1.15]], roof: [[-0.2, 1.12], [0.46, 1.1], [0.44, 1.17], [-0.18, 1.2]],
    hood: [[-2.18, 0.5], [-1.2, 0.7]], trunk: [[0.9, 0.84], [1.75, 0.8]], wheels: [[-1.3, 0.38], [1.32, 0.41]], lamp: 0.55, tail: 0.66 },
  pickup: { w: 1.0, body: [[-2.2, 0.44], [2.2, 0.44], [2.22, 0.98], [-1.15, 0.98], [-2.02, 0.9], [-2.24, 0.68]],
    cab: [[-1.15, 0.98], [0.25, 0.98], [0.2, 1.52], [-0.62, 1.54]], roof: [[-0.6, 1.5], [0.2, 1.49], [0.2, 1.58], [-0.58, 1.6]],
    hood: [[-2.02, 0.9], [-1.15, 0.98]], trunk: null, wheels: [[-1.38, 0.46], [1.4, 0.46]], lamp: 0.76, tail: 0.84, bed: true },
}
export const CAR_BODIES = Object.keys(BODIES)
// Нижний край профиля с вырезами колёсных арок: полукруг чуть больше колеса над его центром.
function withArches(b) {
  const [first, second, ...rest] = b.body, y0 = first[1], arch = []
  for (const [z, r] of b.wheels) {
    const R = r + 0.07, yc = r
    for (let k = 0; k <= 6; k++) { const a = Math.PI - (k / 6) * Math.PI, y = yc + Math.sin(a) * R; arch.push([z + Math.cos(a) * R, Math.max(y0, y)]) }
  }
  return [first, ...arch, second, ...rest]
}
// Полоса вдоль наклонного отрезка [[z0, y0], [z1, y1]] на высоте над ним.
function stripeOn(seg, s, x, glow, lift = 0.03) {
  const [[z0, y0], [z1, y1]] = seg, len = Math.hypot(z1 - z0, y1 - y0)
  return P('flat', s, [0.09, 0.012, len * 0.46], [x, (y0 + y1) / 2 + lift, (z0 + z1) / 2], [-Math.atan2(y1 - y0, z1 - z0), 0, 0], glow)
}

const KINDS = {
  car(o, st) {
    const col = o.color, out = [], b = BODIES[o.body] || BODIES.coupe, bev = st.facet ? 0.07 : 0.11, segs = st.facet ? 1 : 3
    const top = Math.max(...b.body.map(([, y]) => y)), cy = Math.max(...b.cab.map(([, y]) => y))
    out.push(P(profileGeo(withArches(b), b.w, bev, segs, [top - 0.35, top + bev, 0.9]), col, [1, 1, 1]))
    out.push(P(profileGeo(b.cab, b.w * 0.82, bev * 0.6, segs, [b.cab[0][1], cy, 0.74]), GLASS, [1, 1, 1]))
    out.push(P(profileGeo(b.roof, b.w * 0.62, bev * 0.5, segs), col, [1, 1, 1]))
    const zf = b.body[0][0], zr = b.body[1][0]
    // Бамперы, решётка, ковш на капоте, кузов пикапа.
    out.push(P('box', DARK, [b.w * 0.98, 0.07, 0.1], [0, b.body[0][1] + 0.08, zf - 0.04]), P('box', DARK, [b.w * 0.98, 0.07, 0.1], [0, b.body[1][1] + 0.08, zr + 0.04]))
    out.push(P('flat', DARK, [b.w * 0.5, 0.06, 0.02], [0, b.lamp - 0.06, zf - 0.03]))
    if (b.scoop) out.push(P('box', DARK, [0.26, 0.06, 0.34], [0, 0.97, -1.35]))
    if (b.bed) out.push(P('box', DARK, [b.w * 0.82, 0.02, 0.86], [0, 0.97, 1.28]), P('box', shade(col, -0.15), [b.w * 0.95, 0.06, 0.04], [0, 1.0, 0.26]))
    if (o.stripes) {
      const s = o.stripes
      for (const x of [-0.2, 0.2]) {
        // Над фаской: скруглённый край поднимает поверхность на 0.7 толщины фаски.
        out.push(stripeOn(b.hood, s, x, st.glow, bev * 0.7 + 0.015), stripeOn([b.roof[3], b.roof[2]], s, x, st.glow, bev * 0.35 + 0.012))
        if (b.trunk) out.push(stripeOn(b.trunk, s, x, st.glow, bev * 0.7 + 0.015))
      }
    }
    if (o.spoiler && !b.bed) {
      const tz = b.trunk ? b.trunk[1][0] : zr - 0.2, wy = (b.trunk ? b.trunk[1][1] : b.tail) + 0.34
      out.push(P('box', col, [1.04, 0.035, 0.22], [0, wy, tz]))
      for (const sg of [-1, 1]) out.push(P('flat', shade(col, -0.2), [0.03, 0.12, 0.24], [sg * 1.04, wy - 0.05, tz]), P('box', DARK, [0.04, 0.17, 0.05], [sg * 0.55, wy - 0.2, tz - 0.02]))
      if (o.stripes) out.push(P('flat', o.stripes, [0.09, 0.008, 0.22], [-0.2, wy + 0.04, tz], null, st.glow), P('flat', o.stripes, [0.09, 0.008, 0.22], [0.2, wy + 0.04, tz], null, st.glow))
    }
    for (const sg of [-1, 1]) {
      out.push(P('box', HEAD, [0.2, 0.06, 0.03], [sg * (b.w - 0.28), b.lamp, zf - 0.02], null, 0.85))
      out.push(P('box', TAIL, [0.22, 0.06, 0.03], [sg * (b.w - 0.26), b.tail, zr + 0.02], null, 0.9))
      out.push(P('cyl', '#4a505e', [0.07, 0.08, 0.07], [sg * 0.42, b.body[1][1] + 0.04, zr + 0.06], [Math.PI / 2, 0, 0]))
      if (st.neon) out.push(P('flat', st.line, [0.015, 0.025, 1.9], [sg * (b.w + 0.03), b.body[0][1] + 0.16, 0], null, 1))
    }
    const [[fz, fr], [rz, rr]] = b.wheels
    return { pieces: out, wheels: [[-0.9, fr, fz, fr, 0.15, 1], [0.9, fr, fz, fr, 0.15, 1], [-0.93, rr, rz, rr, 0.19, 0], [0.93, rr, rz, rr, 0.19, 0]], exhaust: [[-0.42, b.body[1][1] + 0.04, zr + 0.16, 0, 0, 1], [0.42, b.body[1][1] + 0.04, zr + 0.16, 0, 0, 1]] }
  },
  kart(o, st) {
    const col = o.color, out = [
      P('box', DARK, [0.6, 0.05, 1.05], [0, 0.2, 0]),
      P('box', col, [0.42, 0.1, 0.26], [0, 0.28, -0.98]),
      P('cyl', DARK, [0.04, 0.62, 0.04], [0, 0.22, -1.26], [0, 0, Math.PI / 2]),
      P('cyl', DARK, [0.04, 0.6, 0.04], [0, 0.26, 1.08], [0, 0, Math.PI / 2]),
      P('box', DARK, [0.25, 0.08, 0.22], [0, 0.3, 0.32]), P('box', DARK, [0.25, 0.2, 0.06], [0, 0.48, 0.56], [-0.2, 0, 0]),
      P('box', '#5d6372', [0.2, 0.15, 0.18], [0.24, 0.36, 0.82]),
      P('cyl', DARK, [0.025, 0.22, 0.025], [0, 0.42, -0.42], [0.85, 0, 0]), P('torus', DARK, [0.13, 0.13, 0.13], [0, 0.58, -0.28], [0.7, 0, 0]),
      hexLight(TAIL, 0.06, [-0.3, 0.3, 1.1], 0.9), hexLight(TAIL, 0.06, [0.3, 0.3, 1.1], 0.9),
    ]
    for (const s of [-1, 1]) {
      out.push(P('box', col, [0.13, 0.11, 0.56], [s * 0.52, 0.28, 0.02]))
      if (o.stripes) out.push(P('flat', o.stripes, [0.04, 0.01, 0.56], [s * 0.52, 0.395, 0.02], null, st.glow))
      if (st.neon) out.push(P('flat', st.line, [0.015, 0.02, 0.5], [s * 0.66, 0.28, 0.02], null, 1))
    }
    if (o.spoiler) out.push(P('box', col, [0.58, 0.03, 0.14], [0, 0.78, 1.0]), P('box', DARK, [0.03, 0.17, 0.04], [-0.3, 0.6, 0.98]), P('box', DARK, [0.03, 0.17, 0.04], [0.3, 0.6, 0.98]))
    return { pieces: out, wheels: [[-0.62, 0.23, -0.76, 0.23, 0.1, 1], [0.62, 0.23, -0.76, 0.23, 0.1, 1], [-0.66, 0.28, 0.76, 0.28, 0.14, 0], [0.66, 0.28, 0.76, 0.28, 0.14, 0]], exhaust: [[0.24, 0.4, 1.02, 0, 0.2, 1]], seat: [0, 0.27, 0.26, 0.72] }
  },
  truck(o, st) {
    const col = o.color, box = mix(col, '#ffffff', 0.72), out = [
      P('box', DARK, [0.8, 0.12, 2.6], [0, 0.66, 0]),
      P('box', col, [1.02, 0.75, 0.78], [0, 1.45, -1.85]),
      P('flat', GLASS, [0.86, 0.3, 0.02], [0, 1.74, -2.63]),
      P('flat', '#3a3f4f', [0.7, 0.2, 0.02], [0, 1.02, -2.63]),
      P('box', box, [1.06, 0.95, 1.9], [0, 1.73, 0.72]),
      P('flat', DARK, [1.05, 0.08, 0.06], [0, 0.66, -2.62]), P('flat', DARK, [1.0, 0.08, 0.05], [0, 0.72, 2.66]),
      P('cyl', '#9aa2b0', [0.06, 0.45, 0.06], [0.82, 2.25, -1.25]),
    ]
    for (const s of [-1, 1]) {
      out.push(P('flat', GLASS, [0.02, 0.24, 0.42], [s * 1.03, 1.76, -1.9]))
      out.push(hexLight(HEAD, 0.12, [s * 0.75, 1.05, -2.64], 0.85), hexLight(TAIL, 0.1, [s * 0.85, 0.9, 2.64], 0.9))
      if (o.stripes) out.push(P('flat', o.stripes, [0.015, 0.11, 1.85], [s * 1.07, 1.5, 0.72], null, st.glow), P('flat', o.stripes, [0.015, 0.05, 1.85], [s * 1.07, 1.75, 0.72], null, st.glow))
      if (st.neon) out.push(P('flat', st.line, [0.015, 0.03, 2.5], [s * 1.08, 0.85, 0], null, 1))
    }
    if (o.spoiler) out.push(P('box', col, [1.0, 0.05, 0.3], [0, 2.28, -1.75], [-0.25, 0, 0]))
    return { pieces: out, wheels: [[-0.88, 0.5, -1.8, 0.5, 0.2, 1], [0.88, 0.5, -1.8, 0.5, 0.2, 1], [-0.88, 0.5, 0.55, 0.5, 0.2, 0], [0.88, 0.5, 0.55, 0.5, 0.2, 0], [-0.88, 0.5, 1.8, 0.5, 0.2, 0], [0.88, 0.5, 1.8, 0.5, 0.2, 0]], exhaust: [[0.82, 2.72, -1.25, 0, 1, 0.15]] }
  },
  bike(o, st) {
    const col = o.color, out = [
      P('ball', col, [0.19, 0.16, 0.4], [0, 0.84, -0.12]),
      P('ball', col, [0.2, 0.24, 0.3], [0, 0.82, -0.58], [0.4, 0, 0]),
      P('box', DARK, [0.15, 0.05, 0.34], [0, 0.88, 0.32]),
      P('box', col, [0.13, 0.09, 0.24], [0, 0.88, 0.7], [-0.15, 0, 0]),
      P('box', '#5d6372', [0.16, 0.17, 0.28], [0, 0.5, 0]),
      P('cyl', '#9aa2b0', [0.03, 0.34, 0.03], [0, 0.62, -0.67], [-0.4, 0, 0]),
      P('cyl', DARK, [0.025, 0.32, 0.025], [0, 1.0, -0.55], [0, 0, Math.PI / 2]),
      P('cyl', '#9aa2b0', [0.05, 0.3, 0.05], [0.17, 0.42, 0.55], [Math.PI / 2 - 0.25, 0, 0]),
      hexLight(TAIL, 0.06, [0, 0.9, 0.96], 0.9), hexLight(HEAD, 0.08, [0, 0.88, -0.86], 0.85),
    ]
    if (o.stripes) out.push(P('flat', o.stripes, [0.045, 0.01, 0.36], [0, 1.0, -0.12], null, st.glow))
    if (st.neon) out.push(P('flat', st.line, [0.012, 0.02, 0.6], [0.2, 0.62, 0], null, 1), P('flat', st.line, [0.012, 0.02, 0.6], [-0.2, 0.62, 0], null, 1))
    return { pieces: out, wheels: [[0, 0.36, -0.8, 0.36, 0.08, 1], [0, 0.36, 0.8, 0.36, 0.09, 0]], exhaust: [[0.17, 0.46, 0.86, 0, 0.25, 1]], seat: [0, 0.6, 0.18, 0.72], bike: true }
  },
}

// Машина: Group (её двигает игра), внутри body (крен и приседание) и колёса.
export function buildVehicle(parts, o = {}) {
  const look = parts.look, pal = parts.palette, kind = KINDS[o.kind] ? o.kind : 'car'
  const neon = look.mat === 'neon', facet = look.geo === 'facet'
  const base = o.color || pal.danger
  const opt = {
    color: neon ? shade(base, -0.5) : base,
    stripes: o.stripes === true || (o.stripes === undefined && kind === 'car') ? '#ffffff' : o.stripes || null,
    spoiler: !!o.spoiler,
    body: BODIES[o.body] ? o.body : 'coupe',
  }
  if (neon && opt.stripes) opt.stripes = o.stripes === true || o.stripes === undefined ? base : o.stripes
  const st = { facet, neon, glow: neon ? 1 : 0, line: neon ? base : null }
  const spec = KINDS[kind](opt, st)
  const key = 'ride' + JSON.stringify({ kind, ...opt, facet })
  const root = new THREE.Group(), lean = new THREE.Group(), body = new THREE.Group()
  root.add(lean); lean.add(body)
  body.add(parts.mesh(spec.pieces, { key, hi: !facet }))
  const rim = neon ? base : '#cfd5df'
  const wheels = spec.wheels.map(([x, y, z, r, hw, front]) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, y, z)
    const w = parts.mesh(() => wheelPieces(r, hw, rim, facet ? 10 : 20), { key: 'wheel' + r + hw + rim, ao: 0 })
    pivot.add(w)
    ;(spec.bike ? lean : root).add(pivot)
    return { pivot, mesh: w, front: !!front, r }
  })
  let driver = null
  if (spec.seat && o.driver !== false) {
    const d = typeof o.driver === 'object' ? o.driver : {}
    driver = buildHero(parts, { color: '#f0a55a', helmet: neon ? base : mix(base, '#ffffff', 0.15), ears: 'none', ...d })
    const [x, y, z, s] = spec.seat
    // Сиденье считано под зверька (бедро на 0.28); у человека бедро выше (look3d-people.js): опускаем на разницу.
    const drop = ((driver.userData.hipY || 0.28) - 0.28) * s * (d.scale || 1)
    driver.position.set(x, y - drop, z); driver.scale.setScalar(s * (d.scale || 1))
    const R = driver.userData.rig
    for (const l of R.legs) l.rotation.x = 1.45
    for (const a of R.arms) a.rotation.x = 1.15
    R.rig.rotation.x = spec.bike ? -0.35 : -0.1
    body.add(driver)
  }
  root.traverse((n) => { if (n.isMesh && !n.userData.hull) n.castShadow = true })
  root.userData.kind = 'vehicle'
  root.userData.ride = {
    kind, body, lean, wheels, driver, bike: !!spec.bike,
    exhaust: spec.exhaust.map((e) => ({ at: new THREE.Vector3(e[0], e[1], e[2]), dir: new THREE.Vector3(e[3], e[4], e[5]).normalize() })),
    rear: wheels.filter((w) => !w.front).map((w) => new THREE.Vector3(w.pivot.position.x, 0.08, w.pivot.position.z)),
    speed: 0, steer: 0, roll: 0, pitch: 0, spin: 0, t: Math.random() * 9, prev: null, yaw: 0,
  }
  if (o.scale) root.scale.setScalar(o.scale)
  return root
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// Шаг: скорость и поворот из движения за кадр, колёса, руль, крен, приседание при разгоне.
export function driveVehicle(v, dt) {
  const R = v.userData.ride
  if (!dt) return
  const p = v.position
  if (!R.prev) { R.prev = p.clone(); R.yaw = v.rotation.y; return }
  const vx = (p.x - R.prev.x) / dt, vz = (p.z - R.prev.z) / dt
  R.prev.copy(p)
  const yaw = v.rotation.y, yawRate = wrap(yaw - R.yaw) / dt
  R.yaw = yaw
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const speed = vx * fx + vz * fz, lat = vx * -fz + vz * fx
  const k = 1 - Math.exp(-8 * dt)
  const accel = (speed - R.speed) / dt
  R.speed += (speed - R.speed) * Math.min(1, k * 2)
  // Руль: свой у игры (v.steer, рад, + влево) или по повороту за кадр; на заднем ходу поворот от руля обратный
  // (Дима 01.12: «колёса хрен пойми куда крутятся»).
  const own = typeof v.steer === 'number', back = speed < -0.5 ? -1 : 1
  const steerT = own ? v.steer : Math.max(-0.5, Math.min(0.5, yawRate * 0.35 * back - lat / Math.max(4, Math.abs(speed)) * 1.6))
  R.steer += (steerT - R.steer) * k
  // Крен: свой руль — от бокового ускорения (скорость × поворот: на месте не кренится, в повороте на скорости
  // наружу), иначе от руля, как было.
  const rollT = R.bike ? R.steer * 1.3 : own ? Math.max(-0.1, Math.min(0.1, -speed * yawRate * 0.0075)) : -R.steer * 0.22
  R.roll += (rollT - R.roll) * k
  R.pitch += (Math.max(-0.06, Math.min(0.06, accel * 0.004)) - R.pitch) * k
  R.t += dt
  // Колесо проходит путь своим ободом: угол = путь / радиус (у машины в масштабе — радиус в масштабе).
  R.spin -= speed * dt / (v.scale.x || 1)
  for (const w of R.wheels) {
    w.mesh.rotation.x = R.spin / w.r
    w.pivot.rotation.y = w.front ? R.steer : 0
  }
  const shake = Math.min(1, Math.abs(speed) / 8)
  if (R.bike) R.lean.rotation.z = R.roll
  else { R.body.rotation.z = R.roll; R.body.position.y = Math.sin(R.t * 31) * 0.008 * shake }
  R.body.rotation.x = R.pitch
}
