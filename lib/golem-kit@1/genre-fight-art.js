/*
 * genre-fight-art.js: картинки движка «файтинг» (genre-fight.js) в стиле и сеттинге темы. Арена: небо и дальние
 * слои look2d с параллаксом, свои предметы фона двумя слоями (дальний медленнее камеры, ближний с ней), пол по
 * виду арены, время суток, пятна света. Бойцы: L.fighter (кадры кодом по суставам, в пиксель-арте на сетке набора)
 * или свой рисунок пикселями (Golem.px) с позой поворотом и сжатием. Портреты для меню без Phaser.
 * Рисунки кистью стиля: toon толстая обводка, anime тонкая, minimal без обводки, neon свечение; пиксель и ретро
 * получают сетку и палитру от look2d и прохода камеры look-retro.js.
 *
 *   buildArena(scene, L, T, arena, lay)      fighterSprite(scene, L, T, F, S)      portrait(T, F, px)
 */
import { pixCanvas } from './genre-match3-art.js'

const G = () => globalThis.Golem
const PIX = (st) => st === 'pixel' || st === 'voxel' || st === '8bit' || st === '16bit' || st === '32bit'
const styleOf = (T) => (T.style === 'lowpoly' ? 'toon' : PIX(T.style) ? 'pixel' : T.style)
// Холст сразу с willReadFrequently: ретро-правила (look-retro.js) читают его пиксели не раз.
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); c.getContext('2d', { willReadFrequently: true }); return c }
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)

// Что стоит на арене: back (дальний слой с параллаксом), near (у пола, с камерой). Имена L.tex или свои рисунки.
export const PROPS = {
  dojo: { back: ['banner', 'pillar', 'banner', 'pillar'], near: ['lantern', 'lantern', 'barrel'] },
  street: { back: ['building', 'building', 'building', 'building', 'building'], near: ['lamp', 'barrel', 'crate', 'sign'] },
  temple: { back: ['pillar', 'statue', 'pillar', 'statue'], near: ['torch', 'torch', 'rock'] },
  forest: { back: ['pine', 'tree', 'pine', 'tree', 'pine'], near: ['bush', 'rock', 'lantern', 'bush'] },
  castle: { back: ['tower', 'banner', 'tower', 'banner'], near: ['torch', 'barrel', 'torch'] },
  lab: { back: ['monitor', 'pipe', 'monitor', 'pipe'], near: ['crate', 'lamp', 'pipe'] },
  ship: { back: ['mast', 'mast', 'mast'], near: ['barrel', 'crate', 'barrel'] },
  beach: { back: ['palm', 'rock', 'palm', 'palm'], near: ['rock', 'bush', 'palm'] },
  cave: { back: ['crystal', 'rock', 'crystal', 'rock'], near: ['torch', 'crystal', 'rock'] },
  rooftop: { back: ['building', 'building', 'building', 'building'], near: ['pipe', 'sign', 'lamp'] },
  ring: { back: ['crowd', 'crowd', 'crowd', 'crowd'], near: ['post', 'post'] },
  throne: { back: ['pillar', 'throne', 'pillar', 'banner'], near: ['torch', 'banner', 'torch'] },
}
const LTEX = { tree: 'tree', pine: 'pine', bush: 'bush', rock: 'rock', crate: 'crate' }
// Высота предмета в росте бойца.
const SIZE = { banner: 1.7, pillar: 2.4, lantern: 1.25, barrel: 0.55, building: 2.6, tower: 3, lamp: 1.6, crate: 0.6, sign: 0.9, statue: 2.1, torch: 1.3, monitor: 1.5, pipe: 2.4, mast: 3, palm: 2.4, crystal: 1.1, crowd: 1.1, post: 1.15, throne: 2.2, tree: 2.6, pine: 2.8, bush: 0.7, rock: 0.75 }
const GLOWS = new Set(['lantern', 'lamp', 'torch', 'sign', 'monitor', 'crystal'])

// Кисть стиля на холсте: тело (заливка, свет, обводка), линия.
function brush(x, s, st, ink) {
  const lw = st === 'toon' || st === 'pixel' ? Math.max(1.5, s * 0.03) : st === 'anime' ? Math.max(1, s * 0.016) : st === 'neon' ? Math.max(1.2, s * 0.02) : 0
  return {
    body(path, col) {
      x.save(); path(x)
      if (st === 'neon') { x.fillStyle = mix(col, '#05030f', 0.7); x.fill(); x.shadowColor = col; x.shadowBlur = s * 0.08; x.lineWidth = lw; x.strokeStyle = col; x.stroke(); x.restore(); return }
      const g = x.createLinearGradient(0, 0, 0, s)
      g.addColorStop(0, mix(col, '#ffffff', st === 'minimal' ? 0.18 : 0.22)); g.addColorStop(1, shade(col, -0.25))
      x.fillStyle = st === 'minimal' ? mix(col, '#ffffff', 0.12) : g; x.fill(); x.restore()
      if (lw) { x.save(); path(x); x.lineJoin = 'round'; x.lineWidth = lw; x.strokeStyle = ink; x.stroke(); x.restore() }
    },
    line(path, col, w) { x.save(); path(x); x.lineCap = x.lineJoin = 'round'; x.lineWidth = w; x.strokeStyle = col; if (st === 'neon') { x.shadowColor = col; x.shadowBlur = s * 0.06 } x.stroke(); x.restore() },
    glow(cx, cy, r, col) { x.save(); const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.restore() },
  }
}
const R = (X, Y, w, h) => (x) => { x.beginPath(); x.rect(X, Y, w, h) }
const RR = (X, Y, w, h, r) => (x) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() }
const E = (cx, cy, rx, ry) => (x) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2) }
const PL = (pts) => (x) => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath() }
const LN = (pts) => (x) => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]) }

// Свои предметы фона: рисунок в холсте w x h, низ по центру, цвета из палитры сеттинга P и света арены.
const PAINT = {
  banner(b, w, h, P, o) { b.line(LN([w * 0.5, h, w * 0.5, h * 0.02]), shade(P.wood, -0.2), w * 0.08); b.body(PL([w * 0.18, h * 0.08, w * 0.82, h * 0.08, w * 0.82, h * 0.7, w * 0.5, h * 0.62, w * 0.18, h * 0.7]), o.accent); b.body(E(w * 0.5, h * 0.33, w * 0.18, w * 0.18), P.gold || '#ffd23f') },
  pillar(b, w, h, P) { const c = mix(P.rock, '#ffffff', 0.25); b.body(R(w * 0.22, h * 0.1, w * 0.56, h * 0.84), c); b.body(R(w * 0.1, h * 0.02, w * 0.8, h * 0.09), shade(c, -0.08)); b.body(R(w * 0.1, h * 0.92, w * 0.8, h * 0.08), shade(c, -0.12)); for (let i = 1; i < 4; i++) b.line(LN([w * (0.22 + i * 0.14), h * 0.14, w * (0.22 + i * 0.14), h * 0.9]), shade(c, -0.2), w * 0.02) },
  lantern(b, w, h, P, o) { b.line(LN([w * 0.5, h, w * 0.5, h * 0.42]), shade(P.wood, -0.3), w * 0.1); b.glow(w * 0.5, h * 0.24, w * 0.55, 'rgba(255,190,110,.55)'); b.body(RR(w * 0.2, h * 0.08, w * 0.6, h * 0.34, w * 0.2), o.light || '#ff5a3c'); b.body(R(w * 0.3, h * 0.02, w * 0.4, h * 0.07), '#2a1a12'); b.body(R(w * 0.3, h * 0.41, w * 0.4, h * 0.05), '#2a1a12') },
  barrel(b, w, h, P) { b.body(RR(w * 0.12, h * 0.04, w * 0.76, h * 0.94, w * 0.18), P.wood); b.line(LN([w * 0.12, h * 0.3, w * 0.88, h * 0.3]), '#3a3a44', h * 0.06); b.line(LN([w * 0.12, h * 0.72, w * 0.88, h * 0.72]), '#3a3a44', h * 0.06) },
  building(b, w, h, P, o) {
    const dark = o.time === 'night' || o.time === 'dusk', c = o.stone ? mix(P.rock, '#ffffff', 0.12) : dark ? mix(P.sky, '#0c0c1c', 0.6) : mix(P.rock, '#ffffff', 0.25)
    b.body(R(w * 0.06, h * 0.04, w * 0.88, h * 0.96), c)
    if (o.stone) { b.body(R(w * 0.02, 0, w * 0.96, h * 0.08), shade(c, -0.1)); for (let i = 0; i < 4; i++) b.body(R(w * (0.06 + i * 0.24), -h * 0.04, w * 0.14, h * 0.07), shade(c, -0.1)); b.body(RR(w * 0.4, h * 0.3, w * 0.2, h * 0.2, w * 0.1), '#1a1420'); return }
    const lit = dark ? (o.light || '#ffd36b') : mix(P.sky, '#ffffff', 0.5)
    for (let r = 0; r < 7; r++) for (let k = 0; k < 3; k++) { const on = ((r * 7 + k * 3 + o.seed) % 5) > 1; b.body(R(w * (0.16 + k * 0.26), h * (0.1 + r * 0.12), w * 0.16, h * 0.07), on ? lit : shade(c, -0.3)) }
  },
  lamp(b, w, h, P, o) { b.line(LN([w * 0.3, h, w * 0.3, h * 0.08, w * 0.7, h * 0.08]), '#3a3d48', w * 0.08); b.glow(w * 0.7, h * 0.12, w * 0.6, 'rgba(255,230,160,.6)'); b.body(RR(w * 0.56, h * 0.08, w * 0.3, h * 0.07, w * 0.04), o.light || '#ffe9a6') },
  sign(b, w, h, P, o) { const c = o.light || P.accent; b.glow(w * 0.5, h * 0.4, w * 0.6, 'rgba(255,80,180,.35)'); b.body(RR(w * 0.06, h * 0.06, w * 0.88, h * 0.62, w * 0.08), '#14101e'); b.line(RR(w * 0.12, h * 0.12, w * 0.76, h * 0.5, w * 0.06), c, w * 0.04); b.line(LN([w * 0.3, h * 0.68, w * 0.3, h]), '#3a3d48', w * 0.05); b.line(LN([w * 0.7, h * 0.68, w * 0.7, h]), '#3a3d48', w * 0.05) },
  statue(b, w, h, P) { const c = mix(P.rock, '#c8b890', 0.3); b.body(R(w * 0.15, h * 0.78, w * 0.7, h * 0.22), shade(c, -0.15)); b.body(PL([w * 0.32, h * 0.78, w * 0.36, h * 0.3, w * 0.5, h * 0.2, w * 0.64, h * 0.3, w * 0.68, h * 0.78]), c); b.body(E(w * 0.5, h * 0.14, w * 0.12, w * 0.12), c) },
  torch(b, w, h, P, o) { b.line(LN([w * 0.5, h, w * 0.5, h * 0.3]), shade(P.wood, -0.25), w * 0.12); b.glow(w * 0.5, h * 0.2, w * 0.7, 'rgba(255,150,60,.6)'); b.body(PL([w * 0.5, h * 0.02, w * 0.7, h * 0.24, w * 0.5, h * 0.32, w * 0.3, h * 0.24]), o.light || '#ff9a3c'); b.body(PL([w * 0.5, h * 0.12, w * 0.6, h * 0.24, w * 0.5, h * 0.29, w * 0.4, h * 0.24]), '#fff2a0') },
  monitor(b, w, h, P, o) { b.body(R(w * 0.42, h * 0.5, w * 0.16, h * 0.5), '#3a3d48'); b.body(RR(w * 0.06, h * 0.06, w * 0.88, h * 0.48, w * 0.05), '#1a1d28'); const c = o.light || P.accent; for (let i = 0; i < 4; i++) b.line(LN([w * 0.14, h * (0.14 + i * 0.09), w * (0.4 + ((i * 37) % 40) / 100), h * (0.14 + i * 0.09)]), c, h * 0.025) },
  pipe(b, w, h, P) { const c = mix(P.rock, '#8a96a8', 0.5); b.body(R(w * 0.2, 0, w * 0.24, h), c); b.body(R(w * 0.56, h * 0.12, w * 0.2, h * 0.88), shade(c, -0.1)); for (let i = 0; i < 4; i++) b.body(R(w * 0.14, h * (0.08 + i * 0.24), w * 0.36, h * 0.04), shade(c, -0.25)) },
  mast(b, w, h, P) { b.line(LN([w * 0.5, h, w * 0.5, 0]), P.wood, w * 0.07); b.line(LN([w * 0.12, h * 0.12, w * 0.88, h * 0.12]), P.wood, w * 0.05); b.body(PL([w * 0.16, h * 0.14, w * 0.84, h * 0.14, w * 0.78, h * 0.55, w * 0.22, h * 0.55]), '#efe6d2') },
  palm(b, w, h, P) { b.line(LN([w * 0.5, h, w * 0.46, h * 0.5, w * 0.52, h * 0.18]), P.wood, w * 0.1); const lf = P.leaf || '#4caf5a'; for (const a of [-2.6, -1.9, -1.2, -0.5, 0.2]) b.body(PL([w * 0.52, h * 0.18, w * 0.52 + Math.cos(a) * w * 0.48, h * 0.18 + Math.sin(a) * h * 0.08 + h * 0.12, w * 0.52 + Math.cos(a) * w * 0.3, h * 0.18 + h * 0.03]), lf) },
  crystal(b, w, h, P, o) { const c = o.light || P.accent; b.glow(w * 0.5, h * 0.5, w * 0.6, 'rgba(180,120,255,.35)'); b.body(PL([w * 0.5, 0, w * 0.68, h * 0.4, w * 0.6, h, w * 0.4, h, w * 0.32, h * 0.4]), c); b.body(PL([w * 0.2, h * 0.35, w * 0.32, h * 0.6, w * 0.28, h, w * 0.12, h, w * 0.08, h * 0.6]), shade(c, -0.15)); b.body(PL([w * 0.8, h * 0.45, w * 0.92, h * 0.65, w * 0.88, h, w * 0.72, h, w * 0.7, h * 0.65]), mix(c, '#ffffff', 0.25)) },
  crowd(b, w, h, P, o) { const cs = ['#3a2f4a', '#4a3a2a', '#2a3a4a', '#4a2a36']; for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { const cx = w * (0.07 + k * 0.143 + (r % 2) * 0.07), cy = h * (0.28 + r * 0.26); b.body(E(cx, cy + h * 0.1, w * 0.065, h * 0.12), cs[(k + r + o.seed) % 4]); b.body(E(cx, cy - h * 0.04, w * 0.045, w * 0.045), '#e0b48a') } },
  post(b, w, h, P, o) { b.body(R(w * 0.38, 0, w * 0.24, h), '#d8d8e0'); b.body(R(w * 0.32, 0, w * 0.36, h * 0.1), o.accent); for (let i = 0; i < 3; i++) b.line(LN([0, h * (0.2 + i * 0.22), w, h * (0.2 + i * 0.22)]), i === 1 ? '#ffffff' : o.accent, h * 0.03) },
  throne(b, w, h, P, o) { b.body(R(w * 0.18, 0, w * 0.64, h * 0.75), shade(o.accent, -0.35)); b.body(R(w * 0.1, h * 0.55, w * 0.8, h * 0.2), P.gold || '#ffd23f'); b.body(R(w * 0.14, h * 0.75, w * 0.72, h * 0.25), shade(P.rock, -0.1)); b.body(E(w * 0.5, h * 0.18, w * 0.12, w * 0.12), P.gold || '#ffd23f') },
}
PAINT.tower = (b, w, h, P, o) => PAINT.building(b, w, h, P, Object.assign({}, o, { stone: true }))
// Пропорции рисунка (ширина к высоте).
const ASPECT = { banner: 0.5, pillar: 0.36, lantern: 0.4, barrel: 0.8, building: 0.6, tower: 0.55, lamp: 0.55, sign: 1.2, statue: 0.5, torch: 0.3, monitor: 0.9, pipe: 0.5, mast: 0.6, palm: 0.9, crystal: 0.8, crowd: 2.6, post: 0.5, throne: 0.7 }

function propCanvas(T, look, name, hpx, o) {
  const st = styleOf(T), w = Math.max(8, Math.round(hpx * (ASPECT[name] || 0.6))), h = Math.max(8, Math.round(hpx))
  const c = canvas(w, h), x = c.getContext('2d')
  PAINT[name](brush(x, h, st, look.palette.ink || '#1a1030'), w, h, look.palette, o)
  return c
}

// Пол арены: плитка во всю ширину, у кромки свет, ниже темнее.
function floorCanvas(T, look, kind, w, h, light) {
  const P = look.palette, c = canvas(w, h), x = c.getContext('2d')
  const base = { wood: P.wood, stone: mix(P.rock, '#ffffff', 0.15), mat: mix(P.accent, '#e8dcc0', 0.6), asphalt: '#3a3d48', sand: P.ground, metal: '#5a6274', grass: P.ground }[kind] || P.ground
  const g = x.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, mix(base, light || '#ffffff', 0.18)); g.addColorStop(1, shade(base, -0.38))
  x.fillStyle = g; x.fillRect(0, 0, w, h)
  x.strokeStyle = shade(base, -0.3); x.lineWidth = Math.max(1, h * 0.02)
  if (kind === 'wood' || kind === 'mat') for (let i = 0; i < 4; i++) { const y = h * (0.12 + i * 0.24); x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); x.beginPath(); x.moveTo(((i * 53) % w), y); x.lineTo(((i * 53) % w), y + h * 0.24); x.stroke() }
  if (kind === 'stone' || kind === 'metal') { for (let i = 0; i < 3; i++) { const y = h * (0.18 + i * 0.3); x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke() } for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(w * k / 4 + (k % 2) * w * 0.12, 0); x.lineTo(w * k / 4 - w * 0.1, h); x.stroke() } }
  if (kind === 'asphalt') { x.fillStyle = 'rgba(255,230,120,.8)'; x.fillRect(w * 0.2, h * 0.5, w * 0.25, h * 0.05); x.fillRect(w * 0.7, h * 0.5, w * 0.25, h * 0.05) }
  if (kind === 'grass' || kind === 'sand') { x.fillStyle = shade(base, kind === 'grass' ? -0.18 : -0.1); for (let i = 0; i < 40; i++) x.fillRect((i * 97) % w, h * (0.05 + ((i * 41) % 90) / 100), Math.max(1, h * 0.03), Math.max(1, h * 0.03)) }
  x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(0, 0, w, Math.max(2, h * 0.03))
  return c
}

const TINT = { day: null, dusk: ['#ff8a3d', 0.16], night: ['#0a0a30', 0.32] }
// Арена боя: lay { S, floorY, W, H, worldW }. Отдаёт { list, glows, destroy }.
export function buildArena(scene, L, T, A, lay) {
  const Ph = globalThis.Phaser, look = L.look, P = look.palette, hex = (c) => Ph.Display.Color.HexStringToColor(c).color
  const st = styleOf(T), pix = st === 'pixel' || !!look.retro, list = [], glows = []
  const { S, floorY, W, H, worldW } = lay, fh = 100 * S
  const night = A.time === 'night', accent = (T.fighters[0] && T.fighters[0].look.accent) || P.accent
  const key = (name, h, o) => {
    const k = 'gf:' + name + ':' + T.style + ':' + T.setting + ':' + Math.round(h) + ':' + (o.light || '') + ':' + o.time + ':' + o.seed
    if (!scene.textures.exists(k)) {
      if (LTEX[name]) return L.tex(LTEX[name], { size: Math.round(h) })
      scene.textures.addCanvas(k, propCanvas(T, look, name, h, o))
      if (pix) { try { scene.textures.get(k).setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} }
    }
    return k
  }
  // Время суток: тон поверх неба и дальнего слоя, бойцы и ближние предметы под светом арены.
  const tint = TINT[A.time]
  if (tint) list.push(scene.add.rectangle(0, 0, W, H, hex(tint[0]), tint[1]).setOrigin(0, 0).setScrollFactor(0).setDepth(-850))
  const props = PROPS[A.kind] || PROPS.dojo
  const place = (names, k, depth, scale, y0, seed) => {
    const span = W + Math.max(0, worldW - W) * k, n = names.length
    names.forEach((name, i) => {
      const h = fh * (SIZE[name] || 1) * scale, o = { accent, light: A.light, night, time: A.time, seed: seed + i }
      const img = scene.add.image(0, 0, key(name, h, o)).setOrigin(0.5, 1).setScrollFactor(k, 1).setDepth(depth + i * 0.01)
      if (LTEX[name]) img.setScale(h / Math.max(1, img.height))
      const x = k < 1 ? -W * 0.05 + (span + W * 0.1) * ((i + 0.5) / n) : worldW * ((i + 0.5) / n) + ((i % 2) - 0.5) * fh * 0.6
      img.setPosition(Math.round(x), Math.round(y0))
      // Дальний слой: дымка к цвету горизонта, ночью темнее.
      if (k < 1) { img.setAlpha(0.9); img.setTint(Ph.Display.Color.HexStringToColor(mix(night ? '#3a3f6a' : '#ffffff', P.horizon || '#ffffff', 0.5)).color) }
      if (night && k >= 1 && !GLOWS.has(name)) img.setTint(0x9aa0c8)
      list.push(img)
      if (GLOWS.has(name) && L.glow && (night || A.time === 'dusk')) { const gx = img.x, gy = y0 - h * 0.8; glows.push({ x: gx, y: gy, k }); const gl = L.glow(gx, gy, { color: A.light || '#ffcf7a', r: fh * 0.45 }); if (gl) { gl.setScrollFactor(k, 1).setDepth(depth - 0.5).setAlpha(night ? 0.5 : 0.3); list.push(gl) } }
    })
  }
  place(props.back, 0.5, -900, 0.55, floorY - fh * 0.12, 3)
  place(props.near, 1, -70, 1, floorY + fh * 0.04, 11)
  // Пол: плитка через всю арену и за её края (камера у стены видит край).
  const fk = 'gf:floor:' + A.floor + ':' + T.style + ':' + T.setting + ':' + Math.round(H - floorY) + ':' + (A.light || '')
  if (!scene.textures.exists(fk)) { scene.textures.addCanvas(fk, floorCanvas(T, look, A.floor, Math.max(64, Math.round(fh * 2.2)), Math.max(16, Math.round(H - floorY + 4)), A.light)); if (pix) { try { scene.textures.get(fk).setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} } }
  const floor = scene.add.tileSprite(-W, floorY - 2, worldW + W * 2, H - floorY + 6, fk).setOrigin(0, 0).setDepth(-60)
  if (night) floor.setTint(0xb8bcd8)
  list.push(floor)
  // Свет арены: мягкое пятно на полу посередине и сверху.
  if (L.glow) {
    const c = A.light || (night ? '#8fa8ff' : '#fff4d6')
    for (const gx of [worldW * 0.3, worldW * 0.7]) { const g = L.glow(gx, floorY + fh * 0.06, { color: c, r: fh * 1.1 }); if (g) { g.setDepth(-55).setScale(1.8, 0.28).setAlpha(night ? 0.35 : 0.12); list.push(g) } }
  }
  return { list, glows, destroy() { for (const o of list) if (o && o.scene) o.destroy(); list.length = 0 } }
}

// Свой рисунок бойца пикселями: квадратный холст (Golem.px, обводка стиля) и где у него ноги.
function pixFighter(T, F, size, look) {
  const c = pixCanvas(T, F.px, size, look, 0.98)
  const rows = F.px.rows.length + 2, cols = F.px.rows[0].length + 2, fitK = (size * 0.98) / Math.max(rows, cols), k = fitK >= 1 ? Math.floor(fitK) : fitK
  const top = Math.round((size - rows * k) / 2)
  let last = F.px.rows.length - 1
  while (last > 0 && !/[^.]/.test(F.px.rows[last])) last--
  return { c, foot: (top + (last + 2) * k) / size, height: (last + 1) * k }
}

// Боец на сцене: L.fighter или свой рисунок с позой поворотом. sync(p, x, полY) каждый кадр, flash() вспышка удара.
export function fighterSprite(scene, L, T, F, S, depth) {
  if (!F.px) {
    const spr = L.fighter(F.look, { scale: S, depth })
    return { spr, px: false, sync: (p, x, fy) => spr.sync(p, x, fy), flash(ms) { try { spr.setTintFill(0xffffff); scene.time.delayedCall(ms || 60, () => spr.scene && spr.clearTint()) } catch (_) {} }, setDepth: (d) => spr.setDepth(d), destroy: () => spr.destroy(), get top() { return spr.y - 100 * S } }
  }
  const Ph = globalThis.Phaser, size = Math.round(100 * S * 1.3), key = 'gf:px:' + F.name + ':' + T.style + ':' + size
  let meta = scene.registry.get(key)
  if (!scene.textures.exists(key) || !meta) { const r = pixFighter(T, F, size, L.look); if (scene.textures.exists(key)) scene.textures.remove(key); scene.textures.addCanvas(key, r.c); try { scene.textures.get(key).setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} meta = { foot: r.foot, height: r.height }; scene.registry.set(key, meta) }
  const k = (100 * S) / Math.max(1, meta.height)
  const spr = scene.add.image(0, 0, key).setOrigin(0.5, meta.foot).setScale(k).setDepth(depth || 10)
  const shadow = scene.add.ellipse(0, 0, 58 * S, 12 * S, 0x000000, 0.3).setDepth((depth || 10) - 1)
  const pose = (p) => {
    const t = p.at || 0, f = p.face || 1, m = p.move
    let ang = 0, sx = 1, sy = 1, dx = 0, dy = 0
    if (p.st === 'fall' || p.st === 'ko' || p.st === 'down') { ang = -f * Math.min(88, 30 + t * 6); dy = p.st === 'down' ? 0 : 0 }
    else if (p.st === 'getup') ang = -f * Math.max(0, 50 - t * 4)
    else if (p.st === 'hit') { ang = -f * (p.stun > 30 ? 6 * Math.sin(t * 0.2) : 10); dx = -f * 3 * S }
    else if (p.st === 'block') { sx = 0.94; ang = -f * 4 }
    else if (p.st === 'win') dy = -Math.abs(Math.sin(t * 0.12)) * 14 * S
    else if (m && p.st === 'attack') {
      const on = m.t >= m.s && m.t < m.s + m.a, u = m.t < m.s ? m.t / Math.max(1, m.s) : on ? 1 : Math.max(0, 1 - (m.t - m.s - m.a) / Math.max(1, m.r))
      const kick = p.anim === 'kick', heavy = p.anim === 'heavy' || p.anim === 'special'
      ang = f * (kick ? -14 : heavy ? 12 : 8) * u; dx = f * (heavy ? 14 : 10) * S * u
      if (m.t < m.s) ang -= f * 4 * (1 - u)
    } else if (p.pose === 'crouch' || p.st === 'crouch') { sy = 0.72; sx = 1.08 }
    else if (p.pose === 'air' || p.y > 0) { sy = 1.06; ang = f * 6 }
    else if (p.walk) { dy = -Math.abs(Math.sin(t * 0.3)) * 3 * S; ang = f * 3 * Math.sin(t * 0.3) }
    else sy = 1 + 0.025 * Math.sin(t * 0.15)
    return { ang, sx, sy, dx, dy }
  }
  return {
    spr, px: true,
    sync(p, x, fy) {
      const q = pose(p), y = fy - (p.y || 0) * S
      spr.setPosition(x + q.dx, y + q.dy).setFlipX((p.face || 1) < 0).setAngle(q.ang).setScale(k * q.sx, k * q.sy)
      const air = Math.min(1, (p.y || 0) / 160)
      shadow.setPosition(x, fy).setScale(1 - air * 0.5).setAlpha(0.3 * (1 - air * 0.6))
      return spr
    },
    flash(ms) { try { spr.setTintFill(0xffffff); scene.time.delayedCall(ms || 60, () => spr.scene && spr.clearTint()) } catch (_) {} },
    setDepth(d) { spr.setDepth(d); shadow.setDepth(d - 1) },
    destroy() { spr.destroy(); shadow.destroy() },
    get top() { return spr.y - 100 * S },
  }
}

// Портрет для меню и экрана: холст (без Phaser), боец в стойке или свой рисунок; пиксель и ретро на сетке.
export function portrait(T, F, px) {
  const g = G(), look = g.looks.get(T.style, T.setting)
  if (F.px) { const full = pixCanvas(T, F.px, Math.round(px * 1.6), look, 0.98), c = canvas(px, px), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(full, -(full.width - px) / 2, -px * 0.02); return c }
  let c = null
  // Портрет по грудь: кадр стойки крупнее, голова и плечи в квадрате.
  try { const k = (px * 1.7) / 132, full = g.look2d.fighterArt('idle', 0, F.look, k); c = canvas(px, px); c.getContext('2d').drawImage(full, -full.width * 0.5 + px * 0.5, -px * 0.06) } catch (_) { c = null }
  if (!c) { c = canvas(px, px); const x = c.getContext('2d'); x.fillStyle = F.look.color || '#ccc'; x.fillRect(px * 0.3, px * 0.2, px * 0.4, px * 0.7) }
  if (PIX(T.style) && g.look2d.pixelize) { try { c = g.look2d.pixelize(c, { unit: Math.max(2, Math.round(px / 48)), w: c.width, smooth: true, style: 'pixel', setting: T.setting }) || c } catch (_) {} }
  return c
}

// Снаряд: текстура по виду (огонь, молния, сфера, сюрикен, луч) в цвете бойца, один раз на сцену.
export function shotTexture(scene, kind, color, w, h) {
  const k = 'gf:shot:' + kind + ':' + color + ':' + Math.round(w) + 'x' + Math.round(h)
  if (scene.textures.exists(k)) return k
  const c = canvas(w, h), x = c.getContext('2d'), cx = w / 2, cy = h / 2
  const glow = (r, col, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = a; x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalAlpha = 1 }
  if (kind === 'star') {
    x.translate(cx, cy); x.fillStyle = '#d8e0ec'; x.strokeStyle = '#2a2f3a'; x.lineWidth = Math.max(1, w * 0.06); x.beginPath()
    for (let i = 0; i < 8; i++) { const r = i % 2 ? w * 0.14 : w * 0.46, a = (i * Math.PI) / 4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
    x.closePath(); x.fill(); x.stroke(); x.fillStyle = color; x.beginPath(); x.arc(0, 0, w * 0.08, 0, 7); x.fill()
  } else if (kind === 'arrow') {
    const t = Math.max(1.5, h * 0.07); x.fillStyle = '#7a5230'; x.fillRect(w * 0.08, cy - t / 2, w * 0.8, t)
    x.fillStyle = '#dfe5ee'; x.beginPath(); x.moveTo(w, cy); x.lineTo(w * 0.84, cy - t * 2); x.lineTo(w * 0.88, cy); x.lineTo(w * 0.84, cy + t * 2); x.fill()
    x.fillStyle = color; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(w * 0.22, cy); x.lineTo(w * 0.1, cy + s * t * 2.2); x.lineTo(0, cy + s * t * 2.2); x.lineTo(w * 0.08, cy); x.fill() }
  } else if (kind === 'bolt' || kind === 'beam') {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, color); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(w * 0.05, h * 0.42, w * 0.9, h * 0.16)
  } else if (kind === 'fire') {
    // Пламя летит вправо (отражение по скорости): ядро впереди, язык назад.
    const r = h * 0.42, hx = w * 0.66, g = x.createRadialGradient(hx, cy, 0, hx, cy, r)
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#fff2a0'); g.addColorStop(0.65, '#ff9a3c'); g.addColorStop(1, 'rgba(255,60,20,0)')
    x.fillStyle = g; x.beginPath(); x.moveTo(0, cy); x.quadraticCurveTo(w * 0.35, cy - r * 1.1, hx, cy - r); x.arc(hx, cy, r, -Math.PI / 2, Math.PI / 2); x.quadraticCurveTo(w * 0.35, cy + r * 1.1, 0, cy); x.fill()
    x.globalCompositeOperation = 'lighter'; x.fillStyle = color; x.globalAlpha = 0.35; x.beginPath(); x.arc(hx, cy, r * 0.8, 0, 7); x.fill()
  } else { glow(Math.min(w, h) / 2, color, 1); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, Math.min(w, h) * (kind === 'orb' ? 0.22 : 0.16), 0, 7); x.fill() }
  scene.textures.addCanvas(k, c)
  return k
}
export { styleOf }
