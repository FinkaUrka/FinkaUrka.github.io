/*
 * genre-topdown-city-feel.js: отклик города для genre-topdown.js: каждое событие города видно и слышно.
 * Звук через сведение набора (audio-voices.js): файл темы sounds.horn siren engine crash cash с ролью события или
 * звук набора (horn, siren, crash, buy) из точки (тише и глуше вдали). Мотор: один голос на машину героя
 * (Golem.sound.engine, тихо; файл sounds.engine играет раз, когда герой сел); машины потока мотора не дают. Гудок и сирена слышны только рядом и не чаще
 * раза в 0,7 с и 1,5 с. Бизнес куплен (bought): надпись над входом, строка дохода и конфетти; доход бизнесов
 * (cash с why 'income') звучит тише прочих денег.
 *   const cf = makeCityFeel({ T, L, G, hud, view, src, file, at2, pad })
 *   cf.on(e) -> true, если событие города; cf.update(dt) каждый шаг: мотор и кнопки телефона; cf.stop() в меню
 */
import { cityMusicTrim, makeCityAmbience } from './genre-topdown-city-sound.js'
import { onRoad, BX, BZ } from './genre-topdown-city-plan.js'

export const CAR_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M2.6 15.2v-3.1l2.3-5.3h9.4l3.5 4.1 2.6.9c.9.3 1.5 1.1 1.5 2v1.4h-1.7a2.7 2.7 0 0 1-5.4 0H9.7a2.7 2.7 0 0 1-5.4 0z"/><circle cx="7" cy="15.6" r="1.8"/><circle cx="17.5" cy="15.6" r="1.8"/></svg>'
export const BRAKE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6.2"/><path d="M12 8.7v3.9M12 15.5v.2M4.3 6.6a9.4 9.4 0 0 0 0 10.8M19.7 6.6a9.4 9.4 0 0 1 0 10.8"/></svg>'

// Педали телефона с камерой из-за спины (genre-topdown.js): газ — стрелка вверх, тормоз и задний ход — вниз.
export const GAS_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 3.2 20 13h-4.6v7.6H8.6V13H4z"/></svg>'
export const REV_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 20.8 4 11h4.6V3.4h6.8V11H20z"/></svg>'

export function makeCityFeel({ T, L, G, hud, view, src, file, at2, pad }) {
  const SND = G.sound, J = L.juice, P = L.palette, X = T.texts
  let eng = null, hornT = 0, sirenT = 0, clock = 0, btn = ''
  // Звук улицы (genre-topdown-city-sound.js): музыка тише, гул потока, шаги, гомон, гудки и сирены.
  cityMusicTrim(G)
  const amb = makeCityAmbience(G, T), ast = { x: 0, z: 0, foot: true, moving: false, run: false, surface: 'walk', cars: null, peds: null, stars: 0, cops: [] }
  const surfaceAt = (c, x, z) => {
    if (onRoad(c, x, z)) return 'road'
    const b = c.blocks.find((q) => Math.abs(q.x - x) < BX / 2 && Math.abs(q.z - z) < BZ / 2)
    return b && b.kind === 'park' ? 'grass' : 'walk'
  }
  const here = (x, z, vol) => at2(x, z, vol)
  // Lumina (?gsfx=lumina, genre-topdown-city-lumina.js): amb.play даёт звук события записью, иначе прежний.
  const play = (key, name, o, e) => { if (!amb.play(key, o, e) && !file(key, o)) SND.play(name, o) }
  const cash = (n) => (n < 0 ? '-$' : '+$') + Math.abs(n)
  const mine = (id) => !!src.S.city.car && src.S.city.car.id === id
  function on(e) {
    const S = src.S, H = S.hero
    switch (e.type) {
      case 'enter': if (!amb.play('enter', {}, e) && !file('engine', { vol: 0.5 })) SND.play('open', { vol: 0.6 }); L.fx.dust([e.x, 0.2, e.z]); break
      case 'exit': if (!amb.play('exit', {}, e)) SND.play('back', { vol: 0.6 }); break
      case 'jack': L.fx.text([e.x, 2.6, e.z], X.jacked, { color: P.gold, size: 22 }); SND.play('swing', { vol: 0.6 }); break
      case 'horn': if (clock - hornT > 0.7 && Math.hypot(e.x - H.x, e.z - H.z) < 26) { hornT = clock; play('horn', 'horn', here(e.x, e.z, 0.5), e) } break
      case 'siren': if (clock - sirenT > 1.5) { sirenT = clock; play('siren', 'siren', here(e.x, e.z, 0.45), e) } break
      case 'crash': {
        const own = mine(e.car) || mine(e.other)
        if (!own && Math.hypot(e.x - H.x, e.z - H.z) > 30) break
        // Искры, осколки и пыль в точке удара (genre-topdown-city-fx.js); о столб и дерево глуше, о машину громче.
        if (view.city && view.city.crash) view.city.crash(e, own)
        else L.fx.burst([e.x, 0.8, e.z], { colors: ['#ffd23a', '#ffffff', '#c3cbd8'], count: own ? 10 : 6, speed: 5, up: 2, life: 0.35, size: 0.2, shape: 'spark' })
        play('crash', 'crash', here(e.x, e.z, Math.min(1, 0.35 + e.k * 0.05)), e)
        if (e.prop === 'lamp' || e.prop === 'hydrant') SND.play('hit_metal', here(e.x, e.z, Math.min(0.8, 0.3 + e.k * 0.04)))
        if (own) L.fx.shake(Math.min(0.5, e.k * 0.035), 0.25)
        break
      }
      // Аркада (genre-ballcar.js): подскок, отрыв с трамплина, посадка, занос, рывок, упор в край трамплина.
      case 'hop': case 'jump': SND.play('jump', { vol: 0.5 }); L.fx.dust([e.x, 0.2, e.z]); break
      case 'land': SND.play('land', { vol: Math.min(0.9, 0.3 + e.hit * 0.06) }); L.fx.dust([e.x, 0.2, e.z]); if (e.hit > 7 && J && J.shake) J.shake(Math.min(0.012, e.hit * 0.001), 180); break
      case 'drift': SND.play('swing', { vol: 0.4 }); break
      case 'boost': SND.play('boost', { vol: 0.6 }); L.fx.burst([e.x || H.x, 0.5, e.z || H.z], { colors: [P.accent, '#ffffff'], count: 8, speed: 5, life: 0.3, size: 0.18, shape: 'spark' }); break
      case 'bump': SND.play('hit_metal', { vol: 0.5 }); break
      case 'burn': if (e.hero) { hud.banner(X.carFire, '', true, 2.4); SND.play('deny') } break
      case 'carBoom': J.stain([e.x, 0, e.z], 'dent', { size: 3 }); break
      case 'carHit': L.fx.burst([e.x, 1, e.z], { colors: ['#ffffff', '#ffd23a'], count: 4, speed: 4, life: 0.25, size: 0.16, shape: 'spark' }); SND.play('hit_metal', { vol: 0.35 }); break
      case 'pedDown':
        if (view.city) view.city.down(e.id, e.vx, e.vz)
        L.fx.burst([e.x, 0.9, e.z], { colors: ['#b3202a', '#ffffff'], count: 8, speed: 4, up: 2, life: 0.5, size: 0.22 })
        if (e.vx || e.vz) L.fx.shake(0.12, 0.15)
        SND.play('hit_flesh', here(e.x, e.z, 0.6))
        break
      case 'wanted': hud.banner(X.wantedUp + ' ' + '★'.repeat(e.n), e.why === 'red' ? X.redLight : '', true, 1.8); play('siren', 'siren', { vol: 0.6 }); SND.music.intensity(Math.min(1, 0.55 + 0.09 * e.n), 1.5); break
      case 'escaped': hud.banner(X.escaped, '', false, 2); SND.play('levelup', { vol: 0.7 }); SND.music.intensity(0.35, 2); break
      case 'cash': L.fx.text([e.x, 2.3, e.z], cash(e.n), { color: e.n > 0 ? '#8dffa6' : P.danger, size: e.why === 'pickup' ? 22 : 26 }); if (e.n > 0) play('cash', 'buy', { vol: e.why === 'income' ? 0.3 : 0.7 }); break
      case 'bought':
        hud.banner(X.bought, e.name + ' · ' + X.income.replace('{n}', e.income).replace('{m}', e.every), false, 3)
        L.fx.text([e.x, 2.8, e.z], X.bought, { color: P.gold, size: 24 }); L.fx.confetti([e.x, 2, e.z], { sound: false }); SND.play('powerup')
        break
      case 'robStart': hud.banner(X.robbing, '', true, 2); SND.play('deny'); break
      case 'robbed': hud.banner(X.robbed, cash(e.cash), false, 2.2); L.fx.confetti([e.x, 2, e.z], { sound: false }); break
      case 'healed': L.fx.text([e.x, 2.3, e.z], X.healed, { color: '#69ff7e', size: 22 }); SND.play('heal'); break
      case 'repaired': L.fx.text([e.x, 2.6, e.z], X.repaired, { color: '#9fe8ff', size: 22 }); SND.play('powerup'); break
      case 'noCash': hud.banner(X.noCash, '$' + e.need, true, 1.6); SND.play('deny'); break
      case 'wasted': hud.banner(X.lifeLost, X.lives + ': ' + e.lives, true, 2.6); J.slowmo(0.3, 0.6); SND.play('lose', { vol: 0.6 }); SND.music.intensity(0.35, 2); break
      case 'deploy': SND.play('spawn', here(e.x, e.z, 0.6)); break
      case 'fireCall': break // сирена пожарной идёт событием siren
      case 'fireOut': SND.play('splash', here(e.x, e.z, 0.5)); break
      case 'mission': hud.banner(e.name, e.text, false, 3.2); SND.play('levelup'); break
      case 'missionStep': hud.banner(e.text, '', false, 2); SND.play('coin'); break
      case 'missionDone': hud.banner(X.done, e.pay ? cash(e.pay) : '', false, 2.2); SND.play('fanfare'); L.fx.confetti([H.x, 2, H.z], { sound: false }); break
      case 'missionFail': hud.banner(X.failed, e.name, true, 2.2); SND.play('deny'); break
      case 'item': J.pickup([e.x, 1, e.z], { text: e.n + ' / ' + e.m, color: P.accent, name: 'gem' }); break
      default: return false
    }
    return true
  }
  // Кнопки телефона: «машина» видна у машины и за рулём; за рулём вместо боя ручник (и педали газа и тормоза у
  // камеры из-за спины).
  function buttons(mode) {
    if (!pad || !pad.set || mode === btn) return
    btn = mode
    const car = mode === 'car'
    pad.set('use', { hidden: mode === 'foot' })
    pad.set('brake', { hidden: !car })
    pad.set('gas', { hidden: !car }); pad.set('rev', { hidden: !car })
    for (const a of ['fire', 'dash', 'melee', 'reload']) pad.set(a, { hidden: car })
    if (car) pad.set('next', { hidden: true })
  }
  function update(dt) {
    clock += dt
    const S = src.S, K = S.city, car = K.car
    // Мотор: один тихий голос, высота по скорости (Lumina: и шаг игры dt — газ по разгону, genre-topdown-city-lumina.js).
    // Пешком с Lumina глохнет только мотор: прежний путь (stop) глушил и улицу, а amb.update ниже тут же заводил её
    // заново — новые узлы каждый кадр (замер 01.12: 287 в секунду, поток звука 0,04 от реального, звук пропадал).
    // То же в прежних звуках (решение Димы 02.12): пешком глохнет только свой мотор, улица живёт дальше.
    if (car && !S.won && !S.lost) {
      if (!eng) eng = amb.engine({ kind: 'car', vol: 0.4 })
      if (eng) eng.set(Math.min(1, Math.abs(car.v) / 17), 0, dt)
    } else if (eng) { eng.stop(); eng = null }
    buttons(car ? 'car' : src.city && src.city.nearCar(S.hero, 3.5) ? 'near' : 'foot')
    if (!S.won && !S.lost && src.city && src.city.plan) {
      const H = S.hero
      ast.x = H.x; ast.z = H.z; ast.foot = !car && !(H.down > 0); ast.moving = !!H.moving || H.dashT > 0; ast.run = H.dashT > 0
      ast.surface = surfaceAt(src.city.plan, H.x, H.z); ast.cars = K.cars; ast.peds = K.peds; ast.stars = K.stars
      ast.cops = K.cars.filter((q) => q.ctl === 'cop' && !q.dead)
      ast.mine = car
      // Визг: снос вбок или юз и пробуксовка (car.skid, genre-topdown-city-drive.js).
      ast.slip = car && !car.dead ? Math.max(Math.abs(car.s || 0), (car.skid || 0) * 5.5) : 0
      amb.update(dt, ast)
    } else amb.stop()
  }
  function stop() { if (eng) { eng.stop(); eng = null } amb.stop() }
  return { on, update, stop }
}
