/*
 * look3d-batch.js: повторяющиеся предметы пачками (приём 3 задания bruno-look).
 * По мотивам folio-2025 (Bruno Simon), MIT: sources/Game/InstancedGroup.js — деревья, кусты, заборы, фонари и скамейки одной пачкой на тип.
 *
 *   L.prop('tree', { at: [x, 0, z], size: 1.2, batch: true }).rotation.y = a   // как раньше, но в пачку
 *
 * L.prop с batch: true отдаёт лёгкую ручку (Object3D вне сцены): движок ставит ей место, поворот и размер как
 * обычному предмету, а на ближайшем кадре все ручки одного вида и настроек ложатся в один InstancedMesh (и один на
 * обводку): один вызов отрисовки на тип вместо двух на каждый предмет. Пачка неподвижная: ручку, тронутую после
 * кадра, пачка не видит, пока не позвать L.batch.flush(); L.remove(ручка) убирает её из пачки.
 * В пачку не идут предметы с поведением (монеты крутятся, сундук открывается, надписи, ворота, бочка с предметом):
 * для них L.prop отдаёт обычный предмет.
 */
import * as THREE from 'three'

// Виды, которым пачка не подходит (у них поведение или своя надпись).
export const NO_BATCH = { coin: 1, gem: 1, heart: 1, star: 1, chest: 1, chestLid: 1, gate: 1, sign: 1 }
export const batchable = (kind, o = {}) => !NO_BATCH[kind] && o.text === undefined && !o.item && o.add !== false

export function makeBatch(L, o = {}) {
  const groups = new Map()
  let dirty = false
  const m4 = new THREE.Matrix4()
  // Шаблон вида: один обычный предмет (его склейка и материалы делятся между копиями, кэш look3d-parts.js).
  function groupOf(kind, opts) {
    const key = kind + JSON.stringify({ ...opts, at: 0, size: 0, batch: 0, add: 0 })
    let g = groups.get(key)
    if (g) return g
    const proto = L.parts.prop(kind, { ...opts, at: undefined, size: undefined })
    const parts = []
    proto.updateMatrixWorld(true)
    proto.traverse((n) => { if (n.isMesh) parts.push({ geo: n.geometry, mat: n.material, local: n.matrixWorld.clone(), hull: !!n.userData.hull, shadow: opts.shadow !== false && !n.userData.hull }) })
    g = { key, kind, parts, items: [], meshes: [], cap: 0 }
    groups.set(key, g)
    return g
  }
  function build(g) {
    for (const im of g.meshes) { L.scene.remove(im); im.dispose() }
    g.cap = Math.max(8, Math.ceil(g.items.length * 1.5))
    g.meshes = g.parts.map((pt) => {
      const im = new THREE.InstancedMesh(pt.geo, o.material ? o.material(pt.mat, g.kind, pt.geo) : pt.mat, g.cap)
      im.castShadow = pt.shadow
      im.receiveShadow = !pt.hull
      im.frustumCulled = false
      if (pt.hull) im.userData.hull = true
      im.userData.batch = g.kind
      im.name = 'golem-batch-' + g.kind
      L.scene.add(im)
      return im
    })
  }
  function write(g) {
    if (g.items.length > g.cap || !g.meshes.length) build(g)
    g.items.forEach((h, i) => {
      h.updateMatrix()
      g.parts.forEach((pt, k) => g.meshes[k].setMatrixAt(i, m4.multiplyMatrices(h.matrix, pt.local)))
    })
    for (const im of g.meshes) { im.count = g.items.length; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere() }
  }
  const api = {
    get groups() { return groups },
    get calls() { let n = 0; for (const g of groups.values()) n += g.meshes.length; return n },
    get count() { let n = 0; for (const g of groups.values()) n += g.items.length; return n },
    // Ручка предмета в пачке: Object3D с местом и размером из at и size.
    add(kind, opts = {}) {
      const g = groupOf(kind, opts)
      const h = new THREE.Object3D()
      if (opts.at) h.position.set(opts.at[0] || 0, opts.at[1] || 0, opts.at[2] || 0)
      if (opts.size) h.scale.setScalar(opts.size)
      h.userData.kind = kind
      h.userData.batch = g
      g.items.push(h)
      dirty = true
      return h
    },
    remove(h) {
      const g = h && h.userData && h.userData.batch
      if (!g || !g.items) return false
      const i = g.items.indexOf(h)
      if (i < 0) return false
      g.items.splice(i, 1)
      dirty = true
      return true
    },
    // Записать все ручки в пачки (look3d.js зовёт перед кадром, если были новые).
    flush(force) {
      if (!dirty && !force) return false
      dirty = false
      for (const g of groups.values()) write(g)
      return true
    },
  }
  return api
}
