/*
 * genre-topdown-hud.js: экран боя движка genre-topdown.js поверх холста: здоровье, оружие и патроны, строка
 * цели сверху (волна, отсчёт, путь груза, ключ и зона, номер босса), полоса цели под здоровьем (прочность
 * объекта или груза, остаток отсчёта), очки, полоса босса или громилы, крупные надписи, строки своего кода
 * (line, game.hud.line) столбиком под очками. Цвета и шрифт стиля игры (L.look), подписи из темы. Видно только
 * в бою (show), снизу на телефоне место под кнопками.
 * Сеть: team(rows) игроки комнаты под очками (цвет места, имя, здоровье или «вернёшься через»), tags(list)
 * имена над героями; оба строятся при первом вызове (одному их нет).
 */
import { clock } from './genre-topdown-theme.js'
import { makeLines } from './genre-topdown-hooks.js'
import { netText } from './genre-topdown-net.js'
import { makeCityHud } from './genre-topdown-city-hud.js'

// Строка цели: верх экрана и итог забега.
export function goalText(T, S, g) {
  const X = T.texts, G = T.objective, of = (t, n, m) => t.replace('{n}', n).replace('{m}', m)
  switch (G.type) {
    case 'survive': return X.timeLeft.replace('{t}', clock(g.left))
    case 'escort': return X.escort.replace('{name}', G.name) + ' ' + Math.round(g.prog * 100) + '%'
    case 'exit': return (S.key ? X.toExit : X.find.replace('{name}', G.name)) + ' · ' + of(X.zone, g.zone, g.zones)
    case 'bossrush': return of(X.bossOf, Math.max(1, S.bossN), T.bosses.length)
    // Город: строка задания (genre-topdown-city-goal.js).
    case 'city': return g.line || T.title
    default: return S.wave ? X.wave.replace('{n}', S.wave) + ' ' + X.of.replace('{m}', S.waves) : T.title
  }
}
export function makeHud(T, L) {
  const P = L.palette, look = L.look, X = T.texts
  const ink = look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.62)'
  const css = `
.gtd{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none}
.gtd.on{display:block}
.gtd-box{position:absolute;background:${ink};border-radius:12px;padding:6px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gtd-hp{left:calc(12px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));width:min(240px,38vw)}
.gtd-lab{font-size:13px;opacity:.85;display:flex;justify-content:space-between;gap:8px;white-space:nowrap}
.gtd-bar{height:12px;border-radius:7px;background:rgba(255,255,255,.18);overflow:hidden;margin-top:4px}
.gtd-fill{height:100%;width:100%;border-radius:7px;transition:width .15s;background:linear-gradient(90deg,${P.danger},#ff8a6a)}
.gtd-hp .gtd-fill{background:linear-gradient(90deg,#2fd06a,#b6f25a)}
.gtd-hp.low .gtd-fill{background:linear-gradient(90deg,${P.danger},#ffb02e)}
.gtd-wave{left:0;right:0;margin:0 auto;width:fit-content;box-sizing:border-box;top:calc(10px + env(safe-area-inset-top,0px));font-size:16px;text-align:center;max-width:calc(100vw - 2 * min(240px,38vw) - 48px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px));display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;text-wrap:balance;padding-bottom:0;border-bottom:6px solid ${ink};background-clip:padding-box}
.gtd-goal{left:calc(12px + env(safe-area-inset-left,0px));top:calc(62px + env(safe-area-inset-top,0px));width:min(240px,38vw);display:none}
.gtd-goal .gtd-fill{transition:none;background:linear-gradient(90deg,${P.accent},#ffffff)}
.gtd-goal.low .gtd-fill{background:linear-gradient(90deg,${P.danger},#ffb02e)}
html.golem-touch-on .gtd-goal{top:calc(114px + env(safe-area-inset-top,0px))}
.gtd-boss{left:50%;transform:translateX(-50%);top:calc(50px + env(safe-area-inset-top,0px));width:min(420px,60vw);display:none}
.gtd-boss .gtd-lab{font-size:15px;color:${P.accent};opacity:1}
.gtd-rcol{position:absolute;right:calc(70px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(320px,44vw)}
.gtd-rcol .gtd-box{position:static;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.gtd-score{text-align:right;font-size:18px;white-space:nowrap}
.gtd-line{font-size:15px;white-space:nowrap;text-align:right}
.gtd-score small{display:block;font-size:12px;opacity:.8}
.gtd-gun{left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom,0px));font-size:18px;white-space:nowrap;text-align:center;min-width:150px}
.gtd-gun small{font-size:13px;opacity:.8;margin-left:8px}
.gtd-gun .gtd-bar{height:5px}
.gtd-gun .gtd-fill{background:${P.accent}}
html.golem-touch-on .gtd-gun{left:calc(12px + env(safe-area-inset-left,0px));transform:none;bottom:auto;top:calc(62px + env(safe-area-inset-top,0px));min-width:0;font-size:15px}
.gtd-banner{position:absolute;left:0;right:0;top:30%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .25s,transform .25s}
.gtd-banner.on{opacity:1;transform:scale(1)}
.gtd-banner b{display:block;font-size:clamp(30px,6vw,58px);color:${P.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5);letter-spacing:.02em}
.gtd-banner span{display:block;margin-top:6px;font-size:clamp(15px,2.4vw,22px);text-shadow:0 2px 4px #000}
.gtd-banner.bad b{color:${P.danger}}
.gtd-hurt{position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(255,30,30,.55);opacity:0;transition:opacity .4s}
.gtd-hurt.on{opacity:1}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gtd'
  root.innerHTML = '<div class="gtd-hurt"></div><div class="gtd-box gtd-hp"><div class="gtd-lab"><span></span><span></span></div><div class="gtd-bar"><div class="gtd-fill"></div></div></div>' +
    '<div class="gtd-box gtd-goal"><div class="gtd-lab"><span></span><span></span></div><div class="gtd-bar"><div class="gtd-fill"></div></div></div><div class="gtd-box gtd-wave"></div><div class="gtd-box gtd-boss"><div class="gtd-lab"><span></span></div><div class="gtd-bar"><div class="gtd-fill"></div></div></div>' +
    '<div class="gtd-rcol"><div class="gtd-box gtd-score"><span></span><small></small></div></div><div class="gtd-box gtd-gun"><span></span><small></small><div class="gtd-bar"><div class="gtd-fill"></div></div></div><div class="gtd-banner"><b></b><span></span></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = {
    hp: q('.gtd-hp'), hpL: q('.gtd-hp .gtd-lab span'), hpN: q('.gtd-hp .gtd-lab span:last-child'), hpF: q('.gtd-hp .gtd-fill'),
    goal: q('.gtd-goal'), goalL: q('.gtd-goal .gtd-lab span'), goalN: q('.gtd-goal .gtd-lab span:last-child'), goalF: q('.gtd-goal .gtd-fill'),
    wave: q('.gtd-wave'), boss: q('.gtd-boss'), bossL: q('.gtd-boss .gtd-lab span'), bossF: q('.gtd-boss .gtd-fill'),
    score: q('.gtd-score span'), kills: q('.gtd-score small'), gun: q('.gtd-gun span'), ammo: q('.gtd-gun small'), gunF: q('.gtd-gun .gtd-fill'), gunBar: q('.gtd-gun .gtd-bar'),
    banner: q('.gtd-banner'), bT: q('.gtd-banner b'), bS: q('.gtd-banner span'), hurt: q('.gtd-hurt'),
  }
  el.hpL.textContent = X.hp
  // Строки своего кода: свои элементы под очками, текст только textContent.
  const rcol = q('.gtd-rcol'), extra = []
  const lines = makeLines((list) => {
    while (extra.length < list.length) extra.push(rcol.appendChild(Object.assign(doc.createElement('div'), { className: 'gtd-box gtd-line' })))
    extra.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  // Строка задания по центру не заходит на плашки слева (здоровье) и справа (очки, карта): ширина = промежуток между ними,
  // длинная переносится на вторую строку (дальше многоточие), полоса босса тогда ниже её. Сверка при смене текста и раз в секунду.
  let fitKey = '', fitT = 0
  function fitWave(dt) {
    const key = el.wave._v + '|' + innerWidth + 'x' + innerHeight + '|' + el.boss.style.display
    if (key === fitKey && (fitT -= dt) > 0) return
    fitKey = key; fitT = 1
    const hp = el.hp.getBoundingClientRect(), rc = rcol.getBoundingClientRect(), cx = innerWidth / 2
    if (!hp.width) return
    const room = 2 * Math.min(cx - hp.right, (rc.width ? rc.left : innerWidth) - cx) - 24
    el.wave.style.maxWidth = Math.max(140, Math.floor(room)) + 'px'
    // Узкий промежуток и строка не влезла целиком в две: шрифт помельче и до трёх строк.
    el.wave.style.fontSize = el.wave.style.webkitLineClamp = ''
    if (el.wave.scrollHeight > el.wave.clientHeight + 1) { el.wave.style.fontSize = '14px'; el.wave.style.webkitLineClamp = '3' }
    const w = el.wave.getBoundingClientRect()
    el.boss.style.top = w.height > 36 ? Math.ceil(w.bottom + 6) + 'px' : ''
  }
  let bannerT = 0, hurtT = 0
  // Город: деньги, звёзды розыска, жизни и карта (genre-topdown-city-hud.js).
  const cityHud = T.city ? makeCityHud(T, L, root, rcol) : null
  // Сеть: панель игроков и имена над героями (строятся при первом вызове).
  let team = null, tagBox = null
  const tagEls = []
  function teamRows(rows) {
    if (!team) {
      const s2 = doc.createElement('style')
      s2.textContent = `.gtd-team{font-size:14px;display:grid;gap:3px;min-width:150px}.gtd-mate{display:flex;align-items:center;gap:6px;white-space:nowrap}.gtd-mate i{width:10px;height:10px;border-radius:50%;flex:none}.gtd-mate span{overflow:hidden;text-overflow:ellipsis;max-width:110px}.gtd-mate b{margin-left:auto;font-weight:inherit;opacity:.85;font-size:12px}.gtd-mate.out{opacity:.55}
.gtd-tags{position:absolute;inset:0;overflow:hidden}.gtd-tag{position:absolute;transform:translate(-50%,-100%);font-size:13px;padding:1px 7px;border-radius:8px;background:${ink};text-shadow:0 1px 2px #000;white-space:nowrap}`
      doc.head.appendChild(s2)
      team = rcol.insertBefore(Object.assign(doc.createElement('div'), { className: 'gtd-box gtd-team' }), rcol.children[1] || null)
    }
    while (team.children.length < rows.length) { const d = doc.createElement('div'); d.className = 'gtd-mate'; d.append(doc.createElement('i'), doc.createElement('span'), doc.createElement('b')); team.appendChild(d) }
    Array.from(team.children).forEach((d, i) => {
      const r = rows[i]
      d.style.display = r ? '' : 'none'
      if (!r) return
      const cls = 'gtd-mate' + (r.down ? ' out' : '')
      if (d.className !== cls) d.className = cls
      if (d._c !== r.color) { d._c = r.color; d.children[0].style.background = r.color }
      put(d.children[1], r.name + (r.me ? ' (' + netText(T.lang, 'you') + ')' : ''))
      put(d.children[2], r.down ? netText(T.lang, 'back').replace('{t}', Math.ceil(r.down)) : Math.ceil(r.hp) + ' / ' + r.max)
    })
  }
  function tags(list) {
    if (!tagBox) tagBox = root.insertBefore(Object.assign(doc.createElement('div'), { className: 'gtd-tags' }), root.firstChild.nextSibling)
    while (tagEls.length < list.length) tagEls.push(tagBox.appendChild(Object.assign(doc.createElement('div'), { className: 'gtd-tag' })))
    tagEls.forEach((d, i) => {
      const t = list[i]
      d.style.display = t ? '' : 'none'
      if (!t) return
      put(d, t.text)
      d.style.color = t.color; d.style.opacity = t.dim ? '0.55' : '1'
      d.style.left = t.x.toFixed(0) + 'px'; d.style.top = t.y.toFixed(0) + 'px'
    })
  }
  return {
    show(on) { root.classList.toggle('on', !!on) },
    team: teamRows, tags,
    line: lines.line,
    get lines() { return lines.lines },
    banner(title, sub, bad, sec = 2.2) { el.bT.textContent = title || ''; el.bS.textContent = sub || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec },
    hurt() { el.hurt.classList.add('on'); hurtT = 0.25 },
    sync(dt, sim) {
      const S = sim.S, H = S.hero, g = sim.guns
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (hurtT > 0 && (hurtT -= dt) <= 0) el.hurt.classList.remove('on')
      if (cityHud) cityHud.sync(dt, sim)
      put(el.hpN, H.down > 0 ? netText(T.lang, 'back').replace('{t}', Math.ceil(H.down)) : Math.ceil(H.hp) + ' / ' + H.max)
      el.hpF.style.width = Math.max(0, H.hp / H.max * 100).toFixed(1) + '%'
      el.hp.classList.toggle('low', H.hp < H.max * 0.3)
      const gs = sim.goal.snap(), O = S.obj, G = T.objective
      // Неразрывный пробел перед «·»: при переносе точка не начинает строку.
      put(el.wave, goalText(T, S, gs).replace(/ · /g, ' · '))
      // Полоса цели: прочность объекта или груза (у груза «стоит», если рядом враги), остаток отсчёта.
      const bar = O ? O.hp / O.max : G.type === 'survive' ? gs.left / gs.time : G.type === 'exit' && S.pull > 0 ? 1 - S.pull / 6 : -1
      el.goal.style.display = bar >= 0 ? 'block' : 'none'
      if (bar >= 0) {
        put(el.goalL, G.type === 'survive' ? clock(gs.left) : G.name)
        put(el.goalN, O ? (G.type === 'escort' && !O.moving ? X.stopped : Math.ceil(O.hp) + ' / ' + O.max) : '')
        el.goalF.style.width = (Math.max(0, bar) * 100).toFixed(1) + '%'
        el.goal.classList.toggle('low', !!O && bar < 0.3)
      }
      put(el.score, X.score + ' ' + S.score)
      put(el.kills, X.kills + ' ' + S.kills)
      const b = S.boss || S.mini
      el.boss.style.display = b ? 'block' : 'none'
      if (b) { put(el.bossL, sim.defOf(b).name); el.bossF.style.width = (b.hp / b.max * 100).toFixed(1) + '%' }
      fitWave(dt)
      if (T.weapons.length && g.def) {
        const res = g.reserve === Infinity ? '∞' : g.reserve
        put(el.gun, g.def.title || T.weapons.find((w) => w.id === g.cur)?.name || '')
        // Короткая перезарядка лука и мушкета (меньше 0,5 с) не мигает надписью.
        const slow = g.reloading >= 0 && g.def.reload > 0.5
        put(el.ammo, slow ? X.reload : g.def.mag > 1 || g.reserve !== Infinity ? g.mag + ' / ' + res : '')
        el.gunBar.style.visibility = slow ? 'visible' : 'hidden'
        if (g.reloading >= 0) el.gunF.style.width = (g.reloading * 100).toFixed(0) + '%'
      } else { put(el.gun, T.melee ? T.melee.name : ''); put(el.ammo, ''); el.gunBar.style.visibility = 'hidden' }
    },
  }
}
