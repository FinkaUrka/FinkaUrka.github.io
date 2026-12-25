/*
 * genre-fps-tac-lobby.js: the lobby before a tactical match (main menu of golem-title.js, the 'hangar' layout).
 * No three and no DOM (tests run on bare node): what the lobby shows and how the choice lands in the theme.
 *
 *   const menu = tacLobby(T, word, gold) // word: Golem.title.word (lobby captions in the language of the game);
 *                                        gold: makeGold (genre-fps-tac-gold.js) when T.tac.gold is on
 *   menu.sides     attack and defend: the role of the hero's team in the first half (T.tac.side); bomb only (in tdm
 *                  and hold the side of the hero means nothing, the tabs are not shown)
 *   menu.options   mode (bomb, tdm, hold), map (T.tac.maps), difficulty (easy, normal, hard)
 *   menu.paints    with gold (T.tac.gold): the paints of the guns, drawn as a strip by genre-fps-tac-menu.js:
 *                  list [{ id, name, price, swatch }], view (the paint on the lobby gun), gold, state() ->
 *                  { view, state: on | buy | need, price, need, gold }, tap(id) (an owned paint is put on for free, a new
 *                  one is only looked at), buy() (buys the paint looked at: makeGold pick)
 *   menu.roster    the weapon catalog: damage, fire rate, magazine, price; the pick is the favourite gun (T.tac.fav)
 *   menu.choose(state) -> { reload, pick }
 *                  side, difficulty and the favourite go into T.tac at once (sim.reset reads them). The world is built
 *                  once per page: another map or mode needs a reload, the pick is saved under TAC_PICK first.
 *
 *   tacBoot(raw, pick, hash) -> the raw theme with tactical.map, mode, side and difficulty of a saved pick (a copy)
 *   tacHash(hash, pick)      -> the location hash with gtac=map.mode (other parameters kept)
 */
import { TAC_MODES, TAC_MAPS, TAC_LEVELS } from './genre-fps-tac-theme.js'
import { TAC_PAINTS, paintName } from './genre-fps-tac-gold.js'

export const TAC_PICK = 'tacPick'
const SIDES = ['attack', 'defend']
const MODE_TEXT = { bomb: 'tacModeBomb', tdm: 'tacModeTdm', hold: 'tacModeHold' }
const MAP_TEXT = { town: 'tacMapTown', depot: 'tacMapDepot' }
const LEVEL_TEXT = { easy: 'tacEasy', normal: 'tacNormal', hard: 'tacHard' }
const CLS_TEXT = { pistol: 'tacPistols', smg: 'tacSmgs', rifle: 'tacRifles', shotgun: 'tacHeavy', sniper: 'tacHeavy' }
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// The theme a pick belongs to: every stand of one page shares Golem.store, a pick of another theme is not applied.
export function tacSig(raw) {
  const r = isObj(raw) ? raw : {}
  return String(r.title || '').trim().slice(0, 60)
}

// The pick from the hash: gtac=map.mode (a page in a frame without storage keeps it over the reload).
function fromHash(hash) {
  const m = /[#&]gtac=([a-z]+)\.([a-z]+)/.exec(String(hash || ''))
  return m ? { map: m[1], mode: m[2] } : null
}

export function tacHash(hash, pick) {
  const rest = String(hash || '').replace(/^#/, '').split('&').filter((p) => p && !/^gtac=/.test(p))
  return '#' + rest.concat('gtac=' + pick.map + '.' + pick.mode).join('&')
}

// Before normalizeTheme: the saved pick of this theme replaces map, mode, side and difficulty. raw stays as it was.
export function tacBoot(raw, pick, hash) {
  if (!isObj(raw) || raw.tactical === undefined || raw.tactical === null || raw.tactical === false) return raw
  const p = isObj(pick) && pick.sig === tacSig(raw) ? pick : fromHash(hash)
  if (!p) return raw
  const tr = isObj(raw.tactical) ? raw.tactical : {}
  const out = { ...tr }
  if (TAC_MAPS.includes(p.map) && (!Array.isArray(tr.maps) || !tr.maps.length || tr.maps.includes(p.map))) out.map = p.map
  if (TAC_MODES.includes(p.mode)) out.mode = p.mode
  if (SIDES.includes(p.side)) out.side = p.side
  if (TAC_LEVELS.includes(p.difficulty)) out.difficulty = p.difficulty
  return { ...raw, tactical: out }
}

export function tacLobby(T, word, gold) {
  const w = typeof word === 'function' ? (k) => word(k) || k : (k) => k
  const X = T.texts || {}, tac = T.tac
  const us = T.teams.us
  const say = (key, def) => X[key] || def
  const roster = T.weapons.map((g) => ({
    id: g.id,
    name: g.name,
    cls: say(CLS_TEXT[g.cls], g.cls),
    stats: { damage: Math.round((g.dmg || 0) * (g.pellets || 1)), rate: Math.round(g.rate * 10) / 10, mag: g.mag, price: g.price || 0 },
  }))
  const opt = (key, label, list, text, value) => ({ key, label, values: list.map((id) => ({ id, label: say(text[id], w(id)) })), value })
  const options = [
    opt('mode', say('tacMode', w('mode')), TAC_MODES, MODE_TEXT, tac.mode),
    opt('map', say('tacMap', w('map')), tac.maps, MAP_TEXT, tac.map),
    { key: 'difficulty', label: w('difficulty'), values: TAC_LEVELS.map((id) => ({ id, label: say(LEVEL_TEXT[id], w(id)) })), value: tac.difficulty },
  ]
  const paints = gold && tac.gold ? paintPicker(T, gold) : null
  const fav = roster.some((r) => r.id === tac.fav) ? tac.fav : tac.loadout.main || roster[0].id
  return {
    sides: tac.mode !== 'bomb' ? [] : [
      { id: 'attack', name: say('tacAttack', 'Attack'), color: us.color, emblem: 'bolt' },
      { id: 'defend', name: say('tacDefend', 'Defence'), color: us.color, emblem: 'shield' },
    ],
    side: tac.side,
    options,
    roster,
    current: fav,
    statsLabels: { damage: say('tacStatDmg', w('damage')), rate: say('tacStatRate', w('rate')), mag: say('tacStatMag', w('ammo')), price: say('tacPrice', 'Price') },
    statsMax: { damage: 120, rate: 14, mag: 40, price: 5000 },
    statsUnits: { price: say('tacMoney', '$') },
    rosterLabel: say('tacWeapon', 'Weapon'),
    button: say('tacGo', w('toBattle')),
    paints,
    // The choice into the theme; reload: the world of another map or mode is built by a new page.
    choose(st) {
      const s = isObj(st) ? st : {}, o = isObj(s.options) ? s.options : {}
      if (SIDES.includes(s.side)) tac.side = s.side
      if (TAC_LEVELS.includes(o.difficulty)) tac.difficulty = o.difficulty
      if (roster.some((r) => r.id === s.roster)) tac.fav = s.roster
      // the paint in use (a paint only looked at is not bought by the start)
      if (paints) { tac.paint = gold.paint; paints.tap(gold.paint) }
      const map = tac.maps.includes(o.map) ? o.map : tac.map
      const mode = TAC_MODES.includes(o.mode) ? o.mode : tac.mode
      const pick = { sig: tac.sig || tacSig(T), map, mode, side: tac.side, difficulty: tac.difficulty, fav: tac.fav || null }
      return { reload: map !== tac.map || mode !== tac.mode, pick }
    },
  }
}

// The paint strip of the lobby: what is looked at, what is owned, what the button buys.
function paintPicker(T, gold) {
  const tac = T.tac
  let view = gold.paint
  const state = () => {
    const p = TAC_PAINTS.find((q) => q.id === view) || TAC_PAINTS[0], have = gold.gold
    const st = gold.owns(p.id) ? 'on' : have >= p.price ? 'buy' : 'need'
    return { view: p.id, state: st, price: p.price, need: st === 'need' ? p.price - have : 0, gold: have }
  }
  return {
    list: TAC_PAINTS.map((p) => ({ id: p.id, name: paintName(p.id, T.lang), price: p.price, swatch: p.swatch })),
    get view() { return view },
    get gold() { return gold.gold },
    owns: (id) => gold.owns(id),
    state,
    tap(id) {
      if (!TAC_PAINTS.some((p) => p.id === id)) return state()
      view = id
      if (gold.owns(id)) { gold.pick(id); tac.paint = gold.paint }
      return state()
    },
    buy() {
      if (gold.owns(view)) return { ok: true, why: 'own', price: 0, have: gold.gold }
      const r = gold.pick(view)
      if (r.ok) tac.paint = gold.paint
      return r
    },
  }
}

// What the lobby memory of golem-title.js must hold for this page: the built map and mode (a stale memory would
// show another map than the one on screen and reload again at the start).
export function tacLobbyMemo(memo, T) {
  const m = isObj(memo) ? memo : {}
  const out = { ...(isObj(m.options) ? m.options : {}), map: T.tac.map, mode: T.tac.mode }
  // the paint is no tile any more (the strip of genre-fps-tac-menu.js): an old memory of it goes
  delete out.paint
  return { ...m, options: out }
}
