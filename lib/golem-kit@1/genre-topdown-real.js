/*
 * genre-topdown-real.js: стиль «реализм» (style: 'real') у вида сверху genre-topdown.js и города genre-topdown-city*.js.
 * Тонкая прослойка над look3d-real-stage.js: свет по времени суток темы (time; ночь у ужасов, иначе день), туман реже
 * (камера высоко), земля и склейки арены по цвету (бетон, асфальт, кирпич, доски), фонари города светят
 * (genre-topdown-city-view.js и -street.js зовут L.real.lamp), взрывы бочек светят и оставляют подпалину.
 *
 *   const RL = topdownRealStage(L, T)        // сразу после look3d; null у прежних стилей
 *   topdownRealDress(L, T)                   // после сборки вида
 */
import { realStage, realDress } from './look3d-real-stage.js'

export function topdownRealStage(L, T) {
  // Камера сверху далеко от земли: туман в 3 раза реже, иначе арена в дымке; из-за спины в городе — в 2 раза.
  return realStage(L, T, { far: T.camera === 'behind' ? 2 : 3.2, ground: T.city ? 'asphalt' : undefined })
}

export function topdownRealDress(L, T) {
  if (!L.real) return
  realDress(L, L.scene, { top: true, maps: T.city ? 'asphalt' : true })
}
