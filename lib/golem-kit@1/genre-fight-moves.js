/*
 * genre-fight-moves.js: приёмы движка «файтинг» (genre-fight.js) поверх таблицы Golem.mech.fighter (mech.js).
 *
 * У M.fighter три места спецприёмов: wave (снаряд, ↓↘→ + рука), rise (взлёт, →↓↘ + рука), rush (рывок, ↓↙← + нога);
 * кнопка sp телефона и ИИ берут их по имени места. Свой приём бойца из темы (SPECIALS) встаёт в своё место с
 * другими числами: снаряд быстрый, медленный тяжёлый или низкий, взлёт апперкотом, сальто или ударом о землю,
 * рывок тараном, вихрем ног или скачком. Пустое место убирается: бойцы с разными приёмами играют по-разному.
 * Дальность бойца растягивает хитбоксы обычных ударов, супер у бойца со снарядом своим приёмом лучом.
 * Бросок движок делает сам (genre-fight-session.js), здесь его числа и пустой приём throw для кадров замаха.
 * Без DOM: числа и проверки для темы, сессии и тестов.
 */
export const SLOTS = ['wave', 'rise', 'rush']
export const TYPES = ['balanced', 'rush', 'zoner', 'grappler']
// Нажатия своей связки: удары, sp (приём любого места) и super.
export const KEYS = ['lp', 'lk', 'hp', 'hk', 'sp', 'super']

// slot: место M.fighter; move: правка его чисел (proj целиком); fx: вид снаряда и следа (genre-fight-view.js).
export const SPECIALS = {
  fireball: { slot: 'wave', fx: 'fire', move: {} },
  bolt: { slot: 'wave', fx: 'bolt', move: { startup: 9, recovery: 24, dmg: 65, proj: { speed: 9, dmg: 65, stun: 16, bstun: 12, push: 4, w: 34, h: 14, y: 58 } } },
  orb: { slot: 'wave', fx: 'orb', move: { startup: 15, recovery: 30, dmg: 115, proj: { speed: 3.6, dmg: 115, stun: 22, bstun: 16, push: 6, w: 40, h: 40, y: 52, life: 230 } } },
  shuriken: { slot: 'wave', fx: 'star', move: { startup: 8, recovery: 20, dmg: 55, proj: { speed: 7.5, dmg: 55, stun: 14, bstun: 10, push: 3, w: 22, h: 16, y: 30 } } },
  uppercut: { slot: 'rise', fx: 'rise', move: {} },
  slam: { slot: 'rise', fx: 'slam', move: { startup: 6, active: 16, recovery: 22, dmg: 140, stun: 28, bstun: 16, push: 6, box: [-6, 0, 70, 42], vy: 9, vx: 2.5, inv: [0, 4], down: true } },
  flip: { slot: 'rise', fx: 'flip', move: { startup: 4, active: 10, recovery: 20, dmg: 120, stun: 26, bstun: 14, push: 4, box: [6, 30, 50, 52], vy: 8, vx: 3.2, inv: [0, 6], down: true } },
  rush: { slot: 'rush', fx: 'rush', move: {} },
  spin: { slot: 'rush', fx: 'spin', move: { startup: 7, active: 30, recovery: 16, every: 6, dmg: 38, stun: 16, bstun: 10, push: 3, box: [-12, 40, 74, 30], vx: 3.4, down: 'last' } },
  charge: { slot: 'rush', fx: 'charge', move: { startup: 10, active: 14, recovery: 18, dmg: 125, stun: 24, bstun: 14, push: 10, box: [10, 20, 40, 70], vx: 7.5, down: true } },
  blink: { slot: 'rush', fx: 'blink', move: { startup: 12, active: 6, recovery: 18, dmg: 95, stun: 22, bstun: 12, push: 6, box: [6, 30, 44, 50], vx: 13, inv: [0, 16] } },
}
// Супер бойца со снарядом: большой луч вместо серии ударов (та же шкала, то же движение 236236P или кнопка).
export const BEAM = { startup: 10, active: 1, recovery: 36, every: 0, vx: 0, box: null, dmg: 240, proj: { speed: 7, dmg: 240, stun: 40, bstun: 20, push: 9, w: 70, h: 56, y: 52, life: 160 } }
// Бросок: вплотную, без блока, только на земле; у борца сильнее. Замах без хитбокса (кадры анимации heavy).
export const THROW = { range: 54, dmg: 120, startup: 3, recovery: 22, whiff: 26, grappler: 1.5 }
export const THROW_MOVE = { anim: 'heavy', kind: 'heavy', startup: THROW.startup, active: 2, recovery: THROW.recovery, dmg: 0, stun: 0, bstun: 0, push: 0 }
// Рывок двойным нажатием вперёд (назад: отскок): толчок через pv механики (гаснет ×0.8 за кадр).
export const DASH = { fwd: 11, back: -8.5, window: 12, cool: 22 }
// Оглушение: шкала от ударов, полная валит на STUN.frames кадров (раз за раунд).
export const STUN = { frames: 96, per: 0.3, decay: 0.25, calm: 60 }
const NORMALS = ['lp', 'lk', 'hp', 'hk', 'clp', 'clk', 'chp', 'chk', 'jlp', 'jlk', 'jhp', 'jhk']
const KIND = { lp: 'light', lk: 'light', hp: 'heavy', hk: 'heavy', sp: 'special', super: 'super' }

// Нажатие связки по имени приёма M.fighter: clp и jlp тоже lp, wave rise rush это sp.
export function keyOf(move) {
  if (!move) return ''
  if (move === 'super') return 'super'
  if (SLOTS.includes(move)) return 'sp'
  const m = /^[cj]?(lp|lk|hp|hk)$/.exec(move)
  return m ? m[1] : ''
}
// Связка цепляется по правилам M.fighter: лёгкий в лёгкий, сильный, приём или супер; сильный в приём или супер;
// приём в супер.
const NEXT = { light: ['light', 'heavy', 'special', 'super'], heavy: ['special', 'super'], special: ['super'], super: [] }
export function comboOk(keys) {
  if (!Array.isArray(keys) || keys.length < 3 || keys.length > 4) return false
  for (let i = 1; i < keys.length; i++) if (!NEXT[KIND[keys[i - 1]]] || !NEXT[KIND[keys[i - 1]]].includes(KIND[keys[i]])) return false
  return true
}

// Боец темы -> запись M.fighter({ fighters: [...] }): имя, здоровье, скорость, сила и своя таблица приёмов.
// base: M.fighter.moves (таблица механики), o: { hp, power } поправки сложности (соперник турнира, выживание).
export function fighterSpec(F, base, o = {}) {
  const moves = {}
  const reach = F.reach || 1
  for (const n of NORMALS) {
    const b = base[n] && base[n].box
    if (b && reach !== 1) moves[n] = { box: [b[0], b[1], Math.round(b[2] * reach), b[3]] }
  }
  for (const slot of SLOTS) {
    const k = (F.moves || []).find((m) => SPECIALS[m] && SPECIALS[m].slot === slot)
    moves[slot] = k ? { ...SPECIALS[k].move } : null
  }
  const sig = SPECIALS[(F.moves || [])[0]]
  if (sig && sig.slot === 'wave') moves.super = { ...BEAM, proj: { ...BEAM.proj } }
  moves.throw = { ...THROW_MOVE }
  return {
    name: F.name, hp: Math.round((F.hp || 1000) * (o.hp || 1)), speed: F.speed || 1, power: (F.power || 1) * (o.power || 1), moves,
  }
}
// Какой вид у приёма бойца в этом месте (для вида снаряда и следа).
export function fxOf(F, move) {
  if (move === 'super') { const sig = SPECIALS[(F.moves || [])[0]]; return sig && sig.slot === 'wave' ? 'beam' : 'super' }
  const k = (F.moves || []).find((m) => SPECIALS[m] && SPECIALS[m].slot === move)
  return k ? SPECIALS[k].fx : ''
}
export const kindOf = (F, move) => (F.moves || []).find((m) => SPECIALS[m] && SPECIALS[m].slot === move) || ''
