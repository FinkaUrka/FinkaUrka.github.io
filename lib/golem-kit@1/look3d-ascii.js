/*
 * look3d-ascii.js: 3D в стиле ASCII, прототип 24.11.2026 (стиль ещё не включён). Проход с тем же видом, что ps1Pass
 * (look3d-retro.js): render(scene, camera), patch, addColors, setPalette, dispose, low. Приём и шейдеры в look-ascii.js:
 *   - сцена рисуется в малую цель: 2x2 точки на клетку (телефон 60x80 клеток: 120x160 точек, дешевле обычного кадра);
 *   - проход клеток (cols x rows точек): яркость в символ рампы, перепад в символ линии, цвет клетки, слой символов;
 *   - проход символов во весь экран: атлас символов шрифта устройства, ореол из цели света клеток.
 * Небо look3d не пишет глубину: sky 'dim' делает его реже, 'blank' пустым (тёмный фон, светятся предметы).
 *
 *   import { asciiPass } from '/lib/golem-kit@1/look3d-ascii.js'
 *   const pass = asciiPass(renderer, { ramp: 'soft', cell: 12, sky: 'dim' }); pass.render(scene, camera)
 *   pass.layer: символы поверх (HUD, спрайты символами, фигуры облаком точек), сетка pass.low { cols, rows, cw, ch }.
 */
import * as THREE from 'three'
import './look-ascii.js'

const QUAD = new THREE.BufferGeometry()
QUAD.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))

function uniformsOf(names) {
  const u = {}
  for (const k of names) u[k] = { value: null }
  return u
}
function setValues(mat, vals) {
  for (const k in vals) {
    const u = mat.uniforms[k]
    if (!u) continue
    const v = vals[k]
    if (typeof v === 'number') u.value = v
    else if (v.length === 2) u.value = (u.value && u.value.isVector2 ? u.value : new THREE.Vector2()).set(v[0], v[1])
    else if (v.length === 3) u.value = (u.value && u.value.isVector3 ? u.value : new THREE.Vector3()).set(v[0], v[1], v[2])
    else if (v.length === 4) u.value = (u.value && u.value.isVector4 ? u.value : new THREE.Vector4()).set(v[0], v[1], v[2], v[3])
  }
}

export function asciiPass(renderer, opts = {}) {
  const A = globalThis.Golem && globalThis.Golem.ascii
  if (!A) throw new Error('look3d-ascii: no Golem.ascii (look-ascii.js)')
  // depth: порог края по глубине (силуэты предметов), только в 3D. Рампа букв: у объёмных тел больше ступеней
  // (замер 24.11: герой набора с 'soft' плоское пятно, с 'letters' читаются голова, глаза, живот).
  const o = Object.assign({}, A.DEFAULTS, { depth: 0.3, ramp: 'letters' }, opts)
  // Свой рендер сцены мимо возможной обёртки renderer.render (у three r170 render живёт на объекте, не в прототипе):
  // берём его при создании прохода, до обёрток.
  const rawRender = renderer.__golemRawRender || (renderer.__golemRawRender = renderer.render)
  const draw = (s, c) => rawRender.call(renderer, s, c)
  const size = new THREE.Vector2()
  const NAMES = ['tScene', 'tLayer', 'tDepth', 'uCells', 'uCellPx', 'uCanvas', 'uOff', 'uRampN', 'uEdge', 'uEdgeK', 'uBlack', 'uGamma', 'uColor', 'uTint', 'uLayer', 'uSky', 'uDepthK', 'uClip']
  const cellMat = (glow) => new THREE.ShaderMaterial({ uniforms: uniformsOf(NAMES), defines: glow ? { GLOW_OUT: '' } : {}, vertexShader: A.VERT_THREE, fragmentShader: A.FRAG_CELLS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false })
  const m1 = cellMat(false), m1g = cellMat(true)
  const m2 = new THREE.ShaderMaterial({
    uniforms: uniformsOf(['tCells', 'tGlow', 'tAtlas', 'uCells', 'uCellPx', 'uAtlasGrid', 'uAtlasPx', 'uOff', 'uBg', 'uGlow']),
    vertexShader: A.VERT_THREE, fragmentShader: A.FRAG_GLYPHS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  })
  const quad = new THREE.Mesh(QUAD, m1)
  quad.frustumCulled = false
  const scene2 = new THREE.Scene()
  scene2.add(quad)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  // Цель сцены: тон и sRGB ставят сами материалы (цель помечена как цель WebXR, как у look3d-pixel), глубина для неба.
  // Нет float-цели: 8 бит без sRGB у цели (иначе кодирование дважды), яркость поднимает гамма прохода.
  const ext = renderer.extensions
  const canFloat = !!(ext && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')))
  const rt = new THREE.WebGLRenderTarget(1, 1, canFloat
    ? { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, colorSpace: THREE.SRGBColorSpace }
    : { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true })
  rt.isXRRenderTarget = true
  rt.depthTexture = new THREE.DepthTexture(1, 1)
  const cellRt = (filter) => new THREE.WebGLRenderTarget(1, 1, { minFilter: filter, magFilter: filter, generateMipmaps: false, depthBuffer: false })
  const cells = cellRt(THREE.NearestFilter), glow = cellRt(THREE.LinearFilter)
  let at = null, atKey = '', layerTex = null
  const pass = {
    target: rt,
    low: { cols: 1, rows: 1, cw: 1, ch: 1 },
    layer: null,
    opts: o,
    stats: { ms: 0 },
    patch() {},
    addColors() {},
    setPalette() {},
    // На ходу: pass.set({ cell, ramp, edges, glow, color, tint, sky }); смена клетки или рампы пересобирает атлас.
    set(v) { Object.assign(o, v); if ('ramp' in v || 'font' in v || 'weight' in v) atKey = ''; return pass },
    render(scene, camera) {
      const t0 = performance.now()
      renderer.getDrawingBufferSize(size)
      const g = A.grid(size.x / renderer.getPixelRatio(), size.y / renderer.getPixelRatio(), renderer.getPixelRatio(), o)
      const key = g.cw + 'x' + g.ch + '|' + o.ramp + '|' + o.weight
      if (key !== atKey) {
        at = A.atlas({ ramp: o.ramp, cw: g.cw, ch: g.ch, font: o.font, weight: o.weight, extra: o.extra })
        if (m2.uniforms.tAtlas.value) m2.uniforms.tAtlas.value.dispose()
        const t = new THREE.CanvasTexture(at.canvas)
        t.minFilter = t.magFilter = THREE.NearestFilter
        t.generateMipmaps = false
        m2.uniforms.tAtlas.value = t
        atKey = key
        pass.layer = null
      }
      if (!pass.layer || pass.layer.cols !== g.cols || pass.layer.rows !== g.rows) {
        pass.layer = A.layer(g.cols, g.rows, at)
        if (layerTex) layerTex.dispose()
        layerTex = new THREE.DataTexture(pass.layer.data, g.cols, g.rows, THREE.RGBAFormat, THREE.UnsignedByteType)
        layerTex.minFilter = layerTex.magFilter = THREE.NearestFilter
        pass.layer.dirty = true
      }
      if (pass.layer.dirty) { layerTex.needsUpdate = true; pass.layer.dirty = false }
      pass.low = g
      const sub = Math.max(1, Math.round(o.sub || 2))
      if (rt.width !== g.cols * sub || rt.height !== g.rows * sub) rt.setSize(g.cols * sub, g.rows * sub)
      if (cells.width !== g.cols || cells.height !== g.rows) { cells.setSize(g.cols, g.rows); glow.setSize(g.cols, g.rows) }
      const u = A.uniforms(o, g, at)
      if (!canFloat) u.uGamma *= 0.45
      u.uClip = camera.isPerspectiveCamera ? [camera.near, camera.far] : [1, 1.0001]
      if (!camera.isPerspectiveCamera) u.uDepthK = 0
      const prev = renderer.getRenderTarget()
      renderer.setRenderTarget(rt)
      draw(scene, camera)
      for (const [m, target] of u.uGlow > 0 ? [[m1, cells], [m1g, glow]] : [[m1, cells]]) {
        setValues(m, u)
        m.uniforms.tScene.value = rt.texture; m.uniforms.tDepth.value = rt.depthTexture; m.uniforms.tLayer.value = layerTex
        m.uniforms.uLayer.value = 1
        quad.material = m
        renderer.setRenderTarget(target)
        draw(scene2, cam)
      }
      setValues(m2, u)
      m2.uniforms.tCells.value = cells.texture; m2.uniforms.tGlow.value = glow.texture
      quad.material = m2
      renderer.setRenderTarget(prev)
      draw(scene2, cam)
      pass.stats.ms = performance.now() - t0
    },
    dispose() {
      rt.dispose(); cells.dispose(); glow.dispose(); m1.dispose(); m1g.dispose(); m2.dispose()
      if (layerTex) layerTex.dispose()
      if (m2.uniforms.tAtlas.value) m2.uniforms.tAtlas.value.dispose()
    },
  }
  return pass
}

export default asciiPass
