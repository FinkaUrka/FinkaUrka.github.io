/*
 * genre-learn-view.js: сцены движка «учебная игра» на canvas 2D под окнами заданий (genre-learn-hud.js).
 *
 * Сцены: menu (старт), desk (задания: фон и помощник), map (карта с остановками и дорогой), room (прогулка: комната с
 * собеседниками), road (полосы: дорога, ворота с ответами, герой; камера front или iso), final (награда и звёзды).
 * Картинки человека (T.images: start, map, tasks, finish; у остановки своя image) ложатся фоном вместо рисованного;
 * не загрузилась: остаётся рисованный фон. Неподвижный фон хранится готовым кадром и перерисовывается только при смене
 * размера окна: на телефоне с замедлением процессора вчетверо кадры остаются ровными.
 * layoutOf(w, h): где стоят помощник, его реплика и окно задания при этом размере окна (портрет и альбом).
 */
import { makeArt, mix, shade, rgba, isLight, lum } from './genre-learn-art.js'
import { WALK } from './genre-learn-run.js'

const TAU = Math.PI * 2
export const LANE_W = 2.2

export function layoutOf(w, h, helper = true) {
  const portrait = h > w * 1.05, top = h < 440 ? 50 : 58
  if (!helper) return { portrait, top, helper: null, bubble: null, card: { x: 10, y: top + 4, w: w - 20, h: h - top - 14 } }
  if (portrait) { const sc = Math.round(Math.max(96, Math.min(h * 0.2, 190))); return { portrait, top, helper: { x: Math.max(54, w * 0.17), y: top + sc - 2, s: sc * 0.86 }, bubble: { x: w * 0.34, y: top + 8, w: w * 0.62, h: sc - 20 }, card: { x: 10, y: top + sc + 6, w: w - 20, h: h - top - sc - 16 } } }
  const left = Math.round(Math.max(140, Math.min(w * 0.27, 360))), hs = Math.min(h * 0.44, left * 0.86)
  return { portrait, top, helper: { x: left * 0.5, y: h - 14, s: hs }, bubble: { x: 10, y: top + 6, w: left - 16, h: h - top - hs - 36 }, card: { x: left, y: top + 4, w: w - left - 12, h: h - top - 14 } }
}
// Точки карты в прямоугольнике: остановки змейкой, свои места из темы (at в процентах), в конце награда.
export function mapPoints(stops, r, portrait) {
  const n = stops.length, pts = []
  for (let i = 0; i <= n + 1; i++) {
    const k = i / (n + 1), at = i >= 1 && i <= n ? stops[i - 1].at : null
    if (at) pts.push({ x: r.x + (at[0] / 100) * r.w, y: r.y + (at[1] / 100) * r.h })
    else if (portrait) pts.push({ x: r.x + r.w * (0.5 + Math.sin(k * Math.PI * (n + 1) * 0.5 + 0.6) * 0.27), y: r.y + r.h * (0.93 - k * 0.8) })
    else pts.push({ x: r.x + r.w * (0.07 + k * 0.86), y: r.y + r.h * (0.66 + Math.sin(k * Math.PI * (n + 1) * 0.5 + 0.4) * 0.17) })
  }
  return pts
}

export function makeView(canvas, ctx, T, look, o = {}) {
  const art = makeArt(look), P = look.palette, ink = look.ink, kids = look.kids
  const { mascot, prop, cloud, star, reward, ell, rr, poly, paint, hash } = art
  let w = 1, h = 1, dpr = 1, t = 0, scene = 'menu', L = layoutOf(1, 1)
  const cache = {}, imgs = {}, parts = []
  const mood = { pose: 'idle', until: 0, talk: 0 }
  const hero = { x: 0, lane: 1, gate: null }
  const cam = { x: 0, y: 0 }
  let reduce = false
  try { reduce = !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) } catch (_) {}

  // ---------- картинки человека ----------
  function load(key, src) {
    if (!src || imgs[key] || typeof Image === 'undefined') return
    const img = new Image(), rec = { img, ok: false }
    imgs[key] = rec
    img.onload = () => { rec.ok = img.naturalWidth > 0; for (const k of Object.keys(cache)) delete cache[k]; warmN = 0 }
    img.onerror = () => { rec.ok = false; console.warn('[learn] image not loaded, drawn background used: ' + src) }
    img.src = src
  }
  for (const k of Object.keys(T.images)) load(k, T.images[k])
  T.stops.forEach((s, i) => { if (s.image) load('stop' + i, s.image) })
  const picture = (key) => (imgs[key] && imgs[key].ok ? imgs[key].img : null)
  // Картинка на весь кадр с обрезкой краёв; fit: целиком в рамку (карта: остановки не уходят за край).
  function cover(c, img, W, H) { const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k; c.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih) }
  function fitRect(img, W, H, top) { const k = Math.min(W / img.naturalWidth, (H - top) / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k; return { x: (W - iw) / 2, y: top + (H - top - ih) / 2, w: iw, h: ih } }

  // ---------- готовый кадр фона ----------
  function ensure(key, draw) {
    let c = cache[key]
    if (!c) { c = cache[key] = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * dpr)); c.height = Math.max(2, Math.round(h * dpr)); const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); draw(x) }
    return c
  }
  const still = (key, draw) => ctx.drawImage(ensure(key, draw), 0, 0, w, h)
  // Фон заданий и финала рисуется долго (сотни фигур): готовим их, пока стоит меню, по одному за кадр.
  const deskBg = (img) => (c) => { if (img) { cover(c, img, w, h); veil(c, 0.12) } else { art.backdrop(c, w, h, { ground: L.portrait ? 0.3 : 0.74, sides: true, count: L.portrait ? 4 : 7, scale: L.portrait ? 0.6 : 0.9 }); veil(c, 0.2) } }
  const finalBg = (img) => (c) => { if (img) { cover(c, img, w, h); veil(c, 0.05) } else art.backdrop(c, w, h, { ground: 0.66, sides: true }) }
  let warmN = 0
  function warm() {
    warmN++
    if (warmN === 24 && T.mode !== 'lanes') ensure('desk', deskBg(picture('tasks')))
    if (warmN === 36) ensure('final', finalBg(picture('finish')))
  }
  const veil = (c, a) => { c.fillStyle = kids ? rgba(look.night ? '#0d0a1e' : '#ffffff', a) : rgba('#f4f5f7', a + 0.12); c.fillRect(0, 0, w, h) }

  function resize(nw, nh, ndpr) {
    w = nw; h = nh; dpr = ndpr || 1
    for (const k of Object.keys(cache)) delete cache[k]
    warmN = 0
    L = layoutOf(w, h, T.mode !== 'pairs')
  }

  // ---------- частицы: конфетти, звёзды, надписи ----------
  function confetti(x, y, n = 26) {
    if (reduce) n = Math.min(n, 6)
    const cols = [P.accent, P.danger, look.good, '#5aa8ff', '#ffffff', P.gold]
    for (let i = 0; i < n && parts.length < 160; i++) { const a = Math.random() * TAU, v = 140 + Math.random() * 300; parts.push({ k: 'c', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220, g: 620, life: 1.3 + Math.random() * 0.6, t: 0, col: cols[i % cols.length], r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 }) }
  }
  function burst(x, y, n = 7) { for (let i = 0; i < n && parts.length < 160; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 160 + Math.random() * 220; parts.push({ k: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 520, life: 0.9 + Math.random() * 0.4, t: 0, r: 7 + Math.random() * 7 }) } }
  function pop(text, x, y, col) { parts.push({ k: 't', x, y, vx: 0, vy: -46, g: 0, life: 1.1, t: 0, text: String(text), col: col || P.accent }) }
  function drawParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      p.t += dt; if (p.t >= p.life) { parts.splice(i, 1); continue }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt
      const a = Math.min(1, (p.life - p.t) * 3)
      ctx.globalAlpha = a
      if (p.k === 'c') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate((p.rot += p.vr * dt)); ctx.fillStyle = p.col; ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); ctx.restore() }
      else if (p.k === 's') star(ctx, p.x, p.y, p.r * (0.6 + a * 0.4), P.gold)
      else { ctx.font = '900 ' + Math.round(26 + Math.min(1, p.t * 6) * 6) + 'px ' + look.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = kids ? ink : 'rgba(255,255,255,.9)'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y) }
    }
    ctx.globalAlpha = 1
  }
  // Воздух мира: облака, пузыри, искры; немного и только движущееся.
  function air(g) {
    const st = look.setting
    if (st === 'library' || st === 'school') return
    if (st === 'underwater') { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; for (let i = 0; i < 9; i++) { const y = h - ((t * (24 + hash(i) * 30) + hash(i + 3) * h) % h); ell(ctx, hash(i + 7) * w + Math.sin(t + i) * 8, y, 3 + hash(i + 2) * 5, 3 + hash(i + 2) * 5); ctx.stroke() } return }
    if (look.night || st === 'fantasy') { for (let i = 0; i < 10; i++) { const a = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.8 + hash(i)) + i)); ctx.globalAlpha = a; star(ctx, hash(i + 20) * w, hash(i + 30) * g * 0.9, 3 + hash(i) * 4, st === 'fantasy' && !look.night ? '#ffffff' : P.accent, 0) } ctx.globalAlpha = 1; if (look.night) return }
    for (let i = 0; i < 4; i++) { const s = 46 + hash(i + 50) * 50, x = ((hash(i + 60) * w + t * (5 + hash(i) * 7)) % (w + s * 3)) - s * 1.5; cloud(ctx, x, g * (0.14 + hash(i + 70) * 0.4), s) }
  }
  const poseNow = () => (t < mood.until ? mood.pose : 'idle')
  function setMood(pose, sec) { mood.pose = pose; mood.until = t + (sec || 1.2) }
  function label(text, x, y, size, o2 = {}) {
    ctx.font = (o2.weight || 800) + ' ' + Math.round(size) + 'px ' + look.font
    const tw = ctx.measureText(text).width, pw = tw + size * 1.1, ph = size * 1.7
    rr(ctx, x - pw / 2, y - ph / 2, pw, ph, ph / 2); ctx.fillStyle = o2.bg || (kids ? '#fffdf6' : 'rgba(255,255,255,.94)'); ctx.fill()
    if (kids) { ctx.lineWidth = 2.5; ctx.strokeStyle = ink; ctx.stroke() }
    ctx.fillStyle = o2.color || ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1)
  }

  // ---------- сцены ----------
  function sceneMenu() {
    const img = picture('start')
    still('menu', (c) => { if (img) cover(c, img, w, h); else art.backdrop(c, w, h, { ground: 0.7 }) })
    if (img) return
    air(h * 0.7)
    const s = L.portrait ? Math.min(w * 0.3, h * 0.17) : Math.min(h * 0.36, w * 0.17)
    mascot(ctx, T.hero, L.portrait ? w * 0.22 : w * 0.14, h * (L.portrait ? 0.965 : 0.93), s, { t, pose: 'idle' })
    mascot(ctx, T.helper, L.portrait ? w * 0.78 : w * 0.86, h * (L.portrait ? 0.965 : 0.93), s, { t: t + 1.3, pose: 'idle', flip: -1 })
  }
  function sceneDesk(S) {
    const own = S && S.si >= 0 ? picture('stop' + S.si) : null, img = own || picture('tasks'), key = own ? 'desk' + S.si : 'desk'
    still(key, deskBg(img))
    if (L.helper) mascot(ctx, T.helper, L.helper.x, L.helper.y, L.helper.s, { t, pose: poseNow(), talk: t < mood.talk })
  }
  // Карта: фон, дорога через остановки, награда в конце, герой между остановками.
  function mapGeo() {
    const img = picture('map')
    const r = img ? fitRect(img, w, h, L.top) : { x: 0, y: L.top + 8, w, h: h - L.top - 8 }
    const pts = mapPoints(T.stops, r, !img && L.portrait), n = T.stops.length, R = Math.max(22, Math.min(40, Math.min(w, h) * 0.065)), end = pts[n + 1]
    const free = (p) => p.x > r.x + R && p.x < r.x + r.w - R && p.y > r.y + R * 2 && p.y < r.y + r.h - R && pts.slice(1, n + 1).every((s) => Math.hypot(s.x - p.x, s.y - p.y) > R * 2.6)
    if (!free(end)) { const last = pts[n]; for (const [dx, dy] of [[3.2, 0], [0, -3.4], [0, 3.4], [-3.2, 0], [2.6, -2.6], [-2.6, -2.6]]) { const c = { x: last.x + dx * R, y: last.y + dy * R }; if (free(c)) { end.x = c.x; end.y = c.y; break } } }
    return { img, r, pts }
  }
  function sceneMap(S) {
    const { img, r, pts } = mapGeo(), n = T.stops.length, R = Math.max(22, Math.min(40, Math.min(w, h) * 0.065))
    still('map', (c) => {
      if (img) { cover(c, img, w, h); c.fillStyle = 'rgba(10,8,24,.55)'; c.fillRect(0, 0, w, h); c.drawImage(img, r.x, r.y, r.w, r.h) } else art.backdrop(c, w, h, { ground: L.portrait ? 0.16 : 0.3, sides: !L.portrait, count: L.portrait ? 9 : 10, scale: 0.75, plain: true })
      // Дорога: плавная линия через точки.
      const line = (lw, col, dash) => { c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2); c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]) }
      if (!img) { line(R * 0.95, kids ? ink : shade(P.path, -0.25)); line(R * 0.95 - (kids ? 7 : 3), P.path) }
      line(3, img ? 'rgba(255,255,255,.85)' : rgba(ink, 0.35), [3, 12])
    })
    if (!img) air(h * 0.3)
    const cur = S && S.travel ? S.travel.to : S ? S.si : -1
    ctx.lineJoin = 'round'
    for (let i = 0; i < n; i++) {
      const p = pts[i + 1], st = S ? S.stops[i] : null, done = st && st.done, open = done || i === cur
      const pulse = i === cur ? 1 + Math.sin(t * 5) * 0.06 : 1
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ell(ctx, p.x, p.y + R * 0.75, R * 0.9, R * 0.3); ctx.fill()
      ell(ctx, p.x, p.y, R * pulse, R * pulse); ctx.fillStyle = done ? look.good : open ? P.accent : kids ? '#aab0bf' : '#c9ced8'; ctx.fill(); ctx.lineWidth = kids ? 4 : 2; ctx.strokeStyle = kids ? ink : 'rgba(255,255,255,.9)'; ctx.stroke()
      const icon = T.stops[i].icon
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      if (icon) { ctx.globalAlpha = open ? 1 : 0.55; ctx.fillStyle = '#000000'; ctx.font = Math.round(R * 1.05) + 'px ' + look.emoji; ctx.fillText(icon, p.x, p.y + R * 0.06); ctx.globalAlpha = 1 } else { ctx.font = '900 ' + Math.round(R * 0.95) + 'px ' + look.font; ctx.fillStyle = done || !open ? '#ffffff' : isLight(P.accent) ? ink : '#ffffff'; ctx.fillText(String(i + 1), p.x, p.y + 1) }
      if (done) for (let k = 0; k < 3; k++) star(ctx, p.x + (k - 1) * R * 0.62, p.y + R * 1.32 + (k === 1 ? 3 : 0), R * 0.3, k < st.stars ? P.gold : 'rgba(255,255,255,.55)', 1.5)
      if (i === cur) label(T.stops[i].name, Math.max(70, Math.min(w - 70, p.x)), p.y - R * 1.75, Math.max(13, R * 0.42))
    }
    const end = pts[n + 1]
    reward(ctx, T.reward, end.x, end.y + R * 0.6, R * 2.2, 0)
    // Герой: стоит у остановки или идёт к ней.
    let hx = pts[0].x, hy = pts[0].y, run = false
    if (S && S.travel) { const a = pts[Math.max(0, S.travel.from + 1)], b = pts[S.travel.to + 1], u = S.travel.u, e = u * u * (3 - 2 * u); hx = a.x + (b.x - a.x) * e; hy = a.y + (b.y - a.y) * e - Math.sin(e * Math.PI) * R * 0.5; run = u < 1; hero.flip = b.x < a.x ? -1 : 1 } else if (S && S.si >= 0) { hx = pts[S.si + 1].x + R * 1.25; hy = pts[S.si + 1].y + R * 0.5 }
    mascot(ctx, T.hero, hx, hy + R * 0.55, R * 2.5, { t, pose: run ? 'run' : poseNow(), flip: hero.flip })
  }
  // Предметы мира у дороги и вокруг площадки.
  const sideKinds = () => ({ desert: ['cactus', 'rock'], underwater: ['coral', 'seaweed'], space: ['crystal', 'rock'], cyberpunk: ['lamp', 'building'], modern: ['tree', 'bush', 'lamp'], medieval: ['pine', 'rock'], fantasy: ['mushroom', 'crystal'], retro: ['crystal', 'rock'], library: ['books', 'lamp'], school: ['books', 'bush'] }[look.setting] || ['tree', 'bush'])
  // Прогулка: комната сверху и чуть сбоку, собеседники по кругу, камера идёт за героем.
  function sceneRoom(S) {
    const Wk = S.walk, u = Math.max(Math.min(w / WALK.w, (h - L.top) / WALK.h), Math.min(w, h) < 520 ? 44 : 56)
    const rw = WALK.w * u, rh = WALK.h * u
    const tx = rw <= w ? (rw - w) / 2 : Math.max(0, Math.min(rw - w, Wk.x * u - w / 2)), ty = rh <= h - L.top ? (rh - (h - L.top)) / 2 : Math.max(0, Math.min(rh - (h - L.top), Wk.y * u - (h - L.top) / 2))
    cam.x += (tx - cam.x) * 0.2; cam.y += (ty - cam.y) * 0.2
    const ox = -cam.x, oy = L.top - cam.y
    // площадка: зелень вокруг, круглая площадь в середине, дорожки к каждому месту
    ctx.fillStyle = shade(P.ground, -0.16); ctx.fillRect(0, 0, w, h)
    rr(ctx, ox, oy + u * 0.5, rw, rh - u * 0.5, u * 0.7); ctx.fillStyle = P.ground; ctx.fill()
    if (kids) { ctx.lineWidth = 4; ctx.strokeStyle = ink; ctx.stroke() }
    ctx.fillStyle = rgba(look.night ? '#ffffff' : '#000000', 0.035)
    for (let gy = 1; gy < WALK.h - 1; gy++) for (let gx = 1 + (gy % 2); gx < WALK.w - 1; gx += 2) ctx.fillRect(ox + gx * u, oy + gy * u, u, u)
    const pathC = lum(P.path) > 190 ? P.path : mix(P.path, '#ffffff', 0.66)
    const cx0 = ox + WALK.cx * u, cy0 = oy + WALK.cy * u, edge = kids ? ink : shade(pathC, -0.2), ew = kids ? 0.16 : 0.06
    ctx.lineCap = 'round'
    for (const pass of [0, 1]) {
      for (const p of Wk.spots) { ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(ox + p.x * u, oy + p.y * u); ctx.lineWidth = u * (0.8 + (pass ? 0 : ew)); ctx.strokeStyle = pass ? pathC : edge; ctx.stroke() }
      ell(ctx, cx0, cy0, u * (1.6 + (pass ? 0 : ew / 2)), u * (1.05 + (pass ? 0 : ew / 2))); ctx.fillStyle = pass ? pathC : edge; ctx.fill()
      for (const p of Wk.spots) { ell(ctx, ox + p.x * u, oy + p.y * u, u * (1.1 + (pass ? 0 : ew / 2)), u * (0.66 + (pass ? 0 : ew / 2))); ctx.fillStyle = pass ? mix(pathC, '#ffffff', 0.4) : edge; ctx.fill() }
    }
    const green = sideKinds()
    for (let i = 0; i < 7; i++) prop(ctx, green[i % green.length], ox + (0.8 + (i / 6) * (WALK.w - 1.6)) * u, oy + u * 0.62, u * (1.25 + hash(i) * 0.5), i)
    // кто где: собеседники и герой по порядку глубины
    const items = Wk.spots.map((p, i) => ({ y: p.y, i }))
    items.push({ y: Wk.y, me: true })
    items.sort((a, b) => a.y - b.y)
    const kinds = ['owl', 'cat', 'robot', 'bunny', 'bear', 'fox', 'kid'], cols = ['#8a5cf0', '#ff8a3d', '#4aa8e8', '#f06292', '#a1887f', '#ffb300', '#26a69a', '#7e57c2']
    for (const it of items) {
      if (it.me) { mascot(ctx, T.hero, ox + Wk.x * u, oy + Wk.y * u, u * 1.7, { t, pose: Wk.moving ? 'run' : poseNow(), flip: Wk.face }); continue }
      const p = Wk.spots[it.i], st = S.stops[it.i], x = ox + p.x * u, y = oy + p.y * u, icon = T.stops[it.i].icon
      mascot(ctx, icon ? { emoji: icon } : { kind: kinds[it.i % kinds.length], color: cols[it.i % cols.length] }, x, y, u * 1.6, { t: t + it.i, pose: st.done ? 'cheer' : 'idle', talk: Wk.near === it.i })
      const by = y - u * 1.95
      if (st.done) for (let k = 0; k < 3; k++) star(ctx, x + (k - 1) * u * 0.36, by + u * 0.1, u * 0.17, k < st.stars ? P.gold : 'rgba(255,255,255,.5)', 1.5)
      else { const big = Wk.near === it.i, r = u * (big ? 0.34 : 0.26) * (1 + Math.sin(t * 5 + it.i) * 0.07); ell(ctx, x, by, r, r); paint(ctx, big ? P.accent : '#ffffff', 3); ctx.font = '900 ' + Math.round(r * 1.4) + 'px ' + look.font; ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x, by + 1) }
      label(T.stops[it.i].name, x, y + u * 0.42, Math.max(11, u * 0.26))
    }
    for (let i = 0; i < 6; i++) prop(ctx, green[(i + 1) % green.length], ox + (1.4 + (i / 5) * (WALK.w - 2.8)) * u, oy + (WALK.h + 0.75) * u, u * (1.3 + hash(i + 9) * 0.5), i + 9)
  }
  // Полосы: дорога уходит вдаль (front) или по диагонали (iso); ворота с ответами едут к герою.
  function sceneRoad(S) {
    const Ln = S.lanes, n = Ln ? Ln.n : 3, iso = T.camera === 'iso', hz = h * (L.portrait ? 0.34 : 0.4), baseY = h * (L.portrait ? 0.88 : 0.9)
    still('road', (c) => { art.backdrop(c, w, h, { ground: iso ? 0.0 : hz / h, props: false }); if (iso) { c.fillStyle = mix(P.ground, '#ffffff', look.night ? 0 : 0.1); c.fillRect(0, 0, w, h) } })
    const RW = n * LANE_W, f = 11
    const u0 = (L.portrait ? w * 0.92 : Math.min(w * 0.6, h * 1.3)) / (3 * LANE_W)
    const ui = Math.min(w, h) / (L.portrait ? 9.4 : 11.5)
    const O = L.portrait ? { x: w * 0.4, y: h * 0.82 } : { x: w * 0.22, y: h * 0.68 }
    const F = L.portrait ? [0.42, -0.84] : [0.89, -0.45], Rv = L.portrait ? [0.84, 0.42] : [0.89, 0.45]
    const proj = iso
      ? (l, z) => ({ x: O.x + (l * Rv[0] + z * F[0]) * ui, y: O.y + (l * Rv[1] + z * F[1]) * ui, s: ui })
      : (l, z) => { const sc = f / (f + Math.max(-f * 0.6, z)); return { x: w / 2 + l * u0 * sc, y: hz + (baseY - hz) * sc, s: u0 * sc } }
    const far = iso ? 30 : 400, nearZ = iso ? -6 : -4.5
    const quad = (l0, l1, z0, z1, col) => { const a = proj(l0, z0), b = proj(l1, z0), c2 = proj(l1, z1), d = proj(l0, z1); poly(ctx, [[a.x, a.y], [b.x, b.y], [c2.x, c2.y], [d.x, d.y]]); ctx.fillStyle = col; ctx.fill() }
    if (!iso) air(hz)
    const run = Ln ? Ln.run : t * 4
    quad(-RW / 2 - 0.5, RW / 2 + 0.5, nearZ, far, kids ? ink : shade(P.path, -0.3))
    quad(-RW / 2 - 0.25, RW / 2 + 0.25, nearZ, far, P.path)
    // штрихи между полосами бегут навстречу
    const stripe = mix(P.path, look.night ? P.accent : '#ffffff', 0.7)
    for (let i = 1; i < n; i++) { const l = -RW / 2 + i * LANE_W; quad(l - 0.03, l + 0.03, nearZ, iso ? 30 : 46, rgba(stripe, 0.45)); for (let k = -1; k < (iso ? 9 : 14); k++) { const z = k * 4 - (run % 4); if (z < nearZ || z > (iso ? 28 : 46)) continue; quad(l - 0.07, l + 0.07, z, z + 1.9, stripe) } }
    // предметы по обочинам и ворота: дальние раньше
    const kinds = sideKinds()
    const draws = []
    const base = Math.floor(run / 7)
    for (let k = -1; k < (iso ? 5 : 7); k++) for (const sd of [-1, 1]) { const idx = base + k, z = idx * 7 - run + (sd > 0 ? 3.5 : 0); if (z < nearZ + 1 || z > (iso ? 26 : 44)) continue; draws.push({ z, fn: () => { const p = proj(sd * (RW / 2 + 1.5 + hash(idx * 2 + sd) * 1.2), z); prop(ctx, kinds[Math.abs(idx + (sd > 0 ? 1 : 0)) % kinds.length], p.x, p.y, p.s * 2.4, idx) } }) }
    const task = S.task, fb = S.phase === 'feedback' ? S.feedback : null
    if (Ln && task && task.options) {
      // после верного ответа ворота уезжают назад, после неверного стоят перед героем
      if (fb && !hero.gate) hero.gate = { t0: t, lane: Ln.lane }
      if (!fb) hero.gate = null
      const zg = fb ? (fb.ok ? -(t - hero.gate.t0) * 9 : 0.4) : Ln.dist
      const long = task.options.some((x) => [...x].length > 9)
      if (zg > nearZ) draws.push({ z: zg + 0.01, fn: () => {
        for (let i = 0; i < n; i++) {
          const l0 = -RW / 2 + i * LANE_W + 0.14, a = proj(l0, zg), b = proj(l0 + LANE_W - 0.28, zg), s = a.s
          const hi = fb ? (i === task.answer ? look.good : i === hero.gate.lane ? look.bad : '') : ''
          const top = s * 1.75, ph = s * 0.95
          ctx.lineWidth = Math.max(2, s * 0.09); ctx.strokeStyle = kids ? ink : shade(P.rock, -0.3); ctx.lineCap = 'round'
          for (const q of [a, b]) { ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x, q.y - top); ctx.stroke() }
          poly(ctx, [[a.x, a.y - top], [b.x, b.y - top], [b.x, b.y - top + ph], [a.x, a.y - top + ph]])
          ctx.fillStyle = hi || (kids ? '#fffdf6' : '#ffffff'); ctx.fill(); ctx.lineWidth = Math.max(2, s * 0.07); ctx.strokeStyle = hi ? shade(hi, -0.3) : P.accent; ctx.lineJoin = 'round'; ctx.stroke()
          const txt = long ? 'ABCD'[i] : task.options[i], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - top + ph / 2, pw = Math.hypot(b.x - a.x, b.y - a.y)
          const fs = Math.max(7, Math.min(ph * 0.62, (pw * 1.5) / Math.max(2.2, [...txt].length)))
          ctx.save(); ctx.translate(mx, my); if (iso) ctx.transform(1, (b.y - a.y) / Math.max(1, b.x - a.x), 0, 1, 0, 0)
          ctx.font = '900 ' + Math.round(fs) + 'px ' + look.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = hi ? '#ffffff' : ink; ctx.fillText(txt, 0, 1)
          ctx.restore()
        }
      } })
    }
    // герой: плавно переходит на полосу
    const want = Ln ? -RW / 2 + (Ln.lane + 0.5) * LANE_W : 0
    hero.x += (want - hero.x) * 0.28
    const stop = fb && !fb.ok
    draws.push({ z: 0, fn: () => { const p = proj(hero.x, 0); mascot(ctx, T.hero, p.x, p.y, p.s * (iso ? 1.9 : 1.55), { t, pose: stop ? 'sad' : Ln && S.phase !== 'feedback' || (fb && fb.ok) ? 'run' : 'idle', back: !iso && !stop, flip: iso ? 1 : 1 }); if (Ln && Ln.boost && S.phase === 'task') { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { const q = proj(hero.x + (i - 1.5) * 0.4, -0.6 - ((t * 8 + i) % 1.4)); ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - (iso ? F[0] : 0) * 14, q.y - (iso ? F[1] * 14 : -16)); ctx.stroke() } } } })
    draws.sort((a, b) => b.z - a.z)
    for (const d of draws) d.fn()
  }
  // Финал: награда раскрывается, звёзды по дуге, герой и помощник радуются.
  let finalT = 0
  function sceneFinal(S) {
    const img = picture('finish')
    still('final', finalBg(img))
    if (!img) air(h * 0.66)
    const lost = S.phase === 'lost', k = Math.min(1, finalT / 0.9), cx = w / 2, gy = h * (L.portrait ? 0.7 : 0.78), s = Math.min(w * 0.42, h * 0.3)
    const R = S.result || { stars: 0 }
    if (!lost) {
      const gl = ctx.createRadialGradient(cx, gy - s * 0.5, 4, cx, gy - s * 0.5, s * 1.6); gl.addColorStop(0, rgba(P.gold, 0.5 * k)); gl.addColorStop(1, rgba(P.gold, 0)); ctx.fillStyle = gl; ctx.fillRect(0, 0, w, h)
      reward(ctx, T.reward, cx, gy, s, k * k * (3 - 2 * k))
      for (let i = 0; i < 3; i++) { const u = Math.max(0, Math.min(1, (finalT - 0.5 - i * 0.28) / 0.5)); if (u <= 0) continue; const e = 1 - Math.pow(1 - u, 3), sx = cx + (i - 1) * s * 0.52 * e, sy = gy - s * 0.5 - e * s * (0.75 + (i === 1 ? 0.16 : 0)); star(ctx, sx, sy, s * 0.2 * (0.4 + e * 0.6) * (1 + Math.sin(t * 4 + i) * 0.04), i < R.stars ? P.gold : kids ? '#c9cede' : '#d9dde5') }
    }
    // Герой и помощник по краям: середину потом займёт окно итога.
    const ms = Math.min(h * 0.32, w * 0.26), mx = L.portrait ? w * 0.22 : Math.min(w * 0.36, Math.max(s * 0.95, 215 + ms * 0.45)), my = L.portrait ? h * 0.965 : gy + ms * 0.14
    mascot(ctx, T.hero, cx - (L.portrait ? w * 0.28 : mx), my, ms, { t, pose: lost ? 'sad' : 'cheer' })
    mascot(ctx, T.helper, cx + (L.portrait ? w * 0.28 : mx), my, ms, { t: t + 0.4, pose: lost ? 'idle' : 'cheer', flip: -1 })
  }

  function sceneOf(game, flow) {
    const S = game.S
    if (!S || flow === 'menu' || S.phase === 'idle') return 'menu'
    if (S.phase === 'final' || S.phase === 'done' || S.phase === 'lost') return 'final'
    if (S.lanes) return 'road'
    if (S.phase === 'travel' || S.phase === 'intro' || S.phase === 'stopEnd') return T.mode === 'map' ? 'map' : T.mode === 'walk' ? 'room' : 'desk'
    return 'desk'
  }
  let fade = 0
  function draw(dt, game, flow) {
    t += dt
    const S = game.S, sc = sceneOf(game, flow)
    if (sc !== scene) { if (sc === 'final') finalT = 0; scene = sc; fade = 1 }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (sc === 'menu') { sceneMenu(); warm() } else if (sc === 'final') { finalT += dt; sceneFinal(S) } else if (sc === 'road') sceneRoad(S) ; else if (sc === 'map') sceneMap(S); else if (sc === 'room') sceneRoom(S); else sceneDesk(S)
    for (const st of game.stickers) { ctx.font = Math.round(st.size) + 'px ' + look.emoji + ',' + look.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink; ctx.fillText(st.text, st.x * w, st.y * h) }
    drawParts(dt)
    if (fade > 0) { fade = Math.max(0, fade - dt * 4); ctx.fillStyle = rgba(kids ? P.horizon : '#f4f5f7', fade * 0.55); ctx.fillRect(0, 0, w, h) }
  }
  return {
    resize, draw, confetti, burst, pop, setMood, talk(sec) { mood.talk = t + (sec || 2) }, picture,
    get L() { return L }, get scene() { return scene }, get size() { return { w, h } },
    // Где на экране остановка карты (окно начала остановки встаёт рядом) и герой дороги.
    stopAt(i) { const g = mapGeo(); return g.pts[i + 1] || null },
  }
}
