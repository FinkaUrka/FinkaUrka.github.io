/*
 * look3d-parts-geo.js: примитивы деталей и склейка деталей в одну геометрию (вынесено из look3d-parts.js,
 * чтобы файл материалов и предметов уложился в 800 строк). look3d-parts.js отдаёт merge, slabGeo и smoothNormals дальше.
 */
import * as THREE from 'three'
import { SURFS } from './look3d-base.js'

// ---------- примитивы ----------

const geoCache = new Map()

function roundedBox(r, seg) {
  const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg)
  const pos = g.attributes.position, nrm = g.attributes.normal
  const v = new THREE.Vector3(), inner = new THREE.Vector3()
  const lim = 1 - r
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    inner.set(Math.max(-lim, Math.min(lim, v.x)), Math.max(-lim, Math.min(lim, v.y)), Math.max(-lim, Math.min(lim, v.z)))
    v.sub(inner).normalize()
    nrm.setXYZ(i, v.x, v.y, v.z)
    pos.setXYZ(i, inner.x + v.x * r, inner.y + v.y * r, inner.z + v.z * r)
  }
  return g
}

// Камень: икосаэдр, вершины сдвинуты шумом по положению (одинаковые точки сдвигаются одинаково).
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const n = Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 - x * 1.3) * 0.16 + Math.sin(y * 5.2 + z * 2.9) * 0.08
    pos.setXYZ(i, x * (1 + n), y * (1 + n) * (y < -0.4 ? 0.6 : 1), z * (1 + n))
  }
  g.computeVertexNormals()
  return g
}

function starGeo() {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.45 : 1
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2 })
  g.translate(0, 0, -0.175)
  return g
}

// Единичная форма примитива в стиле geo (smooth, facet, box). Высота формы от -1 до 1.
// lod: 2 крупная деталь персонажа, 1 обычная, 0 мелкая (цветок, блик): меньше треугольников.
function baseGeo(shape, geo, lod) {
  const key = shape + geo + lod
  let g = geoCache.get(key)
  if (g) return g
  const box = geo === 'box', facet = geo === 'facet'
  const seg = facet ? 6 : [7, 14, 22][lod], rings = [5, 10, 16][lod]
  switch (shape) {
    case 'ball': g = box ? new THREE.BoxGeometry(1.7, 1.7, 1.7) : facet ? new THREE.IcosahedronGeometry(1, lod ? 1 : 0) : new THREE.SphereGeometry(1, seg, rings); break
    case 'dome': g = box ? new THREE.BoxGeometry(1.7, 0.85, 1.7).translate(0, 0.42, 0) : new THREE.SphereGeometry(1, seg, facet ? 3 : Math.ceil(rings / 2) + 1, 0, Math.PI * 2, 0, Math.PI / 2); break
    case 'cone': g = box ? new THREE.BoxGeometry(1.4, 2, 1.4) : new THREE.ConeGeometry(1, 2, facet ? 6 : [5, 12, 20][lod]); break
    case 'cyl': g = box ? new THREE.BoxGeometry(1.8, 2, 1.8) : new THREE.CylinderGeometry(1, 1, 2, facet ? 6 : [5, 12, 18][lod]); break
    case 'half': g = new THREE.CylinderGeometry(1, 1, 2, facet || box ? 4 : 12, 1, false, 0, Math.PI); break
    case 'box': g = box || facet ? new THREE.BoxGeometry(2, 2, 2) : roundedBox(0.22, 3); break
    case 'brick': g = box || facet ? new THREE.BoxGeometry(2, 2, 2) : roundedBox(0.3, 2); break
    case 'flat': g = new THREE.BoxGeometry(2, 2, 2); break
    case 'torus': g = new THREE.TorusGeometry(1, 0.3, facet || box ? 4 : 8, facet || box ? 8 : 22); break
    case 'smile': g = new THREE.TorusGeometry(1, 0.3, 5, 10, Math.PI).rotateZ(Math.PI); break
    case 'oct': g = new THREE.OctahedronGeometry(1, 0); break
    case 'hex': g = new THREE.CylinderGeometry(1, 1, 2, 6); break
    case 'rock': g = box ? new THREE.BoxGeometry(1.7, 1.5, 1.7) : rockGeo(); break
    case 'star': g = starGeo(); break
    default: g = new THREE.SphereGeometry(1, 10, 8)
  }
  if (!g.index) g = indexed(g)
  g.computeBoundingBox()
  geoCache.set(key, g)
  return g
}

function indexed(g) {
  const n = g.attributes.position.count
  const idx = new Uint32Array(n)
  for (let i = 0; i < n; i++) idx[i] = i
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  return g
}

// Своя форма детали (кузов машины, слой скалы): геометрия вместо имени, высота тоже от -1 до 1.
function customGeo(g) {
  if (!g.index) indexed(g)
  if (!g.attributes.normal) g.computeVertexNormals()
  if (!g.boundingBox) g.computeBoundingBox()
  return g
}

// Неровная призма (слой скалы): n граней, радиус каждой вершины свой, верх уже низа на taper.
export function slabGeo(r, n, taper) {
  const g = new THREE.CylinderGeometry(1, 1, 2, n, 1)
  const pos = g.attributes.position, f = []
  for (let k = 0; k < n; k++) f.push(0.74 + r() * 0.46)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    if (Math.abs(x) < 1e-6 && Math.abs(z) < 1e-6) continue
    const k = ((Math.round(Math.atan2(x, z) / (Math.PI * 2 / n)) % n) + n) % n
    const s = f[k] * (y > 0 ? taper : 1)
    pos.setXYZ(i, x * s, y, z * s)
  }
  g.computeVertexNormals()
  return g
}

// В кубическом стиле конус становится ступенькой из трёх кубов.
function expand(pieces, geo) {
  if (geo !== 'box') return pieces
  const out = []
  for (const pc of pieces) {
    if (pc.shape && pc.shape.isBufferGeometry) { out.push({ ...pc, shape: 'flat' }); continue }
    if (pc.shape !== 'cone') { out.push(pc); continue }
    const [sx, sy, sz] = pc.s, [x, y, z] = pc.p
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.3
      out.push({ ...pc, shape: 'flat', s: [sx * 0.75 * k, sy / 3, sz * 0.75 * k], p: [x, y - sy + (sy / 3) * (2 * i + 1), z] })
    }
  }
  return out
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3()

// Склейка деталей в одну геометрию: position, normal, color (с затенением низа), glow и onrm для обводки.
// pc.ao: своя тень низа детали (пояс этажа, простенок: 0, иначе полосы по высоте дома). Если хоть у одной
// детали задан pc.ink, обводку (onrm) дают только детали с ink: мелочь на стене без своих контуров.
// opts.uv: ещё uv (деталь с pc.uv [u0, v0, u1, v1] кладёт свои uv в этот прямоугольник атласа,
// остальные встают в точку opts.solid); pc.sph [x, y, z]: нормали от этой точки (крона шаром).
export function merge(pieces, opts = {}) {
  const geo = opts.geo || 'smooth', ao = opts.ao === undefined ? 0.22 : opts.ao
  const list = expand(pieces, geo).map((pc) => {
    const size = Math.max(pc.s[0], pc.s[1], pc.s[2])
    const base = pc.shape && pc.shape.isBufferGeometry ? customGeo(pc.shape) : baseGeo(pc.shape, geo, size < 0.16 ? 0 : opts.hi ? 2 : 1)
    tmpE.set(...(pc.r || [0, 0, 0]))
    tmpM.compose(tmpV.set(...pc.p), tmpQ.setFromEuler(tmpE), tmpS.set(...pc.s))
    return { pc, base, g: base.clone().applyMatrix4(tmpM) }
  })
  let nv = 0, ni = 0
  for (const it of list) { nv += it.g.attributes.position.count; ni += it.g.index.count }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glw = new Float32Array(nv)
  const uvs = opts.uv ? new Float32Array(nv * 2) : null, solid = opts.solid || [0, 0]
  // Поверхность библиотеки текстур (pc.surf: wall, wood, roof, metal): атрибут только у помеченных склеек.
  const srf = list.some((it) => it.pc.surf) ? new Float32Array(nv) : null
  // Клетка палитры мира (look3d-palette.js, opts.cells: цвет -> номер + 1): по ней шейдер перекрашивает деталь.
  const pcl = opts.cells ? new Uint16Array(nv) : null
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  const c = new THREE.Color()
  let vo = 0, io = 0
  for (const { pc, base, g } of list) {
    const n = g.attributes.position.count
    pos.set(g.attributes.position.array, vo * 3)
    nrm.set(g.attributes.normal.array, vo * 3)
    if (pc.sph) {
      for (let i = vo * 3; i < (vo + n) * 3; i += 3) {
        const x = pos[i] - pc.sph[0], y = pos[i + 1] - pc.sph[1], z = pos[i + 2] - pc.sph[2], l = Math.hypot(x, y, z) || 1
        nrm[i] = x / l; nrm[i + 1] = y / l; nrm[i + 2] = z / l
      }
    }
    if (uvs) {
      const bu = pc.uv && g.attributes.uv
      for (let i = 0; i < n; i++) {
        uvs[(vo + i) * 2] = bu ? pc.uv[0] + bu.getX(i) * (pc.uv[2] - pc.uv[0]) : solid[0]
        uvs[(vo + i) * 2 + 1] = bu ? pc.uv[1] + bu.getY(i) * (pc.uv[3] - pc.uv[1]) : solid[1]
      }
    }
    c.set(pc.color)
    if (pcl) pcl.fill(opts.cells(pc.color), vo, vo + n)
    const by = base.boundingBox, h = by.max.y - by.min.y || 1, ly = base.attributes.position
    for (let i = 0; i < n; i++) {
      const t = (ly.getY(i) - by.min.y) / h
      const a = pc.ao === undefined ? ao : pc.ao, k = pc.glow ? 1 : 1 - a + a * Math.pow(t, 0.6)
      col[(vo + i) * 3] = c.r * k; col[(vo + i) * 3 + 1] = c.g * k; col[(vo + i) * 3 + 2] = c.b * k
      glw[vo + i] = pc.glow
      if (srf) srf[vo + i] = typeof pc.surf === 'string' ? SURFS[pc.surf] || 0 : pc.surf || 0
    }
    const gi = g.index.array
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo
    vo += n; io += gi.length
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.setAttribute('glow', new THREE.BufferAttribute(glw, 1))
  if (srf) out.setAttribute('surf', new THREE.BufferAttribute(srf, 1))
  if (pcl) out.setAttribute('pcell', new THREE.BufferAttribute(pcl, 1))
  const onrm = smoothNormals(pos, nrm)
  if (list.some((it) => it.pc.ink !== undefined)) {
    let v = 0
    for (const { pc, g } of list) { const n = g.attributes.position.count; if (!pc.ink) onrm.array.fill(0, v * 3, (v + n) * 3); v += n }
  }
  out.setAttribute('onrm', onrm)
  if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingSphere()
  out.computeBoundingBox()
  return out
}

// Нормали, усреднённые по совпадающим точкам: оболочка обводки без щелей на рёбрах.
export function smoothNormals(pos, nrm) {
  const acc = new Map(), keys = new Array(pos.length / 3)
  for (let i = 0; i < keys.length; i++) {
    const k = Math.round(pos[i * 3] * 500) + ',' + Math.round(pos[i * 3 + 1] * 500) + ',' + Math.round(pos[i * 3 + 2] * 500)
    keys[i] = k
    const a = acc.get(k)
    if (a) { a[0] += nrm[i * 3]; a[1] += nrm[i * 3 + 1]; a[2] += nrm[i * 3 + 2] } else acc.set(k, [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]])
  }
  const out = new Float32Array(pos.length)
  for (let i = 0; i < keys.length; i++) {
    const a = acc.get(keys[i]), l = Math.hypot(a[0], a[1], a[2]) || 1
    out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l
  }
  return new THREE.BufferAttribute(out, 3)
}
