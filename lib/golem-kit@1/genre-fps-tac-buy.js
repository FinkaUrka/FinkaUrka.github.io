/*
 * genre-fps-tac-buy.js: the shop window of the tactical team mode of the first-person shooter (the rounds live in
 * genre-fps-tac.js, the goods and the prices in genre-fps-tac-shop.js).
 *
 *   const buy = makeBuyMenu(T, L, sim, { G, SND, canvas })
 *   buy.open(); buy.close(byHand); buy.toggle(); buy.isOpen; buy.quick(); buy.sync(snap)   // snap: sim.team.snap()
 *   o.title: another caption, o.free: no money and no prices (the free pick of tdm and hold, genre-fps-tac-armory.js)
 *
 * Five columns: pistols, SMGs, rifles, heavy, gear. A card is the name and the price. No money: the price is red and
 * the card is dim. Owned: a tick and a frame. A click or a tap buys. The footer shows the bars of the card under the
 * pointer (damage, rate, magazine), the quick buy and the close button. On a computer the mouse is let go while the
 * window is open and taken back when the player closes it by a key or a button. The window is marked golem-ui: a
 * click on it does not fire. It closes by itself when the shop time is over (snap.can.buy false).
 */

const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')

export function makeBuyMenu(T, L, sim, o = {}) {
  const tm = sim.team, shop = tm.shop, X = T.texts, look = L.look || {}, P = L.palette, SND = o.SND, G = o.G || globalThis.Golem
  const doc = document, touch = !!(G && G.isTouch), money = (n) => X.tacMoney + ' ' + n
  const st = doc.createElement('style')
  st.textContent = `
.gtb{position:fixed;inset:0;z-index:9320;display:none;align-items:center;justify-content:center;background:rgba(6,8,14,.42);font-family:${look.font};font-weight:${look.weight};color:#fff}
.gtb.on{display:flex}
.gtb-win{width:min(980px,calc(100vw - 16px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px)));max-height:calc(100vh - 12px);overflow:auto;background:rgba(14,16,26,.95);border-radius:14px;padding:10px 12px;box-shadow:0 10px 40px rgba(0,0,0,.5);text-shadow:0 1px 2px #000}
.gtb-head{display:flex;align-items:baseline;gap:14px;margin-bottom:6px}
.gtb-head b{font-size:20px;color:${P.accent}}
.gtb-head i{font-style:normal;opacity:.85;font-variant-numeric:tabular-nums}
.gtb-head em{font-style:normal;font-size:13px;color:${P.danger};opacity:0;transition:opacity .2s}
.gtb-head em.on{opacity:1}
.gtb-head span{margin-left:auto;font-size:20px;color:#8be28b;font-variant-numeric:tabular-nums}
.gtb-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.gtb-col h4{margin:0 0 4px;font-size:12px;opacity:.7;font-weight:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gtb-card{display:flex;flex-direction:column;justify-content:center;min-height:46px;margin-bottom:6px;padding:3px 8px;border-radius:10px;background:rgba(255,255,255,.09);cursor:pointer;border:1.5px solid transparent;transition:background .12s}
.gtb-card:hover{background:rgba(255,255,255,.18)}
.gtb-card b{font-size:14px;font-weight:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gtb-card i{font-style:normal;font-size:13px;color:#8be28b;font-variant-numeric:tabular-nums}
.gtb-card.no{opacity:.55}
.gtb-card.no i{color:${P.danger}}
.gtb-card.have{border-color:${P.accent};background:rgba(255,255,255,.16)}
.gtb-card.have i{color:#fff}
.gtb-card.off{opacity:.28;cursor:default}
.gtb-card.bad{background:rgba(255,60,60,.35)}
.gtb-foot{display:flex;align-items:center;gap:14px;margin-top:2px;flex-wrap:wrap}
.gtb-stat{display:flex;align-items:center;gap:6px;font-size:12px;opacity:.9;font-variant-numeric:tabular-nums}
.gtb-stat u{display:block;width:74px;height:6px;border-radius:4px;background:rgba(255,255,255,.16);overflow:hidden;text-decoration:none}
.gtb-stat u s{display:block;height:100%;width:0;background:${P.accent};text-decoration:none}
.gtb-gap{flex:1}
.gtb-btn{min-height:44px;padding:0 16px;border-radius:10px;background:${P.accent};color:#14121e;text-shadow:none;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:15px;white-space:nowrap}
.gtb-btn.ghost{background:rgba(255,255,255,.14);color:#fff}
.gtb-btn kbd{font:inherit;font-size:12px;padding:1px 6px;border-radius:6px;background:rgba(0,0,0,.25)}
html.golem-touch-on .gtb-btn kbd{display:none}
@media (max-height:500px){.gtb-win{padding:6px 10px}.gtb-head{margin-bottom:2px}.gtb-head b,.gtb-head span{font-size:17px}.gtb-card{min-height:44px;margin-bottom:4px}.gtb-card b{font-size:13px}.gtb-card i{font-size:12px}.gtb-col h4{font-size:11px;margin-bottom:2px}.gtb-grid{gap:6px}.gtb-stat u{width:48px}.gtb-foot{gap:8px}}
@media (max-width:620px){.gtb-stat{display:none}.gtb-card{padding:3px 5px}.gtb-card b{font-size:12px;white-space:normal;line-height:1.05}.gtb-grid{gap:4px}}`
  doc.head.appendChild(st)
  const mk = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e }
  const root = mk('div', 'gtb golem-ui', doc.body), win = mk('div', 'gtb-win', root)
  const head = mk('div', 'gtb-head', win), hTitle = mk('b', '', head, o.title || X.tacShop), hTime = mk('i', '', head), hNote = mk('em', '', head, X.tacNoMoney), hMoney = mk('span', '', head)
  const grid = mk('div', 'gtb-grid', win), cards = []
  shop.cols.forEach((name, c) => {
    const col = mk('div', 'gtb-col', grid)
    mk('h4', '', col, name)
    for (const it of shop.goods) {
      if (it.col !== c) continue
      const el = mk('div', 'gtb-card', col), nm = mk('b', '', el, it.name), pr = mk('i', '', el)
      const card = { it, el, nm, pr, key: '' }
      el.addEventListener('pointerenter', () => stats(it))
      el.addEventListener('click', (e) => { e.preventDefault(); stats(it); buyOne(card) })
      cards.push(card)
    }
  })
  const foot = mk('div', 'gtb-foot', win)
  const stat = (label) => { const d = mk('div', 'gtb-stat', foot); mk('span', '', d, label); const bar = mk('s', '', mk('u', '', d)); const n = mk('span', '', d); return { d, bar, n } }
  const sDmg = stat(X.tacStatDmg), sRate = stat(X.tacStatRate), sMag = stat(X.tacStatMag)
  sMag.bar.parentNode.style.display = 'none'
  mk('div', 'gtb-gap', foot)
  const bQuick = mk('div', 'gtb-btn', foot, X.tacQuick), bClose = mk('div', 'gtb-btn ghost', foot, X.tacClose)
  mk('kbd', '', bQuick, 'Space'); mk('kbd', '', bClose, 'B')
  bQuick.addEventListener('click', (e) => { e.preventDefault(); quick() })
  bClose.addEventListener('click', (e) => { e.preventDefault(); close(true) })
  root.addEventListener('click', (e) => { if (e.target === root) close(true) })

  let isOpen = false, noteT = 0, last = null, shown = null
  // The bars of a gun: damage of one shot (all pellets), shots a second, the magazine.
  function stats(it) {
    const g = it && it.kind === 'gun' ? shop.gun(it.id) : null
    shown = it
    for (const s of [sDmg, sRate, sMag]) s.d.style.visibility = g ? 'visible' : 'hidden'
    if (!g) return
    const dmg = g.dmg * (g.pellets || 1)
    sDmg.bar.style.width = Math.min(100, dmg / 1.2).toFixed(0) + '%'; sDmg.n.textContent = String(Math.round(dmg))
    sRate.bar.style.width = Math.min(100, g.rate * 8).toFixed(0) + '%'; sRate.n.textContent = String(Math.round(g.rate * 10) / 10)
    sMag.n.textContent = String(g.mag)
  }
  // The wallet as the shop sees it now: the armor and the grenades of the living hero.
  function wallet() { const H = sim.S.hero; return { ...tm.wallet, armor: Math.round(H.armor), nades: H.nades } }
  function paint(s) {
    const w = wallet(), role = s.side
    for (const c of cards) {
      const why = shop.can(w, c.it.id, role), price = shop.price(w, c.it.id), key = why + '|' + price
      if (key === c.key) continue
      c.key = key
      c.el.classList.toggle('no', why === 'money'); c.el.classList.toggle('have', why === 'have' || why === 'full'); c.el.classList.toggle('off', why === 'side')
      c.pr.textContent = why === 'have' || why === 'full' ? '✓' : why === 'side' ? '' : o.free ? '' : money(price)
    }
    hMoney.textContent = o.free ? '' : money(s.money)
    hTime.textContent = s.phase === 'buy' ? mmss(s.time) : ''
  }
  function note() { hNote.classList.add('on'); noteT = 1.4 }
  function buyOne(card) {
    const r = tm.buy(card.it.id)
    if (r.ok) { if (SND) SND.play('coin'); return }
    if (r.why === 'money') note()
    if (r.why === 'money' || r.why === 'time') { card.el.classList.add('bad'); setTimeout(() => card.el.classList.remove('bad'), 260); if (SND) SND.play('deny') }
  }
  function quick() {
    const got = tm.quick()
    if (SND) SND.play(got.length ? 'coin' : 'deny')
    if (!got.length && tm.wallet.money < 1000) note()
    return got
  }
  // The mouse comes back to the game only from a key or a button of the player: a request without a gesture fails.
  function relock() {
    const cv = o.canvas
    if (touch || !cv || !cv.requestPointerLock || doc.pointerLockElement) return
    try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}) } catch (_) {}
  }
  function open() {
    if (isOpen) return
    isOpen = true; root.classList.add('on'); cards.forEach((c) => { c.key = '' })
    if (!shown) stats(shop.goods.find((g) => g.cls === 'rifle') || shop.goods[0])
    if (doc.pointerLockElement && doc.exitPointerLock) doc.exitPointerLock()
    if (SND) SND.play('click', { vol: 0.5 })
    if (last) paint(last)
  }
  function close(byHand) {
    if (!isOpen) return
    isOpen = false; root.classList.remove('on'); hNote.classList.remove('on')
    if (byHand) relock()
  }
  return {
    open, close, quick,
    toggle() { if (isOpen) close(true); else open() },
    get isOpen() { return isOpen },
    sync(s, dt = 0) {
      last = s
      if (!isOpen) return
      if (!s.can.buy) { close(false); return }
      if (noteT > 0 && (noteT -= dt) <= 0) hNote.classList.remove('on')
      paint(s)
    },
  }
}
