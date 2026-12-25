/*
 * team-feed-hud.js: экран командного матча поверх игры, общий для боя на технике (genre-behind, mode: 'battle') и
 * шутера (genre-fps): лента подбитых справа сверху (до 5 строк, каждая 6 с), плашка серии и «несколько подряд» над
 * прицелом, таблица по Tab и итоговая таблица в конце. Весь текст приходит готовым (игра даёт его на языке человека),
 * цвета и шрифт из look; имена кладутся только через textContent. Вес и плашки как у genre-behind-hud-battle.js и
 * genre-fps-hud.js: тёмная полупрозрачная подложка, скругление 12 px, тень текста, цифры моноширинные.
 *
 *   const feed = makeFeedHud({ font, weight, night, us, them, accent, gold, danger }, { top, right })
 *   feed.kill({ a: 'Ivan', b: 'Bot 3', at: 0, bt: 1, how: '120 mm', plus: '+ Max', mine: true })
 *   feed.burst(title, sub)                       // серия или несколько подряд: крупно над прицелом, 1.8 с
 *   feed.board(on, { title, cols, rows, teams }) // Tab: cols — подписи [имя, K, D, A, урон, захват]
 *   feed.end({ title, sub, bad, cols, rows, teams }); feed.hide(); feed.sync(dt); feed.show(on); feed.destroy()
 *
 * rows: [{ name, team, kills, deaths, assists, damage, cap, me }] (как board() из team-match.js с именами).
 */

export const FEED_LINES = 5
export const FEED_SEC = 6
const KEYS = ['kills', 'deaths', 'assists', 'damage', 'cap']

export function makeFeedHud(look = {}, at = {}) {
  const font = look.font || 'system-ui,sans-serif', weight = look.weight || 600
  const US = look.us || '#4aa3ff', THEM = look.them || '#ff5a4a'
  const accent = look.accent || '#ffd34d', gold = look.gold || '#ffd34d', danger = look.danger || '#ff4a3a'
  const ink = look.ink || (look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.6)')
  const top = at.top || 'calc(150px + env(safe-area-inset-top,0px))'
  const right = at.right || 'calc(66px + env(safe-area-inset-right,0px))'
  const css = `
.gtf{position:fixed;inset:0;pointer-events:none;z-index:9305;font-family:${font};font-weight:${weight};color:#fff;-webkit-user-select:none;user-select:none}
.gtf.off{display:none}
.gtf-feed{position:absolute;top:${top};right:${right};display:flex;flex-direction:column;align-items:flex-end;gap:4px;max-width:min(360px,46vw)}
.gtf-row{background:${ink};border-radius:12px;padding:3px 10px;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;text-shadow:0 1px 2px #000;transition:opacity .4s}
.gtf-row.mine{box-shadow:inset 0 0 0 1.5px ${accent}}
.gtf-row i{font-style:normal;opacity:.75;margin:0 6px}
.gtf-row small{opacity:.8;margin-left:6px}
.gtf-burst{position:absolute;left:0;right:0;top:34%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .18s,transform .18s}
.gtf-burst.on{opacity:1;transform:scale(1)}
.gtf-burst b{display:block;font-size:clamp(20px,3.4vw,34px);color:${gold};text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 14px rgba(0,0,0,.45)}
.gtf-burst span{display:block;margin-top:2px;font-size:clamp(13px,1.8vw,17px);text-shadow:0 2px 4px #000}
.gtf-tab{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:${ink};border-radius:14px;padding:12px 16px;min-width:min(560px,92vw);max-width:96vw;max-height:84vh;overflow:auto;text-shadow:0 1px 2px #000;display:none}
.gtf-tab.on{display:block}
.gtf-tab h3{margin:0 0 2px;font-size:clamp(20px,3vw,30px);text-align:center;color:${accent}}
.gtf-tab.bad h3{color:${danger}}
.gtf-tab p{margin:0 0 8px;text-align:center;font-size:15px;opacity:.9}
.gtf-sides{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
.gtf-sides table{border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums;flex:1 1 240px}
.gtf-sides th{font-size:12px;opacity:.75;font-weight:inherit;padding:2px 6px;text-align:right}
.gtf-sides th:first-child,.gtf-sides td:first-child{text-align:left;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gtf-sides td{padding:3px 6px;text-align:right;border-top:1px solid rgba(255,255,255,.08)}
.gtf-sides tr.me td{background:rgba(255,255,255,.1)}
.gtf-sides caption{text-align:left;font-size:15px;padding:0 6px 4px}
@media (max-width:700px){.gtf-row{font-size:12px;padding:2px 8px}.gtf-sides table{font-size:12px}.gtf-feed{max-width:58vw}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gtf'
  const mk = (tag, cls, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e }
  const feedEl = mk('div', 'gtf-feed', root)
  const burstEl = mk('div', 'gtf-burst', root), burstT = mk('b', '', burstEl), burstS = mk('span', '', burstEl)
  const tabEl = mk('div', 'gtf-tab', root), tabH = mk('h3', '', tabEl), tabP = mk('p', '', tabEl), sides = mk('div', 'gtf-sides', tabEl)
  doc.body.appendChild(root)

  const lines = []
  let burstLeft = 0, ended = false

  function kill(e = {}) {
    const row = mk('div', 'gtf-row' + (e.mine ? ' mine' : ''))
    const name = (text, team) => { const s = mk('span', '', row); s.textContent = text || ''; s.style.color = team === 0 ? US : team === 1 ? THEM : '#fff' }
    if (e.a) name(e.a, e.at)
    mk('i', '', row).textContent = e.how || '✖'
    name(e.b, e.bt)
    if (e.plus) mk('small', '', row).textContent = e.plus
    feedEl.appendChild(row)
    lines.push({ row, t: FEED_SEC })
    while (lines.length > FEED_LINES) lines.shift().row.remove()
  }

  function burst(title, sub, sec = 1.8) {
    burstT.textContent = title || ''; burstS.textContent = sub || ''
    burstEl.classList.add('on'); burstLeft = sec
  }

  // Таблица двумя сторонами; teams — подписи сторон [свои, чужие] (по желанию).
  function fill(d = {}) {
    tabH.textContent = d.title || ''; tabH.style.display = d.title ? '' : 'none'
    tabP.textContent = d.sub || ''; tabP.style.display = d.sub ? '' : 'none'
    tabEl.classList.toggle('bad', !!d.bad)
    sides.textContent = ''
    const cols = d.cols || ['', 'K', 'D', 'A', 'DMG', 'CAP']
    for (const team of [0, 1]) {
      const rows = (d.rows || []).filter((r) => r.team === team)
      if (!rows.length) continue
      const tb = mk('table', '', sides)
      if (d.teams && d.teams[team]) { const c = mk('caption', '', tb); c.textContent = d.teams[team]; c.style.color = team ? THEM : US }
      const hr = mk('tr', '', mk('thead', '', tb))
      cols.forEach((c) => { mk('th', '', hr).textContent = c })
      const body = mk('tbody', '', tb)
      for (const r of rows) {
        const tr = mk('tr', r.me ? 'me' : '', body)
        const nm = mk('td', '', tr); nm.textContent = r.name || ''; nm.style.color = team ? THEM : US
        KEYS.slice(0, cols.length - 1).forEach((k) => { mk('td', '', tr).textContent = String(Math.round(+r[k] || 0)) })
      }
    }
  }

  return {
    kill, burst,
    board(on, d) { if (ended) return; if (on && d) fill(d); tabEl.classList.toggle('on', !!on) },
    end(d) { ended = true; fill(d); tabEl.classList.add('on') },
    hide() { ended = false; tabEl.classList.remove('on') },
    show(on) { root.classList.toggle('off', !on) },
    sync(dt) {
      for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i]
        l.t -= dt
        if (l.t <= 0) { l.row.remove(); lines.splice(i, 1) } else if (l.t < 0.5) l.row.style.opacity = String(l.t / 0.5)
      }
      if (burstLeft > 0 && (burstLeft -= dt) <= 0) burstEl.classList.remove('on')
    },
    destroy() { root.remove(); st.remove() },
  }
}
