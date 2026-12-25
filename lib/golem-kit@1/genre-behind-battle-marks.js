/*
 * genre-behind-battle-marks.js: круги захвата боя на технике на земле. Кольцо по рельефу цветом хозяина (ничья точка
 * светлая), внутри дуга хода захвата цветом берущих, спорный круг мигает; у баз флаг, у точек domination буква над
 * кругом. Круги берёт из sim.match.zones() (база прежней цели capture тоже там).
 *
 *   const marks = makeZoneMarks(L, T, A, sim); marks.update(dt)
 */
const NEUTRAL = '#e8e8e8'
const ARC_SEG = 64

export function makeZoneMarks(L, T, A, sim) {
  const THREE = L.THREE, scene = L.scene
  const colorOf = (o) => (o === 0 ? T.teams.us.color : o === 1 ? T.teams.them.color : NEUTRAL)
  // Плоское кольцо по рельефу: каждая вершина на своей высоте, чуть впереди земли по глубине (не мерцает).
  function groundRing(z, r0, r1, seg, color, opacity) {
    const g = new THREE.RingGeometry(r0, r1, seg, 1).rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, A.heightAt(z.x + p.getX(i), z.z + p.getZ(i)) + 0.12)
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))
    m.position.set(z.x, 0, z.z)
    m.renderOrder = 2
    scene.add(m)
    return m
  }
  function letter(z) {
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null
    if (!c || !c.getContext) return null
    c.width = c.height = 64
    const x = c.getContext('2d')
    if (!x) return null
    x.font = 'bold 46px ' + ((L.look && L.look.font) || 'sans-serif'); x.textAlign = 'center'; x.textBaseline = 'middle'
    x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,.65)'; x.strokeText(z.label, 32, 34)
    x.fillStyle = '#ffffff'; x.fillText(z.label, 32, 34)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }))
    s.scale.set(3.6, 3.6, 1)
    s.position.set(z.x, A.heightAt(z.x, z.z) + 7, z.z)
    scene.add(s)
    return s
  }
  const marks = sim.match.zones().map((z) => {
    const ring = groundRing(z, z.r - 0.7, z.r, 64, colorOf(z.owner), 0.8)
    const arc = groundRing(z, z.r - 2, z.r - 1, ARC_SEG, NEUTRAL, 0.9)
    arc.geometry.setDrawRange(0, 0)
    const sign = z.label ? letter(z) : null
    return { id: z.id, ring, arc, flag: null, sign, owner: null, cap: null, z }
  })
  // Флаг базы цветом хозяина; заново, когда меню ангара поменяло стороны (цвета команд другие).
  function flagOf(m) {
    if (m.flag && m.flag.parent) m.flag.parent.remove(m.flag)
    m.flag = null
    if (!m.z.base) return
    try { m.flag = L.prop('flag', { color: colorOf(m.z.owner), at: [m.z.x, A.heightAt(m.z.x, m.z.z), m.z.z], size: 1.6 }) } catch (_) {}
  }
  let t = 0, teamKey = ''
  function update(dt) {
    t += dt
    const key = T.teams.us.color + T.teams.them.color
    if (key !== teamKey) { teamKey = key; for (const m of marks) { m.owner = null; m.cap = null; flagOf(m) } }
    const list = sim.match.zones()
    marks.forEach((m, i) => {
      const z = list[i]
      if (!z) return
      if (m.owner !== z.owner) {
        m.owner = z.owner
        m.ring.material.color.set(colorOf(z.owner))
        if (m.sign) m.sign.material.color.set(z.owner < 0 ? '#ffffff' : colorOf(z.owner))
      }
      const on = z.capturing === 0 || z.capturing === 1
      const n = on ? Math.round(Math.max(0, Math.min(1, z.progress)) * ARC_SEG) * 6 : 0
      m.arc.geometry.setDrawRange(0, n)
      if (on && m.cap !== z.capturing) { m.cap = z.capturing; m.arc.material.color.set(colorOf(z.capturing)) }
      m.ring.material.opacity = z.contested ? 0.45 + 0.4 * Math.abs(Math.sin(t * 6)) : 0.8
    })
  }
  update(0)
  return { update, marks }
}
