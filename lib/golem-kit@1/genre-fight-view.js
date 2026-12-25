/*
 * genre-fight-view.js: сцена боя движка genre-fight.js на Phaser: арена (genre-fight-art.js), бойцы по механике
 * (кадр, сторона, тень), снаряды, камера между бойцами, отклик на события сессии (L.juice, Golem.vfx, звук):
 * искры и вспышка цели на ударе, отбрасывание и тряска на сильном, синие искры блока, затемнение и кольцо супера,
 * пыль рывка и бросков, звёзды оглушения, замедление и белая вспышка на добивании. Свои предметы своего кода (add)
 * встают на арену. Раскладка: lay(W, H) пикселей на единицу механики (рост бойца 100) и линия пола.
 */
import { buildArena, fighterSprite, shotTexture } from './genre-fight-art.js'
import { ARENA_W, GAP } from './genre-fight-session.js'
import { SPECIALS } from './genre-fight-moves.js'

// Пикселей на единицу и пол: бойцы около 40 % высоты, оба всегда в кадре (дистанция до GAP). Телефон стоя (игра
// просит повернуть, бот играет так): бойцы крупнее, в кадре обычная дистанция боя, а не предельная.
export function layout(W, H, touch) {
  const wide = W >= H
  const S = Math.min(((touch ? 0.36 : 0.4) * H) / 100, W / (wide ? GAP + 100 : 300))
  return { S, floorY: Math.round(wide ? H * (touch ? 0.8 : 0.86) : H * 0.62), W, H, worldW: ARENA_W * S }
}

export function makeView(scene, L, T, eng, E) {
  const Ph = globalThis.Phaser, G = globalThis.Golem, J = L.juice, P = L.palette
  const W = scene.scale.width, H = scene.scale.height
  const lay = layout(W, H, !!eng.touch), S = lay.S, fy = lay.floorY, cam = scene.cameras.main
  if (J && J.side) J.side({ ground: fy }) // вид сбоку: куски и гильзы падают на пол арены, следов на полу нет
  const pix = !!L.look.retro || L.look.style2d === 'pixel'
  const sx = (x) => x * S, sy = (y) => fy - y * S
  let V = null // 3D-вид (genre-fight-view3d.js); нет его: рисованные бойцы
  if (E) { try { V = E.attach(scene, { ...lay, post: L.post }, eng) } catch (e) { E.onFail = null; E.fail(e) } }
  let arena = null, arenaIdx = -1, fx = [null, null], F = [null, null], shots = new Map(), stars = [null, null], aura = [null, null], camX = null
  const packed = (id) => { const r = globalThis.__golemPixelfx; return !(r || globalThis.__golemPixelfxReady) || !!(r && r.fx && r.fx[id]) }
  const vfx = (id, x, y, o) => { if (eng.fast || !G.vfx || !G.vfx.play || !packed(id)) return; try { G.vfx.play(id, Object.assign({ scene, x, y, palette: 'style', scale: Math.max(1, S * 0.5) }, o)) } catch (_) {} }
  const color = (i) => { const f = F[i]; return (f && (f.px ? f.px.main : f.look.accent)) || P.accent }
  const txt = (x, y, s, size, col) => { if (J && J.text) J.text(x, y, s, { color: col || '#ffffff', size: Math.round(size) }) }

  // ---------- бой: арена и бойцы ----------
  function match(S0) {
    const at = S0.plan[S0.at] ? S0.plan[S0.at].arena : 0
    if (arenaIdx !== at || !arena) { if (arena) arena.destroy(); arena = V ? V.arena(T.arenas[at] || T.arenas[0]) : buildArena(scene, L, T, T.arenas[at] || T.arenas[0], lay); arenaIdx = at; if (V && S0.plan[S0.at + 1]) V.soon(T.arenas[S0.plan[S0.at + 1].arena]) }
    for (const f of fx) if (f) f.destroy()
    for (const o of shots.values()) o.destroy()
    shots.clear()
    stars.forEach((s) => s && s.destroy()); aura.forEach((a) => a && a.destroy())
    stars = [null, null]; aura = [null, null]
    F = S0.F.slice()
    fx = F.map((f, i) => { if (V) { try { return V.fighter(f, i) } catch (e) { V.fail(e) } } return fighterSprite(scene, L, T, f, S, 10 + i) })
    for (let i = 0; i < 2; i++) { const w = eng.arms && eng.arms()[i]; if (w) arm(i, w[0], w[1]) }
    // Живые лица бойцов (look2d-face.js): моргают и смотрят друг на друга.
    if (L.face && !V) fx.forEach((f, i) => { try { L.face(f.spr, { role: 'p' + i, sway: false, breathe: false }) } catch (_) {} })
    camX = null
    update(0, S0)
  }
  // Оружие посреди боя (game.act.weapon): у рисованных бойцов его нет.
  function arm(i, w, s) { if (fx[i] && fx[i].arm) fx[i].arm(w, s) }
  // ---------- кадр ----------
  let t = 0
  function update(dt, S0) {
    t += dt
    const f = S0 && S0.fight
    if (!f || !fx[0]) { if (V) V.frame(dt, camX || (lay.worldW - W) / 2); return }
    const [a, b] = f.p
    // Камера: середина между бойцами, плавно, у стен арены стоит.
    const want = Math.max(Math.min(0, (lay.worldW - W) / 2), Math.min(Math.max(0, lay.worldW - W), sx((a.x + b.x) / 2) - W / 2))
    camX = camX == null ? want : camX + (want - camX) * Math.min(1, dt * 8)
    cam.scrollX = pix ? Math.round(camX) : camX
    f.p.forEach((p, i) => {
      fx[i].sync(p, sx(p.x), fy)
      fx[i].setDepth(p.st === 'attack' ? 12 : 10 + i * 0.1)
      // Оглушение: звёзды над головой.
      const dz = p.st === 'hit' && p.stun > 30
      if (dz && !stars[i]) stars[i] = scene.add.text(0, 0, '★ ★ ★', L.textStyle ? L.textStyle({ size: Math.round(18 * S), color: '#ffe45c' }) : {}).setOrigin(0.5).setDepth(40)
      if (stars[i]) { if (!dz) { stars[i].destroy(); stars[i] = null } else stars[i].setPosition(sx(p.x) + Math.sin(t * 6) * 10 * S, sy(p.y + 112)).setAngle(Math.sin(t * 5) * 12) }
      // Полная шкала: сияние у ног.
      const full = p.meter >= 100
      if (full && !aura[i] && L.glow) { aura[i] = L.glow(0, 0, { color: color(i), r: 60 * S }); if (aura[i]) aura[i].setDepth(8) }
      if (aura[i]) { if (!full) { aura[i].destroy(); aura[i] = null } else aura[i].setPosition(sx(p.x), fy - 10 * S).setScale(1.4 + 0.2 * Math.sin(t * 8), 0.5).setAlpha(0.65) }
    })
    // Снаряды: свой вид по приёму бойца, следы искр.
    const seen = new Set()
    for (const s of f.shots) {
      seen.add(s.id)
      let o = shots.get(s.id)
      if (!o) {
        let kind = s.move === 'super' ? 'beam' : ((S0.F[s.owner] && fxKind(S0.F[s.owner], s.move)) || 'fire')
        if (kind === 'star' && fx[s.owner].bow && fx[s.owner].bow()) kind = 'arrow' // у лучника летит стрела
        const k = shotTexture(scene, kind, color(s.owner), Math.max(8, s.w * S * (kind === 'star' ? 1 : kind === 'arrow' ? 2.2 : kind === 'fire' ? 2.4 : 1.6)), Math.max(8, s.h * S * (kind === 'bolt' || kind === 'beam' ? 1.4 : 1.6)))
        o = scene.add.image(0, 0, k).setDepth(15).setBlendMode(kind === 'star' || kind === 'arrow' || kind === 'fire' ? Ph.BlendModes.NORMAL : Ph.BlendModes.ADD)
        o.kind = kind
        shots.set(s.id, o)
      }
      o.setPosition(sx(s.x), sy(s.y)).setFlipX(s.vx < 0)
      if (o.kind === 'star') o.setAngle(o.angle + 24); else if (o.kind === 'orb' || o.kind === 'fire') o.setScale(1 + 0.1 * Math.sin(t * 20))
      if (J && Math.random() < 0.4 && !eng.fast) J.burst(o.x - Math.sign(s.vx) * s.w * S * 0.5, o.y, { kind: 'star', colors: [color(s.owner), '#ffffff'], count: 1 })
    }
    for (const [id, o] of shots) if (!seen.has(id)) { if (J && !eng.fast) J.burst(o.x, o.y, { kind: 'spark', colors: [color(0), '#ffffff'], count: 6 }); o.destroy(); shots.delete(id) }
    placeAdded()
    if (V) V.frame(dt, cam.scrollX)
  }
  const fxKind = (Fi, move) => { const k = (Fi.moves || []).find((m) => SPECIALS[m] && SPECIALS[m].slot === move); return k ? SPECIALS[k].fx : 'fire' }

  // ---------- отклик на события сессии ----------
  const snd = (k, name, o) => eng.sound(k, name, o)
  function feel(e) {
    if (V) { try { V.feel(e) } catch (x) { V.fail(x) } }
    if (eng.fast || !fx[0]) return
    const f = eng.session().fight
    const at = (x, y) => ({ x: sx(x), y: sy(y) })
    switch (e.type) {
      case 'hit': {
        const p = at(e.x, e.y), big = e.kind !== 'light', tgt = fx[e.to] && fx[e.to].spr
        if (fx[e.to]) fx[e.to].flash(big ? 90 : 50)
        if (J) {
          J.burst(p.x, p.y, { kind: 'spark', colors: ['#fff6c0', color(e.by), '#ffffff'], count: big ? 16 : 7 })
          if (big) { J.ring(p.x, p.y, { color: '#ffffff', size: 90 * S }); J.shake(e.kind === 'super' ? 0.012 : 0.007, 150) }
          if (tgt && J.squash) J.squash(tgt, big ? 0.16 : 0.08)
          if (J.damage && e.dmg) J.damage({ x: p.x, y: p.y - 20 * S }, e.dmg, { kind: 'hit', crit: !!e.counter })
        }
        if (big) vfx(e.kind === 'super' || e.ko ? 'impacts/crit-hit' : 'impacts/hit-spark', p.x, p.y)
        if (e.counter) txt(p.x, p.y - 50 * S, T.texts.counter, 15 * S, '#ff6b3d')
        snd(e.kind === 'throw' ? 'throw' : big ? 'heavy' : 'hit', big ? 'hit_stone' : 'hit_flesh', { vol: big ? 0.8 : 0.55 })
        break
      }
      case 'block': { const p = at(e.x, e.y); if (J) J.burst(p.x, p.y, { kind: 'spark', colors: ['#8fd3ff', '#ffffff'], count: 6 }); vfx('impacts/shield-block', p.x, p.y); snd('block', 'hit_metal', { vol: 0.5 }); break }
      case 'attack': if (e.kind === 'light' || e.kind === 'heavy') snd('whoosh', 'swing', { vol: e.kind === 'heavy' ? 0.6 : 0.4 }); break
      case 'special': {
        const p = f.p[e.by], x = sx(p.x + p.face * 30), y = sy(60)
        if (J && !e.super) J.ring(x, y, { color: color(e.by), size: 70 * S })
        if (!e.super) snd('special', 'magic', { vol: 0.6 })
        txt(sx(p.x), sy(130), e.name, 15 * S, color(e.by))
        break
      }
      case 'superflash': {
        const p = f.p[e.by]
        if (J) { J.tint && J.tint('#000020', 0.45, 520, false); J.ring(sx(p.x), sy(55), { color: color(e.by), size: 260 * S, life: 500 }); J.zoom && J.zoom(0.04) }
        vfx('arcane/magic-circle-cast', sx(p.x), sy(10))
        snd('super', 'boss', { vol: 0.8 })
        break
      }
      case 'throw': { const p = at(e.x, 40); if (J) { J.shake(0.012, 220); J.burst(p.x, p.y, { kind: 'star', colors: ['#ffffff', color(e.by)], count: 12 }) } txt(p.x, sy(140), T.texts.throw, 17 * S, '#ffe45c'); snd('throw', 'land', { vol: 0.9 }); break }
      case 'down': case 'land': { const x = sx(e.x); if (J) J.burst(x, fy, { kind: 'smoke', color: '#ffffff', count: e.type === 'down' ? 7 : 3 }); if (e.type === 'down') { vfx('impacts/heavy-landing', x, fy); J && J.shake(0.004, 100) } snd('land', 'land', { vol: e.type === 'down' ? 0.6 : 0.3 }); break }
      case 'jump': snd('jump', 'jump', { vol: 0.3 }); break
      case 'dash': {
        const p = f.p[e.who], x = sx(p.x)
        if (J) { J.burst(x - p.face * e.dir * 20 * S, fy, { kind: 'smoke', color: '#ffffff', count: 5 }); if (J.puff) J.puff(x, fy - 5, p.face * e.dir > 0 ? Math.PI : 0, { count: 4, size: 0.6 }) }
        const g = fx[e.who] && fx[e.who].spr
        if (g && g.texture) { const ghost = scene.add.image(g.x, g.y, g.texture.key, g.frame && g.frame.name).setOrigin(g.originX, g.originY).setScale(g.scaleX, g.scaleY).setFlipX(g.flipX).setAngle(g.angle).setAlpha(0.5).setTintFill(Ph.Display.Color.HexStringToColor(color(e.who)).color).setDepth(9); scene.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() }) }
        snd('dash', 'dash', { vol: 0.5 })
        break
      }
      case 'stun': { const p = f.p[e.who]; txt(sx(p.x), sy(150), T.texts.stun, 18 * S, '#ffe45c'); snd('stun', 'deny', { vol: 0.6 }); break }
      case 'clash': { const p = at(e.x, e.y); if (J) J.burst(p.x, p.y, { kind: 'star', colors: ['#ffffff', '#8fd3ff'], count: 16 }); snd('block', 'explode', { vol: 0.5 }); break }
      case 'combo': {
        const p = f.p[e.by]
        if (e.signature) { txt(sx(p.x), sy(160), e.name + '!', 21 * S, '#ffe45c'); if (J) J.ring(sx(p.x), sy(60), { color: '#ffe45c', size: 160 * S }); vfx('ui/combo-counter', sx(p.x), sy(130)); snd('combo', 'combo', { vol: 0.8, step: 6 }) } else if (J && e.n >= 2) J.combo(e.n, sx(p.x), sy(150))
        break
      }
      case 'ko': {
        if (e.by === 'ko' && e.winner >= 0) {
          const lo = f.p[e.loser]
          if (G.time && G.time.slowmo) G.time.slowmo(0.3, 0.9, 0.4)
          if (J) { J.tint && J.tint('#ffffff', 0.7, 300, false); J.shake(0.016, 380); J.ring(sx(lo.x), sy(50), { color: '#ff3b30', size: 300 * S, life: 600 }) }
          vfx('impacts/crit-hit', sx(lo.x), sy(50))
          snd('ko', 'kill', { vol: 0.9 })
        }
        break
      }
      case 'round': snd('round', 'open', { vol: 0.6 }); break
      case 'fight': snd('fight', 'fanfare', { vol: 0.7 }); break
    }
  }

  // ---------- свои предметы своего кода ----------
  let recs = []
  function put(r) { if (!recs.includes(r)) recs.push(r); placeAdded() }
  function drop(r) {
    recs = recs.filter((x) => x !== r)
    const o = r.go || r.obj
    if (o && o.scene) o.destroy()
    const key = 'gfx' + r.id
    if (!r.obj && scene.textures.exists(key)) scene.textures.remove(key)
    r.go = null
  }
  function placeAdded() {
    for (const r of recs) {
      if (!r.go || !r.go.scene) {
        if (r.obj) { if (!r.obj.scene) continue; r.go = r.obj } else {
          const key = 'gfx' + r.id
          if (!scene.textures.exists(key)) {
            const c = r.canvas || eng.pixCanvas(r.px, 128)
            scene.textures.addCanvas(key, c)
            if (pix || r.px) { try { scene.textures.get(key).setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} }
          }
          r.go = scene.add.image(0, 0, key).setOrigin(0.5, 1)
        }
        r.go.setDepth(r.at.front ? 30 : 6)
      }
      r.go.setPosition(sx(r.at.x * ARENA_W), sy(r.at.y * 100))
      if (!r.obj && r.go.height) { const h = r.at.size * 100 * S; r.go.setDisplaySize((h * r.go.width) / r.go.height, h) }
    }
  }

  function clear() {
    if (arena) arena.destroy()
    arena = null; arenaIdx = -1
    for (const f of fx) if (f) f.destroy()
    fx = [null, null]
    for (const o of shots.values()) o.destroy()
    shots.clear()
  }
  return { lay, match, update, feel, put, drop, arm, clear, get sprites() { return fx } }
}
