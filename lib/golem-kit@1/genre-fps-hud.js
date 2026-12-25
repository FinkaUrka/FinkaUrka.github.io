/*
 * genre-fps-hud.js: экран боя движка genre-fps.js поверх холста: здоровье и броня, оружие и патроны с полосой
 * перезарядки, строка цели сверху (врагов осталось, отсчёт, ключ и выход, волна, прочность объекта), полоса
 * босса, мини-карта (стены, герой, встревоженные враги, ключ, выход, объект), откуда пришёл урон (дуга у
 * прицела), крупные надписи, короткие подсказки, строки своего кода (game.hud.line) под картой. Цвета и шрифт
 * стиля (L.look), подписи из темы. Видно только в бою (show); на телефоне здоровье и патроны вверху слева,
 * вне места джойстика и кнопок.
 * Портрет телефона (экран уже 4:5): цель своей строкой сверху рядом с паузой, под ней здоровье слева и карта
 * справа (плашки не налезают друг на друга), патроны слева над стиком (ствол справа открыт), кнопки двумя рядами
 * между стиком и огнём (portraitPad), ствол поднят над ними (PORTRAIT_LIFT, ставит genre-fps-view.js).
 */
import { clock, isTeamGoal } from './genre-fps-theme.js'
import { makeLines } from './genre-topdown-hooks.js'
import { WALL, CRATE } from './genre-fps-level.js'
import { makeRadar } from './genre-fps-tac-radar.js'

// Портрет телефона: экран уже 4:5 и управление пальцами.
export const PORTRAIT = 0.8
// На сколько поднять ствол в портрете (доля полуэкрана): нижняя полоса с кнопками его не закрывает.
export const PORTRAIT_LIFT = 0.2
export const isPortrait = (w, h, touch) => !!touch && w > 0 && h > 0 && w / h < PORTRAIT
/**
 * Кнопки портрета: огонь в правом нижнем углу, остальные рядом слева двумя рядами (прыжок и перезарядка внизу, под
 * большим пальцем; смена оружия и присед над ними). Места от правого нижнего угла в px (at), по ширине экрана W:
 * между кнопками и джойстиком в покое (140 px слева) остаётся зазор, на узком экране малые кнопки меньше (не
 * меньше 44 px), а где двум столбцам места нет (экран уже 350 px или кнопки увеличены), они встают одним столбцом.
 * k: размер кнопок из меню («Кнопки 120%»), набор умножает на него размер, а места нет: шаг считаем сами.
 */
export function portraitPad(buttons, W, k = 1) {
  const m = 14, gap = 6, fire = Math.round(86 * k), room = W - 146 - m - fire - 8
  const cols = (room - gap) / 2 >= 44 ? 2 : 1
  const s = Math.max(44, Math.min(Math.round(58 * k), Math.floor(cols > 1 ? (room - gap) / 2 : room)))
  let i = 0
  return buttons.map((b) => {
    if (b.action === 'fire') return { ...b, size: 86, at: { right: m, bottom: m } }
    const col = i % cols, row = Math.floor(i / cols)
    i++
    return { ...b, size: s / k, at: { right: m + fire + 8 + col * (s + gap), bottom: 12 + row * (s + gap) } }
  })
}

// Строка цели: верх экрана и итог забега.
export function goalText(T, S, g) {
  const X = T.texts, G = T.objective
  if (isTeamGoal(G.type)) return teamText(T, g || {})
  // раунды тактического режима: строку цели ведёт своя панель (genre-fps-tac-look.js)
  if (G.type === 'tac') return ''
  switch (G.type) {
    case 'survive': return X.timeLeft.replace('{t}', clock(g.left))
    case 'exit': return S.key ? X.toExit : X.find.replace('{name}', G.name)
    case 'defend': return X.wave.replace('{n}', Math.max(1, g.wave || 1)).replace('{m}', g.waves || 1) + ' · ' + G.name
    case 'boss': return S.boss && S.boss.alert ? T.boss.name : X.killBoss
    default: return X.left.replace('{n}', g.left)
  }
}

// Командная цель: счёт сторон и часы; захват: имя базы, часы и доля захвата.
function teamText(T, g) {
  const X = T.texts, G = T.objective, t = clock(g.time || 0)
  if (G.type === 'capture') {
    const p = g.points && g.points[0], k = p && p.capturing === 0 ? Math.round(p.progress * 100) : 0
    return X.capture.replace('{name}', G.name) + ' · ' + t + (k ? ' · ' + k + '%' : '')
  }
  const s = T.teams.us.name + ' ' + (g.us || 0) + ' : ' + (g.them || 0) + ' ' + T.teams.them.name
  return s + ' · ' + (g.phase === 'overtime' ? X.overtime + ' ' : '') + t
}
// Полоса под строкой цели командного боя: свои очки к пределу или доля захвата базы; -1 без полосы.
function teamBar(T, g) {
  const G = T.objective
  if (G.type === 'capture') { const p = g.points && g.points[0]; return p && p.capturing === 0 ? p.progress : 0 }
  return g.limit ? Math.min(1, (g.us || 0) / g.limit) : -1
}

export function makeHud(T, L, sim) {
  const Pl = L.palette, look = L.look, X = T.texts, lv = sim.level
  const ink = look.night ? 'rgba(6,4,18,.7)' : 'rgba(18,14,30,.58)'
  const css = `
.gfp{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none}
.gfp.on{display:block}
.gfp-box{position:absolute;background:${ink};border-radius:12px;padding:6px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gfp-vit{left:calc(14px + env(safe-area-inset-left,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));width:min(230px,36vw)}
.gfp-lab{font-size:13px;opacity:.9;display:flex;justify-content:space-between;gap:8px;white-space:nowrap}
.gfp-bar{height:11px;border-radius:7px;background:rgba(255,255,255,.18);overflow:hidden;margin:3px 0 5px}
.gfp-fill{height:100%;width:100%;border-radius:7px;transition:width .12s}
.gfp-hp .gfp-fill{background:linear-gradient(90deg,#2fd06a,#b6f25a)}
.gfp-hp.low .gfp-fill{background:linear-gradient(90deg,${Pl.danger},#ffb02e)}
.gfp-ar .gfp-fill{background:linear-gradient(90deg,#3a8dff,#9fd4ff)}
.gfp-gun{right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));text-align:right;min-width:150px}
.gfp-gun b{display:block;font-size:30px;line-height:1.05}
.gfp-gun b small{font-size:16px;opacity:.75;margin-left:4px}
.gfp-gun span{font-size:14px;opacity:.9}
.gfp-gun .gfp-bar{height:4px;margin:4px 0 0;visibility:hidden}
.gfp-gun .gfp-fill{background:${Pl.accent};transition:none}
.gfp-goal{left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));font-size:16px;white-space:nowrap;text-align:center;min-width:180px}
.gfp-goal .gfp-bar{height:6px;margin:4px 0 0;display:none}
.gfp-goal .gfp-fill{background:linear-gradient(90deg,${Pl.accent},#ffffff);transition:none}
.gfp-goal.low .gfp-fill{background:linear-gradient(90deg,${Pl.danger},#ffb02e)}
.gfp-boss{left:50%;transform:translateX(-50%);top:calc(58px + env(safe-area-inset-top,0px));width:min(440px,60vw);display:none}
.gfp-boss .gfp-lab{font-size:15px;color:${Pl.accent}}
.gfp-boss .gfp-fill{background:linear-gradient(90deg,${Pl.danger},#ff8a6a)}
.gfp-rcol{position:absolute;right:calc(70px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(300px,40vw)}
.gfp-rcol .gfp-box{position:static;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.gfp-map{padding:4px;line-height:0}
.gfp.rounds .gfp-goal,.gfp.rounds .gfp-score{display:none}
@media (max-height:500px){.gfp.rounds .gfp-banner b{font-size:clamp(20px,3.6vw,34px)}}
.gfp-map canvas{width:126px;height:126px;border-radius:8px;opacity:.92}
.gfp-score{font-size:15px;white-space:nowrap;text-align:right}
.gfp-line{font-size:14px;white-space:nowrap;text-align:right}
.gfp-banner{position:absolute;left:0;right:0;top:26%;text-align:center;opacity:0;transform:scale(.92);transition:opacity .25s,transform .25s}
.gfp-banner.on{opacity:1;transform:scale(1)}
.gfp-banner b{display:block;font-size:clamp(28px,5.6vw,54px);color:${Pl.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5)}
.gfp-banner span{display:block;margin-top:6px;font-size:clamp(15px,2.3vw,21px);text-shadow:0 2px 4px #000}
.gfp-banner.bad b{color:${Pl.danger}}
.gfp-toast{position:absolute;left:50%;top:62%;transform:translateX(-50%);font-size:18px;text-shadow:0 2px 4px #000;opacity:0;transition:opacity .2s;white-space:nowrap}
.gfp-toast.on{opacity:1}
.gfp-dir{position:absolute;left:50%;top:50%;width:150px;height:150px;margin:-75px 0 0 -75px;border-radius:50%;opacity:0;transition:opacity .35s;border-top:6px solid rgba(255,40,40,.9);filter:drop-shadow(0 0 6px rgba(255,0,0,.6))}
.gfp-dir.on{opacity:1;transition:none}
html.golem-touch-on .gfp-vit{bottom:auto;top:calc(10px + env(safe-area-inset-top,0px));width:min(190px,30vw)}
html.golem-touch-on .gfp-gun{bottom:calc(var(--golem-pad-right-h,0px) + 18px)}
html.golem-touch-on .gfp-goal{top:calc(10px + env(safe-area-inset-top,0px))}
@media (max-height:500px){.gfp-map canvas{width:92px;height:92px}.gfp-gun b{font-size:24px}}
@media (max-aspect-ratio:4/5){
html.golem-touch-on .gfp-goal{left:calc(14px + env(safe-area-inset-left,0px));right:calc(70px + env(safe-area-inset-right,0px));transform:none;min-width:0;overflow:hidden;text-overflow:ellipsis}
html.golem-touch-on .gfp-vit{top:calc(58px + env(safe-area-inset-top,0px));width:min(180px,44vw)}
html.golem-touch-on .gfp-rcol{top:calc(66px + env(safe-area-inset-top,0px));right:calc(14px + env(safe-area-inset-right,0px));max-width:140px}
html.golem-touch-on .gfp-score,html.golem-touch-on .gfp-line{white-space:normal;text-wrap:balance;font-size:13px}
html.golem-touch-on .gfp-map canvas{width:92px;height:92px}
html.golem-touch-on .gfp-boss{left:calc(14px + env(safe-area-inset-left,0px));right:calc(164px + env(safe-area-inset-right,0px));top:calc(144px + env(safe-area-inset-top,0px));transform:none;width:auto}
html.golem-touch-on .gfp-gun{right:auto;left:calc(14px + env(safe-area-inset-left,0px));bottom:calc(var(--golem-pad-left-h,140px) + 16px);text-align:left;min-width:0}
html.golem-touch-on .gfp-gun b{font-size:26px}
html.golem-touch-on .gfp-toast{top:58%;font-size:16px;white-space:normal;width:86vw;text-align:center}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gfp'
  root.innerHTML = '<div class="gfp-dir"></div><div class="gfp-dir"></div><div class="gfp-dir"></div>' +
    '<div class="gfp-box gfp-vit"><div class="gfp-hp"><div class="gfp-lab"><span></span><span></span></div><div class="gfp-bar"><div class="gfp-fill"></div></div></div><div class="gfp-ar"><div class="gfp-lab"><span></span><span></span></div><div class="gfp-bar"><div class="gfp-fill"></div></div></div></div>' +
    '<div class="gfp-box gfp-goal"><span></span><div class="gfp-bar"><div class="gfp-fill"></div></div></div><div class="gfp-box gfp-boss"><div class="gfp-lab"><span></span><span></span></div><div class="gfp-bar"><div class="gfp-fill"></div></div></div>' +
    '<div class="gfp-rcol"><div class="gfp-box gfp-map"><canvas width="126" height="126"></canvas></div><div class="gfp-box gfp-score"></div></div>' +
    '<div class="gfp-box gfp-gun"><b></b><span></span><div class="gfp-bar"><div class="gfp-fill"></div></div></div><div class="gfp-banner"><b></b><span></span></div><div class="gfp-toast"></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = {
    hp: q('.gfp-hp'), hpL: q('.gfp-hp .gfp-lab span'), hpN: q('.gfp-hp .gfp-lab span:last-child'), hpF: q('.gfp-hp .gfp-fill'),
    ar: q('.gfp-ar'), arL: q('.gfp-ar .gfp-lab span'), arN: q('.gfp-ar .gfp-lab span:last-child'), arF: q('.gfp-ar .gfp-fill'),
    goal: q('.gfp-goal'), goalT: q('.gfp-goal span'), goalB: q('.gfp-goal .gfp-bar'), goalF: q('.gfp-goal .gfp-fill'),
    boss: q('.gfp-boss'), bossL: q('.gfp-boss .gfp-lab span'), bossN: q('.gfp-boss .gfp-lab span:last-child'), bossF: q('.gfp-boss .gfp-fill'),
    score: q('.gfp-score'), gun: q('.gfp-gun b'), gunN: q('.gfp-gun span'), gunB: q('.gfp-gun .gfp-bar'), gunF: q('.gfp-gun .gfp-fill'),
    banner: q('.gfp-banner'), bT: q('.gfp-banner b'), bS: q('.gfp-banner span'), toast: q('.gfp-toast'), dirs: [...root.querySelectorAll('.gfp-dir')], map: q('.gfp-map canvas'),
  }
  el.hpL.textContent = X.hp; el.arL.textContent = X.armor
  // Строки своего кода: свои элементы под картой, текст только textContent.
  const rcol = q('.gfp-rcol'), extra = []
  const lines = makeLines((list) => {
    while (extra.length < list.length) extra.push(rcol.appendChild(Object.assign(doc.createElement('div'), { className: 'gfp-box gfp-line' })))
    extra.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  // Мини-карта: стены и ящики один раз на холст, поверх каждый кадр герой, враги и цели.
  const MS = 126, scale = MS / Math.max(lv.W, lv.H), base = doc.createElement('canvas')
  base.width = base.height = MS
  {
    const c = base.getContext('2d')
    c.fillStyle = 'rgba(20,18,30,.85)'; c.fillRect(0, 0, MS, MS)
    const ox = (MS - lv.W * scale) / 2, oz = (MS - lv.H * scale) / 2
    for (let z = 0; z < lv.H; z++) for (let x = 0; x < lv.W; x++) {
      const k = lv.g[z * lv.W + x]
      c.fillStyle = k === WALL ? 'rgba(255,255,255,.12)' : k === CRATE ? 'rgba(200,170,120,.55)' : 'rgba(255,255,255,.5)'
      if (k !== WALL) c.fillRect(ox + x * scale, oz + z * scale, scale + 0.3, scale + 0.3)
    }
    base.userData = { ox, oz }
  }
  const mctx = el.map.getContext('2d'), W2 = sim.world
  // Тактическая карта (lv.tac): вместо мини-карты всего уровня радар вокруг героя с именем места (genre-fps-tac-radar.js).
  const radar = lv.tac ? makeRadar(T, L, sim, root) : null
  if (radar) q('.gfp-map').style.display = 'none'
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  let bannerT = 0, toastT = 0, mapT = 0
  const dirs = el.dirs.map((d) => ({ d, t: 0 }))
  function drawMap() {
    const S = sim.S, H = S.hero, { ox, oz } = base.userData
    const px = (x) => ox + (x / 2 + lv.W / 2) * scale, pz = (z) => oz + (z / 2 + lv.H / 2) * scale
    mctx.drawImage(base, 0, 0)
    const dot = (x, z, r, c) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(px(x), pz(z), r, 0, 7); mctx.fill() }
    if (S.keyAt && !S.key) dot(S.keyAt[0], S.keyAt[1], 3.4, Pl.gold)
    if (lv.exit && T.objective.type === 'exit') dot(W2.wx(lv.exit[0]), W2.wz(lv.exit[1]), 3.4, S.key ? Pl.accent : 'rgba(255,255,255,.6)')
    if (S.obj) dot(S.obj.x, S.obj.z, 4, '#2fd06a')
    // Командный бой: точки и база кружком цвета владельца, союзники точками своей стороны.
    for (const p of S.points || []) { mctx.strokeStyle = p.owner === 0 ? T.teams.us.color : p.owner === 1 ? T.teams.them.color : '#ffffff'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(px(p.x), pz(p.z), Math.max(3, p.r / 2 * scale), 0, 7); mctx.stroke() }
    for (const a of S.allies || []) dot(a.x, a.z, 2.4, T.teams.us.color)
    // Враги: встревоженные и видимые; последние три видны всегда (не искать по углам).
    const few = S.enemies.length <= 3
    for (const e of S.enemies) if (e.alert || e.vis || few || e.seen > S.t) dot(e.x, e.z, e.boss ? 4.5 : 2.4, e.boss ? Pl.danger : '#ff5a5a')
    // Герой: стрелка по взгляду.
    const hx = px(H.x), hz = pz(H.z)
    mctx.fillStyle = '#ffffff'; mctx.beginPath()
    mctx.moveTo(hx - Math.sin(H.yaw) * 6, hz - Math.cos(H.yaw) * 6)
    mctx.lineTo(hx - Math.sin(H.yaw + 2.5) * 4, hz - Math.cos(H.yaw + 2.5) * 4)
    mctx.lineTo(hx - Math.sin(H.yaw - 2.5) * 4, hz - Math.cos(H.yaw - 2.5) * 4)
    mctx.closePath(); mctx.fill()
  }
  return {
    // Корень экрана боя: раунды с зарядом (genre-fps-tac-look.js) ставят класс rounds (без строки цели и счёта) и кладут деньги в плашку здоровья.
    root,
    show(on) { root.classList.toggle('on', !!on) },
    line: lines.line,
    banner(title, sub, bad, sec = 2.2) { el.bT.textContent = title || ''; el.bS.textContent = sub || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec },
    toast(text, sec = 1.4) { el.toast.textContent = text || ''; el.toast.classList.add('on'); toastT = sec },
    // Урон из точки (x, z): дуга у прицела в сторону врага.
    hurt(x, z) {
      const H = sim.S.hero, a = Math.atan2(-(x - H.x), -(z - H.z)) - H.yaw, slot = dirs.reduce((m, d) => (d.t < m.t ? d : m), dirs[0])
      slot.t = 0.6; slot.d.style.transform = 'rotate(' + (-a).toFixed(3) + 'rad)'; slot.d.classList.add('on')
    },
    sync(dt, gs) {
      const S = sim.S, H = S.hero, g = sim.guns
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      for (const d of dirs) if (d.t > 0 && (d.t -= dt) <= 0) d.d.classList.remove('on')
      put(el.hpN, Math.ceil(H.hp) + ''); el.hpF.style.width = Math.max(0, H.hp / H.max * 100).toFixed(1) + '%'; el.hp.classList.toggle('low', H.hp < H.max * 0.3)
      put(el.arN, Math.round(H.armor) + ''); el.arF.style.width = Math.max(0, H.armor).toFixed(1) + '%'
      put(el.goalT, goalText(T, S, gs))
      const G = T.objective, O = S.obj
      const bar = isTeamGoal(G.type) ? teamBar(T, gs) : O ? O.hp / O.max : G.type === 'survive' ? gs.left / gs.time : G.type === 'clear' && gs.total ? 1 - gs.left / gs.total : -1
      el.goalB.style.display = bar >= 0 ? 'block' : 'none'
      if (bar >= 0) { el.goalF.style.width = (Math.max(0, bar) * 100).toFixed(1) + '%'; el.goal.classList.toggle('low', !!O && bar < 0.3) }
      put(el.score, X.score + ' ' + S.score + ' · ' + X.kills + ' ' + S.kills)
      const b = S.boss && S.boss.alert ? S.boss : null
      el.boss.style.display = b ? 'block' : 'none'
      if (b) { put(el.bossL, T.boss.name); put(el.bossN, Math.ceil(b.hp) + ''); el.bossF.style.width = (b.hp / b.max * 100).toFixed(1) + '%' }
      const def = g.def, gun = def ? sim.gunOf(g.cur) : null
      if (gun) {
        const res = g.reserve === Infinity ? '∞' : g.reserve, key = g.mag + '/' + res
        if (el.gun._v !== key) { el.gun._v = key; el.gun.textContent = String(g.mag); el.gun.append(Object.assign(doc.createElement('small'), { textContent: '/ ' + res })) }
        const slow = g.reloading >= 0 && def.reload > 0.5
        put(el.gunN, slow ? X.reload : gun.name)
        el.gunB.style.visibility = slow ? 'visible' : 'hidden'
        if (slow) el.gunF.style.width = (g.reloading * 100).toFixed(0) + '%'
      }
      if (radar) radar.sync(dt)
      else if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap() }
    },
  }
}
