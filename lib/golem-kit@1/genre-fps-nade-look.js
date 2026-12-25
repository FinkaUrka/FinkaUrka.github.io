/*
 * genre-fps-nade-look.js: вид и звук гранат шутера (genre-fps.js; бой гранат в genre-fps-nade.js).
 *
 *   const NL = nadeLook(L, T, sim, { at3, decals })   // at3(x, y, z, vol): звук из точки (genre-fps.js)
 *   NL.feel(e)          // события боя: nadeThrow, nadeBounce, explode (src 'nade')
 *   NL.update(dt, t)    // гранаты в полёте (крутятся, огонёк мигает чаще к взрыву), запас на экране, знак «граната рядом»
 *   NL.reset()          // новый бой
 *   nadeParts(T, k)     // модель гранаты из деталей (подбор на уровне рисует genre-fps-view.js)
 *
 * Запас: значок и число в плашке оружия (на телефоне только число на кнопке, ставит genre-fps.js). Живая граната ближе
 * радиуса взрыва: у прицела значок гранаты в её сторону. Взрыв рисует genre-fps.js (L.juice.explosion: вспышка, дым,
 * обломки, кольцо, гарь на полу, звук, тряска), предметы бьёт genre-fps-break.js; здесь след по форме пола
 * (L.juice.mark, если следы включены) и тряска сильнее вблизи. Без гранат в теме (T.hero.grenades 0) модуль пустой.
 */
import { NADE } from './genre-fps-nade.js'

const X = Math.PI / 2
// Граната из деталей: корпус, запал, скоба, кольцо; k: масштаб (в полёте чуть крупнее настоящей, чтобы читалась).
export function nadeParts(T, k = 1) {
  const body = T.era === 'future' || T.era === 'deep' ? '#59647a' : '#4f5a35', s = (v) => v.map((q) => q * k)
  return [
    ['ball', body, s([0.07, 0.085, 0.07]), s([0, 0, 0])],
    ['torus', body, s([0.07, 0.07, 0.012]), s([0, 0.02, 0]), [X, 0, 0]],
    ['torus', body, s([0.07, 0.07, 0.012]), s([0, -0.03, 0]), [X, 0, 0]],
    ['cyl', '#2c2f2a', s([0.032, 0.028, 0.032]), s([0, 0.098, 0])],
    ['box', '#a7adb8', s([0.012, 0.055, 0.022]), s([0.045, 0.06, 0])],
    ['torus', '#c9ced6', s([0.026, 0.026, 0.006]), s([-0.035, 0.125, 0]), [X, 0, 0]],
  ]
}

export function nadeLook(L, T, sim, o = {}) {
  const off = { on: false, feel() {}, update() {}, reset() {} }
  if (!(T.hero.grenades > 0) && !(T.tac && T.tac.mode === 'bomb')) return off
  const G = globalThis.Golem, THREE = L.THREE, J = L.juice, SND = G && G.sound
  const at3 = o.at3 || (() => ({}))
  const play = (name, opt) => { try { if (SND && SND.play) SND.play(name, opt) } catch (_) {} }
  // ---------- гранаты в полёте ----------
  const K = 1.35, pool = [], live = new Map()
  const lampGeo = new THREE.SphereGeometry(0.022 * K, 8, 6), lampMat = new THREE.MeshBasicMaterial({ color: '#ff3a2a', toneMapped: false })
  function mesh() {
    const m = pool.pop()
    if (m) { m.visible = true; return m }
    const g = L.model(nadeParts(T, K))
    g.traverse((n) => { n.castShadow = L.quality !== 'low' })
    const lamp = new THREE.Mesh(lampGeo, lampMat)
    lamp.position.set(0, 0.13 * K, 0.03 * K)
    g.add(lamp); g.userData.lamp = lamp
    return g
  }
  function drop(id) { const m = live.get(id); if (!m) return; m.visible = false; pool.push(m); live.delete(id) }

  // ---------- экран: запас и знак «граната рядом» ----------
  const doc = typeof document !== 'undefined' ? document : null
  let box = null, num = null, warn = null
  if (doc) {
    const st = doc.createElement('style')
    st.textContent = '.gfp-nade{display:flex;justify-content:flex-end;align-items:center;gap:4px;font-size:16px;margin-top:2px;opacity:.95}' +
      '.gfp-nade svg{width:18px;height:18px}.gfp-nade.none{opacity:.35}' +
      '.gfp-nwarn{position:fixed;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;color:#ff4a3a;opacity:0;pointer-events:none;z-index:9301;filter:drop-shadow(0 0 4px rgba(0,0,0,.8))}' +
      '.gfp-nwarn svg{width:34px;height:34px}html.golem-touch-on .gfp-nade{display:none}'
    doc.head.appendChild(st)
    const lib = G && G.device && G.device._lib, icon = lib && lib.iconSvg ? lib.iconSvg('grenade') : ''
    box = doc.createElement('div'); box.className = 'gfp-nade'
    box.innerHTML = icon + '<span></span>'
    num = box.querySelector('span')
    const gun = doc.querySelector('.gfp-gun')
    if (gun) gun.appendChild(box)
    warn = doc.createElement('div'); warn.className = 'gfp-nwarn'; warn.innerHTML = icon
    doc.body.appendChild(warn)
  }
  let shown = -1, warnOn = false

  function feel(e) {
    switch (e.type) {
      case 'nadeThrow':
        // Кольцо выдернуто, взмах руки; ствол чуть дёргается вниз.
        play('click', { vol: 0.35, pitch: 5 })
        play('swing', { vol: 0.5, pitch: -3 })
        if (J.kick) J.kick([0, -1, 0], 0.08)
        break
      case 'nadeBounce': play('hit_metal', { ...at3(e.x, e.y, e.z, Math.min(0.45, 0.12 + e.v * 0.04)), pitch: 9 }); break
      case 'explode': {
        if (e.src !== 'nade') break
        // След по форме пола (ступень, верх ящика), тряска сильнее вблизи.
        if (o.decals && J.mark) { try { J.mark([e.x, Math.max(0, e.floor || 0), e.z], [0, 1, 0], 'scorch', { size: 2.6, alpha: 0.85 }) } catch (_) {} }
        const H = sim.S.hero, d = Math.hypot(H.x - e.x, H.z - e.z)
        if (d < e.r * 1.6) L.fx.shake(0.35 * (1 - d / (e.r * 1.6)), 0.35)
        break
      }
    }
  }
  function update(dt, time) {
    const S = sim.S, list = sim.nades ? sim.nades.list : []
    const seen = new Set()
    let near = null, nd = 1e9
    for (const p of list) {
      let m = live.get(p.id)
      if (!m) { m = mesh(); live.set(p.id, m) }
      seen.add(p.id)
      m.position.set(p.x, p.y - NADE.ball * 0.3, p.z)
      // Крутится в полёте, на полу лежит на боку и докатывается.
      const sp = Math.hypot(p.vx, p.vz)
      p.spin = (p.spin || 0) + dt * (p.ground ? sp * 6 : 14)
      m.rotation.set(p.ground ? X : p.spin, Math.atan2(p.vx, p.vz), p.ground ? p.spin : 0)
      // Огонёк: чаще к взрыву.
      const hz = p.t < 0.7 ? 10 : p.t < 1.4 ? 5 : 2.5
      m.userData.lamp.visible = Math.floor(time * hz * 2) % 2 === 0
      const d = Math.hypot(p.x - S.hero.x, p.z - S.hero.z)
      if (p.age > 0.3 && d < NADE.r + 0.8 && d < nd) { nd = d; near = p }
    }
    for (const id of [...live.keys()]) if (!seen.has(id)) drop(id)
    if (num) {
      const n = S.hero.nades | 0
      if (n !== shown) { shown = n; num.textContent = '×' + n; box.classList.toggle('none', n <= 0) }
    }
    if (warn) {
      if (near) {
        const H = S.hero, a = Math.atan2(-(near.x - H.x), -(near.z - H.z)) - H.yaw
        warn.style.transform = 'rotate(' + (-a).toFixed(3) + 'rad) translateY(-86px) rotate(' + a.toFixed(3) + 'rad)'
        warn.style.opacity = String(0.55 + 0.45 * Math.abs(Math.sin(time * 9)))
        warnOn = true
      } else if (warnOn) { warn.style.opacity = '0'; warnOn = false }
    }
  }
  function reset() {
    for (const id of [...live.keys()]) drop(id)
    shown = -1
    if (warn) { warn.style.opacity = '0'; warnOn = false }
  }
  return { on: true, feel, update, reset }
}
