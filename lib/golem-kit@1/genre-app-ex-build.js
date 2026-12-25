// Building exercises of the game-like app engine (genre-app): build (letter tiles into cells, hint, shuffle,
// erase, keyboard on PC) and order (tap to place; list, numbered steps or a layer schema). Input is locked
// while a tile flies so fast taps never read a missing tile (section 17).
import { register, shuffled, upper } from './genre-app-steps.js'
import { esc } from './genre-app-art-places.js'
import { picHtml, icon } from './genre-app-art-items.js'
import { mix } from './genre-app-look.js'


// ---------- build ----------

function buildHtml(ctx, step, letters, bank) {
  let k = 0
  const slots = [...step.a].map((ch) => (ch === ' ' ? '<i class="ga-slot-gap"></i>' : '<button type="button" class="ga-slot" data-slot="' + k++ + '" aria-label="' + (k) + '"></button>')).join('')
  const tiles = bank.map((b, i) => '<button type="button" class="ga-tilekey" data-bot="tile" data-t="' + i + '">' + esc(b) + '</button>').join('')
  const tool = (name, ico) => '<button type="button" class="ga-iconbtn" data-tool="' + name + '" aria-label="' + esc(ctx.t(name)) + '">' + icon(ico) + '</button>'
  return (step.pic ? '<div class="ga-qpic">' + picHtml(step.pic) + '</div>' : '') + '<div class="ga-slots" data-ga="slots" style="--n:' + step.a.length + '">' + slots + '</div>' +
    '<div class="ga-bank" data-ga="bank">' + tiles + '</div><div class="ga-tools">' + tool('hint', 'bulb') + tool('shuffle', 'shuffle') + tool('erase', 'erase') + '</div>'
}
function makeBuild(ctx, step) {
  const letters = [...step.a.replace(/\s/g, '')]
  let bank = shuffled(ctx.rng, letters)
  if (bank.join('') === letters.join('') && letters.length > 1) bank = bank.slice(1).concat(bank[0])
  ctx.area.innerHTML = buildHtml(ctx, step, letters, bank)
  const slots = [...ctx.area.querySelectorAll('.ga-slot')]
  const S = { fill: letters.map(() => -1), done: false, busy: false, bank }
  const tiles = () => [...ctx.area.querySelectorAll('[data-bot="tile"]')]
  const draw = () => {
    slots.forEach((s, i) => { const t = S.fill[i]; s.textContent = t >= 0 ? S.bank[t] : ''; s.classList.toggle('is-full', t >= 0) })
    tiles().forEach((b, i) => b.classList.toggle('is-used', S.fill.includes(i)))
    ctx.ready(S.fill.every((t) => t >= 0))
  }
  const put = (t) => {
    if (S.done || S.busy || t < 0 || S.fill.includes(t)) return false
    const free = S.fill.indexOf(-1)
    if (free < 0) return false
    S.busy = true
    S.fill = S.fill.map((x, i) => (i === free ? t : x))
    ctx.sound.pop(); draw()
    setTimeout(() => { S.busy = false }, ctx.fast ? 0 : 180)
    return true
  }
  const take = (i) => { if (S.done || S.fill[i] < 0) return; S.fill = S.fill.map((x, k) => (k === i ? -1 : x)); ctx.sound.tap(); draw() }
  const erase = () => { const last = S.fill.map((t) => t >= 0).lastIndexOf(true); if (last >= 0) take(last) }
  const tileFor = (ch) => S.bank.findIndex((b, i) => b === ch && !S.fill.includes(i))
  const hint = () => { if (S.done) return; const i = S.fill.indexOf(-1); if (i < 0) return; S.fill = S.fill.map((t, k) => (k >= i ? -1 : t)); put(tileFor(letters[i])) }
  const reshuffle = () => {
    if (S.done) return
    const order = shuffled(ctx.rng, S.bank.map((b, i) => i))
    S.bank = order.map((i) => S.bank[i]); S.fill = S.fill.map((t) => (t >= 0 ? order.indexOf(t) : -1))
    ctx.area.querySelector('[data-ga="bank"]').innerHTML = S.bank.map((b, i) => '<button type="button" class="ga-tilekey" data-bot="tile" data-t="' + i + '">' + esc(b) + '</button>').join('')
    wireTiles(); draw()
  }
  const wireTiles = () => tiles().forEach((b) => b.addEventListener('click', () => put(+b.getAttribute('data-t'))))
  wireTiles()
  slots.forEach((s, i) => s.addEventListener('click', () => take(i)))
  const tools = { hint, shuffle: reshuffle, erase }
  ctx.area.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => tools[b.getAttribute('data-tool')]()))
  return { S, slots, letters, put, erase, tileFor, draw }
}
register('build', {
  make(ctx, step) {
    const B = makeBuild(ctx, step)
    const check = () => {
      if (B.S.done || B.S.fill.includes(-1)) return
      B.S.done = true
      const got = B.S.fill.map((t) => B.S.bank[t])
      const ok = got.join('') === B.letters.join('')
      B.slots.forEach((s, i) => { s.disabled = true; s.classList.add(got[i] === B.letters[i] ? 'is-ok' : 'is-bad') })
      ctx.area.querySelectorAll('.ga-tilekey,[data-tool]').forEach((b) => { b.disabled = true })
      ctx.finish(ok, { right: { text: step.a, pic: step.pic }, why: step.why, el: ctx.area.querySelector('[data-ga="slots"]') })
    }
    return {
      check,
      next(right) {
        if (B.S.done || B.S.busy) return null
        const rev = B.letters.slice().reverse()
        const want = right ? B.letters : rev.join('') !== B.letters.join('') ? rev : B.letters.slice(1).concat(B.letters[0])
        const bad = B.S.fill.findIndex((t, i) => t >= 0 && B.S.bank[t] !== want[i])
        if (bad >= 0) return B.slots[bad]
        const i = B.S.fill.indexOf(-1)
        if (i < 0) return null
        const t = B.tileFor(want[i])
        return t < 0 ? null : ctx.area.querySelector('[data-bot="tile"][data-t="' + t + '"]')
      },
      key(e) {
        if (B.S.done) return false
        if (e.key === 'Backspace') { B.erase(); return true }
        if (e.key.length !== 1) return false
        const t = B.tileFor(upper(e.key, ctx.lang))
        return t >= 0 ? B.put(t) : false
      },
      destroy() { B.S.done = true },
    }
  },
})

// ---------- order ----------

function layersSvg(items, line, look) {
  const n = items.length
  const cols = ['#f6d2bd', '#f29bb5', '#86bdea', '#7fd0ad', '#ffd166', '#a998e4']
  let out = ''
  for (let i = 0; i < n; i++) {
    const r = 190 - i * (150 / n)
    const c = line[i] != null ? cols[i % cols.length] : mix('#e8e3dc', look === 'night' ? '#26224a' : '#ffffff', 0.3)
    out += '<path d="M' + (200 - r) + ' 196 A' + r + ' ' + r + ' 0 0 1 ' + (200 + r) + ' 196Z" fill="' + c + '" stroke="#fff" stroke-width="3"/>'
    out += '<text x="200" y="' + (196 - r + 22) + '" text-anchor="middle" class="ga-layer-t">' + (line[i] != null ? esc(items[line[i]]).slice(0, 26) : i + 1) + '</text>'
  }
  return '<svg viewBox="0 0 400 200" aria-hidden="true">' + out + '</svg>'
}
register('order', {
  make(ctx, step) {
    const idx = shuffled(ctx.rng, step.items.map((x, i) => i))
    if (idx.every((v, i) => v === i)) idx.push(idx.shift())
    const S = { line: [], done: false }
    const scheme = step.look === 'layers'
    const draw = () => {
      ctx.area.innerHTML = (scheme ? '<div class="ga-layers">' + layersSvg(step.items, S.line, ctx.A.theme.look) + '</div>' : '') +
        '<div class="ga-order-line" data-ga="line">' + S.line.map((v, k) => '<button type="button" class="ga-card" data-line="' + k + '"><span class="ga-num">' + (k + 1) + '</span><span>' + esc(step.items[v]) + '</span><span class="ga-mark"></span></button>').join('') + '</div>' +
        '<div class="ga-cards" data-ga="bank">' + idx.filter((v) => !S.line.includes(v)).map((v) => '<button type="button" class="ga-card" data-bot="opt" data-key data-v="' + v + '"><span>' + esc(step.items[v]) + '</span></button>').join('') + '</div>'
      ctx.area.querySelectorAll('[data-bot="opt"]').forEach((b) => b.addEventListener('click', () => { if (S.done) return; S.line = S.line.concat([+b.getAttribute('data-v')]); ctx.sound.pop(); draw() }))
      ctx.area.querySelectorAll('[data-line]').forEach((b) => b.addEventListener('click', () => { if (S.done) return; const k = +b.getAttribute('data-line'); S.line = S.line.filter((x, j) => j !== k); ctx.sound.tap(); draw() }))
      ctx.ready(S.line.length === step.items.length)
    }
    draw()
    const check = () => {
      if (S.done || S.line.length !== step.items.length) return
      S.done = true
      const ok = S.line.every((v, k) => v === k)
      ctx.area.querySelectorAll('[data-line]').forEach((b, k) => { b.disabled = true; b.classList.add(S.line[k] === k ? 'is-ok' : 'is-bad') })
      ctx.finish(ok, { right: { text: step.items.join(' → ') }, why: step.why, el: ctx.area.querySelector('[data-ga="line"]') })
    }
    return {
      check,
      next(right) {
        if (S.done) return null
        const want = step.items.map((x, i) => i)
        if (!right) want.push(want.shift())
        const bad = S.line.findIndex((v, k) => v !== want[k])
        if (bad >= 0) return ctx.area.querySelector('[data-line="' + bad + '"]')
        if (S.line.length >= want.length) return null
        return ctx.area.querySelector('[data-bot="opt"][data-v="' + want[S.line.length] + '"]')
      },
      destroy() { S.done = true },
    }
  },
})
