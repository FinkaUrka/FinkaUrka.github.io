/*
 * genre-fps-real.js: сцена шутера genre-fps.js в стиле «реализм» (style: 'real', look3d-real.js).
 * По мотивам Lumina Zombies (luminabench.com), с разрешения автора: у каждой поверхности уровня свой материал (бетон, кирпич, металл с
 * панелями, профнастил, доски, камень, плитка, палуба, мокрый асфальт, земля), лампы на стенах и под потолком светят
 * по-настоящему (пул ламп), пол из одной плиты с проекцией по миру.
 *
 *   const RK = realKit(T, roof)                 // номера поверхностей по эпохе: wall house trim ceil wood metal door floor
 *   realLamps(L, lv, Wd, box, K, rnd)           // лампы на стенах уровня без крыши (кронштейн, плафон, свет)
 *   realFloor(L, T, lv, K, roof, streets)       // пол уровня; снаружи земля сеттинга тоже получает поверхность
 *   realTag(parts, surf)                        // детали L.model с поверхностью (двери, бочки)
 */
import { P } from './look3d-base.js'
import { CS, WALL, FLOOR } from './genre-fps-level.js'

const S = { paint: 0, concrete: 1, wood: 2, roof: 3, metal: 4, brick: 5, asphalt: 6, tile: 7, deck: 8, rib: 9, stone: 10, dirt: 11 }
// Поверхности по эпохе темы (genre-fps-theme.js: ERA).
const KITS = {
  future: { wall: S.metal, house: S.rib, trim: S.metal, ceil: S.metal, wood: S.wood, metal: S.rib, door: S.metal, floor: S.deck, out: S.deck },
  old: { wall: S.stone, house: S.brick, trim: S.wood, ceil: S.wood, wood: S.wood, metal: S.metal, door: S.wood, floor: S.stone, out: S.dirt },
  deep: { wall: S.concrete, house: S.concrete, trim: S.metal, ceil: S.concrete, wood: S.wood, metal: S.metal, door: S.metal, floor: S.deck, out: S.deck },
  now: { wall: S.concrete, house: S.brick, trim: S.metal, ceil: S.concrete, wood: S.wood, metal: S.rib, door: S.metal, floor: S.tile, out: S.asphalt },
}
const SOFT = { nature: 1, medieval: 1, fantasy: 1, desert: 1 }

export function realKit(T, roof) {
  const k = { ...(KITS[T.era] || KITS.now) }
  if (!roof) k.floor = SOFT[T.setting] && T.era !== 'future' ? S.dirt : k.out
  return k
}

// Детали [форма, цвет, размер, место, поворот, свечение] -> детали с поверхностью (светящиеся без неё).
export function realTag(parts, surf) {
  return parts.map((a) => { const p = Array.isArray(a) ? P(...a) : { ...a }; if (!p.glow && p.surf === undefined) p.surf = surf; return p })
}

// Лампы на стенах: клетки пола у стены, не ближе 7 м друг к другу, не больше 28. Плафон светится (свечение и
// ореол постобработки), свет — лампа пула look3d-real.js в полуметре от стены.
export function realLamps(L, lv, Wd, box, K, rnd) {
  const RL = L.real, { W, H, g } = lv, out = [], half = CS / 2
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const color = L.real.time === 'day' ? '#fff4d6' : '#ffc27a'
  for (let z = 1; z < H - 1 && out.length < 28; z++) for (let x = 1; x < W - 1 && out.length < 28; x++) {
    if (g[z * W + x] !== FLOOR || rnd() > 0.5) continue
    const d = dirs.find(([dx, dz]) => g[(z + dz) * W + x + dx] === WALL)
    if (!d) continue
    const px = Wd.wx(x) + d[0] * half, pz = Wd.wz(z) + d[1] * half
    if (out.some(([ox, oz]) => Math.hypot(ox - px, oz - pz) < 7)) continue
    out.push([px, pz])
    const y = 3.1, ax = d[0] !== 0
    // Кронштейн от стены и плафон под козырьком.
    box('#2e3236', ax ? 0.22 : 0.05, 0.05, ax ? 0.05 : 0.22, px - d[0] * 0.22, y + 0.12, pz - d[1] * 0.22, 0, S.metal)
    box('#3a3e42', ax ? 0.08 : 0.2, 0.04, ax ? 0.2 : 0.08, px - d[0] * 0.42, y + 0.1, pz - d[1] * 0.42, 0, S.metal)
    box(color, ax ? 0.06 : 0.14, 0.05, ax ? 0.14 : 0.06, px - d[0] * 0.42, y + 0.04, pz - d[1] * 0.42, 1)
    RL.lamp([px - d[0] * 0.6, y - 0.15, pz - d[1] * 0.6], { color, intensity: 11, distance: 12, flicker: rnd() < 0.25 ? 0.7 : 0 })
  }
  return out
}

export function realFloor(L, T, lv, K, roof, streets) {
  const RL = L.real, THREE = L.THREE, Pl = L.palette, RK = realKit(T, roof)
  const mix = globalThis.Golem && globalThis.Golem.looks && globalThis.Golem.looks.mix ? globalThis.Golem.looks.mix : (a) => a
  const col = roof ? K.floor : RK.floor === S.dirt ? mix(Pl.ground, '#8a7a66', 0.6) : mix(Pl.path || '#55585e', '#c8cacc', 0.8)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(lv.W * CS, lv.H * CS), RL.surface(streets ? S.asphalt : RK.floor, col))
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; floor.receiveShadow = true
  L.scene.add(floor)
  // Земля за стенами: та же поверхность, темнее (её почти не видно сквозь туман).
  if (!roof && L.ground) L.ground.material = RL.surface(RK.floor === S.dirt ? S.dirt : S.asphalt, mix(col, '#000000', 0.25))
  return floor
}
