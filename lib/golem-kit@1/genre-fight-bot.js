/*
 * genre-fight-bot.js: встроенный бот движка «файтинг» (genre-fight.js). Без DOM: решает ввод бойца на кадр по
 * снимку боя, маской как у игрока (M.fighter.pack плюс биты броска и рывка сессии). В браузере маску ставит
 * Golem.test.autoplay через bot.hold тех же действий, что у клавиш (genre-fight.js), в тестах она идёт в
 * session.step прямо. Играет как человек: блок от удара и снаряда (присев от подсечки), прыжок от броска, подход,
 * бросок вплотную, своя связка бойца по попаданию, супер при полной шкале, снаряд издалека.
 * skill 1: реакция сразу; 0.5: замечает удар не всегда и бросает реже (средний игрок для проверки баланса).
 */
import { BITS } from './genre-fight-session.js'
import { THROW } from './genre-fight-moves.js'

function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function makeBot(B, o = {}) {
  const skill = o.skill == null ? 1 : Math.max(0, Math.min(1, o.skill))
  const R = rng(o.seed || 11)
  let last = 0, step = 0, chainMid = -1, seen = -1, guard = false, plan = '', planMid = -1, planAt = 0
  const KEY = { lp: B.lp, lk: B.lk, hp: B.hp, hk: B.hk, sp: B.sp, super: B.super }
  // Кнопка нажимается фронтом: держали в прошлом кадре, значит в этом отпускаем.
  const out = (v) => { last = v; return v }
  const tap = (bits, dirs) => out(last & bits ? dirs || 0 : bits | (dirs || 0))
  const reach = (a) => (a.box ? a.box[0] + a.box[2] : 0) + (a.vx || 0) * a.active

  function decide(S, i = 0) {
    const f = S && S.fight
    if (!f || S.phase !== 'fight' || f.phase !== 'fight') { step = 0; chainMid = -1; return out(0) }
    const me = f.p[i], foe = f.p[1 - i], F = S.F[i], keys = F.combo.keys
    const fw = me.face > 0 ? B.right : B.left, bk = me.face > 0 ? B.left : B.right
    const dist = Math.abs(foe.x - me.x)
    // Своя связка: по попаданию следующее нажатие (супер только при полной шкале).
    if (me.st === 'attack') {
      if (me.move && me.move.hit && !me.move.blk && chainMid !== me.mid && step < keys.length) {
        let k = keys[step]
        if (k === 'super' && me.meter < 100) k = 'sp'
        chainMid = me.mid; step++
        return tap(KEY[k])
      }
      return out(0)
    }
    step = 0
    if (me.st === 'hit' || me.st === 'block') return out(bk)
    if (me.st !== 'stand' && me.st !== 'crouch') return out(0)
    // Удар или снаряд соперника рядом: блок (решение раз на приём; у среднего не всегда).
    const mv = foe.st === 'attack' && foe.move ? f.moves(foe.i)[foe.move.n] : null
    if (mv && foe.move.t < mv.startup + mv.active) {
      if (seen !== foe.mid) { seen = foe.mid; guard = R() < 0.55 + 0.45 * skill }
      // От броска: отскок назад (рывок), в воздухе бы сбили апперкотом.
      if (foe.move.n === 'grab' && dist < THROW.range + 24 && guard) return tap(BITS.dash, bk)
      if (guard && dist < reach(mv) + 40 && mv.box) return out(mv.level === 'low' ? bk | B.down : bk)
      // Снаряд в замахе (луч супера встаёт прямо на бойце): блок заранее.
      if (guard && mv.proj && foe.move.t <= mv.startup + 1 && dist < 300) return out(bk)
    }
    // Снаряд летит: перепрыгнуть вперёд, пока соперник далеко (ближе собьёт апперкотом), иначе блок.
    for (const s of f.shots) {
      if (s.owner === i || (me.x - s.x) * s.vx <= 0) continue
      const gap = Math.abs(me.x - s.x) - (s.w || 28) / 2 - 17, sp = Math.abs(s.vx)
      if (gap > 200) continue
      if (seen !== -s.id) { seen = -s.id; guard = R() < 0.6 + 0.4 * skill }
      if (guard && dist > 170 && s.y + (s.h || 24) / 2 < 70 && gap <= sp * 9 && gap >= sp * 5) return out(B.up | fw)
      if (guard) return out(bk)
    }
    // Соперник лежит или встаёт: стоим рядом и ждём (бросок, как встанет).
    if (foe.st === 'down' || foe.st === 'getup' || foe.st === 'fall' || foe.st === 'ko') return out(dist > 46 ? fw : 0)
    const near = THROW.range * (F.reach || 1) * 0.85, jab = (f.moves(i)[keys[0]] || f.moves(i).lp)
    const opener = jab && jab.box ? jab.box[0] + jab.box[2] - 6 : near
    // Восстановление соперника после приёма (цепочку уже не отменить): наказание связкой или броском.
    if (mv && foe.y <= 0 && foe.move.t >= mv.startup + mv.active) {
      const total = mv.startup + mv.active + mv.recovery, rem = total - foe.move.t
      const chain = foe.move.hit && foe.move.t <= mv.startup + mv.active + Math.min(mv.recovery, 10)
      if (!chain && rem >= 5) {
        if (dist <= opener && rem >= 6) { chainMid = -1; step = 1; return tap(KEY[keys[0]]) }
        if (dist <= near) return tap(BITS.throw)
        if (rem >= 12 && dist < 140) return tap(BITS.dash, 0)
        return out(fw)
      }
      if (dist < 110) return out(bk)
    }
    if (dist > 220 && R() < 0.02) return tap(BITS.dash, 0)
    if (dist > 150 && !f.shots.some((s) => s.owner === i) && f.moves(i).wave && R() < 0.025 * (0.5 + skill)) return tap(B.sp)
    if (dist > near) return out(fw)
    // Вплотную и соперник свободен: бросок, начало связки, супер при полной шкале или подождать в блоке
    // (сильный бот чаще ждёт удар соперника и наказывает).
    if (planMid !== foe.mid || !plan || f.frame - planAt > 40) { planMid = foe.mid; planAt = f.frame; const r = R(); plan = me.meter >= 100 && r < 0.4 ? 'super' : r < 0.55 ? 'throw' : r < 0.7 ? 'combo' : 'wait' }
    if (plan === 'wait') return out(bk)
    if (plan === 'super') { plan = ''; return tap(B.super) }
    if (plan === 'throw') { plan = ''; return tap(BITS.throw) }
    plan = ''; chainMid = -1; step = 1
    return tap(KEY[keys[0]])
  }
  return { decide, get last() { return last } }
}
