/*
 * look3d-multibatch-cars.js: запечённые машины (look3d-cars.js, carRide) в пачки look3d-multibatch.js.
 *
 *   batchRide(MB, v)   // -> сколько сеток машины ушло в пачки (0: уже в пачке, MB нет, машина не запечённая или
 *                      //    выключено: по умолчанию выключено, ?gmbcar=1 включает)
 *
 * Кузов, отделка и колёса всех машин одного типа рисуются пачкой на материал, а не по вызову на часть каждой
 * машины (машина из 6 частей с тенью стоила 11 вызовов). Краска у каждой машины своя: в пачке общий материал краски
 * (paintPatch с белой краской), а цвет машины — цвет её копии (живой: setColor машины виден сразу). Фары, стопы,
 * поворотники и мигалка остаются отдельными (свечение и мигание у каждой машины своё), прозрачное тоже.
 * Колёса крутятся и поворачивают как раньше: пачка берёт мировую матрицу каждой шины.
 */
import { paintPatch } from './look3d-cars.js'

const shared = new Map()
export const paintKey = (m) => 'paint|' + m.type + '|' + (m.map ? m.map.uuid : '') + '|' + (m.roughnessMap ? m.roughnessMap.uuid : '') + '|' + m.color.getHexString() + '|' + (m.envMap ? m.envMap.uuid : '')
const lamp = (m) => /^lamp_/.test(m.name) || /^lamp_/.test(m.material.name || '')

// Пока выключено: у едущих машин матрицы меняются каждый кадр, и пачка каждого материала заливает их в видеокарту
// заново; на телефоне (замер 03.12, ЦП ×4) это дороже сэкономленных вызовов. Включить для пробы: ?gmbcar=1 в адресе.
export const carsBatchOn = () => { try { return /[?&]gmbcar=1(&|$)/.test(String((globalThis.location && globalThis.location.search) || '')) } catch (_) { return false } }

export function batchRide(MB, root) {
  if (!MB || !root || !root.userData.baked || root.userData.mb || !carsBatchOn()) return 0
  root.userData.mb = 1
  const body = root.userData.ride && root.userData.ride.body
  // Мигалку полиции город прячет и показывает сам (последняя деталь кузова): её не трогаем.
  const last = root.userData.model === 'police' && body ? body.children[body.children.length - 1] : null
  let n = 0
  root.traverse((m) => {
    if (!m.isMesh || m === last || lamp(m) || m.material.transparent) return
    const mat = m.material
    if (mat.name === 'paint' && mat.userData.paint && mat.userData.paint.value && mat.userData.paint.value.isColor) {
      const key = paintKey(mat)
      let sm = shared.get(key)
      if (!sm) { sm = mat.clone(); paintPatch(sm, '#ffffff'); shared.set(key, sm) }
      if (MB.add(m, { material: sm, key, color: mat.userData.paint.value })) n++
      return
    }
    if (MB.add(m)) n++
  })
  return n
}
