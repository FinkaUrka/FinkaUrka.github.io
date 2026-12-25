/*
 * look3d-shadow.js: дешёвые тени окружения (деревья, скалы, дома из L.scenery).
 *
 * При первой загрузке каждый вид окружения один раз рисуется силуэтом в ячейку атласа:
 * - заместитель (качество high): силуэт со стороны солнца. Все предметы окружения дают в
 *   карту теней ОДИН InstancedMesh из плоских карточек, развёрнутых к солнцу (alphaTest),
 *   вместо своих сотен граней; в кадре карточка не видна. Тень ложится по рельефу и камням.
 * - наклейка (mid и low): силуэт, спроецированный солнцем на землю, затемняет землю под
 *   предметом (умножение цвета); карта теней для окружения не нужна совсем (на low её и нет).
 * Матрицы берутся у групп окружения (общие instanceMatrix не трогаем, копируем при изменении).
 * look3d({ fakeShadows: false }) возвращает настоящие тени.
 */
import * as THREE from 'three'

const ATLAS = 1024, CELL = 128, PER = ATLAS / CELL

const PROXY_HIDE = 'void main() { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }'
const PROXY_VERT = `
attribute vec4 aCell; attribute vec4 aBox; attribute vec3 aAnc;
#include <common>
#include <uv_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
  #include <uv_vertex>
  #ifdef USE_MAP
  vMapUv = aCell.xy + uv * aCell.zw;
  #endif
  float s = length(instanceMatrix[0].xyz);
  vec4 mvPosition = modelViewMatrix * (instanceMatrix * vec4(aAnc, 1.0));
  mvPosition.xy += (aBox.xy + position.xy * 2.0 * aBox.zw) * s;
  gl_Position = projectionMatrix * mvPosition;
  vHighPrecisionZW = gl_Position.zw;
}`
const DECAL_VERT = `
attribute vec4 aCell; attribute vec4 aBox; attribute vec2 aSlope;
uniform vec2 uFog;
varying vec2 vUv; varying float vFade;
void main() {
  vec3 o = instanceMatrix[3].xyz;
  float s = length(instanceMatrix[0].xyz);
  vec2 d = (aBox.xy + vec2(position.x, position.z) * 2.0 * aBox.zw) * s;
  vec4 mv = modelViewMatrix * vec4(o.x + d.x, o.y + 0.05 + dot(d, aSlope), o.z + d.y, 1.0);
  vUv = aCell.xy + uv * aCell.zw;
  vFade = 1.0 - smoothstep(uFog.x, uFog.y, -mv.z);
  gl_Position = projectionMatrix * mv;
}`
const DECAL_FRAG = `
uniform sampler2D map; uniform vec3 uTint; uniform float uAlpha;
varying vec2 vUv; varying float vFade;
void main() {
  float t = ${(1.4 / ATLAS).toFixed(6)};
  float a = texture2D(map, vUv).a * 0.4 + (texture2D(map, vUv + vec2(t, 0.0)).a + texture2D(map, vUv - vec2(t, 0.0)).a + texture2D(map, vUv + vec2(0.0, t)).a + texture2D(map, vUv - vec2(0.0, t)).a) * 0.15;
  a *= uAlpha * vFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(1.0), uTint, a), 1.0);
}`

export function makeShadows(L, lightDir, opts = {}) {
  const { renderer, scene, look } = L
  const off = opts.fakeShadows === false
  const groups = []
  let mode = 'real', proxy = null, decal = null, atlas = null, cells = 0, dirtyAll = true

  // ---------- запекание силуэтов ----------
  const bakeScene = new THREE.Scene()
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })
  // Листва из карточек (look3d-leaf.js): силуэт с дырами по альфе атласа, а не квадраты карточек.
  const leafBake = new Map()
  const bakeMat = (geo) => {
    const map = geo.userData && geo.userData.leafMap
    if (!map || !geo.attributes.uv) return white
    if (!leafBake.has(map)) leafBake.set(map, new THREE.ShaderMaterial({
      uniforms: { map: { value: map } }, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv;\nvoid main() { if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(1.0); }',
    }))
    return leafBake.get(map)
  }
  const bakeMesh = new THREE.Mesh(new THREE.BufferGeometry(), white)
  bakeMesh.matrixAutoUpdate = false
  bakeMesh.frustumCulled = false
  bakeScene.add(bakeMesh)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
  const v = new THREE.Vector3(), cxA = new THREE.Vector3(), cyA = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), center = new THREE.Vector3()
  const oldClear = new THREE.Color()

  function bake(geo, kind) {
    if (!atlas) {
      atlas = new THREE.WebGLRenderTarget(ATLAS, ATLAS, { depthBuffer: false })
      atlas.texture.generateMipmaps = false
      atlas.texture.minFilter = atlas.texture.magFilter = THREE.LinearFilter
      atlas.texture.userData.cells = 0
      const prev = renderer.getRenderTarget(), a = renderer.getClearAlpha()
      renderer.getClearColor(oldClear)
      renderer.setRenderTarget(atlas); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false)
      renderer.setClearColor(oldClear, a); renderer.setRenderTarget(prev)
    }
    if (cells >= PER * PER) return null
    const id = cells++, x0 = (id % PER) * CELL, y0 = Math.floor(id / PER) * CELL
    if (!geo.boundingSphere) geo.computeBoundingSphere()
    center.copy(geo.boundingSphere.center)
    const pos = geo.attributes.position
    let box
    if (kind === 'proxy') {
      // Базис камеры теней: z к солнцу, x = up × z, y = z × x (как lookAt у DirectionalLight).
      cxA.crossVectors(up, lightDir).normalize(); cyA.crossVectors(lightDir, cxA)
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).sub(center)
        const x = v.dot(cxA), y = v.dot(cyA)
        if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y
      }
      const pw = (b - a) * 0.04 + 0.02, ph = (d - c) * 0.04 + 0.02
      a -= pw; b += pw; c -= ph; d += ph
      cam.position.copy(center).addScaledVector(lightDir, 100); cam.up.set(0, 1, 0); cam.lookAt(center)
      cam.left = a; cam.right = b; cam.bottom = c; cam.top = d
      bakeMesh.matrix.identity()
      box = [(a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2]
    } else {
      // Наклейка: силуэт, сплющенный вдоль луча солнца на плоскость y = 0, вид сверху.
      const kx = -lightDir.x / lightDir.y, kz = -lightDir.z / lightDir.y
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i)
        const x = v.x + kx * Math.max(0, v.y), z = v.z + kz * Math.max(0, v.y)
        if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z
      }
      const pw = (b - a) * 0.06 + 0.05, pz = (d - c) * 0.06 + 0.05
      a -= pw; b += pw; c -= pz; d += pz
      const mx = (a + b) / 2, mz = (c + d) / 2
      cam.position.set(mx, 100, mz); cam.up.set(0, 0, -1); cam.lookAt(mx, 0, mz)
      cam.left = -(b - a) / 2; cam.right = (b - a) / 2; cam.top = (d - c) / 2; cam.bottom = -(d - c) / 2
      bakeMesh.matrix.set(1, kx, 0, 0, 0, 0, 0, 0, 0, kz, 1, 0, 0, 0, 0, 1)
      box = [mx, mz, (b - a) / 2, (d - c) / 2]
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    bakeMesh.geometry = geo
    bakeMesh.material = bakeMat(geo)
    bakeMesh.matrixWorld.copy(bakeMesh.matrix)
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.enabled
    renderer.autoClear = false; renderer.shadowMap.enabled = false
    atlas.viewport.set(x0, y0, CELL, CELL)
    renderer.setRenderTarget(atlas)
    renderer.render(bakeScene, cam)
    atlas.viewport.set(0, 0, ATLAS, ATLAS)
    renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.shadowMap.enabled = sh
    return { cell: [(x0 + 1) / ATLAS, (y0 + 1) / ATLAS, (CELL - 2) / ATLAS, (CELL - 2) / ATLAS], box, anc: [center.x, center.y, center.z] }
  }

  // ---------- общие меши заместителей и наклеек ----------
  const quad = new THREE.PlaneGeometry(1, 1)
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  function rebuild(kind) {
    const total = groups.reduce((s, g) => s + (g[kind] ? g.n : 0), 0)
    const old = kind === 'proxy' ? proxy : decal
    if (old) { scene.remove(old); old.geometry.dispose() }
    if (!total) { if (kind === 'proxy') proxy = null; else decal = null; return }
    const g = (kind === 'proxy' ? quad : flat).clone()
    const cell = new Float32Array(total * 4), box = new Float32Array(total * 4), extra = new Float32Array(total * (kind === 'proxy' ? 3 : 2))
    let o = 0
    for (const gr of groups) {
      const b = gr[kind]
      if (!b) continue
      gr.off[kind] = o
      for (let i = 0; i < gr.n; i++, o++) { cell.set(b.cell, o * 4); box.set(b.box, o * 4); if (kind === 'proxy') extra.set(b.anc, o * 3) }
    }
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4))
    g.setAttribute('aBox', new THREE.InstancedBufferAttribute(box, 4))
    g.setAttribute(kind === 'proxy' ? 'aAnc' : 'aSlope', new THREE.InstancedBufferAttribute(extra, kind === 'proxy' ? 3 : 2))
    let m
    if (kind === 'proxy') {
      // В кадре невидим (вершины за экраном), в карте теней карточка к солнцу с alphaTest.
      const hide = new THREE.ShaderMaterial({ vertexShader: PROXY_HIDE, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
      hide.map = atlas.texture; hide.alphaTest = 0.5
      m = new THREE.InstancedMesh(g, hide, total)
      const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
      dm.onBeforeCompile = (sh) => { sh.vertexShader = PROXY_VERT }
      dm.customProgramCacheKey = () => 'golem-proxy-depth'
      m.customDepthMaterial = dm
      m.castShadow = true
      proxy = m
    } else {
      // Умножение на цвет тени: земля темнеет, оттенок свой (как настоящая тень от солнца).
      const tint = look.night ? new THREE.Vector3(0.5, 0.5, 0.62) : new THREE.Vector3(0.6, 0.64, 0.76)
      m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
        uniforms: { map: { value: atlas.texture }, uTint: { value: tint }, uAlpha: { value: 1 }, uFog: { value: new THREE.Vector2(look.fog[0], look.fog[1]) } },
        vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      }), total)
      m.renderOrder = 1
      decal = m
    }
    m.frustumCulled = false
    m.userData.hull = true
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(m)
    dirtyAll = true
  }

  // Копия матриц групп в общий меш; невидимые (thin) получают нулевую матрицу.
  const zero = new Float32Array(16)
  function sync(kind) {
    const m = kind === 'proxy' ? proxy : decal
    if (!m) return
    const arr = m.instanceMatrix.array, slope = kind === 'decal' ? m.geometry.attributes.aSlope : null
    let changed = false
    for (const gr of groups) {
      if (!gr[kind]) continue
      const im = gr.im, ver = im.instanceMatrix.version + ':' + im.count
      if (!dirtyAll && gr.ver[kind] === ver) continue
      gr.ver[kind] = ver; changed = true
      const o = gr.off[kind], src = im.instanceMatrix.array
      for (let i = 0; i < gr.n; i++) {
        if (i < im.count) arr.set(src.subarray(i * 16, i * 16 + 16), (o + i) * 16)
        else arr.set(zero, (o + i) * 16)
        if (slope) {
          const x = src[i * 16 + 12], z = src[i * 16 + 14], h = L.heightAt ? L.heightAt : null
          slope.array[(o + i) * 2] = h ? (h(x + 1, z) - h(x - 1, z)) / 2 : 0
          slope.array[(o + i) * 2 + 1] = h ? (h(x, z + 1) - h(x, z - 1)) / 2 : 0
        }
      }
    }
    if (changed) { m.instanceMatrix.needsUpdate = true; if (slope) slope.needsUpdate = true }
  }

  function apply() {
    for (const gr of groups) gr.im.castShadow = mode === 'real' || !gr[mode === 'proxy' ? 'proxy' : 'decal']
    if (proxy) proxy.visible = mode === 'proxy'
    if (decal) decal.visible = mode === 'decal'
    dirtyAll = true
  }

  return {
    // add(groups): группы окружения, которые отбрасывают тень (im.castShadow при вызове).
    // true: хоть одна группа легла в атлас (L.gltf по нему решает, нужна ли модели своя тень).
    add(list) {
      if (off) return false
      let added = false
      for (const gr of list) {
        if (!gr.im.castShadow || gr.im.isInstancedMesh !== true) continue
        const geo = gr.im.geometry
        const rec = { im: gr.im, n: gr.im.instanceMatrix.count, off: {}, ver: {}, geo }
        try { rec.proxy = bake(geo, 'proxy'); rec.decal = bake(geo, 'decal') } catch (e) { rec.proxy = rec.decal = null }
        if (!rec.proxy && !rec.decal) continue
        groups.push(rec); added = true
      }
      if (added) { rebuild('proxy'); rebuild('decal'); apply() }
      return added
    },
    // mode(quality): high заместители, mid и low наклейки.
    quality(q) { if (off) return; mode = q === 'high' ? 'proxy' : 'decal'; apply() },
    update() { if (!groups.length) return; sync(mode === 'proxy' ? 'proxy' : 'decal'); dirtyAll = false },
    get mode() { return off ? 'real' : mode },
  }
}
