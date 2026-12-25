// Page parts of the open kit: the skin of the style, Golem.icon (a picture of any word), Golem.hud (counters, time, lives, boss).
import { drawIcon, canvas } from './open-art.js'
import { gap } from './open-cast.js'

const root = globalThis, G = () => root.Golem, doc = root.document
const look = () => (G().looks && G().looks.last) || null
const pal = () => Object.assign({ accent: '#ffb020', ink: '#1d2333', sky: '#7ec8ff', horizon: '#cfe9ff', danger: '#e5484d' }, (look() && look().palette) || {})
export const el = (tag, cls, host, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (host) host.appendChild(e); return e }
export const hex = (n) => (typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : n)
const hud = { playing: true, bars: new Set() }

/** One recipe per look.ui, the same kinds the screens of the kit use. */
export function skin() {
  const p = pal(), ui = (look() && look().ui) || 'round', a = hex(p.accent), ink = hex(p.ink)
  const S = {
    round: { bg: '#fffdf7', fg: ink, bd: '3px solid ' + ink, r: 16, sh: '0 4px 0 ' + ink, card: 'linear-gradient(#ffffff,#fff3d8)', dim: 'rgba(40,20,60,.1)', up: 'none' },
    block: { bg: 'rgba(20,24,34,.92)', fg: '#fff', bd: '3px solid #fff', r: 0, sh: '4px 4px 0 ' + ink, card: 'rgba(30,36,50,.96)', dim: 'rgba(255,255,255,.12)', up: 'uppercase' },
    clean: { bg: 'rgba(255,255,255,.94)', fg: '#23262e', bd: '0 solid transparent', r: 14, sh: '0 6px 18px rgba(20,24,40,.18)', card: '#fff', dim: 'rgba(0,0,0,.06)', up: 'none' },
    glow: { bg: 'rgba(8,6,24,.86)', fg: '#f2ecff', bd: '2px solid ' + a, r: 14, sh: '0 0 14px ' + a + '77', card: 'linear-gradient(180deg,rgba(34,26,70,.96),rgba(12,8,32,.96))', dim: 'rgba(255,255,255,.1)', up: 'uppercase' },
    grim: { bg: 'rgba(14,16,18,.84)', fg: '#efe6cc', bd: '1px solid rgba(214,204,168,.45)', r: 5, sh: '0 8px 24px rgba(0,0,0,.5)', card: 'rgba(22,24,26,.95)', dim: 'rgba(255,255,255,.08)', up: 'uppercase' },
  }
  return Object.assign({ a, ink, danger: hex(p.danger) || '#e5484d', sky: hex(p.sky), horizon: hex(p.horizon || p.sky), font: (look() && look().font) || 'system-ui,sans-serif', ui }, S[ui] || S.round)
}

let cssFor = ''
export function css() {
  const s = skin(), key = [s.ui, s.a, s.ink, s.font].join()
  if (cssFor === key) return s
  cssFor = key
  const t = doc.getElementById('gk-css') || el('style', '', doc.head)
  t.id = 'gk-css'
  const R = s.r + 'px', chip = 'background:' + s.bg + ';color:' + s.fg + ';border:' + s.bd + ';border-radius:' + R + ';box-shadow:' + s.sh, f = 'font-family:' + s.font, up = 'text-transform:' + s.up, out = '0 2px 0 ' + s.ink + ',0 0 8px ' + s.ink
  t.textContent = [
    '.gk-hud{position:fixed;left:0;right:0;top:calc(10px + env(safe-area-inset-top,0px));z-index:9300;display:flex;gap:10px 22px;justify-content:center;flex-wrap:wrap;pointer-events:none;padding:0 66px 0 26px;' + f + '}',
    '.gk-chip{' + chip + ';display:flex;align-items:center;gap:7px;height:36px;box-sizing:border-box;padding:0 13px 0 5px;font-weight:800;font-size:20px;line-height:1;font-variant-numeric:tabular-nums;' + up + '}',
    '.gk-chip>canvas{width:40px;height:40px;margin:-4px 0 -4px -16px;filter:drop-shadow(0 2px 2px rgba(20,10,40,.3))}.gk-chip.gk-up{animation:gkup .28s}@keyframes gkup{40%{transform:scale(1.16)}}',
    '.gk-chip.warn{background:' + s.danger + ';color:#fff;animation:gkw .5s infinite alternate}@keyframes gkw{to{transform:scale(1.07)}}',
    '.gk-pips{display:flex;gap:3px;margin:0 -4px 0 2px}.gk-pips canvas{width:26px;height:26px}.gk-pips .off{filter:grayscale(1) brightness(.75);opacity:.4}',
    '.gk-bar{width:104px;height:14px;border-radius:8px;background:' + s.dim + ';overflow:hidden;position:relative}.gk-bar u{position:absolute;left:0;top:0;bottom:0;border-radius:8px;background:' + s.a + ';transition:width .2s}',
    '.gk-boss{position:fixed;left:50%;transform:translateX(-50%);top:calc(60px + env(safe-area-inset-top,0px));width:min(440px,70vw);z-index:9300;font-weight:800;font-size:17px;color:#fff;text-align:center;text-shadow:' + out + ';pointer-events:none;' + f + '}',
    '.gk-boss i{display:block;height:16px;margin-top:4px;background:rgba(0,0,0,.5);border:' + s.bd + ';border-radius:10px;overflow:hidden}.gk-boss u{display:block;height:100%;background:' + s.danger + ';transition:width .2s}',
    '.gk-ban{position:fixed;left:16px;right:16px;top:30%;z-index:9300;text-align:center;font:900 clamp(30px,6vw,56px)/1.1 ' + s.font + ';color:#fff;text-shadow:0 3px 0 ' + s.ink + ',0 0 14px ' + s.ink + ';pointer-events:none;animation:gkb .3s cubic-bezier(.3,1.7,.5,1);' + up + '}@keyframes gkb{from{transform:scale(.5);opacity:0}}',
    '.gk-toast{position:fixed;left:50%;translate:-50% 0;bottom:20%;z-index:9350;max-width:min(440px,84vw);text-align:center;' + chip + ';padding:10px 18px;font:800 17px/1.3 ' + s.font + ';pointer-events:none;animation:gkb .25s}',
    // screens without a scene: shop, quiz, clicker, stand (open-ui.js)
    '.gk-ui{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;user-select:none;-webkit-user-select:none;color:' + s.fg + ';' + f + '}.gk-bg{position:absolute;inset:0;overflow:hidden}.gk-bg canvas{width:100%;height:100%;display:block;object-fit:cover}',
    '.gk-menu .gk-top,.gk-menu .gk-body,.gk-menu .gk-tabs,.gk-menu .gk-hud,.gk-menu .gk-boss,.gk-menu .gk-ban,.gk-menu .gk-toast{visibility:hidden}',
    '.gk-top{display:flex;align-items:center;flex-wrap:wrap;gap:10px 22px;padding:calc(12px + env(safe-area-inset-top,0px)) 66px 6px 18px;position:relative}.gk-top h1{margin:0;font:900 clamp(20px,3.4vw,28px)/1.1 ' + s.font + ';flex:1;' + up + ';color:#fff;text-shadow:' + out + '}',
    '.gk-body{flex:1;min-height:0;overflow:auto;padding:10px 18px 16px;position:relative;width:100%;max-width:980px;margin:0 auto;box-sizing:border-box}',
    '.gk-tabs{display:flex;gap:6px;justify-content:center;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));position:relative;background:' + s.bg + ';border-top:' + s.bd + '}',
    '.gk-tab{flex:1;max-width:150px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px;border-radius:' + R + ';font:800 13px ' + s.font + ';color:' + s.fg + ';background:none;border:0;opacity:.62;cursor:pointer;' + up + '}.gk-tab canvas{width:34px;height:34px}.gk-tab.on{opacity:1;background:' + s.dim + ';box-shadow:inset 0 -4px 0 ' + s.a + '}',
    '.gk-h{font:900 18px/1.2 ' + s.font + ';margin:12px 2px 9px;' + up + '}.gk-body>.gk-h{color:#fff;text-shadow:' + out + '}.gk-text{font-size:16px;line-height:1.4;margin:4px 2px 10px}.gk-body>.gk-text{' + chip + ';padding:10px 14px}',
    '.gk-panel{' + chip + ';padding:14px 16px;margin:8px 0 14px}',
    '.gk-cards{display:grid;gap:12px}.gk-card{background:' + s.card + ';border:' + s.bd + ';border-radius:' + R + ';box-shadow:' + s.sh + ';padding:10px 8px 11px;text-align:center;position:relative;overflow:hidden;color:' + s.fg + ';font:inherit;cursor:pointer;transition:transform .12s}',
    '.gk-card:hover{transform:translateY(-3px)}.gk-card:active{transform:scale(.96)}.gk-card[disabled]{opacity:.5;pointer-events:none}.gk-card>canvas{width:min(100%,96px);height:auto;display:block;margin:0 auto;filter:drop-shadow(0 4px 5px rgba(20,10,40,.3))}',
    '.gk-card b{display:block;font-size:15px;line-height:1.2;margin-top:6px}.gk-card small{display:block;font-size:13px;line-height:1.25;opacity:.75;margin-top:2px}.gk-card .gk-rar{position:absolute;left:0;right:0;bottom:0;height:6px}',
    '.gk-card .gk-tag{position:absolute;right:6px;top:6px;font:800 12px ' + s.font + ';padding:3px 7px;border-radius:9px;background:' + s.a + ';color:' + s.ink + '}.gk-card .gk-pr{display:inline-flex;align-items:center;gap:4px;font-weight:900;font-size:15px;margin-top:5px}.gk-card .gk-pr canvas{width:20px;height:20px}',
    '.gk-card.good{background:#c9f5cf;color:#12401f}.gk-card.bad{background:#ffd0cf;color:#5a1418}.gk-card.pick{outline:4px solid ' + s.a + '}',
    '.gk-row{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px}.gk-stat{flex:1 1 110px;background:' + s.card + ';border:' + s.bd + ';border-radius:' + R + ';box-shadow:' + s.sh + ';padding:9px 12px;font-size:13px}.gk-stat b{display:block;font-size:22px;font-variant-numeric:tabular-nums}',
    '.gk-btn{display:block;width:100%;margin:10px 0!important;font-size:18px!important}.gk-btn[disabled]{opacity:.45;pointer-events:none}',
    '.gk-range{display:grid;grid-template-columns:1fr auto;gap:2px 12px;font-weight:800;font-size:15px;margin:10px 0}.gk-range input{grid-column:1/3;width:100%;height:34px;accent-color:' + s.a + ';margin:0}',
    '.gk-over{position:fixed;inset:0;z-index:9200;background:rgba(10,6,24,.72);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px;box-sizing:border-box;color:#fff;' + f + '}.gk-over>.gk-h{font-size:24px;margin:0}.gk-modal{' + chip + ';padding:22px 24px;width:min(380px,100%);box-sizing:border-box;text-align:center}',
    '.gk-modal>canvas{width:120px;height:120px}.gk-strip-w{width:100%;overflow:hidden;position:relative;padding:10px 0}.gk-strip{display:flex;gap:8px;will-change:transform}.gk-strip .gk-card{flex:0 0 120px;box-sizing:border-box}.gk-mark{position:absolute;left:50%;top:0;bottom:0;width:4px;margin-left:-2px;background:' + s.a + ';box-shadow:0 0 12px ' + s.a + '}',
    '.gk-dial{width:230px;height:230px;border-radius:50%;position:relative;border:' + s.bd + ';box-shadow:' + s.sh + '}.gk-dial:after{content:"";position:absolute;inset:26px;border-radius:50%;background:#171230}.gk-dial em{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2;font:900 38px ' + s.font + '}.gk-spin{position:absolute;inset:0;z-index:3}.gk-needle{position:absolute;left:50%;top:-6px;width:8px;height:40px;margin-left:-4px;background:#fff;border-radius:4px;box-shadow:0 0 8px #fff}',
    '@media(max-width:560px){.gk-chip{font-size:18px;height:34px}.gk-hud{gap:10px 18px;padding:0 60px 0 22px}.gk-body{padding:8px 12px 14px}}@media(max-height:440px){.gk-card>canvas{width:64px}.gk-hud{top:8px}.gk-top{padding-top:8px;padding-bottom:2px}.gk-top h1{font-size:18px}.gk-tabs{padding:4px 10px}.gk-tab{flex-direction:row;justify-content:center;gap:8px;padding:3px 8px}.gk-tab canvas{width:24px!important;height:24px!important}.gk-body{padding:4px 14px 10px}.gk-h{margin:6px 2px}}',
  ].join('')
  return s
}

// ---------- icons ----------
const masters = new Map()
/** Golem.icon('рыба' | '🐟' | 'бабушка', { size }) -> a canvas with the picture, painted at once or a moment later (.ready). */
export function icon(word, o) {
  if (word && word.getContext) return word
  o = o || {}
  const px = Math.max(16, Math.round((o.size || 64) * Math.min(2, root.devicePixelRatio || 1))), cv = canvas(px, px), key = String(word)
  cv.className = 'gk-ic'; cv.dataset.word = key; cv.style.width = cv.style.height = (o.size || 64) + 'px'
  if (!masters.has(key)) masters.set(key, (async () => { const m = canvas(256, 256); m.kind = await drawIcon(m.getContext('2d'), key, 256); return m })())
  cv.ready = masters.get(key).then((m) => {
    const x = cv.getContext('2d')
    if (m.kind) { x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, px, px); return cv }
    gap('icon', key, 'A grey question mark is shown. Say it with another word or an emoji.')
    x.fillStyle = '#8b93a7'; x.beginPath(); x.arc(px / 2, px / 2, px * 0.45, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '900 ' + Math.round(px * 0.56) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', px / 2, px * 0.54)
    return cv
  })
  return cv
}

// ---------- HUD ----------
const clock = (v) => { const n = Math.max(0, Math.ceil(v)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') }
/**
 * Golem.hud({ time: { icon: 'часы', time: true, warn: 10 }, hp: { icon: 'сердце', max: 3 }, cats: { icon: 'кот', of: 8 }, power: { icon: 'молния', bar: 100 } })
 * .set({ time, hp, cats }) every frame, .boss(name, 0..1), .banner(text), .toast(text), .show(false), .remove().
 */
export function makeHud(spec) {
  css()
  const bar = el('div', 'gk-hud', doc.body), it = {}
  let boss = null, ban = null, bossAt = 0
  bar.style.display = hud.playing ? '' : 'none'
  hud.bars.add(bar)
  for (const k of Object.keys(spec || {})) {
    const s = typeof spec[k] === 'string' ? { icon: spec[k] } : spec[k] || {}, chip = el('div', 'gk-chip', bar), pips = s.max && s.max <= 10 && !s.bar
    chip.dataset.k = k
    if (!pips) chip.appendChild(icon(s.icon || k, { size: 40 }))
    const v = pips ? el('span', 'gk-pips', chip) : s.bar ? el('span', 'gk-bar', chip) : el('span', '', chip, '0')
    if (s.bar) el('u', '', v)
    if (pips) for (let i = 0; i < s.max; i++) v.appendChild(icon(s.icon || k, { size: 26 }))
    it[k] = { s, chip, v, pips }
  }
  const api = {
    el: bar,
    set(o) {
      for (const k of Object.keys(o || {})) {
        const x = it[k], v = o[k]
        if (!x) continue
        const n = typeof v === 'number' && !isFinite(v) ? 0 : v, t = x.pips ? n : x.s.bar ? Math.round((100 * n) / x.s.bar) : x.s.time ? clock(n) : x.s.of ? Math.round(n) + '/' + x.s.of : typeof n === 'number' ? String(Math.round(n * 10) / 10) : String(n)
        if (x.last !== t) {
          const grew = x.last != null && !x.s.time && parseFloat(t) > parseFloat(x.last)
          x.last = t
          if (x.pips) [...x.v.children].forEach((c, i) => c.classList.toggle('off', i >= n))
          else if (x.s.bar) x.v.firstChild.style.width = Math.max(0, Math.min(100, t)) + '%'
          else x.v.textContent = t
          if (grew && !x.s.bar) { x.chip.classList.remove('gk-up'); void x.chip.offsetWidth; x.chip.classList.add('gk-up') }
        }
        if (x.s.warn != null) x.chip.classList.toggle('warn', n <= x.s.warn)
      }
      return api
    },
    boss(name, ratio) {
      if (ratio == null || ratio <= 0) { if (boss) boss.remove(); boss = null; return api }
      if (!boss) { bossAt = 0; boss = el('div', 'gk-boss', doc.body); el('span', '', boss, name); el('u', '', el('i', '', boss)) }
      boss.firstChild.textContent = name; if (!(bossAt-- > 0)) { bossAt = 30; boss.style.top = Math.round(bar.getBoundingClientRect().bottom + 8) + 'px' } // called every frame, measured twice a second
      boss.querySelector('u').style.width = Math.round(Math.min(1, ratio) * 100) + '%'
      return api
    },
    banner(text, ms) { if (ban) ban.remove(); const b = (ban = el('div', 'gk-ban', doc.body, text)); setTimeout(() => b.remove(), ms || 1600); return api },
    toast(text, ms) { toast(text, ms); return api },
    show(on) { bar.style.display = on === false ? 'none' : ''; return api },
    remove() { hud.bars.delete(bar); bar.remove(); if (boss) boss.remove(); if (ban) ban.remove() },
  }
  return api
}
export function toast(text, ms) { css(); doc.querySelectorAll('.gk-toast').forEach((t) => t.remove()); const t = el('div', 'gk-toast', doc.body, text); setTimeout(() => t.remove(), ms || 1500); return t }
/** The title screen hides the counters, the start shows them; a scene that starts again drops the old ones. */
export function hudPlaying(on) { hud.playing = on; hud.bars.forEach((b) => { b.style.display = on ? '' : 'none' }) }
export function hudClear() { hud.bars.forEach((b) => b.remove()); hud.bars.clear(); doc.querySelectorAll('.gk-boss,.gk-ban').forEach((b) => b.remove()) }
