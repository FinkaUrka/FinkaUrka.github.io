/*
 * genre-blocks-hud.js: экран движка «мир из блоков» (genre-blocks.js) поверх холста: здоровье и сытость, строка
 * цели с шагом и полосой, сутки, панель быстрого выбора из девяти мест (щелчок или касание выбирает), прицел с
 * кольцом прогресса копания (зелёное, когда инструмент ускоряет блок; красная вспышка, когда нужна кирка получше),
 * стрелка к реликвии, крупные надписи и подсказки, строки своего кода (game.hud.line) и окно рюкзака: 27 мест
 * (щелчок по месту рюкзака меняет его с выбранным местом панели), рецепты (доступные сверху, с номерами 1-9 для
 * клавиш), в творчестве палитра всех блоков. Со станками (тема stations):
 * окно открывается и в режиме станка (заголовок «Верстак» или «Печь», его рецепты первыми), рецепт без станка рядом
 * серый с подписью «Нужен верстак рядом», у печи полоса плавки (она же строкой справа, когда окно закрыто).
 * Под водой (view.under): плёнка цвета жидкости поверх кадра, в лаве оранжевая.
 * Значки: блок кубиком из трёх плиток атласа, предмет картинкой 16x16 (genre-blocks-atlas.js). Цвета и шрифт
 * стиля (L.look), подписи из темы. Окно и панель помечены golem-ui: щелчок по ним не ломает блок.
 * Window layout: the bag (27 slots, the hotbar row, the furnace bar, a hint) on the left, the recipes on the right in
 * their own scrolling column, so the window is as tall as the bag and never shows an empty half. On a narrow screen
 * (portrait phone) the columns stack and the whole card scrolls under a pinned header. A new world is made from the
 * pause menu («Начать заново») or the World tile of the main menu, not from here.
 * The card is opaque and the banner and the toast go away when it opens: no text of the game shows through it. A tap
 * on the Use button of a phone that opens a station must not craft: the window takes a click (a recipe, a slot, Close,
 * the dimmed edge) only after a press that began on the window itself. The digit keys follow the numbers on the rows
 * (at a station its recipes go first and get the first numbers).
 */
import { makeLines } from './genre-topdown-hooks.js'
import { TILE } from './genre-blocks-atlas.js'
import { HOT, SLOTS } from './genre-blocks-data.js'

const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] === undefined ? m : o[k]))

export function makeHud(T, L, sim, A, view, on = {}) {
  const Pl = L.palette, look = L.look, X = T.texts, N = T.reg.names, doc = document, creative = sim.creative
  const ink = look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.6)'
  const css = `
.gbk{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none;-webkit-user-select:none;user-select:none}
.gbk.on{display:block}
.gbk-film{position:absolute;inset:0;opacity:0;transition:opacity .12s linear}
.gbk-box{position:absolute;background:${ink};border-radius:12px;padding:6px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gbk-vit{left:calc(12px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));width:min(190px,30vw)}
.gbk-lab{font-size:13px;opacity:.92;display:flex;justify-content:space-between;gap:8px;white-space:nowrap}
.gbk-bar{height:10px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden;margin:3px 0 5px}
.gbk-fill{height:100%;width:100%;border-radius:6px;transition:width .15s}
.gbk-hp .gbk-fill{background:linear-gradient(90deg,#e0413a,#ff8a6a)}
.gbk-food .gbk-fill{background:linear-gradient(90deg,#d8922a,#f5d442)}
.gbk-food .gbk-bar{margin-bottom:0}
.gbk-goal{left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));font-size:15px;text-align:center;min-width:170px;max-width:min(430px,44vw)}
.gbk-goal small{display:block;font-size:12px;opacity:.8}
.gbk-goal .gbk-bar{height:5px;margin:4px 0 0}
.gbk-goal .gbk-fill{background:linear-gradient(90deg,${Pl.accent},#ffffff)}
.gbk-rcol{position:absolute;right:calc(70px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(260px,34vw)}
.gbk-rcol .gbk-box{position:static;font-size:14px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.gbk-day{display:flex;align-items:center;gap:7px}
.gbk-sun{width:16px;height:16px;border-radius:50%;background:#ffd84a;box-shadow:0 0 8px #ffd84a}
.gbk-day.night .gbk-sun{background:#cfd8ff;box-shadow:0 0 8px #8fa4ff}
.gbk-day.dusk .gbk-sun{background:#ff9a5a;box-shadow:0 0 8px #ff9a5a}
.gbk-way{display:flex;align-items:center}.gbk-way b{display:inline-flex;margin-left:6px;transition:transform .1s}
.gbk-cross{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;opacity:.85}
.gbk-cross:before,.gbk-cross:after{content:'';position:absolute;background:#fff;box-shadow:0 0 2px #000}
.gbk-cross:before{left:8px;top:0;width:2px;height:18px}.gbk-cross:after{left:0;top:8px;width:18px;height:2px}
.gbk-ring{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;transform:rotate(-90deg);opacity:0;transition:opacity .1s}
.gbk-ring.on{opacity:1}
.gbk-ring circle{fill:none;stroke-width:3.4}
.gbk-ring .bg{stroke:rgba(0,0,0,.4)}
.gbk-ring .fg{stroke:#fff;stroke-linecap:round;stroke-dasharray:100.6;stroke-dashoffset:100.6}
.gbk-ring.fast .fg{stroke:#8dff6a}
.gbk-ring.bad .fg{stroke:${Pl.danger}}
.gbk-hot{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:4px;padding:5px;background:${ink};border-radius:12px;pointer-events:auto}
.gbk-slot{position:relative;width:44px;height:44px;border-radius:8px;background:rgba(255,255,255,.1);border:2px solid transparent;box-sizing:border-box;flex:none}
.gbk-slot.sel{border-color:${Pl.accent};background:rgba(255,255,255,.24)}
.gbk-slot.bump{animation:gbk-bump .16s ease-out}
@keyframes gbk-bump{0%{transform:scale(1)}45%{transform:scale(1.18)}100%{transform:scale(1)}}
.gbk-slot img{position:absolute;left:3px;top:3px;width:calc(100% - 6px);height:calc(100% - 6px);image-rendering:pixelated;pointer-events:none}
.gbk-slot i{position:absolute;right:3px;bottom:1px;font-style:normal;font-size:12px;text-shadow:0 1px 2px #000,0 0 3px #000}
.gbk-slot u{position:absolute;left:3px;top:1px;text-decoration:none;font-size:10px;opacity:.6}
.gbk-name{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(70px + env(safe-area-inset-bottom,0px));font-size:15px;text-shadow:0 2px 4px #000;opacity:0;transition:opacity .25s;white-space:nowrap}
.gbk-name.on{opacity:1}
.gbk-banner{position:absolute;left:0;right:0;top:24%;text-align:center;opacity:0;transform:scale(.92);transition:opacity .25s,transform .25s}
.gbk-banner.on{opacity:1;transform:scale(1)}
.gbk-banner b{display:block;font-size:clamp(26px,5.2vw,50px);color:${Pl.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5)}
.gbk-banner span{display:block;margin-top:6px;font-size:clamp(15px,2.3vw,21px);text-shadow:0 2px 4px #000}
.gbk-banner.bad b{color:${Pl.danger}}
.gbk-toast{position:absolute;left:50%;top:60%;transform:translateX(-50%);font-size:17px;text-shadow:0 2px 4px #000;opacity:0;transition:opacity .2s;width:max-content;max-width:min(620px,70vw);text-align:center;line-height:1.3}
.gbk-toast.on{opacity:1}
.gbk-win{position:fixed;inset:0;z-index:9350;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.45);pointer-events:auto;font-family:${look.font};font-weight:${look.weight};color:#fff}
.gbk-win.on{display:flex}
.gbk-card{background:${look.night ? 'rgb(14,12,34)' : 'rgb(26,22,44)'};border-radius:16px;padding:14px;max-width:96vw;max-height:94vh;overflow:auto;box-sizing:border-box;box-shadow:0 18px 50px rgba(0,0,0,.45)}
.gbk-card h3{margin:-14px -14px 12px;padding:12px 14px 10px;font-size:17px;display:flex;justify-content:space-between;align-items:center;gap:10px;position:sticky;top:-14px;z-index:2;background:inherit;border-radius:16px 16px 0 0;border-bottom:1px solid rgba(255,255,255,.1);flex:none}
.gbk-ttl{display:flex;align-items:center;gap:9px}.gbk-ttl img{width:28px;height:28px;image-rendering:pixelated;display:none}.gbk-ttl img.on{display:block}
html.gbk-bag-on .golem-pausebtn{visibility:hidden}
.gbk-cols{--side:300px;display:flex;position:relative}
.gbk-cols.side{padding-right:calc(var(--side) + 16px)}
.gbk-left{display:flex;flex-direction:column;flex:none;min-height:236px}
.gbk-grid{display:grid;grid-template-columns:repeat(9,44px);gap:4px}
.gbk-grid.hotrow{margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.2)}
.gbk-hint{margin-top:auto;padding-top:8px;font-size:12px;font-weight:400;opacity:.62;max-width:428px;line-height:1.35}
.gbk-side{position:absolute;top:0;right:0;bottom:0;width:var(--side);overflow-y:auto;padding:0 4px 2px 0;box-sizing:border-box;scrollbar-width:thin}
.gbk-rec{display:flex;flex-direction:column;gap:5px}
.gbk-left .gbk-sub:first-child{margin-top:0}
.gbk-job{display:none;font-size:13px;background:rgba(255,255,255,.1);border-radius:10px;padding:6px 8px;margin-top:10px}
.gbk-job.on{display:block}
.gbk-job .gbk-bar,.gbk-smelt .gbk-bar{height:6px;margin:5px 0 0}
.gbk-job .gbk-fill,.gbk-smelt .gbk-fill{background:linear-gradient(90deg,#ff7a2a,#ffd84a);transition:width .1s linear}
.gbk-smelt{display:none}.gbk-smelt.on{display:block}
.gbk-rec button,.gbk-btn{font:inherit;color:#fff;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.25);border-radius:10px;padding:5px 8px;display:flex;align-items:center;gap:8px;text-align:left;cursor:pointer;min-height:44px}
.gbk-rec button.can{border-color:${Pl.accent};background:rgba(255,255,255,.2)}
.gbk-rec button:disabled{opacity:.5;cursor:default}
.gbk-rec button{min-height:46px;padding:4px 8px}
.gbk-rec button img{width:30px;height:30px;image-rendering:pixelated;flex:none}
.gbk-rec button span{min-width:0;flex:1;font-size:14px;line-height:1.2}
.gbk-rec button small{display:block;font-size:11px;opacity:.8;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gbk-rec button small.at{opacity:1;color:#ffd08a}
.gbk-rec button kbd{margin-left:auto;font:inherit;font-size:11px;opacity:.7;border:1px solid rgba(255,255,255,.4);border-radius:5px;padding:0 5px}
.gbk-btn{display:inline-flex;min-height:36px;font-size:13px}
.gbk-btn.warn{border-color:${Pl.danger}}
.gbk-sub{font-size:12px;opacity:.75;margin:8px 0 4px}
html.golem-touch-on .gbk-hot{bottom:calc(6px + env(safe-area-inset-bottom,0px))}
@media (max-height:500px){.gbk-slot{width:38px;height:38px}.gbk-grid{grid-template-columns:repeat(9,38px)}.gbk-card{padding:10px 12px}.gbk-card h3{margin:-10px -12px 8px;padding:8px 12px;top:-10px}.gbk-cols{--side:min(300px,40vw)}.gbk-left{min-height:min(calc(94vh - 76px),218px)}.gbk-hint{font-size:11px}.gbk-toast{font-size:15px}.gbk-goal{font-size:13px}.gbk-vit{width:min(150px,24vw)}.gbk-lab{font-size:11px}.gbk-bar{height:7px}.gbk-name{bottom:calc(56px + env(safe-area-inset-bottom,0px))}}
@media (max-width:600px){.gbk-cols{display:block}.gbk-cols.side{padding-right:0}.gbk-left{min-height:0}.gbk-side{position:static;width:auto;overflow:visible;padding:0;margin-top:6px}.gbk-hint{display:none}
.gbk-slot{width:34px;height:34px}.gbk-hot{gap:2px;padding:3px}.gbk-grid{grid-template-columns:repeat(9,32px)}.gbk-grid .gbk-slot{width:32px;height:32px}.gbk-goal{top:calc(92px + env(safe-area-inset-top,0px));max-width:92vw}.gbk-rcol{top:calc(150px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px))}
html.golem-touch-on .gbk-hot{bottom:calc(max(var(--golem-pad-left-h,0px),var(--golem-pad-right-h,0px)) + 14px)}
html.golem-touch-on .gbk-name{bottom:calc(max(var(--golem-pad-left-h,0px),var(--golem-pad-right-h,0px)) + 66px)}
.gbk-toast{top:36%;max-width:86vw;font-size:15px}}
@media (max-height:500px) and (min-width:601px){html.golem-touch-on .gbk-toast{max-width:44vw}}
@media (max-width:600px) and (orientation:portrait){.gbk-b1{--gbx:16px!important;--gby:24px!important}.gbk-b2{--gbx:112px!important;--gby:34px!important}.gbk-b3{--gbx:26px!important;--gby:120px!important}.gbk-b4{--gbx:112px!important;--gby:110px!important}.gbk-b5{--gbx:26px!important;--gby:196px!important}.gbk-b6{--gbx:112px!important;--gby:186px!important}}`
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const el = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e }
  const root = el('div', 'gbk', doc.body)
  const film = el('div', 'gbk-film', root)
  const vit = el('div', 'gbk-box gbk-vit', root)
  const bar = (cls, label) => { const w = el('div', cls, vit), lab = el('div', 'gbk-lab', w); el('span', '', lab, label); const n = el('span', '', lab), b = el('div', 'gbk-bar', w), f = el('div', 'gbk-fill', b); return { n, f } }
  const hp = bar('gbk-hp', X.hp), food = creative ? null : bar('gbk-food', X.food)
  const goal = el('div', 'gbk-box gbk-goal', root), goalS = el('small', '', goal), goalT = el('span', '', goal), goalF = el('div', 'gbk-fill', el('div', 'gbk-bar', goal))
  const rcol = el('div', 'gbk-rcol', root)
  const dayBox = el('div', 'gbk-box gbk-day', rcol); el('div', 'gbk-sun', dayBox); const dayT = el('span', '', dayBox)
  const way = el('div', 'gbk-box gbk-way', rcol), wayT = el('span', '', way), wayA = el('b', '', way)
  // Плавка в печи: строка справа, пока окно закрыто.
  const smelt = el('div', 'gbk-box gbk-smelt', rcol), smeltT = el('span', '', smelt), smeltF = el('div', 'gbk-fill', el('div', 'gbk-bar', smelt))
  // Стрелка рисунком: значка-стрелки в шрифте телефона может не быть.
  wayA.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const cross = el('div', 'gbk-cross', root)
  cross.innerHTML = '<svg class="gbk-ring" viewBox="0 0 40 40"><circle class="bg" cx="20" cy="20" r="16"/><circle class="fg" cx="20" cy="20" r="16"/></svg>'
  const ring = cross.firstChild, ringFg = ring.lastChild, RING = 100.6
  const banner = el('div', 'gbk-banner', root), bT = el('b', '', banner), bS = el('span', '', banner)
  const toast = el('div', 'gbk-toast', root), name = el('div', 'gbk-name', root)
  if (creative) { vit.style.display = 'none'; dayBox.style.display = 'none' }

  // ---------- значки ----------
  const icons = new Map(), cv = doc.createElement('canvas'), tcv = doc.createElement('canvas')
  cv.width = cv.height = 48; tcv.width = tcv.height = TILE
  const tileCanvas = (px) => { const c = tcv.getContext('2d'), d = c.createImageData(TILE, TILE); d.data.set(px); c.clearRect(0, 0, TILE, TILE); c.putImageData(d, 0, 0); return tcv }
  // Блок: кубик из трёх плиток (верх, левый и правый бок с затенением); растение и предмет: плоская картинка.
  function iconOf(k) {
    if (icons.has(k)) return icons.get(k)
    const c = cv.getContext('2d'), id = sim.idOf[k], b = id !== undefined ? T.reg.blocks[id] : null
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 48, 48); c.imageSmoothingEnabled = false
    if (b && b.see !== 3) {
      // Грань рисуется на свой холст (затенение красит только её), потом кладётся на значок: бока, затем верх.
      const side = doc.createElement('canvas'); side.width = side.height = 48
      const draw = (tile, m, dark) => { const s = side.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, 48, 48); s.imageSmoothingEnabled = false; s.setTransform(...m); s.drawImage(tileCanvas(A.tile(tile)), 0, 0); if (dark) { s.globalCompositeOperation = 'source-atop'; s.fillStyle = 'rgba(0,0,0,' + dark + ')'; s.fillRect(0, 0, TILE, TILE); s.globalCompositeOperation = 'source-over' } c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(side, 0, 0) }
      draw(b.tiles[1], [1.25, 0.625, 0, 1.375, 4, 14], 0.22)
      draw(b.tiles[1], [1.25, -0.625, 0, 1.375, 24, 24], 0.42)
      draw(b.tiles[0], [1.25, 0.625, -1.25, 0.625, 24, 4], 0)
    } else { c.setTransform(3, 0, 0, 3, 0, 0); c.drawImage(tileCanvas(view.iconPixels(k)), 0, 0) }
    const url = cv.toDataURL()
    icons.set(k, url)
    return url
  }
  function paint(slot, s) {
    const key = s ? s.k + '|' + (creative ? '' : s.n) : ''
    if (slot._k === key) return
    slot._k = key
    if (!slot._img) { slot._img = el('img', '', slot); slot._n = el('i', '', slot) }
    slot._img.style.display = s ? '' : 'none'
    if (s) { slot._img.src = iconOf(s.k); slot._img.alt = N[s.k] || s.k; slot.title = N[s.k] || s.k }
    slot._n.textContent = s && !creative && s.n > 1 ? s.n : ''
  }

  // ---------- панель быстрого выбора ----------
  const hot = el('div', 'gbk-hot golem-ui', root), hotSlots = []
  for (let i = 0; i < HOT; i++) { const s = el('div', 'gbk-slot', hot); el('u', '', s, String(i + 1)); s.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (on.slot) on.slot(i) }); hotSlots.push(s) }

  // ---------- окно рюкзака ----------
  const win = el('div', 'gbk-win golem-ui', doc.body), card = el('div', 'gbk-card', win)
  // Header: the station icon (at a bench or a furnace), the title, Close. A new world is not made here.
  const head = el('h3', '', card), ttl = el('span', 'gbk-ttl', head), ttlImg = el('img', '', ttl), title = el('span', '', ttl, creative ? X.allBlocks : X.bag)
  ttlImg.alt = ''
  const closeBtn = el('button', 'gbk-btn', el('span', '', head), X.close)
  closeBtn.type = 'button'
  const cols = el('div', creative ? 'gbk-cols' : 'gbk-cols side', card), left = el('div', 'gbk-left', cols)
  const bagSub = el('div', 'gbk-sub', left, X.bag)
  bagSub.style.display = 'none'
  const grid = el('div', 'gbk-grid', left), winSlots = []
  const hotRow = el('div', 'gbk-grid hotrow', left)
  const job = el('div', 'gbk-job', left), jobT = el('span', '', job), jobF = el('div', 'gbk-fill', el('div', 'gbk-bar', job))
  el('div', 'gbk-hint', left, creative ? X.pickHint : X.bagHint)
  const side = el('div', 'gbk-side', cols)
  const rec = el('div', 'gbk-rec', side)
  if (creative) side.style.display = 'none'
  // mode: '' рюкзак, bench или furnace: окно открыто у станка.
  let open = false, mode = '', order = []
  const stn = sim.stations
  const AT = { bench: X.atBench, furnace: X.atFurnace }
  const slotClick = (i) => (e) => { e.preventDefault(); if (i < HOT) { if (on.slot) on.slot(i) } else if (on.swap) on.swap(i) ; drawWin() }
  if (!creative) for (let i = HOT; i < SLOTS; i++) { const s = el('div', 'gbk-slot', grid); s.addEventListener('click', slotClick(i)); winSlots[i] = s }
  else for (const k of T.palette) { const s = el('div', 'gbk-slot', grid); paint(s, { k, n: 1 }); s.addEventListener('click', (e) => { e.preventDefault(); if (on.pick) on.pick(k); drawWin() }) }
  for (let i = 0; i < HOT; i++) { const s = el('div', 'gbk-slot', hotRow); el('u', '', s, String(i + 1)); s.addEventListener('click', slotClick(i)); winSlots[i] = s }
  // armed: a press began on the open window. The click of the tap that opened it (a phone button under the card) is not
  // the player's choice and does nothing.
  let armed = false
  win.addEventListener('pointerdown', () => { armed = true }, true)
  win.addEventListener('click', (e) => { if (!armed) { e.preventDefault(); e.stopPropagation() } }, true)
  closeBtn.addEventListener('click', () => { if (on.close) on.close() })
  win.addEventListener('click', (e) => { if (e.target === win && on.close) on.close() })
  const needText = (r) => Object.entries(r.in).map(([k, n]) => (N[k] || k) + ' ' + Math.min(sim.count(k), n) + '/' + n).join(', ')
  function drawWin() {
    if (!open) return
    const S = sim.S
    for (let i = 0; i < SLOTS; i++) if (winSlots[i]) { paint(winSlots[i], S.slots[i]); winSlots[i].classList.toggle('sel', i === S.hot) }
    if (creative) return
    const can = sim.craftable(), near = stn.on ? (stn.near('bench') ? 'b' : '') + (stn.near('furnace') ? 'f' : '') : ''
    const key = mode + '|' + near + '|' + can.map((r) => r.out).join(',') + '|' + T.recipes.map((r) => needText(r)).join(';')
    if (rec._k === key) return
    rec._k = key
    rec.textContent = ''
    // Сделать пока нечего: пустой заголовок не ставим.
    if (can.length) el('div', 'gbk-sub', rec, X.canMake)
    // i: номер рецепта среди доступных (бот щёлкает по нему), -1 недоступен; n: номер на строке (клавиши 1-9).
    const row = (r, i, n) => {
      const b = el('button', i >= 0 ? 'can' : '', rec); b.type = 'button'; b.disabled = i < 0
      const img = el('img', '', b); img.src = iconOf(r.out); img.alt = ''
      const t = el('span', '', b); t.textContent = (N[r.out] || r.out) + (r.n > 1 ? ' ×' + r.n : ''); el('small', '', t, needText(r))
      // Станка рядом нет: рецепт серый, под ним сказано, что поставить.
      if (i < 0 && r.at && !stn.usable(r)) el('small', 'at', t, AT[r.at] || '')
      if (i >= 0 && n < 9) el('kbd', '', b, String(n + 1))
      b._i = i
      if (i >= 0) b.addEventListener('click', (e) => { e.preventDefault(); if (on.craft) on.craft(r); drawWin() })
    }
    // У станка его рецепты идут первыми (порядок остальных прежний).
    const first = (list) => (mode ? [...list.filter((r) => r.at === mode), ...list.filter((r) => r.at !== mode)] : list)
    order = first(can)
    order.forEach((r, n) => row(r, can.indexOf(r), n))
    const rest = first(T.recipes.filter((r) => !can.includes(r)))
    if (rest.length) { el('div', 'gbk-sub', rec, X.needMore); rest.forEach((r) => row(r, -1)) }
  }
  // Полоса плавки: в окне и строкой справа.
  function drawJob() {
    const j = stn.jobs[0], onNow = !!j
    if (job._on !== (onNow && open)) { job._on = onNow && open; job.classList.toggle('on', job._on) }
    if (smelt._on !== (onNow && !open)) { smelt._on = onNow && !open; smelt.classList.toggle('on', smelt._on) }
    if (!j) return
    const text = X.smelting + ': ' + (N[j.out] || j.out) + (stn.jobs.length > 1 ? ' +' + (stn.jobs.length - 1) : ''), w = ((1 - Math.max(0, j.t) / j.total) * 100).toFixed(0) + '%'
    put(open ? jobT : smeltT, text)
    const f = open ? jobF : smeltF
    if (f._w !== w) { f._w = w; f.style.width = w }
  }

  // Строки своего кода: под сутками.
  const extra = []
  const lines = makeLines((list) => {
    while (extra.length < list.length) extra.push(el('div', 'gbk-box', rcol))
    extra.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  let bannerT = 0, toastT = 0, nameT = 0, lastHeld = null, now = 0, denyT = 0, bumpKey = '', bumpN = 0, bumpAt = -9, tagged = false
  // Кнопки телефона в портрете: в ряд из трёх прыжок ложится на стик. Помечаем кнопки по порядку (ломать, ставить,
  // прыжок, рюкзак, полёт, вниз), стиль выше ставит их в два столбца у правого края.
  function tagButtons() {
    const list = doc.querySelectorAll('.golem-touch .golem-tbtn.golem-arc.golem-br')
    if (!list.length) return
    list.forEach((b, i) => b.classList.add('gbk-b' + (i + 1)))
    tagged = true
  }
  return {
    show(v) { root.classList.toggle('on', !!v); if (!v && open) this.panel(false) },
    line: lines.line,
    banner(title, sub, bad, sec = 2.2) { bT.textContent = title || ''; bS.textContent = sub || ''; banner.classList.toggle('bad', !!bad); banner.classList.add('on'); bannerT = sec },
    toast(text, sec = 1.4) { toast.textContent = text || ''; toast.classList.add('on'); toastT = sec },
    // A window over the game (the seed window): the big banner and the toast go away at once.
    hush() { bannerT = 0; toastT = 0; banner.classList.remove('on'); toast.classList.remove('on') },
    // The toast goes away now if it still shows this text (the keg tip after the blast).
    untoast(text) { if (toastT > 0 && toast.textContent === text) { toastT = 0; toast.classList.remove('on') } },
    // Предмет пришёл в рюкзак: его место в панели подпрыгивает, подсказки одного вида за 1,2 с складываются («+3 Камень»).
    bump(key, n = 1) {
      const i = sim.S.slots.findIndex((s, j) => j < HOT && s && s.k === key)
      if (i >= 0) { const s = hotSlots[i]; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump') }
      if (key === bumpKey && now - bumpAt < 1.2) bumpN += n; else { bumpKey = key; bumpN = n }
      bumpAt = now
      this.toast('+' + bumpN + ' ' + (N[key] || key), 1.2)
    },
    // Блок не поддаётся: кольцо прицела вспыхивает красным.
    deny() { denyT = 0.4 },
    // station: bench или furnace: окно у станка (его заголовок и рецепты первыми).
    panel(v, station) {
      open = !!v; mode = open && !creative && stn.on && AT[station] ? station : ''
      armed = false
      if (open) this.hush()
      title.textContent = creative ? X.allBlocks : mode === 'bench' ? X.benchTitle : mode === 'furnace' ? X.furnaceTitle : X.bag
      // At a station: its icon in the header and the bag gets its own label.
      if (mode) ttlImg.src = iconOf(mode)
      ttlImg.classList.toggle('on', !!mode); bagSub.style.display = mode ? '' : 'none'
      // Кнопка паузы набора лежит на «Закрыть» окна во весь экран (телефон в портрете): пока окно открыто, её нет.
      doc.documentElement.classList.toggle('gbk-bag-on', open)
      win.classList.toggle('on', open); rec._k = ''; drawWin()
      // A fresh look every time: the recipes from the top.
      if (open) { side.scrollTop = 0; card.scrollTop = 0 }
    },
    get open() { return open },
    // The available recipes in the order of the rows: the digit n crafts order()[n].
    order() { return open && !creative ? order : sim.craftable() },
    get station() { return mode },
    redraw: drawWin,
    iconOf,
    // Середина места окна на экране (бот щёлкает по нему, как игрок).
    slotRect(i) { const r = winSlots[i] && winSlots[i].getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null },
    // Середина строки рецепта с номером i среди доступных (бот щёлкает по ней, когда номер больше девяти).
    recipeRect(i) {
      const b = [...rec.querySelectorAll('button.can')].find((x) => x._i === i)
      if (!b) return null
      if (b.scrollIntoView) b.scrollIntoView({ block: 'center' })
      const r = b.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    },
    sync(dt, g) {
      const S = sim.S, H = S.hero
      now += dt
      if (!tagged) tagButtons()
      // Камера в жидкости: плёнка её цвета.
      const wet = view.under || ''
      if (film._k !== wet) { film._k = wet; if (wet) film.style.background = view.underColor; film.style.opacity = wet ? '0.25' : '0' }
      // Кольцо прогресса копания.
      if (denyT > 0) denyT -= dt
      const p = S.dig.p, a = S.aim, bad = denyT > 0, ringOn = bad || p > 0.02
      if (ring._on !== ringOn) { ring._on = ringOn; ring.classList.toggle('on', ringOn) }
      if (ringOn) {
        const hk = S.slots[S.hot] ? S.slots[S.hot].k : '', cls = bad ? 'bad' : a && hk && sim.breakTime(a.id, hk) < sim.breakTime(a.id, '') ? 'fast' : ''
        if (ring._c !== cls) { ring._c = cls; ring.classList.toggle('bad', cls === 'bad'); ring.classList.toggle('fast', cls === 'fast') }
        const off = (bad ? 0 : RING * (1 - Math.min(1, p))).toFixed(1)
        if (ringFg._v !== off) { ringFg._v = off; ringFg.style.strokeDashoffset = off }
      }
      if (bannerT > 0 && (bannerT -= dt) <= 0) banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.remove('on')
      if (nameT > 0 && (nameT -= dt) <= 0) name.classList.remove('on')
      put(hp.n, Math.ceil(H.hp) + ''); hp.f.style.width = Math.max(0, H.hp / H.max * 100).toFixed(1) + '%'
      if (food) { put(food.n, Math.ceil(H.food) + ''); food.f.style.width = (H.food * 5).toFixed(1) + '%' }
      put(goalS, g.type === 'sandbox' || g.n < 2 ? (creative ? X.creative : X.survival) : fill(X.step, { n: Math.min(g.i + 1, g.n), m: g.n }))
      put(goalT, g.text)
      goalF.parentNode.style.display = g.need ? '' : 'none'
      if (g.need) goalF.style.width = (g.have / g.need * 100).toFixed(1) + '%'
      if (!creative) { put(dayT, fill(S.phase === 'night' ? X.night : X.day, { n: S.day })); if (dayBox._p !== S.phase) { dayBox._p = S.phase; dayBox.className = 'gbk-box gbk-day ' + S.phase } }
      // Стрелка к ближайшей ненайденной реликвии: поворот относительно взгляда.
      let best = null, bd = 1e9
      if (g.type === 'find') S.relics.forEach((p, i) => { if (S.found.includes(i)) return; const d = Math.hypot(p[0] + 0.5 - H.x, p[2] + 0.5 - H.z); if (d < bd) { bd = d; best = p } })
      way.style.display = best ? '' : 'none'
      if (best) { put(wayT, fill(X.dist, { n: Math.round(bd) })); const a = Math.atan2(-(best[0] + 0.5 - H.x), -(best[2] + 0.5 - H.z)) - H.yaw; wayA.style.transform = 'rotate(' + (-a - Math.PI / 2).toFixed(2) + 'rad)' }
      for (let i = 0; i < HOT; i++) { paint(hotSlots[i], S.slots[i]); if (hotSlots[i]._s !== (i === S.hot)) { hotSlots[i]._s = i === S.hot; hotSlots[i].classList.toggle('sel', i === S.hot) } }
      const held = S.slots[S.hot] ? S.slots[S.hot].k : ''
      if (held !== lastHeld) { lastHeld = held; if (held) { name.textContent = N[held] || held; name.classList.add('on'); nameT = 1.6 } }
      if (open) drawWin()
      if (stn.on) drawJob()
    },
  }
}
