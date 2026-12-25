/*
 * genre-behind-battle-lobby.js: ангар перед боем на технике (главное меню golem-title.js, раскладка 'hangar').
 * Без three и DOM (тесты на голом node): что показать в лобби и как выбор игрока ложится в тему боя.
 *
 *   const menu = battleLobby(T, word)   // word: Golem.title.word (подписи лобби на языке игры)
 *   menu.sides     две стороны из T.teams (us, them): название, цвет, знак (звезда и щит, не армейские);
 *   menu.options   «Сезон» (random | summer | autumn | winter, в T.season) и «Режим» (надпись: цель боя меняется только
 *                  с ареной, поэтому её в лобби не листаем); погода в лобби не выбирается: её ставит тема при загрузке;
 *   menu.roster    классы танка (T.garage или все четыре; у машин без классов пусто): прочность, скорость км/ч,
 *                  урон выстрела, обзор из BODY, gunOf, VIEW движка;
 *   menu.choose(state)  перед стартом: класс в T.vehicle.class, сезон в T.season, сторона them меняет команды местами.
 */
import { BODY, gunOf, VIEW } from './genre-behind-battle.js'
import { TANK_CLASSES, SEASONS, battleGoalLine } from './genre-behind-battle-theme.js'

// Роль класса словом лобби (Golem.title.word): лёгкий разведка, средний универсал, тяжёлый прорыв, истребитель засада.
const ROLE = { light: 'scout', medium: 'allround', heavy: 'breach', destroyer: 'ambush' }
const CLS = { light: 'clsLight', medium: 'clsMedium', heavy: 'clsHeavy', destroyer: 'clsDestroyer' }

export function battleLobby(T, word) {
  const w = typeof word === 'function' ? (k) => word(k) || k : (k) => k
  const X = T.texts || {}, V = T.vehicle
  const base = { us: T.teams.us, them: T.teams.them }
  const origClass = V.class, origName = V.name
  const classes = V.kind === 'tank' ? (Array.isArray(T.garage) && T.garage.length ? T.garage : TANK_CLASSES).filter((c) => BODY[c]) : []
  const roster = classes.map((c) => {
    const gun = gunOf({ kind: 'tank', cls: c, gun: V.gun })
    return {
      id: c,
      name: (c === origClass && origName) || X[CLS[c]] || c,
      cls: w(ROLE[c]),
      stats: { hp: BODY[c].hp, speed: Math.round(BODY[c].top * 3.6), damage: Math.round(gun.dmg * (gun.salvo || 1)), view: VIEW[c] },
    }
  })
  const seasons = SEASONS.includes('random') ? ['random'].concat(SEASONS.filter((s) => s !== 'random')) : SEASONS
  const options = [{ key: 'season', label: w('season'), values: seasons.map((s) => ({ id: s, label: w(s) })), value: SEASONS.includes(T.season) ? T.season : 'random' }]
  let mode = ''
  try { mode = battleGoalLine(T) } catch (_) {}
  if (mode) options.push({ key: 'mode', label: w('mode'), values: [{ id: T.goal.type, label: mode }], value: T.goal.type })
  return {
    sides: [{ id: 'us', name: base.us.name, color: base.us.color, emblem: 'star' }, { id: 'them', name: base.them.name, color: base.them.color, emblem: 'shield' }],
    side: 'us',
    options,
    roster,
    current: classes.includes(origClass) ? origClass : classes[0],
    statsLabels: { hp: X.hp || w('armor'), speed: X.statSpeed || w('speed'), damage: X.statDmg || w('damage'), view: w('view') },
    statsMax: { hp: 800, speed: 60, view: 130 },
    statsUnits: { speed: X.kmh || '' },
    rosterLabel: w('vehicle'),
    button: w('toBattle'),
    // Выбор игрока в тему боя: игра читает T.vehicle, T.season и T.teams при старте (sim.reset, view.setSeason).
    choose(st) {
      const s = st || {}
      if (classes.includes(s.roster)) { V.class = s.roster; V.name = s.roster === origClass ? origName : '' }
      const season = s.options && s.options.season
      if (SEASONS.includes(season)) T.season = season
      T.teams = s.side === 'them' ? { us: base.them, them: base.us } : base
    },
  }
}
