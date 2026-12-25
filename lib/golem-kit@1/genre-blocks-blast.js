/*
 * genre-blocks-blast.js: the look of a blast in the block world engine (genre-blocks.js), made of small cubes only.
 *
 *   const blast = makeBlast(L, { light: () => 0..1 })
 *   blast.boom([x, y, z], r, tones?)   a fire core of yellow cubes that flashes first, orange fire cubes that burn down
 *                                    to embers, sparks, smoke cubes in four light greys that rise slowly, swell like a
 *                                    puff and crumble away (porous from the start, so they never read as flying stones),
 *                                    a ring of dust cubes along the ground in the colours of the knocked out blocks
 *                                    (tones: up to 3 '#hex', from fx.tones). Flying block chips stay in fx.boom.
 *   blast.sync(dt)                    every frame
 *   blast.reset()                     after a new world
 *   blast.warm(on)                    one cube in front of the camera while the shaders compile under the menu
 *   blast.count                       cubes alive
 *
 * Look: every cube carries a 16x16 pixel pattern in the manner of the block atlas (four tones in 2x2 clusters) and
 * shaded faces (top light, sides darker), so a puff reads as a voxel and not as a flat grey card. A cube never gets
 * bigger than SIZE_MAX (half a block for smoke): a big blast makes more cubes, not bigger ones. Cubes do not blend:
 * they crumble away pixel cluster by pixel cluster (a per cube threshold against the alpha of the pattern, discard
 * in the shader), so there is no sorting and no grey sheet. A cube nearer than NEAR_FADE to the camera crumbles,
 * nearer than NEAR_SKIP it is not drawn: nothing ever covers the view.
 * Budget: one InstancedMesh of MAX cubes (one draw call, MAX * 12 triangles); a keg blast makes about 90 cubes, a
 * chain reuses the oldest ones. Unlit colours: fire glows by day and by night, smoke and dust follow the daylight.
 */
const MAX = 192, STR = 18, PAT = 16
const NEAR_SKIP = 0.9, NEAR_FADE = 1.6
// Fire from the first flash to the last ember.
const FIRE = ['#fff3a0', '#ffe04a', '#ffbe2e', '#ff9424', '#ff6a1e', '#d8461a', '#93321a']
const SMOKE = ['#8d8b88', '#a3a19e', '#b9b7b4', '#cdcbc8']
const DUST = ['#9b7a55', '#b89b72', '#7d6448']
const EMBER = '#a8643c'
// Kinds of cubes: fire core, fire, spark, smoke, dust.
const CORE = 0, FLAME = 1, SPARK = 2, SMOKE_K = 3, DUST_K = 4
// Largest cube of a kind (in blocks).
const SIZE_MAX = [0.55, 0.5, 0.12, 0.5, 0.4]
// Part of the pixels of a smoke cube missing from its first moment (the crumble threshold it starts with).
const SMOKE_HOLES = 0.22
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// Shade of the faces of a box (BoxGeometry order: +x -x +y -y +z -z), as the blocks of the world are lit.
const FACE = [0.8, 0.74, 1, 0.55, 0.68, 0.86]

// The pattern: RGB four tones of grey in 2x2 clusters with a few single pixels, A the crumble order (per cluster).
function pattern(seed) {
  const px = new Uint8Array(PAT * PAT * 4)
  let s = seed >>> 0
  const R = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296)
  const tone = [], order = []
  for (let k = 0; k < 64; k++) { tone.push(R()); order.push(R()) }
  const TONES = [0.7, 0.82, 0.92, 1]
  for (let y = 0; y < PAT; y++) for (let x = 0; x < PAT; x++) {
    const c = (y >> 1) * 8 + (x >> 1), r = R()
    let t = Math.floor(tone[c] * 4)
    if (r > 0.86) t = Math.min(3, t + 1); else if (r < 0.1) t = Math.max(0, t - 1)
    const v = Math.round(255 * TONES[t]), i = (y * PAT + x) * 4
    px[i] = px[i + 1] = px[i + 2] = v
    px[i + 3] = 8 + Math.round(order[c] * 240)
  }
  return px
}

export function makeBlast(L, o = {}) {
  const THREE = L.THREE, scene = L.scene, cam = L.camera
  const geo = new THREE.BoxGeometry(1, 1, 1)
  const shade = new Float32Array(geo.attributes.position.count * 3)
  for (let v = 0; v < geo.attributes.position.count; v++) shade.fill(FACE[(v / 4) | 0], v * 3, v * 3 + 3)
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3))
  const fadeA = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
  fadeA.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('aFade', fadeA)
  const tex = new THREE.DataTexture(pattern(7741), PAT, PAT, THREE.RGBAFormat)
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, fog: true })
  // Crumble: a pixel whose order (alpha of the pattern) is below the fade of its cube is not drawn.
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvFade = aFade;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\n\tif (diffuseColor.a < vFade) discard;\n\tdiffuseColor.a = 1.0;')
  }
  mat.customProgramCacheKey = () => 'gbk-blast-crumble'
  const mesh = new THREE.InstancedMesh(geo, mat, MAX)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.setColorAt(0, new THREE.Color(1, 1, 1))
  mesh.count = 0
  scene.add(mesh)
  // Per cube: position 0-2, velocity 3-5, size 6, age 7, life 8, kind 9, delay 10, turn 11-13, spin 14, colour 15-17.
  const P = new Float32Array(MAX * STR), F = fadeA.array
  const ramp = FIRE.map((h) => new THREE.Color(h)), ember = new THREE.Color(EMBER)
  const col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3()
  let n = 0, ring = 0, warmOn = false
  const rnd = (a, b) => a + Math.random() * (b - a)

  function add(kind, x, y, z, vx, vy, vz, size, life, delay, hex, spin) {
    let i = n
    if (n < MAX) n++
    else { i = ring; ring = (ring + 1) % MAX }
    const j = i * STR
    P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = vx; P[j + 4] = vy; P[j + 5] = vz
    P[j + 6] = Math.min(SIZE_MAX[kind], size); P[j + 7] = 0; P[j + 8] = life; P[j + 9] = kind; P[j + 10] = delay
    // Smoke and dust stay square to the world like voxels (a slight yaw), fire and sparks tumble.
    P[j + 11] = spin ? Math.random() * 6.28 : 0; P[j + 12] = Math.random() * 6.28; P[j + 13] = spin ? Math.random() * 6.28 : 0; P[j + 14] = spin ? rnd(-4, 4) : rnd(-0.6, 0.6)
    col.set(hex || '#ffffff')
    P[j + 15] = col.r; P[j + 16] = col.g; P[j + 17] = col.b
  }

  function boom(at, r = 3, tones = null) {
    const x = at[0], y = at[1], z = at[2], s = clamp(r / 2.2, 0.6, 2), k = Math.min(s, 1.6) * (L.quality === 'low' ? 0.6 : 1)
    // The core: yellow-white cubes right at the centre, the first thing to show.
    const core = Math.round(9 * k)
    for (let i = 0; i < core; i++) {
      const a = Math.random() * 6.283, up = rnd(-0.3, 1), h = Math.sqrt(1 - up * up), v = rnd(0.8, 2.6)
      add(CORE, x + rnd(-0.35, 0.35) * s, y + rnd(-0.2, 0.4), z + rnd(-0.35, 0.35) * s, Math.cos(a) * h * v, up * v + 0.6, Math.sin(a) * h * v, rnd(0.34, 0.55), rnd(0.16, 0.3), 0, '', true)
    }
    // Fire: a moment later, orange cubes burst out on a half sphere, slow down and burn down to dark embers.
    const fire = Math.round(14 * k)
    for (let i = 0; i < fire; i++) {
      const a = Math.random() * 6.283, up = rnd(-0.1, 1), h = Math.sqrt(1 - up * up), v = rnd(2.2, 5.6) * s
      add(FLAME, x + rnd(-0.3, 0.3), y + rnd(-0.1, 0.3), z + rnd(-0.3, 0.3), Math.cos(a) * h * v, up * v + 1.2, Math.sin(a) * h * v, rnd(0.24, 0.48), rnd(0.32, 0.58), rnd(0.02, 0.07), '', true)
    }
    // Sparks: tiny bright cubes on arcs.
    const sparks = Math.round(10 * k)
    for (let i = 0; i < sparks; i++) {
      const a = Math.random() * 6.283, v = rnd(3, 7.5) * Math.min(1.3, s)
      add(SPARK, x, y + 0.2, z, Math.cos(a) * v, rnd(4, 9), Math.sin(a) * v, rnd(0.07, 0.12), rnd(0.5, 0.95), rnd(0, 0.05), '', true)
    }
    // Smoke: light grey cubes from the whole fireball, a little later; they rise slowly, swell and crumble away within
    // about 1.6-2.2 s. A puff starts porous (SMOKE_HOLES of its pixels are gone) and thins out on its way up.
    const smoke = Math.round(28 * k * (L.quality === 'low' ? 1.25 : 1))
    for (let i = 0; i < smoke; i++) {
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * 1.1 * s, v = rnd(0.3, 1.3) * s
      add(SMOKE_K, x + Math.cos(a) * d, y + rnd(-0.1, 0.9) * s, z + Math.sin(a) * d, Math.cos(a) * v, rnd(0.7, 1.7), Math.sin(a) * v, rnd(0.3, 0.5), rnd(1.4, 2), rnd(0.06, 0.3), SMOKE[i % SMOKE.length], false)
    }
    // Dust ring along the ground in the colours of the blocks.
    const list = tones && tones.length ? tones : DUST, dust = Math.round(12 * Math.min(1.2, k))
    for (let i = 0; i < dust; i++) {
      const a = (i + Math.random() * 0.7) / dust * 6.283, v = rnd(3.2, 6) * Math.min(1.4, s)
      add(DUST_K, x + Math.cos(a) * 0.5, y - 0.35, z + Math.sin(a) * 0.5, Math.cos(a) * v, rnd(0.5, 1.4), Math.sin(a) * v, rnd(0.2, 0.36), rnd(0.45, 0.8), rnd(0, 0.06), list[i % list.length], false)
    }
  }

  function remove(i) {
    n--
    if (i === n) return
    P.copyWithin(i * STR, n * STR, n * STR + STR)
  }

  // Motion per kind: drag, lift (up is plus), and where the cube starts to crumble (part of its life).
  const DRAG = [2.6, 3.4, 0.9, 1.9, 2.6], LIFT = [1.5, 2.2, -9.5, 0.6, -4], CRUMBLE = [0.7, 0.8, 0.85, 0.3, 0.55]
  function sync(dt) {
    if (warmOn) return
    const light = clamp(o.light ? o.light() : 1, 0, 1), dim = 0.3 + 0.7 * light
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z
    let shown = 0
    for (let i = 0; i < n;) {
      const j = i * STR
      if (P[j + 10] > 0) { P[j + 10] -= dt; i++; continue }
      const age = (P[j + 7] += dt), life = P[j + 8]
      if (age >= life) { remove(i); continue }
      const kind = P[j + 9], u = age / life, kd = Math.exp(-DRAG[kind] * dt)
      P[j + 3] *= kd; P[j + 5] *= kd; P[j + 4] = P[j + 4] * kd + LIFT[kind] * dt
      P[j] += P[j + 3] * dt; P[j + 1] += P[j + 4] * dt; P[j + 2] += P[j + 5] * dt
      P[j + 12] += P[j + 14] * dt
      if (kind !== SMOKE_K && kind !== DUST_K) { P[j + 11] += P[j + 14] * dt; P[j + 13] += P[j + 14] * dt * 0.7 }
      i++
      // Size: in fast, then fire shrinks to 60 %; smoke starts at 55 % and swells to its full size as it rises.
      const grow = Math.min(1, u / (kind === CORE ? 0.18 : 0.1))
      const size = P[j + 6] * grow * (kind === SMOKE_K ? 0.55 + 0.45 * Math.min(1, u * 1.6) : kind === SPARK ? 1 : 1 - 0.4 * u)
      // Near the camera: crumble, then skip.
      const dx = P[j] - cx, dy = P[j + 1] - cy, dz = P[j + 2] - cz, near = Math.sqrt(dx * dx + dy * dy + dz * dz) - size * 0.87
      if (near < NEAR_SKIP) continue
      let fade = u > CRUMBLE[kind] ? (u - CRUMBLE[kind]) / (1 - CRUMBLE[kind]) : 0
      if (kind === SMOKE_K) fade = SMOKE_HOLES + (1 - SMOKE_HOLES) * fade
      if (near < NEAR_FADE) fade = Math.max(fade, (NEAR_FADE - near) / (NEAR_FADE - NEAR_SKIP))
      if (fade >= 0.98) continue
      if (kind === CORE || kind === FLAME || kind === SPARK) {
        const f = Math.min(ramp.length - 1.001, kind === CORE ? u * 3 : kind === SPARK ? 1.5 + u * 3 : 1.4 + u * 4.6)
        const a = Math.floor(f)
        col.copy(ramp[a]).lerp(ramp[a + 1], f - a)
      } else {
        col.setRGB(P[j + 15] * dim, P[j + 16] * dim, P[j + 17] * dim)
        // Young smoke still glows with the fire under it.
        if (kind === SMOKE_K && age < 0.22) col.lerp(ember, 1 - age / 0.22)
      }
      e3.set(P[j + 11], P[j + 12], P[j + 13])
      q.setFromEuler(e3)
      m4.compose(v3.set(P[j], P[j + 1], P[j + 2]), q, s3.setScalar(Math.max(0.001, size)))
      mesh.setMatrixAt(shown, m4)
      mesh.setColorAt(shown, col)
      F[shown] = fade
      shown++
    }
    mesh.count = shown
    if (shown) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; fadeA.needsUpdate = true }
  }

  function reset() { n = 0; ring = 0; mesh.count = 0 }
  // A cube right in front of the camera: drawn once while the menu stands, so the first blast does not stall a frame.
  function warm(on) {
    warmOn = !!on
    if (!on) { mesh.count = 0; return }
    cam.getWorldDirection(v3)
    m4.compose(v3.multiplyScalar(2).add(cam.position), q.identity(), s3.setScalar(0.01))
    mesh.setMatrixAt(0, m4)
    F[0] = 0
    mesh.count = 1
    mesh.instanceMatrix.needsUpdate = true; fadeA.needsUpdate = true
  }
  return { boom, sync, reset, warm, get count() { return n } }
}
