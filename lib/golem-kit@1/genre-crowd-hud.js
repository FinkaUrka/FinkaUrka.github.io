/*
 * genre-crowd-hud.js: экран движка «толпа» (genre-crowd.js) поверх холста: уровень и цель слева сверху, полоса пути
 * (раннер), волн (оборона) или врагов и времени (бой), очки и монеты справа, строки своего кода (game.hud.line)
 * под ними, полоса финала (армия, крепость, великан), числа над отрядами (свой крупно, враги, прочность завалов),
 * крупные надписи, подсказки клавиш на компьютере (ворота и пушка с ценой, строй и атака). Цвета и шрифт стиля
 * игры (L.look). Видно только в игре (show); на телефоне верх ужат, низ свободен под кнопки.
 */
import { makeLines } from './genre-topdown-hooks.js'
import { goalLine, clock } from './genre-crowd-theme.js'

export function makeHud(T, L) {
  const P = L.palette, look = L.look, X = T.texts
  const ink = look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.6)'
  const css = `
.gcr{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none;user-select:none}
.gcr.on{display:block}
.gcr-box{position:absolute;background:${ink};border-radius:12px;padding:6px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gcr-lv{left:calc(10px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));max-width:min(260px,46vw)}
.gcr-lv b{display:block;font-size:16px;white-space:nowrap}
.gcr-lv small{display:block;font-size:12px;opacity:.88;line-height:1.25}
.gcr-prog{left:50%;transform:translateX(-50%);top:calc(12px + env(safe-area-inset-top,0px));width:min(360px,34vw);padding:5px 8px}
.gcr-bar{height:10px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden}
.gcr-fill{height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,${P.accent},#ffffff)}
.gcr-rcol{position:absolute;right:calc(66px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(300px,40vw)}
.gcr-rcol .gcr-box{position:static;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gcr-score{font-size:17px;text-align:right}
.gcr-score small{display:block;font-size:12px;opacity:.85}
.gcr-line{font-size:14px;text-align:right}
.gcr-boss{left:50%;transform:translateX(-50%);top:calc(40px + env(safe-area-inset-top,0px));width:min(420px,56vw);display:none}
.gcr-boss .gcr-lab{font-size:14px;color:${P.accent};margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcr-boss .gcr-fill{background:linear-gradient(90deg,${P.danger},#ff9a6a)}
@media (max-aspect-ratio:1/1){.gcr-prog{top:calc(64px + env(safe-area-inset-top,0px));width:min(320px,62vw)}.gcr-boss{top:calc(86px + env(safe-area-inset-top,0px));width:min(360px,80vw)}.gcr-rcol{right:calc(58px + env(safe-area-inset-right,0px))}}
.gcr-num{position:absolute;left:0;top:0;transform:translate(-50%,-50%);padding:2px 9px;border-radius:999px;font-size:17px;line-height:1.25;text-shadow:0 1px 2px rgba(0,0,0,.6);box-shadow:0 2px 6px rgba(0,0,0,.35);white-space:nowrap;transition:transform .12s}
.gcr-num.ours{background:${T.squad.color};font-size:22px;padding:3px 12px;border:2px solid rgba(255,255,255,.85)}
.gcr-num.foe{background:${P.danger}}
.gcr-num.hp{background:#4a4f5c}
.gcr-num.small{font-size:13px;padding:1px 7px}
.gcr-num.up{transform:translate(-50%,-50%) scale(1.25)}
.gcr-num.down{transform:translate(-50%,-50%) scale(.85);filter:brightness(1.4)}
.gcr-banner{position:absolute;left:0;right:0;top:28%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .25s,transform .25s;padding:0 16px}
.gcr-banner.on{opacity:1;transform:scale(1)}
.gcr-banner b{display:block;font-size:clamp(28px,6vw,56px);color:${P.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5);letter-spacing:.02em}
.gcr-banner span{display:block;margin-top:6px;font-size:clamp(15px,2.4vw,22px);text-shadow:0 2px 4px #000}
.gcr-banner.bad b{color:${P.danger}}
.gcr-toast{position:absolute;left:50%;top:44%;transform:translateX(-50%);font-size:clamp(16px,2.6vw,24px);opacity:0;transition:opacity .2s;text-shadow:0 2px 4px #000;white-space:nowrap}
.gcr-toast.on{opacity:1}
.gcr-keys{left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom,0px));font-size:15px;white-space:nowrap;display:flex;gap:10px;align-items:center}
.gcr-keys i{font-style:normal;padding:2px 8px;border-radius:8px;background:rgba(255,255,255,.14)}
.gcr-keys i.on{background:${P.accent};color:#14181f;text-shadow:none}
.gcr-keys i.off{opacity:.45}
html.golem-touch-on .gcr-keys{display:none}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gcr'
  root.innerHTML = '<div class="gcr-nums"></div><div class="gcr-box gcr-lv"><b></b><small></small></div><div class="gcr-box gcr-prog"><div class="gcr-bar"><div class="gcr-fill"></div></div></div>' +
    '<div class="gcr-rcol"><div class="gcr-box gcr-score"><span></span><small></small></div></div><div class="gcr-box gcr-boss"><div class="gcr-lab"></div><div class="gcr-bar"><div class="gcr-fill"></div></div></div>' +
    '<div class="gcr-box gcr-keys"></div><div class="gcr-banner"><b></b><span></span></div><div class="gcr-toast"></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = {
    nums: q('.gcr-nums'), lv: q('.gcr-lv b'), goal: q('.gcr-lv small'), prog: q('.gcr-prog .gcr-fill'), score: q('.gcr-score span'), sub: q('.gcr-score small'),
    boss: q('.gcr-boss'), bossL: q('.gcr-boss .gcr-lab'), bossF: q('.gcr-boss .gcr-fill'), keys: q('.gcr-keys'), banner: q('.gcr-banner'), bT: q('.gcr-banner b'), bS: q('.gcr-banner span'), toast: q('.gcr-toast'),
  }
  const rcol = q('.gcr-rcol'), extra = []
  const lines = makeLines((list) => {
    while (extra.length < list.length) extra.push(rcol.appendChild(Object.assign(doc.createElement('div'), { className: 'gcr-box gcr-line' })))
    extra.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  const html = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v } }
  let bannerT = 0, toastT = 0
  // Числа над отрядами: пул элементов, позиции из проекции камеры.
  const pool = [], THREE = L.THREE, v3 = new THREE.Vector3()
  function bubbles(list) {
    const c = L.camera, r = L.renderer.domElement.getBoundingClientRect()
    let k = 0
    for (const b of list) {
      v3.set(b.x, b.y, b.z).project(c)
      if (v3.z > 1 || v3.z < -1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) continue
      let d = pool[k]
      if (!d) { d = el.nums.appendChild(doc.createElement('div')); pool.push(d); d._n = null }
      k++
      const cls = 'gcr-num ' + b.kind + (b.small ? ' small' : '')
      if (d._c !== cls) { d._c = cls; d.className = cls }
      const n = +b.text
      if (d._n !== null && d._n !== n && b.kind === 'ours') { d.classList.add(n > d._n ? 'up' : 'down'); clearTimeout(d._t); d._t = setTimeout(() => { d.classList.remove('up', 'down') }, 140) }
      d._n = n
      put(d, String(b.text))
      d.style.display = ''
      d.style.left = (r.left + (v3.x + 1) / 2 * r.width).toFixed(1) + 'px'
      d.style.top = (r.top + (1 - v3.y) / 2 * r.height).toFixed(1) + 'px'
    }
    for (let i = k; i < pool.length; i++) if (pool[i].style.display !== 'none') pool[i].style.display = 'none'
  }
  // Подсказки клавиш на компьютере: ворота и пушка с ценой (оборона), строй и атака (бой).
  function keys(s) {
    if (T.mode === 'run') return ''
    if (T.mode === 'defend') {
      const g = s.placed >= s.maxGates ? 'off' : s.coins >= s.costs.gate ? 'on' : '', c = s.cannons.length >= s.maxCannons ? 'off' : s.coins >= s.costs.cannon ? 'on' : ''
      return `<i class="${g}">G ${X.gate} ×2 · ${s.costs.gate}</i><i class="${c}">C ${X.cannon} · ${s.costs.cannon}</i>`
    }
    const f = (k, n, t) => `<i class="${s.form === n ? 'on' : ''}">${k} ${t}</i>`
    return f(1, 'line', X.formLine) + f(2, 'wedge', X.formWedge) + f(3, 'square', X.formSquare) + `<i class="${s.charge ? 'on' : ''}">␣ ${X.attack}</i>`
  }
  return {
    show(on) { root.classList.toggle('on', !!on); if (!on) bubbles([]) },
    line: lines.line,
    lines,
    banner(title, sub, bad, sec = 2.2) { el.bT.textContent = title || ''; el.bS.textContent = sub || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec },
    toast(t, sec = 1.2) { if (!t) return; el.toast.textContent = t; el.toast.classList.add('on'); toastT = sec },
    bubbles,
    sync(dt, s) {
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!s || s.phase === 'none') return
      put(el.lv, X.levelOf.replace('{n}', s.level).replace('{m}', s.levels))
      put(el.goal, goalLine(T, s.keep, s.left) + (s.mode === 'defend' ? ' · ' + X.wave.replace('{n}', Math.max(1, s.wave)).replace('{m}', s.waves) : '') + (s.keep ? ' · ' + X.units + ' ' + s.count : ''))
      el.prog.style.width = (Math.max(0, Math.min(1, s.progress || 0)) * 100).toFixed(1) + '%'
      put(el.score, X.score + ' ' + s.score)
      put(el.sub, s.mode === 'defend' ? X.coins + ' ' + s.coins + ' · ' + X.line + ' ' + s.garrison : s.mode === 'battle' ? (s.hold ? clock(s.left) + ' · ' : '') + X.line + ' ' + s.line : X.units + ' ' + s.count)
      const b = s.boss
      const showBoss = b && !b.dead && (s.mode !== 'run' || b.dd < 34) && b.kind !== 'army'
      el.boss.style.display = showBoss ? 'block' : 'none'
      if (showBoss) {
        const name = b.kind === 'giant' ? T.boss.name : b.kind === 'fortress' ? T.fortress.name : b.kind === 'stand' ? X.hold + (b.waves ? ' ' + Math.max(1, b.wave) + '/' + b.waves : '') : X.army
        put(el.bossL, name)
        el.bossF.style.width = (b.kind === 'stand' ? 100 * (1 - (b.wave || 0) / Math.max(1, b.waves)) : Math.max(0, Math.min(1, b.hp / Math.max(1, b.max))) * 100).toFixed(1) + '%'
      }
      const k = keys(s)
      el.keys.style.display = k ? '' : 'none'
      if (k) html(el.keys, k)
    },
  }
}
