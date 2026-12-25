/*
 * look2d.js: визуальный набор golem-kit для 2D-игр на Phaser 3. Обычный скрипт после
 * golem-kit.js и phaser.min.js, ставит Golem.look2d. Кода 3D в нём нет.
 *
 *   create() { const L = Golem.look2d(this, { style: 'toon', setting: 'nature' }) ... }
 *
 * Фон: небо и слои с параллаксом в палитре сеттинга (пресеты Golem.looks).
 * Спрайты: L.tex('hero') рисует на холсте персонажа или предмет в стиле и отдаёт ключ текстуры.
 * Живое: L.tree (крона бегущей волной, порывы ветра), L.water (пруд, река, море, вода сбоку).
 * Отклик: L.fx (частицы, тряска, числа, мигание). Без Phaser: Golem.look2d.draw(kind, opts).
 *
 * Пиксель-арт (style pixel): художественный пиксель 2 CSS-пикселя на любом экране (L.unit
 * единиц игры в нём, целое). Спрайты рисуются по пикселям: ступени цвета со сдвигом оттенка,
 * свет сверху слева, тень от деталей, выборочный контур. Небо с дизерингом, 3-4 слоя
 * параллакса под сеттинг, ореолы, частицы в пиксель; небо и слои в палитре сеттинга до 32
 * цветов (Golem.looks.pixelPalette). L.pixelize(key) приводит картинку к той же сетке.
 *
 * Свои картинки игры (файлы в assets/ проекта, сделанные для неё): Golem.look2d.load(this, пути)
 * в preload(), ключ текстуры = путь; L.img(путь, { h }) копия нужного роста (в пиксель-арте на
 * сетке набора); Golem.look2d(this, { bg: 'assets/bg/x.jpg' }) фон с параллаксом вместо неба набора.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || !G.looks || G.look2d) return
  const { mix, shade } = G.looks
  const css = G.looks.css || ((c) => c)
  // Цветные поля рисунков (L.tex): число 0xc03030, как в Phaser, — строкой '#c03030' (разбор 07.12.2026).
  const COLOR_OPT = /^(color|belly)$|Color$/
  const cssOpts = (o) => {
    let out = o
    for (const k in o) if (COLOR_OPT.test(k) && typeof o[k] !== 'undefined' && css(o[k]) !== o[k]) { if (out === o) out = Object.assign({}, o); out[k] = css(o[k]) }
    return out
  }
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d ' + where, e) } catch (_) {} }

  // Phaser 4 (29.11.2026: новые 2D-игры на phaser@4.2.1, старые остаются на 3.90): setTintFill там убран и только пишет
  // ошибку. Возвращаем его как в Phaser 3 (заливка цветом), чтобы вспышки попаданий набора и код игр работали на обеих.
  // В Phaser 4 clearTint() сам снимает режим заливки. На Phaser 3 (нет Phaser.TintModes) ничего не меняем.
  G.phaserCompat = function phaserCompat() {
    const P = root.Phaser
    if (!P || !P.TintModes || !P.GameObjects || P.__golemCompat) return
    P.__golemCompat = true
    const fill = function (c) { return this.setTint(c === undefined ? 0xffffff : c).setTintMode(P.TintModes.FILL) }
    for (const k of ['Sprite', 'Image', 'TileSprite', 'Text', 'BitmapText', 'DynamicBitmapText', 'NineSlice', 'Rope', 'Video', 'RenderTexture']) {
      const C = P.GameObjects[k]
      if (C && C.prototype && typeof C.prototype.setTintMode === 'function') Object.defineProperty(C.prototype, 'setTintFill', { value: fill, configurable: true, writable: true })
    }
  }
  try { G.phaserCompat() } catch (e) { warn('phaser 4', e) }

  // В 2D нет вокселей и low-poly: ближайший по духу стиль.
  const STYLE2D = { voxel: 'pixel', lowpoly: 'toon' }
  function lookOf(o) {
    const lk = G.looks.get(STYLE2D[o.style] || o.style, o.setting)
    // Ретро (8, 16, 32 бита) рисуется по сетке, как пиксель-арт; экран и цвета держит look-retro.js.
    lk.style2d = lk.retro ? 'pixel' : lk.style
    if (lk.retro && o.variant) lk.variant = o.variant
    if (!lk.night) lk.vignette = 0.1 // a bright 2D scene with dark corners looks dirty (13.12)
    return lk
  }

  function canvas(w, h) {
    const c = doc.createElement('canvas')
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
    return c
  }

  // ---------- фигуры ----------
  // Операция: ['e', x, y, rx, ry, цвет, флаги] эллипс; ['r', x, y, w, h, радиус, цвет, флаги] прямоугольник;
  // ['p', [x1, y1, ...], цвет, флаги] многоугольник; ['l', [x1, y1, ...], цвет, толщина] линия.
  // Флаги: i внутренняя часть (без своей обводки), d деталь поверх (глаза, блики), f ровная заливка.
  function path(x, op) {
    x.beginPath()
    if (op[0] === 'e') x.ellipse(op[1], op[2], Math.max(0.1, op[3]), Math.max(0.1, op[4]), 0, 0, Math.PI * 2)
    else if (op[0] === 'r') {
      // Отрицательный размер (крошечный спрайт минус обводка) разворачиваем: arcTo с радиусом меньше нуля бросает.
      const W = Math.abs(op[3]), H = Math.abs(op[4]), X = Math.min(op[1], op[1] + op[3]), Y = Math.min(op[2], op[2] + op[4]), R = Math.max(0, Math.min(op[5], W / 2, H / 2))
      x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath()
    } else if (op[0] === 'p' || op[0] === 'l') {
      const pts = op[1]
      x.moveTo(pts[0], pts[1])
      for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1])
      if (op[0] === 'p') x.closePath()
    }
  }
  const colorOf = (op) => (op[0] === 'e' ? op[5] : op[0] === 'r' ? op[6] : op[2])
  const flagsOf = (op) => String((op[0] === 'e' ? op[6] : op[0] === 'r' ? op[7] : op[3]) || '')
  function bounds(op) {
    if (op[0] === 'e') return [op[1] - op[3], op[2] - op[4], op[3] * 2, op[4] * 2]
    if (op[0] === 'r') return [op[1], op[2], op[3], op[4]]
    const p = op[1]; let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
    for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]) }
    return [a, b, c - a, d - b]
  }
  // Сдвиг фигуры (шапка кроны на ветру).
  function moveOp(op, dx, dy) {
    const o = op.slice()
    if (op[0] === 'e' || op[0] === 'r') { o[1] += dx; o[2] += dy } else o[1] = op[1].map((v, i) => v + (i % 2 ? dy : dx))
    return o
  }

  // Заливка по стилю: toon градиент и блик, anime тень полумесяцем, minimal ровно, neon контур со свечением.
  function fillOp(x, op, st, ink) {
    const col = colorOf(op), fl = flagsOf(op)
    if (op[0] === 'l') { x.strokeStyle = col; x.lineWidth = op[3] || 2; x.lineCap = x.lineJoin = 'round'; path(x, op); x.stroke(); return }
    if (st === 'neon') {
      // Неон: тёмное стекло и яркий светящийся контур; тусклый цвет тянем к белому.
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16) / 255), lum = 0.3 * r + 0.59 * g + 0.11 * b
      const glow = mix(col, '#ffffff', lum < 0.45 ? 0.45 : 0.15)
      path(x, op)
      x.fillStyle = fl.includes('d') ? glow : G.looks.rgba(col, 0.25); x.fill()
      if (!fl.includes('d')) { x.save(); x.shadowColor = glow; x.shadowBlur = 10; x.strokeStyle = glow; x.lineWidth = 2.2; x.stroke(); x.stroke(); x.restore() }
      return
    }
    const [bx, by, bw, bh] = bounds(op)
    path(x, op)
    if (st === 'toon' && !fl.includes('d') && !fl.includes('f')) {
      const g = x.createLinearGradient(0, by, 0, by + bh)
      g.addColorStop(0, shade(col, 0.22)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.16))
      x.fillStyle = g
    } else x.fillStyle = col
    x.fill()
    if (st === 'anime' && !fl.includes('d') && bw > 6) {
      // Тень полумесяцем снизу справа: вся фигура тёмным, сдвинутая копия светлым поверх.
      x.save(); path(x, op); x.clip()
      x.fillStyle = shade(col, -0.2); x.fillRect(bx - 2, by - 2, bw + 4, bh + 4)
      x.translate(-bw * 0.12, -bh * 0.12); path(x, op); x.fillStyle = col; x.fill()
      x.restore()
    }
    if (st === 'toon' && op[0] === 'e' && !fl.includes('d') && !fl.includes('i') && !fl.includes('f') && bw > 10) {
      x.fillStyle = 'rgba(255,255,255,.38)'
      x.beginPath(); x.ellipse(op[1] - op[3] * 0.32, op[2] - op[4] * 0.42, op[3] * 0.38, op[4] * 0.22, -0.5, 0, Math.PI * 2); x.fill()
    }
  }

  // Рисует операции: общий контур силуэта, заливки, детали. t толщина обводки.
  function paint(x, ops, st, ink, t) {
    if (t > 0 && st !== 'neon') {
      x.lineJoin = 'round'; x.strokeStyle = ink; x.lineWidth = t * 2
      for (const op of ops) { const f = flagsOf(op); if (op[0] === 'l' || f.includes('i') || f.includes('d')) continue; path(x, op); x.stroke() }
    }
    for (const op of ops) if (!flagsOf(op).includes('d')) fillOp(x, op, st, ink)
    for (const op of ops) if (flagsOf(op).includes('d')) fillOp(x, op, st === 'neon' ? 'neon' : 'flat', ink)
  }

  // ---------- что рисуем ----------
  // Каждый вид: [ширина, высота] по умолчанию и операции в пикселях этого размера.
  const EYE = '#1d1530'
  function face(ops, cx, cy, s, o) {
    const dx = o.angry ? 0 : s * 0.06
    for (const k of [-1, 1]) {
      ops.push(['e', cx + k * s * 0.2 + dx, cy, s * 0.07, s * 0.095, EYE, 'd'], ['e', cx + k * s * 0.2 + dx + s * 0.025, cy - s * 0.035, s * 0.028, s * 0.032, '#ffffff', 'd'])
      if (o.angry) ops.push(['l', [cx + k * s * 0.32, cy - s * 0.16, cx + k * s * 0.1, cy - s * 0.09], EYE, s * 0.045])
      else ops.push(['e', cx + k * s * 0.31 + dx, cy + s * 0.11, s * 0.06, s * 0.035, '#ff9eb0', 'd'])
    }
    ops.push(['l', [cx - s * 0.06 + dx, cy + s * 0.12, cx + dx, cy + s * 0.16, cx + s * 0.06 + dx, cy + s * 0.12], EYE, Math.max(1, s * 0.03)])
  }
  const KINDS = {
    hero: [48, 52, (W, H, p, o) => {
      const s = W, main = o.color || '#f0a55a', belly = o.belly || mix(main, '#fff8ec', 0.68), ops = []
      const ex = o.ears || 'round'
      for (const k of [-1, 1]) {
        if (ex === 'round') ops.push(['e', W / 2 + k * s * 0.3, H * 0.17, s * 0.12, s * 0.12, main])
        if (ex === 'pointy') ops.push(['p', [W / 2 + k * s * 0.12, H * 0.22, W / 2 + k * s * 0.38, H * 0.04, W / 2 + k * s * 0.38, H * 0.3], main])
        if (ex === 'long') ops.push(['e', W / 2 + k * s * 0.14, H * 0.1, s * 0.08, s * 0.2, main])
      }
      ops.push(['e', W * 0.34, H * 0.93, s * 0.13, s * 0.07, shade(main, -0.1)], ['e', W * 0.66, H * 0.93, s * 0.13, s * 0.07, shade(main, -0.1)])
      ops.push(['e', W / 2, H * 0.7, s * 0.3, s * 0.25, main], ['e', W / 2, H * 0.74, s * 0.18, s * 0.15, belly, 'i'])
      ops.push(['e', W / 2, H * 0.4, s * 0.36, s * 0.3, main])
      if (ex === 'round') for (const k of [-1, 1]) ops.push(['e', W / 2 + k * s * 0.3, H * 0.17, s * 0.06, s * 0.06, '#ffb3c1', 'i'])
      ops.push(['e', W / 2 + s * 0.05, H * 0.47, s * 0.16, s * 0.1, belly, 'i'])
      if (o.helmet) ops.push(['p', [W / 2 - s * 0.38, H * 0.33, W / 2 - s * 0.3, H * 0.14, W / 2, H * 0.06, W / 2 + s * 0.3, H * 0.14, W / 2 + s * 0.38, H * 0.33], typeof o.helmet === 'string' ? o.helmet : '#bcc6d8'])
      face(ops, W / 2, H * 0.4, s, o)
      if (o.weapon === 'sword') ops.push(['p', [W * 0.86, H * 0.2, W * 0.92, H * 0.2, W * 0.92, H * 0.62, W * 0.86, H * 0.62], '#e8eef8'], ['r', W * 0.78, H * 0.6, W * 0.22, H * 0.05, 2, p.gold])
      return ops
    }],
    enemy: [46, 40, (W, H, p, o) => {
      const c = o.color || p.danger, ops = []
      if (o.horns !== false) for (const k of [-1, 1]) ops.push(['p', [W / 2 + k * W * 0.18, H * 0.3, W / 2 + k * W * 0.34, H * 0.02, W / 2 + k * W * 0.36, H * 0.34], '#f3ead8'])
      ops.push(['r', W * 0.06, H * 0.2, W * 0.88, H * 0.78, W * 0.4, c], ['e', W / 2, H * 0.78, W * 0.3, H * 0.14, mix(c, '#ffffff', 0.45), 'i'])
      ops.push(['e', W * 0.3, H * 0.36, W * 0.08, H * 0.05, '#ffffff', 'd'])
      face(ops, W / 2, H * 0.55, W, { angry: o.angry !== false })
      return ops
    }],
    coin: [24, 24, (W, H, p) => [['e', W / 2, H / 2, W * 0.45, H * 0.45, p.gold], ['e', W / 2, H / 2, W * 0.3, H * 0.3, shade(p.gold, 0.25), 'i'], ['r', W * 0.45, H * 0.3, W * 0.1, H * 0.4, 2, shade(p.gold, -0.2), 'd'], ['e', W * 0.34, H * 0.3, W * 0.08, H * 0.05, '#ffffff', 'd']]],
    gem: [26, 28, (W, H, p, o) => { const c = o.color || mix(p.scenery, p.accent, 0.3); return [['p', [W * 0.5, H * 0.04, W * 0.94, H * 0.36, W * 0.5, H * 0.96, W * 0.06, H * 0.36], c], ['p', [W * 0.5, H * 0.08, W * 0.8, H * 0.36, W * 0.2, H * 0.36], shade(c, 0.35), 'i'], ['p', [W * 0.3, H * 0.2, W * 0.42, H * 0.2, W * 0.34, H * 0.32], '#ffffff', 'd']] }],
    heart: [26, 24, (W, H, p, o) => { const c = o.color || p.danger; return [['e', W * 0.3, H * 0.34, W * 0.24, H * 0.26, c], ['e', W * 0.7, H * 0.34, W * 0.24, H * 0.26, c], ['p', [W * 0.07, H * 0.42, W * 0.93, H * 0.42, W * 0.5, H * 0.95], c], ['e', W * 0.28, H * 0.28, W * 0.07, H * 0.05, '#ffffff', 'd']] }],
    star: [28, 28, (W, H, p, o) => { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.47; pts.push(W / 2 + Math.cos(a) * W * r, H * 0.53 + Math.sin(a) * H * r) } return [['p', pts, o.color || p.gold], ['e', W * 0.42, H * 0.4, W * 0.05, H * 0.04, '#ffffff', 'd']] }],
    crate: [40, 40, (W, H, p) => { const w = mix(p.wood, '#f1d3a0', 0.35), f = shade(p.wood, -0.1); return [['r', W * 0.04, H * 0.04, W * 0.92, H * 0.92, W * 0.1, w], ['r', W * 0.04, H * 0.04, W * 0.92, H * 0.14, 3, f, 'i'], ['r', W * 0.04, H * 0.82, W * 0.92, H * 0.14, 3, f, 'i'], ['l', [W * 0.16, H * 0.8, W * 0.84, H * 0.2], f, W * 0.1]] }, 1],
    spike: [32, 20, (W, H, p) => { const ops = [], n = 3; for (let i = 0; i < n; i++) ops.push(['p', [W * (i / n) + 1, H, W * ((i + 0.5) / n), H * 0.04, W * ((i + 1) / n) - 1, H], i % 2 ? '#cfd6e2' : '#e2e8f0']); return ops }, 1],
    block: [32, 32, (W, H, p, o, lk) => blockOps(W, H, p, o, lk), 1],
    platform: [160, 32, (W, H, p, o, lk) => blockOps(W, H, p, o, lk), 1],
    tree: [90, 120, (W, H, p, o) => { const l = o.color || p.leaf; return [['r', W * 0.44, H * 0.5, W * 0.12, H * 0.5, 3, p.wood], ['e', W * 0.5, H * 0.32, W * 0.36, H * 0.24, l], ['e', W * 0.28, H * 0.48, W * 0.24, H * 0.17, shade(l, -0.12)], ['e', W * 0.72, H * 0.46, W * 0.24, H * 0.17, shade(l, 0.06)], ['e', W * 0.5, H * 0.14, W * 0.22, H * 0.13, shade(l, 0.14)]] }],
    pine: [80, 120, (W, H, p, o) => { const l = shade(o.color || p.leaf, -0.15); return [['r', W * 0.44, H * 0.78, W * 0.12, H * 0.22, 3, p.wood], ['p', [W * 0.06, H * 0.82, W * 0.5, H * 0.4, W * 0.94, H * 0.82], l], ['p', [W * 0.14, H * 0.6, W * 0.5, H * 0.2, W * 0.86, H * 0.6], shade(l, 0.1)], ['p', [W * 0.24, H * 0.38, W * 0.5, H * 0.02, W * 0.76, H * 0.38], shade(l, 0.2)]] }],
    birch: [70, 120, (W, H, p, o) => { const l = o.color || mix(p.leaf, '#d8e86a', 0.35), ops = [['r', W * 0.46, H * 0.3, W * 0.08, H * 0.7, 2, '#ece9dc']]; for (let i = 0; i < 6; i++) ops.push(['r', W * (i % 2 ? 0.46 : 0.5), H * (0.4 + i * 0.09), W * 0.04, H * 0.015, 1, '#3a3530', 'd']); ops.push(['e', W * 0.5, H * 0.24, W * 0.3, H * 0.2, l], ['e', W * 0.32, H * 0.38, W * 0.2, H * 0.14, shade(l, -0.1)], ['e', W * 0.68, H * 0.36, W * 0.2, H * 0.14, shade(l, 0.05)], ['e', W * 0.5, H * 0.1, W * 0.17, H * 0.1, shade(l, 0.12)]); return ops }],
    bush: [64, 40, (W, H, p, o) => { const l = shade(o.color || p.leaf, 0.06); return [['e', W * 0.3, H * 0.62, W * 0.26, H * 0.36, l], ['e', W * 0.68, H * 0.62, W * 0.28, H * 0.36, shade(l, -0.08)], ['e', W * 0.5, H * 0.42, W * 0.28, H * 0.38, shade(l, 0.1)], ['r', 0, H * 0.84, W, H * 0.16, 2, shade(l, -0.15), 'i']] }],
    rock: [52, 36, (W, H, p, o) => { const c = o.color || p.rock; return [['p', [W * 0.04, H * 0.96, W * 0.14, H * 0.4, W * 0.4, H * 0.08, W * 0.72, H * 0.16, W * 0.96, H * 0.6, W * 0.96, H * 0.96], c], ['p', [W * 0.4, H * 0.12, W * 0.7, H * 0.2, W * 0.6, H * 0.5, W * 0.3, H * 0.45], shade(c, 0.18), 'i']] }],
    cloud: [140, 60, (W, H, p, o, lk) => { const c = lk.night ? mix(p.sky, '#ffffff', 0.3) : '#ffffff'; return [['e', W * 0.3, H * 0.62, W * 0.22, H * 0.32, c, 'f'], ['e', W * 0.55, H * 0.45, W * 0.26, H * 0.4, c, 'f'], ['e', W * 0.78, H * 0.62, W * 0.2, H * 0.3, c, 'f'], ['r', W * 0.1, H * 0.62, W * 0.8, H * 0.34, H * 0.17, c, 'f'], ['r', W * 0.14, H * 0.8, W * 0.72, H * 0.14, H * 0.07, mix(c, lk.palette.sky, 0.25), 'i']] }],
    flag: [40, 80, (W, H, p) => [['r', W * 0.1, H * 0.06, W * 0.1, H * 0.94, 2, '#e9ecf2'], ['p', [W * 0.2, H * 0.08, W * 0.96, H * 0.22, W * 0.2, H * 0.38], p.danger], ['e', W * 0.15, H * 0.06, W * 0.1, W * 0.1, p.gold]]],
    bullet: [12, 24, (W, H, p, o) => [['r', W * 0.1, 0, W * 0.8, H, W * 0.4, o.color || p.accent, 'g'], ['r', W * 0.3, H * 0.1, W * 0.4, H * 0.5, W * 0.2, '#ffffff', 'd']]],
    ship: [56, 56, (W, H, p, o) => { const c = o.color || p.accent; return [['p', [W * 0.5, H * 0.02, W * 0.66, H * 0.5, W * 0.96, H * 0.78, W * 0.62, H * 0.82, W * 0.5, H * 0.96, W * 0.38, H * 0.82, W * 0.04, H * 0.78, W * 0.34, H * 0.5], c], ['e', W * 0.5, H * 0.42, W * 0.1, H * 0.15, shade(p.sky, 0.3), 'i'], ['e', W * 0.47, H * 0.36, W * 0.03, H * 0.05, '#ffffff', 'd'], ['p', [W * 0.42, H * 0.86, W * 0.58, H * 0.86, W * 0.5, H * 1], p.gold, 'd']] }],
    asteroid: [60, 56, (W, H, p) => { const c = p.rock; return [['p', [W * 0.12, H * 0.3, W * 0.4, H * 0.04, W * 0.78, H * 0.1, W * 0.96, H * 0.46, W * 0.8, H * 0.9, W * 0.36, H * 0.96, W * 0.04, H * 0.66], c], ['e', W * 0.38, H * 0.4, W * 0.1, H * 0.08, shade(c, -0.2), 'i'], ['e', W * 0.66, H * 0.64, W * 0.08, H * 0.07, shade(c, -0.2), 'i']] }],
  }
  // Деревья: сколько первых операций стоят на месте (ствол), остальные качаются шапками.
  const STILL = { tree: 1, pine: 1, birch: 7, bush: 0 }
  // Виды со спрайтами с 3D (look2d-flora.js): palm и dead без листа рисуются деревом.
  const FLORA = { tree: 1, pine: 1, birch: 1, bush: 1, rock: 1, palm: 1, dead: 1 }
  // Сдвиг шапки в кадре f из 8: круг в 1 пиксель со своей задержкой ph, поэтому по кроне бежит
  // волна; на порыве шире и с уклоном по ветру.
  const waveOff = (ph, wv, k) => { const a = (wv.f / 8) * Math.PI * 2 - ph, r = (wv.gust ? 1.7 : 0.8) * k; return [Math.round(Math.cos(a) * r + (wv.gust ? 0.8 * k : 0)), Math.round(Math.sin(a) * r * 0.6)] }

  // Плитка земли по сеттингу: верх (трава, снег, неон) и тело.
  function blockOps(W, H, p, o, lk) {
    const set = lk.setting, top = o.color || p.ground, body = shade(mix(p.path, p.rock, 0.4), -0.08), r = Math.min(10, H * 0.3), ops = []
    ops.push(['r', 0, 0, W, H, r, body])
    if (set === 'cyberpunk' || set === 'space' || set === 'retro') { ops.push(['r', 0, 0, W, H * 0.22, r, mix(top, p.accent, 0.5), 'i']); return ops }
    const n = Math.max(2, Math.round(W / 12)), pts = [0, H * 0.32]
    for (let i = 0; i <= n; i++) pts.push((W * i) / n, H * (i % 2 ? 0.42 : 0.3))
    pts.push(W, 0, 0, 0)
    ops.push(['p', pts, top, 'i'])
    for (let i = 0; i < W / 16; i++) ops.push(['e', ((i + 0.5) * W) / Math.ceil(W / 16), H * 0.7, 2, 1.5, shade(body, -0.18), 'd'])
    return ops
  }

  // ---------- холст спрайта ----------
  function draw(kind, o, lk) {
    o = o || {}
    lk = lk || lookOf({})
    const def = KINDS[kind]
    if (!def) throw new Error('no kind ' + kind + ', available: ' + Object.keys(KINDS).join(' '))
    const st = lk.style2d || STYLE2D[lk.style] || lk.style
    // Ретро без своего размера: герой в рост героя стиля (8 бит 16x32), остальное в той же мере (lk.retroK).
    const k = o.size ? o.size / def[0] : lk.retroK || 1
    const W = Math.max(1, o.w || def[0] * k), H = Math.max(1, o.h || def[1] * k)
    if (st === 'pixel') return drawPixel(kind, def, o, lk, W, H)
    const m = Math.min(W, H)
    const t = st === 'toon' ? Math.max(1.6, m * 0.055) : st === 'anime' ? Math.max(1.2, m * 0.032) : st === 'neon' ? 1 : 0
    // Плитки, платформы и ящики: обводка внутри размера, текстура ровно W x H (тело Phaser совпадает).
    const inset = !!def[3], tin = inset ? Math.max(0, Math.min(st === 'neon' ? 5 : t, (m - 1) / 2)) : 0
    const pad = inset ? 0 : st === 'neon' ? 10 : Math.ceil(t * 1.5) + 1
    const c = canvas(Math.ceil(W) + pad * 2, Math.ceil(H) + pad * 2), x = c.getContext('2d')
    x.translate(pad + tin, pad + tin)
    let ops = def[2](W - tin * 2, H - tin * 2, lk.palette, o, lk)
    if (o._wave && STILL[kind] !== undefined) {
      ops = ops.map((op, i) => {
        if (i < STILL[kind]) return op
        const b = bounds(op), [dx, dy] = waveOff(((b[0] + b[2] / 2) / W) * 4 + ((b[1] + b[3] / 2) / H) * 2, o._wave, Math.max(1, m / 60))
        return moveOp(op, dx, dy)
      })
    }
    paint(x, ops, st, lk.palette.ink, t)
    return c
  }

  // ---------- пиксель-арт: основа ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  const bay = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16
  const rgbOf = (hex) => { const n = parseInt(String(hex).slice(1, 7), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const mixC = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const hash = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
  const rampFn = G.looks.ramp || ((h, n) => Array.from({ length: n }, (_, i) => shade(h, (i - (n >> 1)) * 0.25)))
  const ramps = {}
  // Ступени цвета от тёмного к светлому (тень в холод, свет в тепло), по умолчанию пять.
  const rampRGB = (hex, n) => ramps[hex + (n || 5)] || (ramps[hex + (n || 5)] = rampFn(hex, n || 5).map(rgbOf))
  const LIGHT = [-0.489, -0.685, 0.538] // свет сверху слева и чуть на зрителя
  // Пока рисуются слои фона, ступени цвета берутся из палитры сеттинга (ровная заливка без шахматки).
  let snapPal = null
  const nearPal = (c) => { let b = c, bd = Infinity; for (const q of snapPal) { const d = 2 * (c[0] - q[0]) ** 2 + 4 * (c[1] - q[1]) ** 2 + 3 * (c[2] - q[2]) ** 2; if (d < bd) { bd = d; b = q } } return b }
  const lr = (hex) => (snapPal ? rampRGB(hex).map(nearPal) : rampRGB(hex))
  const palOf = (lk) => {
    // 8 бит: фон из мастер-палитры стиля (look-retro.js), иначе палитра сеттинга до 32 цветов.
    const own = lk.retro && G.retro ? G.retro.palette(lk) : null
    return own && own.length ? own : G.looks.pixelPalette ? G.looks.pixelPalette(lk) : []
  }

  // Холст по пикселям: set и get по координатам, wset с повтором по x (фон без шва).
  function raster(w, h, from) {
    const c = from || canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height
    const img = x.getImageData(0, 0, W, H), d = img.data
    if (!from) d.fill(0)
    const R = {
      c, x, w: W, h: H, d,
      set(px, py, col, a) { px = Math.floor(px); py = Math.floor(py); if (px < 0 || py < 0 || px >= W || py >= H) return; const i = (py * W + px) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a === undefined ? 255 : a },
      wset(px, py, col, a) { px = Math.floor(px); R.set(((px % W) + W) % W, py, col, a) },
      a(px, py) { return px < 0 || py < 0 || px >= W || py >= H ? 0 : d[(py * W + px) * 4 + 3] },
      get(px, py) { const i = (py * W + px) * 4; return [d[i], d[i + 1], d[i + 2]] },
      done() { x.putImageData(img, 0, 0); return c },
    }
    return R
  }
  // Увеличение без сглаживания до w x h (по умолчанию ровно в u раз).
  function upscale(src, u, w, h, smooth) {
    const out = canvas(w || src.width * u, h || src.height * u), y = out.getContext('2d')
    y.imageSmoothingEnabled = !!smooth
    y.drawImage(src, 0, 0, src.width * u, src.height * u)
    return out
  }
  function line(R, x0, y0, x1, y1, c, wrap) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= n; i++) { const X = Math.round(x0 + ((x1 - x0) * i) / n), Y = Math.round(y0 + ((y1 - y0) * i) / n); if (wrap) R.wset(X, Y, c); else R.set(X, Y, c) }
  }
  // Расстояние до края маски (снаружи 0); open: стороны l r t b, за которыми маска продолжается.
  function chamfer(m, w, h, open) {
    const D = new Float32Array(w * h), BIG = 1e4, o = open || ''
    for (let i = 0; i < w * h; i++) D[i] = m[i] ? BIG : 0
    const out = (x, y) => ((x < 0 && o.includes('l')) || (x >= w && o.includes('r')) || (y < 0 && o.includes('t')) || (y >= h && o.includes('b')) ? BIG : 0)
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? out(x, y) : D[y * w + x])
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4) }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4) }
    return D
  }
  // Плавный шум 0..1 по сетке s (wrap: без шва по краям, w и h кратны s).
  function vnoise(w, h, s, seed, wrap) {
    const out = new Float32Array(w * h), gw = Math.ceil(w / s), gh = Math.ceil(h / s)
    const at = (i, j) => hash(wrap ? ((i % gw) + gw) % gw : i, wrap ? ((j % gh) + gh) % gh : j, seed)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = x / s, gy = y / s, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1)
      out[y * w + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy
    }
    return out
  }

  // Выборочный контур: прозрачный пиксель рядом с рисунком (4 соседа, без углов) берёт тёмный
  // тон соседа; сверху и слева, со стороны света, тон светлее.
  const inkOf = (c, lit) => (lit ? [c[0] * 0.55, c[1] * 0.52, c[2] * 0.6 + 12] : [c[0] * 0.36, c[1] * 0.34, c[2] * 0.44 + 12])
  function outline(R) {
    const { w, h, d } = R, s = new Uint8ClampedArray(d)
    const A = (x, y) => x >= 0 && y >= 0 && x < w && y < h && s[(y * w + x) * 4 + 3] > 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (A(x, y)) continue
      let n = -1, lit = true
      if (A(x + 1, y)) n = y * w + x + 1
      else if (A(x, y + 1)) n = (y + 1) * w + x
      else if (A(x - 1, y)) { n = y * w + x - 1; lit = false } else if (A(x, y - 1)) { n = (y - 1) * w + x; lit = false }
      if (n >= 0) R.set(x, y, inkOf([s[n * 4], s[n * 4 + 1], s[n * 4 + 2]], lit))
    }
  }
  const level = (l, x, y) => { const v = l + (bay(x, y) - 0.5) * 0.12; return v < 0.06 ? 0 : v < 0.32 ? 1 : v < 0.7 ? 2 : v < 0.88 ? 3 : 4 }

  // Фигуры в пиксели: у каждой своя маска, объём (эллипс куполом, остальное скосом от края),
  // пять ступеней цвета, тень от детали спереди, тёмный стык частей, детали ровным цветом, контур.
  function pixelOps(ops, aw, ah, pad) {
    const W = aw + pad * 2, H = ah + pad * 2, N = W * H
    const mc = canvas(W, H), mx = mc.getContext('2d', { willReadFrequently: true })
    const masks = ops.map((op) => {
      mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, W, H); mx.translate(pad, pad)
      mx.fillStyle = mx.strokeStyle = '#ffffff'
      if (op[0] === 'l') { mx.lineWidth = Math.max(1, op[3] || 1); mx.lineCap = mx.lineJoin = 'round'; path(mx, op); mx.stroke() } else { path(mx, op); mx.fill() }
      const a = mx.getImageData(0, 0, W, H).data, th = op[0] === 'l' || flagsOf(op).includes('d') ? 80 : 128, m = new Uint8Array(N)
      for (let i = 0; i < N; i++) m[i] = a[i * 4 + 3] >= th ? 1 : 0
      return m
    })
    const base = ops.map((op) => op[0] !== 'l' && !flagsOf(op).includes('d'))
    const own = new Int16Array(N).fill(-1)
    ops.forEach((op, k) => { if (base[k]) for (let i = 0; i < N; i++) if (masks[k][i]) own[i] = k })
    const front = (x, y, k) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const j = own[y * W + x]; return j > k && !flagsOf(ops[j]).includes('i') && colorOf(ops[j]) !== colorOf(ops[k]) }
    const R = raster(W, H), dist = {}
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, k = own[i]
      if (k < 0) continue
      const op = ops[k]
      let l = 0.54
      if (!flagsOf(op).includes('f')) {
        let n
        if (op[0] === 'e') { const nx = (x + 0.5 - pad - op[1]) / Math.max(0.5, op[3]), ny = (y + 0.5 - pad - op[2]) / Math.max(0.5, op[4]); n = [nx, ny, Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))] } else {
          const D = dist[k] || (dist[k] = chamfer(masks[k], W, H)), at = (X, Y) => (X < 0 || Y < 0 || X >= W || Y >= H ? 0 : D[Y * W + X])
          const b = Math.max(0, 1 - (D[i] - 1) / 2.5)
          n = [-(at(x + 1, y) - at(x - 1, y)) * b * 0.8, -(at(x, y + 1) - at(x, y - 1)) * b * 0.8, 1]
        }
        l = (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / (Math.hypot(n[0], n[1], n[2]) || 1)
      }
      let lv = level(l, x, y)
      if (front(x - 1, y - 1, k) || front(x, y - 1, k)) lv = Math.max(0, lv - 1)
      if (front(x + 1, y, k) || front(x - 1, y, k) || front(x, y + 1, k) || front(x, y - 1, k)) lv = 0
      R.set(x, y, rampRGB(colorOf(op))[lv])
    }
    ops.forEach((op, k) => { if (!base[k]) { const c = rgbOf(colorOf(op)); for (let i = 0; i < N; i++) if (masks[k][i]) R.set(i % W, Math.floor(i / W), c) } })
    outline(R)
    return R.done()
  }

  // Художественный пиксель lk.pixel (2) CSS-пикселя: сколько единиц игры в нём при нынешнем
  // масштабе холста (Scale.FIT ужимает игру на телефоне). Целое, от 1.
  function artUnit(scene, lk) {
    const sm = scene.scale, ds = sm && sm.displaySize
    const css = ds && ds.width > 0 && sm.width > 0 ? ds.width / sm.width : 1
    // Ретро: художественный пиксель от экрана стиля (высота игры / высота экрана стиля), не от CSS.
    if (lk.retro && G.retro && sm && sm.height > 0) return Math.max(1, Math.ceil(sm.height / G.retro.spec(lk.retro, lk).screen.h - 0.01))
    return Math.max(1, Math.round((lk.pixel || 2) / css))
  }
  const unitOf = (o, lk) => Math.max(1, Math.round(o.unit || lk.unit || lk.pixel || 2))

  function drawPixel(kind, def, o, lk, W, H) {
    const u = unitOf(o, lk), inset = !!def[3]
    const aw = Math.max(2, inset ? Math.ceil(W / u) : Math.round(W / u)), ah = Math.max(2, inset ? Math.ceil(H / u) : Math.round(H / u))
    let art
    if (STILL[kind] !== undefined) { const q = Object.assign({}, o); delete q._wave; delete q.unit; art = treeFrame(kind, aw, ah, lk, q, o._wave) } else if (kind === 'platform' || kind === 'block') art = tilePix(aw, ah, lk, o)
    else if (kind === 'cloud') { const R = raster(aw, ah); cloudInto(R, 0, 0, aw, ah, lk, false); art = R.done() } else if (kind === 'coin') art = coinPix(aw, ah, lk, o)
    else {
      const iw = inset ? aw - 2 : aw, ih = inset ? ah - 2 : ah
      art = pixelOps(def[2](iw, ih, lk.palette, o, lk), iw, ih, 1)
    }
    return inset ? upscale(art, u, Math.ceil(W), Math.ceil(H)) : upscale(art, u)
  }

  // Плитка земли: трава с травинками вниз и цветком, земля с камнями (у замка кладка), тёмный низ;
  // город, космос и ретро: металл со швами, заклёпками и светящейся кромкой.
  function tilePix(aw, ah, lk, o) {
    const p = lk.palette, set = lk.setting, R = raster(aw, ah), sd = aw * 31 + ah
    const dark = (y) => (y > ah * 0.55 ? (y / ah - 0.55) * 2.2 : 0)
    if (set === 'cyberpunk' || set === 'space' || set === 'retro') {
      const b = rampRGB(mix(p.path, p.rock, 0.4)), g = rampRGB(o.color || p.accent), seam = Math.max(8, Math.round(aw / Math.max(1, Math.round(aw / 12))))
      for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
        const sx = x % seam
        let c = y === 0 ? g[4] : y === 1 ? g[2] : y === 2 ? b[0] : sx === 0 ? b[1] : sx === 1 ? b[3] : b[2]
        if (y > 2 && (sx === 3 || sx === seam - 3) && (y === 5 || y === ah - 4)) c = b[4]
        if (y > 2 && bay(x, y) < dark(y)) c = b[1]
        if (x === 0 || x === aw - 1 || y === ah - 1) c = inkOf(b[1], false)
        R.set(x, y, c)
      }
      return R.done()
    }
    const sand = set === 'underwater', top = rampRGB(o.color || (sand ? p.path : p.ground))
    const soil = rampRGB(sand ? mix(p.path, p.rock, 0.3) : mix(p.wood, p.path, 0.35)), stone = rampRGB(p.rock)
    const brick = set === 'medieval', gh = Math.max(3, Math.min(6, Math.round(ah * 0.24)))
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      let c
      if (brick) {
        const yy = y - gh, row = Math.floor(yy / 5), bx = x + (row % 2 ? 5 : 0), r5 = ((yy % 5) + 5) % 5, x9 = bx % 10, t = hash(Math.floor(bx / 10), row, sd) < 0.5 ? 2 : 1
        c = r5 === 4 || x9 === 9 ? stone[0] : r5 === 0 || x9 === 0 ? stone[t + 1] : stone[t]
        if (bay(x, y) < dark(y)) c = r5 === 4 || x9 === 9 ? soil[0] : stone[Math.max(0, t - 1)]
      } else {
        const n = hash(x >> 1, y >> 1, sd)
        c = soil[n < 0.18 ? 1 : n > 0.86 ? 3 : 2]
        if (bay(x, y) < dark(y)) c = dark(y) > 0.7 && bay(x, y) < dark(y) - 0.5 ? soil[0] : soil[1]
      }
      R.set(x, y, c)
    }
    if (!brick) for (let i = 0; i < aw / 9; i++) {
      const cx = 3 + hash(i, 1, sd) * (aw - 6), cy = gh + 3 + hash(i, 2, sd) * Math.max(1, ah - gh - 6), rx = 1.4 + hash(i, 3, sd) * 2.4, ry = 1.1 + hash(i, 4, sd) * 1.4
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, r2 = nx * nx + ny * ny
        if (r2 > 1.5) continue
        if (r2 > 1) { if (ny > 0) R.set(x, y, soil[0]); continue }
        const l = -nx * 0.5 - ny * 0.75 + 0.25
        R.set(x, y, stone[l > 0.55 ? 4 : l > 0.2 ? 3 : l > -0.25 ? 2 : 1])
      }
    }
    for (let x = 0; x < aw; x++) {
      const hang = gh + (hash(x, 9, sd) < 0.35 ? 1 : 0) + (hash(x, 10, sd) < 0.14 ? 2 : 0)
      for (let y = 0; y < hang && y < ah; y++) R.set(x, y, y === 0 ? top[4] : y === 1 ? top[3] : y >= hang - 1 ? top[1] : hash(x >> 1, y, sd + 3) < 0.25 ? top[3] : top[2])
      R.set(x, hang, soil[0])
      if (!sand && x > 1 && x < aw - 2 && hash(x, 11, sd) < 0.05) R.set(x, 1, rgbOf(hash(x, 12, sd) < 0.5 ? p.accent : p.danger))
    }
    for (let y = 0; y < ah; y++) { R.set(0, y, inkOf(R.get(0, y), true)); R.set(aw - 1, y, inkOf(R.get(aw - 1, y), false)) }
    for (let x = 1; x < aw - 1; x++) R.set(x, ah - 1, inkOf(R.get(x, ah - 2), false))
    return R.done()
  }

  // Монета: светлый обод сверху слева, утопленное поле, чеканка полоской, блик, контур.
  function coinPix(aw, ah, lk, o) {
    const R = raster(aw + 2, ah + 2), g = rampRGB(o.color || lk.palette.gold), cx = aw / 2 + 1, cy = ah / 2 + 1, r = Math.min(aw, ah) / 2
    disc(R, cx, cy, r, (x, y, dx, dy) => {
      const d = Math.hypot(dx, dy) * r, lit = dx + dy < 0
      R.set(x, y, d > r - 1.3 ? (lit ? g[3] : g[1]) : d > r - 2.3 ? (lit ? g[1] : g[3]) : dx + dy < -0.5 ? g[3] : g[2])
    })
    const bx = Math.floor(cx) - 1
    for (let y = Math.round(cy - r * 0.42); y < cy + r * 0.42; y++) { R.set(bx, y, g[4]); R.set(bx + 1, y, g[1]) }
    R.set(cx - r * 0.55, cy - r * 0.35, [255, 255, 255]); R.set(cx - r * 0.35, cy - r * 0.55, [255, 255, 255])
    outline(R)
    return R.done()
  }
  // Облако: шапки с плоским низом, свет сверху слева, тень снизу с дизерингом, без контура.
  function cloudInto(R, ox, oy, cw, ch, lk, wrap, seed) {
    const p = lk.palette, base = lk.night ? mix(p.sky, '#ffffff', 0.3) : '#ffffff', rnd = rngOf(seed || 11)
    const C = [mix(base, p.sky, 0.5), mix(base, p.sky, 0.3), mix(base, p.horizon, 0.16), base].map(rgbOf)
    const bumps = [[0.24, 0.66, 0.5], [0.46, 0.5, 0.62], [0.68, 0.6, 0.52], [0.86, 0.74, 0.32], [0.1, 0.8, 0.26]].map(([x, y, r]) => [ox + (x + (rnd() - 0.5) * 0.06) * cw, oy + y * ch, r * ch * (0.9 + rnd() * 0.2)])
    const bottom = oy + ch - 1
    for (let y = Math.floor(oy); y <= bottom; y++) for (let x = Math.floor(ox); x < ox + cw; x++) {
      let best = -1, nx = 0, ny = 0
      for (const [cx, cy, r] of bumps) { const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, k = 1 - Math.hypot(dx, dy); if (k > best) { best = k; nx = dx; ny = dy } }
      if (best < 0) continue
      const t = -nx * 0.45 - ny * 0.7 - ((y - oy) / ch) * 0.9 + 0.5 + (bay(x, y) - 0.5) * 0.2
      const c = y >= bottom ? C[0] : C[t > 0.5 ? 3 : t > 0.12 ? 2 : t > -0.25 ? 1 : 0]
      if (wrap) R.wset(x, y, c); else R.set(x, y, c)
    }
  }

  // ---------- деревья из шапок листвы ----------
  // Шапка: пятно с неровным краем, свет сверху слева, гроздья листьев шумом 2x2, нижний край
  // темнее (стык со следующей шапкой), тёплый блик сверху. dark: как глубоко шапка в кроне.
  function clumpArt(r, ramp, warm, dark, seed) {
    const S = Math.ceil(r * 2 + 3), R = raster(S, S), c = S / 2
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c, a = Math.atan2(dy, dx), d2 = dx * dx + dy * dy
      const rr = r + (hash(Math.floor((a + 4) * 2.4), 0, seed) - 0.5) * 1.8
      if (d2 > rr * rr) continue
      const nx = dx / r, ny = dy / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
      let l = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2] - dark + (hash(x >> 1, y >> 1, seed + 7) - 0.5) * 0.4
      if (dy > 0.3 * r && d2 > (rr - 1.5) * (rr - 1.5)) l -= 0.3
      const v = l + (bay(x, y) - 0.5) * 0.1
      R.set(x, y, v > 0.9 ? warm : ramp[v < 0.02 ? 0 : v < 0.28 ? 1 : v < 0.55 ? 2 : v < 0.76 ? 3 : 4])
    }
    return R.done()
  }
  // Ярус ели: треугольник с иглами вниз, светлая левая сторона, тёмный низ.
  function tierArt(hw, th, ramp, warm, seed) {
    const S = Math.ceil(hw * 2 + 3), H = Math.ceil(th + 2), R = raster(S, H), c = S / 2
    for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) {
      const t = (y + 0.5) / th, dx = x + 0.5 - c, w = hw * Math.pow(Math.min(1, t), 0.8)
      const ok = t <= 1 ? Math.abs(dx) <= w : y < th + 1 && Math.abs(dx) < hw - 1 && (x + seed) % 3 === 0
      if (!ok) continue
      let l = 0.62 - (dx / hw) * 0.55 - t * 0.25 + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.3
      if (t > 0.8) l -= 0.3
      const v = l + (bay(x, y) - 0.5) * 0.1
      R.set(x, y, v > 0.92 ? warm : ramp[v < 0.05 ? 0 : v < 0.3 ? 1 : v < 0.55 ? 2 : v < 0.75 ? 3 : 4])
    }
    return R.done()
  }
  // Ствол: сужается кверху, у дуба корни расходятся, кора штрихами, светлая левая сторона.
  function trunkInto(R, cx, yTop, yBot, w0, w1, wood, seed, roots, marks) {
    for (let y = Math.floor(yTop); y <= yBot; y++) {
      const t = (y - yTop) / Math.max(1, yBot - yTop), mid = cx + Math.sin(t * 2.4 + seed) * 0.8
      let hw = w0 + (w1 - w0) * t * t
      if (roots && t > 0.8) hw += Math.pow((t - 0.8) / 0.2, 1.5) * w1 * 1.4
      for (let x = Math.floor(mid - hw); x <= mid + hw; x++) {
        const k = (x + 0.5 - mid) / Math.max(0.5, hw)
        if (roots && t > 0.9 && Math.abs(k) > 0.45 && hash(x, 0, seed) < 0.45) continue
        let i = k < -0.45 ? 3 : k < 0.15 ? 2 : k < 0.6 ? 1 : 0
        if (!marks && hash(x, y >> 2, seed + 1) < 0.16) i = Math.max(0, i - 1)
        R.set(x, y, marks && hash(y >> 1, 0, seed) < 0.22 && k > -0.7 ? marks : wood[i])
      }
    }
  }
  const treeCache = new Map()
  function treeParts(kind, aw, ah, lk, o) {
    const key = [kind, aw, ah, lk.setting, lk.style, lk.night, JSON.stringify(o)].join('|')
    if (treeCache.has(key)) return treeCache.get(key)
    const p = lk.palette, rnd = rngOf(o.seed || 7 + kind.length * 13 + aw), sd = Math.floor(rnd() * 1e6)
    const W = aw + 2, H = ah + 2, cx = W / 2, cl = []
    const leafHex = o.color || (kind === 'birch' ? mix(p.leaf, '#d8e86a', 0.35) : kind === 'pine' ? shade(p.leaf, -0.18) : p.leaf)
    const leaf = rampRGB(leafHex), warm = rgbOf(mix(leafHex, mix(p.sun, '#ffd36a', 0.6), 0.55))
    const wood = rampRGB(kind === 'birch' ? '#e9e5d6' : p.wood)
    const trunk = kind === 'bush' ? null : raster(W, H)
    if (kind === 'pine') {
      const top = 1, bot = ah * 0.88, n = Math.max(4, Math.min(8, Math.round(ah / 9))), step = (bot - top) / n
      trunkInto(trunk, cx, bot - 6, H - 2, aw * 0.05, aw * 0.07, wood, sd, true)
      for (let i = n - 1; i >= 0; i--) {
        const t = (i + 1) / n, th = step * 1.6, hw = aw * (0.1 + 0.38 * t), c = tierArt(hw, th, leaf, warm, sd + i)
        cl.push({ c, x0: Math.round(cx - c.width / 2), y0: Math.round(top + step * i - (i ? step * 0.55 : 0)), ph: (i / n) * 3 })
      }
    } else {
      const bush = kind === 'bush', birch = kind === 'birch'
      const cy = ah * (bush ? 0.56 : birch ? 0.32 : 0.36), rx = aw * (bush ? 0.46 : birch ? 0.34 : 0.44), ry = ah * (bush ? 0.42 : birch ? 0.27 : 0.3)
      if (trunk) {
        trunkInto(trunk, cx, cy, H - 2, aw * (birch ? 0.035 : 0.06), aw * (birch ? 0.05 : 0.1), wood, sd, !birch, birch ? rgbOf('#2e2a28') : null)
        for (const s of [-1, 1]) line(trunk, cx, cy + ry * 0.55, cx + s * rx * 0.55, cy - ry * 0.1, wood[1])
      }
      const rows = bush ? [[0.22, 2], [0.62, 3]] : birch ? [[0.08, 1], [0.32, 2], [0.56, 2], [0.8, 2]] : [[0.1, 2], [0.36, 3], [0.62, 3], [0.86, 3]]
      const r0 = aw * (bush ? 0.21 : 0.17)
      rows.forEach(([fy, n], ri) => {
        for (let i = 0; i < n; i++) {
          const y = cy - ry + fy * ry * 2, span = Math.sqrt(Math.max(0.2, 1 - ((y - cy) / ry) ** 2)) * (rx - r0 * 0.7)
          const x = n === 1 ? cx : cx - span + (i / (n - 1)) * span * 2, c = clumpArt(r0 * (0.85 + rnd() * 0.3), leaf, warm, fy * 0.32, sd + ri * 10 + i)
          cl.push({ c, x0: Math.max(0, Math.min(W - c.width, Math.round(x + (rnd() - 0.5) * 2 - c.width / 2 + 1))), y0: Math.max(0, Math.round(y + (rnd() - 0.5) * 2 - c.height / 2 + 1)), ph: (x / W) * 4 + (y / H) * 2 })
        }
      })
    }
    const parts = { W, H, trunk: trunk && trunk.done(), cl, leaf: leafHex }
    treeCache.set(key, parts)
    return parts
  }
  function treeFrame(kind, aw, ah, lk, o, wv) {
    const T = treeParts(kind, aw, ah, lk, o), c = canvas(T.W, T.H), x = c.getContext('2d', { willReadFrequently: true })
    if (T.trunk) x.drawImage(T.trunk, 0, 0)
    for (const q of T.cl) { const [dx, dy] = wv ? waveOff(q.ph, wv, 1) : [0, 0]; x.drawImage(q.c, q.x0 + dx, q.y0 + dy) }
    const R = raster(0, 0, c)
    outline(R)
    return R.done()
  }

  // ---------- палитра и пиксельная сетка для любой картинки ----------
  // Палитра: два ближайших цвета, порог Байера выбирает (dead: возле цвета палитры ровная заливка).
  function quantize(R, pal, dither, dead) {
    const P = pal.map((c) => (typeof c === 'string' ? rgbOf(c) : c)), n = P.length, d = R.d, memo = new Map()
    if (!n) return R
    for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) {
      const i = (y * R.w + x) * 4
      if (!d[i + 3]) continue
      const r = d[i], g = d[i + 1], b = d[i + 2], key = (r << 16) | (g << 8) | b
      let e = memo.get(key)
      if (!e) {
        let i1 = 0, i2 = 0, d1 = Infinity, d2 = Infinity
        for (let j = 0; j < n; j++) { const q = P[j], dd = 2 * (r - q[0]) ** 2 + 4 * (g - q[1]) ** 2 + 3 * (b - q[2]) ** 2; if (dd < d1) { d2 = d1; i2 = i1; d1 = dd; i1 = j } else if (dd < d2) { d2 = dd; i2 = j } }
        const a = P[i1], c = P[i2], s0 = c[0] - a[0], s1 = c[1] - a[1], s2 = c[2] - a[2], ss = s0 * s0 + s1 * s1 + s2 * s2
        e = [a, c, ss ? Math.max(0, Math.min(1, ((r - a[0]) * s0 + (g - a[1]) * s1 + (b - a[2]) * s2) / ss)) : 0]
        memo.set(key, e)
      }
      const q = dither && ((e[2] - dead) / (0.5 - dead)) * 0.5 * dither > bay(x, y) ? e[1] : e[0]
      d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]
    }
    return R
  }
  // n цветов из самой картинки (k-средних по выборке).
  function kmeans(R, n) {
    const pts = [], step = 4 * Math.max(1, Math.floor(R.d.length / 4 / 6000)), lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    for (let i = 0; i < R.d.length; i += step) if (R.d[i + 3]) pts.push([R.d[i], R.d[i + 1], R.d[i + 2]])
    if (!pts.length) return []
    pts.sort((a, b) => lum(a) - lum(b))
    let C = Array.from({ length: n }, (_, j) => pts[Math.floor(((j + 0.5) / n) * pts.length)].slice())
    for (let it = 0; it < 8; it++) {
      const S = C.map(() => [0, 0, 0, 0])
      for (const q of pts) {
        let bj = 0, bd = Infinity
        for (let j = 0; j < C.length; j++) { const c = C[j], dd = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (dd < bd) { bd = dd; bj = j } }
        const s = S[bj]; s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; s[3]++
      }
      C = C.map((c, j) => (S[j][3] ? [S[j][0] / S[j][3], S[j][1] / S[j][3], S[j][2] / S[j][3]] : c))
    }
    return C.map((c) => c.map(Math.round))
  }
  // Картинку к пиксельной сетке: width художественных пикселей (или w единиц игры), ближайший
  // пиксель (smooth: среднее), палитра: массив hex, число (цвета из самой картинки), по умолчанию
  // палитра сеттинга, false без неё; dither 0..1; прозрачность только 0 или 1. Холст в пикселях.
  function pixelize(src, o, lk) {
    o = o || {}
    const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, u = o.unit || 2
    const aw = Math.max(1, Math.round(o.width || (o.w || sw) / u)), ah = Math.max(1, Math.round(o.height || (o.h ? o.h / u : (sh * aw) / sw)))
    const R = raster(aw, ah)
    R.x.imageSmoothingEnabled = !!o.smooth
    if (o.smooth) R.x.imageSmoothingQuality = 'high'
    R.x.drawImage(src, 0, 0, aw, ah)
    R.d.set(R.x.getImageData(0, 0, aw, ah).data)
    for (let i = 3; i < R.d.length; i += 4) R.d[i] = R.d[i] >= 128 ? 255 : 0
    const pal = o.palette === false ? null : Array.isArray(o.palette) ? o.palette : typeof o.palette === 'number' ? kmeans(R, Math.max(2, Math.min(64, o.palette))) : palOf(lk)
    if (pal && pal.length) quantize(R, pal, o.dither === true ? 1 : +o.dither || 0, 0.1)
    return R.done()
  }

  // ---------- пиксель-арт: фон ----------
  // Ореол: кольца светлее, дальше реже (порог Байера); над прозрачным полупрозрачный пиксель.
  function halo(R, cx, cy, r, col, k, wrap) {
    const c = rgbOf(col)
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r
      if (d >= 1 || y < 0 || y >= R.h) continue
      const X = wrap ? ((x % R.w) + R.w) % R.w : x
      if (X < 0 || X >= R.w) continue
      const a = (1 - d) * (1 - d) * k, t = a > 0.45 ? 0.45 : a > 0.22 ? 0.28 : a * 4 > bay(X, y) ? 0.16 : 0
      if (!t) continue
      if (R.a(X, y)) R.set(X, y, mixC(R.get(X, y), c, t))
      else R.set(X, y, c, Math.round(t * 255 * 1.4))
    }
  }
  function disc(R, cx, cy, r, fn) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r
      if (dx * dx + dy * dy <= 1) fn(x, y, dx, dy)
    }
  }
  function pxSky(W, H, lk, u) {
    const p = lk.palette, aw = Math.ceil(W / u), ah = Math.ceil(H / u), R = raster(aw, ah), rnd = rngOf(3)
    const ramp = [p.sky, mix(p.sky, p.horizon, 0.34), mix(p.sky, p.horizon, 0.67), p.horizon].map(rgbOf), gy = ah * 0.8
    // Полосы ступенями неба, дизеринг только на стыке полос.
    for (let y = 0; y < ah; y++) {
      const f = Math.min(2.999, (y / gy) * 3), i = Math.floor(f), t = Math.max(0, Math.min(1, (f - i - 0.3) / 0.4))
      for (let x = 0; x < aw; x++) R.set(x, y, t > bay(x, y) ? ramp[i + 1] : ramp[i])
    }
    if (lk.setting === 'underwater') for (let k = 0; k < 5; k++) {
      const x0 = rnd() * aw, w = 6 + rnd() * 10
      for (let y = 0; y < ah; y++) for (let x = Math.floor(x0 + y * 0.45); x < x0 + y * 0.45 + w; x++) if (bay(x, y) < (1 - y / ah) * 0.5) R.wset(x, y, mixC(R.get(((x % aw) + aw) % aw, y), [255, 255, 255], 0.2))
    }
    if (lk.stars || lk.night) for (let i = 0; i < aw * ah * 0.004; i++) {
      const x = Math.floor(rnd() * aw), y = Math.floor(rnd() * ah * 0.7), b = rnd()
      R.set(x, y, rgbOf(mix(p.horizon, '#ffffff', 0.4 + b * 0.6)))
      if (b > 0.94) { const d = rgbOf(mix(p.sky, '#ffffff', 0.45)); R.set(x + 1, y, d); R.set(x - 1, y, d); R.set(x, y + 1, d); R.set(x, y - 1, d) }
    }
    if (lk.planet) {
      const cx = aw * 0.2, cy = ah * 0.24, r = ah * 0.1, pr = rampRGB(p.scenery), rg = rampRGB(p.gold)
      const ring = (front) => { for (let a = 0; a < Math.PI * 2; a += 0.6 / (r * 1.8)) { const x = cx + Math.cos(a) * r * 1.75, y = cy + Math.sin(a) * r * 0.42 - Math.cos(a) * r * 0.3; if (Math.sin(a) > 0 === front) { R.set(x, y, rg[Math.sin(a) > 0 ? 3 : 1]); R.set(x, y + 1, rg[Math.sin(a) > 0 ? 2 : 0]) } } }
      ring(false)
      disc(R, cx, cy, r, (x, y, dx, dy) => { const l = dx * 0.55 - dy * 0.6 + 0.3 + (bay(x, y) - 0.5) * 0.25; R.set(x, y, pr[l > 0.75 ? 4 : l > 0.4 ? 3 : l > 0 ? 2 : l > -0.4 ? 1 : 0]) })
      ring(true)
    }
    if (lk.sunDisc) {
      const cx = aw * 0.74, cy = ah * 0.48, r = ah * 0.2
      halo(R, cx, cy, r * 2.2, p.sun, 0.7)
      for (let y = Math.floor(cy - r); y < cy + r; y++) {
        const t = (y - (cy - r)) / (2 * r)
        if (t > 0.55 && Math.floor(t * 18) % 2) continue
        const w = Math.sqrt(Math.max(0, r * r - (y + 0.5 - cy) ** 2)), band = Math.min(3, Math.floor(t * 4)), c = rgbOf(mix('#ffe45c', '#ff3f8e', band / 3))
        for (let x = Math.ceil(cx - w); x < cx + w; x++) R.set(x, y, c)
      }
    } else if (lk.setting !== 'underwater') {
      const night = lk.night, cx = aw * 0.76, cy = ah * (night ? 0.17 : 0.2), r = ah * (night ? 0.055 : 0.07), c = rgbOf(mix(p.sun, '#ffffff', 0.5)), dim = rgbOf(mix(p.sun, p.sky, 0.35))
      halo(R, cx, cy, r * (night ? 3.4 : 4), night ? p.sun : mix(p.sun, '#ffffff', 0.5), night ? 0.6 : 0.8)
      disc(R, cx, cy, r, (x, y, dx, dy) => {
        if (night && (dx - 0.45) ** 2 + (dy + 0.2) ** 2 < 0.7) return
        R.set(x, y, dx * 0.6 + dy * 0.8 > 0.55 ? dim : c)
      })
    }
    quantize(R, palOf(lk), 1, 0.25)
    return upscale(R.done(), u, Math.ceil(W), Math.ceil(H))
  }

  // Хребет: высота над основанием по x, по кругу (слой без шва). sharp: острые вершины.
  function ridge(w, rnd, n, lo, hi, sharp) {
    const hg = new Float32Array(w)
    if (sharp) {
      const pk = Array.from({ length: n }, (_, i) => [((i + rnd() * 0.7) / n) * w, lo + rnd() * (hi - lo), 0.55 + rnd() * 0.6])
      for (let x = 0; x < w; x++) { let m = 0; for (const [px, ph, sl] of pk) { let d = Math.abs(x - px); d = Math.min(d, w - d); m = Math.max(m, ph - d * sl) } hg[x] = Math.max(0, m) + (hash(x, 0, n) - 0.5) * 1.3 }
    } else {
      const f = [1 + Math.floor(rnd() * 2), 3 + Math.floor(rnd() * 2), 7], ph = [rnd() * 6, rnd() * 6, rnd() * 6]
      for (let x = 0; x < w; x++) { const t = (x / w) * Math.PI * 2; hg[x] = lo + (hi - lo) * (0.5 + 0.3 * Math.sin(f[0] * t + ph[0]) + 0.15 * Math.sin(f[1] * t + ph[1]) + 0.05 * Math.sin(f[2] * t + ph[2])) }
    }
    return hg
  }
  // Горы: склон к свету светлее, в тени темнее, снег на вершинах неровным краем, дымка к низу.
  function mountains(R, base, hg, col, snowLine, lk, rim) {
    const C = lr(col), sw = rgbOf(mix('#ffffff', lk.palette.sky, 0.45)), S = [[255, 255, 255], snapPal ? nearPal(sw) : sw], hz = lr(mix(col, lk.palette.horizon, 0.5))[2], w = R.w
    for (let x = 0; x < w; x++) {
      const top = Math.round(base - hg[x]), lit = hg[(x + 2) % w] >= hg[(x - 2 + w) % w] - 0.3
      for (let y = Math.max(0, top); y < R.h; y++) {
        const dep = y - top, high = base - y
        let c = dep < 1 && rim ? rgbOf(rim) : lit ? (dep < 1 ? C[3] : C[2]) : C[1]
        if (dep > 3 && hash(x >> 1, y >> 2, lit ? 3 : 4) < 0.07) c = lit ? C[2] : C[0]
        if (snowLine && high > snowLine && dep < (hg[x] - snowLine) * 0.9 + (hash(x, 5, 1) - 0.5) * 3) c = S[lit ? 0 : 1]
        if (y > base - 6 && bay(x, y) < (y - base + 6) / 12) c = hz
        R.set(x, y, c)
      }
    }
  }
  // Холмы: светлая кромка, тело, тень с дизерингом книзу.
  function hills(R, base, hg, col) {
    const C = lr(col), w = R.w
    for (let x = 0; x < w; x++) {
      const top = Math.round(base - hg[x])
      for (let y = Math.max(0, top); y < R.h; y++) R.set(x, y, y === top ? C[3] : y > top + 10 && bay(x, y) < Math.min(0.5, (y - top - 10) / 30) ? C[1] : C[2])
    }
  }
  // Ряд деревьев по кромке: разной высоты, кучками и с прогалинами; ели ярусами с зубчатым
  // краем и светлой левой кромкой, круглые кроны двумя шапками с бликом.
  function treeRow(R, base, hg, col, pine, step, rnd, big) {
    const C = lr(col), w = R.w, s0 = big || 3
    const blob = (cx, cy, r) => disc(R, cx, cy, r, (x, y, dx, dy) => R.wset(x, y, dx + dy < -0.7 ? C[3] : dx + dy > 0.5 ? C[1] : C[2]))
    for (let x0 = rnd() * step; x0 < w;) {
      const gy = Math.round(base - hg[Math.floor(x0) % w]) + 1, s = s0 * (0.6 + rnd() * 1.1)
      if (pine) {
        const th = Math.round(s * 2.8)
        for (let y = 0; y < th; y++) {
          const hw = (y / th) * s * 0.8 + 0.4 + ((y % 4) / 4) * s * 0.2
          for (let x = -Math.floor(hw); x <= hw; x++) R.wset(x0 + x, gy - th + y, x <= 1 - hw ? C[3] : x > hw * 0.3 ? C[1] : C[2])
        }
        R.wset(x0, gy, C[0])
      } else { blob(x0 + s * 0.7, gy - s * 0.55, s * 0.75); blob(x0, gy - s * 0.85, s) }
      x0 += rnd() < 0.25 ? step * (1.5 + rnd() * 2) : step * (0.35 + rnd() * 0.5)
    }
  }
  // Город: дома с окнами (ночью горят), антенны с огоньком, неоновые вывески с ореолом.
  function city(R, base, lo, hi, col, lk, rnd, neon) {
    const C = lr(col), p = lk.palette, night = lk.night, lights = [], w = R.w, glass = lr(mix(p.sky, '#1f3f6a', 0.25))
    const lit = [rgbOf('#ffd27a'), rgbOf(mix(p.accent, '#ffffff', 0.2))]
    for (let x0 = 0; x0 < w;) {
      const bw = 8 + Math.floor(rnd() * 16), top = Math.round(base - lo - rnd() * (hi - lo)), cw = rnd() < 0.5 ? 3 : 4, tone = !night && rnd() < 0.4 ? 3 : 2
      for (let y = Math.max(0, top); y < R.h; y++) for (let x = x0; x < x0 + bw - 1; x++) R.wset(x, y, x === x0 || y === top ? C[Math.min(4, tone + 1)] : x >= x0 + bw - 3 ? C[tone - 1] : C[tone])
      for (let y = top + 3; y < base - 2; y += 4) for (let x = x0 + 2; x < x0 + bw - 4; x += cw) {
        if (rnd() > (night ? 0.42 : 0.55)) continue
        const c = night ? lit[rnd() < 0.75 ? 0 : 1] : glass[rnd() < 0.6 ? 2 : 1]
        R.wset(x, y, c); if (cw === 4) R.wset(x + 1, y, c)
      }
      if (rnd() < 0.35) { const ax = x0 + 2 + Math.floor(rnd() * Math.max(1, bw - 5)), n = 3 + Math.floor(rnd() * 6); for (let k = 1; k <= n; k++) R.wset(ax, top - k, C[1]); if (night) { R.wset(ax, top - n - 1, rgbOf(p.danger)); lights.push([ax, top - n - 1, 4, p.danger]) } }
      if (neon && rnd() < 0.35 && bw > 10) {
        const sx = x0 + 2, sy = top + 4 + Math.floor(rnd() * 8), sw = Math.min(bw - 4, 6 + Math.floor(rnd() * 6)), nc = rnd() < 0.5 ? p.accent : p.danger, c1 = rgbOf(nc), c2 = rgbOf(mix(nc, '#ffffff', 0.55))
        for (let y = sy; y < sy + 4; y++) for (let x = sx; x < sx + sw; x++) R.wset(x, y, y === sy + 1 || y === sy + 2 ? (x % 3 ? c2 : c1) : c1)
        lights.push([sx + sw / 2, sy + 2, sw * 0.9 + 4, nc])
      }
      x0 += bw + (rnd() < 0.3 ? 2 + Math.floor(rnd() * 4) : 0)
    }
    for (const [x, y, r, c] of lights) halo(R, x, y, r, c, 0.9, true)
  }
  // Столбы с проводами и фонарями (ореол у фонаря).
  function poles(R, base, col, lk, rnd, wires) {
    const C = lr(col), step = 70 + Math.floor(rnd() * 30), tops = [], w = R.w, lamp = lk.night ? lk.palette.accent : '#ffe6a0'
    for (let x0 = 10; x0 < w - 4; x0 += step) {
      const top = Math.round(base - 34 - rnd() * 10)
      for (let y = top; y < R.h; y++) { R.wset(x0, y, C[1]); R.wset(x0 + 1, y, C[0]) }
      if (wires) for (let x = -4; x <= 5; x++) R.wset(x0 + x, top + 3, C[1])
      for (let x = 2; x <= 6; x++) R.wset(x0 + x, top, C[1])
      R.wset(x0 + 6, top + 1, rgbOf(lamp)); R.wset(x0 + 7, top + 1, rgbOf(lamp))
      halo(R, x0 + 7, top + 2, 12, lamp, 1, true)
      tops.push([x0, top + 3])
    }
    if (wires && tops.length) for (let i = 0; i < tops.length; i++) {
      const [ax, ay] = tops[i], [bx0, by] = tops[(i + 1) % tops.length], bx = bx0 + (i + 1 === tops.length ? w : 0)
      for (const off of [0, 3]) for (let x = ax; x <= bx; x++) { const t = (x - ax) / Math.max(1, bx - ax); R.wset(x, Math.round(ay + off + (by - ay) * t + 8 * 4 * t * (1 - t)), C[0]) }
    }
  }
  // Пальма силуэтом: изогнутый ствол с кольцами, восемь свисающих листьев с листочками вниз.
  function palm(R, x0, gy, h, col, lean) {
    const C = lr(col)
    let tx = x0, ty = gy
    for (let i = 0; i < h; i++) { tx = x0 + lean * (i / h) ** 2 * h * 0.35; ty = gy - i; R.wset(tx, ty, i % 3 ? C[1] : C[2]); R.wset(tx + 1, ty, C[0]) }
    for (let k = 0; k < 8; k++) {
      const dir = k % 2 ? 1 : -1, a = 0.2 + (Math.floor(k / 2) / 3) * 1.05, L = h * (0.36 + (k % 3) * 0.07)
      for (let s = 0; s < L; s++) {
        const x = tx + dir * Math.cos(a) * s, y = ty - Math.sin(a) * s * 0.9 + (s / L) ** 2 * L * 0.75
        R.wset(x, y, C[2]); R.wset(x, y + 1, C[1])
        if (s > 2 && s % 2 === 0) R.wset(x, y + 2, C[0])
      }
    }
  }
  // Кактус-сагуаро: ствол и две руки вверх, светлая левая кромка.
  function cactus(R, x0, gy, h, col) {
    const C = lr(col), arm = (ax, ay, dir, len) => { for (let i = 0; i < 4; i++) { R.wset(ax + dir * i, ay, C[2]); R.wset(ax + dir * i, ay + 1, C[1]) } for (let i = 0; i < len; i++) { R.wset(ax + dir * 4, ay - i, C[dir < 0 ? 3 : 2]); R.wset(ax + dir * 4 + 1, ay - i, C[1]) } }
    for (let i = 0; i < h; i++) { R.wset(x0 - 1, gy - i, C[3]); R.wset(x0, gy - i, C[2]); R.wset(x0 + 1, gy - i, C[1]) }
    arm(x0 - 2, gy - Math.round(h * 0.45), -1, Math.round(h * 0.3)); arm(x0 + 2, gy - Math.round(h * 0.6), 1, Math.round(h * 0.25))
  }
  // Ламинария: волнистая лента с листочками.
  function kelp(R, x0, gy, h, col, ph) {
    const C = lr(col)
    for (let i = 0; i < h; i++) { const x = x0 + Math.sin(i * 0.22 + ph) * 2.2; R.wset(x, gy - i, C[2]); R.wset(x + 1, gy - i, C[1]); if (i % 5 === 2) R.wset(x + (i % 10 < 5 ? -1 : 2), gy - i, C[3]) }
  }
  // Замок вдали: стены с зубцами и башни под острыми крышами, окно светится ночью.
  function castle(R, x0, gy, col, roof, lk) {
    const C = lr(col), Rf = lr(roof)
    for (let y = gy - 12; y < gy + 2; y++) for (let x = x0; x < x0 + 34; x++) if (y > gy - 12 || x % 2 === 0) R.wset(x, y, x === x0 ? C[3] : C[2])
    for (const [tx, th, tw] of [[x0 - 3, 24, 7], [x0 + 14, 30, 7], [x0 + 31, 22, 6]]) {
      for (let y = gy - th; y < gy + 2; y++) for (let x = tx; x < tx + tw; x++) R.wset(x, y, x === tx ? C[3] : x === tx + tw - 1 ? C[1] : C[2])
      for (let k = 0; k < 7; k++) for (let x = tx - 1 + Math.ceil(k * 0.6); x < tx + tw + 1 - Math.ceil(k * 0.6); x++) R.wset(x, gy - th - 1 - k, x < tx + tw / 2 ? Rf[3] : Rf[1])
      R.wset(tx + Math.floor(tw / 2), gy - th + 6, lk.night ? rgbOf('#ffd27a') : C[0])
    }
  }

  // Слои параллакса под сеттинг: [скорость, рисовальщик(R, высота, rnd)]. Дальние светлее (дымка).
  function pxLayerDefs(lk) {
    const p = lk.palette, hz = (c, k) => mix(c, p.horizon, k), set = lk.setting
    const H = (k, fn) => [k, fn]
    if (set === 'cyberpunk' || set === 'modern') {
      const cyber = set === 'cyberpunk'
      return [
        H(0.06, (R, h, r) => city(R, h * 0.62, h * 0.12, h * 0.34, hz(p.scenery, cyber ? 0.55 : 0.6), lk, r, false)),
        H(0.16, (R, h, r) => city(R, h * 0.72, h * 0.1, h * 0.3, hz(p.scenery, cyber ? 0.25 : 0.32), lk, r, cyber)),
        H(0.38, (R, h, r) => {
          const g = ridge(R.w, r, 0, 1, 3)
          if (!cyber) { hills(R, h * 0.86, g, shade(p.leaf, -0.1)); treeRow(R, h * 0.86, g, shade(p.leaf, -0.05), false, 26, r, 5) }
          poles(R, h * 0.86, cyber ? mix(p.rock, p.sky, 0.3) : shade(p.rock, -0.25), lk, r, cyber)
          if (cyber) hills(R, h * 0.86, g, mix(p.ground, p.sky, 0.2))
        }),
      ]
    }
    if (set === 'retro') return [
      H(0.06, (R, h, r) => mountains(R, h * 0.66, ridge(R.w, r, 8, 10, 30, true), mix(p.sky, p.scenery, 0.25), 0, lk, p.danger)),
      H(0.18, (R, h, r) => { const g = ridge(R.w, r, 0, 2, 7); hills(R, h * 0.76, g, mix(p.ground, p.sky, 0.3)); for (let x = r() * 40; x < R.w; x += 40 + r() * 60) palm(R, x, Math.round(h * 0.76 - g[Math.floor(x) % R.w]), 20 + r() * 14, mix(p.leaf, p.sky, 0.2), r() < 0.5 ? -1 : 1) }),
      H(0.38, (R, h, r) => { const g = ridge(R.w, r, 0, 2, 6); hills(R, h * 0.88, g, shade(p.ground, 0.06)); for (let x = r() * 90; x < R.w; x += 90 + r() * 90) palm(R, x, Math.round(h * 0.88 - g[Math.floor(x) % R.w]), 34 + r() * 12, p.leaf, r() < 0.5 ? -1 : 1) }),
    ]
    if (set === 'desert') return [
      H(0.06, (R, h, r) => { const g = ridge(R.w, r, 6, 22, 36, true), top = 19; for (let x = 0; x < R.w; x++) g[x] = Math.min(g[x], top + (hash(x >> 3, 0, 2) - 0.5) * 2); mountains(R, h * 0.66, g, hz(p.rock, 0.35), 0, lk) }),
      H(0.16, (R, h, r) => { const g = ridge(R.w, r, 0, 3, 11); hills(R, h * 0.76, g, hz(p.path, 0.3)); for (let x = r() * 60; x < R.w; x += 50 + r() * 90) cactus(R, x, Math.round(h * 0.76 - g[Math.floor(x) % R.w]) + 1, 8 + r() * 6, hz(p.leaf, 0.35)) }),
      H(0.36, (R, h, r) => { const g = ridge(R.w, r, 0, 2, 7); hills(R, h * 0.88, g, p.ground); for (let x = r() * 90; x < R.w; x += 90 + r() * 120) cactus(R, x, Math.round(h * 0.88 - g[Math.floor(x) % R.w]) + 1, 14 + r() * 8, p.leaf) }),
    ]
    if (set === 'space') return [
      H(0.03, (R, h, r) => { const n = vnoise(R.w, R.h, 24, 9, true), a = rgbOf(hz(p.scenery, 0.55)), b = rgbOf(hz(p.accent, 0.7)); for (let y = 0; y < h * 0.7; y++) for (let x = 0; x < R.w; x++) { const v = n[y * R.w + x] * (1 - y / (h * 0.7)) * 1.6 - 0.55; if (v > 0 && bay(x, y) < v * 1.4) R.set(x, y, v > 0.3 ? b : a, 150) } }),
      H(0.1, (R, h, r) => mountains(R, h * 0.72, ridge(R.w, r, 10, 6, 26, true), hz(p.rock, 0.45), 0, lk)),
      H(0.3, (R, h, r) => { const g = ridge(R.w, r, 0, 2, 9); hills(R, h * 0.86, g, p.ground); const C = lr(p.ground); for (let i = 0; i < R.w / 50; i++) { const cx = r() * R.w, cy = h * 0.86 - g[Math.floor(cx)] + 6 + r() * 10, rx = 4 + r() * 6; for (let x = -rx; x <= rx; x++) { R.wset(cx + x, Math.round(cy - Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) * 2), x < 0 ? C[1] : C[3]); R.wset(cx + x, Math.round(cy + Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) * 2), x < 0 ? C[3] : C[1]) } } }),
    ]
    if (set === 'underwater') return [
      H(0.06, (R, h, r) => mountains(R, h * 0.7, ridge(R.w, r, 7, 10, 34, true), hz(p.rock, 0.55), 0, lk)),
      H(0.18, (R, h, r) => { const g = ridge(R.w, r, 0, 3, 9); hills(R, h * 0.8, g, hz(p.path, 0.4)); for (let x = r() * 12; x < R.w; x += 8 + r() * 16) kelp(R, x, Math.round(h * 0.8 - g[Math.floor(x) % R.w]) + 1, 14 + r() * 26, hz(p.leaf, 0.35), r() * 6) }),
      H(0.38, (R, h, r) => {
        const g = ridge(R.w, r, 0, 2, 6), C = lr(p.scenery)
        hills(R, h * 0.9, g, p.path)
        for (let x = r() * 30; x < R.w; x += 30 + r() * 40) {
          const gy = Math.round(h * 0.9 - g[Math.floor(x) % R.w]) + 1
          if (r() < 0.5) kelp(R, x, gy, 24 + r() * 20, p.leaf, r() * 6)
          else for (let k = 0; k < 4; k++) disc(R, x + (k - 1.5) * 3, gy - 3 - (k % 2) * 4, 2.5 + r() * 1.5, (X, Y, dx, dy) => R.wset(X, Y, dx + dy < -0.5 ? C[3] : dx + dy > 0.6 ? C[1] : C[2]))
        }
      }),
    ]
    // Природа, средневековье, фэнтези: горы со снегом, холмы с деревьями, ближний лес.
    const fant = set === 'fantasy', med = set === 'medieval', leafC = fant ? p.scenery : p.leaf
    return [
      H(0.06, (R, h, r) => { const g = ridge(R.w, r, 7, 12, 40, true); mountains(R, h * 0.66, g, hz(mix(p.rock, p.sky, fant ? 0.5 : 0.35), 0.35), fant ? 0 : 20, lk); if (med) castle(R, Math.floor(r() * R.w), Math.round(h * 0.66 - 2), hz(p.rock, 0.5), hz(mix(p.sky, '#2c4c9c', 0.6), 0.3), lk) }),
      H(0.16, (R, h, r) => { const g = ridge(R.w, r, 0, 4, 14); hills(R, h * 0.76, g, hz(leafC, 0.42)); treeRow(R, h * 0.76, g, hz(leafC, 0.42), med, 7, r, 3) }),
      H(0.36, (R, h, r) => { const g = ridge(R.w, r, 0, 2, 8); hills(R, h * 0.88, g, shade(leafC, -0.15)); treeRow(R, h * 0.88, g, shade(leafC, -0.1), med, 10, r, 5) }),
    ]
  }
  // Пустые прозрачные полосы сверху и снизу слоя отрезаются: меньше заливки экрана на телефоне.
  // Сдвиг обрезки вниз хранится в холсте (_y0, единицы игры).
  function cropped(R, u) {
    let y0 = 0, y1 = R.h
    const row = (y) => { for (let x = 0; x < R.w; x++) if (R.d[(y * R.w + x) * 4 + 3]) return true; return false }
    while (y0 < y1 - 1 && !row(y0)) y0++
    while (y1 - 1 > y0 && !row(y1 - 1)) y1--
    const c = R.done(), part = canvas(R.w, y1 - y0)
    part.getContext('2d').drawImage(c, 0, -y0)
    const out = upscale(part, u)
    out._y0 = y0 * u
    return out
  }
  function pxLayer(W, H, lk, u, i, def) {
    const LW = Math.max(1024, Math.round(W * 1.6)), aw = Math.ceil(LW / u), ah = Math.ceil((H * 1.12) / u), R = raster(aw, ah), pal = palOf(lk)
    snapPal = pal.length ? pal.map(rgbOf) : null
    try { def[1](R, Math.ceil(H / u), rngOf(i * 13 + 7)) } finally { snapPal = null }
    quantize(R, pal, 1, 0.25)
    return cropped(R, u)
  }
  function pxClouds(W, H, lk, u) {
    const LW = Math.max(1024, Math.round(W * 1.6)), aw = Math.ceil(LW / u), ah = Math.ceil(H / u), R = raster(aw, ah), rnd = rngOf(21)
    for (let i = 0; i < 6; i++) { const cw = (110 + rnd() * 90) / u; cloudInto(R, (i / 6) * aw + rnd() * 30, ah * (0.06 + rnd() * 0.22), cw, cw * 0.38, lk, true, i + 1) }
    quantize(R, palOf(lk), 1, 0.25)
    return cropped(R, u)
  }
  // Пол для вида сверху в пикселях: пятна травы ступенями, кустики, цветы, камешки, без шва.
  function floorPix(lk, u) {
    const p = lk.palette, S = 96, R = raster(S, S), g = rampRGB(p.ground), n = vnoise(S, S, 32, 5, true), m = vnoise(S, S, 8, 6, true)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, v = n[i] * 0.7 + m[i] * 0.3 + (hash(x >> 1, y >> 1, 9) - 0.5) * 0.16 + (bay(x, y) - 0.5) * 0.06; R.set(x, y, g[v < 0.34 ? 1 : v < 0.64 ? 2 : 3]) }
    for (let i = 0; i < 34; i++) {
      const x = Math.floor(hash(i, 1, 3) * S), y = Math.floor(hash(i, 2, 3) * S), k = hash(i, 3, 3)
      if (k < 0.55) { R.wset(x, y, g[4]); R.wset(x - 1, y + 1, g[3]); R.wset(x + 1, y + 1, g[3]); R.wset(x, y + 1, g[1]) } else if (k < 0.8 && !lk.night) { R.wset(x, y, rgbOf(k < 0.68 ? p.accent : p.danger)); R.wset(x, y + 1, g[1]) } else { const s = rampRGB(p.rock); R.wset(x, y, s[3]); R.wset(x + 1, y, s[2]); R.wset(x, y + 1, s[1]); R.wset(x + 1, y + 1, s[0]) }
    }
    if (lk.night) { const a = rgbOf(mix(p.ground, p.accent, 0.4)); for (let i = 0; i < S; i += 2) { R.set(i, 0, a); R.set(0, i, a) } }
    quantize(R, palOf(lk), 1, 0.25)
    return upscale(R.done(), u)
  }

  // ---------- вода: шесть дешёвых слоёв ----------
  // Плитка, глубина (дальше от берега темнее), мелководье у края, мокрая земля вдоль берега,
  // бегущие черточки прибоя у берега, блики. Вид сверху: pond пруд, river река, sea море (берег
  // снизу); pool вода сбоку (поверхность сверху, глубже темнее). Кадров WF, ровно w x h.
  const WF = 6, WKINDS = { pond: 1, river: 1, sea: 1, pool: 1 }
  function waterColor(lk) {
    const p = lk.palette
    return { underwater: mix(p.horizon, p.sky, 0.3), cyberpunk: mix(p.path, p.accent, 0.3), retro: mix(p.sky, p.danger, 0.25), space: mix(p.sky, p.accent, 0.35), fantasy: mix(p.sky, '#38b6c8', 0.55) }[lk.setting] || mix(p.sky, '#1f6f9e', 0.6)
  }
  function waterFrames(kind, w, h, lk, u, pix, o) {
    const k = pix ? u : 2, aw = Math.max(4, Math.ceil(w / k)), ah = Math.max(3, Math.ceil(h / k)), N = aw * ah
    const p = lk.palette, rnd = rngOf(o.seed || aw * 13 + ah * 7), sd = Math.floor(rnd() * 1e6), A = [rnd() * 6, rnd() * 6, rnd() * 6]
    const wet = new Uint8Array(N)
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      const t = (2 * Math.PI * x) / aw
      let v = 1
      if (kind === 'pond') { const dx = (x + 0.5 - aw / 2) / (aw / 2 - 3), dy = (y + 0.5 - ah / 2) / (ah / 2 - 3), a = Math.atan2(dy, dx), r = 1 + 0.07 * Math.sin(3 * a + A[0]) + 0.05 * Math.sin(5 * a + A[1]) + 0.03 * Math.sin(8 * a + A[2]); v = dx * dx + dy * dy < r * r ? 1 : 0 } else if (kind === 'river') v = y >= ah * 0.2 + Math.sin(t * 2 + A[0]) * ah * 0.04 + Math.sin(t * 5 + A[1]) * 1.2 && y < ah * 0.8 + Math.sin(t * 2 + A[2]) * ah * 0.04 + Math.sin(t * 7 + A[0]) * 1.2 ? 1 : 0
      else if (kind === 'sea') v = y < ah * 0.74 + Math.sin(t * 2 + A[0]) * ah * 0.05 + Math.sin(t * 6 + A[1]) * 1.5 ? 1 : 0
      wet[y * aw + x] = v
    }
    const dIn = chamfer(wet, aw, ah, { pond: '', river: 'lr', sea: 'tlr', pool: 'lrb' }[kind])
    const dOut = chamfer(wet.map((v) => 1 - v), aw, ah, 'lrtb'), nz = vnoise(aw, ah, 6, sd)
    let maxD = 1
    for (let i = 0; i < N; i++) if (wet[i] && dIn[i] < 1e3) maxD = Math.max(maxD, dIn[i])
    const wc = o.color || waterColor(lk)
    const C = [mix(wc, '#061430', 0.5), mix(wc, '#061430', 0.26), wc, mix(wc, '#a6f2e2', 0.38), mix(wc, '#ffffff', 0.7), '#ffffff'].map(rgbOf)
    const damp = [mix(p.ground, '#1a1206', 0.5), mix(p.ground, '#1a1206', 0.26)].map(rgbOf)
    const T = kind === 'pool' ? [1.5, ah * 0.32, ah * 0.62] : [2.2, Math.max(3, maxD * 0.4), Math.max(5, maxD * 0.7)]
    const dth = (x, y, a) => (pix ? (bay(x, y) - 0.5) * a : 0)
    const S = raster(aw, ah)
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      const i = y * aw + x
      if (wet[i]) {
        const D = Math.min(dIn[i], 1e3) + (nz[i] - 0.5) * 3 + dth(x, y, 1.4)
        let c = D < T[0] ? 3 : D < T[1] ? 2 : D < T[2] ? 1 : 0
        if (kind === 'pool' && y === 0) c = 4
        // Тень от верхнего берега (вид сверху).
        if (kind !== 'pool' && ((y > 0 && !wet[i - aw]) || (y > 1 && !wet[i - 2 * aw]))) c = Math.min(c, 1)
        S.set(x, y, C[c])
      } else {
        const D = dOut[i] + (nz[i] - 0.5) * 2 + dth(x, y, 1.2)
        if (D < 1.8) S.set(x, y, damp[0]); else if (D < 3.6) S.set(x, y, damp[1])
      }
    }
    const out = []
    for (let f = 0; f < WF; f++) {
      const R = raster(aw, ah)
      R.d.set(S.d)
      for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
        const i = y * aw + x
        if (!wet[i]) continue
        const d = Math.min(dIn[i], 1e3)
        if (kind === 'pool') {
          if (y === 0) R.set(x, y, (x + f) % 7 < 5 ? C[4] : C[3])
          else if (y === 1 && (x - f * 2 + 700) % 13 === 0) R.set(x, y, C[4])
        } else if (d < 4) {
          // Прибой: полоса в 1..3 пикселя от берега отходит и возвращается, рвётся на черточки.
          const ph = (f + Math.floor(hash(x >> 3, y >> 3, sd) * WF)) % WF, band = 1 + (ph < WF / 2 ? ph : WF - ph) * (2.2 / (WF / 2))
          if (Math.abs(d - band) < 0.55 && hash(Math.floor((x + f) / 3), y, sd + 1) < 0.5) R.set(x, y, C[4])
        }
        // Блики: короткие полоски плывут вдоль и мигают.
        if (d > (kind === 'pool' ? 2 : 3.5) && y % 2 === 0) {
          const s = hash(Math.floor((x - f) / 4), y, sd + 2)
          if (s < 0.05 && (((x - f) % 4) + 4) % 4 !== 3) R.set(x, y, s < 0.012 ? C[5] : C[3])
        }
      }
      out.push(upscale(R.done(), k, Math.ceil(w), Math.ceil(h), !pix))
    }
    return out
  }

  // Ореол источника света: кольца ступенями и дизеринг к краю; рисуется сложением цвета.
  function glowArt(r, col, u, pix) {
    if (!pix) {
      const c = canvas(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r)
      g.addColorStop(0, G.looks.rgba(col, 0.6)); g.addColorStop(0.4, G.looks.rgba(col, 0.25)); g.addColorStop(1, G.looks.rgba(col, 0))
      x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2)
      return c
    }
    const ar = Math.max(2, Math.round(r / u)), S = ar * 2 + 1, R = raster(S, S), c = rgbOf(col)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - ar, y - ar) / ar
      if (d >= 1) continue
      const t = d < 0.3 ? 0.6 : d < 0.6 ? 0.34 : bay(x, y) < (1 - d) * 1.6 ? 0.2 : 0
      if (t) R.set(x, y, [c[0] * t, c[1] * t, c[2] * t])
    }
    return upscale(R.done(), u)
  }

  // ---------- фон обычных стилей ----------
  // Слой шириной LW, по горизонтали повторяется без шва (всё у края рисуем ещё раз со сдвигом на LW).
  function layer(W, H, lk, depth) {
    const LW = Math.max(1024, Math.round(W * 1.6)), p = lk.palette, set = lk.setting
    const c = canvas(LW, H), x = c.getContext('2d'), rnd = rngOf(depth * 13 + 7)
    const far = depth === 1, col = mix(p.horizon, far ? mix(p.scenery, p.sky, 0.4) : mix(p.ground, p.leaf, 0.5), far ? 0.4 : 0.68)
    const base = H * (far ? 0.62 : 0.74)
    const both = (fn) => { fn(0); fn(LW); fn(-LW) }
    x.fillStyle = col
    if (set === 'cyberpunk' || set === 'modern') {
      for (let i = 0, X = 0; X < LW; i++) {
        const w = 40 + rnd() * 70, h = H * (far ? 0.25 + rnd() * 0.3 : 0.15 + rnd() * 0.2), x0 = X
        both((o) => {
          x.fillStyle = col; x.fillRect(x0 + o, base - h, w - 6, h + H)
          x.fillStyle = lk.night ? (rnd() < 0.5 ? p.accent : '#ffd27a') : shade(col, 0.15)
          for (let wy = base - h + 8; wy < base - 6; wy += 12) for (let wx = x0 + 6; wx < x0 + w - 12; wx += 11) if (rnd() < (lk.night ? 0.45 : 0.7)) x.fillRect(wx + o, wy, 5, 6)
        })
        X += w
      }
    } else if (set === 'underwater') {
      for (let i = 0; i < 9; i++) { const cx = rnd() * LW, h = H * (0.15 + rnd() * 0.3); both((o) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx + o, base, 40 + rnd() * 50, h, 0, Math.PI, 0); x.fill(); for (let k = 0; k < 3; k++) { x.fillRect(cx + o - 30 + k * 25, base - h * (1.2 + rnd() * 0.5), 6, h * 1.5) } }) }
    } else {
      // Горы (дальний слой) или холмы с деревьями (ближний).
      x.beginPath(); x.moveTo(-LW, H)
      const n = far ? 7 : 11, pts = []
      for (let i = 0; i <= n; i++) pts.push([(i / n) * LW, base - (far ? (0.12 + rnd() * 0.22) : (0.03 + rnd() * 0.08)) * H * (i % 2 || !far ? 1 : 0.4)])
      both((o) => {
        x.beginPath(); x.moveTo(o, H)
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = pts[i]
          if (far && set !== 'fantasy') x.lineTo(px + o, py)
          else { const prev = pts[i - 1] || pts[0]; x.quadraticCurveTo(prev[0] + o + (px - prev[0]) / 2, Math.min(py, prev[1]) - H * 0.04, px + o, py) }
        }
        x.lineTo(LW + o, H); x.closePath(); x.fillStyle = col; x.fill()
        if (far && (set === 'medieval' || set === 'nature' || set === 'fantasy') && !lk.night) {
          x.fillStyle = 'rgba(255,255,255,.55)'
          for (const [px, py] of pts) if (py < base - H * 0.22) { x.beginPath(); x.moveTo(px + o - 18, py + 16); x.lineTo(px + o, py); x.lineTo(px + o + 18, py + 16); x.closePath(); x.fill() }
        }
      })
      if (!far) for (let i = 0; i < 26; i++) {
        const tx = rnd() * LW, ty = base - H * 0.02, r = 10 + rnd() * 14, pine = set === 'medieval' || set === 'retro'
        both((o) => {
          x.fillStyle = shade(col, -0.06)
          if (pine) { x.beginPath(); x.moveTo(tx + o - r, ty + 4); x.lineTo(tx + o, ty - r * 2.6); x.lineTo(tx + o + r, ty + 4); x.closePath(); x.fill() } else { x.beginPath(); x.arc(tx + o, ty - r * 0.6, r, 0, 7); x.fill() }
        })
      }
    }
    x.fillStyle = col; x.fillRect(0, base, LW, H - base)
    return c
  }

  function sky(W, H, lk) {
    const p = lk.palette, c = canvas(W, H), x = c.getContext('2d'), rnd = rngOf(3)
    const g = x.createLinearGradient(0, 0, 0, H * 0.75)
    g.addColorStop(0, p.sky); g.addColorStop(1, p.horizon)
    x.fillStyle = g; x.fillRect(0, 0, W, H)
    if (lk.stars || lk.night) for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.4 + rnd() * 0.6) + ')'; x.fillRect(rnd() * W, rnd() * H * 0.6, 1.5, 1.5) }
    const sx = W * 0.74, sy = H * (lk.sunDisc ? 0.5 : 0.2), sr = H * (lk.sunDisc ? 0.2 : 0.07)
    const glow = x.createRadialGradient(sx, sy, 0, sx, sy, sr * 4)
    glow.addColorStop(0, G.looks.rgba(p.sun, 0.55)); glow.addColorStop(1, G.looks.rgba(p.sun, 0))
    x.fillStyle = glow; x.fillRect(0, 0, W, H)
    if (lk.sunDisc) {
      const sg = x.createLinearGradient(0, sy - sr, 0, sy + sr)
      sg.addColorStop(0, '#ffe45c'); sg.addColorStop(1, '#ff3f8e')
      x.fillStyle = sg
      for (let y = sy - sr; y < sy + sr; y += 2) { const t = (y - (sy - sr)) / (2 * sr); if (t > 0.55 && Math.floor(t * 18) % 2) continue; const w = Math.sqrt(Math.max(0, sr * sr - (y - sy) * (y - sy))); x.fillRect(sx - w, y, w * 2, 2) }
    } else if (!lk.night) { x.fillStyle = mix(p.sun, '#ffffff', 0.5); x.beginPath(); x.arc(sx, sy, sr, 0, 7); x.fill() }
    if (lk.planet) { x.fillStyle = p.scenery; x.beginPath(); x.arc(W * 0.2, H * 0.22, H * 0.1, 0, 7); x.fill(); x.strokeStyle = p.gold; x.lineWidth = 3; x.beginPath(); x.ellipse(W * 0.2, H * 0.22, H * 0.17, H * 0.04, -0.3, 0, 7); x.stroke() }
    if (lk.setting === 'underwater') { x.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 6; i++) { const a = rnd() * W; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + 40, 0); x.lineTo(a + 160, H); x.lineTo(a + 90, H); x.closePath(); x.fill() } }
    return c
  }

  function rngOf(seed) {
    let s = seed >>> 0 || 1
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  }

  // ---------- частицы в воздухе ----------
  // По 1 художественному пикселю: дождь, снег, пыльца, пыль, светлячки, пузыри; листья с деревьев
  // на порывах. Экранные координаты, лёгкий параллакс от камеры.
  const AIR = { nature: 'pollen', medieval: 'pollen', fantasy: 'fireflies', cyberpunk: 'rain', retro: 'dust', modern: 'pollen', space: 'dust', underwater: 'bubbles', desert: 'dust' }
  function makeAir(scene, lk, s, W, H, kind) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(850), p = lk.palette, hex = (c) => parseInt(String(c).slice(1, 7), 16)
    const cfg = { rain: [70, mix(p.horizon, '#ffffff', 0.5), 0.5], snow: [80, '#ffffff', 0.9], pollen: [26, mix(p.gold, '#ffffff', 0.45), 0.85], dust: [40, mix(p.accent, '#ffffff', 0.3), 0.6], fireflies: [24, mix(p.accent, '#fff6a0', 0.5), 1], bubbles: [34, '#e8ffff', 0.7] }[kind]
    const ps = [], leaves = []
    if (cfg) for (let i = 0; i < cfg[0]; i++) ps.push({ x: Math.random() * W, y: Math.random() * H, v: 0.5 + Math.random(), ph: Math.random() * 6 })
    let lx = null, ly = null, t = 0
    const snap = (v) => Math.round(v / s) * s
    return {
      g,
      leaf(x, y, c) { if (leaves.length < 40) leaves.push({ x, y, vx: 50 + Math.random() * 60, vy: -10 - Math.random() * 20, c: hex(c), life: 3 + Math.random() * 2, ph: Math.random() * 6 }) },
      update(dt, cam) {
        t += dt
        const cx = cam ? cam.scrollX : 0, cy = cam ? cam.scrollY : 0, dx = lx === null ? 0 : cx - lx, dy = ly === null ? 0 : cy - ly
        lx = cx; ly = cy
        g.clear()
        if (cfg) {
          const col = hex(cfg[1])
          g.fillStyle(col, cfg[2])
          for (const q of ps) {
            q.x -= dx * 0.6 * q.v; q.y -= dy * 0.6 * q.v
            if (kind === 'rain') { q.x -= 40 * dt * q.v; q.y += 320 * dt * q.v } else if (kind === 'snow') { q.y += 22 * dt * q.v; q.x += Math.sin(t * 1.3 + q.ph) * 10 * dt } else if (kind === 'bubbles') { q.y -= 28 * dt * q.v; q.x += Math.sin(t * 2 + q.ph) * 8 * dt } else { q.x += Math.sin(t * 0.7 + q.ph) * 8 * dt + 4 * dt; q.y += Math.cos(t * 0.9 + q.ph) * 6 * dt }
            q.x = ((q.x % W) + W) % W; q.y = ((q.y % H) + H) % H
            const X = snap(q.x), Y = snap(q.y)
            if (kind === 'fireflies') {
              const a = 0.5 + 0.5 * Math.sin(t * 2.2 + q.ph * 3)
              g.fillStyle(col, a); g.fillRect(X, Y, s, s)
              g.fillStyle(col, a * 0.3); g.fillRect(X - s, Y, s, s); g.fillRect(X + s, Y, s, s); g.fillRect(X, Y - s, s, s); g.fillRect(X, Y + s, s, s)
            } else if (kind === 'rain') g.fillRect(X, Y, s, s * 3)
            else if (kind === 'bubbles' && q.v > 1.25) { g.fillRect(X, Y, s, s); g.fillRect(X + s, Y + s, s, s); g.fillRect(X + s * 2, Y, s, s); g.fillRect(X + s, Y - s, s, s) } else g.fillRect(X, Y, s, s)
          }
        }
        for (let i = leaves.length - 1; i >= 0; i--) {
          const q = leaves[i]
          q.life -= dt
          if (q.life <= 0) { leaves.splice(i, 1); continue }
          q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 30 * dt; q.vx *= 1 - dt * 0.3
          g.fillStyle(q.c, Math.min(1, q.life)); g.fillRect(snap(q.x - cx + Math.sin(t * 5 + q.ph) * 3), snap(q.y - cy), s, s)
        }
      },
    }
  }

  // ---------- боец файтинга: кадры по действиям (Golem.mech.fighter) и запасной боец кодом ----------

  // Нет кадров действия: ближайшее, в конце стойка.
  const FNEXT = {
    crouchpunch: 'punch', crouchkick: 'kick', crouchheavy: 'heavy', crouchblock: 'block', crouchhit: 'hit', jumppunch: 'punch', jumpkick: 'kick', jumpheavy: 'heavy',
    wave: 'special', rise: 'special', rush: 'special', super: 'special', special: 'heavy', heavy: 'punch', kick: 'punch', punch: 'idle',
    walk: 'idle', jump: 'idle', crouch: 'idle', block: 'idle', hit: 'idle', ko: 'hit', win: 'idle',
  }
  const FLOOP = { idle: true, walk: true, win: true }
  // Кадр бойца f ({ anim, pose, at, walk, move: { n, t, s, a, r } }) из действий acts ({ idle: { frames, fps, loop, hit } }).
  // Удар: замах по кадрам до hit, на активных кадрах кадр hit (точка удара), потом остальные; долгая серия крутит кадры у hit.
  function fighterFrame(acts, f) {
    const pre = f.pose === 'crouch' ? 'crouch' : f.pose === 'air' ? 'jump' : ''
    const list = (pre && f.anim !== 'crouch' && f.anim !== 'jump' ? [pre + f.anim] : []).concat(f.move && f.move.n ? [f.move.n] : [], [f.anim])
    let name = list.find((n) => acts[n])
    for (let n = f.anim, k = 0; !name && n && k < 8; k++) { n = FNEXT[n]; if (n && acts[n]) name = n }
    name = name || Object.keys(acts)[0]
    const d = acts[name] || {}, n = Math.max(1, d.frames | 0), fps = d.fps || 10, mv = f.move
    if (mv && mv.s != null) {
      const h = Math.max(0, Math.min(n - 1, d.hit != null ? d.hit : Math.floor((n - 1) / 2))), t = mv.t || 0, S = Math.max(1, mv.s), A = mv.a || 1
      let i
      if (t < S) i = Math.floor((t * h) / S)
      else if (t < S + A) i = A >= 20 && n > 2 ? Math.max(0, h - 1) + (Math.floor(((t - S) * fps) / 60) % Math.min(3, n - Math.max(0, h - 1))) : h
      else i = h + 1 + Math.floor(((t - S - A) * (n - h - 1)) / Math.max(1, mv.r || 1))
      return { action: name, i: Math.min(n - 1, i) }
    }
    const k = Math.floor(((f.at || 0) * fps) / 60), loop = d.loop != null ? !!d.loop : !!FLOOP[name]
    let i = loop ? k % n : Math.min(n - 1, k)
    if (name === 'walk' && f.walk < 0) i = n - 1 - i
    return { action: name, i }
  }

  // Позы запасного бойца в единицах механики (рост 100, ноги в 0, x вперёд, y вверх): таз hip, наклон lean
  // (градусы вперёд), голова head, стопы ff и bf (передняя и задняя), кулаки fh и bh; колени и локти по IK.
  const FPOSE = {
    stand: { hip: [0, 43], lean: 8, head: 0, ff: [19, 0], bf: [-19, 0], fh: [24, 74], bh: [12, 68] },
    crouch: { hip: [0, 27], lean: 16, head: 4, ff: [20, 0], bf: [-16, 0], fh: [26, 52], bh: [14, 46] },
    air: { hip: [0, 52], lean: 4, head: 0, ff: [14, 18], bf: [-10, 22], fh: [22, 80], bh: [10, 76] },
  }
  const KO = [
    { lean: -26, hip: [-7, 42], head: -18, fh: [4, 64], bh: [-10, 62] },
    { lean: -50, hip: [-12, 38], head: -20, ff: [16, 8], bf: [-4, 0], fh: [-4, 56], bh: [-18, 52] },
    { lean: -72, hip: [-18, 22], head: -14, ff: [22, 16], bf: [8, 8], fh: [-28, 34], bh: [-40, 30] },
    { lean: -90, hip: [-22, 8], head: -6, ff: [28, 12], bf: [26, 4], fh: [-44, 14], bh: [-58, 12] },
    { lean: -90, hip: [-22, 7], head: 0, ff: [30, 7], bf: [26, 2], fh: [-48, 6], bh: [-62, 6] },
  ]
  const FWALK = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    return { hip: [2, 43 - Math.abs(s) * 1.5], ff: [4 + 15 * c, Math.max(0, 7 * s)], bf: [-4 - 15 * c, Math.max(0, -7 * s)], fh: [24, 74 - Math.abs(s)], bh: [12 - 2 * c, 68] }
  })
  const FART = {
    idle: { fps: 7, loop: true, f: [{}, { hip: [0, 42], fh: [24, 75], bh: [12, 69] }, { hip: [0, 41], fh: [23, 74], bh: [11, 68] }, { hip: [0, 42], fh: [24, 75], bh: [12, 69] }] },
    walk: { fps: 10, loop: true, f: FWALK },
    jump: { fps: 8, base: 'air', f: [{ hip: [0, 50], ff: [12, 6], bf: [-12, 2], fh: [22, 84], bh: [8, 80] }, {}, { hip: [0, 54], ff: [16, 26], bf: [-4, 24] }, { ff: [12, 8], bf: [-14, 4] }] },
    crouch: { fps: 14, base: 'crouch', f: [{ hip: [0, 34], lean: 12 }, {}] },
    punch: { fps: 14, hit: 2, f: [{ fh: [16, 75], lean: 10 }, { fh: [34, 75], lean: 12, hip: [2, 43] }, { fh: [54, 75], bh: [8, 68], lean: 15, hip: [4, 43], ff: [20, 0] }, { fh: [32, 75], lean: 11, hip: [2, 43] }] },
    heavy: { fps: 14, hit: 2, f: [
      { lean: -2, bh: [-8, 72], fh: [20, 80], hip: [-2, 44] }, { lean: 8, bh: [18, 74], fh: [14, 74], hip: [3, 43], ff: [22, 0] },
      { lean: 20, bh: [60, 74], fh: [8, 68], hip: [8, 42], ff: [28, 0], bf: [-12, 0] }, { lean: 18, bh: [56, 74], fh: [8, 68], hip: [8, 42], ff: [28, 0], bf: [-12, 0] },
      { lean: 10, bh: [26, 72], hip: [3, 43], ff: [22, 0] }] },
    kick: { fps: 14, hit: 2, f: [
      { ff: [18, 34], lean: -4, hip: [0, 44], bf: [-6, 0], fh: [16, 78], bh: [2, 72] }, { ff: [42, 50], lean: -12, hip: [-1, 45], bf: [-6, 0], fh: [10, 80], bh: [-4, 74] },
      { ff: [64, 56], lean: -20, hip: [-2, 45], bf: [-8, 0], fh: [6, 82], bh: [-10, 74] }, { ff: [44, 48], lean: -12, hip: [-1, 45], bf: [-6, 0], fh: [10, 80], bh: [-4, 74] },
      { ff: [20, 20], lean: -2, bf: [-8, 0] }] },
    special: { fps: 12, hit: 2, f: [
      { fh: [-4, 52], bh: [-10, 56], lean: -6, hip: [-2, 42] }, { fh: [12, 60], bh: [8, 58], lean: 6 },
      { fh: [48, 64], bh: [44, 58], lean: 18, hip: [6, 41], ff: [27, 0], bf: [-16, 0] }, { fh: [47, 64], bh: [43, 58], lean: 17, hip: [6, 41], ff: [27, 0], bf: [-16, 0] },
      { fh: [26, 66], bh: [20, 62], lean: 10, hip: [3, 42] }] },
    hit: { fps: 12, f: [{ lean: -16, hip: [-4, 43], head: -12, fh: [12, 72], bh: [-2, 66] }, { lean: -26, hip: [-7, 42], head: -18, fh: [4, 64], bh: [-10, 62], ff: [14, 0] }, { lean: -12, hip: [-3, 43], head: -6, fh: [14, 72], bh: [2, 66] }] },
    block: { fps: 12, f: [{ lean: -2, hip: [-2, 43], fh: [18, 86], bh: [22, 76] }, { lean: -4, hip: [-3, 42], fh: [17, 85], bh: [21, 75] }] },
    ko: { fps: 10, f: KO },
    win: { fps: 6, loop: true, f: [{ hip: [0, 44], lean: 0, fh: [8, 114], bh: [-6, 50], ff: [10, 0], bf: [-12, 0] }, { hip: [0, 45], lean: 0, fh: [8, 117], bh: [-6, 51], ff: [10, 0], bf: [-12, 0] }] },
    crouchpunch: { fps: 14, hit: 2, base: 'crouch', f: [{ fh: [20, 50] }, { fh: [36, 48] }, { fh: [52, 46], lean: 20 }, { fh: [34, 48] }] },
    crouchkick: { fps: 14, hit: 2, base: 'crouch', f: [
      { hip: [0, 22], lean: 22, fh: [12, 30], bh: [2, 12], ff: [18, 6] }, { hip: [0, 22], lean: 24, fh: [10, 28], bh: [0, 10], ff: [40, 4] },
      { hip: [-2, 22], lean: 26, fh: [8, 26], bh: [-2, 8], ff: [68, 4] }, { hip: [0, 22], lean: 22, fh: [12, 30], bh: [2, 12], ff: [36, 4] }] },
    crouchheavy: { fps: 14, hit: 1, base: 'crouch', f: [{ fh: [14, 34], lean: 20 }, { hip: [3, 40], lean: 4, fh: [18, 108], bh: [10, 62], ff: [18, 0] }, { hip: [2, 36], lean: 8, fh: [20, 94] }] },
    crouchblock: { fps: 12, base: 'crouch', f: [{ fh: [18, 62], bh: [22, 52], lean: 6 }, { fh: [17, 61], bh: [21, 51], lean: 5 }] },
    jumppunch: { fps: 12, hit: 1, base: 'air', f: [{ fh: [18, 66] }, { fh: [46, 52], bh: [8, 70], lean: 14 }, { fh: [44, 54], bh: [8, 70], lean: 12 }] },
    jumpkick: { fps: 12, hit: 1, base: 'air', f: [{ ff: [22, 16], bf: [-8, 22] }, { ff: [50, -4], bf: [-6, 24], lean: -18, fh: [12, 84], bh: [-6, 78] }, { ff: [48, -2], bf: [-6, 24], lean: -16, fh: [12, 84], bh: [-6, 78] }] },
    jumpheavy: { fps: 12, hit: 1, base: 'air', f: [{ fh: [6, 90], bh: [0, 86], lean: -6 }, { fh: [40, 40], bh: [34, 46], lean: 22 }, { fh: [38, 42], bh: [32, 48], lean: 20 }] },
    rise: { fps: 12, hit: 1, base: 'crouch', f: [
      { hip: [0, 30], lean: 20, fh: [12, 30], bh: [4, 40] }, { hip: [2, 60], lean: 6, head: 6, ff: [12, 32], bf: [-4, 6], fh: [16, 112], bh: [6, 74] },
      { hip: [2, 62], lean: 4, head: 8, ff: [12, 34], bf: [-4, 10], fh: [12, 120], bh: [4, 76] }, { hip: [0, 54], lean: 2, ff: [12, 12], bf: [-10, 4], fh: [16, 98], bh: [4, 72] }] },
    rush: { fps: 12, hit: 1, f: [
      { hip: [0, 50], lean: -16, ff: [24, 44], bf: [-10, 20], fh: [14, 84], bh: [-8, 76] }, { hip: [0, 52], lean: -34, ff: [58, 56], bf: [-14, 30], fh: [8, 88], bh: [-16, 78] },
      { hip: [0, 52], lean: -32, ff: [56, 54], bf: [-12, 32], fh: [10, 88], bh: [-14, 78] }] },
    super: { fps: 16, hit: 2, f: [
      { fh: [16, 74], bh: [6, 68], lean: 6 }, { fh: [56, 76], bh: [10, 68], lean: 16, hip: [5, 42], ff: [26, 0] }, { bh: [58, 64], fh: [18, 72], lean: 18, hip: [6, 42], ff: [26, 0] },
      { fh: [58, 58], bh: [14, 70], lean: 18, hip: [6, 41], ff: [26, 0] }, { fh: [20, 114], bh: [8, 70], lean: 4, hip: [3, 52], ff: [14, 6], head: 6 }] },
  }
  const FACTS = {}
  Object.keys(FART).forEach((k) => { const a = FART[k]; FACTS[k] = { frames: a.f.length, fps: a.fps, loop: !!a.loop, hit: a.hit } })
  const fposeOf = (action, i) => { const a = FART[action] || FART.idle; return Object.assign({}, FPOSE[a.base || 'stand'], a.f[Math.min(i, a.f.length - 1)]) }
  // Кадр запасного бойца: 170 x 132 единиц, ноги в (85, 122).
  const FW = 170, FH = 132, FAX = 85, FAY = 122
  let fighterId = 0
  const fighterDir = (p) => p.slice(0, p.lastIndexOf('/') + 1)
  const fighterName = (p) => p.slice(p.lastIndexOf('/') + 1).replace(/\.json(?=[?#]|$).*$/i, '')
  // Описание бойца (JSON) в загрузчик сцены, за ним его кадры: полосы <имя>_<действие>.png рядом или лист sheet.
  function fighterLoad(scene, p) {
    const strips = (d) => {
      if (!d || !d.actions) return
      const list = d.sheet ? [fighterDir(p) + d.sheet] : Object.keys(d.actions).map((a) => fighterDir(p) + ((d.actions[a] || {}).file || fighterName(p) + '_' + a + '.png'))
      list.forEach((q) => { if (!scene.textures.exists(q)) scene.load.image(q, q) })
    }
    if (scene.cache.json.exists(p)) return strips(scene.cache.json.get(p))
    scene.load.json(p, p)
    scene.load.once('filecomplete-json-' + p, (key, type, data) => strips(data))
  }

  // Две кости от a к цели t длиной l1 и l2 (сустав сгибается в сторону bend): [сустав, конец].
  function ik2(a, t, l1, l2, bend) {
    const dx = t[0] - a[0], dy = t[1] - a[1], d0 = Math.hypot(dx, dy) || 1e-6
    const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, d0))
    const an = Math.atan2(dy, dx), b = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    return [[a[0] + Math.cos(an + bend * b) * l1, a[1] + Math.sin(an + bend * b) * l1], [a[0] + (dx / d0) * d, a[1] + (dy / d0) * d]]
  }
  // Боец позой p в x (холст), k пикселей на единицу, ноги в (ox, oy), ph 0..1 колышет ленту и хвост.
  // Вид o: color (кимоно), pants, skin, hair, hairStyle spiky | bald | long | bun, accent (пояс, лента), glove, boot, build slim | heavy, band, beard.
  function drawFighter(x, p, o, k, ox, oy, ph) {
    const B = o.build === 'heavy' ? 1.22 : 1, ink = o.ink || '#17121f', skin = o.skin || '#f1c39b', gi = o.color || '#ece6da', pants = o.pants || gi
    const acc = o.accent || '#d8343c', glove = o.glove || acc, boot = o.boot || '#2a2331', hair = o.hair || '#2a1d18', style = o.hairStyle || 'spiky'
    const R = Math.PI / 180, lean = p.lean * R, wave = Math.sin(ph * Math.PI * 2)
    const at = (q, l, a) => [q[0] + Math.sin(a) * l, q[1] + Math.cos(a) * l]
    const S = (q) => [ox + q[0] * k, oy - q[1] * k]
    const hip = p.hip, sh = at(hip, 25, lean), neck = at(hip, 30, lean), hl = lean + (p.head || 0) * R, head = at(neck, 10.5, hl)
    const nx = Math.cos(lean), ny = -Math.sin(lean)
    const path = (pts, close) => { x.beginPath(); pts.forEach((q, i) => { const s = S(q); if (i) x.lineTo(s[0], s[1]); else x.moveTo(s[0], s[1]) }); if (close) x.closePath() }
    const line = (pts, w, col, hi) => {
      x.lineCap = x.lineJoin = 'round'
      path(pts); x.strokeStyle = ink; x.lineWidth = (w + 3) * k; x.stroke()
      x.strokeStyle = col; x.lineWidth = w * k; x.stroke()
      if (hi === false) return
      x.save(); x.translate(-w * 0.14 * k, -w * 0.2 * k); path(pts); x.strokeStyle = shade(col, 0.16); x.lineWidth = w * 0.28 * k; x.stroke(); x.restore()
    }
    const dot = (q, r, col) => { const s = S(q); x.beginPath(); x.arc(s[0], s[1], r * k, 0, Math.PI * 2); x.fillStyle = col; x.fill(); x.lineWidth = 2.2 * k; x.strokeStyle = ink; x.stroke() }
    const back = (c) => shade(c, -0.24)
    function arm(hand, front) {
      const s0 = [sh[0] + (front ? 2 : -2) * nx, sh[1] + (front ? 2 : -2) * ny], [el, hd] = ik2(s0, hand, 17, 16, -1)
      const c = (v) => (front ? v : back(v))
      line([s0, el], 7.8 * B, c(gi)); line([el, hd], 6.2 * B, c(skin))
      dot(hd, 6 * B, c(glove))
      const s = S(hd); x.beginPath(); x.arc(s[0] - 1.6 * k, s[1] - 1.8 * k, 1.8 * B * k, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill()
    }
    function leg(foot, front) {
      const h0 = [hip[0] + (front ? 2.5 : -2.5) * nx, hip[1] + (front ? 2.5 : -2.5) * ny], [kn, an] = ik2(h0, foot, 25, 24, 1)
      const c = (v) => (front ? v : back(v))
      line([h0, kn], 11 * B, c(pants)); line([kn, an], 9.4 * B, c(pants))
      const dx = an[0] - kn[0], dy = an[1] - kn[1], l = Math.hypot(dx, dy) || 1, fx = -dy / l, fy = dx / l
      line([[an[0] - fx, an[1] - fy], [an[0] + fx * 7, an[1] + fy * 7]], 6.6 * B, c(boot), false)
    }
    // Хвост волос и концы ленты: сзади головы, колышутся.
    const ux = Math.sin(hl), uy = Math.cos(hl), fx = Math.cos(hl), fy = -Math.sin(hl)
    const H = (a, b) => [head[0] + fx * a + ux * b, head[1] + fy * a + uy * b]
    arm(p.bh, false)
    leg(p.bf, false)
    if (style === 'long') line([H(-6, 4), H(-14, 1 + wave), H(-21, -4 + wave * 2)], 5 * B, hair, false)
    if (o.band !== false) { line([H(-7, 5), H(-17, 4 + wave * 2), H(-24, 1 + wave * 3)], 1.8, acc, false); line([H(-7, 4), H(-15, 0 + wave), H(-21, -4 + wave * 2)], 1.6, shade(acc, -0.15), false) }
    line([sh, neck], 6.2 * B, skin, false)
    // Корпус: кимоно трапецией, свет сверху спереди, вырез.
    const tw = 11 * B, ww = 8.8 * B, top = at(sh, 2.5, lean)
    const pts = [[top[0] + nx * tw, top[1] + ny * tw], [top[0] - nx * (tw - 1), top[1] - ny * (tw - 1)], [hip[0] - nx * ww, hip[1] - ny * ww], [hip[0] + nx * ww, hip[1] + ny * ww]]
    const a = S(top), b = S(hip), g = x.createLinearGradient(a[0] - nx * tw * k, a[1], b[0] + nx * ww * k, b[1])
    g.addColorStop(0, shade(gi, 0.12)); g.addColorStop(1, shade(gi, -0.2))
    path(pts, true); x.fillStyle = g; x.fill(); x.lineWidth = 3 * k; x.strokeStyle = ink; x.lineJoin = 'round'; x.stroke()
    const v1 = [top[0] + nx * 3, top[1] + ny * 3], v2 = at([hip[0] + nx * 4, hip[1] + ny * 4], 13, lean), v3 = [top[0] + nx * (tw - 1.5), top[1] + ny * (tw - 1.5)]
    path([v1, v2, v3], true); x.fillStyle = skin; x.fill()
    path([v3, v2, [hip[0] + nx * 2, hip[1] + ny * 2]]); x.lineWidth = 1.6 * k; x.strokeStyle = shade(gi, -0.35); x.stroke()
    leg(p.ff, true)
    // Пояс с узлом.
    const bl = at(hip, 2.5, lean)
    line([[bl[0] - nx * (ww + 0.5), bl[1] - ny * (ww + 0.5)], [bl[0] + nx * (ww + 0.5), bl[1] + ny * (ww + 0.5)]], 3.4, acc, false)
    const knot = [bl[0] + nx * (ww - 1), bl[1] + ny * (ww - 1)]
    line([knot, [knot[0] + 1 - wave, knot[1] - 9]], 2, acc, false); line([knot, [knot[0] - 3 - wave, knot[1] - 8]], 2, shade(acc, -0.15), false)
    // Голова: лицо вперёд, волосы по стилю, лента на лбу.
    dot(head, 8.6 * B, skin)
    if (style === 'spiky' || style === 'long' || style === 'bun') {
      const cap = style === 'spiky' ? [H(7, 4), H(5, 9.5), H(-1, 13), H(-4, 10), H(-9, 13), H(-9, 7), H(-14, 7), H(-9, 2), H(-12, -2), H(-7, -2), H(-8, 3)] : [H(7, 4), H(5, 9), H(-2, 10.5), H(-8, 7), H(-9.5, 0), H(-7, -4), H(-6, 3)]
      path(cap, true); x.fillStyle = hair; x.fill(); x.lineWidth = 2 * k; x.strokeStyle = ink; x.stroke()
      if (style === 'bun') dot(H(-8, 8), 4, hair)
    } else { const s = S(H(-2, 5)); x.beginPath(); x.ellipse(s[0], s[1], 2.6 * k, 1.4 * k, -hl, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,.4)'; x.fill() }
    if (o.beard) { path([H(7, -2), H(4, -9), H(-3, -8), H(-5, -3)], true); x.fillStyle = hair; x.fill(); x.lineWidth = 1.6 * k; x.strokeStyle = ink; x.stroke() }
    if (o.band !== false) line([H(-8.4, 4.4), H(7.8, 3.6)], 2.6, acc, false)
    const e = S(H(4.6, 1)); x.beginPath(); x.ellipse(e[0], e[1], 1.9 * k, 1.3 * k, -hl, 0, Math.PI * 2); x.fillStyle = '#ffffff'; x.fill()
    const q = S(H(5.4, 0.9)); x.beginPath(); x.arc(q[0], q[1], 0.85 * k, 0, Math.PI * 2); x.fillStyle = ink; x.fill()
    path([H(2.6, 3.4), H(7.4, 2.3)]); x.lineWidth = 1.3 * k; x.strokeStyle = ink; x.stroke()
    arm(p.fh, true)
  }

  // ---------- Phaser ----------
  function addTex(scene, key, c) {
    if (scene.textures.exists(key)) return key
    scene.textures.addCanvas(key, c)
    return key
  }

  // Картинка в размер w x h: уменьшение ступенями по половине, иначе крупный спрайт в мелком
  // размере рябит (у текстур Phaser нет мип-уровней).
  function resample(src, w, h) {
    let cur = src, cw = src.naturalWidth || src.width, ch = src.naturalHeight || src.height
    while (cw / 2 >= w * 1.5 && ch / 2 >= h * 1.5) {
      const c = canvas(cw / 2, ch / 2), x = c.getContext('2d')
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
      x.drawImage(cur, 0, 0, c.width, c.height)
      cur = c; cw = c.width; ch = c.height
    }
    const out = canvas(w, h), x = out.getContext('2d')
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
    x.drawImage(cur, 0, 0, out.width, out.height)
    return out
  }
  const IMAGE_RE = /\.(png|jpe?g|webp|gif|svg)(?=[?#]|$)/i

  // A bare this.add.text without a font gets the font of the style, not the browser's Courier (13.12). One wrap per scene.
  function plainText(scene, lk) {
    const add = scene.add
    if (!add || !add.text) return
    if (add._golemText) { add._golemText = lk; return }
    const make = add.text
    add._golemText = lk
    add.text = function (x, y, s, o) { const st = o || {}; return make.call(this, x, y, s, st.fontFamily || st.font ? st : Object.assign({ fontFamily: this._golemText.font, fontStyle: String(this._golemText.weight || '') }, st)) }
  }

  let defaults = {}
  function look2d(scene, opts) {
    try { G.phaserCompat() } catch (_) {} // Phaser мог подгрузиться после набора (движок сам грузит phaser)
    opts = Object.assign({}, defaults, opts)
    const lk = lookOf(opts)
    G.looks.theme(lk, { vignette: opts.vignette !== false })
    const p = lk.palette, st = lk.style2d, pix = st === 'pixel'
    const W = scene.scale.width, H = scene.scale.height
    const u = pix ? Math.max(1, Math.round(opts.unit || artUnit(scene, lk))) : 1
    if (pix) lk.unit = u
    if (lk.retro && G.retro && G.retro.heroScale) lk.retroK = G.retro.heroScale(lk) * u
    const sk = st + '-' + lk.setting + (pix ? '-u' + u : '')
    // Деревья листом: вид сбоку, а при земле сверху (bg: 'floor') сверху в три четверти (04.12).
    const L = { look: lk, palette: p, scene, unit: u, flora: opts.flora === false ? false : opts.flora || (opts.bg === 'floor' ? 'top' : 'side') }
    const cam0 = scene.cameras && scene.cameras.main
    if (cam0) { cam0.setBackgroundColor(p.horizon); if (pix && cam0.setRoundPixels) cam0.setRoundPixels(true) }

    // tex('hero', { size, color, ears, helmet, weapon, w, h }): ключ готовой текстуры.
    L.tex = (kind, o) => {
      o = cssOpts(o || {})
      // Деревья, кусты, камни: спрайты с 3D (look2d-flora.js), когда лист загружен; иначе прежний рисунок.
      if (G.flora2d && !o._wave && FLORA[kind]) { const fk = G.flora2d.tex(L, kind, o); if (fk) return fk }
      const fk = kind
      if (kind === 'palm' || kind === 'dead') kind = 'tree'
      const key = 'golem:' + sk + ':' + kind + ':' + JSON.stringify(o)
      // Лист деревьев ещё грузится: пока рисунок, придёт лист — картинки с этим ключом сменятся сами (04.12).
      if (G.flora2d && G.flora2d.later && !o._wave && FLORA[fk]) G.flora2d.later(L, key, fk, o)
      return scene.textures.exists(key) ? key : addTex(scene, key, draw(kind, o, lk))
    }
    L.sprite = (x, y, kind, o) => scene.add.image(x, y, L.tex(kind, o))
    // img('assets/sprites/hero.png', { h: 64 } или { w }): ключ копии картинки игры нужного размера
    // (тело Phaser совпадает с ней); в пиксель-арте на сетке и в палитре набора. Без размера как есть.
    L.img = (key, o) => {
      o = o || {}
      if (!scene.textures.exists(key)) { warn('img ' + key, 'image not loaded: Golem.look2d.load(this, [path]) in preload()'); return key }
      const src = scene.textures.get(key).getSourceImage()
      const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height
      let w = o.w, h = o.h
      if (!w && !h) return pix ? L.pixelize(key, { w: sw }) : key
      if (!w) w = Math.max(1, Math.round((sw * h) / sh))
      if (!h) h = Math.max(1, Math.round((sh * w) / sw))
      if (pix) return L.pixelize(key, { w: Math.round(w), palette: o.palette, dither: o.dither })
      const out = key + ':img:' + Math.round(w) + 'x' + Math.round(h)
      return scene.textures.exists(out) ? out : addTex(scene, out, resample(src, w, h))
    }

    // Фон: небо неподвижно, слои двигаются медленнее камеры. drift: [vx, vy] сам едет (космос, вертикальный шутер).
    const layers = []
    // Свой фон (картинка игры): слой во всю высоту с параллаксом, повтор зеркалом без шва.
    L.backdrop = (key, o) => {
      o = o || {}
      const make = () => {
        const src = scene.textures.get(key).getSourceImage()
        const H2 = Math.round(H * 1.2), sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height
        const w = Math.max(1, Math.round((sw * H2) / sh))
        let c = resample(src, w, H2)
        if (pix) c = upscale(pixelize(c, { unit: u, w, palette: o.palette, dither: o.dither === undefined ? 0.25 : o.dither }, lk), u)
        const pair = canvas(c.width * 2, c.height), x = pair.getContext('2d')
        x.drawImage(c, 0, 0)
        x.save(); x.translate(c.width * 2, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); x.restore()
        const tk = addTex(scene, 'golem:bg:' + sk + ':' + key + ':' + W + 'x' + H, pair), y0 = -Math.round(H * 0.1)
        const depth = o.depth === undefined ? -1000 + layers.length : o.depth
        const imgs = [0, 1].map(() => scene.add.image(0, y0, tk).setOrigin(0, 0).setScrollFactor(0).setDepth(depth))
        layers.push({ imgs, k: o.k === undefined ? 0.25 : o.k, w: pair.width, y0 })
        return imgs
      }
      if (scene.textures.exists(key)) return make()
      // Не загрузили в preload: грузим сами, слой появится, как только файл придёт.
      if (scene.load && IMAGE_RE.test(key)) {
        scene.load.image(key, key)
        scene.load.once('filecomplete-image-' + key, make)
        scene.load.start()
      } else warn('backdrop ' + key, 'no such texture')
      return null
    }
    // Phaser 4 (новые игры): небо и вода из шума (look2d-noise.js), свет, эффекты, листы спрайтов; в 3.90 прежний вид.
    const nz = !pix && opts.noise !== false && G.noise2d && G.light2d && G.light2d.v4() ? G.noise2d : null
    if (typeof opts.bg === 'string' && opts.bg !== 'floor') L.backdrop(opts.bg)
    else if (opts.bg !== false) {
      const skyKey = addTex(scene, 'golem:sky:' + sk + ':' + W + 'x' + H + (nz ? ':n' : ''), pix ? pxSky(W, H, lk, u) : nz ? nz.sky(W, H, lk, sky(W, H, lk)) : sky(W, H, lk))
      scene.add.image(0, 0, skyKey).setOrigin(0, 0).setScrollFactor(0).setDepth(-1000)
      if (opts.bg === 'floor') {
        const key = addTex(scene, 'golem:floor:' + sk, pix ? floorPix(lk, u) : floorTile(lk))
        layers.push({ ts: scene.add.tileSprite(0, 0, W, H, key).setOrigin(0, 0).setScrollFactor(0).setDepth(-999), k: 1 })
      } else if (opts.layers !== false) { // layers: false — только небо (свой задний план у движка: genre-side-scenery.js)
        const defs = pix ? pxLayerDefs(lk).map((d, i) => [i + 1, d[0], d]) : [[1, 0.12], [2, 0.35]]
        if (lk.clouds) defs.unshift([0, 0.05])
        for (const [d, k, def] of defs) {
          const c = d === 0 ? (pix ? pxClouds(W, H, lk, u) : cloudsLayer(W, H, lk)) : pix ? pxLayer(W, H, lk, u, d, def) : layer(W, H, lk, d)
          const key = addTex(scene, 'golem:layer:' + sk + ':' + d + ':' + W + 'x' + H, c)
          const imgs = [0, 1].map(() => scene.add.image(0, c._y0 || 0, key).setOrigin(0, 0).setScrollFactor(0).setDepth(-990 + d))
          layers.push({ imgs, k, w: c.width, cloud: d === 0, y0: c._y0 || 0 })
        }
      }
    }
    const snap = (v) => (pix ? Math.round(v / u) * u : v)
    const drift = opts.drift || [0, 0]
    let air = null
    const airOf = () => air || (air = makeAir(scene, lk, pix ? u : 2, W, H, opts.air === undefined ? (pix ? AIR[lk.setting] : null) : opts.air))
    // Не пиксельные стили в Phaser 4: воздух рисует look2d-air.js (частицы мягкие, по сеттингу сами); здесь точки по сетке.
    if (opts.air !== false && (pix || (opts.air && !phaser4()))) airOf()
    const trees = [], waters = [], wind = { next: 3 + Math.random() * 4, front: null }
    let t = 0
    function onUpdate(time, delta) {
      const dt = (delta || 16) / 1000
      t += dt
      const cam = scene.cameras.main
      for (const l of layers) {
        const sx = cam.scrollX * l.k + t * (drift[0] * l.k + (l.cloud ? 8 : 0)), sy = cam.scrollY * l.k * 0.3 + t * drift[1] * l.k
        if (l.ts) { l.ts.tilePositionX = snap(cam.scrollX + t * drift[0]); l.ts.tilePositionY = snap(cam.scrollY + t * drift[1]); continue }
        const off = snap(((sx % l.w) + l.w) % l.w)
        l.imgs[0].x = -off; l.imgs[1].x = l.w - off
        l.imgs[0].y = l.imgs[1].y = l.y0 - snap(Math.max(-H * 0.1, Math.min(H * 0.1, sy)))
      }
      // Ветер: раз в 5-10 с порыв проходит по экрану слева направо, деревья качаются сильнее.
      if (trees.length) {
        if (wind.front === null && t > wind.next) wind.front = -W * 0.4
        if (wind.front !== null) { wind.front += W * 0.8 * dt; if (wind.front > W * 1.4) { wind.front = null; wind.next = t + 5 + Math.random() * 5 } }
      }
      for (let i = trees.length - 1; i >= 0; i--) {
        const tr = trees[i], img = tr.img
        if (!img.scene) { trees.splice(i, 1); continue }
        const sx = img.x - cam.scrollX * (img.scrollFactorX === undefined ? 1 : img.scrollFactorX)
        const windy = wind.front !== null && Math.abs(sx - wind.front) < W * 0.25
        if (windy && !tr.windy && tr.leafy) for (let k = 0; k < 3; k++) airOf().leaf(img.x + (Math.random() - 0.5) * (img.displayWidth || 60) * 0.6, img.y - (img.displayHeight || 100) * (0.5 + Math.random() * 0.35), tr.leaf)
        tr.windy = windy
        const key = (windy ? tr.gust : tr.calm)[Math.floor(t * (windy ? 8 : 4.5) + tr.ph) % 8]
        if (key !== tr.key) { img.setTexture(key); tr.key = key }
      }
      for (let i = waters.length - 1; i >= 0; i--) {
        const wt = waters[i]
        if (!wt.img.scene) { waters.splice(i, 1); continue }
        const f = Math.floor(t * 5 + wt.ph) % WF
        if (f !== wt.f) { wt.f = f; wt.img.setTexture(wt.key + '#' + f) }
      }
      if (air) air.update(dt, cam)
    }
    scene.events.on('update', onUpdate)
    scene.events.once('shutdown', () => scene.events.off('update', onUpdate))

    // tree(x, y, { kind: 'tree' | 'pine' | 'birch' | 'bush', size, color }): дерево ставится
    // основанием в (x, y); шапки листвы качаются волной, на порывах сильнее и роняют листья.
    L.tree = (x, y, o) => {
      o = Object.assign({}, o)
      // Спрайты с 3D (look2d-flora.js): кадры изгиба ветром; листа ещё нет — прежнее дерево, сменится, когда придёт.
      const fl = G.flora2d && FLORA[o.kind || 'tree'] ? G.flora2d.tree(L, x, y, Object.assign({ kind: 'tree' }, o)) : null
      if (fl) { if (fl.rec) trees.push(fl.rec); return fl.img }
      const fo = Object.assign({ kind: 'tree' }, o)
      const kind = STILL[o.kind] !== undefined ? o.kind : 'tree'
      delete o.kind
      // Размер шагом 16 единиц: деревья случайного размера делят кадры (16 текстур на вариант).
      for (const k of ['size', 'w', 'h']) if (o[k]) o[k] = Math.max(16, Math.round(o[k] / 16) * 16)
      const frames = (gust) => Array.from({ length: 8 }, (_, f) => L.tex(kind, Object.assign({}, o, { _wave: { f, gust: gust ? 1 : 0 } })))
      const calm = frames(false), gust = frames(true)
      const img = scene.add.image(x, y, calm[0]).setOrigin(0.5, 1)
      const leaf = o.color || (kind === 'birch' ? mix(p.leaf, '#d8e86a', 0.35) : p.leaf)
      const rec = { img, calm, gust, key: calm[0], ph: Math.random() * 8, windy: false, leafy: kind !== 'pine', leaf }
      trees.push(rec)
      if (G.flora2d && L.flora !== false && FLORA[fo.kind]) G.flora2d.remember(L, rec, fo)
      return img
    }
    // water(x, y, w, h, { kind: 'pond' | 'river' | 'sea' | 'pool', color }): вода с левым верхним
    // углом в (x, y), сама анимируется. По умолчанию pool сбоку (в виде сверху bg: 'floor' пруд).
    L.water = (x, y, w, h, o) => {
      o = o || {}
      const kind = WKINDS[o.kind] ? o.kind : opts.bg === 'floor' ? 'pond' : 'pool'
      const wn = opts.noise !== false && G.noise2d && G.light2d && G.light2d.v4() ? G.noise2d : null
      const key = 'golem:water:' + sk + ':' + kind + ':' + Math.round(w) + 'x' + Math.round(h) + ':' + (o.color || '') + ':' + (o.seed || '') + (wn ? ':n' : '')
      if (!scene.textures.exists(key + '#0')) waterFrames(kind, w, h, lk, u, pix, o).forEach((c, f, all) => addTex(scene, key + '#' + f, wn ? wn.water(c, { f, frames: all.length, unit: pix ? u : 1, seed: o.seed }) : c))
      const img = scene.add.image(x, y, key + '#0').setOrigin(0, 0).setDepth(o.depth === undefined ? -10 : o.depth)
      waters.push({ img, key, f: 0, ph: Math.random() * WF })
      return img
    }
    // glow(x, y, { color, r }): ореол источника света (лампа, факел, кристалл), режим сложения.
    L.glow = (x, y, o) => {
      o = o || {}
      const r = Math.round(o.r || 24), col = o.color || p.accent, key = 'golem:glow:' + sk + ':' + r + col
      if (!scene.textures.exists(key)) addTex(scene, key, glowArt(r, col, u, pix))
      return scene.add.image(x, y, key).setBlendMode(Phaser.BlendModes.ADD).setDepth(o.depth === undefined ? 5 : o.depth)
    }
    // pixelize(key, { width, w, palette, dither, smooth }): та же картинка на сетке и в палитре
    // стиля, новый ключ текстуры. width в художественных пикселях, w в единицах игры.
    L.pixelize = (key, o) => {
      o = o || {}
      const out = key + ':px:' + JSON.stringify(o)
      if (scene.textures.exists(out)) return out
      try {
        const art = pixelize(scene.textures.get(key).getSourceImage(), Object.assign({ unit: u }, o), lk)
        return addTex(scene, out, upscale(art, u))
      } catch (e) { warn('pixelize ' + key, e); return key }
    }
    L.pixelPalette = () => palOf(lk)

    // fighter(src, { scale | h, look, depth }): боец файтинга, картинка Phaser со своими sync(f, x, полY) и show(action, i, face).
    // src: 'assets/sprites/rin.json' (полосы rin_<действие>.png или лист sheet по описанию), само описание
    // { frameW, frameH, anchor, facing, actions, sheet, base }, вид запасного бойца кодом { color, accent, ... } или null.
    // scale: пикселей на единицу механики (рост бойца 100), h: рост на экране. Пока кадры грузятся и если их нет, рисует запасной.
    L.fighter = (src, o) => {
      o = o || {}
      const scale = o.scale || (o.h || 160) / 100
      const look = Object.assign({}, o.look, src && typeof src === 'object' && !src.actions ? src : null)
      const spr = scene.add.image(0, 0, '__DEFAULT').setDepth(o.depth === undefined ? 10 : o.depth)
      const shadow = scene.add.ellipse(0, 0, 58 * scale, 12 * scale, 0x000000, 0.3).setDepth(spr.depth - 1)
      spr.shadow = shadow
      spr.ready = false
      spr.once('destroy', () => shadow.destroy())
      function codeRig() {
        const W = Math.ceil(FW * scale), Hh = Math.ceil(FH * scale), key = 'golem:fighter:' + ++fighterId
        const paint = (x, action, i) => drawFighter(x, fposeOf(action, i), look, scale, FAX * scale, FAY * scale, i / FACTS[action].frames)
        const r = { acts: FACTS, ax: FAX / FW, ay: FAY / FH, face: 1, sc: pix ? u : 1, last: '' }
        if (pix) {
          r.tex = (action, i) => {
            const tk = key + ':' + action + ':' + i
            if (!scene.textures.exists(tk)) { const c = canvas(W, Hh); paint(c.getContext('2d'), action, i); addTex(scene, tk, pixelize(c, { unit: u, w: W, smooth: true }, lk)) }
            return [tk]
          }
        } else {
          const ct = scene.textures.createCanvas(key, W, Hh), x = ct.getContext()
          r.tex = (action, i) => {
            const id = action + ':' + i
            if (id !== r.last) { r.last = id; x.clearRect(0, 0, W, Hh); paint(x, action, i); ct.refresh() }
            return [key]
          }
        }
        return r
      }
      // Кадры игры: полоса на действие (кадры слева направо) или лист сеткой (row, col или start), в рост scale.
      function packRig(d, base) {
        const fw = +d.frameW, fh = +d.frameH
        if (!(fw > 0 && fh > 0) || !d.actions) return null
        const k = (100 * scale) / (+d.body || fh * 0.8), acts = {}, sheet = d.sheet ? base + d.sheet : null
        for (const name of Object.keys(d.actions)) {
          const a = d.actions[name] || {}, path = sheet || base + (a.file || d.name + '_' + name + '.png')
          if (!scene.textures.exists(path)) continue
          const img = scene.textures.get(path).getSourceImage(), n = Math.max(1, a.frames | 0)
          let strip = img
          if (sheet) {
            const cols = Math.max(1, Math.floor((img.naturalWidth || img.width) / fw)), s0 = a.start != null ? +a.start : (a.row || 0) * cols + (a.col || 0)
            strip = canvas(n * fw, fh)
            const sx = strip.getContext('2d')
            for (let i = 0; i < n; i++) { const j = s0 + i; sx.drawImage(img, (j % cols) * fw, Math.floor(j / cols) * fh, fw, fh, i * fw, 0, fw, fh) }
          }
          const tw = Math.max(n, Math.round(n * fw * k)), th = Math.max(1, Math.round(fh * k)), key = 'golem:fighter:' + path + ':' + name + ':' + tw + 'x' + th + (pix ? ':u' + u : '')
          if (!scene.textures.exists(key)) {
            let c = resample(strip, tw, th)
            if (pix) c = pixelize(c, { unit: u, w: tw, smooth: true }, lk)
            addTex(scene, key, c)
            const T = scene.textures.get(key), w1 = c.width / n
            for (let i = 0; i < n; i++) T.add(String(i), 0, Math.round(i * w1), 0, Math.max(1, Math.floor(w1)), c.height)
          }
          acts[name] = { frames: n, fps: +a.fps || 10, loop: a.loop, hit: a.hit, key }
        }
        if (!Object.keys(acts).length) return null
        const an = d.anchor || [fw / 2, fh]
        return { acts, ax: an[0] / fw, ay: an[1] / fh, face: d.facing === 'left' ? -1 : 1, sc: pix ? u : 1, tex: (action, i) => [acts[action].key, String(i)] }
      }
      let rig = codeRig()
      spr.setScale(rig.sc)
      const use = (d, base) => {
        try { const r = packRig(d, base); if (r) { rig = r; spr.ready = true; spr.setScale(r.sc); return true } } catch (e) { warn('fighter', e) }
        return false
      }
      if (typeof src === 'string') {
        const ok = () => { const d = scene.cache.json.get(src); return !!d && use(Object.assign({ name: fighterName(src) }, d), fighterDir(src)) }
        if (!ok() && scene.load) {
          fighterLoad(scene, src)
          scene.load.once('complete', () => { if (spr.scene && !ok()) warn('fighter ' + src, 'no frames, drawing a fallback fighter') })
          if (!scene.load.isLoading()) scene.load.start()
        }
      } else if (src && src.actions) use(Object.assign({ name: 'fighter' }, src), src.base || '')
      spr.show = (action, i, face) => {
        const flip = (face || 1) !== rig.face, t = rig.tex(rig.acts[action] ? action : Object.keys(rig.acts)[0], i | 0)
        if (spr.texture.key !== t[0] || (t[1] !== undefined && spr.frame.name !== t[1])) spr.setTexture(t[0], t[1])
        spr.setFlipX(flip).setOrigin(flip ? 1 - rig.ax : rig.ax, rig.ay)
        return spr
      }
      // sync(f, x, полY): боец механики (Golem.mech.fighter: fight.p[i]) в точке x на полу полY, кадр по его состоянию.
      spr.sync = (f, sx, floorY) => {
        const fr = fighterFrame(rig.acts, f), y = floorY - (f.y || 0) * scale
        spr.x = pix ? Math.round(sx / u) * u : sx
        spr.y = pix ? Math.round(y / u) * u : y
        spr.show(fr.action, fr.i, f.face)
        const air = Math.min(1, (f.y || 0) / 160)
        shadow.setPosition(spr.x, floorY).setScale(1 - air * 0.5).setAlpha(1 - air * 0.6)
        return spr
      }
      spr.actions = () => Object.keys(rig.acts)
      return spr
    }

    L.fx = makeFx(scene, L, lk)
    // text(x, y, 'Счёт', { size, color }): надпись шрифтом стиля, с обводкой или свечением.
    plainText(scene, lk)
    L.text = (x, y, s, o) => scene.add.text(x, y, String(s), textStyle(lk, o || {})).setOrigin(0.5)
    L.textStyle = (o) => textStyle(lk, o || {})
    // panel(x, y, w, h): плашка интерфейса в стиле (по центру x, y).
    L.panel = (x, y, w, h) => {
      const g = scene.add.graphics(), ink = Phaser.Display.Color.HexStringToColor(p.ink).color
      const fill = Phaser.Display.Color.HexStringToColor(lk.ui === 'glow' ? '#08061a' : lk.ui === 'block' ? mix(p.ink, p.sky, 0.25) : '#fffaf0').color
      const r = lk.ui === 'block' ? 0 : lk.ui === 'clean' ? 14 : 20
      if (lk.ui !== 'clean') g.fillStyle(ink, lk.ui === 'glow' ? 0 : 1).fillRoundedRect(x - w / 2 + (lk.ui === 'block' ? 6 : 0), y - h / 2 + 6, w, h, r)
      g.fillStyle(fill, lk.ui === 'glow' ? 0.88 : 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, r)
      g.lineStyle(lk.ui === 'glow' ? 2 : 4, lk.ui === 'glow' ? Phaser.Display.Color.HexStringToColor(p.accent).color : lk.ui === 'block' ? 0xffffff : ink, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, r)
      return g
    }
    // Сочный отклик (juice2d.js, его ставит этот файл): L.juice тот же, что в 3D, место это x, y.
    if (G.juice2d && !L.juice) { try { L.juice = G.juice2d(L) } catch (e) { warn('juice', e) } }
    // Ретро: проход камеры (сетка, палитра), цвета спрайтов, поворот 8 бит (look-retro.js).
    if (lk.retro && !G.retro) retroScript()
    if (lk.retro && G.retro && !L.retro) { try { G.retro.attach(scene, L, opts) } catch (e) { warn('retro', e) } }
    extrasOn(scene, L, opts)
    return L
  }

  // Phaser 4: свет с рельефом (look2d-light.js), эффекты стиля (look2d-post.js), шум (look2d-noise.js). Файлы ставятся
  // рядом с этим (ниже); пришли позже сцены (движок грузит набор сам) — догоняют её. Без них и в Phaser 3.90 те же
  // вызовы L.light, L.post, L.noise ничего не делают.
  const live = []
  function extrasOn(scene, L, opts) {
    // Пока модуль не пришёл и в Phaser 3.90 (модулей нет): те же вызовы, ничего не делают.
    if (!L.light) L.light = { on: false, lamp: () => ({ follow() { return this }, remove() {} }), flash() {}, lit: (g) => g, unlit: (g) => g, ambient() {}, normal() {} }
    if (!L.post) {
      L.post = {
        on: false, fx: {}, shadow: () => null, halo: () => null, reveal: () => Promise.resolve(), ripple: () => null, heat: () => null, daytime: () => null, tilt: () => null,
        outline: () => null, shine: () => null, shockwave: () => null, lift: (obj) => obj, sun: () => ({}),
        dissolve: (obj, o) => { if (obj && obj.scene && !(o && (o.back || o.keep))) obj.destroy(); return Promise.resolve() },
        wipe: (o, mid) => { const m = typeof o === 'function' ? o : mid || (o && o.mid); try { if (m) m() } catch (e) { warn('wipe mid', e) } return Promise.resolve() },
      }
    }
    if (!L.noise) L.noise = { on: false, grain: (k) => k, fire: () => null }
    // Готовые картинки (look2d-props.js, 03.12.2026): машины, постройки, предметы, люди. Пока модуля нет и в Phaser 3.90 — рисунки L.tex.
    if (!L.car) {
      L.car = (kind, o) => L.tex('block', { w: (o && (o.len || o.size)) || 90, h: ((o && (o.len || o.size)) || 90) * 0.5, color: o && o.color })
      L.house = (name, o) => L.tex('block', { w: ((o && (o.h || o.size)) || 160) * 0.8, h: (o && (o.h || o.size)) || 160 })
      L.item = (name, o) => L.tex('gem', { size: (o && o.size) || 48 })
      L.person = (x, y, name, o) => { const s = scene.add.sprite(x, y, L.tex(name === 'Human' || !name ? 'hero' : 'enemy', { size: (o && o.h) || 64 })).setOrigin(0.5, 1); s.act = () => s; s.face = () => s; s.ready = Promise.resolve(false); return s }
    }
    if (G.props2d && !L._props) { L._props = true; try { G.props2d.attach(scene, L, opts) } catch (e) { warn('props', e) } }
    // Живые лица (look2d-face.js) и воздух: погода, частицы фона, трава (look2d-air.js), 03.12.2026. Пока нет — ничего.
    if (!L.face) L.face = () => null
    if (!L.air) L.air = { on: false, weather: () => null, ambient: () => null, grass: () => null, stop() {} }
    const mods = [['light', 'light2d'], ['post', 'post2d'], ['noise', 'noise2d'], ['face', 'face2d'], ['air', 'air2d']]
    for (const [name, mod] of mods) {
      const M = G[mod]
      if (!L['_' + name] && M && M.attach) {
        L['_' + name] = true
        try { L[name] = M.attach(scene, L, opts) || M.OFF } catch (e) { warn(name, e); L[name] = M.OFF }
      } else if (!L[name]) L[name] = M ? M.OFF : { on: false }
    }
    if ((mods.some(([n]) => !L['_' + n]) || !L._props) && !live.some((e) => e.L === L)) {
      live.push({ scene, L, opts })
      scene.events.once('shutdown', () => { const i = live.findIndex((e) => e.L === L); if (i >= 0) live.splice(i, 1) })
    }
  }

  // Плитка пола для вида сверху: основа, пятна, травинки или рябь, без шва.
  function floorTile(lk) {
    const S = 128, c = canvas(S, S), x = c.getContext('2d'), p = lk.palette, r = rngOf(5), g = p.ground
    x.fillStyle = g; x.fillRect(0, 0, S, S)
    for (let i = 0; i < 18; i++) {
      const cx = r() * S, cy = r() * S, rr = 10 + r() * 22, col = r() < 0.5 ? shade(g, 0.08) : shade(g, -0.08)
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { const gr = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, rr); gr.addColorStop(0, col); gr.addColorStop(1, G.looks.rgba(col, 0)); x.fillStyle = gr; x.fillRect(cx + dx - rr, cy + dy - rr, rr * 2, rr * 2) }
    }
    x.strokeStyle = shade(g, lk.night ? 0.2 : -0.15); x.lineWidth = 1.5
    if (lk.night) { x.strokeStyle = mix(g, p.accent, 0.4); x.strokeRect(0.5, 0.5, S - 1, S - 1) } else for (let i = 0; i < 40; i++) { const px = r() * S, py = r() * S; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - 3 - r() * 3); x.stroke() }
    return c
  }

  function cloudsLayer(W, H, lk) {
    const LW = Math.max(1024, Math.round(W * 1.6)), c = canvas(LW, H), x = c.getContext('2d'), rnd = rngOf(21)
    for (let i = 0; i < 6; i++) {
      const cw = 110 + rnd() * 90, img = draw('cloud', { w: cw, h: cw * 0.42 }, lk), cx = (i / 6) * LW + rnd() * 60, cy = H * (0.06 + rnd() * 0.22)
      for (const o of [0, LW, -LW]) x.drawImage(img, cx + o, cy)
    }
    return c
  }

  function textStyle(lk, o) {
    const p = lk.palette, size = o.size || 28
    const s = { fontFamily: lk.font, fontSize: size + 'px', fontStyle: String(lk.weight), color: o.color || '#ffffff', align: 'center' }
    if (lk.ui === 'glow') return { ...s, shadow: { offsetX: 0, offsetY: 0, color: o.color || p.accent, blur: size * 0.45, fill: true, stroke: true }, stroke: o.color || p.accent, strokeThickness: 1 }
    if (lk.ui === 'clean') return { ...s, color: o.color || '#23262e' }
    if (lk.ui === 'block') return { ...s, stroke: p.ink, strokeThickness: Math.max(3, size * 0.16), shadow: { offsetX: 3, offsetY: 3, color: p.ink, blur: 0, fill: true, stroke: true } }
    return { ...s, stroke: p.ink, strokeThickness: Math.max(3, size * 0.2), shadow: { offsetX: 0, offsetY: Math.max(2, size * 0.1), color: p.ink, blur: 0, fill: true, stroke: true } }
  }

  // ---------- отклик ----------
  // Кольцо в 1 художественный пиксель толщиной (пиксель-арт).
  function ringArt(r, u) {
    const S = r * 2 + 1, R = raster(S, S)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (Math.abs(Math.hypot(x - r, y - r) - r + 0.3) < 0.62) R.set(x, y, [255, 255, 255])
    return upscale(R.done(), u)
  }
  function makeFx(scene, L, lk) {
    const p = lk.palette, pix = lk.style2d === 'pixel', u = L.unit || 1, sfx = pix ? ':px' + u : ''
    const dotKey = 'golem:fx:dot' + sfx, sparkKey = 'golem:fx:spark' + sfx, sqKey = 'golem:fx:sq' + sfx, ringKey = 'golem:fx:ring'
    if (!scene.textures.exists(dotKey)) {
      if (pix) {
        // Пиксель-арт: частицы квадратиками и крестиками в художественных пикселях, без масштаба.
        const cells = (w, h, list) => { const R = raster(w, h); for (const [x, y] of list) R.set(x, y, [255, 255, 255]); return upscale(R.done(), u) }
        scene.textures.addCanvas(dotKey, cells(2, 2, [[0, 0], [1, 0], [0, 1], [1, 1]]))
        scene.textures.addCanvas(sparkKey, cells(3, 3, [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]))
        scene.textures.addCanvas(sqKey, cells(2, 1, [[0, 0], [1, 0]]))
      } else {
        const d = canvas(32, 32), x = d.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16)
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)')
        x.fillStyle = g; x.fillRect(0, 0, 32, 32); scene.textures.addCanvas(dotKey, d)
        const s = canvas(32, 32), y = s.getContext('2d')
        y.fillStyle = '#ffffff'; y.beginPath(); y.moveTo(16, 0); y.lineTo(19, 13); y.lineTo(32, 16); y.lineTo(19, 19); y.lineTo(16, 32); y.lineTo(13, 19); y.lineTo(0, 16); y.lineTo(13, 13); y.closePath(); y.fill()
        scene.textures.addCanvas(sparkKey, s)
        const q = canvas(10, 6), z = q.getContext('2d'); z.fillStyle = '#ffffff'; z.fillRect(0, 0, 10, 6); scene.textures.addCanvas(sqKey, q)
      }
    }
    if (!pix && !scene.textures.exists(ringKey)) { const r = canvas(64, 64), w = r.getContext('2d'); w.strokeStyle = '#ffffff'; w.lineWidth = 5; w.beginPath(); w.arc(32, 32, 28, 0, 7); w.stroke(); scene.textures.addCanvas(ringKey, r) }
    // Число 0xffdd55, как в Phaser, — уже цвет; строку разбирает Phaser (разбор 07.12.2026).
    const hex = (c) => (typeof c === 'number' && isFinite(c) ? c : Phaser.Display.Color.HexStringToColor(css(c)).color)
    const cur = { colors: [0xffffff] }
    const add = lk.night ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL
    const emitter = (key, cfg) => {
      if (pix) cfg = Object.assign({}, cfg, { scale: 1, rotate: 0 })
      const e = scene.add.particles(0, 0, key, { emitting: false, tint: { onEmit: () => cur.colors[Math.floor(Math.random() * cur.colors.length)] }, blendMode: add, ...cfg })
      e.setDepth(900)
      return e
    }
    const em = {}
    const get = (name) => em[name] || (em[name] = emitter(...FX[name]))
    const FX = {
      spark: [sparkKey, { speed: { min: 120, max: 320 }, lifespan: { min: 250, max: 450 }, scale: { start: 0.7, end: 0 }, rotate: { min: 0, max: 90 } }],
      star: [sparkKey, { speed: { min: 60, max: 180 }, gravityY: -120, lifespan: { min: 400, max: 700 }, scale: { start: 0.6, end: 0 } }],
      dust: [dotKey, { speed: { min: 30, max: 90 }, angle: { min: 190, max: 350 }, lifespan: { min: 250, max: 450 }, scale: { start: 0.35, end: 0.75 }, alpha: { start: 0.55, end: 0 } }],
      fire: [dotKey, { speed: { min: 80, max: 300 }, lifespan: { min: 300, max: 700 }, scale: { start: 1.1, end: 0 }, alpha: { start: 1, end: 0 } }],
      confetti: [sqKey, { speed: { min: 150, max: 420 }, angle: { min: 220, max: 320 }, gravityY: 600, lifespan: { min: 900, max: 1600 }, rotate: { start: 0, end: 540 }, scale: { start: 1.2, end: 0.8 } }],
    }
    function burst(x, y, o) {
      o = o || {}
      cur.colors = [].concat(o.colors || o.color || '#ffffff').map(hex)
      get(o.kind || 'spark').explode(o.count || 14, x, y)
    }
    function ring(x, y, o) {
      o = o || {}
      if (pix) {
        // Три кольца растущего радиуса по очереди: без дробного масштаба пикселей.
        const keys = [0.4, 0.7, 1].map((k) => { const r = Math.max(2, Math.round(((o.size || 80) * k) / 2 / u)), key = 'golem:fx:ring:' + u + ':' + r; if (!scene.textures.exists(key)) scene.textures.addCanvas(key, ringArt(r, u)); return key })
        const img = scene.add.image(x, y, keys[0]).setDepth(899).setTint(hex(o.color || '#ffffff')).setBlendMode(add), step = (o.life || 320) / 3
        scene.time.delayedCall(step, () => { if (img.scene) img.setTexture(keys[1]).setAlpha(0.8) })
        scene.time.delayedCall(step * 2, () => { if (img.scene) img.setTexture(keys[2]).setAlpha(0.5) })
        scene.time.delayedCall(step * 3, () => { if (img.scene) img.destroy() })
        return
      }
      const r = scene.add.image(x, y, ringKey).setDepth(899).setScale(0.1).setTint(hex(o.color || '#ffffff')).setBlendMode(add)
      scene.tweens.add({ targets: r, scale: (o.size || 80) / 64, alpha: 0, duration: o.life || 320, ease: 'Quad.out', onComplete: () => r.destroy() })
    }
    function shake(amount, ms) { scene.cameras.main.shake(ms || 180, amount === undefined ? 0.008 : amount) }
    function text(x, y, s, o) {
      o = o || {}
      const t = scene.add.text(x, y, String(s), textStyle(lk, { size: o.size || 24, color: o.color || p.gold })).setOrigin(0.5).setDepth(950).setScale(0.4)
      scene.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Back.out' })
      scene.tweens.add({ targets: t, y: y - 46, alpha: 0, delay: 250, duration: 650, ease: 'Quad.in', onComplete: () => t.destroy() })
      return t
    }
    function flash(sprite, ms) {
      if (!sprite || !sprite.setTintFill) return
      sprite.setTintFill(0xffffff)
      scene.time.delayedCall(ms || 90, () => sprite.active && sprite.clearTint())
    }
    // Сжатие и растяжение. У спрайта с подвижным телом Arcade только по ширине: высота тела
    // в Phaser идёт за масштабом, и тело оторвалось бы от земли.
    function squash(sprite, amount) {
      if (!sprite || !sprite.scene) return
      const a = amount === undefined ? 0.25 : amount, bx = sprite.getData('golemSx') || sprite.scaleX, by = sprite.getData('golemSy') || sprite.scaleY
      const dyn = !!(sprite.body && sprite.body.physicsType === 0)
      sprite.setData('golemSx', bx); sprite.setData('golemSy', by)
      const prev = sprite.getData('golemSq')
      if (prev) prev.stop()
      sprite.setScale(bx * (1 + a * 0.6), dyn ? by : by * (1 - a))
      sprite.setData('golemSq', scene.tweens.add({ targets: sprite, scaleX: bx, scaleY: by, duration: 260, ease: 'Back.out' }))
    }
    const sound = (name, o) => { if (!o || o.sound !== false) G.sound.play(name) }
    return {
      burst, ring, shake, text, flash, squash,
      hit(x, y, o) { o = o || {}; burst(x, y, { colors: ['#ffffff', o.color || p.accent], count: 14 }); ring(x, y, { size: 70 }); shake(o.shake === undefined ? 0.006 : o.shake, 140); sound('hit', o) },
      pickup(x, y, o) { o = o || {}; burst(x, y, { kind: 'star', colors: [o.color || p.gold, '#ffffff'], count: 10 }); ring(x, y, { color: o.color || p.gold, size: 54 }); sound('coin', o) },
      dust(x, y, o) { o = o || {}; burst(x, y, { kind: 'dust', color: o.color || mix(p.path, '#ffffff', 0.5), count: 5 }) },
      boom(x, y, o) { o = o || {}; burst(x, y, { kind: 'fire', colors: ['#fff3b0', p.accent, p.danger], count: 26 }); burst(x, y, { colors: ['#ffffff'], count: 10 }); ring(x, y, { color: p.accent, size: 150, life: 420 }); shake(o.shake === undefined ? 0.014 : o.shake, 300); sound('explode', o) },
      confetti(x, y, o) { burst(x, y, { kind: 'confetti', colors: [p.accent, p.danger, p.gold, p.leaf, '#ffffff'], count: 46 }); sound('win', o) },
    }
  }

  const api = function (scene, opts) {
    try { return look2d(scene, opts) } catch (e) { warn('', e); throw e }
  }
  const lkOf = (o) => (o && o.palette ? o : lookOf(o || {}))
  api.draw = (kind, o, lkOrOpts) => draw(kind, o, lkOrOpts && lkOrOpts.palette ? lkOrOpts : lkOrOpts ? lookOf(lkOrOpts) : null)
  api.sky = (W, H, o) => { const lk = lkOf(o); return lk.style2d === 'pixel' ? pxSky(W, H, lk, unitOf(o || {}, lk)) : sky(W, H, lk) }
  // Без Phaser: pixelize(картинка или холст, { width, palette, dither, smooth, style, setting }) -> холст в пикселях.
  api.pixelize = (src, o) => pixelize(src, o, lkOf(Object.assign({ style: 'pixel' }, o)))
  api.water = (kind, w, h, o) => { const lk = lkOf(o); return waterFrames(WKINDS[kind] ? kind : 'pond', w, h, lk, unitOf(o || {}, lk), lk.style2d === 'pixel', o || {}) }
  api.kinds = Object.keys(KINDS)
  // load(scene, ['assets/sprites/hero.png', ...]) в preload(): картинки игры, ключ текстуры = путь.
  api.load = (scene, paths) => {
    if (scene.load.setCORS) scene.load.setCORS('anonymous')
    for (const p of [].concat(paths || [])) {
      if (typeof p !== 'string' || scene.textures.exists(p)) continue
      if (/\.svg(?=[?#]|$)/i.test(p)) scene.load.svg(p, p)
      else if (IMAGE_RE.test(p)) scene.load.image(p, p)
      else if (/\.json(?=[?#]|$)/i.test(p)) fighterLoad(scene, p)
    }
    return scene
  }
  // Боец файтинга без Phaser: кадр по состоянию, действия запасного бойца, его кадр на холсте (scale пикселей на единицу).
  api.fighterFrame = fighterFrame
  api.fighterActions = FACTS
  api.fighterArt = (action, i, look, scale) => {
    const k = scale || 1.6, c = canvas(FW * k, FH * k)
    drawFighter(c.getContext('2d'), fposeOf(FART[action] ? action : 'idle', i | 0), look || {}, k, FAX * k, FAY * k, (i | 0) / (FACTS[action] || FACTS.idle).frames)
    return c
  }
  api.fighterAnchor = [FAX, FAY, FW, FH]
  // use({ style, setting }) в начале скрипта: тема экранов сразу (стартовый экран идёт до Phaser),
  // потом в create() хватит Golem.look2d(this).
  api.use = (o) => {
    defaults = Object.assign({}, o)
    G.looks.theme(lookOf(defaults), { vignette: defaults.vignette !== false })
    // Ретро: стиль игры с первого экрана меню (look-retro.js). Его подключает тег игры ретро-стиля; забыли тег: ставим сами.
    if (lookOf(defaults).retro) retroScript()
    if (G.retro) { try { G.retro.use(lookOf(defaults), defaults) } catch (e) { warn('retro', e) } }
    return lookOf(defaults)
  }
  G.look2d = api
  // look-retro.js грузится только играм ретро-стилей (Дима 24.11): свой тег скрипта сразу после look2d.js. Нет тега:
  // use() ставит его из этой же папки (запасной путь: Golem.retro.phaser в том же скрипте ещё не будет).
  const ownSrc = (() => { try { const me = doc && doc.currentScript; return me && /look2d\.js(?=[?#]|$)/.test(me.src || '') ? me.src : '' } catch (_) { return '' } })()
  let retroAsked = false
  function retroScript() {
    if (G.retro || retroAsked || !ownSrc || !doc) return
    retroAsked = true
    warn('retro', 'the retro-style game has no look-retro.js tag: adding it myself')
    try {
      const src = ownSrc.replace(/look2d\.js(?=[?#]|$)/, 'look-retro.js'), cs = doc.currentScript
      if (doc.readyState === 'loading' && cs && !cs.async && !cs.defer && cs.type !== 'module') doc.write('<script src="' + src + '"><\/script>')
      else { const el = doc.createElement('script'); el.src = src; (doc.head || doc.documentElement).appendChild(el) }
    } catch (e) { warn('look-retro.js', e) }
  }
  // Phaser 4 (или Phaser ещё не загружен): свет, эффекты, шум и листы спрайтов из этой же папки сразу за файлом.
  // Игры на Phaser 3.90 их не грузят: прежний вид. extras(): то же обещанием (движок грузит набор сам).
  const EXTRAS = [['look2d-light.js', 'light2d'], ['look2d-post.js', 'post2d'], ['look2d-noise.js', 'noise2d'], ['look2d-sprites.js', 'sprites2d'], ['look2d-flora.js', 'flora2d'], ['look2d-props.js', 'props2d'], ['look2d-face.js', 'face2d'], ['look2d-air.js', 'air2d']]
  const phaser4 = () => { const P = root.Phaser; return !P || !!P.TintModes }
  api.__catchUp = () => { for (const e of live.slice()) { try { if (e.scene.sys && e.scene.sys.settings && e.scene.sys.settings.status < 9) extrasOn(e.scene, e.L, e.opts) } catch (_) {} } }
  api.extras = () => {
    if (!ownSrc || !doc || !phaser4()) return Promise.resolve()
    return Promise.all(EXTRAS.filter(([, g]) => !G[g]).map(([f]) => new Promise((ok) => {
      const s = doc.createElement('script'); s.src = ownSrc.replace(/look2d\.js(?=[?#]|$)/, f); s.onload = s.onerror = () => ok(); (doc.head || doc.documentElement).appendChild(s)
    })))
  }
  try {
    const me = doc && doc.currentScript
    if (ownSrc && phaser4() && me && doc.readyState === 'loading' && !me.async && !me.defer) for (const [f, g] of EXTRAS) { if (!G[g]) doc.write('<script src="' + ownSrc.replace(/look2d\.js(?=[?#]|$)/, f) + '"><\/script>') }
    else if (ownSrc && phaser4()) api.extras()
  } catch (e) { warn('extras', e) }
  // juice2d.js из этой же папки сразу за файлом (как audio.js у набора): L.juice есть в каждой сцене.
  try {
    const me = doc && doc.currentScript
    const src = !G.juice2d && me && /look2d\.js(?=[?#]|$)/.test(me.src || '') ? me.src.replace(/look2d\.js(?=[?#]|$)/, 'juice2d.js') : ''
    if (src && doc.readyState === 'loading' && !me.async && !me.defer) doc.write('<script src="' + src + '"><\/script>')
    else if (src) { const s = doc.createElement('script'); s.src = src; (doc.head || doc.documentElement).appendChild(s) }
  } catch (e) { warn('juice2d.js', e) }
})(typeof window !== 'undefined' ? window : this)
