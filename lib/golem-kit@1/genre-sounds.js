/*
 * genre-sounds.js: проверка поля sounds темы движка жанра, одна на все genre-*-theme.js (27.11.2026).
 *
 * Значение события:
 *   'assets/sfx/<slug>.mp3'                       один звук (как было);
 *   ['assets/sfx/a.mp3', 'assets/sfx/b.mp3']      варианты (до SOUND_VARIANTS): движок играет их без повтора подряд;
 *   { pistol: путь, rifle: [пути], default: путь } таблица по типу оружия, только у событий из o.weapons
 *                                                 (sounds.shot у шутеров): у пистолета свой выстрел, у автомата свой.
 * Играет значение Golem.sound.playFile (audio.js): он же сводит звук по ролям событий (audio-voices.js).
 * Без three и DOM: тесты гоняют на голом node (tests/golemGenreSounds.test.mjs).
 */
const PATH = /^assets\/sfx\/[\w-]+\.(mp3|ogg|wav)$/i
export const SOUND_VARIANTS = 4
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

// Путь или список путей → путь, список без повторов или null.
function cleanOne(v) {
  if (typeof v === 'string') return PATH.test(v) ? v : null
  if (!Array.isArray(v)) return null
  const list = [...new Set(v.filter((s) => typeof s === 'string' && PATH.test(s)))].slice(0, SOUND_VARIANTS)
  return !list.length ? null : list.length === 1 ? list[0] : list
}

/**
 * cleanSounds(raw, keys, warn, weapons?) → { событие: путь | [пути] | { тип оружия: путь | [пути] } }.
 * raw: объект sounds темы; keys: события движка; weapons: { событие: [типы оружия] } для таблиц.
 * Никогда не бросает: неизвестное событие и битый путь пропускает с замечанием.
 */
export function cleanSounds(raw, keys, warn, weapons) {
  const out = {}
  if (!isObj(raw)) return out
  for (const [k, v] of Object.entries(raw)) {
    if (!keys.includes(k)) { warn('sounds.' + k.slice(0, 20) + ': unknown event'); continue }
    const types = weapons && Object.prototype.hasOwnProperty.call(weapons, k) ? weapons[k] : null
    if (isObj(v) && types) {
      const t = {}
      for (const [w, p] of Object.entries(v)) {
        if (w !== 'default' && !types.includes(w)) { warn('sounds.' + k + '.' + w.slice(0, 20) + ': unknown weapon type, use ' + types.join(' ') + ' or default'); continue }
        const c = cleanOne(p)
        if (c) t[w] = c; else warn('sounds.' + k + '.' + w + ': assets/sfx/<slug>.mp3 expected')
      }
      if (Object.keys(t).length) out[k] = t
      continue
    }
    const c = cleanOne(v)
    if (c) out[k] = c; else warn('sounds.' + k + ': assets/sfx/<slug>.mp3 expected')
  }
  return out
}
