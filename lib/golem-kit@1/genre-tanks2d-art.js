/*
 * genre-tanks2d-art.js: рисунки движка «танки сверху» (genre-tanks2d.js), которых нет в наборе look2d. Танк объёмный
 * приёмом «стопка срезов» (sprite stacking): срезы по высоте (гусеницы с двумя фазами хода, низ корпуса, корпус,
 * палуба; башня, ствол, крышка башни), каждый своей текстурой. Вид кладёт их стопкой со сдвигом вверх и поворачивает
 * корпус и башню отдельно, получается объём при любом угле. Стены с высотой (верх и южная грань): кирпич со
 * сколами по прочности, сталь с заклёпками, бетонная рамка арены; земля арены по теме; снаряд, след гусениц, тень,
 * кольцо под подбором, значок танка для окон. Дома, деревья, кусты, вода, предметы и флаги берёт вид из набора:
 * L.house, L.tree, L.water, L.item, L.tex.
 *
 *   const A = makeArt(scene, L, T, cs)   A.tank(kind, color, mark) -> { hull: [ключи], tur: [ключи], tracks: [[ключ0, ключ1]], dz }
 *   A.brick(hp)  A.steel(hp)  A.rim  A.ground  A.outer  A.shell(heavy)  A.print  A.shadow(size)  A.ring(color)  A.WH
 *   tankIcon(T, look, size, color) -> canvas
 */
const GROUND = {
  grass: ['#6f9a48', '#5f8a3c', '#86ad5a'], dirt: ['#8a6e4c', '#7a5f40', '#a0825c'], sand: ['#d8c08a', '#c8ad74', '#e6d2a2'],
  snow: ['#e6edf3', '#d2dce6', '#f6f9fc'], stone: ['#8c8f96', '#7a7d84', '#a2a5ac'], asphalt: ['#55585f', '#4a4d53', '#64676e'],
}
const NEON_GROUND = ['#1d1a33', '#17142a', '#2a2546']

function canvasOf(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h))
  draw(c.getContext('2d'), c.width, c.height)
  return c
}
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 } }
export const shade = (hex, k) => {
  const s = String(hex).replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f, 16) || 0
  const ch = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)))
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')
}
function rr(x, X, Y, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() }

// Размеры вида танка в долях клетки: длина и ширина корпуса, длина ствола, толщина ствола, стволов.
const SHAPE = {
  light: { len: 0.8, wid: 0.68, gun: 0.5, gw: 0.08, guns: 1, tur: 0.22 },
  medium: { len: 0.92, wid: 0.78, gun: 0.6, gw: 0.1, guns: 1, tur: 0.27 },
  heavy: { len: 1.04, wid: 0.9, gun: 0.66, gw: 0.14, guns: 1, tur: 0.32 },
  boss: { len: 1.2, wid: 1.04, gun: 0.78, gw: 0.12, guns: 2, tur: 0.4 },
  player: { len: 0.92, wid: 0.78, gun: 0.64, gw: 0.1, guns: 1, tur: 0.27 },
  rival: { len: 0.92, wid: 0.78, gun: 0.64, gw: 0.1, guns: 1, tur: 0.27 },
}

// Срезы одного танка. Холст квадратный, танк носом вправо (угол 0), центр холста = центр танка.
function tankSlices(kind, color, cs, opt) {
  const sh = SHAPE[kind] || SHAPE.medium, outline = opt.outline, ink = opt.ink
  const L = sh.len * cs, Wd = sh.wid * cs, gun = sh.gun * cs, side = Math.ceil(Math.max(L, gun * 2 + cs * 0.12, Wd) + 4)
  const c0 = side / 2, tw = Wd * 0.27
  const line = Math.max(1, cs * 0.028)
  const dark = shade(color, -0.42), mid = shade(color, -0.2), hi = shade(color, 0.22), track = opt.track || '#2d2f33'
  const stroke = (x) => { if (outline) { x.strokeStyle = ink; x.lineWidth = line; x.stroke() } }
  const out = { hull: [], tur: [], tracks: [], side }
  // Гусеницы: две полосы, звенья сдвигаются фазой хода.
  const trackSlice = (ph, lower) => canvasOf(side, side, (x) => {
    for (const s of [-1, 1]) {
      const y = c0 + s * (Wd / 2 - tw / 2) - tw / 2
      rr(x, c0 - L / 2, y, L, tw, tw * 0.45); x.fillStyle = lower ? shade(track, -0.35) : track; x.fill(); stroke(x)
      x.fillStyle = lower ? shade(track, -0.1) : shade(track, 0.28)
      const step = Math.max(3, L / 8)
      for (let k = -1; k < 9; k++) { const px = c0 - L / 2 + ((k + ph * 0.5) * step); if (px > c0 - L / 2 + 1 && px < c0 + L / 2 - 2) x.fillRect(px, y + 1, Math.max(1, step * 0.35), tw - 2) }
    }
  })
  out.tracks.push([trackSlice(0, true), trackSlice(1, true)], [trackSlice(0, false), trackSlice(1, false)])
  // Корпус: низ темнее, верх с палубой, люк, решётка мотора сзади, скос спереди.
  const body = (w, h, col, deck) => canvasOf(side, side, (x) => {
    const bx = c0 - w / 2, by = c0 - h / 2, nose = w * 0.12
    x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + w - nose, by); x.lineTo(bx + w, by + h * 0.18); x.lineTo(bx + w, by + h * 0.82); x.lineTo(bx + w - nose, by + h); x.lineTo(bx, by + h); x.closePath()
    x.fillStyle = col; x.fill(); stroke(x)
    if (!deck) return
    x.fillStyle = hi; x.fillRect(bx + 1, by + 1, w - nose - 1, Math.max(1, h * 0.1))
    x.fillStyle = dark
    for (let i = 0; i < 4; i++) x.fillRect(bx + w * 0.06 + i * w * 0.05, by + h * 0.25, Math.max(1, w * 0.025), h * 0.5)
    x.fillStyle = mid; x.fillRect(bx + w - nose - w * 0.12, by + h * 0.3, w * 0.1, h * 0.4)
    if (kind === 'boss' || kind === 'heavy') { x.fillStyle = dark; for (const s of [0.12, 0.88]) x.fillRect(bx + w * 0.25, by + h * s - h * 0.04, w * 0.5, h * 0.08) }
  })
  out.hull.push(body(L * 0.9, Wd * 0.62, dark, false), body(L * 0.94, Wd * 0.7, mid, false), body(L * 0.9, Wd * 0.66, color, true))
  // Башня: основание, ствол со срезом, крышка с люком и знаком.
  const R = sh.tur * cs
  const turBase = canvasOf(side, side, (x) => { rr(x, c0 - R * 1.05, c0 - R * 0.95, R * 2.0, R * 1.9, R * 0.6); x.fillStyle = mid; x.fill(); stroke(x) })
  const barrel = canvasOf(side, side, (x) => {
    const gw = sh.gw * cs
    for (let g = 0; g < sh.guns; g++) {
      const oy = sh.guns > 1 ? (g ? 1 : -1) * R * 0.42 : 0
      x.fillStyle = dark; x.fillRect(c0, c0 + oy - gw / 2, gun, gw)
      if (outline) { x.strokeStyle = ink; x.lineWidth = line; x.strokeRect(c0, c0 + oy - gw / 2, gun, gw) }
      x.fillStyle = shade(color, -0.55); x.fillRect(c0 + gun - gw * 1.3, c0 + oy - gw * 0.8, gw * 1.3, gw * 1.6)
      x.fillStyle = shade(color, 0.05); x.fillRect(c0, c0 + oy - gw / 2, gun * 0.9, Math.max(1, gw * 0.3))
    }
    rr(x, c0 - R * 0.95, c0 - R * 0.85, R * 1.8, R * 1.7, R * 0.55); x.fillStyle = color; x.fill(); stroke(x)
  })
  const cap = canvasOf(side, side, (x) => {
    rr(x, c0 - R * 0.8, c0 - R * 0.72, R * 1.5, R * 1.44, R * 0.5); x.fillStyle = shade(color, 0.08); x.fill(); stroke(x)
    x.fillStyle = hi; x.fillRect(c0 - R * 0.7, c0 - R * 0.62, R * 1.1, Math.max(1, R * 0.18))
    x.fillStyle = dark; x.beginPath(); x.arc(c0 - R * 0.25, c0 + R * 0.15, R * 0.3, 0, 7); x.fill()
    // Знак: у своих звезда, у врагов полоса, у босса крест.
    if (opt.mark === 'star') {
      x.fillStyle = '#ffffff'; x.beginPath()
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R * 0.16 : R * 0.38; x.lineTo(c0 + R * 0.3 + Math.cos(a) * r, c0 - R * 0.05 + Math.sin(a) * r) }
      x.closePath(); x.fill()
    } else if (opt.mark === 'cross') { x.fillStyle = '#f2e6c8'; x.fillRect(c0 + R * 0.05, c0 - R * 0.1, R * 0.5, R * 0.16); x.fillRect(c0 + R * 0.22, c0 - R * 0.28, R * 0.16, R * 0.52) }
    else if (opt.mark === 'band') { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(c0 + R * 0.1, c0 - R * 0.6, R * 0.16, R * 1.2) }
  })
  out.tur.push(turBase, barrel, cap)
  return out
}

export function makeArt(scene, L, T, cs) {
  const P = L.palette, look = L.look, st = look.style2d || look.style
  const ink = P.ink || '#22252b', outline = st === 'toon' || st === 'anime' || st === 'pixel'
  const k = (name) => 'tanks2d:' + name + ':' + Math.round(cs) + ':' + look.style + '-' + look.setting
  const put = (name, w, h, draw) => { const key = k(name); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvasOf(w, h, draw)); return key }
  const putC = (name, c) => { const key = k(name); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c); return key }
  const WH = Math.max(3, Math.round(cs * 0.42)) // высота стены
  const dz = Math.max(1, cs * 0.06) // шаг среза танка вверх
  const gcol = st === 'neon' ? NEON_GROUND : GROUND[T.arena.ground] || GROUND.grass

  // Земля арены: кусок 2 на 2 клетки, крапины, швы клеток едва видны.
  const ground = put('ground:' + T.arena.ground, cs * 2, cs * 2, (x, w, h) => {
    const r = rng(17)
    x.fillStyle = gcol[0]; x.fillRect(0, 0, w, h)
    for (let i = 0; i < (w * h) / 30; i++) { x.fillStyle = r() < 0.5 ? gcol[1] : gcol[2]; x.globalAlpha = 0.35 + r() * 0.4; x.fillRect(r() * w, r() * h, 1 + r() * cs * 0.06, 1 + r() * cs * 0.06) }
    x.globalAlpha = 1
    for (let i = 0; i < 4; i++) { x.fillStyle = gcol[1]; x.globalAlpha = 0.25; x.beginPath(); x.ellipse(r() * w, r() * h, cs * (0.3 + r() * 0.4), cs * (0.2 + r() * 0.25), r() * 3, 0, 7); x.fill() }
    x.globalAlpha = 0.08; x.strokeStyle = '#000'; x.lineWidth = 1
    for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * cs, 0); x.lineTo(i * cs, h); x.moveTo(0, i * cs); x.lineTo(w, i * cs); x.stroke() }
    x.globalAlpha = 1
  })
  // За краем арены: та же земля темнее.
  const outer = put('outer:' + T.arena.ground, cs * 2, cs * 2, (x, w, h) => {
    const r = rng(29)
    x.fillStyle = shade(gcol[1], -0.12); x.fillRect(0, 0, w, h)
    for (let i = 0; i < (w * h) / 40; i++) { x.fillStyle = r() < 0.5 ? shade(gcol[1], -0.25) : gcol[0]; x.globalAlpha = 0.3 + r() * 0.3; x.fillRect(r() * w, r() * h, 1 + r() * cs * 0.07, 1 + r() * cs * 0.07) }
    x.globalAlpha = 1
  })
  // Стена: верх клетки и южная грань высотой WH; холст cs на cs + WH.
  const wall = (name, top, sideCol, detail) => put(name, cs, cs + WH, (x, w, h) => {
    x.fillStyle = sideCol; x.fillRect(0, cs, w, WH)
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, h - Math.max(1, WH * 0.2), w, Math.max(1, WH * 0.2))
    x.fillStyle = top; x.fillRect(0, 0, w, cs)
    detail(x, w, h)
    if (outline) { x.strokeStyle = ink; x.lineWidth = Math.max(1, cs * 0.03); x.strokeRect(0.5, 0.5, w - 1, h - 1); x.beginPath(); x.moveTo(0, cs); x.lineTo(w, cs); x.stroke() }
  })
  const brickCol = st === 'neon' ? '#7a3a8a' : '#b5523b'
  const bricks = [1, 2, 3].map((hp) => wall('brick' + hp, brickCol, shade(brickCol, -0.35), (x, w) => {
    const r = rng(5 + hp), rowH = cs / 4
    x.strokeStyle = shade(brickCol, -0.3); x.lineWidth = Math.max(1, cs * 0.03)
    for (let j = 0; j < 4; j++) {
      x.beginPath(); x.moveTo(0, j * rowH); x.lineTo(w, j * rowH); x.stroke()
      for (let i = 0; i < 3; i++) { const bx = (i + (j % 2) * 0.5) * (w / 2.5); x.beginPath(); x.moveTo(bx, j * rowH); x.lineTo(bx, (j + 1) * rowH); x.stroke() }
      x.fillStyle = shade(brickCol, 0.18); x.fillRect(1, j * rowH + 1, w - 2, Math.max(1, rowH * 0.18))
    }
    for (let j = 0; j < 3; j++) { x.fillStyle = shade(brickCol, -0.45); x.fillRect(0, cs + (j + 0.5) * (WH / 3), w, 1) }
    // Сколы: чем меньше прочность, тем больше дыр.
    for (let i = 0; i < (3 - hp) * 4; i++) { x.fillStyle = r() < 0.5 ? '#3a2a22' : shade(brickCol, -0.55); x.beginPath(); x.arc(r() * w, r() * cs, cs * (0.05 + r() * 0.08), 0, 7); x.fill() }
  }))
  const steelCol = st === 'neon' ? '#4a5a8a' : '#9aa3ad'
  const steels = [0, 1].map((dent) => wall('steel' + dent, steelCol, shade(steelCol, -0.4), (x, w) => {
    x.fillStyle = shade(steelCol, 0.25); x.fillRect(cs * 0.12, cs * 0.12, w - cs * 0.24, cs * 0.12)
    x.fillStyle = shade(steelCol, -0.18); x.fillRect(cs * 0.12, cs * 0.12, cs * 0.06, cs * 0.76); x.fillRect(cs * 0.12, cs * 0.82, w - cs * 0.24, cs * 0.06)
    x.fillStyle = shade(steelCol, -0.3)
    for (const [a, b] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) { x.beginPath(); x.arc(a * w, b * cs, cs * 0.05, 0, 7); x.fill() }
    if (dent) { x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(w * 0.55, cs * 0.45, cs * 0.16, 0, 7); x.fill() }
  }))
  // Рамка арены: бетонные блоки.
  const rimCol = st === 'neon' ? '#2c2a44' : '#8d8a82'
  const rim = wall('rim', rimCol, shade(rimCol, -0.38), (x, w) => {
    x.fillStyle = shade(rimCol, 0.12); x.fillRect(2, 2, w - 4, cs * 0.14)
    x.strokeStyle = shade(rimCol, -0.2); x.lineWidth = 1; x.strokeRect(cs * 0.08, cs * 0.08, w - cs * 0.16, cs * 0.84)
  })
  const shellKey = (heavy) => put('shell' + (heavy ? 'H' : ''), cs * 0.5, cs * 0.5, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    g.addColorStop(0, heavy ? 'rgba(255,190,90,.9)' : 'rgba(255,240,180,.85)'); g.addColorStop(1, 'rgba(255,160,60,0)')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.fillStyle = heavy ? '#ff8a3d' : '#fff6d8'; x.beginPath(); x.ellipse(w / 2, h / 2, w * (heavy ? 0.24 : 0.2), h * (heavy ? 0.13 : 0.1), 0, 0, 7); x.fill()
  })
  const print = put('print', cs * 0.2, cs * 0.12, (x, w, h) => { x.fillStyle = 'rgba(30,24,18,.5)'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(30,24,18,.35)'; x.fillRect(0, h * 0.4, w, h * 0.2) })
  const shadow = (size) => put('shadow' + size, cs * size * 1.2, cs * size * 1.0, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(0.7, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g; x.save(); x.scale(1, h / w); x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, 7); x.restore(); x.fill()
  })
  const ring = (col) => put('ring' + col, cs, cs, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w / 2)
    g.addColorStop(0, col + '00'); g.addColorStop(0.6, col + '88'); g.addColorStop(1, col + '00')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
  })
  // Подсветка штаба под огнём: красный круг.
  const alarm = put('alarm', cs * 3, cs * 3, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,60,40,.5)'); g.addColorStop(1, 'rgba(255,60,40,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) })
  // Танки: ключи срезов по виду, цвету и знаку.
  const cache = new Map()
  function tank(kind, color, mark) {
    const id = kind + color + (mark || '')
    if (cache.has(id)) return cache.get(id)
    const S = tankSlices(kind, color, cs, { outline, ink, mark, track: st === 'neon' ? '#1a1a2a' : '#2d2f33' })
    const name = 'tank:' + id
    const keys = {
      hull: S.hull.map((c, i) => putC(name + ':h' + i, c)),
      tur: S.tur.map((c, i) => putC(name + ':t' + i, c)),
      tracks: S.tracks.map((pair, i) => pair.map((c, f) => putC(name + ':k' + i + f, c))),
      dz, side: S.side,
    }
    cache.set(id, keys)
    return keys
  }
  return { tank, brick: (hp) => bricks[Math.max(0, Math.min(2, (hp | 0) - 1))], steel: (hp) => steels[hp < 4 ? 1 : 0], rim, ground, outer, shell: shellKey, print, shadow, ring, alarm, WH, dz }
}

// Значок танка для окон: стопка срезов на холсте, вид три четверти.
export function tankIcon(T, look, size, color, kind) {
  const st = look.style2d || look.style, outline = st === 'toon' || st === 'anime' || st === 'pixel'
  const cs = size * 0.8
  const S = tankSlices(kind || 'player', color || T.tank.color, cs, { outline, ink: look.palette.ink || '#22252b', mark: 'star' })
  const dz = cs * 0.07
  return canvasOf(size, size, (x, w, h) => {
    const layers = [...S.tracks.map((p) => p[0]), ...S.hull, ...S.tur]
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(w / 2, h * 0.62, w * 0.36, h * 0.2, 0, 0, 7); x.fill()
    layers.forEach((c, i) => {
      x.save(); x.translate(w / 2, h * 0.6 - i * dz); x.scale(1, 0.62); x.rotate(-0.6)
      x.drawImage(c, -c.width / 2, -c.height / 2); x.restore()
    })
  })
}
