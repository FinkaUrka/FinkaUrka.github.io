/*
 * look3d-palette.js: цвет всего мира из одной палитры (приём 1 задания bruno-look).
 * По мотивам folio-2025 (Bruno Simon), MIT: у него static/palette.png — сетка цветов, деталь развёрткой смотрит в свою клетку, весь мир одним
 * материалом. У нас картинки нет: палитра строится кодом из палитры темы look3d.
 *
 *   const pal = makePalette(look)        // look3d.js сам для мультяшных стилей: L.cells
 *   pal.cellOf('#6cbf4b')                // номер клетки + 2 (0: клетки нет); склейка деталей кладёт его в атрибут pcell
 *   pal.repaint({ leaf: '#e08a3a' })     // перекраска: новые цвета темы, все детали меняются без пересборки
 *
 * Клетка — рецепт цвета: ключ темы (leaf, wood, rock...) или смешение от него (shade и mix из look3d-base.js сами
 * записывают, из чего сделан цвет). Постоянные цвета деталей (белые окна, серые фонари) — тоже клетки, они не
 * перекрашиваются. Сетка 32x32 (1024 клетки) в двух текстурах: «как собрано» и «сейчас». Цвет вершины (с тенью низа
 * детали) в шейдере делится на клетку «как собрано» и умножается на «сейчас»: в начале картинка та же до бита, а
 * детали без клетки (свои склейки движков) остаются как были. Номер с запасом +2: у сетки без атрибута pcell WebGL
 * читает общее значение атрибута, а three оставляет там 0 или 1 (значения по умолчанию ShaderMaterial).
 * DOM не нужен: тесты гоняют модуль под node.
 */
import * as THREE from 'three'
import { RECIPES, RECIPE_ROOTS, mix } from './look3d-base.js'

export const PAL_W = 32
export const PAL_CELLS = PAL_W * PAL_W
const HEX = /^#[0-9a-f]{6}$/

// Корни: цвета темы (ground, leaf, wood...) по ключам. Одинаковый hex у двух ключей — корень первого.
export function registerPalette(c) {
  for (const k of Object.keys(c || {})) {
    const h = typeof c[k] === 'string' ? c[k].toLowerCase() : ''
    if (!HEX.test(h) || h === '#ffffff' || h === '#000000' || RECIPE_ROOTS.has(h)) continue
    const r = ['k', k]
    RECIPE_ROOTS.set(h, r)
    RECIPES.set(h, r)
  }
}

// Рецепт -> hex по палитре pal (ключ темы, которого нет, даёт серый: палитра темы всегда полная).
export function evalRecipe(r, pal) {
  if (typeof r === 'string') return r
  if (r[0] === 'k') return typeof pal[r[1]] === 'string' ? pal[r[1]] : '#808080'
  return mix(evalRecipe(r[1], pal), evalRecipe(r[2], pal), r[3])
}
const idOf = (r) => (typeof r === 'string' ? r : JSON.stringify(r))
const hexOf = (c) => (typeof c === 'string' ? c.toLowerCase() : c && c.isColor ? '#' + c.getHexString() : typeof c === 'number' ? '#' + new THREE.Color(c).getHexString() : '')

function texture() {
  const t = new THREE.DataTexture(new Float32Array(PAL_CELLS * 4).fill(1), PAL_W, PAL_W, THREE.RGBAFormat, THREE.FloatType)
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}

// makePalette(look) -> { cellOf, repaint, colorOf, cells, palette, uniforms, size }
export function makePalette(look) {
  const base = { ...look.palette }
  base.leaf = base.leaf || base.scenery
  registerPalette(base)
  let cur = { ...base }
  const recipes = [], ids = new Map()
  const tBase = texture(), tCur = texture()
  const c = new THREE.Color()
  const put = (tex, i, hex) => { c.set(hex); tex.image.data.set([c.r, c.g, c.b, 1], i * 4); tex.needsUpdate = true }
  function cellOf(color) {
    const h = hexOf(color)
    if (!HEX.test(h)) return 0
    const r = RECIPES.get(h) || h
    const id = idOf(r)
    let i = ids.get(id)
    if (i === undefined) {
      if (recipes.length >= PAL_CELLS) return 0
      i = recipes.length
      recipes.push(r); ids.set(id, i)
      // «Как собрано»: цвет по палитре сборки (им покрашены вершины), «сейчас»: по текущей.
      put(tBase, i, evalRecipe(r, base))
      put(tCur, i, evalRecipe(r, cur))
    }
    return i + 2
  }
  const api = {
    size: PAL_W,
    get cells() { return recipes.length },
    get palette() { return cur },
    base,
    uniforms: { uPalCur: { value: tCur }, uPalBase: { value: tBase } },
    cellOf,
    // Цвет клетки сейчас (номер из cellOf).
    colorOf: (n) => (n > 1 && n - 2 < recipes.length ? evalRecipe(recipes[n - 2], cur) : null),
    // repaint({ leaf, wood, ... }) или repaint(null): к палитре сборки. Отдаёт число перекрашенных клеток.
    repaint(next) {
      cur = next ? { ...base, ...next } : { ...base }
      let n = 0
      recipes.forEach((r, i) => { const h = evalRecipe(r, cur); if (h !== evalRecipe(r, base)) n++; put(tCur, i, h) })
      tCur.needsUpdate = true
      return n
    },
  }
  return api
}

// Шейдер: функция перекраски вершины и строка color_vertex с ней (цвет вершины / клетка «как собрано» * «сейчас»).
export const PAL_VERT_PARS = `attribute float pcell;
uniform sampler2D uPalCur;
uniform sampler2D uPalBase;
vec3 golemPal(vec3 c) {
  if (pcell < 1.5) return c;
  int n = int(pcell - 1.5);
  ivec2 q = ivec2(n % ${PAL_W}, n / ${PAL_W});
  vec3 b = texelFetch(uPalBase, q, 0).rgb;
  float s = b.r + b.g + b.b;
  return s < 1e-4 ? c : texelFetch(uPalCur, q, 0).rgb * ((c.r + c.g + c.b) / s);
}
vec4 golemPal(vec4 c) { return vec4(golemPal(c.rgb), c.a); }`
export function palShader(sh, pal) {
  sh.uniforms.uPalCur = pal.uniforms.uPalCur
  sh.uniforms.uPalBase = pal.uniforms.uPalBase
  const cv = THREE.ShaderChunk.color_vertex.replace('vColor *= color;', 'vColor *= golemPal( color );')
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + PAL_VERT_PARS)
    .replace('#include <color_vertex>', cv)
}

// Модель GLB (look3d-gltf.js): сетка без текстуры, без своих цветов в вершинах и без свечения переходит на материал
// мира (mat: L.parts.material) — цвет её материала (или частей по группам) пишется в вершины, клетка в pcell.
// true: сетка сведена; false: оставлена как была (текстура, прозрачность, свечение).
export function foldMesh(mesh, pal, mat) {
  const mats = [].concat(mesh.material)
  const g = mesh.geometry
  if (!pal || !mat || !g || !g.attributes.position || g.attributes.color) return false
  for (const m of mats) {
    if (!m || m.map || m.alphaMap || m.vertexColors || m.transparent || (m.opacity !== undefined && m.opacity < 1)) return false
    if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity) > 0.02) return false
    if (m.side === THREE.DoubleSide || m.side === THREE.BackSide) return false
  }
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3), cell = new Uint16Array(n)
  const paint = (m, from, to) => {
    const hex = m.color ? '#' + m.color.getHexString() : '#ffffff', id = pal.cellOf(hex)
    c.set(hex)
    for (let v = from; v < to; v++) { col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; cell[v] = id }
  }
  const c = new THREE.Color()
  if (mats.length > 1 && g.groups.length && g.index) {
    const idx = g.index.array
    for (const gr of g.groups) {
      const m = mats[gr.materialIndex] || mats[0]
      for (let k = gr.start; k < Math.min(idx.length, gr.start + gr.count); k++) paint(m, idx[k], idx[k] + 1)
    }
    g.clearGroups()
  } else paint(mats[0], 0, n)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('pcell', new THREE.BufferAttribute(cell, 1))
  mesh.material = mat
  return true
}

// Своя деталь на палитре мира (кузница look3d-forge.js F.cell): геометрия получает цвет и клетку в вершинах и общий
// материал мира L.parts.material вместо своего материала на каждый цвет. Геометрия с другой клеткой копируется.
// Без палитры (реализм, пиксели) — материал стиля этого цвета, как L.mat(color).
export function cellMesh(L, geo, color) {
  const pal = L.cells, parts = L.parts
  if (!pal || !parts) return new THREE.Mesh(geo, L.mat ? L.mat(color) : new THREE.MeshLambertMaterial({ color }))
  const id = pal.cellOf(color)
  let g = geo
  const had = g.attributes.pcell
  if (had && had.array[0] !== id) g = g.clone()
  if (!g.attributes.pcell || g.attributes.pcell.array[0] !== id) {
    const n = g.attributes.position.count, c = new THREE.Color(color)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('pcell', new THREE.BufferAttribute(new Uint16Array(n).fill(id), 1))
  }
  const m = new THREE.Mesh(g, parts.material)
  m.castShadow = true
  m.receiveShadow = true
  return m
}
