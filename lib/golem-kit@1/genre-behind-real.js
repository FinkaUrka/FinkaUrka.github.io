/*
 * genre-behind-real.js: стиль «реализм» (style: 'real') у движка «камера за спиной» genre-behind.js.
 * Тонкая прослойка над look3d-real-stage.js: свет по времени суток темы (гонка видит дальше, туман реже), полотно трассы
 * с рисунком асфальта, камня или земли поверх разметки, обочины и платформы по цвету, фонари вдоль трассы.
 *
 *   const RL = behindRealStage(L, T)          // до сборки вида; null у прежних стилей
 *   behindRealDress(L, T, track)              // после сборки вида: поверхности склеек и фонари
 */
import { realStage, realDress, realPosts } from './look3d-real-stage.js'

// Покрытие трассы -> поверхность реализма (рисунок поверх текстуры набора с разметкой).
const ROAD = { asphalt: 'asphalt', stone: 'stone', dirt: 'dirt', sand: 'dirt', grass: 'dirt', snow: 'paint', ice: 'paint', metal: 'deck', neon: 'asphalt', wood: 'wood' }

export function behindRealStage(L, T) {
  return realStage(L, T, { far: T.mode === 'race' ? 2.6 : 1.8, scorch: T.mode === 'race' })
}

export function behindRealDress(L, T, track, view) {
  const R = L.real
  if (!R) return
  const boat = track && T.track.surface === 'water'
  realDress(L, L.scene, { top: true, maps: track ? ROAD[T.track.surface] || 'asphalt' : true })
  // Фонари: у гонки по земле через 26 м, сторона чередуется; у лодки и платформера без них.
  if (track && !boat) {
    const pts = []
    for (let s = 8, i = 0; s < track.L; s += 26, i++) {
      const p = track.at(s), sg = i % 2 ? 1 : -1, off = sg * (track.wall + 1.1)
      pts.push([p.x + p.rx * off, p.y || 0, p.z + p.rz * off, Math.atan2(p.rz * sg, -p.rx * sg)])
    }
    realPosts(L, pts, { h: 4.6, distance: 16, intensity: 16 })
    // Фары машины игрока: свет впереди (ночью и в сумерках; днём лампы пула не горят).
    const car = view && view.player && view.player()
    if (car) R.follow(car, [0, 1.2, -4.5], { color: '#fff2d8', intensity: 26, distance: 22 })
  }
}
