/*
 * look3d-light.js: освещение и постобработка по сеттингу «как в Роблоксе» (docs/golem-roblox.md,
 * раздел «Освещение»): невысокое солнце с длинными тенями, холодная тень и тёплый свет,
 * дымка вместо простого тумана, слабое свечение днём и сильное ночью, лёгкая цветокоррекция.
 * look3d({ style, setting }) ставит всё сам; ручная подстройка: look3d({ light, post }), L.post.set.
 *
 *   sun [высота, азимут] в градусах (азимут 0 сзади камеры, 90 слева), sunK и hemiK сила солнца
 *   и неба, warm тёплый тон солнца 0..1, cool холодный тон неба (заполняющего света) 0..1,
 *   fog [ближе, дальше]: множители тумана сеттинга (ближний край меньше: дымка плотнее, больше 1:
 *   ближние острова и холмы чистые, как на концепте; дальний край и камера как у сеттинга),
 *   haze ореол солнца на небе, skyGlow доля неба в свечении (0.3), exposure экспозиция до тона ACES,
 *   horizon сдвиг цвета горизонта и тумана к цвету неба 0..1 (дальнее не белеет, как на концепте);
 *   post: bloom сила, threshold порог (цвета экрана 0..1), radius ширина ореола, contrast,
 *   saturation, tint тон света, lift цвет теней, vignette сила виньетки (цвет: чернила или ночь).
 */

export const LIGHTS = {
  nature: { sun: [44, 62], sunK: 1.08, warm: 0.12, cool: 0.1, fog: [1.25, 1], haze: 1.2, horizon: 0.3, post: { bloom: 0.3, threshold: 0.92, radius: 0.7, contrast: 0.08, saturation: 0.14, tint: '#fff8ee', lift: '#0a1424', vignette: 0.3 } },
  medieval: { sun: [40, -50], sunK: 1.12, warm: 0.3, cool: 0.15, fog: [1.5, 1], haze: 1, horizon: 0.45, post: { bloom: 0.3, threshold: 0.9, radius: 0.75, contrast: 0.1, saturation: 0.14, tint: '#fff0dc', lift: '#0c1626', vignette: 0.26 } },
  fantasy: { sun: [50, 66], sunK: 1.08, warm: 0.05, cool: 0.03, fog: [1.15, 1], haze: 1.2, horizon: 0.15, exposure: 1.12, post: { bloom: 0.42, threshold: 0.88, radius: 0.85, contrast: 0, saturation: 0.14, tint: '#fff2fb', lift: '#1c0c30', vignette: 0.3 } },
  cyberpunk: { sun: [50, 68], fog: [0.6, 1], haze: 0.6, exposure: 1.15, post: { bloom: 0.95, threshold: 0.52, radius: 0.85, contrast: 0.12, saturation: 0.22, tint: '#f6f2ff', lift: '#0e0420', vignette: 0.55 } },
  retro: { sun: [46, 66], fog: [0.7, 1], haze: 0.7, exposure: 1.15, post: { bloom: 0.9, threshold: 0.55, radius: 0.9, contrast: 0.08, saturation: 0.08, tint: '#fff0f6', lift: '#14041e', vignette: 0.5 } },
  modern: { sun: [45, 60], sunK: 1.06, warm: 0.1, cool: 0.08, fog: [1.2, 1], haze: 1.1, horizon: 0.25, post: { bloom: 0.26, threshold: 0.92, radius: 0.7, contrast: 0.07, saturation: 0.08, tint: '#fffaf2', lift: '#0a1220', vignette: 0.25 } },
  space: { sun: [48, 72], fog: [0.8, 1], haze: 0.5, exposure: 1.15, post: { bloom: 0.8, threshold: 0.55, radius: 0.8, contrast: 0.12, saturation: 0.12, tint: '#e6edff', lift: '#060a22', vignette: 0.55 } },
  underwater: { sun: [68, 40], sunK: 0.92, cool: 0.2, fog: [0.7, 1], haze: 1.6, post: { bloom: 0.4, threshold: 0.86, radius: 0.9, contrast: -0.02, saturation: 0.06, tint: '#eafffb', lift: '#032238', vignette: 0.45, vignetteColor: '#062a4a' } },
  desert: { sun: [46, 64], sunK: 1.16, warm: 0.22, cool: 0.06, fog: [0.6, 1], haze: 1.6, post: { bloom: 0.3, threshold: 0.9, radius: 0.8, contrast: 0.08, saturation: 0.1, tint: '#fff3e2', lift: '#1a1018', vignette: 0.3 } },
}
// Неон на дневном сеттинге: ночь (палитру делает golem-kit.js), свечение как в городе.
const NIGHT_SETTINGS = { cyberpunk: 1, retro: 1, space: 1 }
const NIGHT = { haze: 0.6, exposure: 1.15, warm: 0, cool: 0, post: { bloom: 0.95, threshold: 0.5, radius: 0.85, contrast: 0.1, saturation: 0.2, tint: '#f6f2ff', lift: '#0e0420', vignette: 0.55 } }

// Поправки стиля: множители (bloomK, vigK, aoK затенения в стыках, ridgeK светлых рёбер) и сдвиги
// (contrast, saturation, threshold);
// tex сила карт нормалей земли и дороги (0 без них), leaves деревья из карточек листвы,
// texK контраст рисунка библиотеки текстур (look3d-texlib.js; 1 как нарисовано): в toon свет пересвечен;
// lut сила таблицы цвета сеттинга (look3d-toon.js, последний проход постобработки), cool и warm у clay свои (тёплые тени).
export const STYLE_LIGHT = {
  toon: { tex: 0.45, leaves: 0, ridgeK: 0.6, texK: 1.9, lut: 1 },
  lowpoly: { contrast: 0.03, bloomK: 0.9, tex: 0, leaves: 0, aoK: 1.1, ridgeK: 1.3, lut: 0.85 },
  voxel: { tex: 0, leaves: 0, ridgeK: 1.3, lut: 0.8 },
  minimal: { contrast: -0.04, saturation: -0.06, bloomK: 0.6, vigK: 0.5, tex: 0, leaves: 0, aoK: 0.7, ridgeK: 0.4, lut: 0.6 },
  pixel: { bloomK: 0.8, vigK: 0, tex: 0, leaves: 0 },
  // Ретро: 8 и 16 бит в 3D как pixel; 32 бита: туман ближе (дальнее тонет, как у приставки), без свечения и виньетки.
  '8bit': { bloomK: 0.8, vigK: 0, tex: 0, leaves: 0 },
  '16bit': { bloomK: 0.8, vigK: 0, tex: 0, leaves: 0 },
  '32bit': { bloomK: 0, vigK: 0, tex: 0, leaves: 0, fogK: [0.45, 0.72] },
  anime: { bloomK: 1.15, threshold: -0.03, saturation: 0.06, tex: 0.6, leaves: 1, texK: 1.6, lut: 1 },
  // Пластилин (look3d-clay.js): мягкий свет, тёплые тени, без рёбер постобработки, пастельная таблица цвета.
  clay: { contrast: 0.03, saturation: 0, bloomK: 0.6, tex: 0, leaves: 0, aoK: 1.3, ridgeK: 0, lut: 1, cool: 0, warm: 0.24, hemiK: 0.95 },
  // Неон: свечение мягче и уже, порог выше (Дима 09.12: мелкие светящиеся шарики ночью в космосе раздувало в белые
  // пятна, ствол в руке заливало белым). Светятся края и светящиеся детали, а не всё светлое.
  neon: { bloomK: 0.85, threshold: 0.1, radiusK: 0.8, tex: 0.35, leaves: 0, aoK: 0.8, ridgeK: 0.5 },
  // Реализм (look3d-real.js): свет, туман и зерно ставит модуль стиля; здесь затенение в стыках сильнее, рёбер нет.
  real: { tex: 0.9, leaves: 1, aoK: 1.3, ridgeK: 0, texK: 1 },
}

// Что даёт ступень качества сверх таблицы QUALITY в look3d.js: shadowRadius радиус мягкой тени (PCF,
// в текселях карты; на low карты теней нет), ao затенение в углах и стыках и светлые рёбра в
// постобработке (только high). Облака и вода по ступени: SKY_TIERS и WATER_TIERS в своих модулях.
export const TIER_LOOK = { high: { shadowRadius: 3, ao: true }, mid: { shadowRadius: 2, ao: false }, low: { shadowRadius: 0, ao: false } }
export const tierLook = (q) => TIER_LOOK[q] || TIER_LOOK.mid

const deg = Math.PI / 180

// lightOf(look, { light, post }) -> { dir: [x, y, z], sunK, hemiK, warm, cool, fog, haze, exposure, post, tex, leaves }
export function lightOf(look, o = {}) {
  const base = LIGHTS[look.setting] || LIGHTS.nature
  const night = look.night && !NIGHT_SETTINGS[look.setting]
  const s = { sunK: 1, hemiK: 1, warm: 0, cool: 0, fog: [1, 1], haze: look.night ? 0.5 : 1, exposure: look.night ? 1.15 : 1.05, skyGlow: 0.3, ...base, ...(night ? NIGHT : {}) }
  const st = STYLE_LIGHT[look.style] || {}
  const own = o.light || {}
  if (st.fogK) s.fog = [s.fog[0] * st.fogK[0], s.fog[1] * st.fogK[1]]
  for (const k of ['cool', 'warm', 'hemiK']) if (st[k] !== undefined) s[k] = st[k]
  Object.assign(s, own)
  // Затенение в стыках и светлые рёбра (look3d-post.js, только high): днём сильнее, ночью слабее.
  const p = { ao: night || look.night ? 0.4 : 0.6, ridge: 0.32, aoRadius: 0.9, ...base.post, ...(night ? NIGHT.post : {}) }
  p.bloom *= st.bloomK === undefined ? 1 : st.bloomK
  if (st.radiusK !== undefined && p.radius !== undefined) p.radius *= st.radiusK
  p.threshold = Math.min(0.98, Math.max(0.2, p.threshold + (st.threshold || 0)))
  p.contrast += st.contrast || 0
  p.saturation += st.saturation || 0
  p.vignette *= st.vigK === undefined ? 1 : st.vigK
  p.ao *= st.aoK === undefined ? 1 : st.aoK
  p.ridge *= st.ridgeK === undefined ? 1 : st.ridgeK
  p.lut = st.lut || 0
  if (!p.vignetteColor) p.vignetteColor = look.night ? '#000000' : look.palette.ink
  Object.assign(p, typeof o.post === 'object' ? o.post : {})
  const [el, az] = s.sun || [53.5, 68]
  s.dir = [-Math.sin(az * deg) * Math.cos(el * deg), Math.sin(el * deg), Math.cos(az * deg) * Math.cos(el * deg)]
  s.post = p
  s.tex = o.textures === false ? 0 : o.textures === true ? st.tex || 0.5 : st.tex || 0
  s.leaves = o.leaves === undefined ? !!st.leaves : !!o.leaves
  s.texK = own.texK > 0 ? own.texK : st.texK || 1
  return s
}
