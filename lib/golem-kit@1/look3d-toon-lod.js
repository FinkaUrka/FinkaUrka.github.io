/*
 * look3d-toon-lod.js: дальние копии окружения look3d (приём 3 «мульт, но качественный»).
 *
 * Деревья, кусты, камни, дома окружения (L.scenery) стоят тысячами одним InstancedMesh на вид. Вдали
 * модель заменяет «щит» (импостор): два скрещённых прямоугольника с её снимком. Снимок делается один раз
 * на вид при сборке: модель с материалом стиля рисуется в маленькую цель со светом сцены (сбоку, без
 * тона: тон и туман добавит материал щита при выводе). Вблизи — модель с обводкой и тенью, вдали — щит
 * без обводки и без тени: в кадр помещается больше предметов без потери кадров.
 *   splitFar(items, cx, cz, d2, far) — кто из предметов дальше порога (чистая логика, тест под node);
 *   impostorGeometry(box) — два скрещённых прямоугольника по размерам модели;
 *   bakeImpostor(renderer, geometry, material, light) — снимок модели (нужен WebGL);
 *   LOD_TIERS — порог по ступени качества (на телефоне ближе).
 */
import * as THREE from 'three'

// far: дальше этого (м) от камеры — щит; boost: во сколько раз больше предметов окружения со щитами.
export const LOD_TIERS = { high: { far: 30, boost: 1.3 }, mid: { far: 24, boost: 1.1 }, low: { far: 17, boost: 1 } }
// Виды окружения со щитом вдали (трава и цветы мелкие, облака и кратеры не нужны).
export const LOD_KINDS = { tree: 1, pine: 1, palm: 1, bush: 1, rock: 1, building: 1, tower: 1, acacia: 1, cactus: 1, mushroom: 1, coral: 1, crystal: 1, mesa: 1, castle: 1, seaweed: 1, lamp: 1 }

// Отметить дальние: far[i] = 1, если предмет дальше sqrt(d2) от (cx, cz). Отдаёт, поменялось ли что-нибудь.
export function splitFar(items, cx, cz, d2, far) {
  let changed = false
  for (let i = 0; i < items.length; i++) {
    const it = items[i], dx = it.x - cx, dz = it.z - cz
    // Запас 2 м против дрожания на границе.
    const f = far[i] ? dx * dx + dz * dz > d2 * 0.88 : dx * dx + dz * dz > d2
    const v = f ? 1 : 0
    if (far[i] !== v) { far[i] = v; changed = true }
  }
  return changed
}

// Два скрещённых прямоугольника по рамке модели (основание на y = низ рамки).
export function impostorGeometry(box) {
  const w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.05), h = Math.max(box.max.y - box.min.y, 0.05)
  const a = new THREE.PlaneGeometry(w, h), b = new THREE.PlaneGeometry(w, h)
  b.rotateY(Math.PI / 2)
  const pos = [], uv = [], nrm = [], idx = []
  for (const g of [a, b]) {
    const o = pos.length / 3
    pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); nrm.push(...g.attributes.normal.array)
    for (const i of g.index.array) idx.push(i + o)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setIndex(idx)
  g.translate((box.max.x + box.min.x) / 2, box.min.y + h / 2, (box.max.z + box.min.z) / 2)
  g.computeBoundingSphere()
  g.userData.size = [w, h]
  return g
}

// Снимок модели сбоку в цель px x px (по высоте рамки), свет как в сцене; отдаёт материал щита.
export function bakeImpostor(renderer, geometry, material, light = {}, px = 128) {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox, w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.05), h = Math.max(box.max.y - box.min.y, 0.05)
  const W = px, H = Math.max(16, Math.min(256, Math.round(px * h / w)))
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
  const scene = new THREE.Scene()
  const mesh = new THREE.Mesh(geometry, material)
  scene.add(mesh)
  scene.add(new THREE.HemisphereLight(light.sky || '#cfe6ff', light.ground || '#4a5a3a', light.hemi || 1.6))
  const sun = new THREE.DirectionalLight(light.sun || '#fff2dc', light.sunK || 2.4)
  sun.position.set(0.5, 1, 0.9)
  scene.add(sun)
  const cx = (box.max.x + box.min.x) / 2, cz = (box.max.z + box.min.z) / 2
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.01, 100)
  cam.position.set(cx, box.min.y + h / 2, cz + 50)
  cam.lookAt(cx, box.min.y + h / 2, cz)
  const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha()
  const prevSh = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = false
  renderer.setRenderTarget(rt)
  renderer.setClearColor(0x000000, 0)
  renderer.clear()
  renderer.render(scene, cam)
  renderer.setRenderTarget(prevT)
  renderer.setClearColor(prevC, prevA)
  renderer.shadowMap.enabled = prevSh
  // Цель без тона и в линейном цвете: материал щита сам даст тон ACES и туман, как остальной сцене.
  const m = new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.5, side: THREE.DoubleSide })
  m.userData.target = rt
  return m
}
