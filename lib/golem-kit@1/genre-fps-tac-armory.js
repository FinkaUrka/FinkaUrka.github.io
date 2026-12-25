/*
 * genre-fps-tac-armory.js: the free weapon pick of tdm and hold on the tactical map. The same window as the shop of the
 * rounds (genre-fps-tac-buy.js) with no money and no prices: guns only, a click takes the gun at once.
 *
 *   const A = makeArmory(T, L, sim, { G, SND, canvas })   // null without tactical or in bomb
 *   A.open()     after every respawn of the hero (and on B while the hero stands at the base)
 *   A.feel(e)    heroBack opens the window; A.sync(dt); A.input(I, inp); A.reset()
 *
 * The pick goes through sim.team.pick(id): the free pistol plus the chosen gun; the favourite of the lobby (T.tac.fav)
 * follows the last pick, so the next match starts with it.
 */
import { makeBuyMenu } from './genre-fps-tac-buy.js'
import { makeShop } from './genre-fps-tac-shop.js'

const SHOW = 8 // seconds the window waits after a respawn

export function makeArmory(T, L, sim, o = {}) {
  const tm = sim.team
  if (!T.tac || T.tac.mode === 'bomb' || !tm || typeof tm.pick !== 'function') return null
  const base = makeShop(T), X = T.texts
  let have = T.tac.fav || T.tac.loadout.main
  const wallet = () => ({ money: 0, side: T.tac.loadout.side, main: have, armor: 0, helmet: false, nades: 0, kit: false })
  const shop = {
    goods: base.goods, cols: base.cols, gun: base.gun,
    price: () => 0,
    // guns only: the gear column stays dim
    can: (w, id) => { const it = base.goods.find((g) => g.id === id); return !it || it.kind !== 'gun' ? 'side' : id === have || id === T.tac.loadout.side ? 'have' : '' },
  }
  const take = (id) => { const it = base.goods.find((g) => g.id === id); if (!it || it.kind !== 'gun' || it.cls === 'pistol' && id === T.tac.loadout.side) return { ok: false, why: 'side' }; have = id; T.tac.fav = id; tm.pick(id); return { ok: true } }
  const free = { shop, get wallet() { return wallet() }, buy: (id) => { const r = take(id); if (r.ok) setTimeout(() => menu.close(true), 120); return r }, quick: () => (take(have).ok ? [have] : []) }
  const menu = makeBuyMenu(T, L, { S: sim.S, get team() { return free } }, { ...o, title: X.tacArmory, free: true })
  let t = 0
  const snap = () => ({ money: 0, side: T.tac.side, phase: 'live', time: 0, can: { buy: t > 0 } })
  return {
    menu,
    open() { t = SHOW; menu.open(); menu.sync(snap(), 0) },
    close(byHand) { t = 0; menu.close(byHand) },
    get isOpen() { return menu.isOpen },
    feel(e) { if (e.type === 'heroBack') this.open() },
    input(I, inp) {
      if (!menu.isOpen) return
      // An open window takes the fire, the jump and the slots; Space takes the favourite, B closes.
      if (I.pressed('buy')) { this.close(true); return }
      if (I.pressed('jump')) { menu.quick(); this.close(true) }
      inp.fire = false; inp.jump = false; inp.nade = false; inp.aim = false; inp.slot = undefined
    },
    sync(dt) { if (t > 0) { t -= dt; if (t <= 0) menu.close(false) } menu.sync(snap(), dt) },
    reset() { have = T.tac.fav || T.tac.loadout.main; t = 0; menu.close(false) },
  }
}
