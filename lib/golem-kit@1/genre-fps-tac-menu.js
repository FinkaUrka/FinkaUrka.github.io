/*
 * genre-fps-tac-menu.js: mainMenu fields of a tactical match for golem-title.js. The lobby (tacLobby) on the set of
 * genre-fps-tac-stage.js: a fighter of the hero's team in a corner of the chosen map, the soldier of
 * genre-fps-tac-figure.js in the kit of the chosen side (attack: cap, balaclava, goggles, chest rig; defence: helmet,
 * headset, plate carrier) with the team colour on the armbands, the library model of the chosen gun held in both
 * hands at the low ready (look3d-human.js aim, look3d-guns.js).
 *
 *   mainMenu: G.title.of(theme.menu, tacMenu(G, L, T, { onPick, gold }))   // gold: makeGold of genre-fps-tac-gold.js
 *
 * The cards of the catalog show the gun alone side on, on a lit plate, in the paint looked at. With gold a strip of
 * paints stands over the catalog: a tap puts a paint on the gun of the card and of the fighter to look at it (an owned
 * paint is put on at once and for free), the price and a separate buy button below; the gold of the player in its
 * head. The set follows the map tile of the lobby.
 *
 * Another map or mode: the pick is saved in Golem.store (TAC_PICK) and in the hash, the page reloads and opens the
 * lobby again with the new world. Side, difficulty and the favourite gun apply without a reload.
 */
import * as THREE from 'three'
import { makeHumans } from './look3d-human.js'
import { gunsOf } from './look3d-guns.js'
import { gunFor, gunMode } from './genre-guns.js'
import { tacLobby, tacLobbyMemo, tacHash, TAC_PICK } from './genre-fps-tac-lobby.js'
import { tacStage } from './genre-fps-tac-stage.js'
import { TAC_BODIES, TAC_PERSON, tacDress, gunHold, heldGun, holdFore } from './genre-fps-tac-figure.js'

const K = 25 // mesh units of look3d-guns.js per metre
// The pistol at the low ready: both hands in front of the chest, the muzzle straight ahead and down (body space, the
// fighter faces +z; a target off to the side crossed the arms). The stance: knees barely bent, the upper body a
// little forward over the feet (READY_HUNCH: the forward lean of spine and chest, look3d-human-motion.js gait.hunch).
const READY_CROUCH = 0.02, READY_HUNCH = 0.13, LOBBY_TURN = -0.4
const PISTOL_READY = { x: 0, y: 0.22, z: 1.6 }

const CSS = `
.gt.gt-hangar.gt-tacl .gt-lob{gap:10px}
.gt.gt-hangar.gt-tacl .gt-rcard{flex:0 0 calc((100% - 8px) / 2)}
.gt.gt-hangar.gt-tacl .gt-thumb{height:84px;background:#2b313a}
.gt.gt-hangar.gt-tacl .gt-keys{display:none}
.gt.gt-hangar.gt-tacl .gt-statbox{gap:5px;padding:8px 12px}
.gt.gt-hangar.gt-tacl .gtp h3{display:flex;align-items:center;justify-content:space-between}
.gtp-gold{display:inline-flex;align-items:center;gap:5px;font-size:13px;letter-spacing:0;text-transform:none;color:#ffe08a}
.gtp-gold i{width:12px;height:12px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff3b0,#e0a92a 60%,#8a6212)}
.gtp-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
.gtp-sw{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;padding:5px 0 4px;cursor:pointer;color:#cfd3da;background:rgba(255,255,255,.06);border:2px solid transparent;border-radius:8px;font:700 10px/1 system-ui,sans-serif}
.gtp-sw i{width:72%;height:22px;border-radius:5px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.45),inset 0 6px 6px rgba(255,255,255,.18)}
.gtp-sw.gtp-own small{color:#8fe3b0}
.gtp-sw.gtp-on{border-color:var(--gtp-acc,#4fd1b8);background:rgba(255,255,255,.12)}
.gtp-sw:hover{border-color:rgba(255,255,255,.35)}
.gtp-line{display:flex;align-items:center;gap:8px;min-height:36px;margin-top:6px}
.gtp-line b{font-size:15px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gtp-line span{flex:1;font-size:12px;color:#aab0ba;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gtp-buy{flex:none;min-height:34px;padding:0 14px;cursor:pointer;font:800 13px/1 system-ui,sans-serif;text-transform:uppercase;letter-spacing:.04em;color:#10161a;background:#ffd23a;border:0;border-radius:6px}
.gtp-buy:disabled{cursor:default;color:#c9ccd2;background:rgba(255,255,255,.1)}
.gtp-buy.off{display:none}
.gtp-done{color:#8fe3b0 !important}
@media (max-width:600px) and (orientation:portrait){.gt.gt-hangar.gt-tacl .gt-lob .gt-head{display:block;flex:none}.gt.gt-hangar.gt-tacl .gt-lob .gt-name{font-size:21px;line-height:1.1;margin:0}.gt.gt-hangar.gt-tacl .gt-lob .gt-tag{display:none}}
.gt.gt-hangar.gt-tacl{--cs-t:#e0ab3d;--cs-ct:#6f9be0;--cs-line:#3b4048;--cs-bg:rgba(22,24,29,.93);--cs-ink:#d7dbe2;--cs-dim:#8d95a1;--cs-font:Bahnschrift,'Roboto Condensed','Arial Narrow','Segoe UI',system-ui,sans-serif}
.gt.gt-hangar.gt-tacl .gt-shade{background:linear-gradient(90deg,rgba(8,10,13,.72) 0%,rgba(8,10,13,.15) 46%,rgba(8,10,13,0) 70%)}
.gt.gt-hangar.gt-tacl .gt-lob{font-family:var(--cs-font);background:var(--cs-bg);border:1px solid var(--cs-line);border-top:3px solid var(--cs-t);border-radius:0;clip-path:none;box-shadow:0 8px 28px rgba(0,0,0,.55)}
.gt.gt-hangar.gt-tacl.gt-ct .gt-lob{border-top-color:var(--cs-ct)}
.gt.gt-hangar.gt-tacl .gt-name{font-family:var(--cs-font);font-weight:700;font-size:clamp(24px,2.5vw,34px);letter-spacing:.07em;text-transform:uppercase;color:#f2f4f7;text-shadow:none;line-height:1.05}
.gt.gt-hangar.gt-tacl .gt-tag{font-family:var(--cs-font);color:var(--cs-dim);font-size:13px;letter-spacing:.03em}
.gt.gt-hangar.gt-tacl .gt-sidebtn{font-family:var(--cs-font);font-weight:700;letter-spacing:.1em;text-transform:uppercase;border-radius:0;clip-path:none;color:var(--cs-dim);background:#1b1e23;border:1px solid var(--cs-line);box-shadow:none}
.gt.gt-hangar.gt-tacl .gt-sidebtn:first-child .gt-emb{color:var(--cs-t)}
.gt.gt-hangar.gt-tacl .gt-sidebtn:nth-child(2) .gt-emb{color:var(--cs-ct)}
.gt.gt-hangar.gt-tacl .gt-sidebtn.gt-on{color:#fff;background:#2a2e35;border-color:#6b7380;box-shadow:inset 0 -3px 0 var(--cs-t)}
.gt.gt-hangar.gt-tacl .gt-sidebtn:nth-child(2).gt-on{box-shadow:inset 0 -3px 0 var(--cs-ct)}
.gt.gt-hangar.gt-tacl .gt-sec h3{font-family:var(--cs-font);font-weight:700;font-size:12px;letter-spacing:.16em;color:var(--cs-dim);padding-bottom:4px;border-bottom:1px solid var(--cs-line)}
.gt.gt-hangar.gt-tacl .gt-opt{font-family:var(--cs-font);border-radius:0;clip-path:none;background:#1b1e23;border:1px solid var(--cs-line);box-shadow:none;color:var(--cs-ink)}
.gt.gt-hangar.gt-tacl .gt-opt small{color:var(--cs-dim);letter-spacing:.1em}
.gt.gt-hangar.gt-tacl .gt-opt:hover{background:#252931;border-color:#6b7380}
.gt.gt-hangar.gt-tacl .gt-rcard{border-radius:0;clip-path:none;background:#1b1e23;border:1px solid var(--cs-line);box-shadow:none;color:var(--cs-ink)}
.gt.gt-hangar.gt-tacl .gt-rcard.gt-on{border-color:#e8eaee;background:#2a2e35;box-shadow:inset 0 -3px 0 var(--cs-t)}
.gt.gt-hangar.gt-tacl .gt-rcard b{font-family:var(--cs-font);letter-spacing:.04em}
.gt.gt-hangar.gt-tacl .gt-arrow{border-radius:0;clip-path:none;background:#1b1e23;border:1px solid var(--cs-line)}
.gt.gt-hangar.gt-tacl .gt-statbox{border-radius:0;clip-path:none;background:#16181c;border:1px solid var(--cs-line)}
.gt.gt-hangar.gt-tacl .gt-sname{font-family:var(--cs-font);font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.gt.gt-hangar.gt-tacl .gt-badge{border-radius:0;clip-path:none;background:#2a2e35;color:var(--cs-t);border:1px solid var(--cs-line)}
.gt.gt-hangar.gt-tacl .gt-bar i{border-radius:0;background:#2a2e35;height:6px}
.gt.gt-hangar.gt-tacl .gt-bar i em{border-radius:0;background:linear-gradient(90deg,#c58b22,var(--cs-t))}
.gt.gt-hangar.gt-tacl .gtp-sw{border-radius:0;background:#1b1e23;border:1px solid var(--cs-line)}
.gt.gt-hangar.gt-tacl .gtp-sw.gtp-on{border-color:#e8eaee;background:#2a2e35}
.gt.gt-hangar.gt-tacl .gtp-buy{border-radius:0}
.gt.gt-hangar.gt-tacl .gt-go .golem-btn.gt-play{font-family:var(--cs-font);font-weight:700;letter-spacing:.14em;border-radius:0;clip-path:none;color:#f4fff0;background:linear-gradient(180deg,#6cb33a,#4a8a22);border:1px solid #8ed25a;box-shadow:0 6px 18px rgba(0,0,0,.45);text-shadow:0 1px 0 rgba(0,0,0,.35)}
.gt.gt-hangar.gt-tacl .gt-go .golem-btn.gt-play:hover{background:linear-gradient(180deg,#7cc94a,#58a02a)}
.gt.gt-hangar.gt-tacl .gt-go .gt-btn,.gt.gt-hangar.gt-tacl .gt-icons .gt-ibtn{border-radius:0;clip-path:none;background:rgba(22,24,29,.93);border:1px solid var(--cs-line);color:var(--cs-ink)}
.gt.gt-hangar.gt-tacl .gt-hint{font-family:var(--cs-font);letter-spacing:.12em}
@media (max-height:500px){.gt.gt-hangar.gt-tacl .gt-lob{gap:6px}.gt.gt-hangar.gt-tacl .gt-sec:not(.gtp):not(.gt-ros)>h3{display:none}.gt.gt-hangar.gt-tacl .gt-thumb{height:46px}.gtp-sw i{height:15px}.gtp-sw{padding:3px 0}.gtp-line{min-height:30px;margin-top:4px}.gtp-buy{min-height:28px}}
`

export function tacMenu(G, L, T, o = {}) {
  const title = G && G.title
  if (!title || typeof title.word !== 'function') return { scene: title ? title.orbit(L, { mode: 'look' }) : undefined }
  const menu = tacLobby(T, title.word, o.gold)
  const X = T.texts || {}
  // The memory of the lobby holds the map and mode of this page (no reload loop on a stale memory).
  if (G.store) G.store.set('_lobby', tacLobbyMemo(G.store.get('_lobby', null), T))
  if (typeof o.extend === 'function') o.extend(menu)
  const choose = menu.choose
  menu.choose = (st) => {
    const r = choose(st)
    if (G.store) G.store.set(TAC_PICK, r.pick)
    if (typeof o.onPick === 'function') o.onPick(r.pick)
    if (!r.reload) return
    try { history.replaceState(null, '', tacHash(location.hash, r.pick)) } catch (_) { try { location.hash = tacHash(location.hash, r.pick) } catch (_) {} }
    // A short pause: the storage of a framed page flushes its queue on pagehide.
    setTimeout(() => { try { location.reload() } catch (_) {} }, 80)
  }
  if (typeof title.hangar !== 'function') return Object.assign(menu, { scene: title.orbit(L, { mode: 'look' }) })
  const hand = gunsOf(L), on = gunMode()
  const byId = new Map(T.weapons.map((g) => [g.id, g]))
  const team = T.teams.us.color
  const P = menu.paints
  // the paint looked at in the lobby (T.tac.paint once bought), not on energy guns
  const paintOf = (pick) => {
    const id = P ? P.view : T.tac.paint
    return id && id !== 'steel' && pick.paint !== 'energy' ? id : pick.paint
  }
  const gunMesh = (pick) => {
    const v = pick && hand.ready(pick.model) ? hand.view(pick.model, paintOf(pick)) : null
    if (!v || !v.geometry) return null
    return new THREE.Mesh(v.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.38 }))
  }

  // The fighter on the set: the soldier of genre-fps-tac-figure.js in the kit of the side with the team mark, the
  // library model of the card in both hands (a long gun at the low ready, the stock at the shoulder, the left hand on
  // the fore-end; a pistol in both hands pointed low ahead), breathing and shifting the weight.
  menu.preview = (item, side) => {
    const g = byId.get(item.id) || T.weapons[0], kit = side === 'defend' || (!side && T.tac.side === 'defend') ? 'defend' : 'attack'
    const H = makeHumans(L, { add: false, max: 16, feet: false, style: 'real', bodies: TAC_BODIES })
    const pistol = g.cls === 'pistol'
    const p = H.add({ ...TAC_PERSON, height: 1.82, seed: kit === 'defend' ? 12 : 7, hold: pistol ? 'pistol' : 'rifle', drive: 'game', yaw: Math.PI })
    const root = new THREE.Group()
    root.name = 'tac-lobby-soldier'
    root.add(H.group)
    if (H.gear && H.gear.group) H.group.remove(H.gear.group)
    if (!p) return root
    tacDress(H, p, kit, team)
    p.yaw = Math.PI
    p.aim(pistol ? PISTOL_READY : null)
    // a ready stance: knees a little bent; three quarters to the camera so the gun reads in profile
    if (p.M) { p.M.crouchT = READY_CROUCH; p.M.g = { ...p.M.g, hunch: READY_HUNCH } }
    root.rotation.y = LOBBY_TURN
    const pick = gunFor(g, T.era, on), hold = gunHold(pick && pick.model)
    holdFore(p, hold)
    let gun = null
    const put = () => { if (gun || !pick) return; gun = gunMesh(pick); if (!gun) return; gun.matrixAutoUpdate = false; gun.castShadow = true; H.group.add(gun) }
    if (pick) { if (hand.ready(pick.model)) put(); else hand.whenReady(pick.model, put) }
    // settle the pose before the first frame (the aim blends in)
    for (let i = 0; i < 12; i++) H.update(0.05, null)
    root.userData.tick = (dt, cam) => {
      H.update(dt, cam)
      if (gun) heldGun(p, hold, K, gun.matrix)
    }
    if (gun) heldGun(p, hold, K, gun.matrix)
    return root
  }
  // The card of a gun: the model alone (null while it loads: the stage asks again).
  menu.thumb = (item) => {
    const g = byId.get(item.id) || T.weapons[0], pick = gunFor(g, T.era, on)
    if (pick && !hand.ready(pick.model) && hand.preload) { try { hand.preload([pick.model]) } catch (_) {} }
    const mesh = gunMesh(pick)
    if (!mesh) return null
    // the barrel (-z of the model) to the right of the card
    mesh.rotation.y = -Math.PI / 2
    const root = new THREE.Group()
    root.name = 'tac-lobby-gun'
    root.add(mesh)
    return root
  }

  const stage = tacStage(L, {
    map: T.tac.map,
    fallback: title.orbit(L, { mode: 'look' }),
    paintKey: () => (P ? P.view : ''),
    onFrame: (el) => dress(el),
  })
  menu.scene = stage

  // ---------- the lobby page: the class of this lobby, the strip of paints, the map tile ----------
  let css = null
  function dress(el) {
    const doc = globalThis.document
    if (!el || !doc) return
    const box = el.parentNode
    if (!box || !box.classList) return
    box.classList.add('gt-tacl')
    if (!css) {
      css = doc.createElement('style'); css.textContent = CSS; doc.head.appendChild(css)
      // the cards got wider: the rail shows the chosen card from its edge again
      const snap = () => { const rail = box.querySelector('.gt-rail'), on = rail && rail.querySelector('.gt-rcard.gt-on'); if (!on) return; const a = rail.getBoundingClientRect(), c = on.getBoundingClientRect(); rail.scrollLeft = Math.max(0, rail.scrollLeft + c.left - a.left - (a.width - c.width) / 2) }
      if (globalThis.requestAnimationFrame) requestAnimationFrame(snap); else snap()
    }
    const play = box.querySelector('.gt-play')
    if (play && globalThis.getComputedStyle) { const c = getComputedStyle(play).backgroundColor; if (c) box.style.setProperty('--gtp-acc', c) }
    if (P && !box.querySelector('.gtp')) strip(doc, box)
    watchMap(box)
  }
  function strip(doc, box) {
    const col = box.querySelector('.gt-lob')
    if (!col) return
    const mk = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e }
    const sec = doc.createElement('div')
    sec.className = 'gt-sec gtp'
    sec.setAttribute('data-gt', 'paints')
    const h = mk('h3', '', sec, X.tacPaint || 'Paint')
    const gold = mk('span', 'gtp-gold', h); mk('i', '', gold); const goldN = mk('b', '', gold)
    goldN.setAttribute('aria-label', X.tacGold || 'Gold')
    const row = mk('div', 'gtp-row', sec), sws = new Map()
    for (const it of P.list) {
      const b = mk('button', 'gtp-sw', row)
      b.type = 'button'
      b.setAttribute('data-gt', 'paint-' + it.id)
      mk('i', '', b).style.background = 'linear-gradient(135deg,' + it.swatch[1] + ' 0%,' + it.swatch[0] + ' 70%)'
      const sm = mk('small', '', b)
      b.addEventListener('click', (e) => { e.stopPropagation(); P.tap(it.id); note = ''; draw(); stage.repaint() })
      sws.set(it.id, { b, sm, it })
    }
    const line = mk('div', 'gtp-line', sec), nm = mk('b', '', line), info = mk('span', '', line)
    const buy = mk('button', 'gtp-buy', line)
    buy.type = 'button'
    buy.setAttribute('data-gt', 'paint-buy')
    let note = ''
    buy.addEventListener('click', (e) => {
      e.stopPropagation()
      const r = P.buy()
      if (r.ok && r.why === 'bought') { note = (X.tacPaintBought || 'Bought: {name}').replace('{name}', nameOf(P.view)); try { if (G.sound) G.sound.play('powerup', { vol: 0.5 }) } catch (_) {} }
      draw(); stage.repaint()
    })
    const nameOf = (id) => (P.list.find((q) => q.id === id) || P.list[0]).name
    function draw() {
      const s = P.state()
      goldN.textContent = String(s.gold)
      for (const [id, w] of sws) {
        const own = P.owns(id)
        w.b.classList.toggle('gtp-on', id === s.view)
        w.b.classList.toggle('gtp-own', own)
        w.sm.textContent = own ? '✓' : String(w.it.price)
        w.b.setAttribute('aria-label', w.it.name + (own ? '' : ', ' + w.it.price))
        w.b.setAttribute('aria-pressed', id === s.view ? 'true' : 'false')
      }
      nm.textContent = nameOf(s.view)
      info.classList.toggle('gtp-done', !!note || s.state === 'on')
      info.textContent = note || (s.state === 'on' ? X.tacPaintOn || 'In use' : s.price + ' ' + (X.tacGold || 'Gold').toLowerCase())
      buy.classList.toggle('off', s.state === 'on')
      buy.disabled = s.state === 'need'
      buy.textContent = s.state === 'need' ? (X.tacPaintNeed || 'Need {n}').replace('{n}', s.need) : (X.tacPaintBuy || 'Buy {n}').replace('{n}', s.price)
    }
    draw()
    const ros = col.querySelector('.gt-ros')
    col.insertBefore(sec, ros || null)
  }
  // The set follows the map tile (the world of the map itself comes with the reload at the start).
  let watched = null
  function watchMap(box) {
    const tile = box.querySelector('[data-gt="opt-map"] b'), op = menu.options.find((q) => q.key === 'map')
    if (!tile || !op || watched === tile || typeof MutationObserver === 'undefined') return
    watched = tile
    // the line under the title follows the map: the theme's own line for the map of the theme, else a line of the map
    const tag = box.querySelector('.gt-tag'), own = tag ? tag.textContent : ''
    const line = (id) => (id === T.tac.map ? own : String(X[id === 'depot' ? 'tacSubDepot' : 'tacSubTown'] || own).replace(/\{n\}/g, T.tac.team))
    const apply = () => { const v = op.values.find((q) => q.label === tile.textContent); if (!v) return; stage.setMap(v.id); if (tag) tag.textContent = line(v.id) }
    new MutationObserver(apply).observe(tile, { childList: true, characterData: true, subtree: true })
    apply()
  }
  return menu
}
