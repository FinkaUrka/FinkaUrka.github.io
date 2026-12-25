/*
 * look3d-real-stage.js: стиль «реализм» (style: 'real', look3d-real.js) для любого 3D-движка набора.
 * Движок зовёт realStage сразу после look3d (до сборки мира: тогда склейки с поверхностями библиотеки — стены, крыши,
 * доски, металл домов look3d-house.js — сразу берут поверхности реализма), а собранный мир отдаёт realDress.
 *
 *   const STY = withReal(STYLES)                         // список стилей темы + 'real'
 *   const R = realStage(L, T, { time, far, kit })        // null у прежних стилей; свет, туман, земля, вспышки взрывов
 *   realDress(L, root, { surf })                         // склейки мира: поверхность по цвету вершин или одна на всё
 *   realPosts(L, points, { h, color })                   // фонари со светом (улицы, трасса ночью)
 *   realKitOf(T)                                         // поверхности по эпохе и сеттингу: wall road ground crate metal
 *
 * Модели героев и врагов не трогаются: у них только материал стиля (PBR, приглушённый цвет, look3d-parts.js).
 */
import * as THREE from 'three'
import { realLook } from './look3d-real.js'

export const withReal = (list) => (list.includes('real') ? list : [...list, 'real'])

const ERA_OF = { medieval: 'old', fantasy: 'old', western: 'old', pirate: 'old', desert: 'old', space: 'future', cyberpunk: 'future', future: 'future', underwater: 'deep', retro: 'now' }
// Поверхности по эпохе: стены домов, дорога, земля, ящики, металл.
const KITS = {
  old: { wall: 'stone', road: 'stone', ground: 'dirt', crate: 'wood', metal: 'metal', house: 'brick' },
  future: { wall: 'metal', road: 'deck', ground: 'deck', crate: 'rib', metal: 'rib', house: 'rib' },
  deep: { wall: 'concrete', road: 'deck', ground: 'dirt', crate: 'metal', metal: 'metal', house: 'concrete' },
  now: { wall: 'concrete', road: 'asphalt', ground: 'dirt', crate: 'wood', metal: 'rib', house: 'brick' },
}
const SOFT = { nature: 1, desert: 1, medieval: 1, fantasy: 1, western: 1, pirate: 1, jungle: 1, farm: 1 }
const HARD = { modern: 1, city: 1, retro: 1, cyberpunk: 1, space: 1, future: 1, military: 1, school: 1 }
export function realKitOf(T) {
  const era = T.era && KITS[T.era] ? T.era : ERA_OF[T.setting] || 'now'
  const k = { ...KITS[era], era }
  if (HARD[T.setting] && era !== 'future') k.ground = 'asphalt'
  if (SOFT[T.setting]) k.ground = 'dirt'
  return k
}

const srgb = (v) => Math.pow(Math.max(0, v), 1 / 2.2)
// Цвет детали -> поверхность: серое — бетон, тёмное — асфальт, красно-бурое — кирпич, бурое — доски, светло-бурое —
// земля, холодное насыщенное — металл, зелень и яркое — крашеное (без рисунка, листва и вывески не полосатые).
export function surfByColor(r, g, b, K) {
  const c = new THREE.Color(srgb(r), srgb(g), srgb(b)), h = {}
  c.getHSL(h)
  if (h.l < 0.1) return 'asphalt'
  // Трава и мох (даже бледные): земля в зелёный цвет (листва деревьев своим материалом, её склейка не красится).
  if (h.h > 0.16 && h.h < 0.45 && h.s > 0.08 && h.l < 0.7) return 'dirt'
  if (h.s < 0.14) return h.l > 0.8 ? 'paint' : K.wall
  if ((h.h < 0.04 || h.h > 0.96) && h.l < 0.5) return K.house === 'rib' ? 'metal' : 'brick'
  if (h.h < 0.13) return h.l < 0.42 ? K.crate : 'dirt'
  if (h.h > 0.5 && h.h < 0.75 && h.s < 0.5) return K.metal
  return 'paint'
}

const skip = (n) => !n.isMesh || n.isSkinnedMesh || n.userData.hull || n.userData.realSkip || !n.material || Array.isArray(n.material) || n.material.transparent || n.material.isShaderMaterial || n.material.isMeshBasicMaterial || n.material.isSpriteMaterial || (n.material.emissive && n.material.emissiveIntensity > 0 && n.material.emissive.getHex() !== 0)
// Свои материалы движка (Lambert, Toon, Phong) -> PBR с теми же картами и цветом: реализму нужны шероховатость и отражения.
const OWN = ['color', 'map', 'vertexColors', 'side', 'alphaTest', 'flatShading']
function toStd(m) {
  if (m.isMeshStandardMaterial) return m
  const o = { roughness: 0.85, metalness: 0 }
  for (const k of OWN) if (m[k] !== undefined && m[k] !== null) o[k] = m[k] && m[k].isColor ? m[k].clone() : m[k]
  return new THREE.MeshStandardMaterial(o)
}

// realDress(L, root, { surf, skip, top, maps }): склейки мира под root (top — только прямые дети; maps — материалы с
// картой, дорога с разметкой, получают поверхность поверх карты) получают поверхности реализма. surf — одна поверхность на
// всё (дорога, трасса); без него по цвету вершин или материала. Неподвижное бросает тень и на телефоне (ступень mid).
export function realDress(L, root, o = {}) {
  const R = L.real
  if (!R || !root) return 0
  const K = o.kit || R.kit || KITS.now
  let n = 0
  const list = []
  if (o.top) { for (const m of root.children) list.push(m) } else root.traverse((m) => list.push(m))
  const conv = new Map()
  for (const m of list) {
    if (skip(m) || (o.skip && o.skip(m)) || m.userData.realDone) continue
    const g = m.geometry, col = g && g.attributes && g.attributes.color, mat0 = m.material
    m.userData.realDone = true
    if (col && mat0.vertexColors && !mat0.map) {
      if (!g.attributes.surf || o.surf) {
        const s = new Float32Array(col.count), fixed = o.surf ? R.surfOf(o.surf) : -1
        for (let i = 0; i < col.count; i++) s[i] = fixed >= 0 ? fixed : R.surfOf(surfByColor(col.getX(i), col.getY(i), col.getZ(i), K))
        g.setAttribute('surf', new THREE.BufferAttribute(s, 1))
      }
      const mat = R.surfaces(mat0)
      if (mat) { mat.side = mat0.side; m.material = mat; n++ }
      continue
    }
    // С картой (дорога с разметкой, плитка): поверхность поверх карты, если движок её просил (maps); иначе только PBR.
    // Одноцветное: поверхность по цвету. Материал общий у многих мешей — один перевод на материал.
    // У InstancedMesh с цветами по копиям (трава, плиты) поверхность по цвету первой копии.
    let kind = null
    if (!mat0.map && mat0.color) {
      const c = mat0.color.clone(), ic = m.isInstancedMesh && m.instanceColor
      if (ic) c.multiply(new THREE.Color(ic.array[0], ic.array[1], ic.array[2]))
      kind = o.surf || surfByColor(c.r, c.g, c.b, K)
    }
    const key = mat0.uuid + (kind || '')
    if (!conv.has(key)) {
      let mat = toStd(mat0)
      // Тот же материал уже с другой поверхностью (у разных мешей разный цвет копий): своя копия.
      if (mat === mat0 && mat0.userData.realLayer) { mat = mat0.clone(); delete mat.userData.realLayer }
      if (mat.map) { if (o.maps) R.inject(mat, o.maps === true ? K.road : o.maps) } else if (kind) R.inject(mat, kind)
      conv.set(key, mat)
    }
    m.material = conv.get(key); n++
  }
  if (o.statics !== false) R.staticCasters([root])
  return n
}

// realPosts(L, points, { h, color, every }): фонарь на столбе у каждой точки [x, z] (или [x, y, z]); свет — лампа пула.
// Днём столбы стоят без света (лампы пула днём не горят).
export function realPosts(L, points, o = {}) {
  const R = L.real
  if (!R || !points || !points.length) return null
  const h = o.h || 4.2, color = o.color || (R.time === 'night' ? '#ffc27a' : '#fff0d0')
  const pole = new THREE.CylinderGeometry(0.06, 0.08, h, 6).translate(0, h / 2, 0)
  const arm = new THREE.BoxGeometry(0.7, 0.06, 0.08).translate(0.32, h, 0), head = new THREE.BoxGeometry(0.34, 0.08, 0.18).translate(0.62, h - 0.05, 0)
  // Одна склейка на все столбы: InstancedMesh по точкам.
  const geo = mergeSimple([pole, arm, head])
  const im = new THREE.InstancedMesh(geo, R.surface('metal', '#3a3d40'), points.length)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1)
  points.forEach((p, i) => {
    const x = p[0], y = p.length > 2 ? p[1] : 0, z = p.length > 2 ? p[2] : p[1], yaw = p.length > 3 ? p[3] : o.yaw ? o.yaw(p) : 0
    q.setFromAxisAngle(up, yaw)
    m4.compose(new THREE.Vector3(x, y, z), q, s1); im.setMatrixAt(i, m4)
    const off = new THREE.Vector3(0.62, h - 0.25, 0).applyQuaternion(q)
    R.lamp([x + off.x, y + off.y, z + off.z], { color, intensity: o.intensity || 14, distance: o.distance || 14, flicker: o.flicker && i % 7 === 3 ? 0.6 : 0 })
  })
  im.castShadow = true; im.receiveShadow = true
  L.scene.add(im)
  R.staticCasters([im])
  return im
}
function mergeSimple(list) {
  const pos = [], nrm = [], idx = []
  let base = 0
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)) }
    for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base)
    base += p.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); out.setIndex(idx)
  return out
}

// realStage(L, T, { time, far, kit, scorch }): ставит реализм до сборки мира. time — время суток (по умолчанию поле темы
// T.time, иначе день); far — во сколько раз реже туман (гонка и вид сверху видят дальше шутера); стены библиотеки по эпохе;
// земля look3d с поверхностью сеттинга; взрывы и попадания светят (вспышка пула) и оставляют подпалину.
// Цвет земли по сеттингу (палитра стиля реализм своя, городская): песок, трава, глина.
const SOIL = { desert: '#b39a72', western: '#a88a64', nature: '#8a9a58', medieval: '#8f9764', fantasy: '#7f9a5a', pirate: '#ad9870', jungle: '#62803f', farm: '#808848' }

export function realStage(L, T, o = {}) {
  if (!T || T.style !== 'real' || !L || !L.scene) return null
  const R = realLook(L, { time: o.time || T.time || 'day' })
  const K = { ...realKitOf(T), ...(o.kit || {}) }
  R.kit = K
  R.remap({ wall: K.house })
  if (L.scene.fog && L.scene.fog.isFogExp2 && o.far) L.scene.fog.density /= o.far
  if (L.ground && L.ground.material && L.ground.material.color) {
    // Светлый песок и снег под солнцем реализма выгорают в белое: земля не светлее 0,55 по яркости.
    const gc = SOIL[T.setting] && (o.ground || K.ground) === 'dirt' ? new THREE.Color(SOIL[T.setting]) : L.ground.material.color.clone(), hsl = {}
    gc.getHSL(hsl); if (hsl.l > 0.55) gc.setHSL(hsl.h, hsl.s, 0.55)
    L.ground.material = R.surface(o.ground || K.ground, '#' + gc.getHexString())
    L.ground.receiveShadow = true
  }
  // Фонари набора (L.prop('lamp')) светят лампой пула; место берётся из предмета каждый кадр (его ставят после создания).
  const prop0 = L.prop
  if (prop0 && !L.prop.real) {
    L.prop = (kind, op) => { const obj = prop0(kind, op); if (kind === 'lamp') R.follow(obj, [0, 2.7, 0], { color: '#ffc98a', intensity: 13, distance: 13 }); return obj }
    L.prop.real = true
  }
  const fx = L.fx
  if (fx && !fx.realWrapped) {
    fx.realWrapped = true
    const boom = fx.boom, hit = fx.hit, dust = fx.dust
    // Пыль из-под колёс и шагов цвета земли, не белые шарики.
    const dustCol = L.ground && L.ground.material.color ? '#' + L.ground.material.color.clone().lerp(new THREE.Color('#8a8078'), 0.4).getHexString() : '#8a7a66'
    if (dust) fx.dust = (at, op = {}) => dust(at, { ...op, color: dustCol })
    // Клубы (не искры) светлых цветов — к серо-бурому: в реализме дым и пыль не меловые шарики.
    const smoke = fx.smoke, burst = fx.burst, hsl = {}, tc = new THREE.Color()
    const mute = (c) => { if (typeof c !== 'string') return c; tc.set(c).getHSL(hsl); return hsl.l > 0.7 ? '#' + tc.lerp(new THREE.Color(dustCol), 0.55).getHexString() : c }
    const puff = (op) => (!op || op.shape ? op : { ...op, color: mute(op.color), colors: op.colors && op.colors.map(mute) })
    if (smoke) fx.smoke = (at, op) => { const q = { ...(puff(op) || {}) }; if (!q.color && !q.colors) q.color = dustCol; return smoke(at, q) }
    if (burst) fx.burst = (at, op) => burst(at, puff(op))
    const at3 = (at) => (at ? [at.x ?? at[0] ?? 0, at.y ?? at[1] ?? 0, at.z ?? at[2] ?? 0] : null)
    if (boom) fx.boom = (at, op) => { const p = at3(at); if (p) { R.flash([p[0], p[1] + 1, p[2]], '#ffb060', 40, 0.3, 18); if (o.scorch !== false) R.blood([p[0], o.floorY || 0, p[2]], 2.4, '#1c1814') } return boom(at, op) }
    if (hit) fx.hit = (at, op) => { const p = at3(at); if (p) R.flash(p, '#ffd8a0', 8, 0.08, 6); return hit(at, op) }
  }
  return R
}

export default realStage
