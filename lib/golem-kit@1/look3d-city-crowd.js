/*
 * look3d-city-crowd.js: дальние прохожие города с уровня глаз — те же люди библиотеки (Human, Woman из
 * golem-models@1), но без скелета: позы шага запечены в неподвижные сетки и упрощены, прохожие рисуются экземплярами
 * (вызов отрисовки на позу тела, сколько бы их ни было). Фигуры набора вдали Дима назвал «слепленными».
 *
 *   const crowd = await humanCrowd(L, { urls: { Human, Woman }, per: 24 })   // null: модели не пришли
 *   crowd.update(list, time)   // list: [{ x, z, yaw, run (0 стоит, 0,5 идёт, 1 бежит), body (0, 1), top (цвет), ph }]
 *   crowd.group                // в сцену
 *
 * Поза: кадр клипа Walk (четыре кадра цикла) или Idle; кадр берётся по времени и фазе прохожего. Верх одежды (метка 1)
 * красится цветом экземпляра, штаны, кожа и волосы свои. Упрощение: слияние вершин по сетке 5 см (вдали не видно).
 */
import * as THREE from 'three'

const gltfModule = () => import('three/addons/loaders/GLTFLoader.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/loaders/GLTFLoader.js', import.meta.url).href))
export const WALK_FRAMES = 4
const CELL = 0.05

/** Упрощение слиянием вершин по сетке cell: pos (Float32 xyz), col, slot, idx -> то же, меньше. */
export function clusterSimplify(pos, col, slot, idx, cell = CELL) {
  const map = new Map(), rep = new Int32Array(pos.length / 3), P = [], C = [], S = []
  for (let i = 0; i < rep.length; i++) {
    const key = Math.round(pos[i * 3] / cell) + ',' + Math.round(pos[i * 3 + 1] / cell) + ',' + Math.round(pos[i * 3 + 2] / cell) + ',' + slot[i]
    let k = map.get(key)
    if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); C.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); S.push(slot[i]) }
    rep[i] = k
  }
  const I = []
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = rep[idx[t]], b = rep[idx[t + 1]], c = rep[idx[t + 2]]
    if (a !== b && b !== c && a !== c) I.push(a, b, c)
  }
  return { pos: new Float32Array(P), col: new Float32Array(C), slot: new Uint8Array(S), idx: new Uint32Array(I) }
}

// Поза скелетной сетки в момент t клипа -> неподвижная геометрия (в метрах, ноги на нуле).
function bakePose(scene, skinned, mixer, clip, t) {
  mixer.stopAllAction()
  const a = mixer.clipAction(clip)
  a.reset().play()
  mixer.setTime(t)
  scene.updateMatrixWorld(true)
  skinned.skeleton.update()
  const g = skinned.geometry, n = g.attributes.position.count, v = new THREE.Vector3(), pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { skinned.getVertexPosition(i, v); v.applyMatrix4(skinned.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z }
  const C = g.attributes.color, col = new Float32Array(n * 3).fill(0.8)
  if (C) for (let i = 0; i < n; i++) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i) }
  const S = g.attributes._slot, slot = new Uint8Array(n)
  if (S) for (let i = 0; i < n; i++) slot[i] = Math.round(S.getX(i))
  const idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i)
  const s = clusterSimplify(pos, col, slot, idx)
  let minY = Infinity
  for (let i = 1; i < s.pos.length; i += 3) minY = Math.min(minY, s.pos[i])
  for (let i = 1; i < s.pos.length; i += 3) s.pos[i] -= minY
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(s.pos, 3))
  out.setAttribute('color', new THREE.BufferAttribute(s.col, 3))
  out.setAttribute('cslot', new THREE.BufferAttribute(Float32Array.from(s.slot), 1))
  out.setIndex(new THREE.BufferAttribute(s.idx, 1))
  out.computeVertexNormals(); out.computeBoundingSphere()
  return out
}

// Материал толпы: цвет экземпляра красит только верх одежды (метка 1).
function crowdMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cslot;')
      .replace('#include <color_vertex>', '#if defined( USE_COLOR_ALPHA )\nvColor = vec4( 1.0 );\n#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )\nvColor = vec3( 1.0 );\n#endif\n#ifdef USE_COLOR\nvColor *= color;\n#endif\n#ifdef USE_INSTANCING_COLOR\nif ( cslot > 0.5 && cslot < 1.5 ) vColor.xyz *= instanceColor.xyz;\n#endif')
  }
  m.customProgramCacheKey = () => 'golem-city-crowd'
  return m
}

/**
 * Толпа людей без скелета. o: { urls: { Human: url, Woman: url }, per (экземпляров на позу), shadow }.
 * -> { group, update(list, time), tris } или null.
 */
export function humanCrowd(L, o) {
  // Экран загрузки ждёт сборку толпы (позы считаются один раз, рывок не посреди игры).
  const p = build(L, o)
  return globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p
}
async function build(L, o) {
  try {
    const { GLTFLoader } = await gltfModule()
    const loader = new GLTFLoader(), mat = crowdMaterial(), group = new THREE.Group(), per = o.per || 24
    group.name = 'city-crowd'
    const bodies = []
    for (const name of ['Human', 'Woman']) {
      const url = o.urls[name]
      if (!url) return null
      const g = await loader.loadAsync(url)
      let skinned = null
      g.scene.traverse((n) => { if (n.isSkinnedMesh && (!skinned || n.geometry.attributes.position.count > skinned.geometry.attributes.position.count)) skinned = n })
      if (!skinned) return null
      const mixer = new THREE.AnimationMixer(g.scene), clip = (k) => g.animations.find((a) => a.name === k)
      const walk = clip('Walk'), idle = clip('Idle')
      if (!walk || !idle) return null
      const poses = []
      for (let f = 0; f < WALK_FRAMES; f++) poses.push(bakePose(g.scene, skinned, mixer, walk, (f / WALK_FRAMES) * walk.duration))
      poses.push(bakePose(g.scene, skinned, mixer, idle, 0.2))
      // Рост тела: модель в росте 1,8 м (как у ближних людей набора, рост особи множит update).
      const ims = poses.map((geo) => {
        const im = new THREE.InstancedMesh(geo, mat, per)
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(per * 3).fill(1), 3)
        im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false
        group.add(im)
        return im
      })
      geoHeight(poses[WALK_FRAMES])
      bodies.push({ ims, k: 1.8 / geoHeight(poses[WALK_FRAMES]) })
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
    const tris = bodies[0].ims[0].geometry.index.count / 3
    function update(list, time) {
      for (const b of bodies) for (const im of b.ims) im.count = 0
      for (const it of list) {
        const b = bodies[it.body ? 1 : 0], rate = it.run > 0.75 ? 2.6 : 1.4
        const f = it.run > 0.1 ? Math.floor((((time * rate + it.ph) % 1) + 1) % 1 * WALK_FRAMES) : WALK_FRAMES
        const im = b.ims[f]
        if (im.count >= per) continue
        const i = im.count++
        im.setMatrixAt(i, m4.compose(p.set(it.x, it.y || 0, it.z), q.setFromAxisAngle(up, it.yaw), s.setScalar(b.k * (it.tall || 1))))
        im.setColorAt(i, c.set(it.top || '#888888'))
      }
      for (const b of bodies) for (const im of b.ims) { im.visible = im.count > 0; if (im.count) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true } }
    }
    return { group, update, tris }
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('golem-city: толпа людей не собралась, остаются фигуры', e && e.message ? e.message : e)
    return null
  }
}
function geoHeight(g) { g.computeBoundingBox(); return Math.max(0.3, g.boundingBox.max.y - g.boundingBox.min.y) }
