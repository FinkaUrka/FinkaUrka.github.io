/*
 * genre-fps-tac-radar.js: the radar of a tactical map (genre-fps-tac-map.js) for genre-fps-hud.js.
 *
 *   const radar = makeRadar(T, L, sim, root)   // root: the element of the battle screen
 *   radar.sync(dt)                             // every frame of the battle
 *   placeAt(lv, x, z)                          // the place of the map under a point: a node of lv.tac.nodes or null
 *   radarPoint(H, x, z, r, range)              // a point of the world on a radar of r px: [px, py, inside]
 *
 * A round map around the hero instead of the small map of the whole level: RANGE metres to the rim, turned by the
 * look (ahead is up). On it: open ground, low cover, the sites with their letters, allies as dots with the side they
 * look at, points of a hold game, the charge of a round game, enemies an ally or the hero sees (a red dot for two
 * seconds). Under it the name of
 * the place the hero stands in (lv.tac.zone -> lv.tac.nodes -> texts of the theme).
 * At the top left: 150 px with a mouse, 110 px under fingers (health moves under it); a phone held upright keeps
 * it at the right, where the small map was, and the score plate moves under it.
 */
import { CS, WALL, CRATE } from './genre-fps-level.js'

export const RADAR_RANGE = 45
const PX = 6, SEEN = 2, EVERY = 0.05, LOOK = 0.2

// The place of the map under a point of the world: { id, key, ... } of lv.tac.nodes, null outside of every place.
export function placeAt(lv, x, z) {
  const t = lv.tac, cx = lv.cellX(x), cz = lv.cellZ(z)
  if (!t || cx < 0 || cz < 0 || cx >= lv.W || cz >= lv.H) return null
  return t.nodes[t.zone[cz * lv.W + cx] - 1] || null
}

// A point of the world on the radar of the hero H (x, z, yaw): px from the middle, ahead is up. Far points lie on the rim.
export function radarPoint(H, x, z, r, range = RADAR_RANGE) {
  const k = r / range, dx = (x - H.x) * k, dz = (z - H.z) * k, c = Math.cos(H.yaw), s = Math.sin(H.yaw)
  const px = dx * c - dz * s, py = dx * s + dz * c, d = Math.hypot(px, py)
  return d > r ? [(px / d) * r, (py / d) * r, false] : [px, py, true]
}

export function makeRadar(T, L, sim, root) {
  const doc = root.ownerDocument, lv = sim.level, t = lv.tac, { W, H, g } = lv, look = L.look, Pl = L.palette
  const ink = look.night ? 'rgba(6,4,18,.7)' : 'rgba(18,14,30,.58)', gold = Pl.gold || '#ffd23a'
  const st = doc.createElement('style')
  st.textContent = `
.gfp-radar{position:absolute;left:calc(14px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));width:150px;text-align:center}
.gfp-radar canvas{display:block;width:150px;height:150px;border-radius:50%;box-shadow:0 0 0 2px rgba(255,255,255,.3),0 2px 10px rgba(0,0,0,.45)}
.gfp-place{display:inline-block;margin-top:7px;max-width:100%;box-sizing:border-box;background:${ink};border-radius:10px;padding:3px 10px;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px #000}
html.golem-touch-on .gfp-radar{width:110px}
html.golem-touch-on .gfp-radar canvas{width:110px;height:110px}
html.golem-touch-on .gfp-place{font-size:12px;margin-top:5px}
html.golem-touch-on .gfp.tac .gfp-vit{top:calc(158px + env(safe-area-inset-top,0px))}
@media (max-aspect-ratio:4/5){
html.golem-touch-on .gfp-radar{left:auto;right:calc(14px + env(safe-area-inset-right,0px));top:calc(66px + env(safe-area-inset-top,0px))}
html.golem-touch-on .gfp.tac .gfp-vit{top:calc(58px + env(safe-area-inset-top,0px))}
html.golem-touch-on .gfp.tac .gfp-rcol{top:calc(210px + env(safe-area-inset-top,0px))}}`
  doc.head.appendChild(st)
  root.classList.add('tac')
  const box = doc.createElement('div')
  box.className = 'gfp-radar'
  const cv = box.appendChild(doc.createElement('canvas')), place = box.appendChild(doc.createElement('div'))
  place.className = 'gfp-place'; place.style.visibility = 'hidden'
  root.appendChild(box)
  // The whole map once: open ground light, low cover darker, the sites in the colour of their letters.
  const base = doc.createElement('canvas')
  base.width = W * PX; base.height = H * PX
  {
    const c = base.getContext('2d'), site = new Uint8Array(W * H)
    t.sites.forEach((s) => { const zi = t.nodes.findIndex((n) => n.id === 'site' + s.id) + 1; if (zi) for (let i = 0; i < W * H; i++) if (t.zone[i] === zi) site[i] = 1 })
    if (c) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const k = g[z * W + x]
      if (k === WALL) continue
      c.fillStyle = k === CRATE ? 'rgba(96,104,122,.95)' : site[z * W + x] ? 'rgba(214,190,120,.78)' : t.ground[z * W + x] === 4 ? 'rgba(168,160,148,.8)' : 'rgba(196,204,218,.72)'
      c.fillRect(x * PX, z * PX, PX + 0.4, PX + 0.4)
    }
  }
  const ctx = cv.getContext('2d'), seen = new Map(), font = look.font || 'sans-serif'
  let size = 0, drawT = 0, lookT = 0, last = ''
  // The canvas follows the size the styles give it (a mouse or fingers, a turned phone).
  function fit() {
    const css = cv.clientWidth || 150, dpr = Math.min(2, globalThis.devicePixelRatio || 1), px = Math.round(css * dpr)
    if (px !== size) { size = px; cv.width = cv.height = px }
    return px / 2
  }
  // Enemies somebody of the team sees stay on the radar for SEEN seconds.
  function watch(S) {
    const eyes = [S.hero, ...(S.allies || [])]
    for (const e of S.enemies) {
      if (e.hp <= 0) continue
      for (const a of eyes) if (Math.hypot(a.x - e.x, a.z - e.z) < 60 && sim.world.los(a.x, (a.y || 0) + 1.5, a.z, e.x, 1, e.z)) { seen.set(e, S.t + SEEN); break }
    }
  }
  function draw() {
    if (!ctx) return
    const S = sim.S, Hr = S.hero, r = fit(), k = r / RADAR_RANGE
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, size, size)
    ctx.save()
    ctx.beginPath(); ctx.arc(r, r, r, 0, 7); ctx.clip()
    ctx.fillStyle = 'rgba(12,14,22,.82)'; ctx.fillRect(0, 0, size, size)
    // the map: a cell of CS metres is PX px of the picture, the hero in the middle, ahead up
    ctx.translate(r, r); ctx.rotate(Hr.yaw); ctx.scale((k * CS) / PX, (k * CS) / PX)
    ctx.translate(-(Hr.x / CS + W / 2) * PX, -(Hr.z / CS + H / 2) * PX)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(base, 0, 0)
    ctx.restore()
    const u = size / 150
    const at = (x, z, m = 0) => { const p = radarPoint(Hr, x, z, r - m); return [r + p[0], r + p[1], p[2]] }
    const dot = (x, y, rad, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill() }
    // points of a hold game: a ring in the colour of the owner
    for (const p of S.points || []) {
      const [x, y] = at(p.x, p.z, 7 * u)
      ctx.strokeStyle = p.owner === 0 ? T.teams.us.color : p.owner === 1 ? T.teams.them.color : '#ffffff'; ctx.lineWidth = 2 * u
      ctx.beginPath(); ctx.arc(x, y, Math.max(4 * u, p.r * k), 0, 7); ctx.stroke()
    }
    // letters of the sites, upright; a far site lies on the rim. A hold game letters its points instead (they do
    // not stand on the sites, genre-fps-tac-skirm.js tacHoldCells).
    ctx.font = '900 ' + Math.round(15 * u) + 'px ' + font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const marks = S.points && S.points.length ? S.points.map((p) => ({ id: String(p.label || p.id), x: p.x, z: p.z }))
      : t.sites.map((s) => ({ id: s.id, x: lv.wx(s.c[0]), z: lv.wz(s.c[1]) }))
    for (const s of marks) {
      const [x, y] = at(s.x, s.z, 9 * u)
      ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(10,12,18,.9)'; ctx.strokeText(s.id, x, y)
      ctx.fillStyle = gold; ctx.fillText(s.id, x, y)
    }
    for (const a of S.allies || []) {
      if (a.hp <= 0) continue
      const [x, y, inside] = at(a.x, a.z, 4 * u)
      dot(x, y, (inside ? 3.4 : 2.4) * u, T.teams.us.color)
      if (inside && typeof a.face === 'number') {
        // the side the ally looks at: a short line from the dot
        const d = a.face - Hr.yaw
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4 * u
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.sin(d) * 7 * u, y - Math.cos(d) * 7 * u); ctx.stroke()
      }
    }
    // rounds with a charge (genre-fps-tac.js): a ring round the ally that carries it, a square where it lies (the
    // attack sees a dropped one, everybody sees a planted one, it blinks)
    const tm = sim.team, ch = tm && tm.charge
    if (ch && ch.state !== 'none') {
      const mine = tm.atk === 0, by = ch.state === 'carried' && ch.by ? tm.bodyOf(ch.by) : null
      if (by && mine && by !== Hr) { const [x, y] = at(by.x, by.z, 4 * u); ctx.strokeStyle = gold; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(x, y, 6.5 * u, 0, 7); ctx.stroke() }
      else if (ch.state === 'planted' || (ch.state === 'dropped' && mine)) {
        const [x, y] = at(ch.x, ch.z, 6 * u), q = 4.5 * u
        ctx.fillStyle = ch.state === 'dropped' ? gold : Math.floor(S.t * 3) % 2 ? '#7a1b1b' : '#ff3b3b'
        ctx.fillRect(x - q, y - q, q * 2, q * 2)
        ctx.strokeStyle = 'rgba(10,12,18,.9)'; ctx.lineWidth = 1.2 * u; ctx.strokeRect(x - q, y - q, q * 2, q * 2)
      }
    }
    for (const e of S.enemies) {
      if (e.hp <= 0 || !(seen.get(e) > S.t)) continue
      const [x, y, inside] = at(e.x, e.z)
      if (inside) dot(x, y, 3.4 * u, '#ff4d4d')
    }
    // the hero: an arrow in the middle
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(10,12,18,.9)'; ctx.lineWidth = 1.2 * u
    ctx.beginPath(); ctx.moveTo(r, r - 7 * u); ctx.lineTo(r + 5 * u, r + 5.5 * u); ctx.lineTo(r, r + 2.5 * u); ctx.lineTo(r - 5 * u, r + 5.5 * u); ctx.closePath(); ctx.fill(); ctx.stroke()
  }
  return {
    el: box,
    sync(dt) {
      const S = sim.S
      if ((lookT -= dt) <= 0) { lookT = LOOK; watch(S) }
      if ((drawT -= dt) > 0) return
      drawT = EVERY
      draw()
      const n = placeAt(lv, S.hero.x, S.hero.z), name = n ? T.texts[n.key] || '' : last
      if (name !== last) { last = name; place.textContent = name; place.style.visibility = name ? 'visible' : 'hidden' }
    },
  }
}
