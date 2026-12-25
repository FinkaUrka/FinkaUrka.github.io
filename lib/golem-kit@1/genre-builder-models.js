/*
 * genre-builder-models.js: постройки движка genre-builder.js из деталей look3d (P: форма, цвет, полуразмер, место,
 * поворот, свечение), вид по эпохе сеттинга: old (дерево, камень, солома), now (штукатурка, черепица, стекло),
 * future (панели, купола, свечение). Стены, кровля, дерево и металл помечены поверхностями библиотеки текстур
 * (tag: wall roof wood metal), поэтому каждая постройка в текстурах своего сеттинга.
 *   modelOf(def, era, palette) -> { parts, spin: { parts, at, axis, speed } | null, smoke: [x, y, z] | null, top }
 * Клетка 2 на 2 единицы, низ на y = 0, перед смотрит в +z. Без three и DOM.
 */
import { P, tag, mix, shade } from './look3d-base.js'

const Q = Math.PI / 4
// Двускатная крыша одной деталью: куб под 45 градусов, над стенами видна верхняя половина. len: полудлина конька,
// wide: полуширина свеса, at: середина низа крыши; ax: конёк вдоль x (скат смотрит в камеру), иначе вдоль z.
const gable = (col, len, wide, at, ax = true) => { const k = wide / 1.414; return P('flat', col, ax ? [len, k, k] : [k, k, len], at, ax ? [Q, 0, 0] : [0, 0, Q]) }
const win = (x, y, z, col, glow, w = 0.13, h = 0.15) => P('flat', col, [w, h, 0.02], [x, y, z], null, glow)

function house(c, era, o) {
  const wall = o.color || (era === 'old' ? '#e9d8b4' : '#f1ece2'), roof = o.roof || (era === 'old' ? '#b8893f' : '#c4513f')
  if (era === 'future') return { parts: [...tag([P('cyl', wall, [0.62, 0.32, 0.62], [0, 0.32, 0])], 'metal'), P('dome', mix(c.sky, '#ffffff', 0.55), [0.6, 0.55, 0.6], [0, 0.62, 0], null, 0.15), P('torus', c.accent, [0.64, 0.64, 0.4], [0, 0.62, 0], [Math.PI / 2, 0, 0], 0.9), P('box', shade(wall, -0.2), [0.18, 0.25, 0.2], [0, 0.25, 0.62]), P('flat', c.accent, [0.1, 0.12, 0.02], [0, 0.3, 0.83], null, 1)], top: 1.3 }
  const out = [...tag([P('box', wall, [0.6, 0.42, 0.5], [0, 0.42, 0])], 'wall'), ...tag([gable(roof, 0.68, 0.64, [0, 0.84, 0])], 'roof'), ...tag([P('flat', era === 'old' ? c.wood : shade(c.rock, -0.1), [0.08, 0.22, 0.08], [0.3, 1.3, -0.15])], 'wall')]
  out.push(P('flat', era === 'old' ? shade(c.wood, -0.2) : '#7a4f33', [0.12, 0.2, 0.02], [0, 0.2, 0.51]))
  for (const x of [-0.34, 0.34]) out.push(win(x, 0.5, 0.51, era === 'old' ? '#ffd98a' : '#9fd4ff', 0.35))
  if (era === 'old') out.push(...tag([P('flat', c.wood, [0.62, 0.03, 0.03], [0, 0.82, 0.51]), P('flat', c.wood, [0.03, 0.42, 0.03], [-0.6, 0.42, 0.51]), P('flat', c.wood, [0.03, 0.42, 0.03], [0.6, 0.42, 0.51])], 'wood'))
  return { parts: out, top: 1.5 }
}
function apartment(c, era, o) {
  const wall = o.color || (era === 'future' ? '#dfe6f2' : '#e4ddd0'), out = [...tag([P('box', wall, [0.7, 1.15, 0.62], [0, 1.15, 0]), P('flat', shade(wall, -0.25), [0.74, 0.06, 0.66], [0, 2.32, 0])], 'wall')]
  for (let f = 0; f < 4; f++) for (const x of [-0.38, 0, 0.38]) out.push(win(x, 0.45 + f * 0.52, 0.63, era === 'future' ? c.accent : '#ffe9a8', era === 'future' ? 0.9 : 0.4))
  out.push(...tag([P('cyl', '#8a8f9c', [0.18, 0.16, 0.18], [0.35, 2.52, -0.2])], 'metal'), P('flat', o.roof || c.danger, [0.72, 0.04, 0.12], [0, 0.95, 0.72]))
  return { parts: out, top: 2.8 }
}
function hall(c, era, o) {
  const s = 1.7
  if (era === 'old') {
    const st = o.color || c.rock, out = [...tag([P('box', st, [1.1, 0.9, 0.9], [0, 0.9, 0])], 'wall'), ...tag([gable(o.roof || '#8a3a2a', 1.2, 1.05, [0, 1.8, 0])], 'roof')]
    for (const [x, z] of [[-1.25, -1], [1.25, -1], [-1.25, 1], [1.25, 1]]) out.push(...tag([P('cyl', shade(st, 0.06), [0.34, 1.2, 0.34], [x, 1.2, z])], 'wall'), ...tag([P('cone', o.roof || '#8a3a2a', [0.42, 0.45, 0.42], [x, 2.85, z])], 'roof'))
    out.push(P('flat', shade(c.wood, -0.25), [0.32, 0.45, 0.02], [0, 0.45, 0.91]), P('cyl', '#e8e3d8', [0.03, 0.6, 0.03], [0, 3.2, 0]), P('flat', o.roof || c.danger, [0.32, 0.18, 0.02], [0.33, 3.55, 0]))
    return { parts: out, top: 3.9 }
  }
  if (era === 'future') {
    const w = o.color || '#e6ebf3'
    return { parts: [...tag([P('cyl', w, [s * 0.95, 0.35, s * 0.95], [0, 0.35, 0]), P('box', shade(w, -0.1), [0.5, 0.5, 0.5], [1.05, 0.5, 1.05])], 'metal'), P('dome', mix(c.sky, '#ffffff', 0.5), [1.25, 1.1, 1.25], [0, 0.7, 0], null, 0.2), P('torus', c.accent, [1.3, 1.3, 0.5], [0, 0.72, 0], [Math.PI / 2, 0, 0], 1), P('cyl', '#9aa3b5', [0.05, 0.7, 0.05], [-1.1, 1.4, -1.1])],
      spin: { parts: [P('half', '#e8edf6', [0.45, 0.06, 0.45], [0, 0, 0], [Math.PI / 2, 0, 0]), P('cyl', c.accent, [0.04, 0.2, 0.04], [0, 0, 0.2], [Math.PI / 2, 0, 0], 1)], at: [-1.1, 2.2, -1.1], axis: 'y', speed: 0.8 }, top: 2.6 }
  }
  const w = o.color || '#efe6d4', out = [...tag([P('box', w, [1.4, 0.75, 1], [0, 0.75, -0.2]), P('flat', shade(w, -0.12), [1.5, 0.1, 1.1], [0, 1.55, -0.2])], 'wall'), ...tag([gable(o.roof || '#7f8796', 1.5, 1.1, [0, 1.6, -0.2])], 'roof')]
  for (let i = 0; i < 5; i++) out.push(P('cyl', '#f7f3ea', [0.09, 0.62, 0.09], [-0.9 + i * 0.45, 0.62, 0.95]))
  out.push(P('flat', shade(w, -0.08), [1.2, 0.08, 0.32], [0, 1.28, 0.9]), ...tag([P('box', w, [0.38, 0.6, 0.38], [0, 2.4, -0.3])], 'wall'), P('cyl', '#ffffff', [0.24, 0.02, 0.24], [0, 2.5, 0.09], [Math.PI / 2, 0, 0], 0.4), ...tag([P('cone', o.roof || '#7f8796', [0.5, 0.45, 0.5], [0, 3.45, -0.3])], 'roof'))
  return { parts: out, top: 3.9 }
}
function farm(c, era, o) {
  if (era === 'future') return greenhouse(c, era, o)
  const out = []
  for (let i = 0; i < 4; i++) out.push(P('flat', i % 2 ? mix(c.leaf, '#d8c24a', 0.5) : c.leaf, [0.22, 0.08, 0.5], [-0.62 + i * 0.32, 0.08, 0.32]))
  out.push(...tag([P('box', o.color || '#b8452a', [0.42, 0.32, 0.3], [0.38, 0.32, -0.5])], 'wood'), ...tag([gable(o.roof || '#6b4a3a', 0.48, 0.36, [0.38, 0.64, -0.5])], 'roof'), P('flat', '#f2ead8', [0.14, 0.18, 0.02], [0.38, 0.2, -0.19]))
  return { parts: out, top: 1.1 }
}
function greenhouse(c, era, o) {
  const glass = mix(c.sky, '#ffffff', 0.6), out = [...tag([P('flat', '#9aa3b5', [0.8, 0.06, 0.6], [0, 0.06, 0])], 'metal'), P('half', glass, [0.55, 0.78, 0.55], [0, 0.12, 0], [0, 0, Math.PI / 2], 0.2)]
  for (const x of [-0.45, -0.15, 0.15, 0.45]) out.push(P('ball', o.color || c.leaf, [0.13, 0.16, 0.42], [x, 0.24, 0]))
  return { parts: out, top: 0.9 }
}
function mine(c, era, o) {
  if (era === 'future') {
    const m = o.color || '#c9ced8'
    return { parts: [...tag([P('flat', shade(m, -0.2), [0.7, 0.1, 0.7], [0, 0.1, 0]), P('cyl', m, [0.24, 0.9, 0.24], [-0.3, 1, -0.2]), P('cyl', shade(m, -0.1), [0.22, 0.3, 0.22], [0.45, 0.4, 0.35])], 'metal'), P('torus', c.accent, [0.3, 0.3, 0.4], [-0.3, 1.6, -0.2], [Math.PI / 2, 0, 0], 1)],
      spin: { parts: [P('cone', '#8a8f9c', [0.18, 0.4, 0.18], [0, -0.2, 0], [Math.PI, 0, 0]), P('box', c.danger, [0.06, 0.18, 0.2], [0, 0, 0])], at: [0.3, 0.55, 0.3], axis: 'y', speed: 6 }, top: 2 }
  }
  const out = [P('rock', c.rock, [0.5, 0.35, 0.45], [-0.3, 0.25, 0.25]), P('rock', shade(c.rock, 0.1), [0.3, 0.22, 0.3], [0.35, 0.18, 0.45]), P('flat', '#3a2f2a', [0.3, 0.26, 0.02], [0.1, 0.28, -0.58])]
  for (const x of [-0.25, 0.45]) out.push(...tag([P('flat', c.wood, [0.05, 0.7, 0.05], [x, 0.7, -0.55], [0, 0, x < 0 ? 0.25 : -0.25])], 'wood'))
  out.push(...tag([P('flat', c.wood, [0.45, 0.05, 0.06], [0.1, 1.35, -0.55])], 'wood'))
  return { parts: out, spin: { parts: [P('torus', '#5a4a3a', [0.26, 0.26, 0.3], [0, 0, 0]), P('flat', '#5a4a3a', [0.03, 0.26, 0.03], [0, 0, 0])], at: [0.1, 1.42, -0.48], axis: 'z', speed: 1.5 }, top: 1.8 }
}
function lumber(c, era, o) {
  const out = [...tag([P('flat', c.wood, [0.05, 0.45, 0.05], [-0.6, 0.45, -0.4]), P('flat', c.wood, [0.05, 0.45, 0.05], [0.2, 0.45, -0.4]), P('flat', c.wood, [0.05, 0.45, 0.05], [-0.6, 0.45, 0.1]), P('flat', c.wood, [0.05, 0.45, 0.05], [0.2, 0.45, 0.1])], 'wood'), ...tag([P('flat', o.roof || shade(c.wood, -0.2), [0.5, 0.05, 0.36], [-0.2, 0.92, -0.15], [0.12, 0, 0])], 'roof')]
  for (let i = 0; i < 3; i++) out.push(P('cyl', i === 1 ? shade(c.wood, 0.1) : c.wood, [0.12, 0.38, 0.12], [0.45, 0.12 + (i === 1 ? 0.2 : 0), 0.2 + (i === 1 ? 0 : (i - 1) * 0.26)], [Math.PI / 2, 0, 0]))
  out.push(P('cyl', mix(c.wood, '#f3d9a8', 0.6), [0.2, 0.12, 0.2], [-0.2, 0.12, 0.55]), P('cyl', '#c0c5cf', [0.16, 0.01, 0.16], [-0.2, 0.32, -0.15], [Math.PI / 2, 0, 0]))
  return { parts: out, top: 1.2 }
}
function factory(c, era, o) {
  const w = o.color || (era === 'future' ? '#dfe5ef' : era === 'old' ? '#c9b79a' : '#c8cdd6'), out = [...tag([P('box', w, [0.78, 0.45, 0.6], [0, 0.45, 0])], era === 'future' ? 'metal' : 'wall')]
  if (era === 'future') {
    out.push(P('dome', mix(c.sky, '#ffffff', 0.5), [0.42, 0.36, 0.42], [-0.25, 0.9, 0], null, 0.3), P('cyl', '#9aa3b5', [0.03, 0.4, 0.03], [0.5, 1.3, -0.3]), P('ball', c.accent, [0.07, 0.07, 0.07], [0.5, 1.72, -0.3], null, 1))
    for (const x of [-0.5, 0, 0.5]) out.push(win(x, 0.45, 0.61, c.accent, 0.9, 0.16, 0.08))
    return { parts: out, top: 1.8 }
  }
  for (const x of [-0.5, 0, 0.5]) out.push(...tag([P('flat', o.roof || '#7f8796', [0.24, 0.2, 0.62], [x, 1.02, 0], [0, 0, 0.6])], 'roof'))
  out.push(...tag([P('cyl', era === 'old' ? c.rock : '#9a5a4a', [0.14, 0.7, 0.14], [0.6, 1.2, -0.35])], 'wall'), P('flat', shade(w, -0.3), [0.22, 0.25, 0.02], [-0.3, 0.25, 0.61]))
  for (const x of [0.15, 0.5]) out.push(win(x, 0.5, 0.61, '#ffe0a0', 0.4))
  return { parts: out, smoke: [0.6, 1.95, -0.35], top: 1.9 }
}
function market(c, era, o) {
  const cols = [o.color || c.danger, c.accent, mix(c.danger, c.gold, 0.5)], out = []
  if (era === 'now' || era === 'future') {
    const w = era === 'future' ? '#e6ebf3' : '#f4efe6'
    out.push(...tag([P('box', w, [0.7, 0.5, 0.55], [0, 0.5, -0.1])], era === 'future' ? 'metal' : 'wall'), P('flat', o.color || c.danger, [0.74, 0.04, 0.3], [0, 0.82, 0.55], [-0.35, 0, 0]), P('flat', mix(c.sky, '#ffffff', 0.4), [0.5, 0.26, 0.02], [0, 0.42, 0.46], null, 0.3), P('flat', o.roof || c.accent, [0.5, 0.1, 0.04], [0, 1.08, 0.47], null, 0.6))
    return { parts: out, top: 1.3 }
  }
  for (let i = 0; i < 2; i++) {
    const x = i ? 0.42 : -0.42
    out.push(...tag([P('flat', c.wood, [0.32, 0.22, 0.22], [x, 0.22, 0])], 'wood'), P('flat', cols[i], [0.38, 0.03, 0.32], [x, 0.78, 0.05], [-0.25, 0, 0]))
    for (const s of [-1, 1]) out.push(...tag([P('flat', c.wood, [0.03, 0.38, 0.03], [x + s * 0.32, 0.38, 0.2])], 'wood'))
    out.push(P('ball', [c.gold, c.leaf][i], [0.09, 0.09, 0.09], [x - 0.1, 0.5, 0.05]), P('ball', [c.danger, '#f2e2b0'][i], [0.09, 0.09, 0.09], [x + 0.12, 0.5, 0]))
  }
  return { parts: out, top: 1 }
}
function windmill(c, era, o) {
  const out = [...tag([P('cone', o.color || '#e9dcc0', [0.48, 1.1, 0.48], [0, 1.1, 0])], 'wall'), ...tag([P('cone', o.roof || '#8a3a2a', [0.36, 0.3, 0.36], [0, 2.1, 0])], 'roof'), P('flat', shade(c.wood, -0.2), [0.12, 0.18, 0.02], [0, 0.18, 0.43])]
  const blades = [P('cyl', '#5a4a3a', [0.06, 0.08, 0.06], [0, 0, 0], [Math.PI / 2, 0, 0])]
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; blades.push(P('flat', '#f2ead8', [0.1, 0.55, 0.015], [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.05], [0, 0, a - Math.PI / 2])) }
  return { parts: out, spin: { parts: blades, at: [0, 1.75, 0.42], axis: 'z', speed: 1.4 }, top: 2.5 }
}
function solar(c, era, o) {
  const out = [...tag([P('flat', '#8a8f9c', [0.8, 0.04, 0.6], [0, 0.04, 0])], 'metal')]
  for (const z of [-0.32, 0.32]) for (const x of [-0.4, 0.4]) out.push(P('flat', '#9aa3b5', [0.03, 0.18, 0.03], [x, 0.2, z]), P('flat', o.color || '#2a4a8a', [0.36, 0.02, 0.22], [x, 0.4, z], [-0.5, 0, 0], 0.25))
  return { parts: out, top: 0.8 }
}
function plant(c, era, o) {
  if (era === 'old') return windmill(c, era, o)
  if (era === 'future') {
    return { parts: [...tag([P('cyl', o.color || '#dfe5ef', [0.6, 0.3, 0.6], [0, 0.3, 0]), P('cyl', '#9aa3b5', [0.2, 0.5, 0.2], [0.55, 0.5, -0.45])], 'metal'), P('cyl', c.accent, [0.3, 0.6, 0.3], [0, 0.9, 0], null, 1), P('torus', '#c9ced8', [0.42, 0.42, 0.5], [0, 0.85, 0], [Math.PI / 2, 0, 0]), P('torus', '#c9ced8', [0.42, 0.42, 0.5], [0, 1.25, 0], [Math.PI / 2, 0, 0])], top: 1.6 }
  }
  const w = o.color || '#c9ced8', out = [...tag([P('box', w, [0.5, 0.35, 0.45], [-0.3, 0.35, 0.2])], 'wall')]
  for (const x of [0.35, -0.35]) out.push(...tag([P('cyl', '#d8d4cc', [0.26, 0.55, 0.26], [x + (x > 0 ? 0 : 0.7), 0.55, -0.45])], 'wall'), P('torus', c.danger, [0.27, 0.27, 0.3], [x + (x > 0 ? 0 : 0.7), 0.9, -0.45], [Math.PI / 2, 0, 0]))
  out.push(P('flat', c.accent, [0.1, 0.12, 0.02], [-0.3, 0.45, 0.66], null, 1))
  return { parts: out, smoke: [0.35, 1.25, -0.45], top: 1.5 }
}
function dock(c, era, o) {
  // Перед (+z) смотрит на воду: доски над водой, сваи, лодка, ящики на берегу.
  const wood = o.color || c.wood, out = [...tag([P('flat', wood, [0.36, 0.05, 1.05], [0, 0.18, 0.55])], 'wood')]
  for (const [x, z] of [[-0.33, 0.2], [0.33, 0.2], [-0.33, 1.4], [0.33, 1.4]]) out.push(...tag([P('cyl', shade(wood, -0.2), [0.05, 0.3, 0.05], [x, 0.05, z])], 'wood'))
  out.push(P('half', o.roof || c.danger, [0.18, 0.4, 0.18], [0.7, 0.05, 1.1], [0, 0, Math.PI]), P('flat', '#f2ead8', [0.15, 0.02, 0.36], [0.7, 0.08, 1.1]), ...tag([P('flat', mix(wood, '#f1d3a0', 0.3), [0.2, 0.2, 0.2], [-0.45, 0.2, -0.45]), P('flat', mix(wood, '#f1d3a0', 0.3), [0.16, 0.16, 0.16], [-0.2, 0.16, -0.6])], 'wood'))
  return { parts: out, top: 0.8 }
}
function park(c, era, o) {
  const out = [P('flat', mix(c.leaf, c.ground, 0.3), [0.86, 0.03, 0.86], [0, 0.03, 0]), P('flat', c.path, [0.86, 0.035, 0.14], [0, 0.04, 0]), P('cyl', '#d8d4cc', [0.26, 0.08, 0.26], [0, 0.1, 0]), P('cyl', mix(c.sky, '#ffffff', 0.4), [0.2, 0.04, 0.2], [0, 0.16, 0], null, 0.4), P('cyl', '#d8d4cc', [0.04, 0.16, 0.04], [0, 0.3, 0])]
  for (const [x, z] of [[-0.55, -0.5], [0.55, 0.5], [0.55, -0.55]]) out.push(P('cyl', c.wood, [0.05, 0.22, 0.05], [x, 0.22, z]), P('ball', o.color || c.leaf, [0.28, 0.28, 0.28], [x, 0.6, z]))
  out.push(P('flat', c.wood, [0.22, 0.03, 0.07], [-0.5, 0.18, 0.5]))
  return { parts: out, top: 0.9 }
}
function well(c, era, o) {
  const out = [...tag([P('cyl', o.color || c.rock, [0.34, 0.22, 0.34], [0, 0.22, 0])], 'wall'), P('cyl', '#2a4a7a', [0.27, 0.02, 0.27], [0, 0.42, 0], null, 0.2)]
  for (const x of [-0.3, 0.3]) out.push(...tag([P('flat', c.wood, [0.03, 0.4, 0.03], [x, 0.6, 0])], 'wood'))
  out.push(...tag([gable(o.roof || '#8a3a2a', 0.42, 0.3, [0, 1.0, 0])], 'roof'), P('flat', mix(c.leaf, c.ground, 0.4), [0.8, 0.02, 0.8], [0, 0.02, 0]))
  return { parts: out, top: 1.3 }
}
function tower(c, era, o) {
  if (era === 'future') {
    return { parts: [...tag([P('cyl', o.color || '#c9ced8', [0.32, 0.12, 0.32], [0, 0.12, 0]), P('cyl', '#9aa3b5', [0.08, 0.9, 0.08], [0, 1, 0])], 'metal'), P('ball', c.accent, [0.22, 0.22, 0.22], [0, 2, 0], null, 1), P('torus', c.accent, [0.34, 0.34, 0.3], [0, 2, 0], [Math.PI / 2, 0, 0], 0.8)], top: 2.4 }
  }
  if (era === 'now') {
    const w = o.color || '#f4f1ea', r = o.roof || c.danger, out = [...tag([P('cyl', w, [0.36, 0.9, 0.36], [0, 0.9, 0])], 'wall')]
    for (const y of [0.45, 1.3]) out.push(P('cyl', r, [0.37, 0.16, 0.37], [0, y, 0]))
    out.push(P('cyl', '#3a3f4f', [0.3, 0.05, 0.3], [0, 1.85, 0]), P('cyl', '#fff3b0', [0.2, 0.2, 0.2], [0, 2.08, 0], null, 1), P('cone', r, [0.3, 0.25, 0.3], [0, 2.52, 0]))
    return { parts: out, top: 2.9 }
  }
  const out = []
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) out.push(...tag([P('flat', c.wood, [0.06, 0.85, 0.06], [x, 0.85, z])], 'wood'))
  out.push(...tag([P('flat', shade(c.wood, 0.08), [0.48, 0.06, 0.48], [0, 1.7, 0]), P('flat', c.wood, [0.48, 0.14, 0.03], [0, 1.88, 0.46]), P('flat', c.wood, [0.48, 0.14, 0.03], [0, 1.88, -0.46])], 'wood'), ...tag([P('cone', o.roof || '#8a3a2a', [0.62, 0.42, 0.62], [0, 2.45, 0])], 'roof'))
  return { parts: out, top: 3 }
}
function dome(c, era, o) {
  if (era !== 'future') {
    const col = o.color || '#e9dcc0'
    return { parts: [P('cone', col, [0.62, 0.55, 0.62], [0, 0.55, 0]), P('cyl', shade(col, -0.15), [0.63, 0.12, 0.63], [0, 0.12, 0]), P('flat', shade(c.wood, -0.3), [0.12, 0.2, 0.02], [0, 0.22, 0.6]), P('cyl', c.wood, [0.03, 0.15, 0.03], [0, 1.15, 0])], top: 1.3 }
  }
  return house(c, era, o)
}
function warehouse(c, era, o) {
  const w = o.color || (era === 'old' ? c.wood : '#b9c0cc'), out = [...tag([P('box', w, [0.8, 0.5, 0.62], [0, 0.5, 0])], era === 'old' ? 'wood' : 'metal'), P('half', o.roof || shade(w, -0.2), [0.65, 0.82, 0.65], [0, 1.0, 0], [0, 0, Math.PI / 2]), P('flat', shade(w, -0.35), [0.32, 0.36, 0.02], [0, 0.36, 0.63])]
  out.push(...tag([P('flat', mix(c.wood, '#f1d3a0', 0.35), [0.16, 0.16, 0.16], [0.6, 0.16, 0.8])], 'wood'))
  return { parts: out, top: 1.6 }
}
function temple(c, era, o) {
  const w = o.color || (era === 'future' ? '#e6ebf3' : '#efe7d6'), r = o.roof || (era === 'old' ? '#6b4a3a' : '#7f8796')
  const out = [...tag([P('box', w, [0.45, 0.5, 0.7], [0, 0.5, 0.05])], 'wall'), ...tag([gable(r, 0.76, 0.52, [0, 1.0, 0.05], false)], 'roof'), ...tag([P('box', w, [0.24, 0.85, 0.24], [0, 0.85, -0.55])], 'wall'), ...tag([P('cone', r, [0.3, 0.55, 0.3], [0, 2.25, -0.55])], 'roof')]
  out.push(P('flat', '#ffd98a', [0.1, 0.24, 0.02], [0, 0.28, 0.76], null, 0.6), win(0, 1.35, -0.3, '#ffd98a', 0.6, 0.08, 0.12), P('ball', c.gold, [0.06, 0.06, 0.06], [0, 2.85, -0.55], null, 0.6))
  return { parts: out, top: 3 }
}

const BUILD = { house, apartment, hall, farm, greenhouse, mine, lumber, factory, market, windmill, solar, plant, dock, park, well, tower, dome, warehouse, temple }

// Своя модель из деталей темы (model списком): рисуется на одну клетку (x, z от -1 до 1, низ y = 0), 2x2 крупнее
// в 1.9 раза; верх по самой высокой детали (значки нужд и надписи над ним).
export function partsModel(parts, size = 1) {
  const k = size === 2 ? 1.9 : 1
  const out = parts.map(([shape, col, s, p, r, glow]) => P(shape, col, s.map((v) => v * k), p.map((v) => v * k), r, glow))
  const top = out.reduce((m, q) => Math.max(m, q.p[1] + q.s[1]), 0.5)
  return { parts: out, spin: null, smoke: null, top }
}

// Модель постройки: своя (def.parts) или готовая по имени; 2x2 крупнее в 1.9 раза (кроме главного здания:
// оно и так на 2x2), чтобы занимать свои клетки.
export function modelOf(def, era, c) {
  if (def.parts) return partsModel(def.parts, def.size)
  const fn = BUILD[def.model] || BUILD.factory
  const m = fn(c, era, { color: def.color, roof: def.roof })
  const k = def.size === 2 && def.model !== 'hall' ? 1.9 : 1
  if (k !== 1) {
    const big = (p) => ({ ...p, s: p.s.map((v) => v * k), p: p.p.map((v) => v * k) })
    m.parts = m.parts.map(big)
    if (m.spin) m.spin = { ...m.spin, parts: m.spin.parts.map(big), at: m.spin.at.map((v) => v * k) }
    if (m.smoke) m.smoke = m.smoke.map((v) => v * k)
    m.top *= k
  }
  return { spin: null, smoke: null, ...m }
}

// Строительные леса: стойки и настил вокруг квадрата size клеток (клетка 2 единицы).
export function scaffoldParts(size, c) {
  const h = size - 0.12, out = []
  for (const x of [-h, h]) for (const z of [-h, h]) out.push(P('flat', '#c9a46a', [0.04, 0.7, 0.04], [x, 0.7, z]))
  for (const y of [0.5, 1.2]) for (const [x, z, a] of [[0, -h, 0], [0, h, 0], [-h, 0, 1], [h, 0, 1]]) out.push(P('flat', '#b8894f', a ? [0.03, 0.03, h] : [h, 0.03, 0.03], [x, y, z]))
  out.push(P('flat', c.accent, [0.18, 0.12, 0.02], [0, 0.35, h + 0.02], null, 0.5))
  return out
}
