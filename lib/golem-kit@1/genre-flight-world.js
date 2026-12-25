/*
 * genre-flight-world.js: мир движка полётов genre-flight.js целиком: своё небо вместо неба look3d, дымка до
 * горизонта на километры, рельеф, море, облака, полоса, авианосец, леса и города, в космосе звёзды, планета и
 * астероиды. Раскладку (высоты, где полоса и авианосец) даёт genre-flight-land.js, вид строят
 * genre-flight-sky.js, genre-flight-ground.js и genre-flight-props.js.
 *
 *   const world = makeFlightWorld(L, T, W)   // L = look3d(...), T = тема, W = makeLand(T)
 *   world.update(dt, t, camPos, jet)         // каждый кадр до L.render(); jet: { pos: [x, y, z], speed } или null
 *   world.inCloud(x, y, z) -> 0..1           // глубина в облаке (белая пелена и лёгкая тряска у игры)
 *   world.fogFar, world.sunDir, world.carrier, world.runway, world.setQuality(tier), world.dispose()
 *
 * look3d лучше звать с ground: false, hills: false, clouds: false: своё небо, земля и облака здесь.
 * Небо look3d (купол и звёзды с userData.noReveal) прячется; туман сцены и дальняя плоскость камеры свои.
 */
import * as THREE from 'three'
import { makeSkyDome, makeSpace, makeClouds, skyColors } from './genre-flight-sky.js'
import { makeTerrain, makeOcean, makeRunway, makeCarrier } from './genre-flight-ground.js'
import { makeScatter } from './genre-flight-props.js'

export { groundModel, ringMesh } from './genre-flight-props.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const TIERS = ['high', 'mid', 'low']

// Дальность дымки по размеру мира и погоде (м).
function fogRange(T, W) {
  if (W.space) return [40000, 58000]
  let far = clamp(W.R * 2.8, 9000, 20000)
  const w = T.weather
  far *= w === 'fog' ? 0.35 : w === 'dust' ? 0.5 : w === 'snow' ? 0.6 : w === 'storm' ? 0.6 : w === 'rain' ? 0.72 : 1
  return [far * (w === 'fog' ? 0.02 : 0.12), far]
}

export function makeFlightWorld(L, T, W) {
  const scene = L.scene, cam = L.camera
  const gq = globalThis.Golem && globalThis.Golem.quality
  let tier = TIERS.includes(L.quality) ? L.quality : gq && TIERS.includes(gq.tier) ? gq.tier : 'high'

  // Небо look3d не нужно: у него маленький радиус, звёзды могли бы закрыть дальние самолёты.
  for (const o of scene.children) if (o.userData && o.userData.noReveal && (o.isMesh || o.isPoints)) o.visible = false

  const C = skyColors(L, T)
  const [fogNear, fogFar] = fogRange(T, W)
  const fogColor = W.space ? new THREE.Color('#020308') : C.horizon.clone()
  scene.fog = new THREE.Fog(fogColor, fogNear, fogFar)
  scene.background = fogColor.clone()
  cam.near = 0.5
  cam.far = W.space ? 60000 : Math.min(26000, fogFar + 3000)
  cam.updateProjectionMatrix()

  const sunDir = new THREE.Vector3(0.46, 0.38, -0.8)
  const dir0 = L.light && Array.isArray(L.light.dir) ? L.light.dir : null
  if (dir0) sunDir.set(dir0[0], dir0[1], dir0[2])
  sunDir.normalize()
  // Солнце для неба не ниже 8 градусов и не выше 55: длинные тени и красивый ореол у горизонта.
  { const el = clamp(Math.asin(clamp(sunDir.y, -1, 1)), 0.14, 0.96), az = Math.atan2(sunDir.z, sunDir.x); sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)) }

  const root = new THREE.Group()
  root.name = 'flight-world'
  scene.add(root)

  let sky = null, space = null, clouds = null, terrain = null, ocean = null, scatter = null
  if (W.space) {
    space = makeSpace(L, T, W, { radius: cam.far })
    root.add(space.group)
  } else {
    sky = makeSkyDome(L, T, { radius: cam.far * 0.9, sunDir, below: fogColor })
    root.add(sky.mesh)
    terrain = makeTerrain(L, T, W, tier)
    root.add(terrain.mesh)
    ocean = makeOcean(L, T, W, { colors: C, outer: cam.far * 0.95 })
    if (ocean) { ocean.detail(tier); root.add(ocean.mesh) }
    clouds = makeClouds(L, T, W, { tier })
    root.add(clouds.group)
    scatter = makeScatter(L, T, W, tier)
    root.add(scatter.group)
  }
  const runway = makeRunway(L, W)
  if (runway) root.add(runway)
  const carrier = makeCarrier(L, W)
  if (carrier) root.add(carrier)

  function setQuality(t) {
    if (!TIERS.includes(t) || t === tier) return
    tier = t
    if (terrain) { root.remove(terrain.mesh); terrain.dispose(); terrain = makeTerrain(L, T, W, tier); root.add(terrain.mesh) }
    if (clouds) clouds.setTier(tier)
    if (ocean) ocean.detail(tier)
    if (scatter) scatter.setTier(tier)
  }
  let dead = false
  if (gq && typeof gq.onChange === 'function') gq.onChange((t) => { if (!dead) setQuality(typeof t === 'string' ? t : gq.tier) })

  const camAt = new THREE.Vector3()
  return {
    root, sunDir, fogFar, fogNear, carrier, runway, colors: C,
    get tier() { return tier },
    update(dt, t, camPos, jet) {
      const p = camPos || cam.position
      camAt.copy(p)
      if (sky) sky.update(t, camAt, sunDir)
      if (space) space.update(dt, t, camAt)
      if (ocean) ocean.update(t, camAt, jet, sunDir)
      if (clouds) clouds.update(dt, camAt)
      if (carrier && carrier.userData.radar) carrier.userData.radar.rotation.y += dt * 1.6
    },
    inCloud(x, y, z) { return clouds ? clouds.inCloud(x, y, z) : 0 },
    setQuality,
    dispose() {
      dead = true
      scene.remove(root)
      if (sky) sky.dispose()
      if (space) space.dispose()
      if (clouds) clouds.dispose()
      if (terrain) terrain.dispose()
      if (ocean) ocean.dispose()
      if (scatter) scatter.dispose()
    },
  }
}
