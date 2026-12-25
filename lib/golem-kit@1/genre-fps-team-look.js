/*
 * genre-fps-team-look.js: командный бой шутера на экране и в сцене (только при союзниках или командной цели
 * tdm, domination, capture; без них makeTeamLook даёт null и игра прежняя).
 *   Экран: лента подбитых справа (team-feed-hud.js), «Двойное», «Тройное», «Серия 5» над прицелом со звуком набора,
 *   значки точек 1 2 3 под строкой цели с дугой захвата, «Вернёшься через N» пока герой выбит, таблица по Tab (на
 *   телефоне кнопка под строкой цели) и итоговая таблица в конце матча.
 *   Сцена: имена союзников над головой цветом своей стороны, круги точек и базы на полу цветом владельца.
 * События боя приходят из genre-fps-team.js через genre-fps-sim.js; feel(e) отвечает true, если событие разобрано.
 */
import { makeFeedHud } from './team-feed-hud.js'
import { isTeamGoal } from './genre-fps-theme.js'
import { makeTacBoard } from './genre-fps-tac-board.js'

// Таблица по Tab обновляется не чаще раза в SEC_BOARD с.
const SEC_BOARD = 0.5

// A phone on its side: the feed under the health plate, the ammo above the stick, no score plate (the table has it).
const PHONE_WIDE = `
@media (max-height:500px) and (min-aspect-ratio:4/5){
html.golem-touch-on .gtf-feed{top:calc(96px + env(safe-area-inset-top,0px));right:auto;left:calc(14px + env(safe-area-inset-left,0px));align-items:flex-start;max-width:38vw}
html.golem-touch-on .gtf-feed>:nth-child(n+3){display:none}
html.golem-touch-on .gfp .gfp-score{display:none}
html.golem-touch-on .gft{top:calc(56px + env(safe-area-inset-top,0px))}
html.golem-touch-on .gfp .gfp-gun{right:auto;left:calc(14px + env(safe-area-inset-left,0px));bottom:calc(var(--golem-pad-left-h,140px) + 16px);text-align:left;min-width:0}}`

// Tactical tdm and hold on a phone on its side: the radar and the health stand on the left, so the feed goes down between
// the stick and the fire buttons.
const TAC_WIDE = `
@media (max-height:500px) and (min-aspect-ratio:4/5){
html.golem-touch-on .gtf-feed{top:auto;bottom:calc(12px + env(safe-area-inset-bottom,0px));right:auto;left:50%;transform:translateX(-50%);align-items:center;max-width:40vw}
html.golem-touch-on .gtf-feed>:nth-child(n+3){display:none}
html.golem-touch-on .gft{top:calc(56px + env(safe-area-inset-top,0px))}}`

// The shield of the hero back in the fight (tactical tdm and hold): a cyan plate under the crosshair, the screen edge.
const SHIELD_CSS = `.gft-shield{position:fixed;left:50%;top:calc(50% + 46px);transform:translateX(-50%);z-index:9301;pointer-events:none;display:flex;align-items:center;gap:6px;
padding:4px 12px 4px 8px;border-radius:999px;font:700 14px/1 system-ui,sans-serif;color:#dffbff;background:rgba(10,60,80,.62);border:1.5px solid #5fe3ff;
box-shadow:0 0 14px rgba(95,227,255,.55);text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gft-shield i{width:14px;height:16px;background:#5fe3ff;clip-path:polygon(50% 0,100% 18%,92% 62%,50% 100%,8% 62%,0 18%)}
.gft-shield.off{display:none}
.gft-edge{position:fixed;inset:0;pointer-events:none;z-index:9290;box-shadow:inset 0 0 70px 10px rgba(95,227,255,.38);transition:opacity .25s}
.gft-edge.off{opacity:0}`
const SHIELD_COL = '#5fe3ff'
// A soft bubble with a bright rim around a fighter under the shield (one material for all, a pulse by time).
const BUBBLE_VS = 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }'
const BUBBLE_FS = 'uniform vec3 color; uniform float power; varying vec3 vN; varying vec3 vV; void main(){ float r = 1.0 - abs(dot(normalize(vN), normalize(vV))); float a = (0.08 + pow(r, 2.4) * 0.9) * power; gl_FragColor = vec4(color * a, a); }'

// A fallen hero: no gun in the hands and no health plate until the respawn (the table and the wait line stay).
const DEAD = `html.gft-dead .gfp-vit,html.gft-dead .gfp-gun,html.gft-dead .gfp-dir{visibility:hidden}
.gfp.tacteam .gfp-score{display:none}`

export function makeTeamLook(L, T, sim, hud, o = {}) {
  if (!sim.team) return null
  const THREE = L.THREE, P = L.palette, X = T.texts, look = L.look || {}, G = o.G || globalThis.Golem, SND = o.SND
  const US = T.teams.us.color, THEM = T.teams.them.color, type = T.objective.type, own = isTeamGoal(type)
  const feed = makeFeedHud({ font: look.font, weight: look.weight, night: look.night, us: US, them: THEM, accent: P.accent, gold: P.gold, danger: P.danger },
    { top: 'calc(196px + env(safe-area-inset-top,0px))', right: 'calc(14px + env(safe-area-inset-right,0px))' })
  const cols = type === 'tdm' || !own ? X.cols.slice(0, 5) : X.cols
  const teams = [T.teams.us.name, T.teams.them.name]
  // tdm and hold on the tactical map: the end card of the rounds (best fighter, both tables), no score plate
  const tacBoard = T.tac && own ? makeTacBoard(document, T, { colors: [US, THEM], teams, money: false }) : null
  if (tacBoard && hud.root) hud.root.classList.add('tacteam')

  // ---------- значки точек и кнопка таблицы ----------
  const doc = document
  const st = doc.createElement('style')
  st.textContent = `
.gft{position:fixed;left:50%;transform:translateX(-50%);top:calc(56px + env(safe-area-inset-top,0px));display:flex;gap:8px;align-items:center;pointer-events:none;z-index:9301;font-family:${look.font};font-weight:${look.weight};color:#fff;text-shadow:0 1px 2px #000}
.gft.off{display:none}
.gft-pt{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:15px;font-variant-numeric:tabular-nums;background:rgba(18,14,30,.6)}
.gft-pt b{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:rgba(18,14,30,.85);font-weight:inherit}
.gft-tab{pointer-events:auto;font-size:12px;opacity:.8;background:rgba(18,14,30,.55);border-radius:10px;padding:3px 8px;cursor:pointer}
html.golem-touch-on .gft{top:calc(96px + env(safe-area-inset-top,0px))}${T.tac ? TAC_WIDE : PHONE_WIDE}${own ? DEAD : ''}${tacBoard ? SHIELD_CSS : ''}`
  doc.head.appendChild(st)
  const bar = doc.createElement('div'); bar.className = 'gft off'
  doc.body.appendChild(bar)
  const badges = new Map()
  const tabBtn = doc.createElement('div'); tabBtn.className = 'gft-tab'
  tabBtn.textContent = G && G.isTouch ? '☰' : X.tab
  bar.appendChild(tabBtn)
  const colorOf = (team) => (team === 0 ? US : team === 1 ? THEM : 'rgba(255,255,255,.55)')
  const solidOf = (team) => (team === 0 ? US : team === 1 ? THEM : '#ffffff')
  function badge(p) {
    let b = badges.get(p.id)
    if (!b) {
      const d = doc.createElement('div'); d.className = 'gft-pt'
      const t = doc.createElement('b'); t.textContent = type === 'capture' ? '★' : String(p.label)
      d.appendChild(t); bar.insertBefore(d, tabBtn)
      b = { d, key: '' }; badges.set(p.id, b)
    }
    // Дуга захвата: доля круга цветом берущей стороны, остальное цветом владельца.
    const k = p.capturing === 0 || p.capturing === 1 ? Math.round(p.progress * 100) : 0
    const key = p.owner + '|' + p.capturing + '|' + k + '|' + p.contested
    if (key === b.key) return
    b.key = key
    const held = colorOf(p.owner), take = colorOf(p.capturing)
    b.d.style.background = k > 0 ? `conic-gradient(${take} ${k}%, ${held} 0)` : held
    b.d.style.boxShadow = p.contested ? '0 0 0 2px #ffffff' : 'none'
  }

  // ---------- таблица по Tab ----------
  let tabOn = false, ended = false, boardT = 0
  const rows = () => sim.team.board()
  const showBoard = (on) => { tabOn = on && !ended; feed.board(tabOn, tabOn ? { title: scoreLine(), cols, rows: rows(), teams } : null) }
  const key = (e) => {
    if (e.code !== 'Tab' || bar.classList.contains('off')) return
    e.preventDefault()
    if (!e.repeat || e.type === 'keyup') showBoard(e.type === 'keydown')
  }
  addEventListener('keydown', key); addEventListener('keyup', key)
  tabBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); showBoard(!tabOn) })

  // ---------- the shield after a return (tactical tdm and hold): the plate of the hero, bubbles on the fighters ----------
  const shieldOn = !!(tacBoard && sim.team.shieldLeft)
  let plate = null, edge = null, plateN = -1, bubbleMat = null
  const bubbles = [], flash = new Map()
  if (shieldOn) {
    plate = doc.createElement('div'); plate.className = 'gft-shield off'
    plate.appendChild(doc.createElement('i')); plate.appendChild(doc.createElement('span'))
    edge = doc.createElement('div'); edge.className = 'gft-edge off'
    doc.body.appendChild(edge); doc.body.appendChild(plate)
    bubbleMat = new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(SHIELD_COL) }, power: { value: 1 } }, vertexShader: BUBBLE_VS, fragmentShader: BUBBLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  }
  const bubbleGeo = shieldOn ? new THREE.SphereGeometry(1, 20, 14) : null
  function bubbleAt(i) {
    if (bubbles[i]) return bubbles[i]
    const m = new THREE.Mesh(bubbleGeo, bubbleMat.clone())
    m.renderOrder = 6; m.visible = false
    L.scene.add(m); bubbles.push(m)
    return m
  }
  function syncShield(dt) {
    if (!shieldOn) return
    const S = sim.S, H = S.hero, left = ended || H.dead ? 0 : sim.team.shieldLeft(H)
    const n = left > 0 ? Math.ceil(left) : 0
    if (n !== plateN) { plateN = n; plate.classList.toggle('off', !n); edge.classList.toggle('off', !n); if (n) plate.lastChild.textContent = X.tacShield.replace('{n}', n) }
    let k = 0
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 160)
    for (const u of [...S.allies, ...S.enemies]) {
      const l = u.hp > 0 ? sim.team.shieldLeft(u) : 0
      if (!(l > 0)) continue
      const m = bubbleAt(k++), sz = u.size || 1, f = flash.get(u.tid) || 0
      m.visible = true
      m.position.set(u.x, (u.y || 0) + 0.95 * sz, u.z)
      m.scale.set(0.78 * sz, 1.12 * sz, 0.78 * sz)
      // the last second blinks: the shield is about to go
      m.material.uniforms.power.value = (l < 1 ? (Math.sin(performance.now() / 60) > 0 ? 1 : 0.35) : pulse) + f * 2
    }
    for (let i = k; i < bubbles.length; i++) bubbles[i].visible = false
    for (const [id, f] of flash) { const v = f - dt * 4; if (v <= 0) flash.delete(id); else flash.set(id, v) }
  }

  // ---------- сцена: имена союзников и круги точек ----------
  const tags = new Map(), rings = new Map()
  function tagOf(a) {
    let s = tags.get(a.tid)
    if (s) return s
    const c = doc.createElement('canvas'); c.width = 256; c.height = 64
    const g = c.getContext('2d')
    g.font = '600 34px ' + (look.font || 'system-ui,sans-serif'); g.textAlign = 'center'; g.textBaseline = 'middle'
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(a.name || '', 128, 32)
    g.fillStyle = US; g.fillText(a.name || '', 128, 32)
    const tex = new THREE.CanvasTexture(c)
    s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }))
    s.scale.set(1.6, 0.4, 1); s.renderOrder = 20
    L.scene.add(s); tags.set(a.tid, s)
    return s
  }
  function ringOf(p) {
    let r = rings.get(p.id)
    if (r) return r
    const m = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.18, p.r, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }))
    const fill = new THREE.Mesh(new THREE.CircleGeometry(p.r - 0.18, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }))
    m.rotation.x = fill.rotation.x = -Math.PI / 2
    m.position.set(p.x, 0.04, p.z); fill.position.set(p.x, 0.035, p.z)
    L.scene.add(m); L.scene.add(fill)
    r = { m, fill, key: '' }; rings.set(p.id, r)
    return r
  }
  function syncScene() {
    const S = sim.S
    for (const s of tags.values()) s.visible = false
    for (const a of S.allies) { const s = tagOf(a); s.visible = true; s.position.set(a.x, a.y + 2.15 * (a.size || 1), a.z) }
    for (const p of S.points || []) {
      const r = ringOf(p), k = p.owner + '|' + p.capturing + '|' + Math.round(p.progress * 20)
      if (k === r.key) continue
      r.key = k
      // В 3D цвет без прозрачности (THREE.Color её не берёт и ругается каждый раз), прозрачность у самого материала.
      r.m.material.color.set(solidOf(p.owner))
      r.fill.material.color.set(solidOf(p.capturing === 0 || p.capturing === 1 ? p.capturing : p.owner))
      r.fill.material.opacity = 0.1 + 0.25 * (p.capturing === 0 || p.capturing === 1 ? p.progress : 0)
    }
  }

  // ---------- строки ----------
  function scoreLine() {
    const g = sim.goal.snap()
    return teams[0] + ' ' + (g.us || 0) + ' : ' + (g.them || 0) + ' ' + teams[1]
  }
  let backN = -1, deadWas = false
  // A fallen hero: the gun in the hands is hidden till the respawn, the health plate too.
  function syncDead() {
    const dead = own && !ended && !!sim.S.hero.dead
    if (dead === deadWas) return
    deadWas = dead
    doc.documentElement.classList.toggle('gft-dead', dead)
    const w = L.juice && L.juice.weapon, m = w && (w.mesh || w)
    if (m && 'visible' in m) m.visible = !dead
    if (L.juice && L.juice.crosshair && !ended) L.juice.crosshair(!dead)
  }
  function syncBack() {
    const H = sim.S.hero
    syncDead()
    if (!H.dead) { backN = -1; return }
    const w = sim.team.waitOf()
    const n = w == null ? 0 : Math.ceil(w)
    if (n !== backN) { backN = n; hud.banner(X.back.replace('{n}', n), '', true, 1.2) }
  }

  // ---------- события боя ----------
  function feel(e) {
    switch (e.type) {
      case 'feed': feed.kill({ a: e.a, at: e.at, b: e.b, bt: e.bt, how: e.head ? '◎' : '✖', plus: e.assist ? '+' + e.assist : '', mine: e.mine }); return true
      case 'multi': feed.burst(e.n === 2 ? X.double : e.n === 3 ? X.triple : X.multi.replace('{n}', e.n), ''); if (SND) SND.play('combo'); return true
      case 'streak': feed.burst(X.streak.replace('{n}', e.n), ''); if (SND) SND.play('powerup'); return true
      case 'count': hud.banner(String(e.n), goalLineOf(), false, 1); if (SND) SND.play('click', { vol: 0.5 }); return true
      case 'fight': hud.banner(X.fight, '', false, 1.4); if (SND) SND.play('gate_good'); return true
      case 'overtime': hud.banner(X.overtime, scoreLine(), true, 2); if (SND) SND.play('boss'); return true
      case 'point': {
        const mine = e.team === 0
        hud.toast((mine ? X.taken : X.lostPoint).replace('{name}', e.label), 1.6)
        if (SND) SND.play(mine ? 'levelup' : 'deny')
        return true
      }
      case 'pointStart': if (e.team === 1) hud.toast(X.capturing.replace('{name}', e.label), 1.4); return true
      case 'allyDown': {
        const v = o.view, ob = v && v.killed(e.e, { dir: e.dir })
        if (ob && L.juice) L.juice.kill(ob, { remove: false, color: '#b3202a', sound: false })
        hud.toast(X.allyDown.replace('{name}', e.e.name || ''), 1.2)
        return true
      }
      case 'allyHit': return true
      // a shot into a shield: the bubble flares, a cyan spark instead of blood
      case 'shieldHit': {
        if (!shieldOn) return false
        if (e.e && e.e.tid) flash.set(e.e.tid, 1)
        L.fx.burst(e.at, { colors: ['#ffffff', SHIELD_COL], count: 5, speed: 2.2, life: 0.22, size: 0.12, shape: 'spark' })
        return true
      }
      case 'hit': {
        if (!e.by) return false
        // Попал союзник: только искры, цифры урона только у своих попаданий.
        L.fx.burst(e.at, { colors: ['#ffffff', P.gold], count: 3, speed: 1.6, life: 0.18, size: 0.1, shape: 'spark' })
        return true
      }
      case 'heroDown': backN = -1; syncBack(); if (L.juice) L.juice.hurt(2, { sound: false }); return true
      case 'heroBack': hud.banner(X.fight, '', false, 1); return true
      case 'matchOver': {
        ended = true; tabOn = false
        const r = sim.S.result || {}, won = r.winner === 0, draw = r.winner === -1
        feed.end({ title: draw ? X.draw : won ? X.win : X.lose, sub: scoreLine(), bad: !won && !draw, cols, rows: rows(), teams })
        if (SND) SND.play(won ? 'fanfare' : 'lose')
        return true
      }
    }
    return false
  }
  const goalLineOf = () => (o.goalLine ? o.goalLine(T) : '')

  return {
    feel,
    sync(dt) {
      feed.sync(dt)
      for (const p of sim.S.points || []) badge(p)
      syncScene()
      syncShield(dt)
      syncBack()
      if (tabOn && (boardT -= dt) <= 0) { boardT = SEC_BOARD; feed.board(true, { title: scoreLine(), cols, rows: rows(), teams }) }
    },
    show(on) { feed.show(on); bar.classList.toggle('off', !on); if (!on) showBoard(false); if (!on && plate) { plate.classList.add('off'); edge.classList.add('off'); plateN = -1 } },
    reset() {
      ended = false; tabOn = false; backN = -1; feed.hide(); syncDead()
      if (shieldOn) { plateN = -1; flash.clear(); for (const m of bubbles) m.visible = false }
      for (const s of tags.values()) s.visible = false
    },
    // Пауза до итогового меню: в командном бою таблица видна дольше.
    endDelay: own ? 4500 : 0,
    scoreLine,
    // The end card of Golem.flow on the tactical map: best fighter, both tables, the gold of the match.
    endCard: tacBoard ? (card, gold) => { const g = sim.goal.snap(); tacBoard.endCard(card, { rows: rows(), us: g.us || 0, them: g.them || 0, gold: gold || 0 }) } : null,
  }
}
