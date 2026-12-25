/*
 * genre-world-solid.js: герой «3D-мира» (genre-world.js) на настоящей геометрии (look3d-collide.js, Octree + Capsule).
 *
 *   worldSolid(L, W, sim)   // -> Promise<solid | null>: твёрдые предметы мира коробками и столбами своей высоты
 *
 * Твёрдое мира (W.solids genre-world-gen.js) становится телами своей высоты: герой запрыгивает на ящик, сено, пень,
 * телегу, край фонтана и стоит на них, с низкого бортика (до 0,3 м) шагает сам, со всего высокого — упор, как раньше.
 * Жители ходят по-прежнему (сетка обхода). Выключатель: ?gsolid=0. Без аддона Octree на сервере — прежняя ходьба.
 */
import { loadCollide, makeSolid } from './look3d-collide.js'

export const solidOn = () => !(typeof location !== 'undefined' && /[?&]gsolid=0\b/.test(location.search || ''))

export function worldSolid(L, W, sim) {
  if (!solidOn() || !L || !L.THREE) return Promise.resolve(null)
  const G = globalThis.Golem
  const p = loadCollide().then((mods) => {
    if (!mods) return null
    const S = buildWorldSolid(L.THREE, mods, W)
    sim.setSolid(S)
    L.solid = S
    return S
  }).catch((e) => { console.warn('[world] solid:', e && e.message); return null })
  return G && typeof G.loading === 'function' ? G.loading(p) : p
}

export function buildWorldSolid(THREE, mods, W) {
  const S = makeSolid(THREE, mods)
  S.flat(0)
  for (const s of W.solids) {
    const h = Math.max(0.2, s.h || 1)
    if (s.r != null) S.cyl(s.x, 0, s.z, s.r, h)
    else S.box(s.x, 0, s.z, s.hw, h, s.hd)
  }
  return S.build()
}
