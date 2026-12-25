/*
 * genre-topdown-city-street.js: улица с уровня глаз для города с камерой из-за спины (тема camera: 'behind',
 * city.eye; Дима 28.11.2026: «ощущение живого города: люди, машины, свет, движение»). Вид сверху это не трогает.
 *
 *   const st = makeStreet(L, T, sim, { walls, roofs, night, touch, placeColor })   // строит всё в сцену
 *   st.sync(dt, time, cx, cz)                                                       // чайки над улицей
 *
 * Фасады со всех четырёх сторон: окна, витрины, двери подъездов, ворота мастерских нарисованы в атласе (холст
 * 1024x1024, клетка: этаж на два пролёта, 6 x 3,1 м), стена дома из квадов этой клетки. Дом квартала одной сеткой с
 * общим материалом стиля: весь квартал один вызов отрисовки, сколько бы окон ни было; дальние дома без лишних
 * деталей сами собой (окно это текстура, а не сетка). Ночью окна и витрины горят картой свечения (вариант клетки
 * по столбцу атласа: какие окна горят), неоновые вывески (свои слова, атлас вывесок) и ленты неона по крышам.
 * Козырьки витрин, кондиционеры, баки и антенны на крышах склейкой набора на квартал.
 * Бордюры: торцы тротуаров со всех сторон и светлый камень по краю. Мелочи у бордюра экземплярами (по вызову на вид):
 * пальмы или деревья, фонари (ночью пятна света на тротуаре), скамейки, урны, гидранты, ларьки у стен; мелочи не
 * мешают ходьбе (у бордюра, тропа прохожих посередине тротуара). Вокруг города кольцо домов теми же фасадами.
 * Чайки: стая над улицей, одна сетка экземплярами, взмах крыльев масштабом.
 */
import * as THREE from 'three'
import { P, mix, shade, rng } from './look3d-base.js'
import { styleMaterial, ownMaterial } from './look3d-parts.js'
import { ROAD, WALK, BX, BZ, EDGE, EYE_FLOOR } from './genre-topdown-city-plan.js'
import { multiBatchOf } from './look3d-multibatch.js'

const CELL_W = 6, F = EYE_FLOOR, Y0 = 0.16
const AW = 1024, CW = 256, CH = 128
// Ряды атласа: 0-3 этажи над землёй (виды окон), 4-7 первый этаж (витрина с дверью, подъезд, мастерская, кафе).
const UPPER = 4, GROUND = { shop: 4, door: 5, garage: 6, cafe: 7 }
// Свои слова вывесок (не названия заведений): атлас 2 x 8.
export const SIGN_WORDS = ['CAFÉ', 'PIZZA', 'MOTEL', 'BAR', 'DISCO', 'SURF', 'TACOS', '24/7', 'HOTEL', 'RADIO', 'GELATO', 'ARCADE', 'DINER', 'CLUB', 'VIDEO', 'SUSHI']
const NEON = ['#ff4fa3', '#2fe6d6', '#ffd23a', '#b78cff', '#ff7a3d', '#5ad1ff']
const LIT = ['#ffcf8a', '#ffe2b0', '#bfe6ff', '#ffb3d9', '#fff1c4']

// ---------- атлас фасадов ----------
function paintAtlas(night, R) {
  const cv = document.createElement('canvas'), lv = document.createElement('canvas')
  cv.width = cv.height = lv.width = lv.height = AW
  const x = cv.getContext('2d'), e = lv.getContext('2d')
  x.fillStyle = '#f3efe7'; x.fillRect(0, 0, AW, AW)
  // Зерно штукатурки.
  for (let i = 0; i < 9000; i++) { x.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.06)'; x.fillRect(R() * AW, R() * AW, 2, 2) }
  e.fillStyle = '#000'; e.fillRect(0, 0, AW, AW)
  const mx = CW / CELL_W, my = CH / F
  const glass = (gx, gy, w, h, tint) => {
    const g = x.createLinearGradient(gx, gy, gx + w * 0.4, gy + h)
    g.addColorStop(0, mix('#a8c8e0', tint, 0.25)); g.addColorStop(0.55, mix('#4d6d8c', tint, 0.2)); g.addColorStop(1, '#2c3f58')
    x.fillStyle = g; x.fillRect(gx, gy, w, h)
    x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.moveTo(gx + w * 0.15, gy); x.lineTo(gx + w * 0.42, gy); x.lineTo(gx + w * 0.12, gy + h); x.lineTo(gx, gy + h * 0.85); x.fill()
  }
  const frame = (gx, gy, w, h, t = 4) => { x.fillStyle = '#fbfbf8'; x.fillRect(gx - t, gy - t, w + 2 * t, h + 2 * t) }
  const lit = (gx, gy, w, h, col) => {
    const g = e.createLinearGradient(gx, gy, gx, gy + h)
    g.addColorStop(0, col); g.addColorStop(1, shade(col, -0.25)); e.fillStyle = g; e.fillRect(gx, gy, w, h)
    e.fillStyle = 'rgba(0,0,0,.35)'; e.fillRect(gx + w * 0.47, gy, w * 0.06, h)
  }
  // Окно в метрах клетки: (u, v) левый верх от левого верха клетки, ширина и высота; on: горит ночью.
  const win = (c0, r0, u, v, w, h, on, tint, kind) => {
    const gx = c0 + u * mx, gy = r0 + v * my, W = w * mx, H = h * my
    frame(gx, gy, W, H)
    glass(gx, gy, W, H, tint)
    if (kind === 'bars') { x.fillStyle = '#3a3f4a'; for (let k = 0; k < 6; k++) x.fillRect(gx - 3, gy + H * 0.62 + k * 0, W + 6, 0); x.fillRect(gx - 4, gy + H * 0.6, W + 8, 3); for (let k = 0; k <= 6; k++) x.fillRect(gx - 4 + k * (W + 5) / 6, gy + H * 0.6, 2, H * 0.4) }
    else { x.fillStyle = '#fbfbf8'; x.fillRect(gx + W / 2 - 2, gy, 4, H) }
    if (kind === 'shutters') { x.fillStyle = tint; x.fillRect(gx - 4 - W * 0.32, gy - 2, W * 0.3, H + 4); x.fillRect(gx + W + 6, gy - 2, W * 0.3, H + 4); x.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 7; k++) { x.fillRect(gx - 4 - W * 0.32, gy + k * H / 7, W * 0.3, 2); x.fillRect(gx + W + 6, gy + k * H / 7, W * 0.3, 2) } }
    x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(gx - 6, gy + H + 4, W + 12, 4)
    if (on) lit(gx, gy, W, H, on)
  }
  const tints = ['#7fb3d9', '#d9a0b8', '#9fd9c8', '#e0c890']
  for (let col = 0; col < 4; col++) {
    const c0 = col * CW, tint = tints[col]
    // Какие окна горят: столбец 0 темно, 1 левое, 2 правое, 3 оба.
    const on = (i) => (col === 3 || col === i + 1) ? LIT[(col + i * 2) % LIT.length] : null
    // 0: два окна; 1: высокие окна с решёткой балкона; 2: лента; 3: ставни.
    win(c0, 0 * CH, 0.85, 0.75, 1.3, 1.45, on(0), tint)
    win(c0, 0 * CH, 3.85, 0.75, 1.3, 1.45, on(1), tint)
    win(c0, 1 * CH, 1, 0.4, 1.1, 2.15, on(0), tint, 'bars')
    win(c0, 1 * CH, 3.9, 0.4, 1.1, 2.15, on(1), tint, 'bars')
    win(c0, 2 * CH, 0.5, 0.85, 2.3, 1.25, on(0), tint)
    win(c0, 2 * CH, 3.2, 0.85, 2.3, 1.25, on(1), tint)
    win(c0, 3 * CH, 1.15, 0.7, 1, 1.5, on(0), shade(NEON[col], -0.15), 'shutters')
    win(c0, 3 * CH, 3.85, 0.7, 1, 1.5, on(1), shade(NEON[(col + 2) % 6], -0.15), 'shutters')
    // Карниз этажа.
    for (let r = 0; r < 8; r++) { x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(c0, r * CH + CH - 5, CW, 5); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(c0, r * CH, CW, 3) }
    // Первый этаж: цоколь.
    for (let r = 4; r < 8; r++) { x.fillStyle = 'rgba(40,36,44,.32)'; x.fillRect(c0, r * CH + CH - 0.35 * my, CW, 0.35 * my) }
    const shopOn = col ? LIT[col] : null
    // 4: витрина с дверью посередине и полосой под вывеску.
    { const r0 = 4 * CH; x.fillStyle = 'rgba(30,30,40,.55)'; x.fillRect(c0, r0 + 0.2 * my, CW, 0.45 * my)
      win(c0, r0, 0.35, 0.95, 2.1, 1.75, shopOn, tint); win(c0, r0, 3.55, 0.95, 2.1, 1.75, shopOn, tint)
      x.fillStyle = '#2a2c34'; x.fillRect(c0 + 2.65 * mx, r0 + 0.95 * my, 0.7 * mx, 1.8 * my); glass(c0 + 2.72 * mx, r0 + 1.05 * my, 0.56 * mx, 1.2 * my, tint)
      if (shopOn) lit(c0 + 2.72 * mx, r0 + 1.05 * my, 0.56 * mx, 1.2 * my, shopOn) }
    // 5: подъезд: дверь и два окна.
    { const r0 = 5 * CH; win(c0, r0, 0.6, 0.9, 1.2, 1.3, on(0), tint); win(c0, r0, 4.2, 0.9, 1.2, 1.3, on(1), tint)
      x.fillStyle = shade(tint, -0.45); x.fillRect(c0 + 2.45 * mx, r0 + 0.55 * my, 1.1 * mx, 2.2 * my); x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(c0 + 2.55 * mx, r0 + 0.7 * my, 0.9 * mx, 0.5 * my)
      x.fillStyle = '#d9d2c2'; x.fillRect(c0 + 2.3 * mx, r0 + 0.45 * my, 1.4 * mx, 0.12 * my)
      if (on(0)) { e.fillStyle = '#ffd9a0'; e.fillRect(c0 + 2.55 * mx, r0 + 0.7 * my, 0.9 * mx, 0.5 * my) } }
    // 6: мастерская: рольставня и дверь.
    { const r0 = 6 * CH; x.fillStyle = '#9aa0aa'; x.fillRect(c0 + 0.4 * mx, r0 + 0.5 * my, 3.6 * mx, 2.3 * my)
      x.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 0; k < 14; k++) x.fillRect(c0 + 0.4 * mx, r0 + 0.5 * my + k * 2.3 * my / 14, 3.6 * mx, 2)
      x.fillStyle = '#3a3e48'; x.fillRect(c0 + 4.6 * mx, r0 + 0.75 * my, 0.9 * mx, 2.05 * my)
      x.fillStyle = NEON[col]; x.fillRect(c0 + 0.4 * mx, r0 + 0.25 * my, 3.6 * mx, 0.2 * my) }
    // 7: кафе: стекло в переплёте, тёплый свет внутри и днём.
    { const r0 = 7 * CH; frame(c0 + 0.3 * mx, r0 + 0.6 * my, 5.4 * mx, 2.1 * my)
      x.fillStyle = '#6a4a3a'; x.fillRect(c0 + 0.3 * mx, r0 + 0.6 * my, 5.4 * mx, 2.1 * my)
      x.fillStyle = 'rgba(255,214,150,.55)'; x.fillRect(c0 + 0.3 * mx, r0 + 0.6 * my, 5.4 * mx, 2.1 * my)
      x.fillStyle = '#fbfbf8'; for (let k = 0; k <= 6; k++) x.fillRect(c0 + (0.3 + k * 0.9) * mx - 2, r0 + 0.6 * my, 4, 2.1 * my)
      x.fillStyle = 'rgba(40,30,30,.5)'; for (let k = 0; k < 3; k++) x.fillRect(c0 + (0.9 + k * 1.8) * mx, r0 + 2 * my, 0.7 * mx, 0.1 * my)
      if (col) { e.fillStyle = '#ffc98a'; e.fillRect(c0 + 0.3 * mx, r0 + 0.6 * my, 5.4 * mx, 2.1 * my); e.fillStyle = 'rgba(0,0,0,.5)'; for (let k = 0; k <= 6; k++) e.fillRect(c0 + (0.3 + k * 0.9) * mx - 2, r0 + 0.6 * my, 4, 2.1 * my) } }
  }
  // Ровная стена для крыш, карниза и торцов: угол (0..8 px) без окон.
  x.fillStyle = '#f3efe7'; x.fillRect(0, 0, 10, 10); e.fillStyle = '#000'; e.fillRect(0, 0, 10, 10)
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
  return { map: tex(cv), lit: tex(lv) }
}
const cellUV = (col, row) => [(col * CW + 1) / AW, 1 - (row * CH + CH - 1) / AW, (col * CW + CW - 1) / AW, 1 - (row * CH + 1) / AW]
const PLAIN = [3 / AW, 1 - 3 / AW]

// ---------- атлас вывесок ----------
function paintSigns(look) {
  const cv = document.createElement('canvas')
  cv.width = 1024; cv.height = 1024
  const x = cv.getContext('2d')
  x.clearRect(0, 0, 1024, 1024)
  SIGN_WORDS.forEach((w, i) => {
    const c0 = (i % 2) * 512, r0 = Math.floor(i / 2) * 128, col = NEON[i % NEON.length]
    x.fillStyle = 'rgba(16,14,28,.92)'; x.beginPath(); x.roundRect ? x.roundRect(c0 + 8, r0 + 8, 496, 112, 22) : x.rect(c0 + 8, r0 + 8, 496, 112); x.fill()
    x.strokeStyle = col; x.lineWidth = 5; x.stroke()
    x.font = '800 74px ' + (look.font || 'sans-serif'); x.textAlign = 'center'; x.textBaseline = 'middle'
    x.shadowColor = col; x.shadowBlur = 18; x.fillStyle = col
    x.fillText(w, c0 + 256, r0 + 68)
    x.shadowBlur = 0; x.fillStyle = mix(col, '#ffffff', 0.55); x.fillText(w, c0 + 256, r0 + 68)
  })
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

// ---------- склейка квадов ----------
function quads() {
  const pos = [], nrm = [], uv = [], col = [], c = new THREE.Color()
  return {
    // a, b: низ слева и справа (снаружи), y0, y1 высота; n нормаль; r [u0, v0, u1, v1] или точка PLAIN.
    wall(ax, az, bx, bz, y0, y1, nx, nz, r, color) {
      c.set(color)
      const p = [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az]
      const t = r.length === 4 ? [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[1], r[2], r[3], r[0], r[3]] : [r[0], r[1], r[0], r[1], r[0], r[1], r[0], r[1], r[0], r[1], r[0], r[1]]
      pos.push(...p); uv.push(...t)
      for (let i = 0; i < 6; i++) { nrm.push(nx, 0, nz); col.push(c.r, c.g, c.b) }
    },
    top(x0, z0, x1, z1, y, color) {
      c.set(color)
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0)
      for (let i = 0; i < 6; i++) { nrm.push(0, 1, 0); col.push(c.r, c.g, c.b); uv.push(PLAIN[0], PLAIN[1]) }
    },
    build() {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
      g.computeBoundingSphere()
      return g
    },
    get empty() { return !pos.length },
  }
}

export function makeStreet(L, T, sim, o) {
  const scene = L.scene, PAL = L.palette, look = L.look, c = sim.layout.city, W = c.W, D = c.D, night = !!o.night
  const R = rng(T.seed * 131 + 7)
  const atlas = paintAtlas(night, R)
  const mat = styleMaterial(look)
  mat.map = atlas.map
  if (night) { mat.emissiveMap = atlas.lit; mat.emissive = new THREE.Color('#ffffff'); mat.emissiveIntensity = 1.15 }
  mat.needsUpdate = true
  const wallOf = (i) => { const w = o.walls[((i % o.walls.length) + o.walls.length) % o.walls.length]; return night ? shade(w, -0.42) : w }
  const roofOf = (i) => { const r = o.roofs[i % o.roofs.length]; return night ? shade(r, -0.5) : r }
  const signTex = paintSigns(look), signs = quads()
  const SIGN_UV = (i) => { const c0 = (i % 2) * 512, r0 = Math.floor(i / 2) * 128; return [(c0 + 8) / 1024, 1 - (r0 + 120) / 1024, (c0 + 504) / 1024, 1 - (r0 + 8) / 1024] }

  /*
   * Дом: коробка (x, z, hw, hd, h) с фасадами со всех сторон. place: вид места (вход на южной стороне у door),
   * out: детали склейкой набора (козырьки, крыша, неон), q: квады квартала.
   */
  function house(q, out, l, door) {
    const tone = l.tone, wall = wallOf(tone), floors = Math.max(1, Math.floor((l.h - 0.3) / F)), top = Y0 + l.h, upRow = Math.floor(R() * UPPER)
    const sides = [[0, 1, l.hw, l.hd], [0, -1, l.hw, l.hd], [1, 0, l.hd, l.hw], [-1, 0, l.hd, l.hw]]
    for (const [nx, nz, hl, dist] of sides) {
      const cx = l.x + nx * (dist - 0.02), cz = l.z + nz * (dist - 0.02), tx = nz, tz = -nx, n = Math.max(1, Math.round((2 * hl) / CELL_W)), sw = (2 * hl) / n
      for (let i = 0; i < n; i++) {
        const a = -hl + i * sw, b = a + sw, ax = cx + tx * a, az = cz + tz * a, bx = cx + tx * b, bz = cz + tz * b, mxs = (ax + bx) / 2, mzs = (az + bz) / 2
        // Первый этаж: витрина у входа места; иначе по зерну витрина, подъезд, мастерская или кафе.
        const isDoor = door && nz === 1 && Math.abs(mxs - door[0]) < sw / 2 + 0.1
        const g = isDoor ? GROUND.shop : [GROUND.shop, GROUND.door, GROUND.garage, GROUND.cafe, GROUND.shop, GROUND.door][Math.floor(R() * 6)]
        q.wall(ax, az, bx, bz, Y0, Y0 + F, nx, nz, cellUV(Math.floor(R() * 4), g), wall)
        for (let f = 1; f < floors; f++) q.wall(ax, az, bx, bz, Y0 + f * F, Y0 + (f + 1) * F, nx, nz, cellUV(Math.floor(R() * 4), upRow), wall)
        q.wall(ax, az, bx, bz, Y0 + floors * F, top, nx, nz, PLAIN, shade(wall, -0.12))
        const ox = nx * 0.02, oz = nz * 0.02, rot = Math.atan2(nx, nz)
        // Козырёк над витриной или кафе (цвет места у входа), вывеска над ним.
        if (g === GROUND.shop || g === GROUND.cafe) {
          const acol = isDoor ? o.placeColor(l.place) : [PAL.accent, '#ff6f91', '#2fd6c4', '#ffd23a', '#f4efe6'][Math.floor(R() * 5)]
          out.push(P('box', acol, [sw / 2 - 0.45, 0.05, 0.5], [mxs + nx * 0.5 + ox, Y0 + 2.75, mzs + nz * 0.5 + oz], [nz ? -0.25 * nz : 0, rot, nx ? 0.25 * nx : 0], night ? 0.35 : 0))
          if (!isDoor && R() < 0.75) {
            const w = Math.min(sw - 1.2, 3), k = Math.floor(R() * SIGN_WORDS.length), sx = tx * w / 2, sz = tz * w / 2, y = Y0 + 3.05, px = mxs + nx * 0.08, pz = mzs + nz * 0.08
            signs.wall(px - sx, pz - sz, px + sx, pz + sz, y, y + w / 4, nx, nz, SIGN_UV(k), '#ffffff')
          }
        }
      }
      // Вывеска-флажок на углу высокого дома.
      if (floors >= 3 && R() < 0.3) {
        const k = Math.floor(R() * SIGN_WORDS.length), ex = cx + tx * (hl - 0.6) + nx * 0.75, ez = cz + tz * (hl - 0.6) + nz * 0.75, y = Y0 + F * 1.4, h = 0.62
        // Флажок поперёк фасада, видно с улицы вдоль: две стороны.
        signs.wall(ex - nx * 0.7, ez - nz * 0.7, ex + nx * 0.7, ez + nz * 0.7, y, y + h, tx, tz, SIGN_UV(k), '#ffffff')
        signs.wall(ex + nx * 0.7, ez + nz * 0.7, ex - nx * 0.7, ez - nz * 0.7, y, y + h, -tx, -tz, SIGN_UV(k), '#ffffff')
      }
    }
    q.top(l.x - l.hw, l.z - l.hd, l.x + l.hw, l.z + l.hd, top, roofOf(tone))
    // Крыша: кондиционеры, бак, антенна; ленты неона по краю у части домов (ночью и у стиля с неоном).
    const rc = roofOf(tone)
    if (R() < 0.8) out.push(P('box', shade(rc, 0.25), [0.6, 0.35, 0.45], [l.x + (R() - 0.5) * (l.hw - 1), top + 0.35, l.z + (R() - 0.5) * (l.hd - 1)]))
    if (floors >= 3 && R() < 0.45) out.push(P('cyl', '#8a7a6a', [0.7, 0.7, 0.7], [l.x + (R() - 0.5) * (l.hw - 1.5), top + 1.1, l.z + (R() - 0.5) * (l.hd - 1.5)]), P('cyl', '#5a4e44', [0.06, 0.4, 0.06], [l.x, top + 0.4, l.z]))
    if (R() < 0.3) out.push(P('cyl', '#3a3e48', [0.04, 1.4, 0.04], [l.x + l.hw * 0.5, top + 1.4, l.z - l.hd * 0.4]))
    if (o.neon && R() < 0.55) {
      const nc = NEON[Math.floor(R() * NEON.length)], y = top - 0.12
      out.push(P('box', nc, [l.hw, 0.05, 0.05], [l.x, y, l.z + l.hd + 0.04], null, 1), P('box', nc, [l.hw, 0.05, 0.05], [l.x, y, l.z - l.hd - 0.04], null, 1))
      out.push(P('box', nc, [0.05, 0.05, l.hd], [l.x + l.hw + 0.04, y, l.z], null, 1), P('box', nc, [0.05, 0.05, l.hd], [l.x - l.hw - 0.04, y, l.z], null, 1))
    }
  }
  // Дома квартала одной сеткой (вне кадра квартал не рисуется); козырьки, крыши и неон всего города одной склейкой.
  const details = [], own = { houses: [], details: null, signs: null, inst: [] }
  // Кварталы, кольцо и дома моделей одной пачкой (look3d-multibatch.js): один вызов на материал, вдали проще.
  const MB = multiBatchOf(L)
  const addHouses = (q) => { if (!q.empty) { const m = new THREE.Mesh(q.build(), mat); m.castShadow = true; m.receiveShadow = true; scene.add(m); own.houses.push(m); if (MB) MB.add(m) } }
  for (const b of c.blocks) {
    if (!b.lots.length) continue
    const q = quads()
    for (const l of b.lots) { const pl = l.place ? b.places.find((p) => Math.abs(p.door[0] - l.x) < l.hw) : null; house(q, details, l, pl ? pl.door : null) }
    addHouses(q)
  }
  // Кольцо домов за краем города (с моря берег без домов).
  {
    const q = quads(), ring = (x0, z0, x1, z1, nx, nz) => {
      const len = Math.hypot(x1 - x0, z1 - z0), along = Math.abs(x1 - x0) > Math.abs(z1 - z0)
      let s = 0
      while (s < len - 4) {
        const w = Math.min(len - s, 9 + Math.floor(R() * 3) * 3), d = 9, mx = along ? x0 + Math.sign(x1 - x0) * (s + w / 2) : x0 + nx * (d / 2), mz = along ? z0 + nz * (d / 2) : z0 + Math.sign(z1 - z0) * (s + w / 2)
        house(q, details, { x: mx, z: mz, hw: along ? w / 2 : d / 2, hd: along ? d / 2 : w / 2, h: F * (2 + Math.floor(R() * 4)) + 0.5, tone: Math.floor(R() * 5) }, null)
        s += w
      }
    }
    const off = 3.2
    if (!c.sea) ring(-W - off - 9, -D - off, W + off + 9, -D - off, 0, -1)
    ring(-W - off - 9, D + off, W + off + 9, D + off, 0, 1)
    ring(-W - off, -D - (c.sea ? 0 : off), -W - off, D + off, -1, 0)
    ring(W + off, -D - (c.sea ? 0 : off), W + off, D + off, 1, 0)
    addHouses(q)
  }
  if (details.length) { own.details = L.parts.mesh(details, { outline: false, cast: !o.touch }); scene.add(own.details) }
  if (!signs.empty) {
    const sm = new THREE.Mesh(signs.build(), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, alphaTest: 0.05, toneMapped: false, color: night ? '#ffffff' : '#e8e8e8' }))
    scene.add(sm)
    own.signs = sm
  }

  // ---------- бордюры ----------
  // Торцы тротуаров (у тротуара вида сверху есть только южный) и светлый камень по краю.
  {
    const q = quads(), curb = night ? '#6a6478' : '#cfcac0', stone = night ? '#8a84a0' : '#e8e4da', h = Y0
    const box = (x0, z0, x1, z1) => {
      q.wall(x1, z0, x0, z0, 0, h, 0, -1, PLAIN, curb); q.wall(x1, z1, x1, z0, 0, h, 1, 0, PLAIN, curb); q.wall(x0, z0, x0, z1, 0, h, -1, 0, PLAIN, curb)
      const s = 0.22
      q.top(x0, z0, x1, z0 + s, h + 0.004, stone); q.top(x0, z1 - s, x1, z1, h + 0.004, stone); q.top(x0, z0, x0 + s, z1, h + 0.004, stone); q.top(x1 - s, z0, x1, z1, h + 0.004, stone)
    }
    for (const b of c.blocks) box(b.x - BX / 2 - WALK, b.z - BZ / 2 - WALK, b.x + BX / 2 + WALK, b.z + BZ / 2 + WALK)
    const wx = W - EDGE, wz = D - EDGE
    box(-W, -D, W, -wz); box(-W, wz, W, D + 3); box(-W - 3, -D, -wx, D + 3); box(wx, -D, W + 3, D + 3)
    const m = new THREE.Mesh(q.build(), styleMaterial(look))
    m.receiveShadow = true
    scene.add(m)
  }

  // ---------- мелочи улицы экземплярами ----------
  // Экземпляры мелочей: у самого объектива прячутся (столб фонаря или пальма не закрывают полкадра).
  const insts = []
  // Свой двойник материала у экземпляров: общий с обычными сетками набора (машины, монеты) заставлял three на
  // каждом переходе между ними пересобирать программу (getParameters каждый кадр).
  const twins = new Map(), instMat = (m) => { if (!twins.has(m)) twins.set(m, ownMaterial(m)); return twins.get(m) }
  const inst = (geo, material, list, y = 0, cast = true, r = 0) => {
    if (!list.length) return null
    const im = new THREE.InstancedMesh(geo, material, list.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler()
    list.forEach(([x, z, k, ry], i) => { e.set(0, ry || 0, 0); im.setMatrixAt(i, m4.compose(p.set(x, y, z), q4.setFromEuler(e), s.setScalar(k || 1))) })
    im.castShadow = cast && !o.touch; im.receiveShadow = false
    scene.add(im)
    if (r) insts.push({ im, list, y, r, hid: new Set() })
    own.inst.push(im)
    return im
  }
  const kit = (pieces) => L.parts.merge(pieces)
  const bench = kit([P('box', '#8a5a34', [0.75, 0.04, 0.2], [0, 0.45, 0]), P('box', '#8a5a34', [0.75, 0.15, 0.03], [0, 0.68, -0.18], [-0.2, 0, 0]), P('box', '#3a3e48', [0.04, 0.22, 0.2], [-0.62, 0.22, 0]), P('box', '#3a3e48', [0.04, 0.22, 0.2], [0.62, 0.22, 0])])
  const bin = kit([P('cyl', '#3a7a55', [0.24, 0.42, 0.24], [0, 0.42, 0]), P('cyl', '#2a2e36', [0.26, 0.04, 0.26], [0, 0.86, 0])])
  const hydrant = kit([P('cyl', '#d8352a', [0.14, 0.32, 0.14], [0, 0.32, 0]), P('ball', '#d8352a', [0.15, 0.13, 0.15], [0, 0.66, 0]), P('cyl', '#e8c23a', [0.06, 0.06, 0.2], [0, 0.45, 0], [Math.PI / 2, 0, 0])])
  const kiosk = kit([P('box', '#f4efe6', [0.9, 1, 0.55], [0, 1, 0]), P('box', '#ff6f91', [1.05, 0.06, 0.8], [0, 2.1, 0.15], [-0.15, 0, 0]), P('box', '#ffd23a', [0.8, 0.25, 0.04], [0, 1.65, 0.56], null, 0.4), P('box', '#4a6a8a', [0.75, 0.35, 0.03], [0, 1.15, 0.56])])
  const planter = kit([P('box', '#b8a48a', [0.5, 0.25, 0.35], [0, 0.25, 0]), P('ball', '#4f9a55', [0.48, 0.3, 0.33], [0, 0.6, 0])])
  const glowTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,220,160,.9)'); g.addColorStop(1, 'rgba(255,220,160,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv) })()
  const lists = { palm: [], lamp: [], bench: [], bin: [], hydrant: [], kiosk: [], planter: [], pool: [] }
  const doorNear = (x, z) => c.places.some((p) => Math.abs(p.door[0] - x) < 2.4 && Math.abs(p.door[1] - z) < 3.5)
  // Мелочи из плана (genre-topdown-city-props.js: они же твёрдые для боя); прежний план без них — расстановка здесь.
  const FALL = { palm: 'palm', tree: 'palm', lamp: 'lamp', bench: 'bench', bin: 'bin', hydrant: 'hydrant', planter: 'planter', pot: 'planter', stall: 'kiosk', parasol: 'kiosk', dumpster: 'bin', cone: 'hydrant' }
  // o.forest: деревья ставит вид города (настоящие деревья реализма, L.forest), здесь их нет.
  if (c.props) for (const p of c.props) { const k = FALL[p.kind]; if (k && !(o.forest && (p.kind === 'tree' || p.kind === 'palm'))) lists[k].push([p.x, p.z, k === 'kiosk' ? 0.85 : p.kind === 'dumpster' ? 1.6 : 1, k === 'palm' ? R() * 6 : p.ry]) }
  // По каждой стороне квартала вдоль бордюра: дерево, фонарь, скамейка с урной, гидрант; у стен ларьки и вазоны.
  for (const b of c.props ? [] : c.blocks) {
    const ex = BX / 2 + WALK - 0.55, ez = BZ / 2 + WALK - 0.55, park = b.kind === 'parking'
    const sides = [[b.x, b.z + ez, 1, 0, BX + 2 * WALK, 0], [b.x, b.z - ez, 1, 0, BX + 2 * WALK, Math.PI], [b.x + ex, b.z, 0, 1, BZ + 2 * WALK, -Math.PI / 2], [b.x - ex, b.z, 0, 1, BZ + 2 * WALK, Math.PI / 2]]
    for (const [sx, sz, ux, uz, len, face] of sides) {
      const n = Math.floor((len - 6) / 4.4)
      for (let i = 0; i <= n; i++) {
        const t = -((len - 6) / 2) + i * 4.4, x = sx + ux * t, z = sz + uz * t
        if (doorNear(x, z)) continue
        const slot = (i + b.id) % 4
        if (park && slot !== 0) continue
        // Пальма (дерево) через слот; на телефоне через два (листва дорогая по треугольникам).
        if (slot === 0) { const k = 0.95 + R() * 0.3, ry = R() * 6; if (!o.touch || (i >> 2) % 2 === 0) lists.palm.push([x, z, k, ry]) }
        else if (slot === 2) lists.lamp.push([x, z, 1.25, face])
        else if (slot === 1 && R() < 0.6) { lists.bench.push([x - uz * 0.2, z + ux * 0.2 * 0, 1, face]); if (R() < 0.6) lists.bin.push([x + ux * 1.1, z + uz * 1.1, 1, 0]) }
        else if (slot === 3 && R() < 0.35) lists.hydrant.push([x, z, 1, R() * 6])
      }
    }
    if (b.kind === 'houses') {
      // У стены дома (между тропой прохожих и стеной места мало: ларёк узкий, вазон низкий).
      const wx = BX / 2 + 0.45, wz = BZ / 2 + 0.45
      if (R() < 0.6) { const x = b.x + (R() < 0.5 ? -1 : 1) * (BX / 2 - 1.6), z = b.z - wz; if (!doorNear(x, z)) lists.kiosk.push([x, z - 0.1, 0.85, Math.PI]) }
      for (let k = 0; k < 3; k++) { const x = b.x + (R() - 0.5) * (BX - 3), z = b.z + wz; if (!doorNear(x, z)) lists.planter.push([x, z, 0.9, 0]) }
      for (const s of [-1, 1]) if (R() < 0.5) lists.planter.push([b.x + s * wx, b.z + (R() - 0.5) * (BZ - 4), 0.9, Math.PI / 2])
    }
  }
  const lampGeo = L.parts.geometry('lamp', 7), palmGeo = L.parts.geometry(o.tree || 'palm', 7)
  inst(palmGeo, instMat(palmGeo.userData.leafy ? L.parts.leafMaterial() : L.parts.materialFor(palmGeo)), lists.palm, 0.1, true, 2.6)
  inst(lampGeo, instMat(L.parts.materialFor(lampGeo)), lists.lamp, 0.16, true, 1.2)
  const mm = instMat(L.parts.material)
  inst(bench, mm, lists.bench, 0.16, true, 1.1); inst(bin, mm, lists.bin, 0.16, true, 0.8); inst(hydrant, mm, lists.hydrant, 0.16, false, 0.7); inst(kiosk, mm, lists.kiosk, 0.16, true, 1.4); inst(planter, mm, lists.planter, 0.16, false, 0.9)
  // Ночью под фонарями пятна света (и у фонарей перекрёстков); в реализме вместо пятен свет ламп пула.
  if (L.real) for (const [x, z] of lists.lamp) L.real.lamp([x, 3.3, z], { color: '#ffc98a', intensity: 14, distance: 13 })
  if (night && !L.real) {
    const pools = lists.lamp.map(([x, z]) => [x, z, 1, 0]).concat(c.nodes.flatMap((n) => [[n.x + (ROAD / 2 + 0.6), n.z - (ROAD / 2 + 0.6), 1, 0], [n.x - (ROAD / 2 + 0.6), n.z + (ROAD / 2 + 0.6), 1, 0]]))
    const g = new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2)
    inst(g, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, toneMapped: false }), pools, 0.18, false)
  }

  // ---------- чайки ----------
  const N = o.touch ? 8 : 14, gull = new THREE.BufferGeometry()
  gull.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, -0.55, 0.12, -0.1, 0, 0, -0.12, 0, 0, 0.18, 0, 0, -0.12, 0.55, 0.12, -0.1], 3))
  gull.computeVertexNormals()
  const birds = new THREE.InstancedMesh(gull, new THREE.MeshBasicMaterial({ color: night ? '#2a2236' : '#f4f4f0', side: THREE.DoubleSide }), N)
  birds.frustumCulled = false
  scene.add(birds)
  const flock = Array.from({ length: N }, (_, i) => ({ r: 10 + R() * 14, a: R() * 6.28, h: 16 + R() * 10, sp: (0.25 + R() * 0.2) * (R() < 0.5 ? 1 : -1), ph: R() * 6 }))
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3()
  let cxF = 0, czF = 0
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), st = new THREE.Vector3(), pt = new THREE.Vector3(), et = new THREE.Euler()
  function nearCam(cam) {
    for (const it of insts) {
      let dirty = false
      it.list.forEach(([x, z, k, ry], i) => {
        const hide = Math.abs(x - cam.x) < it.r && Math.abs(z - cam.z) < it.r
        if (hide === it.hid.has(i)) return
        dirty = true
        if (hide) { it.hid.add(i); it.im.setMatrixAt(i, zero) } else { it.hid.delete(i); et.set(0, ry || 0, 0); it.im.setMatrixAt(i, mt.compose(pt.set(x, it.y, z), qt.setFromEuler(et), st.setScalar(k || 1))) }
      })
      if (dirty) it.im.instanceMatrix.needsUpdate = true
    }
  }
  function sync(dt, time, cx, cz, cam) {
    if (cam) nearCam(cam)
    // Стая держится над улицей у героя, но отстаёт: видно, как летит.
    cxF += (cx - cxF) * Math.min(1, dt * 0.15); czF += (cz - czF) * Math.min(1, dt * 0.15)
    flock.forEach((b, i) => {
      b.a += b.sp * dt
      const x = cxF + Math.cos(b.a) * b.r, z = czF + Math.sin(b.a) * b.r, flap = 0.6 + 0.4 * Math.sin(time * 9 + b.ph)
      e.set(0, -b.a - (b.sp > 0 ? 0 : Math.PI), 0)
      birds.setMatrixAt(i, m4.compose(p3.set(x, b.h + Math.sin(time * 0.7 + b.ph) * 0.6, z), q4.setFromEuler(e), s3.set(1.4, flap * 1.4, 1.4)))
    })
    birds.instanceMatrix.needsUpdate = true
  }
  // Чужие экземпляры (фонари перекрёстков и деревья вида города) тоже прячутся у объектива.
  const track = (im, list, y, r) => { if (im) insts.push({ im, list, y, r, hid: new Set() }) }
  // Пришли модели города (genre-topdown-city-models.js): дома из квадов, детали крыш и мелочи из деталей уходят,
  // встают модели; гидранты и пятна света фонарей остаются свои. -> { houses, props } для замеров.
  const KEEP = new Set(), R_OF = { palm: 2.6, palm_short: 2.2, tree: 2.2, tree_oak: 2.2, lamp: 1.2, bench: 1.1, bin: 0.8, planter: 0.9, pot: 0.8, stall_fruit: 1.4, stall_flowers: 1.4, parasol: 1.4, dumpster: 1.4, cone: 0.6 }
  function upgrade(M) {
    for (const m of own.houses) scene.remove(m)
    if (own.details) scene.remove(own.details)
    if (!c.props) return null
    const houses = M.houses()
    for (const m of houses) { scene.add(m); if (MB) MB.add(m) }
    const keep = new Set([lists.hydrant, lists.pool])
    for (let i = insts.length - 1; i >= 0; i--) if (own.inst.includes(insts[i].im) && !keep.has(insts[i].list)) { scene.remove(insts[i].im); insts.splice(i, 1) }
    const ims = M.props(o.forest ? c.props.filter((p) => p.kind !== 'tree' && p.kind !== 'palm') : c.props, instMat)
    for (const [name, im] of Object.entries(ims)) { scene.add(im); insts.push({ im, list: im.userData.list, y: Y0, r: R_OF[name] || 1, hid: new Set() }); KEEP.add(im) }
    return { houses: houses.length, props: Object.keys(ims).length }
  }
  return { sync, track, instMat, upgrade, signs: SIGN_WORDS.length, counts: Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length])) }
}
