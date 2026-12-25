/*
 * look2d-face.js: живые персонажи 2D (задание 2D-1, 03.12.2026). Обычный скрипт, look2d.js ставит его сам рядом с собой
 * (Phaser 4); в Phaser 3.90 L.face ничего не делает. Приём: лицо поверх спрайта отдельным рисунком каждый кадр.
 *
 *   const f = L.face(hero, { look: enemy | 'pointer', blush: true, brows: 'angry', outline: 3 })
 *   f.say('Привет!', 1500) рот на реплику и облачко; f.look(obj); f.hop(18) подскок; f.blink(); f.mood('angry'); f.off()
 *
 * Глаза: набор ищет на кадре нарисованные глаза (белое с тёмным зрачком в верхней части силуэта) и рисует поверх
 * живые: моргают каждый своим таймером, зрачки смотрят на цель (по умолчанию на ближайшего «чужого»: герой на врага,
 * враг на героя; нет никого рядом — оглядываются). Глаз на кадре нет (люди с 3D-моделей L.person): тело дышит, человек
 * поворачивается к цели, говорит облачком; { eyes: 'head' } рисует глаза на голове по силуэту.
 * Тело: дыхание (без тела Arcade, чтобы не сбивать столкновения) и покачивание на ходу у спрайтов без анимации кадров.
 * Сами: L.tex('hero' | 'enemy') и L.person людей; face: false в Golem.look2d(this, { face: false }) или ?gface=0 — нет.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.face2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-face ' + where, e) } catch (_) {} }
  const hexOf = (c) => (typeof c === 'number' ? c : parseInt(String(c || '#000000').replace('#', '').slice(0, 6), 16) || 0)
  const qoff = (k) => { try { return new URLSearchParams(root.location.search).get(k) === '0' } catch (_) { return false } }

  // ---------- где на кадре глаза и голова (раз на кадр текстуры) ----------
  const scans = new Map()
  function scan(frame) {
    const tex = frame && frame.texture, key = tex ? tex.key + '|' + frame.name : ''
    if (!key) return null
    if (scans.has(key)) return scans.get(key)
    let info = null
    try { info = scanPixels(frame) } catch (e) { warn('scan', e) }
    if (scans.size > 800) scans.clear()
    scans.set(key, info)
    return info
  }
  function scanPixels(frame) {
    const img = frame.source && frame.source.image
    const fw = frame.cutWidth, fh = frame.cutHeight
    if (!img || !(fw > 4) || !(fh > 4) || fw * fh > 512 * 512) return null
    const c = doc.createElement('canvas'); c.width = fw; c.height = fh
    const x = c.getContext('2d', { willReadFrequently: true })
    x.drawImage(img, frame.cutX, frame.cutY, fw, fh, 0, 0, fw, fh)
    const d = x.getImageData(0, 0, fw, fh).data
    const A = (i, j) => d[(j * fw + i) * 4 + 3]
    let top = -1, bot = -1, l = fw, r = -1
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) if (A(i, j) > 60) { if (top < 0) top = j; bot = j; if (i < l) l = i; if (i > r) r = i }
    if (top < 0) return null
    const H = bot - top + 1
    // Голова: полоса сверху силуэта.
    const band = Math.max(2, Math.round(H * 0.16))
    let hl = fw, hr = -1
    for (let j = top; j < top + band && j < fh; j++) for (let i = 0; i < fw; i++) if (A(i, j) > 60) { if (i < hl) hl = i; if (i > hr) hr = i }
    const head = { x: (hl + hr + 1) / 2, y: top + band * 0.75, r: Math.max(2, (hr - hl + 1) / 2) }
    // Глаза двух видов: белок с тёмным зрачком внутри ('white') и тёмный глаз с белым бликом ('dark', мульт).
    // Белые рога и зубы в обводке не глаза: у белка зрачок внутри, у блика тёмное пятно вокруг маленькое.
    const lum = (k) => d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11
    const white = (i, j) => { const k = (j * fw + i) * 4; return d[k + 3] > 200 && d[k] > 215 && d[k + 1] > 215 && d[k + 2] > 215 && Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]) < 40 }
    const dark = (i, j) => { if (i < 0 || j < 0 || i >= fw || j >= fh) return false; const k = (j * fw + i) * 4; return d[k + 3] > 200 && lum(k) < 95 }
    const y1 = top + Math.round(H * 0.62), seen = new Uint8Array(fw * fh), comps = [], maxN = Math.max(6, (r - l + 1) * H * 0.012)
    const flood = (i, j, test, mark, limit) => {
      const st = [[i, j]], c = { n: 0, x0: i, x1: i, y0: j, y1: j }
      mark[j * fw + i] = 1
      while (st.length) {
        const [a, b] = st.pop()
        if (++c.n > limit) return null
        if (a < c.x0) c.x0 = a; if (a > c.x1) c.x1 = a; if (b < c.y0) c.y0 = b; if (b > c.y1) c.y1 = b
        for (const [u, v] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (u >= 0 && v >= 0 && u < fw && v < fh && !mark[v * fw + u] && test(u, v)) { mark[v * fw + u] = 1; st.push([u, v]) }
      }
      return c
    }
    const darkSeen = new Uint8Array(fw * fh)
    for (let j = top; j <= y1; j++) for (let i = l; i <= r; i++) {
      if (seen[j * fw + i] || !white(i, j)) continue
      const c = flood(i, j, (u, v) => v <= y1 && white(u, v), seen, maxN)
      if (!c) continue
      const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1
      if (w > h * 3.2 || h > w * 3.2) continue
      // Тёмный глаз: блик окружён тёмным со всех сторон, тёмное пятно небольшое.
      const ring = [[c.x0 - 1, (c.y0 + c.y1) >> 1], [c.x1 + 1, (c.y0 + c.y1) >> 1], [(c.x0 + c.x1) >> 1, c.y0 - 1], [(c.x0 + c.x1) >> 1, c.y1 + 1]].filter(([u, v]) => dark(u, v))
      if (ring.length >= 3) {
        const [u, v] = ring[0]
        if (darkSeen[v * fw + u]) continue
        const e = flood(u, v, dark, darkSeen, maxN * 8)
        const ew = e && e.x1 - e.x0 + 1, eh = e && e.y1 - e.y0 + 1
        if (e && e.n >= c.n * 2 && ew <= eh * 2.2 && eh <= ew * 2.4) {
          // Границы глаза лучами от блика: бровь, сросшаяся с глазом, не раздувает его.
          const hx = Math.round((c.x0 + c.x1) / 2), hy = Math.round((c.y0 + c.y1) / 2), dw = (u2, v2) => dark(u2, v2) || white(u2, v2)
          let x0 = c.x0, x1 = c.x1, y0 = c.y0, y1b = c.y1
          while (x0 > 0 && dw(x0 - 1, hy)) x0--
          while (x1 < fw - 1 && dw(x1 + 1, hy)) x1++
          while (y1b < fh - 1 && dw(hx, y1b + 1)) y1b++
          while (y0 > 0 && dw(hx, y0 - 1) && y1b - y0 < (x1 - x0 + 1) * 1.3) y0--
          comps.push(Object.assign(e, { kind: 'dark', x0, x1, y0, y1: y1b, hx: (c.x0 + c.x1 + 1) / 2, hy: (c.y0 + c.y1 + 1) / 2 }))
        }
        continue
      }
      // Белок: тёмный зрачок внутри (у крошечного пиксельного глаза — вплотную сбоку).
      let pupil = false
      const ex = c.n <= 4 ? 1 : 0
      const wIn = (a2, b2) => a2 >= c.x0 && a2 <= c.x1 && b2 >= c.y0 && b2 <= c.y1 && white(a2, b2)
      const enclosed = (a2, b2) => {
        let L1 = false, R1 = false, U1 = false, D1 = false
        for (let q = a2 - 1; q >= c.x0 && !L1; q--) L1 = wIn(q, b2)
        for (let q = a2 + 1; q <= c.x1 && !R1; q++) R1 = wIn(q, b2)
        for (let q = b2 - 1; q >= c.y0 && !U1; q--) U1 = wIn(a2, q)
        for (let q = b2 + 1; q <= c.y1 && !D1; q++) D1 = wIn(a2, q)
        return (L1 && R1) || (U1 && D1)
      }
      for (let b2 = c.y0; b2 <= c.y1 && !pupil; b2++) for (let a2 = c.x0 - ex; a2 <= c.x1 + ex; a2++) if (dark(a2, b2) && (ex || enclosed(a2, b2))) { pupil = true; break }
      if (pupil) comps.push(Object.assign(c, { kind: 'white' }))
    }
    // Пара на одной высоте или одно пятно (профиль); слишком много пятен — это не глаза (белая одежда, узор).
    comps.sort((p, q) => p.y0 - q.y0)
    let eyes = []
    if (comps.length && comps.length <= 4) {
      const a = comps[0], b = comps.slice(1).find((q) => q.kind === a.kind && Math.abs((q.y0 + q.y1) - (a.y0 + a.y1)) <= Math.max(3, a.y1 - a.y0 + 2))
      eyes = (b ? [a, b] : [a]).map((q) => {
        const cx = (q.x0 + q.x1 + 1) / 2, cy = (q.y0 + q.y1 + 1) / 2
        // Цвет кожи: среднее по кольцу вокруг глаза (веко закрывает нарисованный глаз этим цветом).
        let sr = 0, sg = 0, sb = 0, sn = 0
        for (let j = q.y0 - 2; j <= q.y1 + 2; j++) for (let i = q.x0 - 2; i <= q.x1 + 2; i++) {
          if (i < 0 || j < 0 || i >= fw || j >= fh || (i >= q.x0 && i <= q.x1 && j >= q.y0 && j <= q.y1)) continue
          const k = (j * fw + i) * 4
          if (d[k + 3] > 200 && !white(i, j) && !dark(i, j)) { sr += d[k]; sg += d[k + 1]; sb += d[k + 2]; sn++ }
        }
        const skin = sn >= 3 ? (Math.round(sr / sn) << 16) | (Math.round(sg / sn) << 8) | Math.round(sb / sn) : null
        // Цвет тёмного глаза: самая тёмная точка внутри.
        let dk = null, dl = 1e9
        if (q.kind === 'dark') for (let j = q.y0; j <= q.y1; j++) for (let i = q.x0; i <= q.x1; i++) { const k = (j * fw + i) * 4; if (d[k + 3] > 200 && lum(k) < dl) { dl = lum(k); dk = (d[k] << 16) | (d[k + 1] << 8) | d[k + 2] } }
        return { kind: q.kind, x: cx, y: cy, w: q.x1 - q.x0 + 1, h: q.y1 - q.y0 + 1, x0: q.x0, y0: q.y0, skin, color: dk, hx: q.hx, hy: q.hy }
      })
    }
    return { fw, fh, top, bot, l, r, head, eyes }
  }

  // Лицо рисуется картинками одной белой текстуры в контейнере, а не Graphics: Graphics каждый кадр раскладывает
  // эллипсы на треугольники и рвёт пачку отрисовки спрайтов (замер 03.12: 40 лиц на телефоне +27 мс на кадр).
  // Вызовы те же, что у Graphics (fillStyle, fillEllipse, fillRect, lineBetween), поэтому рисунок лица не меняется.
  const DOT = 'golem:face:dot', PX = 'golem:face:px'
  function faceTextures(scene) {
    const T = scene.textures
    const make = (key, n, draw) => { if (T.exists(key)) return; const c = doc.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = '#ffffff'; draw(x); T.addCanvas(key, c) }
    make(DOT, 64, (x) => { x.beginPath(); x.arc(32, 32, 31, 0, Math.PI * 2); x.fill() })
    make(PX, 4, (x) => x.fillRect(0, 0, 4, 4))
  }
  function pen(scene) {
    // Рендер Canvas (движки на слабой машине) не красит картинки: там прежний Graphics, он цвет держит.
    const P0 = root.Phaser
    const rr = scene.sys && scene.sys.game && scene.sys.game.renderer
    if (P0 && rr && rr.type === P0.CANVAS) { const g = scene.add.graphics(); g.end = () => g; return g }
    faceTextures(scene)
    const box = scene.add.container(0, 0), pool = []
    let used = 0, fc = 0xffffff, fa = 1, lw = 1, lc = 0, la = 1, mx = 0, my = 0
    const put = (key, x, y, w, h, rot, c, a) => {
      let im = pool[used]
      if (!im) { im = scene.make.image({ x: 0, y: 0, key, add: false }); box.add(im); pool.push(im) }
      used++
      if (im.texture.key !== key) im.setTexture(key)
      im.setVisible(true).setPosition(x, y).setRotation(rot).setDisplaySize(Math.max(0.05, w), Math.max(0.05, h)).setTint(c).setAlpha(a)
    }
    const P = {
      clear() { used = 0; return P },
      end() { for (let i = used; i < pool.length; i++) pool[i].setVisible(false); return P },
      fillStyle(c, a) { fc = c; fa = a === undefined ? 1 : a; return P },
      lineStyle(w, c, a) { lw = w; lc = c; la = a === undefined ? 1 : a; return P },
      fillRect(x, y, w, h) { put(PX, x + w / 2, y + h / 2, w, h, 0, fc, fa); return P },
      fillEllipse(x, y, w, h) { put(DOT, x, y, w, h, 0, fc, fa); return P },
      lineBetween(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; put(PX, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(dx, dy) + lw * 0.5, lw, Math.atan2(dy, dx), lc, la); return P },
      beginPath() { return P },
      moveTo(x, y) { mx = x; my = y; return P },
      lineTo(x, y) { P.lineBetween(mx, my, x, y); mx = x; my = y; return P },
      strokePath() { return P },
      setVisible(v) { box.setVisible(v); return P },
      setPosition(x, y) { box.setPosition(x, y); return P },
      setRotation(r) { box.setRotation(r); return P },
      setDepth(d) { box.setDepth(d); return P },
      setScrollFactor(x, y) { box.setScrollFactor(x, y); return P },
      setAlpha(a) { box.setAlpha(a); return P },
      destroy() { box.destroy() },
    }
    return P
  }

  function attach(scene, L, opts) {
    opts = opts || {}
    const lk = L.look || {}, P = root.Phaser, pix = lk.style2d === 'pixel' || !!lk.retro
    const ink = hexOf((L.palette && L.palette.ink) || '#1a1428'), blushC = 0xff7a8a
    const faces = []
    const phone = (G.quality && G.quality.tier === 'mid') || !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches)
    let t = 0

    function face(obj, o) {
      o = o || {}
      if (!obj || !obj.scene || obj.golemFace) return obj && obj.golemFace
      const g = pen(scene)
      const st = {
        obj, g, o, role: o.role || 'hero', look: o.look === undefined ? 'auto' : o.look, mood: o.brows === 'angry' || o.mood === 'angry' ? 'angry' : o.mood || null,
        open: [1, 1], next: [1 + Math.random() * 3, 0], blinkT: -1, glance: [0, 0], glanceT: 0, talk: 0, bubble: null,
        breathe: o.breathe === undefined ? !pix : o.breathe !== false, sway: o.sway === undefined ? !pix : o.sway !== false, eyes: o.eyes === undefined ? 'auto' : o.eyes, ph: Math.random() * 6,
        sx: null, sy: null, rot: null, lx: obj.x, ly: obj.y, speed: 0, hopZ: 0, hopY: 0, k: 0.85 + Math.random() * 0.3,
      }
      st.next[1] = st.next[0] + Math.random() * 0.08
      faces.push(st)
      if (o.outline && L.post && L.post.outline) L.post.outline(obj, typeof o.outline === 'number' ? { thickness: o.outline } : {})
      const api = {
        say(text, ms) {
          if (typeof text === 'number') { ms = text; text = '' }
          ms = ms || Math.max(900, String(text || '').length * 70 + 600)
          st.talk = ms / 1000
          if (text) bubble(st, String(text), ms)
          return api
        },
        look(target) { st.look = target === undefined ? 'auto' : target; return api },
        hop(h) { st.hopZ = Math.max(st.hopZ, 0.0001); st.hopH = h === undefined ? 16 : h; st.hopT = 0; return api },
        blink() { st.blinkT = 0; return api },
        mood(m) { st.mood = m || null; return api },
        off() { st.dead = true; return api },
        get eyes() { const f = scan(obj.frame); return f ? f.eyes.length : 0 },
      }
      obj.golemFace = api
      return api
    }

    function bubble(st, text, ms) {
      if (st.bubble) { st.bubble.destroy(); st.bubble = null }
      const s = Math.max(13, Math.round((L.unit || 1) * 7))
      const tx = scene.add.text(0, 0, text, { fontFamily: lk.font || 'sans-serif', fontSize: s + 'px', fontStyle: String(lk.weight || 700), color: '#' + ('00000' + ink.toString(16)).slice(-6), align: 'center', wordWrap: { width: 180 } }).setOrigin(0.5, 1)
      const b = scene.add.graphics(), w = tx.width + 16, h = tx.height + 10
      b.fillStyle(0xffffff, 0.96).lineStyle(2, ink, 1)
      b.fillRoundedRect(-w / 2, -h - 8, w, h, Math.min(10, h / 2)).strokeRoundedRect(-w / 2, -h - 8, w, h, Math.min(10, h / 2))
      b.fillTriangle(-6, -9, 6, -9, 0, 0).lineBetween(-6, -8, 0, 0).lineBetween(6, -8, 0, 0)
      tx.setY(-13)
      const c = scene.add.container(0, 0, [b, tx]).setDepth(900).setScale(0.2)
      scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.out' })
      scene.tweens.add({ targets: c, alpha: 0, delay: ms, duration: 220, onComplete: () => { if (st.bubble === c) st.bubble = null; c.destroy() } })
      st.bubble = c
    }

    // Цель взгляда: своя, указатель, или ближайший «чужой» в 420 точках.
    function targetOf(st) {
      const L0 = st.look
      if (L0 && L0 !== 'auto') {
        if (L0 === 'pointer') { const p = scene.input && scene.input.activePointer; return p ? { x: p.worldX, y: p.worldY } : null }
        return L0.scene === undefined || L0.scene ? L0 : null
      }
      let best = null, bd = 420 * 420
      for (const q of faces) {
        if (q === st || q.dead || q.role === st.role || !q.obj.active) continue
        const dd = (q.obj.x - st.obj.x) ** 2 + (q.obj.y - st.obj.y) ** 2
        if (dd < bd) { bd = dd; best = q.obj }
      }
      return best
    }

    // Множитель поверх чужого масштаба и поворота: если масштаб сменили твин или игра — это новая основа.
    function applyBody(st, dt) {
      const o = st.obj, idle = st.speed < 8, anim = o.anims && o.anims.isPlaying && o.anims.currentAnim && o.anims.currentAnim.frames.length > 1
      const breathe = st.breathe && !o.body && (!anim || /idle/i.test(o.anims.currentAnim.key))
      let ky = 1, kx = 1, rot = 0
      if (breathe && idle) { const b = Math.sin(t * 2.6 * st.k + st.ph); ky = 1 + 0.024 * b; kx = 1 - 0.012 * b }
      if (st.sway && !idle && !anim) rot = Math.sin(t * 11 * st.k + st.ph) * 0.06
      // Подскок: дугой вверх, у спрайта с телом Arcade — растяжение и сплющивание (не сдвиг: тело идёт за спрайтом).
      let hy = 0
      if (st.hopZ) {
        st.hopT += dt
        const u = st.hopT / 0.36
        if (u >= 1) st.hopZ = 0
        else if (o.body) { ky *= 1 + Math.sin(u * Math.PI) * 0.14; kx *= 1 - Math.sin(u * Math.PI) * 0.07 } else hy = -Math.sin(u * Math.PI) * st.hopH
      }
      const bx = st.sx !== null && Math.abs(o.scaleX - st.sx) < 1e-6 ? st.bx : o.scaleX
      const by = st.sy !== null && Math.abs(o.scaleY - st.sy) < 1e-6 ? st.by : o.scaleY
      const br = st.rot !== null && Math.abs(o.rotation - st.rot) < 1e-6 ? st.br : o.rotation
      st.bx = bx; st.by = by; st.br = br
      o.scaleX = st.sx = bx * kx; o.scaleY = st.sy = by * ky; o.rotation = st.rot = br + rot
      if (!o.body) { o.y += hy - st.hopY; st.hopY = hy }
    }

    // Кадр: точка кадра (fx, fy) → смещение от спрайта без поворота (поворот даёт рисунку graphics).
    function local(o, fx, fy, F) {
      const ex = o.flipX ? F.fw - fx : fx
      return [(ex - o.originX * F.fw) * o.scaleX, (fy - o.originY * F.fh) * o.scaleY]
    }

    function drawFace(st) {
      const o = st.obj, g = st.g, F = st.eyes ? scan(o.frame) : null
      g.clear()
      g.setVisible(!!F && o.visible !== false && o.alpha > 0.05)
      if (!F) return
      g.setPosition(o.x, o.y).setRotation(o.rotation).setDepth((o.depth || 0) + 0.01).setScrollFactor(o.scrollFactorX, o.scrollFactorY).setAlpha(o.alpha)
      let eyes = F.eyes, drawn = true
      const sc = Math.abs(o.scaleX)
      if (!eyes.length) {
        // Нет нарисованных глаз: по голове силуэта (смотрит вправо, flipX влево), только по просьбе { eyes: 'head' }.
        if (st.eyes !== 'head') { g.setVisible(false); return }
        const h = F.head, er = Math.max(1.2, h.r * 0.2)
        eyes = [{ x: h.x + h.r * 0.38, y: h.y, w: er * 2, h: er * 2.3, x0: h.x + h.r * 0.38 - er, y0: h.y - er, skin: null }]
        drawn = false
      }
      // Взгляд: направление к цели в осях спрайта.
      const tg = targetOf(st)
      let lx = st.glance[0], ly = st.glance[1]
      if (tg) {
        const dx = tg.x - o.x, dy = (tg.y - (tg.displayHeight || 0) * 0.3) - (o.y - (o.displayHeight || 0) * 0.6), c = Math.cos(-o.rotation), s = Math.sin(-o.rotation), d = Math.hypot(dx, dy) || 1
        lx = (dx * c - dy * s) / d; ly = (dx * s + dy * c) / d
      }
      const el = (x, y, w, h) => g.fillEllipse(x, y, w, h)
      const ci = (x, y, r) => el(x, y, r * 2, r * 2)
      const unit = pix ? sc : 0
      const snap = (v) => (unit ? Math.round(v / unit) * unit : v)
      for (let i = 0; i < eyes.length; i++) {
        const e = eyes[i], [cx, cy] = local(o, e.x, e.y, F), open = Math.max(0, Math.min(1, st.open[i % 2]))
        const rx = Math.max(1.4, (e.w / 2 + (pix ? 0 : 0.7)) * sc), ry = Math.max(1.6, (e.h / 2 + (pix ? 0 : 0.7)) * sc)
        const dk = e.kind === 'dark', col = dk && e.color !== null ? e.color : ink
        if (pix) {
          const X = snap(cx - rx), Y = snap(cy - ry), W = snap(rx * 2), H = snap(ry * 2)
          if (e.skin !== null) { g.fillStyle(e.skin, 1); g.fillRect(X, Y, W, H) }
          const oh = Math.max(0, snap(H * open)), sh = Math.sign(Math.round(lx * 1.4)) * sc
          if (oh > 0 && dk) { g.fillStyle(col, 1); g.fillRect(X, Y + H - oh, W, oh); if (e.hx !== undefined && oh >= H) { const [hx, hy] = local(o, e.hx, e.hy, F); g.fillStyle(0xffffff, 1); g.fillRect(snap(hx - sc / 2) + (W > sc * 2 ? sh : 0), snap(hy - sc / 2), sc, sc) } }
          else if (oh > 0) { g.fillStyle(0xffffff, 1); g.fillRect(X, Y + H - oh, W, oh); g.fillStyle(ink, 1); g.fillRect(snap(cx - sc / 2 + Math.sign(sh) * Math.min(sc, rx - sc / 2)), Y + H - oh, sc, Math.min(oh, Math.max(sc, H))) }
          else { g.fillStyle(ink, 1); g.fillRect(X, snap(cy), W, sc) }
          continue
        }
        if (drawn && e.skin !== null) { g.fillStyle(e.skin, 1); el(cx, cy, rx * 2 + 0.6, ry * 2 + 0.6) }
        if (open > 0.12 && dk) {
          // Тёмный глаз мульта: весь глаз сдвигается к цели, блик на месте относительно глаза.
          const px = cx + lx * rx * 0.2, py = cy + ly * ry * 0.15
          g.fillStyle(col, 1); el(px, py + ry * (1 - open) * 0.4, rx * 2 - 1, ry * 2 * open - 1)
          if (open > 0.6) { const hx = e.hx !== undefined ? local(o, e.hx, e.hy, F) : [cx - rx * 0.3, cy - ry * 0.35]; g.fillStyle(0xffffff, 0.95); ci(hx[0] + lx * rx * 0.2, hx[1] + ly * ry * 0.15, Math.max(0.8, rx * 0.3)) }
        } else if (open > 0.12) {
          if (!drawn || lk.outline) { g.fillStyle(ink, 1); el(cx, cy, rx * 2 + 1.6, ry * 2 * open + 1.6) }
          g.fillStyle(0xffffff, 1); el(cx, cy, rx * 2, ry * 2 * open)
          const pr = Math.min(rx, ry) * 0.62, px = cx + lx * (rx - pr) * 0.85, py = cy + ly * (ry * open - pr) * 0.7
          g.fillStyle(ink, 1); ci(px, py, pr * Math.min(1, open + 0.2))
          g.fillStyle(0xffffff, 0.9); ci(px - pr * 0.35, py - pr * 0.4, Math.max(0.6, pr * 0.32))
        } else { g.lineStyle(Math.max(1, ry * 0.4), ink, 1); g.beginPath(); for (let k = 0; k <= 6; k++) { const a = 0.35 + (Math.PI - 0.7) * k / 6, x = cx + Math.cos(a) * rx * 0.95, y = cy - ry * 0.3 + Math.sin(a) * rx * 0.95; if (k) g.lineTo(x, y); else g.moveTo(x, y) } g.strokePath() }
      }
      // Брови, румянец, рот: от середины глаз.
      const mx = eyes.reduce((a, e) => a + e.x, 0) / eyes.length, my = eyes.reduce((a, e) => a + e.y, 0) / eyes.length
      const er = Math.max(1.5, eyes[0].h * 0.5) * sc, gap = eyes.length > 1 ? Math.abs(eyes[1].x - eyes[0].x) * sc : er * 2.4
      if (st.mood === 'angry' && !pix) {
        g.lineStyle(Math.max(1.2, er * 0.5), ink, 1)
        for (const e of eyes) { const [cx, cy] = local(o, e.x, e.y, F), [mxl] = local(o, mx, my, F), side = cx < mxl ? -1 : 1, w = Math.max(er * 1.3, e.w * sc * 0.7); g.lineBetween(cx + side * w, cy - er * 2.1, cx - side * w * 0.6, cy - er * 1.3) }
      }
      if (st.o.blush && !pix && drawn) {
        g.fillStyle(blushC, 0.35)
        for (const e of eyes) { const [cx, cy] = local(o, e.x, e.y, F); el(cx, cy + er * 1.9, er * 1.8, er * 0.9) }
      }
      if (st.talk > 0) {
        const [qx, qy] = local(o, mx, my, F), w = Math.max(er * 1.6, gap * 0.5), h = Math.max(1.2, er * (0.35 + 0.65 * Math.abs(Math.sin(t * 17 + st.ph))))
        const mxw = eyes.length > 1 ? qx : qx + (o.flipX ? -1 : 1) * er * 0.4
        if (pix) { g.fillStyle(ink, 1); g.fillRect(snap(mxw - w / 2), snap(qy + er * 2.4), snap(w), Math.max(sc, snap(h))) }
        else { g.fillStyle(ink, 1); el(mxw, qy + er * 2.6, w, h * 1.6); g.fillStyle(0xe2475a, 1); el(mxw, qy + er * 2.6 + h * 0.35, w * 0.5, h * 0.55) }
      }
      g.end()
    }

    function stepEyes(st, dt) {
      // Моргание: каждый глаз со своей задержкой, раз в 1,2–4 с; закрыт около 0,12 с.
      for (let i = 0; i < 2; i++) {
        st.next[i] -= dt
        const closing = st.next[i] < 0 && st.next[i] > -0.12
        if (st.next[i] <= -0.12) { st.next[i] = 1.2 + Math.random() * 2.8; if (i === 0) st.next[1] = st.next[0] + Math.random() * 0.08 }
        if (st.blinkT >= 0) { st.blinkT += dt; if (st.blinkT > 0.14) st.blinkT = -1 }
        const want = closing || st.blinkT >= 0 ? 0 : 1
        st.open[i] += (want - st.open[i]) * Math.min(1, dt * 28)
      }
      st.glanceT -= dt
      if (st.glanceT <= 0) { st.glanceT = 1.4 + Math.random() * 2.6; const a = Math.random() * 6.283, k = Math.random() < 0.35 ? 0 : 0.8; st.glance = [Math.cos(a) * k, Math.sin(a) * k * 0.5] }
      if (st.talk > 0) st.talk -= dt
    }

    // Повернуться к цели (o.turn(налево)): люди листов без глаз смотрят на цель всем телом, стоя на месте.
    function turnTo(st) {
      if (typeof st.o.turn !== 'function' || st.speed > 8) return
      const tg = targetOf(st)
      if (!tg || Math.abs(tg.x - st.obj.x) < 24) return
      const left = tg.x < st.obj.x
      if (left !== st.left) { st.left = left; st.o.turn(left) }
    }
    const tick = (time, delta) => {
      const dt = Math.min(0.05, (delta || 16) / 1000)
      t += dt
      const v = scene.cameras.main.worldView
      for (let i = faces.length - 1; i >= 0; i--) {
        const st = faces[i], o = st.obj
        if (st.dead || !o.scene || !o.active) {
          st.g.destroy(); if (st.bubble) st.bubble.destroy()
          if (o.golemFace && st.dead) o.golemFace = null
          faces.splice(i, 1); continue
        }
        const sp = Math.hypot(o.x - st.lx, o.y - st.hopY - st.ly) / dt
        st.speed += (sp - st.speed) * Math.min(1, dt * 10)
        // За краем кадра лицо не рисуем (моргание и взгляд идут дальше).
        const far = o.scrollFactorX === 1 && (o.x < v.x - 100 || o.x > v.right + 100 || o.y < v.y - 100 || o.y > v.bottom + 140)
        try { applyBody(st, dt); st.lx = o.x; st.ly = o.y - st.hopY; stepEyes(st, dt); turnTo(st); if (far) st.g.setVisible(false); else drawFace(st) } catch (e) { warn('face', e); st.dead = true }
        if (st.bubble) st.bubble.setPosition(o.x, o.y - (1 - o.originY) * 0 - o.originY * o.displayHeight - 4)
      }
    }
    // После движения игры (update и физика) и до рисования.
    scene.events.on('postupdate', tick)
    scene.events.once('shutdown', () => { scene.events.off('postupdate', tick); for (const st of faces) { try { st.g.destroy() } catch (_) {} } faces.length = 0 })

    // Сами: персонажи набора L.tex('hero' | 'enemy').
    const auto = opts.face !== false && !qoff('gface')
    if (auto) {
      const KIT = /^golem:[^:]+:(hero|enemy):/
      const onAdd = (go) => {
        try {
          const m = go && go.texture && !go.golemFace && KIT.exec(go.texture.key)
          if (m && go.scrollFactorX !== 0 && faces.length < (phone ? 24 : 48)) scene.time.delayedCall(0, () => { if (go.scene && !go.golemPerson && go.texture && KIT.test(go.texture.key)) face(go, { role: m[1] }) })
        } catch (_) {}
      }
      scene.sys.events.on('addedtoscene', onAdd)
      scene.events.once('shutdown', () => scene.sys.events.off('addedtoscene', onAdd))
    }
    face.auto = auto
    face.phone = phone
    face.list = faces
    return face
  }
  const OFF = function () { return null }
  G.face2d = { attach, scan, OFF }
  try { if (G.look2d && G.look2d.__catchUp) G.look2d.__catchUp() } catch (_) {}
})(typeof window !== 'undefined' ? window : this)
