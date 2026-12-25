/*
 * genre-behind-battle-feed.js: экран командного матча боя на технике поверх team-feed-hud.js: лента подбитых (во
 * всех целях), «несколько подряд» и серии игрока, помощь, надписи захвата баз и точек, овертайм, возвращение, таблица
 * по Tab и итоговая таблица матча (подбитые, урон, помощь, захват, лучший игрок). Тексты из T.texts на языке темы.
 *
 *   const MF = makeMatchFeed(G, T, L, sim, hud)
 *   MF.on(e)            // событие боя
 *   MF.sync(dt, tab)    // в кадре; tab: зажата Tab
 *   MF.begin(); MF.end(won, why) → сколько мс показывать таблицу до экрана конца; MF.hide()
 */
import { makeFeedHud } from './team-feed-hud.js'

const END_MS = 3600
const fmt = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (o[k] === undefined ? '' : o[k]))

export function makeMatchFeed(G, T, L, sim, hud) {
  const X = T.texts, look = L.look, P = L.palette
  let feed = null, key = '', tabOn = false, tabT = 0
  // Цвета команд из T.teams: меню ангара может поменять стороны до боя, тогда экран собирается заново.
  function ensure() {
    const k = T.teams.us.color + T.teams.them.color
    if (feed && k === key) return feed
    if (feed) feed.destroy()
    key = k
    feed = makeFeedHud({ font: look.font, weight: look.weight, night: look.night, us: T.teams.us.color, them: T.teams.them.color, accent: P.accent, gold: P.gold, danger: P.danger })
    return feed
  }
  const nameOf = (u) => (!u ? '' : u.role === 'player' ? T.vehicle.name || X.you : u.name || '#' + u.id)
  const play = (name, vol) => { try { G.sound.play(name, { vol }) } catch (_) {} }

  function zone(e, pl) {
    if (e.base) {
      if (e.ev === 'start' && e.zone === 'them' && e.team === 0) hud.banner(X.capturing, '', false, 1.4)
      else if (e.ev === 'start' && e.zone === 'us' && e.team === 1) { hud.banner(X.baseLosing, '', true, 1.8); play('siren', 0.4) }
      else if (e.ev === 'reset') hud.toast(X.capReset)
      return
    }
    if (e.ev === 'start' && e.team === 0) hud.toast(fmt(X.pointTaking, { n: e.label }))
    else if (e.ev === 'taken' && e.team === 0) { hud.banner(fmt(X.pointTaken, { n: e.label }), '', false, 1.6); play('score', 0.7) }
    else if (e.ev === 'taken' && e.team === 1 && e.from === 0) hud.banner(fmt(X.pointLost, { n: e.label }), '', true, 1.6)
    else if (e.ev === 'reset' && e.team === 0 && Array.isArray(e.by) && e.by.includes(pl.id)) hud.toast(X.capReset)
  }

  function on(e) {
    const pl = sim.player, f = ensure()
    switch (e.type) {
      case 'feed':
        f.kill({ a: nameOf(e.killer), b: nameOf(e.victim), at: e.killer ? e.killer.team : -1, bt: e.victim.team, plus: e.assist.length ? '+ ' + e.assist.map(nameOf).join(', ') : '', mine: e.killer === pl || e.victim === pl || e.assist.includes(pl) })
        break
      case 'assist': hud.toast(X.assist); play('coin', 0.5); break
      case 'multi': if (e.u === pl) { f.burst(e.n === 2 ? X.multi2 : e.n === 3 ? X.multi3 : fmt(X.multiN, { n: e.n }), ''); play('fanfare', 0.5) } break
      case 'streak': if (e.u === pl) { f.burst(fmt(X.streak, { n: e.n }), ''); play('levelup', 0.6) } break
      case 'respawn': if (e.u === pl) hud.banner(X.back, X.shield, false, 1.6); break
      case 'overtime': hud.banner(X.overtime, X.overtimeSub, false, 2.2); play('boss', 0.5); break
      case 'repairing': if (e.u === pl) hud.toast(X.repairing); break
      case 'zone': zone(e, pl); break
    }
  }

  function data() {
    const caps = sim.match.zones().length > 0
    const cols = ['', X.colKills, X.colDeaths, X.colAssists, X.colDamage].concat(caps ? [X.colCap] : [])
    return { title: T.title, cols, rows: sim.match.board(), teams: [T.teams.us.name, T.teams.them.name] }
  }
  // Лучший игрок матча: подбитые, помощь, урон и захват.
  function bestOf(rows) {
    let best = null, bs = -1
    for (const r of rows) { const s = r.kills * 100 + r.assists * 50 + r.damage * 0.1 + r.cap * 2; if (s > bs) { bs = s; best = r } }
    return best
  }

  return {
    on,
    sync(dt, tab) {
      if (!feed) return
      feed.sync(dt)
      tabT -= dt
      if (tab !== tabOn || (tab && tabT <= 0)) { tabOn = tab; tabT = 0.5; feed.board(tab, tab ? data() : null) }
    },
    begin() { const f = ensure(); f.hide(); f.show(true); tabOn = false },
    // Итоговая таблица матча (только с новыми полями цели); без них прежний конец сразу.
    end(won, why) {
      if (!sim.match.on) return 0
      const d = data(), best = bestOf(d.rows)
      const title = why === 'draw' ? X.draw : won ? X.win : X.lose
      const sub = [why === 'time' ? X.timeWin : '', best ? fmt(X.best, { name: best.name }) : ''].filter(Boolean).join(' · ')
      ensure().end({ ...d, title, sub, bad: !won })
      return END_MS
    },
    hide() { if (feed) { feed.hide(); feed.show(false) } },
  }
}
