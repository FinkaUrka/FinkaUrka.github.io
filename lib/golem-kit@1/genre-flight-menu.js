/*
 * genre-flight-menu.js: поля mainMenu движка полётов для golem-title.js. Если тема даёт crafts (до 4 машин), меню
 * становится ангаром: карусель машин с полосами (прочность, скорость, ракеты), модель на круге из кузницы
 * (F.plane цветом своей стороны), кнопка «В бой». Без crafts: обычное меню с облётом сцены игры.
 *
 *   mainMenu: G.title.of(theme.menu, flightMenu(G, L, T, (craft, i) => ...))   // выбор ложится перед стартом
 *   данные ангара (машины, полосы, выбор): genre-flight-lobby.js
 */
import * as THREE from 'three'
import { forge } from './look3d-forge.js'
import { flightLobby } from './genre-flight-lobby.js'

export { flightLobby }

export function flightMenu(G, L, T, onPick) {
  const title = G && G.title
  if (!title) return {}
  if (!Array.isArray(T.crafts) || T.crafts.length < 2 || typeof title.hangar !== 'function') return { scene: title.orbit(L) }
  const menu = flightLobby(T, typeof title.word === 'function' ? title.word : null, onPick)
  let F = null
  menu.preview = (item) => {
    if (!F) F = forge(L)
    const c = T.crafts[Number(item.id.slice(1))] || T.craft
    const m = F.plane({ kind: c.kind, seed: c.seed, camo: c.camo, color: c.color, accent: c.accent || T.teams.us.color, style: T.style })
    // Ангар рассчитан на танк: очень большой самолёт уменьшаем по самой длинной стороне до 12 м.
    const box = new THREE.Box3().setFromObject(m.root), sz = box.getSize(new THREE.Vector3())
    const big = Math.max(sz.x, sz.y, sz.z)
    if (big > 12) m.root.scale.multiplyScalar(12 / big)
    m.root.rotation.y = Math.PI * 0.8
    return m.root
  }
  menu.scene = title.hangar(L, {})
  return menu
}
