/*
 * genre-blocks-menu.js: the world menu of the block world engine (genre-blocks.js): the lobby tiles Mode and World,
 * the new world window with a seed and the reload that changes the mode.
 *
 *   const wm = worldMenu(G, T, rawMenu, { modes, hasSave, fresh, look, palette })
 *   wm.menu       // { options, choose } for Golem.title.of(rawMenu, { scene, ...wm.menu }); {} when the theme asks for neither
 *   wm.resume()   // after the reload of a mode change: keeps the splash and presses Play for the player
 *   wm.start()    // call when the game starts: opens the new world window if the player picked it -> true
 *   wm.confirm()  // Restart in the pause: the new world window with a warning that this world is erased -> true
 *   wm.close()    // closes the window (pause, menu)
 *   wm.open       // the window is open: the world stands
 *   wm.leaving    // the page is about to reload into the other mode
 *   modeOf(G, modes, base) -> the mode to run: the stored choice when the theme allows it, else the theme mode
 *   saveKey(mode, base)    -> the Golem.store key of the world of this mode
 *
 * Tiles: `mode` when the theme lets the player pick (T.modes has two), `world` when T.worldMenu: My world or New
 * world (with or without a saved world). The tiles of the game itself (rawMenu.options) go first, six in all. A mode is a different theme for the
 * whole engine, so the change is a page reload: the choice goes to Golem.store (bwMode, bwGo), a splash covers the
 * screen, and after the reload resume() starts the game by itself. Each mode keeps its own world: the theme mode
 * under the key bw, the other one under bw_<mode>. New world: a small window with the seed (a number, random by
 * default); the same seed builds the same world. The bot never sees the window: the default choice is Continue.
 */
const GO_MAX = 30000, PLAY_WAIT = 15000, SEED_MAX = 999999
const STORE_MODE = 'bwMode', STORE_GO = 'bwGo', STORE_LOBBY = '_lobby'

// The mode this page runs: the stored choice of the player when the theme allows it.
export function modeOf(G, modes, base) {
  if (!Array.isArray(modes) || modes.length < 2) return base
  let want = ''
  try { want = G.store.get(STORE_MODE, '') } catch (_) { want = '' }
  return typeof want === 'string' && modes.includes(want) ? want : base
}
// The world of the theme mode lives under the old key, the world of the other mode next to it.
export const saveKey = (mode, base) => (mode === base ? 'bw' : 'bw_' + mode)
export const randomSeed = (rnd = Math.random) => 1 + Math.floor(rnd() * SEED_MAX)
// The seed the player typed: digits only, 1..999999; anything else is 0 (no seed).
export function parseSeed(v) {
  const n = Math.floor(Number(String(v == null ? '' : v).replace(/[^0-9]/g, '').slice(0, 6)))
  return n >= 1 && n <= SEED_MAX ? n : 0
}
// The lobby tiles of the world menu. modes: the modes of the tile in the order of the theme; saved: a world of this mode exists.
export function menuOptions(T, modes, saved, hasSave) {
  const X = T.texts, out = []
  if (modes.length > 1) out.push({ key: 'mode', label: X.modeLabel, values: modes.map((m) => ({ id: m, label: X[m] || m })), value: T.mode })
  // Always two values, so the tile stays a button the whole session: My world (the saved one, or the world of the theme
  // before the first save) and New world (the seed window). saved and hasSave are kept for the callers.
  if (T.worldMenu) out.push({ key: 'world', label: X.worldLabel, values: [{ id: 'continue', label: X.continueWorld }, { id: 'new', label: X.newWorld }], value: 'continue' })
  return out
}

export function worldMenu(G, T, rawMenu, api = {}) {
  const X = T.texts, modes = Array.isArray(api.modes) && api.modes.length ? api.modes : T.modes
  const hasSave = () => { try { return !!api.hasSave() } catch (_) { return false } }
  const idle = { menu: {}, resume() { return false }, start() { return false }, close() {}, open: false, leaving: false }
  if (modes.length < 2 && !T.worldMenu) return idle
  const doc = document, P = api.palette || {}, look = api.look || {}
  const st = doc.createElement('style')
  st.textContent = `
.gbm-splash{position:fixed;inset:0;z-index:10400;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#10141c;color:#fff;font-family:${look.font || 'system-ui,sans-serif'};font-weight:${look.weight || 700};font-size:20px}
.gbm-splash.on{display:flex}
.gbm-dots{display:flex;gap:8px}
.gbm-dots i{width:14px;height:14px;border-radius:3px;background:${P.accent || '#ffd23f'};animation:gbm-hop .9s ease-in-out infinite}
.gbm-dots i:nth-child(2){animation-delay:.15s}.gbm-dots i:nth-child(3){animation-delay:.3s}
@keyframes gbm-hop{0%,60%,100%{transform:translateY(0);opacity:.55}30%{transform:translateY(-10px);opacity:1}}
.gbm-win{position:fixed;inset:0;z-index:9360;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.5);pointer-events:auto;font-family:${look.font || 'system-ui,sans-serif'};font-weight:${look.weight || 700};color:#fff}
.gbm-win.on{display:flex}
.gbm-card{background:${look.night ? 'rgba(14,12,34,.97)' : 'rgba(26,22,44,.96)'};border-radius:16px;padding:18px 20px;width:min(360px,92vw);box-sizing:border-box}
.gbm-card h3{margin:0 0 12px;font-size:20px}
.gbm-card label{display:block;font-size:13px;opacity:.8;margin-bottom:6px}
.gbm-row{display:flex;gap:8px}
.gbm-row input{flex:1;min-width:0;height:46px;border-radius:10px;border:2px solid rgba(255,255,255,.3);background:rgba(0,0,0,.35);color:#fff;font:inherit;font-size:20px;padding:0 12px;box-sizing:border-box;font-variant-numeric:tabular-nums}
.gbm-row input:focus{outline:none;border-color:${P.accent || '#ffd23f'}}
.gbm-b{font:inherit;color:#fff;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.25);border-radius:10px;padding:0 14px;min-height:46px;cursor:pointer;font-size:15px}
.gbm-b.go{background:${P.accent || '#ffd23f'};border-color:${P.accent || '#ffd23f'};color:#16121e;flex:1;font-size:17px}
.gbm-foot{display:flex;gap:8px;margin-top:14px}
.gbm-warn{display:none;margin:-4px 0 12px;font-size:14px;color:${P.danger || '#ff6b5a'}}.gbm-warn.on{display:block}
.gt.gt-lobby .gt-lob .gt-sec:not(.gt-ros)>h3{display:none}
/* The lobby panel is as tall as its tiles and keys: no tall empty panel on a big screen. */
.gt.gt-lobby .gt-lob:not(:has(.gt-ros)){bottom:auto}
@media (prefers-reduced-motion:reduce){.gbm-dots i{animation:none}}
@media (max-height:420px){.gbm-card{padding:12px 16px}.gbm-card h3{margin-bottom:8px;font-size:17px}.gbm-row input,.gbm-b{min-height:40px;height:40px}.gbm-foot{margin-top:10px}}`
  doc.head.appendChild(st)
  const el = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e }

  // ---------- splash of the mode change ----------
  let splashEl = null
  function splash(on) {
    if (!splashEl && on) { splashEl = el('div', 'gbm-splash golem-ui', doc.documentElement); el('div', '', splashEl, X.loading); const d = el('div', 'gbm-dots', splashEl); el('i', '', d); el('i', '', d); el('i', '', d) }
    if (splashEl) splashEl.classList.toggle('on', !!on)
  }

  // ---------- new world window ----------
  const me = { ...idle }
  let win = null, field = null, warn = null, wantNew = false
  function build() {
    win = el('div', 'gbm-win golem-ui', doc.body)
    const card = el('div', 'gbm-card', win)
    el('h3', '', card, X.newWorld)
    warn = el('div', 'gbm-warn', card, X.sure)
    const lab = el('label', '', card, X.seedLabel), row = el('div', 'gbm-row', card)
    field = el('input', '', row)
    field.type = 'text'; field.inputMode = 'numeric'; field.maxLength = 6; field.autocomplete = 'off'; field.id = 'gbm-seed'; lab.htmlFor = 'gbm-seed'
    const rnd = el('button', 'gbm-b', row, X.randomSeed), foot = el('div', 'gbm-foot', card), back = el('button', 'gbm-b', foot, X.close), go = el('button', 'gbm-b go', foot, X.create)
    rnd.type = back.type = go.type = 'button'
    rnd.setAttribute('data-gbm', 'random'); go.setAttribute('data-gbm', 'create'); back.setAttribute('data-gbm', 'close')
    const create = () => { const seed = parseSeed(field.value) || randomSeed(); close(); try { api.fresh(seed) } catch (e) { console.warn('[blocks] new world', e) } }
    field.addEventListener('input', () => { const v = field.value.replace(/[^0-9]/g, '').slice(0, 6); if (v !== field.value) field.value = v })
    // Keys typed into the field stay in it: the game does not read them as its own.
    for (const t of ['keydown', 'keyup', 'keypress']) field.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Enter') { e.preventDefault(); create() } })
    rnd.addEventListener('click', (e) => { e.preventDefault(); field.value = String(randomSeed()) })
    go.addEventListener('click', (e) => { e.preventDefault(); create() })
    back.addEventListener('click', (e) => { e.preventDefault(); close() })
  }
  function ask(erase) {
    if (!win) build()
    warn.classList.toggle('on', !!erase)
    field.value = String(randomSeed())
    win.classList.add('on')
    me.open = true
    if (doc.pointerLockElement && doc.exitPointerLock) doc.exitPointerLock()
  }
  function close() { if (win) win.classList.remove('on'); me.open = false }

  // ---------- lobby ----------
  // The stored lobby choice follows the mode that really runs, and New world is asked once, not on every visit.
  function fixLobby(patch) {
    try {
      const v = G.store.get(STORE_LOBBY, null)
      if (!v || typeof v !== 'object' || !v.options || typeof v.options !== 'object') return
      let changed = false
      for (const k of Object.keys(patch)) if (v.options[k] !== undefined && v.options[k] !== patch[k]) { v.options[k] = patch[k]; changed = true }
      if (changed) G.store.set(STORE_LOBBY, v)
    } catch (_) {}
  }
  fixLobby({ mode: T.mode, world: 'continue' })
  const own = rawMenu && typeof rawMenu === 'object' && Array.isArray(rawMenu.options) ? rawMenu.options.filter((o) => o && typeof o === 'object' && o.key !== 'mode' && o.key !== 'world') : []
  const mine = menuOptions(T, modes, hasSave(), hasSave)
  const ownChoose = rawMenu && typeof rawMenu === 'object' && typeof rawMenu.choose === 'function' ? rawMenu.choose : null
  function choose(sel) {
    const o = (sel && sel.options) || {}
    if (ownChoose) { try { ownChoose(sel) } catch (e) { console.warn('[blocks] menu.choose', e) } }
    if (modes.length > 1 && modes.includes(o.mode)) {
      try { G.store.set(STORE_MODE, o.mode) } catch (_) {}
      if (o.mode !== T.mode) {
        // The other mode is another theme for the whole engine: the page reloads and starts by itself.
        try { G.store.set(STORE_GO, Date.now()) } catch (_) {}
        me.leaving = true
        splash(true)
        setTimeout(() => { try { location.reload() } catch (_) { me.leaving = false; splash(false) } }, 80)
        return
      }
    }
    if (T.worldMenu && o.world === 'new') { wantNew = true; fixLobby({ world: 'continue' }) }
  }
  me.menu = { options: [...own.slice(0, 6 - mine.length), ...mine], choose }
  me.close = close
  // The game starts: the player picked New world in the lobby -> the window; true while the world has to stand.
  me.start = () => { if (me.leaving) return true; if (!wantNew) return false; wantNew = false; ask(); return true }
  // Restart in the pause: the same window, with the warning that this world goes away. Close keeps it.
  me.confirm = () => { if (me.leaving) return false; ask(hasSave()); return true }
  // After the reload of a mode change: the splash stays until the lobby is there, then Play is pressed for the player.
  me.resume = () => {
    let go = 0
    try { go = Number(G.store.get(STORE_GO, 0)) || 0; if (go) G.store.set(STORE_GO, undefined) } catch (_) { go = 0 }
    const age = Date.now() - go
    if (!go || age < 0 || age > GO_MAX) return false
    splash(true)
    const t0 = performance.now()
    let pressed = false
    // Play is pressed until the menu really closes: the first presses can land while the loading screen still holds it.
    const tick = () => {
      const b = doc.querySelector('.gt-play'), up = !!(b && G.title && G.title.open)
      if (pressed && !up) { setTimeout(() => splash(false), 250); return }
      if (performance.now() - t0 > PLAY_WAIT) { splash(false); return }
      if (up) { pressed = true; try { b.click() } catch (_) {} }
      setTimeout(tick, pressed ? 250 : 80)
    }
    setTimeout(tick, 80)
    return true
  }
  return me
}
