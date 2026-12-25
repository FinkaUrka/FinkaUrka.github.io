/*
 * look3d-house.js: дом (предмет building в look3d-parts.js) из деталей с чёткими гранями.
 *
 * Стены не одна коробка, а то, из чего здание читается издали: цоколь, первый этаж (витрина с навесом,
 * двери или аркада), этажи с окнами в нишах (стекло внутри, простенки и пояса этажей поверх), по краю
 * крыши парапет или карниз, на крыше 1-3 мелочи (короб вентиляции, бак, антенна, выход на крышу).
 * Типы: жилой (окна сеткой, иногда балконы-лоджии), офис (стеклянные ленты этажей), старый кирпичный
 * (выступающие пояса, тяжёлый карниз, иногда пожарная лестница). Иногда уступ (верх уже низа) или две
 * секции разной высоты. Ночью (o.night) окна горят выборочно, в неоновых сеттингах вывески.
 *
 * Цена: дом ставится сотнями экземпляров, поэтому всё из коробок flat (12 треугольников) и редких
 * цилиндров; простенок и пояс проходят сквозь дом и рисуют окна сразу на двух сторонах. Детали с
 * ink: 1 (углы, цоколь, крыша) дают обводку стиля, мелочь без неё (look3d-parts.js merge).
 * Габарит: не шире прежней коробки (половины w и d), навесы, балконы и лестница внутри него.
 */
import * as THREE from 'three'
import { P, mix, shade, tag } from './look3d-base.js'

// Стекло окна в нише: только две лицевые плоскости (напротив друг друга по оси z или x), бока спрятаны
// в стене. 4 треугольника вместо 12 у коробки: ночью таких стёкол на доме десятки.
const PANES = {}
function paneGeo(axis) {
  if (PANES[axis]) return PANES[axis]
  const q = axis === 'z'
    ? [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]
    : [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3))
  const n = axis === 'z' ? [0, 0, 1] : [1, 0, 0], m = n.map((v) => -v)
  g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n, ...m, ...m, ...m, ...m], 3))
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  g.computeBoundingBox()
  return (PANES[axis] = g)
}
// Коробка без верха и низа (простенок, угол, стекло этажей): их закрывают пояса, крыша и парапет. 8 треугольников.
let TUBE = null
function tubeGeo() {
  if (TUBE) return TUBE
  const b = new THREE.BoxGeometry(2, 2, 2), ix = b.index.array, keep = []
  for (const f of [0, 1, 4, 5]) for (let i = 0; i < 6; i++) keep.push(ix[f * 6 + i])
  b.setIndex(keep)
  b.computeBoundingBox()
  return (TUBE = b)
}

// Сеттинги с неоном (вывески, цветные огни) и старые (без офисов и антенн, на крыше трубы).
const NEON = { cyberpunk: 1, retro: 1 }
const OLD = { medieval: 1, fantasy: 1 }

export function houseParts(c, r, o = {}) {
  // Первые четыре случайных числа как у прежней коробки: размеры и цвет стен те же при том же зерне.
  const w = 1.6 + r() * 1.2, d = 1.6 + r() * 1.2, h = o.h || 2.5 + r() * 4.5
  const wall0 = [c.scenery, shade(c.scenery, -0.08), mix(c.scenery, c.accent, 0.25), mix(c.scenery, c.sky, 0.3)][Math.floor(r() * 4)]
  const H = h * 2, night = !!o.night, setting = o.setting || '', neon = !!NEON[setting], old = !!OLD[setting]
  // Тип: офис чаще у высоких, кирпичный у низких; в старых сеттингах только кирпичный и жилой.
  const roll = r()
  const type = old ? (roll < 0.7 ? 'brick' : 'flat') : H > 9 ? (roll < 0.45 ? 'office' : roll < 0.85 ? 'flat' : 'brick') : (roll < 0.25 ? 'office' : roll < 0.65 ? 'flat' : 'brick')
  // В старых сеттингах стены от камня и штукатурки (у них scenery бывает зелёным), кирпич темнее.
  const brickCol = old ? mix('#9a5440', c.rock, 0.3) : mix(neon ? shade('#8a4636', -0.35) : '#9a5440', c.scenery, 0.18)
  const plaster = old ? mix(c.rock, '#efe2c4', 0.45) : wall0
  const wall = type === 'brick' ? shade(brickCol, (r() - 0.5) * 0.12) : type === 'office' ? mix(wall0, '#c9ced6', neon ? 0.1 : 0.35) : plaster
  const trim = type === 'brick' ? mix(wall, '#f1e6d2', neon ? 0.25 : 0.55) : shade(wall, -0.16)
  const roofCol = mix(shade(wall, -0.3), '#5a5f6a', 0.5), metal = neon ? '#3a3f55' : '#8d939e', dark = mix(c.ink || '#1d2233', wall, 0.25)
  const glass = type === 'office' ? mix(c.sky, '#24425e', neon ? 0.75 : 0.45) : night ? mix('#141a2c', c.sky, 0.25) : mix(shade(c.sky, -0.3), '#33465e', 0.35)
  const glassGlow = night ? 0 : type === 'office' ? 0.28 : 0.15
  const lit = neon ? [mix(c.accent, '#ffffff', 0.3), '#ffc46a', mix(c.danger, '#ffffff', 0.25), c.accent, '#ffb35a'] : ['#ffd27a', '#ffe0a0', '#ffc35a', mix(c.accent, '#ffffff', 0.5), '#ffcf86']
  const out = []
  // Деталь стены: острая коробка, своя тень низа ao (по умолчанию склейки), ink: обводка стиля.
  const box = (col, s, p, ext) => { const pc = P('flat', col, s, p); if (ext) Object.assign(pc, ext); out.push(pc); return pc }
  const glassPc = (col, s, p, g) => box(col, s, p, { glow: g, surf: 0, ao: 0 })

  // Навесы, балконы и лестница не выходят за прежний габарит: тело дома уже на их вынос.
  const lowScale = Math.min(1, H / 6)
  const plinth = 0.2 + 0.25 * lowScale, g1 = plinth + 1.0 + 0.5 * lowScale
  const ground = H < 3.2 ? 'shop' : ['shop', 'shop', 'door', 'arcade'][Math.floor(r() * 4)]
  const balc = type === 'flat' && H > 5 && r() < 0.5, fire = type === 'brick' && H > 5 && r() < 0.55
  const awning = ground === 'shop' && r() < 0.75
  const bw = w - (fire ? 0.42 : 0.04), bd = d - (balc || awning || ground === 'door' ? 0.34 : 0.04)

  // ---- цоколь и первый этаж ----
  box(shade(wall, type === 'brick' ? -0.3 : -0.35), [bw + 0.05, plinth / 2, bd + 0.05], [0, plinth / 2, 0], { ink: 1 })
  const gh = (g1 - plinth) / 2, gy = plinth + gh
  if (ground === 'arcade') {
    // Аркада: стекло глубоко внутри, столбы по краю.
    glassPc(night ? '#d89a58' : glass, [bw - 0.32, gh, bd - 0.32], [0, gy, 0], night && r() < 0.7 ? 0.62 : glassGlow)
    const n = Math.max(2, Math.round(bw / 0.9))
    for (let k = 0; k <= n; k++) box(trim, [0.12, gh, bd], [-bw + 0.12 + (k * (bw - 0.12) * 2) / n, gy, 0], { ao: 0 })
    for (const s of [-1, 1]) box(trim, [bw, 0.1, 0.12], [0, g1 - 0.2, s * (bd - 0.12)], { ao: 0 })
  } else if (ground === 'shop') {
    // Витрина на длинных сторонах: стекло чуть внутри, по краям простенки (они же глухие торцы).
    const warm = mix('#e0a860', c.accent, neon ? 0.55 : 0.15)
    glassPc(night ? warm : mix(glass, '#ffffff', 0.12), [bw - 0.08, gh, bd - 0.08], [0, gy, 0], night && r() < 0.8 ? 0.62 : glassGlow)
    for (const s of [-1, 1]) box(wall, [0.24, gh, bd], [s * (bw - 0.24), gy, 0], { ao: 0 })
    if (bw > 1.6) box(wall, [0.1, gh, bd], [0, gy, 0], { ao: 0 })
  } else {
    // Глухой первый этаж с дверями на длинных сторонах, над дверью козырёк.
    box(wall, [bw, gh, bd], [0, gy, 0], { ao: 0 })
    for (const s of [-1, 1]) {
      const x = s * bw * 0.35
      box(dark, [0.3, gh * 0.8, 0.03], [x, plinth + gh * 0.8, s * bd], { surf: 0, ao: 0 })
      box(trim, [0.42, 0.04, 0.17], [x, g1 - 0.14, s * (bd + 0.17)], { ao: 0 })
    }
  }
  // Пояс над первым этажом (на нём вывеска магазина ночью).
  box(trim, [bw + 0.03, 0.1, bd + 0.03], [0, g1 - 0.02, 0], { ao: 0, ink: 1 })
  if (awning) {
    const col = [c.danger, c.accent, mix(c.danger, '#ffffff', 0.2), shade(c.accent, -0.2)][Math.floor(r() * 4)]
    for (const s of [-1, 1]) box(col, [bw * 0.62, 0.06, 0.19], [0, g1 - 0.26, s * (bd + 0.15)], { r: [s * 0.5, 0, 0], ao: 0 })
  }
  if (ground === 'shop' && night && (neon || r() < 0.4)) {
    // Вывеска над витриной: светящаяся полоса на поясе.
    const col = r() < 0.5 ? c.accent : c.danger
    for (const s of [-1, 1]) box(col, [bw * 0.45, 0.07, 0.02], [0, g1 - 0.02, s * (bd + 0.04)], { glow: 1 })
  }

  // ---- этажи: одна или две части (уступ или две секции) ----
  const top = H - (type === 'brick' ? 0.18 : 0.1)
  const blocks = []
  const form = H < 6 ? 'one' : r() < 0.22 ? 'setback' : r() < 0.28 ? 'twin' : 'one'
  if (form === 'setback') {
    const ys = g1 + (top - g1) * (0.55 + r() * 0.15)
    blocks.push({ cx: 0, cz: 0, w: bw, d: bd, y0: g1, y1: ys })
    blocks.push({ cx: 0, cz: 0, w: bw * 0.7, d: bd * 0.74, y0: ys + 0.08, y1: top })
  } else if (form === 'twin') {
    const xs = -bw + bw * 2 * (0.45 + r() * 0.15), low = g1 + (top - g1) * (0.5 + r() * 0.2)
    const tall = r() < 0.5
    blocks.push({ cx: (-bw + xs) / 2, cz: 0, w: (xs + bw) / 2, d: bd, y0: g1, y1: tall ? top : low })
    blocks.push({ cx: (xs + bw) / 2, cz: 0, w: (bw - xs) / 2, d: bd * 0.92, y0: g1, y1: tall ? low : top })
  } else blocks.push({ cx: 0, cz: 0, w: bw, d: bd, y0: g1, y1: top })
  // Совсем низкий дом (o.h меньше 1,1): только первый этаж, сверху плита крыши.
  if (g1 >= top - 0.4) { blocks.length = 0; box(roofCol, [bw, 0.06, bd], [0, g1 + 0.02, 0], { ink: 1, surf: 'roof' }) }

  const nightP = neon ? 0.48 : 0.4
  for (const B of blocks) floors(B)

  function floors(B) {
    const fh0 = type === 'brick' ? 1.2 : 1.1, n = Math.max(1, Math.round((B.y1 - B.y0) / fh0)), fh = (B.y1 - B.y0) / n
    const { cx, cz } = B, hy = (B.y1 - B.y0) / 2, my = B.y0 + hy
    const rc = type === 'office' ? 0.06 : 0.12, cw = type === 'office' ? 0.1 : type === 'brick' ? 0.24 : 0.2
    // Стекло (ниши окон) сплошным ядром.
    glassPc(glass, [B.w - rc, hy, B.d - rc], [cx, my, cz], glassGlow).shape = tubeGeo()
    // Углы: выступают чуть дальше всего (обводка стиля по силуэту).
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(wall, [cw, hy, cw], [cx + sx * (B.w - cw + 0.02), my, cz + sz * (B.d - cw + 0.02)], { ink: 1, shape: tubeGeo() })
    // Пояса этажей: у офиса и жилого вровень со стеной, у кирпичного выступают карнизиками.
    const band = type === 'office' ? 0.2 : type === 'brick' ? 0.22 : 0.24, bo = type === 'brick' ? 0.035 : 0
    for (let f = 0; f <= n; f++) {
      const y = B.y0 + f * fh, hb = f === 0 || f === n ? band * 0.6 : band
      box(f === n ? trim : type === 'brick' && f ? trim : wall, [B.w + bo, hb, B.d + bo], [cx, f === 0 ? y + hb : f === n ? y - hb : y, cz], { ao: 0 })
    }
    // Простенки между окнами: сквозь дом, рисуют обе стороны сразу.
    const pier = type === 'office' ? 0.03 : type === 'brick' ? 0.24 : 0.17, step = type === 'office' ? 0.85 : type === 'brick' ? 1.05 : 0.95
    const nx = Math.max(1, Math.round((B.w * 2 - cw * 2) / step)), nz = Math.max(1, Math.round((B.d * 2 - cw * 2) / step))
    const sx = (B.w * 2 - cw * 2) / nx, sz = (B.d * 2 - cw * 2) / nz
    const pc = type === 'office' ? shade(wall, -0.1) : wall
    for (let k = 1; k < nx; k++) box(pc, [pier, hy, B.d + 0.015], [cx - B.w + cw + k * sx, my, cz], { ao: 0, shape: tubeGeo() })
    for (let k = 1; k < nz; k++) box(pc, [B.w + 0.015, hy, pier], [cx, my, cz - B.d + cw + k * sz], { ao: 0, shape: tubeGeo() })
    // Окна: ночью горят выборочно, днём часть стёкол бликует. Стекло окна сквозь дом: пара окон на двух сторонах.
    const winH = fh / 2 - band + 0.01, depthZ = B.d - rc + 0.02, depthX = B.w - rc + 0.02
    if (type === 'office') {
      // Лента этажа горит кусками (половина стороны), иногда целый этаж.
      for (let f = 0; f < n; f++) {
        const y = B.y0 + f * fh + fh / 2
        if (night) {
          for (const s of [-1, 1]) if (r() < nightP) glassPc(lit[Math.floor(r() * lit.length)], [B.w / 2 - cw, winH, depthZ], [cx + s * B.w / 2, y, cz], 0.9).shape = paneGeo('z')
          for (const s of [-1, 1]) if (r() < nightP * 0.8) glassPc(lit[Math.floor(r() * lit.length)], [depthX, winH, B.d / 2 - cw], [cx, y, cz + s * B.d / 2], 0.9).shape = paneGeo('x')
        } else if (r() < 0.35) glassPc(mix(glass, '#ffffff', 0.35), [B.w / 2 - cw, winH, depthZ], [cx + (r() < 0.5 ? -1 : 1) * B.w / 2, y, cz], 0.35).shape = paneGeo('z')
      }
    } else {
      const pane = (x, y, z, sw, alongX, col, g) => Object.assign(glassPc(col, alongX ? [sw, winH, depthZ] : [depthX, winH, sw], [x, y, z], g), { shape: paneGeo(alongX ? 'z' : 'x') })
      for (let f = 0; f < n; f++) {
        const y = B.y0 + f * fh + fh / 2
        for (let k = 0; k < nx; k++) {
          const x = cx - B.w + cw + (k + 0.5) * sx, sw = sx / 2 - pier
          if (night) { if (r() < nightP) pane(x, y, cz, sw, true, lit[Math.floor(r() * lit.length)], 0.92) } else if (r() < 0.14) pane(x, y, cz, sw, true, mix(glass, '#ffffff', 0.4), 0.3)
        }
        for (let k = 0; k < nz; k++) {
          const z = cz - B.d + cw + (k + 0.5) * sz, sw = sz / 2 - pier
          if (night) { if (r() < nightP) pane(cx, y, z, sw, false, lit[Math.floor(r() * lit.length)], 0.92) } else if (r() < 0.14) pane(cx, y, z, sw, false, mix(glass, '#ffffff', 0.4), 0.3)
        }
      }
      // Балконы-лоджии: столбик выступов на длинных сторонах (одна коробка сквозь дом на этаж).
      if (balc && B === blocks[0]) {
        const cols = nx > 2 ? [Math.floor(r() * nx), r() < 0.5 ? -1 : (Math.floor(nx / 2) + 1 + Math.floor(r() * (nx - 1))) % nx] : [Math.floor(r() * nx)]
        const bc = r() < 0.5 ? trim : mix(wall, '#ffffff', 0.25)
        for (const k of cols) {
          if (k < 0) continue
          const x = cx - B.w + cw + (k + 0.5) * sx
          for (let f = 0; f < n; f++) box(bc, [sx / 2 - 0.06, 0.2, B.d + 0.3], [x, B.y0 + f * fh + 0.2, cz], { ao: 0 })
        }
      }
    }
    // Крыша части: плита внутри парапета или карниза, у кирпичного карниз с выносом.
    const roofY = B.y1
    box(roofCol, [B.w - 0.05, 0.06, B.d - 0.05], [cx, roofY + 0.02, cz], { ink: 1, surf: 'roof' })
    if (type === 'brick') {
      box(trim, [B.w + 0.1, 0.09, B.d + 0.1], [cx, roofY - 0.03, cz], { ink: 1 })
      box(shade(trim, -0.12), [B.w + 0.05, 0.05, B.d + 0.05], [cx, roofY - 0.17, cz], { ao: 0 })
    }
    // Парапет по краю крыши: четыре низкие стенки, сверху ночью в неоне светящаяся кромка.
    const ph = type === 'office' ? 0.2 : 0.17, pt = 0.09, py = roofY + ph
    const pcol = type === 'brick' ? wall : trim
    for (const s of [-1, 1]) {
      box(pcol, [B.w, ph, pt], [cx, py, cz + s * (B.d - pt)], { ink: 1 })
      box(pcol, [pt, ph, B.d - pt * 2], [cx + s * (B.w - pt), py, cz], { ink: 1 })
    }
    if (night && neon && r() < 0.6) {
      const col = r() < 0.5 ? c.accent : c.danger, s = r() < 0.5 ? -1 : 1
      box(col, [B.w, 0.025, 0.03], [cx, roofY + ph * 2 + 0.02, cz + s * (B.d - 0.02)], { glow: 1 })
    }
    B.roof = roofY + 0.08
  }

  // ---- крыша: 1-3 мелочи на самой высокой части ----
  const tb = blocks.reduce((a, b) => (!a || b.y1 > a.y1 ? b : a), null)
  if (tb) {
    const kinds = old ? ['chimney', 'chimney', 'exit'] : ['vent', 'tank', 'antenna', 'exit', 'vent']
    const n = 1 + Math.floor(r() * 3), used = []
    for (let i = 0; i < n; i++) {
      const kind = kinds[Math.floor(r() * kinds.length)]
      if (used.includes(kind) && kind !== 'vent') continue
      used.push(kind)
      const x = tb.cx + (r() - 0.5) * (tb.w - 0.7) * 1.6, z = tb.cz + (r() - 0.5) * (tb.d - 0.7) * 1.6, y = tb.roof
      if (kind === 'vent') {
        const sx = 0.2 + r() * 0.18, sz = 0.16 + r() * 0.14
        box(metal, [sx, 0.17, sz], [x, y + 0.17, z], { surf: 'metal', ink: 1 })
        box(shade(metal, -0.25), [sx * 0.55, 0.03, sz * 0.55], [x, y + 0.36, z], { surf: 'metal', ao: 0 })
      } else if (kind === 'tank') {
        const tc = old ? c.wood : mix(c.wood, metal, 0.4)
        for (const [lx, lz] of [[-0.18, -0.18], [0.18, 0.18], [-0.18, 0.18], [0.18, -0.18]]) box(dark, [0.025, 0.14, 0.025], [x + lx, y + 0.14, z + lz], { ao: 0 })
        out.push(Object.assign(P('cyl', tc, [0.3, 0.3, 0.3], [x, y + 0.58, z]), { surf: 'wood', ink: 1 }))
        out.push(Object.assign(P('cone', shade(tc, -0.2), [0.32, 0.14, 0.32], [x, y + 1.02, z]), { surf: 'wood', ao: 0 }))
      } else if (kind === 'antenna') {
        const ah = 0.7 + r() * 0.7
        out.push(Object.assign(P('cyl', metal, [0.025, ah / 2, 0.025], [x, y + ah / 2, z]), { surf: 'metal' }))
        box(metal, [0.18, 0.012, 0.012], [x, y + ah * 0.75, z], { ao: 0 })
        box(night ? c.danger : shade(metal, -0.3), [0.04, 0.04, 0.04], [x, y + ah + 0.03, z], { glow: night ? 1 : 0, ao: 0 })
      } else if (kind === 'exit') {
        const ex = Math.max(tb.cx - tb.w + 0.5, Math.min(tb.cx + tb.w - 0.5, x)), ez = Math.max(tb.cz - tb.d + 0.4, Math.min(tb.cz + tb.d - 0.4, z))
        box(trim, [0.36, 0.32, 0.3], [ex, y + 0.32, ez], { ink: 1 })
        box(dark, [0.15, 0.24, 0.02], [ex, y + 0.25, ez + 0.3], { surf: 0, ao: 0 })
      } else if (kind === 'chimney') {
        box(shade(brickCol, -0.1), [0.16, 0.38, 0.16], [x, y + 0.38, z], { ink: 1 })
        box(shade(brickCol, -0.35), [0.2, 0.04, 0.2], [x, y + 0.78, z], { ao: 0 })
      }
    }
  }

  // ---- пожарная лестница у кирпичного: площадки на этажах вдоль боковой стены ----
  if (fire && blocks.length) {
    const B = blocks[0], n = Math.max(1, Math.round((B.y1 - B.y0) / 1.2)), fh = (B.y1 - B.y0) / n, s = r() < 0.5 ? -1 : 1
    const x0 = s * (bw + 0.02), x1 = s * (bw + 0.36), half = Math.min(0.75, bd * 0.45), ir = '#2b2e36'
    for (let f = 0; f < n; f++) {
      const y = B.y0 + f * fh + 0.05
      box(ir, [0.18, 0.025, half], [(x0 + x1) / 2, y, 0], { ao: 0, surf: 'metal' })
      box(ir, [0.012, 0.16, half], [x1, y + 0.17, 0], { ao: 0, surf: 'metal' })
      if (f < n - 1) box(ir, [0.13, 0.02, Math.hypot(fh, half * 1.6) / 2], [(x0 + x1) / 2, y + fh / 2, 0], { r: [(f % 2 ? 1 : -1) * Math.atan2(fh, half * 1.6), 0, 0], ao: 0, surf: 'metal' })
    }
    for (const z of [-half, half]) box(ir, [0.018, (B.y1 - B.y0) / 2, 0.018], [x1, (B.y0 + B.y1) / 2, z], { ao: 0, surf: 'metal' })
  }

  // ---- неоновая вывеска на углу: тёмная рамка, внутри свечение ----
  if (night && (neon || r() < 0.25) && H > 4) {
    const col = r() < 0.5 ? c.danger : c.accent, sx = r() < 0.5 ? -1 : 1, sz = r() < 0.5 ? -1 : 1
    const sh = Math.min(1.6, (H - g1) * 0.3), sy = g1 + 0.4 + r() * Math.max(0.1, H - g1 - sh * 2 - 0.8) + sh
    // Вывеска поперёк стены (видна вдоль улицы): тёмная рамка, внутри светящаяся полоса.
    const x = sx * (bw * 0.82), z = sz * (bd + 0.13)
    box(dark, [0.035, sh + 0.06, 0.13], [x, sy, z], { ao: 0, surf: 0 })
    box(col, [0.05, sh, 0.1], [x, sy, z], { glow: 1 })
  }
  // Стены: кладка библиотеки текстур (штукатурка, бетон, кирпич); стекло, огни и помеченное не трогает.
  return tag(out, 'wall')
}
