/*
 * look3d-set.js: вид деталей набора по сеттингу.
 *
 * Детали: строительные блоки, а не готовая сцена одного вида; ворота-формулы, перила,
 * бочки, ящики, флаги, башни и замки сами берут вид мира. Средневековье: каменная арка с
 * цветной панелью и гербовым щитом, синее знамя, башня с конической крышей; киберпанк:
 * тёмный металл и неон; пустыня: песчаник со стрельчатой аркой; и так далее (KITS).
 * Стиль кладёт сверху склейка деталей (look3d-parts.js): грани у low-poly, мягкие формы и
 * обводка у мультяшного, кубики у вокселей. Вызовы игры прежние: L.prop('gate', { tone, text, w }).
 * Мост и то, что под ним, по тому же KITS собирает look3d-bridge.js.
 * Детали помечены поверхностью библиотеки текстур (tag: wall кладка, wood дерево, roof кровля,
 * metal металл; look3d-texlib.js): есть нарисованная текстура сеттинга и стиля, она ляжет на них.
 */
import { P, mix, shade, tag } from './look3d-base.js'

// bridge мост (look3d-bridge.js), gate ворота, rail перила, barrel и crate бочка и ящик, flag флаг,
// tower башня, under что под мостом (look3d-bridge.js UNDER), isles что растёт на островах у моста.
export const KITS = {
  nature: { bridge: 'wood', gate: 'wood', rail: 'wood', barrel: 'wood', crate: 'wood', flag: 'pennant', tower: 'castle', under: 'sea', isles: 'pine tree bush rock' },
  medieval: { bridge: 'stone', gate: 'arch', rail: 'stone', barrel: 'wood', crate: 'wood', flag: 'banner', tower: 'castle', under: 'sea', isles: 'pine tower castle rock bush' },
  fantasy: { bridge: 'stone', gate: 'arch', rail: 'stone', barrel: 'wood', crate: 'wood', flag: 'banner', tower: 'castle', under: 'sea', isles: 'tree mushroom crystal tower castle' },
  cyberpunk: { bridge: 'neon', gate: 'neon', rail: 'neon', barrel: 'metal', crate: 'metal', flag: 'holo', tower: 'spire', under: 'open', isles: '' },
  retro: { bridge: 'synth', gate: 'synth', rail: 'neon', barrel: 'metal', crate: 'metal', flag: 'holo', tower: 'spire', under: 'open', isles: '' },
  modern: { bridge: 'suspension', gate: 'frame', rail: 'guard', barrel: 'wood', crate: 'wood', flag: 'flag', tower: 'lighthouse', under: 'open', isles: '' },
  space: { bridge: 'metal', gate: 'portal', rail: 'metal', barrel: 'metal', crate: 'metal', flag: 'holo', tower: 'spire', under: 'void', isles: 'rock crystal crater' },
  underwater: { bridge: 'coral', gate: 'coral', rail: 'rope', barrel: 'wood', crate: 'wood', flag: 'pennant', tower: 'castle', under: 'trench', isles: 'coral seaweed rock shell' },
  desert: { bridge: 'clay', gate: 'clay', rail: 'clay', barrel: 'wood', crate: 'wood', flag: 'pennant', tower: 'clay', under: 'canyon', isles: 'cactus acacia rock' },
}
export const kitOf = (look) => KITS[look && look.setting] || KITS.nature

// Снаряжение бойцов толпы по эпохе (look3d-crowd.js): squad свои, foe враги (без него как свои);
// helmet шлем, cape плащ, weapon оружие в правой руке. arms: что лежит на бочке при item: 'gun'.
// Средневековье как на концепте: свои в капелинах и плащах с мушкетами, враги в капюшонах с мечами.
export const GEAR = {
  nature: { squad: { helmet: 'cap', weapon: 'rifle' }, foe: { helmet: 'cap', weapon: 'none' }, arms: 'gun' },
  medieval: { squad: { helmet: 'kettle', cape: true, weapon: 'musket' }, foe: { helmet: 'hood', weapon: 'sword' }, arms: 'musket' },
  fantasy: { squad: { helmet: 'hood', cape: true, weapon: 'bow' }, foe: { helmet: 'horned', weapon: 'sword' }, arms: 'bow' },
  cyberpunk: { squad: { helmet: 'visor', weapon: 'blaster' }, arms: 'blaster' },
  retro: { squad: { helmet: 'visor', weapon: 'blaster' }, arms: 'blaster' },
  modern: { squad: { helmet: 'helmet', weapon: 'rifle' }, foe: { helmet: 'cap', weapon: 'pistol' }, arms: 'gun' },
  space: { squad: { helmet: 'visor', weapon: 'blaster' }, arms: 'blaster' },
  underwater: { squad: { helmet: 'visor', weapon: 'spear' }, arms: 'harpoon' },
  desert: { squad: { helmet: 'hat', weapon: 'rifle' }, foe: { helmet: 'hood', weapon: 'sword' }, arms: 'gun' },
}
export const gearOf = (look) => GEAR[look && look.setting] || GEAR.nature
export const armsOf = (look) => gearOf(look).arms

// Камень кладки по виду: серо-бежевый у замка, песчаник у пустыни, тёмный камень на дне.
export const stoneOf = (c, kind) => kind === 'clay' ? mix(c.path, c.rock, 0.3) : kind === 'coral' ? mix(c.rock, c.ground, 0.2) : mix(c.rock, c.path, 0.35)
// Синий кровель и знамён (у фэнтези сиреневый): цвет «своих», как отряд на концепте.
export const royal = (c) => mix(c.sky, '#1f3f9e', 0.6)
const METAL = '#9aa3b8', DARK = '#232842'

// ---------- ворота ----------

const TONES = { good: '#3a8dff', bad: '#ff4a4a' }
// Знак числа на каменных воротах (как на концепте): + зелёный, × синий, − красный, ÷ фиолетовый.
const HUES = { '+': '#36b04a', '×': '#2f7fe6', x: '#2f7fe6', '*': '#2f7fe6', '−': '#e23f38', '-': '#e23f38', '÷': '#8b4fe0', '/': '#8b4fe0' }
const GOOD_HUE = { '+': 1, '×': 1, x: 1, '*': 1 }

// Цвет панели: свой color, иначе тон; у арок оттенок по знаку, но только внутри своего тона.
export function gateTint(kind, o) {
  if (o.color) return o.color
  const base = TONES[o.tone] || TONES.good
  if (kind !== 'arch') return base
  const ch = String(o.text == null ? '' : o.text).trim().charAt(0)
  return HUES[ch] && !!GOOD_HUE[ch] === (o.tone !== 'bad') ? HUES[ch] : base
}

// Кривая арки от левой пяты к правой: полукруг высотой rise или стрельчатая (два круга).
export function archCurve(a, ys, rise, pointed, n) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    if (!pointed) { const t = Math.PI * (1 - u); pts.push([a * Math.cos(t), ys + rise * Math.sin(t)]); continue }
    const left = u < 0.5, ph = (Math.PI / 3) * (left ? u * 2 : 2 - u * 2), k = rise / (Math.sqrt(3) * a)
    const x = -a + 2 * a * Math.cos(ph)
    pts.push([left ? -x : x, ys + k * 2 * a * Math.sin(ph)])
  }
  return pts
}
const curveY = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1) } return pts[pts.length - 1][1] }

const OWN_GATE = { wood: 1, neon: 1, synth: 1, portal: 1 }

// Размеры ворот: у формулы (tone) узкие под отряд, у обычных (табличка) широкие.
function gateSize(kind, o) {
  const tone = !!o.tone, w = (o.w || (tone ? 2.6 : 6)) / 2
  if (kind === 'arch' || kind === 'clay' || kind === 'coral') {
    const pw = tone ? Math.max(0.15, Math.min(0.24, w * 0.15)) : Math.min(0.8, w * 0.24), a = Math.max(0.12, w - 2 * pw)
    const ys = tone ? 1.5 : 1.75, rise = Math.min(a * (kind === 'clay' ? 1.15 : 0.95), tone ? 1.1 : 1.15), th = tone ? 0.2 : 0.3
    return { tone, w, pw, a, ys, rise, th, d: tone ? 0.28 : 0.5, yt: ys + rise + th + (tone ? 0.12 : 1.0), masonry: true }
  }
  const H = tone ? 2.0 : 3.7
  return { tone, w, H, a: Math.max(0.1, w - 0.26), d: 0.2 }
}

// Детали ворот вида kind. Табличку, панель и число добавляет look3d-parts.js по gateDress.
export function gateParts(kind, c, o) {
  const tint = gateTint(kind, o), z = gateSize(kind, o)
  if (z.masonry) return tag(masonryGate(kind, c, z, o.tone ? tint : c.accent), 'wall')
  if (kind === 'wood') return tag(woodGate(c, z, o.tone ? tint : c.accent), 'wood')
  if (kind === 'neon') return tag(neonGate(c, z, o.tone ? tint : c.glow), 'metal')
  if (kind === 'synth') return tag(synthGate(c, z, o.tone ? tint : c.danger), 'metal')
  if (kind === 'portal') return tag(portalGate(c, z, o.tone ? tint : c.accent), 'metal')
  return null // frame: прежние ворота look3d-parts.js
}

// Где панель с числом и табличка: { panel: { a, y0, y1, arch }, label: { y, w }, sign: { y, z, half } } или null (frame).
export function gateDress(kind, o) {
  const z = gateSize(kind, o)
  if (z.masonry) return {
    panel: { a: z.a - 0.01, y0: 0.03, y1: z.ys, arch: archCurve(z.a - 0.01, z.ys, z.rise, kind === 'clay', 14), opacity: 0.78, glow: 0.7 },
    label: { y: Math.min(1.2, (z.ys + z.rise * 0.6) / 2 + 0.1), w: Math.min(z.a * 1.8, 2.2) },
    sign: { y: z.ys + z.rise + z.th + 0.5, z: z.d + 0.03, half: z.a + 0.3 },
  }
  if (!OWN_GATE[kind]) return null
  return {
    panel: { a: z.a, y0: 0.05, y1: z.H - (kind === 'wood' ? 0.32 : 0.12), opacity: 0.55, glow: kind === 'wood' ? 0.35 : 0.6 },
    label: { y: Math.min(1.05, z.H * 0.48), w: Math.min(z.a * 1.8, 2.2) },
    sign: { y: z.H - 0.62, z: z.d + 0.05, half: z.w - 0.1 },
  }
}

function masonryGate(kind, c, z, tint) {
  const { tone, w, pw, a, ys, rise, th, d, yt } = z
  const st = stoneOf(c, kind), dark = shade(st, -0.2), lite = shade(st, 0.13), out = []
  const pts = archCurve(a, ys, rise, kind === 'clay', tone ? 8 : 10)
  const trim = mix(tint, '#ffffff', 0.25)
  for (const s of [-1, 1]) {
    const x = s * (w - pw)
    if (!tone && kind === 'arch') out.push(...roundTower(c, st, x, pw, yt + 0.55))
    else if (!tone && kind === 'clay') out.push(...clayTower(c, st, x, pw, yt + 0.4))
    else out.push(P('flat', st, [pw, yt / 2, d], [x, yt / 2, 0]))
    out.push(P('flat', dark, [pw + 0.05, 0.1, d + 0.05], [x, 0.1, 0]))
    // Кладка на лицевой стороне: камни через ряд светлее.
    if (tone || kind === 'coral') for (let y = 0.42, i = 0; y < ys - 0.1; y += 0.5, i++) out.push(P('flat', i % 2 ? lite : shade(st, -0.07), [pw * 0.82, 0.19, 0.04], [x + s * 0.02, y, d + 0.01]))
    // Цветная кромка по внутреннему краю: панель как будто светит на камень.
    out.push(P('flat', trim, [0.035, ys / 2 - 0.05, d * 0.6], [s * (a + 0.02), ys / 2, 0], null, 0.35))
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L
    const key = i === Math.floor((pts.length - 1) / 2) || i === Math.ceil((pts.length - 1) / 2) - 1
    out.push(P('flat', key ? lite : i % 2 ? st : shade(st, -0.06), [L / 2 + 0.02, th / 2, d + 0.02], [(x0 + x1) / 2 + nx * th / 2, (y0 + y1) / 2 + ny * th / 2, 0], [0, 0, Math.atan2(dy, dx)]))
    out.push(P('flat', trim, [L / 2, 0.03, d * 0.6], [(x0 + x1) / 2 - nx * 0.02, (y0 + y1) / 2 - ny * 0.02, 0], [0, 0, Math.atan2(dy, dx)], 0.35))
  }
  // Пазухи между аркой и верхом стены.
  const m = tone ? 6 : 10
  for (let k = 0; k < m; k++) {
    const xc = -a + (k + 0.5) * (2 * a / m), yb = curveY(pts, xc) + th * 0.8
    if (yt - yb > 0.04) out.push(P('flat', k % 2 ? st : shade(st, 0.04), [a / m + 0.01, (yt - yb) / 2, d * 0.92], [xc, (yt + yb) / 2, 0]))
  }
  out.push(P('flat', lite, [w + 0.06, 0.07, d + 0.06], [0, yt + 0.06, 0]))
  if (kind === 'clay') {
    // Песчаник: полоса изразцов под карнизом и ступенчатые зубцы, золотой шпиль.
    out.push(...tag([P('flat', mix(c.sky, '#1f8f9a', 0.55), [w + 0.02, 0.06, d + 0.02], [0, yt - 0.12, 0])], 0))
    const n = Math.max(3, Math.round((2 * w) / 0.55))
    for (let i = 0; i < n; i++) { const x = -w + 0.25 + (i * (2 * w - 0.5)) / (n - 1); out.push(P('flat', st, [0.13, 0.08, d * 0.8], [x, yt + 0.21, 0]), P('flat', lite, [0.07, 0.06, d * 0.7], [x, yt + 0.35, 0])) }
    out.push(...tag([P('ball', c.gold, [0.12, 0.12, 0.12], [0, yt + 0.5, 0]), P('cone', c.gold, [0.06, 0.16, 0.06], [0, yt + 0.76, 0])], 0))
    return out
  }
  const mw = tone ? 0.16 : 0.3, n = Math.max(2, Math.round((2 * w) / (mw * 4.8)))
  for (let i = 0; i < n; i++) { const x = -w + mw + (i * (2 * w - 2 * mw)) / (n - 1); out.push(P(kind === 'coral' ? 'rock' : 'flat', i % 2 ? st : shade(st, -0.05), [mw, mw * 0.9, d * 0.9], [x, yt + 0.13 + mw * 0.9, 0])) }
  if (kind === 'coral') {
    for (const s of [-1, 0.3, 1]) out.push(...coralTuft(c, s * (w - 0.2), yt + 0.15, d))
    out.push(...tag([P('dome', mix(c.danger, '#ffffff', 0.4), [0.26, 0.2, 0.18], [0, yt + 0.32, d * 0.4], [-0.5, 0, 0])], 0), P('ball', tint, [0.11, 0.11, 0.11], [0, yt + 0.42, d * 0.55], null, 0.8))
    return out
  }
  out.push(...shield(c, royal(c), tone ? 1 : 1.5, [0, yt + 0.45 + mw * 1.4, d * 0.5]))
  return out
}

// Гербовый щит: золотой кант, поле цвета, лилия-ромб посередине. at: место центра, k: размер.
function shield(c, col, k, at) {
  const [x, y, z] = at, g = c.gold
  return tag([
    P('flat', shade(g, -0.1), [0.26 * k, 0.2 * k, 0.05 * k], [x, y + 0.04 * k, z]),
    P('cone', shade(g, -0.1), [0.26 * k, 0.17 * k, 0.05 * k], [x, y - 0.32 * k, z], [0, 0, Math.PI]),
    P('flat', col, [0.21 * k, 0.17 * k, 0.06 * k], [x, y + 0.05 * k, z + 0.012]),
    P('cone', col, [0.21 * k, 0.13 * k, 0.06 * k], [x, y - 0.27 * k, z + 0.012], [0, 0, Math.PI]),
    P('oct', g, [0.06 * k, 0.12 * k, 0.04 * k], [x, y - 0.02 * k, z + 0.07 * k], null, 0.3),
    P('ball', g, [0.06 * k, 0.04 * k, 0.03 * k], [x - 0.08 * k, y - 0.03 * k, z + 0.06 * k], [0, 0, 0.6], 0.3),
    P('ball', g, [0.06 * k, 0.04 * k, 0.03 * k], [x + 0.08 * k, y - 0.03 * k, z + 0.06 * k], [0, 0, -0.6], 0.3),
  ], 0)
}

function coralTuft(c, x, y, d) {
  const col = [c.scenery, mix(c.scenery, c.accent, 0.45), mix(c.scenery, c.danger, 0.5)][Math.abs(Math.round(x * 3)) % 3], out = []
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + x; out.push(P('cyl', col, [0.05, 0.16, 0.05], [x + Math.cos(a) * 0.08, y + 0.16, Math.sin(a) * 0.08 * d], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]), P('ball', shade(col, 0.2), [0.07, 0.07, 0.07], [x + Math.cos(a) * 0.15, y + 0.32, Math.sin(a) * 0.12 * d])) }
  return tag(out, 0)
}

// Круглая башня у больших каменных ворот: зубцы кольцом, синяя коническая крыша, бойница.
function roundTower(c, st, x, r, h) {
  const out = [P('cyl', st, [r, h / 2, r], [x, h / 2, 0]), P('cyl', shade(st, 0.12), [r + 0.1, 0.13, r + 0.1], [x, h, 0])]
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; out.push(P('flat', st, [0.13, 0.13, 0.13], [x + Math.cos(a) * (r + 0.02), h + 0.26, Math.sin(a) * (r + 0.02)], [0, -a, 0])) }
  out.push(...tag([P('cone', royal(c), [r + 0.14, 0.75, r + 0.14], [x, h + 1.05, 0])], 'roof'), ...tag([P('ball', c.gold, [0.08, 0.08, 0.08], [x, h + 1.85, 0])], 0))
  out.push(...tag([P('flat', '#2b2430', [0.06, 0.2, 0.03], [x, h * 0.62, r + 0.005])], 0))
  return out
}
function clayTower(c, st, x, r, h) {
  return [P('flat', st, [r, h / 2, r], [x, h / 2, 0]), P('flat', shade(st, 0.12), [r + 0.08, 0.1, r + 0.08], [x, h, 0]), ...tag([P('dome', shade(st, 0.06), [r * 0.8, r * 0.8, r * 0.8], [x, h + 0.08, 0])], 'roof'), ...tag([P('ball', c.gold, [0.08, 0.08, 0.08], [x, h + r * 0.8 + 0.12, 0]), P('flat', '#3a2a24', [0.12, 0.22, 0.03], [x, h * 0.6, r + 0.005])], 0)]
}

function woodGate(c, z, tint) {
  const { tone, w, H } = z, wd = c.wood, out = []
  for (const s of [-1, 1]) {
    const x = s * (w - 0.14)
    out.push(P('cyl', wd, [0.14, H / 2, 0.14], [x, H / 2, 0]), P('cone', shade(wd, 0.14), [0.17, 0.13, 0.17], [x, H + 0.13, 0]), P('cyl', shade(wd, -0.18), [0.19, 0.08, 0.19], [x, 0.08, 0]))
  }
  out.push(P('cyl', shade(wd, 0.06), [0.12, w + 0.16, 0.12], [0, H - 0.16, 0], [0, 0, Math.PI / 2]))
  const n = Math.max(3, Math.round(w * 2.4))
  for (let i = 0; i < n; i++) { const x = -w + 0.2 + (i * (2 * w - 0.4)) / (n - 1); out.push(...tag([P('ball', shade(c.leaf, i % 2 ? 0.08 : -0.06), [0.2, 0.14, 0.16], [x, H - 0.04, 0.03])], 0)) }
  out.push(P('cyl', shade(wd, -0.2), [0.012, 0.12, 0.012], [0, H - 0.4, 0.1]), P('ball', tint, [0.1, 0.12, 0.1], [0, H - 0.6, 0.1], null, 0.7))
  for (const s of [-1, 1]) out.push(...tag([P('ball', '#ffffff', [0.06, 0.05, 0.05], [s * (w - 0.6), H + 0.06, 0.12])], 0), P('ball', '#ffd84a', [0.03, 0.03, 0.03], [s * (w - 0.6), H + 0.08, 0.16], null, 0.3))
  if (!tone) out.push(P('cyl', shade(wd, -0.08), [0.09, w - 0.1, 0.09], [0, H - 1.1, 0], [0, 0, Math.PI / 2]))
  return out
}

function neonGate(c, z, tint) {
  const { w, H } = z, out = []
  for (const s of [-1, 1]) {
    const x = s * (w - 0.13)
    out.push(P('box', DARK, [0.13, H / 2, 0.18], [x, H / 2, 0]), P('flat', '#363d5e', [0.18, 0.08, 0.23], [x, 0.08, 0]))
    for (const f of [-1, 1]) out.push(P('flat', tint, [0.025, H / 2 - 0.1, 0.02], [x - s * 0.12, H / 2, f * 0.16], null, 1))
    out.push(P('cyl', '#363d5e', [0.02, 0.18, 0.02], [x, H + 0.36, 0]), P('ball', c.danger, [0.05, 0.05, 0.05], [x, H + 0.56, 0], null, 1))
  }
  out.push(P('box', DARK, [w + 0.05, 0.13, 0.2], [0, H + 0.05, 0]))
  for (const f of [-1, 1]) out.push(P('flat', tint, [w - 0.12, 0.025, 0.02], [0, H - 0.06, f * 0.19], null, 1))
  return out
}

function synthGate(c, z, tint) {
  const { w, H } = z, out = [], hi = mix(tint, '#ffffff', 0.45)
  for (const s of [-1, 1]) {
    const x = s * (w - 0.08)
    out.push(P('cyl', tint, [0.06, H / 2, 0.06], [x, H / 2 + 0.05, 0], null, 1), P('ball', hi, [0.085, 0.085, 0.085], [x, H + 0.05, 0], null, 1))
    out.push(P('cyl', '#c9cfe6', [0.17, 0.1, 0.17], [x, 0.1, 0]), P('cyl', hi, [0.03, H / 2 - 0.15, 0.03], [x - s * 0.16, H / 2, 0], null, 1))
  }
  out.push(P('cyl', tint, [0.06, w - 0.08, 0.06], [0, H + 0.05, 0], [0, 0, Math.PI / 2], 1), P('cyl', hi, [0.03, w - 0.25, 0.03], [0, H - 0.12, 0], [0, 0, Math.PI / 2], 1))
  return out
}

function portalGate(c, z, tint) {
  const { w, H } = z, out = [], m = METAL, dk = shade(METAL, -0.3)
  for (const s of [-1, 1]) {
    const x = s * (w - 0.15)
    out.push(P('box', m, [0.15, H / 2 - 0.2, 0.22], [x, H / 2 - 0.15, 0]), P('flat', m, [0.15, 0.34, 0.22], [s * (w - 0.33), H - 0.08, 0], [0, 0, s * Math.PI / 4]))
    out.push(P('cyl', dk, [0.32, 0.06, 0.32], [x, 0.06, 0]))
    for (let y = 0.4; y < H - 0.4; y += 0.45) out.push(P('ball', tint, [0.05, 0.05, 0.03], [x, y, 0.23], null, 1))
  }
  out.push(P('box', m, [w - 0.5, 0.15, 0.22], [0, H + 0.1, 0]), P('flat', tint, [w - 0.6, 0.025, 0.02], [0, H - 0.03, 0.23], null, 1))
  out.push(P('cyl', dk, [0.03, 0.25, 0.03], [0, H + 0.45, 0]), P('ball', c.danger, [0.06, 0.06, 0.06], [0, H + 0.72, 0], null, 1))
  return out
}

// ---------- перила, флаги, башни, замок, бочка, ящик ----------

// Перила дороги (L.road({ rails })): кусок на 4 единицы вдоль z.
export function railParts(kind, c) {
  const st = stoneOf(c, kind), lite = shade(st, 0.12)
  if (kind === 'stone') return tag([P('flat', st, [0.22, 0.32, 2.0], [0, 0.32, 0]), P('flat', lite, [0.26, 0.05, 2.02], [0, 0.67, 0]), P('flat', shade(st, -0.06), [0.22, 0.17, 0.5], [0, 0.88, 0])], 'wall')
  if (kind === 'clay') return tag([P('flat', st, [0.2, 0.32, 2.0], [0, 0.32, 0]), P('cyl', lite, [0.21, 2.0, 0.21], [0, 0.64, 0], [Math.PI / 2, 0, 0])], 'wall')
  if (kind === 'wood' || kind === 'rope') {
    const wd = c.wood, out = []
    for (const z of [-1, 1]) out.push(P('cyl', wd, [0.07, 0.48, 0.07], [0, 0.48, z]), P('cone', shade(wd, 0.12), [0.08, 0.06, 0.08], [0, 1.0, z]))
    if (kind === 'rope') out.push(...tag([P('cyl', mix(wd, '#f2dcb0', 0.6), [0.025, 2.0, 0.025], [0, 0.82, 0], [Math.PI / 2, 0, 0])], 0))
    else out.push(P('flat', shade(wd, 0.06), [0.04, 0.05, 2.0], [0.05, 0.8, 0]), P('flat', shade(wd, -0.05), [0.04, 0.05, 2.0], [0.05, 0.45, 0]))
    return tag(out, 'wood')
  }
  if (kind === 'neon') return tag([P('box', '#2a2f4a', [0.07, 0.3, 2.0], [0, 0.3, 0]), P('flat', c.glow, [0.025, 0.025, 2.0], [0, 0.63, 0], null, 1), P('flat', c.danger, [0.02, 0.02, 2.0], [0.075, 0.25, 0], null, 1)], 'metal')
  if (kind === 'metal') {
    const out = [P('cyl', '#b8c0d0', [0.05, 2.0, 0.05], [0, 0.72, 0], [Math.PI / 2, 0, 0]), P('ball', c.accent, [0.05, 0.05, 0.05], [0, 0.8, 0], null, 1)]
    for (const z of [-1, 1]) out.push(P('cyl', '#7d8492', [0.04, 0.36, 0.04], [0, 0.36, z]))
    return tag(out, 'metal')
  }
  return null // guard: прежний отбойник
}

// Флаг: banner знамя (средневековье), pennant вымпел, holo светящаяся панель, flag прежний.
// color: цвет полотна (иначе синий своих у знамени, цвет врагов у вымпела, неон у панели).
export function flagParts(kind, c, color) {
  if (kind === 'banner') {
    const bl = color || royal(c), g = c.gold, wd = shade(c.wood, -0.05)
    return [
      P('cyl', wd, [0.045, 1.28, 0.045], [0, 1.28, 0]), P('cyl', shade(wd, -0.2), [0.12, 0.06, 0.12], [0, 0.06, 0]),
      P('cyl', wd, [0.03, 0.34, 0.03], [0, 2.32, 0.05], [0, 0, Math.PI / 2]), P('ball', g, [0.05, 0.05, 0.05], [-0.35, 2.32, 0.05]), P('ball', g, [0.05, 0.05, 0.05], [0.35, 2.32, 0.05]),
      P('cone', g, [0.07, 0.13, 0.07], [0, 2.7, 0]), P('ball', g, [0.06, 0.06, 0.06], [0, 2.56, 0]),
      P('flat', bl, [0.29, 0.5, 0.02], [0, 1.78, 0.07]), P('flat', g, [0.3, 0.035, 0.025], [0, 2.25, 0.07]),
      P('cone', bl, [0.145, 0.13, 0.02], [-0.145, 1.15, 0.07], [0, 0, Math.PI]), P('cone', bl, [0.145, 0.13, 0.02], [0.145, 1.15, 0.07], [0, 0, Math.PI]),
      P('oct', g, [0.08, 0.14, 0.03], [0, 1.86, 0.1], null, 0.3), P('ball', g, [0.06, 0.04, 0.025], [-0.1, 1.82, 0.1], [0, 0, 0.6], 0.3), P('ball', g, [0.06, 0.04, 0.025], [0.1, 1.82, 0.1], [0, 0, -0.6], 0.3),
    ]
  }
  const cl = color || c.danger
  if (kind === 'pennant') return [P('cyl', c.wood, [0.04, 1.15, 0.04], [0, 1.15, 0]), P('ball', c.gold, [0.06, 0.06, 0.06], [0, 2.34, 0]), P('cone', cl, [0.18, 0.38, 0.02], [0.38, 2.02, 0], [0, 0, -Math.PI / 2]), P('cone', mix(cl, '#ffffff', 0.3), [0.07, 0.15, 0.025], [0.15, 2.02, 0], [0, 0, -Math.PI / 2])]
  if (kind === 'holo') return [P('cyl', '#8a90a0', [0.04, 1.15, 0.04], [0, 1.15, 0]), P('cyl', '#5d6478', [0.12, 0.05, 0.12], [0, 0.05, 0]), P('flat', color || c.glow, [0.32, 0.2, 0.015], [0.34, 1.95, 0], null, 0.9), P('flat', c.danger, [0.32, 0.02, 0.02], [0.34, 1.73, 0], null, 1), P('ball', c.danger, [0.05, 0.05, 0.05], [0, 2.34, 0], null, 1)]
  return null
}

// Башня: castle каменная с конической крышей, clay песчаник с куполом, spire неоновый шпиль, lighthouse маяк.
export function towerParts(kind, c) {
  if (kind === 'clay') {
    const st = stoneOf(c, 'clay')
    return tag([P('flat', st, [0.8, 1.8, 0.8], [0, 1.8, 0]), ...tag([P('flat', mix(c.sky, '#1f8f9a', 0.55), [0.82, 0.08, 0.82], [0, 3.1, 0])], 0), P('flat', shade(st, 0.12), [0.92, 0.12, 0.92], [0, 3.62, 0]), ...tag([P('dome', shade(st, 0.06), [0.62, 0.62, 0.62], [0, 3.72, 0])], 'roof'), ...tag([P('ball', c.gold, [0.1, 0.1, 0.1], [0, 4.42, 0]), P('flat', '#3a2a24', [0.16, 0.28, 0.03], [0, 2.3, 0.81]), P('flat', '#3a2a24', [0.16, 0.28, 0.03], [0, 2.3, -0.81])], 0)], 'wall')
  }
  if (kind === 'spire') {
    const out = [P('cyl', DARK, [0.7, 1.4, 0.7], [0, 1.4, 0]), P('cyl', '#2f3550', [0.45, 1.2, 0.45], [0, 4.0, 0]), P('cyl', '#3a4060', [0.06, 0.9, 0.06], [0, 6.0, 0]), P('ball', c.danger, [0.12, 0.12, 0.12], [0, 7.0, 0], null, 1)]
    for (const y of [0.8, 2.0, 2.8]) out.push(P('cyl', c.glow, [0.72, 0.04, 0.72], [0, y, 0], null, 1))
    for (const y of [3.4, 4.6]) out.push(P('cyl', c.danger, [0.47, 0.04, 0.47], [0, y, 0], null, 1))
    return tag(out, 'metal')
  }
  if (kind === 'lighthouse') {
    const out = []
    for (let i = 0; i < 4; i++) out.push(P('cyl', i % 2 ? c.danger : '#f4f1ea', [0.8 - i * 0.07, 0.5, 0.8 - i * 0.07], [0, 0.5 + i, 0]))
    out.push(P('cyl', '#3a3f4f', [0.75, 0.08, 0.75], [0, 4.05, 0]), P('cyl', '#fff3c4', [0.32, 0.32, 0.32], [0, 4.45, 0], null, 1), P('cone', c.danger, [0.48, 0.32, 0.48], [0, 5.08, 0]))
    return out
  }
  const st = mix(stoneOf(c, 'stone'), '#ffffff', 0.18), out = [
    P('cyl', st, [0.9, 1.75, 0.9], [0, 1.75, 0]), P('cyl', shade(st, -0.12), [1.0, 0.2, 1.0], [0, 0.2, 0]),
    P('cyl', shade(st, 0.08), [1.08, 0.2, 1.08], [0, 3.5, 0]),
    ...tag([P('cone', royal(c), [1.2, 1.0, 1.2], [0, 4.85, 0])], 'roof'), ...tag([P('ball', c.gold, [0.09, 0.09, 0.09], [0, 5.9, 0]),
      P('cyl', c.wood, [0.03, 0.35, 0.03], [0, 6.2, 0]), P('flat', c.danger, [0.28, 0.13, 0.02], [0.28, 6.4, 0]),
      P('box', '#3a2a35', [0.22, 0.38, 0.06], [0, 0.42, 0.88])], 0),
  ]
  for (const [y, a] of [[2.35, 0], [2.35, Math.PI], [1.4, Math.PI / 2], [1.4, -Math.PI / 2]]) out.push(...tag([P('flat', '#3a2f3d', [0.09, 0.2, 0.05], [Math.sin(a) * 0.9, y, Math.cos(a) * 0.9], [0, a, 0])], 0))
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; out.push(P('flat', shade(st, 0.08), [0.2, 0.18, 0.18], [Math.cos(a) * 1.0, 3.85, Math.sin(a) * 1.0], [0, -a, 0])) }
  return tag(out, 'wall')
}

// Замок на остров или холм: стены с зубцами, башни по углам (вид башни сеттинга), донжон.
export function castleParts(kind, c, r) {
  const st = kind === 'clay' ? stoneOf(c, 'clay') : mix(stoneOf(c, 'stone'), '#ffffff', 0.12), lite = shade(st, 0.1), out = []
  const k = 0.62, R = 2.2
  const sub = (pcs, dx, dz) => pcs.map((pc) => ({ ...pc, s: pc.s.map((v) => v * k), p: [pc.p[0] * k + dx, pc.p[1] * k, pc.p[2] * k + dz] }))
  for (const [dx, dz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) out.push(...sub(towerParts(kind, c), dx, dz))
  for (const [x, z, sx, sz] of [[0, -R, R, 0.25], [0, R, R, 0.25], [-R, 0, 0.25, R], [R, 0, 0.25, R]]) {
    out.push(P('flat', st, [sx, 0.85, sz], [x, 0.85, z]), P('flat', lite, [sx + 0.04, 0.06, sz + 0.04], [x, 1.72, z]))
    const n = 5
    for (let i = 0; i < n; i++) { const t = -1 + (2 * (i + 0.5)) / n; out.push(P('flat', st, [sx > sz ? 0.16 : 0.22, 0.14, sz > sx ? 0.16 : 0.22], [x + (sx > sz ? t * sx * 0.8 : 0), 1.9, z + (sz > sx ? t * sz * 0.8 : 0)])) }
  }
  const h = 2.4 + r() * 0.8
  out.push(P('flat', st, [0.95, h / 2, 0.95], [0, h / 2, 0]), P('flat', lite, [1.02, 0.08, 1.02], [0, h, 0]))
  if (kind === 'clay') out.push(...tag([P('dome', lite, [0.8, 0.8, 0.8], [0, h, 0])], 'roof'))
  else out.push(...tag([P('cone', royal(c), [1.15, 0.85, 1.15], [0, h + 0.85, 0])], 'roof'), ...tag([P('cyl', c.wood, [0.03, 0.3, 0.03], [0, h + 1.95, 0]), P('flat', c.danger, [0.26, 0.12, 0.02], [0.26, h + 2.1, 0])], 0))
  out.push(...tag([P('box', '#3a2a35', [0.3, 0.42, 0.06], [0, 0.42, R + 0.24])], 0))
  return tag(out, 'wall')
}

// Бочка: metal стальная с неоновым поясом, иначе прежняя деревянная (null).
export function barrelParts(kind, c) {
  if (kind !== 'metal') return null
  const m = '#5f6a80', band = c.glow || c.accent
  return tag([
    P('cyl', m, [0.42, 0.5, 0.42], [0, 0.5, 0]), P('cyl', shade(m, 0.15), [0.44, 0.03, 0.44], [0, 0.22, 0]), P('cyl', shade(m, 0.15), [0.44, 0.03, 0.44], [0, 0.78, 0]),
    P('cyl', band, [0.43, 0.035, 0.43], [0, 0.94, 0], null, 1), P('cyl', shade(m, -0.25), [0.36, 0.02, 0.36], [0, 1.0, 0]), P('cyl', shade(m, -0.1), [0.06, 0.03, 0.06], [0.2, 1.03, 0]),
  ], 'metal')
}

// Ящик: wood дощатый с крестом на каждой стороне (как на концепте), metal с неоновыми рёбрами.
export function crateParts(kind, c) {
  if (kind === 'metal') {
    const m = '#3a4060', out = [P('box', m, [0.5, 0.5, 0.5], [0, 0.5, 0])]
    for (const y of [0.03, 0.97]) for (const [sx, sz] of [[0.52, 0.03], [0.03, 0.52]]) for (const s of [-1, 1]) out.push(P('flat', c.glow, [sx, 0.025, sz], sx > sz ? [0, y, s * 0.5] : [s * 0.5, y, 0], null, 1))
    out.push(P('flat', shade(m, 0.2), [0.3, 0.2, 0.02], [0, 0.5, 0.505]), P('flat', shade(m, 0.2), [0.3, 0.2, 0.02], [0, 0.5, -0.505]))
    return tag(out, 'metal')
  }
  const w = mix(c.wood, '#e8c590', 0.45), f = shade(mix(c.wood, '#c99a62', 0.3), -0.05), out = [P('flat', shade(w, -0.06), [0.47, 0.47, 0.47], [0, 0.5, 0])]
  // Рёбра каркаса и крест-накрест доска на каждой стороне.
  for (const y of [0.05, 0.95]) for (const s of [-1, 1]) out.push(P('flat', f, [0.52, 0.05, 0.05], [0, y, s * 0.47]), P('flat', f, [0.05, 0.05, 0.47], [s * 0.47, y, 0]))
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(P('flat', f, [0.05, 0.45, 0.05], [x * 0.47, 0.5, z * 0.47]))
  for (const s of [-1, 1]) {
    out.push(P('flat', w, [0.6, 0.05, 0.03], [0, 0.5, s * 0.49], [0, 0, 0.785]), P('flat', w, [0.6, 0.05, 0.03], [0, 0.5, s * 0.49], [0, 0, -0.785]))
    out.push(P('flat', w, [0.03, 0.05, 0.6], [s * 0.49, 0.5, 0], [0.785, 0, 0]), P('flat', w, [0.03, 0.05, 0.6], [s * 0.49, 0.5, 0], [-0.785, 0, 0]))
  }
  return tag(out, 'wood')
}
