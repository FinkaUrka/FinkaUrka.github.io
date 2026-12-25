/*
 * genre-flight-lobby.js: данные ангара меню движка полётов (golem-title.js, раскладка hangar): машины из crafts темы
 * с полосами прочности, скорости и ракет, выбор ложится в игру через onPick. Без three и DOM (тесты на голом node);
 * модель на круге и сцену ангара добавляет genre-flight-menu.js.
 *
 *   const m = flightLobby(T, word, (craft, i) => ...)   // word: Golem.title.word
 */
import { SPEC } from './genre-flight-math.js'
import { craftLabel } from './genre-flight-theme.js'

// Скорость на полосе: км/ч у предела (форсаж не считаем), прочность и ракеты как в теме.
export function flightLobby(T, word, onPick) {
  const w = typeof word === 'function' ? (k) => word(k) || k : (k) => k
  const X = T.texts, list = Array.isArray(T.crafts) ? T.crafts : []
  const roster = list.map((c, i) => ({
    id: 'c' + i,
    name: c.name || craftLabel(T, c.kind),
    cls: craftLabel(T, c.kind),
    stats: { hp: c.hp, speed: Math.round(SPEC[c.kind].max * (c.speed || 1) * 3.6), missiles: c.missiles },
  }))
  return {
    roster,
    current: roster.length ? 'c0' : null,
    statsLabels: { hp: X.hp, speed: X.speed, missiles: X.missiles },
    statsMax: { hp: 400, speed: 1500, missiles: 12 },
    statsUnits: { speed: String(X.kmh || '').trim() },
    rosterLabel: w('vehicle'),
    button: w('toBattle'),
    choose(st) {
      const i = roster.findIndex((r) => r.id === (st && st.roster))
      if (i >= 0 && onPick) onPick(list[i], i)
    },
  }
}
