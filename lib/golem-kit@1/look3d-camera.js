/*
 * look3d-camera.js: камера темы в сцене look3d (Дима 28.11.2026: камера как настройка темы у 3D-движков жанров).
 * Имена, углы и поворот управления без three: genre-camera.js. Здесь то, что зависит от сцены:
 *
 *   shadeFrame(L, half)            // рамка тени направленного света под вид: квадрат 2 * half метров
 *   shadeAt(L, x, z)               // середина рамки тени (иначе look3d ставит её под камеру с юга); null: как раньше
 *   fogFrom(L)                     // -> push(dist): туман от цели, а не от камеры, когда камеру ставит движок сам
 *   silhouette(obj, color, alpha)  // фигура видна силуэтом сквозь стены, дома и деревья
 *   fixedCam(L, view)              // камера с постоянным углом (сверху, изометрия) для движка без L.follow:
 *                                  //   cam.place(x, y, z, k, dt, ax, az): цель, множитель дальности, сдвиг взгляда
 *
 * Силуэт без трафарета (холст набора без него): копия каждой детали фигуры рисуется после мира и до самой фигуры
 * с проверкой глубины «дальше, чем уже нарисовано». Где фигуру видно, она закрашивает силуэт собой; где её закрыла
 * стена, остаётся силуэт. Копии помечены userData.hull: вспышки, покраска и тени набора их не трогают.
 */
import * as THREE from 'three'
import { viewOffset } from './genre-camera.js'

export function shadeFrame(L, half) {
  const sc = L.sun.shadow.camera
  sc.left = sc.bottom = -half; sc.right = sc.top = half
  sc.updateProjectionMatrix()
}

const AT = new WeakMap()
export function shadeAt(L, x, z) {
  if (x === null || x === undefined) { L.shadeAt = null; return }
  let p = AT.get(L)
  if (!p) { p = { x: 0, z: 0 }; AT.set(L, p) }
  p.x = x; p.z = z
  L.shadeAt = p
}

// Туман look3d меряется от камеры и сам отодвигается только у L.follow. Камеру высоко над целью ставит движок:
// push(дальность до цели) отодвигает туман и дальнюю плоскость на столько же, земля у цели не бледнеет.
export function fogFrom(L) {
  const f = L.scene.fog, cam = L.camera
  if (!f || !f.isFog) return () => {}
  const n0 = f.near, f0 = f.far, far0 = cam.far
  let cur = 0
  return (dist) => {
    const push = Math.max(0, dist - 7)
    if (L.scene.fog !== f || Math.abs(push - cur) < 0.5) return
    cur = push
    f.near = n0 + push; f.far = f0 + push; cam.far = far0 + push
    cam.updateProjectionMatrix()
  }
}

const XRAY = new Map()
function xrayMaterial(color, alpha) {
  const key = color + '|' + alpha
  if (!XRAY.has(key)) {
    // Непрозрачный проход (рисуется до фигуры), а смешивание своё: силуэт полупрозрачный.
    XRAY.set(key, new THREE.MeshBasicMaterial({ color, opacity: alpha, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))
  }
  return XRAY.get(key)
}
export function silhouette(obj, color = '#ffffff', alpha = 0.55) {
  if (!obj || !obj.traverse || obj.userData.xrayOn) return obj
  const mat = xrayMaterial(color, alpha), list = []
  obj.traverse((n) => { if (n.isMesh && !n.isSkinnedMesh && !n.isInstancedMesh && n.geometry && n.material && !n.material.transparent) list.push(n) })
  for (const n of list) {
    n.renderOrder = Math.max(n.renderOrder, 2)
    if (n.userData.hull) continue
    const x = new THREE.Mesh(n.geometry, mat)
    x.userData.hull = true; x.userData.xray = true
    x.renderOrder = 1; x.castShadow = false; x.receiveShadow = false; x.frustumCulled = n.frustumCulled
    x.raycast = () => {}
    n.add(x)
  }
  obj.userData.xrayOn = true
  return obj
}

// Камера с постоянным углом над целью: положение догоняет плавно, туман и рамка тени идут за целью.
export function fixedCam(L, view) {
  const cam = L.camera, off = [0, 0, 0], want = new THREE.Vector3(), at = new THREE.Vector3(), pos = new THREE.Vector3(), look = new THREE.Vector3()
  const push = fogFrom(L), fx = -Math.sin(view.yaw), fz = -Math.cos(view.yaw), sh = view.shade
  if (sh) shadeFrame(L, sh.half)
  let first = true, kNow = 1
  return {
    view,
    reset() { first = true },
    // (x, y, z) цель; k множитель дальности (скорость, телефон в портрете); (ax, az) сдвиг точки взгляда по земле.
    place(x, y, z, k = 1, dt = 0.016, ax = 0, az = 0) {
      kNow += (k - kNow) * (first ? 1 : Math.min(1, dt * 2.5))
      viewOffset(view, kNow, off)
      const a = (view.ahead || 0)
      look.set(x + ax + fx * a, y, z + az + fz * a)
      want.set(look.x + off[0], look.y + off[1], look.z + off[2])
      const t = first ? 1 : Math.min(1, dt * 7)
      pos.lerp(want, t); at.lerp(look, first ? 1 : Math.min(1, dt * 9))
      first = false
      cam.position.copy(pos)
      cam.lookAt(at)
      if (view.fov && Math.abs(cam.fov - view.fov) > 0.05) { cam.fov = view.fov; cam.updateProjectionMatrix() }
      push(view.dist * kNow)
      if (sh) shadeAt(L, at.x + fx * sh.ahead, at.z + fz * sh.ahead)
    },
  }
}
