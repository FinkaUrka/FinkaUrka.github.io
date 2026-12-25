/*
 * genre-flight-land.js: земля и разметка мира движка полётов genre-flight.js: высота рельефа в любой точке, вода,
 * полоса и авианосец, точки появления сторон, кольца гонки, цели удара, зенитки, путь колонны и бомбардировщика,
 * астероиды и планета в космосе. Чистые расчёты без three и DOM: тот же мир видят игра (столкновения, тесты на node)
 * и вид (genre-flight-world.js строит по нему сетку).
 *
 *   const W = makeLand(T)   // T из normalizeTheme
 *   W.height(x, z)          // высота грунта (под водой меньше нуля)
 *   W.floor(x, z)           // на что можно упасть: грунт или вода (0)
 *   W.R                     // радиус зоны боя, м; W.size: сторона сетки рельефа для вида
 *
 * Мир в метрах, ось y вверх, север это −z. Вода на высоте 0.
 */

// ---------- шум ----------
function hash2(x, z, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const fade = (t) => t * t * (3 - 2 * t)
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = fade(x - ix), fz = fade(z - iz)
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s)
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz
}
// Сумма октав 0..1.
export function fbm(x, z, s, oct = 4) {
  let v = 0, amp = 0.5, f = 1, n = 0
  for (let i = 0; i < oct; i++) { v += vnoise(x * f, z * f, s + i * 17) * amp; n += amp; amp *= 0.5; f *= 2.03 }
  return v / n
}
// Хребты: острые гребни 0..1.
function ridge(x, z, s, oct = 4) {
  let v = 0, amp = 0.5, f = 1, n = 0
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(vnoise(x * f, z * f, s + i * 31) * 2 - 1); v += r * r * amp; n += amp; amp *= 0.5; f *= 2.1 }
  return v / n
}
export function rngOf(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// Размер мира по машине: реактивным нужен простор, вертолёту и дракону меньше.
export const WORLD_R = { jet: 7000, prop: 5000, heli: 3200, ship: 6000, creature: 4200 }
// Расстояние между сторонами в начале боя и высота появления.
export const START_GAP = { jet: 2400, prop: 1500, heli: 900, ship: 2000, creature: 1100 }
export const START_ALT = { jet: 1200, prop: 700, heli: 160, ship: 0, creature: 500 }

export function makeLand(T) {
  const kind = T.world.kind, craft = T.craft.kind, seed = T.seed | 0
  const space = kind === 'space'
  const R = WORLD_R[craft]
  const rng = rngOf(seed * 7 + 3)
  const sea = kind === 'ocean' || kind === 'islands'
  // Острова: центры и радиусы (архипелаг), одна гора побольше.
  const isles = []
  if (sea) {
    const n = Math.round(2 + T.world.islands * 12)
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = 900 + rng() * R * 1.3
      isles.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 260 + rng() * (kind === 'islands' ? 900 : 420), h: 60 + rng() * (kind === 'islands' ? 520 : 200) })
    }
  }
  // Каньон: извилистое русло с севера на юг; x(z) русла.
  const canyonX = (z) => Math.sin(z / 900 + seed * 0.1) * 520 + Math.sin(z / 370 + seed) * 160
  const CAN_W = 190, PLATEAU = 340

  function raw(x, z) {
    const s = seed
    switch (kind) {
      case 'ocean':
      case 'islands': {
        let h = -45 + fbm(x / 1800, z / 1800, s) * 20
        for (const I of isles) {
          const d = Math.hypot(x - I.x, z - I.z) / I.r
          if (d > 1.6) continue
          const n = fbm(x / 340, z / 340, s + 5)
          const k = clamp(1.25 - d + (n - 0.5) * 0.7, 0, 1)
          if (k > 0) h = Math.max(h, -30 + k * k * (I.h + 30) * (0.7 + n * 0.6))
        }
        return h
      }
      case 'fields': return 8 + fbm(x / 1600, z / 1600, s) * 90 + ridge(x / 5200, z / 5200, s + 9) * smooth(R * 0.6, R * 1.4, Math.hypot(x, z)) * 900
      case 'city': return 6 + fbm(x / 2200, z / 2200, s) * 40 + ridge(x / 5000, z / 5000, s + 9) * smooth(R * 0.7, R * 1.5, Math.hypot(x, z)) * 700
      case 'desert': return 10 + fbm(x / 700, z / 300, s) * 45 + Math.pow(fbm(x / 2400, z / 2400, s + 4), 3) * 900
      case 'snow':
      case 'mountains': return 60 + Math.pow(ridge(x / 3600, z / 3600, s), 1.6) * (kind === 'snow' ? 1300 : 1700) + fbm(x / 600, z / 600, s + 2) * 60
      case 'canyon': {
        const d = Math.abs(x - canyonX(z))
        const top = PLATEAU + fbm(x / 900, z / 900, s) * 120 + ridge(x / 2600, z / 2600, s + 3) * 260
        const floor = 30 + fbm(x / 400, z / 400, s + 6) * 25
        const k = smooth(CAN_W * 0.7, CAN_W * 1.9 + fbm(x / 260, z / 260, s + 8) * 120, d)
        return floor + (top - floor) * k
      }
    }
    return 0
  }
  // Полоса на суше: ровная площадка (высота плавно сводится к полосе).
  const wantRunway = !space && !sea && T.world.runway !== false && (T.world.runway === true || T.goal.type === 'carrier' || craft === 'prop' || craft === 'jet')
  let runway = null
  if (wantRunway) {
    const rz = R * 0.42, rx = kind === 'canyon' ? canyonX(rz) + 900 : -300
    const y = Math.max(4, raw(rx, rz))
    runway = { x: rx, z: rz, yaw: 0, len: craft === 'prop' ? 900 : 1500, wid: 46, y: Math.round(y * 10) / 10 }
  }
  // Авианосец: в открытом море, палуба вдоль оси z (нос на север).
  const wantCarrier = sea && T.world.carrier !== false && (T.world.carrier === true || T.goal.type === 'carrier' || T.goal.type === 'dogfight' || T.goal.type === 'team')
  const carrier = wantCarrier ? { x: 600, z: R * 0.35, yaw: 0, len: 320, wid: 76, deck: 22 } : null

  function height(x, z) {
    if (space) return -1e9
    let h = raw(x, z)
    if (runway) {
      const dx = Math.abs(x - runway.x) - runway.wid * 1.4, dz = Math.abs(z - runway.z) - runway.len * 0.62
      const d = Math.max(dx, dz, 0)
      if (d < 420) h = runway.y + (h - runway.y) * smooth(0, 420, d)
    }
    return h
  }
  const floor = (x, z) => (space ? -1e9 : sea ? Math.max(0, height(x, z)) : height(x, z))
  const isWater = (x, z) => sea && height(x, z) < 0
  // На палубе авианосца: высота палубы, иначе null.
  function deckAt(x, z) {
    if (!carrier) return null
    if (Math.abs(x - carrier.x) > carrier.wid / 2 || Math.abs(z - carrier.z) > carrier.len / 2) return null
    return carrier.deck
  }

  // Точки появления: свои с юга, враги с севера, лицом друг к другу.
  const gap = START_GAP[craft], alt0 = space ? 0 : START_ALT[craft]
  const altAt = (x, z, a) => (space ? a : Math.max(a, floor(x, z) + (craft === 'heli' ? 90 : 260)))
  function spawnRow(n, z, yaw, side) {
    const out = []
    for (let i = 0; i < n; i++) {
      const row = Math.floor((i + 1) / 2), dir = i % 2 ? 1 : -1
      const x = (kind === 'canyon' ? canyonX(z) : 0) + dir * row * (craft === 'heli' ? 60 : 140) + side * 40
      const zz = z + row * (yaw === 0 ? 90 : -90)
      out.push({ x, y: altAt(x, zz, alt0 + (space ? (i % 3 - 1) * 60 : row * 30)), z: zz, yaw })
    }
    return out
  }
  const spawnUs = (n) => spawnRow(n, gap / 2, 0, 0)
  const spawnThem = (n) => spawnRow(n, -gap / 2, Math.PI, 1)

  // Кольца гонки: в каньоне по руслу, иначе петля вокруг старта с подъёмами и спусками.
  function rings(n) {
    const out = []
    const r = { jet: 34, prop: 26, heli: 20, ship: 34, creature: 22 }[craft]
    for (let i = 0; i < n; i++) {
      let x, z, y
      if (kind === 'canyon') {
        z = gap / 2 - 500 - i * Math.min(420, R * 1.5 / n)
        x = canyonX(z)
        y = floor(x, z) + 70 + (i % 3) * 25
      } else {
        // Петля: первое кольцо прямо по курсу (на север), дальше по кругу вправо; радиус чуть гуляет.
        const a = (i / n) * Math.PI * 2, rr = R * 0.36, wob = 1 + 0.12 * Math.sin(i * 1.7 + seed)
        x = (rr - rr * Math.cos(a)) * wob
        z = gap / 2 - 700 - rr * Math.sin(a) * wob
        y = space ? Math.sin(i * 1.3) * 300 : Math.max(floor(x, z) + 90, alt0 * 0.6 + Math.sin(i * 1.1 + seed) * alt0 * 0.35)
      }
      out.push({ x, y, z, r })
    }
    // Плоскость кольца: поперёк пути от прошлого к следующему.
    for (let i = 0; i < out.length; i++) {
      const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]
      let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
      if (i === 0) { dx = out[1].x - out[0].x; dy = out[1].y - out[0].y; dz = out[1].z - out[0].z }
      const l = Math.hypot(dx, dy, dz) || 1
      out[i].n = [dx / l, dy / l, dz / l]
    }
    return out
  }

  // Место на суше рядом с точкой (для целей и зениток): ищем по спирали.
  function landNear(x, z, minH = 3) {
    if (!sea) return { x, z }
    for (let k = 0; k < 120; k++) {
      const a = k * 2.4, d = k * 40
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      if (height(px, pz) > minH) return { x: px, z: pz }
    }
    return null
  }
  // Цели удара: группа севернее старта (на суше; в море корабли).
  function strikeSite() {
    const cz = -gap * 0.9, cx = kind === 'canyon' ? canyonX(cz) + 500 : 200
    const p = sea ? landNear(cx, cz, 4) : { x: cx, z: cz }
    return p || { x: cx, z: cz, water: true }
  }
  function targets(n) {
    const c = strikeSite(), out = []
    const r2 = rngOf(seed + 11)
    for (let i = 0; i < n; i++) {
      const a = r2() * Math.PI * 2, d = 60 + r2() * 360
      let x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d
      const water = sea && height(x, z) < 1
      const sub = water ? 'ship' : ['tank', 'truck', 'hangar', 'radar', 'fuel', 'tank'][i % 6]
      out.push({ x, z, y: water ? 0 : height(x, z), sub })
    }
    return out
  }
  // Зенитки (aa) и ракетные установки (sam): вокруг цели удара или на пути врага.
  function defenses(nAA, nSAM) {
    const c = strikeSite(), out = []
    const r2 = rngOf(seed + 23)
    const put = (sub) => {
      for (let t = 0; t < 30; t++) {
        const a = r2() * Math.PI * 2, d = 250 + r2() * 700
        const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d
        if (sea && height(x, z) < 2) continue
        out.push({ x, z, y: height(x, z), sub })
        return
      }
      // В море ставим на корабль.
      const a = r2() * Math.PI * 2
      out.push({ x: c.x + Math.cos(a) * 400, z: c.z + Math.sin(a) * 400, y: 0, sub, ship: true })
    }
    for (let i = 0; i < nAA; i++) put('aa')
    for (let i = 0; i < nSAM; i++) put('sam')
    return out
  }
  // Путь подопечных: бомбардировщики по прямой на север, колонна по суше, корабли по морю.
  function escortPath(kindE, time) {
    const speed = kindE === 'bomber' ? (craft === 'heli' ? 45 : craft === 'prop' || craft === 'creature' ? 70 : 120) : kindE === 'ships' ? 14 : 16
    const len = speed * time
    const z0 = gap / 2 + 200, z1 = z0 - len
    const pts = []
    for (let i = 0; i <= 24; i++) {
      const z = z0 + (z1 - z0) * (i / 24)
      const x = kind === 'canyon' && kindE !== 'bomber' ? canyonX(z) : Math.sin(i * 0.5 + seed) * 120
      const y = kindE === 'bomber' ? (space ? 0 : Math.max(floor(x, z) + 300, alt0 * 0.8)) : kindE === 'ships' ? 0 : height(x, z)
      pts.push({ x, y, z })
    }
    return { speed, len, pts }
  }
  // Космос: планета вдали и поле астероидов.
  const planet = space ? { x: -R * 1.6, y: -R * 0.9, z: -R * 2.4, r: R * 1.2 } : null
  const rocks = []
  if (space) {
    const r2 = rngOf(seed + 41)
    for (let i = 0; i < 70; i++) {
      const a = r2() * Math.PI * 2, d = 500 + r2() * R * 0.9
      rocks.push({ x: Math.cos(a) * d, y: (r2() - 0.5) * 900, z: Math.sin(a) * d, r: 14 + Math.pow(r2(), 3) * 120, seed: (r2() * 1e6) | 0 })
    }
  }
  // Столкновение с астероидом: ближайший, в который вошла точка (с запасом pad).
  function rockAt(x, y, z, pad = 0) {
    for (const k of rocks) { const d = Math.hypot(x - k.x, y - k.y, z - k.z); if (d < k.r + pad) return k }
    return null
  }

  return {
    kind, space, sea, R, size: R * 2.6, seed, craft,
    height, floor, isWater, deckAt, raw, canyonX: kind === 'canyon' ? canyonX : null,
    runway, carrier, isles, planet, rocks, rockAt,
    spawnUs, spawnThem, rings, targets, defenses, escortPath, landNear, strikeSite,
    gap, alt0,
  }
}
