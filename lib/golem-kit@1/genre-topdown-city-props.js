/*
 * genre-topdown-city-props.js: мелочи улицы города с камерой из-за спины (city.eye) без three и DOM — где стоят и
 * чем мешают. Дима 28.11.2026: скамейки, пальмы, фонари и прочее — препятствия «да».
 *
 *   const list = streetProps(c, R, { tree })   // [{ kind, x, z, ry, solid: [[x, z, r], ...] }]
 *   propCovers(list)                          // круги для LAY.covers (prop: вид): о них упираются герой, враги,
 *                                             // прохожие и машины (удар как о стену), их обходят сетка и бот
 *
 * У бордюра (0,5 м от края тротуара) по каждой стороне квартала через 4,4 м: дерево или пальма, скамейка с урной,
 * фонарь, гидрант; у стен домов вазоны; в сквере лотки, зонтики кафе и скамейки; на парковке баки и конусы по углам.
 * Тропа прохожих посередине тротуара (WALK / 2 от края) остаётся свободной: круги мелочей до неё не достают; у
 * входов мест и ворот гаража мелочей нет. Углы кварталов свободны (поворот машин и переход прохожих).
 */
// Размеры плана (genre-topdown-city-plan.js: ROAD, WALK, BX, BZ): своей копией, без кольца импорта с планом.
const ROAD = 7, WALK = 2.5, BX = 18, BZ = 14

// Радиус твёрдого круга мелочи (м); у длинных (скамейка, вазон) два круга вдоль стороны.
export const PROP_R = { palm: 0.3, tree: 0.35, lamp: 0.18, bench: 0.38, bin: 0.28, hydrant: 0.22, planter: 0.36, stall: 0.7, parasol: 0.5, dumpster: 0.75, cone: 0.25, pot: 0.32 }
const CURB = 0.5

export function streetProps(c, R, o = {}) {
  const out = [], tree = o.tree === 'palm' ? 'palm' : 'tree'
  const door = (x, z, pad) => c.places.some((p) => Math.abs(p.door[0] - x) < (p.kind === 'garage' ? 3.4 : 2.4) + pad && Math.abs(p.door[1] - z) < 3.5)
  // Мелочь вдоль стороны (ux, uz): круги на оси стороны со сдвигом along.
  const put = (kind, x, z, ry, ux = 1, uz = 0, along = []) => {
    const r = PROP_R[kind]
    out.push({ kind, x, z, ry, solid: (along.length ? along : [0]).map((a) => [x + ux * a, z + uz * a, r]) })
  }
  for (const b of c.blocks) {
    const ex = BX / 2 + WALK - CURB, ez = BZ / 2 + WALK - CURB, park = b.kind === 'parking'
    // Стороны: середина, направление вдоль, длина, поворот лицом к дороге.
    const sides = [[b.x, b.z + ez, 1, 0, BX + 2 * WALK, 0], [b.x, b.z - ez, 1, 0, BX + 2 * WALK, Math.PI], [b.x + ex, b.z, 0, 1, BZ + 2 * WALK, Math.PI / 2], [b.x - ex, b.z, 0, 1, BZ + 2 * WALK, -Math.PI / 2]]
    for (const [sx, sz, ux, uz, len, face] of sides) {
      const n = Math.floor((len - 6) / 4.4)
      for (let i = 0; i <= n; i++) {
        const t = -((len - 6) / 2) + i * 4.4, x = sx + ux * t, z = sz + uz * t
        if (door(x, z, 0)) continue
        const slot = (i + b.id) % 4, roll = R()
        if (park && slot !== 0) continue
        if (slot === 0) put(tree, x, z, R() * 6.28)
        else if (slot === 2) put('lamp', x, z, face)
        else if (slot === 1 && roll < 0.6) {
          put('bench', x, z, face, ux, uz, [-0.45, 0.45])
          if (R() < 0.6 && !door(x + ux * 1.3, z + uz * 1.3, 0)) put('bin', x + ux * 1.3, z + uz * 1.3, 0)
        } else if (slot === 3 && roll < 0.35) put('hydrant', x, z, R() * 6.28)
      }
    }
    if (b.kind === 'houses') {
      // У стен: вазоны (низкие, тропу не задевают).
      const wz = BZ / 2 + 0.45, wx = BX / 2 + 0.45
      for (let k = 0; k < 2; k++) { const x = b.x + (R() - 0.5) * (BX - 4), z = b.z + wz; if (!door(x, z, 0.6)) put('planter', x, z, 0, 1, 0, [-0.35, 0.35]) }
      for (const s of [-1, 1]) if (R() < 0.5) put('pot', b.x + s * wx, b.z + (R() - 0.5) * (BZ - 5), 0)
    } else if (b.kind === 'park') {
      // Сквер: лотки и зонтики кафе по краю газона, скамейки вдоль дорожек.
      const hx = BX / 2 - 1.4, hz = BZ / 2 - 1.3
      put('stall', b.x - hx + 1, b.z + hz, 0)
      put('stall', b.x + hx - 1, b.z - hz, Math.PI)
      put('parasol', b.x + 1.8, b.z + hz - 0.2, 0)
      put('bench', b.x - 2.6, b.z - hz + 0.2, Math.PI, 1, 0, [-0.45, 0.45])
    } else if (park) {
      // Парковка: бак и конусы в углах (места машин посередине свободны).
      const hx = BX / 2 - 0.9, hz = BZ / 2 - 0.9
      put('dumpster', b.x - hx, b.z - hz, Math.PI / 2)
      put('cone', b.x + hx, b.z + hz, 0); put('cone', b.x + hx - 0.8, b.z + hz, 0)
    }
  }
  // Фонари перекрёстков на углах тротуара (как у вида сверху): тоже твёрдые.
  for (const n of c.nodes) for (const [sx, sz] of [[1, -1], [-1, 1]]) {
    const x = n.x + sx * (ROAD / 2 + 0.6), z = n.z + sz * (ROAD / 2 + 0.6)
    if (Math.abs(x) < c.W - 0.3 && Math.abs(z) < c.D - 0.3) put('lamp', x, z, Math.atan2(-sx, -sz))
  }
  return out
}

/** Круги мелочей для LAY.covers: { x, z, r, prop }. */
export function propCovers(list) {
  const out = []
  for (const p of list) for (const [x, z, r] of p.solid) out.push({ x, z, r, prop: p.kind })
  return out
}
