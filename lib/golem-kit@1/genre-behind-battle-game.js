/*
 * genre-behind-battle-game.js: режим «бой на технике» (mode: 'battle') движка genre-behind.js: танки и машины с
 * оружием, вид из-за спины, камера облетает технику мышью (захват мыши, без него перетаскивание), башня наводится
 * туда, куда смотрит камера. behind() сюда передаёт тему сразу после проверки; гонка и платформер не задеты.
 *
 * Части: арена genre-behind-arena.js, игра genre-behind-battle.js, вид genre-behind-view-battle.js, экран
 * genre-behind-hud-battle.js, бот проверки genre-behind-battle-bot.js, свой код battleExtend (genre-behind-extend.js).
 * Здесь: ввод (клавиши, мышь, телефон), отклик на события (звук, тряска, надписи), меню Golem.flow,
 * Golem.test.state, точка проверки и Golem.test.autoplay (те же кнопки и та же мышь, что у игрока).
 *
 * Управление. ПК: W/S газ и задний ход, A/D корпус (танк на месте, машина на ходу), мышь камера и башня, ЛКМ или
 * пробел огонь, Shift рывок, ПКМ или Z прицел (приближение, мышь медленнее), колесо отводит камеру от 1 до 2,5
 * обычного расстояния (плавно, отдельно от прицела). Телефон: джойстик
 * слева, палец справа ведёт прицел, большая кнопка огня (её тоже можно вести), рывок, прицел; лёгкий доводчик к
 * врагу у центра экрана.
 */
import { look3d } from './look3d.js'
import { skyLook, makeWeather } from './genre-behind-sky.js'
import { seasonSky, softenShadows, makeLeaves } from './genre-behind-battle-air.js'
import { makeArena } from './genre-behind-arena.js'
import { createBattle, aimSolve, coneOf } from './genre-behind-battle.js'
import { hint as armorHint, SHELLS, SHELL } from './genre-behind-battle-armor.js'
import { makeBattleView } from './genre-behind-view-battle.js'
import { makeBattleHud } from './genre-behind-hud-battle.js'
import { battleBot, keysToBattle } from './genre-behind-battle-bot.js'
import { wireExtend } from './genre-topdown-hooks.js'
import { battleExtend } from './genre-behind-extend.js'
import { makeBattleSound } from './genre-behind-battle-sound.js'
import { seasonOf } from './genre-behind-battle-theme.js'
import { makeMatchFeed } from './genre-behind-battle-feed.js'
// Лобби с ангаром (golem-title.js): стороны, сезон, класс танка на круге; выбор ложится в тему до старта.
import { battleMenu } from './genre-behind-battle-hangar.js'
import { makeProgress } from './genre-behind-battle-progress.js'
// Сеть (тема online и net.js на странице): люди вместе против ботов, хозяин комнаты считает бой.
import { makeBattleSession, battleOnline } from './genre-behind-battle-net.js'

const SENS = 0.0024
// Кратность прицела: 1 = без прицела. Истребитель (дальнобойная пушка) ещё ×8.
const ZOOMS = [1, 2.5, 5]
const ZOOMS_TD = [1, 2.5, 5, 8]
// Колесо: шаг отвода камеры и предел (во сколько раз дальше обычного).
const FAR_STEP = 0.15, FAR_MAX = 2.5
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function battleGame(opts, T, warnings) {
  const G = globalThis.Golem
  const raw = (opts && opts.theme !== undefined ? opts.theme : opts) || {}
  const rawMenu = raw.menu
  document.documentElement.lang = T.lang
  document.title = T.title
  // Время года боя (random выбирает сейчас и заново на каждый бой). Зима при ясной погоде: пасмурно и снег,
  // осень: листопад; погода, заданная темой, главнее.
  T.seasonNow = seasonOf(T)
  if (T.weather === 'clear' && T.season !== 'random') T.weather = T.seasonNow === 'winter' ? 'snow' : T.seasonNow === 'autumn' ? 'leaves' : T.weather
  const sky = skyLook(G, T)
  let L
  // Мир сразу целиком, без проявления кругом (Дима 08.12.2026: «убери прогрузки мира кругом»); вернуть: reveal: true в теме.
  try { L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: raw.reveal === true || !!(raw.look && raw.look.reveal === true), fov: 60, ground: true, grass: false, hills: false, light: seasonSky(G, T, sky.light) }) } finally { sky.restore() }
  const J = L.juice, SND = G.sound, PL = L.palette, X = T.texts
  softenShadows(L, T)
  // Листопад свой (плоские рыжие листья), прочая погода общая.
  const weather = T.weather === 'leaves' ? makeLeaves(L) : makeWeather(L, T)
  const A = makeArena(T)
  A.free(0, 0) // сетка проезда строится сразу при загрузке, а не рывком в бою
  const sim = createBattle(T, A, { seed: 1 })
  const view = makeBattleView(L, T, sim, A)
  const hud = makeBattleHud(T, L, view, sim)
  // Лента подбитых, серии, надписи захвата, таблица по Tab и итоговая таблица матча.
  const MF = makeMatchFeed(G, T, L, sim, hud)
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  if (SND.bank) SND.bank.load('guns boom hits')
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }
  // Свой звук боя: мотор по виду техники (дизель и траки у танка), тяжёлые выстрелы и взрывы. Файлы темы
  // (sounds.fire, explode, hit, reload) по-прежнему главнее.
  const BS = makeBattleSound(G)
  const ext = wireExtend('behind', sim, battleExtend(T, sim, {
    say: (t) => hud.banner(t, '', false, 2),
    text: (p, t) => L.fx.text(p, t, { color: '#69ff7e', size: 22 }),
  }), { L, lines: hud })
  // Сеть: тема с online и net.js (Golem.net). Хозяин шагает бой за всех и шлёт снимки, гость рисует их в том же
  // sim (genre-behind-battle-net.js). Без online сессии нет, бой прежний.
  const ONLINE = battleOnline(T, G.net), NET = ONLINE ? G.net : null
  if (T.online && !NET) console.warn('[behind] theme.online: add <script src="/lib/golem-kit@1/net.js"></script> right after golem-kit.js; the game stays solo')
  const ses = NET ? makeBattleSession({ T, sim, A, net: NET, again: () => netAgain(), vehicle: () => T.vehicle }) : null

  // ---------- ввод ----------
  G.input.bind({ fire: ['Mouse0', 'Space', 'KeyF'], boost: ['ShiftLeft', 'ShiftRight'], zoom: ['Mouse2', 'KeyZ'], board: ['Tab'], shell1: ['Digit1', 'Numpad1'], shell2: ['Digit2', 'Numpad2'], shell3: ['Digit3', 'Numpad3'], shell: [] })
  G.input.lockPointer(L.renderer.domElement)
  // Выбор снаряда только у пушки танка (тема shells): на телефоне кнопка по кругу.
  const shellsOn = () => T.shells !== false && sim.player.kind === 'tank' && sim.player.gun === 'cannon'
  const pad = G.touch({ joystick: 'left', buttons: [{ action: 'fire', icon: 'fire', look: true, size: 96 }, { action: 'boost', icon: 'dash' }, { action: 'zoom', icon: 'aim' }].concat(T.shells !== false && T.vehicle.kind === 'tank' && T.vehicle.gun === 'cannon' ? [{ action: 'shell', icon: 'swap' }] : []) })
  // far: во сколько раз камера дальше обычного (колесо мыши), 1..FAR_MAX; вид догоняет плавно.
  const rig = { yaw: 0, pitch: -0.08, zoom: 1, zi: 0, far: 1, last: 1 }
  let wheel = 0
  const zooms = () => (sim.player.kind === 'tank' && sim.player.cls === 'destroyer' ? ZOOMS_TD : ZOOMS)
  const onWheel = (e) => { if (flow && flow.state === 'play') wheel += Math.sign(e.deltaY) }
  addEventListener('wheel', onWheel, { passive: true })
  // Вкладка ушла: отпустить все кнопки (иначе танк едет сам).
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.input.clear) G.input.clear() })
  const inp = { gas: 0, turn: 0, fire: false, boost: false, aimYaw: 0, aimPitch: 0, aimAt: null, shell: '' }
  // Снаряд по клавише: есть на счету, иначе подсказка; кнопка телефона берёт следующий, какой есть.
  function pickShell(I) {
    inp.shell = ''
    if (!shellsOn()) return
    const p = sim.player
    let want = I.pressed('shell1') ? 'ap' : I.pressed('shell2') ? 'he' : I.pressed('shell3') ? 'apcr' : ''
    if (I.pressed('shell')) { for (let k = 1; k <= 3 && !want; k++) { const s = SHELLS[(SHELLS.indexOf(p.shell) + k) % 3]; if (s === 'ap' || p.ammo[s] > 0) want = s } }
    if (!want || want === p.shell) return
    if (want !== 'ap' && !(p.ammo[want] > 0)) { hud.toast(X.noShell); return }
    inp.shell = want
  }
  let aimNow = null, gunAt = null
  // Прицел: ПКМ или Z включает и выключает (с последней кратностью), колесо в прицеле меняет кратность;
  // на телефоне кнопка прицела идёт по кругу: выкл, ×2,5, ×5 (×8), выкл.
  function zoomTo(i) {
    const Z = zooms(), n = clamp(i, 0, Z.length - 1)
    if (n === rig.zi) return
    rig.zi = n; rig.zoom = Z[n]
    if (n) rig.last = n
    SND.play('click', { vol: 0.4 })
  }
  function zoomStep(d) { zoomTo(rig.zi + d) }
  function readInput() {
    const I = G.input, a = I.axis()
    const kx = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0), ky = (I.down('up') ? 1 : 0) - (I.down('down') ? 1 : 0)
    inp.gas = ky || -a.y
    inp.turn = kx || a.x
    // Танк задним ходом поворачивает как машина (Дима 10.12: «задом едешь, кнопки поворота инвертированы»):
    // A уводит корму влево. Только ввод игрока; у машины sim уже так делает, боты рулят сами.
    const me = sim.player
    if (me && me.kind === 'tank' && (inp.gas < 0 || (!inp.gas && me.speed < -0.5))) inp.turn = -inp.turn
    inp.fire = I.down('fire')
    inp.boost = I.pressed('boost')
    pickShell(I)
    if (I.pressed('zoom')) {
      if (G.isTouch) zoomTo((rig.zi + 1) % zooms().length)
      else zoomTo(rig.zi ? 0 : Math.min(rig.last, zooms().length - 1))
    }
    if (!sim.player.alive && rig.zi) zoomTo(0)
    if (wheel) {
      if (rig.zi) zoomTo(clamp(rig.zi - wheel, 1, zooms().length - 1))
      else rig.far = clamp(rig.far + wheel * FAR_STEP, 1, FAR_MAX)
      wheel = 0
    }
    // Мышь и палец крутят камеру; в прицеле медленнее (почти пропорционально кратности).
    const k = SENS / Math.pow(rig.zoom, 0.85)
    rig.yaw = wrap(rig.yaw - I.look.dx * k)
    rig.pitch = clamp(rig.pitch - I.look.dy * k, -0.55, 0.3)
  }
  // Телефон: лёгкий доводчик к видимому врагу ближе всех к центру экрана (окно |x| < 0.72, |y| < 0.66).
  function assist(dt) {
    if (!G.isTouch || !sim.player.alive) return
    let best = null, bs = Infinity
    for (const u of sim.S.units) {
      if (!u.alive || u.team !== 1 || !sim.S.pseen.has(u.id)) continue
      const s = view.screen([u.x, u.y + u.body.h * 0.5, u.z])
      if (!s.on) continue
      const x = s.x * 2 - 1, y = s.y * 2 - 1
      if (Math.abs(x) > 0.72 || Math.abs(y) > 0.66) continue
      const sc = x * x + 1.15 * y * y
      if (sc < bs) { bs = sc; best = [x, y] }
    }
    if (!best) return
    const k = Math.min(1, dt * (inp.fire ? 2.2 : 1.1)) * 0.35
    rig.yaw = wrap(rig.yaw - best[0] * k * (view.fov * Math.PI / 180) * 0.5)
    rig.pitch = clamp(rig.pitch - best[1] * k * (view.fov * Math.PI / 180) * 0.35, -0.55, 0.3)
  }
  // Прицел: луч камеры даёт точку, башня и ствол наводятся на неё с поправкой на падение снаряда.
  function laying() {
    const pl = sim.player
    aimNow = view.aim()
    const at = aimNow.sky ? aimNow.at : aimNow.at
    const m = sim.muzzleOf(pl)
    // Подкалиберный летит быстрее и прямее: наводка с его скоростью и падением.
    const SD = shellsOn() ? SHELL[pl.shell] || SHELL.ap : SHELL.ap
    const sol = aimSolve(m, at, SD === SHELL.ap ? pl.gunDef : { ...pl.gunDef, speed: pl.gunDef.speed * SD.speed, g: pl.gunDef.g * (pl.shell === 'apcr' ? 0.5 : 1) })
    inp.aimYaw = sol.yaw; inp.aimPitch = sol.pitch; inp.aimAt = at
    // Куда на самом деле уйдёт снаряд: по стволу на ту же дальность (с падением), упор в стену или технику.
    const cp = Math.cos(pl.tPitch), dir = [-Math.sin(pl.tYaw) * cp, Math.sin(pl.tPitch), -Math.cos(pl.tYaw) * cp]
    const D = Math.max(8, Math.hypot(at[0] - m[0], at[2] - m[2]))
    const r = sim.ray(m, dir, D * 1.02, pl)
    const t = r.d / pl.gunDef.speed, drop = pl.gunDef.g ? (pl.gunDef.g * t * t) / 2 : 0
    gunAt = [r.at[0], r.at[1] - drop, r.at[2]]
    gunAt.foe = !!(r.unit && r.unit.alive && r.unit.team !== pl.team)
    // Пробитие (genre-behind-battle-armor.js): good борт и корма, mid лоб, bad острый угол.
    gunAt.hint = gunAt.foe ? armorHint(r.unit, m, pl.gun, pl.shell) : ''
  }

  // ---------- отклик ----------
  let ended = false, best = G.store.get('best', 0), engine = false, lastYaw = 0
  const results = []
  let endTimer = 0, endQueued = false
  const later = (fn, ms) => { clearTimeout(endTimer); endQueued = true; endTimer = setTimeout(fn, ms) }
  const cancelEnd = () => { clearTimeout(endTimer); endQueued = false }
  const pl = () => sim.player
  const far = (at) => Math.hypot(at[0] - pl().x, at[2] - pl().z)
  const vol = (at, v = 1) => v * clamp(1 - far(at) / 140, 0.08, 1)
  const PICK = { repair: () => X.repair, ammo: () => X.ammo, speed: () => X.speedUp }
  function feel(e) {
    const me = e.u === pl()
    MF.on(e)
    switch (e.type) {
      case 'count': hud.banner(String(e.n), '', false, 0.9); SND.play('tap', { vol: 0.8, pitch: 0.8 }); break
      case 'go': hud.banner(X.go, T.subtitle || '', false, 1.6); SND.play('levelup'); SND.music.intensity(0.6, 1.5); break
      case 'shot':
        view.shot(e)
        if (me) { if (!file('fire', { vol: e.gun === 'mg' ? 0.55 : 0.9 })) BS.shot(e.gun, { me: true }); if (e.gun === 'cannon') { view.shake(0.18); view.recoil(0.03) } else if (e.gun === 'rockets') view.recoil(0.01) }
        else if (far(e.at) < 180) BS.shot(e.gun, { dist: far(e.at) })
        break
      case 'impact':
        view.impact(e)
        if (e.gun !== 'mg' && far(e.at) < 180 && !file('explode', { vol: vol(e.at, e.gun === 'cannon' ? 0.7 : 0.5) })) BS.boom({ dist: far(e.at) })
        break
      case 'hit': {
        const byMe = e.by === pl()
        if (byMe) {
          hud.hit(e.dmg, e.side === 'ricochet' ? 'ricochet' : '', e.at)
          if (!file('hit', { vol: 0.7 })) { if (e.side === 'ricochet') BS.ricochet(0.8); else BS.hit(1) }
          if (e.side === 'ricochet') hud.toast(X.ricochet)
          else if (e.side === 'track') hud.toast(X.track)
          else if (e.side === 'rear') hud.toast(X.rear)
        }
        if (me) {
          if (e.dmg > 0) { hud.hurt(e.from); view.shake(Math.min(0.6, 0.18 + e.dmg / 260)); J.hurt(Math.min(1, e.dmg / 150), { sound: false }); BS.clank(clamp(0.6 + e.dmg / 200, 0.6, 1.2)) }
          else { hud.toast(X.ricochet); BS.ricochet(1) }
          if (e.side === 'track') hud.toast(X.track)
        }
        view.hitKick(e.u, e.dmg > 0 ? Math.min(1.2, e.dmg / 120) : 0.3, e.from)
        break
      }
      case 'kill':
        view.kill(e)
        if (!file('explode', { vol: vol([e.u.x, 0, e.u.z], 1) })) BS.boom({ big: true, dist: far([e.u.x, 0, e.u.z]) })
        if (me) { hud.banner(X.destroyed, '', true, 2); view.shake(0.8); break }
        if (e.by === pl()) { hud.hit(0, 'kill', [e.u.x, e.u.y + 3, e.u.z]); hud.toast(X.kill + (e.u.name ? ' · ' + e.u.name : '')); sound('kill', 'kill'); J.hitstop(60) }
        else if (e.u.team === 0) hud.toast(X.allyDown)
        break
      case 'last': hud.banner(X.lastEnemy, '', false, 1.6); SND.play('boss', { vol: 0.5 }); SND.music.intensity(1, 1.5); break
      case 'capture': if (e.p <= 0.11) hud.banner(X.capturing, '', false, 1.4); else hud.toast(X.capturing + ' ' + Math.round(e.p * 100) + '%'); SND.play('score', { vol: 0.5 }); break
      case 'wave': hud.banner(X.wave + ' ' + e.n + '/' + e.of, '', false, 1.8); SND.play(e.n === e.of ? 'boss' : 'levelup', { vol: 0.7 }); SND.music.intensity(Math.min(1, 0.55 + e.n * 0.15), 2); break
      case 'pickup': if (me && e.kind === 'repair' && e.fixed) hud.toast(X.modFixed)
        if (me) { J.pickup(e.at, { text: (PICK[e.kind] || (() => ''))(), color: e.kind === 'repair' ? '#46d46a' : e.kind === 'ammo' ? PL.gold : PL.accent, sound: false }); SND.play(e.kind === 'repair' ? 'heal' : 'powerup', { vol: 0.8 }) } break
      case 'reload': if (me && !file('reload', { vol: 0.5 })) BS.reload(e.u.gun); break
      // Поломка модуля: своя крупно, у врага от нашего выстрела коротко.
      case 'module': { const t = X['mod' + e.m.charAt(0).toUpperCase() + e.m.slice(1)]; if (me && t) { hud.toast(t); BS.clank(0.9) } else if (e.by === pl() && t) hud.toast(t + (e.u.name ? ' · ' + e.u.name : '')); break }
      case 'boost': if (me) { hud.toast(X.boost); SND.play('dash', { vol: 0.7 }); view.shake(0.08) } break
      case 'bump': if (me) { BS.clank(0.35); view.shake(0.12) } break
      case 'shell': if (me) { hud.toast(X['shell' + e.shell.charAt(0).toUpperCase() + e.shell.slice(1)] || e.shell); SND.play('click', { vol: 0.5 }) } break
      case 'cover': {
        // Сломано укрытие: пыль и обломки, треск; рядом с игроком (или он сам давит) трясёт.
        view.breakFx(e)
        const big = e.o.prop === 'wall' || e.o.prop === 'wreck', d = far(e.at)
        if (d < 150) BS.crash({ dist: d, big })
        if (e.by === pl() || d < 12) view.shake(big ? 0.22 : 0.12)
        break
      }
      case 'won': hud.banner(e.why === 'time' ? (sim.match.on ? X.timeWin : X.timeUp) : e.why === 'capture' ? X.baseDone : X.win, '', false, 2); later(() => finish(true), MF.end(true, e.why) || 1800); break
      case 'lost': if (e.why === 'draw') hud.banner(X.draw, '', false, 2); later(() => finish(false), MF.end(false, e.why) || 1700); break
      // Вернулся в бой: камера за спиной заново.
      case 'respawn': if (me) { rig.yaw = e.u.yaw; rig.pitch = -0.08 } break
    }
  }
  // Уровень и награды (тема progress): счёт боя по событиям, итог на экране конца боя.
  const PR = T.progress !== false ? makeProgress(G.store) : null
  let run = null
  const feelSafe = (e) => { try { if (run) run.on(e); feel(e) } catch (err) { console.warn('[behind] ' + e.type, err) } }
  function finish(won) {
    if (ended) return
    ended = true
    if (ses) ses.finished()
    const S = sim.S
    if (engine) { BS.pause(); engine = false }
    const snap = sim.snapshot()
    results.push({ won, t: snap.balance.levelTime, score: S.score, kills: S.kills, balance: snap.balance })
    if (S.score > best) { best = S.score; G.store.set('best', best) }
    hud.show(false)
    MF.hide()
    file(won ? 'win' : 'lose')
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock()
    const t = snap.balance.levelTime, tt = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
    const line = X.kills + ': ' + S.kills + ' · ' + X.time + ' ' + tt
    let lines
    if (run) { try { const r = run.finish(won); lines = PR.endLines(r, X) } catch (err) { console.warn('[behind] progress', err) } run = null }
    if (won) flow.win({ title: X.win, subtitle: line, score: S.score, best, controls: lines, sound: !T.sounds.win })
    else flow.over({ title: S.draw ? X.draw : X.lose, subtitle: line, score: S.score, best, controls: lines, sound: !T.sounds.lose })
  }

  // ---------- цикл и меню ----------
  function music() {
    const S = sim.S, foes = S.units.filter((u) => u.alive && u.team === 1).length
    return clamp(0.45 + 0.1 * S.pseen.size + (1 - pl().hp / pl().maxHp) * 0.3 - (foes ? 0 : 0.2), 0.3, 1)
  }
  let musicT = 0
  function update(dt) {
    if (ses && ses.online) return netUpdate(dt)
    if (ended) return
    readInput()
    ext.step(dt, inp, feelSafe)
    if ((musicT -= dt) <= 0) { musicT = 2; if (sim.S.phase === 'fight') SND.music.intensity(music(), 2) }
  }
  // ---------- сеть ----------
  // Хозяин шагает бой за всех и шлёт снимок; гость шлёт ввод, рисует снимки хозяина и проигрывает его события.
  let mine = false
  function netUpdate(dt) {
    // Итог открыт: у гостя хозяин уже начал новый бой, итог закрывается сам.
    if (ended) { if (ses.fresh()) netAgain(); return }
    readInput()
    const r0 = ses.round, was = ses.host
    const evs = ses.before(dt, inp)
    if (ses.host !== was || ses.round !== r0 || evs === 'adopt') { view.reset(); mine = false; if (!ses.host && ses.round !== r0 && r0) cancelEnd() }
    if (ses.host) {
      const list = ext.step(dt, inp, feelSafe)
      ses.after(list, { season: view.season })
    } else {
      if (ses.season && ses.season !== view.season) view.setSeason(ses.season)
      for (const e of evs || []) feelSafe(e)
      if (ses.waiting) hud.banner(X.netHost, '', false, 0.3)
      // Своя техника появилась в бою хозяина: камера за её спиной.
      if (!ses.waiting && !mine) { mine = true; rig.yaw = pl().yaw; rig.pitch = -0.08; lastYaw = pl().yaw }
      // Итог по состоянию хозяина, если его событие won или lost сюда не дошло.
      const S = sim.S
      if ((S.won || S.lost) && !endQueued && !ended) later(() => finish(S.won), S.won ? 1800 : 1700)
    }
    if ((musicT -= dt) <= 0) { musicT = 2; if (sim.S.phase === 'fight') SND.music.intensity(music(), 2) }
  }
  // Новый бой по сети: гость попросил (у хозяина) или хозяин начал (у гостя). Открыт итог: он закрывается, и
  // flow сам зовёт start({ online }); итог ещё не показан: сразу новый бой.
  function netAgain() {
    if (!ses || !ses.online) return
    if (!(ended || sim.S.won || sim.S.lost)) return
    if (flow && (flow.state === 'win' || flow.state === 'over')) G.screens.close()
    else { cancelEnd(); start({ online: true }) }
  }
  if (NET) {
    const note = (k) => (p) => { if (ses.online && flow && flow.state === 'play' && p && p.name) hud.toast(X[k].replace('{name}', p.name)) }
    NET.on('join', note('netJoin'))
    NET.on('leave', note('netLeave'))
  }
  function render(dt) {
    const playing = !!flow && flow.state === 'play' && !ended
    if (playing) assist(dt)
    view.sync(dt)
    view.camera(dt, rig)
    if (sim.player.alive) laying()
    view.applyShake()
    hud.sync(dt, aimNow, gunAt, rig)
    MF.sync(dt, playing && G.input.down('board'))
    const p = pl()
    const turn = dt > 0 ? wrap(p.yaw - lastYaw) / dt : 0
    lastYaw = p.yaw
    // Скорость гусениц: ход корпуса и разворот (половина ширины ~1,6 м), на месте траки тоже лязгают.
    if (engine) BS.update(dt, { throttle: playing ? inp.gas : 0, speed: p.speed, top: p.body.top, turn, track: Math.abs(p.speed) + Math.abs(turn) * 1.6, boost: p.boostT > 0, alive: p.alive, on: playing })
    weather.update(dt, view.land ? L.camera.position : undefined)
    L.render()
  }
  function begin() {
    cancelEnd()
    ended = false
    G.time.reset()
    hud.show(true)
    MF.begin()
    const p = pl()
    // Танк: дизель и траки; машины по виду: грузовик, багги, остальное легковое.
    BS.motor(p.kind === 'tank' ? 'tank' : p.kind === 'truck' ? 'truck' : p.kind === 'buggy' ? 'buggy' : 'car', p.cls)
    engine = true
    lastYaw = p.yaw
    rig.yaw = p.yaw; rig.pitch = -0.08; rig.zi = 0; rig.zoom = 1; rig.last = 1
    run = PR ? PR.battle(sim) : null
  }
  function start(o) {
    cancelEnd()
    mine = false
    const guest = ses ? !ses.start(!!(o && o.online)) : false
    sim.reset(1 + Math.floor(Math.random() * 1e6))
    // Время года: random заново на каждый бой; меню могло поменять T.season перед стартом. Гость берёт время
    // года хозяина из его снимка.
    if (!guest && (T.season === 'random' || seasonOf(T) !== view.season)) view.setSeason(seasonOf(T))
    view.reset()
    begin()
    SND.music.intensity(0.4, 1)
    ext.begin('')
  }
  function focus(name) {
    if (!sim.focus(name)) return
    view.reset()
    begin()
    ext.begin(name)
  }
  const loop = G.loop(update, render)
  const controls = G.isTouch ? X.touchBattle : X.keysBattle
  let flow = null
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || T.intro || '', controls, lang: T.lang, loop, music: T.music, orientation: 'landscape', start,
    menu: () => { cancelEnd(); hud.show(false); MF.hide(); ended = true; if (engine) { BS.pause(); engine = false } if (ses) ses.stop() },
    pause: () => { if (flow && flow.state === 'pause') ext.pause(true) },
    resume: () => ext.pause(false),
    mainMenu: G.title ? G.title.of(rawMenu, battleMenu(G, L, T)) : undefined,
    ...(ONLINE ? { online: ONLINE } : {}),
  })

  // ---------- проверка ботом: те же кнопки и та же мышь, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { cam: { yaw: Math.round(rig.yaw * 100) / 100, pitch: Math.round(rig.pitch * 100) / 100 }, warnings: warnings.slice(0, 4) }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const ai = battleBot(T, A)
    const held = {}, t0 = performance.now()
    const set = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const k = ai.decide(s, (performance.now() - t0) / 1000)
      for (const a of ['left', 'right', 'up', 'down']) set(a, k[a])
      set('fire', k.fire)
      if (k.boost) await bot.press('boost', 40)
      // Камеру на цель: столько же движения мыши, сколько понадобилось бы игроку.
      if (k.aimAt) {
        const c = L.camera.position, dx = k.aimAt[0] - c.x, dy = k.aimAt[1] - c.y, dz = k.aimAt[2] - c.z
        const wy = Math.atan2(-dx, -dz), wp = Math.atan2(dy, Math.hypot(dx, dz))
        const kk = SENS / Math.pow(rig.zoom, 0.85)
        bot.look(-wrap(wy - rig.yaw) / kk * 0.6, -(wp - rig.pitch) / kk * 0.6)
      }
      await bot.wait(40)
    }
    for (const a of Object.keys(held)) set(a, false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  // Прогрев шейдеров под меню.
  view.reset()
  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  const api = { theme: T, warnings, L, sim, view, hud, flow, loop, results, focus, arena: A, keysToBattle, rig, coneOf, SENS }
  if (ses) api.net = ses
  ext.attach(api)
  globalThis.__behind = api
  return api
}
