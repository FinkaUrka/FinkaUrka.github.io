/*
 * genre-side-tiles.js: клетки уровня и предметы движка genre-side.js в стиле и сеттинге темы. Набор клеток одной
 * картинкой для Phaser Tilemap: верх земли (трава, песок, снег, металл с неоновой полосой, сетка ретро) с краями,
 * тело земли по сеттингу (грунт с камешками, кладка, панели с заклёпками, песчаник, кристаллы), низ потолка,
 * платформа насквозь (доски, решётка, коралл, кристалл, неон), кирпич, лестница или лиана, шипы, ящик, низ пропасти
 * (лава, вода, кислота, шипы). Предметы: монета и сердце look2d (монета или свой вид темы coin), предмет сбора (gem
 * star crystal key shell apple mushroom orb chip), флаг контрольной точки, выход (дверь сеттинга, портал или флаг,
 * world.exit), финиш раннера, пружина, ускоритель, барьер и перекладина раннера, пули, платформы-сущности, решётка
 * запертой арены. Пиксельные стили через pixelize.
 *
 *   const K = makeTiles(scene, L, T, ts)   // K.set (ключ набора), TI (номера клеток), K.item(), K.exit(), ...
 */
import { brush, P, canvas, styleOf, pxCanvas } from './genre-side-art.js'

const G = () => globalThis.Golem
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)
// mid, core (04.12): земля темнеет с глубиной — под дёрном светлее, вторая клетка темнее, глубже ещё темнее.
export const TI = { top: 0, topL: 1, topR: 2, topLR: 3, body: 4, body2: 5, deep: 6, under: 7, plat: 8, platL: 9, platR: 10, platLR: 11, brick: 12, ladder: 13, spikes: 14, crate: 15, liqTop: 16, liq: 17, mid: 18, core: 19 }
const N = 20
// Узор тела земли и вид верха по сеттингу.
// Кладка только у стен и блоков (brick); земля средневековья — земля под дёрном, как у хорошего платформера (04.12).
const SOIL = { nature: 'dirt', medieval: 'dirt', fantasy: 'crystal', cyberpunk: 'metal', retro: 'grid', modern: 'block', space: 'metal', underwater: 'sand', desert: 'sand', hell: 'dirt' }
const VINE = new Set(['nature', 'fantasy', 'underwater'])
const LIQ = { lava: ['#ff6a1a', '#ffd23f', '#c23a12'], water: ['#3aa7ff', '#bfe8ff', '#1f6fc4'], acid: ['#7ddf3a', '#e4ff9a', '#3f8f1a'], spikes: ['#3a3548', '#cfd6e2', '#26222f'] }

// Предмет сбора на холсте x в квадрате s2 (стиль st, палитра p).
export function drawItem(x, s2, kind, col, st, p) {
  const ITEM_COL = { crystal: '#7fd8ff', key: p.gold, shell: '#ffb3c6', apple: '#ff4f4f', mushroom: '#e8453c', orb: p.accent, chip: '#3fdf9a' }
  const ink = p.ink, b = brush(x, s2, st, ink), c = col || ITEM_COL[kind] || p.gold
  if (kind === 'crystal') { b.body(P.poly([s2 * 0.5, s2 * 0.05, s2 * 0.75, s2 * 0.35, s2 * 0.62, s2 * 0.95, s2 * 0.38, s2 * 0.95, s2 * 0.25, s2 * 0.35]), c); b.detail(P.poly([s2 * 0.5, s2 * 0.1, s2 * 0.6, s2 * 0.35, s2 * 0.5, s2 * 0.85]), '#ffffff', 0.45) }
  else if (kind === 'key') { b.line((q) => { q.beginPath(); q.arc(s2 * 0.32, s2 * 0.35, s2 * 0.18, 0, 7) }, c, s2 * 0.1); b.limb([s2 * 0.45, s2 * 0.48, s2 * 0.85, s2 * 0.88], s2 * 0.1, c); b.limb([s2 * 0.72, s2 * 0.75, s2 * 0.82, s2 * 0.65], s2 * 0.08, c) }
  else if (kind === 'shell') { b.body((q) => { q.beginPath(); q.moveTo(s2 * 0.5, s2 * 0.9); q.lineTo(s2 * 0.1, s2 * 0.45); q.arc(s2 * 0.5, s2 * 0.45, s2 * 0.4, Math.PI, 0); q.closePath() }, c); b.line((q) => { q.beginPath(); for (const a of [-0.6, -0.2, 0.2, 0.6]) { q.moveTo(s2 * 0.5, s2 * 0.88); q.lineTo(s2 * 0.5 + Math.sin(a) * s2 * 0.4, s2 * 0.45 - Math.cos(a) * s2 * 0.38) } }, shade(c, -0.3), s2 * 0.04) }
  else if (kind === 'apple') { b.body(P.circle(s2 * 0.5, s2 * 0.58, s2 * 0.34), c); b.limb([s2 * 0.5, s2 * 0.28, s2 * 0.55, s2 * 0.1], s2 * 0.06, p.wood); b.body(P.ell(s2 * 0.66, s2 * 0.16, s2 * 0.12, s2 * 0.06, -0.4), '#4fa64a') }
  else if (kind === 'mushroom') { b.body(P.rrect(s2 * 0.38, s2 * 0.5, s2 * 0.24, s2 * 0.42, s2 * 0.08), '#f3ead8'); b.body((q) => { q.beginPath(); q.ellipse(s2 * 0.5, s2 * 0.52, s2 * 0.42, s2 * 0.36, 0, Math.PI, 0); q.closePath() }, c); for (const [a, bb] of [[0.35, 0.35], [0.62, 0.3]]) b.detail(P.circle(s2 * a, s2 * bb, s2 * 0.07), '#ffffff') }
  else if (kind === 'orb') { b.body(P.circle(s2 * 0.5, s2 * 0.5, s2 * 0.36), c); b.detail(P.circle(s2 * 0.4, s2 * 0.38, s2 * 0.1), '#ffffff', 0.7) }
  else if (kind === 'chip') { b.body(P.rrect(s2 * 0.18, s2 * 0.18, s2 * 0.64, s2 * 0.64, s2 * 0.06), '#2a3040'); b.detail(P.rrect(s2 * 0.32, s2 * 0.32, s2 * 0.36, s2 * 0.36, 2), c); x.fillStyle = '#c9d1dc'; for (let i = 0; i < 3; i++) { x.fillRect(s2 * (0.28 + i * 0.18), s2 * 0.06, s2 * 0.06, s2 * 0.12); x.fillRect(s2 * (0.28 + i * 0.18), s2 * 0.82, s2 * 0.06, s2 * 0.12) } }
}

// Значок для экрана без Phaser: монета, сердце, предмет сбора.
export function iconCanvas(T, look, kind, px) {
  const st = { style: T.style === 'lowpoly' ? 'toon' : T.style, setting: T.setting }
  if (kind === 'coin' || kind === 'heart' || kind === 'gem' || kind === 'star') return G().look2d.draw(kind, { size: px, color: kind === T.item.kind && T.item.color ? T.item.color : undefined }, st)
  const c = canvas(px, px)
  drawItem(c.getContext('2d'), px, kind, T.item.color, styleOf(T) === 'pixel' ? 'toon' : styleOf(T), look.palette)
  return c
}

// Своя картинка строками (px) по центру холста w x h, без сглаживания.
function fitPx(x, px, w, h) {
  const im = pxCanvas(px, 0, h), s = Math.min(w / im.width, h / im.height)
  x.imageSmoothingEnabled = false
  x.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s)
}
// Значок монеты для экрана: свой вид темы (coin: картинка строками или предмет набора) или монета набора.
export function coinIcon(T, look, px) {
  const c = T.coin
  if (!c || (c.kind === 'coin' && !c.px)) return c && c.color ? G().look2d.draw('coin', { size: px, color: c.color }, { style: T.style === 'lowpoly' ? 'toon' : T.style, setting: T.setting }) : iconCanvas(T, look, 'coin', px)
  const cv = canvas(px, px), x = cv.getContext('2d')
  if (c.px) fitPx(x, c.px, px, px)
  else if (c.kind === 'gem' || c.kind === 'star') x.drawImage(G().look2d.draw(c.kind, { size: px, color: c.color || undefined }, { style: T.style === 'lowpoly' ? 'toon' : T.style, setting: T.setting }), 0, 0, px, px)
  else drawItem(x, px, c.kind, c.color, styleOf(T) === 'pixel' ? 'toon' : styleOf(T), look.palette)
  return cv
}

export function makeTiles(scene, L, T, ts) {
  const st = styleOf(T), pix = st === 'pixel', p = L.palette, ink = p.ink, set = T.setting, u = Math.max(1, L.unit || 1), lk = L.look
  const night = !!lk.night, soil = SOIL[set]
  const topC = set === 'space' ? mix(p.path, '#ffffff', 0.15) : set === 'cyberpunk' || set === 'retro' ? p.path : set === 'modern' ? '#8fcf6a' : p.ground
  const bodyC = { nature: mix(p.wood, p.path, 0.45), medieval: mix(p.wood, p.path, 0.4), fantasy: mix(p.wood, p.rock, 0.45), cyberpunk: mix(p.ground, p.rock, 0.4), retro: mix(p.ground, p.rock, 0.3), modern: mix(p.rock, '#ffffff', 0.1), space: p.rock, underwater: shade(p.ground, -0.12), desert: shade(p.ground, -0.12), hell: shade(p.rock, -0.1) }[set]
  const keyOf = (k) => 'sidet:' + T.style + ':' + set + ':' + ts + ':' + T.world.hazard + ':' + k
  // Холст в текстуру: в пиксельных стилях pixelize и увеличение, у ретро цвета спрайта.
  function put(k, w, h, draw) {
    const key = keyOf(k)
    if (scene.textures.exists(key)) return key
    let c = canvas(w, h)
    draw(c.getContext('2d'), w, h)
    if (pix && G().look2d.pixelize) { try { const sm = G().look2d.pixelize(c, { width: Math.max(4, Math.round(w / u)), style: T.style, setting: set }), big = canvas(w, h), bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, sm.width * u, sm.height * u); c = big } catch (_) {} }
    scene.textures.addCanvas(key, c)
    if (pix && L.retro && L.retro.limit) { try { L.retro.limit(key) } catch (_) {} }
    return key
  }
  const rnd = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }

  // ---------- земля ----------
  // depth: -1 клетка с дёрном, 0 под ней, 1 вторая, 2 третья, 3 и глубже; цвет плавно темнеет вниз без шва между клетками.
  const DEPTH = [0.06, 0, -0.1, -0.2, -0.3, -0.36]
  function body(x, s, v, depth) {
    const i = Math.max(0, Math.min(4, (depth || 0) + 1))
    if (pix || st === 'minimal') { x.fillStyle = shade(bodyC, (DEPTH[i] + DEPTH[i + 1]) / 2); x.fillRect(0, 0, s, s) }
    else { const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, shade(bodyC, DEPTH[i])); g.addColorStop(1, shade(bodyC, DEPTH[i + 1])); x.fillStyle = g; x.fillRect(0, 0, s, s) }
    if (i >= 4) return
    const dk = shade(bodyC, -0.25), lt = mix(bodyC, '#ffffff', 0.18)
    if (soil === 'dirt' || soil === 'crystal' || soil === 'sand') for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? dk : lt; x.beginPath(); x.ellipse(rnd(i + v * 9) * s, rnd(i * 3 + v) * s, s * (0.05 + rnd(i + 7) * 0.05), s * 0.035, 0, 0, 7); x.fill() }
    if (soil === 'crystal' && v) { x.fillStyle = mix(p.scenery, '#ffffff', 0.3); x.beginPath(); x.moveTo(s * 0.5, s * 0.3); x.lineTo(s * 0.62, s * 0.55); x.lineTo(s * 0.5, s * 0.75); x.lineTo(s * 0.4, s * 0.55); x.closePath(); x.fill() }
    if (soil === 'stone' || soil === 'block') { x.strokeStyle = dk; x.lineWidth = Math.max(1, s * 0.04); x.beginPath(); x.moveTo(0, s * 0.5); x.lineTo(s, s * 0.5); x.moveTo(s * (v ? 0.3 : 0.65), 0); x.lineTo(s * (v ? 0.3 : 0.65), s * 0.5); x.moveTo(s * (v ? 0.8 : 0.2), s * 0.5); x.lineTo(s * (v ? 0.8 : 0.2), s); x.stroke() }
    if (soil === 'metal') { x.strokeStyle = dk; x.lineWidth = Math.max(1, s * 0.04); x.strokeRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92); x.fillStyle = lt; for (const [a, b] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) x.fillRect(s * a - s * 0.03, s * b - s * 0.03, s * 0.06, s * 0.06) }
    if (soil === 'grid') { x.strokeStyle = mix(p.accent, bodyC, 0.6); x.lineWidth = Math.max(1, s * 0.03); x.strokeRect(0, 0, s, s) }
    if (soil === 'sand' && set === 'desert') { x.strokeStyle = shade(bodyC, -0.12); x.lineWidth = Math.max(1, s * 0.05); x.beginPath(); x.moveTo(0, s * (0.35 + v * 0.2)); x.lineTo(s, s * (0.42 + v * 0.2)); x.stroke() }
  }
  function top(x, s, l, r) {
    body(x, s, 0, -1)
    const h = s * 0.32
    x.fillStyle = topC
    x.beginPath(); x.moveTo(0, 0); x.lineTo(s, 0); x.lineTo(s, h)
    const n = 4
    for (let i = n; i >= 0; i--) x.lineTo((s * i) / n, h + (i % 2 ? s * 0.08 : 0))
    x.closePath(); x.fill()
    if (set === 'cyberpunk' || set === 'retro' || set === 'space') { x.fillStyle = p.accent; x.fillRect(0, s * 0.02, s, Math.max(1, s * 0.07)) }
    else { x.fillStyle = mix(topC, '#ffffff', 0.3); x.fillRect(0, 0, s, Math.max(1, s * 0.07)) }
    if ((set === 'nature' || set === 'medieval' || set === 'fantasy' || set === 'modern') && !pix) { x.strokeStyle = shade(topC, -0.2); x.lineWidth = Math.max(1, s * 0.03); x.beginPath(); for (let i = 0; i < 3; i++) { const gx = s * (0.2 + i * 0.3); x.moveTo(gx, h); x.lineTo(gx + s * 0.04, h + s * 0.12) } x.stroke() }
    if (st !== 'minimal') { x.strokeStyle = st === 'neon' ? p.accent : ink; x.lineWidth = Math.max(1, s * (st === 'toon' || pix ? 0.06 : 0.03)); x.beginPath(); x.moveTo(l ? 0 : -1, s * 0.03); x.lineTo(r ? s : s + 1, s * 0.03); x.stroke(); if (l) { x.beginPath(); x.moveTo(s * 0.03, 0); x.lineTo(s * 0.03, s); x.stroke() } if (r) { x.beginPath(); x.moveTo(s * 0.97, 0); x.lineTo(s * 0.97, s); x.stroke() } }
  }
  function plat(x, s, l, r) {
    const h = s * 0.42, wood = set === 'nature' || set === 'medieval' || set === 'desert'
    const c = wood ? mix(p.wood, '#f1d3a0', 0.25) : set === 'underwater' ? p.scenery : set === 'fantasy' ? mix(p.scenery, '#ffffff', 0.3) : set === 'retro' ? p.scenery : '#9aa3b2'
    const b = brush(x, s, st, ink)
    b.body(P.rrect(l ? s * 0.04 : -2, s * 0.04, s + (l ? -s * 0.04 : 2) + (r ? -s * 0.04 : 2), h, pix ? 0 : s * 0.08), c)
    if (wood) { x.strokeStyle = shade(c, -0.3); x.lineWidth = Math.max(1, s * 0.03); x.beginPath(); x.moveTo(s * 0.5, s * 0.06); x.lineTo(s * 0.5, h); x.stroke() }
    else if (set !== 'underwater') { x.fillStyle = set === 'cyberpunk' || set === 'retro' ? p.accent : mix(c, '#ffffff', 0.4); x.fillRect(0, s * 0.08, s, Math.max(1, s * 0.05)) }
    if (l || r) { x.fillStyle = shade(c, -0.35); const bx = l ? s * 0.2 : s * 0.7; x.beginPath(); x.moveTo(bx, h); x.lineTo(bx + s * 0.1, h); x.lineTo(l ? bx + s * 0.1 : bx, h + s * 0.25); x.closePath(); x.fill() }
  }
  function brick(x, s) {
    const c = set === 'medieval' ? mix(p.rock, '#ffffff', 0.15) : set === 'cyberpunk' || set === 'space' || set === 'modern' ? '#8d97a8' : set === 'fantasy' ? mix(p.scenery, '#ffffff', 0.35) : set === 'underwater' ? p.scenery : '#d9773a'
    const b = brush(x, s, st, ink)
    b.body(P.rrect(s * 0.04, s * 0.04, s * 0.92, s * 0.92, pix ? 0 : s * 0.08), c)
    x.strokeStyle = shade(c, -0.35); x.lineWidth = Math.max(1, s * 0.05)
    x.beginPath(); x.moveTo(s * 0.06, s * 0.5); x.lineTo(s * 0.94, s * 0.5); x.moveTo(s * 0.5, s * 0.06); x.lineTo(s * 0.5, s * 0.5); x.moveTo(s * 0.28, s * 0.5); x.lineTo(s * 0.28, s * 0.94); x.moveTo(s * 0.72, s * 0.5); x.lineTo(s * 0.72, s * 0.94); x.stroke()
    x.fillStyle = mix(c, '#ffffff', 0.45); x.fillRect(s * 0.1, s * 0.1, s * 0.3, Math.max(1, s * 0.06))
  }
  function ladder(x, s) {
    if (VINE.has(set)) {
      const c = set === 'underwater' ? '#3fbf8f' : '#4fa64a'
      x.strokeStyle = shade(c, -0.3); x.lineWidth = Math.max(2, s * 0.14); x.lineCap = 'round'
      x.beginPath(); x.moveTo(s * 0.5, 0); x.quadraticCurveTo(s * 0.35, s * 0.5, s * 0.5, s); x.stroke()
      x.strokeStyle = c; x.lineWidth = Math.max(1, s * 0.09); x.stroke()
      x.fillStyle = mix(c, '#ffffff', 0.2); for (const [a, b, k] of [[0.42, 0.25, -1], [0.45, 0.7, 1]]) { x.beginPath(); x.ellipse(s * a + k * s * 0.14, s * b, s * 0.13, s * 0.06, k * 0.6, 0, 7); x.fill() }
      return
    }
    const c = set === 'cyberpunk' || set === 'space' || set === 'modern' || set === 'retro' ? '#aab3c2' : p.wood
    x.fillStyle = shade(c, -0.15); x.fillRect(s * 0.18, 0, s * 0.1, s); x.fillRect(s * 0.72, 0, s * 0.1, s)
    x.fillStyle = c; for (const y of [0.2, 0.7]) x.fillRect(s * 0.18, s * y, s * 0.64, s * 0.09)
  }
  function spikes(x, s, col) {
    const b = brush(x, s, st, ink), c = col || (set === 'fantasy' ? mix(p.scenery, '#ffffff', 0.3) : set === 'underwater' ? '#3a2a52' : '#d6dde8')
    for (let i = 0; i < 3; i++) b.body(P.poly([s * (i / 3) + 1, s, s * ((i + 0.5) / 3), s * 0.42, s * ((i + 1) / 3) - 1, s]), i % 2 ? shade(c, -0.1) : c)
    // Объём металла (04.12): правая грань в тени, блик по левой, тёмная планка основания.
    if (st === 'minimal') return
    for (let i = 0; i < 3; i++) {
      const x0 = s * (i / 3) + 1, xm = s * ((i + 0.5) / 3), x1 = s * ((i + 1) / 3) - 1
      x.fillStyle = 'rgba(0,0,0,0.28)'; x.beginPath(); x.moveTo(xm, s * 0.44); x.lineTo(x1 - 1, s * 0.97); x.lineTo(xm, s * 0.97); x.closePath(); x.fill()
      x.strokeStyle = 'rgba(255,255,255,0.65)'; x.lineWidth = Math.max(1, s * 0.03); x.beginPath(); x.moveTo(xm - s * 0.01, s * 0.47); x.lineTo(x0 + (xm - x0) * 0.45, s * 0.8); x.stroke()
    }
    x.fillStyle = shade(c, -0.45); x.fillRect(0, s * 0.9, s, s * 0.1)
  }
  function liquid(x, s, surf) {
    const [c, hi, dk] = LIQ[T.world.hazard] || LIQ.water
    if (T.world.hazard === 'spikes') { x.fillStyle = dk; x.fillRect(0, s * (surf ? 0.55 : 0), s, s); if (surf) spikes(x, s); return }
    x.fillStyle = surf ? c : dk; x.globalAlpha = T.world.hazard === 'water' ? 0.82 : 1; x.fillRect(0, surf ? s * 0.25 : 0, s, s); x.globalAlpha = 1
    if (surf) { x.fillStyle = hi; x.fillRect(0, s * 0.22, s, Math.max(1, s * 0.08)); x.beginPath(); x.ellipse(s * 0.3, s * 0.55, s * 0.08, s * 0.05, 0, 0, 7); x.fill() }
  }
  const crate = (x, s) => { const c = G().look2d.draw('crate', { w: s, h: s }, { style: T.style === 'lowpoly' ? 'toon' : T.style, setting: set }); x.drawImage(c, 0, 0, s, s) }

  const s = ts
  const draws = [
    (x) => top(x, s, false, false), (x) => top(x, s, true, false), (x) => top(x, s, false, true), (x) => top(x, s, true, true),
    (x) => body(x, s, 0), (x) => body(x, s, 1), (x) => body(x, s, 0, 2),
    (x) => { body(x, s, 1); x.fillStyle = shade(bodyC, -0.35); x.fillRect(0, s * 0.85, s, s * 0.15) },
    (x) => plat(x, s, false, false), (x) => plat(x, s, true, false), (x) => plat(x, s, false, true), (x) => plat(x, s, true, true),
    (x) => brick(x, s), (x) => ladder(x, s), (x) => spikes(x, s), (x) => crate(x, s), (x) => liquid(x, s, true), (x) => liquid(x, s, false),
    (x) => body(x, s, 1, 1), (x) => body(x, s, 0, 3),
  ]
  // Набор клеток: каждая в своей ячейке с полями в 1 точку (без швов при масштабе).
  const setKey = put('set', (s + 2) * N, s + 2, (x) => { draws.forEach((d, i) => { x.save(); x.translate(i * (s + 2) + 1, 1); x.beginPath(); x.rect(0, 0, s, s); x.clip(); d(x); x.restore(); const im = x.getImageData(i * (s + 2) + 1, 1, s, s); x.putImageData(im, i * (s + 2), 1); x.putImageData(im, i * (s + 2) + 2, 1); x.putImageData(im, i * (s + 2) + 1, 0); x.putImageData(im, i * (s + 2) + 1, 2); x.putImageData(im, i * (s + 2) + 1, 1) }) })

  // ---------- предметы ----------
  const lookKinds = { gem: 'gem', star: 'star' }
  const item = () => (lookKinds[T.item.kind] ? L.tex(T.item.kind, { size: ts * 0.75, color: T.item.color || undefined }) : put('item', Math.round(ts * 0.8), Math.round(ts * 0.8), (x, w) => drawItem(x, w, T.item.kind, T.item.color, st, p)))
  // Выход. Без world.exit как было: портал в космосе, киберпанке, ретро и фэнтези, иначе деревянная дверь в арке.
  // world.exit: door (дверь сеттинга: металлическая с неоновой рамкой в космосе, киберпанке и ретро, входная с
  // филёнками в городе, дощатая с железными полосами в каменной арке в средневековье и пустыне, деревянная в арке
  // в остальных), portal, flag (флаг на шесте); world.exitColor красит полотно двери, свет портала, полотнище флага.
  const sci = set === 'space' || set === 'cyberpunk' || set === 'retro', own = T.world.exit, exitCol = T.world.exitColor
  const exitKind = own || (sci || set === 'fantasy' || set === 'hell' ? 'portal' : 'door')
  function archDoor(x, w, h, b, leaf) {
    b.body(P.rrect(w * 0.06, h * 0.06, w * 0.88, h * 0.92, w * 0.44), set === 'medieval' || set === 'desert' ? mix(p.rock, '#ffffff', 0.1) : shade(p.wood, -0.2))
    b.body(P.rrect(w * 0.2, h * 0.2, w * 0.6, h * 0.78, w * 0.3), leaf)
    x.strokeStyle = shade(leaf === exitCol ? leaf : p.wood, -0.35); x.lineWidth = Math.max(1, w * 0.03); x.beginPath(); x.moveTo(w * 0.5, h * 0.22); x.lineTo(w * 0.5, h * 0.98); x.stroke()
    b.detail(P.circle(w * 0.62, h * 0.62, w * 0.04), p.gold)
  }
  function sciDoor(x, w, h, b) {
    const leaf = exitCol || mix(p.rock, '#c9d3e0', 0.35), glow = p.accent
    b.body(P.rrect(w * 0.08, h * 0.03, w * 0.84, h * 0.96, w * 0.06), shade(p.rock, -0.45))
    b.detail(P.rrect(w * 0.13, h * 0.07, w * 0.74, h * 0.92, w * 0.04), glow, 0.9)
    b.body(P.rrect(w * 0.18, h * 0.11, w * 0.64, h * 0.89, w * 0.03), leaf)
    x.fillStyle = shade(leaf, -0.4); x.fillRect(w * 0.49, h * 0.11, Math.max(1, w * 0.02), h * 0.89)
    for (const y of [0.36, 0.58, 0.8]) { x.fillStyle = shade(leaf, -0.18); x.fillRect(w * 0.22, h * y, w * 0.56, Math.max(1, h * 0.025)) }
    b.detail(P.rrect(w * 0.25, h * 0.16, w * 0.5, h * 0.1, w * 0.02), mix(glow, '#0a0f1e', 0.45))
    x.fillStyle = mix(leaf, '#ffffff', 0.45); x.fillRect(w * 0.42, h * 0.5, Math.max(1, w * 0.035), h * 0.12); x.fillRect(w * 0.545, h * 0.5, Math.max(1, w * 0.035), h * 0.12)
    b.detail(P.circle(w * 0.86, h * 0.5, w * 0.035), glow)
  }
  function homeDoor(x, w, h, b) {
    const leaf = exitCol || '#7a4a2e', frame = '#ece6da'
    b.body(P.rrect(w * 0.12, h * 0.04, w * 0.76, h * 0.95, w * 0.03), frame)
    b.body(P.rrect(w * 0.2, h * 0.1, w * 0.6, h * 0.89, w * 0.02), leaf)
    b.detail(P.rrect(w * 0.28, h * 0.17, w * 0.44, h * 0.22, w * 0.03), mix(p.sky, '#ffffff', 0.35), 0.95)
    b.detail(P.rrect(w * 0.28, h * 0.5, w * 0.44, h * 0.4, w * 0.03), shade(leaf, -0.16))
    b.detail(P.circle(w * 0.7, h * 0.56, w * 0.045), p.gold)
    x.fillStyle = shade(frame, -0.3); x.fillRect(w * 0.06, h * 0.96, w * 0.88, h * 0.04)
  }
  function keepDoor(x, w, h, b) {
    const leaf = exitCol || mix(p.wood, '#f1d3a0', 0.1)
    b.body(P.rrect(w * 0.06, h * 0.06, w * 0.88, h * 0.92, w * 0.44), mix(p.rock, '#ffffff', 0.1))
    b.body(P.rrect(w * 0.2, h * 0.2, w * 0.6, h * 0.78, w * 0.3), leaf)
    x.strokeStyle = shade(leaf, -0.35); x.lineWidth = Math.max(1, w * 0.025); x.beginPath(); for (const v of [0.35, 0.5, 0.65]) { x.moveTo(w * v, h * 0.24); x.lineTo(w * v, h * 0.98) } x.stroke()
    for (const y of [0.42, 0.78]) { x.fillStyle = '#3a3f4a'; x.fillRect(w * 0.2, h * y, w * 0.6, Math.max(1, h * 0.045)) }
    b.line((q) => { q.beginPath(); q.arc(w * 0.62, h * 0.6, w * 0.05, 0, Math.PI * 2) }, p.gold, Math.max(1, w * 0.025))
  }
  const exitArt = () => exitKind === 'flag'
    ? put('exit-flag' + (exitCol || ''), Math.round(ts * 1.6), Math.round(ts * 3.6), (x, w, h) => {
      const b = brush(x, w, st, ink), c = exitCol || p.accent
      b.body(P.rrect(w * 0.08, h * 0.93, w * 0.46, h * 0.07, w * 0.03), shade(p.rock, -0.1))
      b.limb([w * 0.31, h * 0.94, w * 0.31, h * 0.07], Math.max(2, w * 0.07), '#d9dee8')
      b.body(P.circle(w * 0.31, h * 0.05, w * 0.075), p.gold)
      b.body(P.poly([w * 0.35, h * 0.09, w * 0.95, h * 0.19, w * 0.35, h * 0.32]), c)
      b.detail(P.circle(w * 0.53, h * 0.2, w * 0.06), '#ffffff', 0.85)
    })
    : put('exit' + (own ? '-' + exitKind + (exitCol || '') : ''), Math.round(ts * 1.8), Math.round(ts * 2.4), (x, w, h) => {
      const b = brush(x, w, st, ink)
      if (exitKind === 'portal') { b.body(P.rrect(w * 0.08, h * 0.04, w * 0.84, h * 0.94, w * 0.42), shade(p.rock, -0.1)); b.detail(P.rrect(w * 0.2, h * 0.14, w * 0.6, h * 0.8, w * 0.3), exitCol || p.accent, 0.85); b.detail(P.rrect(w * 0.3, h * 0.24, w * 0.4, h * 0.66, w * 0.2), '#ffffff', 0.5); return }
      if (!own) return archDoor(x, w, h, b, mix(p.wood, '#f1d3a0', 0.2))
      if (sci) return sciDoor(x, w, h, b)
      if (set === 'modern') return homeDoor(x, w, h, b)
      if (set === 'medieval' || set === 'desert') return keepDoor(x, w, h, b)
      archDoor(x, w, h, b, exitCol || mix(p.wood, '#f1d3a0', 0.2))
    })
  // Монета: монета набора или свой вид темы (coin: картинка строками или предмет набора).
  const coinTex = () => {
    const c = T.coin
    // Монета с 3D-модели (props-side.webp, KayKit Dungeon): своей краски темы нет и листы включены (04.12).
    const SP = G().sprites2d, m3 = !(c && c.color) && SP && SP.useFor(T) && SP.prop && SP.prop('side', 'coin')
    if ((!c || (c.kind === 'coin' && !c.px)) && m3) { const w = Math.round(ts * 0.62); return put('coin-3d', w, w, (x) => { const k = Math.min(w / m3.width, w / m3.height); x.imageSmoothingQuality = 'high'; x.drawImage(m3, (w - m3.width * k) / 2, (w - m3.height * k) / 2, m3.width * k, m3.height * k) }) }
    if (!c || (c.kind === 'coin' && !c.px)) return L.tex('coin', c && c.color ? { size: ts * 0.6, color: c.color } : { size: ts * 0.6 })
    if (c.px) return put('coin-px', Math.round(ts * 0.8), Math.round(ts * 0.8), (x, w, h) => fitPx(x, c.px, w, h))
    if (lookKinds[c.kind]) return L.tex(c.kind, { size: ts * 0.62, color: c.color || undefined })
    return put('coin-' + c.kind, Math.round(ts * 0.7), Math.round(ts * 0.7), (x, w) => drawItem(x, w, c.kind, c.color, st, p))
  }
  const finish = () => put('finish', Math.round(ts * 1.2), Math.round(ts * 4.2), (x, w, h) => { x.fillStyle = '#e8ecf2'; x.fillRect(w * 0.1, 0, w * 0.12, h); const sq = w / 5; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { x.fillStyle = (r + c) % 2 ? '#1a1a22' : '#ffffff'; x.fillRect(w * 0.22 + c * sq, h * 0.04 + r * sq, sq, sq) } })
  const spring = () => put('spring', Math.round(ts * 0.9), Math.round(ts * 0.7), (x, w, h) => { const b = brush(x, w, st, ink); b.line((q) => { q.beginPath(); for (let i = 0; i <= 6; i++) q.lineTo(w * (i % 2 ? 0.75 : 0.25), h * 0.3 + (i * h * 0.65) / 6) }, '#c9d1dc', Math.max(2, w * 0.1)); b.body(P.rrect(w * 0.06, h * 0.12, w * 0.88, h * 0.22, h * 0.08), p.danger) })
  const boost = () => put('boost', Math.round(ts * 1.4), Math.round(ts * 0.4), (x, w, h) => { x.fillStyle = shade(p.rock, -0.2); x.fillRect(0, h * 0.4, w, h * 0.6); x.fillStyle = p.accent; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(w * (0.15 + i * 0.25), h * 0.45); x.lineTo(w * (0.3 + i * 0.25), h * 0.72); x.lineTo(w * (0.15 + i * 0.25), h); x.lineTo(w * (0.22 + i * 0.25), h * 0.72); x.closePath(); x.fill() } })
  const hurdle = () => put('hurdle', Math.round(ts * 0.9), Math.round(ts * 1.15), (x, w, h) => { const b = brush(x, w, st, ink), c = set === 'space' || set === 'cyberpunk' ? '#9aa3b2' : p.wood; b.limb([w * 0.2, h, w * 0.2, h * 0.1], w * 0.12, shade(c, -0.2)); b.limb([w * 0.8, h, w * 0.8, h * 0.1], w * 0.12, shade(c, -0.2)); b.body(P.rrect(w * 0.04, h * 0.1, w * 0.92, h * 0.3, 2), p.danger); x.fillStyle = '#ffffff'; x.fillRect(w * 0.3, h * 0.1, w * 0.15, h * 0.3); x.fillRect(w * 0.6, h * 0.1, w * 0.15, h * 0.3) })
  const bar = () => put('bar', Math.round(ts * 0.9), Math.round(ts * 5), (x, w, h) => { const b = brush(x, w, st, ink), sci = set === 'space' || set === 'cyberpunk' || set === 'retro'; b.body(P.rrect(w * 0.1, 0, w * 0.8, h * 0.98, w * 0.2), sci ? '#3a3f55' : shade(p.wood, -0.1)); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? (sci ? p.accent : p.danger) : '#ffffff'; x.fillRect(w * 0.18, h * (0.08 + i * 0.15), w * 0.64, h * 0.07) } })
  const bullet = (foe, type) => put('bul' + (foe ? 'f' : type || 'h'), Math.round(ts * (type === 'bow' || type === 'crossbow' || type === 'harpoon' ? 0.7 : 0.4)), Math.round(ts * 0.22), (x, w, h) => {
    if (!foe && (type === 'bow' || type === 'crossbow' || type === 'harpoon')) { x.fillStyle = '#f1dfb8'; x.fillRect(0, h * 0.4, w * 0.85, h * 0.2); x.fillStyle = '#dfe6f0'; x.beginPath(); x.moveTo(w, h * 0.5); x.lineTo(w * 0.78, 0); x.lineTo(w * 0.78, h); x.closePath(); x.fill(); return }
    const c = foe ? p.danger : type === 'laser' || type === 'blaster' || type === 'plasma' || type === 'staff' ? p.accent : '#ffe2a0'
    const g = x.createRadialGradient(w * 0.6, h / 2, 0, w * 0.6, h / 2, w * 0.6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, c); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7); x.fill()
  })
  const platform = (w, falling) => put('plat' + w + (falling ? 'f' : ''), Math.round(ts * w), Math.round(ts * 0.5), (x, W, H) => { const c = G().look2d.draw('platform', { w: W, h: H }, { style: T.style === 'lowpoly' ? 'toon' : T.style, setting: set }); x.drawImage(c, 0, 0, W, H); if (falling) { x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = Math.max(1, H * 0.08); x.beginPath(); x.moveTo(W * 0.3, 0); x.lineTo(W * 0.38, H * 0.5); x.lineTo(W * 0.32, H); x.moveTo(W * 0.7, 0); x.lineTo(W * 0.64, H * 0.6); x.stroke() } })
  const gate = (rows) => put('gate' + rows, Math.round(ts), Math.round(ts * rows), (x, w, h) => { x.fillStyle = shade(p.rock, -0.35); x.fillRect(0, 0, w, h); x.fillStyle = mix(p.rock, '#ffffff', 0.2); for (let i = 0; i < 3; i++) x.fillRect(w * (0.12 + i * 0.3), 0, w * 0.14, h); x.fillStyle = p.danger; for (let y = 0; y < h; y += ts * 2) x.fillRect(0, y + ts * 0.9, w, ts * 0.12) })
  const flag = () => L.tex('flag', { size: ts * 0.9 })
  const liqWave = () => put('wave', ts * 2, Math.round(ts * 0.5), (x, w, h) => { const [c, hi] = LIQ[T.world.hazard] || LIQ.water; x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 16; i++) x.lineTo((w * i) / 16, h * 0.45 + Math.sin((i / 16) * Math.PI * 4) * h * 0.25); x.lineTo(w, h); x.closePath(); x.fill(); x.strokeStyle = hi; x.lineWidth = Math.max(1, h * 0.12); x.beginPath(); for (let i = 0; i <= 16; i++) x.lineTo((w * i) / 16, h * 0.45 + Math.sin((i / 16) * Math.PI * 4) * h * 0.25); x.stroke() })
  return { set: setKey, ts, item, exit: exitArt, finish, spring, boost, hurdle, bar, bullet, platform, gate, flag, wave: liqWave, coin: coinTex, heart: () => L.tex('heart', { size: ts * 0.65 }) }
}
