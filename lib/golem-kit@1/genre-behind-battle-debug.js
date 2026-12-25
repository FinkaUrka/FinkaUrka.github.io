/*
 * genre-behind-battle-debug.js: окно отладки башен для стенда боя на технике (demo-genre-battle.html?debug=1). В играх
 * не подключается. Раз в 0,25 с показывает ступень качества (L.quality), число вызовов отрисовки и для игрока и
 * ближнего живого врага: родителя башни (и стоит ли она на своём месте), видимость башни и всех её предков, сдвиг
 * башни от корпуса в мире, мировой масштаб, повороты, меши башни (сколько, видимы ли, материалы, прозрачность,
 * opacity, side, есть ли карта), matrixAutoUpdate, frustumCulled, сколько выстрелов сделала машина и нет ли NaN
 * в углах башни, скорости и мировой матрице. Подписи в окне на английском: это инструмент разработчика.
 *
 *   import { battleDebug } from './genre-behind-battle-debug.js'
 *   battleDebug(game)   // game: то, что вернул behind({ theme }) в режиме боя
 */
const r2 = (v) => Math.round(v * 100) / 100
const vec = (v) => '[' + r2(v.x) + ', ' + r2(v.y) + ', ' + r2(v.z) + ']'

export function battleDebug(game) {
  const { L, sim, view } = game
  const THREE = L.THREE
  const box = document.createElement('pre')
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;margin:0;max-width:min(560px,96vw);max-height:70vh;overflow:auto;' +
    'background:rgba(0,0,0,.78);color:#d8ffd8;font:11px/1.35 ui-monospace,monospace;padding:8px 10px;border-radius:8px;pointer-events:none;white-space:pre-wrap'
  document.body.appendChild(box)
  const wp = new THREE.Vector3(), hp = new THREE.Vector3(), ws = new THREE.Vector3()

  // Видна ли башня по цепочке предков (любой невидимый предок прячет её).
  function chain(o) {
    const out = []
    for (let n = o; n; n = n.parent) out.push((n.name || n.type) + (n.visible ? '' : ' (hidden)'))
    return out.join(' < ')
  }
  function about(label, u) {
    if (!u) return label + ': none\n'
    const v = view.vOf(u)
    if (!v || !v.turret) return label + ' #' + u.id + ': no view\n'
    const t = v.turret, hull = v.hull || v.root
    t.updateWorldMatrix(true, false)
    t.getWorldPosition(wp); hull.getWorldPosition(hp); t.getWorldScale(ws)
    const meshes = [], mats = new Set()
    t.traverse((m) => { if (m.isMesh) { meshes.push(m); for (const x of [].concat(m.material)) mats.add(x) } })
    const hidden = meshes.filter((m) => !m.visible).length
    const culled = meshes.filter((m) => m.frustumCulled).length
    const frozen = meshes.filter((m) => !m.matrixAutoUpdate).length + (t.matrixAutoUpdate ? 0 : 1)
    const ml = [...mats].slice(0, 6).map((m) => (m.name || m.type) + ' op ' + r2(m.opacity) + (m.transparent ? ' transp' : '') + ' side ' + m.side + (m.map ? ' map' : '') + (m.visible === false ? ' MAT-HIDDEN' : ''))
    const home = v.hull ? (t.parent === v.hull ? 'yes' : 'NO') : '-'
    const nan = t.matrixWorld.elements.some((x) => !Number.isFinite(x)) || ![u.tYaw, u.tPitch, u.aimYaw, u.vx, u.vz, u.bloom].every(Number.isFinite)
    return label + ' #' + u.id + ' ' + u.kind + '/' + u.cls + (u.alive ? '' : ' DEAD') + (v.popped ? ' turret popped' : '') + (nan ? ' NaN!' : '') + '\n' +
      '  shots: ' + (u.shots || 0) + '\n' +
      '  parent: ' + (t.parent ? (t.parent.name || t.parent.type) : 'NONE') + ', on hull: ' + home + '\n' +
      '  visible: ' + t.visible + ', chain: ' + chain(t) + '\n' +
      '  turret - hull (world): ' + vec(wp.sub(hp)) + '\n' +
      '  scale (world): ' + vec(ws) + ', local: ' + vec(t.scale) + '\n' +
      '  rotation: ' + vec(t.rotation) + ', barrel x: ' + (v.barrel ? r2(v.barrel.rotation.x) : '-') + '\n' +
      '  meshes: ' + meshes.length + ' (hidden ' + hidden + '), materials: ' + mats.size + '\n' +
      '  ' + ml.join('\n  ') + '\n' +
      '  matrixAutoUpdate off: ' + frozen + ', frustumCulled: ' + culled + '/' + meshes.length + '\n'
  }
  function nearestFoe() {
    const p = sim.player
    let best = null, bd = Infinity
    for (const u of sim.S.units) {
      if (!u.alive || u.team === p.team) continue
      const d = Math.hypot(u.x - p.x, u.z - p.z)
      if (d < bd) { bd = d; best = u }
    }
    return best
  }
  // Сколько видимых мешей под каждым верхним узлом сцены (по имени или типу), пять самых тяжёлых.
  function heavy() {
    const by = new Map()
    for (const c of L.scene.children) {
      if (!c.visible) continue
      let n = 0
      c.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite) && o.visible) n++ })
      if (!n) continue
      const k = c.name || c.type
      const e = by.get(k) || [0, 0]
      e[0]++; e[1] += n
      by.set(k, e)
    }
    return [...by].sort((a, b) => b[1][1] - a[1][1]).slice(0, 5).map(([k, e]) => k + ' x' + e[0] + ': ' + e[1]).join(', ')
  }
  // Выключатели для поиска мерцания (цифры на клавиатуре): 1 модели мира, 2 кайма и забор, 3 земля, 4 холмы и дальняя
  // земля, 5 простые фигуры препятствий, 6 тени, 7 туман, 8 танки и машины.
  const NAMES = { 1: 'battle-world', 2: 'battle-rim', 3: 'battle-land', 4: 'battle-hills' }
  const off = {}
  const plain = new Set(view.props || [])
  let fog0 = null, hideUnits = false
  function toggle(k) {
    off[k] = !off[k]
    if (NAMES[k]) for (const c of L.scene.children) if (c.name === NAMES[k]) c.visible = !off[k]
    if (k === '5') for (const p of plain) p.visible = !off[k]
    if (k === '6') {
      L.renderer.shadowMap.enabled = !off[k]
      if (L.sun) L.sun.castShadow = !off[k]
      L.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true })
    }
    if (k === '7') { if (off[k]) { fog0 = L.scene.fog; L.scene.fog = null } else L.scene.fog = fog0 }
    if (k === '8') hideUnits = off[k]
  }
  const onKey = (e) => { if (/^[1-8]$/.test(e.key) && !e.repeat) toggle(e.key) }
  addEventListener('keydown', onKey)
  const LABEL = { 1: 'world', 2: 'rim', 3: 'land', 4: 'hills', 5: 'boxes', 6: 'shadows', 7: 'fog', 8: 'units' }
  const offLine = () => 'keys 1-8 toggle: ' + Object.keys(LABEL).map((k) => k + ' ' + LABEL[k] + (off[k] ? ' OFF' : '')).join(', ')
  let last = 0, raf = 0
  function tick(now) {
    raf = requestAnimationFrame(tick)
    if (now - last < 250) return
    last = now
    // Танки прячем слоем (их видимость ставит вид каждый кадр): камера рисует только слой 0.
    for (const v of view.units.values()) v.root.traverse((o) => o.layers.set(hideUnits ? 5 : 0))
    try {
      const info = L.renderer && L.renderer.info ? L.renderer.info.render : null
      box.textContent = 'quality: ' + L.quality + (info ? ', calls: ' + info.calls + ', triangles: ' + info.triangles : '') + ', battle time: ' + r2(sim.S.t) + '\n' + 'near ' + r2(L.camera.near) + ', far ' + r2(L.camera.far) + (L.scene.fog ? ', fog ' + r2(L.scene.fog.near) + '..' + r2(L.scene.fog.far) : ', no fog') + '\n' +
        'meshes: ' + heavy() + '\n' + offLine() + '\n' +
        about('player', sim.player) + about('nearest foe', nearestFoe())
    } catch (e) { box.textContent = 'debug error: ' + (e && e.message) }
  }
  raf = requestAnimationFrame(tick)
  return { destroy() { cancelAnimationFrame(raf); removeEventListener('keydown', onKey); box.remove() } }
}
