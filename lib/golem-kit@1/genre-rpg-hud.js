/*
 * genre-rpg-hud.js: экран движка genre-rpg.js поверх холста: здоровье и опыт героя полосами, уровень, зелья, золото,
 * задание главы, полоса вожака, кнопка сумки со значком «есть вещь лучше», крупные надписи, подсказки, свои строки
 * (game.hud.line), окна перед главой и после, сумка. Сумка: слева надетое (оружие, броня, амулет) и числа героя,
 * справа вещи; нажатие выбирает вещь и показывает характеристики со сравнением с надетой, второе нажатие или кнопка
 * надевает; продать, купить зелье. С клавиш: стрелки выбирают, Enter надевает, I или Esc закрывает. Слой повторяет
 * прямоугольник холста (place), ничего не кладёт под паузу. Цвета и шрифт стиля игры.
 * Стрельба: оружие с обоймой и запасом, правый стик прицела на телефоне (тянешь: целишься и стреляешь). Карта в углу:
 * только разведанное (туман), герой, цель, ворота; в изометрии повёрнута той же проекцией, что мир. Сумка и уровень
 * прячутся, когда тема их выключила (loot, levels).
 */
import { fill } from './genre-rpg-theme.js'
import { RARITIES, SLOTS, STATS, POTION_PRICE, POTION_MAX, BAG_MAX } from './genre-rpg-rules.js'
import { makeProj } from './genre-iso.js'
import { WALL, PILLAR, GATE } from './genre-rpg-world.js'

const PCT = { crit: 1, speed: 1 }
const SLOT_TEXT = { weapon: 'weapon', armor: 'armorSlot', amulet: 'amulet' }

// o: { portrait, bag: { hero(), stats(), equip(id), sell(id), buyPotion() }, onBag(open) }
export function makeHud(T, look, icons, o = {}) {
  const P = look.palette, X = T.texts, ink = P.ink, night = look.night
  const card = night ? 'rgba(8,6,24,.86)' : 'rgba(255,253,246,.92)', text = night ? '#f2ecff' : ink, block = look.ui === 'block'
  const round = block ? '0px' : '14px', edge = night ? P.accent : ink
  const css = `
.rph{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:${text};-webkit-user-select:none;user-select:none;--u:6px;display:none}
.rph.on{display:block}.rph *{box-sizing:border-box}
.rph img{image-rendering:${block || icons.pix ? 'pixelated' : 'auto'}}
.rph-bar{position:absolute;left:calc(var(--u)*1.2 + env(safe-area-inset-left,0px));top:calc(var(--u)*1.1 + env(safe-area-inset-top,0px));right:64px;display:none;gap:calc(var(--u)*.8);align-items:flex-start;flex-wrap:wrap}
.rph.lv .rph-bar{display:flex}
.rph-me{display:flex;gap:calc(var(--u)*.7);align-items:center;background:${card};border:2px solid ${edge};border-radius:${round};padding:calc(var(--u)*.4) calc(var(--u)*.9) calc(var(--u)*.4) calc(var(--u)*.4);box-shadow:0 3px 0 ${night ? 'transparent' : 'rgba(0,0,0,.25)'}}
.rph-me>img{width:calc(var(--u)*5.6);height:calc(var(--u)*5.6);object-fit:contain}
.rph-me b{font-size:calc(var(--u)*2);white-space:nowrap}
.rph-bars{display:flex;flex-direction:column;gap:calc(var(--u)*.35);width:calc(var(--u)*20)}
.rph-hp,.rph-xp{position:relative;height:calc(var(--u)*2.3);border-radius:99px;background:rgba(0,0,0,.4);border:2px solid ${ink};overflow:hidden}
.rph-xp{height:calc(var(--u)*1.1);border-width:1px}
.rph-hp i,.rph-xp i{position:absolute;left:0;top:0;bottom:0;width:100%;background:${P.danger};transition:width .15s}
.rph-xp i{background:#5ad1ff}
.rph-hp span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:calc(var(--u)*1.7);color:#fff;text-shadow:0 1px 0 #000,0 0 3px #000;font-variant-numeric:tabular-nums}
.rph-me.low .rph-hp{animation:rppulse .5s infinite alternate}
@keyframes rppulse{to{transform:scale(1.05)}}
.rph-chip{display:flex;align-items:center;gap:calc(var(--u)*.5);background:${card};border:2px solid ${edge};border-radius:${round};padding:calc(var(--u)*.4) calc(var(--u)*1);font-size:calc(var(--u)*2.3);font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:0 3px 0 ${night ? 'transparent' : 'rgba(0,0,0,.25)'}}
.rph-chip img{width:calc(var(--u)*3);height:calc(var(--u)*3);object-fit:contain}
.rph-chip.ok{color:#3fbf4a}
.rph-bagbtn{pointer-events:auto;cursor:pointer;position:relative}
.rph-bagbtn u{position:absolute;right:calc(var(--u)*-.6);top:calc(var(--u)*-.8);min-width:calc(var(--u)*2.4);height:calc(var(--u)*2.4);border-radius:99px;background:${P.gold};color:${ink};font-size:calc(var(--u)*1.8);text-decoration:none;display:none;align-items:center;justify-content:center;border:2px solid ${ink};animation:rppulse .5s infinite alternate}
.rph-bagbtn.new u{display:flex}
.rph.noloot .rph-bagbtn,.rph.nolv .rph-xp,.rph.nolv .rph-me b,.rph-gun{display:none}
.rph.guns .rph-gun{display:flex}
.rph.guns .rph-goal{top:calc(var(--u)*7.4 + env(safe-area-inset-top,0px))}.rph.guns .rph-boss{top:calc(var(--u)*12.2 + env(safe-area-inset-top,0px))}
.rph-gun.rel span{opacity:.6}.rph-gun.low{color:${P.danger}}
.rph-map{position:absolute;right:calc(var(--u)*1.2 + env(safe-area-inset-right,0px));top:calc(var(--u)*11 + env(safe-area-inset-top,0px));width:calc(var(--u)*21);height:calc(var(--u)*14);background:${night ? 'rgba(8,6,24,.55)' : 'rgba(20,18,30,.5)'};border:2px solid ${edge};border-radius:${block ? '0' : '10px'};display:none;image-rendering:pixelated}
.rph.lv .rph-map{display:block}
.rph-aim{position:absolute;right:calc(22px + env(safe-area-inset-right,0px));bottom:calc(22px + env(safe-area-inset-bottom,0px));width:136px;height:136px;border-radius:50%;background:rgba(14,17,26,.34);border:3px solid rgba(255,255,255,.65);display:none;pointer-events:auto;touch-action:none}
.rph-aim i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 3px 10px rgba(0,0,0,.35)}
.rph-aim.on{border-color:${P.danger}}
html.golem-touch-on .rph.lv.stick .rph-aim{display:block}
.rph-goal{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--u)*1.1 + env(safe-area-inset-top,0px));display:none;max-width:44%}
.rph.lv .rph-goal{display:flex}
.rph-goal span{overflow:hidden;text-overflow:ellipsis}
.rph-lines{position:absolute;left:calc(var(--u)*1.2 + env(safe-area-inset-left,0px));top:calc(var(--u)*9.4 + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:calc(var(--u)*.5)}
.rph-lines div{background:${card};border-radius:${round};padding:calc(var(--u)*.3) calc(var(--u)*1);font-size:calc(var(--u)*2.1);max-width:60vw}
.rph-boss{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--u)*6.4 + env(safe-area-inset-top,0px));width:min(56%,calc(var(--u)*60));display:none;text-align:center}
.rph-boss.on{display:block}.rph-boss b{display:block;font-size:calc(var(--u)*2.3);text-shadow:0 2px 0 ${ink},0 0 8px rgba(0,0,0,.5);color:#fff}
.rph-boss i{display:block;height:calc(var(--u)*1.7);border-radius:99px;background:rgba(0,0,0,.45);border:2px solid ${ink};overflow:hidden}
.rph-boss i s{display:block;height:100%;background:linear-gradient(90deg,${P.danger},${P.gold});width:100%;transition:width .2s}
.rph-ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%) scale(.85);text-align:center;opacity:0;transition:opacity .2s,transform .2s;white-space:nowrap}
.rph-ban.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.rph-ban b{display:block;font-size:calc(var(--u)*6);color:#fff;text-shadow:0 4px 0 ${ink},0 0 16px rgba(0,0,0,.5)}.rph-ban.bad b{color:${P.danger}}
.rph-ban span{display:block;font-size:calc(var(--u)*2.7);color:#fff;text-shadow:0 2px 0 ${ink}}
.rph-toast{position:absolute;left:50%;top:72%;transform:translate(-50%,-50%);font-size:calc(var(--u)*2.8);color:#fff;text-shadow:0 2px 0 ${ink},0 0 12px rgba(0,0,0,.6);opacity:0;transition:opacity .2s;white-space:nowrap}
.rph-toast.on{opacity:1}
.rph-dim{position:absolute;inset:0;background:rgba(0,0,0,.5);display:none;align-items:center;justify-content:center;pointer-events:auto}
.rph-dim.on{display:flex}
.rph-card{background:${card};border:4px solid ${edge};border-radius:${block ? '0' : '22px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2);width:min(92%,calc(var(--u)*66));text-align:center;animation:rpin .22s ease-out;max-height:96%;overflow:auto}
@keyframes rpin{from{transform:scale(.88);opacity:0}}
.rph-card h2{margin:0 0 calc(var(--u)*.8);font-size:calc(var(--u)*4.2);color:${P.accent};line-height:1.1}
.rph-who{display:flex;gap:calc(var(--u)*1.4);align-items:center;text-align:left;margin:calc(var(--u)*.8) 0}
.rph-who img{width:calc(var(--u)*12);height:calc(var(--u)*12);object-fit:contain;flex:0 0 auto}
.rph-who p{margin:0;font-size:calc(var(--u)*2.6);line-height:1.3}.rph-who small{display:block;opacity:.7;font-size:calc(var(--u)*2)}
.rph-list{display:flex;flex-direction:column;gap:calc(var(--u)*.5);margin:calc(var(--u)*.8) 0;font-size:calc(var(--u)*2.4)}
.rph-row{display:flex;gap:calc(var(--u)*1.2);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.4)}
.rph-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-weight:inherit;font-size:calc(var(--u)*2.7);min-height:44px;padding:calc(var(--u)*.9) calc(var(--u)*3);border-radius:${block ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 4px 0 ${ink};touch-action:manipulation}
.rph-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${edge}}
.rph-btn:disabled{opacity:.4;cursor:default}
.rph-btn:active{transform:translateY(3px);box-shadow:0 1px 0 ${ink}}
.rph-inv{width:min(97%,calc(var(--u)*124));text-align:left;padding:calc(var(--u)*1.4)}
.rph-inv h2{font-size:calc(var(--u)*3.2);margin-bottom:calc(var(--u)*.6)}
.rph-inv h2{text-align:center}
.rph-cols{display:flex;gap:calc(var(--u)*1.6);align-items:stretch}
.rph-left{flex:0 0 34%;display:flex;flex-direction:column;gap:calc(var(--u)*.7)}
.rph-right{flex:1;display:flex;flex-direction:column;gap:calc(var(--u)*.8);min-width:0}
.rph-eq{display:flex;gap:calc(var(--u)*.8);align-items:center;font-size:calc(var(--u)*2.2);line-height:1.15;border:2px solid rgba(128,128,128,.4);border-radius:${block ? '0' : '10px'};padding:calc(var(--u)*.4)}
.rph-eq img{width:calc(var(--u)*5);height:calc(var(--u)*5)}
.rph-eq small{display:block;opacity:.7;font-size:calc(var(--u)*1.8)}
.rph-stats{font-size:calc(var(--u)*2.2);line-height:1.35;display:grid;grid-template-columns:1fr auto;gap:0 calc(var(--u)*1)}
.rph-grid{display:grid;grid-template-columns:repeat(6,minmax(0,calc(var(--u)*9)));gap:calc(var(--u)*.7)}
.rph-cell{pointer-events:auto;cursor:pointer;aspect-ratio:1;border:3px solid rgba(128,128,128,.35);border-radius:${block ? '0' : '10px'};background:rgba(128,128,128,.12);display:flex;align-items:center;justify-content:center;position:relative;padding:0}
.rph-cell img{width:78%;height:78%;object-fit:contain}
.rph-cell.sel{box-shadow:0 0 0 3px ${P.accent};transform:scale(1.06)}
.rph-cell.up::after{content:'▲';position:absolute;right:3px;top:0;color:#3fbf4a;font-size:calc(var(--u)*1.8);text-shadow:0 1px 0 #000}
.rph-info{min-height:calc(var(--u)*12);font-size:calc(var(--u)*2.3);line-height:1.3;border-top:2px solid rgba(128,128,128,.35);padding-top:calc(var(--u)*.6)}
.rph-info b{font-size:calc(var(--u)*2.7)}.rph-info em{font-style:normal;opacity:.75}
.rph-info .up{color:#3fbf4a}.rph-info .dn{color:${P.danger}}
.rph-inv .rph-row{margin-top:calc(var(--u)*.9)}.rph-inv .rph-btn{font-size:calc(var(--u)*2.2);padding:calc(var(--u)*.6) calc(var(--u)*1.8);min-height:40px}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'rph'
  const url = { potion: icons.url('potion'), gold: icons.url('gold'), weapon: icons.url('weapon', { type: T.hero.weapon }), armor: icons.url('armor'), amulet: icons.url('amulet') }
  root.innerHTML = `<div class="rph-bar"><div class="rph-me"><img alt="" src="${o.portrait || ''}"><div class="rph-bars"><div class="rph-hp"><i></i><span></span></div><div class="rph-xp"><i></i></div></div><b></b></div>`
    + `<div class="rph-chip rph-pot"><img alt="" src="${url.potion}"><span></span></div><div class="rph-chip rph-gold"><img alt="" src="${url.gold}"><span></span></div><div class="rph-chip rph-gun"><img alt="" src="${icons.url('gun', { type: (T.weapons[0] || {}).type })}"><span></span></div><div class="rph-chip rph-bagbtn">🎒<u>!</u></div></div>`
    + '<div class="rph-chip rph-goal"><span></span></div><canvas class="rph-map" width="192" height="128"></canvas><div class="rph-aim"><i></i></div><div class="rph-lines"></div><div class="rph-boss"><b></b><i><s></s></i></div><div class="rph-ban"><b></b><span></span></div><div class="rph-toast"></div><div class="rph-dim"><div class="rph-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { me: q('.rph-me'), hp: q('.rph-hp i'), hpT: q('.rph-hp span'), xp: q('.rph-xp i'), lv: q('.rph-me b'), pot: q('.rph-pot span'), gold: q('.rph-gold span'), bagBtn: q('.rph-bagbtn'), goal: q('.rph-goal span'), goalBox: q('.rph-goal'), lines: q('.rph-lines'), boss: q('.rph-boss'), bossName: q('.rph-boss b'), bossBar: q('.rph-boss s'), ban: q('.rph-ban'), banT: q('.rph-ban b'), banS: q('.rph-ban span'), toast: q('.rph-toast'), dim: q('.rph-dim'), card: q('.rph-card') }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  el.gun = q('.rph-gun span'); el.gunBox = q('.rph-gun'); el.map = q('.rph-map'); el.aim = q('.rph-aim'); el.knob = q('.rph-aim i')
  root.classList.toggle('noloot', !T.rpg.loot); root.classList.toggle('nolv', !T.rpg.levels); root.classList.toggle('guns', T.combat !== 'melee'); root.classList.toggle('stick', !!o.stick)
  // Правый стик прицела: тянешь от середины, отпустил: огонь прекращён. Значение в долях радиуса, y вниз.
  const aim = { x: 0, y: 0, on: false }
  let aimId = null
  const aimMove = (e) => { const r = el.aim.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), m = Math.hypot(dx, dy) || 1, k = Math.min(1, m / R); aim.x = (dx / m) * k; aim.y = (dy / m) * k; aim.on = k > 0.3; el.knob.style.transform = 'translate(' + (aim.x * R * 0.6).toFixed(1) + 'px,' + (aim.y * R * 0.6).toFixed(1) + 'px)'; el.aim.classList.toggle('on', aim.on) }
  const aimEnd = (e) => { if (e.pointerId !== aimId) return; aimId = null; aim.x = aim.y = 0; aim.on = false; el.knob.style.transform = ''; el.aim.classList.remove('on') }
  el.aim.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (aimId !== null) return; aimId = e.pointerId; try { el.aim.setPointerCapture(e.pointerId) } catch (_) {} aimMove(e) })
  el.aim.addEventListener('pointermove', (e) => { if (e.pointerId === aimId) aimMove(e) })
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.aim.addEventListener(t, aimEnd)
  el.aim.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true })
  // Карта: клетка одной точкой, только разведанное; проекция та же, что у мира (в изометрии ромбом).
  const mapCol = { floor: night ? '#8f8ab8' : '#cfc7ae', wall: night ? '#3a3560' : '#5a5466', gate: P.accent, hero: '#ffffff', goal: P.gold, boss: P.danger }
  let mapT = 0, mapKey = ''
  function drawMap(sim, cam, dt) {
    if ((mapT -= dt) > 0) return
    mapT = 0.25
    const W = sim.W, S = sim.S, c = el.map, x = c.getContext('2d'), M0 = makeProj({ unit: 1, angle: cam ? cam.angle : 0, squash: cam ? cam.squash : 1 })
    // Рамка мира в проекции: вписать в холст.
    const xs = [M0.x(0, 0), M0.x(W.w, 0), M0.x(0, W.h), M0.x(W.w, W.h)], ys = [M0.y(0, 0), M0.y(W.w, 0), M0.y(0, W.h), M0.y(W.w, W.h)]
    const x0 = Math.min(...xs), y0 = Math.min(...ys), k = Math.min(c.width / (Math.max(...xs) - x0), c.height / (Math.max(...ys) - y0)), ox = (c.width - (Math.max(...xs) - x0) * k) / 2, oy = (c.height - (Math.max(...ys) - y0) * k) / 2
    const px = (wx, wy) => (M0.x(wx, wy) - x0) * k + ox, py = (wx, wy) => (M0.y(wx, wy) - y0) * k + oy, d = Math.max(2, Math.ceil(k * 1.45))
    x.clearRect(0, 0, c.width, c.height)
    for (let cy = 0; cy < W.h; cy++) for (let cx = 0; cx < W.w; cx++) {
      if (!S.seen[cy * W.w + cx]) continue
      const t = W.t[cy * W.w + cx]
      x.fillStyle = t === WALL || t === PILLAR ? mapCol.wall : t === GATE && !S.gateOpen ? mapCol.gate : mapCol.floor
      x.fillRect(Math.round(px(cx + 0.5, cy + 0.5) - d / 2), Math.round(py(cx + 0.5, cy + 0.5) - d / 2), d, d)
    }
    const dot = (wx, wy, col, r) => { x.fillStyle = col; x.beginPath(); x.arc(px(wx, wy), py(wx, wy), r, 0, Math.PI * 2); x.fill() }
    const g = sim.goalNow(), blink = Math.floor(performance.now() / 400) % 2
    if (g && blink) dot(g.x, g.y, g.what === 'boss' ? mapCol.boss : mapCol.goal, 4)
    dot(S.hero.x, S.hero.y, '#000000', 5); dot(S.hero.x, S.hero.y, mapCol.hero, 3.4)
    mapKey = 'ok'
  }
  for (const t of ['pointerdown', 'touchstart']) el.bagBtn.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  el.bagBtn.addEventListener('click', (e) => { e.stopPropagation(); if (o.onBag) o.onBag() })
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const set = (e, v) => { if (e && e._v !== v) { e._v = v; e.textContent = v } }
  const lineEls = new Map()
  let btns = [], banT = 0, toastT = 0, slow = 0, inv = false, sel = 0
  const statText = (k, v) => X[k] + ' +' + v + (PCT[k] ? '%' : '')
  const rarityName = (it) => X[RARITIES[it.rarity].key]

  // ---------- сумка ----------
  function drawBag() {
    const B = o.bag, hero = B.hero(), S = B.stats(), bag = hero.bag
    if (sel >= bag.length) sel = Math.max(0, bag.length - 1)
    const it = bag[sel] || null
    const eq = SLOTS.map((s) => { const e = hero.eq[s]; return `<div class="rph-eq" style="border-color:${e ? RARITIES[e.rarity].color : ''}"><img alt="" src="${url[s]}"><div>${e ? esc(e.name) : esc(X.empty)}<small>${esc(X[SLOT_TEXT[s]])}${e ? ' · ' + STATS.filter((k) => e.stats[k]).map((k) => '+' + e.stats[k] + (PCT[k] ? '%' : '')).join(' ') : ''}</small></div></div>` }).join('')
    const stats = [[X.lvl, hero.level], [X.hp, S.maxHp], [X.dmg, S.dmg], [X.armor, S.armor], [X.crit, S.crit + '%'], [X.speed, Math.round(S.speed * 100) + '%']].concat(S.leech ? [[X.leech, S.leech]] : []).map(([a, b]) => `<span>${esc(a)}</span><span>${b}</span>`).join('')
    let cells = ''
    for (let i = 0; i < BAG_MAX; i++) { const b = bag[i]; cells += b ? `<button type="button" class="rph-cell${i === sel ? ' sel' : ''}${!hero.eq[b.slot] || b.power > hero.eq[b.slot].power ? ' up' : ''}" data-i="${i}" style="border-color:${RARITIES[b.rarity].color}"><img alt="" src="${url[b.slot]}"></button>` : '<div class="rph-cell" style="cursor:default;opacity:.5"></div>' }
    let info = `<em>${esc(X.empty)}</em>`
    if (it) {
      const cur = hero.eq[it.slot]
      const rows = STATS.filter((k) => it.stats[k] || (cur && cur.stats[k])).map((k) => { const d = (it.stats[k] || 0) - (cur ? cur.stats[k] || 0 : 0); return `<div>${esc(X[k])} +${it.stats[k] || 0}${PCT[k] ? '%' : ''}${d ? ` <span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>` : ''}</div>` }).join('')
      info = `<b style="color:${RARITIES[it.rarity].color};text-shadow:0 1px 0 ${night ? '#000' : 'rgba(0,0,0,.55)'}">${esc(it.name)}</b> <em>${esc(rarityName(it))} · ${esc(X[SLOT_TEXT[it.slot]])}</em>${rows}${!cur || it.power > cur.power ? `<div class="up">${esc(X.better)}</div>` : ''}`
    }
    el.card.className = 'rph-card rph-inv'
    el.card.innerHTML = `<h2>${esc(X.bag)}</h2><div class="rph-cols"><div class="rph-left">${eq}<div class="rph-stats">${stats}</div></div><div class="rph-right"><div class="rph-grid">${cells}</div><div class="rph-info">${info}</div></div></div><div class="rph-row"></div>`
    const row = el.card.querySelector('.rph-row')
    const btn = (label, fn, alt, off) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'rph-btn' + (alt ? ' alt' : ''); e.textContent = label; e.disabled = !!off; e.addEventListener('click', (ev) => { ev.stopPropagation(); fn() }); row.appendChild(e) }
    btn(X.equip, () => api.bagUse(), false, !it)
    btn(X.sell, () => { if (it) { B.sell(it.id); drawBag() } }, true, !it)
    btn(fill(X.buy, { n: POTION_PRICE }) + ' 🪙', () => { B.buyPotion(); drawBag() }, true, hero.gold < POTION_PRICE || hero.potions >= POTION_MAX)
    btn(X.close, () => api.bag(false), true)
    el.card.querySelectorAll('.rph-cell[data-i]').forEach((c) => c.addEventListener('click', (ev) => { ev.stopPropagation(); const i = +c.dataset.i; if (i === sel) api.bagUse(); else { sel = i; drawBag() } }))
  }
  const api = {
    root,
    place(r) {
      Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
      root.style.setProperty('--u', (Math.max(5.6, Math.min(r.width, r.height) / 100)).toFixed(2) + 'px')
    },
    show(mode) { root.classList.toggle('on', mode !== 'none'); root.classList.toggle('lv', mode === 'level') },
    // Снимок боя (sim.snapshot) и строка задания раз в 0.1 с.
    sync(dt, s, goal) {
      if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!s || (slow -= dt) > 0) return
      slow = 0.1
      const h = s.hero
      el.hp.style.width = Math.max(0, (h.hp / h.max) * 100).toFixed(1) + '%'
      set(el.hpT, h.hp + ' / ' + h.max)
      el.xp.style.width = Math.min(100, (h.xp / h.xpNeed) * 100).toFixed(1) + '%'
      set(el.lv, X.lvl + ' ' + h.level)
      el.me.classList.toggle('low', h.hp <= h.max * 0.3)
      set(el.pot, String(h.potions)); set(el.gold, String(h.gold))
      if (s.gun) { if (el.gunBox._t !== s.gun.type) { el.gunBox._t = s.gun.type; q('.rph-gun img').src = icons.url('gun', { type: s.gun.type }) } set(el.gun, s.gun.reloading ? X.reloading + '…' : s.gun.name + ' ' + s.gun.mag + '/' + (s.gun.reserve < 0 ? '∞' : s.gun.reserve)); el.gunBox.classList.toggle('rel', !!s.gun.reloading); el.gunBox.classList.toggle('low', !s.gun.reloading && s.gun.mag <= Math.ceil(s.gun.size * 0.2)) }
      el.bagBtn.classList.toggle('new', !!s.better)
      set(el.goal, goal || '')
      el.goalBox.classList.toggle('ok', s.stage === 'chest' || s.stage === 'done')
      if (s.boss) { el.boss.classList.add('on'); set(el.bossName, s.boss.name); el.bossBar.style.width = Math.max(0, (s.boss.hp / s.boss.max) * 100).toFixed(1) + '%' } else el.boss.classList.remove('on')
    },
    banner(title, sub, bad, sec) { el.banT.textContent = title || ''; el.banS.textContent = sub || ''; el.ban.classList.toggle('bad', !!bad); el.ban.classList.add('on'); banT = sec || 1.6 },
    toast(t, sec) { el.toast.textContent = t; el.toast.classList.add('on'); toastT = sec || 1.4 },
    line(id, t) {
      let e = lineEls.get(id)
      if (!t) { if (e) { e.remove(); lineEls.delete(id) } return }
      if (!e) { e = doc.createElement('div'); el.lines.appendChild(e); lineEls.set(id, e) }
      e.textContent = t
    },
    // Строки своего кода списком (makeLines из genre-topdown-hooks.js).
    lines(list) { el.lines.innerHTML = ''; lineEls.clear(); for (const t of list) { const e = doc.createElement('div'); e.textContent = t; el.lines.appendChild(e) } },
    // Окно: { title, who: { img, name, text }, list: [строки], buttons: [{ text, alt, on }] }; первая кнопка главная.
    panel(p) {
      inv = false
      const who = p.who ? `<div class="rph-who"><img alt="" src="${p.who.img}"><p><small>${esc(p.who.name)}</small>${esc(p.who.text)}</p></div>` : ''
      const list = p.list && p.list.length ? `<div class="rph-list">${p.list.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : ''
      el.card.className = 'rph-card'
      el.card.innerHTML = `<h2>${esc(p.title)}</h2>${who}${list}<div class="rph-row"></div>`
      const row = el.card.querySelector('.rph-row')
      btns = (p.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'rph-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
    },
    close() { el.dim.classList.remove('on'); btns = []; inv = false },
    get open() { return el.dim.classList.contains('on') && !inv },
    get bagOpen() { return inv },
    primary() { if (inv) return api.bagUse(); if (el.dim.classList.contains('on') && btns[0]) { const b = btns[0]; api.close(); b.on(); return true } return false },
    // Сумка: открыть или закрыть; выбор встаёт на лучшую вещь.
    bag(open) {
      const want = open === undefined ? !inv : !!open
      if (want === inv || (want && el.dim.classList.contains('on') && !inv)) return inv
      if (want) { const hero = o.bag.hero(); let b = -1, gain = 0; hero.bag.forEach((it, i) => { const g = it.power - (hero.eq[it.slot] ? hero.eq[it.slot].power : 0); if (g > gain) { gain = g; b = i } }); sel = b >= 0 ? b : 0; inv = true; btns = []; drawBag(); el.dim.classList.add('on') } else api.close()
      if (o.onBagChange) o.onBagChange(inv)
      return inv
    },
    bagMove(dx, dy) { if (!inv) return; const n = o.bag.hero().bag.length; if (!n) return; sel = Math.max(0, Math.min(n - 1, sel + dx + dy * 6)); drawBag() },
    // Надеть выбранную; выбор переходит на следующую вещь лучше надетой (Enter подряд надевает всё лучшее).
    bagUse() {
      if (!inv) return false
      const hero = o.bag.hero(), it = hero.bag[sel]
      if (!it) return false
      o.bag.equip(it.id)
      let b = -1, gain = 0
      hero.bag.forEach((v, i) => { const g = v.power - (hero.eq[v.slot] ? hero.eq[v.slot].power : 0); if (g > gain) { gain = g; b = i } })
      if (b >= 0) sel = b
      drawBag()
      return true
    },
    refresh() { if (inv) drawBag() },
    // Карта с туманом (раз в четверть секунды) и правый стик прицела { x, y, on }.
    map(sim, cam, dt) { try { drawMap(sim, cam, dt || 0) } catch (_) {} },
    aim,
  }
  return api
}
