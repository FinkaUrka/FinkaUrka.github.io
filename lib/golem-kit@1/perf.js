// Frame-time overlay for any Golem game: add ?perf=1 (or #gperf) to the game address.
// Shows fps, frame time (average and worst of the last 2 s), long frames, draw calls, triangles,
// geometries, textures, pixel ratio, canvas size, quality tier and JS heap. Asleep without the flag:
// golem-kit.js loads this file only when the flag is in the address. Read-only, never touches the game.
// Golem.perf.snapshot() returns the same numbers as an object (for bots and bug reports).
;(function (root) {
  'use strict'
  const WINDOW = 120 // frames kept for the average and the worst frame
  const LONG_MS = 33.4 // a frame slower than 30 fps counts as long
  const SHOW_EVERY = 500 // ms between text updates

  // Plain numbers from a list of frame times (ms): pure, so the tests call it directly.
  function stats(times) {
    const n = times.length
    if (n < 2) return { fps: 0, avg: 0, worst: 0, long: 0, n }
    let sum = 0, worst = 0, long = 0
    for (let i = 0; i < n; i++) {
      const t = times[i]
      sum += t
      if (t > worst) worst = t
      if (t > LONG_MS) long++
    }
    const avg = sum / n
    return { fps: avg > 0 ? 1000 / avg : 0, avg, worst, long, n }
  }

  function wanted(win) {
    try {
      const l = win.location || {}
      return /[?&]perf=1(?![0-9])/.test(String(l.search || '')) || /[#&]gperf(?![A-Za-z0-9])/.test(String(l.hash || ''))
    } catch (_) { return false }
  }

  function create(win, doc) {
    const times = []
    let last = 0, box = null, shownAt = 0
    const G = win.Golem || (win.Golem = {})

    function gpu() {
      // First three renderer the kit has seen through Golem.fit (info counters of the last frame).
      const set = G._renderers
      const r = set && set.values ? set.values().next().value : null
      const i = r && r.info
      if (!i) return null
      return {
        calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, texs: i.memory.textures,
        dpr: r.getPixelRatio ? r.getPixelRatio() : 0,
        shadows: !!(r.shadowMap && r.shadowMap.enabled),
        w: r.domElement ? r.domElement.width : 0, h: r.domElement ? r.domElement.height : 0,
      }
    }

    function snapshot() {
      const s = stats(times), g = gpu(), out = { fps: round(s.fps, 1), avgMs: round(s.avg, 1), worstMs: round(s.worst, 1), longFrames: s.long, frames: s.n }
      if (g) Object.assign(out, g)
      try { out.tier = G.quality ? G.quality.tier : '' } catch (_) { out.tier = '' }
      const pm = win.performance && win.performance.memory
      if (pm) out.heapMB = round(pm.usedJSHeapSize / 1048576, 0)
      return out
    }

    function text() {
      const o = snapshot()
      const lines = ['fps ' + o.fps + '   ' + o.avgMs + ' ms   worst ' + o.worstMs + ' ms   long ' + o.longFrames + '/' + o.frames]
      if (o.calls !== undefined) {
        lines.push('calls ' + o.calls + '   tris ' + o.tris + '   geo ' + o.geos + '   tex ' + o.texs)
        lines.push('dpr ' + round(o.dpr, 2) + '   canvas ' + o.w + 'x' + o.h + '   shadows ' + (o.shadows ? 'on' : 'off'))
      }
      lines.push('tier ' + (o.tier || '-') + (o.heapMB ? '   heap ' + o.heapMB + ' MB' : ''))
      return lines.join('\n')
    }

    function mount() {
      if (box || !doc || !doc.body) return
      box = doc.createElement('pre')
      box.setAttribute('data-golem-perf', '1')
      box.style.cssText = 'position:fixed;left:6px;top:6px;z-index:2147483000;margin:0;padding:6px 8px;border-radius:6px;' +
        'background:rgba(0,0,0,.72);color:#9f9;font:11px/1.35 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre'
      doc.body.appendChild(box)
    }

    function frame(t) {
      win.requestAnimationFrame(frame)
      if (last) {
        const dt = t - last
        // A sleeping tab gives a huge gap: not a slow frame, skip it.
        if (dt > 0 && dt < 1000) { times.push(dt); if (times.length > WINDOW) times.shift() }
      }
      last = t
      if (t - shownAt >= SHOW_EVERY) {
        shownAt = t
        mount()
        if (box) box.textContent = text()
      }
    }

    return { frame, snapshot, text, times }
  }

  function round(v, d) { const k = Math.pow(10, d); return Math.round((+v || 0) * k) / k }

  const api = { stats, wanted, create }
  if (typeof module === 'object' && module.exports) module.exports = api
  if (!root || !root.document || !wanted(root)) return
  try {
    const p = create(root, root.document)
    const G = root.Golem || (root.Golem = {})
    Object.defineProperty(G, 'perf', { value: { snapshot: p.snapshot }, configurable: true })
    root.requestAnimationFrame(p.frame)
  } catch (e) { try { console.warn('[golem] perf.js', e) } catch (_) {} }
})(typeof globalThis !== 'undefined' ? globalThis : this)
