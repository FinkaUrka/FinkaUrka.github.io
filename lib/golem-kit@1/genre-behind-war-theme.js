/*
 * genre-behind-war-theme.js: поле темы weapons у гонки движка genre-behind.js (боевая гонка, Дима 28.11.2026:
 * человек просил гонки с оружием и минами, а движок их не умел). Без three и DOM: тесты на голом node.
 *
 *   weapons: true                                  все четыре вида
 *   weapons: ['rocket', 'mine']                    только эти
 *   weapons: { kinds: [...], names: { rocket: 'Плазма' }, rivals: false }   свои названия, соперники без оружия
 *
 * Виды: rocket ракета с наведением на машину впереди; mine мина позади себя; gun пулемёт короткой очередью;
 * shield щит на несколько секунд, держит один удар. Без поля (или false) оружия нет: гонка как раньше.
 * cleanWeapons(raw, warn) -> null | { kinds, names, rivals }; WAR_TEXTS: тексты по умолчанию на трёх языках
 * (genre-behind-theme.js кладёт их в texts темы, когда оружие включено).
 */
export const WEAPONS = ['rocket', 'mine', 'gun', 'shield']
// Звуки событий оружия своими файлами темы (sounds); в список SOUND_KEYS движка идут только у боевой гонки.
export const WAR_SOUND_KEYS = ['fire', 'explode', 'shield']
// Что тема может переписать своими словами (texts).
export const WAR_TEXT_KEYS = ['hitYou', 'hitRival', 'blocked', 'incoming']

const ALIAS = {
  rockets: 'rocket', missile: 'rocket', missiles: 'rocket', homing: 'rocket', torpedo: 'rocket', bazooka: 'rocket',
  mines: 'mine', bomb: 'mine', bombs: 'mine', trap: 'mine',
  guns: 'gun', machinegun: 'gun', 'machine-gun': 'gun', minigun: 'gun', bullets: 'gun', turret: 'gun', laser: 'gun',
  shields: 'shield', armor: 'shield', armour: 'shield', barrier: 'shield',
}

export const WAR_TEXTS = {
  ru: {
    weaponNames: { rocket: 'Ракета', mine: 'Мина', gun: 'Пулемёт', shield: 'Щит' },
    hitYou: 'Подбили!', hitRival: 'Попадание!', blocked: 'Щит выдержал!', incoming: 'Ракета на хвосте!',
    keysFire: 'F или Enter: оружие из ящика', touchWar: 'Справа: оружие, ускорение, занос, тормоз',
  },
  en: {
    weaponNames: { rocket: 'Rocket', mine: 'Mine', gun: 'Machine gun', shield: 'Shield' },
    hitYou: 'You are hit!', hitRival: 'Direct hit!', blocked: 'Shield held!', incoming: 'Rocket on your tail!',
    keysFire: 'F or Enter: weapon from a crate', touchWar: 'Right: weapon, boost, drift, brake',
  },
  pt: {
    weaponNames: { rocket: 'Foguete', mine: 'Mina', gun: 'Metralhadora', shield: 'Escudo' },
    hitYou: 'Acertaram você!', hitRival: 'Na mosca!', blocked: 'O escudo segurou!', incoming: 'Foguete na sua cola!',
    keysFire: 'F ou Enter: arma da caixa', touchWar: 'Direita: arma, turbo, derrapar, frear',
  },
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const kindOf = (v) => { const k = typeof v === 'string' ? v.trim().toLowerCase() : ''; return Object.prototype.hasOwnProperty.call(ALIAS, k) ? ALIAS[k] : k }
const nameOf = (v) => (typeof v === 'string' ? v.replace(/\s*[—–]\s*/g, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18) : '')

// Поле темы weapons -> null (оружия нет) или { kinds: [...], names: { вид: своё название }, rivals: соперники с оружием }.
export function cleanWeapons(raw, warn = () => {}) {
  if (raw === undefined || raw === null || raw === false) return null
  const o = raw === true ? {} : Array.isArray(raw) ? { kinds: raw } : isObj(raw) ? raw : null
  if (!o) { warn('weapons: true, a list of ' + WEAPONS.join(' ') + ' or { kinds, names, rivals }'); return null }
  let kinds = WEAPONS.slice()
  if (o.kinds !== undefined) {
    const list = Array.isArray(o.kinds) ? o.kinds : [o.kinds]
    const good = [...new Set(list.map(kindOf).filter((k) => WEAPONS.includes(k)))]
    if (good.length < list.length) warn('weapons.kinds: ' + WEAPONS.join(' '))
    if (good.length) kinds = WEAPONS.filter((k) => good.includes(k))
  }
  const names = {}
  if (o.names !== undefined && !isObj(o.names)) warn('weapons.names: an object is expected')
  if (isObj(o.names)) for (const k of Object.keys(o.names)) {
    if (!WEAPONS.includes(k)) { warn('weapons.names.' + String(k).slice(0, 16) + ': unknown weapon'); continue }
    const n = nameOf(o.names[k])
    if (n) names[k] = n
  }
  return { kinds, names, rivals: o.rivals === undefined ? true : !!o.rivals }
}

// Тексты боевой гонки на языке темы с названиями темы поверх названий по умолчанию.
export function warTexts(lang, weapons) {
  const X = WAR_TEXTS[lang] || WAR_TEXTS.en
  return { ...X, weaponNames: { ...X.weaponNames, ...((weapons && weapons.names) || {}) } }
}
