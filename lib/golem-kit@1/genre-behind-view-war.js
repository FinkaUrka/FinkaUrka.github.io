/*
 * genre-behind-view-war.js: вид боевой гонки движка genre-behind.js (тема weapons): ящики с оружием на трассе,
 * ракеты со шлейфом, пули, мины с мигающим огнём и красным кругом, пузырь щита, взрыв и занос при попадании
 * (машина крутится на месте), значок оружия с зарядами на экране и на кнопке огня, отклик и звук каждого события.
 * Игра в genre-behind-war.js (без three), здесь только то, что видно и слышно.
 *
 *   const wv = makeWarView(L, T, sim, track, view, { hud, sound, pad })
 *   wv.sync(dt, playing)  каждый кадр после view.sync (вид гонки ставит машины, занос доворачивает их поверх);
 *                         playing: игра идёт (не меню, не пауза, не итоги): только тогда сигнал о ракете
 *   wv.feel(e)     событие боя -> отклик; true, если событие своё (war...)
 *   wv.reset()     новый заезд
 *   wv.warm(on)    до и после прогрева шейдеров под меню: мины, пули, ракета, щит и вспышка выстрела на миг в сцене
 *
 * Ящики, мины, пули и круги мин экземплярами (InstancedMesh): вызовов отрисовки столько же, сколько бы их ни было,
 * пустой набор не рисуется вовсе. Взрыв набора с обломками и следами (L.juice.explosion) только на высоком качестве
 * и рядом с игроком: его запасы обломков, искр и следов остаются в сцене и стоят вызовов отрисовки, на телефоне
 * взрыв лёгкий (частицы общего набора L.fx), без тряски вдали.
 * В сетевом заезде оружие выключено (sim.S.war пуст): всё спрятано, кнопки огня нет.
 */
import { P } from './look3d-base.js'
import { ownMaterial } from './look3d-parts.js'
import { WAR } from './genre-behind-war.js'

const SVG = (body) => '<svg viewBox="0 0 24 24" fill="none" stroke="none" aria-hidden="true" focusable="false">' + body + '</svg>'
// Значки оружия: один рисунок на экран и на кнопку огня телефона.
export const WAR_ICONS = {
  rocket: SVG('<path fill="currentColor" d="M12 1.8c3 2.6 4.6 6 4.6 10V17H7.4v-5.2c0-4 1.6-7.4 4.6-10zM7.4 13.2 3.6 17.4v3.8l3.8-2.4zM16.6 13.2l3.8 4.2v3.8l-3.8-2.4zM10 18.4h4l-2 4z"/><circle cx="12" cy="8.8" r="1.9" fill="#101320"/>'),
  mine: SVG('<circle cx="12" cy="13" r="6.2" fill="currentColor"/><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 2.6v4M4.4 7.6l3 2.6M19.6 7.6l-3 2.6M2.6 14.6h3M21.4 14.6h-3M5.6 21l2.2-2.8M18.4 21l-2.2-2.8"/><circle cx="12" cy="13" r="2.2" fill="#101320"/>'),
  gun: SVG('<path fill="currentColor" d="M4.4 21.4V10.6c0-2.3.9-4.4 2.3-5.8 1.4 1.4 2.3 3.5 2.3 5.8v10.8zM9.7 21.4V8.4c0-2.3.9-4.6 2.3-6 1.4 1.4 2.3 3.7 2.3 6v13zM15 21.4V10.6c0-2.3.9-4.4 2.3-5.8 1.4 1.4 2.3 3.5 2.3 5.8v10.8z"/>'),
  shield: SVG('<path fill="currentColor" d="M12 2.2l7.8 3.1v6c0 4.7-3.1 8.6-7.8 10.6-4.7-2-7.8-5.9-7.8-10.6v-6z"/><path stroke="#101320" stroke-width="1.8" stroke-linecap="round" d="M12 6.4v11M7.6 11.2h8.8"/>'),
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function makeWarView(L, T, sim, track, view, ui) {
  const THREE = L.THREE, C = L.palette, scene = L.scene, J = L.juice, fx = L.fx, X = T.texts
  const SND = globalThis.Golem.sound, hud = ui.hud, boat = T.track.surface === 'water'
  const rows = sim.war.rows, dummy = new THREE.Object3D(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
  const low = () => L.quality === 'low', rich = () => L.quality === 'high'
  const inst = (geo, mat, n) => {
    const im = new THREE.InstancedMesh(geo, mat, n)
    im.frustumCulled = false; im.count = 0; im.visible = false
    scene.add(im)
    return im
  }
  // Пустой набор не рисуется: вызов отрисовки на телефоне дороже самих экземпляров.
  const count = (im, n) => { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true }
  const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o })
  // Своя копия материала стиля для экземпляров: общий материал three.js каждый кадр переключал бы между программой
  // обычных мешей и программой экземпляров (поиск программы по ключу стоит времени на слабом телефоне).
  const instMat = ownMaterial(L.parts.material)

  // ---------- ящики, мины, пули ----------
  const crates = inst(L.parts.merge([
    P('box', '#1b1e2a', [0.5, 0.5, 0.5], [0, 0, 0]),
    P('box', C.danger, [0.53, 0.13, 0.53], [0, 0, 0], null, 1), P('box', C.danger, [0.13, 0.53, 0.53], [0, 0, 0], null, 1), P('box', C.danger, [0.53, 0.53, 0.13], [0, 0, 0], null, 1),
    P('oct', '#ffffff', [0.2, 0.3, 0.2], [0, 0.98, 0], null, 1),
  ]), instMat, rows.length)
  const crateK = rows.map(() => 1)
  const spikes = [0, 1, 2, 3, 4, 5].map((k) => { const a = (k * Math.PI) / 3; return P('box', '#8a90a3', [0.07, 0.07, 0.16], [Math.sin(a) * 0.6, 0.18, Math.cos(a) * 0.6], [0, a, 0]) })
  // Огонь мины в одной склейке с корпусом (светится сам); мигает красный круг на полотне.
  const mines = inst(L.parts.merge([P('cyl', '#262a36', [0.58, 0.14, 0.58], [0, 0.14, 0]), P('cyl', '#444a5c', [0.32, 0.1, 0.32], [0, 0.32, 0]), P('ball', '#ff2a3a', [0.26, 0.26, 0.26], [0, 0.58, 0], null, 1), ...spikes]), instMat, WAR.mine.max)
  // Круг лежит на полотне: у полотна свой сдвиг глубины (polygonOffset), у круга он больше, иначе полотно его закрывает.
  const zones = inst(new THREE.RingGeometry(1.15, 1.6, 28).rotateX(-Math.PI / 2), basic('#ff2a3a', { transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), WAR.mine.max)
  zones.renderOrder = 3
  const bullets = inst(new THREE.BoxGeometry(0.2, 0.2, 2.6), basic('#ffe9a0'), 24)

  // ---------- ракеты и щиты (по штуке на снаряд и на машину, из запаса) ----------
  const rocketParts = [
    P('cyl', '#e9ecf2', [0.17, 0.5, 0.17], [0, 0, 0], [Math.PI / 2, 0, 0]), P('cone', C.danger, [0.18, 0.3, 0.18], [0, 0, -0.78], [-Math.PI / 2, 0, 0]),
    P('box', C.danger, [0.36, 0.03, 0.16], [0, 0, 0.4]), P('box', C.danger, [0.03, 0.36, 0.16], [0, 0, 0.4]), P('ball', '#ffd27a', [0.15, 0.15, 0.22], [0, 0, 0.6], null, 1),
  ]
  const rockets = new Map(), spare = []
  function rocketOf(id) {
    let o = rockets.get(id)
    if (o) return o
    o = spare.pop() || L.parts.mesh(rocketParts, { key: 'gbwar-rocket', outline: false })
    o.scale.setScalar(1.6); o.rotation.order = 'YXZ'
    scene.add(o)
    rockets.set(id, o)
    o.userData.fresh = true
    return o
  }
  const shields = []
  // Ночью пузырь светится (сложение цветов), днём просто прозрачный: на светлой сцене сложение даёт сплошной круг.
  const shieldMat = basic(C.accent, { transparent: true, opacity: L.look.night ? 0.3 : 0.2, depthWrite: false, blending: L.look.night ? THREE.AdditiveBlending : THREE.NormalBlending })
  const shieldGeo = new THREE.SphereGeometry(1, 18, 12)

  // ---------- значок оружия ----------
  const badge = hud.slot ? hud.slot('gbb-wp') : null
  let shown = '', touchKey = ''
  if (badge) {
    const st = document.createElement('style')
    st.textContent = `.gbb-wp{display:flex;align-items:center;gap:8px;font-size:16px;white-space:nowrap;border:2px solid ${C.danger}}
.gbb-wp svg{width:30px;height:30px;color:${C.danger};flex:none}.gbb-wp b{font-size:21px;color:${C.danger}}
.gbb-wp kbd{font:inherit;font-size:13px;padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.18)}
.gbb-wp.pop{animation:gbbwp .4s}@keyframes gbbwp{0%{transform:scale(1.6)}100%{transform:scale(1)}}
html.golem-touch-on .gbb-wp kbd{display:none}`
    document.head.appendChild(st)
  }
  function drawBadge(pl, on) {
    const key = on && pl.wp ? pl.wp + pl.ammo : ''
    if (badge && key !== shown) {
      const fresh = key && shown.replace(/\d+$/, '') !== pl.wp
      shown = key
      badge.style.display = key ? '' : 'none'
      if (key) {
        badge.textContent = ''
        const ico = document.createElement('span'), name = document.createElement('span'), num = document.createElement('b'), kbd = document.createElement('kbd')
        ico.innerHTML = WAR_ICONS[pl.wp]; ico.style.display = 'flex'
        name.textContent = X.weaponNames[pl.wp]; num.textContent = '×' + pl.ammo; kbd.textContent = 'F'
        badge.append(ico, name, num, kbd)
        if (fresh) { badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop') }
      }
    }
    // Кнопка огня телефона: значок оружия и заряды; без оружия тусклая, в сетевом заезде спрятана.
    const tk = on ? key : 'off'
    if (ui.pad && tk !== touchKey) { touchKey = tk; ui.pad.set('fire', { hidden: !on, ready: !!key, count: key ? pl.ammo : null, icon: key ? WAR_ICONS[pl.wp] : 'fire' }) }
  }

  // ---------- каждый кадр ----------
  let clock = 0, beepT = 0, warnT = 0
  const lift = (y) => (boat ? 0.1 : y)
  function sync(dt, playing) {
    clock += dt
    const S = sim.S, st = S.war, pl = S.cars[0]
    drawBadge(pl, !!st)
    if (!st) { for (const im of [crates, mines, zones, bullets]) if (im.count) count(im, 0); for (const [id, o] of rockets) { L.remove(o); spare.push(o); rockets.delete(id) } for (const s of shields) s.visible = false; return }
    // Ящики: крутятся и покачиваются; взятый пропадает и вырастает заново, когда вернётся.
    rows.forEach((r, i) => {
      const on = st.crates[i] <= S.t
      crateK[i] = on ? Math.min(1, crateK[i] + dt * 4) : 0
      if (!crateK[i]) { crates.setMatrixAt(i, ZERO); return }
      dummy.position.set(r.x, lift(r.y) + 0.9 + Math.sin(clock * 2.4 + i) * 0.1, r.z)
      dummy.rotation.set(0, clock * 1.7 + i, 0); dummy.scale.setScalar(crateK[i] * 0.95)
      dummy.updateMatrix(); crates.setMatrixAt(i, dummy.matrix)
    })
    count(crates, rows.length)
    // Мины: красный круг на полотне показывает, где рванёт; у взведённой он часто мигает, пока взводится, растёт.
    st.mines.forEach((m, i) => {
      const armed = m.t >= WAR.mine.arm, blink = armed ? 0.5 + 0.5 * Math.sin(clock * 16 + i) : 0.25
      dummy.rotation.set(0, i, 0); dummy.scale.setScalar(1)
      dummy.position.set(m.x, lift(m.y) + 0.06, m.z); dummy.updateMatrix(); mines.setMatrixAt(i, dummy.matrix)
      dummy.position.y = lift(m.y) + 0.14; dummy.scale.setScalar(armed ? 0.8 + blink * 0.25 : Math.max(0.01, m.t / WAR.mine.arm)); dummy.updateMatrix(); zones.setMatrixAt(i, dummy.matrix)
    })
    for (const im of [mines, zones]) count(im, st.mines.length)
    // Снаряды: ракеты своими фигурами со шлейфом, пули экземплярами. Заезд кончен и игра не идёт (экран итогов,
    // меню): снаряды не рисуются, иначе висели бы в воздухе за экраном.
    let nb = 0
    const live = new Set()
    for (const o of S.over && !playing ? [] : st.shots) {
      if (o.kind === 'gun') {
        if (nb >= 24) continue
        dummy.position.set(o.x, lift(o.y - 0.8) + 0.8, o.z); dummy.rotation.set(0, o.yaw, 0); dummy.scale.setScalar(1)
        dummy.updateMatrix(); bullets.setMatrixAt(nb++, dummy.matrix)
        continue
      }
      const r = rocketOf(o.id)
      live.add(o.id)
      r.position.set(o.x, lift(o.y - 0.8) + 0.8, o.z); r.rotation.y = o.yaw; r.rotation.z = clock * 9
      if (r.userData.fresh) { r.userData.fresh = false; J.trail(r, { size: low() ? 0.8 : 1.1, every: 1.5, hot: !low() }) }
    }
    count(bullets, nb)
    for (const [id, o] of rockets) if (!live.has(id)) { L.remove(o); spare.push(o); rockets.delete(id) }
    // Занос: вид крутит машину на месте (ход машины в игре прежний), щит пузырём вокруг машины.
    let ns = 0
    S.cars.forEach((c, i) => {
      const o = view.cars[i]
      if (!o) return
      if (c.spin > 0) { const k = 1 - c.spin / WAR.hit.spin; o.rotation.y = c.yaw + (1 - (1 - k) * (1 - k)) * Math.PI * 2 * (i % 2 ? -1 : 1); o.position.y += Math.sin(k * Math.PI) * 0.4 }
      if (!(c.shield > 0)) return
      let s = shields[ns]
      if (!s) { s = new THREE.Mesh(shieldGeo, shieldMat); s.renderOrder = 6; s.frustumCulled = false; scene.add(s); shields.push(s) }
      ns++
      // Последнюю секунду щит мигает.
      s.visible = c.shield > 1.2 || Math.sin(clock * 22) > 0
      s.position.set(o.position.x, o.position.y + 0.9, o.position.z); s.scale.setScalar(2.5 + Math.sin(clock * 6 + i) * 0.08)
    })
    for (let i = ns; i < shields.length; i++) shields[i].visible = false
    // Ракета идёт на игрока: строка внизу и частый сигнал, чем ближе, тем чаще.
    let near = 0
    for (const o of st.shots) if (o.kind === 'rocket' && o.target === pl) { const d = Math.hypot(o.x - pl.x, o.z - pl.z); if (!near || d < near) near = d }
    warnT -= dt; beepT -= dt
    if (playing && near && near < 60) {
      if (warnT <= 0) { warnT = 2.5; hud.toast('⚠ ' + X.incoming) }
      if (beepT <= 0) { beepT = clamp(near / 90, 0.12, 0.5); SND.play('tap', { vol: 0.7, pitch: 1.5 }) }
    }
  }

  // ---------- отклик на события боя ----------
  const me = (c) => c === sim.S.cars[0]
  const carOf = (c) => view.cars[sim.S.cars.indexOf(c)]
  const far = (at) => { const p = sim.S.cars[0]; return Math.hypot(at[0] - p.x, at[2] - p.z) }
  const vol = (at, k = 1) => k * clamp(1.15 - far(at) / 75, 0, 1)
  function boom(at, size, mine) {
    const d = far(at), p = at, v = vol(at)
    if (d > 110) return
    if (d < 38 && !boat && rich()) J.explosion(p, size, { floor: p[1] - (mine ? 0.3 : 0.8), stop: d < 12 ? 45 : false, sound: false })
    else {
      // Лёгкий взрыв (телефон, вода, вдали): вспышка, огненные клубы и кольцо общим набором частиц, без следов на полотне.
      fx.boom(p, { shake: d < 14 ? 0.4 : d < 30 ? 0.2 : 0, sound: false })
      if (d < 60) fx.burst(p, { colors: ['#fff3b0', '#ffb347', '#ff6a2a'], count: Math.round(18 * size), speed: 3.5 * size, up: 2.5, life: 0.5, gravity: -2, size: 0.9 * size, grow: 1.2 })
      if (d < 12 && !boat) J.hitstop(35)
      if (boat) fx.burst(p, { colors: ['#ffffff', '#cfefff'], count: 26, speed: 5, up: 7, life: 0.9, gravity: -12, size: 0.4 })
    }
    if (v > 0.04) ui.sound('explode', 'explode', { vol: v })
  }
  function feel(e) {
    if (e.type.slice(0, 3) !== 'war') return false
    switch (e.type) {
      case 'warPickup':
        if (me(e.c)) { J.pickup(e.at, { text: X.weaponNames[e.kind], color: C.danger, sound: false }); ui.sound('pickup', 'reload', { vol: 0.9 }); SND.play('powerup', { vol: 0.35 }) }
        else if (far(e.at) < 60) fx.ring(e.at, { color: C.danger, size: 1.4, life: 0.3 })
        break
      case 'warShot': {
        const v = vol(e.at), p = e.at
        if (v < 0.04) break
        if (e.kind === 'rocket') { J.muzzle(p, e.dir, { size: 0.9, ground: false }); ui.sound('fire', 'dash', { vol: 0.9 * v }); SND.play('shoot', { vol: 0.5 * v, pitch: 0.6 }) }
        // Очередь: своя звучит и вспыхивает каждой пулей, чужая через одну и только рядом (звук на телефоне дорог).
        else if (me(e.c) || (e.id % 2 && v > 0.3)) { J.muzzle(p, e.dir, { size: 0.45, ground: false }); ui.sound('fire', 'rifle', { vol: 0.42 * v }) }
        break
      }
      case 'warDrop': { const v = vol(e.at); if (v > 0.04) { fx.ring(e.at, { color: '#ff2a3a', size: 1.8, life: 0.35 }); SND.play('click', { vol: 0.8 * v, pitch: 0.7 }) } break }
      case 'warBoom':
        if (e.kind === 'fizzle') { if (far(e.at) < 70) fx.burst(e.at, { colors: ['#9a94a8', '#6b6478'], count: 8, speed: 2, up: 1, life: 0.6, gravity: 1, size: 0.6, grow: 0.8 }) }
        else boom(e.at, e.kind === 'mine' ? 1.15 : e.kind === 'obstacle' ? 0.6 : 0.95, e.kind === 'mine')
        break
      case 'warHit': {
        const o = carOf(e.c), v = vol(e.at)
        if (!o) break
        if (e.light) {
          // Пуля: искры и звон, машина притормаживает; занос даёт только третья пуля очереди.
          if (v > 0.04) { fx.burst(e.at, { colors: ['#fff2a0', '#ffb020', '#ffffff'], count: 8, speed: 7, life: 0.3, gravity: -8, size: 0.28, shape: 'spark' }); SND.play('hit_metal', { vol: 0.4 * v }) }
          if (me(e.c)) fx.shake(0.14, 0.15)
          break
        }
        // Вспышка кольцом у машины (fx.flash дал бы каждой детали машины свой материал до конца заезда).
        if (v > 0.04) fx.ring(o.position.clone().setY(o.position.y + 0.6), { color: '#ffffff', size: 3.2, life: 0.3 })
        if (e.kind === 'gun' && v > 0.04) { fx.boom(e.at, { shake: 0, sound: false }); SND.play('crash', { vol: 0.7 * v }) }
        if (me(e.c)) { J.hurt(1.2, { sound: false }); ui.sound('hurt', 'hurt'); hud.banner(X.hitYou, '', true, 1.2); fx.shake(0.45, 0.4) }
        else if (e.by && me(e.by)) { fx.text(o, '+' + WAR.hit.score, { color: C.gold, size: 26, lift: 2.2 }); hud.toast(X.hitRival); SND.play('score', { vol: 0.8 }) }
        break
      }
      case 'warBlock': {
        const o = carOf(e.c), v = vol(e.at)
        if (!o || v < 0.04) break
        fx.ring(o.position.clone().setY(o.position.y + 0.9), { color: C.accent, size: 3.4, life: 0.4 })
        fx.burst(o.position.clone().setY(o.position.y + 1), { colors: [C.accent, '#ffffff'], count: 14, speed: 8, life: 0.4, gravity: -6, size: 0.3, shape: 'spark' })
        SND.play('hit_metal', { vol: 0.8 * v, pitch: 0.7 })
        if (me(e.c)) hud.toast(X.blocked)
        break
      }
      case 'warShield':
        if (e.on) { const o = carOf(e.c); if (o && vol([e.c.x, 0, e.c.z]) > 0.04) fx.ring(o.position.clone().setY(o.position.y + 0.5), { color: C.accent, size: 3, life: 0.4 }); if (me(e.c)) ui.sound('shield', 'magic', { vol: 0.8 }) }
        break
    }
    return true
  }
  function reset() { clock = 0; warnT = beepT = 0; crateK.fill(1); sync(0) }
  // Прогрев: всё, чего в сцене до первого выстрела нет, на миг появляется под землёй, и renderer.compile собирает
  // шейдеры под меню, а не в заезде (на слабом телефоне сборка шейдера это заминка в сотни миллисекунд).
  function warm(on) {
    for (const im of [mines, zones, bullets]) { if (on) im.setMatrixAt(0, ZERO); count(im, on ? 1 : 0) }
    if (on) {
      rocketOf('warm').position.set(0, -60, 0)
      const s = shields[0] || new THREE.Mesh(shieldGeo, shieldMat)
      if (!shields.length) { s.renderOrder = 6; s.frustumCulled = false; scene.add(s); shields.push(s) }
      s.visible = true; s.position.set(0, -60, 0)
      J.muzzle([0, -60, 0], [0, 0, -1], { size: 0.1, ground: false })
      fx.boom([0, -60, 0], { shake: 0, sound: false })
    } else {
      const r = rockets.get('warm')
      if (r) { L.remove(r); spare.push(r); rockets.delete('warm') }
      for (const s of shields) s.visible = false
    }
  }
  return { sync, feel, reset, warm, crates, mines, zones, bullets, rockets, shields, badge }
}
