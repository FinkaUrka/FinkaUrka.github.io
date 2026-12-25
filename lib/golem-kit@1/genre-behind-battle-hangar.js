/*
 * genre-behind-battle-hangar.js: поля mainMenu боя на технике для golem-title.js. Танк (класс на выбор): лобби с
 * ангаром, модель на круге из кузницы (F.tank цветом стороны), ящики и бочки ангара из моделей набора (пак camp).
 * Машины без классов: лобби без круга (стороны и сезон), фон игры облётом. Что и как выбирается: battleLobby.
 *
 *   mainMenu: G.title.of(theme.menu, battleMenu(G, L, T))
 */
import { forge } from './look3d-forge.js'
import { mix } from './look3d-base.js'
import { loadWorldLib } from './look3d-world-lib.js'
import { battleLobby } from './genre-behind-battle-lobby.js'
import { makeProgress } from './genre-behind-battle-progress.js'

const camoOf = (c) => [c, mix(c, '#000000', 0.28), mix(c, '#000000', 0.5), mix(c, '#ffffff', 0.18)]

export function battleMenu(G, L, T) {
  const title = G && G.title
  if (!title || typeof title.word !== 'function') return { scene: title ? title.orbit(L) : undefined }
  const menu = battleLobby(T, title.word)
  // Уровень игрока плиткой ангара (тема progress): надпись заново при каждом показе меню.
  if (T.progress !== false && G.store) {
    const P = makeProgress(G.store), X = T.texts || {}
    menu.options.push({ key: 'rank', label: X.level || 'Level', values: [{ id: 'lv', label: P.line(X, true) }], value: 'lv', read: () => P.line(X, true) })
  }
  if (!menu.roster.length || typeof title.hangar !== 'function') return Object.assign(menu, { scene: title.orbit(L) })
  let F = null
  const colorOf = (side) => (side === 'them' ? T.teams.them.color : T.teams.us.color)
  const base = { us: T.teams.us.color, them: T.teams.them.color }
  menu.preview = (item, side) => {
    if (!F) F = forge(L)
    const t = F.tank({ kind: item.id, seed: T.vehicle.seed, camo: camoOf(base[side] || colorOf(side)) })
    // Свои вспышка, дым и свет дула кузница кладёт в сцену игры: в ангаре они не нужны.
    if (t.fx && t.fx.parent) t.fx.parent.remove(t.fx)
    return t.root
  }
  menu.scene = title.hangar(L, { lib: loadWorldLib(['camp']) })
  return menu
}
