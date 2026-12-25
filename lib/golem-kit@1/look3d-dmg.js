/*
 * look3d-dmg.js: числа урона для L.juice.damage (ставит look3d-juice.js). Логика (толчок, дуга со
 * сменой сторон, среднее, слияние в воздухе, предел, цвета, слово «Крит») общая с 2D:
 * Golem.looks.damage в golem-kit.js. Здесь только рисунок: DOM поверх холста, как fx.text, чётко
 * на любом экране и без текстур. Элементы пула создаются по мере надобности (не больше предела:
 * 50, на low 25) и дальше только прячутся; число едет transform, текст меняется при прибавке.
 */
// Шрифт элемента крупный, на экране уменьшается масштабом: толчок не мылит буквы.
const FONT = 64

export function makeDamage(L, G, doc) {
  const T = L.THREE, camera = L.camera
  const D = G && G.looks && G.looks.damage
  const limit = () => (L.quality === 'low' ? 25 : 50)
  const pool = D ? D.pool({ max: limit() }) : null
  const v = new T.Vector3(), wp = new T.Vector3(), box = new T.Box3()

  // Верх цели: рамка считается один раз (userData.gjTop), дальше место цели плюс высота.
  function topOf(obj) {
    const u = obj.userData
    obj.getWorldPosition(wp)
    if (u.gjTop === undefined) {
      box.setFromObject(obj)
      u.gjTop = box.isEmpty() || !isFinite(box.max.y) ? 1.2 : Math.max(0.2, box.max.y - wp.y)
    }
    return { x: wp.x, y: wp.y + u.gjTop + 0.15, z: wp.z }
  }
  // damage(цель, урон, { crit, kind, color, key }): у Object3D число над верхом и слияние по нему;
  // у точки (Vector3, [x, y, z]) без слияния или по key.
  function damage(target, amount, o = {}) {
    if (!pool || !target) return null
    pool.max = limit()
    const obj = target.isObject3D ? target : null
    const at = obj ? topOf(obj) : Array.isArray(target) ? { x: +target[0] || 0, y: +target[1] || 0, z: +target[2] || 0 } : typeof target.x === 'number' ? target : null
    if (!at) return null
    return pool.add(o.key !== undefined ? o.key : obj, at, amount, o)
  }

  // ---------- DOM ----------
  const els = []
  const ink = (L.palette && L.palette.ink) || '#1b1030'
  // Толстая обводка тенями по кругу и тень вниз: читается на любом фоне.
  const outline = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; return (Math.cos(a) * 0.075).toFixed(3) + 'em ' + (Math.sin(a) * 0.075).toFixed(3) + 'em 0 ' + ink }).concat('0 0.13em 0 ' + ink).join(',')
  let css = false
  function slot(i) {
    if (els[i]) return els[i]
    if (!doc || !doc.body) return null
    if (!css) {
      css = true
      const s = doc.createElement('style')
      s.textContent = '.gj-dmg{position:fixed;left:0;top:0;z-index:9390;pointer-events:none;white-space:nowrap;line-height:1;font-size:' + FONT + 'px;font-weight:900;letter-spacing:.02em;display:none;will-change:transform,opacity}' +
        '.gj-dmg b{font-weight:inherit}.gj-dmg i{position:absolute;left:50%;bottom:86%;transform:translateX(-50%);font-style:normal;font-size:.62em;margin-bottom:.06em}'
      ;(doc.head || doc.documentElement).appendChild(s)
    }
    const el = doc.createElement('div'), word = doc.createElement('i'), num = doc.createElement('b')
    el.className = 'gj-dmg'
    el.style.fontFamily = (L.look && L.look.font) || 'system-ui,sans-serif'
    el.style.textShadow = outline
    word.style.color = D.colors.crit
    el.appendChild(word)
    el.appendChild(num)
    doc.body.appendChild(el)
    return (els[i] = { el, word, num, shown: false })
  }
  function hide(e) { e.shown = false; e.el.style.display = 'none' }

  // Кадр (fx.before, реальное время): пул двигается, элементы встают над своими местами.
  function before(dt, w, h) {
    if (!pool) return
    pool.tick(dt)
    if (!doc) return
    const em = Math.max(20, Math.min(40, Math.min(w, h) * 0.055))
    let fresh = false
    for (const r of pool.list) {
      if (!r.on) { if (els[r.i] && els[r.i].shown) hide(els[r.i]); continue }
      const e = slot(r.i)
      if (!e) continue
      // Крит поверх обычных чисел.
      if (r.fresh) { r.fresh = false; e.el.style.color = r.color; e.el.style.zIndex = r.crit ? '9391' : ''; e.word.textContent = r.word; e.word.style.display = r.word ? 'block' : 'none' }
      if (r.dirty) { r.dirty = false; e.num.textContent = r.text }
      if (!e.shown) { e.shown = true; e.el.style.display = 'block' }
      if (!fresh) { fresh = true; camera.updateMatrixWorld() }
      v.set(r.ax, r.ay, r.az)
      const far = v.distanceTo(camera.position)
      v.project(camera)
      if (v.z > 1) { e.el.style.opacity = '0'; continue }
      // Дальние чуть мельче, ближние чуть крупнее, в пределах.
      const k = em * Math.max(0.7, Math.min(1.15, Math.sqrt(10 / Math.max(0.5, far))))
      const x = (v.x * 0.5 + 0.5) * w + r.x * k, y = (-v.y * 0.5 + 0.5) * h - r.y * k
      e.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%) rotate(' + r.r.toFixed(3) + 'rad) scale(' + ((r.s * k) / FONT).toFixed(4) + ')'
      e.el.style.opacity = r.a < 1 ? r.a.toFixed(3) : '1'
    }
  }
  return { damage, before, get pool() { return pool } }
}
