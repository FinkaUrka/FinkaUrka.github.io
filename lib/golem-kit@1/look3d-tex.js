/*
 * look3d-tex.js: текстуры земли и дороги для look3d.js, нарисованные на холсте.
 * Плитка повторяется без шва: всё, что выходит за край, рисуется ещё раз с другой стороны.
 */
import * as THREE from 'three'
import { mix, shade, rng } from './look3d-parts.js'

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}

// Пятно с повтором по краям плитки.
function wrapped(S, x, y, r, draw) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    if (x + dx + r < 0 || x + dx - r > S || y + dy + r < 0 || y + dy - r > S) continue
    draw(x + dx, y + dy)
  }
}

function blot(x, S, cx, cy, r, color, a) {
  wrapped(S, cx, cy, r, (px, py) => {
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.globalAlpha = a
    x.fillStyle = g
    x.fillRect(px - r, py - r, r * 2, r * 2)
  })
  x.globalAlpha = 1
}

function finish(c, look, repeat) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (look.pixel) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter }
  t.anisotropy = 4
  if (repeat) t.repeat.set(repeat[0], repeat[1])
  return t
}

// Земля: основа, крупные пятна светлее и темнее, мелочь по сеттингу (трава, рябь, кратеры, сетка).
export function groundTexture(look) {
  const S = look.pixel ? 64 : 256, k = S / 256
  const c = canvas(S, S), x = c.getContext('2d'), p = look.palette, r = rng(7)
  const g = p.ground
  x.fillStyle = g; x.fillRect(0, 0, S, S)
  const night = look.night
  const set = look.setting
  // Low-poly с рельефом: рисунок дают грани, текстура почти ровная (только крупные мягкие пятна).
  if (look.hills && !night && set !== 'space' && set !== 'underwater') {
    for (let i = 0; i < 14; i++) blot(x, S, r() * S, r() * S, (40 + r() * 50) * k, r() < 0.5 ? shade(g, 0.05) : shade(g, -0.05), 0.5)
    for (let i = 0; i < 30; i++) { x.fillStyle = shade(g, -0.12); x.beginPath(); x.arc(r() * S, r() * S, (1 + r() * 1.5) * k, 0, 7); x.fill() }
    return finish(c, look)
  }
  for (let i = 0; i < 30; i++) blot(x, S, r() * S, r() * S, (20 + r() * 40) * k, r() < 0.5 ? shade(g, 0.1) : shade(g, -0.1), 0.5)
  if (set === 'desert') {
    // Песок: рябь от ветра и камешки.
    x.strokeStyle = shade(g, 0.12); x.lineWidth = 2.5 * k
    for (let i = 0; i < 12; i++) { const y0 = (i / 12) * S + r() * 6 * k; x.beginPath(); for (let t = 0; t <= S; t += 8 * k) x.lineTo(t, y0 + Math.sin((t / S) * Math.PI * 4 + i) * 5 * k); x.stroke() }
    for (let i = 0; i < 60; i++) { x.fillStyle = shade(g, r() < 0.5 ? -0.22 : -0.1); x.beginPath(); x.ellipse(r() * S, r() * S, (1.5 + r() * 2.5) * k, (1 + r() * 1.5) * k, r() * 3, 0, 7); x.fill() }
    return finish(c, look)
  }
  if (set === 'underwater') {
    x.strokeStyle = shade(g, 0.22); x.lineWidth = 3 * k
    for (let i = 0; i < 9; i++) { const y0 = (i / 9) * S + r() * 8; x.beginPath(); for (let t = 0; t <= S; t += 8 * k) x.lineTo(t, y0 + Math.sin(t / (S / 4) * Math.PI + i) * 6 * k); x.stroke() }
  } else if (set === 'space') {
    for (let i = 0; i < 7; i++) {
      const cx = r() * S, cy = r() * S, rr = (6 + r() * 16) * k
      wrapped(S, cx, cy, rr, (px, py) => {
        x.fillStyle = shade(g, -0.2); x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill()
        x.strokeStyle = shade(g, 0.25); x.lineWidth = 2.5 * k; x.beginPath(); x.arc(px, py + 1, rr, Math.PI * 1.1, Math.PI * 1.9); x.stroke()
      })
    }
  } else if (night) {
    x.strokeStyle = mix(g, p.glow, 0.45); x.lineWidth = 2 * k
    for (let i = 0; i <= 4; i++) { const v = (i / 4) * S; x.beginPath(); x.moveTo(v, 0); x.lineTo(v, S); x.moveTo(0, v); x.lineTo(S, v); x.stroke() }
  } else {
    // Травинки и камешки: мелкая фактура, которая не даёт земле быть пустой.
    for (let i = 0; i < 180; i++) {
      const px = r() * S, py = r() * S, l = (2 + r() * 4) * k
      x.strokeStyle = shade(g, -0.12 - r() * 0.08)
      x.lineWidth = 1.4 * k
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3 * k, py - l); x.stroke()
    }
    if (set === 'nature' || set === 'fantasy') {
      for (let i = 0; i < 8; i++) { x.fillStyle = set === 'fantasy' ? p.scenery : p.accent; x.beginPath(); x.arc(r() * S, r() * S, 1.6 * k, 0, 7); x.fill() }
    }
  }
  return finish(c, look)
}

// Дорога: плитка на всю ширину (u) и шаг длины (v). lanes: полосы для раннера.
// o.lines: только разметка (полосы, бордюр, неон) на прозрачном: поверх текстуры библиотеки (look3d-texlib.js).
export function roadTexture(look, kind, lanes, o = {}) {
  const S = look.pixel ? 64 : 256, k = S / 256
  const c = canvas(S, S), x = c.getContext('2d'), p = look.palette, r = rng(11)
  const base = p.path
  const glowLines = []
  x.clearRect(0, 0, S, S)
  const edge = 18 * k
  if (kind === 'dirt' || kind === 'sand') {
    x.fillStyle = base; x.fillRect(edge * 0.6, 0, S - edge * 1.2, S)
    for (let y = 0; y < S; y += 4 * k) {
      const a = (Math.sin((y / S) * Math.PI * 8) + Math.sin((y / S) * Math.PI * 18 + 2)) * 5 * k
      x.fillStyle = base
      x.fillRect(a + edge * 0.2, y, edge, 4 * k); x.fillRect(S - edge * 1.2 + a * 0.7, y, edge, 4 * k)
    }
    for (let i = 0; i < 18; i++) blot(x, S, edge + r() * (S - edge * 2), r() * S, (12 + r() * 20) * k, r() < 0.5 ? shade(base, 0.12) : shade(base, -0.1), 0.6)
    for (let i = 0; i < 40; i++) { x.fillStyle = shade(base, r() < 0.5 ? -0.25 : 0.25); x.beginPath(); x.ellipse(edge * 1.2 + r() * (S - edge * 2.4), r() * S, (1.5 + r() * 2.5) * k, (1 + r() * 2) * k, r() * 3, 0, 7); x.fill() }
  } else if (kind === 'stone') {
    x.fillStyle = shade(base, -0.3); x.fillRect(0, 0, S, S)
    const rows = 8, cols = 6, h = S / rows
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const w = S / cols, ox = j % 2 ? w / 2 : 0, cx = i * w + ox, col = mix(base, p.rock, r() * 0.5)
      for (const dx of [0, -S]) { x.fillStyle = shade(col, (r() - 0.5) * 0.15); roundRect(x, cx + dx + 2 * k, j * h + 2 * k, w - 4 * k, h - 4 * k, 7 * k); x.fill() }
    }
    x.fillStyle = shade(p.rock, -0.15); x.fillRect(0, 0, 8 * k, S); x.fillRect(S - 8 * k, 0, 8 * k, S)
  } else if (kind === 'planks') {
    // Доски поперёк: щели темнее, у каждой доски свой тон, волокна и гвозди по краям.
    const wd = mix(p.wood, p.path, 0.4), rows = 8, h = S / rows
    x.fillStyle = shade(wd, -0.5); x.fillRect(0, 0, S, S)
    for (let j = 0; j < rows; j++) {
      const col = shade(wd, (r() - 0.5) * 0.22)
      x.fillStyle = col; x.fillRect(0, j * h + 2 * k, S, h - 4 * k)
      x.strokeStyle = shade(col, -0.12); x.lineWidth = 1.2 * k
      for (let g = 0; g < 3; g++) { const y0 = j * h + (0.25 + g * 0.25) * h + (r() - 0.5) * 3 * k; x.beginPath(); x.moveTo(0, y0); for (let t = 0; t <= S; t += 16 * k) x.lineTo(t, y0 + Math.sin(t * 0.05 + j + g) * 1.2 * k); x.stroke() }
      x.fillStyle = shade(wd, -0.55)
      for (const u of [10 * k, S - 10 * k]) { x.beginPath(); x.arc(u, j * h + h / 2, 2 * k, 0, 7); x.fill() }
    }
  } else if (kind === 'tiles') {
    const n = lanes || 3, rows = 2, w = S / n, h = S / rows
    const cols = [mix(p.accent, '#ffffff', 0.35), mix(p.scenery, '#ffffff', 0.45), mix(p.sky, '#ffffff', 0.45), mix(p.danger, '#ffffff', 0.5), mix(p.ground, '#ffffff', 0.4)]
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, S, S)
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const col = cols[(i * 2 + j * 3) % cols.length]
      x.fillStyle = shade(col, -0.12); roundRect(x, i * w + 5 * k, j * h + 5 * k, w - 10 * k, h - 10 * k, 12 * k); x.fill()
      x.fillStyle = col; roundRect(x, i * w + 9 * k, j * h + 9 * k, w - 18 * k, h - 18 * k, 9 * k); x.fill()
    }
  } else if (kind === 'asphalt' || kind === 'neon' || kind === 'metal' || kind === 'grid') {
    if (!o.lines) {
      x.fillStyle = base; x.fillRect(0, 0, S, S)
      for (let i = 0; i < 400; i++) { x.fillStyle = shade(base, (r() - 0.5) * 0.3); x.fillRect(r() * S, r() * S, 2 * k, 2 * k) }
      if (kind === 'metal') { x.strokeStyle = shade(base, -0.3); x.lineWidth = 3 * k; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(0, i * S / 2); x.lineTo(S, i * S / 2); x.stroke() } }
    }
    if (kind === 'asphalt') {
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : p.danger; x.fillRect(0, i * S / 8, 12 * k, S / 8); x.fillRect(S - 12 * k, i * S / 8, 12 * k, S / 8) }
    }
    const lineCol = kind === 'asphalt' ? '#f4f1e8' : p.glow
    const n = lanes || 3
    for (let i = 1; i < n; i++) glowLines.push(['dash', (i / n) * S, lineCol])
    if (kind !== 'asphalt') glowLines.push(['solid', 4 * k, p.danger], ['solid', S - 4 * k, p.danger])
    if (kind === 'grid') for (let i = 0; i <= 4; i++) glowLines.push(['row', (i / 4) * S, p.glow])
  }
  let emissive = null
  if (glowLines.length) {
    const e = look.night || kind !== 'asphalt' ? canvas(S, S) : null
    const ex = e && e.getContext('2d')
    if (ex) { ex.fillStyle = '#000000'; ex.fillRect(0, 0, S, S) }
    for (const [type, v, col] of glowLines) {
      for (const cx of ex ? [x, ex] : [x]) {
        cx.fillStyle = col
        if (type === 'dash') cx.fillRect(v - 3 * k, S * 0.1, 6 * k, S * 0.4)
        else if (type === 'solid') cx.fillRect(v - 2.5 * k, 0, 5 * k, S)
        else cx.fillRect(0, v - 2 * k, S, 4 * k)
      }
    }
    if (e) emissive = finish(e, look)
  }
  return { map: finish(c, look), emissive, alpha: kind === 'dirt' || kind === 'sand' }
}

function roundRect(x, X, Y, W, H, R) {
  x.beginPath()
  x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R)
  x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath()
}

// Карта нормалей из холста: высота = яркость (с альфой), сглаживание 3x3 и разности соседей
// (Собель без диагоналей). wrap: плитка без шва. k: крутизна. Холст сверху вниз, как у
// CanvasTexture (flipY), поэтому вниз по холсту = -v. null без getImageData (тесты под node).
export function normalFrom(src, k = 3, o = {}) {
  const x0 = src && src.getContext && src.getContext('2d')
  if (!x0 || !x0.getImageData) return null
  const W = src.width, H = src.height, d = x0.getImageData(0, 0, W, H).data, wrap = o.wrap !== false
  const raw = new Float32Array(W * H), h = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) raw[i] = ((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255) * (d[i * 4 + 3] / 255)
  const at = (a, X, Y) => (wrap ? a[((Y + H) % H) * W + ((X + W) % W)] : a[Math.min(H - 1, Math.max(0, Y)) * W + Math.min(W - 1, Math.max(0, X))])
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += at(raw, x + i, y + j)
    h[y * W + x] = s / 9
  }
  const c = canvas(W, H), cx = c.getContext('2d'), img = cx.createImageData(W, H), q = img.data
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(h, x + 1, y) - at(h, x - 1, y)) * k * 0.5 * (W / 256), dy = (at(h, x, y + 1) - at(h, x, y - 1)) * k * 0.5 * (W / 256)
    const l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4
    q[i] = Math.round((-dx / l * 0.5 + 0.5) * 255); q[i + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); q[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); q[i + 3] = 255
  }
  cx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

// Камень (скалы, валуны, кратеры окружения): высота на холсте 128x128 без шва (пятна, сколы,
// трещины) и материал стиля с рельефом. uv у склеенных предметов нет, поэтому высота берётся
// тремя проекциями по осям предмета (triplanar), а наклон нормали из производных по экрану
// (как bump map в three). k: сила, scale: плиток на единицу. null без холста (тесты под node).
export function stoneTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null
  const S = 128, c = canvas(S, S), x = c.getContext('2d'), r = rng(23)
  if (!x) return null
  x.fillStyle = '#808080'; x.fillRect(0, 0, S, S)
  for (let i = 0; i < 26; i++) blot(x, S, r() * S, r() * S, 8 + r() * 22, r() < 0.5 ? '#c8c8c8' : '#404040', 0.6)
  x.lineWidth = 1.6
  for (let i = 0; i < 9; i++) {
    let px = r() * S, py = r() * S
    x.strokeStyle = 'rgba(20,20,20,.75)'; x.beginPath(); x.moveTo(px, py)
    for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 26; py += (r() - 0.5) * 26; x.lineTo(px, py) }
    x.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
export function stoneMaterial(base, tex, k = 1, scale = 0.6) {
  const m = base.clone()
  const prev = base.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    sh.uniforms.uStone = { value: tex }
    sh.uniforms.uStoneK = { value: k * 10 }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStoneP;\nvarying vec3 vStoneN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoneP = transformed * ' + scale.toFixed(3) + ';\nvStoneN = objectNormal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>', 'uniform sampler2D uStone; uniform float uStoneK; varying vec3 vStoneP; varying vec3 vStoneN;',
        'vec3 stoneBump(vec3 p, vec3 n, vec2 d, float f) {',
        '  vec3 sx = normalize(dFdx(p)), sy = normalize(dFdy(p)), r1 = cross(sy, n), r2 = cross(n, sx);',
        '  float det = dot(sx, r1) * f;',
        '  return normalize(abs(det) * n - sign(det) * (d.x * r1 + d.y * r2));',
        '}',
      ].join('\n'))
      .replace('#include <normal_fragment_begin>', [
        '#include <normal_fragment_begin>',
        '{ vec3 w = pow(abs(normalize(vStoneN)), vec3(4.0)); w /= w.x + w.y + w.z;',
        '  float h = texture2D(uStone, vStoneP.yz).r * w.x + texture2D(uStone, vStoneP.xz).r * w.y + texture2D(uStone, vStoneP.xy).r * w.z;',
        '  normal = stoneBump(-vViewPosition, normal, vec2(dFdx(h), dFdy(h)) * uStoneK, faceDirection); }',
      ].join('\n'))
  }
  m.customProgramCacheKey = () => 'golem-stone-' + m.type
  m.userData.look = base.userData.look
  return m
}

// Мягкое пятно тени под персонажем (на слабых телефонах вместо карты теней).
export function blobTexture() {
  const c = canvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.6, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
