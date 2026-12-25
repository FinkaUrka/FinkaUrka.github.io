/*
 * look2d-ui.js: оформление интерфейса 2D-игр на Phaser (3 и 4) материалами, а не плоскими
 * прямоугольниками с обводкой. Обычный скрипт после golem-kit.js и phaser.min.js, ставит Golem.ui2d.
 * Дима 09.12.2026 (разбор игры sadr.msk): меню из rectangle + setStrokeStyle и эмодзи вместо
 * предметов выглядят «как Майнкрафт», человек хотел стилизованный реализм как в Day R.
 *
 * Два пути, человек выбирает по бюджету:
 *  1) только кодом: материалы рисуются на холсте (шум, пятна, волокна, ржавчина, заклёпки);
 *  2) генерации + код: бесшовные текстуры материалов и листы иконок от модели картинок,
 *     набор кладёт их в те же панели и режет листы на иконки.
 *
 *   preload() { Golem.ui2d.load(this, { materials: { parchment: 'assets/textures/parchment_basecolor.jpg' },
 *                                       icons: ['assets/sprites/item-icons-1.png'] }) }
 *   create() {
 *     const U = Golem.ui2d(this, { skin: 'survival', materials: { parchment: 'assets/textures/parchment_basecolor.jpg' } })
 *     U.icons('assets/sprites/item-icons-1.png', ['bone', 'fang', 'herb', ...])   // имена по порядку: ряд за рядом
 *     U.panel(500, 300, 640, 420, { mat: 'parchment', frame: 'metal' })
 *     U.button(200, 560, 180, 52, 'В путь', () => ..., { mat: 'leather' })
 *     U.slot(300, 200, 72, { icon: 'bone', count: 4, onClick: () => ... })
 *     const box = U.panel(800, 300, 184, 450, { mat: 'leather' }); U.write(box, 'Враги: 2', { valign: 'top', size: 14 })  // слова внутри рамки, краской под материал
 *     const hp = U.bar(120, 24, 200, 18, 80, 100, { color: 0xb03028, label: '❤' }); hp.set(60, 100)
 *   }
 *
 * Все размеры в единицах игры, x и y — центр, как у Phaser image. Текстуры кэшируются по
 * размеру и виду: одинаковые панели и ячейки рисуются один раз.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.ui2d) return
  const doc = root.document
  // Lora: the book serif of the kit (has Cyrillic), one face on every phone; Georgia is only on Windows and iOS.
  const HERE = (doc && doc.currentScript && doc.currentScript.src) || ''
  const FONT = { name: 'GolemLora', url: HERE ? HERE.replace(/[^/]*$/, '') + '../golem-fonts@1/lora-app.woff2' : '' }
  const warn = (where, e) => { try { console.warn('[golem-kit] ui2d ' + where, e) } catch (_) {} }

  // ── цвета и материалы ────────────────────────────────────────────────
  const hex = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : String(c))
  const rgb = (c) => { const n = typeof c === 'number' ? c : parseInt(String(c).replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const rgba = (c, a) => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})` }
  const mixc = (a, b, t) => { const x = rgb(a), y = rgb(b); return (Math.round(x[0] + (y[0] - x[0]) * t) << 16) | (Math.round(x[1] + (y[1] - x[1]) * t) << 8) | Math.round(x[2] + (y[2] - x[2]) * t) }

  /** Материал: база, тёмные пятна, светлые пятна, «зерно», вид прожилок, цвет текста на нём. */
  const MATS = {
    parchment: { base: 0xd6c193, dark: 0xa8854f, light: 0xeadcb4, grain: 0.10, veins: 'fiber', ink: 0x3b2a18, edge: 0x6b4a22 },
    leather: { base: 0x4b3424, dark: 0x2a1c12, light: 0x6a4a32, grain: 0.16, veins: 'pores', ink: 0xf0dfc0, edge: 0x1a110a },
    metal: { base: 0x5b5a55, dark: 0x3a3936, light: 0x85837c, grain: 0.12, veins: 'scratch', rust: 0x8a4a22, ink: 0xf2e6cc, edge: 0x22211f },
    wood: { base: 0x6b4a2e, dark: 0x452e1b, light: 0x8a6440, grain: 0.10, veins: 'grain', ink: 0xf3e2c0, edge: 0x2b1c10 },
    stone: { base: 0x6e6a62, dark: 0x4a4740, light: 0x908b80, grain: 0.18, veins: 'cracks', ink: 0xf2ede2, edge: 0x2a2824 },
    dark: { base: 0x2a211a, dark: 0x16110d, light: 0x3b3027, grain: 0.12, veins: 'pores', ink: 0xe9d9b8, edge: 0x0c0907 },
    cloth: { base: 0x5a2a24, dark: 0x351612, light: 0x7a3c33, grain: 0.08, veins: 'weave', ink: 0xf3e2c8, edge: 0x1e0b08 },
  }
  /**
   * Наборы под жанр: чем рисовать окна, кнопки, ячейки и рамки. survival — Day R, тёмное
   * фэнтези, постапокалипсис; fantasy — светлее и золото; scifi — металл и холодный свет.
   */
  const SKINS = {
    survival: { panel: 'parchment', frame: 'metal', button: 'leather', tab: 'wood', slot: 'parchment', bar: 'dark', back: 'dark', font: 'GolemLora, Georgia, "Times New Roman", serif', glow: 0xffd36b },
    fantasy: { panel: 'parchment', frame: 'wood', button: 'cloth', tab: 'wood', slot: 'parchment', bar: 'dark', back: 'leather', font: 'GolemLora, Georgia, "Times New Roman", serif', glow: 0xffe08a },
    stone: { panel: 'stone', frame: 'metal', button: 'wood', tab: 'stone', slot: 'dark', bar: 'dark', back: 'stone', font: 'GolemLora, Georgia, serif', glow: 0xffd36b },
    scifi: { panel: 'metal', frame: 'metal', button: 'metal', tab: 'metal', slot: 'dark', bar: 'dark', back: 'dark', font: '"Trebuchet MS", Verdana, sans-serif', glow: 0x6fe0ff },
  }

  // ── шум ──────────────────────────────────────────────────────────────
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
  /** Бесшовный шум значений на сетке n×n (повторяется по краям). */
  function valueNoise(size, cells, rand) {
    const g = []; for (let i = 0; i < cells * cells; i++) g.push(rand())
    const at = (x, y) => g[((y + cells) % cells) * cells + ((x + cells) % cells)]
    const sm = (t) => t * t * (3 - 2 * t)
    const out = new Float32Array(size * size)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = x / size * cells, fy = y / size * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy)
        const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1)
        out[y * size + x] = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty
      }
    }
    return out
  }
  function fbm(size, rand, octaves) {
    const out = new Float32Array(size * size); let amp = 0.5, total = 0
    for (let o = 0; o < octaves; o++) {
      const n = valueNoise(size, 4 << o, rand)
      for (let i = 0; i < out.length; i++) out[i] += n[i] * amp
      total += amp; amp *= 0.5
    }
    for (let i = 0; i < out.length; i++) out[i] /= total
    return out
  }

  // ── самопроверка вида (Дима 09.12.2026: «агент должен находить это сам, а не через наше ревью») ──
  // Прогон показал: ячейки рынка вылезли за окно, деревянная панель легла поверх товаров кузницы,
  // сундук висел без окна, меню печатало эмодзи текстом при готовой нарисованной иконке. Набор знает
  // свои окна и ячейки и проверяет их сам: раз в секунду в игре и по каждому экрану из
  // Golem.ui2d.screens({ имя: () => открыть }) после автопрохода бота. Итог уходит в ответ
  // автопрохода (поле ui), его читает отчёт run_game.
  const EMOJI_RE = /\p{Extended_Pictographic}/gu
  const UIA = { scenes: new Map(), issues: new Map(), screens: null, toured: false, label: 'play', checks: 0 }
  function watchScene(scene, icons) {
    if (UIA.scenes.has(scene)) { UIA.scenes.get(scene).icons = icons; return }
    UIA.scenes.set(scene, { icons })
    let last = 0
    try {
      scene.events.on('postupdate', () => {
        const t = Date.now()
        if (t - last < 1000) return
        last = t
        auditScene(scene, UIA.label)
      })
      scene.events.once('destroy', () => UIA.scenes.delete(scene))
    } catch (e) { warn('audit watch', e) }
    hookProbe()
  }
  const shown = (o) => { try { return o.active !== false && o.visible !== false && (o.alpha == null || o.alpha > 0.05) } catch (_) { return false } }
  const boxOf = (o) => { try { const b = o.getBounds(); return b && b.width > 0 && b.height > 0 ? { x: b.x, y: b.y, w: b.width, h: b.height } : null } catch (_) { return null } }
  const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  const win = (p) => `at ${where(p.b)}${p.o.__mat ? ' (' + p.o.__mat + ')' : ''}`
  const where = (b) => `${Math.round(b.x + b.w / 2)},${Math.round(b.y + b.h / 2)} (${Math.round(b.w)}x${Math.round(b.h)})`
  // Одно замечание на место, экраны, где оно было, перечисляем: [market, store] …
  function note(key, label, text, n) {
    const old = UIA.issues.get(key)
    const labels = old ? old.labels : new Set()
    if (label !== 'play' || !labels.size) labels.add(label)
    if (label !== 'play') labels.delete('play')
    UIA.issues.set(key, { labels, text: !old || n >= old.n ? text : old.text, n: Math.max(n, old ? old.n : 0) })
  }
  /** Всё видимое дерево сцены: верхний объект и порядок отрисовки верхнего (depth, затем место в списке). */
  function walk(scene) {
    const top = scene.children.list.map((o, i) => ({ o, i, d: o.depth || 0 })).sort((a, b) => a.d - b.d || a.i - b.i)
    const out = []
    top.forEach((x, rank) => {
      const go = (o) => {
        if (!shown(o)) return
        out.push({ o, rank, top: x.o })
        if (o.list && Array.isArray(o.list)) o.list.forEach(go)
      }
      go(x.o)
    })
    return out
  }
  function auditScene(scene, label) {
    try {
      if (!scene.sys || !scene.sys.isActive || !scene.sys.isActive()) return
      const info = UIA.scenes.get(scene) || { icons: new Map() }
      const all = walk(scene)
      UIA.checks++
      const panels = all.filter((x) => x.o.__ui === 'panel').map((x) => ({ ...x, b: boxOf(x.o) })).filter((x) => x.b)
      // ячейки: за краем своего окна и без окна вовсе
      const cells = []
      for (const s of all.filter((x) => x.o.__ui === 'slot')) {
        const b = boxOf(s.o)
        if (!b) continue
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2
        const under = panels.filter((p) => p.rank <= s.rank && p.o !== s.o && inside(p.b, cx, cy))
        cells.push({ b, cx, cy, p: under.length ? under.reduce((a, c) => (c.b.w * c.b.h < a.b.w * a.b.h ? c : a)) : null })
      }
      // Сетка уехала за край: ячейка без окна, у которой сосед по ряду вплотную уже в окне, из того же окна.
      for (let changed = true; changed;) {
        changed = false
        for (const c of cells) {
          if (c.p) continue
          const n = cells.find((d) => d.p && Math.abs(d.cy - c.cy) < 3 && Math.abs(d.cx - c.cx) <= c.b.w * 1.3)
          if (n) { c.p = n.p; changed = true }
        }
      }
      const loose = cells.filter((c) => !c.p).map((c) => c.b)
      const out = new Map()
      for (const c of cells) {
        if (!c.p) continue
        const p = c.p, b = c.b
        const over = Math.max(p.b.x - b.x, b.x + b.w - (p.b.x + p.b.w), p.b.y - b.y, b.y + b.h - (p.b.y + p.b.h))
        if (over > 3) { const k = win(p), v = out.get(k) || { n: 0, px: 0 }; v.n++; v.px = Math.max(v.px, Math.round(over)); out.set(k, v) }
      }
      out.forEach((v, k) => note(`out|${k}`, label, `${v.n} cells stick out of the window ${k} by up to ${v.px} px: widen the window or wrap or page the grid inside it.`, v.n))
      if (loose.length >= 2) {
        const x0 = Math.min(...loose.map((b) => b.x)), y0 = Math.min(...loose.map((b) => b.y))
        const x1 = Math.max(...loose.map((b) => b.x + b.w)), y1 = Math.max(...loose.map((b) => b.y + b.h))
        note(`loose|${Math.round(x0 / 40)},${Math.round(y0 / 40)}`, label, `${loose.length} cells stand on the background with no window, area ${where({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })}: put a U.panel behind the group with its title and picture inside.`, loose.length)
      }
      auditTexts(all, panels, label)
      // окно поверх своего содержимого: нарисовано позже (или глубже) того, что внутри него
      // Всплывающее окно законно закрывает мир: считаем только то, что выше последнего слоя во весь
      // экран под окном (затемнение, фон), и только надписи, ячейки, кнопки и нажимаемое.
      const zoom = (scene.cameras && scene.cameras.main && scene.cameras.main.zoom) || 1 // Golem.sharp2d: the canvas is bigger than the frame of the game
      const SW = ((scene.scale && scene.scale.width) || 0) / zoom, SH = ((scene.scale && scene.scale.height) || 0) / zoom
      const full = all.filter((x) => x.top === x.o && (() => { const b = boxOf(x.o); return b && SW && b.w >= SW * 0.9 && b.h >= SH * 0.9 })())
      for (const p of panels) {
        if (p.top !== p.o) continue
        const area = p.b.w * p.b.h
        const floor = full.filter((f) => f.rank < p.rank && f.o !== p.o).reduce((m, f) => Math.max(m, f.rank), -1)
        const hid = all.filter((x) => x.top !== p.o && x.rank < p.rank && x.rank > floor && x.top === x.o && x.o.__ui !== 'panel'
          && (x.o.type === 'Text' || x.o.__ui === 'slot' || x.o.__ui === 'button' || (x.o.input && x.o.input.enabled && x.o.type !== 'Zone'))
          && (() => { const b = boxOf(x.o); return b && b.w * b.h < area * 0.7 && inside(p.b, b.x + b.w / 2, b.y + b.h / 2) })())
        if (hid.length >= 2) note(`cover|${where(p.b)}`, label, `the window ${win(p)} is drawn over ${hid.length} objects inside it (tiles, texts): it was a see-through frame or comes too late; draw it before its content or give it a lower depth.`, hid.length)
      }
      // эмодзи текстом, хотя нарисованная иконка для него есть
      if (info.icons && info.icons.size) {
        const painted = new Set(), bare = new Set()
        for (const x of all) {
          if (x.o.type !== 'Text') continue
          const s = String(x.o.text || '')
          const found = s.match(EMOJI_RE) || []
          for (const e of found) (info.icons.has(e) ? painted : bare).add(e)
        }
        // одно замечание на всю игру: набор эмодзи копится от кадра к кадру и от экрана к экрану
        const seen = (UIA.emoji = UIA.emoji || { painted: new Set(), bare: new Set() })
        painted.forEach((e) => seen.painted.add(e))
        bare.forEach((e) => { if (!seen.painted.has(e)) seen.bare.add(e) })
        if (painted.size) note('emoji', label, `painted icons exist but these emoji are still drawn as text: ${[...seen.painted].join(' ')}. Draw them with U.icon (or U.button/U.slot { icon }) where the game prints them, also inside labels like "⚒ Forge".`, seen.painted.size)
        if (bare.size) note('bare', label, `emoji on screen with no painted icon yet: ${[...seen.bare].slice(0, 24).join(' ')} (fine for now; name them in the summary as the next sheet).`, seen.bare.size)
      }
    } catch (e) { warn('audit', e) }
  }
  // The letters of a text without the empty lines around them (the box of Phaser is taller than the letters).
  function inkOf(o) {
    const b = boxOf(o); if (!b) return null
    const m = o.style && o.style.strokeThickness ? o.style.strokeThickness * 0.5 : 0
    const line = b.h / Math.max(1, String(o.text || '').split('\n').length), cut = Math.min(line, parseFloat((o.style && o.style.fontSize) || 14) * 1.3) * 0.16
    return { x: b.x + m, y: b.y + cut, w: Math.max(1, b.w - 2 * m), h: Math.max(1, b.h - 2 * cut) }
  }
  const cross = (a, b) => ({ w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) })
  /** Words that stick out of their panel, lie under a bar or lie on other words. */
  function auditTexts(all, panels, label) {
    const texts = all.filter((x) => x.o.type === 'Text' && /[\p{L}\p{N}]/u.test(String(x.o.text || ''))).map((x) => ({ ...x, b: inkOf(x.o) })).filter((x) => x.b)
    const cut = (t) => JSON.stringify(String(t.o.text).replace(/\s+/g, ' ').slice(0, 26))
    for (const t of texts) {
      const cx = t.b.x + t.b.w / 2, cy = t.b.y + t.b.h / 2
      const real = (p) => { const q = p.o.__in; return q ? { x: p.o.x - q.W / 2, y: p.o.y - q.H / 2, w: q.W, h: q.H } : p.b }
      const under = panels.filter((p) => p.rank <= t.rank && inside(real(p), cx, cy))
      t.p = under.length ? under.reduce((a, c) => (c.rank > a.rank || (c.rank === a.rank && c.b.w * c.b.h < a.b.w * a.b.h) ? c : a)) : null
      if (!t.p) continue
      const q = t.p.o.__in, n = q ? { x: t.p.o.x - q.W / 2 + q.edge, y: t.p.o.y - q.H / 2 + q.edge, w: q.W - 2 * q.edge, h: q.H - 2 * q.edge } : t.p.b
      const out = Math.max(n.x - t.b.x, t.b.x + t.b.w - n.x - n.w, n.y - t.b.y, t.b.y + t.b.h - n.y - n.h)
      if (out > 1.5) note(`text|${where(t.p.b)}|${t.p.o.__ui}`, label, `the text ${cut(t)} goes over the edge of its panel ${win(t.p)} by ${Math.round(out)} px: write it with U.write(panel, text, { size, align, valign }), it keeps the words inside the frame.`, out)
      const bar = panels.find((p) => p.rank > t.rank && p.o.depth === t.o.depth && p.b.h <= 30 && (() => { const c = cross(p.b, t.b); return c.w > 8 && c.h > t.b.h * 0.25 })())
      if (bar) note(`under|${where(t.p.b)}`, label, `the text ${cut(t)} is partly covered by the bar ${win(bar)}: give each its own line.`, 20)
    }
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i], b = texts[j]
        if (a.o.depth !== b.o.depth || !a.p || a.p !== b.p) continue
        const c = cross(a.b, b.b)
        if (c.w > 3 && c.h > 3 && c.w * c.h > 0.2 * Math.min(a.b.w * a.b.h, b.b.w * b.b.h)) note(`twice|${where(a.p.b)}`, label, `the texts ${cut(a)} and ${cut(b)} lie on each other at ${Math.round(c.w)}x${Math.round(c.h)} px.`, 15)
      }
    }
  }
  function auditAll(label) { UIA.scenes.forEach((_, sc) => auditScene(sc, label)) }
  const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : (root.requestAnimationFrame || setTimeout)(f, 16)); f() })
  // deadline: обход обязан уложиться в ожидание бота, иначе бот выбросит весь ответ вместе с отчётами
  // Отпечаток видимого экрана: число объектов и надписи. Тот же отпечаток после открытия окна = окно не открылось.
  function printOf() {
    let n = 0, t = ''
    UIA.scenes.forEach((_, sc) => { try { if (!sc.sys.isActive()) return; for (const x of walk(sc)) { n++; if (x.o.type === 'Text' && t.length < 600) t += String(x.o.text || '') + '|' } } catch (_) {} })
    return n + ':' + t
  }
  async function tour(deadline) {
    const list = Object.entries(UIA.screens || {}).filter(([, fn]) => typeof fn === 'function').slice(0, 16)
    let last = printOf(), same = []
    for (let i = 0; i < list.length; i++) {
      const [name, fn] = list[i]
      if (deadline && Date.now() > deadline) { UIA.skipped = list.slice(i).map(([n]) => n); break }
      UIA.label = String(name).slice(0, 30)
      try { fn() } catch (e) { note(`err|${name}`, UIA.label, `opening this screen threw: ${String((e && e.message) || e).slice(0, 160)} (check that function: it must bring the game back from wherever the bot left it and use the real ids of the game)`, 1); continue }
      await frames(2)
      await new Promise((r) => setTimeout(r, 150))
      const now = printOf()
      // первое окно может совпасть с тем, что уже на экране: замечание только если не открылись два и больше
      if (now === last) same.push(name)
      else { last = now; auditAll(UIA.label) }
    }
    if (same.length >= 2) note('same', 'tour', `opening ${same.join(', ')} did not change the screen: the bot left the game elsewhere (a fight, another place, a popup) and the function returned early. Make each screen function bring the game back first (end the fight, go home, close popups), then open its window.`, same.length)
    UIA.label = 'play'
  }
  /** Итог проверки для ответа автопрохода: до 12 строк, самые крупные сначала. */
  function uiReport() {
    const lines = [...UIA.issues.values()].sort((a, b) => b.n - a.n).map((x) => `[${[...x.labels].join(', ')}] ${x.text}`)
    const bare = lines.filter((l) => l.includes('no painted icon yet'))
    const real = lines.filter((l) => !l.includes('no painted icon yet'))
    const screens = UIA.screens ? Object.keys(UIA.screens).slice(0, 16) : []
    return {
      checks: UIA.checks,
      screens,
      issues: real.slice(0, UIA.max || 12),
      info: bare.slice(0, 3),
      ...(screens.length ? {} : { hint: 'No Golem.ui2d.screens: only the screens the bot happened to open were checked.' }),
      ...(UIA.skipped && UIA.skipped.length ? { skipped: UIA.skipped.slice(0, 16) } : {}),
    }
  }
  /**
   * После автопрохода бота: раз за страницу обходим экраны игры и кладём замечания в отчёты
   * Golem.test.report('ui2d', строка): их бот забирает вместе с ответом автопрохода, а
   * run_game показывает агенту. Свои поля в ответе бот отбрасывает, отчёты доходят как есть.
   */
  function hookProbe() {
    const P = root.__golemProbe
    if (!P || P.__ui2dHooked || typeof P.runAutoplay !== 'function') return
    const orig = P.runAutoplay
    P.__ui2dHooked = true
    // Время обхода экранов вычитаем из времени автопрохода: бот ждёт ответа не дольше timeoutMs (+5 с).
    // Проверка одного места (focus) экраны не обходит: обход уводил игру из боя в лавку, и снимок был не о том (13.12.2026).
    P.runAutoplay = function (arg) {
      const only = !!(arg && typeof arg === 'object' && arg.focus)
      const tour1 = !only && !UIA.reported && !UIA.toured && UIA.screens && Object.keys(UIA.screens).length
      const o = arg && typeof arg === 'object' ? { ...arg } : { timeoutMs: arg }
      const ms = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : 0
      const reserve = tour1 && ms ? Math.min(8000, Math.max(2500, ms * 0.25)) : 0
      const args = reserve ? [arg && typeof arg === 'object' ? { ...o, timeoutMs: ms - reserve } : ms - reserve] : arguments
      return Promise.resolve(orig.apply(this, args)).then(async (res) => {
        if (UIA.reported) return res
        UIA.reported = true
        try { if (!only && !UIA.toured && UIA.screens) { UIA.toured = true; await tour(Date.now() + (reserve || 8000) - 600) } } catch (e) { warn('audit tour', e) }
        try {
          const rep = G.test && G.test.report
          const r = uiReport()
          if (rep) {
            for (const line of r.issues.slice(0, 10)) rep('ui2d', String(line).slice(0, 300))
            if (r.skipped) rep('ui2d', `screens not checked, the time ran out: ${r.skipped.join(', ')}. Make their functions faster or check them with Golem.ui2d.audit() after opening them.`)
            rep('ui2d.summary', { checks: r.checks, screens: only ? [] : r.screens, info: r.info.map((l) => String(l).slice(0, 200)), hint: only ? null : r.hint || null })
          }
        } catch (e) { warn('audit report', e) }
        return res
      })
    }
  }

  function canvas(w, h) { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }

  /** Плитка материала 256×256 кодом (бесшовная). */
  /**
   * Phaser draws the words anew and sends the picture to the video card after every single change of a text (colour, shadow,
   * size). A window of forty words with fitted letters froze the game for a second. Inside hold() a text only counts its size,
   * the picture is made once at the end.
   */
  let held = null
  function holdTexts() {
    const P = root.Phaser, T = P && P.GameObjects && P.GameObjects.Text
    if (!T || T.prototype.updateText.__golemHold) return !!T
    const was = T.prototype.updateText, size = P.GameObjects.GetTextSize
    if (typeof size !== 'function') return false
    T.prototype.updateText = function () {
      if (!held) {
        if (late.delete(this)) delete this.willRender
        return was.call(this)
      }
      held.add(this)
      const st = this.style, pad = this.padding
      let s = this._text
      if (st.wordWrapWidth || st.wordWrapCallback) { st.syncFont(this.canvas, this.context); s = this.runWordWrap(s) }
      const b = size(this, st.metrics, s.split(this.splitRegExp))
      this.width = st.fixedWidth || b.width + pad.left + pad.right
      this.height = st.fixedHeight || b.height + pad.top + pad.bottom
      return this
    }
    T.prototype.updateText.__golemHold = true
    return true
  }
  function hold(fn) {
    if (held || !holdTexts()) return fn()
    const mine = (held = new Set())
    try { return fn() } finally { held = null; mine.forEach(draw) }
  }
  /**
   * The first opening of a window draws letters and emoji the browser has never drawn, 5 to 30 ms each, and music is planned only
   * a third of a second ahead: one long frame makes it stop. So a frame gives the words FRAME_MS, the rest appear in the
   * next frames. A usual redraw is far below the limit and never blinks.
   */
  const FRAME_MS = 110, NEXT_MS = 50
  const late = new Set(), spent = { game: null, frame: -1, ms: 0 }
  function draw(t) {
    if (!t.scene) return
    const g = t.scene.sys.game, f = g.loop.frame
    if (spent.game !== g) { spent.game = g; g.events.on('step', drawLate) }
    if (spent.frame !== f) { spent.frame = f; spent.ms = 0 }
    // a text without a picture yet must not get into the frame
    if (spent.ms > FRAME_MS) { late.add(t); t.willRender = () => false; return }
    const at = root.performance.now()
    t.updateText()
    spent.ms += root.performance.now() - at
  }
  function drawLate() {
    if (!late.size) return
    const at = root.performance.now()
    for (const t of late) {
      if (t.scene) t.updateText(); else late.delete(t)
      if (root.performance.now() - at > NEXT_MS) return
    }
  }

  const matCache = new Map()
  function drawMaterial(name) {
    if (matCache.has(name)) return matCache.get(name)
    const m = MATS[name] || MATS.parchment
    const S = 256, c = canvas(S, S), ctx = c.getContext('2d'), rand = rng(hashStr(name))
    const big = fbm(S, rand, 4), fine = valueNoise(S, 64, rand)
    const img = ctx.createImageData(S, S), base = rgb(m.base), dk = rgb(m.dark), lt = rgb(m.light)
    const rust = m.rust ? rgb(m.rust) : null, rustN = m.rust ? fbm(S, rand, 3) : null
    for (let i = 0; i < S * S; i++) {
      const v = big[i], f = (fine[i] - 0.5) * m.grain * 2
      let r, g, b
      if (v < 0.45) { const t = (0.45 - v) / 0.45; r = base[0] + (dk[0] - base[0]) * t; g = base[1] + (dk[1] - base[1]) * t; b = base[2] + (dk[2] - base[2]) * t }
      else { const t = (v - 0.45) / 0.55; r = base[0] + (lt[0] - base[0]) * t; g = base[1] + (lt[1] - base[1]) * t; b = base[2] + (lt[2] - base[2]) * t }
      if (rust && rustN[i] > 0.58) { const t = Math.min(1, (rustN[i] - 0.58) * 4); r += (rust[0] - r) * t; g += (rust[1] - g) * t; b += (rust[2] - b) * t }
      img.data[i * 4] = Math.max(0, Math.min(255, r * (1 + f)))
      img.data[i * 4 + 1] = Math.max(0, Math.min(255, g * (1 + f)))
      img.data[i * 4 + 2] = Math.max(0, Math.min(255, b * (1 + f)))
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    // Прожилки: рисуем трижды со сдвигом на размер плитки, чтобы край совпадал.
    const strokes = (fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { ctx.save(); ctx.translate(dx, dy); fn(); ctx.restore() } }
    const r2 = rng(hashStr(name + 'v'))
    const lines = []
    if (m.veins === 'fiber') for (let i = 0; i < 70; i++) lines.push({ x: r2() * S, y: r2() * S, a: r2() * Math.PI, l: 6 + r2() * 18, w: 0.6, c: rgba(m.dark, 0.25) })
    if (m.veins === 'scratch') for (let i = 0; i < 40; i++) lines.push({ x: r2() * S, y: r2() * S, a: r2() * Math.PI, l: 10 + r2() * 40, w: 0.7, c: rgba(r2() < 0.5 ? m.light : m.dark, 0.35) })
    if (m.veins === 'grain') for (let i = 0; i < 26; i++) lines.push({ x: 0, y: r2() * S, a: (r2() - 0.5) * 0.05, l: S, w: 1 + r2() * 1.5, c: rgba(m.dark, 0.35), wave: 2 + r2() * 3 })
    if (m.veins === 'cracks') for (let i = 0; i < 14; i++) lines.push({ x: r2() * S, y: r2() * S, a: r2() * Math.PI * 2, l: 20 + r2() * 50, w: 1, c: rgba(m.edge, 0.45), crack: true })
    if (m.veins === 'weave') for (let i = 0; i < S; i += 4) { lines.push({ x: 0, y: i, a: 0, l: S, w: 1, c: rgba(m.dark, 0.18) }); lines.push({ x: i, y: 0, a: Math.PI / 2, l: S, w: 1, c: rgba(m.dark, 0.12) }) }
    strokes(() => {
      for (const ln of lines) {
        ctx.strokeStyle = ln.c; ctx.lineWidth = ln.w; ctx.beginPath(); ctx.moveTo(ln.x, ln.y)
        if (ln.wave) { for (let x = 0; x <= ln.l; x += 8) ctx.lineTo(ln.x + x, ln.y + Math.sin(x / 40 * ln.wave) * 3) }
        else if (ln.crack) { let x = ln.x, y = ln.y, a = ln.a; for (let k = 0; k < 6; k++) { a += (r2() - 0.5) * 1.2; x += Math.cos(a) * ln.l / 6; y += Math.sin(a) * ln.l / 6; ctx.lineTo(x, y) } }
        else ctx.lineTo(ln.x + Math.cos(ln.a) * ln.l, ln.y + Math.sin(ln.a) * ln.l)
        ctx.stroke()
      }
      if (m.veins === 'pores') { ctx.fillStyle = rgba(m.dark, 0.35); for (let i = 0; i < 400; i++) { ctx.beginPath(); ctx.arc(r2() * S, r2() * S, 0.6 + r2() * 0.8, 0, 7); ctx.fill() } }
    })
    matCache.set(name, c)
    return c
  }

  /** Поиск предметов на листе: маска непрозрачного (или не похожего на фон) и связные области. (и для листов зданий look2d-iso.js: Golem.ui2d.findBlobs). */
  function findBlobs(img, p) {
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height
    const k = Math.min(1, 320 / Math.max(W0, H0)), w = Math.max(8, Math.round(W0 * k)), h = Math.max(8, Math.round(H0 * k))
    const c = canvas(w, h), ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    // фон: прозрачность, а если её нет — цвет углов
    let transparent = false
    for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 200) { transparent = true; break }
    const corner = [0, w - 1, (h - 1) * w, h * w - 1].map(i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]])
    const bgc = corner.reduce((a, b) => [a[0] + b[0] / 4, a[1] + b[1] / 4, a[2] + b[2] / 4], [0, 0, 0])
    const tol = p.tolerance || 38
    const on = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) {
      if (transparent) on[i] = d[i * 4 + 3] > 40 ? 1 : 0
      else on[i] = Math.abs(d[i * 4] - bgc[0]) + Math.abs(d[i * 4 + 1] - bgc[1]) + Math.abs(d[i * 4 + 2] - bgc[2]) > tol ? 1 : 0
    }
    // склеиваем щели внутри предмета (расширение маски на 2 px)
    const grow = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!on[y * w + x]) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) grow[Y * w + X] = 1 }
    }
    const seen = new Int32Array(w * h).fill(-1), boxes = []
    for (let s = 0; s < w * h; s++) {
      if (!grow[s] || seen[s] >= 0) continue
      let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0
      const st = [s]; seen[s] = boxes.length
      while (st.length) {
        const i = st.pop(), x = i % w, y = (i - x) / w
        if (on[i]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
        if (x > 0 && grow[i - 1] && seen[i - 1] < 0) { seen[i - 1] = boxes.length; st.push(i - 1) }
        if (x < w - 1 && grow[i + 1] && seen[i + 1] < 0) { seen[i + 1] = boxes.length; st.push(i + 1) }
        if (y > 0 && grow[i - w] && seen[i - w] < 0) { seen[i - w] = boxes.length; st.push(i - w) }
        if (y < h - 1 && grow[i + w] && seen[i + w] < 0) { seen[i + w] = boxes.length; st.push(i + w) }
      }
      boxes.push({ x0, y0, x1, y1, n })
    }
    // крошки (подписи, пыль) отбрасываем: меньше 15 % медианы площади
    const areas = boxes.map(b => (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1)).sort((a, b) => a - b)
    const med = areas[Math.floor(areas.length / 2)] || 0
    let big = boxes.filter(b => (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) >= med * 0.15 && b.n > 12)
    // слипшиеся соседи (предметы стоят почти вплотную): широкую находку режем по пустым столбцам
    const ws = big.map(b => b.x1 - b.x0 + 1).sort((a, b) => a - b), medW = ws[Math.floor(ws.length / 2)] || 0
    big = big.flatMap(b => {
      if (!medW || b.x1 - b.x0 + 1 < medW * 1.7) return [b]
      const parts = []; let start = -1
      for (let x = b.x0; x <= b.x1 + 1; x++) {
        let filled = false
        if (x <= b.x1) for (let y = b.y0; y <= b.y1; y++) if (on[y * w + x]) { filled = true; break }
        if (filled && start < 0) start = x
        if (!filled && start >= 0) {
          let y0 = b.y1, y1 = b.y0, n = 0
          for (let y = b.y0; y <= b.y1; y++) for (let xx = start; xx < x; xx++) if (on[y * w + xx]) { n++; if (y < y0) y0 = y; if (y > y1) y1 = y }
          parts.push({ x0: start, x1: x - 1, y0, y1, n }); start = -1
        }
      }
      const ok = parts.filter(q => q.x1 - q.x0 + 1 >= medW * 0.3)
      return ok.length > 1 ? ok : [b]
    })
    if (p.max) big = big.sort((a, b) => b.n - a.n).slice(0, p.max)
    // порядок чтения: ряды по центру, в ряду слева направо
    const hs = big.map(b => b.y1 - b.y0 + 1).sort((a, b) => a - b), rowH = (hs[Math.floor(hs.length / 2)] || 10) * 0.6
    big.sort((a, b) => ((a.y0 + a.y1) / 2) - ((b.y0 + b.y1) / 2))
    const rows = []
    for (const b of big) { const cy = (b.y0 + b.y1) / 2, r = rows.find(r => Math.abs(r.cy - cy) < rowH); if (r) { r.list.push(b); r.cy = (r.cy * (r.list.length - 1) + cy) / r.list.length } else rows.push({ cy, list: [b] }) }
    const ordered = []
    rows.sort((a, b) => a.cy - b.cy).forEach(r => r.list.sort((a, b) => a.x0 - b.x0).forEach(b => ordered.push(b)))
    const m = 2 // запас по краю, px исходника
    return ordered.map(b => {
      const x = Math.max(0, Math.floor(b.x0 / k) - m), y = Math.max(0, Math.floor(b.y0 / k) - m)
      return { x, y, w: Math.min(W0 - x, Math.ceil((b.x1 + 1) / k) + m - x), h: Math.min(H0 - y, Math.ceil((b.y1 + 1) / k) + m - y) }
    })
  }

  // ── сцена ────────────────────────────────────────────────────────────
  /**
   * Golem.ui2d(scene, { skin, materials, font, scale }) → U.
   * materials: { parchment: 'assets/textures/x_basecolor.jpg', ... } — сгенерированные бесшовные
   * текстуры (ключ = путь, загружены в preload через Golem.ui2d.load); без них материал рисуется кодом.
   * scale: во сколько раз чётче рисовать текстуры (по умолчанию 2, на слабом телефоне 1).
   */
  function ui2d(scene, o) {
    o = o || {}
    const skin = Object.assign({}, SKINS[o.skin] || SKINS.survival, o.parts || {})
    const font = o.font || skin.font
    const RES = Math.max(1, Math.min(3, o.scale || 2))
    const own = Object.assign({}, o.materials || {})
    const icons = new Map() // имя → { key, frame }
    const tex = scene.textures
    watchScene(scene, icons)

    /** Источник плитки материала: своя текстура (картинка) или холст кода. */
    function matSource(name) {
      const path = own[name]
      if (path && tex.exists(path)) { try { return { img: tex.get(path).getSourceImage(), gen: true } } catch (e) { warn('material ' + name, e) } }
      return { img: drawMaterial(name), gen: false }
    }
    function pattern(ctx, name, zoom) {
      const src = matSource(name)
      const p = ctx.createPattern(src.img, 'repeat')
      // Сгенерированная текстура 1024 px: уменьшаем, чтобы зерно было в масштабе интерфейса.
      const k = (src.gen ? 0.35 : 1) * (zoom || 1) * RES
      if (p && p.setTransform && root.DOMMatrix) p.setTransform(new root.DOMMatrix().scale(k, k))
      return p
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r)
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h)
      ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath()
    }
    /** Рваный край (пергамент): неровный контур. */
    function tornRect(ctx, x, y, w, h, seed) {
      const r = rng(seed), j = Math.max(1.5, Math.min(w, h) * 0.012) * RES, step = 9 * RES
      ctx.beginPath(); ctx.moveTo(x, y)
      for (let t = step; t < w; t += step) ctx.lineTo(x + t, y + (r() - 0.3) * j)
      for (let t = 0; t < h; t += step) ctx.lineTo(x + w - (r() - 0.3) * j, y + t)
      for (let t = w; t > 0; t -= step) ctx.lineTo(x + t, y + h - (r() - 0.3) * j)
      for (let t = h; t > 0; t -= step) ctx.lineTo(x + (r() - 0.3) * j, y + t)
      ctx.closePath()
    }

    /** Холст панели: тень, материал, выгорание краёв, фаска, рамка с заклёпками. */
    function drawPanel(w, h, p) {
      const pad = (p.shadow === false ? 2 : 10) * RES
      const W = w * RES, H = h * RES, c = canvas(W + pad * 2, H + pad * 2), ctx = c.getContext('2d')
      const m = MATS[p.mat] || MATS.parchment
      const fr = p.frame && p.frame !== 'none' ? (MATS[p.frame] ? p.frame : 'metal') : null
      const ft = fr ? (p.frameWidth || Math.max(6, Math.min(16, Math.min(w, h) * 0.06))) * RES : 0
      const rad = (p.radius != null ? p.radius : fr ? 6 : 4) * RES
      const torn = p.torn != null ? p.torn : (p.mat === 'parchment' && !fr)
      const seed = hashStr(p.mat + w + 'x' + h)
      ctx.translate(pad, pad)
      const shape = (inset) => (torn && !inset ? tornRect(ctx, 0, 0, W, H, seed) : roundRect(ctx, inset || 0, inset || 0, W - 2 * (inset || 0), H - 2 * (inset || 0), Math.max(1, rad - (inset || 0) * 0.5)))
      // тень
      if (p.shadow !== false) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 8 * RES; ctx.shadowOffsetY = 3 * RES; shape(0); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore() }
      // рамка
      if (fr) {
        shape(0); ctx.fillStyle = pattern(ctx, fr, 0.8); ctx.fill()
        const fm = MATS[fr]
        // объём рамки: свет сверху слева, тень снизу справа
        const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, rgba(fm.light, 0.45)); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)')
        shape(0); ctx.fillStyle = g; ctx.fill()
        ctx.lineWidth = 1.5 * RES; ctx.strokeStyle = rgba(fm.edge, 0.9); shape(0.75 * RES); ctx.stroke()
      }
      // поле
      ctx.save(); shape(ft); ctx.clip()
      ctx.fillStyle = pattern(ctx, p.mat); ctx.fillRect(0, 0, W, H)
      if (p.tint != null) { ctx.fillStyle = rgba(p.tint, 0.25); ctx.fillRect(0, 0, W, H) }
      // выгорание и грязь к краям
      const burn = p.mat === 'parchment' ? 0.55 : 0.4
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.6)
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, rgba(m.edge, burn)); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H)
      // внутренняя тень под рамкой
      if (fr) { ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 7 * RES; ctx.lineWidth = 4 * RES; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; shape(ft - 2 * RES); ctx.stroke(); ctx.shadowBlur = 0 }
      else {
        // фаска без рамки
        ctx.lineWidth = 2 * RES; ctx.strokeStyle = rgba(m.light, 0.5); ctx.beginPath(); ctx.moveTo(rad, RES); ctx.lineTo(W - rad, RES); ctx.moveTo(RES, rad); ctx.lineTo(RES, H - rad); ctx.stroke()
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.moveTo(rad, H - RES); ctx.lineTo(W - rad, H - RES); ctx.moveTo(W - RES, rad); ctx.lineTo(W - RES, H - rad); ctx.stroke()
      }
      if (p.stitch) { ctx.setLineDash([5 * RES, 4 * RES]); ctx.lineWidth = 1.2 * RES; ctx.strokeStyle = rgba(m.light, 0.55); shape(ft + 5 * RES); ctx.stroke(); ctx.setLineDash([]) }
      if (p.inset) { ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 9 * RES; ctx.lineWidth = 8 * RES; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; shape(ft - 3 * RES); ctx.stroke(); ctx.shadowBlur = 0 }
      ctx.restore()
      // заклёпки по углам (и по длинным сторонам)
      if (fr && p.rivets !== false && Math.min(w, h) >= 48) {
        const rr = Math.max(2.2, ft / RES * 0.28) * RES, off = ft / 2
        const pts = [[off, off], [W - off, off], [off, H - off], [W - off, H - off]]
        const every = 180 * RES
        for (let x = off + every; x < W - off - every * 0.5; x += every) { pts.push([x, off], [x, H - off]) }
        for (let y = off + every; y < H - off - every * 0.5; y += every) { pts.push([off, y], [W - off, y]) }
        for (const [x, y] of pts) {
          const g = ctx.createRadialGradient(x - rr * 0.35, y - rr * 0.35, rr * 0.1, x, y, rr)
          g.addColorStop(0, '#d8d2c2'); g.addColorStop(0.5, '#6d6a62'); g.addColorStop(1, '#1d1c1a')
          ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(x + RES, y + RES, rr, 0, 7); ctx.fill()
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill()
        }
      }
      return { canvas: c, pad }
    }

    const paints = new Map(), fits = new Map()
    // Panels, buttons and cells of this scene: a text asks what material lies under it.
    let plates = []
    function plate(o, mat, w, h) {
      if (plates.length > 400) plates = plates.filter((x) => x.o.active)
      plates.push({ o, mat, w, h })
      return o
    }
    function under(x, y) {
      for (let i = plates.length - 1; i >= 0; i--) {
        const q = plates[i]
        if (q.o.active && q.o.scene && Math.abs(x - q.o.x) <= q.w / 2 && Math.abs(y - q.o.y) <= q.h / 2) return q.mat
      }
      return null
    }
    function texKey(kind, w, h, p) { return 'ui2d_' + kind + '_' + Math.round(w) + 'x' + Math.round(h) + '_' + hashStr(JSON.stringify(p) + '|' + JSON.stringify(own)).toString(36) }
    function panelTexture(w, h, p) {
      const key = texKey('panel', w, h, p)
      if (!tex.exists(key)) {
        const d = drawPanel(w, h, p)
        tex.addImage(key, d.canvas) // addCanvas would read every pixel back
        tex.get(key).__pad = d.pad
      }
      return key
    }
    function placeTex(x, y, w, h, key) {
      const pad = (tex.get(key).__pad || 0) / RES
      // a window is not a thing of the world: no lamps on it and no relief map of it (that map froze every first opening)
      return scene.add.image(x, y, key).setDisplaySize(w + pad * 2, h + pad * 2).setData('noLight', true)
    }

    /** Окно или плашка: { mat, frame, torn, stitch, inset, shadow, radius, tint, frameWidth, depth }. */
    function panel(x, y, w, h, p) {
      p = Object.assign({ mat: skin.panel, frame: skin.frame }, p || {})
      const img = placeTex(x, y, w, h, panelTexture(w, h, cleanOpts(p)))
      if (p.depth != null) img.setDepth(p.depth)
      img.__ui = 'panel'
      img.__mat = p.mat
      // another size later: the panel is drawn again, not stretched
      img.resize = (w2, h2) => {
        const key = panelTexture(w2, h2, cleanOpts(p)), pad = (tex.get(key).__pad || 0) / RES, at = plates.find((q) => q.o === img)
        img.setTexture(key).setDisplaySize(w2 + pad * 2, h2 + pad * 2)
        if (at) { at.w = w2; at.h = h2 }
        return field(img, w2, h2, p)
      }
      return field(plate(img, p.mat, w, h), w, h, p)
    }
    /** Frame width of a panel, the same rule as in drawPanel. */
    const frameOf = (w, h, p) => (p.frame && p.frame !== 'none' ? p.frameWidth || Math.max(6, Math.min(16, Math.min(w, h) * 0.06)) : 2)
    /** The field inside the frame, where words and things may stand: { x, y, w, h } in the units of the game. */
    function field(img, w, h, p) {
      const m = frameOf(w, h, p) + (p.gap != null ? p.gap : Math.min(6, Math.min(w, h) * 0.05))
      img.__in = { w: Math.max(4, w - 2 * m), h: Math.max(4, h - 2 * m), edge: frameOf(w, h, p), W: w, H: h }
      img.inner = () => ({ x: img.x - img.__in.w / 2, y: img.y - img.__in.h / 2, w: img.__in.w, h: img.__in.h })
      return img
    }
    function cleanOpts(p) { const out = {}; for (const k of ['mat', 'frame', 'torn', 'stitch', 'inset', 'shadow', 'radius', 'tint', 'frameWidth', 'rivets']) if (p[k] !== undefined) out[k] = p[k]; return out }

    /**
     * Paint of the letters: the colour with the grain of the material under it, worn here and there, so the words look
     * made on the panel and not laid over the picture. One small tile per material and colour.
     */
    function paint(mat, color) {
      const id = 'p_' + mat + '_' + color
      if (paints.has(id)) return paints.get(id)
      const m = MATS[mat] || MATS.leather, S = 96, dark = mat === 'parchment'
      const c = canvas(S, S), ctx = c.getContext('2d'), rand = rng(hashStr(id))
      const big = fbm(S, rand, 4), fine = valueNoise(S, 48, rand), base = rgb(color), under = rgb(dark ? m.base : m.dark), img = ctx.createImageData(S, S)
      for (let i = 0; i < S * S; i++) {
        const worn = Math.max(0, Math.min(1, (big[i] - 0.56) * 4)) * (dark ? 0.2 : 0.4) + (fine[i] > 0.86 ? 0.2 : 0), lit = 1 + (fine[i] - 0.5) * 0.16
        for (let q = 0; q < 3; q++) img.data[i * 4 + q] = Math.max(0, Math.min(255, (base[q] + (under[q] - base[q]) * worn) * lit))
        img.data[i * 4 + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
      const p = ctx.createPattern(c, 'repeat')
      if (p && p.setTransform && root.DOMMatrix) p.setTransform(new root.DOMMatrix().scale(0.5, 0.5))
      paints.set(id, p)
      return p
    }
    /** A bright screen colour as an old paint: a part of the bone colour of the skin goes into it. */
    const aged = (color) => mixc(color, 0xd9bf8e, 0.28)
    const DARK_ON = { parchment: 1 }
    const lum = (color) => { const [r, g, b] = rgb(color); return r * 0.3 + g * 0.59 + b * 0.11 }
    /** The colour that can be read on this material: light words become ink on paper, dark ones become bone on leather. */
    const readable = (color, ink) => (ink ? (lum(color) > 60 ? mixc(mixc(0x000000, color, 70 / lum(color)), 0x2a1406, 0.55) : color) : lum(color) < 95 ? mixc(color, 0xead9b4, 0.75) : lum(color) < 150 ? mixc(color, 0xead9b4, 0.45) : aged(color))

    /**
     * Надпись в стиле материала под ней. p.on: 'auto' (материал плашки, на которой стоит надпись) или имя
     * материала ('leather', 'wood', 'metal', 'parchment' ...): краска
     * с его зерном, тонкий тёмный край вместо толстой обводки. tone: 'ink' (тёмная на светлом) или 'light'.
     * p.w и p.h: поле, в которое надпись обязана войти: строки переносятся, буквы уменьшаются до p.min.
     */
    function text(x, y, str, size, p) { return hold(() => words(x, y, str, size, p || {})) }
    function words(x, y, str, size, p) {
      const on = p.on === 'auto' ? under(x, y) || skin.button : p.on || null, ink = on ? !!DARK_ON[on] : p.tone === 'ink', light = !ink, px = size || 18
      const m = MATS[on] || MATS.leather
      const color = p.color != null ? (on ? readable(p.color, ink) : p.color) : on && light ? 0xead9b4 : light ? 0xf1e3c2 : 0x3b2a18
      const t = scene.add.text(x, y, String(str), {
        fontFamily: p.font || font, fontSize: px + 'px', fontStyle: p.bold === false ? 'normal' : 'bold',
        color: hex(color),
        stroke: on ? (light ? rgba(m.edge, 0.92) : 'rgba(255,240,210,0.22)') : light ? '#1a120b' : 'rgba(255,240,210,0.35)',
        strokeThickness: on ? (light ? Math.max(1.6, px / 8) : 1) : light ? Math.max(2, Math.round(px / 7)) : 1,
        align: p.align || 'center', wordWrap: p.wrap || p.w ? { width: p.wrap || p.w } : undefined,
      }).setOrigin(p.originX != null ? p.originX : 0.5, p.originY != null ? p.originY : 0.5)
      if (on) {
        try { t.setFill(paint(on, color)) } catch (e) { warn('paint', e) }
        if (light) t.setShadow(0, 1.4, 'rgba(0,0,0,0.8)', 0, true, false)
        else t.setShadow(0, 0.8, 'rgba(255,244,214,0.35)', 0, false, true)
        t.setData('noLight', true)
      } else if (light) t.setShadow(0, 2, 'rgba(0,0,0,0.7)', 3, true, true)
      if (p.lineSpacing != null) t.setLineSpacing(p.lineSpacing)
      if (p.depth != null) t.setDepth(p.depth)
      if (p.w || p.h) fit(t, p.w, p.h, p.min)
      return t
    }
    /** Put the words into w x h: first the wrap, then smaller letters, down to min (7). */
    function fit(t, w, h, min) {
      return hold(() => {
        let px = parseFloat(t.style.fontSize) || 14
        const low = Math.min(px, min || 7), id = [t.text, px, w, h, low, t.style.wordWrapWidth, t.style.fontFamily, t.style.fontStyle].join('|')
        if (fits.has(id)) { if (fits.get(id) !== px) t.setFontSize(fits.get(id)); return t }
        for (let i = 0; i < 24 && px > low && ((w && t.width > w + 1) || (h && t.height > h + 1)); i++) { px = Math.max(low, px - 0.5); t.setFontSize(px) }
        if (fits.size > 600) fits.clear()
        fits.set(id, px)
        return t
      })
    }
    /**
     * Words inside a panel: U.write(panel, 'Enemies: 2', { size, align: 'left' | 'center' | 'right', valign: 'top' | 'middle' | 'bottom',
     * color, box: { x, y, w, h } (a part of the panel: 0..1), min }). They never go over the frame and take the paint of its material.
     */
    function write(box, str, p) {
      p = p || {}
      const f = box.inner ? box.inner() : { x: box.x - box.displayWidth / 2, y: box.y - box.displayHeight / 2, w: box.displayWidth, h: box.displayHeight }
      const q = p.box || { x: 0, y: 0, w: 1, h: 1 }, X = f.x + f.w * q.x, Y = f.y + f.h * q.y, w = f.w * q.w, h = f.h * q.h
      const ox = p.align === 'left' ? 0 : p.align === 'right' ? 1 : 0.5, oy = p.valign === 'top' ? 0 : p.valign === 'bottom' ? 1 : 0.5
      return text(X + w * ox, Y + h * oy, str, p.size || 14, Object.assign({ on: box.__mat || skin.panel }, p, { w, h, originX: ox, originY: oy, depth: p.depth != null ? p.depth : box.depth || undefined }))
    }

    /**
     * Кнопка: контейнер с плашкой и надписью; наведение светлее, нажатие вдавливает.
     * p: { mat, frame, size (шрифта), icon (имя иконки или эмодзи слева), disabled, depth }.
     */
    function button(x, y, w, h, label, onClick, p) {
      p = Object.assign({ mat: skin.button, frame: 'none' }, p || {})
      const key = panelTexture(w, h, cleanOpts(Object.assign({ radius: 6, stitch: p.mat === 'leather' }, p)))
      const bg = placeTex(0, 0, w, h, key)
      const parts = [bg]
      let tx = 0
      if (p.icon) { const ic = iconImage(-w / 2 + h * 0.55, 0, p.icon, h * 0.62); parts.push(ic); tx = h * 0.3 }
      const m = MATS[p.mat] || MATS.leather
      const t = text(tx, 0, label, p.size || Math.min(22, h * 0.42), { on: m === MATS[p.mat] ? p.mat : 'leather', color: p.color, w: w - 14 - tx * 2, h: h - 6 })
      parts.push(t)
      const box = scene.add.container(x, y, parts).setSize(w, h)
      if (p.depth != null) box.setDepth(p.depth)
      const set = (s) => { bg.setTint(s === 'over' ? 0xfff2d8 : s === 'down' ? 0xbfb3a0 : s === 'off' ? 0x7a7470 : 0xffffff); box.setScale(s === 'down' ? 0.97 : 1) }
      if (!p.disabled) {
        box.setInteractive({ useHandCursor: true })
        box.on('pointerover', () => set('over')); box.on('pointerout', () => set('up'))
        box.on('pointerdown', () => set('down'))
        box.on('pointerup', () => { set('over'); try { onClick && onClick() } catch (e) { warn('button', e) } })
      } else set('off')
      box.label = t
      const px0 = parseFloat(t.style.fontSize)
      box.setLabel = (s) => { if (t.text !== String(s)) hold(() => { t.setFontSize(px0); t.setText(String(s)); fit(t, w - 14 - tx * 2, h - 6) }); return box }
      box.__ui = 'button'
      return plate(box, p.mat, w, h)
    }

    /** Вкладка сбоку или сверху: активная светлее и выдвинута. */
    function tab(x, y, w, h, label, active, onClick, p) {
      p = Object.assign({ mat: active ? skin.panel : skin.tab }, p || {})
      const b = button(x + (active && p.side === 'left' ? 6 : 0), y, w, h, label, onClick, Object.assign({}, p, { frame: 'none' }))
      if (!active) b.list[0].setTint(0xc8bca8)
      return b
    }

    /**
     * Ячейка инвентаря: вдавленная клетка; icon — имя из U.icons, ключ текстуры или эмодзи.
     * p: { icon, count, selected, mat, onClick, wear (0..1 полоска износа), depth }.
     */
    function slot(x, y, size, p) {
      p = p || {}
      const key = panelTexture(size, size, { mat: p.mat || skin.slot, frame: 'none', inset: true, radius: 3, torn: false, shadow: false })
      const parts = [placeTex(0, 0, size, size, key)]
      if (p.selected) parts.push(scene.add.rectangle(0, 0, size - 2, size - 2).setStrokeStyle(3, skin.glow, 0.95))
      if (p.icon) parts.push(iconImage(0, -size * 0.02, p.icon, size * 0.78))
      if (p.count != null && p.count !== '' && p.count !== 1) parts.push(text(size / 2 - 5, size / 2 - 4, String(p.count), Math.max(11, size * 0.2), { originX: 1, originY: 1 }))
      if (p.wear != null) {
        const ww = size - 10, k = Math.max(0, Math.min(1, p.wear))
        parts.push(scene.add.rectangle(0, size / 2 - 5, ww, 4, 0x000000, 0.6))
        parts.push(scene.add.rectangle(-ww / 2, size / 2 - 5, ww * k, 4, k > 0.5 ? 0x6fbf4a : k > 0.25 ? 0xd9a531 : 0xc0392b).setOrigin(0, 0.5))
      }
      const box = scene.add.container(x, y, parts).setSize(size, size)
      if (p.depth != null) box.setDepth(p.depth)
      if (p.onClick) {
        box.setInteractive({ useHandCursor: true })
        box.on('pointerover', () => parts[0].setTint(0xfff2d8)); box.on('pointerout', () => parts[0].clearTint())
        box.on('pointerup', () => { try { p.onClick() } catch (e) { warn('slot', e) } })
      }
      box.__ui = 'slot'
      return plate(box, p.mat || skin.slot, size, size)
    }

    /** Сетка ячеек: items — массив { icon, count, ... } или null (пусто). Отдаёт контейнер. */
    function grid(x, y, cols, rows, size, items, p) {
      p = p || {}
      const gap = p.gap != null ? p.gap : 4, out = []
      const W = cols * size + (cols - 1) * gap, H = rows * size + (rows - 1) * gap
      for (let i = 0; i < cols * rows; i++) {
        const it = items && items[i]
        const cx = -W / 2 + size / 2 + (i % cols) * (size + gap), cy = -H / 2 + size / 2 + Math.floor(i / cols) * (size + gap)
        out.push(slot(cx, cy, size, Object.assign({}, p.slot || {}, it || {}, it && p.onPick ? { onClick: () => p.onPick(it, i) } : {})))
      }
      const box = scene.add.container(x, y, out).setSize(W, H)
      if (p.depth != null) box.setDepth(p.depth)
      return box
    }

    /** Полоска (здоровье, мана, опыт): желоб и заливка с бликом; set(v, max) обновляет. */
    function bar(x, y, w, h, value, max, p) {
      p = p || {}
      const trough = placeTex(0, 0, w, h, panelTexture(w, h, { mat: skin.bar, frame: 'none', inset: true, radius: Math.min(6, h / 2), shadow: false, torn: false }))
      const color = p.color != null ? p.color : 0xb03028
      const fill = scene.add.rectangle(-w / 2 + 2, 0, 0, h - 4, color).setOrigin(0, 0.5)
      const shine = scene.add.rectangle(-w / 2 + 2, -h / 4, 0, Math.max(1, h / 4), 0xffffff, 0.22).setOrigin(0, 0.5)
      const label = p.text === false ? null : text(0, 0, '', Math.max(10, h * 0.72), {})
      const parts = [trough, fill, shine]
      if (p.label) parts.push(text(-w / 2 - 4, 0, p.label, Math.max(12, h * 0.9), { originX: 1 }))
      if (label) parts.push(label)
      const box = scene.add.container(x, y, parts).setSize(w, h)
      if (p.depth != null) box.setDepth(p.depth)
      box.set = (v, m) => {
        const mm = m != null ? m : max, k = mm > 0 ? Math.max(0, Math.min(1, v / mm)) : 0
        fill.width = (w - 4) * k; shine.width = (w - 4) * k
        fill.setFillStyle(mixc(color, 0x000000, k < 0.25 ? 0.25 : 0))
        if (label) label.setText(p.format ? p.format(v, mm) : Math.round(v) + ' / ' + Math.round(mm))
        return box
      }
      return box.set(value, max)
    }

    /** Подложка во весь экран (затемнение за окном), по клику закрывает. */
    function shade(alpha, onClick, depth) {
      const cam = scene.cameras.main
      const r = scene.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, alpha == null ? 0.55 : alpha).setScrollFactor(0)
      if (depth != null) r.setDepth(depth)
      r.setInteractive(); if (onClick) r.on('pointerup', onClick)
      return r
    }

    // ── иконки ─────────────────────────────────────────────────────────
    /**
     * Нарезать лист иконок (картинка на прозрачном или ровном фоне, предметы стоят отдельно):
     * находит каждый предмет и отдаёт имена кадров. names — по порядку чтения (ряды сверху вниз,
     * в ряду слева направо); лишние кадры получают имена key#N. Повторный вызов того же листа
     * отдаёт уже нарезанное.
     */
    function iconsFrom(key, names, p) {
      p = p || {}
      if (!tex.exists(key)) { warn('icons', 'нет текстуры ' + key + ': загрузите её в preload (Golem.ui2d.load)'); return [] }
      const t = tex.get(key)
      if (t.__ui2dBoxes) return bindNames(key, t.__ui2dBoxes, names)
      let boxes = []
      try { boxes = findBlobs(t.getSourceImage(), p) } catch (e) { warn('icons ' + key, e) }
      boxes.forEach((b, i) => { try { t.add('i' + i, 0, b.x, b.y, b.w, b.h) } catch (e) { warn('frame', e) } })
      t.__ui2dBoxes = boxes
      return bindNames(key, boxes, names)
    }
    function bindNames(key, boxes, names) {
      const out = []
      boxes.forEach((b, i) => {
        const name = (names && names[i]) || key + '#' + i
        icons.set(name, { key, frame: 'i' + i })
        out.push(name)
      })
      return out
    }
    /** Картинка иконки по имени (U.icons), ключу текстуры или эмодзи, вписанная в size. */
    function iconImage(x, y, icon, size) {
      const ref = icons.get(icon)
      let img
      if (ref) img = scene.add.image(x, y, ref.key, ref.frame)
      else if (typeof icon === 'string' && tex.exists(icon)) img = scene.add.image(x, y, icon)
      else return scene.add.text(x, y, String(icon), { fontSize: Math.round(size * 0.8) + 'px' }).setOrigin(0.5)
      const k = size / Math.max(img.width, img.height)
      return img.setScale(k)
    }
    function hasIcon(name) { return icons.has(name) }

    /** Своя текстура материала после загрузки (например, после «Поставь в игру»). */
    function material(name, path) { own[name] = path; return U }

    const U = { panel, button, tab, slot, grid, bar, text, write, fit, shade, icons: iconsFrom, icon: iconImage, hasIcon, material, skin, mats: MATS, font }
    return U
  }

  /** В preload(): загрузить материалы и листы иконок (ключ = путь). */
  ui2d.load = function load(scene, o) {
    o = o || {}
    const paths = [].concat(Object.values(o.materials || {}), o.icons || [])
    for (const p of paths) if (p && !scene.textures.exists(p)) scene.load.image(p, p)
    // the font is ready before the first word is drawn
    try { if (o.font !== false && FONT.url && scene.load.font && !(doc.fonts && [...doc.fonts].some((x) => /GolemLora/.test(x.family)))) scene.load.font(FONT.name, FONT.url, 'woff2') } catch (e) { warn('font', e) }
  }
  ui2d.MATS = MATS
  ui2d.SKINS = SKINS
  /**
   * Экраны игры для самопроверки вида: { inventory: () => открыть, market: () => ... }. После
   * автопрохода бот открывает каждый, набор проверяет окна, ячейки и иконки, итог идёт в run_game.
   */
  ui2d.screens = function screens(map) { UIA.screens = map && typeof map === 'object' ? map : null; return ui2d }
  /** Проверить вид сейчас (для своих проверок): строки замечаний. */
  ui2d.audit = function audit(label, max) { UIA.max = max || 0; auditAll(label || UIA.label); const r = uiReport(); UIA.max = 0; return r }
  /** Холст материала кодом без Phaser (для проверок и своих рисунков). */
  ui2d.material = drawMaterial
  /** Предметы на листе картинок: рамки { x, y, w, h } в порядке чтения (листы зданий look2d-iso.js). */
  ui2d.findBlobs = findBlobs
  G.ui2d = ui2d
})(typeof window !== 'undefined' ? window : globalThis)
