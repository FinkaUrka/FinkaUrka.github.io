// Beings and things of the open kit in a Phaser scene (open.js puts these calls into L of Golem.look2d):
//   L.cast(x, y, 'рыжий кот', { h, item, role }) -> a sprite with .act .turn .say .hit .hold
//   L.thing(x, y, 'рыба', { h }) -> an image (name it, no key needed); L.thing.key('рыба', h) -> a texture key for particles and groups.
// The texture has its final size at once, the picture comes into it a moment later: bodies and layouts do not jump.
import { drawEmoji, sheetFor, naturalHeight, figureOf, itemOf, pictureOf, aspectOf, canvas, RATE, loops } from './open-art.js'

const root = globalThis, G = () => root.Golem
const said = new Set()
/** A gap goes to the agent once per word: run_game shows these lines. */
export function gap(kind, word, hint) {
  const k = kind + ':' + word
  if (said.has(k)) return
  said.add(k)
  const text = 'open kit: no picture for "' + word + '" (' + kind + '). ' + hint
  console.warn('[golem-kit] ' + text)
  try { G().test.report('look', { text, word, kind }) } catch (_) {}
}
function textureOf(scene, sheet) {
  const T = scene.textures
  if (T.exists(sheet.key)) return sheet.key
  const tex = T.addCanvas(sheet.key, sheet.canvas)
  sheet.cells.forEach((c, i) => tex.add(i, 0, c.x, c.y, sheet.w, sheet.h))
  const fresh = () => { try { if (T.exists(sheet.key)) tex.refresh() } catch (_) {} }
  sheet.ready.then(fresh)
  return sheet.key
}
function animsOf(scene, sheet) {
  for (const name of Object.keys(sheet.frames)) {
    const key = sheet.key + ':' + name
    if (!scene.anims.exists(key)) scene.anims.create({ key, frames: sheet.frames[name].map((f) => ({ key: sheet.key, frame: f })), frameRate: sheet.flies ? RATE.fly : RATE[name] || 6, repeat: loops(name) ? -1 : 0 })
  }
}
const ACT = { run: 'walk', move: 'walk', stand: 'idle', hit: 'attack', punch: 'attack', shoot: 'attack', swing: 'attack', damage: 'hurt', dead: 'hurt', die: 'hurt', win: 'happy', cheer: 'happy', jump: 'happy', cry: 'sad', speak: 'talk', surprise: 'wow', fear: 'wow' }

function shadowKey(scene) {
  const key = 'open:shadow'
  if (!scene.textures.exists(key)) {
    const c = canvas(96, 28), x = c.getContext('2d'), g = x.createRadialGradient(48, 48, 4, 48, 48, 46)
    g.addColorStop(0, 'rgba(20,12,40,.42)'); g.addColorStop(0.6, 'rgba(20,12,40,.26)'); g.addColorStop(1, 'rgba(20,12,40,0)')
    x.scale(1, 28 / 96); x.fillStyle = g; x.fillRect(0, 0, 96, 96); scene.textures.addCanvas(key, c)
  }
  return key
}

export function attachCast(scene, L) {
  const all = new Set()
  // Shadow: on the floor of L.stage when there is one under the feet, else right under the figure.
  const follow = () => {
    for (const s of all) {
      const sh = s.shadow
      if (!sh || !sh.scene) continue
      const floor = L.stage && L.stage.y, air = floor != null && s.y < floor && s.y > floor - 420 && !s.freeShadow ? floor - s.y : 0, k = 1 - Math.min(0.6, air / 500)
      sh.setPosition(s.x, s.y + air).setVisible(s.visible && !s.parentContainer).setAlpha(s.alpha * k).setDepth(s.depth - 0.01)
      sh.setDisplaySize(s.shadowW * Math.abs(s.scaleX) * k, s.shadowW * 0.26 * Math.abs(s.scaleY) * k)
    }
  }
  scene.events.on('postupdate', follow)
  scene.events.once('shutdown', () => { all.clear(); scene.events.off('postupdate', follow) })

  L.cast = (x, y, word, o) => {
    o = o || {}
    // No h: a person is a fifth of the short side of the screen, a cat is half a person. size: 1.5 makes it bigger.
    if (!o.h) o = Object.assign({}, o, { h: naturalHeight(word, Math.min(scene.scale.width, scene.scale.height) * 0.21) * (o.size || 1) })
    let sheet = sheetFor(word, o), state = 'idle', busy = 0
    if (sheet.unknown) gap('cast', word, 'A grey figure with a question mark is shown. Say it with another word, for example the kind of person, animal or monster.')
    const spr = scene.add.sprite(x, y, textureOf(scene, sheet), 0).setOrigin(sheet.ox, sheet.oy)
    spr.setData('noLight', true) // drawn with its own light
    const use = () => { animsOf(scene, sheet); spr.setTexture(textureOf(scene, sheet), 0).setOrigin(sheet.ox, sheet.oy); spr.figure = { w: sheet.body.w, h: sheet.body.h, hand: sheet.hand, top: sheet.top } }
    const play = (name, again) => { const key = sheet.key + ':' + name; if (scene.anims.exists(key)) spr.play(key, !again) }
    use()
    spr.word = word
    spr.shadowW = sheet.body.w * 1.25
    if (o.shadow !== false && !(sheet.flies && o.shadow !== true)) spr.shadow = scene.add.image(x, y, shadowKey(scene)).setOrigin(0.5, 0.5)
    // Physics body of the figure itself, not of the wide cell: called by itself when the body appears.
    spr.fitBody = () => { const b = spr.body; if (b && b.setSize && b.setOffset) { const w = sheet.body.w, h = sheet.body.h * 0.96; b.setSize(w, h); b.setOffset(sheet.w * sheet.ox - w / 2, sheet.h * sheet.oy - h) } return spr }
    scene.events.once('preupdate', () => { if (spr.body && !o.ownBody) spr.fitBody() })
    /** act('walk' | 'idle' | 'attack' | 'hurt' | 'happy' | 'sad' | 'angry' | 'talk' | 'wow'): short ones play once and go back. */
    spr.act = (name) => {
      name = ACT[name] || name
      if (!sheet.frames[name]) name = name === 'talk' || name === 'wow' ? 'happy' : 'idle'
      if (name === 'attack' || name === 'hurt') {
        busy = scene.time.now + (name === 'attack' ? 330 : 380); play(name, true)
        scene.time.delayedCall(name === 'attack' ? 340 : 390, () => { if (spr.scene && scene.time.now >= busy) { busy = 0; play(state) } })
        return spr
      }
      state = name
      if (scene.time.now >= busy) play(name)
      return spr
    }
    /** turn(-1) to the left, turn(1) to the right; any number works, 0 keeps. */
    spr.turn = (d) => { if (d) spr.setFlipX(d < 0); return spr }
    spr.hit = () => { spr.act('hurt'); try { spr.setTintFill ? spr.setTintFill(0xffffff) : spr.setTint(0xffffff); scene.time.delayedCall(70, () => spr.scene && spr.clearTint()) } catch (_) {} return spr }
    /** hold('меч') puts a thing into the hand, hold(null) takes it away. */
    spr.hold = (item) => { sheet = sheetFor(word, Object.assign({}, o, { item })); use(); play(state); return spr }
    spr.say = (text, ms) => { bubble(scene, L, spr, String(text), ms || Math.min(4200, 1100 + String(text).length * 55)); return spr }
    if (o.depth != null) spr.setDepth(o.depth)
    if (o.color != null) spr.setTint(typeof o.color === 'string' ? parseInt(o.color.slice(1), 16) : o.color)
    if (o.turn) spr.turn(o.turn)
    all.add(spr)
    spr.once('destroy', () => { all.delete(spr); if (spr.shadow) spr.shadow.destroy(); if (spr.bubble) spr.bubble.destroy() })
    spr.act(o.anim || 'idle')
    return spr
  }
  L.cast.knows = (word) => { const f = figureOf(word); return f ? f.type : null }

  const thingKey = (word, h) => {
    const it = itemOf(word), fig = it ? null : figureOf(word), s = Math.max(8, Math.round(h || 48)), id = it ? it.id : fig && fig.pic ? fig.pic.id : null, key = 'open:thing:' + (id || '?' + word) + ':' + s
    if (scene.textures.exists(key)) return key
    const a = id ? aspectOf(id) : 1, H = a > 1 ? s / a : s, W = H * a, c = canvas(W, H), x = c.getContext('2d')
    const tex = scene.textures.addCanvas(key, c)
    if (!id && drawEmoji(x, word, W, H)) tex.refresh()
    else if (!id) {
      gap('thing', word, 'A gem with a question mark is shown. Say it with another word or draw this one thing yourself.')
      x.fillStyle = '#8b93a7'; x.beginPath(); x.roundRect(1, 1, W - 2, H - 2, s * 0.24); x.fill(); x.fillStyle = '#fff'; x.font = '900 ' + Math.round(s * 0.62) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', W / 2, H * 0.54); tex.refresh()
    } else pictureOf(id).then((img) => { if (!img) return; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); try { if (scene.textures.exists(key)) tex.refresh() } catch (_) {} })
    return key
  }
  /** A thing by its word. h is its longest side. shine: a slow sway so it reads as a pickup. */
  L.thing = (x, y, word, o) => {
    o = typeof o === 'number' ? { h: o } : o || {}
    const im = scene.add.image(x, y, thingKey(word, o.h)).setOrigin(0.5, o.stand ? 1 : 0.5)
    im.setData('noLight', true)
    if (o.depth != null) im.setDepth(o.depth)
    if (o.shine) scene.tweens.add({ targets: im, y: y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
    im.word = word
    return im
  }
  L.thing.key = thingKey
  L.bubble = (spr, text, ms) => bubble(scene, L, spr, text, ms)
  L.thing.knows = (word) => !!itemOf(word)
}

// Speech over the head: a white bubble with a tail that keeps inside the view and leaves by itself.
function bubble(scene, L, spr, text, ms) {
  if (spr.bubble) spr.bubble.destroy()
  const zoom = scene.scale.displayScale ? scene.scale.displayScale.x : 1, size = Math.round(Math.max(19, Math.min(34, 15 * zoom)))
  const st = L.textStyle({ size, color: '#2a2233' })
  const t = scene.add.text(0, 0, text, Object.assign({}, st, { stroke: undefined, strokeThickness: 0, shadow: undefined, color: '#2a2233', wordWrap: { width: size * 13 } })).setOrigin(0.5)
  const w = Math.max(46, t.width + 28), h = t.height + 18, g = scene.add.graphics()
  g.fillStyle(0x1c1430, 0.22).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 16)
  g.fillStyle(0xffffff, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16).fillTriangle(-9, h / 2 - 1, 9, h / 2 - 1, 0, h / 2 + 12)
  const b = scene.add.container(0, 0, [g, t]).setDepth(Math.max(60, spr.depth + 50)).setScale(0.3)
  spr.bubble = b
  // The counters of the page lie over the canvas: the bubble stays under them.
  const hud = root.document.querySelector('.gk-hud'), cam = scene.cameras.main
  const under = hud ? Math.max(0, hud.getBoundingClientRect().bottom - scene.game.canvas.getBoundingClientRect().top) * (scene.scale.displayScale ? scene.scale.displayScale.y : 1) / cam.zoom : 0
  const place = () => {
    b.setVisible(!root.document.body.classList.contains('gk-menu')) // the backdrop of the title screen keeps silent
    const v = scene.cameras.main.worldView, x = spr.x, y = spr.y - (spr.figure.top + 22) * spr.scaleY - h / 2
    b.setPosition(Math.min(v.right - w / 2 - 8, Math.max(v.x + w / 2 + 8, x)), Math.max(v.y + under + h / 2 + 8, y))
  }
  place()
  scene.events.on('postupdate', place)
  b.once('destroy', () => { scene.events.off('postupdate', place); if (spr.bubble === b) spr.bubble = null })
  scene.tweens.add({ targets: b, scale: 1, duration: 190, ease: 'Back.out' })
  if (spr.act) { const was = spr.word; if (spr.anims && /:idle$/.test((spr.anims.currentAnim || {}).key || '') && was) spr.act('talk'), scene.time.delayedCall(Math.min(ms, 1100), () => spr.scene && /:talk$/.test((spr.anims.currentAnim || {}).key || '') && spr.act('idle')) }
  scene.time.delayedCall(ms, () => { if (b.scene) scene.tweens.add({ targets: b, scale: 0.4, alpha: 0, duration: 140, onComplete: () => b.destroy() }) })
}
