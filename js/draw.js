// Пиксельные звери: вид сбоку, смотрят вправо, 56x76
const SPECIES = {
  fox:    { fur: '#c4661a', light: '#e8ddd0', dark: '#1d1512', ear: 'point', tail: 'big' },
  wolf:   { fur: '#6d7079', light: '#c4c6cc', dark: '#2a2c33', ear: 'point', tail: 'big' },
  bear:   { fur: '#6e4a2e', light: '#b8936b', dark: '#2e1e12', ear: 'round', tail: 'stub' },
  cat:    { fur: '#3c3a42', light: '#d8d4d0', dark: '#1a191e', ear: 'point', tail: 'thin', short: 1 },
  rabbit: { fur: '#a89c92', light: '#efe9e2', dark: '#5a4e46', ear: 'long', tail: 'stub', short: 1 },
  raccoon:{ fur: '#77716a', light: '#d9d4cc', dark: '#24201d', ear: 'round', tail: 'big', mask: 1 }
}

function pixelize (c, w, h) {
  const d = c.getImageData(0, 0, w, h), a = d.data
  for (let i = 3; i < a.length; i += 4) a[i] = a[i] > 110 ? 255 : 0
  const src = a.slice()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    if (src[i + 3]) continue
    if ((x > 0 && src[i - 1]) || (x < w - 1 && src[i + 7]) || (y > 0 && src[i - w * 4 + 3]) || (y < h - 1 && src[i + w * 4 + 3])) { a[i] = 14; a[i + 1] = 9; a[i + 2] = 7; a[i + 3] = 255 }
  }
  c.putImageData(d, 0, 0)
}

function painter (c) {
  return {
    r (x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h) },
    e (x, y, rx, ry, col, rot) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, 7); c.fill() },
    p (pts, col) { c.fillStyle = col; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.fill() },
    l (pts, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke() }
  }
}

// frame: 0 стоит, 1 и 2 шаг, 3 зевает
function beast (scene, species, outfit, frame) {
  const key = species + '-' + outfit + '-' + frame
  if (scene.textures.exists(key)) return key
  const tex = scene.textures.createCanvas(key, 56, 76), c = tex.context, P = painter(c), s = SPECIES[species]
  const shirt = { tee: '#26221f', uni: '#b9501c', coat: '#3f4a3c', hood: '#4a3348' }[outfit]
  const step = frame === 1 ? 6 : frame === 2 ? -6 : 0
  const dy = s.short ? 3 : 0
  // хвост
  if (s.tail === 'big') { P.l([[20, 47], [11, 52], [7, 61]], 9, s.fur); P.e(7, 63, 4, 5, s.light, 0.3) } else if (s.tail === 'thin') P.l([[20, 47], [9, 50], [8, 36]], 3, s.fur)
  else P.e(18, 48, 4, 4, s.light)
  // ноги и обувь
  P.l([[25, 49], [25 - step, 70]], 6, '#1c2430'); P.r(22 - step, 69, 10, 4, '#15100d')
  P.l([[29, 49], [29 + step, 70]], 6, '#2b3748'); P.r(26 + step, 69, 10, 4, '#201813')
  // туловище
  P.p([[20, 29 + dy], [34, 29 + dy], [35, 40], [33, 51], [21, 51], [19, 38]], shirt)
  P.r(21, 49, 12, 3, '#2b3748')
  if (outfit === 'uni') { P.r(30, 36, 5, 15, '#e9d9b8'); P.r(21, 44, 14, 2, '#e9d9b8') }
  // шея и голова
  P.l([[27, 31 + dy], [29, 22 + dy]], 8, s.fur)
  const hy = 19 + dy
  if (s.ear === 'point') { P.p([[20, hy - 4], [20, hy - 19], [29, hy - 8]], s.dark); P.p([[27, hy - 6], [33, hy - 18], [37, hy - 3]], s.fur); P.p([[31, hy - 12], [33, hy - 18], [35, hy - 11]], s.dark); P.p([[30, hy - 6], [33, hy - 11], [35, hy - 4]], s.light) }
  else if (s.ear === 'long') { P.l([[25, hy - 5], [20, hy - 18]], 5, s.fur); P.l([[30, hy - 7], [30, hy - 19]], 5, s.fur); P.l([[30, hy - 9], [30, hy - 17]], 2, '#c98f8a') }
  else { P.e(24, hy - 8, 4, 4, s.fur); P.e(33, hy - 9, 4, 4, s.fur); P.e(33, hy - 9, 2, 2, s.dark) }
  P.e(29, hy, 10, 9.5, s.fur)
  if (frame === 3) { P.p([[34, hy - 3], [48, hy - 4], [36, hy + 2]], s.fur); P.p([[34, hy + 2], [46, hy], [44, hy + 9], [33, hy + 7]], '#4a1612'); P.l([[32, hy + 7], [44, hy + 10]], 2, s.light) }
  else { P.p([[34, hy - 4], [47, hy + 2], [46, hy + 5], [33, hy + 8]], s.fur); P.p([[25, hy + 2], [46, hy + 4], [33, hy + 9], [28, hy + 8], [23, hy + 7]], s.light); P.l([[37, hy + 5], [44, hy + 4]], 1, s.dark) }
  if (s.mask) P.e(34, hy - 1, 6, 3, s.dark)
  P.r(46, hy + (frame === 3 ? -6 : 0), 4, 4, '#0e0908')
  // усталый глаз с тяжёлым веком
  if (frame === 3) P.r(32, hy - 2, 5, 1, '#0e0908')
  else { P.r(32, hy - 2, 5, 3, '#f0b23a'); P.r(35, hy - 1, 2, 2, '#160c06'); P.r(31, hy - 3, 7, 2, s.dark) }
  P.r(32, hy + 2, 4, 1, '#00000055')
  // козырёк формы
  if (outfit === 'uni') { P.p([[22, hy - 8], [36, hy - 9], [36, hy - 5], [21, hy - 4]], '#d9641f'); P.r(34, hy - 7, 10, 2, '#d9641f') }
  // рука
  const hx = 27 - step * 0.8
  P.l([[26, 34 + dy], [24 - step / 3, 41]], 6, shirt)
  P.l([[24 - step / 3, 41], [hx, 49]], 4.5, s.fur)
  P.e(hx + 1, 50, 2.8, 2.8, s.dark)
  pixelize(c, 56, 76); tex.refresh()
  return key
}

// Крупный план для зеркала: морда анфас
function mirrorFace (scene, wet) {
  const key = 'face' + (wet ? 1 : 0)
  if (scene.textures.exists(key)) return key
  const tex = scene.textures.createCanvas(key, 80, 90), c = tex.context, P = painter(c), o = '#c4661a', w = '#e8ddd0', d = '#1d1512'
  P.p([[8, 90], [14, 70], [30, 64], [50, 64], [66, 70], [72, 90]], '#26221f')
  P.r(30, 56, 20, 14, o); P.p([[32, 62], [48, 62], [40, 74]], w)
  for (const m of [1, -1]) { const X = x => 40 + m * x; P.p([[X(8), 24], [X(30), 2], [X(27), 36]], o); P.p([[X(22), 10], [X(30), 2], [X(29), 16]], d); P.p([[X(14), 24], [X(25), 11], [X(24), 30]], w) }
  P.p([[16, 26], [30, 18], [50, 18], [64, 26], [70, 46], [56, 56], [40, 68], [24, 56], [10, 46]], o)
  P.p([[11, 46], [29, 42], [36, 52], [40, 66], [24, 56]], w); P.p([[69, 46], [51, 42], [44, 52], [40, 66], [56, 56]], w)
  P.p([[36, 40], [44, 40], [46, 60], [40, 66], [34, 60]], o); P.e(40, 60, 5, 3.5, d)
  for (const x of [23, 47]) { P.r(x, 36, 10, 4, '#f0b23a'); P.r(x + 4, 36, 3, 4, d); P.r(x - 1, 33, 12, 3, d); P.r(x + 1, 43, 8, 1, '#7a3a12') }
  P.l([[34, 65], [40, 67], [46, 64]], 1, d)
  if (wet) for (const q of [[20, 30], [58, 34], [30, 50], [52, 56], [44, 26], [16, 44]]) P.r(q[0], q[1], 2, 4, '#9fd4ef')
  pixelize(c, 80, 90); tex.refresh()
  return key
}
