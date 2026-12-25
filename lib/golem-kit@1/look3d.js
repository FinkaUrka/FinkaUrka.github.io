/*
 * look3d.js: визуальный набор golem-kit для игр на three.js. ES-модуль, three из importmap.
 *
 *   import { look3d } from '/lib/golem-kit@1/look3d.js'
 *   const L = look3d({ style: 'toon', setting: 'nature' })
 *
 * Одна строка даёт рендерер с ACES и мягкими тенями, небо с солнцем и облаками (look3d-sky.js),
 * туман, свет, землю и стилизованную воду (look3d-water.js) в палитре стиля и сеттинга
 * (пресеты: Golem.looks в golem-kit.js). Дальше L.road,
 * L.scenery, L.character, L.prop, L.follow, L.fx и L.render в Golem.loop. Свои модели и небо
 * игры (файлы в assets/ проекта): L.gltf и L.sky (look3d-gltf.js).
 * Качество само падает на слабом телефоне (DPR, тени, плотность): ступень и замер кадров общие с
 * набором (Golem.quality в golem-kit.js), look3d только идёт за ней. Описание: README.md.
 */
import * as THREE from 'three'
import { makeParts, styleMaterial, PROPS, P, rng, mix, shade, smoothNormals } from './look3d-parts.js'
import { buildHero, animateHero } from './look3d-hero.js'
import { makeFx } from './look3d-fx.js'
import { makeJuice } from './look3d-juice.js'
import { groundTexture, roadTexture, blobTexture } from './look3d-tex.js'
import { pixelPass } from './look3d-pixel.js'
import { makeLand } from './look3d-land.js'
import { makeShadows } from './look3d-shadow.js'
import { buildVehicle, driveVehicle } from './look3d-ride.js'
import { makeCrowd } from './look3d-crowd.js'
import { makeGltf } from './look3d-gltf.js'
import { makePost } from './look3d-post.js'
import { lightOf, tierLook } from './look3d-light.js'
import { makeSky } from './look3d-sky.js'
import { leafAtlas, leafyTree, leafyBush, leafMaterial, SOLID_UV } from './look3d-leaf.js'
import { realLeafy, makeRealForest } from './look3d-real-tree.js'
import { makeWarm } from './look3d-warm.js'
import { normalFrom, stoneTexture, stoneMaterial } from './look3d-tex.js'
import { deckOf } from './look3d-bridge.js'
import { makeTexLib } from './look3d-texlib.js'
import { isToonish, lutTexture, toonFrame, TOON_U } from './look3d-toon.js'
import { makeGrass, grassWanted } from './look3d-toon-grass.js'
import { LOD_TIERS, LOD_KINDS, splitFar, impostorGeometry, bakeImpostor } from './look3d-toon-lod.js'
// Приёмы folio-2025 (Bruno Simon), MIT: палитра мира, общий материал и проявление, ветер, пачки (задание bruno-look).
import { makePalette } from './look3d-palette.js'
import { worldWanted, applyWorld, makeReveal, repaintWorld, WORLD_U } from './look3d-world.js'
import { makeWind, makeLeaves, makeLines, swayMaterial, SWAY, WIND_TIERS } from './look3d-wind.js'
import { makeBatch, batchable } from './look3d-batch.js'
import { chase } from './look3d-chase.js'

const QUALITY = {
  high: { dpr: 2, shadow: 2048, density: 1 },
  mid: { dpr: 1.5, shadow: 1024, density: 0.8 },
  low: { dpr: 1, shadow: 0, density: 0.55 },
}
const VIEWS = {
  back: { off: [0, 3.1, 5.9], look: [0, 1, -5], x: 0.6 },
  top: { off: [0, 13, 8.5], look: [0, 0, -1], x: 1 },
  side: { off: [0, 2.6, 10], look: [0, 1.4, 0], x: 1 },
  iso: { off: [9, 10, 9], look: [0, 0.5, 0], x: 1 },
}
// Что ставить вокруг дороги: сколько штук на 34 единицы глубины и как далеко от края.
const SCENERY = {
  tree: [16, 0, 1], pine: [18, 0, 1], palm: [10, 0, 1], building: [9, 3.5, 1], tower: [3, 6, 1], lamp: [8, 0, 0],
  bush: [16, 0, 0.5], rock: [12, 0, 0.6], flower: [22, 0, 0.3], grass: [60, 0, 0.35], mushroom: [12, 0, 0.5],
  crystal: [10, 0, 0.6], coral: [18, 0, 0.6], seaweed: [20, 0, 0.5], shell: [16, 0, 0.3], crater: [6, 2, 0.8], crate: [6, 0, 0.4], castle: [2, 10, 1],
  mesa: [11, 9, 1], drygrass: [70, 0, 0.35], cactus: [12, 0, 0.5], acacia: [9, 1, 1],
}
const SPINNERS = { coin: 1, gem: 1, heart: 1, star: 1 }
const STONY = { rock: 1, mesa: 1, crater: 1 }

const rawColor = (hex) => new THREE.Color().setHex(parseInt(String(hex).slice(1, 7), 16), THREE.LinearSRGBColorSpace)

function guessQuality() {
  try {
    // Общий режим качества набора (golem-kit.js: ядра, память, видеокарта, предел текстур).
    const gq = globalThis.Golem && globalThis.Golem.quality
    if (gq && QUALITY[gq.tier]) return gq.tier
    const n = navigator, cores = n.hardwareConcurrency || 4, mem = n.deviceMemory || 4
    const touch = (globalThis.Golem && globalThis.Golem.isTouch) || matchMedia('(pointer: coarse)').matches
    if (cores <= 2 || mem <= 2) return 'low'
    return touch ? 'mid' : 'high'
  } catch (_) { return 'mid' }
}

// Программный WebGL (SwiftShader, llvmpipe): видеокарты нет или она в чёрном списке, как на сервере
// бота. Кадр считает процессор (1280x720 на high около 3 к/с), поэтому сразу low и половина разрешения.
function softwareGL() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl')
    if (!gl) return false
    const e = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '')
    const lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
  } catch (_) { return false }
}

export function look3d(opts = {}) {
  const Golem = globalThis.Golem
  if (!Golem || !Golem.looks) throw new Error('look3d: include /lib/golem-kit@1/golem-kit.js first')
  const look0 = Golem.looks.get(opts.style, opts.setting)
  // Сравнение для снимков: ?gbruno=0 без приёмов folio-2025, ?gworld=0 ?gpal=0 ?gwind=0 ?gbatch=0 по одному.
  const qs = typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search) : null
  // Приёмы folio-2025 только по folio: true (его передают движки жанров). Свои игры на look3d (витрина посадки:
  // Last Beacon, Musket Rush и др.) без флага выглядят как раньше (Дима 01.12).
  const qoff = (k) => opts.folio !== true || !!(qs && (qs.get(k) === '0' || qs.get('gbruno') === '0'))
  // Мультяшные стили: общий материал мира (look3d-world.js); world: false — прежний материал стиля.
  const look = worldWanted(look0) && opts.world !== false && !qoff('gworld') ? { ...look0, world: 1 } : look0
  const p = look.palette
  const autoQuality = !QUALITY[opts.quality]
  const soft = autoQuality && opts.soft !== false && softwareGL()
  let quality = autoQuality ? (soft ? 'low' : guessQuality()) : opts.quality
  // Свет, дымка, свечение и цветокоррекция сеттинга (look3d-light.js); post: false без постобработки.
  const light = lightOf(look, opts)
  if (opts.vignette === false) light.post.vignette = 0
  // Постобработка (look3d-post.js) на high и mid; сглаживание тогда даёт MSAA её цели, а не холст.
  const wantPost = opts.post !== false && !look.pixel && !look.ps1 && !soft

  const renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: !look.pixel && !look.ps1 && quality !== 'low' && !wantPost, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = opts.exposure || light.exposure
  renderer.shadowMap.enabled = true
  // PCF с радиусом (sun.shadow.radius по ступени, tierLook): край тени мягче, чем у PCFSoft.
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Счётчики за весь кадр (сцена, тени и проходы постобработки): сброс в L.render.
  renderer.info.autoReset = false
  // Холст в начало страницы: слои игры без своего номера слоя остаются над ним, а не под ним.
  if (!opts.canvas) document.body.insertBefore(renderer.domElement, document.body.firstChild)
  const scene = new THREE.Scene()
  const fog = [look.fog[0] * light.fog[0], look.fog[1] * light.fog[1]]
  // Горизонт и туман: цвет низа неба сеттинга, у части сеттингов ближе к небу (light.horizon).
  const horizon = light.horizon ? mix(p.horizon, p.sky, light.horizon) : p.horizon
  scene.fog = new THREE.Fog(rawColor(horizon), fog[0], fog[1])
  const fog0 = scene.fog
  let fogPush = 0
  scene.background = rawColor(horizon)
  // Дальняя плоскость сразу за туманом: то, что целиком в тумане, не рисуется.
  const camera = new THREE.PerspectiveCamera(opts.fov || 55, 1, 0.1, fog[1] + 12)
  camera.position.set(0, 5, 10)
  camera.lookAt(0, 0.5, 0)

  const L = { THREE, look, palette: p, scene, camera, renderer, quality, soft, light, horizon }
  const fitDpr = () => (look.pixel ? 1 / look.pixel : look.ps1 ? 1 : QUALITY[quality].dpr * (soft ? 0.5 : 1))
  Golem.fit(renderer, { camera, maxDpr: fitDpr(), pixelArt: !!(look.pixel || look.ps1) })
  Golem.looks.theme(look, { vignette: opts.vignette !== false })
  // Свечение, цветокоррекция и виньетка (look3d-post.js); у пиксель-арта свечение и цвет внутри его прохода.
  const post = opts.post !== false && !soft ? makePost(renderer).set(light.post) : null
  // Мультяшные стили: таблица цвета сеттинга в последнем проходе (look3d-toon.js); lut: false без неё.
  // На low постобработки нет: цвет тогда несёт цветная рампа ступенек (look3d-parts.js), без таблицы.
  if (post && isToonish(look) && opts.lut !== false && light.post.lut > 0) post.setLut(lutTexture(look))
  // Для look3d-atmos.js (лучи, отражения, отражённый свет): сама постобработка; null у бота и при post: false.
  L.postfx = post
  let postOn = false
  // Пиксель-арт: половина разрешения, палитра сеттинга, дизеринг и контур в 1 пиксель (look3d-pixel.js).
  // Текстуры земли и дороги в полном размере: крупные квадраты текселей дала бы своя сетка.
  let pass = look.pixel && opts.post !== false ? pixelPass(renderer, Golem.looks.pixelPalette ? Golem.looks.pixelPalette(look) : [], { post }) : null
  const texLook = look.pixel ? { ...look, pixel: 0 } : look
  L.pixelPass = pass
  // 32 бита (look3d-retro.js): малый экран, вершины на сетке, аффинные текстуры без фильтрации, 15-битный цвет с дизерингом.
  // Модуль грузится только этим играм (Дима 24.11), до загрузки кадр рисуется как обычно.
  if (look.ps1 && opts.post !== false) {
    import('./look3d-retro.js')
      .then((m) => { pass = m.ps1Pass(renderer, { dither: opts.dither }); L.pixelPass = pass })
      .catch((e) => { try { console.warn('[golem-kit] look3d-retro.js', e) } catch (_) {} })
  }
  // L.post.set({ bloom, threshold, radius, contrast, saturation, gain, tint, lift, vignette }): на ходу
  // (вспышка босса, сила, ночь). Значения сеттинга: L.post.params; на low постобработки нет.
  L.post = {
    params: light.post,
    set(o) { Object.assign(light.post, o); if (post) post.set(light.post); return L.post },
    get on() { return postOn || !!(pass && post && post.active) },
    get info() { return post ? post.info : null },
  }

  // Деревья и кусты из карточек листвы (look3d-leaf.js) в стилях, где это к месту (light.leaves). Реализм — настоящие
  // деревья кодом (look3d-real-tree.js: ствол, ветви, пучки листвы, породы; Дима 01.12 вечером: «деревья всё равно
  // какие-то квадраты»); ?gtrees=0 — прежние (стенд А/Б).
  const realTrees = look.real && !(qs && qs.get('gtrees') === '0')
  const leafy = realTrees ? realLeafy(P, shade, look, rng) : light.leaves && !look.pixel ? {
    tree: (c, r) => leafyTree(P, shade, c, r), bush: (c, r) => leafyBush(P, shade, c, r), solid: SOLID_UV,
    material: (base) => leafMaterial(base, leafAtlas(look, rng), { normal: Math.max(0.5, light.tex * 1.4) }),
  } : null
  // Нарисованные текстуры поверхностей сеттинга и стиля (look3d-texlib.js): кладка, дерево, кровля и
  // металл деталей, земля и дорога. Нет в библиотеке: текстуры кодом, как раньше.
  const texlib = makeTexLib(look, { quality, bump: light.tex, contrast: light.texK, off: opts.texlib === false })
  L.texlib = texlib
  // Палитра мира (look3d-palette.js): клетки цветов деталей, L.repaint({ leaf, wood, ... }) перекрашивает без пересборки.
  const pal = isToonish(look) && opts.palette !== false && !qoff('gpal') ? makePalette(look) : null
  L.cells = pal
  // L.surfaces: поверхности стиля реализм (look3d-real.js) вместо библиотеки, когда модуль стиля встал.
  const parts = makeParts(look, { seed: opts.seed || 1, leafy, palette: pal, surfaces: (m, g) => (L.surfaces ? L.surfaces(m, g) : texlib.material(m, g)) })
  L.parts = parts
  // Реализм: много деревьев со ступенями дальности (город): L.forest([[x, z, размер, поворот], ...], { kinds, touch }).
  L.forest = realTrees ? (items, o) => makeRealForest(L, items, o) : null

  // ---------- небо, свет, туман ----------
  // Солнце сеттинга: ниже к горизонту, чем было (длинные тени, как утром и вечером в Роблоксе).
  const lightDir = new THREE.Vector3(...light.dir).normalize()
  const skySun = look.sunDisc ? new THREE.Vector3(0, 0.1, -1).normalize() : new THREE.Vector3(-0.5, 0.45, -1).normalize()
  // Небо: градиент, диск солнца со стороны света, облака в шейдере (look3d-sky.js); clouds: false без облаков.
  const skyKit = makeSky(THREE, look, opts.clouds === false ? { ...light, clouds: false } : light, { rawColor, sunDir: skySun, lightDir: light.dir, tier: quality, horizon, soft })
  const sky = skyKit.mesh
  sky.userData.noReveal = true
  scene.add(sky)

  const under = look.setting === 'underwater'
  // Холодная тень и тёплый свет: небо (заполняющий свет) к голубому на cool, солнце к золотому на warm.
  const hemiSky = look.night ? mix(p.horizon, '#ffffff', 0.4) : mix(p.sky, '#ffffff', 0.55)
  const hemi = new THREE.HemisphereLight(mix(hemiSky, '#8fb4ff', light.cool), mix(p.ground, '#000000', 0.35), (look.night ? 1.9 : under ? 1.5 : 1.7) * light.hemiK)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(mix(p.sun, '#ffc477', light.warm), (look.night ? 1.7 : under ? 1.6 : 2.6) * light.sunK)
  sun.castShadow = true
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  const sc = sun.shadow.camera
  sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.near = 1; sc.far = 90
  scene.add(sun, sun.target)
  L.sun = sun
  L.hemi = hemi
  // Слои общего материала (отражённый свет, цветные тени, пена) по палитре; вода пены ставит уровень сама.
  WORLD_U.uWaterY.value = -1e4
  if (look.world) applyWorld(look)
  // Один ветер на мир (look3d-wind.js): трава, деревья, кусты, флаги, листья на земле, линии ветра; wind: 0..1 сила.
  const windy = isToonish(look) && opts.wind !== false && !soft && !qoff('gwind')
  const wind = makeWind(L, { strength: windy ? opts.wind : 0 })
  L.wind = wind
  const swayOf = (m, kind, g) => (windy && SWAY[kind] !== undefined ? swayMaterial(m, kind, g && g.boundingBox ? g.boundingBox.max.y : 2) : m)
  // Пачки (look3d-batch.js): L.prop(kind, { batch: true }) — повторяющиеся предметы одним вызовом на тип.
  const batch = makeBatch(L, { material: (m, kind, g) => swayOf(m, kind, g) })
  L.batch = batch

  function applyQuality() {
    const q = QUALITY[quality], tl = tierLook(quality)
    renderer.shadowMap.enabled = q.shadow > 0
    sun.castShadow = q.shadow > 0
    sun.shadow.radius = tl.shadowRadius
    if (q.shadow && sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.set(q.shadow, q.shadow)
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null }
    }
    Golem.fit(renderer, { camera, maxDpr: fitDpr(), pixelArt: !!(look.pixel || look.ps1) })
    if (blobMat) blobMat.opacity = q.shadow ? 0.45 : 0.85
    for (const s of sceneries) s.thin(q.density)
    if (L.grass) L.grass.tier(quality)
    wind.tier(quality)
    shadows.quality(quality)
    // Облака неба и вода по ступени (look3d-sky.js, look3d-water.js).
    skyKit.tier(quality)
    if (L.waterSurface) L.waterSurface.quality(quality)
    // Постобработка: high всё, mid свечение с 1/4 (3 ступени), low без неё (виньетка снова CSS).
    if (post) { post.level(quality); post.active = quality !== 'low' }
    postOn = !!(post && wantPost && quality !== 'low')
    L.quality = quality
    // Пределы набора (текстуры L.gltf, L.sky) идут за качеством сцены; явное quality фиксирует
    // ступень и у набора (его замер кадров тогда молчит, как раньше).
    const gq = Golem.quality
    if (gq && autoQuality && gq.note) gq.note(quality)
    else if (gq && !autoQuality && gq.set) gq.set(quality)
  }
  // Виньетка темы (CSS поверх холста) прячется, пока виньетку рисует постобработка.
  let vigShown = null
  function syncVignette() {
    const show = !(postOn && light.post.vignette > 0)
    if (vigShown === show || typeof document === 'undefined') return
    const el = document.querySelector('.golem-vignette')
    if (!el) return
    el.style.display = show ? '' : 'none'
    vigShown = show
  }

  // Звёзды, планета, облака и частицы в воздухе (по сеттингу).
  const followers = []
  let starField = null
  if (look.stars) {
    const n = 500, pos = new Float32Array(n * 3), r = rng(3)
    for (let i = 0; i < n; i++) {
      const u = r() * Math.PI * 2, v = Math.acos(r() * 0.95)
      const R = fog[1] * 0.95
      pos.set([Math.sin(v) * Math.cos(u) * R, Math.cos(v) * R + 5, Math.sin(v) * Math.sin(u) * R], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, toneMapped: false }))
    stars.frustumCulled = false
    stars.userData.noReveal = true
    scene.add(stars)
    followers.push(stars)
    starField = stars
  }

  const air = (() => {
    const kind = look.air
    if (!kind || opts.air === false) return null
    const n = quality === 'low' ? 50 : 110, pos = new Float32Array(n * 3), r = rng(9)
    for (let i = 0; i < n; i++) pos.set([(r() - 0.5) * 40, r() * 10, (r() - 0.5) * 50], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const cv = document.createElement('canvas'); cv.width = cv.height = 32
    const x = cv.getContext('2d')
    if (kind === 'bubbles') { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 3; x.beginPath(); x.arc(16, 16, 12, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(11, 11, 4, 0, 7); x.fill() }
    else { const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32) }
    const col = kind === 'bubbles' ? '#e8ffff' : kind === 'sparkle' ? p.accent : kind === 'dust' ? p.glow : '#fff6c8'
    // Пиксель-арт: частицы ровно в 1 художественный пиксель (пузыри в 2), без мягкой точки.
    const pm = look.pixel ? { size: kind === 'bubbles' ? 4 : 2, sizeAttenuation: false } : { map: new THREE.CanvasTexture(cv), size: kind === 'bubbles' ? 0.35 : 0.16 }
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ ...pm, color: col, transparent: true, depthWrite: false, opacity: 0.85, blending: look.night || kind === 'sparkle' ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }))
    pts.frustumCulled = false
    scene.add(pts)
    const speed = kind === 'bubbles' ? 1.2 : kind === 'pollen' ? 0.15 : 0.3
    return { pts, pos, n, speed, kind }
  })()

  // ---------- земля и дорога ----------
  let ground = null
  if (opts.ground !== false) {
    const size = Math.ceil((fog[1] * 2 + 60) / 8) * 8
    const m = makeMat('#ffffff', 0)
    m.map = groundTexture(texLook)
    m.map.repeat.set(size / 8, size / 8)
    bumpy(m, 2.6)
    if (look.night) { m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.3 }
    texlib.ground(m, p.ground, size)
    ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)
  }
  L.ground = ground
  // Трава травинками (look3d-toon-grass.js): мультяшный стиль, травяной сеттинг днём, на земле L.ground; не на
  // дорогах L.road и не над водой; движок со своей землёй ставит L.grass.mask(fn). Только по явному grass: true
  // (движки жанров решают сами): игра на своём коде рисует свои дороги и полы, о которых набор не знает, и трава
  // росла по асфальту (опубликованная игра w9ps-rp9f после выкладки 29.11, найдено 30.11.2026).
  L.grass = null
  // Рельеф, задник, обочина и вода (look3d-land.js); дешёвые тени окружения (look3d-shadow.js).
  const land = makeLand(L, opts)
  L.heightAt = land.heightAt
  L.hills = (o) => { land.hills(o); return L }
  const shadows = makeShadows(L, lightDir, opts)
  if (ground && opts.grass === true && grassWanted(look, opts)) {
    let own = null
    const ok = (x, z) => land.dry(x, z) && !roads.some((r) => Math.abs(x - r.position.x) < r.userData.half + 0.35) && (!own || own(x, z))
    const g = makeGrass(L, { tier: quality, mask: ok })
    scene.add(g.mesh)
    // mask(fn): своя маска движка поверх дорог и воды; листья на земле (look3d-wind.js) лежат там же, где трава.
    const base = g.mask
    g.mask = (fn) => { own = fn || null; if (wind.leaves) wind.leaves.mask(ok); return base.call(g, ok) }
    // Своя карта сверху (fit с центром: защита башнями, стройка): листьев на земле нет, издали они как грязь.
    const fit0 = g.fit
    g.fit = (f = {}) => { if (wind.leaves) wind.leaves.set(!f.center); return fit0.call(g, f) }
    L.grass = g
    if (windy && opts.leaves !== false) { wind.leaves = makeLeaves(L, { mask: ok }).tier(quality); scene.add(wind.leaves.mesh) }
  }
  // Линии ветра днём в мультяшном мире с ветром (не под водой и не в космосе: там силы нет). С 01.12 (Дима) их нет ни на
  // одной ступени (WIND_TIERS.*.lines 0 в look3d-wind.js): не создаются вовсе.
  if (windy && !look.night && wind.strength > 0.15 && WIND_TIERS.high.lines > 0) { wind.lines = makeLines(L); wind.lines.tier(quality); for (const l of wind.lines.pool) scene.add(l.mesh) }

  // Материал стиля одного цвета; rim 0 для земли и дороги (без блика по краю у горизонта).
  function makeMat(color, rim) {
    return styleMaterial({ ...look, rim: rim === undefined ? look.rim : rim }, color)
  }
  // Карта нормалей из рисунка текстуры (камни мостовой, рябь песка, травинки): light.tex сила стиля.
  function bumpy(m, k) {
    if (!(light.tex > 0) || look.pixel || !m.map) return
    const nm = normalFrom(m.map.image, k)
    if (!nm) return
    nm.repeat.copy(m.map.repeat)
    m.normalMap = nm
    m.normalScale = new THREE.Vector2(light.tex, light.tex)
  }

  const roads = []
  // road({ width: 6, lanes: 3, kind }): бесконечная полоса вдоль z, ездит за камерой.
  // На мосту настил по виду моста сеттинга (камень замка, доски, неон), если kind не задан.
  L.road = (o = {}) => {
    const width = o.width || 6, lanes = o.lanes || 3, deck = o.bridge && !o.kind ? deckOf(land.kit.bridge, p) : null
    const kind = o.kind || (deck && deck.kind) || look.road || 'dirt'
    const tex = roadTexture(deck && deck.path ? { ...texLook, palette: { ...texLook.palette, path: deck.path } } : texLook, kind, lanes)
    const tile = kind === 'tiles' ? (width * 2) / lanes : width
    const len = Math.ceil((fog[1] * 2 + 40) / tile) * tile
    tex.map.repeat.set(1, len / tile)
    const m = makeMat('#ffffff', 0)
    m.map = tex.map
    if (tex.alpha) { m.transparent = false; m.alphaTest = 0.5 }
    bumpy(m, { stone: 5, tiles: 4, dirt: 3.4, sand: 3, metal: 3, planks: 3.4 }[kind] || 2.4)
    if (tex.emissive) { tex.emissive.repeat.set(1, len / tile); m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = tex.emissive; m.emissiveIntensity = look.night ? 1.3 : 0.6 }
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2
    const r = new THREE.Mesh(new THREE.PlaneGeometry(width, len), m)
    r.rotation.x = -Math.PI / 2
    r.position.set(o.x || 0, 0.02, 0)
    r.receiveShadow = true
    r.userData.tile = tile
    r.userData.half = width / 2
    texlib.road(r, { kind, lanes, width, len, tile, path: deck && deck.path, texLook, mask: tex.alpha ? tex.map.image : null })
    scene.add(r)
    roads.push(r)
    land.road(r, o, width)
    // Мост над водой с островами: на островах окружение сеттинга (замки, башни, ели...), уже
    // поставленное окружение над водой прячется.
    if (o.bridge && land.isles && !isleScenery) {
      const kinds = String(land.kit.isles || '').split(' ').filter(Boolean)
      if (kinds.length) isleScenery = scenery({ kinds, clear: width / 2 + 2, depth: 80, density: 0.9, seed: 41, isle: true })
    }
    for (const s of sceneries) s.refresh()
    if (L.grass) L.grass.refresh()
    return r
  }
  let isleScenery = null

  // ---------- окружение ----------
  const sceneries = []
  // Дальние копии окружения щитами (look3d-toon-lod.js): мультяшные стили; lod: false выключает.
  const lodOn = isToonish(look) && opts.lod !== false && !soft
  // scenery({ kinds, clear: 4, depth: 34, density: 1 }): предметы по обе стороны полосы |x| < clear,
  // сами переезжают вперёд за камерой. area: 30 вместо полосы: кольцо вокруг (0, 0) без переезда.
  function scenery(o = {}) {
    const kinds = o.kinds || look.props
    const r = rng(o.seed || 5 + sceneries.length * 17)
    land.scenery(o)
    // Окно вдоль z: R вперёд от камеры и back позади (позади почти ничего не видно).
    const R = fog[1] + 10, back = o.back === undefined ? 18 : o.back, span = R + back
    const depth = o.depth || 34, clear = o.clear === undefined ? 4 : o.clear
    const groups = []
    for (const kind of kinds) {
      if (!PROPS[kind]) continue
      const [base, minOff] = SCENERY[kind] || [10, 0]
      const variants = quality === 'low' || kind === 'grass' ? 1 : kind === 'coral' ? 3 : 2
      // base: штук на 100 единиц длины (обе стороны) при глубине 34.
      // Дальние копии (look3d-toon-lod.js): у видов со щитом вдали предметов больше (boost по ступени).
      const lod = lodOn && LOD_KINDS[kind] && !o.y
      const count = o.count || Math.round(base * (span / 100) * (depth / 34) * (o.area ? 0.6 : 1) * (o.density || 1) * (lod ? LOD_TIERS[quality].boost : 1))
      for (let v = 0; v < variants; v++) {
        const g = parts.geometry(kind, (o.seed || 1) * 31 + v * 7 + kind.length, { v })
        const n = Math.max(1, Math.round(count / variants))
        const im = new THREE.InstancedMesh(g, swayOf(sceneryMat(g, kind), kind, g), n)
        im.castShadow = o.cast !== false && kind !== 'grass' && kind !== 'flower'
        im.frustumCulled = false
        const items = []
        const tint = new THREE.Color()
        for (let i = 0; i < n; i++) {
          let x, z
          const away = () => clear + minOff + 0.6 + Math.pow(r(), kind === 'grass' || kind === 'flower' ? 2 : 1.4) * (o.spread || depth)
          if (o.area) { const a = r() * Math.PI * 2, d = clear + minOff + Math.sqrt(r()) * (o.area - clear); x = Math.cos(a) * d; z = Math.sin(a) * d }
          else { const side = r() < 0.5 ? -1 : 1; x = side * away(); z = back - r() * span; if (o.isle) x = isleX(x, z, away) }
          const y = o.y ? o.y[0] + r() * (o.y[1] - o.y[0]) : 0
          const s = o.scale ? o.scale[0] + r() * (o.scale[1] - o.scale[0]) : 0.8 + r() * 0.5
          items.push({ x, y, z, s, ry: r() * Math.PI * 2, away })
          im.setColorAt(i, tint.setScalar(0.88 + r() * 0.2))
        }
        groups.push({ im, items, hull: null })
        scene.add(im)
        // Щит вдали: два скрещённых прямоугольника со снимком модели, без обводки и тени.
        if (lod) {
          try {
            g.computeBoundingBox()
            const fm = new THREE.InstancedMesh(impostorGeometry(g.boundingBox), bakeImpostor(renderer, g, im.material, { sky: hemi.color, ground: hemi.groundColor, hemi: hemi.intensity, sun: sun.color, sunK: sun.intensity }), n)
            fm.frustumCulled = false
            fm.castShadow = false
            fm.userData.hull = true
            if (im.instanceColor) { fm.instanceColor = im.instanceColor }
            const gr = groups[groups.length - 1]
            gr.farMesh = fm; gr.far = new Uint8Array(n)
            scene.add(fm)
          } catch (e) { try { console.warn('[golem-kit] lod', e) } catch (_) {} }
        }
        // Обводка листвы из карточек: только ствол и ветви (hullGeo), крона без неё.
        const hg = g.userData.hullGeo || (g.userData.leafy ? null : g)
        if (parts.hull && hg && kind !== 'grass' && kind !== 'flower' && !o.y) {
          const h = new THREE.InstancedMesh(hg, swayOf(parts.hull, kind, g), n)
          h.instanceMatrix = im.instanceMatrix
          h.frustumCulled = false
          groups[groups.length - 1].hull = h
          scene.add(h)
        }
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), s3 = new THREE.Vector3()
    // Над водой у моста (не суша) предмет прячется нулевым размером.
    const zero = new THREE.Matrix4().makeScale(0, 0, 0)
    const write = (gr, i) => {
      const it = gr.items[i]
      m4.compose(v3.set(it.x, it.y + (o.y ? 0 : land.heightAt(it.x, it.z)), it.z), q.setFromAxisAngle(up, it.ry), s3.setScalar(o.y || land.dry(it.x, it.z) ? it.s : 0))
      // Вдали щит вместо модели: у модели нулевой размер, и наоборот.
      if (gr.farMesh) { const f = gr.far[i]; gr.im.setMatrixAt(i, f ? zero : m4); gr.farMesh.setMatrixAt(i, f ? m4 : zero); gr.farMesh.instanceMatrix.needsUpdate = true } else gr.im.setMatrixAt(i, m4)
    }
    const lodCam = { x: NaN, z: NaN }
    // Кто вдали: проверка, когда камера ушла на 0.75 м; поменявшиеся переписываются.
    const lodSplit = () => {
      const cx = camera.position.x, cz = camera.position.z
      if (Math.abs(cx - lodCam.x) < 0.75 && Math.abs(cz - lodCam.z) < 0.75) return
      lodCam.x = cx; lodCam.z = cz
      const d = LOD_TIERS[quality].far, d2 = d * d
      for (const gr of groups) {
        if (!gr.farMesh) continue
        const before = gr.far.slice()
        if (splitFar(gr.items, cx, cz, d2, gr.far)) { for (let i = 0; i < gr.items.length; i++) if (before[i] !== gr.far[i]) write(gr, i); gr.im.instanceMatrix.needsUpdate = true }
      }
    }
    lodSplit()
    for (const gr of groups) { gr.items.forEach((_, i) => write(gr, i)); gr.im.instanceMatrix.needsUpdate = true }
    shadows.add(groups)
    const api = {
      groups,
      // Камера ушла: то, что осталось позади, переезжает вперёд на 2R (и наоборот).
      update(cz, dt) {
        lodSplit()
        if (o.area) return
        for (const gr of groups) {
          let changed = false
          gr.items.forEach((it, i) => {
            let moved = false
            if (o.drift) { it.x += o.drift * dt; if (it.x > (o.spread || 90)) it.x -= (o.spread || 90) * 2; moved = true }
            if (it.z - cz > back) { it.z -= span; moved = true } else if (cz - it.z > R) { it.z += span; moved = true }
            if (moved && o.isle) it.x = isleX(it.x, it.z, it.away)
            if (moved) { write(gr, i); changed = true }
          })
          if (changed) gr.im.instanceMatrix.needsUpdate = true
        }
      },
      // Рельеф поменялся (мост с островами): все предметы заново на землю.
      refresh() { for (const gr of groups) { gr.items.forEach((_, i) => write(gr, i)); gr.im.instanceMatrix.needsUpdate = true } },
      // Слабое устройство: рисуем только часть (k от 0 до 1), остальное ждёт.
      thin(k) { for (const gr of groups) { gr.im.count = Math.max(1, Math.round(gr.items.length * Math.min(1, k))); if (gr.hull) gr.hull.count = gr.im.count; if (gr.farMesh) gr.farMesh.count = gr.im.count } },
    }
    api.thin(QUALITY[quality].density)
    sceneries.push(api)
    return api
  }
  L.scenery = (o) => scenery(o)
  // Окружение островов: место по ту же сторону от моста, пока не попадёт на сушу (8 попыток).
  function isleX(x, z, away) {
    const side = x < 0 ? -1 : 1
    for (let k = 0; k < 8 && !land.dry(x, z); k++) x = side * away()
    return x
  }
  // Материал окружения: листва карточками, рельеф камня у скал и валунов (light.tex), иначе материал стиля.
  let stoneMat = null
  function sceneryMat(g, kind) {
    if (g.userData.leafy) return parts.leafMaterial()
    if (!STONY[kind] || !(light.tex > 0) || look.pixel) return parts.materialFor(g)
    if (!stoneMat) { const t = stoneTexture(); stoneMat = t ? stoneMaterial(parts.material, t, light.tex) : parts.material }
    return stoneMat
  }
  // Облака рисует небо (look3d-sky.js). Прежний слой облаков-предметов только для панорамы
  // L.sky(path, { clouds: true }): шейдер неба она заменяет, облака поверх неё остаются этими.
  let cloudLayer = null
  const cloudsFor = look.clouds && opts.clouds !== false ? {
    get groups() {
      if (!cloudLayer) cloudLayer = scenery({ kinds: ['cloud'], count: 12, y: [20, 32], spread: 90, clear: 6, scale: [1.6, 2.6], cast: false, drift: 1.2, seed: 2 })
      return cloudLayer.groups
    },
  } : null

  // ---------- предметы и персонажи ----------
  const animated = new Set()
  const blobGeo = new THREE.PlaneGeometry(1.3, 1.3)
  let blobMat = null
  function place(obj, o) {
    if (o && o.at) obj.position.set(o.at[0] || 0, o.at[1] || 0, o.at[2] || 0)
    if (!o || o.add !== false) scene.add(obj)
    return obj
  }
  // prop('coin' | 'tree' | ...), { at: [x, y, z], size, color, text (gate), w, h, d }
  L.prop = (kind, o = {}) => {
    if (o.batch && batchable(kind, o) && !qoff('gbatch')) return batch.add(kind, o)
    const obj = parts.prop(kind, o)
    // Ветер: верхушки деревьев и кустов, полотно флага (look3d-wind.js).
    if (windy && SWAY[kind] !== undefined) obj.traverse((n) => { if (n.isMesh && !Array.isArray(n.material)) n.material = swayOf(n.material, kind, n.geometry) })
    // Ореол только ночью: днём он лишний вызов отрисовки на каждую монету.
    if (SPINNERS[kind]) { obj.userData.t = Math.random() * 6; animated.add(obj); if (look.night) fx.glow(obj, kind === 'heart' ? p.danger : kind === 'coin' ? p.gold : p.accent, kind === 'coin' ? 1.3 : 1.5) }
    if (obj.userData.lid) {
      obj.open = () => { if (!obj.userData.opening) { obj.userData.opening = 0.001; animated.add(obj); fx.burst(obj.position.clone().setY(obj.position.y + 0.8), { count: 16, colors: [p.accent, '#ffffff'], speed: 3, up: 3, shape: 'star', life: 0.8 }) } }
    }
    obj.traverse((n) => { if (n.isMesh && !n.userData.hull) n.castShadow = o.shadow !== false })
    place(obj, o)
    // Лампа фонаря (шар на высоте 2.72 в look3d-parts.js): ореол в воздухе ночью (L.lamp).
    if (kind === 'lamp' && o.add !== false) L.lamp([obj.position.x, obj.position.y + 2.72 * obj.scale.y, obj.position.z], { color: look.night ? p.accent : '#fff3c4' })
    return obj
  }
  // Пятно тени под персонажем: на low (без карты теней) оно и есть тень.
  function blobPad(size) {
    if (!blobMat) blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: QUALITY[quality].shadow ? 0.45 : 0.85, toneMapped: false })
    const b = new THREE.Mesh(blobGeo, blobMat)
    b.rotation.x = -Math.PI / 2
    b.userData.hull = true
    b.renderOrder = 1
    if (size) b.scale.setScalar(size)
    return b
  }
  // character({ kind, build, color, skin, hair, hairStyle, beard, pants, boot, helmet, horns, crown, weapon, shield, cape, angry, scale }):
  // по умолчанию человек (look3d-people.js); kind: 'human' | 'armored' (латы, шлем) | 'robot' | 'creature' (зверёк:
  // ears, tail, belly, shape 'round'); shape: 'blob' слайм. build: slim normal strong heavy small. hairStyle: short long
  // ponytail bun spiky bald. helmet: true (по эпохе сеттинга) | цвет | steel knight kettle cap hat hood visor horned.
  // Без kind звериные уши (round pointy long) или хвост дают прежнего зверька: старые игры не меняются.
  // weapon: sword axe staff blaster musket pistol rifle bow crossbow spear (look3d-hero.js).
  L.character = (o = {}) => {
    const h = buildHero(parts, o)
    if (pass && o.color && Golem.looks.ramp) pass.addColors(Golem.looks.ramp(o.color, 3))
    h.userData.anim.onShot = (name) => { if (name === 'attack') fx.slash(h) }
    const b = blobPad()
    h.add(b)
    h.userData.blob = b
    animated.add(h)
    return place(h, o)
  }
  // model([[shape, color, [sx, sy, sz], [x, y, z], [rx, ry, rz], glow], ...]): своя фигура из примитивов в стиле.
  L.model = (list, o = {}) => {
    const m = parts.mesh(list.map((a) => (Array.isArray(a) ? P(...a) : a)), { hi: o.hi })
    return place(m, o)
  }
  // mat(color): материал стиля для своих мешей; mesh(geometry, color): меш со стилем, тенью и обводкой.
  // mat({ map, normal, repeat, bump, color }) или mat(color, { ... }): с картами текстуры игры (look3d-gltf.js).
  L.mat = (color, o) => {
    const t = color && typeof color === 'object' && !color.isColor ? color : o
    const c = t === color ? t.color : color
    return t && (t.map || t.normal) ? gltf.textured(makeMat(c || '#ffffff'), t) : makeMat(c)
  }
  L.mesh = (geometry, color, o = {}) => {
    const m = new THREE.Mesh(geometry, color && color.isMaterial ? color : makeMat(color || p.scenery))
    m.castShadow = o.shadow !== false
    if (parts.hull && o.outline !== false && geometry.attributes.normal) {
      if (!geometry.attributes.onrm) geometry.setAttribute('onrm', smoothNormals(geometry.attributes.position.array, geometry.attributes.normal.array))
      const h = new THREE.Mesh(geometry, parts.hull); h.userData.hull = true; m.add(h)
    }
    return place(m, o)
  }
  L.remove = (obj) => { if (obj && obj.parent) obj.parent.remove(obj); animated.delete(obj); batch.remove(obj) }
  // vehicle({ kind: 'car' | 'kart' | 'truck' | 'bike', color, stripes, spoiler, driver, at }): колёса, руль и крен сами (look3d-ride.js).
  L.vehicle = (o = {}) => { const v = buildVehicle(parts, o); animated.add(v); return place(v, o) }
  // crowd({ count, color, kind: 'soldier' | 'knight' | 'blob', size, face, helmet, cape, weapon, foe }): сотни бойцов
  // одним InstancedMesh (look3d-crowd.js), снаряжение по эпохе сеттинга (GEAR в look3d-set.js).
  L.crowd = (o = {}) => { const c = makeCrowd(L, o); animated.add(c); return c }
  // Свои файлы игры (look3d-gltf.js). gltf(path, { height, at, rotY, style, outline, shadow, add }) -> Promise<obj>:
  // рост, тени и обводка набора, obj.play('run') / obj.stop() / obj.clips. sky(path, { rotate, fog, backdrop }) -> Promise:
  // небо и дальний фон из панорамы 2:1, туман цвета её горизонта.
  const gltf = makeGltf(L, { animated, place, blob: blobPad, shadows, sky, land, get stars() { return starField }, clouds: cloudsFor, pass, parts })
  L.gltf = (path, o) => gltf.load(path, o)
  // Для бестиария (look3d-bestiary.js): preload(path) грузит без копии, make(path, o) даёт копию загруженной
  // модели сразу (null, если её ещё нет), has(path) — загружена ли.
  L.gltf.preload = gltf.preload
  L.gltf.make = gltf.make
  L.gltf.has = gltf.has
  // animate(obj): obj.userData.tick(dt) зовётся каждый кадр, пока объект в сцене.
  L.animate = (obj) => { animated.add(obj); return obj }
  L.sky = (src, o) => gltf.sky(src, o)

  // ---------- камера ----------
  let follow = null
  const focus = new THREE.Vector3()
  // follow(obj, { view: 'back' | 'top' | 'side' | 'iso', offset: [x, y, z], look: [x, y, z], smooth: 6 }); погоня turn, speedFov, lead: look3d-chase.js
  L.follow = (target, o = {}) => {
    const v = VIEWS[o.view] || VIEWS.back, ch = target ? chase(o, follow ? follow.ch.fov0 : camera.fov) : null; if (follow && follow.ch.fovAdd) { camera.fov = follow.ch.fov0; camera.updateProjectionMatrix() }
    follow = target ? { target, off: new THREE.Vector3(...(o.offset || v.off)), look: new THREE.Vector3(...(o.look || v.look)), smooth: o.smooth || 6, x: o.xFollow !== undefined ? o.xFollow : ch.turn ? 1 : v.x, at: new THREE.Vector3(), first: true, ch, yaw: o.yaw } : null
    return L
  }
  L.focus = focus
  L.focusTarget = () => (follow ? follow.target.position : null)

  const fx = makeFx(L)
  L.fx = fx
  L.glow = fx.glow
  // Сочный отклик (оружие, +N и −N, попадания, новый уровень): look3d-juice.js, сам встаёт в кадр через fx.
  L.juice = makeJuice(L)

  // ---------- кадр ----------
  let last = 0
  const tmp = new THREE.Vector3(), chOff = new THREE.Vector3(), chLook = new THREE.Vector3()
  function step(dt) {
    if (follow) {
      const t = follow.target.position, k = follow.first ? 1 : 1 - Math.exp(-follow.smooth * dt)
      follow.ch.frame(follow, dt, chOff, chLook, camera)
      tmp.set(t.x * follow.x, t.y * 0.5, t.z).add(chOff)
      camera.position.lerp(tmp, k)
      follow.at.lerp(tmp.set(t.x * follow.x, t.y * 0.6, t.z).add(chLook), k)
      camera.lookAt(follow.at)
      focus.set(t.x, 0, t.z)
      follow.first = false
      // Туман от героя, а не от камеры: высокая или далёкая камера (вид сверху, телефон в портрете)
      // отодвигает его на столько же, иначе земля и вода у героя бледные, как в дымке.
      const push = Math.max(0, camera.position.distanceTo(t) - 7)
      if (scene.fog === fog0 && Math.abs(push - fogPush) > 0.5) { fogPush = push; fog0.near = fog[0] + push; fog0.far = fog[1] + push; camera.far = fog0.far + 12; camera.updateProjectionMatrix() }
    } else {
      camera.getWorldDirection(tmp)
      focus.copy(camera.position).addScaledVector(tmp, 10).setY(0)
    }
    const cz = camera.position.z
    sky.position.copy(camera.position)
    skyKit.update(dt)
    for (const f of followers) { if (f.userData.fixed) f.position.copy(camera.position).add(f.userData.fixed); else f.position.copy(camera.position) }
    if (ground) { ground.position.x = Math.round(camera.position.x / 8) * 8; ground.position.z = Math.round(cz / 8) * 8 }
    for (const r of roads) r.position.z = Math.round(cz / r.userData.tile) * r.userData.tile
    for (const s of sceneries) s.update(cz, dt)
    if (air) {
      const a = air.pos, cx = camera.position.x
      for (let i = 0; i < air.n; i++) {
        a[i * 3 + 1] += air.speed * dt * (air.kind === 'bubbles' ? 1 : Math.sin(i + last * 0.0007))
        a[i * 3] += Math.sin(i * 3.1 + last * 0.0005) * dt * 0.2
        if (a[i * 3 + 1] > 10) a[i * 3 + 1] = 0
        if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 10
        if (a[i * 3 + 2] - cz > 12) a[i * 3 + 2] -= 50; else if (cz - a[i * 3 + 2] > 38) a[i * 3 + 2] += 50
        if (a[i * 3] - cx > 20) a[i * 3] -= 40; else if (cx - a[i * 3] > 20) a[i * 3] += 40
      }
      air.pts.geometry.attributes.position.needsUpdate = true
    }
    for (const o of animated) {
      if (!o.parent) { animated.delete(o); continue }
      if (o.userData.anim) {
        animateHero(o, dt)
        const b = o.userData.blob
        if (b) { const hgt = Math.max(0, o.position.y - (o.ground || 0)); b.position.y = -hgt / (o.scale.y || 1) + 0.03; b.scale.setScalar(1 / (1 + hgt * 0.5)) }
      } else if (o.userData.spin) {
        o.userData.t += dt
        const inner = o.children[0]
        inner.rotation.y += o.userData.spin * dt
        inner.position.y = Math.sin(o.userData.t * 2.5) * 0.12
      } else if (o.userData.ride) driveVehicle(o, dt)
      else if (o.userData.tick) o.userData.tick(dt)
      if (o.userData.opening) {
        o.userData.opening = Math.min(1, o.userData.opening + dt * 3)
        o.userData.lid.rotation.x = -1.9 * (1 - Math.pow(1 - o.userData.opening, 3))
        if (o.userData.opening >= 1 && !o.userData.spin) animated.delete(o)
      }
    }
    // Тень следует за героем: коробка теней вокруг точки внимания, шаг сетки текселя (без дрожи).
    // L.shadeAt { x, z }: середину рамки ставит камера темы (look3d-camera.js: вид сверху, изометрия); без неё
    // рамка под камеру с юга, как раньше (6 м на север от точки внимания).
    if (sun.castShadow) {
      const sa = L.shadeAt, q = (sa ? sc.right - sc.left : 32) / sun.shadow.mapSize.x
      if (sa) tmp.set(Math.round(sa.x / q) * q, 0, Math.round(sa.z / q) * q)
      else tmp.set(Math.round(focus.x / q) * q, 0, Math.round((focus.z - (follow ? 6 : 0)) / q) * q)
      sun.target.position.copy(tmp)
      sun.position.copy(tmp).addScaledVector(lightDir, 40)
    } else {
      sun.target.position.copy(focus)
      sun.position.copy(focus).addScaledVector(lightDir, 40)
    }
    fx.update(dt)
    // Солнце для ободка света и точка внимания для травы (look3d-toon.js, общие униформы).
    toonFrame(camera, lightDir, focus, dt)
    if (follow) TOON_U.uHero.value.copy(follow.target.position)
    if (L.grass) L.grass.update(focus)
    land.update(dt, cz)
    shadows.update()
    wind.update(dt, focus, follow ? follow.target.position : null)
    reveal.update(dt)
  }

  // Качество: замер кадров один на весь набор (Golem.quality в golem-kit.js: два окна по 2 с ниже
  // 40 к/с во время игры, ровные 30 к/с экономии заряда не в счёт, бот и съёмка не в счёт).
  // look3d идёт за его ступенью; явное quality фиксирует ступень и у набора.
  function takeTier(t) { if (QUALITY[t] && t !== quality) { quality = t; applyQuality() } }
  if (autoQuality && Golem.quality && Golem.quality.onChange) Golem.quality.onChange(takeTier)

  // render: в Golem.loop вторым аргументом. Сам считает время, анимирует и рисует.
  L.render = () => {
    renderer.info.reset()
    batch.flush()
    const now = performance.now()
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now
    // Стоп-кадр и замедление (Golem.time): мир идёт медленнее, тряска и числа (fx.before) в реальном времени.
    step(Golem.time ? dt * Golem.time.scale : dt)
    const v = Golem.view || { w: innerWidth, h: innerHeight }
    fx.before(dt, v.w, v.h)
    if (pass) pass.render(scene, camera)
    else if (postOn) post.render(scene, camera)
    else renderer.render(scene, camera)
    syncVignette()
    fx.after()
  }
  L.setQuality = (q) => { if (QUALITY[q]) { quality = q; applyQuality() } return L }
  // L.warm(extra): прогрев при загрузке (look3d-warm.js; Дима 01.12: реализм «местами жёстко подвисает»).
  L.warm = makeWarm(L, renderer, scene, camera)
  // Проявление мира кругом (look3d-world.js): само на старте игры; движок зовёт L.reveal([x, z]) на новом уровне.
  const reveal = makeReveal(L, { on: opts.reveal !== false && !qoff('greveal') })
  L.reveal = (at) => reveal.start(at ? { x: at[0] || 0, z: at[1] || 0 } : null)
  // Перекраска мира сменой палитры (look3d-palette.js): цвета темы деталей, земля, отражённый свет и тени.
  L.repaint = (next) => repaintWorld(L, next)
  L.add = (obj, o) => place(obj, o || {})

  applyQuality()
  // Реализм (look3d-real.js): модуль грузится только этим играм; движок, которому стиль нужен до сборки сцены
  // (genre-fps.js), ставит его сам сразу, повторный вызов ничего не меняет.
  if (look.real && opts.real !== false) {
    import('./look3d-real.js')
      .then((m) => m.realLook(L, { time: opts.time }))
      .catch((e) => { try { console.warn('[golem-kit] look3d-real.js', e) } catch (_) {} })
  }
  Golem.look3d = Golem.look3d || look3d
  // Сцена движка для кода поверх него (js/extra.js): atmos() без аргумента берёт её.
  Golem.stage3d = L
  // Воздух и отражённый свет (look3d-atmos.js) у движков сами, пресет по сеттингу (Дима 17.12), только с постобработкой; ночью ореолы
  // фонарей (L.lamp, лампы L.prop) и мокрый пол (L.wetFloor = { y, rain }). Выкл.: look3d({ atmos: false }), atmos({ shafts: 0, bounce: 0 }), ?gatmos=0.
  L.lamps = []; L.lamp = (at, o = {}) => { const s = { at, color: o.color || null }; L.lamps.push(s); if (L.onLamp) L.onLamp(s); return L }
  if (post && opts.atmos !== false && !qoff('gatmos') && !look.pixel && !look.ps1) {
    import('./look3d-atmos.js').then((m) => { if (!L.atmosphere) m.autoAtmos(L, look, { ...opts, time: opts.time || L.time }) }).catch((e) => { try { console.warn('[golem-kit] look3d-atmos.js', e) } catch (_) {} })
  }
  return L
}

export const PROP_KINDS = Object.keys(PROPS).filter((k) => k !== 'chestLid')
export { PROPS, rng, mix, shade }
export default look3d
