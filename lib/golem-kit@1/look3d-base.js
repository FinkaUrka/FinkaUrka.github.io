/*
 * look3d-base.js: цвет, случайность с зерном и описание детали для модулей look3d.
 * Без three и DOM: им пользуются и детали (look3d-parts.js), и вид по сеттингу (look3d-set.js).
 */

const rgbOf = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const hexOf = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
// Рецепты цветов палитры мира (look3d-palette.js, по мотивам folio-2025 (Bruno Simon), MIT): hex -> ['k', ключ темы]
// или ['m', рецепт|hex, рецепт|hex, t]. Корни кладёт палитра, mix дописывает смешения от них: так деталь знает, из какого
// цвета темы она сделана, и перекраска темы пересчитывает её цвет. Пока корней нет, mix ничего не пишет.
export const RECIPES = new Map()
export const RECIPE_ROOTS = new Map()
const hk = (h) => (typeof h === 'string' ? h.toLowerCase() : '')
export const mix = (a, b, t) => {
  const x = rgbOf(a), y = rgbOf(b), out = hexOf(x.map((v, i) => v + (y[i] - v) * t))
  if (RECIPES.size && !RECIPES.has(out)) {
    const ra = RECIPES.get(hk(a)), rb = RECIPES.get(hk(b))
    if (ra || rb) {
      if (RECIPES.size > 40000) { RECIPES.clear(); for (const [h, r] of RECIPE_ROOTS) RECIPES.set(h, r) }
      RECIPES.set(out, ['m', ra || hk(a), rb || hk(b), t])
    }
  }
  return out
}
export const shade = (hex, k) => mix(hex, k < 0 ? '#000000' : '#ffffff', Math.abs(k))

// Случайность с зерном: одна и та же сцена при каждом запуске (и у бота, и на снимке).
export function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Деталь: [форма, цвет, размер [x, y, z], место [x, y, z], поворот [x, y, z], свечение 0..1].
// Форма: имя (ball, cone...) или своя BufferGeometry.
export const P = (shape, color, s, p, r, glow) => ({ shape, color, s, p: p || [0, 0, 0], r: r || null, glow: glow || 0 })

// Поверхность библиотеки текстур у детали (look3d-texlib.js): номер в атрибуте surf склейки.
export const SURFS = { wall: 1, wood: 2, roof: 3, metal: 4 }
// Пометить детали поверхностью (wall, wood, roof, metal; 0 без текстуры). Уже помеченные и
// светящиеся не трогает: так сначала метятся исключения (щит, знамя, трава), потом остальное.
export function tag(list, surf) {
  for (const pc of list) if (pc && pc.surf === undefined && !pc.glow) pc.surf = surf
  return list
}
