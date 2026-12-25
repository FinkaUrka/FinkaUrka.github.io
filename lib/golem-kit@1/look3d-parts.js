/*
 * look3d-parts.js: материалы, детали из примитивов, предметы и персонажи для look3d.js.
 *
 * Каждый предмет склеен в одну геометрию с цветом в вершинах: один вызов отрисовки на
 * предмет и один на обводку, поэтому сцена из сотни деревьев держит 60 к/с на телефоне.
 * DOM не нужен (кроме таблички ворот): тесты гоняют модуль под node с настоящим three.
 */
import * as THREE from 'three'
import { P, mix, shade, rng, tag, SURFS } from './look3d-base.js'
import { kitOf, armsOf, gateParts, gateDress, gateTint, railParts, flagParts, towerParts, castleParts, barrelParts, crateParts } from './look3d-set.js'
import { houseParts } from './look3d-house.js'
import { RAMP_STYLES, rampTexture, RAMP_PARS, RIM_TOON, TOON_U } from './look3d-toon.js'
import { clayOf, clayShader } from './look3d-clay.js'
import { merge, slabGeo, smoothNormals } from './look3d-parts-geo.js'
import { worldShader, worldWanted } from './look3d-world.js'
import { palShader } from './look3d-palette.js'

// Цвет, случайность и деталь живут в look3d-base.js; отсюда их берут остальные модули look3d.
export { P, mix, shade, rng, tag, SURFS }

// ---------- материалы ----------

// Яркость светящихся вершин: обычные стили 1,35 своего цвета; неон 1 (Дима 09.12: в неоне ночью светящиеся шарики и
// ствол в руке уходили в белое пятно, свечение постобработки неона и так сильное).
export const GLOW_K = 1.35, NEON_GLOW_K = 1

// Блик по краю (rim) и свечение по вершинам (атрибут glow: 0 обычный цвет, 1 светится сам).
// ramp: цветная рампа ступенек сеттинга (look3d-toon.js) у мультяшных стилей; с ней и ободок со стороны солнца.
// clay: рельеф пальцев и матовость пластилина (look3d-clay.js).
// world: слои общего материала мира (look3d-world.js: отражённый свет земли, цветные тени, пена у воды);
// pal: палитра мира (look3d-palette.js), цвет вершины с клеткой pcell перекрашивается сменой палитры.
// glowK: во сколько раз светящаяся вершина ярче своего цвета (неон 1: иначе светящееся пересвечено в белое).
function patch(mat, rim, rimColor, ramp, clay, world, pal, glowK = GLOW_K) {
  mat.userData.look = { rim, rimColor, ramp, clay, world, pal, glowK }
  mat.onBeforeCompile = (sh) => {
    if (pal) palShader(sh, pal)
    if (world) worldShader(sh, !!ramp)
    sh.uniforms.uRim = { value: rim }
    sh.uniforms.uRimColor = { value: new THREE.Color(rimColor) }
    if (ramp) { sh.uniforms.uRamp = { value: ramp }; sh.uniforms.uSunView = TOON_U.uSunView }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;\nvarying float vGlow;' + (ramp ? '\nuniform vec3 uSunView;' : ''))
      .replace('#include <gradientmap_pars_fragment>', ramp ? RAMP_PARS : '#include <gradientmap_pars_fragment>')
      .replace('#include <opaque_fragment>', [
        ramp ? RIM_TOON : 'float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * uRim;',
        'outgoingLight += uRimColor * rimF;',
        'outgoingLight = mix(outgoingLight, diffuseColor.rgb * ' + glowK.toFixed(2) + ' + totalEmissiveRadiance, vGlow);',
        '#include <opaque_fragment>',
      ].join('\n'))
    if (clay) clayShader(sh, clay)
  }
  mat.customProgramCacheKey = () => 'golem-look-' + mat.type + (ramp ? '-ramp' : '') + (clay ? '-clay' : '') + (world ? '-world' : '') + (pal ? '-pal' : '') + (glowK !== GLOW_K ? '-g' + glowK.toFixed(2) : '')
  return mat
}

let gradient = null
function toonRamp(bands) {
  if (gradient && gradient.userData.bands === bands) return gradient
  const data = bands === 2 ? [90, 255] : [70, 170, 255]
  gradient = new THREE.DataTexture(new Uint8Array(data), data.length, 1, THREE.RedFormat)
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  gradient.userData.bands = bands
  return gradient
}

// Материал стиля. color задан: обычный материал этого цвета (для своих мешей игры), иначе цвет из вершин.
// look.world (ставит look3d.js мультяшным стилям): слои общего материала мира; o.pal: палитра мира у цвета из вершин.
export function styleMaterial(look, color, o2 = {}) {
  const o = color ? { color: new THREE.Color(color) } : { vertexColors: true }
  let m
  // Мультяшные стили: цветная рампа сеттинга вместо серой (look3d-toon.js); пиксель и ретро по-прежнему серая.
  const ramp = look.mat === 'toon' && RAMP_STYLES[look.style] && !look.pixel && look.palette ? rampTexture(look) : null
  const clay = look.clay ? clayOf(look) : null
  if (look.mat === 'toon') m = new THREE.MeshToonMaterial({ ...o, gradientMap: ramp ? null : toonRamp(look.bands || 3) })
  else if (look.mat === 'flat') m = new THREE.MeshLambertMaterial({ ...o, flatShading: true })
  else if (look.mat === 'neon') m = new THREE.MeshLambertMaterial({ ...o })
  // Пластилин (look3d-clay.js): матовый, без металла; рельеф пальцев и комки добавляет patch.
  else if (look.mat === 'clay') m = new THREE.MeshStandardMaterial({ ...o, roughness: 0.94, metalness: 0 })
  // Реализм (look3d-real.js): PBR, карты поверхностей и отражения окружения добавляет модуль стиля.
  // Цвет приглушён, как палитра стиля (тот же тон, меньше насыщенности): игрушечно-яркие модели в ночном тумане чужие.
  else if (look.mat === 'pbr') { if (o.color) { const hsl = o.color.getHSL({}); o.color.setHSL(hsl.h, hsl.s * 0.72, hsl.l * 0.92) } m = new THREE.MeshStandardMaterial({ ...o, roughness: 0.8, metalness: 0.04 }) }
  else m = new THREE.MeshLambertMaterial(o)
  const p = look.palette
  const rimColor = look.mat === 'neon' ? p.glow : mix(p.sun, p.sky, 0.35)
  return patch(m, look.rim || 0, rimColor, ramp, clay, !!(look.world && worldWanted(look)), color ? null : o2.pal || null, look.mat === 'neon' ? NEON_GLOW_K : GLOW_K)
}

// Копия материала со своими настройками (вспышка одного предмета): onBeforeCompile clone() не копирует.
export function ownMaterial(mat) {
  // Материал с текстурами библиотеки (look3d-texlib.js) копирует себя сам, с теми же картами.
  if (mat.userData.own) return mat.userData.own()
  const m = mat.clone()
  const l = mat.userData.look
  return l ? patch(m, l.rim, l.rimColor, l.ramp, l.clay, l.world, l.pal, l.glowK) : m
}

// Обводка «вывернутой оболочкой»: задние грани, раздутые по сглаженной нормали onrm.
export function hullMaterial(color, width) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.BackSide, toneMapped: false })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uW = { value: width }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 onrm;\nuniform float uW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += onrm * uW;')
  }
  m.customProgramCacheKey = () => 'golem-hull'
  m.userData.width = width
  return m
}

// ---------- примитивы и склейка: look3d-parts-geo.js ----------
export { merge, slabGeo, smoothNormals }

// ---------- предметы ----------

const FLOWERS = ['#ffffff', '#ff8fb8', '#ffd84a', '#b49cff', '#ff7a6b']

// Каждый предмет: (палитра, случайность, опции) -> детали. Единица длины: рост героя около 1.3.
export const PROPS = {
  tree: (c) => [
    P('cyl', c.wood, [0.2, 0.75, 0.2], [0, 0.75, 0]),
    P('ball', c.leaf, [1.05, 0.95, 1.05], [0, 2.05, 0]),
    P('ball', shade(c.leaf, -0.14), [0.78, 0.7, 0.78], [0.62, 1.68, 0.25]),
    P('ball', shade(c.leaf, 0.1), [0.72, 0.66, 0.72], [-0.56, 1.78, -0.3]),
    P('ball', shade(c.leaf, 0.16), [0.6, 0.55, 0.6], [0.12, 2.72, -0.1]),
  ],
  pine: (c) => {
    const g = shade(c.leaf, -0.16)
    return [
      P('cyl', c.wood, [0.17, 0.5, 0.17], [0, 0.5, 0]),
      P('cone', g, [1.25, 0.8, 1.25], [0, 1.55, 0]),
      P('cone', shade(g, 0.1), [1.0, 0.7, 1.0], [0, 2.3, 0]),
      P('cone', shade(g, 0.2), [0.7, 0.6, 0.7], [0, 3.0, 0]),
    ]
  },
  bush: (c) => [
    P('ball', shade(c.leaf, 0.06), [0.62, 0.5, 0.62], [0, 0.42, 0]),
    P('ball', shade(c.leaf, -0.06), [0.46, 0.4, 0.46], [0.5, 0.32, 0.1]),
    P('ball', shade(c.leaf, 0.16), [0.42, 0.36, 0.42], [-0.42, 0.32, -0.12]),
  ],
  rock: (c, r) => [
    P('rock', c.rock, [0.75, 0.55, 0.65], [0, 0.32, 0], [0, r() * 3, 0]),
    P('rock', shade(c.rock, 0.1), [0.38, 0.3, 0.36], [0.62, 0.18, 0.2], [0, r() * 3, 0]),
  ],
  flower: (c, r) => {
    const out = []
    for (let i = 0; i < 3; i++) {
      const x = (r() - 0.5) * 0.6, z = (r() - 0.5) * 0.6, h = 0.25 + r() * 0.15, col = FLOWERS[Math.floor(r() * FLOWERS.length)]
      out.push(P('cyl', shade(c.leaf, -0.1), [0.025, h, 0.025], [x, h, z]), P('ball', col, [0.11, 0.09, 0.11], [x, h * 2 + 0.04, z]), P('ball', '#ffd84a', [0.05, 0.05, 0.05], [x, h * 2 + 0.08, z], null, 0.3))
    }
    return out
  },
  grass: (c, r) => {
    const g = mix(c.ground, c.leaf, 0.4), out = []
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + r()
      out.push(P('cone', shade(g, (r() - 0.5) * 0.2), [0.05, 0.2 + r() * 0.12, 0.05], [Math.cos(a) * 0.08, 0.18, Math.sin(a) * 0.08], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]))
    }
    return out
  },
  mushroom: (c, r) => {
    const cap = r() < 0.5 ? c.danger : c.scenery
    return [
      P('cyl', '#f4e7cf', [0.16, 0.32, 0.16], [0, 0.32, 0]),
      P('dome', cap, [0.58, 0.46, 0.58], [0, 0.58, 0]),
      P('ball', '#ffffff', [0.09, 0.06, 0.09], [0.22, 0.92, 0.1]),
      P('ball', '#ffffff', [0.08, 0.05, 0.08], [-0.2, 0.86, -0.22]),
      P('ball', '#ffffff', [0.07, 0.05, 0.07], [0.05, 1.0, -0.12]),
    ]
  },
  crystal: (c, r) => [
    P('oct', c.scenery, [0.3, 0.9, 0.3], [0, 0.8, 0], [0, r(), 0.1], 0.55),
    P('oct', mix(c.scenery, c.accent, 0.4), [0.2, 0.55, 0.2], [0.3, 0.5, 0.1], [0, r(), -0.5], 0.55),
    P('oct', shade(c.scenery, 0.2), [0.18, 0.5, 0.18], [-0.25, 0.45, -0.1], [0.3, r(), 0.5], 0.55),
    P('rock', c.rock, [0.4, 0.2, 0.4], [0, 0.1, 0]),
  ],
  // Башня, замок, флаг, перила, ворота, бочка и ящик берут вид сеттинга (o.kit, look3d-set.js).
  tower: (c, r, o) => {
    if (o && o.kit) return towerParts(o.kit.tower, c)
    const roof = mix(c.sky, '#2a3f9e', 0.55), out = [
      P('cyl', c.rock, [0.9, 1.6, 0.9], [0, 1.6, 0]),
      P('cyl', shade(c.rock, 0.08), [1.05, 0.2, 1.05], [0, 3.25, 0]),
      P('cone', roof, [1.15, 0.85, 1.15], [0, 4.3, 0]),
      P('cyl', c.wood, [0.03, 0.4, 0.03], [0, 5.5, 0]),
      P('flat', c.danger, [0.28, 0.14, 0.02], [0.28, 5.7, 0]),
      P('box', '#3a2a35', [0.14, 0.24, 0.06], [0, 2.2, -0.88]),
    ]
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; out.push(P('flat', shade(c.rock, 0.12), [0.18, 0.16, 0.18], [Math.cos(a) * 0.95, 3.55, Math.sin(a) * 0.95], [0, -a, 0])) }
    return out
  },
  // Дом с чёткими гранями (look3d-house.js): цоколь, первый этаж, окна в нишах, парапет и мелочи на крыше.
  // o.h половина высоты, тип (жилой, офис, кирпичный) по сеттингу и случаю, ночью огни выборочно.
  building: (c, r, o) => houseParts(c, r, o),
  lamp: (c, r, o) => [
    P('cyl', '#3a3f4f', [0.06, 1.3, 0.06], [0, 1.3, 0]),
    P('cyl', '#3a3f4f', [0.14, 0.08, 0.14], [0, 0.08, 0]),
    P('ball', o.night ? c.accent : '#fff3c4', [0.18, 0.18, 0.18], [0, 2.72, 0], null, 1),
  ],
  castle: (c, r, o) => castleParts(o && o.kit ? o.kit.tower : 'castle', c, r),
  crate: (c, r, o) => {
    if (o && o.kit) return crateParts(o.kit.crate, c)
    const w = mix(c.wood, '#f1d3a0', 0.35), f = shade(c.wood, -0.1)
    return [
      P('box', w, [0.5, 0.5, 0.5], [0, 0.5, 0]),
      P('flat', f, [0.52, 0.06, 0.52], [0, 0.92, 0]), P('flat', f, [0.52, 0.06, 0.52], [0, 0.08, 0]),
      P('flat', f, [0.06, 0.45, 0.52], [-0.46, 0.5, 0]), P('flat', f, [0.06, 0.45, 0.52], [0.46, 0.5, 0]),
      P('flat', f, [0.06, 0.6, 0.53], [0, 0.5, 0], [0.785, 0, 0]),
    ]
  },
  palm: (c) => {
    const out = []
    for (let i = 0; i < 6; i++) out.push(P('cyl', i % 2 ? c.wood : shade(c.wood, 0.12), [0.15 - i * 0.012, 0.3, 0.15 - i * 0.012], [Math.pow(i, 1.5) * 0.05, 0.3 + i * 0.58, 0], [0, 0, -i * 0.04]))
    const top = [Math.pow(6, 1.5) * 0.05, 3.55, 0]
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      out.push(P('ball', i % 2 ? c.leaf : shade(c.leaf, -0.12), [0.95, 0.06, 0.22], [top[0] + Math.cos(a) * 0.8, top[1] - 0.15, Math.sin(a) * 0.8], [0, -a, -0.38]))
    }
    out.push(P('ball', shade(c.wood, -0.25), [0.13, 0.13, 0.13], [top[0] + 0.12, top[1] - 0.2, 0.08]), P('ball', shade(c.wood, -0.25), [0.12, 0.12, 0.12], [top[0] - 0.1, top[1] - 0.22, -0.1]))
    return out
  },
  coral: (c, r, o) => {
    const cols = [c.scenery, mix(c.scenery, c.accent, 0.45), mix(c.scenery, c.danger, 0.5)], col = cols[o.v === undefined ? Math.floor(r() * 3) : o.v % 3], out = [P('ball', shade(col, -0.1), [0.35, 0.22, 0.35], [0, 0.15, 0])]
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + r(), t = 0.35 + r() * 0.3, h = 0.4 + r() * 0.5
      out.push(P('cyl', col, [0.09, h, 0.09], [Math.cos(a) * t * 0.6, h + 0.1, Math.sin(a) * t * 0.6], [Math.sin(a) * t, 0, -Math.cos(a) * t]))
      out.push(P('ball', shade(col, 0.2), [0.13, 0.13, 0.13], [Math.cos(a) * t * 1.35, h * 2 + 0.1, Math.sin(a) * t * 1.35]))
    }
    return out
  },
  seaweed: (c, r) => {
    const out = []
    for (let k = 0; k < 2; k++) {
      const ox = (k - 0.5) * 0.35
      for (let i = 0; i < 6; i++) out.push(P('ball', shade(c.leaf, i * 0.04), [0.13, 0.34, 0.06], [ox + Math.sin(i * 1.3 + k) * 0.1, 0.3 + i * 0.55, 0], [0, 0, Math.sin(i + k) * 0.25]))
    }
    return out
  },
  shell: (c, r) => {
    const col = r() < 0.5 ? mix(c.accent, c.danger, 0.4) : c.danger, out = [P('ball', shade(col, 0.1), [0.12, 0.08, 0.12], [0, 0.07, 0])]
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; out.push(P('cone', col, [0.11, 0.2, 0.05], [Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2], [Math.PI / 2, 0, a - Math.PI / 2])) }
    return out
  },
  crater: (c) => [
    P('torus', shade(c.rock, 0.12), [1.1, 1.1, 0.9], [0, 0.05, 0], [Math.PI / 2, 0, 0]),
    P('cyl', shade(c.ground, -0.25), [1.05, 0.02, 1.05], [0, 0.02, 0]),
  ],
  cloud: (c, r, o) => {
    const w = o.night ? mix(c.sky, '#ffffff', 0.35) : '#ffffff', g = o.night ? 0.2 : 0.45
    return [
      P('ball', w, [1.5, 1.0, 1.2], [0, 0, 0], null, g),
      P('ball', w, [1.05, 0.85, 1.0], [1.4, -0.15, 0.1], null, g),
      P('ball', w, [1.15, 0.9, 1.0], [-1.3, -0.1, 0.2], null, g),
      P('ball', shade(w, -0.04), [0.95, 0.85, 0.9], [0.45, 0.62, 0.2], null, g),
    ]
  },
  // ---- пустыня и каньон ----
  // Скала из гранёных слоёв разного цвета: v чётный высокий шпиль, нечётный широкая столовая гора.
  mesa: (c, r, o) => {
    const tall = !((o.v || 0) % 2), out = []
    const bands = [c.rock, shade(c.rock, -0.13), mix(c.rock, c.ground, 0.4), shade(c.rock, 0.07), mix(c.rock, c.danger, 0.15)]
    let y = 0, rad = tall ? 2.4 : 4.6
    const n = tall ? 6 : 4
    for (let i = 0; i < n; i++) {
      const h = (tall ? 2.1 : 1.5) + r() * 1.2
      out.push(P(slabGeo(r, 7 + Math.floor(r() * 3), tall ? 0.86 : 0.93), bands[i % bands.length], [rad, h / 2 + 0.06, rad * (0.8 + r() * 0.3)], [(r() - 0.5) * 0.35 * rad, y + h / 2, (r() - 0.5) * 0.3 * rad], [0, r() * 6, 0]))
      y += h; rad *= tall ? 0.8 + r() * 0.08 : 0.9
    }
    return out
  },
  drygrass: (c, r) => {
    const straw = mix(c.path, '#f6e7b9', 0.4), out = []
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, d = r() * 0.2, h = 0.3 + r() * 0.42
      out.push(P('cone', shade(straw, (r() - 0.5) * 0.28), [0.035, h, 0.035], [Math.cos(a) * d, h, Math.sin(a) * d], [Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32]))
    }
    return out
  },
  cactus: (c, r) => {
    const g = c.leaf, h = 0.9 + r() * 0.5, out = [P('cyl', g, [0.2, h, 0.2], [0, h, 0]), P('ball', shade(g, 0.08), [0.2, 0.2, 0.2], [0, h * 2, 0])]
    for (const s of [-1, 1]) {
      if (r() < 0.25) continue
      const y = h * (0.7 + r() * 0.5), l = 0.28 + r() * 0.22
      out.push(P('cyl', g, [0.13, 0.2, 0.13], [s * 0.3, y, 0], [0, 0, Math.PI / 2]), P('cyl', shade(g, -0.05), [0.13, l, 0.13], [s * 0.48, y + l, 0]), P('ball', shade(g, 0.1), [0.13, 0.13, 0.13], [s * 0.48, y + l * 2, 0]))
    }
    return out
  },
  acacia: (c, r) => {
    const w = shade(c.wood, -0.1), lf = mix(c.leaf, '#4f6b2a', 0.3)
    return [
      P('cyl', w, [0.1, 0.85, 0.1], [0.08, 0.85, 0], [0, 0, -0.1]),
      P('cyl', w, [0.07, 0.5, 0.07], [-0.22, 2.0, 0], [0, 0, 0.62]),
      P('cyl', w, [0.07, 0.5, 0.07], [0.42, 2.0, 0.1], [0.1, 0, -0.55]),
      P('ball', lf, [1.5, 0.24, 1.2], [0.05, 2.5, 0]),
      P('ball', shade(lf, 0.12), [0.9, 0.2, 0.8], [-0.75, 2.42, 0.2]),
      P('ball', shade(lf, -0.08), [0.85, 0.2, 0.75], [0.8, 2.36, -0.2]),
    ]
  },
  // ---- трасса: отбойник на 4 единицы вдоль z и табличка поворота ----
  rail: (c, r, o) => {
    const own = o && o.kit && railParts(o.kit.rail, c)
    if (own) return own
    const m = '#d3d8e0', out = [P('box', m, [0.05, 0.14, 2.0], [0, 0.62, 0]), P('flat', shade(m, -0.2), [0.06, 0.03, 2.0], [0, 0.49, 0])]
    for (const z of [-1.33, 0, 1.33]) out.push(P('box', '#7d8492', [0.06, 0.3, 0.06], [0.1, 0.3, z]))
    return out
  },
  sign: (c) => {
    const out = [P('cyl', '#8a909c', [0.05, 0.75, 0.05], [0, 0.75, 0]), P('box', c.danger, [0.64, 0.32, 0.04], [0, 1.72, 0])]
    for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) out.push(P('flat', '#ffffff', [0.035, 0.15, 0.06], [k * 0.36, 1.72 + s * 0.1, 0], [0, 0, -s * 0.65], 0.2))
    return out
  },
  // ---- игровые предметы ----
  coin: (c) => [
    P('cyl', c.gold, [0.36, 0.06, 0.36], [0, 0, 0], [Math.PI / 2, 0, 0], 0.25),
    P('cyl', shade(c.gold, 0.3), [0.25, 0.075, 0.25], [0, 0, 0], [Math.PI / 2, 0, 0], 0.35),
    P('flat', shade(c.gold, -0.15), [0.05, 0.15, 0.08], [0, 0, 0], null, 0.2),
  ],
  gem: (c) => [P('oct', mix(c.scenery, c.accent, 0.3), [0.3, 0.42, 0.3], [0, 0, 0], null, 0.4), P('oct', '#ffffff', [0.1, 0.14, 0.1], [-0.09, 0.12, -0.17], null, 0.8)],
  heart: (c) => [
    P('ball', c.danger, [0.2, 0.2, 0.17], [-0.13, 0.08, 0], null, 0.2),
    P('ball', c.danger, [0.2, 0.2, 0.17], [0.13, 0.08, 0], null, 0.2),
    P('cone', c.danger, [0.29, 0.2, 0.17], [0, -0.16, 0], [0, 0, Math.PI], 0.2),
    P('ball', '#ffffff', [0.06, 0.05, 0.03], [-0.17, 0.18, -0.15], null, 0.9),
  ],
  star: (c) => [P('star', c.gold, [0.42, 0.42, 0.42], [0, 0, 0], null, 0.3)],
  chest: (c) => {
    const w = c.wood, g = c.gold
    return [
      P('box', w, [0.55, 0.3, 0.38], [0, 0.3, 0]),
      P('flat', g, [0.06, 0.31, 0.39], [-0.38, 0.3, 0]), P('flat', g, [0.06, 0.31, 0.39], [0.38, 0.3, 0]),
      P('flat', shade(w, -0.2), [0.56, 0.04, 0.39], [0, 0.58, 0]),
    ]
  },
  chestLid: (c) => [
    P('half', shade(c.wood, 0.1), [0.38, 0.55, 0.38], [0, 0, 0.38], [0, 0, Math.PI / 2]),
    P('flat', c.gold, [0.06, 0.38, 0.39], [-0.38, 0.19, 0.38]), P('flat', c.gold, [0.06, 0.38, 0.39], [0.38, 0.19, 0.38]),
    P('box', c.gold, [0.08, 0.1, 0.04], [0, 0, 0], null, 0.3),
  ],
  spikes: (c) => {
    const out = [P('box', shade(c.rock, -0.25), [0.6, 0.06, 0.6], [0, 0.06, 0])]
    for (const [x, z] of [[0, 0], [-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]]) out.push(P('cone', '#d6dde8', [0.13, 0.28, 0.13], [x, 0.38, z]), P('cone', c.danger, [0.05, 0.09, 0.05], [x, 0.6, z], null, 0.3))
    return out
  },
  log: (c) => [
    P('cyl', c.wood, [0.32, 1.1, 0.32], [0, 0.32, 0], [0, 0, Math.PI / 2]),
    P('cyl', mix(c.wood, '#f3d9a8', 0.6), [0.27, 0.02, 0.27], [-1.1, 0.32, 0], [0, 0, Math.PI / 2]),
    P('cyl', mix(c.wood, '#f3d9a8', 0.6), [0.27, 0.02, 0.27], [1.1, 0.32, 0], [0, 0, Math.PI / 2]),
  ],
  barrier: (c) => {
    const out = [P('box', '#e9ecf2', [0.08, 0.5, 0.08], [-0.95, 0.5, 0]), P('box', '#e9ecf2', [0.08, 0.5, 0.08], [0.95, 0.5, 0])]
    for (let i = 0; i < 5; i++) out.push(P('flat', i % 2 ? '#ffffff' : c.danger, [0.21, 0.13, 0.06], [-0.84 + i * 0.42, 0.78, 0]))
    return out
  },
  flag: (c, r, o) => (o && o.kit && flagParts(o.kit.flag, c, o.color)) || [
    P('cyl', '#e9ecf2', [0.04, 1.1, 0.04], [0, 1.1, 0]),
    P('ball', c.accent, [0.08, 0.08, 0.08], [0, 2.25, 0], null, 0.3),
    P('flat', c.danger, [0.35, 0.22, 0.02], [0.37, 1.95, 0]),
  ],
  // Каменное основание платформы и стена: кладка библиотеки текстур (поверхность wall), верх платформы без неё.
  platform: (c, r, o) => {
    const w = (o.w || 3) / 2, d = (o.d || 3) / 2
    return [...tag([P('box', c.rock, [w, 0.3, d], [0, -0.3, 0])], 'wall'), P('box', c.ground, [w + 0.02, 0.12, d + 0.02], [0, -0.06, 0])]
  },
  wall: (c, r, o) => {
    const w = (o.w || 2) / 2, h = (o.h || 2.4) / 2, d = (o.d || 2) / 2
    return tag([P('box', c.rock, [w, h, d], [0, h, 0]), P('flat', shade(c.rock, 0.12), [w + 0.04, 0.08, d + 0.04], [0, h * 2, 0])], 'wall')
  },
  gate: (c, r, o) => {
    const own = o.kit && gateParts(o.kit.gate, c, o)
    if (own) return own
    if (o.tone) return toneGate(o)
    const w = (o.w || 6) / 2, out = []
    for (const s of [-1, 1]) out.push(P('box', c.danger, [0.26, 1.9, 0.26], [s * w, 1.9, 0]), P('cyl', shade(c.danger, -0.2), [0.34, 0.12, 0.34], [s * w, 0.12, 0]))
    out.push(P('box', c.danger, [w + 0.35, 0.22, 0.3], [0, 3.85, 0]), P('box', c.wood, [Math.min(w - 0.3, 2.2), 0.42, 0.06], [0, 3.15, 0]))
    const n = Math.round(w * 2.4)
    for (let i = 0; i <= n; i++) out.push(P('ball', c.accent, [0.09, 0.09, 0.09], [-w - 0.2 + (i * (w + 0.2) * 2) / n, 3.85, -0.32], null, 1))
    return out
  },
  // Бочка с числом прочности спереди (text) и предметом сверху (item: gun, gem, heart...).
  barrel: (c, r, o) => {
    const own = o && o.kit && barrelParts(o.kit.barrel, c)
    if (own) return own
    const w = mix(c.wood, '#c98a4b', 0.35), band = '#4a4f5c'
    // Клёпки дерево, обручи металл (библиотека текстур, look3d-texlib.js).
    return tag([
      P('cyl', w, [0.42, 0.5, 0.42], [0, 0.5, 0]), P('cyl', shade(w, 0.08), [0.46, 0.3, 0.46], [0, 0.5, 0]),
      ...tag([P('cyl', band, [0.455, 0.035, 0.455], [0, 0.17, 0]), P('cyl', band, [0.455, 0.035, 0.455], [0, 0.83, 0])], 'metal'),
      P('cyl', shade(w, -0.18), [0.36, 0.02, 0.36], [0, 1.0, 0]),
    ], 'wood')
  },
  gun: (c) => {
    const b = '#4f8cff', d = '#2b2f3a'
    return [
      P('box', b, [0.36, 0.09, 0.07], [0, 0, 0]), P('box', shade(b, -0.2), [0.2, 0.05, 0.075], [0.05, 0.1, 0]),
      P('cyl', d, [0.035, 0.22, 0.035], [0.56, 0.02, 0], [0, 0, Math.PI / 2]), P('cyl', c.accent, [0.045, 0.03, 0.045], [0.79, 0.02, 0], [0, 0, Math.PI / 2], 0.8),
      P('box', d, [0.13, 0.08, 0.06], [-0.46, -0.02, 0]), P('box', d, [0.04, 0.1, 0.05], [-0.12, -0.16, 0], [0, 0, 0.3]),
      P('box', shade(b, -0.3), [0.05, 0.12, 0.05], [0.12, -0.17, 0]), P('cyl', d, [0.035, 0.12, 0.035], [0.02, 0.17, 0], [0, 0, Math.PI / 2]),
    ]
  },
  // Оружие эпохи на бочке (item: 'gun' по сеттингу, GEAR.arms в look3d-set.js); ствол к +x, как у gun.
  musket: (c) => {
    const w = mix(c.wood, '#8a5a34', 0.5), d = '#3a3f4c'
    return [
      P('box', w, [0.42, 0.06, 0.06], [-0.1, 0, 0]), P('box', w, [0.16, 0.1, 0.065], [-0.58, -0.05, 0], [0, 0, 0.18]),
      P('cyl', d, [0.035, 0.46, 0.035], [0.62, 0.04, 0], [0, 0, Math.PI / 2]), P('box', '#bcc6d8', [0.06, 0.05, 0.075], [-0.12, 0.08, 0], null, 0.1),
      P('cyl', c.accent, [0.045, 0.025, 0.045], [1.06, 0.04, 0], [0, 0, Math.PI / 2], 0.6),
    ]
  },
  bow: (c) => {
    const w = mix(c.wood, '#8a5a34', 0.5)
    return [
      P('cyl', w, [0.035, 0.4, 0.035], [0.1, 0.36, 0], [0, 0, 0.3]), P('cyl', w, [0.035, 0.4, 0.035], [0.1, -0.36, 0], [0, 0, -0.3]),
      P('box', '#4a3326', [0.05, 0.1, 0.05], [0.2, 0, 0]), P('cyl', '#f1e6cc', [0.012, 0.74, 0.012], [-0.02, 0, 0]),
      P('cyl', '#e8d2a8', [0.02, 0.45, 0.02], [0.2, 0, 0], [0, 0, Math.PI / 2]), P('cone', c.accent, [0.05, 0.09, 0.05], [0.7, 0, 0], [0, 0, -Math.PI / 2], 0.6),
    ]
  },
  blaster: (c) => {
    const b = '#e9ecf2', d = '#3d4357'
    return [
      P('box', b, [0.3, 0.11, 0.08], [0, 0, 0]), P('box', d, [0.08, 0.14, 0.06], [-0.12, -0.18, 0], [0, 0, 0.25]),
      P('cyl', d, [0.06, 0.12, 0.06], [0.4, 0.01, 0], [0, 0, Math.PI / 2]), P('cyl', c.accent, [0.075, 0.03, 0.075], [0.54, 0.01, 0], [0, 0, Math.PI / 2], 1),
      P('box', c.accent, [0.18, 0.02, 0.085], [0, 0.07, 0], null, 1),
    ]
  },
  harpoon: (c) => {
    const d = '#3a5068'
    return [
      P('box', d, [0.3, 0.07, 0.06], [-0.2, 0, 0]), P('box', d, [0.05, 0.12, 0.05], [-0.25, -0.15, 0], [0, 0, 0.25]),
      P('cyl', '#c3cbd8', [0.022, 0.55, 0.022], [0.4, 0.06, 0], [0, 0, Math.PI / 2]), P('cone', c.accent, [0.06, 0.12, 0.06], [1.05, 0.06, 0], [0, 0, -Math.PI / 2], 0.5),
    ]
  },
}

// Ворота-формула: рамка тона (good синяя, bad красная); полупрозрачная панель и число добавляет prop().
const TONES = { good: '#3a8dff', bad: '#ff4a4a' }
function toneGate(o) {
  const w = (o.w || 2.6) / 2, col = o.color || TONES[o.tone] || TONES.good, fr = shade(col, -0.22), cap = mix(col, '#ffffff', 0.35)
  const out = [P('box', fr, [w, 0.065, 0.07], [0, 1.6, 0]), P('box', fr, [w, 0.05, 0.06], [0, 0.32, 0])]
  for (const s of [-1, 1]) out.push(P('box', fr, [0.085, 0.86, 0.085], [s * w, 0.86, 0]), P('ball', cap, [0.13, 0.13, 0.13], [s * w, 1.78, 0], null, 0.3), P('cyl', shade(fr, -0.2), [0.15, 0.05, 0.15], [s * w, 0.05, 0]))
  return out
}

// Надпись на холсте (число на воротах, бочке, ящике): белая с тёмной обводкой, setText перерисовывает.
function labelMesh(text, w, h, o = {}) {
  const d = typeof document !== 'undefined' && document.createElement ? document : null
  if (!d) return null
  const cv = d.createElement('canvas')
  cv.width = 256; cv.height = Math.max(32, Math.round((256 * h) / w))
  const x = cv.getContext('2d')
  if (!x) return null
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  let last = null
  // Тот же текст не перерисовывается: setText(n) можно звать каждый кадр.
  const draw = (t) => {
    const s = String(t == null ? '' : t).slice(0, 8)
    if (s === last) return
    last = s
    x.clearRect(0, 0, cv.width, cv.height)
    let f = cv.height * 0.8
    x.font = '900 ' + f + 'px "Arial Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif'
    const mw = x.measureText ? x.measureText(s).width : 0
    if (mw > cv.width * 0.88) { f *= (cv.width * 0.88) / mw; x.font = '900 ' + f + 'px "Arial Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif' }
    x.textAlign = 'center'; x.textBaseline = 'middle'
    x.lineJoin = 'round'; x.lineWidth = f * 0.16; x.strokeStyle = o.stroke || '#1d2233'; x.strokeText(s, cv.width / 2, cv.height * 0.54)
    x.fillStyle = o.fill || '#ffffff'; x.fillText(s, cv.width / 2, cv.height * 0.54)
    tex.needsUpdate = true
  }
  draw(text)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }))
  m.userData.hull = true
  m.userData.setText = draw
  m.renderOrder = 3
  m.raycast = () => {}
  return m
}

// Предметы, которые крутятся сами (монеты и подарки).
export const SPIN = { coin: 2.6, gem: 1.8, heart: 2, star: 2.2 }
// Высота и наклон предмета над бочкой: оружие лежит ниже и наискосок, лук стоит над крышкой.
const ON_BARREL = { gun: [1.28, 0.25], musket: [1.28, 0.25], blaster: [1.28, 0.25], harpoon: [1.28, 0.25], bow: [1.82, 0] }

// Табличка ворот: текст на холсте, если есть document. at: { y, z, half } места у ворот вида
// сеттинга (лицом к игроку, +z), без него прежнее место под перекладиной.
function signMesh(text, c, w, at) {
  const d = typeof document !== 'undefined' && document.createElement ? document : null
  if (!d || !text) return null
  const cv = d.createElement('canvas')
  cv.width = 512; cv.height = 96
  const x = cv.getContext('2d')
  if (!x) return null
  x.fillStyle = mix(c.wood, '#000000', 0.15); x.fillRect(0, 0, 512, 96)
  x.font = '900 64px "Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.lineWidth = 10; x.strokeStyle = '#2a1a10'; x.strokeText(String(text).slice(0, 18), 256, 52)
  x.fillStyle = '#fff6dc'; x.fillText(String(text).slice(0, 18), 256, 52)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const ww = Math.min((at ? at.half : w) - 0.3, 2.2) * 2
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, ww * 96 / 512 * 2.2 > 0.84 ? 0.84 : ww * 96 / 512 * 2.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))
  // Лицом к игроку (+z): раннеры бегут к -z, камера сзади.
  m.position.set(0, at ? at.y : 3.15, at ? at.z : 0.07)
  return m
}

// Цветная панель ворот: прямоугольник или арка по кривой (look3d-set.js gateDress).
function panelMesh(pn, col) {
  let g
  if (pn.arch) {
    const sh = new THREE.Shape()
    sh.moveTo(-pn.a, pn.y0)
    for (const [x, y] of pn.arch) sh.lineTo(x, y)
    sh.lineTo(pn.a, pn.y0)
    g = new THREE.ShapeGeometry(sh)
  } else g = new THREE.PlaneGeometry(pn.a * 2, pn.y1 - pn.y0).translate(0, (pn.y0 + pn.y1) / 2, 0)
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: mix(col, '#ffffff', 0.15), transparent: true, opacity: pn.opacity, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color(col), emissiveIntensity: pn.glow }))
  m.userData.hull = true; m.renderOrder = 2
  return m
}

// ---------- набор деталей одного вида ----------

export function makeParts(look, opts = {}) {
  const c = { ...look.palette }
  c.leaf = c.leaf || c.scenery
  const geo = look.geo || 'smooth'
  const ao = look.mat === 'neon' ? 0 : look.geo === 'box' ? 0.3 : 0.2
  // Палитра мира (look3d-palette.js, передаёт look3d.js): склейки кладут клетку цвета детали в pcell.
  const pal = opts.palette || null
  const cells = pal ? pal.cellOf : undefined
  const mat = styleMaterial(look, null, { pal })
  const ink = look.mat === 'neon' ? c.glow : c.ink
  const hull = look.outline ? hullMaterial(ink, look.outline) : null
  const hullChar = look.outline ? hullMaterial(ink, look.outline * 0.75) : null
  if (look.mat === 'neon') for (const k of ['ground', 'path', 'scenery', 'rock', 'wood', 'leaf']) c[k] = shade(c[k], -0.35)
  const seedBase = opts.seed || 1
  // Листва карточками (look3d-leaf.js, передаёт look3d.js): { tree, bush, material(base), solid }.
  const leafy = opts.leafy || null
  let leafMat = null
  const leafMaterial = () => leafMat || (leafMat = leafy.material(mat))
  const kindFn = (kind) => (leafy && leafy[kind]) || PROPS[kind]
  // Вид деталей сеттинга (look3d-set.js): ворота, перила, флаги, башни, бочки и ящики.
  const kit = opts.kit || kitOf(look)

  // Склейка; с карточками листвы ещё uv, материал листвы и обводка только ствола (hullGeo).
  // Детали с ink (дом, look3d-house.js): обводка своей склейкой только из них, остальное в ней не рисуется вовсе.
  function build(pieces, o = {}) {
    if (!leafy || !pieces.some((p) => p.card)) {
      const g = merge(pieces, { geo, ao: o.ao === undefined ? ao : o.ao, hi: o.hi, cells })
      if (hull && pieces.some((p) => p.ink !== undefined)) { const ink = pieces.filter((p) => p.ink); if (ink.length) g.userData.hullGeo = merge(ink, { geo, ao }) }
      return g
    }
    const g = merge(pieces, { geo, ao, uv: true, solid: leafy.solid, cells })
    g.userData.leafy = true
    g.userData.leafMap = leafMaterial().map || null
    const trunk = pieces.filter((p) => !p.card && !p.core)
    if (hull && trunk.length) g.userData.hullGeo = merge(trunk, { geo, ao })
    return g
  }

  // Меш из деталей: обводка дочерним мешем, тени по желанию. key: геометрия склеивается один раз
  // на ключ (сто одинаковых монет делят одну геометрию), pieces тогда может быть функцией.
  const cache = new Map()
  function mesh(pieces, o = {}) {
    let g = o.key && cache.get(o.key)
    if (!g) {
      g = build(typeof pieces === 'function' ? pieces() : pieces, o)
      if (o.key) cache.set(o.key, g)
    }
    const m = new THREE.Mesh(g, o.material || (g.userData.leafy ? leafMaterial() : materialFor(g)))
    m.castShadow = o.cast !== false
    const h = o.hull === undefined ? hull : o.hull
    const hg = g.userData.hullGeo || (g.userData.leafy ? null : g)
    if (h && hg && o.outline !== false) { const s = new THREE.Mesh(hg, h); s.userData.hull = true; s.raycast = () => {}; m.add(s) }
    return m
  }

  function geometry(kind, seed, o = {}) {
    const fn = kindFn(kind)
    if (!fn) throw new Error('no prop ' + kind + ', available: ' + Object.keys(PROPS).join(' '))
    return build(fn(c, rng(seed), { night: look.night, kit, setting: look.setting, ...o }))
  }

  function prop(kind, o = {}) {
    const fn = kindFn(kind)
    if (!fn) throw new Error('no prop ' + kind + ', available: ' + Object.keys(PROPS).join(' '))
    // color перекрашивает предмет целиком; ворота-формула и флаг сеттинга красят им только панель и полотно.
    const own = (kind === 'gate' && o.tone) || (kind === 'flag' && kit.flag !== 'flag')
    const pal = o.color && !own ? { ...c, accent: o.color, gold: o.color, danger: o.color, scenery: o.color, leaf: o.color, wood: o.color, rock: o.color } : c
    const r = rng(o.seed || seedBase + kind.length * 101)
    // Цвет ворот-формулы (у каменных арок оттенок по знаку числа) входит в ключ склейки.
    const tint = kind === 'gate' && o.tone ? gateTint(kit.gate, o) : 0
    const key = kind + JSON.stringify({ ...o, at: 0, add: 0, size: 0, shadow: 0, text: 0, item: 0, tint })
    const root = new THREE.Group()
    root.add(mesh(() => fn(pal, r, { night: look.night, kit, setting: look.setting, ...o }), { key }))
    if (kind === 'chest') {
      const lid = mesh(() => PROPS.chestLid(pal, r, o), { key: key + 'lid' })
      const pivot = new THREE.Group()
      pivot.position.set(0, 0.6, 0.38)
      lid.position.set(0, 0, -0.38)
      pivot.add(lid)
      root.add(pivot)
      root.userData.lid = pivot
    }
    let label = null
    const dress = kind === 'gate' ? gateDress(kit.gate, o) : null
    if (dress && o.tone) {
      root.add(panelMesh(dress.panel, tint))
      label = labelMesh(o.text === undefined ? '' : o.text, dress.label.w, 0.9)
      if (label) { label.position.set(0, dress.label.y, 0.04); root.add(label) }
    } else if (dress) { const s = signMesh(o.text, pal, 0, dress.sign); if (s) root.add(s) } else if (kind === 'gate' && o.tone) {
      const w = (o.w || 2.6) - 0.12, col = o.color || TONES[o.tone] || TONES.good
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.2), new THREE.MeshLambertMaterial({ color: mix(col, '#ffffff', 0.2), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color(col), emissiveIntensity: 0.35 }))
      panel.position.y = 0.95; panel.userData.hull = true; panel.renderOrder = 2
      root.add(panel)
      label = labelMesh(o.text === undefined ? '' : o.text, Math.min(w * 0.9, 2.2), 0.9)
      if (label) { label.position.set(0, 0.97, 0.03); root.add(label) }
    } else if (kind === 'gate') { const s = signMesh(o.text, pal, (o.w || 6) / 2); if (s) root.add(s) }
    if ((kind === 'barrel' || kind === 'crate') && o.text !== undefined) {
      label = labelMesh(o.text, kind === 'barrel' ? 0.62 : 0.78, kind === 'barrel' ? 0.46 : 0.58)
      if (label) { label.position.set(0, kind === 'barrel' ? 0.52 : 0.5, kind === 'barrel' ? 0.475 : 0.535); root.add(label) }
    }
    // item: 'gun' кладёт оружие эпохи сеттинга: мушкет в средневековье, лук в фэнтези, бластер в космосе.
    const item = kind === 'barrel' && o.item === 'gun' ? armsOf(look) : o.item
    if (kind === 'barrel' && item && PROPS[item]) {
      const it = prop(item, { color: o.itemColor })
      const [y, rz] = ON_BARREL[item] || [1.45, 0]
      it.position.set(0, y, 0); it.rotation.set(0, 0.5, rz)
      it.userData.spin = 0
      root.add(it)
      root.userData.item = it
    }
    if (label) { root.userData.label = label; root.setText = (t) => { label.userData.setText(t); return root } }
    root.userData.kind = kind
    if (SPIN[kind]) root.userData.spin = SPIN[kind]
    if (o.size) root.scale.setScalar(o.size)
    return root
  }

  // Материал склейки: с поверхностями библиотеки текстур (opts.surfaces, look3d-texlib.js), если
  // у неё есть атрибут surf и в библиотеке есть их текстуры, иначе материал стиля.
  function materialFor(g) {
    return (g && g.attributes && g.attributes.surf && opts.surfaces && opts.surfaces(mat, g)) || mat
  }

  return { look, palette: c, cells: pal, material: mat, materialFor, hull, hullChar, mesh, geometry, prop, merge: (p) => merge(p, { geo, ao, cells }), leafMaterial: leafy ? leafMaterial : () => mat }
}
