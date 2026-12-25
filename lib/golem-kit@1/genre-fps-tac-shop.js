/*
 * genre-fps-tac-shop.js: money, the shop and the loadout of the tactical mode (genre-fps-tac.js). No three, no DOM.
 *
 *   const shop = makeShop(T)                 // T: the normalized theme with T.tac
 *   shop.goods                               // [{ id, kind: 'gun' | 'gear', col 0..4, cls, slot, name, price }]
 *   shop.cols                                // five column titles: pistols, SMGs, rifles, heavy, gear
 *   shop.fresh()                             // a wallet: { money, side, main, armor, helmet, nades, kit }
 *   shop.price(w, id)                        // what the item costs this wallet now
 *   shop.can(w, id, role)                    // '' or why not: 'none' 'have' 'full' 'side' 'money'
 *   shop.buy(w, id, role)                    // { ok, why, id, price }
 *   shop.quick(w, role)                      // the best set for the money -> ids bought
 *   shop.pay(w, n)                           // add money up to money.max -> what was really added
 *   shop.carry(w, alive)                     // between rounds: a survivor keeps everything, a fallen one only the pistol
 *   shop.botBuy(w, o)                        // o: { role, job, lost, sniper, R } -> ids bought (rules of the bots)
 *   shop.guns(w)                             // ids of the guns in the hands: [side] or [side, main]
 *
 * role: 'attack' | 'defend'. Items: every weapon of T.weapons (slot 'side' or 'main'; a second main replaces the first),
 * 'armor' (100 points), 'helmet' (armor with a helmet: the price of the missing armor is added), 'grenade' (up to 2),
 * 'kit' (defence only). gunPlay(g) tells how a bot plays a gun, TAC_SKILL holds the three levels of the bots.
 */
export const ARMOR_FULL = 100, NADE_MAX = 2
// Share of body damage the armor takes while it lasts; the head multiplier under a helmet.
export const ARMOR_SOAK = 0.45, HELMET_HEAD = 1.4
const COL = { pistol: 0, smg: 1, rifle: 2, shotgun: 3, sniper: 3 }

// How a bot plays a gun of a class. bn: shots in a burst [from, to]; every: pause between bursts (s); keep: fight
// distance (m); wind: aim time before the first shot (s); err: factor of the aim error; sight: how far it sees (m).
const PLAY = {
  pistol: { bn: [2, 3], every: 0.55, keep: 10, wind: 0.42, err: 1.1, sight: 40, hold: 'pistol' },
  smg: { bn: [4, 6], every: 0.6, keep: 8, wind: 0.4, err: 1.25, sight: 40, hold: 'rifle' },
  rifle: { bn: [3, 5], every: 0.8, keep: 14, wind: 0.5, err: 1, sight: 46, hold: 'rifle' },
  shotgun: { bn: [1, 1], every: 0.85, keep: 5, wind: 0.42, err: 1.6, sight: 36, hold: 'rifle' },
  sniper: { bn: [1, 1], every: 1.15, keep: 26, wind: 0.8, err: 0.5, sight: 62, hold: 'rifle' },
}
export const gunPlay = (g) => PLAY[g.cls] || PLAY.rifle

// Levels of the bots. rx: reaction delay (s); err: aim error (rad); burst: shots added to a burst; head: share of
// bursts aimed at the head; rotate: delay before a defender leaves its site to help (s); nade: share of entries with
// a grenade; dmg: factor of the damage of its bullets (the bots were made weaker for the hero, the level gives it back); hear: factor of the hearing distance; plans: attack plans the level may choose.
export const TAC_SKILL = {
  easy: { dmg: 0.8, rx: 0.6, err: 0.06, burst: 2, head: 0.04, rotate: 8, nade: 0, hear: 0.6, save: false, plans: ['rush', 'slow'] },
  normal: { dmg: 1, rx: 0.38, err: 0.035, burst: 0, head: 0.12, rotate: 4, nade: 0.3, hear: 1, save: true, plans: ['rush', 'split', 'slow'] },
  hard: { dmg: 1.5, rx: 0.22, err: 0.018, burst: -1, head: 0.25, rotate: 3, nade: 1, hear: 1.2, save: true, plans: ['rush', 'split', 'slow', 'fake'] },
}

export function makeShop(T) {
  const tac = T.tac, M = tac.money, G = tac.gear, X = T.texts
  const start = tac.loadout.side
  const gun = new Map(T.weapons.map((g) => [g.id, g]))
  const goods = T.weapons.map((g) => ({ id: g.id, kind: 'gun', col: COL[g.cls] ?? 2, cls: g.cls, slot: g.slot, name: g.name, price: g.price }))
  goods.push(
    { id: 'armor', kind: 'gear', col: 4, name: X.tacArmor, price: G.armor },
    { id: 'helmet', kind: 'gear', col: 4, name: X.tacHelmet, price: G.armor + G.helmet },
    { id: 'grenade', kind: 'gear', col: 4, name: X.tacNade, price: G.grenade },
    { id: 'kit', kind: 'gear', col: 4, name: X.tacKit, price: G.kit },
  )
  const item = new Map(goods.map((g) => [g.id, g]))
  const fresh = () => ({ money: M.start, side: start, main: null, armor: 0, helmet: false, nades: 0, kit: false })

  function price(w, id) {
    if (id === 'helmet') return (w.armor >= ARMOR_FULL ? 0 : G.armor) + G.helmet
    const it = item.get(id)
    return it ? it.price : 0
  }
  function can(w, id, role) {
    const it = item.get(id)
    if (!it) return 'none'
    if (it.kind === 'gun' && w[it.slot] === id) return 'have'
    if (id === 'armor' && w.armor >= ARMOR_FULL) return 'have'
    if (id === 'helmet' && w.helmet && w.armor >= ARMOR_FULL) return 'have'
    if (id === 'grenade' && w.nades >= NADE_MAX) return 'full'
    if (id === 'kit') { if (role !== 'defend') return 'side'; if (w.kit) return 'have' }
    return price(w, id) > w.money ? 'money' : ''
  }
  function buy(w, id, role) {
    const why = can(w, id, role)
    if (why) return { ok: false, why, id, price: price(w, id) }
    const it = item.get(id), p = price(w, id)
    w.money -= p
    if (it.kind === 'gun') w[it.slot] = id
    else if (id === 'armor') w.armor = ARMOR_FULL
    else if (id === 'helmet') { w.armor = ARMOR_FULL; w.helmet = true }
    else if (id === 'grenade') w.nades++
    else if (id === 'kit') w.kit = true
    return { ok: true, why: '', id, price: p }
  }
  const pay = (w, n) => { const was = w.money; w.money = Math.min(M.max, w.money + Math.max(0, Math.round(n))); return w.money - was }
  function carry(w, alive) {
    if (alive) return w
    w.main = null; w.side = start; w.armor = 0; w.helmet = false; w.nades = 0; w.kit = false
    return w
  }
  const guns = (w) => (w.main ? [w.side, w.main] : [w.side])

  // The dearest gun of the classes that fits the money; null: none.
  function best(classes, money) {
    let out = null
    for (const g of T.weapons) if (classes.includes(g.cls) && g.price > 0 && g.price <= money && (!out || g.price > out.price)) out = g
    return out
  }
  const worth = (id) => (id && gun.get(id) ? gun.get(id).price : 0)
  // Try the ids in order; the ones bought go to out.
  function take(w, ids, role, out) { for (const id of ids) if (id && buy(w, id, role).ok) out.push(id) }

  // The quick buy of the player: a rifle (else an SMG or a shotgun) that leaves money for the armor, then the armor,
  // the helmet, the kit on defence and one grenade.
  function quick(w, role) {
    const out = []
    const needArmor = w.armor < ARMOR_FULL ? G.armor : 0
    // the favourite gun of the lobby (T.tac.fav) first, when it fits with the armor
    const fav = T.tac && T.tac.fav ? T.weapons.find((x) => x.id === T.tac.fav && x.slot === 'main') : null
    const g = (fav && fav.price <= w.money - needArmor ? fav : null) || best(['rifle'], w.money - needArmor) || best(['smg', 'rifle'], w.money - needArmor) || best(['smg', 'shotgun'], w.money)
    if (g && g.price > worth(w.main)) take(w, [g.id], role, out)
    take(w, ['armor', 'helmet', role === 'defend' ? 'kit' : '', w.nades < 1 ? 'grenade' : ''], role, out)
    return out
  }

  // Bots. Enough for a rifle with armor: the full buy by the job (one sniper per side on a long lane, the entry takes
  // an SMG or a shotgun when short). After a lost round with little money: saving (the pistol, sometimes armor).
  // In between: an SMG or a shotgun with armor. The support buys a grenade, a defender with spare money the kit.
  function botBuy(w, o) {
    const out = [], R = o.R || Math.random, role = o.role
    const rifle = best(['rifle'], 1e9), cheap = T.weapons.filter((g) => g.cls === 'rifle' && g.price > 0).sort((a, b) => a.price - b.price)[0]
    const full = !!cheap && w.money >= cheap.price + (w.armor < ARMOR_FULL ? G.armor : 0)
    if (full || worth(w.main) >= (cheap ? cheap.price : 1e9)) {
      let g = null
      if (o.sniper) g = best(['sniper'], w.money - G.armor)
      if (!g && o.job === 'entry' && rifle && w.money < rifle.price + G.armor + G.helmet) g = best(['smg', 'shotgun'], w.money - G.armor - G.helmet)
      if (!g) g = best(['rifle'], w.money - (w.armor < ARMOR_FULL ? G.armor : 0))
      if (g && g.price > worth(w.main)) take(w, [g.id], role, out)
      take(w, ['armor', 'helmet'], role, out)
      if (o.job === 'support' || R() < 0.25) take(w, ['grenade'], role, out)
      if (role === 'defend' && w.money >= G.kit + 400) take(w, ['kit'], role, out)
      return out
    }
    if (o.lost && w.money < 2000) { if (R() < 0.35) take(w, ['armor'], role, out); return out }
    const g = w.main ? null : best(['smg', 'shotgun'], w.money - (w.armor < ARMOR_FULL ? G.armor : 0))
    if (g) take(w, [g.id], role, out)
    take(w, ['armor'], role, out)
    if (!w.main && w.money >= 600 && R() < 0.4) { const p = best(['pistol'], w.money); if (p) take(w, [p.id], role, out) }
    if (o.job === 'support' && w.main) take(w, ['grenade'], role, out)
    return out
  }

  return { goods, cols: [X.tacPistols, X.tacSmgs, X.tacRifles, X.tacHeavy, X.tacGear], gun: (id) => gun.get(id) || null, fresh, price, can, buy, quick, pay, carry, botBuy, guns, start }
}
