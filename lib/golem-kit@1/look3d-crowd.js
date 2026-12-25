/*
 * look3d-crowd.js: толпа из сотен мелких бойцов для look3d.js (раннер с воротами, битва отрядов).
 *
 *   const army = L.crowd({ count: 20, color: '#3a8dff', kind: 'soldier' })
 *   army.set(i, x, z) или army.pack(x, z): позиции задаёт логика игры; army.count = 35 на ходу
 *   army.kill(i) или army.pop(x, z): гибель кусочками; army.hit(i): вспышка
 *   army.setAll(run.units()): строй из mech.js (число и места); лишние гибнут кусочками, новые вспыхивают
 *
 * Вся толпа один InstancedMesh (плюс обводка в мультяшном стиле и один меш пятен-теней):
 * 2–3 вызова отрисовки на 300+ бойцов. Ноги и руки машут в вершинном шейдере по номеру
 * части (атрибут limb), фаза своя у каждого бойца. Позиции плавно догоняют цель.
 * Снаряжение по эпохе сеттинга (GEAR в look3d-set.js): шлем и плащ на теле, оружие в правой
 * руке (та же часть limb 4, качается с ней; рука с ружьём машет меньше). Опции helmet, cape,
 * weapon сильнее умолчаний; враги (лицом к камере, face: Math.PI, или foe: true) со своим.
 */
import * as THREE from 'three'
import { P, merge, styleMaterial, hullMaterial, mix, shade, rng } from './look3d-parts.js'
import { gearOf } from './look3d-set.js'

const SKIN = '#f3c9a0'
const HIP = 0.17, SHOULDER = 0.33
const STEEL = '#c3cbd8', IRON = '#454a57', WOOD = '#8a5a34', OLIVE = '#5d6b3a', STRAW = '#c9a15e', HORN = '#f3ead8', DARK = '#2f3340'
// Виды шлемов и оружия толпы (README: L.crowd).
export const HELMETS = ['cap', 'kettle', 'hood', 'helmet', 'knight', 'visor', 'hat', 'horned', 'none']
export const ARMS = ['musket', 'pistol', 'rifle', 'bow', 'crossbow', 'spear', 'sword', 'blaster', 'none']
// Размах руки с оружием (1 свободная): ружьё и лук держат перед собой, клинок покачивается.
const HOLD = { none: 1, sword: 0.55, spear: 0.5 }
// Обводка оружия тоньше (нормали обводки короче): тонкий ствол не раздувается в чёрную палку.
const THIN = 0.45

// Бег: нога или рука (limb 1..4) качается вокруг бедра или плеча, тело подпрыгивает.
const RUN = `
float ph = uTime * 13.0 + aPhase;
float sw = sin(ph) * aRun;
if (limb > 0.5) {
  float arm = step(2.5, limb);
  float side = (limb < 1.5 || (limb > 2.5 && limb < 3.5)) ? 1.0 : -1.0;
  float py = mix(${HIP.toFixed(2)}, ${SHOULDER.toFixed(2)}, arm);
  float a = sw * side * (arm > 0.5 ? -0.9 : 0.85) * (limb > 3.5 ? uHold : 1.0);
  float cy = transformed.y - py, cz = transformed.z;
  transformed.y = py + cy * cos(a) - cz * sin(a);
  transformed.z = cy * sin(a) + cz * cos(a);
}
transformed.y += abs(cos(ph)) * uBob * aRun;
vFlash = aFlash;`
const HEAD_GLSL = '\nattribute float limb; attribute float aPhase; attribute float aRun; attribute float aFlash; varying float vFlash; uniform float uTime; uniform float uBob; uniform float uHold;'

function runPatch(mat, uni, key) {
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r)
    sh.uniforms.uTime = uni.time
    sh.uniforms.uBob = uni.bob
    sh.uniforms.uHold = uni.hold
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + HEAD_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + RUN)
    if (sh.fragmentShader.includes('#include <opaque_fragment>')) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFlash;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0), vFlash);\n#include <opaque_fragment>')
    }
  }
  mat.customProgramCacheKey = () => 'golem-crowd-' + key + mat.type
  return mat
}

// Шлем (на теле, limb 0). Голова: шар около 0.48 с центром на 1.86, лицо к −z (глаза на 1.84).
function helmetParts(kind, col, dark, c) {
  switch (kind) {
    case 'knight': return [P('dome', '#c9d1de', [0.56, 0.5, 0.56], [0, 1.92, 0]), P('flat', shade('#c9d1de', -0.2), [0.5, 0.06, 0.06], [0, 1.94, -0.52]), P('cone', col, [0.08, 0.22, 0.2], [0, 2.5, 0.05])]
    // Капелина: купол цвета отряда и широкие стальные поля, как у мушкетёров на концепте.
    case 'kettle': return [P('dome', mix(col, STEEL, 0.15), [0.54, 0.42, 0.54], [0, 1.98, 0]), P('cyl', shade(STEEL, -0.18), [0.74, 0.035, 0.74], [0, 2.0, 0])]
    case 'hood': return [P('dome', dark, [0.58, 0.5, 0.6], [0, 1.95, 0.04]), P('ball', dark, [0.5, 0.44, 0.34], [0, 1.78, 0.22])]
    case 'helmet': { const h = mix(col, OLIVE, 0.75); return [P('dome', h, [0.58, 0.44, 0.6], [0, 1.95, 0]), P('cyl', shade(h, -0.15), [0.61, 0.03, 0.63], [0, 1.96, 0])] }
    // Шлем со стеклом (космос, киберпанк, водолаз): глаза под ним, вместо них светится полоса.
    case 'visor': return [P('ball', mix(col, '#ffffff', 0.55), [0.6, 0.58, 0.6], [0, 1.88, 0.02]), P('flat', c.glow || '#5ff3ff', [0.36, 0.11, 0.05], [0, 1.88, -0.56], null, 1)]
    case 'hat': return [P('cyl', STRAW, [0.78, 0.03, 0.78], [0, 2.02, 0]), P('cyl', shade(STRAW, -0.12), [0.38, 0.17, 0.38], [0, 2.18, 0])]
    case 'horned': return [P('dome', STEEL, [0.55, 0.44, 0.55], [0, 1.96, 0]), ...[-1, 1].map((s) => P('cone', HORN, [0.08, 0.22, 0.08], [s * 0.5, 2.26, 0], [0, 0, -s * 0.6]))]
    case 'none': return [P('dome', '#5a3b25', [0.5, 0.3, 0.5], [0, 2.0, 0.04])]
    default: return [P('dome', col, [0.54, 0.38, 0.54], [0, 1.98, 0]), P('flat', dark, [0.34, 0.04, 0.24], [0, 2.0, -0.5])]
  }
}

// Оружие в правой руке (limb 4, кисть в HAND). Ружьё держат почти стоймя: ствол выше плеча, сбоку от
// головы (виден и со спины, как на концепте); клинок наискосок вперёд.
const HAND = [0.66, 0.74, 0]
function weaponParts(kind, c) {
  const [hx, hy, hz] = HAND
  // Точка на оси оружия в d от кисти: наклон t вперёд (поворот вокруг x, к −z), g наружу (к +x).
  const on = (t, g, d) => [hx + Math.sin(g) * d, hy + Math.cos(g) * Math.cos(t) * d, hz + Math.cos(g) * Math.sin(t) * d]
  const T = -0.32, Gx = 0.18, R = [T, 0, -Gx], S = -0.6, RS = [S, 0, -0.15]
  switch (kind) {
    case 'musket': return [P('cyl', IRON, [0.055, 0.55, 0.055], on(T, Gx, 1.0), R), P('box', WOOD, [0.075, 0.36, 0.1], on(T, Gx, 0.15), R)]
    case 'rifle': return [P('box', DARK, [0.07, 0.32, 0.1], on(T, Gx, 0.2), R), P('cyl', IRON, [0.04, 0.2, 0.04], on(T, Gx, 0.72), R)]
    case 'pistol': return [P('box', DARK, [0.06, 0.07, 0.17], [hx, hy + 0.08, hz - 0.12])]
    case 'bow': return [P('cyl', WOOD, [0.04, 0.32, 0.04], [hx, hy + 0.3, hz - 0.05], [0.3, 0, 0]), P('cyl', WOOD, [0.04, 0.32, 0.04], [hx, hy - 0.3, hz - 0.05], [-0.3, 0, 0]), P('cyl', '#f1e6cc', [0.014, 0.6, 0.014], [hx, hy, hz + 0.05])]
    case 'crossbow': return [P('box', WOOD, [0.06, 0.06, 0.3], [hx, hy + 0.06, hz - 0.2]), P('cyl', IRON, [0.035, 0.3, 0.035], [hx, hy + 0.08, hz - 0.44], [0, 0, Math.PI / 2])]
    case 'spear': { const t = -0.12, g = 0.1; return [P('cyl', WOOD, [0.04, 0.85, 0.04], on(t, g, 0.4), [t, 0, -g]), P('cone', STEEL, [0.08, 0.16, 0.08], on(t, g, 1.4), [t, 0, -g])] }
    case 'sword': return [P('box', STEEL, [0.06, 0.38, 0.025], on(S, 0.15, 0.52), RS), P('flat', IRON, [0.16, 0.035, 0.05], on(S, 0.15, 0.12), RS)]
    case 'blaster': return [P('box', '#3d4357', [0.07, 0.09, 0.2], [hx, hy + 0.1, hz - 0.14]), P('cyl', c.glow || '#5ff3ff', [0.04, 0.06, 0.04], [hx, hy + 0.12, hz - 0.38], [Math.PI / 2, 0, 0], 1)]
    default: return null
  }
}

// Боец по частям: [limb, детали, тонкая обводка]; limb 0 тело и голова, 1 и 2 ноги, 3 и 4 руки.
// Размеры в 4 раза крупнее (детальнее грани), потом сжимаем.
function fighterParts(kind, col, c, gear) {
  const dark = shade(col, -0.3), pants = mix(col, '#2a2d3a', 0.65)
  if (kind === 'blob') return [[0, [P('ball', col, [0.62, 0.52, 0.62], [0, 0.52, 0]), P('ball', mix(col, '#ffffff', 0.5), [0.3, 0.2, 0.12], [0, 0.4, -0.54]), P('box', '#1d1530', [0.07, 0.1, 0.04], [-0.2, 0.68, -0.58]), P('box', '#1d1530', [0.07, 0.1, 0.04], [0.2, 0.68, -0.58])]]]
  // С плащом под ним доспех (цвет отряда с серой сталью), цвет отряда несут плащ и шлем.
  const torso = gear.cape ? mix(col, STEEL, 0.45) : col, sleeve = gear.cape ? shade(torso, -0.25) : dark
  const body = [P('ball', torso, [0.5, 0.52, 0.42], [0, 1.08, 0]), P('flat', c.ink, [0.06, 0.09, 0.03], [-0.17, 1.84, -0.44]), P('flat', c.ink, [0.06, 0.09, 0.03], [0.17, 1.84, -0.44]), P('ball', gear.skin || SKIN, [0.5, 0.46, 0.46], [0, 1.86, 0]), ...helmetParts(gear.helmet, col, dark, c)]
  // Плащ от плеч почти до колен, низ отходит назад.
  if (gear.cape) body.push(P('flat', gear.cape === true ? shade(col, -0.08) : gear.cape, [0.42, 0.52, 0.035], [0, 1.06, 0.46], [-0.14, 0, 0]))
  const leg = (s) => [P('cyl', pants, [0.15, 0.36, 0.15], [s * 0.22, 0.36, 0]), P('flat', '#3a3226', [0.16, 0.08, 0.21], [s * 0.22, 0.08, -0.06])]
  const arm = (s) => [P('cyl', sleeve, [0.12, 0.3, 0.12], [s * 0.58, 1.06, 0], [0, 0, s * 0.25]), P('ball', gear.skin || SKIN, [0.13, 0.13, 0.13], [s * HAND[0], HAND[1], 0])]
  const out = [[0, body], [1, leg(-1)], [2, leg(1)], [3, arm(-1)], [4, arm(1)]]
  const w = weaponParts(gear.weapon, c)
  if (w) out.push([4, w, true])
  return out
}

// Склейка частей в одну геометрию с атрибутом limb (номер части).
// low: детали в 8 раз мельче при склейке (самые простые грани), потом обратно: около 270 треугольников
// без снаряжения, 280-360 с ним (на high 390 и 400-540).
function fighterGeo(kind, col, look, c, low, gear) {
  const geo = look.geo === 'box' ? 'box' : 'facet', m = low ? 0.125 : 1
  const list = fighterParts(kind, col, c, gear)
  const groups = list.map(([, pcs]) => merge(pcs.map((pc) => ({ ...pc, s: pc.s.map((v) => v * m), p: pc.p.map((v) => v * m) })), { geo, ao: 0.25 }))
  let nv = 0, ni = 0
  for (const g of groups) { nv += g.attributes.position.count; ni += g.index.count }
  const A = { position: 3, normal: 3, color: 3, glow: 1, onrm: 3 }, arr = {}
  for (const k in A) arr[k] = new Float32Array(nv * A[k])
  const limb = new Float32Array(nv), idx = new Uint32Array(ni)
  let vo = 0, io = 0
  groups.forEach((g, gi0) => {
    const n = g.attributes.position.count, [part, , thin] = list[gi0]
    for (const k in A) arr[k].set(g.attributes[k].array, vo * A[k])
    if (thin) for (let i = vo * 3; i < (vo + n) * 3; i++) arr.onrm[i] *= THIN
    limb.fill(part, vo, vo + n)
    const gi = g.index.array
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo
    vo += n; io += gi.length
    g.dispose()
  })
  const out = new THREE.BufferGeometry()
  for (const k in A) out.setAttribute(k, new THREE.BufferAttribute(arr[k], A[k]))
  out.setAttribute('limb', new THREE.BufferAttribute(limb, 1))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.scale(0.25 / m, 0.25 / m, 0.25 / m)
  out.computeBoundingSphere()
  return out
}

let blobTex = null
function shadowTexture() {
  if (blobTex || typeof document === 'undefined') return blobTex
  const cv = document.createElement('canvas'); cv.width = cv.height = 32
  const x = cv.getContext('2d')
  if (!x) return null
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.55, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g; x.fillRect(0, 0, 32, 32)
  blobTex = new THREE.CanvasTexture(cv)
  return blobTex
}

// Снаряжение толпы: опции поверх эпохи сеттинга. helmet: вид или false; cape: true, цвет или false;
// weapon: вид, 'none' или false (незнакомое: без оружия); у blob ничего, у рыцаря свой шлем.
function gearFor(look, o, kind) {
  const g = gearOf(look), foe = o.foe !== undefined ? !!o.foe : Math.cos(o.face || 0) < -0.5
  const d = (foe && g.foe) || g.squad
  if (kind === 'blob') return { helmet: 'none', cape: false, weapon: 'none', foe }
  const helmet = o.helmet === false ? 'none' : HELMETS.includes(o.helmet) ? o.helmet : kind === 'knight' ? 'knight' : d.helmet
  const cape = o.cape === undefined ? !!d.cape : typeof o.cape === 'string' ? o.cape : !!o.cape
  const weapon = o.weapon === undefined || o.weapon === true ? d.weapon : ARMS.includes(o.weapon) ? o.weapon : 'none'
  // skin: цвет кожи (зомби, орки, роботы); без него прежний.
  const skin = typeof o.skin === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(o.skin) ? o.skin : undefined
  return { helmet, cape, weapon, foe, skin }
}

// crowd({ count, color, kind: 'soldier' | 'knight' | 'blob', max, size, face, smooth, run, helmet, cape, weapon, foe, skin }) -> толпа.
export function makeCrowd(L, o = {}) {
  const { scene, look, palette: c } = L
  const col = o.color || c.danger
  const kind = o.kind === 'blob' || o.kind === 'knight' ? o.kind : 'soldier'
  const gear = gearFor(look, o, kind)
  const uni = { time: { value: 0 }, bob: { value: kind === 'blob' ? 0.12 : 0.035 }, hold: { value: HOLD[gear.weapon] || 0.35 } }
  const geo = fighterGeo(kind, look.mat === 'neon' ? shade(col, -0.2) : col, look, { ...c, ink: look.mat === 'neon' ? '#ffffff' : '#1d1530' }, L.quality === 'low', gear)
  const mat = runPatch(styleMaterial(look), uni, 'body')
  const hullW = look.outline ? look.outline * 0.45 : 0
  const hmat = hullW && L.quality !== 'low' ? runPatch(hullMaterial(look.mat === 'neon' ? col : c.ink, hullW), uni, 'hull') : null
  const smat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.8 })
  const sgeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const r = rng(o.seed || 77)
  const size = o.size || 1
  let cap = 0, im = null, hull = null, shadow = null, cur, tgt, ry, phase, run, flash
  const face0 = o.face || 0, k0 = o.smooth === undefined ? 12 : o.smooth
  const group = new THREE.Group()
  group.userData.kind = 'crowd'

  function alloc(n) {
    const old = { cur, tgt, ry, n: cap }
    cap = n
    cur = new Float32Array(n * 2); tgt = new Float32Array(n * 2); ry = new Float32Array(n).fill(face0)
    phase = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    run = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(o.run === false ? 0 : 1), 1)
    flash = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    for (let i = 0; i < n; i++) phase.array[i] = r() * 6.283
    if (old.cur) { cur.set(old.cur); tgt.set(old.tgt); ry.set(old.ry) }
    for (const m of [im, hull, shadow]) if (m) { group.remove(m); m.dispose() }
    const g = geo.clone()
    g.setAttribute('aPhase', phase); g.setAttribute('aRun', run); g.setAttribute('aFlash', flash)
    im = new THREE.InstancedMesh(g, mat, n)
    im.frustumCulled = false
    im.castShadow = false
    group.add(im)
    if (hmat) { hull = new THREE.InstancedMesh(g, hmat, n); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; hull.userData.hull = true; group.add(hull) }
    shadow = new THREE.InstancedMesh(sgeo, smat, n)
    shadow.frustumCulled = false; shadow.renderOrder = 1; shadow.userData.hull = true
    group.add(shadow)
  }
  alloc(Math.max(o.max || 400, o.count || 0, 8))

  let count = 0, ready = false
  const api = group
  // Снаряжение толпы { helmet, cape, weapon, foe } (только чтение); hold: размах руки с оружием.
  api.gear = gear
  group.userData.hold = uni.hold.value
  // Новые бойцы встают из последнего и бегут на своё место; после создания толпы ещё и вспыхивают.
  const setCount = (n) => {
    n = Math.max(0, Math.floor(n) || 0)
    if (n > cap) alloc(Math.max(n, cap * 2))
    for (let i = count; i < n; i++) { cur[i * 2] = tgt[i * 2] = cur[Math.max(0, count - 1) * 2] || 0; cur[i * 2 + 1] = tgt[i * 2 + 1] = cur[Math.max(0, count - 1) * 2 + 1] || 0; ry[i] = face0; flash.array[i] = ready ? 1 : 0 }
    if (ready && n > count) flash.needsUpdate = true
    count = n
    im.count = n; if (hull) hull.count = n; shadow.count = n
  }
  Object.defineProperty(api, 'count', { get: () => count, set: setCount })
  // set(i, x, z, ry): цель бойца i; плавно догоняет (smooth: 0 сразу).
  api.set = (i, x, z, a) => {
    if (i >= count) setCount(i + 1)
    tgt[i * 2] = x; tgt[i * 2 + 1] = z
    if (a !== undefined) ry[i] = a
    if (!k0) { cur[i * 2] = x; cur[i * 2 + 1] = z }
    return api
  }
  // setAll(points): позиции всех сразу, бойцов столько, сколько точек: [{ x, z }, ...] (run.units()
  // и M.formation из mech.js) или [x0, z0, x1, z1, ...]. Лишние гибнут кусочками (до 12 за вызов,
  // { pop: false } без этого), новые вспыхивают.
  api.setAll = (pts, opt = {}) => {
    const obj = pts.length > 0 && typeof pts[0] === 'object', n = obj ? pts.length : pts.length >> 1
    if (n < count && opt.pop !== false) for (let k = Math.min(12, count - n); k > 0; k--) api.kill(count - 1)
    setCount(n)
    for (let i = 0; i < n; i++) obj ? api.set(i, pts[i].x, pts[i].z) : api.set(i, pts[i * 2], pts[i * 2 + 1])
    return api
  }
  api.get = (i) => ({ x: cur[i * 2], z: cur[i * 2 + 1] })
  // pack(x, z, { gap, snap }): плотный круг подсолнухом вокруг точки; отдаёт радиус круга.
  api.pack = (x, z, opt = {}) => {
    const gap = (opt.gap || 0.34) * size
    for (let i = 0; i < count; i++) {
      const rr = gap * Math.sqrt(i + 0.5) * 0.62, a = i * 2.39996
      api.set(i, x + Math.cos(a) * rr, z + Math.sin(a) * rr)
      if (opt.snap) { cur[i * 2] = tgt[i * 2]; cur[i * 2 + 1] = tgt[i * 2 + 1] }
    }
    return gap * Math.sqrt(count + 0.5) * 0.62
  }
  api.face = (a) => { ry.fill(a); return api }
  api.run = (on, i) => { const v = on === false ? 0 : on === true || on === undefined ? 1 : on; if (i === undefined) run.array.fill(v); else run.array[i] = v; run.needsUpdate = true; return api }
  api.hit = (i) => { if (i < count) { flash.array[i] = 1; flash.needsUpdate = true } return api }
  // pop(x, z): гибель бойца в этой точке: кусочки цвета отряда и искры.
  api.pop = (x, z) => {
    const p = new THREE.Vector3(x, 0.35 * size, z).add(api.position)
    if (L.fx) { L.fx.burst(p, { count: 5, colors: [col, shade(col, -0.25), '#ffffff'], speed: 3.2, up: 2.4, life: 0.55, size: 0.2 * size, shape: 'confetti', gravity: -9 }); L.fx.burst(p, { count: 2, color: '#ffffff', speed: 1.5, life: 0.25, size: 0.35 * size, shape: 'spark', gravity: 0 }) }
    return api
  }
  // kill(i): гибель бойца i; на его место встаёт последний, бойцов на одного меньше.
  api.kill = (i) => {
    if (i < 0 || i >= count) return count
    api.pop(cur[i * 2], cur[i * 2 + 1])
    const l = count - 1
    cur[i * 2] = cur[l * 2]; cur[i * 2 + 1] = cur[l * 2 + 1]; tgt[i * 2] = tgt[l * 2]; tgt[i * 2 + 1] = tgt[l * 2 + 1]; ry[i] = ry[l]
    flash.array[i] = flash.array[l]; flash.needsUpdate = true
    setCount(l)
    return count
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), one = new THREE.Vector3()
  api.userData.tick = (dt) => {
    uni.time.value += dt
    const k = k0 ? 1 - Math.exp(-k0 * dt) : 1
    let fl = false
    const gp = api.position, hills = L.heightAt
    for (let i = 0; i < count; i++) {
      cur[i * 2] += (tgt[i * 2] - cur[i * 2]) * k
      cur[i * 2 + 1] += (tgt[i * 2 + 1] - cur[i * 2 + 1]) * k
      const x = cur[i * 2], z = cur[i * 2 + 1], h = hills ? hills(x + gp.x, z + gp.z) - gp.y : 0
      im.setMatrixAt(i, m4.compose(v3.set(x, h, z), q.setFromAxisAngle(up, ry[i]), s3.setScalar(size)))
      shadow.setMatrixAt(i, m4.compose(v3.set(x, h + 0.02, z), q.identity(), one.setScalar(0.62 * size)))
      if (flash.array[i] > 0.01) { flash.array[i] *= Math.exp(-dt * 10); fl = true } else if (flash.array[i]) { flash.array[i] = 0; fl = true }
    }
    if (fl) flash.needsUpdate = true
    im.instanceMatrix.needsUpdate = true
    shadow.instanceMatrix.needsUpdate = true
  }
  setCount(o.count === undefined ? 10 : o.count)
  ready = true
  if (o.at) api.pack(o.at[0] || 0, o.at[2] || 0)
  scene.add(group)
  return api
}
