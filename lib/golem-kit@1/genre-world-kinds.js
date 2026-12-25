/*
 * genre-world-kinds.js: семь видов мира движка «3D-мир из-за спины» (genre-world-gen.js зовёт buildKind(B)).
 * Каждый вид ставит модели (B.put, B.line, B.scatter), покрытия (B.patch, B.path), озёра (B.lake), фонари
 * (B.lamp) и точки (W.spots): вход, выход, зона доставки, место задания, маршруты обхода, укрытия.
 * Север — минус z; герой входит с юга и смотрит на север. Без three и DOM.
 */

const TREES = ['tree_a', 'tree_oak', 'tree_round', 'tree_fat', 'tree_thin']
const PINES = ['pine_tall', 'pine_round', 'pine_b']
const FLOWERS = ['flower_red', 'flower_yellow', 'flower_purple', 'grass', 'grass']
const SCHOOL_WALLS = ['#d9b38c', '#e8dcc0', '#c97f5f', '#d8c7a0']
const VILLAGE_WALLS = ['#efe6d2', '#e2c9a0', '#d8b48a', '#c9d3c0', '#f0dcc8', '#b8c9d8']

export function buildKind(B) {
  const f = { street, school, park, graveyard, village, camp, forest }[B.kind] || street
  f(B)
}

// Кусты у края: укрытия (герой, присев в кусте, не виден).
function hideBushes(B, n, rect) {
  for (const d of B.scatter(['bush_large', 'bush', 'bush_large'], n, rect, { pad: 0.8 })) B.W.spots.hides.push({ x: d.x, z: d.z, r: 1.3 })
}
function flowerBed(B, x, z, w, d) {
  B.patch({ s: 'dirt', x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 })
  for (let i = 0; i < w * d * 1.4; i++) B.put(B.pick(FLOWERS), x + B.rand(-w / 2, w / 2) * 0.9, z + B.rand(-d / 2, d / 2) * 0.9, B.rand(-3, 3), { solid: false })
}
const ring = (x, z, r, n, a0 = 0) => Array.from({ length: n }, (_, k) => [x + Math.cos(a0 + k / n * 6.283) * r, z + Math.sin(a0 + k / n * 6.283) * r])

// ---------- школьный двор ----------
function school(B) {
  const { H, W } = B, S = W.spots, wall = B.pick(SCHOOL_WALLS)
  W.base = 'grass'
  // Корпуса: главный вдоль севера, крыло на западе (дома города в цвет школы).
  const zN = -H + 6
  B.put('c:house_k', -6, zN, 0, { tint: wall }); B.put('c:house_e', 9, zN + 0.3, 0, { tint: wall })
  B.put('c:house_e', -H + 6, zN + 13, -Math.PI / 2, { tint: wall })
  // Двор асфальтом перед входом, дорожка от ворот.
  B.patch({ s: 'asphalt', x0: -H + 11, z0: zN + 4, x1: 12, z1: zN + 20 }); B.reserve(-H + 11, zN + 4, 12, zN + 20)
  B.path('path', [[0, H], [0, zN + 18]], 3.2)
  // Спортплощадка на востоке: покрытие, ворота, кольца.
  const cx = H - 12, cz = 4, cw = 9, cd = 15
  B.patch({ s: 'court', x0: cx - cw, z0: cz - cd, x1: cx + cw, z1: cz + cd }); B.reserve(cx - cw, cz - cd, cx + cw, cz + cd)
  B.put('p:goal', cx, cz - cd + 0.7, 0); B.put('p:goal', cx, cz + cd - 0.7, Math.PI)
  B.put('p:hoop', cx - cw + 0.6, cz, Math.PI / 2); B.put('p:hoop', cx + cw - 0.6, cz, -Math.PI / 2)
  W.patches.push({ s: 'lines', x0: cx - cw, z0: cz - cd, x1: cx + cw, z1: cz + cd })
  B.line('iron_fence', cx - cw - 1, cz - cd - 1, cx + cw + 1, cz - cd - 1); B.line('iron_fence', cx - cw - 1, cz + cd + 1, cx + cw + 1, cz + cd + 1, { gaps: [[0.1, 0.3]] })
  // Ограда кругом с воротами на юге.
  B.line('iron_fence', -H + 1, H - 1, H - 1, H - 1, { gaps: [[0.45, 0.55]] }); B.put('iron_gate', -2.6, H - 1, 0, { solid: false }); B.put('iron_gate', 2.6, H - 1, Math.PI, { solid: false })
  B.line('iron_fence', -H + 1, -H + 1, H - 1, -H + 1); B.line('iron_fence', -H + 1, -H + 1, -H + 1, H - 1); B.line('iron_fence', H - 1, -H + 1, H - 1, H - 1)
  // Скамейки вдоль двора, фонари, урны, клумбы, деревья по краю.
  for (let x = -H + 13; x < 10; x += 5) { B.put('c:bench', x, zN + 21.2, Math.PI); B.put('c:bin', x + 1.6, zN + 21.4, 0) }
  for (let z = zN + 23; z < H - 5; z += 12) { B.lamp('c:lamp', -3.4, z, Math.PI / 2); B.lamp('c:lamp', 3.4, z + 6, -Math.PI / 2) }
  flowerBed(B, -6, zN + 25, 6, 3); flowerBed(B, 6, zN + 25, 6, 3)
  B.put('p:flag', 3, zN + 5.5, 0); B.put('p:bike', -12, zN + 4.6, 0)
  for (let x = -H + 3; x < H - 2; x += B.rand(5, 7)) if (Math.abs(x) > 5) B.put(B.pick(TREES), x, H - 3.4, B.rand(-3, 3), { check: true })
  B.scatter(TREES, 9, [-H + 3, zN + 26, -6, H - 6], { pad: 1.5 })
  hideBushes(B, 9, [-H + 3, -2, H - 3, H - 3])
  B.scatter(['c:planter', 'c:bench', 'c:bin'], 4, [-H + 12, 0, -4, H - 6])
  B.rim(['c:house_a', 'c:house_b', 'c:house_d', 'c:house_h', 'tree_round'], 9, 1)
  B.rim(TREES, 5, 1)
  S.spawn = [0, H - 3.5, -Math.PI / 2]; S.exit = [0, H - 2.5]; S.drop = [-1, zN + 6]; S.center = [0, zN + 12]; S.far = [cx, cz - cd + 3]
  S.quest = [-H + 12, zN + 19]
  S.groups.push([-8, zN + 12], [4, zN + 14], [cx - 3, cz + 4], [-H + 8, 6])
  S.routes.push([[-H + 12, zN + 9], [10, zN + 9], [10, zN + 19], [-H + 12, zN + 19]], [[cx - cw - 2, cz - cd - 2], [cx - cw - 2, cz + cd + 2], [cx - 10, H - 5], [-H + 6, H - 5], [-H + 6, 4]])
  S.enemies.push([cx, cz], [-10, zN + 14])
}

// ---------- парк ----------
function park(B) {
  const { H, W } = B, S = W.spots
  W.base = 'grass'
  const lx = -H * 0.38, lz = -H * 0.15, lr = H * 0.28
  B.lake(lx, lz, lr)
  for (let k = 0; k < 9; k++) { const a = B.rand(0, 6.28), q = lr * B.rand(0.2, 0.7); B.put('lily', lx + Math.cos(a) * q, lz + Math.sin(a) * q, a, { solid: false, y: 0.02 }) }
  for (const [x, z] of ring(lx, lz, lr + 0.4, 18)) if (B.R() < 0.6) B.put('reeds', x, z, B.rand(0, 6), { solid: false })
  B.put('canoe', lx + lr * 0.4, lz + lr * 0.2, 0.8, { solid: false, y: 0.05 })
  // Площадь с фонтаном.
  const fx = H * 0.32, fz = -H * 0.1
  B.patch({ s: 'plaza', x: fx, z: fz, r: 7 }); B.reserveDisc(fx, fz, 7)
  B.put('fountain', fx, fz, 0, { s: 1.15 })
  for (const [x, z] of ring(fx, fz, 6.3, 6, 0.5)) { const a = Math.atan2(fx - x, fz - z); B.put('bench_park', x, z, a + Math.PI) }
  // Дорожки петлёй вокруг озера и к площади.
  const loop = ring(lx, lz, lr + 3.4, 14).concat([ring(lx, lz, lr + 3.4, 14)[0]])
  B.path('path', loop, 2.6)
  B.path('path', [[0, H], [0, H * 0.4], [fx - 6, fz + 3]], 3)
  B.path('path', [[lx + lr + 3.4, lz], [fx - 7, fz]], 2.6)
  B.path('path', [[fx, fz - 7], [fx + 2, -H + 2]], 2.6)
  for (const [x, z] of ring(lx, lz, lr + 5.2, 10, 0.3)) { if (B.R() < 0.55) B.put('bench_park', x, z, Math.atan2(lx - x, lz - z) + Math.PI, { check: true }); else B.lamp('lightpost', x, z, 0) }
  for (let z = H - 4; z > H * 0.4; z -= 7) { B.lamp('lightpost', 2.2, z, 0); B.put('c:bin', -2, z - 2, 0) }
  B.put('stall_red', fx + 8, fz + 6, -0.6); B.put('stall_green', fx - 8, fz + 7, 0.6)
  flowerBed(B, fx, fz + 10, 7, 2.5); flowerBed(B, 6, H - 8, 4, 4)
  B.put('p:slide', H * 0.5, H * 0.45, 0.4); B.put('p:swing', H * 0.28, H * 0.55, 0); B.patch({ s: 'sand', x0: H * 0.18, z0: H * 0.35, x1: H * 0.66, z1: H * 0.7 })
  // Ограда живой изгородью, деревья группами, кусты.
  B.line('hedge_large', -H + 1, H - 1, H - 1, H - 1, { gaps: [[0.44, 0.56]] }); B.line('hedge_large', -H + 1, -H + 1, H - 1, -H + 1, { gaps: [[0.55, 0.62]] })
  B.line('hedge_large', -H + 1, -H + 1, -H + 1, H - 1); B.line('hedge_large', H - 1, -H + 1, H - 1, H - 1)
  B.scatter(TREES, Math.round(H * 0.9), [-H + 3, -H + 3, H - 3, H - 3], { pad: 2 })
  hideBushes(B, 12, [-H + 3, -H + 3, H - 3, H - 3])
  B.scatter(FLOWERS, 40, [-H + 2, -H + 2, H - 2, H - 2], { pad: 0 })
  B.rim(['c:house_a', 'c:house_e', 'c:house_h', 'tree_round', 'tree_oak'], 8, 1); B.rim(TREES, 5, 1)
  S.spawn = [0, H - 3, -Math.PI / 2]; S.exit = [fx + 2, -H + 3]; S.drop = [fx, fz + 4.5]; S.center = [fx - 8, fz]; S.far = [lx, lz - lr - 4]; S.quest = [fx - 5, fz + 6]
  S.routes.push(ring(lx, lz, lr + 3.4, 8), [[fx - 7, fz - 7], [fx + 7, fz - 7], [fx + 7, fz + 7], [fx - 7, fz + 7]])
  S.groups.push([fx + 3, fz + 9], [lx + lr + 4, lz + 5], [6, H * 0.5])
}

// ---------- кладбище ----------
function graveyard(B) {
  const { H, W } = B, S = W.spots
  W.base = 'grass'
  // Каменная стена кругом, железные ворота на юге.
  B.line('stone_wall', -H + 1, H - 1, H - 1, H - 1, { gaps: [[0.44, 0.56]] }); B.put('stone_column', -3.4, H - 1, 0); B.put('stone_column', 3.4, H - 1, 0)
  B.put('iron_gate', -2, H - 1.1, 0.5, { solid: false })
  B.line('stone_wall', -H + 1, -H + 1, H - 1, -H + 1); B.line('stone_wall', -H + 1, -H + 1, -H + 1, H - 1); B.line('stone_wall', H - 1, -H + 1, H - 1, H - 1)
  // Дорожки крестом.
  B.path('dirt', [[0, H], [0, -H + 8]], 3); B.path('dirt', [[-H + 3, 0], [H - 3, 0]], 2.6)
  // Склеп на севере, малые склепы.
  B.put('crypt', 0, -H + 6, 0); B.put('crypt_small', -H * 0.55, -H + 5, 0.15); B.put('crypt_small', H * 0.6, -H * 0.3, -Math.PI / 2)
  // Ряды могил по четвертям.
  const STONES = ['stone_bevel', 'stone_cross', 'stone_round', 'stone_wide', 'stone_deco', 'stone_roof', 'stone_broken', 'cross_wood', 'stone_round', 'stone_bevel']
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
      const x = sx * (4.5 + col * 2.9) + B.rand(-0.25, 0.25), z = sz * (4 + row * 4.2) + B.rand(-0.2, 0.2)
      if (!B.inside(x, z, 4) || B.R() < 0.14) continue
      if (!B.free(x, z - 0.4, 0.7, 0.4)) continue
      B.put(B.pick(STONES), x, z - 1, B.rand(-0.12, 0.12) + (B.R() < 0.08 ? 0.4 : 0), { s: B.rand(0.9, 1.15) })
      if (B.R() < 0.55) B.put('grave_mound', x, z + 0.3, 0, { solid: false })
      if (B.R() < 0.18) B.put(B.pick(['candles', 'pumpkin', 'urn']), x + 0.8, z - 0.6, B.rand(0, 6))
    }
  }
  // Свежие могилы у восточной дорожки: зона доставки (тела, гробы).
  const dx = H * 0.55, dz = H * 0.55
  B.patch({ s: 'dirt', x0: dx - 5, z0: dz - 3.5, x1: dx + 5, z1: dz + 3.5 }); B.reserve(dx - 5, dz - 3.5, dx + 5, dz + 3.5)
  for (let k = -1; k <= 1; k++) { B.put('grave_mound', dx + k * 2.8, dz - 2.6, 0, { solid: false }); B.put('cross_wood', dx + k * 2.8, dz - 3.7, 0) }
  B.put('shovel_dirt', dx + 4.6, dz + 2, 0.4); B.put('coffin', dx - 4.4, dz + 2.4, 0.2)
  W.patches.push({ s: 'pit', x: dx, z: dz + 0.6, r: 1.1 })
  // Деревья, мёртвые стволы, обелиски, фонари вдоль дорожки.
  B.scatter(['pine_dark', 'pine_crooked', 'trunk_dead', 'pine_dark'], Math.round(H * 0.45), [-H + 3, -H + 3, H - 3, H - 3], { pad: 1.5 })
  for (let z = H - 5; z > -H + 12; z -= 9) { B.lamp('lightpost', -2.3, z, 0); B.put(B.R() < 0.5 ? 'obelisk' : 'stone_big_cross', 2.6, z - 4, 0, { check: true }) }
  B.put('altar', 0, -H + 11, 0); B.put('fire_basket', -2.5, -H + 11, 0); B.put('fire_basket', 2.5, -H + 11, 0)
  B.put('bench_broken', -4, 1.8, 0); B.put('bench_park', 4.2, -1.8, Math.PI)
  // Пруд на западе (как парк с кладбищем).
  if (B.R() < 0.8) { const px = -H * 0.6, pz = H * 0.55; B.lake(px, pz, H * 0.16); for (const [x, z] of ring(px, pz, H * 0.16 + 0.3, 12)) if (B.R() < 0.5) B.put('reeds', x, z, 0, { solid: false }) }
  hideBushes(B, 7, [-H + 3, -H + 3, H - 3, H - 3])
  B.scatter(['rocks_grave', 'grass', 'grass', 'pumpkin'], 30, [-H + 2, -H + 2, H - 2, H - 2], { pad: 0.2 })
  B.rim(['pine_dark', 'pine_crooked', 'pine_tall', 'trunk_dead'], 4, 2)
  S.spawn = [0, H - 3, -Math.PI / 2]; S.exit = [0, H - 2.5]; S.drop = [dx, dz]; S.center = [0, 0]; S.far = [0, -H + 12]; S.quest = [-4, 3]
  S.routes.push([[-3, H - 6], [-3, -H + 12], [3, -H + 12], [3, H - 6]], [[-H + 4, -2], [H - 4, -2], [H - 4, 2], [-H + 4, 2]])
  S.enemies.push([0, -H + 13], [-H * 0.55, -H + 10], [H * 0.6, -H * 0.3 - 4], [-H * 0.3, -H * 0.4])
}

// ---------- деревня ----------
function village(B) {
  const { H, W } = B, S = W.spots
  W.base = 'grass'
  // Дорога с юга на север, ответвление на запад; площадь с колодцем.
  B.path('dirt', [[2, H], [1, 8], [-1, -6], [0, -H]], 4.2); B.path('dirt', [[0, 2], [-H, 4]], 3.4)
  B.patch({ s: 'dirt', x: 0, z: 2, r: 6.5 }); B.reserveDisc(0, 2, 6.5)
  B.put('p:well', 0, 2, 0)
  // Дома вдоль дороги с палисадниками.
  const HOUSES = ['cottage_a', 'cottage_c', 'cottage_e', 'cottage_g', 'cottage_k', 'cottage_o', 'cottage_r']
  const lots = [[-12, 16, Math.PI / 2], [-12, -12, Math.PI / 2], [14, 18, -Math.PI / 2], [14, -2, -Math.PI / 2], [14, -18, -Math.PI / 2], [-14, -24, Math.PI / 2], [-22, 14, 0], [-26, -8, Math.PI]]
  for (const [x, z, a] of lots) {
    if (!B.inside(x, z, 7)) continue
    const d = B.put(B.pick(HOUSES), x, z, a, { tint: B.pick(VILLAGE_WALLS), check: true, pad: 0.6 })
    if (!d) continue
    const f = B.foot(d.m, a), fx = Math.sign(-x) * (f[0] / 2 + 2.2), zz = Math.sign(-z) * (f[2] / 2 + 2.2)
    if (Math.abs(a) === Math.PI / 2) B.line('fence_wood', x + fx, z - f[2] / 2 - 1, x + fx, z + f[2] / 2 + 1, { gaps: [[0.4, 0.6]] })
    else B.line('fence_wood', x - f[0] / 2 - 1, z + zz, x + f[0] / 2 + 1, z + zz, { gaps: [[0.4, 0.6]] })
    B.put(B.pick(['planter_box', 'barrel', 'hay', 'c:bench']), x + fx * 0.6, z + B.rand(-2, 2), 0, { check: true })
  }
  // Поля на востоке: грядки, кукуруза, пшеница, тыквы; сено и телега.
  const fx0 = H * 0.55, fz0 = H * 0.2
  B.patch({ s: 'field', x0: fx0 - 8, z0: fz0 - 10, x1: fx0 + 8, z1: fz0 + 10 })
  for (let x = fx0 - 7; x < fx0 + 7.5; x += 2.2) for (let z = fz0 - 9; z < fz0 + 9.5; z += 1.9) B.put(x < fx0 - 2 ? 'corn' : x < fx0 + 3 ? 'wheat' : 'crop_pumpkin', x + B.rand(-0.2, 0.2), z, B.rand(-0.3, 0.3), { solid: x < fx0 - 2, check: true, pad: -0.1 })
  B.line('fence_wood', fx0 - 9, fz0 - 11, fx0 + 9, fz0 - 11); B.line('fence_wood', fx0 - 9, fz0 + 11, fx0 + 9, fz0 + 11, { gaps: [[0.3, 0.45]] })
  B.put('hay_bundle', fx0 - 10, fz0 + 13, 0.3); B.put('hay', fx0 - 12, fz0 + 13.5, 1.2); B.put('cart', 4.5, 6, 0.5)
  B.put('stall_red', -5, -3, 0.5); B.put('stall_green', 5, -2, -0.4)
  // Пруд, лес вокруг, ограда, цветы.
  B.lake(-H * 0.55, -H * 0.5, H * 0.17)
  B.line('fence_wood', -H + 1, H - 1, H - 1, H - 1, { gaps: [[0.46, 0.58]] }); B.line('fence_wood', -H + 1, -H + 1, H - 1, -H + 1, { gaps: [[0.47, 0.55]] })
  B.line('fence_wood', -H + 1, -H + 1, -H + 1, H - 1, { gaps: [[0.53, 0.6]] }); B.line('fence_wood', H - 1, -H + 1, H - 1, H - 1)
  B.scatter([...TREES, 'tree_fall'], Math.round(H * 0.5), [-H + 3, -H + 3, H - 3, H - 3], { pad: 2 })
  hideBushes(B, 9, [-H + 3, -H + 3, H - 3, H - 3])
  B.scatter(FLOWERS, 40, [-H + 2, -H + 2, H - 2, H - 2], { pad: 0 })
  for (const [x, z] of [[3.5, 10], [-3, -10], [4, -16], [-3.6, 18]]) B.lamp('lantern', x, z, 0)
  B.rim([...PINES, 'tree_oak', 'tree_round'], 4, 2)
  S.spawn = [2, H - 3, -Math.PI / 2]; S.exit = [0, -H + 2.5]; S.drop = [4.5, 8]; S.center = [0, 2]; S.far = [fx0, fz0 - 12]; S.quest = [-2.6, 4.4]
  S.routes.push([[3, H - 6], [2, 8], [-1, -6], [0, -H + 6]], [[-H + 6, 4], [-4, 3], [-4, -4], [-H + 8, -2]])
  S.groups.push([-4, 6], [8, -6], [-10, 3])
  S.enemies.push([-H * 0.55, -H * 0.5 - H * 0.2], [fx0, fz0 - 14], [-H + 6, H - 8])
}

// ---------- база или лагерь ----------
function camp(B) {
  const { H, W } = B, S = W.spots
  W.base = 'grass'
  B.patch({ s: 'dirt', x0: -H + 2, z0: -H + 2, x1: H - 2, z1: H - 2 })
  // Ограда из кольев, ворота на юге со шлагбаумом и будкой, вышки по углам.
  const E = H - 1
  B.line('fence_fort', -E, E, E, E, { gaps: [[0.45, 0.55]] }); B.line('fence_fort', -E, -E, E, -E); B.line('fence_fort', -E, -E, -E, E); B.line('fence_fort', E, -E, E, E)
  B.put('barrier', -2.6, E - 1.2, 0, { solid: false }); B.put('p:booth', 5, E - 2.4, 0)
  for (const [x, z] of [[-E + 3, -E + 3], [E - 3, -E + 3], [-E + 3, E - 3], [E - 3, E - 3]]) B.put('p:tower', x, z, 0)
  // Дорога асфальтом от ворот к ангарам и поперёк.
  B.path('asphalt', [[0, H], [0, -H + 16]], 5); B.path('asphalt', [[-H + 6, -4], [H - 6, -4]], 4)
  // Ангары на севере, контейнеры, водокачка, цистерна.
  B.put('hangar_a', -H * 0.45, -H + 9, 0, { tint: '#8a9078' }); B.put('hangar_h', H * 0.42, -H + 9, 0, { tint: '#7d8a70' })
  B.put('water_tower', H - 7, 8, 0); B.put('tank', H - 9, 18, Math.PI / 2)
  for (let k = 0; k < 3; k++) { B.put(k % 2 ? 'container_a' : 'container_b', -H + 7 + k * 3.2, 8, 0, { tint: B.pick(['#6a7a5a', '#8a4a3a', '#4a6a8a']) }) }
  B.put('container_a', -H + 8.6, 8, 0, { y: 2.54, tint: '#6a7a5a', solid: false })
  // Палатки рядами, костры, ящики и бочки кучками, машина.
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) B.put(j ? 'tent_canvas' : 'tent', -H + 8 + i * 5, 17 + j * 5.5, Math.PI, { check: true })
  B.put('fire_pit', -H + 13, 26, 0); B.put('fire_pit', 8, 14, 0)
  for (const [x, z] of [[8, -12], [-9, 2], [12, 4], [-4, -14], [16, -14]]) {
    for (let k = 0; k < 5; k++) B.put(B.pick(['crate', 'crate', 'crate_large', 'barrel', 'barrel']), x + B.rand(-1.6, 1.6), z + B.rand(-1.6, 1.6), B.rand(-0.4, 0.4), { check: true, pad: 0.05 })
    W.spots.hides.push({ x, z, r: 2.2 })
  }
  B.put('truck_army', 5.5, 2, Math.PI * 0.1); B.put('workbench', -6, -9, 0); B.put('shelter', 12, -6, 0); B.put('scaffold', -H * 0.45 + 9, -H + 15, 0)
  B.put('p:flag', -3.5, -9, 0); B.put('signpost', 3.6, E - 4, 0)
  for (const [x, z] of [[-3.4, 14], [3.4, 4], [-3.4, -8], [10, -2]]) B.lamp('c:lamp', x, z, 0)
  B.scatter(['barrier', 'pallet', 'barrel'], 8, [-H + 4, -H + 4, H - 4, H - 4])
  // За оградой лес.
  B.scatter([...PINES, 'rock_large'], 6, [-H + 4, -H + 4, H - 4, H - 4], { pad: 3 })
  B.rim([...PINES, 'tree_round', 'rock_tall'], 4, 2)
  S.spawn = [0, H - 3, -Math.PI / 2]; S.exit = [0, H - 2.5]; S.drop = [5.5, 6]; S.center = [0, -4]; S.far = [-H * 0.45, -H + 15]; S.quest = [-3, H - 7]
  S.routes.push([[-E + 4, E - 6], [-E + 4, -E + 4], [E - 4, -E + 4], [E - 4, E - 6]], [[-H * 0.45 - 6, -H + 15], [H * 0.42, -H + 15], [H * 0.42, -1], [-H * 0.45 - 6, -1]], [[-7, 10], [7, 10], [7, 22], [-7, 22]])
  S.groups.push([-H + 13, 24], [8, 12], [-8, -2])
  S.enemies.push([-H * 0.45, -H + 15], [H * 0.42, -H + 15], [10, 0], [-10, 12])
}

// ---------- лес ----------
function forest(B) {
  const { H, W } = B, S = W.spots
  W.base = 'grass'
  // Тропа петляет с юга на север; поляна с палаткой и костром; ручей-озеро с мостом.
  const trail = [[0, H], [6, H * 0.5], [-4, H * 0.1], [5, -H * 0.3], [-2, -H + 2]]
  B.path('dirt', trail, 2.6)
  const cx = -H * 0.42, cz = H * 0.05
  B.patch({ s: 'dirt', x: cx, z: cz, r: 6 }); B.reserveDisc(cx, cz, 6.5)
  B.put('tent_hike', cx - 2.5, cz - 2.5, 0.4); B.put('campfire', cx + 1, cz + 0.5, 0); B.put('log', cx + 1.2, cz + 3, 0.1); B.put('log_stack', cx - 3.6, cz + 2.4, 1.2)
  B.path('dirt', [[cx + 5, cz], [-4, H * 0.1]], 2)
  B.lake(H * 0.5, -H * 0.15, H * 0.2)
  // Руины на севере: обломки стены, обелиск (что найти).
  const rx = -H * 0.35, rz = -H * 0.6
  B.patch({ s: 'path', x: rx, z: rz, r: 4.5 })
  for (const [x, z, a] of [[rx - 3, rz - 2, 0], [rx + 3, rz - 2.4, 0.3], [rx - 3.4, rz + 2, Math.PI / 2]]) B.put('stone_wall', x, z, a)
  B.put('obelisk', rx, rz, 0); B.put('stone_broken', rx + 2, rz + 2, 0.6)
  // Густой лес: ели и лиственные, камни, брёвна, пни, грибы.
  B.scatter([...PINES, ...PINES, 'tree_round', 'tree_oak', 'pine_small', 'tree_fall'], Math.round(H * 2.1), [-H + 2, -H + 2, H - 2, H - 2], { pad: 1.2, s: [0.85, 1.25] })
  B.scatter(['rock_large', 'rock_tall', 'rock_small', 'log', 'stump', 'stump'], Math.round(H * 0.5), [-H + 3, -H + 3, H - 3, H - 3], { pad: 0.6 })
  hideBushes(B, 14, [-H + 3, -H + 3, H - 3, H - 3])
  B.scatter(['mushroom', 'flower_red', 'flower_yellow', 'grass', 'grass', 'grass'], 70, [-H + 2, -H + 2, H - 2, H - 2], { pad: 0 })
  // Край — стена деревьев.
  for (let t = -H + 1; t < H; t += 2.2) for (const [x, z] of [[t, -H + 0.8], [t, H - 0.8], [-H + 0.8, t], [H - 0.8, t]]) if (Math.abs(x) > 2.5 || z < 0) B.put(B.pick(PINES), x, z, B.rand(0, 6), { s: B.rand(0.9, 1.3), check: true, pad: -0.2 })
  B.rim(PINES, 3, 3, { ringStep: 3.5 })
  S.spawn = [0, H - 3, -Math.PI / 2]; S.exit = [-2, -H + 3]; S.drop = [cx, cz + 3]; S.center = [cx + 6, cz]; S.far = [rx, rz + 4]; S.quest = [cx + 2.5, cz - 1]
  S.routes.push(trail.map(([x, z]) => [x, Math.max(-H + 4, Math.min(H - 5, z))]), ring(cx, cz, 9, 6))
  S.groups.push([cx, cz + 1])
  S.enemies.push([rx, rz + 6], [H * 0.3, -H * 0.5], [-H * 0.6, -H * 0.2], [H * 0.2, H * 0.4])
}

// ---------- улица ----------
function street(B) {
  const { H, W } = B, S = W.spots
  W.base = 'grass'
  // Дорога с запада на восток, тротуары; дома рядами с севера и юга.
  B.patch({ s: 'asphalt', x0: -H, z0: -4, x1: H, z1: 4 }); B.reserve(-H, -4, H, 4)
  B.patch({ s: 'path', x0: -H, z0: -8, x1: H, z1: -4 }); B.patch({ s: 'path', x0: -H, z0: 4, x1: H, z1: 8 }); B.reserve(-H, -8, H, 8)
  W.patches.push({ s: 'roadlines', x0: -H, z0: -4, x1: H, z1: 4 })
  const HS = ['c:house_a', 'c:house_b', 'c:house_c', 'c:house_d', 'c:house_h', 'c:house_e', 'c:house_i']
  const WALLS = ['#c98f6a', '#e2d3b8', '#a85a44', '#d9c7a3', '#9fb0bf', '#e8e0d0', '#b99a7a']
  for (const side of [-1, 1]) {
    let x = -H + 2
    while (x < H - 4) {
      const m = B.pick(HS), w = B.SIZE[m][0], d = B.SIZE[m][2]
      if (x + w > H - 1) break
      if (side > 0 && Math.abs(x + w / 2 - H * 0.35) < 9) { x += 18; continue }
      B.put(m, x + w / 2, side * (8.6 + d / 2), side > 0 ? Math.PI : 0, { tint: B.pick(WALLS) })
      x += w + B.rand(0.3, 2.2)
    }
  }
  // Сквер у южного ряда: фонтан, лавки, деревья.
  const qx = H * 0.35, qz = 15
  B.patch({ s: 'plaza', x0: qx - 8, z0: 8, x1: qx + 8, z1: H - 1 }); B.reserve(qx - 3, 8, qx + 3, H - 1)
  B.put('fountain', qx, qz + 3, 0); for (const sx of [-1, 1]) { B.put('c:bench', qx + sx * 5.5, qz + 3, sx * Math.PI / 2); B.put('c:tree', qx + sx * 6, qz + 8, 0) }
  // Машины у тротуаров, фонари, урны, ларьки, зонты.
  const CARS = ['c:sedan', 'c:hatchback', 'c:suv', 'c:van', 'c:taxi']
  for (let x = -H + 5; x < H - 5; x += B.rand(7, 12)) { const sd = B.R() < 0.5 ? -1 : 1; B.put(B.pick(CARS), x, sd * 2.6, sd > 0 ? Math.PI / 2 : -Math.PI / 2, { tint: B.pick(['#c8352a', '#e8e4da', '#2f5fb0', '#2b2f38', '#9aa2b0', '#3a8a55']) }) }
  for (let x = -H + 4; x < H - 2; x += 9) { B.lamp('c:lamp', x, -4.6, Math.PI / 2); B.lamp('c:lamp', x + 4.5, 4.6, -Math.PI / 2) }
  for (let x = -H + 7; x < H - 2; x += 11) { B.put('c:bin', x, -5, 0, { check: true }); B.put('c:tree', x + 3, 6.6, 0, { check: true }) }
  B.put('c:stall_fruit', -8, -6.4, 0); B.put('c:parasol', -10.5, -6.3, 0, { solid: false }); B.put('c:stall_flowers', 12, 6.4, Math.PI)
  for (const x of [-H + 1.5, H - 1.5]) { B.put('c:barrier', x, -2, 0); B.put('c:barrier', x, 2, 0); B.put('c:cone', x - Math.sign(x), 0, 0) }
  B.scatter(['c:planter', 'c:bench', 'bush'], 6, [-H + 3, -7.6, H - 3, 7.6], { pad: 0.3 })
  // Дворы за домами: второй ряд домов у края, проезд, деревья, парковка, детская площадка, лавки.
  for (const side of [-1, 1]) {
    let x = -H + 2
    while (x < H - 4) {
      const m = B.pick(HS), w = B.SIZE[m][0], d = B.SIZE[m][2]
      if (x + w > H - 1) break
      B.put(m, x + w / 2, side * (H - 1.5 - d / 2), side > 0 ? 0 : Math.PI, { tint: B.pick(WALLS), check: true })
      x += w + B.rand(1, 3)
    }
    const zc = side * (H * 0.5 + 6.5)
    B.patch({ s: 'asphalt', x0: -H + 2, z0: zc - 2.2, x1: H - 2, z1: zc + 2.2 })
    for (let x2 = -H + 6; x2 < H - 6; x2 += B.rand(6, 11)) B.put(B.pick(CARS), x2, zc + side * 1.2, Math.PI / 2, { tint: B.pick(['#c8352a', '#e8e4da', '#2f5fb0', '#2b2f38', '#9aa2b0']), check: true })
  }
  const py = -(H * 0.5 + 1), px = -H * 0.35
  B.patch({ s: 'sand', x0: px - 6, z0: py - 3, x1: px + 6, z1: py + 3 }); B.put('p:slide', px - 3, py, 0.3); B.put('p:swing', px + 3, py, 0)
  for (const sx of [-1, 1]) B.put('c:bench', px + sx * 7.5, py, sx * Math.PI / 2)
  B.scatter(TREES, 16, [-H + 3, -H + 3, H - 3, H - 3], { pad: 1.2, avoid: (x, z) => Math.abs(z) < 9 })
  B.scatter(['c:bench', 'c:bin', 'bush', 'flower_red', 'flower_yellow', 'grass', 'grass'], 30, [-H + 3, -H + 3, H - 3, H - 3], { pad: 0.3, avoid: (x, z) => Math.abs(z) < 9 })
  for (let x = -H + 8; x < H - 4; x += 14) { B.lamp('c:lamp', x, H * 0.5 + 4, 0); B.lamp('c:lamp', x + 7, -(H * 0.5 + 4), Math.PI) }
  hideBushes(B, 6, [-H + 3, 9, H - 3, H - 3])
  B.rim(['c:house_a', 'c:house_e', 'c:house_k', 'c:house_i', 'c:house_h'], 9, 1)
  S.spawn = [-H + 5, 6, 0]; S.exit = [H - 4, -6]; S.drop = [qx, qz]; S.center = [0, 0]; S.far = [H - 8, 6]; S.quest = [qx - 4, qz - 2]
  S.routes.push([[-H + 6, -6], [H - 6, -6]], [[H - 6, 6], [-H + 6, 6]], [[qx - 6, 10], [qx + 6, 10], [qx + 6, qz + 6], [qx - 6, qz + 6]])
  S.groups.push([qx, 10], [-12, -6], [8, 6])
}
