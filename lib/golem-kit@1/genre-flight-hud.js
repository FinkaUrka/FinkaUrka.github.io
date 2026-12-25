/*
 * genre-flight-hud.js: экран движка полётов genre-flight.js. Один холст поверх игры: кружок курса мыши (куда
 * летим), крестик носа (куда уйдут пули), упреждение по цели (кружок, куда стрелять), рамки врагов и союзников с
 * дальностью, стрелки к тем, кто за краем экрана, рамка захвата ракеты (сжимается, пока идёт захват), шкала
 * тангажа и горизонт, точка падения бомбы, следующее кольцо гонки, радар. Плашки: скорость, высота, тяга и
 * форсаж, прочность, оружие и нагрев пушки, цель режима, крупные предупреждения (СВАЛИВАНИЕ, ВВЕРХ, РАКЕТА),
 * отметка попадания, красные края при уроне, белая пелена в облаке, строки своего кода (game.hud.line).
 *
 *   const hud = makeFlightHud(T, L, view, sim)
 *   hud.show(on); hud.banner(t, sub, bad, sec); hud.toast(t); hud.hit(kill); hud.hurt(k); hud.sync(dt, rig)
 */
import { makeLines } from './genre-topdown-hooks.js'
import { SPEC, clamp, fwdOf, dirOf, len, sub, norm, dot, leadPoint, pitchOf, rightOf, upOf } from './genre-flight-math.js'
import { goalLine } from './genre-flight-theme.js'

const GREEN = '#7dffb0', AMBER = '#ffc24a', RED = '#ff4a3a'

export function makeFlightHud(T, L, view, sim) {
  const P = L.palette, look = L.look, X = T.texts, US = T.teams.us.color, THEM = T.teams.them.color
  const ink = look.night ? 'rgba(6,4,18,.66)' : 'rgba(14,16,24,.52)'
  const css = `
.gfl{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none;-webkit-user-select:none;user-select:none}
.gfl.on{display:block}
.gfl canvas{position:absolute;inset:0;width:100%;height:100%}
.gfl-fog{position:absolute;inset:0;background:#f4f7fb;opacity:0;transition:opacity .25s}
.gfl-red{position:absolute;inset:0;box-shadow:inset 0 0 140px 30px rgba(255,30,20,.75);opacity:0}
.gfl-box{position:absolute;background:${ink};border-radius:12px;padding:5px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gfl-tc{left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));font-size:18px;white-space:nowrap;text-align:center}
.gfl-tc .us{color:${US}}.gfl-tc .them{color:${THEM}}
.gfl-tc i{display:block;height:6px;border-radius:3px;background:rgba(255,255,255,.2);margin-top:4px;overflow:hidden}.gfl-tc i u{display:block;height:100%;background:${US}}
.gfl-l{left:calc(14px + env(safe-area-inset-left,0px));bottom:calc(var(--golem-pad-left-h,0px) + 18px + env(safe-area-inset-bottom,0px));font-size:14px;line-height:1.35;min-width:150px}
.gfl-l b{font-size:24px;margin-right:3px}
.gfl-r{right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(var(--golem-pad-right-h,0px) + 18px + env(safe-area-inset-bottom,0px));font-size:14px;line-height:1.45;text-align:right;min-width:140px}
.gfl-bar{display:block;height:7px;border-radius:4px;background:rgba(255,255,255,.18);margin-top:3px;overflow:hidden;position:relative}.gfl-bar u{display:block;height:100%;background:${GREEN}}
.gfl-bar.hot u{background:${RED}}.gfl-bar.boost u{background:${AMBER}}
.gfl-lines{position:absolute;left:calc(14px + env(safe-area-inset-left,0px));top:calc(150px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:6px;max-width:min(320px,44vw)}
.gfl-lines .gfl-box{position:static}
.gfl-warn{position:absolute;left:0;right:0;top:60%;text-align:center;font-size:clamp(20px,3.4vw,34px);letter-spacing:.06em;color:${RED};text-shadow:0 2px 0 rgba(0,0,0,.6),0 0 14px rgba(0,0,0,.5)}
.gfl-banner{position:absolute;left:0;right:0;top:22%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .2s,transform .2s}
.gfl-banner.on{opacity:1;transform:scale(1)}
.gfl-banner b{display:block;font-size:clamp(28px,6vw,62px);color:${P.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5)}
.gfl-banner span{display:block;margin-top:6px;font-size:clamp(14px,2.2vw,22px);text-shadow:0 2px 4px #000}
.gfl-banner.bad b{color:${P.danger}}
.gfl-toast{left:50%;transform:translateX(-50%);top:calc(64px + env(safe-area-inset-top,0px));font-size:16px;opacity:0;transition:opacity .25s;white-space:nowrap}
.gfl-toast.on{opacity:1}
@media (max-width:700px){.gfl-tc{font-size:15px}.gfl-l,.gfl-r{font-size:12px;min-width:110px}.gfl-l b{font-size:19px}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gfl'
  root.innerHTML = '<div class="gfl-fog"></div><div class="gfl-red"></div><canvas></canvas><div class="gfl-box gfl-tc"></div><div class="gfl-box gfl-l"></div><div class="gfl-box gfl-r"></div>' +
    '<div class="gfl-lines"></div><div class="gfl-warn"></div><div class="gfl-box gfl-toast"></div><div class="gfl-banner"><b></b><span></span></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { cv: q('canvas'), fog: q('.gfl-fog'), red: q('.gfl-red'), tc: q('.gfl-tc'), l: q('.gfl-l'), r: q('.gfl-r'), warn: q('.gfl-warn'), toast: q('.gfl-toast'), banner: q('.gfl-banner'), bT: q('.gfl-banner b'), bS: q('.gfl-banner span') }
  const put = (e, v) => { if (e && e._v !== v) { e._v = v; e.innerHTML = v; e.style.display = v ? '' : 'none' } }
  const linesBox = q('.gfl-lines'), extraEl = []
  const lines = makeLines((list) => {
    while (extraEl.length < list.length) extraEl.push(linesBox.appendChild(Object.assign(doc.createElement('div'), { className: 'gfl-box' })))
    extraEl.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  const clock = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
  const ctx = el.cv.getContext('2d')
  let W = 0, H = 0, dpr = 1
  function fit() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1)
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr)
    if (w !== el.cv.width || h !== el.cv.height) { el.cv.width = w; el.cv.height = h }
    W = w; H = h
  }

  // ---------- надписи ----------
  let bannerT = 0, toastT = 0, hitT = 0, killT = 0, redK = 0, blink = 0
  function banner(t, s, bad, sec = 2) { el.bT.textContent = t || ''; el.bS.textContent = s || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec }
  function toast(t) { el.toast.textContent = t; el.toast.classList.add('on'); toastT = 1.8 }
  function hit(kill) { hitT = 0.3; if (kill) killT = 0.7 }
  function hurt(k) { redK = Math.min(1, redK + 0.25 + k * 0.6) }
  function show(on) { root.classList.toggle('on', !!on); if (!on) { el.banner.classList.remove('on'); el.toast.classList.remove('on') } }

  // ---------- рисование ----------
  const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke() }
  const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke() }
  function text(t, x, y, color, size = 13, align = 'center') {
    ctx.font = `${look.weight} ${Math.round(size * dpr)}px ${look.font}`
    ctx.textAlign = align; ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(t, x + dpr, y + dpr)
    ctx.fillStyle = color; ctx.fillText(t, x, y)
  }
  // Рамка по углам вокруг машины на экране.
  function brackets(x, y, r, color, w = 2) {
    ctx.strokeStyle = color; ctx.lineWidth = w * dpr
    const k = r * 0.45
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.moveTo(x + sx * r, y + sy * (r - k)); ctx.lineTo(x + sx * r, y + sy * r); ctx.lineTo(x + sx * (r - k), y + sy * r); ctx.stroke() }
  }
  // Стрелка у края экрана к цели за его пределами.
  function edgeArrow(s, color) {
    const cx = W / 2, cy = H / 2
    let dx = s.x * W - cx, dy = s.y * H - cy
    const m = Math.max(Math.abs(dx) / (W * 0.44), Math.abs(dy) / (H * 0.4)) || 1
    dx /= m; dy /= m
    const a = Math.atan2(dy, dx)
    ctx.save(); ctx.translate(cx + dx, cy + dy); ctx.rotate(a)
    ctx.fillStyle = color
    ctx.beginPath(); ctx.moveTo(12 * dpr, 0); ctx.lineTo(-6 * dpr, -7 * dpr); ctx.lineTo(-6 * dpr, 7 * dpr); ctx.closePath(); ctx.fill()
    ctx.restore()
  }
  const km = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + X.kmUnit : Math.round(d) + X.mUnit)

  function drawMarks(p) {
    const S = sim.S
    const lockT = p.lock.target
    for (const u of S.air) {
      if (!u.alive || u === p) continue
      const s = view.screen(u.pos)
      const d = len(sub(u.pos, p.pos))
      const foe = u.team !== p.team
      const color = u.role === 'escort' ? '#ffffff' : foe ? THEM : US
      if (!s.on) { if (foe && d < 6000) edgeArrow(s, color); else if (u.role === 'escort') edgeArrow(s, color); continue }
      const x = s.x * W, y = s.y * H
      const r = clamp(2600 / Math.max(80, d), 7, 34) * dpr
      if (foe) {
        brackets(x, y, r, u === lockT && p.lock.locked ? RED : color)
        text(km(d), x, y + r + 10 * dpr, color, 11)
        // Полоска прочности над целью.
        const hp = u.hp / u.maxHp
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - r, y - r - 7 * dpr, 2 * r, 3 * dpr)
        ctx.fillStyle = color; ctx.fillRect(x - r, y - r - 7 * dpr, 2 * r * hp, 3 * dpr)
      } else {
        ctx.strokeStyle = color; ctx.lineWidth = 2 * dpr
        ctx.beginPath(); ctx.moveTo(x - 7 * dpr, y - 4 * dpr); ctx.lineTo(x, y + 4 * dpr); ctx.lineTo(x + 7 * dpr, y - 4 * dpr); ctx.stroke()
        if (u.role === 'escort') text(u.name, x, y - 14 * dpr, color, 11)
      }
    }
    // Цели на земле (только у удара и зенитки близко): ромбик.
    for (const g of S.ground) {
      if (!g.alive || g.team === p.team) continue
      const d = len(sub(g.pos, p.pos))
      if (g.role !== 'target' && d > 2500) continue
      const s = view.screen(g.pos)
      if (!s.on) { if (g.role === 'target' && T.goal.type === 'strike') edgeArrow(s, AMBER); continue }
      const x = s.x * W, y = s.y * H, r = 7 * dpr
      ctx.strokeStyle = g.role === 'target' ? AMBER : RED; ctx.lineWidth = 2 * dpr
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.stroke()
      if (d < 3000) text(km(d), x, y + r + 9 * dpr, g.role === 'target' ? AMBER : RED, 10)
    }
    // Наземные подопечные.
    for (const g of S.ground) if (g.alive && g.role === 'escort') { const s = view.screen(g.pos); if (s.on) text('▼', s.x * W, s.y * H - 10 * dpr, '#ffffff', 14) }
  }

  function drawReticle(p, rig) {
    const sp = SPEC[p.kind]
    // Кружок курса мыши: куда хочет лететь игрок.
    const aimD = dirOf(rig.yaw, rig.pitch)
    const sa = view.screen([p.pos[0] + aimD[0] * 1500, p.pos[1] + aimD[1] * 1500, p.pos[2] + aimD[2] * 1500])
    if (sa.on && !rig.free) { ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6 * dpr; circle(sa.x * W, sa.y * H, 9 * dpr) }
    // Крестик носа: точка сведения пушек.
    const sn = view.screen(view.noseAt())
    if (sn.on) {
      const x = sn.x * W, y = sn.y * H, r = 11 * dpr
      ctx.strokeStyle = p.gunLock > 0 ? RED : GREEN; ctx.lineWidth = 2 * dpr
      line(x - r, y, x - r * 0.4, y); line(x + r * 0.4, y, x + r, y); line(x, y - r, x, y - r * 0.4); line(x, y + r * 0.4, x, y + r)
      // Дуга нагрева пушки.
      if (p.heat > 0.02) { ctx.strokeStyle = p.heat > 0.8 || p.gunLock > 0 ? RED : AMBER; ctx.beginPath(); ctx.arc(x, y, r + 5 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.heat)); ctx.stroke() }
    }
    // Упреждение: по захваченной или ближайшей цели перед носом.
    let tg = p.lock.target && p.lock.target.type === 'air' ? p.lock.target : null
    if (!tg) {
      let best = 0.9
      const f = fwdOf(p.q)
      for (const u of sim.S.air) { if (!u.alive || u.team === p.team) continue; const to = sub(u.pos, p.pos), d = len(to); if (d > 1500) continue; const c = dot(f, norm(to)); if (c > best) { best = c; tg = u } }
    }
    if (tg) {
      const lp = leadPoint(p.pos, p.vel, tg.pos, tg.vel, sp.bulletV)
      const s = view.screen(lp)
      if (s.on) { ctx.strokeStyle = GREEN; ctx.lineWidth = 2 * dpr; circle(s.x * W, s.y * H, 6 * dpr); ctx.fillStyle = GREEN; ctx.beginPath(); ctx.arc(s.x * W, s.y * H, 2 * dpr, 0, 7); ctx.fill() }
    }
    // Захват ракеты: ромб сжимается к цели, захвачено: красная рамка и надпись.
    const L0 = p.lock
    if (L0.target && L0.target.alive && p.missiles > 0) {
      const s = view.screen(L0.target.pos)
      if (s.on) {
        const x = s.x * W, y = s.y * H, r = (14 + (1 - L0.p) * 40) * dpr
        ctx.strokeStyle = L0.locked ? RED : AMBER; ctx.lineWidth = (L0.locked ? 3 : 2) * dpr
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.stroke()
        if (L0.locked) text(X.locked, x, y - r - 10 * dpr, RED, 13)
      }
    }
    // Точка падения бомбы (самолёт с бомбами, ниже 2,5 км).
    if (p.bombs > 0 && sp.bombR >= 40 && !sim.W.space) {
      const at = sim.bombImpact(p)
      if (at && len(sub(at, p.pos)) < 3000) {
        const s = view.screen(at)
        if (s.on) { const x = s.x * W, y = s.y * H; ctx.strokeStyle = AMBER; ctx.lineWidth = 2 * dpr; circle(x, y, 10 * dpr); line(x - 16 * dpr, y, x - 10 * dpr, y); line(x + 10 * dpr, y, x + 16 * dpr, y) }
      }
    }
    // Отметка попадания.
    if (hitT > 0) {
      const x = W / 2, y = H / 2, r = (10 + (0.3 - hitT) * 20) * dpr
      ctx.strokeStyle = killT > 0 ? RED : '#ffffff'; ctx.lineWidth = 2.4 * dpr
      const sx = sn.on ? sn.x * W : x, sy = sn.on ? sn.y * H : y
      line(sx - r, sy - r, sx - r * 0.45, sy - r * 0.45); line(sx + r, sy - r, sx + r * 0.45, sy - r * 0.45); line(sx - r, sy + r, sx - r * 0.45, sy + r * 0.45); line(sx + r, sy + r, sx + r * 0.45, sy + r * 0.45)
    }
  }
  // Шкала тангажа: горизонт и черточки через 10° вокруг носа (только в кабине и на прямом виде).
  function drawLadder(p, rig) {
    const f = fwdOf(p.q), pitch = pitchOf(f), r = rightOf(p.q)
    const bank = Math.atan2(-r[1], upOf(p.q)[1])
    const cx = W / 2, cy = H / 2, ppd = (H / view.fov) // пикселей на градус
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-bank)
    ctx.strokeStyle = 'rgba(125,255,176,.55)'; ctx.lineWidth = 1.4 * dpr
    for (let d = -60; d <= 60; d += 10) {
      const y = (pitch * 57.3 - d) * ppd
      if (Math.abs(y) > H * 0.32) continue
      const w = (d === 0 ? 120 : 46) * dpr
      if (d < 0) ctx.setLineDash([6 * dpr, 5 * dpr]); else ctx.setLineDash([])
      line(-w - 40 * dpr, y, -40 * dpr, y); line(40 * dpr, y, w + 40 * dpr, y)
      if (d) text(String(Math.abs(d)), -w - 52 * dpr, y, 'rgba(125,255,176,.7)', 10)
    }
    ctx.restore(); ctx.setLineDash([])
  }
  // Радар слева вверху: вверх нос, свои синие, враги красные, цели жёлтые, кольцо следующее голубое.
  function drawRadar(p) {
    const R = 58 * dpr, cx = R + 14 * dpr, cy = R + 14 * dpr
    const range = { jet: 6000, prop: 3500, heli: 2500, ship: 5000, creature: 3000 }[p.kind]
    ctx.fillStyle = 'rgba(8,14,20,.55)'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill()
    ctx.strokeStyle = 'rgba(125,255,176,.35)'; ctx.lineWidth = 1 * dpr; circle(cx, cy, R); circle(cx, cy, R / 2)
    const f = fwdOf(p.q), hy = Math.atan2(-f[0], -f[2])
    const dot2 = (pos, color, size = 3) => {
      const dx = pos[0] - p.pos[0], dz = pos[2] - p.pos[2]
      const c = Math.cos(hy), s = Math.sin(hy)
      let x = dx * c - dz * s, y = dx * s + dz * c
      const d = Math.hypot(x, y), k = R / range
      if (d * k > R - 4 * dpr) { const m = (R - 4 * dpr) / (d * k); x *= m; y *= m }
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx + x * k, cy + y * k, size * dpr, 0, 7); ctx.fill()
    }
    for (const u of sim.S.air) if (u.alive && u !== p) dot2(u.pos, u.role === 'escort' ? '#ffffff' : u.team === p.team ? US : THEM)
    for (const g of sim.S.ground) if (g.alive) dot2(g.pos, g.role === 'escort' ? '#ffffff' : g.role === 'target' ? AMBER : 'rgba(255,90,70,.8)', 2.5)
    const r = sim.S.rings[sim.S.ringI]
    if (r) dot2([r.x, r.y, r.z], '#5ee0ff', 4)
    for (const m of sim.S.missiles) if (m.target === p && m.guided) dot2(m.pos, RED, 2)
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx, cy - 6 * dpr); ctx.lineTo(cx - 4 * dpr, cy + 4 * dpr); ctx.lineTo(cx + 4 * dpr, cy + 4 * dpr); ctx.closePath(); ctx.fill()
  }
  // Следующее кольцо: стрелка, если вне экрана, и дальность.
  function drawRing(p) {
    const r = sim.S.rings[sim.S.ringI]
    if (!r) return
    const s = view.screen([r.x, r.y, r.z])
    if (!s.on) { edgeArrow(s, '#5ee0ff'); return }
    text(km(len(sub([r.x, r.y, r.z], p.pos))), s.x * W, s.y * H + 22 * dpr, '#5ee0ff', 12)
  }
  const G0 = globalThis.Golem || {}

  // ---------- плашки ----------
  function panels(p) {
    const S = sim.S, G = T.goal, sp = SPEC[p.kind]
    const speed = Math.round(len(p.vel) * 3.6)
    const alt = sim.W.space ? Math.round(p.pos[1]) : Math.round(p.pos[1] - sim.W.floor(p.pos[0], p.pos[2]))
    const thr = Math.min(1, p.thr), hot = p.boostLock
    const bk = p.kind === 'creature' ? X.stamina : X.boostBar
    // В космосе высоты нет, у вертолёта нет тяги ручкой (он висит и ходит клавишами).
    put(el.l, `<b>${speed}</b>${X.kmh}` + (sim.W.space ? '' : `<br>${X.alt} <b style="font-size:18px">${alt}</b>${X.mUnit}`) +
      (sp.hover ? '' : `<span class="gfl-bar"><u style="width:${Math.round(thr * 100)}%"></u></span>${X.thr} ${Math.round(p.thr * 100)}%`) +
      (sp.hover ? '' : `<span class="gfl-bar ${hot ? 'hot' : 'boost'}"><u style="width:${Math.round((1 - p.boostHeat) * 100)}%"></u></span>${bk}`) +
      `<span class="gfl-bar ${p.hp / p.maxHp < 0.3 ? 'hot' : ''}"><u style="width:${Math.round((p.hp / p.maxHp) * 100)}%"></u></span>${X.hp}`)
    const ordName = sp.bombR >= 40 ? X.bombs : X.rockets
    put(el.r, `${X.missiles} <b>${p.missiles}</b><br>${ordName} <b>${p.bombs}</b><br>${X.flares} <b>${p.flares}</b>` +
      `<span class="gfl-bar ${p.gunLock > 0 ? 'hot' : ''}"><u style="width:${Math.round((1 - p.heat) * 100)}%"></u></span>${p.gunLock > 0 ? X.overheat : X.heat}`)
    let top = ''
    const time = S.timeLeft > 0 ? ' · ' + clock(S.timeLeft) : ''
    if (G.type === 'team' && sim.match) { const m = sim.match.snap(); top = `<span class="us">${esc(T.teams.us.name)} ${m.score[0]}</span> : <span class="them">${m.score[1]} ${esc(T.teams.them.name)}</span> · ${G.score}${time}` }
    else if (G.type === 'dogfight') top = G.kills ? `${X.kills} ${S.kills}/${G.kills}${time}` : `${X.time}${time}`
    else if (G.type === 'strike') top = `${X.targets} ${S.targetsTotal - S.targetsLeft}/${S.targetsTotal}`
    else if (G.type === 'race') top = `${X.rings} ${S.ringI + (S.lap - 1) * S.rings.length}/${S.rings.length * G.laps}${G.laps > 1 ? ' · ' + X.lap + ' ' + S.lap + '/' + G.laps : ''} · ${clock(G.time ? S.timeLeft : S.t)}`
    else if (G.type === 'escort') { const s = sim.snapshot().escort; top = `${X.escort} ${s.alive}/${s.total}${time}<i><u style="width:${Math.round(s.progress * 100)}%"></u></i>` }
    else top = esc(goalLine(T))
    put(el.tc, top)
    // Крупные предупреждения (мигают).
    let w = ''
    if (S.warn === 'missile') w = X.missileWarn
    else if (p.pullUp) w = X.pullUp
    else if (p.stall) w = X.stall
    else if (p.out > 0) w = X.outOfArea
    else if (S.warn === 'lock') w = X.lockOn
    if (!p.alive && S.respawnT > 0) w = X.respawn.replace('{n}', Math.ceil(S.respawnT))
    if (!p.alive && sim.respawn && sim.respawn.waitOf(p) != null) w = X.respawn.replace('{n}', Math.ceil(sim.respawn.waitOf(p)))
    const on = !w || !p.alive || (blink % 0.6) < 0.4
    put(el.warn, on ? esc(w) : '')
    el.warn.style.color = S.warn === 'lock' && w === X.lockOn ? AMBER : RED
  }

  let panelT = 0
  function sync(dt, rig) {
    const p = sim.player
    fit()
    ctx.clearRect(0, 0, W, H)
    blink += dt
    if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
    if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
    hitT = Math.max(0, hitT - dt); killT = Math.max(0, killT - dt)
    redK = Math.max(0, redK - dt * 0.9)
    el.red.style.opacity = String(Math.max(redK, p.alive && p.hp / p.maxHp < 0.3 ? 0.25 + 0.1 * Math.sin(blink * 6) : 0))
    el.fog.style.opacity = String(clamp(view.cloud * 0.6, 0, 0.6))
    if (p.alive) {
      drawMarks(p)
      drawRing(p)
      if (rig.cockpit) drawLadder(p, rig)
      drawReticle(p, rig)
      drawRadar(p)
    }
    if ((panelT -= dt) <= 0) { panelT = 0.08; panels(p) }
  }
  return { show, banner, toast, hit, hurt, sync, line: lines.line, lines, root }
}
