/*
 * genre-blocks-view.js: вид движка «мир из блоков» (genre-blocks.js) на look3d.
 *
 *   const view = makeView(L, T, sim, atlas); view.sync(dt, time) каждый кадр; view.reset() после sim.reset
 *
 * Мир: сетка кусков 16x16 столбцов (genre-blocks-mesh.js), у куска одна сетка непрозрачного с вырезом (листва,
 * стекло, растения), одна подземной части (пещеры и шахты ниже земли куска: видна только рядом с героем) и одна
 * жидкости. Куски строятся от героя наружу по нескольку за кадр, после правки блока
 * перестраивается кусок правки (соседи следом, по одному за кадр); дальше тумана куски скрыты. Текстура: атлас,
 * нарисованный кодом (genre-blocks-atlas.js), без сглаживания, со своими уровнями уменьшения. Свет: тень углов и
 * свет под крышей запечены в цвет вершин, светильники светят ночью (добавка к свечению по атрибуту lamp).
 * За краем мира: гладь жидкости с дном или ровная земля до тумана. Сутки: небо, туман, солнце и звёзды идут за
 * sim.daylight(). Камера: из глаз героя (рука с блоком или предметом: genre-blocks-hand.js) или из-за плеча (герой
 * виден, камера не уходит в блоки). Трещины, осколки и выпавшие предметы: genre-blocks-fx.js. Жители: модели
 * бестиария (genre-bestiary.js, look3d-bestiary.js) или фигуры набора.
 * Под водой (камера в клетке жидкости, любая тема): туман цвета жидкости от 1 до 14 блоков, небо того же цвета;
 * view.under и view.underColor читает экран (плёнка поверх кадра). В лаве всё оранжевое.
 */
import { meshChunk, COVER_DARK } from './genre-blocks-mesh.js'
import { icon, ICON_OF, rgb, TILE } from './genre-blocks-atlas.js'
import { CHUNK, EYE } from './genre-blocks-data.js'
import { figure } from './genre-topdown-hooks.js'
import { beastFor, beastMode, beastModels, plainLook } from './genre-bestiary.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { makeSmoke } from './look3d-smoke.js'
import { makeFx } from './genre-blocks-fx.js'
import { makeHand } from './genre-blocks-hand.js'

// Дальность тумана в блоках по качеству сцены.
const FAR = { high: 84, mid: 64, low: 46 }
// Ночь: цвета линейные (raw), на экране светлее. Прежние (#182348 и #121a3a) давали голубое небо, почти как днём.
const NIGHT = { top: '#020410', mid: '#070b1e', bottom: '#05081a', fog: '#04060f', sun: '#8fa4ff' }
// Под водой: туман от и до (в блоках); верх жидкости в клетке (как у сетки куска).
const UNDER = { near: 1, far: 14, top: 0.86 }

export function makeView(L, T, sim, A) {
  const THREE = L.THREE, scene = L.scene, cam = L.camera, P = L.palette, BL = T.reg.blocks, IT = T.reg.items
  cam.rotation.order = 'YXZ'
  if (!cam.parent) scene.add(cam)
  const behind = T.camera === 'behind'

  // ---------- текстуры и материалы ----------
  const dataTex = (px, w, h, mips) => {
    const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat)
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter
    if (mips) { t.mipmaps = [{ data: px, width: w, height: h }, ...mips]; t.minFilter = THREE.NearestMipmapLinearFilter } else t.minFilter = THREE.NearestFilter
    t.generateMipmaps = false; t.needsUpdate = true
    return t
  }
  const atlasTex = dataTex(A.data, A.size, A.size, A.mips)
  const tileOf = new Uint16Array(256 * 3)
  BL.forEach((b, id) => { if (b) for (let k = 0; k < 3; k++) tileOf[id * 3 + k] = A.index.get(b.tiles[k]) || 0 })
  const glow = { value: 0.15 }
  // Свет от руки (тема с world.dark или stations): место героя, радиус и сила. Факел или светильник в руке светят
  // вокруг героя; в тёмном мире без них остаётся слабый свет у ног, чтобы экран не был чёрным. Сила 0: вид прежний.
  const handU = { pos: { value: new THREE.Vector3() }, r: { value: 1 }, k: { value: 0 } }, handOn = !!(T.world.dark || T.stations)
  // Свечение по атрибуту lamp: светильник и свет от него видны ночью. Свет от руки (тёплый, как от огня) добавляется к цвету плитки,
  // взятому до затемнения вершиной (тень крыши его не гасит); грани, повёрнутые к герою, светлее.
  const lampPatch = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGlow = glow; sh.uniforms.uHand = handU.pos; sh.uniforms.uHandR = handU.r; sh.uniforms.uHandK = handU.k
      sh.vertexShader = 'attribute float lamp;\nvarying float vLamp;\nvarying vec3 vGbPos;\nvarying vec3 vGbNor;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;\nvGbPos = position;\nvGbNor = normal;')
      sh.fragmentShader = 'varying float vLamp;\nvarying vec3 vGbPos;\nvarying vec3 vGbNor;\nuniform float uGlow;\nuniform vec3 uHand;\nuniform float uHandR;\nuniform float uHandK;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', 'vec3 gbTile = diffuseColor.rgb;\n#include <color_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.5) * vLamp * uGlow;\nif (uHandK > 0.0) { vec3 gbTo = uHand - vGbPos; float gbD = length(gbTo); float gbH = clamp(1.0 - gbD / uHandR, 0.0, 1.0); totalEmissiveRadiance += gbTile * vec3(1.0, 0.6, 0.28) * uHandK * gbH * (0.35 + 0.65 * gbH) * (0.5 + 0.5 * max(dot(gbTo / max(gbD, 0.001), normalize(vGbNor)), 0.0)); }')
    }
    return m
  }
  // Реализм (look3d-real.js): блоки PBR — шероховатые, вода блестит и отражает небо; иначе прежний Lambert.
  const blockMat = (o, rough) => (L.real ? new THREE.MeshStandardMaterial({ ...o, roughness: rough, metalness: 0 }) : new THREE.MeshLambertMaterial(o))
  const solidMat = lampPatch(blockMat({ map: atlasTex, vertexColors: true, alphaTest: 0.4 }, 0.88))
  const liquidMat = lampPatch(blockMat({ map: atlasTex, vertexColors: true, transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide }, 0.12))
  // Плитка отдельной текстурой с повтором (земля и вода за краем мира).
  const tileTex = (name, rep) => { const px = A.tile(name), flip = new Uint8Array(px.length); for (let y = 0; y < TILE; y++) flip.set(px.subarray((TILE - 1 - y) * TILE * 4, (TILE - y) * TILE * 4), y * TILE * 4); const t = dataTex(flip, TILE, TILE); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t }

  // ---------- куски ----------
  const chunks = new Map(), queue = []
  let world = null, farNow = FAR[L.quality] || FAR.mid
  function geoOf(m, part) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(part.nor, 3, true))
    g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2))
    g.setAttribute('color', new THREE.BufferAttribute(part.col, 3, true))
    g.setAttribute('lamp', new THREE.BufferAttribute(part.lamp, 1, true))
    g.setIndex(new THREE.BufferAttribute(part.idx, 1))
    const cx = (m.x0 + m.x1) / 2, cy = (m.y0 + m.y1) / 2, cz = (m.z0 + m.z1) / 2
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(m.x1 - m.x0, m.y1 - m.y0, m.z1 - m.z0) / 2)
    return g
  }
  function build(ci) {
    const cx = ci % world.cw, cz = (ci / world.cw) | 0
    // Подземная часть куска: всё ниже самой низкой земли куска на три блока (под сводом пещеры мир весь «под землёй»: не делим).
    let low = world.H
    if (sim.gen.roof) low = 3
    else for (let z = cz * CHUNK; z < Math.min(world.D, cz * CHUNK + CHUNK); z++) for (let x = cx * CHUNK; x < Math.min(world.W, cx * CHUNK + CHUNK); x++) { const t = world.top[z * world.W + x]; if (t < low) low = t }
    const m = meshChunk(world, cx, cz, A.rects, tileOf, low - 3)
    let c = chunks.get(ci)
    if (!c) chunks.set(ci, c = { solid: null, deep: null, liquid: null, x: cx * CHUNK + CHUNK / 2, z: cz * CHUNK + CHUNK / 2 })
    for (const k of ['solid', 'deep', 'liquid']) {
      const part = m[k]
      if (c[k]) { c[k].geometry.dispose(); if (!part) { scene.remove(c[k]); c[k] = null } }
      if (!part) continue
      const g = geoOf(m, part)
      if (c[k]) c[k].geometry = g
      else {
        const mesh = new THREE.Mesh(g, k === 'liquid' ? liquidMat : solidMat)
        // Куски тень на карту теней не бросают (рельеф читается тенью углов и светом под крышей, вид один на всех
        // ступенях качества), а тени жителей и героя принимают.
        mesh.receiveShadow = L.quality !== 'low'; mesh.castShadow = false
        mesh.matrixAutoUpdate = false; mesh.renderOrder = k === 'liquid' ? 2 : 0
        scene.add(mesh); c[k] = mesh
      }
    }
  }
  const distTo = (ci, x, z) => Math.hypot((ci % world.cw) * CHUNK + CHUNK / 2 - x, ((ci / world.cw) | 0) * CHUNK + CHUNK / 2 - z)
  // Очередь стройки и перестройки: ближние к герою первыми.
  function pump(budget) {
    const H = sim.S.hero
    for (const ci of world.takeDirty()) if (!queue.includes(ci)) queue.push(ci)
    if (!queue.length) return
    queue.sort((a, b) => distTo(a, H.x, H.z) - distTo(b, H.x, H.z))
    const t0 = performance.now()
    let n = 0
    while (queue.length && (n < 1 || performance.now() - t0 < budget)) { build(queue.shift()); n++ }
  }

  // ---------- край мира ----------
  const rim = []
  function buildRim() {
    for (const m of rim) { scene.remove(m); m.geometry.dispose(); m.material.dispose() }
    rim.length = 0
    const g = sim.gen
    if (g.roof) return
    const R = 220, W = world.W, D = world.D, liq = BL[g.rim.id] && BL[g.rim.id].liquid
    const strips = [[-R, -R, W + R, 0], [-R, D, W + R, D + R], [-R, 0, 0, D], [W, 0, W + R, D]]
    const add = (y, name, mat) => {
      for (const [x0, z0, x1, z1] of strips) {
        const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2)
        const uv = geo.attributes.uv
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (z1 - z0))
        const m = new THREE.Mesh(geo, mat(tileTex(name, 1)))
        m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = false
        scene.add(m); rim.push(m)
      }
    }
    if (liq) {
      add(g.rim.y - 3.5, BL[g.rim.id].key === 'lava' ? 'bedrock' : 'sand', (t) => new THREE.MeshLambertMaterial({ map: t, color: '#b8b8b8' }))
      add(g.rim.y + 0.86, BL[g.rim.id].tiles[0], (t) => new THREE.MeshLambertMaterial({ map: t, transparent: true, opacity: 0.74, depthWrite: false }))
    } else add(g.rim.y + 1, BL[g.rim.id].tiles[0], (t) => new THREE.MeshLambertMaterial({ map: t }))
  }

  // ---------- прицел на блоке ----------
  const pick = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: L.look.night ? '#ffffff' : '#101018', transparent: true, opacity: 0.7 }))
  pick.visible = false; scene.add(pick)

  // ---------- значок предмета (рука, выпавшие предметы, экран) ----------
  function iconPixels(k) {
    const id = sim.idOf[k]
    if (id !== undefined) return A.tile(BL[id].tiles[1])
    const it = IT[k]
    return icon(ICON_OF[it && it.like ? it.like : k] || (it ? it.kind : 'gem'), T.reg.colors[k] || (it && (it.kind === 'pick' || it.kind === 'axe') ? ['', '#b8884a', '#9aa0aa', '#e6edf5'][it.tier] : it && it.kind === 'sword' ? ['', '#c9a060', '#a8aeb8', '#eef4fa'][it.tier] : '#cccccc'))
  }

  // ---------- герой (камера из-за плеча) ----------
  let hero = null, heroBase = 1
  if (behind) {
    hero = figure(L, { ...T.hero.look }, T.hero.model, 'blocks')
    const b = new THREE.Box3().setFromObject(hero)
    heroBase = 1.75 / Math.max(0.4, b.max.y - Math.max(0, b.min.y))
    hero.scale.setScalar(heroBase); hero.userData.mode = ''
  }

  // ---------- жители ----------
  const BEAST = bestiaryOf(L), beastOn = beastMode(), pools = {}, actors = new Map(), dying = [], heights = {}
  const ready = BEAST.preload(beastModels([...Object.values(T.mobs), ...T.animals], beastOn))
  function actor(m) {
    const pool = pools[m.kind] || (pools[m.kind] = [])
    let o = pool.pop()
    if (o) { o.visible = true; o.rotation.set(0, 0, 0); o.play('idle') } else {
      const d = sim.mobs.defOf(m), pk = beastFor(d, beastOn), plain = () => figure(L, { ...(d.plain || {}), ...plainLook(d.look) }, d.model, 'blocks')
      if (pk) { o = BEAST.actor(pk.model, { height: 1.75, fit: true, color: pk.color, color2: pk.color2, size: pk.size, fallback: plain }); heights[m.kind] = 1.75 } else o = plain()
      if (!heights[m.kind]) { const b = new THREE.Box3().setFromObject(o); heights[m.kind] = Math.max(0.4, b.max.y - Math.max(0, b.min.y)) }
      o.userData.base = 1.75 * m.size / heights[m.kind]
    }
    o.scale.setScalar(o.userData.base)
    o.userData.kind = m.kind; o.userData.mode = ''; o.userData.dead = false
    return o
  }
  const release = (o) => { o.visible = false; (pools[o.userData.kind] || (pools[o.userData.kind] = [])).push(o) }

  // ---------- сутки ----------
  const skyMesh = scene.children.find((m) => m.isMesh && m.material && m.material.uniforms && m.material.uniforms.top && m.material.uniforms.discDir)
  const U = skyMesh ? skyMesh.material.uniforms : null
  const raw = (hex) => new THREE.Color().setHex(parseInt(String(hex).slice(1, 7), 16), THREE.LinearSRGBColorSpace)
  const day = U ? { top: U.top.value.clone(), mid: U.mid.value.clone(), bottom: U.bottom.value.clone(), sun: U.sunCol.value.clone(), lit: U.cloudLit.value.clone(), dark: U.cloudDark.value.clone(), disc: U.sunDisc.value.x } : null
  const night = { top: raw(NIGHT.top), mid: raw(NIGHT.mid), bottom: raw(NIGHT.bottom), fog: raw(NIGHT.fog) }
  const fog = scene.fog, fog0 = fog ? fog.color.clone() : null, bg0 = scene.background && scene.background.isColor ? scene.background.clone() : null
  // Мир из блоков без карты теней от рельефа: бока блоков, отвёрнутые от солнца, освещает только небо. Света неба
  // больше и отсвет земли светлее, солнца чуть меньше: тёмные бока не проваливаются в черноту.
  L.hemi.intensity *= 1.75; L.hemi.groundColor.lerp(new THREE.Color('#ffffff'), 0.4); L.sun.intensity *= 0.82
  const sun0 = L.sun.intensity, hemi0 = L.hemi.intensity, sunCol0 = L.sun.color.clone(), dusk = new THREE.Color('#ff9a5a'), moon = new THREE.Color(NIGHT.sun)
  // Night sky light is cold and dim: foliage and grass go blue-grey instead of staying bright green.
  const hemiCol0 = L.hemi.color.clone(), hemiGround0 = L.hemi.groundColor.clone(), moonSky = new THREE.Color('#8494d0'), moonGround = new THREE.Color('#3a4260')
  let stars = null, lightK = -1
  // Холст прозрачный: небо пишет в альфу свой вес свечения, и без постобработки (качество low) сквозь небо видна
  // заливка страницы цвета дневного неба. Ночью, в пещере и под водой холсту ставим свою заливку, днём прежнюю.
  const cv = L.renderer && L.renderer.domElement, cssCol = new THREE.Color()
  let cssDay = null, cssHex = ''
  try { const v = getComputedStyle(document.documentElement).backgroundColor; if (/^rgb/.test(v) && !/,\s*0\)$/.test(v)) cssDay = new THREE.Color().setStyle(v) } catch (_) { cssDay = null }
  if (!cssDay && fog0) cssDay = fog0.clone()
  function paintCanvas(c) { if (!cv || !c) return; const h = '#' + c.getHexString(); if (h !== cssHex) { cssHex = h; cv.style.backgroundColor = h } }
  if (!L.look.stars && !sim.gen.roof) {
    const n = L.quality === 'low' ? 160 : 360, pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { const u = Math.random() * Math.PI * 2, v = Math.acos(Math.random() * 0.96), R = 150; pos.set([Math.sin(v) * Math.cos(u) * R, Math.cos(v) * R + 4, Math.sin(v) * Math.sin(u) * R], i * 3) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }))
    stars.frustumCulled = false; stars.renderOrder = 999
    scene.add(stars)
  }
  function setLight(k) {
    // Пещера: всегда полумрак, светят кристаллы и светильники.
    if (sim.gen.roof) k = 0.22
    if (Math.abs(k - lightK) < 0.004) return
    lightK = k
    const q = Math.max(0, Math.min(1, k)), warm = q > 0.3 && q < 0.95 ? 1 - Math.abs(q - 0.62) / 0.33 : 0
    if (U && !L.look.night) {
      U.top.value.copy(night.top).lerp(day.top, q); U.mid.value.copy(night.mid).lerp(day.mid, q).lerp(dusk, Math.max(0, warm) * 0.45); U.bottom.value.copy(night.bottom).lerp(day.bottom, q)
      U.sunDisc.value.x = q > 0.28 ? day.disc : 0
      // Свечение солнца у горизонта гаснет к ночи: иначе ночью полнеба светлое.
      U.sunCol.value.copy(day.sun).multiplyScalar(0.08 + 0.92 * q)
      U.cloudLit.value.copy(night.mid).lerp(day.lit, q); U.cloudDark.value.copy(night.top).lerp(day.dark, q)
    }
    const f = sim.gen.roof ? 0.1 : q
    if (fog && !L.look.night) { fog.color.copy(night.fog).lerp(fog0, f).lerp(dusk, Math.max(0, warm) * 0.3); if (bg0) scene.background.copy(fog.color) }
    else if (fog && sim.gen.roof) { fog.color.copy(fog0).multiplyScalar(0.35); if (bg0) scene.background.copy(fog.color) }
    if (cssDay) paintCanvas(sim.gen.roof ? cssCol.copy(fog0 || cssDay).multiplyScalar(0.35) : cssCol.copy(night.fog).lerp(cssDay, q))
    L.sun.intensity = sun0 * (0.1 + 0.9 * q); L.hemi.intensity = hemi0 * (sim.gen.roof ? 0.26 + 0.74 * q : 0.24 + 0.76 * q)
    if (!sim.gen.roof) { L.hemi.color.copy(moonSky).lerp(hemiCol0, q); L.hemi.groundColor.copy(moonGround).lerp(hemiGround0, q) }
    L.sun.color.copy(moon).lerp(sunCol0, q).lerp(dusk, Math.max(0, warm) * 0.5)
    glow.value = 0.15 + 0.85 * (1 - q)
    if (stars) stars.material.opacity = Math.max(0, 0.9 - q * 2.2)
  }
  function setFar() {
    farNow = (FAR[L.quality] || FAR.mid) * (sim.gen.roof ? 0.7 : 1)
    // На низком качестве (телефон) мир виден ближе; туман начинается позже, иначе всё дальше 20 блоков блёклое.
    if (fog && fog.isFog) { fog.near = farNow * (L.quality === 'low' ? 0.62 : 0.45); fog.far = farNow }
    cam.far = farNow + 14; cam.updateProjectionMatrix()
  }

  // ---------- под водой ----------
  // Камера в жидкости: туман и небо цвета жидкости (ночью темнее), вдаль видно на 14 блоков. На выходе всё как было.
  let inLiq = 0, underHex = ''
  const underCol = new THREE.Color(), keep = { fog: new THREE.Color(), bg: new THREE.Color(), top: new THREE.Color(), mid: new THREE.Color(), bottom: new THREE.Color(), lit: new THREE.Color(), dark: new THREE.Color(), disc: 0, density: 0 }
  function liquidAt(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), id = world.liquid(x, y, z)
    // Верхний слой жидкости ниже края клетки.
    return id && (world.liquid(x, y + 1, z) || p.y - y < UNDER.top) ? id : 0
  }
  function setUnder(id, light) {
    if (!id && !inLiq) return
    if (id && !inLiq) {
      if (fog) { keep.fog.copy(fog.color); keep.density = fog.density || 0 }
      if (bg0) keep.bg.copy(scene.background)
      if (U) { keep.top.copy(U.top.value); keep.mid.copy(U.mid.value); keep.bottom.copy(U.bottom.value); keep.lit.copy(U.cloudLit.value); keep.dark.copy(U.cloudDark.value); keep.disc = U.sunDisc.value.x }
    }
    if (!id) {
      inLiq = 0; underHex = ''
      if (fog) { fog.color.copy(keep.fog); if (!fog.isFog) fog.density = keep.density }
      if (bg0) scene.background.copy(keep.bg)
      if (U) { U.top.value.copy(keep.top); U.mid.value.copy(keep.mid); U.bottom.value.copy(keep.bottom); U.cloudLit.value.copy(keep.lit); U.cloudDark.value.copy(keep.dark); U.sunDisc.value.x = keep.disc }
      setFar(); lightK = -1
      return
    }
    if (id !== inLiq) { inLiq = id; underHex = T.reg.colors[BL[id].tiles[0]] || (BL[id].key === 'lava' ? '#ff7a1a' : '#3f8fe0') }
    // Лава светит сама; вода ночью и в пещере темнее.
    underCol.set(underHex).multiplyScalar(BL[id].key === 'lava' ? 0.8 : 0.3 + 0.5 * Math.max(0, Math.min(1, light)))
    if (fog) { fog.color.copy(underCol); if (fog.isFog) { fog.near = UNDER.near; fog.far = UNDER.far } else fog.density = 0.2 }
    if (bg0) scene.background.copy(underCol)
    paintCanvas(underCol)
    if (U) { U.top.value.copy(underCol); U.mid.value.copy(underCol); U.bottom.value.copy(underCol); U.cloudLit.value.copy(underCol); U.cloudDark.value.copy(underCol); U.sunDisc.value.x = 0 }
    if (stars) stars.material.opacity = 0
  }

  // ---------- реликвии: столб света ----------
  const beams = []
  function buildBeams() {
    for (const b of beams) scene.remove(b)
    beams.length = 0
    sim.S.relics.forEach((p, i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 16, 6, 1, true), new THREE.MeshBasicMaterial({ color: P.gold, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }))
      m.position.set(p[0] + 0.5, p[1] + 9, p[2] + 0.5); m.userData.i = i
      scene.add(m); beams.push(m)
    })
  }

  // ---------- трещины, осколки, выпавшие предметы, рука ----------
  let handLight = 1, nodT = 0
  const NOD = 0.15
  const fx = makeFx(L, T, sim, A, atlasTex, tileOf, { iconPixels, smoke: makeSmoke(L, { max: 40 }), pending: () => queue.length })
  const hand = behind ? null : makeHand(L, T, sim, A, atlasTex, tileOf, { iconPixels, touch: !!(globalThis.Golem && globalThis.Golem.isTouch), light: () => handLight })
  // Взмах: рука от первого лица или клип удара у фигуры героя (камера из-за плеча; без дуги клинка на каждый тик).
  function swing(kind) {
    if (hand) return hand.swing(kind)
    const an = hero && hero.play && hero.userData.anim
    if (!an || kind === 'eat') return
    const on = an.onShot
    an.onShot = null; hero.play('attack'); an.onShot = on
  }

  let quality = L.quality, camDist = 5.4
  const dir = [0, 0, 0]
  function sync(dt, time) {
    const S = sim.S, H = S.hero
    if (L.quality !== quality) { quality = L.quality; setFar(); for (const c of chunks.values()) for (const k of ['solid', 'deep']) if (c[k]) c[k].receiveShadow = quality !== 'low' }
    pump(quality === 'low' ? 3 : 5)
    // Куски дальше тумана скрыты.
    // Подземная часть: рядом с героем, а когда он сам под землёй — шире.
    const under = H.y < world.top[Math.floor(H.z) * world.W + Math.floor(H.x)] - 1, nearD = under ? 44 : quality === 'low' ? 24 : 34
    for (const c of chunks.values()) { const d = Math.hypot(c.x - H.x, c.z - H.z), on = d < farNow + CHUNK; if (c.solid) c.solid.visible = on; if (c.liquid) c.liquid.visible = on; if (c.deep) c.deep.visible = on && d < nearD }
    const lightNow = sim.creative ? (T.time.start === 'night' ? 0 : 1) : sim.daylight()
    setLight(lightNow)
    handLight = sim.gen.roof ? 0.22 : lightNow
    if (handOn) {
      // Сколько света у героя и без руки: день под небом гасит свет от руки, ночь и глубина пещеры дают ему силу.
      const depth = world.top[Math.floor(H.z) * world.W + Math.floor(H.x)] - (H.y + 1.2), cov = depth <= 0 ? 1 : COVER_DARK[Math.min(6, Math.ceil(depth))]
      const hk = S.slots[S.hot] ? S.slots[S.hot].k : '', hb = BL[sim.idOf[hk]], torch = !!hb && hb.light >= 7 && !hb.liquid
      const want = (torch ? 0.75 * (0.95 + 0.05 * Math.sin(time * 13) * Math.sin(time * 7.3)) : T.world.dark ? 0.18 : 0) * (1 - Math.min(1, handLight * cov))
      handU.k.value += (want - handU.k.value) * Math.min(1, dt * 8)
      handU.r.value += ((torch ? 7 : 3.5) - handU.r.value) * Math.min(1, dt * 8)
      handU.pos.value.set(H.x, H.y + EYE, H.z)
      if (torch) handLight = Math.max(handLight, 0.85)
    }
    if (stars) stars.position.copy(cam.position)
    for (const b of beams) b.visible = !S.found.includes(b.userData.i)
    // Камера.
    const ey = H.y + EYE
    sim.lookDir(dir)
    if (behind) {
      // Луч идёт туда, где встанет камера (со сдвигом вбок и вверх), и только по твёрдым блокам: иначе она влезает в крону рядом с героем.
      const rx = Math.cos(H.yaw), rz = -Math.sin(H.yaw)
      const vx = -dir[0] * 5.4 + rx * 0.9, vy = 0.55 - dir[1] * 5.4, vz = -dir[2] * 5.4 + rz * 0.9, vl = Math.hypot(vx, vy, vz)
      const hit = world.ray(H.x, ey, H.z, vx / vl, vy / vl, vz / vl, vl + 0.4, false, true), want = hit ? Math.max(0.6, hit.dist - 0.35) : vl
      camDist += (want - camDist) * Math.min(1, dt * (want < camDist ? 30 : 6))
      const f = Math.min(1, camDist / vl)
      cam.position.set(H.x + vx * f, ey + vy * f, H.z + vz * f)
      hero.position.set(H.x, H.y, H.z); hero.rotation.y = H.yaw
      // Фигура набора считает «в воздухе» по своей земле (hero.ground): без неё руки вечно подняты, как в прыжке.
      hero.ground = H.ground || H.water || H.fly ? H.y : H.y - 1
      hero.visible = camDist > 1.2
      const mode = H.sp > 0.6 && (H.ground || H.water) ? 'run' : 'idle'
      if (hero.userData.mode !== mode && hero.play) { hero.play(mode); hero.userData.mode = mode }
    } else cam.position.set(H.x, ey, H.z)
    // Кивок камеры при сломе блока: 0,6 градуса, гаснет за 0,15 с.
    if (nodT > 0) nodT = Math.max(0, nodT - dt)
    cam.rotation.set(H.pitch - 0.0105 * (nodT / NOD) * (nodT / NOD), H.yaw, 0)
    // Под водой: туман и небо цвета жидкости; на выходе свет суток ставится заново в этом же кадре.
    const wet = liquidAt(cam.position)
    if (wet || inLiq) { setUnder(wet, sim.gen.roof ? 0.22 : lightNow); if (!wet) setLight(lightNow) }
    // Блок под прицелом, трещины, осколки, выпавшие предметы, рука.
    const a = S.aim
    pick.visible = !!a && !S.aimMob
    if (a) pick.position.set(a.x + 0.5, a.y + 0.5, a.z + 0.5)
    fx.crack(S.aimMob ? null : a, S.dig.p)
    fx.sync(dt, time)
    if (hand) hand.sync(dt, time)
    // Жители.
    const seen = new Set()
    for (const m of S.mobs) {
      let o = actors.get(m.id)
      if (!o) { o = actor(m); actors.set(m.id, o) }
      seen.add(m.id)
      o.position.set(m.x, m.y, m.z); o.rotation.y = m.yaw
      if (!o.userData.beast) o.ground = m.ground ? m.y : m.y - 1
      const vel = Math.hypot(m.vx, m.vz), mode = m.st === 'wind' ? 'attack' : vel > 0.4 ? 'run' : 'idle'
      if (o.userData.beast) { if (mode === 'attack' && o.userData.mode !== 'attack') o.strike(m.t); o.move(mode === 'attack' ? 0 : vel); o.userData.mode = mode }
      else if (o.userData.mode !== mode) { if (o.play) o.play(mode); o.userData.mode = mode }
      if (m.st === 'fuse') { const k = 1 + Math.sin(time * 22) * 0.08 + (1.3 - m.t) * 0.12; o.scale.setScalar(o.userData.base * k); if (Math.floor(time * 10) % 2 === 0) L.fx.flash(o, '#ffffff', 0.05) } else if (m.hurtT > 0.25) L.fx.flash(o, '#ff6a6a', 0.08)
    }
    for (const [id, o] of actors) if (!seen.has(id)) { actors.delete(id); if (o.userData.dead) dying.push({ o, t: 0 }); else release(o) }
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; d.t += dt; if (d.t > 0.9) d.o.position.y -= dt * 1.4; if (d.t > 1.5) { release(d.o); dying.splice(i, 1) } }
  }
  function reset() {
    world = sim.world
    for (const c of chunks.values()) for (const k of ['solid', 'deep', 'liquid']) if (c[k]) { scene.remove(c[k]); c[k].geometry.dispose() }
    chunks.clear(); queue.length = 0
    for (const [id, o] of actors) { release(o); actors.delete(id) }
    for (const d of dying) release(d.o)
    dying.length = 0
    world.takeDirty()
    for (let i = 0; i < world.cw * world.cd; i++) queue.push(i)
    setFar(); lightK = -1
    buildRim(); buildBeams()
    // Куски вокруг героя сразу (под экраном загрузки или меню), остальные по кадрам.
    const H = sim.S.hero
    queue.sort((a, b) => distTo(a, H.x, H.z) - distTo(b, H.x, H.z))
    const near = queue.filter((ci) => distTo(ci, H.x, H.z) < farNow * 0.75).length
    for (let i = 0; i < near; i++) build(queue.shift())
    camDist = 5.4; nodT = 0
    if (inLiq) setUnder(0, 1)
    fx.reset()
    if (hand) hand.reset()
  }
  reset()
  return {
    sync, reset, ready, fx, hand, swing,
    nod() { nodT = NOD },
    actorOf: (id) => actors.get(id) || null,
    // Гибель жителя: модель падает своим клипом, фигура набора разлетается искрами.
    killed(id) { const o = actors.get(id); if (!o) return null; o.userData.dead = true; if (o.userData.beast && o.loaded) o.play('die'); else o.visible = false; return o },
    tileColor: (k) => { const id = sim.idOf[k]; return T.reg.colors[id !== undefined ? BL[id].tiles[1] : k] || T.reg.colors[k] || '#aaaaaa' },
    iconPixels, rgb,
    // Ключ жидкости, в которой камера ('' на воздухе), и её цвет.
    get under() { return inLiq ? BL[inLiq].key : '' }, get underColor() { return underHex },
    get chunks() { return chunks.size }, get queued() { return queue.length },
  }
}
