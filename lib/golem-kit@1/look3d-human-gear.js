/*
 * look3d-human-gear.js: предметы в руке людей кодом (look3d-human.js): пистолет, винтовка, дубинка из деталей набора.
 * Держатся за кисть правой руки (кость handR): хват у основания пальцев, ствол вдоль пальцев (при прицеле — к цели),
 * рукоять вниз. Все предметы одного вида у всей толпы — один вызов отрисовки (экземпляры), цвета стиля набора.
 *
 *   gripMatrix(F, 'rifle', handWorld, out)   // мировая матрица предмета по матрице кисти (масштаб роста в ней уже есть)
 *   muzzleOf('pistol')                       // дуло в осях предмета (м), null у дубинки
 *   const G = makeGear(look, cap)            // G.group в сцену; каждый кадр: G.begin(); G.put(kind, handWorld, F); G.end()
 * Винтовку и пистолет в прицеле держат две руки: тогда матрицу ствола считает look3d-human.js (оси груди, M.gunL).
 * Оси предмета: ствол +Z, верх +Y, начало — точка хвата. Без DOM (кроме makeGear с материалом): тесты гоняют под node.
 */
import * as THREE from 'three'
import { P, shade } from './look3d-base.js'
import { merge } from './look3d-parts-geo.js'
import { styleMaterial } from './look3d-parts.js'
import { HOLDS, gearScale } from './look3d-human-arms.js'

const X = Math.PI / 2
// Детали предметов (P: форма, цвет, полуразмеры, место, поворот, свечение). c — цвета стиля.
export const GEAR_PARTS = {
  pistol: (c) => [
    P('box', c.metal, [0.016, 0.021, 0.094], [0, 0.048, 0.046]),
    P('box', c.grip, [0.014, 0.048, 0.021], [0, 0.004, -0.004], [0.22, 0, 0]),
    P('box', c.dark, [0.004, 0.016, 0.02], [0, 0.012, 0.034]),
    P('cyl', c.dark, [0.007, 0.012, 0.007], [0, 0.05, 0.145], [X, 0, 0]),
  ],
  rifle: (c) => [
    P('box', c.metal, [0.022, 0.036, 0.17], [0, 0.05, 0.1]),
    P('box', c.grip, [0.024, 0.03, 0.12], [0, 0.044, 0.34]),
    P('cyl', c.dark, [0.011, 0.14, 0.011], [0, 0.058, 0.58], [X, 0, 0]),
    P('box', c.grip, [0.02, 0.042, 0.12], [0, 0.03, -0.18], [-0.08, 0, 0]),
    P('box', c.dark, [0.016, 0.055, 0.026], [0, -0.03, 0.17], [0.2, 0, 0]),
    P('box', c.grip, [0.014, 0.04, 0.02], [0, 0.0, 0.0], [0.25, 0, 0]),
    P('box', c.dark, [0.01, 0.018, 0.05], [0, 0.098, 0.12]),
  ],
  club: (c) => [
    P('cyl', c.club, [0.02, 0.27, 0.02], [0, 0.2, 0]),
    P('cyl', shade(c.club, -0.25), [0.024, 0.05, 0.024], [0, -0.03, 0]),
    P('ball', c.club, [0.028, 0.028, 0.028], [0, 0.47, 0]),
  ],
}
const MUZZLE = { pistol: [0, 0.05, 0.158], rifle: [0, 0.058, 0.73] }
export const muzzleOf = (kind) => MUZZLE[kind] || null

// Цвета предметов по стилю набора: сталь и пластик, у неона светящаяся полоса, у мульта ярче.
export function gearColors(look = {}) {
  const neon = look.mat === 'neon', toon = look.mat === 'toon'
  return {
    metal: neon ? '#1b1d28' : toon ? '#3b4252' : '#2c2e33',
    dark: neon ? '#22e8ff' : '#18191d',
    grip: neon ? '#2a2236' : toon ? '#7a5232' : '#3a3430',
    club: neon ? '#ff2e93' : toon ? '#8a5a34' : '#26272c',
  }
}

// Точка хвата от кисти: вдоль пальцев (−Y кисти) на долю длины кисти; ствол вдоль пальцев, верх — к большому пальцу (+Z).
const _t = new THREE.Matrix4(), _r = new THREE.Matrix4().makeRotationX(X), _s = new THREE.Matrix4()
export function gripMatrix(F, kind, hand, out = new THREE.Matrix4()) {
  const k = gearScale(F)
  const g = (F ? F.hand : 0.18) * 0.42
  _t.makeTranslation(0, -g, 0.006)
  _s.makeScale(k, k, k)
  return out.copy(hand).multiply(_t).multiply(_r).multiply(_s)
}
// Дуло в мире (для вспышки и трассера движка).
const _m = new THREE.Matrix4()
export function muzzleWorld(F, kind, hand, out = new THREE.Vector3()) {
  const m = MUZZLE[kind]
  if (!m) return out.setFromMatrixPosition(hand)
  return out.set(m[0], m[1], m[2]).applyMatrix4(gripMatrix(F, kind, hand, _m))
}

// Экземпляры предметов на всю толпу: по сетке на вид, лениво (вид появится — тогда и склеится).
export function makeGear(look, cap) {
  const group = new THREE.Group()
  group.name = 'golem-humans-gear'
  const c = gearColors(look), mat = styleMaterial(look), kinds = {}
  const of = (kind) => {
    if (kinds[kind]) return kinds[kind]
    const g = merge(GEAR_PARTS[kind](c), { geo: look.geo || 'smooth', ao: 0.12 })
    const im = new THREE.InstancedMesh(g, mat, cap)
    im.count = 0
    im.frustumCulled = false
    im.castShadow = true
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(im)
    return (kinds[kind] = { im, n: 0 })
  }
  const tmp = new THREE.Matrix4()
  return {
    group,
    begin() { for (const k of Object.keys(kinds)) kinds[k].n = 0 },
    // m: матрица кисти (ready — уже матрица предмета, её ставит look3d-human.js: ствол в двух руках)
    put(kind, m, F, ready) {
      if (!HOLDS.includes(kind)) return
      const s = of(kind)
      if (s.n >= cap) return
      s.im.setMatrixAt(s.n++, ready ? m : gripMatrix(F, kind, m, tmp))
    },
    end() { for (const k of Object.keys(kinds)) { const s = kinds[k]; s.im.count = s.n; s.im.visible = s.n > 0; if (s.n) s.im.instanceMatrix.needsUpdate = true } },
    count: (kind) => (kinds[kind] ? kinds[kind].n : 0),
    dispose() { group.removeFromParent(); for (const k of Object.keys(kinds)) kinds[k].im.geometry.dispose(); mat.dispose() },
  }
}
