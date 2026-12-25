/*
 * look2d-frames.js: drawn frames of a character in a 2D Phaser game. 13.12.2026, the game of sadr.msk: the agent wrote a
 * hundred lines for every hero by hand, the walk lasted less than one frame, and nobody saw that half of the actions never played.
 *
 *   preload() { Golem.frames2d.load(this, { wolf: 'assets/sprites/grey-wolf.json' }) }     // the strips load by themselves
 *   const a = Golem.frames2d(this, sprite, 'wolf', { keep: foe })   // the sprite the game already has: same place, same height
 *   a.act('walk'); a.act('attack', { hit: () => damage() }); a.act('hurt'); a.act('die'); a.act('idle')
 *   a.face(dx)                                                      // dx < 0: looks left
 *   a.face(dx, dy)                                                  // frames for the view from above (json views up, down): dy < 0 shows the back, dy > 0 the face
 *   a.stepMs                                                        // one cell of the way should take at least this long
 *
 * 18.12.2026: the json may have views { up: {...}, down: {...} } next to actions (the side, looking right): strips <name>_<action>_up.png
 * and _down.png. Without side actions (a runner seen from behind) the character looks up from the start.
 * A once-action returns to idle by itself, die stays on the last frame (act('idle', { force: true }) brings back to life). act() returns its length in ms (0: there is no such strip).
 * After the bot has played, the report of the check tells which actions were seen and what went wrong.
 */
(function (root) {
  'use strict'
  const G = (root.Golem = root.Golem || {})
  const PRE = 'gf:'
  const VIEWS = ['up', 'down']
  const LOOP = /^(?:idle|walk|run|block|fly|swim)$/
  const ALIAS = {
    attack: ['special', 'punch', 'kick'], cast: ['special', 'punch'], shoot: ['special', 'punch'], bite: ['punch', 'special'], punch: ['special', 'kick'], special: ['punch', 'kick'],
    hurt: ['hit'], damage: ['hit'], die: ['ko'], death: ['ko'], dead: ['ko'], fall: ['ko'], stand: ['idle'], rest: ['idle'], move: ['walk', 'run'], run: ['walk'], walk: ['run'],
  }
  /** A walk that stopped for less than this goes on from the same frame: the way over cells is many short moves. */
  const WALK_GAP = 260
  const log = new Map() // key -> { acts: { name: { times, seen, frames } }, notes: Set }
  const state = new WeakMap() // keep -> what is playing: the game may draw the sprite anew every turn
  const still = new Map() // the box of a still picture, measured once

  const warn = (what, e) => { try { console.warn('[frames2d] ' + what, e || '') } catch (_) {} }
  function logOf(key) { if (!log.has(key)) log.set(key, { acts: {}, notes: new Set() }); return log.get(key) }
  function note(key, text) { logOf(key).notes.add(text); hookProbe() }

  // ── loading ──
  /** The views of a json: side (looking right) and, if drawn, up (the back) and down (the face). */
  function viewsOf(d) {
    const v = { side: (d && d.actions) || {} }
    for (const k of VIEWS) if (d && d.views && d.views[k] && typeof d.views[k] === 'object') v[k] = d.views[k]
    return v
  }
  const idOf = (key, name, view) => PRE + key + ':' + name + (view === 'side' ? '' : '@' + view)
  function strips(scene, key, path) {
    const d = scene.cache.json.get(PRE + key)
    if (!d || !(d.actions || d.views) || !(d.frameW > 0)) { note(key, 'the json of the frames is not readable: ' + path); return }
    const stem = path.replace(/\.json(?:[?#].*)?$/i, '')
    for (const [view, acts] of Object.entries(viewsOf(d))) {
      for (const name of Object.keys(acts)) {
        const id = idOf(key, name, view)
        if (!scene.textures.exists(id)) scene.load.spritesheet(id, stem + '_' + name + (view === 'side' ? '' : '_' + view) + '.png', { frameWidth: d.frameW, frameHeight: d.frameH })
      }
    }
  }
  function load(scene, map) {
    for (const [key, path] of Object.entries(map || {})) {
      if (scene.cache.json.exists(PRE + key)) { strips(scene, key, path); continue }
      scene.load.once('filecomplete-json-' + PRE + key, () => strips(scene, key, path))
      scene.load.json(PRE + key, path)
    }
  }

  // ── measures ──
  /** The painted part of a picture, in shares of its size. */
  function boxOf(tex, frame) {
    const id = tex.key + '|' + (frame && frame.name)
    if (still.has(id)) return still.get(id)
    let box = { x0: 0, x1: 1, y0: 0, y1: 1, w: 1, h: 1 }
    try {
      const f = frame || tex.get(), k = Math.min(1, 200 / Math.max(f.cutWidth, f.cutHeight))
      const w = Math.max(1, Math.round(f.cutWidth * k)), h = Math.max(1, Math.round(f.cutHeight * k))
      const c = document.createElement('canvas'); c.width = w; c.height = h
      const x = c.getContext('2d', { willReadFrequently: true })
      x.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, w, h)
      const p = x.getImageData(0, 0, w, h).data
      let x0 = w, x1 = -1, y0 = h, y1 = -1
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (p[(j * w + i) * 4 + 3] > 24) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j }
      if (x1 >= 0) box = { x0: x0 / w, x1: (x1 + 1) / w, y0: y0 / h, y1: (y1 + 1) / h, w: f.cutWidth, h: f.cutHeight }
    } catch (e) { warn('measure ' + id, e) }
    still.set(id, box)
    return box
  }

  // ── one clock per scene ──
  function clockOf(scene) {
    if (scene.__gf) return scene.__gf
    const C = (scene.__gf = { now: 0, live: new Set() })
    const tick = (_, delta) => {
      C.now += delta * (scene.time && scene.time.timeScale != null ? scene.time.timeScale : 1)
      C.live.forEach((a) => a._tick(C.now))
    }
    scene.events.on('update', tick)
    scene.events.once('shutdown', () => { scene.events.off('update', tick); C.live.clear(); scene.__gf = null })
    return C
  }

  const EMPTY = { ok: false, stepMs: 0, ms: () => 0, act: () => 0, face() { return this }, playing: () => null, off() {} }

  function attach(scene, sprite, key, opts) {
    const o = opts || {}
    const d = scene.cache.json.get(PRE + key)
    if (!sprite || !sprite.setTexture) { note(key, 'there was no sprite to play the frames on'); return EMPTY }
    if (!d || !(d.actions || d.views)) { note(key, 'the frames are not loaded: call Golem.frames2d.load(this, { ' + key + ": 'assets/sprites/….json' }) in preload"); return EMPTY }
    const views = viewsOf(d)
    const hasIn = (n, v) => !!(views[v] && views[v][n]) && scene.textures.exists(idOf(key, n, v))
    const dirs = Object.keys(views).filter((v) => Object.keys(views[v]).some((n) => hasIn(n, v)))
    const have = [...new Set(dirs.flatMap((v) => Object.keys(views[v]).filter((n) => hasIn(n, v))))]
    const home = dirs.includes('side') ? 'side' : dirs[0]
    /** The view that shows action n when the character looks v: its own, else the side, else any. */
    const viewOf = (n, v) => (hasIn(n, v) ? v : hasIn(n, 'side') ? 'side' : dirs.find((x) => hasIn(n, x)))
    const base = have.includes('idle') ? 'idle' : have[0]
    if (!base) { note(key, 'no strip of the character was loaded, the still picture stays'); return EMPTY }
    const C = clockOf(scene)
    const info = logOf(key)
    for (const n of have) info.acts[n] = info.acts[n] || { times: 0, seen: 0, frames: views[viewOf(n, home)][n].frames }
    hookProbe()

    // The height of the painted body and the place of the feet stay as they were.
    if (sprite.__gf) sprite.__gf.off()
    const ax = d.anchor ? d.anchor[0] : d.frameW / 2, ay = d.anchor ? d.anchor[1] : d.frameH
    if (!String(sprite.texture.key).startsWith(PRE)) {
      const b = boxOf(sprite.texture, sprite.frame), H = Math.abs(sprite.displayHeight)
      const fid = idOf(key, base, viewOf(base, home))
      const first = boxOf(scene.textures.get(fid), scene.textures.getFrame(fid, 0))
      const body = d.body || (first.y1 - first.y0) * d.frameH
      const tall = o.height || (b.y1 - b.y0) * H
      const feet = o.height ? 0 : (b.y1 - sprite.originY) * H
      const shape = (x) => ((x.x1 - x.x0) * x.w) / Math.max(1, (x.y1 - x.y0) * x.h)
      const odd = shape(b) / shape(first)
      if (b.w > 1 && (odd > 1.8 || odd < 0.55)) note(key, 'the frames have another shape than the picture they replace (' + sprite.texture.key + '): is it the same character?')
      sprite.__gfFit = { scale: tall / body, feet }
    }
    const fit = sprite.__gfFit
    const tallOf = (n) => { const v = viewOf(n, home), id = idOf(key, n, v); let top = 0; for (let i = 0; i < views[v][n].frames; i++) { const b = boxOf(scene.textures.get(id), scene.textures.getFrame(id, i)); top = Math.max(top, b.y1 - b.y0) } return top }
    // A walk drawn smaller than the stand made the hero shrink on every step: it gets the height of the stand back.
    const grow = {}
    for (const n of ['walk', 'run']) if (n !== base && have.includes(n)) { const k = tallOf(n) / Math.max(0.01, tallOf(base)); if (k > 0.3 && k < 0.93) grow[n] = Math.min(1.3, 0.96 / k) }
    const lay = (n) => { const k = fit.scale * (grow[n] || 1); sprite.setScale(sprite.scaleX < 0 ? -k : k, k); sprite.setOrigin(ax / d.frameW, (ay - fit.feet / k) / d.frameH) }
    if (scene.tweens && scene.tweens.getTweensOf(sprite).some((t) => /scale/i.test(JSON.stringify((t.data || []).map((x) => x && x.key))))) note(key, 'a tween still changes the scale of this sprite (breathing, bobbing): remove it, the frames move by themselves')

    const find = (n) => (have.includes(n) ? n : (ALIAS[n] || []).find((x) => have.includes(x)) || null)
    const spec = (n) => views[viewOf(n, s.dir)][n]
    const ms = (n) => { const f = find(n); return f ? Math.round((spec(f).frames / (spec(f).fps || 8)) * 1000) : 0 }
    const walk = find('walk')
    const who = o.keep && typeof o.keep === 'object' ? o.keep : sprite
    let s = state.get(who)
    if (!s || s.key !== key || s.clock !== C) { s = { key, clock: C, name: base, dir: home, t0: C.now, walkAt: -1e9, walkT0: 0, seen: new Set(), calls: [] }; state.set(who, s) }
    if (!dirs.includes(s.dir)) s.dir = home

    if (s.api && s.api.sprite !== sprite) s.api.off() // the old sprite of the same fighter, hidden and not destroyed
    /** Mirrored only in the side view, and only once face() was called: a game that flips the sprite itself keeps its flip. */
    const aim = () => { if (!s.faced) return; const want = viewOf(s.name, s.dir) === 'side' && s.dx < 0; if (!!sprite.flipX !== want) sprite.setFlipX(want) }
    aim()

    const loops = (n) => (spec(n).loop != null ? !!spec(n).loop : LOOP.test(n))
    function done(n) { // an action is over: how many of its frames were on the screen
      const L = info.acts[n]
      L.seen = Math.max(L.seen, s.seen.size)
      if (n === walk && s.seen.size && s.seen.size < Math.min(3, spec(n).frames)) {
        s.short = (s.short || 0) + 1
        if (s.short >= 3) note(key, 'the walk was too short to be seen, ' + s.seen.size + ' of ' + spec(n).frames + ' frames each time: one step of the way must take at least ' + api.stepMs + ' ms (a.stepMs), keep act(\'walk\') on until the whole way is done')
      } else if (n === walk) s.short = 0
      s.seen = new Set()
    }
    const fire = (calls) => { for (const c of calls) { try { c.fn() } catch (e) { warn('callback of ' + s.name, e) } } }
    function set(n, t0) {
      if (s.name !== n) done(s.name)
      const cut = s.calls // a hit that was interrupted still lands: the game may wait for it
      s.name = n; s.t0 = t0; s.calls = []
      info.acts[n].times++
      api._tick(C.now)
      fire(cut)
    }
    const api = {
      ok: true,
      sprite,
      /** One step of the legs: half of the walk. */
      stepMs: walk ? Math.round(ms(walk) / 2) : 0,
      ms,
      playing: () => s.name,
      face(dx, dy) {
        if (typeof dx === 'string') { const w = dx; dx = w === 'left' ? -1 : w === 'right' ? 1 : 0; dy = w === 'up' ? -1 : w === 'down' ? 1 : 0 }
        dx = +dx || 0; dy = +dy || 0
        const up = dy < 0 ? 'up' : 'down'
        if (dy && Math.abs(dy) > Math.abs(dx) && dirs.includes(up)) { s.faced = true; s.dir = up }
        else if (dx) { s.faced = true; s.dx = dx; if (dirs.includes('side')) s.dir = 'side' }
        else return api
        aim()
        if (sprite.active && sprite.scene) api._tick(C.now)
        return api
      },
      act(name, q) {
        const n = find(name)
        if (!n) { note(key, 'act(\'' + name + '\'): no such strip, there are ' + have.join(', ')); return 0 }
        const dead = s.name === 'ko' && n !== 'ko' && !(q && q.force)
        if (dead) return 0
        const loop = loops(n)
        if (s.name === n && loop) return 0
        if (s.name === walk && n !== walk) { s.walkAt = C.now; s.walkT0 = s.t0 }
        set(n, n === walk && C.now - s.walkAt < WALK_GAP ? s.walkT0 : C.now)
        if (!loop) {
          const k = spec(n).hit
          if (q && q.hit) s.calls.push({ at: k != null ? (k / (spec(n).fps || 8)) * 1000 : ms(n) * 0.5, fn: q.hit })
          if (q && q.done) s.calls.push({ at: ms(n), fn: q.done })
        }
        return loop ? 0 : ms(n)
      },
      off() { C.live.delete(api); if (sprite.__gf === api) sprite.__gf = null },
      _tick(now) {
        if (!sprite.scene) { api.off(); return }
        if (!sprite.active) return // resting in a pool
        const a = spec(s.name), el = Math.max(0, now - s.t0), i = Math.floor((el * (a.fps || 8)) / 1000)
        const calls = s.calls.filter((c) => c.at <= el)
        if (calls.length) { s.calls = s.calls.filter((c) => c.at > el); fire(calls) }
        if (!loops(s.name) && i >= a.frames && s.name !== 'ko' && base !== s.name) { const rest = s.calls; done(s.name); s.name = base; s.t0 = now; s.calls = []; info.acts[base].times++; fire(rest); return api._tick(now) }
        const f = loops(s.name) ? i % a.frames : Math.min(a.frames - 1, i)
        const id = idOf(key, s.name, viewOf(s.name, s.dir))
        if (sprite.texture.key !== id || sprite.__gfI !== f) {
          const other = sprite.texture.key !== id
          sprite.setTexture(id, f)
          sprite.__gfI = f
          if (other) { lay(s.name); aim() }
        }
        s.seen.add(f)
        const L = info.acts[s.name]
        if (s.seen.size > L.seen) L.seen = s.seen.size
      },
    }
    sprite.__gf = api
    s.api = api
    C.live.add(api)
    if (!info.acts[s.name].times) info.acts[s.name].times = 1
    api._tick(C.now)
    lay(s.name)
    return api
  }

  // ── the report of the check ──
  /** { wolf: 'idle 4/4, walk 6/6, punch 1/3, hit not played' }: frames seen of the frames drawn. */
  function report() {
    const out = {}
    log.forEach((v, key) => {
      const acts = Object.entries(v.acts).map(([n, a]) => (a.times ? n + ' ' + a.seen + '/' + a.frames : n + ' not played'))
      out[key] = acts.join(', ') + (v.notes.size ? '. ' + [...v.notes].slice(0, 4).join('; ') : '')
    })
    return out
  }
  function hookProbe() {
    const P = root.__golemProbe
    if (!P || P.__frames2dHooked || typeof P.runAutoplay !== 'function') return
    const orig = P.runAutoplay
    P.__frames2dHooked = true
    P.runAutoplay = function () {
      return Promise.resolve(orig.apply(this, arguments)).then((res) => {
        try { if (log.size && G.test && G.test.report) for (const [k, v] of Object.entries(report())) G.test.report('frames2d ' + k, v.slice(0, 600)) } catch (e) { warn('report', e) }
        return res
      })
    }
  }

  G.frames2d = Object.assign(attach, { load, report })
})(typeof window !== 'undefined' ? window : globalThis)
