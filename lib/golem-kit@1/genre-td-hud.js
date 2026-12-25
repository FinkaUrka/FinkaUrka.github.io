/*
 * genre-td-hud.js: экран движка «защита башнями» (DOM поверх холста, общий у 3D и 2D вида): верхняя полоса
 * (жизни, золото, волна, состав следующей волны, «волна раньше» с бонусом, скорость), полоса здоровья босса,
 * надписи по центру, подсказки, кольцо выбора башни у клетки, кольцо башни (улучшить, продать, цель), строки
 * своего кода. Крупные кнопки под палец, портрет и альбом.
 *
 *   const hud = makeHud(T, P, cb)   // cb: build(kind) upgrade() sell() target() close() early() speed() hover(kind | null)
 *   hud.sync(snap) | banner(title, sub, danger, sec) | toast(text) | openBuild(pt, gold) | openTower(t, pt, snap) | close() | show(on) | line(id, text)
 */
import { TOWERS, ROLE_ICON, TOWER_ICON, towerStats } from './genre-td-data.js'
import { drawTower, drawEnemy } from './genre-td-art2d.js'
import { BESTIARY } from './look3d-bestiary-data.js'
import { COLOR_2D } from './genre-td-data.js'
import { fill } from './genre-td-theme.js'

const CSS = `
.td-hud{position:fixed;inset:0;pointer-events:none;font-family:"Trebuchet MS",system-ui,sans-serif;color:#fff;z-index:20;user-select:none;-webkit-user-select:none}
.td-bar{position:absolute;left:calc(8px + env(safe-area-inset-left));right:calc(64px + env(safe-area-inset-right));top:calc(6px + env(safe-area-inset-top));display:flex;gap:6px;align-items:center;flex-wrap:nowrap}
.td-chip{background:rgba(10,14,24,.72);border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:5px 9px;font-weight:700;font-size:16px;white-space:nowrap;display:flex;align-items:center;gap:5px;height:34px;box-sizing:border-box}
.td-chip.warn{background:rgba(160,30,40,.85)}
.td-next{display:flex;gap:4px;align-items:center;overflow:hidden;min-width:0;flex:1 1 auto}
.td-next .td-chip{font-size:13px;padding:3px 7px;gap:3px}
.td-next img{width:22px;height:22px}
.td-btn{pointer-events:auto;cursor:pointer;border:none;border-radius:12px;font:700 15px "Trebuchet MS",system-ui,sans-serif;color:#1a1a1a;background:var(--td-acc);height:40px;padding:0 12px;white-space:nowrap;box-shadow:0 2px 0 rgba(0,0,0,.35)}
.td-btn:active{transform:translateY(2px);box-shadow:none}
.td-btn.dim{background:rgba(10,14,24,.72);color:#fff;border:1px solid rgba(255,255,255,.2)}
.td-btn[hidden]{display:none}
.td-boss{position:absolute;left:50%;top:calc(50px + env(safe-area-inset-top));transform:translateX(-50%);width:min(60vw,420px);text-align:center;font-weight:700;font-size:14px;text-shadow:0 1px 2px #000}
.td-boss i{display:block;height:9px;border-radius:5px;background:rgba(0,0,0,.6);margin-top:3px;overflow:hidden}
.td-boss b{display:block;height:100%;background:linear-gradient(90deg,#ff4a4a,#ffb03a)}
.td-banner{position:absolute;left:0;right:0;top:32%;text-align:center;font-weight:800;font-size:clamp(26px,5vw,46px);text-shadow:0 3px 0 rgba(0,0,0,.45),0 0 18px rgba(0,0,0,.4);opacity:0;transition:opacity .25s,transform .25s;transform:scale(.9)}
.td-banner.on{opacity:1;transform:scale(1)}
.td-banner small{display:block;font-size:.5em;font-weight:700;margin-top:4px}
.td-banner.bad{color:#ff8a8a}
.td-toast{position:absolute;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(10,14,24,.85);padding:8px 14px;border-radius:12px;font-weight:700;opacity:0;transition:opacity .2s}
.td-toast.on{opacity:1}
.td-lines{position:absolute;left:calc(10px + env(safe-area-inset-left));top:calc(50px + env(safe-area-inset-top));font-weight:700;font-size:14px;text-shadow:0 1px 2px #000;display:flex;flex-direction:column;gap:2px}
.td-ring{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none}
.td-ring .it{position:absolute;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;background:rgba(14,18,30,.9);border:2px solid var(--td-acc);pointer-events:auto;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-direction:column;padding:0;color:#fff;font:700 12px "Trebuchet MS",system-ui,sans-serif;box-shadow:0 3px 8px rgba(0,0,0,.4);transition:transform .12s}
.td-ring .it img{width:40px;height:40px;margin-top:-6px}
.td-ring .it span{position:absolute;bottom:-9px;background:rgba(14,18,30,.95);border-radius:8px;padding:1px 6px;font-size:12px;white-space:nowrap}
.td-ring .it.off{opacity:.5;filter:grayscale(.7)}
.td-ring .it:hover{transform:scale(1.1)}
.td-ring .it.txt{font-size:20px}
.td-cap{position:absolute;transform:translate(-50%,0);background:rgba(14,18,30,.92);border-radius:10px;padding:5px 10px;font-size:13px;font-weight:700;white-space:nowrap;text-align:center;pointer-events:none}
.td-cap small{display:block;font-weight:400;opacity:.85}
@media (max-width:640px),(max-height:440px){.td-chip{font-size:14px;height:32px;padding:4px 7px}.td-btn{height:40px;font-size:14px;padding:0 10px}.td-next .td-chip:nth-child(n+4){display:none}}
@media (max-width:480px){.td-bar{flex-wrap:wrap;right:calc(60px + env(safe-area-inset-right))}.td-next{order:5;flex-basis:100%}.td-lines{top:calc(92px + env(safe-area-inset-top))}.td-boss{top:calc(96px + env(safe-area-inset-top))}}
`

export function makeHud(T, P, cb) {
  const X = T.texts, d = document
  if (!d.getElementById('td-css')) { const st = d.createElement('style'); st.id = 'td-css'; st.textContent = CSS; d.head.appendChild(st) }
  const root = d.createElement('div')
  root.className = 'td-hud'
  root.style.setProperty('--td-acc', P.accent || '#ffc93c')
  root.innerHTML = `<div class="td-bar"><div class="td-chip" data-k="lives">❤ <b>0</b></div><div class="td-chip" data-k="gold">🪙 <b>0</b></div><div class="td-chip" data-k="wave"></div><div class="td-next"></div><button class="td-btn" data-k="early"></button><button class="td-btn dim" data-k="speed">×1</button></div>
<div class="td-boss" hidden><span></span><i><b></b></i></div><div class="td-lines"></div><div class="td-banner"></div><div class="td-toast"></div><div class="td-ring"></div>`
  d.body.appendChild(root)
  const $ = (s) => root.querySelector(s)
  const el = { lives: $('[data-k=lives] b'), livesChip: $('[data-k=lives]'), gold: $('[data-k=gold] b'), wave: $('[data-k=wave]'), next: $('.td-next'), early: $('[data-k=early]'), speed: $('[data-k=speed]'), boss: $('.td-boss'), bossName: $('.td-boss span'), bossBar: $('.td-boss b'), lines: $('.td-lines'), banner: $('.td-banner'), toast: $('.td-toast'), ring: $('.td-ring') }
  const tap = (node, fn) => node.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(e) })
  tap(el.early, () => cb.early())
  tap(el.speed, () => cb.speed())

  // Значки башен (их рисунок 2D той же эпохи) и врагов.
  const icons = {}
  for (const t of T.towers) {
    const cv = d.createElement('canvas'); cv.width = cv.height = 96
    const c = cv.getContext('2d'); c.translate(48, 62)
    drawTower(c, 70, t.id, 1, T.era, -Math.PI / 4, 0.3, t.color)
    icons[t.id] = cv.toDataURL()
  }
  const foes = {}
  for (const e of T.enemies) {
    const cv = d.createElement('canvas'); cv.width = cv.height = 48
    const c = cv.getContext('2d'); c.translate(24, 30)
    const arch = (BESTIARY.models[e.model] || {}).arch || 'biped', col = e.color || COLOR_2D[e.model] || P.danger
    drawEnemy(c, arch, 12, col, e.color2, 0.2, 1, false, e.role === 'boss')
    foes[e.id] = cv.toDataURL()
  }

  // ---------- полоса ----------
  let lastKey = ''
  function sync(s) {
    el.lives.textContent = s.lives
    el.livesChip.classList.toggle('warn', s.lives <= Math.max(2, s.lives0 * 0.25))
    el.gold.textContent = s.gold
    el.wave.textContent = s.endless ? fill(X.waveOf, { n: Math.max(1, s.wave) }) : fill(X.wave, { n: Math.max(s.wave, 0), m: s.waves })
    const nk = s.next ? s.next.n + ':' + s.next.list.map((g) => g.id + g.n).join(',') : ''
    if (nk !== lastKey) {
      lastKey = nk
      el.next.innerHTML = s.next ? s.next.list.map((g) => `<div class="td-chip" title="${g.name}"><img src="${foes[g.id] || ''}" alt="">${g.role === 'boss' ? '👑' : '×' + g.n}${g.role === 'flying' ? ' ' + ROLE_ICON.flying : ''}</div>`).join('') : ''
    }
    const early = s.early
    el.early.hidden = early < 0
    el.early.textContent = s.wave === 0 ? '▶ ' + X.start : '▶ ' + fill(X.early, { g: early })
    el.speed.textContent = '⏩ ×' + s.speed
    el.boss.hidden = !s.boss
    if (s.boss) { el.bossName.textContent = '👑 ' + s.boss.name; el.bossBar.style.width = Math.max(0, 100 * s.boss.hp / s.boss.max) + '%' }
  }
  let bannerT = 0, toastT = 0
  function banner(title, sub, bad, sec = 2) {
    el.banner.innerHTML = ''
    el.banner.append(title)
    if (sub) { const sm = d.createElement('small'); sm.textContent = sub; el.banner.append(sm) }
    el.banner.classList.toggle('bad', !!bad)
    el.banner.classList.add('on')
    clearTimeout(bannerT); bannerT = setTimeout(() => el.banner.classList.remove('on'), sec * 1000)
  }
  function toast(t) { el.toast.textContent = t; el.toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.toast.classList.remove('on'), 1400) }

  // ---------- кольца ----------
  let open = null
  const R = () => (innerWidth < 700 || innerHeight < 460 ? 84 : 78)
  function place(items, pt, cap) {
    el.ring.innerHTML = ''
    const r = R(), n = items.length
    // Кольцо целиком на экране: середина отодвигается от краёв.
    const m = r + 36, top = 54 + m * 0.6
    const cx = Math.max(m, Math.min(innerWidth - m, pt.x)), cy = Math.max(top, Math.min(innerHeight - m, pt.y))
    el.ring.style.left = cx + 'px'; el.ring.style.top = cy + 'px'
    items.forEach((it, i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2, b = d.createElement('button')
      b.className = 'it' + (it.off ? ' off' : '') + (it.img ? '' : ' txt')
      b.style.left = Math.cos(a) * r + 'px'; b.style.top = Math.sin(a) * r + 'px'
      b.innerHTML = (it.img ? `<img src="${it.img}" alt="">` : it.icon) + (it.label ? `<span>${it.label}</span>` : '')
      b.title = it.title || ''
      tap(b, () => it.fn())
      b.addEventListener('pointerenter', () => { if (it.hover) it.hover(true); showCap(it.cap) })
      b.addEventListener('pointerleave', () => { if (it.hover) it.hover(false); showCap(cap) })
      el.ring.appendChild(b)
    })
    const c = d.createElement('div'); c.className = 'td-cap'; el.ring.appendChild(c)
    function showCap(t) { c.innerHTML = t || ''; c.style.display = t ? 'block' : 'none'; c.style.left = '0px'; c.style.top = (cy > innerHeight * 0.5 ? -r - 78 : r + 40) + 'px' }
    showCap(cap)
  }
  function openBuild(pt, gold) {
    open = 'build'
    place(T.towers.map((t, i) => {
      const st = towerStats(t.id, 1), cost = TOWERS[t.id].cost
      return {
        img: icons[t.id], label: '🪙' + cost, off: gold < cost, title: t.name,
        cap: `${TOWER_ICON[t.id]} ${t.name} <small>${X['d_' + t.id]}${TOWERS[t.id].air || !st.dmg ? '' : ' · ' + X.ground}</small>`,
        fn: () => cb.build(t.id, i), hover: (on) => cb.hover(on ? t.id : null),
      }
    }), pt, '')
  }
  function openTower(t, pt) {
    open = 'tower'
    const def = T.towers.find((x) => x.id === t.kind) || { name: t.kind }
    const items = [
      t.up != null ? { icon: '⬆', label: '🪙' + t.up, off: false, fn: () => cb.upgrade(), cap: X.upgrade + ' → ' + fill(X.level, { n: t.lv + 1 }), hover: (on) => cb.hover(on ? '+' : null) } : { icon: '★', label: X.max, off: true, fn: () => {} },
      { icon: '💰', label: '+' + t.sell, fn: () => cb.sell(), cap: X.sell },
    ]
    if (t.kind !== 'support') items.push({ icon: '🎯', label: X[t.mode], fn: () => cb.target(), cap: X.target + ': ' + X[t.mode] })
    items.push({ icon: '✕', fn: () => cb.close() })
    place(items, pt, `${TOWER_ICON[t.kind]} ${def.name} · ${fill(X.level, { n: t.lv })}<small>💀 ${t.kills}</small>`)
  }
  function close() { open = null; el.ring.innerHTML = '' }
  function show(on) { root.style.display = on ? '' : 'none'; if (!on) close() }
  const lines = new Map()
  function line(id, text) {
    if (text) lines.set(id, String(text).slice(0, 80)); else lines.delete(id)
    el.lines.innerHTML = ''
    for (const t of lines.values()) { const s = d.createElement('div'); s.textContent = t; el.lines.appendChild(s) }
  }
  return { sync, banner, toast, openBuild, openTower, close, show, line, icons, get open() { return open }, root }
}
