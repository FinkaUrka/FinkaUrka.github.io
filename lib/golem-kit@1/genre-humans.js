/*
 * genre-humans.js: люди, монстры и звери кодом (look3d-human.js, look3d-beast-*.js) в движках вместо фигур и моделей.
 *
 * Выключатели (Дима 01.12, castMode в genre-beasts.js): шутер без поля темы — зомби и звери кодом, humans: true — все;
 * арены вида сверху — все кодом по умолчанию; город — у реализма (style: 'real') по умолчанию, в мультяшных стилях только
 * адресом ?ghuman=1 (30.11, 01.12); humans: false и ?ghuman=0 — прежние.
 * foeCode(враг, режим): { beast } или { monster } или null. humansOn(T) — прежний выключатель «люди по полю или адресу».
 * Кровь только по просьбе игрока (Дима 01.12 вечером): пятна крови на одежде зомби — при gore: true в теме
 * (humanCast(L, { gore })), иначе зомби рваный и в пятнах кожи, но без крови.
 *
 *   if (humansOn(T)) { const cast = humanCast(L, { unit: 1.59 })
 *     const o = cast.actor({ seed, look: { color, pants, ... }, hold: 'pistol', scale: 1.15 })   // как фигура: o.position,
 *     o.rotation.y, o.visible, o.scale, o.play('idle' | 'walk' | 'run' | 'attack' | 'die'), o.move(v), o.strike(t)
 *     cast.state(o, e.st, { at: герой, ranged })   // прицел, выстрел, удар по состоянию врага движка
 *     cast.update(dt) }                            // каждый кадр после расстановки, до L.render
 * Обёртка — пустая группа сцены: движок двигает её как прежнюю фигуру (пулы, гибель, уход под землю), человек
 * берёт с неё место, поворот, рост и видимость. Шаг и бег — по смещению (ноги не скользят), вбок и назад — сами.
 * unit: рост прежней фигуры при масштабе 1 (вид сверху 1,59 м; шутер 1,75 м — зона попадания body() genre-fps-ai.js).
 * fixed: рост ровно unit · масштаб (шутер: голова в зоне попадания), иначе свой рост человека вокруг него (±8 %).
 * split: ноги бегут по ходу, корпус целится (шутер во взрослом бою, look3d-human-motion.js M.split); смерть по удару —
 * w.userData.dir (куда летел удар), power, up (взрыв), slump (оседает) перед w.play('die').
 */
import * as THREE from 'three'
import { makeHumans } from './look3d-human.js'
import { holdOf } from './look3d-human-arms.js'
import { PROPS } from './look3d-human-skel.js'
import { BESTIARY, beastName, beastByWords, beastText, isCreatureLook, tintOf } from './genre-bestiary.js'
import { castMode, beastFoe } from './genre-beasts.js'
import { BEASTS } from './look3d-beast-skel.js'

export { castMode, beastFoe }

/** Включены ли люди кодом: ?ghuman=1|0 в адресе сильнее темы; тема humans: true | 'on'. */
export function humansOn(theme, href) {
  const src = href !== undefined ? String(href || '') : (typeof location !== 'undefined' && location ? String(location.search || '') : '')
  const m = /[?&#]ghuman=([01])(?:&|$)/.exec(src)
  if (m) return m[1] === '1'
  return !!(theme && (theme.humans === true || theme.humans === 'on' || theme.humans === 1))
}

// Вид прежней фигуры (L.character) -> внешность человека: цвета одежды и кожи, причёска, шлем и кепка, телосложение.
const HAIR = { short: 'short', long: 'long', ponytail: 'ponytail', bun: 'bun', spiky: 'short', bald: 'bald', curly: 'curly' }
export function lookOf(look = {}) {
  const o = {}
  if (typeof look.color === 'string') o.color = look.color
  if (typeof look.pants === 'string') o.pants = look.pants
  if (typeof look.skin === 'string') o.skin = look.skin
  if (typeof look.hair === 'string' && look.hair[0] === '#') o.hairColor = look.hair
  if (HAIR[look.hairStyle]) o.hair = HAIR[look.hairStyle]
  if (look.beard !== undefined) o.beard = !!look.beard
  if (look.build && ['slim', 'normal', 'strong', 'heavy'].includes(look.build)) o.build = look.build
  if (look.build === 'small') o.age = 'child'
  const helm = look.helmet
  if (helm === 'cap' || helm === 'hat') o.cap = true
  else if (helm && helm !== 'none' && helm !== 'hood') o.helmet = true
  if (look.kind === 'armored' || look.kind === 'soldier') { o.kind = 'soldier'; if (helm === undefined) o.helmet = true }
  if (look.gender) o.gender = look.gender
  return o
}
// Можно ли нарисовать вид человеком (люди, бойцы в броне; не роботы, не зверьки, не своя модель из деталей).
export const humanKind = (look) => !look || !look.kind || look.kind === 'human' || look.kind === 'armored' || look.kind === 'soldier'

// Монстры кодом (look3d-human-kinds.js) вместо прежних врагов при том же выключателе: зомби темы (модель Zombie, слово
// в имени или id, зеленоватая кожа человека), робот (kind robot), слизень (kind blob), зверёк kind creature — чудище
// (рога, тяжёлый, панцирь) или пришелец. Звери на четырёх ногах — кодом (genre-beasts.js beastFoe), летуны и краб остаются моделями бестиария (их тело
// не ложится в зону попадания стоячего человека), фигуры из деталей темы (model: [...]) и другие модели, названные
// темой, — прежние.
const MODEL_KIND = {
  Zombie: 'zombie', Alien: 'alien', Alien_2: 'alien', Fish_2: 'alien', Squidle: 'alien', Frog: 'alien', Mushroom_King: 'brute',
  Demon: 'brute', Demon_2: 'brute', Blue_Demon: 'brute', Giant: 'brute', Orc: 'brute', Goblin: 'brute', Yeti_2: 'brute', Monkroose: 'brute', Dino: 'brute',
  Green_Blob: 'blob', Green_Spiky_Blob: 'blob', Pink_Slime: 'blob', Mushnub: 'blob',
}
function greenish(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return false
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (d < 0.08 || max < 0.25 || max !== g) return false
  const h = (((b - r) / d + 2) * 60 + 360) % 360
  return h > 65 && h < 170
}
/** Вид монстра кодом для врага темы ({ id, name, look, model }) или null (прежняя фигура или модель). */
export function monsterKind(def) {
  if (!def || typeof def !== 'object' || (Array.isArray(def.model) && def.model.length)) return null
  const look = def.look && typeof def.look === 'object' ? def.look : {}
  const named = beastName(look.model)
  if (named) return named === 'Zombie' ? 'zombie' : null
  if (look.kind === 'robot') return 'robot'
  if (look.kind === 'blob' || look.shape === 'blob') return 'blob'
  const model = beastByWords(beastText(def.name, def.id))
  if (isCreatureLook(look)) {
    if (look.tail === 'long' || (model && BESTIARY.models[model] && BESTIARY.models[model].arch === 'quad')) return null
    if (model) return MODEL_KIND[model] || null
    return look.horns || look.build === 'heavy' || look.build === 'strong' || look.shape === 'round' ? 'brute' : 'alien'
  }
  if (!humanKind(look)) return null
  if (model && (MODEL_KIND[model] === 'zombie' || MODEL_KIND[model] === 'brute')) return MODEL_KIND[model]
  return greenish(look.skin) ? 'zombie' : null
}
// Поля вида темы -> опции монстра: рога, хвост, панцирь (круглый), шипы. gore: кровь на зомби (только по просьбе игрока).
export function monsterOpts(look = {}, kind, gore = false) {
  const o = { ...lookOf(look), kind }
  if (kind === 'zombie' && !gore) o.blood = 0
  if (look.horns) { o.horns = true; o.spikes = kind === 'blob' }
  if (look.tail) o.tail = true
  if (look.shape === 'round') o.shell = true
  if (kind !== 'zombie' && typeof look.color === 'string' && !o.skin && kind !== 'robot') o.skin = look.color
  return o
}

/**
 * Кем рисовать врага темы при режиме castMode (genre-beasts.js): { beast: 'wolf' } зверь кодом, { monster: 'zombie' }
 * монстр кодом, null — решает движок (люди кодом при 'all' или прежняя фигура и модель). 'monsters' (шутер без поля):
 * только зомби и звери; 'all': все монстры и звери.
 */
export function foeCode(def, mode) {
  if (!mode) return null
  const beast = beastFoe(def)
  if (beast) return { beast }
  const mk = monsterKind(def)
  if (!mk || (mode !== 'all' && mk !== 'zombie')) return null
  return { monster: mk }
}
// Поля вида темы -> опции зверя: цвет шерсти (тёмный приподнят, не силуэт), грива по рогам.
export function beastOpts(look = {}, kind) {
  const o = { kind }
  if (typeof look.color === 'string') o.color = tintOf(look.color) || look.color
  if (look.horns) o.spikes = true
  if (look.build === 'heavy' || look.build === 'strong') o.build = 'heavy'
  else if (look.build === 'slim') o.build = 'slim'
  return o
}

const AIMING = { wind: 1, aim: 1, volley: 1, fan: 1 }

// Стенд выбора размера головы мульта (решает Дима): ?ghead=1.8 — голова мульта крупнее (по умолчанию 1,55), до сборки тел.
function headTry() {
  try {
    const m = /[?&]ghead=([0-9.]+)/.exec(String(globalThis.location && globalThis.location.search || ''))
    if (m) PROPS.toon.head = Math.min(2.4, Math.max(1, +m[1] || PROPS.toon.head))
  } catch (_) {}
}

export function humanCast(L, o = {}) {
  headTry()
  const unit = o.unit || 1.59
  let H = null
  const actors = []
  // ground: земля под ногами (x, z, y) => высота | null (look3d-feet.js, лестницы и ящики уровня); feet: false — ровная
  // плоскость тела, как до 03.12
  // style, bodies (optional, look3d-human.js): the skeleton style and own bodies of a game (tactical shooter); unset as before
  const hs = () => H || (H = makeHumans(L, { max: o.max || 96, nearScale: o.nearScale, ground: o.ground, feet: o.feet, style: o.style, bodies: o.bodies }))
  const _p = new THREE.Vector3()

  function actor(a = {}) {
    const h = hs()
    // a.beast: зверь кодом (look3d-beast-*.js), рост — его свой (fixed: ровно nominal вида, как зона попадания шутера)
    const base0 = a.beast ? { ...beastOpts(a.look, a.beast), ...(a.fixed ? { height: BEASTS[a.beast].nominal } : {}) } : { ...(a.kind ? monsterOpts(a.look, a.kind, !!o.gore) : lookOf(a.look)), ...(a.fixed ? { age: 'adult' } : {}) }
    const p = h.add({ ...base0, ...(a.opts || {}), seed: a.seed !== undefined ? a.seed : undefined, hold: a.beast ? '' : holdOf(a.hold || (a.look && a.look.weapon) || ''), drive: 'game' })
    const w = new THREE.Group()
    w.name = 'golem-human'
    const base = a.scale || 1
    w.userData = { human: true, p, base, unit: a.unit || unit, fixed: !!a.fixed, mode: '', st: '', t: 0 }
    w.scale.setScalar(base)
    if (!p) { w.play = w.move = w.strike = () => {}; return w }
    p.visible = false
    if (a.split) p.M.split = true
    w.play = (mode) => {
      // power: сила толчка рэгдолла (сбит машиной: по её скорости), иначе 1.
      if (mode === 'die') { const u = w.userData; if (!p.dead) p.die({ from: u.from || undefined, power: u.power || undefined, dir: u.dir || undefined, up: u.up, slump: !!u.slump }); return w }
      if (p.dead && (mode === 'idle' || mode === 'run' || mode === 'walk')) p.revive()
      if (mode === 'attack') p.attack({ kind: p.hold && p.hold !== 'pistol' ? 'swing' : 'attack' }) // у монстра 'attack' — приём вида
      return w
    }
    w.move = () => w
    w.strike = () => { p.attack({ kind: p.hold && p.hold !== 'pistol' ? 'swing' : 'attack' }); return w }
    w.speed = 1
    w.loaded = true
    w.person = p
    if (L.scene && a.add !== false) L.scene.add(w)
    actors.push(w)
    return w
  }

  // Состояние врага движка: прицел на цель (ranged: стрелок), выстрел на выходе из прицела, удар на замахе.
  function state(w, st, s = {}) {
    const p = w.person, u = w.userData
    if (!p || p.dead) { u.st = st; return }
    const ranged = !!s.ranged && (p.hold === 'pistol' || p.hold === 'rifle')
    // монстр без ствола (плевун, медуза): выстрел — бросок или удар вида
    const spit = !!s.ranged && !ranged && p.kind !== 'human'
    const aiming = ranged && (AIMING[st] || s.alert)
    if (aiming && s.at) { _p.set(s.at.x, s.at.y !== undefined ? s.at.y : 1.2, s.at.z); p.aim(_p) } else p.aim(null)
    if (st !== u.st) {
      if (ranged && AIMING[u.st]) p.shoot()
      else if (spit && AIMING[u.st]) p.attack()
      else if (!ranged && (st === 'wind' || st === 'slam')) p.attack({ kind: p.hold === 'club' ? 'swing' : st === 'slam' ? (p.kind !== 'human' ? 'slam' : 'swing') : 'attack' })
    } else if (ranged && st === 'aim' && s.t !== undefined && s.t > u.t + 0.05) p.shoot() // очередь: таймер снова взвёлся
    u.st = st
    if (s.t !== undefined) u.t = s.t
  }

  function shown(w) { for (let n = w; n; n = n.parent) { if (!n.visible) return false; if (n === L.scene) return true } return false }

  function update(dt) {
    if (!H) return
    for (const w of actors) {
      const p = w.person
      if (!p) continue
      const on = shown(w)
      p.visible = on
      if (!on) continue
      w.getWorldPosition(p.position)
      p.yaw = w.rotation.y
      const u = w.userData, sx = w.scale.x
      // рост: прежний рост фигуры на её масштаб; у своего роста человек выше или ниже на свою долю
      // зверь: свой рост (м) на масштаб обёртки; unit больше 1,75 (вид сверху) — крупнее в ту же долю
      p.scale = p.M.beast ? (sx * p.look.height * u.unit / 1.75) / p.F.height : (u.unit * sx * (u.fixed ? 1 : p.look.height / 1.75)) / p.F.height
      // шутер приседает врага сжатием по высоте: у человека это присед
      p.crouch = w.scale.y < sx * 0.85
    }
    H.update(dt)
  }

  // для проверок и замеров со стенда: сколько людей, сколько нарисовано вблизи и вдали, рэгдоллов
  try { globalThis.__humansStat = () => (H ? { count: H.count, drawn: H.drawn, ragdolls: H.ragdolls, style: H.style } : { count: 0 }) } catch (_) {}
  return {
    actor, state, update, lookOf,
    get humans() { return H },
    remove(w) { const i = actors.indexOf(w); if (i >= 0) actors.splice(i, 1); if (w.person) w.person.remove(); w.removeFromParent() },
  }
}
