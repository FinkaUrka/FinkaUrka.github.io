/*
 * genre-builder-land2d.js: земля 2D-вида стройки (genre-builder-view2d.js) на холсте, без Phaser. Участок клеток и
 * полоса окружения за краем одной картинкой: земля сеттинга пятнами, у леса и скал свой грунт, мокрый песок у воды,
 * клетки воды прозрачны (под ними плитка воды с течением), пена у берега отдельным холстом (мерцает). Дороги по
 * соседям (16 видов склейки) по эпохе: old грунтовка с камешками, now асфальт с бордюром и разметкой, future
 * панели со светящейся полосой. Свои предметы окружения, которых нет в look2d: кактус, коралл, водоросли, кристаллы,
 * гриб, пальма. Значки нужд эмодзи в кружке. Пиксельные стили по точкам с дизерингом Байера (16 точек на клетку).
 *
 *   const N = makeLand(T, look, art)    N.ground(map, m) -> { canvas, foam, GA }   N.water() N.road(mask) N.prop(kind, i)
 */
import { canvas } from './genre-builder-art2d.js'

const G = () => globalThis.Golem
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)
const rgb = (hex) => { const s = String(hex).replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const bay = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16
const hash = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
// Плавный шум 0..1 по сетке s; wrap: без шва (плитка воды).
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
// Расстояние в точках до маски (две прохода, 1 и 1.4).
function chamfer(m, w, h) {
  const D = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) D[i] = m[i] ? 0 : 1e4
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 1e4 : D[y * w + x])
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4) }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (D[i]) D[i] = Math.min(D[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4) }
  return D
}
export function waterColor(look) {
  const p = look.palette
  return { underwater: mix(p.horizon, p.sky, 0.3), cyberpunk: mix(p.path, p.accent, 0.3), retro: mix(p.sky, p.danger, 0.25), space: mix(p.sky, p.accent, 0.35), fantasy: mix(p.sky, '#38b6c8', 0.55) }[look.setting] || mix(p.sky, '#1f6f9e', 0.6)
}
const GRASS = new Set(['nature', 'medieval', 'fantasy', 'modern'])
const URBAN = new Set(['modern', 'cyberpunk', 'retro'])

export function makeLand(T, look, art) {
  const pix = art.pix, c = art.c, set = T.setting, era = T.era, GA = pix ? 16 : 32, CELL = art.CELL
  const ground0 = T.map.ground || c.ground
  const wc = waterColor(look)

  // ---------- земля ----------
  function ground(map, m) {
    const W = map.W, H = map.H, CW = W + m * 2, CH = H + m * 2, PW = CW * GA, PH = CH * GA
    const side = T.map.water
    const tAt = (x, z) => {
      if (x >= 0 && z >= 0 && x < W && z < H) return map.t[z * W + x]
      if (!side) return 0
      if ((side === 'south' && z >= H) || (side === 'north' && z < 0) || (side === 'east' && x >= W) || (side === 'west' && x < 0)) return 1
      const cx = Math.max(0, Math.min(W - 1, x)), cz = Math.max(0, Math.min(H - 1, z))
      return map.t[cz * W + cx] === 1 ? 1 : 0
    }
    const cellT = new Uint8Array(CW * CH)
    for (let z = 0; z < CH; z++) for (let x = 0; x < CW; x++) cellT[z * CW + x] = tAt(x - m, z - m)
    const wet = new Uint8Array(PW * PH), dry = new Uint8Array(PW * PH)
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const w = cellT[Math.floor(y / GA) * CW + Math.floor(x / GA)] === 1; wet[y * PW + x] = w ? 1 : 0; dry[y * PW + x] = w ? 0 : 1 }
    const toWater = chamfer(wet, PW, PH), toLand = chamfer(dry, PW, PH)
    const nz = vnoise(PW, PH, GA * 1.5, T.seed * 7 + 3), nz2 = vnoise(PW, PH, GA * 0.35, T.seed * 11 + 5)
    const base = rgb(ground0), outer = rgb(mix(shade(ground0, -0.1), c.scenery || ground0, 0.18)), forest = rgb(shade(mix(ground0, c.leaf, 0.35), -0.1)), rocky = rgb(mix(ground0, c.rock, 0.4))
    const sand = rgb(mix(c.path, '#e9d6a0', 0.3)), damp = rgb(shade(mix(c.path, ground0, 0.4), -0.18))
    const cv = canvas(PW, PH), x = cv.getContext('2d'), img = x.createImageData(PW, PH), d = img.data
    const shoreW = pix ? 2.2 : 4.5
    for (let y = 0; y < PH; y++) for (let px = 0; px < PW; px++) {
      const i = y * PW + px, k = i * 4
      if (wet[i]) continue
      const cx = Math.floor(px / GA) - m, cz = Math.floor(y / GA) - m, t = cellT[(cz + m) * CW + cx + m]
      const inside = cx >= 0 && cz >= 0 && cx < W && cz < H
      let col = !inside ? outer : t === 2 ? forest : t === 3 ? rocky : base
      // Пятна земли: светлее и темнее; в пикселях три тона порогом Байера.
      let v = (nz[i] - 0.5) * 0.22 + (nz2[i] - 0.5) * 0.08
      if (pix) v = v + (bay(px, y) - 0.5) * 0.14 > 0.05 ? 0.07 : v + (bay(px, y) - 0.5) * 0.14 < -0.05 ? -0.07 : 0
      col = col.map((ch) => ch * (1 + v))
      const dw = toWater[i]
      if (side && dw < shoreW * 0.5) col = damp
      else if (side && dw < shoreW) col = sand
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255
    }
    // Граница участка: тонкая тёмная полоса снаружи по суше (по воде не видна).
    const u = pix ? 1 : 2, x0 = m * GA, y0 = m * GA, x1 = x0 + W * GA, y1 = y0 + H * GA
    for (let y = y0 - u * 2; y < y1 + u * 2; y++) for (let px = x0 - u * 2; px < x1 + u * 2; px++) {
      if (px >= x0 && px < x1 && y >= y0 && y < y1) continue
      const i = y * PW + px, k = i * 4
      if (px < 0 || y < 0 || px >= PW || y >= PH || wet[i]) continue
      d[k] *= 0.78; d[k + 1] *= 0.78; d[k + 2] *= 0.78
    }
    x.putImageData(img, 0, 0)
    detail(x, cellT, CW, CH)
    // Город за краем участка (сеттинги города): кольцо улиц, кварталы крыш; там вид не сажает лес (busy).
    const busy = new Uint8Array(CW * CH)
    if (URBAN.has(set) && era !== 'old') town(x, cellT, CW, CH, m, W, H, busy)
    // Пена у берега: отдельный холст, вид мерцает её прозрачностью.
    const foam = side ? canvas(PW, PH) : null
    if (foam) {
      const fx = foam.getContext('2d'), fi = fx.createImageData(PW, PH), fd = fi.data
      for (let i = 0; i < PW * PH; i++) {
        if (!wet[i]) continue
        const dl = toLand[i], y = Math.floor(i / PW), px = i % PW
        const on = dl < (pix ? 1.5 : 2.6) || (dl < (pix ? 3.2 : 6) && hash(px >> (pix ? 1 : 2), y >> (pix ? 1 : 2), 9) < 0.35)
        if (on) { const k = i * 4; fd[k] = fd[k + 1] = fd[k + 2] = 255; fd[k + 3] = dl < 1.5 ? 235 : 150 }
      }
      fx.putImageData(fi, 0, 0)
    }
    return { canvas: cv, foam, GA, PW, PH, busy: (cx, cz) => busy[(cz + m) * CW + cx + m] === 1 }
  }
  function town(x, cellT, CW, CH, m, W, H, busy) {
    const md = (v, n) => ((v % n) + n) % n, u = pix ? 1 : 2
    const kind = (ox, oz) => {
      if (ox >= -1 && oz >= -1 && ox <= W && oz <= H) return 0 // участок и газон вокруг
      if (ox >= -2 && oz >= -2 && ox <= W + 1 && oz <= H + 1) return 1 // кольцо улиц
      return md(ox + 2, 5) === 0 || md(oz + 2, 5) === 0 ? 1 : 2
    }
    const dry = (gx, gz) => gx >= 0 && gz >= 0 && gx < CW && gz < CH && cellT[gz * CW + gx] !== 1
    const ROOFS = ['#8b8f96', '#a6553f', '#6d717a', '#b9b4a8', '#4f5560', '#8a6a52', '#9a7a5a']
    for (let gz = 0; gz < CH; gz++) for (let gx = 0; gx < CW; gx++) {
      const ox = gx - m, oz = gz - m, k = kind(ox, oz)
      // У воды и на шаг от неё (мокрый песок) ничего не строим.
      if (!k || !dry(gx, gz) || !dry(gx + 1, gz) || !dry(gx - 1, gz) || !dry(gx, gz + 1) || !dry(gx, gz - 1)) continue
      const X0 = gx * GA, Y0 = gz * GA, r = (n) => hash(gx, gz, 70 + n)
      if (k === 1) {
        busy[gz * CW + gx] = 1
        x.fillStyle = mix(ROAD, ground0, 0.12); x.fillRect(X0, Y0, GA, GA)
        x.fillStyle = mix('#c9ccd2', ground0, 0.2)
        if (kind(ox, oz - 1) !== 1) x.fillRect(X0, Y0, GA, u * 2)
        if (kind(ox, oz + 1) !== 1) x.fillRect(X0, Y0 + GA - u * 2, GA, u * 2)
        if (kind(ox - 1, oz) !== 1) x.fillRect(X0, Y0, u * 2, GA)
        if (kind(ox + 1, oz) !== 1) x.fillRect(X0 + GA - u * 2, Y0, u * 2, GA)
        continue
      }
      if (r(0) > 0.82) continue // двор с деревом
      busy[gz * CW + gx] = 1
      const i = Math.round(GA * (0.1 + r(1) * 0.08)), col = mix(ROOFS[Math.floor(r(2) * ROOFS.length)], ground0, 0.18)
      x.fillStyle = 'rgba(0,0,0,.32)'; x.fillRect(X0 + i + u * 2, Y0 + i + u * 2, GA - i * 2, GA - i * 2)
      x.fillStyle = col; x.fillRect(X0 + i, Y0 + i, GA - i * 2, GA - i * 2)
      x.fillStyle = mix(col, '#ffffff', 0.25); x.fillRect(X0 + i, Y0 + i, GA - i * 2, u)
      x.fillStyle = shade(col, -0.25); x.fillRect(X0 + i, Y0 + GA - i - u, GA - i * 2, u)
      if (r(3) < 0.6) { const s = Math.max(u * 2, Math.round(GA * 0.16)); x.fillStyle = shade(col, r(4) < 0.5 ? -0.2 : 0.2); x.fillRect(X0 + i + Math.floor(r(5) * (GA - i * 2 - s)), Y0 + i + Math.floor(r(6) * (GA - i * 2 - s)), s, s) }
      else if (r(3) < 0.8) { x.fillStyle = shade(col, -0.12); x.fillRect(X0 + GA / 2 - u / 2, Y0 + i, u, GA - i * 2) } // конёк крыши
    }
  }
  // Травинки, песчаные волны, кратеры, сетка: по сеттингу, на сухих клетках.
  function detail(x, cellT, CW, CH) {
    const u = pix ? 1 : 2
    for (let z = 0; z < CH; z++) for (let cx = 0; cx < CW; cx++) {
      const t = cellT[z * CW + cx]
      if (t === 1) continue
      const X0 = cx * GA, Y0 = z * GA, r = (k) => hash(cx, z, k)
      if (GRASS.has(set) || set === 'cyberpunk') {
        for (let n = 0; n < 3; n++) {
          if (r(n) > 0.55) continue
          const gx = X0 + Math.floor(r(n + 9) * (GA - 3 * u)), gy = Y0 + Math.floor(r(n + 19) * (GA - 3 * u))
          x.fillStyle = shade(t === 2 ? mix(ground0, c.leaf, 0.35) : ground0, -0.22)
          x.fillRect(gx, gy + u, u, u * 2); x.fillRect(gx + u * 2, gy + u, u, u * 2)
          x.fillStyle = mix(ground0, '#ffffff', 0.18); x.fillRect(gx + u, gy, u, u * 2)
        }
        if (set === 'nature' && r(40) < 0.12) { x.fillStyle = ['#ffd23f', '#ff7ab6', '#ffffff'][Math.floor(r(41) * 3)]; x.fillRect(X0 + Math.floor(r(42) * (GA - 2 * u)), Y0 + Math.floor(r(43) * (GA - 2 * u)), u * 2, u * 2) }
      } else if (set === 'desert' || set === 'underwater') {
        x.fillStyle = shade(ground0, -0.12)
        if (r(1) < 0.5) x.fillRect(X0 + Math.floor(r(2) * GA * 0.5), Y0 + Math.floor(r(3) * (GA - u)), Math.floor(GA * 0.4), u)
        if (r(4) < 0.3) { x.fillStyle = mix(ground0, '#ffffff', 0.25); x.fillRect(X0 + Math.floor(r(5) * (GA - 2 * u)), Y0 + Math.floor(r(6) * (GA - 2 * u)), u * 2, u) }
      } else if (set === 'space') {
        if (r(1) < 0.25) { const R = (pix ? 2 : 4) + Math.floor(r(2) * 3) * u, px = X0 + R + Math.floor(r(3) * (GA - R * 2)), py = Y0 + R + Math.floor(r(4) * (GA - R * 2)); x.fillStyle = shade(ground0, -0.2); x.beginPath(); x.ellipse(px, py, R, R * 0.8, 0, 0, 7); x.fill(); x.fillStyle = mix(ground0, '#ffffff', 0.2); x.fillRect(px - R * 0.6, py + R * 0.4, R * 1.2, u) }
      }
      if (set === 'retro' || set === 'cyberpunk') { x.fillStyle = mix(c.accent, ground0, set === 'retro' ? 0.45 : 0.75); x.fillRect(X0, Y0, GA, u); x.fillRect(X0, Y0, u, GA) }
    }
  }
  // Сетка участка по суше (по воде нет): холст на весь участок, вид меняет её прозрачность.
  function grid(map) {
    // Пиксельные стили: точками через одну (палитра 8 бит не даёт полупрозрачных линий, сплошная слишком резкая).
    const W = map.W, H = map.H, S = CELL, cv = canvas(W * S, H * S), x = cv.getContext('2d'), u = pix ? 1 : 2, st = pix ? 2 : 1
    x.fillStyle = '#ffffff'
    for (let z = 0; z < H; z++) for (let cx = 0; cx < W; cx++) {
      if (map.t[z * W + cx] === 1) continue
      for (let i = 0; i < S; i += st) { x.fillRect(cx * S + i, z * S, u, u); x.fillRect(cx * S, z * S + i, u, u) }
    }
    return cv
  }

  // ---------- вода: плитка без шва на четыре клетки, течёт сдвигом ----------
  function water() {
    const S = GA * 4, cv = canvas(S, S), x = cv.getContext('2d'), img = x.createImageData(S, S), d = img.data
    const nz = vnoise(S, S, S / 4, 5, true), nz2 = vnoise(S, S, S / 8, 11, true)
    const C = [shade(wc, -0.16), wc, mix(wc, '#a6f2e2', 0.22), mix(wc, '#ffffff', 0.6)].map(rgb)
    for (let y = 0; y < S; y++) for (let px = 0; px < S; px++) {
      const i = y * S + px, n = nz[i] * 0.7 + nz2[i] * 0.3, v = n + (pix ? (bay(px, y) - 0.5) * 0.18 : 0)
      let k = v < 0.4 ? 0 : v < 0.62 ? 1 : 2
      // Блики: короткие черточки вдоль волны.
      const s = hash(Math.floor(px / (pix ? 4 : 8)), Math.floor(y / (pix ? 3 : 5)), 3)
      if (s < 0.035 && y % (pix ? 3 : 5) === 0 && px % (pix ? 4 : 8) !== 0) k = 3
      const col = pix || k === 3 ? C[k] : C[0].map((ch, j) => ch + (C[2][j] - ch) * Math.max(0, Math.min(1, (n - 0.28) / 0.5)))
      d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255
    }
    x.putImageData(img, 0, 0)
    return cv
  }

  // ---------- дороги: маска соседей N1 E2 S4 W8 ----------
  const ROAD = era === 'old' ? mix(c.path, '#8a6a4a', 0.15) : era === 'future' ? '#7d8396' : '#4b505b'
  function road(mask, lot) {
    const S = CELL, cv = canvas(S, S), x = cv.getContext('2d'), u = pix ? 1 : 4, n = [mask & 1, mask & 2, mask & 4, mask & 8]
    if (era === 'old') {
      x.fillStyle = shade(ROAD, -0.22)
      const arm = (k, w) => { const a = Math.round((S - w) / 2); if (k === 0) x.fillRect(a, 0, w, S / 2); if (k === 1) x.fillRect(S / 2, a, S / 2, w); if (k === 2) x.fillRect(a, S / 2, w, S / 2); if (k === 3) x.fillRect(0, a, S / 2, w) }
      const w0 = Math.round(S * 0.68), w1 = w0 - u * 2
      x.fillRect(Math.round((S - w0) / 2), Math.round((S - w0) / 2), w0, w0); n.forEach((on, k) => on && arm(k, w0))
      x.fillStyle = ROAD; x.fillRect(Math.round((S - w1) / 2), Math.round((S - w1) / 2), w1, w1); n.forEach((on, k) => on && arm(k, w1))
      for (let k = 0; k < 4; k++) { x.fillStyle = shade(ROAD, -0.12 - k * 0.04); const px = Math.round(S * (0.28 + hash(mask, k, 1) * 0.44)), py = Math.round(S * (0.28 + hash(mask, k, 2) * 0.44)); x.fillRect(px, py, u * 2, u) }
      return cv
    }
    x.fillStyle = lot ? mix(ROAD, '#ffffff', 0.06) : ROAD; x.fillRect(0, 0, S, S)
    // Асфальт с крапом и заплатками (не у пикселей): сверху читается дорогой, а не серой плиткой.
    if (!pix) for (let k = 0; k < 90; k++) { const v = hash(mask, k, lot ? 5 : 4); x.fillStyle = v < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.07)'; x.fillRect(Math.floor(hash(k, mask, 6) * S), Math.floor(hash(mask, k, 7) * S), 1 + (k % 2), 1) }
    // Тротуар плиткой вдоль краёв без соседа, углы квартала на перекрёстках; бордюр темнее.
    const edgeC = era === 'future' ? shade(ROAD, 0.25) : '#c3c5c0', w2 = Math.round(S * 0.2)
    const side = (k) => { if (k === 0) x.fillRect(0, 0, S, w2); if (k === 2) x.fillRect(0, S - w2, S, w2); if (k === 3) x.fillRect(0, 0, w2, S); if (k === 1) x.fillRect(S - w2, 0, w2, S) }
    x.fillStyle = edgeC
    n.forEach((on, k) => !on && side(k))
    for (const [a, b, px, py] of [[0, 1, S - w2, 0], [1, 2, S - w2, S - w2], [2, 3, 0, S - w2], [3, 0, 0, 0]]) if (n[a] && n[b]) x.fillRect(px, py, w2, w2)
    if (!pix) { x.fillStyle = 'rgba(0,0,0,.1)'; for (let t = 0; t < S; t += Math.round(S / 5)) { if (!n[0]) x.fillRect(t, 0, 1, w2); if (!n[2]) x.fillRect(t, S - w2, 1, w2); if (!n[3]) x.fillRect(0, t, w2, 1); if (!n[1]) x.fillRect(S - w2, t, w2, 1) } }
    x.fillStyle = shade(edgeC, -0.3)
    if (!n[0]) x.fillRect(0, w2 - u, S, u); if (!n[2]) x.fillRect(0, S - w2, S, u); if (!n[3]) x.fillRect(w2 - u, 0, u, S); if (!n[1]) x.fillRect(S - w2, 0, u, S)
    const mk = era === 'future' ? c.accent : '#f2efe6', lw = Math.max(u, Math.round(S * 0.05))
    x.fillStyle = mk
    // Стоянка: места разметкой поперёк, машины встают по две на клетку (genre-builder-life.js).
    if (lot) { for (const fx of [0.06, 0.5, 0.94]) x.fillRect(Math.round(S * fx - lw / 2), Math.round(S * 0.16), lw, Math.round(S * 0.68)); return cv }
    // Перекрёсток (три и больше соседей): зебра на каждом рукаве вместо пунктира.
    if (n.filter(Boolean).length >= 3 && era === 'now') {
      const zl = Math.round(S * 0.12), st = Math.max(u * 2, Math.round(S * 0.09))
      n.forEach((on, k) => {
        if (!on) return
        for (let t = w2; t < S - w2; t += st * 2) {
          if (k === 0) x.fillRect(t, 0, st, zl); if (k === 2) x.fillRect(t, S - zl, st, zl)
          if (k === 3) x.fillRect(0, t, zl, st); if (k === 1) x.fillRect(S - zl, t, zl, st)
        }
      })
      return cv
    }
    // Разметка: пунктир по середине к соседям (now), светящаяся полоса (future).
    const dash = (k) => {
      const L = S / 2, seg = Math.max(u * 2, Math.round(S * 0.14))
      for (let t = era === 'future' ? 0 : seg / 2; t < L; t += era === 'future' ? L : seg * 2) {
        const len = era === 'future' ? L : seg
        if (k === 0) x.fillRect(S / 2 - lw / 2, S / 2 - t - len, lw, len); if (k === 2) x.fillRect(S / 2 - lw / 2, S / 2 + t, lw, len)
        if (k === 1) x.fillRect(S / 2 + t, S / 2 - lw / 2, len, lw); if (k === 3) x.fillRect(S / 2 - t - len, S / 2 - lw / 2, len, lw)
      }
    }
    n.forEach((on, k) => on && dash(k))
    return cv
  }

  // ---------- предметы окружения, которых нет в look2d ----------
  function prop(kind, i) {
    const W = Math.round(CELL * 0.9), H = Math.round(CELL * 1.15)
    return art.paint(W, H, (x, b, k) => {
      const w = W * k, h = H * k, r = (n) => hash(i, n, 17)
      const P = (pts) => { const f = (q) => { q.beginPath(); pts.forEach(([a, bb], j) => (j ? q.lineTo(a * w, bb * h) : q.moveTo(a * w, bb * h))); q.closePath() }; f.box = [0, 0, w, h]; return f }
      const E = (cx, cy, rx, ry) => { const f = (q) => { q.beginPath(); q.ellipse(cx * w, cy * h, rx * w, ry * h, 0, 0, 7) }; f.box = [(cx - rx) * w, (cy - ry) * h, (cx + rx) * w, (cy + ry) * h]; return f }
      const R = (x0, y0, x1, y1, rr) => { const f = (q) => { q.beginPath(); q.roundRect(x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h, rr * w) }; f.box = [x0 * w, y0 * h, x1 * w, y1 * h]; return f }
      if (kind === 'cactus') {
        const g = mix(c.leaf, '#4a9a4a', 0.4)
        b.body(R(0.22, 0.36, 0.36, 0.6, 0.07), g); b.body(R(0.64, 0.28, 0.78, 0.52, 0.07), g)
        b.body(R(0.22, 0.52, 0.5, 0.62, 0.05), g); b.body(R(0.5, 0.46, 0.78, 0.56, 0.05), g)
        b.body(R(0.38, 0.12, 0.62, 0.98, 0.12), g)
      } else if (kind === 'coral') {
        const col = ['#ff7a8a', '#ff9a4a', '#c46aff'][Math.floor(r(1) * 3)]
        for (const [x0, y0, x1, y1] of [[0.5, 1, 0.3, 0.35], [0.5, 1, 0.72, 0.25], [0.48, 0.7, 0.16, 0.55], [0.52, 0.65, 0.86, 0.5], [0.5, 1, 0.5, 0.15]]) b.line((q) => { q.beginPath(); q.moveTo(x0 * w, y0 * h); q.quadraticCurveTo(((x0 + x1) / 2) * w, y0 * h * 0.8, x1 * w, y1 * h) }, col, w * 0.1)
      } else if (kind === 'seaweed') {
        for (const [x0, a] of [[0.3, 0.12], [0.5, -0.1], [0.7, 0.14]]) b.line((q) => { q.beginPath(); q.moveTo(x0 * w, h); q.bezierCurveTo((x0 + a) * w, h * 0.7, (x0 - a) * w, h * 0.4, (x0 + a) * w, h * 0.08) }, mix(c.leaf, '#2a8a6a', 0.5), w * 0.1)
      } else if (kind === 'crystal') {
        const col = r(1) < 0.5 ? c.accent : mix(c.scenery || c.accent, '#9fd4ff', 0.4)
        for (const [cx, top, wd] of [[0.3, 0.42, 0.16], [0.7, 0.5, 0.14], [0.5, 0.08, 0.2]]) { b.body(P([[cx - wd, 1], [cx - wd, top + 0.18], [cx, top], [cx + wd, top + 0.18], [cx + wd, 1]]), col); b.flat(P([[cx - wd * 0.4, 0.96], [cx - wd * 0.4, top + 0.2], [cx, top + 0.06]]), '#ffffff', 0.4) }
      } else if (kind === 'mushroom') {
        const col = r(1) < 0.5 ? '#e8453c' : '#b46cff'
        b.body(R(0.4, 0.5, 0.6, 1, 0.06), '#f3ead8')
        b.body((q) => { q.beginPath(); q.ellipse(w / 2, h * 0.52, w * 0.46, h * 0.4, 0, Math.PI, 0); q.closePath() }, col)
        for (const [a, bb] of [[0.32, 0.36], [0.6, 0.26], [0.7, 0.44]]) b.flat(E(a, bb, 0.06, 0.05), '#ffffff')
      } else if (kind === 'palm') {
        b.line((q) => { q.beginPath(); q.moveTo(w * 0.48, h); q.quadraticCurveTo(w * 0.62, h * 0.6, w * 0.5, h * 0.24) }, c.wood, w * 0.1)
        const lf = mix(c.leaf, '#3aaa5a', 0.3)
        for (const a of [-2.6, -1.9, -1.2, -0.5, 0.2]) b.body((q) => { q.beginPath(); q.moveTo(w * 0.5, h * 0.24); q.quadraticCurveTo(w * (0.5 + Math.cos(a) * 0.3), h * (0.24 + Math.sin(a) * 0.18) - h * 0.08, w * (0.5 + Math.cos(a) * 0.48), h * (0.3 + Math.sin(a) * 0.16) + h * 0.12); q.quadraticCurveTo(w * (0.5 + Math.cos(a) * 0.24), h * (0.26 + Math.sin(a) * 0.1), w * 0.5, h * 0.24); q.closePath() }, lf)
      } else {
        b.body(P([[0.08, 0.98], [0.18, 0.55], [0.45, 0.4], [0.78, 0.48], [0.94, 0.98]]), c.rock)
      }
    })
  }

  // ---------- значок нужды: эмодзи в тёмном кружке с красной обводкой ----------
  // Пиксельные стили: сразу в размер на экране (S точек игры), иначе ближайший сосед съедает эмодзи при уменьшении.
  function icon(ch, size) {
    const S = Math.max(12, Math.round(size || 64)), cv = canvas(S, S), x = cv.getContext('2d'), h = S / 2
    x.fillStyle = 'rgba(20,18,30,.85)'; x.beginPath(); x.arc(h, h, h - Math.max(1, S * 0.05), 0, 7); x.fill()
    x.strokeStyle = c.danger; x.lineWidth = Math.max(1, S * 0.07); x.stroke()
    x.font = Math.round(S * 0.56) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, h, h + S * 0.04)
    return cv
  }
  // Мягкая тень под постройкой.
  function shadow() {
    const S = 64, cv = canvas(S, S / 2), x = cv.getContext('2d')
    if (pix) { x.fillStyle = '#000000'; x.beginPath(); x.ellipse(S / 2, S / 4, S / 2 - 1, S / 4 - 1, 0, 0, 7); x.fill(); return cv }
    const g = x.createRadialGradient(S / 2, S / 4, 2, S / 2, S / 4, S / 2)
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g; x.save(); x.scale(1, 0.5); x.fillRect(0, 0, S, S); x.restore()
    return cv
  }
  // Тень постройки на землю (город): клетка и та же клетка со сдвигом вправо-вниз, общий контур, мягкий край.
  function cast() {
    const cv = canvas(96, 76), x = cv.getContext('2d')
    if (!pix) x.filter = 'blur(2px)'
    x.fillStyle = '#000000'; x.beginPath()
    for (const [a, b] of [[2, 2], [64, 2], [94, 12], [94, 74], [31, 74], [2, 64]]) x.lineTo(a, b)
    x.closePath(); x.fill()
    return cv
  }
  // Двор под постройкой: плитка (now) или настил (future), бордюр по краю.
  function pad() {
    const S = pix ? 16 : 64, cv = canvas(S, S), x = cv.getContext('2d'), u = pix ? 1 : 2
    const col = era === 'future' ? '#7d8596' : '#b3b1a8'
    x.fillStyle = shade(col, -0.22); x.fillRect(0, 0, S, S)
    x.fillStyle = col; x.fillRect(u, u, S - u * 2, S - u * 2)
    if (!pix) { x.fillStyle = 'rgba(0,0,0,.08)'; for (let t = 8; t < S; t += 12) { x.fillRect(t, u, 1, S - u * 2); x.fillRect(u, t, S - u * 2, 1) } }
    return cv
  }
  return { GA, ground, grid, water, road, prop, icon, shadow, cast, pad, roadColor: ROAD }
}
