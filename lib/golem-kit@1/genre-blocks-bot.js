/*
 * genre-blocks-bot.js: бот-проходчик движка «мир из блоков» (genre-blocks.js). Без three и DOM: один и тот же бот
 * в браузере (Golem.test.autoplay жмёт его клавиши и крутит взгляд) и в тестах на node.
 *
 *   const bot = makeBot(skill)          // 1 точный, 0.5 медленнее крутит взгляд и чаще мажет
 *   const d = bot.decide(state, t)      // state: sim.snapshot(); t секунды
 *   d: { up, down, left, right, jump, run, dig, use, dyaw, dpitch, slot, craft, swap, done }
 *
 * Куда идти, куда смотреть и что делать, подсказывает игра (state.bot, genre-blocks-nav.js); бот переводит
 * подсказку в ввод игрока: поворот взгляда не быстрее предела, ход клавишами относительно взгляда, ломать только
 * когда прицел лёг на нужный блок или жителя, ставить когда прицел у точки грани. В воде держит прыжок (плывёт).
 */
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
const EYE = 1.62

export function makeBot(skill = 1) {
  const turn = 0.22 + 0.4 * skill
  let craftAt = -9, slotAt = -9, swapAt = -9
  return {
    decide(s, t) {
      const d = { up: false, down: false, left: false, right: false, jump: false, run: false, dig: false, use: false, dyaw: 0, dpitch: 0, slot: undefined, craft: undefined, swap: undefined, done: false }
      const h = s && s.bot
      if (!h || s.won || s.lost) { d.done = !!(s && (s.won || s.lost)); return d }
      if (h.task === 'done') { d.done = true; return d }
      if (s.water) d.jump = true
      // Разовые действия не чаще раза в 0,4 с: игра успевает ответить.
      if (h.swap && t - swapAt > 0.5) { swapAt = t; d.swap = h.swap; return d }
      if (h.slot !== undefined && h.slot !== s.hot) { if (t - slotAt > 0.3) { slotAt = t; d.slot = h.slot } return d }
      if (h.craft !== undefined) { if (t - craftAt > 0.4) { craftAt = t; d.craft = h.craft } return d }
      // Взгляд: на точку подсказки, иначе по ходу.
      let ty = s.yaw, tp = -0.12, err = 9
      const ex = s.x, ey = s.y + EYE, ez = s.z
      if (h.aim) {
        const dx = h.aim[0] - ex, dy = h.aim[1] - ey, dz = h.aim[2] - ez, fl = Math.hypot(dx, dz)
        ty = fl > 0.05 ? Math.atan2(-dx, -dz) : s.yaw
        // Наклон взгляда не круче предела; ошибка поворота у отвесного взгляда почти не сдвигает прицел.
        tp = Math.max(-1.5, Math.min(1.5, Math.atan2(dy, Math.max(0.01, fl))))
        err = Math.hypot((fl > 0.05 ? wrap(ty - s.yaw) : 0) * Math.cos(tp), tp - s.pitch)
      } else if (h.to) { const dx = h.to[0] - ex, dz = h.to[1] - ez; if (Math.hypot(dx, dz) > 0.25) ty = Math.atan2(-dx, -dz) }
      const dyaw = wrap(ty - s.yaw), dp = Math.max(-1.5, Math.min(1.5, tp)) - s.pitch
      // Прицел уже на месте: руки не дрожат.
      d.dyaw = Math.abs(dyaw) < 0.004 ? 0 : Math.max(-turn, Math.min(turn, dyaw)); d.dpitch = Math.abs(dp) < 0.004 ? 0 : Math.max(-turn, Math.min(turn, dp))
      // Ход: клавиши относительно взгляда (вперёд, вбок).
      if (h.to) {
        const dx = h.to[0] - ex, dz = h.to[1] - ez, l = Math.hypot(dx, dz)
        if (l > 0.14) {
          const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), f = (-sn * dx - cs * dz) / l, r = (cs * dx - sn * dz) / l
          d.up = f > 0.38; d.down = f < -0.38; d.right = r > 0.38; d.left = r < -0.38
          if (h.jump) d.jump = true
        }
      } else if (h.jump) d.jump = true
      // Руки: только когда прицел на месте.
      if (h.dig) {
        const onCell = h.cell && s.aim && s.aim.x === h.cell[0] && s.aim.y === h.cell[1] && s.aim.z === h.cell[2]
        const onMob = h.mob && s.aimMob === h.mob
        // Прицел точно в точке, а луч упёрся в соседний блок (край на пути): ломаем то, что мешает.
        d.dig = !!(onCell || onMob || (!h.mob && err < 0.03))
      }
      if (h.use) d.use = !h.aim || err < (h.task === 'pillar' ? 0.25 : 0.04)
      return d
    },
  }
}

// Клавиши решения -> оси ввода игры (как Golem.input.axis: y вниз положительный).
export function axisOf(d) {
  let x = (d.right ? 1 : 0) - (d.left ? 1 : 0), y = (d.down ? 1 : 0) - (d.up ? 1 : 0)
  const l = Math.hypot(x, y)
  if (l > 1) { x /= l; y /= l }
  return { x, y }
}
