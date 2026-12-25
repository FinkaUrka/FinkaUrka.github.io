/*
 * look2d-iso.js: изометрическая карта 2.5D для 2D-игр на Phaser (3 и 4), как карты игр про выживание в городе:
 * земля одной картинкой из бесшовных текстур, дороги по сетке (повороты и перекрёстки стыкуются сами), здания на
 * пятне клеток, деревья и обломки россыпью, порядок по глубине, клик по зданию и клетке, масштаб и перетаскивание.
 * Обычный скрипт после golem-kit.js, phaser.min.js и look2d.js, ставит Golem.iso2d. Лист из нескольких зданий с именами
 * режет сам, без имён look2d-ui.js (Golem.ui2d.findBlobs): тогда ставить и его.
 * Дима 11.12.2026 (разбор треда sadr.msk): дома рисовались по одному, каждый со своей камерой, земли и дорог между
 * ними не было.
 *
 * Приём земли: текстура «вид сверху» рисуется на холст клетками S x S, картинка поворачивается на 45° и сжимается по
 * высоте вдвое (как пол движка RPG, genre-rpg-view.js). Дороги рисуются на том же холсте по клеткам, поэтому после
 * поворота они изометрические и сходятся без швов.
 *
 *   preload() { Golem.iso2d.load(this, { materials: { grass: 'assets/textures/grass_basecolor.jpg' },
 *                                        images: ['assets/sprites/tavern.png', 'assets/sprites/houses-1.png'] }) }
 *   create() {
 *     const M = Golem.iso2d(this, { cols: 30, rows: 30, tile: 96, ground: 'grass', seed: 3, era: 'now', look: 'grim',
 *                                   materials: { grass: 'assets/textures/grass_basecolor.jpg' } })
 *     M.patch('dirt', [[4, 5], [5, 5], [5, 6]])          // пятна другой земли с мягким краем
 *     M.road([[0, 8], [20, 8], [20, 29]])                 // дорога по клеткам: отрезки по осям сетки
 *     M.road([[12, 0], [12, 8]], { kind: 'dirt' })        // примыкание к первой: перекрёсток сам
 *     M.sheet('assets/sprites/houses-1.png', ['inn', 'forge', 'barn', 'well'])   // лист зданий → кадры по именам
 *     M.building('assets/sprites/houses-1.png', 3, 3, { frame: 'inn', w: 2, h: 2, onClick: () => openInn() })
 *     M.building(M.house('hut', 1, 1, { roofColor: '#6e5a33' }), 9, 9)   // дом кодом, пока нет картинки
 *     M.scatter(['tree'], { count: 60 })                  // ключи текстур на свободных клетках
 *     M.camera({ zoom: [0.5, 2], center: [15, 15] })     // перетаскивание, колесо, два пальца
 *     M.onCell((c) => walkTo(c.x, c.y))                  // касание без перетаскивания, мимо зданий
 *     // герой и враги: M.place(sprite, x, y) каждый кадр (клетки, дробные): позиция и глубина по точке ног
 *   }
 *
 * Клетка (x, y): x идёт вправо вниз, y влево вниз; верхний угол карты в точке мира (0, 0). HUD и окна держать
 * отдельной сценой поверх (this.scene.launch('ui')): масштаб камеры карты растягивает и setScrollFactor(0).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.iso2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] iso2d ' + where, e) } catch (_) {} }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

  // ── чистая математика (тесты на голом node) ─────────────────────────────
  /** Проекция клеток на экран: hw — половина ширины ромба клетки (ромб 2hw x hw), (ox, oy) — верхний угол карты. */
  function proj(hw, ox, oy) {
    ox = ox || 0; oy = oy || 0
    return {
      hw, ox, oy,
      x: (x, y) => ox + (x - y) * hw,
      y: (x, y) => oy + (x + y) * hw / 2,
      toCell(sx, sy) { const a = (sx - ox) / hw, b = (sy - oy) * 2 / hw; return { x: (a + b) / 2, y: (b - a) / 2 } },
    }
  }
  /** Стороны клетки: бит 1 — к x+1, 2 — к y+1, 4 — к x-1, 8 — к y-1. */
  const DIRS = [[1, 0, 1], [0, 1, 2], [-1, 0, 4], [0, -1, 8]]
  function armsOf(has, x, y) { let m = 0; for (const [dx, dy, b] of DIRS) if (has(x + dx, y + dy)) m |= b; return m }
  /** Клетки ломаной по осям сетки; косой отрезок идёт сначала по x, потом по y. */
  function cellsOf(points, max) {
    const out = [], cap = max > 0 ? max : 100000
    const push = (x, y) => { const l = out[out.length - 1]; if (!l || l[0] !== x || l[1] !== y) out.push([x, y]) }
    for (let i = 0; i < (points || []).length && out.length < cap; i++) {
      const pt = points[i] || [], x1 = Math.round(+pt[0]), y1 = Math.round(+pt[1])
      if (!Number.isFinite(x1) || !Number.isFinite(y1)) { warn('road', 'точка не из двух чисел: ' + JSON.stringify(pt)); continue }
      if (!out.length) { push(x1, y1); continue }
      let [x, y] = out[out.length - 1]
      while (x !== x1 && out.length < cap) { x += Math.sign(x1 - x); push(x, y) }
      while (y !== y1 && out.length < cap) { y += Math.sign(y1 - y); push(x, y) }
    }
    return out
  }
  /**
   * Предметы листа точно по пикселям: связные области непрозрачного (или не похожего на цвет углов). Мелочь рядом
   * с предметом (дым, бочка, отлетевший лист) отходит к нему. Дома вплотную разделяет просвет в один пиксель; если
   * предметов вышло меньше count, мягкая тень между ними отсекается порогом выше. Порядок чтения: ряды по нижнему
   * краю, в ряду слева направо. → { list: [{ x0, y0, x1, y1, n, parts }], label } (label: номер области у пикселя).
   */
  function piecesOf(d, w, h, count) {
    let clear = false
    for (let i = 3; i < d.length && !clear; i += 4 * 7) clear = d[i] < 200
    const bg = [0, 1, 2].map(c => [0, w - 1, (h - 1) * w, h * w - 1].reduce((a, i) => a + d[i * 4 + c] / 4, 0))
    let best = null
    for (const cut of clear ? [60, 130, 200] : [38, 70, 110]) {
      const on = (i) => (clear ? d[i * 4 + 3] > cut : Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) > cut)
      const r = groupsOf(on, w, h, count)
      if (!best || r.list.length > best.list.length) best = r
      if (best.list.length >= count) break
    }
    return best
  }
  function groupsOf(on, w, h, count) {
    const label = new Int32Array(w * h), all = []
    for (let s = 0; s < w * h; s++) {
      if (label[s] || !on(s)) continue
      const b = { x0: w, y0: h, x1: 0, y1: 0, n: 0, parts: [all.length + 1] }, st = [s]
      label[s] = b.parts[0]
      const add = (i) => { if (!label[i] && on(i)) { label[i] = b.parts[0]; st.push(i) } }
      while (st.length) {
        const i = st.pop(), x = i % w, y = (i - x) / w
        b.n++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y
        if (x > 0) add(i - 1); if (x < w - 1) add(i + 1); if (y > 0) add(i - w); if (y < h - 1) add(i + w)
      }
      all.push(b)
    }
    all.sort((a, b) => b.n - a.n)
    const top = all.slice(0, Math.max(1, count)), mid = top.length ? top[top.length >> 1].n : 0
    const near = Math.max(w, h) * 0.012, up = near * 3, list = []
    for (const b of all) {
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2
      // мелочь над крышей (дым) или в рамке предмета — его часть
      const host = b.n < mid * 0.15 && list.find(q => b.n < q.n * 0.15 && cx >= q.x0 - near && cx <= q.x1 + near && cy >= q.y0 - up && cy <= q.y1 + near)
      if (host) { if (b.n > 8) { host.parts.push(b.parts[0]); host.x0 = Math.min(host.x0, b.x0); host.y0 = Math.min(host.y0, b.y0); host.x1 = Math.max(host.x1, b.x1); host.y1 = Math.max(host.y1, b.y1) } }
      else if (b.n > mid * 0.15 || (list.length < count && b.n > mid * 0.02)) list.push(b)
    }
    const rowH = list.reduce((a, b) => a + b.y1 - b.y0 + 1, 0) / Math.max(1, list.length) * 0.45, rows = []
    for (const b of list.sort((a, b) => a.y1 - b.y1)) { const r = rows.find(r => Math.abs(r[0].y1 - b.y1) < rowH); if (r) r.push(b); else rows.push([b]) }
    return { label, list: rows.flatMap(r => r.sort((a, b) => a.x0 - b.x0)) }
  }

  /**
   * Глубина точки ног (клетки, дробные). Здания: { x0, y0, x1, y1, d } (пятно и глубина здания). Точка за правой
   * или левой нижней стеной здания рисуется поверх него, перед верхними стенами — под ним, сбоку — по x + y.
   */
  function depthOf(x, y, blds) {
    let d = 1000 + (x + y) * 10
    for (const b of blds || []) {
      const front = x >= b.x1 || y >= b.y1, behind = x <= b.x0 || y <= b.y0
      if (front && !behind) d = Math.max(d, b.d + 1)
      else if (behind && !front) d = Math.min(d, b.d - 1)
    }
    return d
  }
  const buildingDepth = (x0, y0, x1, y1) => 1000 + ((x0 + x1) / 2 + (y0 + y1) / 2) * 10
  /** Детерминированный шум: та же карта при том же seed. */
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
  /** Свой шум клетки: не зависит от того, какие клетки рядом свободны. */
  function cellRng(seed, x, y) { const r = rng(Math.imul(seed + 1, 2654435761) ^ Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)); r(); r(); return r }

  // ── материалы земли кодом ───────────────────────────────────────────────
  /** База, тёмные и светлые пятна. Свою бесшовную текстуру дают в materials. */
  const MATS = {
    grass: ['#565f33', '#383f22', '#7d8148'], dirt: ['#6b5236', '#4f3b26', '#86694a'], sand: ['#b59a68', '#97804f', '#cbb586'],
    snow: ['#dfe5ea', '#c3ccd5', '#f4f7f9'], ash: ['#514b41', '#38332c', '#6b6354'], stone: ['#6d6b66', '#55534f', '#8a8781'],
    mud: ['#4a3a2a', '#35281c', '#5e4b37'], asphalt: ['#3f4144', '#2f3133', '#55575a'], cobble: ['#7a7366', '#57514a', '#978f80'],
    water: ['#2f5566', '#244452', '#3f6b7d'],
  }
  /** Дороги: ширина и бордюр в долях клетки, материал покрытия, разметка. */
  const ROADS = {
    asphalt: { w: 0.62, curb: 0.07, curbColor: '#8b8881', mat: 'asphalt', marks: true },
    cobble: { w: 0.58, curb: 0.05, curbColor: '#4d4841', mat: 'cobble' },
    dirt: { w: 0.5, curb: 0.09, curbColor: 'rgba(38,28,18,0.35)', mat: 'dirt', round: true },
  }
  /** Старшинство на перекрёстке: младшая дорога примыкает к старшей и не рвёт её покрытие. */
  const RANK = { dirt: 1, cobble: 2, asphalt: 3 }
  const rankOf = (kind) => RANK[kind] || (kind ? 2 : 0)
  /**
   * Эпоха мира: чем мостят дороги и чего в ней нет (замена). Это не гамма (look): мрачная средневековая деревня остаётся
   * без асфальта. old: средневековье, фэнтези, древность; now: наше время и после катастрофы; future: будущее.
   */
  const ERAS = { old: { road: 'cobble', swap: { asphalt: 'cobble' } }, now: { road: 'asphalt', swap: {} }, future: { road: 'asphalt', swap: {} } }
  /** Сеттинг проекта Golem → эпоха; остальные сеттинги эпоху не задают. */
  const ERA_OF = { medieval: 'old', fantasy: 'old', modern: 'now', retro: 'now', cyberpunk: 'future', space: 'future' }
  function canvas(w, h) { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }
  /** Бесшовная плитка 128 px кодом: пятна и зерно, повторённые через края. */
  function codeTile(name, seed) {
    const n = 128, c = canvas(n, n), ctx = c.getContext('2d'), [base, dark, light] = MATS[name] || MATS.dirt, r = rng(seed)
    ctx.fillStyle = base; ctx.fillRect(0, 0, n, n)
    const dot = (col, a, rad) => {
      const x = r() * n, y = r() * n
      ctx.fillStyle = col; ctx.globalAlpha = a
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2); ctx.fill() }
    }
    for (let i = 0; i < 18; i++) dot(r() < 0.5 ? dark : light, 0.18, 6 + r() * 14)
    for (let i = 0; i < 420; i++) dot(r() < 0.55 ? dark : light, 0.35, 0.6 + r() * 1.4)
    ctx.globalAlpha = 1
    return c
  }

  /** Цвет темнее или светлее: k < 1 темнее. */
  function tone(hex, k) {
    const n = parseInt(String(hex).replace('#', ''), 16), f = (v) => clamp(Math.round(v * k), 0, 255)
    return '#' + ((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')
  }
  /**
   * Дом кодом под камеру карты (путь «кодом» и заглушка до картинок): коробка w x h клеток, стены высотой wall точек,
   * двускатная крыша вдоль x, окна на фасаде. Свет сверху слева: фасад слева светлый, правая стена в тени.
   */
  function houseCanvas(hw, w, h, p) {
    p = p || {}
    const wall = p.wall || hw * 1.3, R = p.roof != null ? p.roof : hw * 0.9, cw = (w + h) * hw, ch = (w + h) * hw / 2 + wall + R + 2
    const cv = canvas(cw, ch), g = cv.getContext('2d'), ox = h * hw, oy = wall + R + 2
    const pt = (x, y, z) => [ox + (x - y) * hw, oy + (x + y) * hw / 2 - (z || 0)]
    const poly = (fill, pts) => { g.fillStyle = fill; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5; g.stroke() }
    const wc = p.wallColor || '#9c8a6c', rc = p.roofColor || '#5b3a2a'
    poly(tone(rc, 0.7), [pt(0, 0, wall), pt(w, 0, wall), pt(w, h / 2, wall + R), pt(0, h / 2, wall + R)])
    poly(tone(wc, 0.7), [pt(w, h), pt(w, 0), pt(w, 0, wall), pt(w, h, wall)])
    poly(tone(wc, 0.7), [pt(w, h, wall), pt(w, 0, wall), pt(w, h / 2, wall + R)])
    poly(wc, [pt(0, h), pt(w, h), pt(w, h, wall), pt(0, h, wall)])
    if (p.windows !== false) {
      for (let i = 0; i < w; i++) {
        const a = pt(i + 0.35, h, wall * 0.75), b = pt(i + 0.65, h, wall * 0.75)
        poly(p.windowColor || '#f2c46a', [a, b, [b[0], b[1] + wall * 0.3], [a[0], a[1] + wall * 0.3]])
      }
    }
    poly(rc, [pt(0, h / 2, wall + R), pt(w, h / 2, wall + R), pt(w, h, wall), pt(0, h, wall)])
    return cv
  }

  /** Сколько клеток покрывает плитка материала из look2d-iso-art.js. */
  const SPAN = { cobble: 2.4, grass: 3.4 }

  // ── карта ───────────────────────────────────────────────────────────────
  /**
   * Golem.iso2d(scene, { cols, rows, tile, ground, materials, seed, texCells, res, grid }) → M.
   * tile — ширина ромба клетки на экране (по умолчанию 96); ground — земля по умолчанию (имя материала);
   * materials: { grass: 'assets/textures/x_basecolor.jpg' } — свои бесшовные текстуры (загружены в preload);
   * texCells — сколько клеток покрывает одна плитка своей текстуры (4); grid: true — тонкая сетка клеток;
   * look — гамма и характер карты: 'grim' (выживание, серо-бурая), 'real', 'toon', 'neon', 'pixel', имя стиля проекта
   * или { sat, light, warm, shadow, blades, litter, px }; без него гамма берётся с картинок зданий. colors — свои цвета
   * материалов { grass: [основа, тёмный, светлый] }; shadows: false и water: false выключают тени и живую воду;
   * тени деревьев и камней лежат одной картинкой, flatShadows: false даёт каждой свою (дороже на телефоне).
   * era — эпоха мира: 'old' (таверны, маги, рыцари: только грунт и брусчатка), 'now' или 'future' (асфальт с разметкой);
   * вместо неё можно дать setting, сеттинг проекта ('medieval', 'fantasy', 'modern' и другие).
   */
  function iso2d(scene, o) {
    o = o || {}
    const cols = Math.max(1, o.cols | 0 || 20), rows = Math.max(1, o.rows | 0 || cols), tile = o.tile > 0 ? +o.tile : 96, hw = tile / 2
    const P = proj(hw, 0, 0), tex = scene.textures, own = Object.assign({}, o.materials || {}), seed = o.seed | 0 || 1
    const base = (ERAS[o.era || ERA_OF[o.setting]] || ERAS.now).swap[o.ground] || o.ground || 'grass', texCells = o.texCells > 0 ? +o.texCells : 4
    const matAt = new Array(cols * rows).fill(null), roadAt = new Map(), strewn = new Map(), taken = new Set(), blds = [], cellFns = []
    const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows
    const k = (x, y) => x + ',' + y
    const A = G.iso2dArt || null, colorsOf = (name) => (o.colors && o.colors[name]) || MATS[name] || MATS.dirt, sunk = []
    const eraName = o.era || ERA_OF[o.setting] || null, era = ERAS[eraName] || null, told = new Set()
    if (o.era && !era) warn('era', 'нет эпохи ' + o.era + ': old, now или future')
    /** Материал в эпохе карты: асфальту в мире таверн не место, вместо него брусчатка. */
    const inEra = (name) => {
      const to = era && era.swap[name]
      if (to && !told.has(name)) { told.add(name); warn('era', name + ' не из эпохи ' + eraName + ': стоит ' + to) }
      return to || name
    }
    if (!A) warn('art', 'нет look2d-iso-art.js: земля без травы, теней и живой воды')
    let look = A && A.lookOf(o.look || o.style), pond = null, ungrade = null
    /** Гамма карты: заданная или снятая с картинки первого здания. Только с первой: новый дом в конце списка не перекрасит землю. */
    function lookNow() {
      if (!look) { const b = blds.find(q => !q.img.texture.__isoHouse); look = (b && A.gradeOf([b.img.texture.getSourceImage()])) || A.LOOKS.real }
      return look
    }
    let groundImg = null, groundWrap = null, groundKey = null, gen = 0, dirty = true, scheduled = false, dead = false

    function schedule() { dirty = true; if (scheduled) return; scheduled = true; scene.events.once('preupdate', () => { scheduled = false; if (dirty && !dead) draw() }) }

    /** Узор материала на контексте: своя текстура (texCells клеток на плитку) или плитка кодом. */
    function pattern(ctx, name, S) {
      const path = own[name]
      let img = null, span = 2
      if (path && tex.exists(path)) { try { img = tex.get(path).getSourceImage(); span = texCells } catch (e) { warn('material ' + name, e) } }
      if (!img && A) { img = A.tile(name, colorsOf(name), lookNow(), seed); span = SPAN[name] || 3 }
      if (!img) img = codeTile(name, seed + name.length * 97)
      const p = ctx.createPattern(img, 'repeat'), w = img.naturalWidth || img.width
      if (p && p.setTransform && root.DOMMatrix) p.setTransform(new root.DOMMatrix().scale((span * S) / w, (span * S) / w))
      return p
    }
    /** Пятна материала с мягким краем: маска из кругов по клеткам, потом узор внутрь маски. */
    function drawPatches(ctx, name, cells, S, r) {
      const layer = canvas(ctx.canvas.width, ctx.canvas.height), lc = layer.getContext('2d')
      for (const [x, y] of cells) {
        const cx = (x + 0.5 + (r() - 0.5) * 0.3) * S, cy = (y + 0.5 + (r() - 0.5) * 0.3) * S, rad = S * (0.85 + r() * 0.25)
        const g = lc.createRadialGradient(cx, cy, rad * 0.35, cx, cy, rad)
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)')
        lc.fillStyle = g; lc.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
      }
      lc.globalCompositeOperation = 'source-in'; lc.fillStyle = pattern(lc, name, S); lc.fillRect(0, 0, layer.width, layer.height)
      ctx.drawImage(layer, 0, 0)
    }
    /** Клетка дороги: квадрат в середине и рукава к соседним дорогам до края клетки. */
    function roadShape(ctx, x, y, m, S, w, round) {
      const cx = (x + 0.5) * S, cy = (y + 0.5) * S, h = w / 2, half = S / 2
      if (round) { ctx.beginPath(); ctx.arc(cx, cy, h, 0, Math.PI * 2); ctx.fill() } else ctx.fillRect(cx - h, cy - h, w, w)
      if (m & 1) ctx.fillRect(cx, cy - h, half + 0.5, w)
      if (m & 4) ctx.fillRect(cx - half - 0.5, cy - h, half + 0.5, w)
      if (m & 2) ctx.fillRect(cx - h, cy, w, half + 0.5)
      if (m & 8) ctx.fillRect(cx - h, cy - half - 0.5, w, half + 0.5)
    }
    /** Материалы и дороги с живыми краями (look2d-iso-art.js): поле клеток, шум, тёмная кромка, кустики по краю. */
    function drawAlive(ctx, S, groups, r) {
      const q = Math.max(4, Math.min(S, Math.floor(720 / Math.max(cols, rows)))), L = lookNow(), rim = 'rgba(18,14,8,' + (0.3 + L.shadow * 0.3).toFixed(2) + ')'
      const cellsFill = (cells) => (g, n) => { for (const [x, y] of cells) g.fillRect(x * n, y * n, n, n) }
      const fields = []
      // вода последней: берег ложится поверх остального
      for (const [name, cells] of [...groups].sort((a, b) => (a[0] === 'water') - (b[0] === 'water'))) {
        const F = A.field(cols, rows, q, cellsFill(cells), { soft: 0.3, wild: name === 'water' ? 0.42 : 0.75, seed: seed + name.length })
        if (name === 'water') { // мокрая полоса грязи вокруг воды
          const bank = A.field(cols, rows, q, cellsFill(cells), { soft: 0.52, wild: 0.5, seed: seed + 71 })
          for (let i = 0; i < bank.f.length; i++) bank.f[i] = Math.max(F.f[i], bank.f[i] * 1.75)
          A.layField(ctx, bank, (g) => { g.fillStyle = pattern(g, o.shore || 'mud', S); g.fillRect(0, 0, g.canvas.width, g.canvas.height) })
        }
        A.layField(ctx, F, (g) => { g.fillStyle = pattern(g, name, S); g.fillRect(0, 0, g.canvas.width, g.canvas.height) }, rim)
        fields.push([name, F])
      }
      const has = (x, y) => roadAt.has(k(x, y)), kinds = new Map()
      for (const [key, kind] of roadAt) { const R = ROADS[kind] || ROADS.asphalt; if (!R.marks) { if (!kinds.has(kind)) kinds.set(kind, []); kinds.get(kind).push(key.split(',').map(Number)) } }
      for (const [kind, cells] of [...kinds].sort((a, b) => rankOf(a[0]) - rankOf(b[0]))) {
        const R = ROADS[kind], F = A.field(cols, rows, q, (g, n) => { for (const [x, y] of cells) { roadShape(g, x, y, armsKind(x, y, kind), n, (R.w + R.curb) * n, true); joinUp(g, x, y, kind, n, (R.w + R.curb) * n) } }, { soft: 0.07, wild: 0.55, seed: seed + kind.length })
        if (R.mat !== 'dirt') { const edge = { ...F, f: F.f.map(v => Math.min(1, v * 1.5)) }; A.layField(ctx, edge, (g) => { g.fillStyle = pattern(g, 'dirt', S); g.fillRect(0, 0, g.canvas.width, g.canvas.height) }) }
        A.layField(ctx, F, (g) => { g.fillStyle = pattern(g, R.mat, S); g.fillRect(0, 0, g.canvas.width, g.canvas.height) }, rim)
        fields.push([kind, F])
      }
      A.mottle(ctx, seed, 0.2 + L.shadow * 0.35)
      if (base === 'grass') {
        const list = [], want = Math.round(cols * rows * 1.1), bare = (x, y) => { let near = 0; for (const [name, F] of fields) { if (name === 'grass') continue; const v = F.f[Math.min(F.h - 1, Math.floor(y * F.q)) * F.w + Math.min(F.w - 1, Math.floor(x * F.q))]; if (v > 0.46) return 2; if (v > 0.06) near = 1 } return near }
        for (let i = 0; i < want * 6 && list.length < want; i++) { const x = r() * cols, y = r() * rows, luck = r(), b = bare(x, y); if (b === 2 || (!b && luck < 0.75) || (has(Math.floor(x), Math.floor(y)) && !b)) continue; list.push([x * S, y * S]) }
        list.sort((a, b) => a[0] + a[1] - b[0] - b[1])
        A.tufts(ctx, list, S / (hw * Math.SQRT2) * clamp(tile / 96, 0.5, 1.4), colorsOf('grass'), L, r)
      }
      return fields
    }
    /** Рукава клетки к дорогам не младше неё самой: к младшей старшая рукав не тянет. */
    const armsKind = (x, y, kind) => armsOf((X, Y) => rankOf(roadAt.get(k(X, Y))) >= rankOf(kind), x, y)
    /** Младшая дорога заходит под старшую до её середины: на стыке нет полоски травы. */
    function joinUp(g, x, y, kind, n, w) {
      for (const [dx, dy, bit] of DIRS) if (rankOf(roadAt.get(k(x + dx, y + dy))) > rankOf(kind)) roadShape(g, x + dx, y + dy, bit === 1 ? 4 : bit === 2 ? 8 : bit === 4 ? 1 : 2, n, w, true)
    }
    function drawRoads(ctx, S) {
      const has = (x, y) => roadAt.has(k(x, y))
      const list = [...roadAt].map(([key, kind]) => { const [x, y] = key.split(',').map(Number); return { x, y, kind, m: A ? armsKind(x, y, kind) : armsOf(has, x, y), R: ROADS[kind] || ROADS.asphalt } }).filter(c => !A || c.R.marks)
      for (const c of list) if (c.R.curb) { ctx.fillStyle = c.R.curbColor; roadShape(ctx, c.x, c.y, c.m, S, (c.R.w + c.R.curb * 2) * S, c.R.round) }
      const pats = {}
      for (const c of list) { ctx.fillStyle = pats[c.R.mat] || (pats[c.R.mat] = pattern(ctx, c.R.mat, S)); roadShape(ctx, c.x, c.y, c.m, S, c.R.w * S, c.R.round) }
      // разметка: только прямые куски асфальта, на перекрёстках и поворотах её нет
      ctx.save(); ctx.strokeStyle = 'rgba(222,212,160,0.7)'; ctx.lineWidth = Math.max(1, S * 0.035); ctx.setLineDash([S * 0.18, S * 0.14])
      for (const c of list) {
        if (!c.R.marks || (c.m !== 5 && c.m !== 10)) continue
        const cx = (c.x + 0.5) * S, cy = (c.y + 0.5) * S
        ctx.beginPath()
        if (c.m === 5) { ctx.moveTo(c.x * S, cy); ctx.lineTo((c.x + 1) * S, cy) } else { ctx.moveTo(cx, c.y * S); ctx.lineTo(cx, (c.y + 1) * S) }
        ctx.stroke()
      }
      ctx.restore()
    }

    /** Нарисовать землю заново (после ground, patch, road это делается само перед следующим кадром). */
    function draw() {
      dirty = false
      const maxSide = o.maxSide > 0 ? +o.maxSide : (root.matchMedia && root.matchMedia('(pointer: coarse)').matches ? 2048 : 3072), res = o.res > 0 ? +o.res : 1.25
      const S = Math.max(8, Math.min(Math.round(hw * Math.SQRT2 * res), Math.floor(maxSide / Math.max(cols, rows))))
      const c = canvas(cols * S, rows * S), ctx = c.getContext('2d'), r = rng(seed)
      try {
        ctx.fillStyle = pattern(ctx, base, S); ctx.fillRect(0, 0, c.width, c.height)
        const groups = new Map()
        matAt.forEach((m, i) => { if (m && m !== base && !(A && m === 'water' && roadAt.has(k(i % cols, Math.floor(i / cols))))) { // дорога через воду идёт по насыпи
           if (!groups.has(m)) groups.set(m, []); groups.get(m).push([i % cols, Math.floor(i / cols)]) } })
        let water = null
        if (A) water = (drawAlive(ctx, S, groups, r).find(f => f[0] === 'water') || [])[1]
        else for (const [name, cells] of groups) drawPatches(ctx, name, cells, S, r)
        drawRoads(ctx, S)
        if (A && o.fray !== false) A.fray(ctx, cols, rows, 12, seed + 5)
        if (A && !ungrade) ungrade = A.gradeCamera(scene.cameras.main, lookNow())
        if (pond) { pond.destroy(); pond = null }
        if (water && o.water !== false) pond = flood(water)
        if (o.grid) {
          ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1; ctx.beginPath()
          for (let x = 0; x <= cols; x++) { ctx.moveTo(x * S, 0); ctx.lineTo(x * S, rows * S) }
          for (let y = 0; y <= rows; y++) { ctx.moveTo(0, y * S); ctx.lineTo(cols * S, y * S) }
          ctx.stroke()
        }
      } catch (e) { warn('ground', e) }
      const old = groundKey
      groundKey = 'golem:iso2d:ground:' + (++gen) + ':' + Math.random().toString(36).slice(2, 7)
      tex.addCanvas(groundKey, c)
      if (groundWrap) groundWrap.destroy()
      groundImg = scene.add.image(0, 0, groundKey).setOrigin(0, 0).setRotation(Math.PI / 4).setScale((hw * Math.SQRT2) / S)
      groundWrap = scene.add.container(P.ox, P.oy, [groundImg]).setScale(1, 0.5).setDepth(o.depth != null ? o.depth : -1000)
      if (old && tex.exists(old)) tex.remove(old)
      return M
    }

    /** Живая вода шейдером поверх нарисованной; нет WebGL или шейдер не встал: остаётся нарисованная. */
    function flood(F) {
      const c = colorsOf('water').map(h => A.rgb(h)), L = lookNow()
      try { return A.water(scene, F, cols, rows, P, [A.tint(c[1], L), A.tint(c[2], L).map(v => v * 1.12), A.mix(A.tint(c[2], L), [226, 236, 234], 0.62)], L.px || 1, (o.depth != null ? o.depth : -1000) + 0.5) } catch (e) { warn('water', e); return null }
    }
    /** Кадр картинки на холсте (замер подножия, тени, гамма). */
    function frameCanvas(img) {
      try { const f = img.frame, c = canvas(f.cutWidth, f.cutHeight); c.getContext('2d', { willReadFrequently: true }).drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight); return c } catch (e) { warn('frame', e); return null }
    }
    /** Замер или тень по картинке: считается раз на кадр текстуры. */
    function once(img, what, make) { const f = img.frame, key = '__iso_' + what; if (f[key] === undefined) { try { f[key] = make() || null } catch (e) { warn(what, e); f[key] = null } } return f[key] }
    const shadeOn = () => A && o.shadows !== false
    function shade(sh, x, y, ox, oy, scale) {
      const key = sh.key || (sh.key = 'golem:iso2d:shadow:' + Math.random().toString(36).slice(2, 9))
      if (!tex.exists(key)) tex.addCanvas(key, sh.canvas)
      const img = scene.add.image(x, y, key).setOrigin(ox, oy).setScale(scale).setDepth((o.depth != null ? o.depth : -1000) + 1)
      const soft = () => img.setAlpha(clamp((look || A.LOOKS.real).shadow * 1.25, 0, 0.8))
      if (look) soft(); else scene.events.once('preupdate', () => { if (img.scene) soft() })
      sunk.push(img)
      return img
    }
    /*
     * Тени предметов (деревья, кусты, камни) одной картинкой. По отдельности их сотни, и каждая — объект, который
     * камера перебирает каждый кадр (sadr.msk 18.12.2026: 556 деревьев и столько же теней, на телефоне 29 к/с).
     * Тень идёт за своим предметом: спрятан, убран или сдвинут — слой перерисуется. Тени зданий остаются картинками.
     * o.flatShadows === false — по-старому, тень на каждый предмет.
     */
    const flat = []
    let flatImg = null, flatKey = null, flatGen = 0, flatSoon = false, flatSig = '', flatTick = 0
    const flatOn = (e) => e.owner.active !== false && e.owner.visible !== false && !!e.owner.scene
    function flatSigNow() { let n = 0, s = 0; for (const e of flat) if (flatOn(e)) { n++; s += e.owner.x * 3 + e.owner.y } return n + ':' + Math.round(s) }
    function flatLater() { if (flatSoon) return; flatSoon = true; scene.events.once('preupdate', () => { flatSoon = false; if (!dead) flatDraw() }) }
    function flatShade(sh, owner, ox, oy, scale) { flat.push({ sh, owner, ox, oy, scale }); flatLater() }
    function flatDrop() {
      if (flatImg) flatImg.destroy()
      if (flatKey && tex.exists(flatKey)) tex.remove(flatKey)
      flatImg = null; flatKey = null
    }
    function flatDraw() {
      flatSig = flatSigNow()
      const live = [], box = [Infinity, Infinity, -Infinity, -Infinity]
      for (const e of flat) {
        if (!flatOn(e)) continue
        const w = e.sh.canvas.width * e.scale, h = e.sh.canvas.height * e.scale, x = e.owner.x - e.ox * w, y = e.owner.y - e.oy * h
        live.push([e.sh.canvas, x, y, w, h])
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x + w); box[3] = Math.max(box[3], y + h)
      }
      flatDrop()
      if (!live.length) return
      const W = box[2] - box[0], H = box[3] - box[1]
      const maxSide = root.matchMedia && root.matchMedia('(pointer: coarse)').matches ? 2048 : 3072
      const q = Math.min(0.5, maxSide / Math.max(1, W, H)), c = canvas(Math.ceil(W * q) + 2, Math.ceil(H * q) + 2), ctx = c.getContext('2d')
      ctx.globalAlpha = clamp(lookNow().shadow * 1.25, 0, 0.8)
      for (const [img, x, y, w, h] of live) ctx.drawImage(img, (x - box[0]) * q, (y - box[1]) * q, w * q, h * q)
      flatKey = 'golem:iso2d:shadows:' + (++flatGen) + ':' + Math.random().toString(36).slice(2, 7)
      tex.addCanvas(flatKey, c)
      flatImg = scene.add.image(box[0], box[1], flatKey).setOrigin(0, 0).setScale(1 / q).setDepth((o.depth != null ? o.depth : -1000) + 1)
    }
    // Игра сама прячет или убирает предмет (срубили дерево): раз в полсекунды сверка, перерисовка только при перемене.
    function flatWatch() { if (!flat.length || flatSoon || ++flatTick % 30) return; if (flatSigNow() !== flatSig) flatLater() }
    scene.events.on('postupdate', flatWatch)

    // ── земля и дороги ──────────────────────────────────────────────────
    /** Материал каждой клетки: fn(x, y) → имя материала или null (земля по умолчанию). */
    function ground(fn) { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) matAt[y * cols + x] = inEra(fn(x, y)) || null; schedule(); return M }
    function patch(name, cells) { const m = inEra(name); for (const [x, y] of cells || []) if (inside(x, y)) matAt[y * cols + x] = m; schedule(); return M }
    /** Дорога по ломаной из клеток (отрезки по осям сетки). kind: asphalt, cobble, dirt, без него по эпохе карты (era). Клетки дороги заняты. На перекрёстке остаётся старшая (асфальт, брусчатка, грунт); over: true перекрывает. */
    function road(points, p) {
      const kind = inEra((p && p.kind) || (era ? era.road : 'asphalt'))
      const cells = cellsOf(points, (cols + rows) * 8).filter(([x, y]) => inside(x, y))
      for (const [x, y] of cells) if ((p && p.over) || rankOf(kind) >= rankOf(roadAt.get(k(x, y)))) roadAt.set(k(x, y), kind)
      clear(cells)
      schedule()
      return cells
    }
    const isRoad = (x, y) => roadAt.has(k(x, y))
    const free = (x, y) => inside(x, y) && !roadAt.has(k(x, y)) && !taken.has(k(x, y))
    /** Россыпь под новым зданием или дорогой прячется (объект остаётся живым: игра могла его запомнить). */
    function clear(cells) {
      let hid = false
      for (const [x, y] of cells) for (const i of strewn.get(k(x, y)) || []) { hid = true; i.setVisible(false); if (i.disableInteractive) i.disableInteractive() }
      if (hid && flat.length) flatLater()
    }

    // ── здания, предметы, герои ─────────────────────────────────────────
    /**
     * Здание на пятне w x h клеток с верхним углом пятна в клетке (x, y). Картинка встаёт нижним краем на нижний
     * угол пятна, ширина — ширина пятна (scale меняет). frame — кадр листа (M.sheet), flip — зеркально,
     * lift — сдвиг вниз в точках экрана (если у картинки снизу пустое поле), onClick(b, pointer). Картинка в камере
     * карты садится точно: подножие стен на края пятна, скаты крыши свисают за него (fit: false выключает).
     */
    function building(key, x, y, p) {
      p = p || {}
      const w = Math.max(1, p.w | 0 || 1), h = Math.max(1, p.h | 0 || 1)
      if (!tex.exists(key)) warn('building', 'нет текстуры ' + key + ': загрузите её в preload (Golem.iso2d.load)')
      const left = P.x(x, y + h), right = P.x(x + w, y), bottom = P.y(x + w, y + h)
      const img = scene.add.image((left + right) / 2, bottom + (p.lift || 0), key, p.frame)
      img.setOrigin(0.5, 1).setScale(((right - left) * (p.scale || 1)) / Math.max(1, img.width))
      const foot = A && p.fit !== false && !img.texture.__isoHouse ? once(img, 'foot', () => { const c = frameCanvas(img); return c && A.footOf(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height) }) : null
      if (foot) {
        const s = ((right - left) * 0.94 * (p.scale || 1)) / (foot.left + foot.right), cx = p.flip ? img.width - foot.x : foot.x
        img.setScale(s).setOrigin(cx / img.width, foot.y / img.height).setPosition(P.x(x + w, y + h), bottom - hw * 0.04 + (p.lift || 0))
      }
      if (shadeOn() && p.shadow !== false) {
        const tall = clamp((img.displayHeight - (w + h) * hw / 2) / hw, 0.6, 5), sh = A.boxShadow(hw, w, h, tall)
        shade(sh, P.x(x, y) + sh.ox, P.y(x, y) + sh.oy, 0, 0, sh.scale)
      }
      if (p.flip) img.setFlipX(true)
      const spot = []
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) spot.push([xx, yy])
      const clash = blds.find(b => x < b.x1 && b.x0 < x + w && y < b.y1 && b.y0 < y + h)
      if (clash) warn('building', (p.name || p.frame || key) + ' стоит на месте ' + clash.name + ': возьмите место через M.findSpot(w, h)')
      else if (spot.some(([X, Y]) => roadAt.has(k(X, Y)))) warn('building', (p.name || p.frame || key) + ' стоит на дороге')
      const b = { img, name: p.name || p.frame || key, x0: x, y0: y, x1: x + w, y1: y + h, d: buildingDepth(x, y, x + w, y + h), onClick: p.onClick || null }
      img.setDepth(b.d)
      for (const [X, Y] of spot) taken.add(k(X, Y))
      blds.push(b)
      // россыпь, поставленная раньше дома: под ним прячется, рядом получает новую глубину
      clear(spot)
      for (const list of strewn.values()) for (const i of list) if (i.__isoAt) i.setDepth(depthAt(i.__isoAt[0], i.__isoAt[1]))
      return img
    }
    /** Свободное место под здание w x h: ближайшее к (x, y), с клеткой запаса от домов и воды, у дороги, если она рядом. null: места нет. */
    function findSpot(w, h, p) {
      p = p || {}
      const cx = p.x != null ? p.x : cols / 2, cy = p.y != null ? p.y : rows / 2, gap = p.gap != null ? p.gap : 1
      let best = null
      for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++) {
        let ok = !blds.some(b => x < b.x1 + gap && b.x0 < x + w + gap && y < b.y1 + gap && b.y0 < y + h + gap), road = false
        for (let Y = y - 1; Y <= y + h && ok; Y++) for (let X = x - 1; X <= x + w && ok; X++) {
          const on = X >= x && Y >= y && X < x + w && Y < y + h
          if (on) ok = !roadAt.has(k(X, Y)) && matAt[Y * cols + X] !== 'water' && (!p.where || !!p.where(X, Y))
          else if (roadAt.has(k(X, Y))) road = true
          else if (inside(X, Y) && matAt[Y * cols + X] === 'water') ok = false
        }
        if (!ok) continue
        const d = Math.hypot(x + w / 2 - cx, y + h / 2 - cy) - (road ? 3 : 0)
        if (!best || d < best.d) best = { x, y, d, road }
      }
      return best && { x: best.x, y: best.y, road: best.road }
    }
    /** Здания, чья картинка может перекрыть точку экрана sx (для глубины героя). */
    const near = (sx) => blds.filter(b => Math.abs(b.img.x - sx) < b.img.displayWidth / 2 + hw)
    /** Глубина точки ног (клетки, дробные) с учётом зданий рядом. */
    const depthAt = (x, y) => depthOf(x, y, near(P.x(x, y)))
    /** Поставить любой объект игры ногами в точку (x, y) в клетках и дать ему глубину. Звать каждый кадр для движущихся. */
    function place(obj, x, y) { obj.x = P.x(x, y); obj.y = P.y(x, y); if (obj.setDepth) obj.setDepth(depthAt(x, y)); return obj }
    /** Предмет (дерево, камень, фонарь) на клетке: size — ширина в долях ромба клетки (0.9), jitter — сдвиг в клетке. */
    function prop(key, x, y, p) {
      p = p || {}
      const fx = x + 0.5 + (p.dx || 0), fy = y + 0.5 + (p.dy || 0)
      let cast = null
      const img = scene.add.image(0, 0, key, p.frame).setOrigin(0.5, p.originY != null ? p.originY : 0.95)
      img.setScale((tile * (p.size || 0.9)) / Math.max(1, img.width))
      if (p.flip) img.setFlipX(true)
      if (p.block !== false) taken.add(k(x, y))
      if (shadeOn() && p.shadow !== false) {
        const sh = once(img, 'cast', () => { const c = frameCanvas(img); return c && A.castShadow(c, 0, 0, c.width, c.height, 0.96) })
        if (sh && o.flatShadows !== false) flatShade(sh, img, sh.fx / sh.canvas.width, sh.fy / sh.canvas.height, sh.scale * img.scaleX)
        else if (sh) cast = shade(sh, P.x(fx, fy), P.y(fx, fy), sh.fx / sh.canvas.width, sh.fy / sh.canvas.height, sh.scale * img.scaleX)
      }
      if (p.strewn) { img.__isoAt = [fx, fy]; strewn.set(k(x, y), [...(strewn.get(k(x, y)) || []), img, ...(cast ? [cast] : [])]) }
      return place(img, fx, fy)
    }
    /**
     * Россыпь предметов по свободным клеткам (не дорога, не здание): keys — ключи текстур или [ключ, кадр]. Всё про
     * предмет решает его клетка, а не очередь: новый дом или дорога убирает деревья под собой, остальные на местах.
     */
    function scatter(keys, p) {
      p = p || {}
      const dice = (p.seed | 0) || seed * 31 + 7, list = [].concat(keys || []), out = []
      if (!list.length) return out
      const cells = []
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (free(x, y) && (!p.where || p.where(x, y))) cells.push([x, y, cellRng(dice, x, y)])
      const want = Math.min(cells.length, p.count != null ? p.count | 0 : Math.round(cells.length * 0.15))
      for (const c of cells) c.push(c[2]())
      cells.sort((a, b) => a[3] - b[3])
      const [s0, s1] = p.size || [0.7, 1.1]
      for (let i = 0; i < want; i++) {
        const [x, y, r] = cells[i], pick = list[Math.floor(r() * list.length)], [key, frame] = Array.isArray(pick) ? pick : [pick]
        out.push(prop(key, x, y, { frame, size: s0 + r() * (s1 - s0), dx: (r() - 0.5) * 0.4, dy: (r() - 0.5) * 0.4, flip: r() < 0.5, strewn: true }))
      }
      return out
    }
    /**
     * Лист из нескольких зданий или предметов на прозрачном или ровном фоне: находит каждый и даёт кадрам имена по
     * порядку чтения (ряды сверху вниз, в ряду слева направо). Без имён режет look2d-ui.js, с именами сам модуль:
     * рядом стоящие дома не слипаются, кусок соседа в кадр не попадает.
     */
    function sheet(key, names, p) {
      if (!tex.exists(key)) { warn('sheet', 'нет текстуры ' + key); return [] }
      const t = tex.get(key), list = [].concat(names || [])
      if (t.__iso2dNames) return t.__iso2dNames
      let out = []
      try { out = list.length ? sliceNamed(t, list) : sliceFound(t, p) } catch (e) { warn('sheet ' + key, e) }
      if (list.length && out.length < list.length) warn('sheet ' + key, 'имён ' + list.length + ', отдельных предметов на листе ' + out.length)
      t.__iso2dNames = out
      return out
    }
    const addFrame = (t, n, src, x, y, w, h) => { if (!t.has(n)) t.add(n, src, x, y, w, h); return n }
    function sliceFound(t, p) {
      const find = G.ui2d && G.ui2d.findBlobs
      if (!find) { warn('sheet', 'нужен look2d-ui.js (Golem.ui2d.findBlobs)'); return [] }
      return find(t.getSourceImage(), p || {}).map((b, i) => addFrame(t, 'b' + i, 0, b.x, b.y, b.w, b.h))
    }
    function sliceNamed(t, names) {
      const img = t.getSourceImage(), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height
      const c = canvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      const d = ctx.getImageData(0, 0, w, h).data, { label, list } = piecesOf(d, w, h, names.length), m = 2
      return list.map((b, i) => {
        const n = names[i] || 'b' + i, own = new Set(b.parts)
        const x = Math.max(0, b.x0 - m), y = Math.max(0, b.y0 - m), W = Math.min(w, b.x1 + 1 + m) - x, H = Math.min(h, b.y1 + 1 + m) - y
        // Рамки домов в изометрии заходят друг на друга: кадр с чужими пикселями рисуем на свой холст без них.
        const alien = (q) => label[q] && !own.has(label[q])
        let dirty = false
        for (let Y = y; Y < y + H && !dirty; Y++) for (let X = x; X < x + W && !dirty; X++) dirty = !!alien(Y * w + X)
        if (!dirty) return addFrame(t, n, 0, x, y, W, H)
        const f = canvas(W, H), g = f.getContext('2d'), part = ctx.getImageData(x, y, W, H)
        for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
          const q = (Y + y) * w + X + x
          // сглаженный край соседа (в двух пикселях от него) уходит вместе с ним
          let drop = alien(q)
          if (!drop && !label[q]) for (let k = 1; k <= 2 && !drop; k++) drop = alien(q - k) || alien(q + k) || alien(q - k * w) || alien(q + k * w)
          if (drop) part.data[(Y * W + X) * 4 + 3] = 0
        }
        g.putImageData(part, 0, 0)
        const Source = t.source[0].constructor
        t.source.push(new Source(t, f, W, H))
        return addFrame(t, n, t.source.length - 1, 0, 0, W, H)
      })
    }
    /** Текстура дома кодом на пятно w x h (houseCanvas): { wall, roof, wallColor, roofColor, windowColor, windows }. Ключ. */
    function house(key, w, h, p) {
      const spec = JSON.stringify([hw, w | 0, h | 0, p || {}])
      if (tex.exists(key) && tex.get(key).__isoHouse !== spec) tex.remove(key)
      if (!tex.exists(key)) { const t = tex.addCanvas(key, houseCanvas(hw, Math.max(1, w | 0), Math.max(1, h | 0), p)); if (t) t.__isoHouse = spec }
      return key
    }
    /** Рамка-ромб на клетке или пятне (выбор, подсветка): Graphics над землёй. */
    function mark(x, y, p) {
      p = p || {}
      const w = p.w || 1, h = p.h || 1, g = scene.add.graphics().setDepth((o.depth != null ? o.depth : -1000) + 1)
      g.lineStyle(p.width || 3, p.color != null ? p.color : 0xffe28a, p.alpha != null ? p.alpha : 0.9)
      g.beginPath(); g.moveTo(P.x(x, y), P.y(x, y)); g.lineTo(P.x(x + w, y), P.y(x + w, y)); g.lineTo(P.x(x + w, y + h), P.y(x + w, y + h)); g.lineTo(P.x(x, y + h), P.y(x, y + h)); g.closePath(); g.strokePath()
      if (p.fill != null) { g.fillStyle(p.fill, p.fillAlpha != null ? p.fillAlpha : 0.25); g.fillPath() }
      return g
    }

    // ── камера и касания ────────────────────────────────────────────────
    const cam = scene.cameras.main, input = scene.input
    let C = null, down = null, pinch = null, blocked = null
    /** Экранный прямоугольник карты с запасом сверху под высокие здания. */
    function bounds() { const top = tile * 3; return { x: P.x(0, rows), y: P.oy - top, w: (cols + rows) * hw, h: (cols + rows) * hw / 2 + top } }
    function zoomAt(z, sx, sy) {
      if (!C) return
      z = clamp(z, C.min, C.max)
      const hwV = cam.width / 2, hhV = cam.height / 2, px = sx - cam.x, py = sy - cam.y
      const wx = cam.scrollX + hwV + (px - hwV) / cam.zoom, wy = cam.scrollY + hhV + (py - hhV) / cam.zoom
      cam.setZoom(z)
      cam.scrollX = wx - hwV - (px - hwV) / z; cam.scrollY = wy - hhV - (py - hhV) / z
    }
    const zoomBy = (f) => { zoomAt(cam.zoom * f, cam.x + cam.width / 2, cam.y + cam.height / 2); return M }
    const centerOn = (x, y) => { cam.centerOn(P.x(x, y), P.y(x, y)); return M }
    /** Мир под точкой экрана (без устаревшей матрицы камеры после смены масштаба). */
    function worldAt(sx, sy) {
      const hwV = cam.width / 2, hhV = cam.height / 2
      return { x: cam.scrollX + hwV + (sx - cam.x - hwV) / cam.zoom, y: cam.scrollY + hhV + (sy - cam.y - hhV) / cam.zoom }
    }
    /** Клетка под указателем (целые x, y) или null за краем карты. */
    function cellAt(pointer) {
      const w = worldAt(pointer.x, pointer.y), c = P.toCell(w.x, w.y), x = Math.floor(c.x), y = Math.floor(c.y)
      return inside(x, y) ? { x, y } : null
    }
    /** Непрозрачный пиксель картинки здания под точкой мира. */
    function hitImage(img, wx, wy) {
      const bx = img.x - img.displayWidth * img.originX, by = img.y - img.displayHeight * img.originY
      if (wx < bx || wy < by || wx > bx + img.displayWidth || wy > by + img.displayHeight) return false
      let lx = (wx - bx) / Math.abs(img.scaleX), ly = (wy - by) / Math.abs(img.scaleY)
      if (img.flipX) lx = img.width - lx
      try { if (typeof tex.getPixelAlpha === 'function') { const a = tex.getPixelAlpha(Math.floor(lx), Math.floor(ly), img.texture.key, img.frame.name); if (a != null) return a > 20 } } catch (_) {}
      return true
    }
    function tap(pointer) {
      const w = worldAt(pointer.x, pointer.y)
      const hit = blds.filter(b => b.onClick && b.img.visible !== false && hitImage(b.img, w.x, w.y)).sort((a, b) => b.img.depth - a.img.depth)[0]
      if (hit) { try { hit.onClick(hit, pointer) } catch (e) { warn('onClick', e) } return }
      const c = cellAt(pointer)
      if (!c) return
      const b = blds.find(q => c.x >= q.x0 && c.x < q.x1 && c.y >= q.y0 && c.y < q.y1) || null
      for (const fn of cellFns) { try { fn({ x: c.x, y: c.y, road: roadAt.get(k(c.x, c.y)) || null, building: b }, pointer) } catch (e) { warn('onCell', e) } }
    }
    /**
     * Перетаскивание карты, масштаб колесом и двумя пальцами, касание по зданию и клетке.
     * { zoom: [0.5, 2], start: 1, center: [x, y], drag, wheel, pinch, bounds } (всё включено по умолчанию).
     */
    function camera(p) {
      p = p || {}
      const z = p.zoom || [0.5, 2]
      C = { min: z[0], max: z[1], drag: p.drag !== false, wheel: p.wheel !== false, pinch: p.pinch !== false }
      if (p.bounds !== false) { const b = bounds(); cam.setBounds(b.x, b.y, b.w, b.h) }
      if (p.start) cam.setZoom(clamp(p.start, C.min, C.max))
      centerOn(...(p.center || [cols / 2, rows / 2]))
      if (C.pinch && input.addPointer && !input.pointer2) input.addPointer(1)
      return M
    }
    input.on('pointerdown', (pointer, over) => {
      // кнопка игры в этой же сцене: это касание не двигает карту и не выбирает клетку
      if (over && over.length) { blocked = pointer.id; return }
      // старый down без pointerup (касание отменил системный жест) заменяется новым, иначе карта прыгнет
      if (!pinch) down = { id: pointer.id, x: pointer.x, y: pointer.y, sx: cam.scrollX, sy: cam.scrollY, t: Date.now(), moved: false }
    })
    input.on('pointermove', (pointer) => {
      const a = input.pointer1, b = input.pointer2
      if (C && C.pinch && a && b && a.isDown && b.isDown) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        if (!pinch) pinch = { dist: Math.max(1, dist), zoom: cam.zoom }
        else zoomAt(pinch.zoom * dist / pinch.dist, (a.x + b.x) / 2, (a.y + b.y) / 2)
        down = null
        return
      }
      if (pinch) { pinch = null; down = null }
      if (!C || !C.drag || !pointer.isDown || pointer.id === blocked) return
      if (!down) { down = { id: pointer.id, x: pointer.x, y: pointer.y, sx: cam.scrollX, sy: cam.scrollY, t: 0, moved: true }; return }
      if (down.id !== pointer.id) return
      const dx = pointer.x - down.x, dy = pointer.y - down.y
      if (Math.abs(dx) + Math.abs(dy) > 8) down.moved = true
      if (down.moved) { cam.scrollX = down.sx - dx / cam.zoom; cam.scrollY = down.sy - dy / cam.zoom }
    })
    input.on('pointerup', (pointer) => {
      if (pointer.id === blocked) blocked = null
      const d = down
      down = null
      pinch = null
      if (!d || d.moved || d.id !== pointer.id || Date.now() - d.t > 700) return
      tap(pointer)
    })
    input.on('wheel', (pointer, over, dx, dy) => { if (C && C.wheel) zoomAt(cam.zoom * Math.exp(-dy * 0.0015), pointer.x, pointer.y) })

    function destroy() {
      dead = true
      if (groundWrap) groundWrap.destroy()
      if (groundKey && tex.exists(groundKey)) tex.remove(groundKey)
      for (const b of blds) b.img.destroy()
      for (const i of sunk) i.destroy()
      flatDrop(); flat.length = 0; scene.events.off('postupdate', flatWatch)
      if (pond) pond.destroy()
      if (ungrade) ungrade()
      pond = null; sunk.length = 0
      blds.length = 0
    }
    scene.events.once('shutdown', destroy)

    const M = {
      cols, rows, tile, hw, proj: P,
      x: P.x, y: P.y, toCell: P.toCell, cellAt, worldAt, inside, free, isRoad, findSpot,
      ground, patch, road, draw, building, house, prop, scatter, sheet, place, depthAt, mark,
      camera, zoomBy, centerOn, bounds, onCell: (fn) => { if (typeof fn === 'function') cellFns.push(fn); return M },
      buildings: blds, destroy,
    }
    schedule()
    return M
  }

  /** В preload(): загрузить текстуры земли и картинки зданий (ключ = путь). */
  iso2d.load = function load(scene, o) {
    o = o || {}
    const paths = [].concat(Object.values(o.materials || {}), o.images || [])
    for (const p of paths) if (p && !scene.textures.exists(p)) scene.load.image(p, p)
  }
  iso2d.MATS = MATS
  iso2d.ROADS = ROADS
  iso2d.ERAS = ERAS
  iso2d.math = { proj, armsOf, cellsOf, depthOf, buildingDepth, rng, cellRng, tone, piecesOf }
  G.iso2d = iso2d
})(typeof window !== 'undefined' ? window : globalThis)
