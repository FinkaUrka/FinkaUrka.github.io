/*
 * genre-blocks-parts.js: the looks of the block world as parts for a game that does NOT run the genre engine
 * (a tower defence on a block map, a mining clicker, a farm of cubes): textured cubes of the engine blocks, the
 * crack that grows on a block, chips of its texture, a small dropped item, a picture for the HUD.
 *
 *   import { blockParts } from '/lib/golem-kit@1/genre-blocks-parts.js'
 *   const P = blockParts(L, { style: 'voxel', seed: 7, blocks: [{ id: 'ember', name: 'Ember', like: 'stone', color: '#ff7a2a', pattern: 'crystal' }] })
 *   P.material                      // one material for every cube: one atlas texture, pixel look, no smoothing
 *   P.cube('grass', 1) -> Mesh      // a cube of the block key with its top, side and bottom tiles; size in metres
 *   P.crack(mesh, 0..1)             // cracks over a cube by progress (8 stages, by the material of the block); 0 hides
 *   P.burst(at, 'stone')            // chips in the colours of the block texture; at: [x, y, z] or a Vector3
 *   P.drop(at, 'stone') -> { mesh, key, take() }  // a small cube that pops up, spins and bobs; take() removes it
 *   P.icon('grass', 48) -> canvas   // the block as a picture (top and two sides) for a HUD slot or a button
 *   P.update(dt)                    // call every frame: moves the drops
 *   P.keys                          // block keys that can be asked for (engine blocks and own ones)
 *   P.color('stone') -> '#hex'      // the main colour of a block (particles, text, minimap)
 *
 * The blocks, their tiles and colours are the ones of the engine (genre-blocks-data.js, genre-blocks-atlas.js);
 * own blocks go by the rules of the theme field `blocks` (genre-blocks-theme.js). Nothing here runs the game:
 * the world, the rules and the HUD are yours. Needs a look3d scene (L from Golem.look3d).
 */
import { normalizeTheme } from './genre-blocks-theme.js'
import { makeAtlas, TILE } from './genre-blocks-atlas.js'
import { crackPixels } from './genre-blocks-fx.js'

export const PARTS = { stages: 8, drop: 0.28, spin: 1.8, bob: 0.06, pop: 3.2, gravity: 14, chips: 10 }
// BoxGeometry faces: +x, -x, +y (top), -y (bottom), +z, -z. The light per face is the one of the engine cubes.
const SHADE = [0.8, 0.8, 1, 0.55, 0.9, 0.68]
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('')

export function blockParts(L, o = {}) {
  const THREE = L.THREE, scene = L.scene
  const { theme: T } = normalizeTheme({ style: o.style, seed: o.seed, blocks: o.blocks, stations: true, world: { physics: true, dark: true } })
  const BL = T.reg.blocks, A = makeAtlas(T.reg.tiles, { style: T.style, seed: T.seed }), R = A.rects
  const byKey = {}
  BL.forEach((b) => { if (b && b.key !== 'air') byKey[b.key] = b })
  const blockOf = (key) => byKey[key] || byKey.stone
  const tileNo = (b, face) => A.index.get(b.tiles[face === 2 ? 0 : face === 3 ? 2 : 1]) || 0

  // ---------- texture and material ----------
  const tex = new THREE.DataTexture(A.data, A.size, A.size, THREE.RGBAFormat)
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter
  if (A.mips) { tex.mipmaps = [{ data: A.data, width: A.size, height: A.size }, ...A.mips]; tex.minFilter = THREE.NearestMipmapLinearFilter } else tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false; tex.needsUpdate = true
  const matOpt = { map: tex, vertexColors: true, alphaTest: 0.4 }
  const material = L.real ? new THREE.MeshStandardMaterial({ ...matOpt, roughness: 0.88, metalness: 0 }) : new THREE.MeshLambertMaterial(matOpt)

  // ---------- cube ----------
  function cube(key, size = 1) {
    const b = blockOf(key), g = new THREE.BoxGeometry(size, size, size), uv = g.attributes.uv, col = new Float32Array(72)
    for (let f = 0; f < 6; f++) {
      const t = tileNo(b, f), s = SHADE[f]
      for (let k = 0; k < 4; k++) {
        uv.setXY(f * 4 + k, k % 2 ? R[t * 4 + 2] : R[t * 4], k < 2 ? R[t * 4 + 3] : R[t * 4 + 1])
        col[(f * 4 + k) * 3] = s; col[(f * 4 + k) * 3 + 1] = s; col[(f * 4 + k) * 3 + 2] = s
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const m = new THREE.Mesh(g, material)
    m.castShadow = true; m.receiveShadow = true
    m.userData.block = b.key; m.userData.size = size
    return m
  }

  // ---------- crack ----------
  const crackMats = {}
  function crackMat(kind, stage) {
    const k = kind + stage
    if (crackMats[k]) return crackMats[k]
    const t = new THREE.DataTexture(crackPixels(kind, stage), TILE, TILE, THREE.RGBAFormat)
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true
    return (crackMats[k] = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  }
  function crack(mesh, p) {
    if (!mesh) return
    let c = mesh.userData.crack
    if (!(p > 0)) { if (c) c.visible = false; return }
    const b = blockOf(mesh.userData.block), s = (mesh.userData.size || 1) * 1.004
    if (!c) { c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crackMat(b.mat || 'rock', 0)); c.castShadow = false; c.receiveShadow = false; mesh.add(c); mesh.userData.crack = c }
    c.material = crackMat(b.mat || 'rock', Math.min(PARTS.stages - 1, Math.floor(Math.min(1, p) * PARTS.stages)))
    c.visible = true
  }

  // ---------- chips ----------
  // A few colours of the side tile of the block: the chips look like its pieces.
  const palettes = {}
  function colorsOf(key) {
    const b = blockOf(key)
    if (palettes[b.key]) return palettes[b.key]
    const px = A.tile(b.tiles[1]), seen = new Set(), out = []
    if (px) for (let i = 0; i < TILE * TILE && out.length < 5; i += 7) { const j = i * 4; if (px[j + 3] < 128) continue; const c = hex(px[j], px[j + 1], px[j + 2]); if (!seen.has(c)) { seen.add(c); out.push(c) } }
    return (palettes[b.key] = out.length ? out : [T.reg.colors[b.tiles[1]] || '#888888'])
  }
  const color = (key) => colorsOf(key)[0]
  const vec = (at) => (Array.isArray(at) ? at : [at.x, at.y, at.z])
  function burst(at, key, n = PARTS.chips) {
    if (L.fx && L.fx.burst) L.fx.burst(vec(at), { colors: colorsOf(key), count: n, speed: 2.4, up: 2.2, life: 0.55, gravity: -12, size: 0.11 })
  }

  // ---------- dropped item ----------
  const drops = []
  function drop(at, key) {
    const p = vec(at), mesh = cube(key, PARTS.drop)
    mesh.castShadow = false
    mesh.position.set(p[0], p[1], p[2])
    scene.add(mesh)
    const d = { mesh, key: blockOf(key).key, y: p[1], vy: PARTS.pop, t: Math.random() * 6, rest: false, take() { const i = drops.indexOf(d); if (i >= 0) drops.splice(i, 1); scene.remove(mesh); mesh.geometry.dispose() } }
    drops.push(d)
    return d
  }
  function update(dt) {
    for (const d of drops) {
      d.t += dt
      if (!d.rest) { d.vy -= PARTS.gravity * dt; d.mesh.position.y += d.vy * dt; if (d.vy < 0 && d.mesh.position.y <= d.y) { d.mesh.position.y = d.y; d.rest = true } } else d.mesh.position.y = d.y + PARTS.bob * (1 + Math.sin(d.t * 3))
      d.mesh.rotation.y = d.t * PARTS.spin
    }
  }

  // ---------- HUD picture ----------
  // The top and two sides of the block, drawn from its tiles pixel by pixel.
  function icon(key, size = 48) {
    const b = blockOf(key), c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d'), top = A.tile(b.tiles[0]), side = A.tile(b.tiles[1]), u = size / 32
    if (!top || !side) return c
    const dot = (px, i, x, y, w, h, k) => { const j = i * 4; if (px[j + 3] < 128) return; g.fillStyle = hex(px[j] * k, px[j + 1] * k, px[j + 2] * k); g.fillRect(x, y, w + 0.6, h + 0.6) }
    for (let v = 0; v < TILE; v++) for (let s = 0; s < TILE; s++) {
      // Top: a diamond; left and right sides: sheared quads under it.
      dot(top, v * TILE + s, (15 + s - v) * u, (s + v) * 0.5 * u, 2 * u, u, 1)
      dot(side, v * TILE + s, s * u, (8 + s * 0.5 + v) * u, u, 1.5 * u, 0.72)
      dot(side, v * TILE + s, (16 + s) * u, (15.5 - s * 0.5 + v) * u, u, 1.5 * u, 0.88)
    }
    return c
  }

  return { material, cube, crack, burst, drop, icon, update, color, keys: Object.keys(byKey), atlas: A, theme: T, drops }
}
