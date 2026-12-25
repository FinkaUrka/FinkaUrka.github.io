/*
 * genre-fps-tac-board.js: the table of a tactical match and its end card (DOM only, no three).
 *
 *   const B = makeTacBoard(doc, T, { colors: [us, them], teams: [name, name], money })   // money: false, no money column
 *   B.show(on, { rows, us, them })      the table on Tab (phone: the button of the round bar); rows: tac.board()
 *   B.table(parent, data, o)            the same table into any box (the end card of the match)
 *   B.plate(title, sub, sec)            a large plate in the middle (the side swap at half time)
 *   B.endCard(card, data)               the end of the match: best fighter, both tables, gold line; the second
 *                                       button of Golem.flow becomes "to menu"
 *   tacBest(rows)                       the best fighter: kills, then damage
 *
 * Money is shown for the hero's team only. The hero's row is marked, the fallen are dimmed.
 */

export function tacBest(rows) {
  return (rows || []).slice().sort((a, b) => b.kills - a.kills || b.damage - a.damage || (a.me ? -1 : 1))[0] || null
}

export function makeTacBoard(doc, T, o = {}) {
  const X = T.texts || {}, colors = o.colors || ['#3b82f6', '#ef4444'], teams = o.teams || [T.teams.us.name, T.teams.them.name]
  const st = doc.createElement('style')
  st.textContent = `
.gtx{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;display:none;gap:14px;padding:14px 16px;border-radius:16px;background:rgba(14,12,24,.86);color:#fff;font:600 14px/1.25 system-ui,sans-serif;text-shadow:0 1px 2px rgba(0,0,0,.6);pointer-events:none;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);box-sizing:border-box;overflow:auto}
.gtx.on{display:flex}
.gtx-col{min-width:250px;flex:1}
.gtx-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:0 6px 6px;border-bottom:2px solid currentColor;margin-bottom:4px}
.gtx-head b{font-size:26px;font-variant-numeric:tabular-nums}
.gtx-head span{font-size:16px;color:#fff}
.gtx table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.gtx th{font-size:11px;font-weight:600;opacity:.65;text-align:right;padding:2px 6px}
.gtx th:first-child,.gtx td:first-child{text-align:left}
.gtx td{text-align:right;padding:4px 6px;white-space:nowrap}
.gtx td:first-child{max-width:130px;overflow:hidden;text-overflow:ellipsis}
.gtx tr.me td{background:rgba(255,255,255,.14)}
.gtx tr.me td:first-child::before{content:'› '}
.gtx tr.out td{opacity:.42}
.gtx td.money{color:#8be28b}
.gtx-card{position:static;transform:none;display:flex;background:rgba(0,0,0,.25);margin:10px 0 4px;padding:10px;font-size:13px;max-height:none;pointer-events:auto;text-align:left}
.gtx-line{margin:6px 0 0;font-size:15px;opacity:.95}
.gtx-line.gold{color:#ffd166}
.gtx-plate{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%) scale(.96);z-index:29;padding:14px 30px;border-radius:18px;background:rgba(14,12,24,.82);color:#fff;font:700 30px/1.2 system-ui,sans-serif;text-align:center;opacity:0;transition:opacity .3s,transform .3s;pointer-events:none;white-space:nowrap}
.gtx-plate small{display:block;font-size:16px;font-weight:600;opacity:.85;margin-top:4px}
.gtx-plate.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
@media (max-height:500px){.gtx{padding:8px 10px;gap:10px;font-size:12px}.gtx-col{min-width:200px}.gtx-head b{font-size:20px}.gtx td{padding:2px 5px}.gtx-card{font-size:11px;padding:6px;margin:6px 0 2px}.gtx-plate{font-size:22px;top:30%}.gtx-plate small{font-size:13px}}
@media (max-aspect-ratio:4/5){.gtx{flex-direction:column}.gtx-col{min-width:0}}
.golem-card.gtx-end{max-width:min(760px,calc(100vw - 24px))!important;max-height:calc(100vh - 16px)!important;overflow:auto}
@media (max-height:500px){.golem-card.gtx-end{padding:8px 14px!important}.golem-card.gtx-end .golem-title{font-size:22px!important;margin:0!important}.golem-card.gtx-end .golem-sub{font-size:13px!important;margin:2px 0 0!important}.golem-card.gtx-end .golem-stats{display:none!important}.golem-card.gtx-end .golem-btn{min-height:40px!important;margin:6px 6px 0!important;display:inline-block!important;width:auto!important;padding:0 22px!important;vertical-align:top}}`
  doc.head.appendChild(st)
  const mk = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e }
  const box = mk('div', 'gtx', doc.body)
  const plateEl = mk('div', 'gtx-plate', doc.body), plateTitle = mk('span', '', plateEl), plateSub = mk('small', '', plateEl)
  let plateT = 0

  // Columns: name, kills, deaths, assists, damage; money only for the hero's side.
  const cols = Array.isArray(X.cols) ? X.cols : ['', 'K', 'D', 'A', 'DMG']
  function column(parent, team, data) {
    const col = mk('div', 'gtx-col', parent)
    col.style.color = colors[team]
    const head = mk('div', 'gtx-head', col)
    mk('span', '', head, teams[team])
    mk('b', '', head, String(team === 0 ? data.us : data.them))
    const tb = mk('table', '', col), hr = mk('tr', '', mk('thead', '', tb)), body = mk('tbody', '', tb)
    tb.style.color = '#fff'
    const money = team === 0 && o.money !== false
    const names = [cols[0] || '', cols[1], cols[2], cols[3], cols[4]].concat(money ? [X.tacMoney || '$'] : [])
    for (const n of names) mk('th', '', hr, n)
    const list = (data.rows || []).filter((r) => r.team === team).sort((a, b) => b.kills - a.kills || b.damage - a.damage)
    for (const r of list) {
      const tr = mk('tr', (r.me ? 'me' : '') + (r.alive === false && !data.final ? ' out' : ''), body)
      mk('td', '', tr, r.name)
      mk('td', '', tr, String(r.kills)); mk('td', '', tr, String(r.deaths)); mk('td', '', tr, String(r.assists || 0)); mk('td', '', tr, String(Math.round(r.damage || 0)))
      if (money) mk('td', 'money', tr, String(r.cap || 0))
    }
    return col
  }
  function table(parent, data, extra) {
    parent.textContent = ''
    column(parent, 0, data)
    column(parent, 1, data)
    if (extra) parent.classList.add(extra)
    return parent
  }

  return {
    get isOpen() { return box.classList.contains('on') },
    show(on, data) {
      box.classList.toggle('on', !!on)
      if (on && data) table(box, data)
    },
    table,
    plate(title, sub, sec = 3) {
      plateTitle.textContent = title || ''; plateSub.textContent = sub || ''
      plateEl.classList.add('on'); plateT = sec
    },
    sync(dt) { if (plateT > 0 && (plateT -= dt) <= 0) plateEl.classList.remove('on') },
    hide() { box.classList.remove('on'); plateEl.classList.remove('on'); plateT = 0 },
    // data: { rows, us, them, gold }; the flow card already has the title, the subtitle and both buttons.
    endCard(card, data) {
      card.classList.add('gtx-end')
      const first = card.querySelector('.golem-btn')
      const best = tacBest(data.rows)
      const at = (el) => card.insertBefore(el, first)
      if (best) at(mk('div', 'gtx-line', null, (X.tacBest || 'Best') + ': ' + best.name + ' (' + best.kills + ')'))
      at(table(mk('div', 'gtx gtx-card on', null), { ...data, final: true }))
      if (data.gold > 0) at(mk('div', 'gtx-line gold', null, (X.tacGoldMatch || '+{n}').replace('{n}', data.gold)))
      const second = card.querySelector('.golem-btn2')
      if (second && X.tacMenu) second.textContent = X.tacMenu
    },
  }
}
