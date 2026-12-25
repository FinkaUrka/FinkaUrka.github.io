/*
 * genre-fps-tac-look.js: the tactical team mode on the screen and in the scene (rounds with a charge, the theme
 * field tactical with mode 'bomb'; the rounds live in genre-fps-tac.js). For every other game makeTacLook gives null
 * and genre-fps.js takes genre-fps-team-look.js as before. The same shape as makeTeamLook: feel, sync, show, reset,
 * endDelay, scoreLine, plus input(I, inp) for the keys of the mode.
 *
 *   Screen: the round bar at the top (circles of the living fighters of both sides, the score of rounds, the time,
 *   the number of the round), a line of the charge under it (who carries it, where it lies, the timer after the
 *   plant), a radio line of the allies, the money and the shop key in the health plate, the weapon slots at the
 *   bottom, a ring of the plant or the defuse round the crosshair, a hint of the action, marks of the sites and of
 *   the charge over the picture, the feed of the fallen (team-feed-hud.js), the table on Tab, the line of a fallen
 *   hero that watches an ally, the shop window (genre-fps-tac-buy.js).
 *   Scene: the charge on the ground with a lamp that blinks and beeps faster to the end of the fuse, names over the
 *   allies, a pistol or a long gun in the hands of the bots by what they bought.
 *   Keys: E (use) holds the action, B (buy) opens and closes the shop, Space in the shop is the quick buy and for a
 *   fallen hero the next ally. Phone: the action button shows up only inside a site with the charge or at a planted
 *   charge, the shop button only while the shop works.
 * Events of the rounds come from genre-fps-tac.js through genre-fps-sim.js; feel(e) answers true for the ones it took.
 */
import { makeFeedHud } from './team-feed-hud.js'
import { makeBuyMenu } from './genre-fps-tac-buy.js'
import { makeTacBoard, tacBest } from './genre-fps-tac-board.js'

const SEC_BOARD = 0.5, SAY_SEC = 3.2, RING = 201
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')

export function makeTacLook(L, T, sim, hud, o = {}) {
  const tm = sim.team
  if (!tm || !tm.noDrops || !T.tac) return null
  const THREE = L.THREE, P = L.palette, X = T.texts, look = L.look || {}, G = o.G || globalThis.Golem, SND = o.SND, J = L.juice, view = o.view
  const US = T.teams.us.color, THEM = T.teams.them.color, touch = !!(G && G.isTouch), size = T.tac.team
  const ink = look.night ? 'rgba(6,4,18,.7)' : 'rgba(18,14,30,.58)', gold = P.gold || '#ffd23a'
  const teams = [T.teams.us.name, T.teams.them.name]
  const safeT = 'env(safe-area-inset-top,0px)', safeB = 'env(safe-area-inset-bottom,0px)', safeR = 'env(safe-area-inset-right,0px)'
  // The feed sits at the top right beside the pause button; under fingers it is lower than the round bar and short.
  const feed = makeFeedHud({ font: look.font, weight: look.weight, night: look.night, us: US, them: THEM, accent: P.accent, gold, danger: P.danger },
    { top: `calc(${touch ? 50 : 10}px + ${safeT})`, right: `calc(70px + ${safeR})` })
  const shop = makeBuyMenu(T, L, sim, { G, SND, canvas: L.renderer.domElement })

  const doc = document
  const board = makeTacBoard(doc, T, { colors: [US, THEM], teams })
  const st = doc.createElement('style')
  st.textContent = `
.gtc{position:fixed;inset:0;pointer-events:none;z-index:9301;font-family:${look.font};font-weight:${look.weight};color:#fff;text-shadow:0 1px 2px #000;-webkit-user-select:none;user-select:none}
.gtc.off{display:none}
.gtc-top{position:absolute;left:50%;transform:translateX(-50%);top:calc(8px + ${safeT});display:flex;align-items:center;gap:10px;background:${ink};border-radius:12px;padding:5px 12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.gtc-side{display:flex;flex-direction:column;gap:3px}
.gtc-side.us{align-items:flex-end;color:${US}}
.gtc-side.them{align-items:flex-start;color:${THEM}}
.gtc-side small{font-size:11px;max-width:120px;overflow:hidden;text-overflow:ellipsis;color:#fff;opacity:.92}
.gtc-dots{display:flex;gap:4px}
.gtc-dots i{width:12px;height:12px;border-radius:50%;box-sizing:border-box;border:2px solid currentColor;background:currentColor}
.gtc-dots i.out{background:transparent;opacity:.5}
.gtc-sc{font-size:26px;line-height:1;min-width:18px;text-align:center}
.gtc-mid{display:flex;flex-direction:column;align-items:center;min-width:74px;padding:0 8px;border-left:1px solid rgba(255,255,255,.18);border-right:1px solid rgba(255,255,255,.18)}
.gtc-mid b{font-size:22px;line-height:1.05}
.gtc-mid small{font-size:11px;opacity:.85}
.gtc-top.hot .gtc-mid b{color:${P.danger}}
.gtc-tab{pointer-events:auto;font-size:15px;padding:6px 8px;margin:-4px -8px -4px -4px;cursor:pointer;display:none}
html.golem-touch-on .gtc-tab{display:block}
.gtc-radio{position:absolute;left:calc(14px + env(safe-area-inset-left,0px));top:42%;transform:translateY(-50%);display:none;flex-direction:column;gap:6px;background:${ink};border-radius:14px;padding:10px 12px;font-size:15px;pointer-events:auto;min-width:190px}
.gtc-radio.on{display:flex}
.gtc-radio b{font-size:12px;opacity:.75;text-transform:uppercase;letter-spacing:.06em}
.gtc-radio div{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.1);cursor:pointer;white-space:nowrap}
.gtc-rbtn{pointer-events:auto;font-size:12px;padding:6px 9px;margin:-4px 0;border-radius:8px;background:rgba(255,255,255,.16);cursor:pointer;display:none}
html.golem-touch-on .gtc-rbtn{display:block}
.gtc-rbtn.off{visibility:hidden}
@media (max-height:500px){.gtc-radio{font-size:13px;padding:8px 10px;min-width:160px}.gtc-radio div{padding:9px 10px}}
html.golem-touch-on .gtc-radio{left:50%;top:58%;transform:translate(-50%,-50%)}
.gtc-state{position:absolute;left:50%;transform:translateX(-50%);top:calc(62px + ${safeT});font-size:15px;background:${ink};border-radius:10px;padding:3px 12px;white-space:nowrap;display:none;font-variant-numeric:tabular-nums}
.gtc-state.on{display:block}
.gtc-state.gold{color:${gold}}
.gtc-state.hot{color:#ffe1e1;box-shadow:inset 0 0 0 1.5px ${P.danger}}
.gtc-say{position:absolute;left:50%;transform:translateX(-50%);top:calc(92px + ${safeT});font-size:14px;white-space:nowrap;opacity:0;transition:opacity .3s}
.gtc-say.on{opacity:.95}
.gtc-say b{color:${US};font-weight:inherit;margin-right:6px}
.gtc-ring{position:absolute;left:50%;top:50%;width:84px;margin:-42px 0 0 -42px;text-align:center;display:none}
.gtc-ring.on{display:block}
.gtc-ring svg{display:block;width:84px;height:84px;transform:rotate(-90deg)}
.gtc-ring circle{fill:none;stroke-width:6}
.gtc-ring .bg{stroke:rgba(0,0,0,.5)}
.gtc-ring .fg{stroke:${P.accent};stroke-linecap:round;stroke-dasharray:${RING};stroke-dashoffset:${RING}}
.gtc-ring span{display:block;margin:4px -80px 0;font-size:15px}
.gtc-hint{position:absolute;left:50%;transform:translateX(-50%);top:68%;font-size:16px;background:${ink};border-radius:12px;padding:6px 14px;white-space:nowrap;display:none;align-items:center}
.gtc-hint.on{display:flex}
.gtc-hint.tap{pointer-events:auto;min-height:44px;cursor:pointer;box-shadow:inset 0 0 0 1.5px ${P.accent}}
.gtc kbd,.gtc-money kbd{font:inherit;font-size:.85em;padding:1px 7px;margin-right:7px;border-radius:6px;background:rgba(255,255,255,.22)}
html.golem-touch-on .gtc kbd,html.golem-touch-on .gtc-money kbd{display:none}
.gtc-slots{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(14px + ${safeB});display:flex;gap:6px;font-size:13px}
.gtc-slots div{background:${ink};border-radius:10px;padding:4px 9px;white-space:nowrap;opacity:.8}
.gtc-slots div.cur{opacity:1;box-shadow:inset 0 0 0 1.5px ${P.accent}}
.gtc-slots div.none{display:none}
html.golem-touch-on .gtc-slots{bottom:auto;top:calc(8px + ${safeT});left:auto;right:calc(70px + ${safeR});transform:none;font-size:11px;gap:4px}
html.golem-touch-on .gtc-slots div{padding:3px 6px}
html.golem-touch-on .gtc-slots div.gun{display:none}
.gtc-money{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:17px;color:#8be28b;font-variant-numeric:tabular-nums;white-space:nowrap}
.gtc-money>span{pointer-events:auto;cursor:pointer;font-size:12px;color:#fff;background:rgba(255,255,255,.18);border-radius:8px;padding:3px 8px;visibility:hidden}
.gtc-money>span.on{visibility:visible}
html.golem-touch-on .gtc-money>span{padding:8px 10px;margin:-4px 0}
.gtc-use{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(20px + ${safeB});min-width:150px;height:56px;padding:0 20px;box-sizing:border-box;border-radius:28px;background:${P.accent};color:#14121e;text-shadow:none;font-size:16px;display:none;align-items:center;justify-content:center;pointer-events:auto;white-space:nowrap;touch-action:none}
.gtc-use.on{display:flex}
.gtc-use.held{filter:brightness(1.25)}
.gtc-spec{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(60px + ${safeB});font-size:16px;background:${ink};border-radius:12px;padding:6px 14px;white-space:nowrap;display:none;align-items:center;gap:10px;pointer-events:auto;cursor:pointer}
.gtc-spec.on{display:flex}
.gtc-spec small{font-size:12px;opacity:.8}
html.gtc-dead .gfp-vit,html.gtc-dead .gfp-gun,html.gtc-dead .gfp-dir,html.gtc-dead .gtc-slots,html.gtc-dead .golem-stick,html.gtc-dead .golem-tbtn{visibility:hidden}
.gtc-mk{position:absolute;left:0;top:0;margin:-13px 0 0 -13px;width:26px;height:26px;border-radius:7px;display:none;place-items:center;font-size:14px;background:rgba(18,14,30,.5);box-shadow:inset 0 0 0 1.5px ${gold};color:${gold};opacity:.85}
.gtc-mk.on{display:grid}
.gtc-mk small{position:absolute;top:27px;left:50%;transform:translateX(-50%);font-size:11px;color:#fff;white-space:nowrap}
.gtc-mk.hot{box-shadow:inset 0 0 0 2px #fff;color:#fff;background:${P.danger};opacity:1}
@media (max-height:500px){.gtc-sc{font-size:22px}.gtc-mid b{font-size:19px}.gtc-top{padding:3px 10px;gap:8px}.gtc-state{top:calc(52px + ${safeT});font-size:13px}.gtc-say{top:calc(78px + ${safeT});font-size:12px}.gtc-side small{display:none}}
@media (max-aspect-ratio:4/5){
html.golem-touch-on .gtc-top{top:calc(10px + ${safeT});left:calc(14px + env(safe-area-inset-left,0px));transform:none;gap:6px;padding:3px 8px}
html.golem-touch-on .gtc-dots i{width:9px;height:9px}
html.golem-touch-on .gtc-state{top:calc(206px + ${safeT});font-size:13px}
html.golem-touch-on .gtc-say{top:calc(234px + ${safeT});font-size:12px}
html.golem-touch-on .gtc-slots{display:none}
html.golem-touch-on .gtc-rbtn{position:fixed;right:calc(14px + ${safeR});top:calc(214px + ${safeT});margin:0;padding:8px 12px;background:${ink};box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.35)}
html.golem-touch-on .gtc-use{bottom:auto;top:62%}}`
  doc.head.appendChild(st)
  const mk = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e }
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  const cls = (e, name, on) => { const k = '_c' + name; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(name, !!on) } }
  const root = mk('div', 'gtc off', doc.body)
  // the round bar
  const top = mk('div', 'gtc-top', root)
  const side = (name, team) => { const d = mk('div', 'gtc-side ' + name, top), dots = mk('div', 'gtc-dots', d); mk('small', '', d, teams[team]); const list = []; for (let i = 0; i < size; i++) list.push(mk('i', '', dots)); return list }
  const dotsUs = side('us', 0), scUs = mk('b', 'gtc-sc', top), mid = mk('div', 'gtc-mid', top), timeEl = mk('b', '', mid), roundEl = mk('small', '', mid), scThem = mk('b', 'gtc-sc', top), dotsThem = side('them', 1)
  scUs.style.color = US; scThem.style.color = THEM
  const tabBtn = mk('div', 'gtc-tab', top, '☰')
  // radio (Z, phone: the button of the round bar): 1 go A, 2 go B, 3 follow me
  const radioBtn = mk('div', 'gtc-rbtn', top, X.tacRadio)
  const radioEl = mk('div', 'gtc-radio', root)
  mk('b', '', radioEl, X.tacRadio)
  const ORDERS = [['A', X.tacPlanA], ['B', X.tacPlanB], ['follow', X.tacFollow]]
  const radioRows = ORDERS.map(([kind, text], i) => { const d = mk('div', '', radioEl); mk('kbd', '', d, String(i + 1)); mk('span', '', d, text); d._kind = kind; return d })
  const stateEl = mk('div', 'gtc-state', root), sayEl = mk('div', 'gtc-say', root), sayWho = mk('b', '', sayEl), sayText = mk('span', '', sayEl)
  const ringEl = mk('div', 'gtc-ring', root)
  ringEl.innerHTML = '<svg viewBox="0 0 76 76"><circle class="bg" cx="38" cy="38" r="32"/><circle class="fg" cx="38" cy="38" r="32"/></svg><span></span>'
  const ringFg = ringEl.querySelector('.fg'), ringText = ringEl.querySelector('span')
  const hintEl = mk('div', 'gtc-hint', root), hintKey = mk('kbd', '', hintEl), hintText = mk('span', '', hintEl)
  const slotsEl = mk('div', 'gtc-slots', root), slotMain = mk('div', 'gun', slotsEl), slotSide = mk('div', 'gun', slotsEl), slotKnife = mk('div', 'gun', slotsEl), slotNade = mk('div', '', slotsEl), slotKit = mk('div', '', slotsEl, X.tacKit)
  const useEl = mk('div', 'gtc-use', root), specEl = mk('div', 'gtc-spec', root), specText = mk('span', '', specEl)
  mk('small', '', specEl, (touch ? '' : 'Space: ') + X.tacNext)
  // the money and the shop key live in the health plate of the battle screen: it knows its place on every screen
  const vit = hud.root ? hud.root.querySelector('.gfp-vit') : null
  const moneyEl = mk('div', 'gtc-money', vit || root), moneyText = mk('b', '', moneyEl), shopBtn = mk('span', '', moneyEl)
  mk('kbd', '', shopBtn, 'B'); mk('span', '', shopBtn, X.tacShop)
  if (hud.root) hud.root.classList.add('rounds')
  // marks over the picture: the sites and the charge
  const marks = tm.sites.map((s) => { const el = mk('div', 'gtc-mk', root, s.id); return { s, el, d: mk('small', '', el) } })
  const chargeMk = mk('div', 'gtc-mk hot', root, '!'), chargeMkD = mk('small', '', chargeMk)

  // ---------- the scene: the charge, names over the allies ----------
  const bomb = new THREE.Group()
  {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.34), new THREE.MeshStandardMaterial({ color: '#4a5262', roughness: 0.6, metalness: 0.3 }))
    box.position.y = 0.1
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.12), new THREE.MeshBasicMaterial({ color: '#e0b422', toneMapped: false }))
    band.position.y = 0.12
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false }))
    lamp.position.set(0.15, 0.24, 0)
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24), new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }))
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03
    bomb.add(box, band, lamp, glow)
    bomb.userData = { lamp, glow }
    bomb.visible = false
    L.scene.add(bomb)
  }
  const tags = new Map()
  function tagOf(a) {
    let s = tags.get(a.tid)
    if (s) return s
    const c = doc.createElement('canvas'); c.width = 256; c.height = 64
    const g = c.getContext('2d')
    g.font = '600 34px ' + (look.font || 'system-ui,sans-serif'); g.textAlign = 'center'; g.textBaseline = 'middle'
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(a.name || '', 128, 32)
    g.fillStyle = US; g.fillText(a.name || '', 128, 32)
    s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }))
    s.scale.set(1.6, 0.4, 1); s.renderOrder = 20
    L.scene.add(s); tags.set(a.tid, s)
    return s
  }

  // ---------- state ----------
  let s = tm.snap(), ended = false, tabOn = false, boardT = 0, sayT = 0, useHeld = false, beepT = 0, blinkT = 0, aimWas = true, gunWas = true, swapped = false, shopHint = false
  const siteName = (id) => X['tacSite' + id] || id
  const scoreLine = () => teams[0] + ' ' + s.us + ' : ' + s.them + ' ' + teams[1]
  const rows = () => tm.board()
  const boardData = () => ({ rows: rows(), us: s.us, them: s.them })
  const showBoard = (on) => { tabOn = on && !ended; board.show(tabOn, tabOn ? boardData() : null) }
  const key = (e) => {
    if (e.code !== 'Tab' || root.classList.contains('off')) return
    e.preventDefault()
    if (!e.repeat || e.type === 'keyup') showBoard(e.type === 'keydown')
  }
  addEventListener('keydown', key); addEventListener('keyup', key)
  const tap = (el, fn) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn() })
  tap(tabBtn, () => showBoard(!tabOn))
  tap(shopBtn, () => { if (s.can.buy) shop.toggle() })
  tap(hintEl, () => { if (shopHint && s.can.buy) shop.open() })
  tap(specEl, () => { if (tm.next) tm.next() })
  let radioOn = false, radioT = 0
  const radio = (on) => { radioOn = !!on && !ended && !s.dead && (s.phase === 'live' || s.phase === 'planted'); radioT = 5; cls(radioEl, 'on', radioOn) }
  const order = (kind) => { radio(false); if (tm.order && tm.order(kind) && SND) SND.play('click', { vol: 0.5 }) }
  tap(radioBtn, () => radio(!radioOn))
  for (const d of radioRows) tap(d, () => order(d._kind))
  const hold = (on) => (e) => { e.preventDefault(); e.stopPropagation(); useHeld = on; useEl.classList.toggle('held', on) }
  useEl.addEventListener('pointerdown', hold(true))
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) useEl.addEventListener(n, hold(false))

  function syncTop() {
    for (let i = 0; i < size; i++) { cls(dotsUs[i], 'out', i >= s.alive[0]); cls(dotsThem[i], 'out', i < size - s.alive[1]) }
    put(scUs, String(s.us)); put(scThem, String(s.them))
    put(timeEl, mmss(s.phase === 'planted' ? Math.ceil(s.charge.t) : s.time))
    put(roundEl, s.phase === 'buy' ? X.tacBuy : X.tacRound.replace('{n}', s.round))
    cls(top, 'hot', s.phase === 'planted')
  }
  // The line of the charge: the timer after the plant for everybody; before it the attack sees who has the charge.
  function syncState() {
    const c = s.charge
    let text = '', kind = ''
    if (s.phase === 'planted') { text = X.tacPlanted.replace('{site}', siteName(c.site)) + '  ' + mmss(Math.ceil(c.t)); kind = 'hot' }
    else if (s.side === 'attack' && (s.phase === 'live' || s.phase === 'buy')) {
      if (c.mine) { text = X.tacHasCharge; kind = 'gold' }
      else if (c.state === 'dropped') { text = X.tacDropped; kind = 'gold' }
      else if (c.state === 'carried' && tm.charge.by) text = X.tacCarrier.replace('{name}', tm.charge.by.name)
    }
    put(stateEl, text); cls(stateEl, 'on', !!text && !ended); cls(stateEl, 'hot', kind === 'hot'); cls(stateEl, 'gold', kind === 'gold')
  }
  function syncSlots() {
    const cur = sim.guns.cur, g = (id) => { const d = id ? tm.shop.gun(id) : null; return d ? d.name : '' }
    put(slotMain, s.main ? '1  ' + g(s.main) : ''); cls(slotMain, 'none', !s.main); cls(slotMain, 'cur', !sim.S.hero.knife && cur === s.main)
    const kn = !!sim.S.hero.knife
    put(slotSide, '2  ' + g(s.pistol)); cls(slotSide, 'cur', !kn && cur === s.pistol)
    put(slotKnife, '3  ' + X.tacKnife); cls(slotKnife, 'cur', kn)
    const n = sim.S.hero.nades || 0
    put(slotNade, 'G  ' + X.tacNade + ' ' + n); cls(slotNade, 'none', !n)
    cls(slotKit, 'none', !s.kit)
    put(moneyText, X.tacMoney + ' ' + s.money); cls(shopBtn, 'on', s.can.buy && !ended)
  }
  // The ring of the held action, the hint of what the key does here, the action button of a phone.
  function syncUse() {
    const busy = s.use > 0, can = s.can.plant || s.can.defuse
    cls(ringEl, 'on', busy)
    if (busy) { ringFg.style.strokeDashoffset = (RING * (1 - s.use)).toFixed(1); put(ringText, tm.act.kind === 'plant' ? X.tacPlanting : X.tacDefusing) }
    const what = s.can.plant ? X.tacPlant : X.tacDefuse
    shopHint = !can && s.phase === 'buy' && !shop.isOpen && !ended
    cls(hintEl, 'on', (shopHint || (can && !busy && !touch)) && !s.dead)
    cls(hintEl, 'tap', shopHint && touch)
    put(hintKey, shopHint ? 'B' : 'E'); put(hintText, shopHint ? X.tacShop : what)
    cls(useEl, 'on', touch && can)
    if (touch && can) put(useEl, what)
    else if (useHeld) { useHeld = false; useEl.classList.remove('held') }
  }
  const v3 = new THREE.Vector3(), unit = T.lang === 'ru' ? ' м' : ' m'
  function placeMark(el, dEl, x, y, z, far) {
    const H = sim.S.hero, d = Math.hypot(x - H.x, z - H.z)
    v3.set(x, y, z).project(L.camera)
    const on = d > far && v3.z < 1 && Math.abs(v3.x) < 0.98 && Math.abs(v3.y) < 0.94
    cls(el, 'on', on)
    if (!on) return
    el.style.transform = 'translate(' + ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(0) + 'px,' + ((-v3.y * 0.5 + 0.5) * innerHeight).toFixed(0) + 'px)'
    put(dEl, Math.round(d) + unit)
  }
  function syncMarks() {
    // Nothing is drawn over the shop and over the table.
    const c = s.charge, free = !ended && !shop.isOpen && !tabOn, open = free && (s.phase === 'buy' || s.phase === 'live')
    for (const m of marks) { if (open) placeMark(m.el, m.d, m.s.x, 2.4, m.s.z, 9); else cls(m.el, 'on', false) }
    const lies = free && (c.state === 'planted' || (c.state === 'dropped' && s.side === 'attack'))
    if (lies) { placeMark(chargeMk, chargeMkD, c.x, 0.9, c.z, 2.5); cls(chargeMk, 'hot', c.state === 'planted') } else cls(chargeMk, 'on', false)
  }
  // The charge on the ground: a steady lamp while it lies, after the plant it blinks and beeps faster to the end.
  function syncBomb(dt) {
    const c = s.charge, lies = c.state === 'planted' || c.state === 'dropped'
    bomb.visible = lies && !ended
    if (!bomb.visible) return
    bomb.position.set(c.x, 0, c.z)
    const u = bomb.userData
    const lit = (on) => { u.lamp.material.color.set(on ? '#ff3a3a' : '#641414'); u.lamp.scale.setScalar(on ? 1.5 : 1); u.glow.visible = on }
    if (c.state === 'dropped') { lit(false); u.lamp.material.color.set(Math.floor(sim.S.t * 2) % 2 ? '#ffd23a' : '#6a5410'); return }
    blinkT -= dt
    if ((beepT -= dt) <= 0) {
      beepT = Math.max(0.13, Math.min(1, 0.1 + 0.9 * c.t / Math.max(1, T.tac.fuse)))
      blinkT = Math.min(0.12, beepT * 0.5)
      if (SND && s.phase === 'planted') SND.play('click', { ...(o.at3 ? o.at3(c.x, 0.3, c.z, 1) : { vol: 0.5 }), pitch: 9 })
    }
    lit(blinkT > 0)
  }
  function syncScene() {
    const S = sim.S
    for (const t of tags.values()) t.visible = false
    // a name keeps about the same size on the screen up close and is hidden next to the camera
    for (const a of S.allies) {
      const d = Math.hypot(a.x - S.hero.x, a.z - S.hero.z)
      if (a.hp <= 0 || d < 2.2) continue
      const t = tagOf(a), k = Math.max(0.2, Math.min(1.5, d / 11))
      t.visible = true; t.scale.set(1.6 * k, 0.4 * k, 1); t.position.set(a.x, a.y + 2.1 * (a.size || 1) + 0.12 * k, a.z)
    }
    // a pistol or a long gun in the hands by what the fighter bought
    if (view) for (const list of [S.allies, S.enemies]) for (const e of list) {
      const ob = view.actorOf(e), want = e.hold || 'rifle'
      if (ob && ob.person && ob.userData.tacHold !== e.id + want) { ob.userData.tacHold = e.id + want; ob.person.hold = want }
    }
  }
  // A fallen hero watches an ally: no crosshair and no gun in the picture until the next round.
  function showGun(on) { const w = J && J.weapon, m = w && (w.mesh || w); if (m && 'visible' in m) m.visible = on }
  // Fallen: health, ammo, slots and the hit arcs leave the screen (the money stays).
  const deadOn = (on) => { const h = doc.documentElement; if (h._gtcDead !== on) { h._gtcDead = on; h.classList.toggle('gtc-dead', on) } }
  function syncDead() {
    const aim = !s.dead && !shop.isOpen && !ended
    if (aim !== aimWas) { aimWas = aim; if (J && J.crosshair) J.crosshair(aim) }
    // A fallen hero watches an ally: the weapon in the hands is hidden till the next round.
    if (!s.dead !== gunWas) { gunWas = !s.dead; showGun(gunWas) }
    const on = s.dead && !ended
    cls(specEl, 'on', on)
    deadOn(on)
    if (on) put(specText, s.watch ? X.tacSpectate.replace('{name}', s.watch) : X.tacOverview)
  }
  function say(who, text) { put(sayWho, who || ''); put(sayText, text || ''); sayEl.classList.add('on'); sayT = SAY_SEC }
  const fill = (text, args) => Object.keys(args || {}).reduce((t, k) => t.replace('{' + k + '}', args[k]), text || '')
  const sideLine = (side) => (side === 'attack' ? X.tacAttack : X.tacDefend)

  // ---------- events ----------
  function feel(e) {
    switch (e.type) {
      case 'feed': feed.kill({ a: e.a, at: e.at, b: e.b, bt: e.bt, how: e.head ? '◎' : '✖', plus: e.assist ? '+' + e.assist : '', mine: e.mine }); return true
      case 'tacPhase': {
        if (e.phase === 'buy') {
          if (swapped) board.plate(X.tacHalf, sideLine(e.side) + ' · ' + X.tacRound.replace('{n}', e.round), 3.4)
          else hud.banner(e.last ? X.tacLast : X.tacRound.replace('{n}', e.round), sideLine(e.side) + (e.last ? ' · ' + X.tacRound.replace('{n}', e.round) : ''), false, 2.4)
          swapped = false
          if (SND) SND.play('click', { vol: 0.6 })
        } else if (e.phase === 'live') { hud.banner(X.tacGo, '', false, 1.2); if (SND) SND.play('gate_good') }
        return true
      }
      case 'tacSwap': swapped = true; return true
      case 'tacBuy': return true
      case 'tacCarrier': if (tm.phase !== 'buy' && tm.roleOf(0) === 'attack') hud.toast(e.mine ? X.tacHasCharge : X.tacCarrier.replace('{name}', e.name), 1.8); return true
      case 'tacDrop': if (tm.roleOf(0) === 'attack') hud.toast(X.tacDropped, 1.6); return true
      case 'tacPlantStart': return true
      case 'tacPlanted': {
        const mine = tm.roleOf(0) === 'attack'
        hud.banner(X.tacPlanted.replace('{site}', siteName(e.site)), mine ? '' : X.tacDefuse, !mine, 2.4)
        if (SND) SND.play(mine ? 'levelup' : 'siren', { vol: 0.7 })
        beepT = 0
        return true
      }
      case 'tacDefuseStart': if (SND) SND.play('click', { vol: 0.6, pitch: -3 }); return true
      case 'tacDefused': if (SND) SND.play('powerup'); return true
      case 'tacBlast': if (L.fx && L.fx.shake) L.fx.shake(0.5, 0.6); return true
      case 'tacRoundEnd': {
        const won = e.winner === 0
        const why = e.why === 'blast' ? X.tacBlast : e.why === 'defuse' ? X.tacDefused : e.why === 'time' ? X.tacTime : won ? X.tacElim : X.tacWiped
        hud.banner(X.tacWinRound.replace('{team}', teams[e.winner]), why + ' · ' + X.tacReward.replace('{n}', e.rewards.mine) + ' ' + X.tacMoney, !won, 4)
        if (SND) SND.play(won ? 'levelup' : 'deny')
        return true
      }
      case 'tacSay': say(e.who, fill(X[e.key], { ...e.args, site: e.args && e.args.site ? siteName(e.args.site) : '', place: e.args && e.args.place ? X[e.args.place] || e.args.place : '' })); return true
      case 'allyDown': {
        const ob = view && view.killed(e.e, { dir: e.dir })
        if (ob && J) J.kill(ob, { remove: false, color: '#b3202a', sound: false, mark: false })
        return true
      }
      case 'allyHit': return true
      case 'hit': {
        if (!e.by) return false
        L.fx.burst(e.at, { colors: ['#ffffff', gold], count: 3, speed: 1.6, life: 0.18, size: 0.1, shape: 'spark' })
        return true
      }
      case 'heroDown': if (J) J.hurt(2, { sound: false }); shop.close(false); return true
      case 'matchOver': {
        ended = true; tabOn = false; shop.close(false)
        s = tm.snap()
        const r = sim.S.result || {}, won = r.winner === 0, best = tacBest(rows())
        board.plate((r.winner === -1 ? X.tacDraw : won ? X.tacWin : X.tacLose) + '  ' + s.us + ' : ' + s.them, best ? X.tacBest + ': ' + best.name + ' (' + best.kills + ')' : '', 3.2)
        board.show(true, boardData())
        if (SND) SND.play(won ? 'fanfare' : 'lose')
        return true
      }
    }
    return false
  }

  return {
    feel, shop,
    // Keys of the mode, read by genre-fps.js with the rest of the input: B the shop, E the action, Space in the shop
    // the quick buy, Space of a fallen hero the next ally. An open shop takes the fire and the jump away.
    input(I, inp) {
      if (I.pressed('buy')) { if (shop.isOpen) shop.close(true); else if (s.can.buy) shop.open() }
      if (shop.isOpen) { if (I.pressed('jump')) shop.quick(); inp.fire = false; inp.jump = false; inp.nade = false; inp.aim = false }
      else if (s.dead && I.pressed('jump') && tm.next) tm.next()
      if (I.pressed('radio')) radio(!radioOn)
      // an open radio takes the digits 1 2 3 from the weapon slots
      const dig = inp.knife ? 2 : inp.slot
      if (radioOn && dig !== undefined) { if (dig < 3) order(ORDERS[dig][0]); inp.slot = undefined; inp.knife = false }
      inp.use = I.down('use') || useHeld
    },
    sync(dt) {
      s = tm.snap()
      feed.sync(dt); shop.sync(s, dt)
      syncTop(); syncState(); syncSlots(); syncUse(); syncMarks(); syncBomb(dt); syncScene(); syncDead()
      if (sayT > 0 && (sayT -= dt) <= 0) sayEl.classList.remove('on')
      if (radioOn && ((radioT -= dt) <= 0 || s.dead || (s.phase !== 'live' && s.phase !== 'planted'))) radio(false)
      // the open shop lies over the round bar (a tap on the radio there only closed the shop): no radio under it
      cls(radioBtn, 'off', s.dead || (s.phase !== 'live' && s.phase !== 'planted') || shop.isOpen)
      if (tabOn && (boardT -= dt) <= 0) { boardT = SEC_BOARD; board.show(true, boardData()) }
      board.sync(dt)
    },
    show(on) { root.classList.toggle('off', !on); feed.show(on); if (!on) { shop.close(false); showBoard(false); board.hide(); bomb.visible = false; deadOn(false) } },
    // The first round starts inside sim.reset, its events are gone by now: the screen reads the state itself.
    reset() {
      ended = false; tabOn = false; sayT = 0; useHeld = false; beepT = 0; swapped = false; aimWas = gunWas = true
      feed.hide(); board.hide(); shop.close(false); sayEl.classList.remove('on'); deadOn(false); radio(false)
      for (const t of tags.values()) t.visible = false
      showGun(true)
      s = tm.snap()
      syncTop(); syncState(); syncSlots(); syncUse()
    },
    // The table of the match stays on the screen before the final menu.
    endDelay: 3200,
    // The end card of Golem.flow: best fighter, both tables, the gold of the match (o.gold).
    endCard(card, gold) { s = tm.snap(); board.endCard(card, { ...boardData(), gold: gold || 0 }) },
    scoreLine,
  }
}
