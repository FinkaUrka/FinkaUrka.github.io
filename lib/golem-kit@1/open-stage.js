// L.stage of the open kit: a whole place behind the game from one word of the request.
//   const st = L.stage({ place: 'кухня', width: 3000 }) -> { y, width, place, inside, top }: y is where the feet stand, top is the counter.
// Outside: sky, two far ridges with parallax, ground, trees and houses. Inside: a wall with a pattern, furniture, a floor.
// The rules of the game (platforms, coins, enemies) stay with the game.
import { SCENES, isInside, groundShare, paintBack, paintFar, paintGround, paintFurniture } from './open-places.js'
import { placeOf, placeIds } from './open-words.js'
import { canvas } from './open-art.js'
import { gap } from './open-cast.js'

const BY_SETTING = { nature: 'park', medieval: 'castle', desert: 'desert', snow: 'snow', space: 'space', modern: 'street', city: 'street', neon: 'night', cave: 'dungeon', sea: 'sea', beach: 'beach', hell: 'hell', scifi: 'lab', fantasy: 'forest', horror: 'night' }
const D = { back: -960, far: -950, prop: -940, ground: -900, front: -890, air: -880 }

function dotKey(scene) {
  const key = 'open:dot'
  if (!scene.textures.exists(key)) {
    const c = canvas(32, 32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, 32, 32); scene.textures.addCanvas(key, c)
  }
  return key
}
const put = (scene, key, c) => { if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c()); return key }

export function attachStage(scene, L) {
  let parts = [], opts = null, st = null
  const far = []
  const add = (o) => { if (o.setData) o.setData('noLight', true); parts.push(o); return o }

  function build() {
    const o = opts, W = Math.round(scene.scale.width), H = Math.round(scene.scale.height), id = st.place, S = SCENES[id], m = Math.min(W, H)
    const gy = Math.round(o.ground > 1 ? o.ground : H * (o.ground == null ? groundShare(id, W, H) : o.ground)), width = Math.max(W, Math.round(o.width || W)), tag = 'open:' + id + ':' + W + 'x' + H + ':' + gy
    Object.assign(st, { y: gy + Math.round((H - gy) * 0.16), line: gy, width, inside: isInside(id), top: null })
    L.stage.y = st.y
    far.length = 0
    const img = (key, x, y, depth, sx, sy) => add(scene.add.image(x, y, key).setOrigin(0, 0).setDepth(depth).setScrollFactor(sx, sy == null ? sx : sy))
    if (S.wall) {
      const key = put(scene, tag + ':wall', () => { const c = canvas(W, gy), x = c.getContext('2d'); paintBack(x, W, H, id, gy); const items = paintFurniture(x, W, gy, id); c._items = items; return c })
      const c = scene.textures.get(key).getSourceImage(), items = c._items || []
      if (items.top) st.top = items.top
      for (let a = 0; a < width; a += W) {
        img(key, a, 0, D.back, 1)
        if (o.props !== false) items.forEach(([word, px, py, h]) => add(scene.add.image(a + px, py, L.thing.key(word, h)).setOrigin(0.5, 1).setDepth(D.prop)))
      }
    } else {
      img(put(scene, tag + ':sky', () => { const c = canvas(W, H); paintBack(c.getContext('2d'), W, H, id, gy); return c }), 0, 0, D.back, 0)
      const fh = Math.round(gy * 0.62), P = Math.max(W, 900)
      for (const i of [0, 1]) {
        const key = put(scene, tag + ':far' + i, () => { const c = canvas(P, fh); paintFar(c.getContext('2d'), P, fh, id, i); return c })
        const ts = add(scene.add.tileSprite(0, gy - fh, W, fh, key).setOrigin(0, 0).setScrollFactor(0, 1).setDepth(D.far + i)); far.push([ts, i ? 0.3 : 0.12])
      }
    }
    if (gy < H) {
      const P = Math.max(W, 900), gh = H - gy, key = put(scene, tag + ':ground', () => { const c = canvas(S.wall ? W : P, gh); paintGround(c.getContext('2d'), c.width, gh, id); return c })
      const ts = add(scene.add.tileSprite(0, gy, W, gh, key).setOrigin(0, 0).setScrollFactor(0, 1).setDepth(D.ground)); far.push([ts, 1])
    }
    if (o.props !== false) for (const [word, sx, sh, base, par] of S.props || []) {
      const k = S.wall ? 1 : par || 1, h = sh * m, y = base === 'c' ? (st.top || gy) + 3 : base ? base * gy + h / 2 : gy + m * 0.014, span = (width - W) * k + W
      for (let a = 0, n = 0; a < span; a += W, n++) {
        const px = (n % 2 ? 1 - sx : sx) * W + a
        add(scene.add.image(px, y, L.thing.key(word, h)).setOrigin(0.5, 1).setScrollFactor(k, 1).setDepth(base && base !== 'c' && !S.wall ? D.far - 2 : D.prop + k))
      }
    }
    if (S.torches) for (let a = 0; a < width; a += W) for (const k of [0.1, 0.9]) { const f = add(scene.add.image(a + W * k, gy * 0.46, L.thing.key('fire', m * 0.1)).setOrigin(0.5, 1).setDepth(D.prop)); scene.tweens.add({ targets: f, scaleY: 1.12, scaleX: 0.95, duration: 260 + k * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' }) }
    air(S, W, H, gy)
    if (width > W) scene.cameras.main.setBounds(0, 0, width, H)
  }
  function air(S, W, H, gy) {
    const kind = S.fall || (S.embers ? 'embers' : S.bubbles ? 'bubbles' : null)
    if (!kind || opts.air === false || !scene.add.particles) return
    const up = kind !== 'snow', k = Math.min(W, H) / 720
    const p = scene.add.particles(0, 0, dotKey(scene), {
      x: { min: 0, max: W }, y: up ? { min: gy, max: H } : -12, speedY: up ? { min: -130 * k, max: -50 * k } : { min: 50 * k, max: 120 * k }, speedX: { min: -24, max: 24 },
      scale: kind === 'embers' ? { start: 0.34 * k, end: 0 } : { min: 0.14 * k, max: 0.42 * k }, alpha: kind === 'bubbles' ? 0.45 : { start: 0.95, end: kind === 'embers' ? 0 : 0.8 }, lifespan: up ? 4200 : (H / (70 * k)) * 1000,
      frequency: kind === 'snow' ? 110 : 190, tint: kind === 'embers' ? [0xffc24a, 0xff7a2a, 0xffe08a] : 0xffffff, advance: 4000,
    })
    add(p.setScrollFactor(0).setDepth(D.air))
  }
  const update = () => { const sx = scene.cameras.main.scrollX; for (const [ts, k] of far) ts.tilePositionX = sx * k }
  const wipe = () => { parts.forEach((p) => { try { p.destroy() } catch (_) {} }); parts = [] }
  const resized = () => { if (!st || (st.W === scene.scale.width && st.H === scene.scale.height)) return; st.W = scene.scale.width; st.H = scene.scale.height; wipe(); build(); st.changed.forEach((f) => f(st)) }

  /** o: a word or { place, width, ground: share of the height or y, props: false, air: false }. */
  L.stage = (o) => {
    opts = typeof o === 'string' ? { place: o } : Object.assign({}, o)
    const word = opts.place || opts.room || '', lk = L.look || {}
    let id = word ? placeOf(word) : null
    if (word && !id) gap('place', word, 'The place of the setting is shown. Places: ' + placeIds().join(', ') + '.')
    if (!id) id = BY_SETTING[lk.setting] || (SCENES[lk.setting] ? lk.setting : 'park')
    if (st) wipe()
    else { scene.events.on('preupdate', update); scene.scale.on('resize', resized); scene.events.once('shutdown', () => { scene.events.off('preupdate', update); scene.scale.off('resize', resized); st = null; parts = [] }) }
    st = { place: id, W: scene.scale.width, H: scene.scale.height, changed: [], onResize(f) { this.changed.push(f); return this } }
    build()
    // The places are painted with their own light and colours: the lens of the look (contrast, dark corners) only greys them.
    try { const fx = (L.post && L.post.fx) || {}; for (const k of ['grade', 'vignette']) if (fx[k]) fx[k].active = false } catch (_) {}
    try { G().looks.last && (G().looks.last.place = id) } catch (_) {}
    return st
  }
  L.stage.y = null
  L.stage.places = placeIds
}
const G = () => globalThis.Golem
