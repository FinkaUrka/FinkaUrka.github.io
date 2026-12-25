/*
 * genre-behind-hud-battle.js: экран режима «бой на технике» (mode: 'battle') движка genre-behind.js. Поверх игры
 * один холст: кольцо взгляда в центре, кольцо ствола (где на самом деле окажется снаряд, его ширина это круг
 * разброса, сходится, когда башня догнала прицел) с дугой перезарядки, отметка попадания и числа урона, стрелки
 * откуда пришёл урон, полоски брони у видимой техники, радар. Плашки: броня и класс, счёт подбитых и оставшихся,
 * цель (база, волна, время), крупные надписи, короткие сообщения, строки своего кода (game.hud.line).
 *
 *   const hud = makeBattleHud(T, L, view, sim)
 *   hud.show(on); hud.banner(t, sub, bad, sec); hud.toast(t); hud.hit(dmg, kind); hud.hurt(from); hud.sync(dt, aim, gun)
 */
import { makeLines } from './genre-topdown-hooks.js'
import { coneOf } from './genre-behind-battle.js'
import { broken, SHELLS } from './genre-behind-battle-armor.js'
import { seatColor } from './genre-behind-battle-net.js'

// Кольцо ствола: светло-оранжевое, отдельно от белого кольца взгляда.
const GUN_RING = 'rgba(255,184,96,.95)'
// Кольцо ствола на враге по пробитию: борт и корма, лоб, острый угол (рикошет).
const HINT = { good: '#5dff7a', mid: '#ffd23f', bad: '#ff4a3a' }

export function makeBattleHud(T, L, view, sim) {
  // Цвета команд читаются из T.teams при каждом показе: меню ангара может поменять стороны перед боем.
  const P = L.palette, look = L.look, X = T.texts
  const word = (pre, key) => { const k = String(key || ''); return X[pre + k.charAt(0).toUpperCase() + k.slice(1)] || k }
  let US = T.teams.us.color, THEM = T.teams.them.color
  const ink = look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.6)'
  const css = `
.gbt{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none;-webkit-user-select:none;user-select:none}
.gbt.on{display:block}
.gbt canvas.gbt-cv{position:absolute;inset:0;width:100%;height:100%}
.gbt-box{position:absolute;background:${ink};border-radius:12px;padding:5px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gbt-tl{left:calc(10px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));font-size:15px;line-height:1.3;min-width:150px}
.gbt-tl b{font-size:24px;color:#fff;margin-right:4px}
.gbt-bar{display:block;height:8px;border-radius:4px;background:rgba(255,255,255,.18);margin-top:4px;overflow:hidden}.gbt-bar i{display:block;height:100%;background:var(--gbt-us);transition:width .15s}
.gbt-bar.low i{background:#ff4a3a}
.gbt-tc{left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));font-size:19px;white-space:nowrap}
.gbt-tc .us{color:var(--gbt-us)}.gbt-tc .them{color:var(--gbt-them)}
.gbt-rcol{position:absolute;right:calc(66px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(320px,44vw)}
.gbt-rcol .gbt-box{position:static;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.gbt-tr{font-size:15px;text-align:right;line-height:1.3}
.gbt-line{font-size:15px;white-space:nowrap;text-align:right}
.gbt-banner{position:absolute;left:0;right:0;top:22%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .2s,transform .2s}
.gbt-banner.on{opacity:1;transform:scale(1)}
.gbt-banner b{display:block;font-size:clamp(28px,6vw,64px);color:${P.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5)}
.gbt-banner span{display:block;margin-top:6px;font-size:clamp(14px,2.2vw,22px);text-shadow:0 2px 4px #000}
.gbt-banner.bad b{color:${P.danger}}
.gbt-toast{left:50%;transform:translateX(-50%);bottom:calc(var(--golem-pad-right-h,0px) + 20px + env(safe-area-inset-bottom,0px));font-size:17px;opacity:0;transition:opacity .25s;white-space:nowrap}
.gbt-toast.on{opacity:1}
.gbt-sh{display:flex;gap:4px;margin-top:5px}.gbt-sh i{font-style:normal;font-size:12px;padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.12);opacity:.8}
.gbt-sh i.on{background:var(--gbt-us);opacity:1;color:#111;text-shadow:none}.gbt-sh i.out{opacity:.35}
.gbt-spot{left:50%;transform:translateX(-50%);top:calc(56px + env(safe-area-inset-top,0px));font-size:16px;color:#ffd23f;border:1px solid rgba(255,210,63,.6);display:none}
.gbt-spot.on{display:block;animation:gbtSpot 1s ease-in-out infinite}
@keyframes gbtSpot{50%{opacity:.55}}
@media (max-width:700px){.gbt-tc{top:calc(58px + env(safe-area-inset-top,0px));font-size:16px}.gbt-tl{font-size:13px;min-width:120px}.gbt-tl b{font-size:19px}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gbt'
  root.innerHTML = '<canvas class="gbt-cv"></canvas><div class="gbt-box gbt-tl"></div><div class="gbt-box gbt-tc"></div><div class="gbt-rcol"><div class="gbt-box gbt-tr"></div></div>' +
    '<div class="gbt-box gbt-toast"></div><div class="gbt-box gbt-spot"></div><div class="gbt-banner"><b></b><span></span></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  function teamColors() { US = T.teams.us.color; THEM = T.teams.them.color; root.style.setProperty('--gbt-us', US); root.style.setProperty('--gbt-them', THEM) }
  teamColors()
  const el = { spot: q('.gbt-spot'), cv: q('.gbt-cv'), tl: q('.gbt-tl'), tc: q('.gbt-tc'), tr: q('.gbt-tr'), toast: q('.gbt-toast'), banner: q('.gbt-banner'), bT: q('.gbt-banner b'), bS: q('.gbt-banner span') }
  const put = (e, v) => { if (e && e._v !== v) { e._v = v; e.innerHTML = v; e.style.display = v ? '' : 'none' } }
  const rcol = q('.gbt-rcol'), extraEl = []
  const lines = makeLines((list) => {
    while (extraEl.length < list.length) extraEl.push(rcol.appendChild(Object.assign(doc.createElement('div'), { className: 'gbt-box gbt-line' })))
    extraEl.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  const fmt = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (o[k] === undefined ? '' : o[k]))
  const clock = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
  const ctx = el.cv.getContext('2d')
  let W = 0, H = 0, dpr = 1
  function fitCanvas() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1)
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr)
    if (w !== el.cv.width || h !== el.cv.height) { el.cv.width = w; el.cv.height = h }
    W = w; H = h
  }

  // Отметки: попадание (крест в центре), числа урона, стрелки урона по нам.
  const marks = [], nums = [], arrows = []
  let hitT = 0, hitKind = '', killT = 0
  function hit(dmg, kind, at) {
    hitT = 0.35; hitKind = kind || ''
    if (kind === 'kill') killT = 0.6
    if (at) nums.push({ at, text: kind === 'ricochet' ? X.ricochet : String(dmg), t: 1, kind })
    if (nums.length > 12) nums.shift()
  }
  function hurt(from) {
    if (!from) return
    arrows.push({ from, t: 1.6 })
    if (arrows.length > 6) arrows.shift()
  }

  function ring(x, y, r, color, w, a0 = 0, a1 = Math.PI * 2) { ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke() }
  // Шкала снайперского прицела: темнота вокруг круга, тонкий крест с делениями, кратность.
  function scopeMask(cx, cy, zoom, u) {
    const R = Math.min(W, H) * 0.47
    ctx.save()
    ctx.fillStyle = 'rgba(0,0,0,.92)'
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, R, 0, Math.PI * 2, true); ctx.fill('evenodd')
    const grd = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R)
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.55)')
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill()
    ring(cx, cy, R, 'rgba(20,20,20,.95)', 3 * u)
    ctx.strokeStyle = 'rgba(10,10,10,.85)'; ctx.lineWidth = Math.max(1, 1.2 * u)
    const gap = 26 * u
    ctx.beginPath()
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx - gap, cy); ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + R, cy)
    ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + R)
    // Деления: каждые 18 px, крупные через пять (для поправки на дальность и упреждение).
    for (let i = 1; i * 18 * u < R * 0.6; i++) {
      const t = i * 18 * u, l = (i % 5 ? 4 : 8) * u
      ctx.moveTo(cx - t, cy - l); ctx.lineTo(cx - t, cy + l); ctx.moveTo(cx + t, cy - l); ctx.lineTo(cx + t, cy + l)
      ctx.moveTo(cx - l, cy + t); ctx.lineTo(cx + l, cy + t)
    }
    ctx.stroke()
    ctx.font = `${14 * u}px ${look.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    ctx.fillStyle = 'rgba(255,255,255,.9)'
    ctx.fillText((X.scope ? X.scope + ' ' : '') + '×' + String(zoom).replace('.', T.lang === 'en' ? '.' : ','), cx, cy + R + 8 * u > H - 24 * u ? cy + R * 0.8 : cy + R + 8 * u)
    ctx.restore()
    ctx.textBaseline = 'alphabetic'
  }
  function draw(dt, aim, gunAt, rig) {
    fitCanvas()
    ctx.clearRect(0, 0, W, H)
    const S = sim.S, pl = sim.player, cx = W / 2, cy = H / 2, k = dpr
    // Полоски брони над видимой техникой (врагов цветом их команды, союзников нашей).
    for (const u of S.units) {
      if (!u.alive || u === pl) continue
      if (u.team === 1 && !S.pseen.has(u.id)) continue
      const d = Math.hypot(u.x - pl.x, u.z - pl.z)
      if (d > 160) continue
      const s = view.screen([u.x, u.y + (view.topOf ? view.topOf(u) : u.body.h) + 1.6, u.z])
      if (!s.on) continue
      const x = s.x * W, y = s.y * H, w = (u.boss ? 70 : 52) * k, h = 6 * k
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - w / 2 - k, y - k, w + 2 * k, h + 2 * k)
      ctx.fillStyle = u.team ? THEM : US; ctx.fillRect(x - w / 2, y, w * (u.hp / u.maxHp), h)
      // Люди сети: имя всегда и цветом места (как точка в лобби), боты ближе 70 м белым.
      const human = u.human && u.role === 'player'
      if (u.name && (d < 70 || human)) { ctx.font = `${human ? 'bold ' : ''}${12 * k}px ${look.font}`; ctx.textAlign = 'center'; ctx.fillStyle = human ? seatColor(u.seat) : '#fff'; ctx.fillText(u.name, x, y - 4 * k) }
    }
    // Числа урона летят вверх.
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i]; n.t -= dt
      if (n.t <= 0) { nums.splice(i, 1); continue }
      const s = view.screen([n.at[0], n.at[1] + (1 - n.t) * 2.2, n.at[2]])
      if (!s.on) continue
      ctx.font = `bold ${(n.kind === 'kill' ? 26 : 20) * k}px ${look.font}`; ctx.textAlign = 'center'
      ctx.globalAlpha = Math.min(1, n.t * 2)
      ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(n.text, s.x * W, s.y * H)
      ctx.fillStyle = n.kind === 'ricochet' ? '#bfe3ff' : n.kind === 'kill' ? P.gold || '#ffd34d' : '#ffe9a8'; ctx.fillText(n.text, s.x * W, s.y * H)
      ctx.globalAlpha = 1
    }
    if (!pl.alive) return
    const zoom = rig && rig.zoom > 1 ? rig.zoom : 0
    if (zoom) scopeMask(cx, cy, zoom, Math.max(0.75 * k, H / 720))
    // Прицел как в танковых играх: два тонких круга без подложек. Белый: куда смотрит камера (центр
    // экрана). Второй, светло-оранжевый: куда на самом деле смотрит ствол, размером с круг разброса; доезжает до
    // белого, пока башня доворачивается и сводится; на враге красный. Перезарядка тонкой дугой по нему и числом под ним.
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 2 * k
    // Размеры от высоты экрана: на 720 строках белый круг радиусом 14 px, кольцо ствола не меньше 22 px.
    const u = Math.max(0.75 * k, H / 720), lw = Math.max(1.2 * k, 1.6 * u)
    const rw = 14 * u
    if (!zoom) ring(cx, cy, rw, 'rgba(255,255,255,.95)', lw)
    // Кольцо ствола рисуется всегда: светло-оранжевое (на враге красное), точка ствола за экраном или ещё не
    // посчитана: кольцо в центре.
    const s = gunAt ? view.screen(gunAt) : null
    const on = s && s.on && Number.isFinite(s.x) && Number.isFinite(s.y)
    const x = on ? s.x * W : cx, y = on ? s.y * H : cy
    const fov = (view.fov * Math.PI) / 180
    const rc = (Math.tan(coneOf(pl)) / Math.tan(fov / 2)) * (H / 2)
    const r = Number.isFinite(rc) ? Math.max(22 * u, rc) : 22 * u
    ring(x, y, r, gunAt && gunAt.foe ? HINT[gunAt.hint] || '#ff4a3a' : GUN_RING, lw)
    const g = pl.gunDef
    const mg = pl.gun === 'mg', reloading = mg ? pl.mag <= 0 || pl.reload > g.rate : pl.reload > 0 || pl.salvo
    if (reloading) {
      const part = mg ? 1 - pl.reload / g.reload : pl.salvo ? 0 : 1 - pl.reload / g.reload
      ring(x, y, r + 4 * u, 'rgba(255,190,90,.9)', lw, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, part)))
    }
    // Подписи под нижним из двух кругов с зазором, друг под другом: дальность, потом перезарядка или магазин.
    let ly = Math.max(cy + rw, y + r + (reloading ? 4 * u : 0)) + 8 * u
    ctx.font = `${12 * u}px ${look.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    if (aim && !aim.sky && aim.d > 1) {
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      ctx.fillText(Math.round(aim.d) + (X.meters || ' m'), cx, ly)
      ly += 15 * u
    }
    const label = reloading && !(mg && pl.mag > 0) ? Math.max(0, pl.reload).toFixed(1) : mg ? String(pl.mag) : ''
    if (label) {
      ctx.fillStyle = reloading ? 'rgba(255,200,120,.95)' : 'rgba(255,255,255,.85)'
      ctx.fillText(label, cx, ly)
    }
    ctx.restore()
    ctx.textBaseline = 'alphabetic'
    // Попадание: крест у центра; подбил: крупнее и золотой.
    if (hitT > 0) {
      hitT -= dt
      const a = 9 * k + (killT > 0 ? 4 * k : 0), b = 5 * k
      ctx.strokeStyle = killT > 0 ? '#ffd34d' : hitKind === 'ricochet' ? '#bfe3ff' : '#ffffff'; ctx.lineWidth = 1.5 * k
      ctx.beginPath()
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { ctx.moveTo(cx + sx * b, cy + sy * b); ctx.lineTo(cx + sx * a, cy + sy * a) }
      ctx.stroke()
    }
    if (killT > 0) killT -= dt
    // Откуда урон: дуга вокруг центра в сторону стрелка (по камере).
    const camYaw = Math.atan2(-(aim ? aim.dir[0] : 0), -(aim ? aim.dir[2] : -1))
    for (let i = arrows.length - 1; i >= 0; i--) {
      const ar = arrows[i]; ar.t -= dt
      if (ar.t <= 0) { arrows.splice(i, 1); continue }
      const a = Math.atan2(-(ar.from[0] - pl.x), -(ar.from[1] - pl.z)) - camYaw
      const ang = -a - Math.PI / 2, R = 90 * k
      ctx.globalAlpha = Math.min(1, ar.t)
      ring(cx, cy, R, 'rgba(255,70,50,.85)', 2.5 * k, ang - 0.25, ang + 0.25)
      ctx.globalAlpha = 1
    }
    // Радар: мы в центре, вверх куда смотрит камера; враги, которых видим, свои всегда.
    const rr = 58 * k, rx = 14 * k + rr, ry = H - 14 * k - rr - (G_TOUCH() ? 150 * k : 0), range = 120
    ctx.fillStyle = 'rgba(10,12,20,.55)'; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, 7); ctx.fill()
    ring(rx, ry, rr, 'rgba(255,255,255,.35)', 1.5 * k)
    const cs = Math.cos(camYaw), sn = Math.sin(camYaw)
    const toR = (x, z) => {
      const dx = x - pl.x, dz = z - pl.z
      let u = dx * cs - dz * sn, v = dx * sn + dz * cs
      const d = Math.hypot(u, v)
      if (d > range) { u *= range / d; v *= range / d }
      return [rx + (u / range) * (rr - 5 * k), ry + (v / range) * (rr - 5 * k)]
    }
    const dot = (x, z, c, r) => { const p = toR(x, z); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill() }
    // Круги захвата: цветом хозяина, дуга хода захвата цветом берущих, буква точки.
    for (const z of sim.match.zones()) {
      const p = toR(z.x, z.z), zr = Math.max(4 * k, Math.min(rr * 0.35, (z.r / range) * (rr - 5 * k)))
      const oc = z.owner === 0 ? US : z.owner === 1 ? THEM : 'rgba(235,235,235,.9)'
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(p[0], p[1], zr, 0, 7); ctx.fill()
      ring(p[0], p[1], zr, oc, 1.6 * k)
      if ((z.capturing === 0 || z.capturing === 1) && z.progress > 0) ring(p[0], p[1], zr + 2.2 * k, z.capturing ? THEM : US, 2.2 * k, -Math.PI / 2, -Math.PI / 2 + z.progress * Math.PI * 2)
      if (z.label) { ctx.fillStyle = '#fff'; ctx.font = `${Math.round(10 * k)}px ${look.font}`; ctx.textAlign = 'center'; ctx.fillText(z.label, p[0], p[1] + 3.5 * k) }
    }
    for (const u of S.units) if (u.alive && u !== pl && (u.team === 0 || S.pseen.has(u.id))) dot(u.x, u.z, u.team ? THEM : US, (u.boss ? 5 : 3.5) * k)
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(rx, ry - 7 * k); ctx.lineTo(rx - 5 * k, ry + 5 * k); ctx.lineTo(rx + 5 * k, ry + 5 * k); ctx.closePath(); ctx.fill()
  }
  const G_TOUCH = () => !!(globalThis.Golem && globalThis.Golem.isTouch)

  // Снаряды (1 ББ ∞, 2 ОФ 8, 3 БП 5): выбранный цветом команды, кончившийся бледный.
  function shellRow(pl) {
    if (T.shells === false || pl.kind !== 'tank' || pl.gun !== 'cannon' || !pl.ammo) return ''
    return '<span class="gbt-sh">' + SHELLS.map((s, i) => {
      const n = s === 'ap' ? '∞' : pl.ammo[s] || 0
      return `<i class="${pl.shell === s ? 'on' : n === 0 ? 'out' : ''}">${i + 1} ${X['shell' + s.charAt(0).toUpperCase() + s.slice(1) + 'S'] || s} ${n}</i>`
    }).join('') + '</span>'
  }
  let bannerT = 0, toastT = 0, slow = 0
  return {
    show(v) { if (v) { teamColors(); el.tc._v = null } root.classList.toggle('on', !!v) },
    line: lines.line,
    banner(title, sub, bad, sec = 2) { el.bT.textContent = title || ''; el.bS.textContent = sub || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec },
    toast(text) { el.toast.textContent = text; el.toast.classList.add('on'); toastT = 1.6 },
    hit, hurt,
    sync(dt, aim, gunAt, rig) {
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      draw(dt, aim, gunAt, rig)
      if ((slow -= dt) > 0) return
      slow = 0.1
      const S = sim.S, G = T.goal, pl = sim.player
      const hpK = pl.hp / pl.maxHp
      // Класс и оружие словами языка игры, не ключами (heavy, cannon).
      const cls = pl.kind === 'tank' ? word('cls', T.vehicle.class) : word('kind', pl.kind)
      put(el.tl, `<b>${pl.hp}</b><small>/ ${pl.maxHp}</small>` + (pl.name || T.vehicle.name ? ' · ' + (pl.name || T.vehicle.name) : '') +
        `<span class="gbt-bar${hpK < 0.3 ? ' low' : ''}"><i style="width:${Math.round(hpK * 100)}%"></i></span>` +
        `<small>${cls} · ${word('gun', pl.gun)}${broken(pl).map((m) => ' · <span style="color:#ff8a6a">' + (X['mod' + m.charAt(0).toUpperCase() + m.slice(1) + 'S'] || X.modTrack) + ' ' + Math.ceil(pl[m + 'T']) + '</span>').join('')}${pl.boostCd > 0 ? ' · ⚡' + Math.ceil(pl.boostCd) : ' · ⚡'}` +
        `${sim.match.shielded(pl) ? ' · ' + X.shield : ''}${pl.repairing ? ' · ' + X.repairing : ''}</small>` + shellRow(pl))
      const us = S.units.filter((u) => u.alive && u.team === 0).length, them = S.units.filter((u) => u.alive && u.team === 1).length
      let tc = `<span class="us">${us}</span> : <span class="them">${them}</span>`
      const m = sim.match.on ? sim.match.snap() : null
      if (m && m.tickets) tc = `<span class="us">${m.tickets[0]}</span> : <span class="them">${m.tickets[1]}</span>`
      for (const z of sim.match.zones()) {
        if (z.label) tc += ` <span class="${z.owner === 0 ? 'us' : z.owner === 1 ? 'them' : ''}">${z.label}</span>`
        else if (z.id === 'them' && z.progress > 0 && z.capturing === 0) tc += ` · ${X.base} ${Math.round(z.progress * 100)}%`
        else if (z.id === 'us' && z.progress > 0 && z.capturing === 1) tc += ` · <span class="them">${X.base} ${Math.round(z.progress * 100)}%</span>`
      }
      if (m && m.phase === 'overtime') tc += ' · ' + X.overtime + ' ' + clock(m.overtime)
      else if (m && m.limit) tc += ' · ⏱ ' + clock(m.time)
      // Выбит и ждёт возвращения: 3 с кто подбил, дальше «снова в бою через N».
      if (m && m.wait !== null && !pl.alive) {
        const by = pl.lastBy, killed = S.t - pl.deadT < 3 && by
        el.bT.textContent = killed ? fmt(X.killedBy, { name: by.name || '' }) : fmt(X.backIn, { n: Math.ceil(m.wait) })
        el.bS.textContent = ''; el.banner.classList.toggle('bad', !!killed); el.banner.classList.add('on'); bannerT = 0.3
      }
      if (G.type === 'waves') tc += ` · ${X.wave} ${Math.max(1, S.wave)}/${G.waves}`
      if (G.type === 'survive') tc += ' · ⏱ ' + clock(S.timeLeft)
      put(el.tc, tc)
      // Засвет: враги видят наш танк (как лампа в танковых играх).
      const seenMe = pl.alive && sim.spotted && sim.spotted(1, pl)
      if (seenMe && !el.spot.classList.contains('on')) { el.spot.textContent = X.spotted || ''; el.spot.classList.add('on') } else if (!seenMe) el.spot.classList.remove('on')
      put(el.tr, `${X.kills}: <b>${S.kills}</b>` + (S.score ? '<br>★ ' + S.score : ''))
    },
  }
}
