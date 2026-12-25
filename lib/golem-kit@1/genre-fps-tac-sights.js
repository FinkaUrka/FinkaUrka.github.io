/*
 * genre-fps-tac-sights.js: the sight on the gun and the screen reticle of every gun class of the tactical match.
 *
 *   tacSight(pick) -> a SIGHTS name of look3d-guns.js or null    a pistol gets low three dots, a revolver a notched blade;
 *                                                               the other classes keep the sight of their model (SIGHT_OF)
 *   tacCross(g)    -> a CROSS name of genre-fps-aim.js           one hip reticle per class: pistol, revolver, smg, rifle,
 *                                                               shotgun, sniper rifle
 *
 * Old stands and other games never call it: they keep their sights and reticles.
 */
import { SIGHT_OF } from './look3d-guns.js'
import { GUNS } from './genre-guns.js'

const REVOLVER = /^Revolver/

export function tacSight(pick) {
  if (!pick || !pick.model) return null
  if (REVOLVER.test(pick.model)) return 'notch'
  if (pick.hold === 'pistol') return 'dots'
  // a shotgun carries a collimator too (Dima 11.12)
  if (pick.hold === 'shotgun' || pick.hold === 'sawed') return 'red'
  // holographic rings and the ring (diopter) sight become a collimator window with one red dot
  const own = SIGHT_OF[pick.model]
  return own === 'ring' || own === 'holo' || own === 'rifle' ? 'red' : null
}

/** The reticle key of a shop weapon g ({ cls, type, name }) and its picked library model (may be ''). */
export function tacCross(g, model = '') {
  if (!g) return ''
  if (REVOLVER.test(model)) return 'tacRevolver'
  switch (g.cls) {
    case 'pistol': return 'tacPistol'
    case 'smg': return 'tacSmg'
    case 'rifle': return 'tacRifle'
    case 'shotgun': return 'tacShotgun'
    case 'sniper': return 'tacSniper'
    default: return ''
  }
}

/** A muzzle flash that does not hide the target in the sight: the flash node of the gun w (L.juice.weapon) shrinks almost to nothing
 * fifth while aiming (ads 0..1) and is full size from the hip. Safe to call every frame. */
export function flashInAim(w, ads) {
  const m = w && w.muzzle
  if (!m) return
  const s = m.scale, a = ads > 0 ? (ads < 1 ? ads : 1) : 0
  // a scale we did not set means the gun was equipped again: that is the new full size
  if (m.userData.flashApplied !== s.x) m.userData.flashFull = s.x
  const full = m.userData.flashFull || s.x, v = full * (1 - 0.95 * a * a * (3 - 2 * a))
  s.setScalar(v)
  m.userData.flashApplied = s.x
}

/** The sprint pose of a pistol by its bulk (the size of its model file): a big pistol is lifted nose up while the hero
 * runs, a small one drops lower and tips down. For the option run of look3d-guns.js equip. */
export function tacRun(model) {
  const d = GUNS.guns[model], kb = d && d.kb ? d.kb : 45, heft = Math.max(0, Math.min(1, (kb - 40) / 27))
  return { y: 0.05 - 0.08 * heft, rx: 0.2 - 0.32 * heft }
}
