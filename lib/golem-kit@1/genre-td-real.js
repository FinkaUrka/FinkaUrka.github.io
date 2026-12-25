/*
 * genre-td-real.js: стиль «реализм» (style: 'real') у «защиты башнями» genre-td.js, вид 3d.
 * Тонкая прослойка над look3d-real-stage.js: день по умолчанию (поле темы time), туман реже (камера высоко в изометрии),
 * земля, дорога и склейки поля по цвету (земля, камень, доски, бетон), взрывы светят и оставляют подпалину.
 * Модели башен и врагов (библиотека, бестиарий) не меняются: только свет и материал стиля.
 *
 *   const RL = tdRealStage(L, T)     // после look3d, до makeView3d; null у прежних стилей
 *   tdRealDress(L, T)                // после makeView3d
 */
import { realStage, realDress } from './look3d-real-stage.js'

export function tdRealStage(L, T) {
  return realStage(L, T, { far: 3.4 })
}

export function tdRealDress(L, T) {
  if (!L.real) return
  realDress(L, L.scene, { top: true, maps: true })
}
