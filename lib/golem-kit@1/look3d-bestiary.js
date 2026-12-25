/*
 * look3d-bestiary.js: бестиарий для look3d.js — готовые модели монстров с анимацией вместо фигур из шаров
 * (docs/golem-engine-godot-2026-11-27.md, этап 2). Модели CC0 (Quaternius) лежат папкой golem-models@1 рядом
 * с набором, список и клипы — look3d-bestiary-data.js, разбор темы и таблица имён — genre-bestiary.js.
 *
 *   await L.bestiary.preload(['Orc', 'Wolf'])     до старта боя; экран загрузки набора ждёт (Golem.loading)
 *   const o = L.bestiary.actor('Wolf', { height: 1.75, color: '#5a4a3a', color2, size: 1.2, fallback: () => L.character({ ... }) })
 *   o.move(3.2)                      скорость по земле в м/с: стоит, идёт или бежит; клип в темпе скорости
 *   o.play('run' | 'walk' | 'idle')  то же без скорости (o.speed — множитель темпа, как у L.character)
 *   o.play('attack' | 'hit')         разовый клип поверх: вход 0,12 с, выход 0,15 с
 *   o.strike(0.5)                    замах: кадр удара клипа придётся на момент через 0,5 с; o.onStrike() в этот момент
 *   o.play('die')                    гибель: клип раз, остаётся последний кадр; play('idle' | 'run') или move поднимает
 *
 * actor() отвечает сразу: если модель уже загружена (preload), в обёртке она; если нет — фигура fallback()
 * (прежний персонаж), модель встанет на её место, когда придёт. Не загрузилась: остаётся фигура, игра не падает.
 * height — рост врага-человека в единицах сцены при масштабе обёртки 1 (без него рост человека набора): модель
 * получает height × rel × size
 * (rel — рост модели относительно человека из манифеста: волк 0,62, великан 1,25), фигура fallback при fit: true
 * приводится к height. Летуны висят над землёй (fly манифеста, не выше 0,45 роста: зона попадания у земли).
 * Толпа: шагов анимации за кадр не больше бюджета качества (BUDGET), остальным позы обновляются через кадры.
 * Перекраска: color — главный материал модели (*_Main), color2 — второй (*_Secondary); цвет темы не темнее предела
 * (tintOf в genre-bestiary.js): модель не превращается в тёмный силуэт, глаза и зубы остаются своими.
 * Свой монстр (этап 4, поля genre-monster.js, сборка look3d-monster.js): имя 'Wolf#k1' несёт номер набора полей темы
 * (или own: { hue, eyes, skin, scale, add, vary } у своего кода): поворот оттенка, цвет глаз и кожи, пропорции, насадки. Насадки
 * вклеены в геометрию тела, цвет и тон особи — свой буфер цвета: материалов и вызовов отрисовки не прибавляется.
 * Особи одного вида чуть разные (рост, ширина, тон): varyOf; хвост адреса gvary=0 — клоны.
 * Экономия (замер и разбор: docs/golem-models-quaternius-2026-11-27.md, «Этап 2»):
 * - скелет модели вне дерева сцены (detachRig в look3d-gltf.js): кости считаются только после шага анимации;
 * - кто не попал в кадр камеры, тому анимация не считается совсем (догоняет, когда появится);
 * - дальним шаг анимации реже; скрытые (в пуле) не считаются и вынимаются из дерева сцены;
 * - настоящая тень (второй проход по сетке) у нескольких ближних (SHADOWS), у остальных пятно под ногами;
 *   обводка стиля до OUTLINE_FAR.
 *
 * Малое дерево анимации (по образцу AnimationTree Godot: BlendSpace1D, TimeScale, OneShot): веса покоя, шага и бега
 * по скорости, темп клипа от скорости врага, разовые удар и боль с плавным входом и выходом, гибель в конце клипа.
 */
import * as THREE from 'three'
import { BESTIARY, beastName, tintOf } from './genre-bestiary.js'
import { cleanOwn, hasOwn, ownOf, splitName, varyOf, VARY } from './genre-monster.js'
import { ownMaterial } from './look3d-parts.js'
import { vertexColors } from './look3d-gltf.js'
import { ownBones, ownParts, ownShape, restPose, retone } from './look3d-monster.js'

// Высота полёта не больше этой доли роста модели.
export const MAX_FLY = 0.45
// Родной темп клипов по архетипу, в ростах модели в секунду: [шаг, бег].
export const PACE = { biped: [0.85, 2.3], quad: [1.4, 4.4], blob: [0.9, 1.7], flyer: [1.1, 2.6], flyerArms: [1, 2.4] }
const FADE_IN = 0.12, FADE_OUT = 0.15, BLEND = 9
// Шаг анимации по расстоянию до камеры: ближе NEAR каждый кадр, до MID через кадр, дальше раз в четыре.
const NEAR = 14, MID = 28
// Настоящая тень скелетной модели — второй проход по её сетке (у модели 5-8 тысяч треугольников): она у SHADOWS
// самых крупных в кадре (расстояние до камеры в ростах модели: ближние и босс), у остальных пятно под ногами; на
// низком качестве карты теней нет вовсе. Предел только по расстоянию не годился: в толпе fps все сорок врагов
// стоят вплотную к герою и тень получали все, а в виде сверху камера далеко и тени не было ни у кого.
// Обводка стиля (вторая сетка на тех же костях) — до OUTLINE_FAR.
const OUTLINE_FAR = { high: 22, mid: 12, low: 8 }
export const SHADOWS = { high: 24, mid: 10, low: 0 }
// Позу чаще не считаем (секунды между шагами): на высоком качестве каждый кадр, на среднем и низком не чаще
// 50 раз в секунду — при 60 кадрах это через кадр (30 поз в секунду), при 50 кадрах и ниже каждый кадр.
const POSE_STEP = { high: 0, mid: 0.02, low: 0.02 }
// Бюджет: сколько моделей получают шаг анимации за кадр (по качеству сцены). Врагов в кадре больше: FULL самых
// крупных (ближние и босс) получают позу как обычно, остальные делят остаток бюджета — клип идёт в своём темпе,
// поза обновляется через кадры. Шаг анимации одной модели стоит около 0,06 мс на компьютере (клипы, кости, их
// текстура): двадцать шагов за кадр на телефоне заметнее, чем отрисовка тех же моделей.
export const BUDGET = { high: 28, mid: 10, low: 6 }
export const FULL = { high: 10, mid: 4, low: 2 }
// Вне кадра камеры: поза не считается, счёт замаха и весов идёт раз в OFF_EVERY кадров.
const OFF_EVERY = 6
// Хвост адреса gdetach=0: кости в дереве сцены, как у L.gltf (для сверки на стенде).
const DETACH = !(typeof location !== 'undefined' && /[?#&]gdetach=0/.test(String(location.href)))
// Хвост адреса gvary=0: особи одного вида одинаковые (для сверки на стенде и для записи «как на этапе 2»).
const VARY_ON = !(typeof location !== 'undefined' && /[?#&]gvary=(0|off|no)\b/.test(String(location.href)))

const held = (p) => (globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const WHITE = new THREE.Color(1, 1, 1)

// Папка библиотеки: рядом с папкой набора; набор собран в страницу («Играть.html») — lib/ у страницы.
export function modelsBase(here, doc) {
  const u = String(here || '').replace(/[?#].*$/, '')
  if (/\/golem-kit@[^/]+\/[^/]*$/.test(u)) return new URL('../' + BESTIARY.dir + '/', u).href
  try { return new URL('lib/' + BESTIARY.dir + '/', doc && doc.baseURI).href } catch (_) { return null }
}

// Веса покоя, шага и бега по скорости в ростах в секунду и темп клипов шага и бега (BlendSpace1D и TimeScale).
// pace: [шаг, бег] родного темпа. -> { idle, walk, run, walkRate, runRate }
export function gaitOf(v, pace) {
  const [pw, pr] = pace
  if (!(v > 0.06)) return { idle: 1, walk: 0, run: 0, walkRate: 1, runRate: 1 }
  if (v <= pw) { const w = clamp(v / (pw * 0.55), 0, 1); return { idle: 1 - w, walk: w, run: 0, walkRate: clamp(v / pw, 0.55, 1), runRate: 1 } }
  const r = clamp((v - pw) / (pr - pw), 0, 1)
  return { idle: 0, walk: 1 - r, run: r, walkRate: clamp(v / pw, 1, 1.7), runRate: clamp(v / pr, 0.6, 1.9) }
}

// Замах: клип удара длиной dur с ударом в доле hit; удар нужен через t секунд. -> { rate, delay }:
// темп клипа и задержка старта (если до удара дольше, чем длится самый медленный замах).
export function strikePlan(dur, hit, t) {
  const lead = Math.max(0.01, dur * hit)
  if (!(t > 0.03)) return { rate: 1, delay: 0 }
  const rate = clamp(lead / t, 0.5, 2.4)
  return { rate, delay: Math.max(0, t - lead / rate) }
}

// Дерево анимации одной модели. g: объект L.gltf (mixer, animations), def: запись манифеста, tall: рост модели
// в единицах сцены при масштабе обёртки 1.
function makeTree(g, def, tall) {
  const mixer = g.mixer, clips = g.animations || []
  const pace = PACE[def.arch] || PACE.biped
  const slot = (name) => {
    const c = def.clips[name]
    if (!c) return null
    const clip = clips.find((x) => x.name === (c.as || name))
    return clip ? { action: mixer.clipAction(clip), rate: c.as ? c.speed || 1 : 1, dur: clip.duration, hit: c.hit } : null
  }
  const S = { idle: slot('Idle'), walk: slot('Walk'), run: slot('Run'), attack: slot('Attack'), hit: slot('Hit'), die: slot('Death') }
  if (!S.walk) S.walk = S.run || S.idle
  if (!S.run) S.run = S.walk
  if (!S.idle) S.idle = S.walk
  // Клипы движения играют всегда, слышен тот, у кого вес; один клип может служить двум слотам (запасные клипы).
  const loco = [...new Set(['idle', 'walk', 'run'].map((k) => S[k] && S[k].action).filter(Boolean))]
  for (const a of loco) { a.setLoop(THREE.LoopRepeat, Infinity); a.enabled = true; a.setEffectiveWeight(0); a.play() }
  const W = { idle: 1, walk: 0, run: 0 }
  let mode = 'idle', gait = null, tempo = 1, shot = null, wait = null, dead = false, deadT = 0, onStrike = null, shotW = 0
  const stopShot = () => { if (shot) { shot.action.stop(); shot = null } shotW = 0 }
  function startShot(s, kind, rate) {
    if (!s) return false
    stopShot()
    const a = s.action
    a.reset().setLoop(THREE.LoopOnce, 1)
    a.clampWhenFinished = true
    a.setEffectiveTimeScale(rate)
    a.setEffectiveWeight(0)
    a.play()
    shot = { action: a, kind, t: 0, dur: s.dur / rate, rate, hitAt: kind === 'attack' ? (s.dur * (s.hit === undefined ? 0.5 : s.hit)) / rate : -1, done: false }
    return true
  }
  function revive() {
    if (!dead) return
    dead = false; deadT = 0
    if (S.die) S.die.action.stop()
    g.rotation.x = 0
  }
  return {
    has: (k) => !!S[k],
    get dead() { return dead },
    set onStrike(fn) { onStrike = typeof fn === 'function' ? fn : null },
    setMode(m) { revive(); mode = m; gait = null },
    setGait(v) { revive(); gait = v },
    setTempo(v) { tempo = v > 0 ? v : 1 },
    attack(rate = 1, delay = 0) {
      if (dead || !S.attack) return false
      if (delay > 0) { wait = { t: delay, rate }; return true }
      wait = null
      return startShot(S.attack, 'attack', rate)
    },
    hurt() {
      // Боль не сбивает замах до удара: иначе враг под огнём никогда не ударит на экране.
      if (dead || !S.hit || wait || (shot && shot.kind === 'attack' && !shot.done)) return false
      return startShot(S.hit, 'hit', 1)
    },
    die() {
      if (dead) return
      dead = true; deadT = 0; wait = null
      stopShot()
      if (S.die) { const a = S.die.action; a.reset().setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.setEffectiveTimeScale(1); a.setEffectiveWeight(0); a.play() }
    },
    // Клипы стояли (модель была вне кадра): разовый клип и гибель встают на своё время.
    resync() {
      if (shot) shot.action.time = Math.min(shot.t, shot.dur) * shot.rate
      if (dead && S.die) S.die.action.time = Math.min(deadT, S.die.dur)
    },
    // scale: мировой масштаб обёртки (скорость врага в м/с делится на рост модели в мире).
    update(dt, scale) {
      let target
      if (gait !== null) target = gaitOf(gait / Math.max(0.05, tall * scale), pace)
      else target = { idle: mode === 'idle' ? 1 : 0, walk: mode === 'walk' ? 1 : 0, run: mode === 'run' ? 1 : 0, walkRate: tempo, runRate: tempo }
      const k = 1 - Math.exp(-dt * BLEND)
      for (const n of ['idle', 'walk', 'run']) W[n] += (target[n] - W[n]) * k
      if (wait && (wait.t -= dt) <= 0) { const r = wait.rate; wait = null; startShot(S.attack, 'attack', r) }
      let base = 1
      if (dead) {
        deadT += dt
        const w = clamp(deadT / FADE_IN, 0, 1)
        base = 1 - w
        if (S.die) S.die.action.setEffectiveWeight(w)
        // Клипа гибели нет: модель валится на спину.
        else { base = 1; g.rotation.x = -Math.min(1.45, deadT * 5) }
      } else if (shot) {
        shot.t += dt
        if (!shot.done && shot.hitAt >= 0 && shot.t >= shot.hitAt) { shot.done = true; if (onStrike) { try { onStrike() } catch (e) { console.error('[golem-kit] bestiary onStrike:', e) } } }
        shotW = clamp(Math.min(shot.t / FADE_IN, (shot.dur - shot.t) / FADE_OUT), 0, 1)
        shot.action.setEffectiveWeight(shotW)
        base = 1 - shotW
        if (shot.t >= shot.dur) stopShot()
      }
      // Вес и темп клипа: сумма по слотам, которые он обслуживает.
      for (const a of loco) {
        let w = 0, rate = 0
        for (const n of ['idle', 'walk', 'run']) {
          if (!S[n] || S[n].action !== a) continue
          w += W[n]
          rate += W[n] * S[n].rate * (n === 'walk' ? target.walkRate : n === 'run' ? target.runRate : 1)
        }
        a.setEffectiveWeight(w * base)
        a.setEffectiveTimeScale(w > 1e-3 ? rate / w : 1)
      }
    },
  }
}

// Тёмная деталь модели (глазницы, рот, волосы): яркость ниже DETAIL_DARK у места без перекраски, доля вершин от
// DETAIL_SHARE. Цвет перекраски держится светлее самой светлой из них в DETAIL_K раз: иначе глаза сливаются с телом.
const DETAIL_DARK = 0.12, DETAIL_SHARE = 0.015, DETAIL_K = 2
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b

// Цвета вершин склеенной модели после перекраски: col — цвета (линейные), slot — метка места вершины (1 главный
// материал, 2 второй, 0 остальное), c1 и c2 — цвета перекраски '#hex' или пусто. -> Float32Array по три на вершину.
// Вершины без метки (глаза, зубы, когти) остаются своими. В месте с рисунком (полосы, пятна темнее и светлее
// главного цвета места) вершина держит своё отношение к новому цвету: рисунок не сливается в одну заливку.
export function tintedColors(col, slot, c1, c2) {
  const n = col.count, out = new Float32Array(n * 3)
  const tint = [null, c1 ? new THREE.Color(c1) : null, c2 ? new THREE.Color(c2) : null]
  const ref = [0, 0, 0], count = [new Map(), new Map(), new Map()], best = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    const s = slot.getX(i) === 1 ? 1 : slot.getX(i) === 2 ? 2 : 0
    const exact = luma(col.getX(i), col.getY(i), col.getZ(i)), y = Math.round(exact * 255), k = (count[s].get(y) || 0) + 1
    count[s].set(y, k)
    // Опорная яркость места: его самый частый цвет.
    if (k > best[s]) { best[s] = k; ref[s] = exact }
  }
  // Тёмные детали: места без перекраски и то место из двух, которое не перекрашивают.
  let dark = 0
  for (const s of [0, 1, 2]) {
    if (tint[s]) continue
    for (const [y, k] of count[s]) if (y / 255 < DETAIL_DARK && k / n >= DETAIL_SHARE) dark = Math.max(dark, y / 255)
  }
  for (const s of [1, 2]) {
    const c = tint[s]
    if (!c) continue
    const y = luma(c.r, c.g, c.b), need = dark * DETAIL_K
    if (y < need && y > 1e-4) c.multiplyScalar(need / y)
  }
  for (let i = 0; i < n; i++) {
    const s = slot.getX(i), c = (s === 1 || s === 2) && tint[s] ? tint[s] : null, r = col.getX(i), g = col.getY(i), b = col.getZ(i)
    const k = c && ref[s] > 1e-3 ? clamp(luma(r, g, b) / ref[s], 0.6, 1.5) : 1
    out[i * 3] = c ? Math.min(1, c.r * k) : r; out[i * 3 + 1] = c ? Math.min(1, c.g * k) : g; out[i * 3 + 2] = c ? Math.min(1, c.b * k) : b
  }
  return out
}

// Нужны L.gltf.preload, L.gltf.make, L.gltf.has (look3d-gltf.js) и L.animate (цикл кадра look3d.js).
export function makeBestiary(L) {
  const base = modelsBase(import.meta.url, typeof document !== 'undefined' ? document : null)
  const urlOf = (name) => base + BESTIARY.models[name].file
  const failed = new Set(), pending = new Map(), waiting = new Map(), variants = new Map()
  const camPos = new THREE.Vector3(), pos = new THREE.Vector3(), box = new THREE.Box3()
  const frustum = new THREE.Frustum(), viewProj = new THREE.Matrix4(), ball = new THREE.Sphere()
  let serial = 0
  // Раз в кадр (первая модель кадра): камера и её пирамида видимости, нагрузка и расстояния прошлого кадра.
  // asked: сколько шагов анимации запросили модели в кадре (askedTop — из них FULL самых крупных); больше бюджета —
  // остальные шагают реже во столько раз, во сколько не влезли в остаток бюджета.
  // seenAt: расстояния моделей в кадре камеры в их ростах; по ним пороги настоящей тени (SHADOWS самых крупных)
  // и полной частоты поз (FULL самых крупных).
  let frameNo = -1, asked = 0, askedTop = 0, slow = 1, shadowCut = 0, fullCut = Infinity
  const seenAt = []
  // Хвост адреса для стенда: gbudget=N — бюджет шагов анимации, gshadows=N — сколько моделей дают настоящую тень.
  const param = (key) => { const m = typeof location !== 'undefined' && new RegExp('[?#&]' + key + '=(\\d+)').exec(String(location.href)); return m ? +m[1] : -1 }
  const budgetSet = param('gbudget'), shadowSet = param('gshadows')
  function beginFrame() {
    const f = L.renderer && L.renderer.info ? L.renderer.info.render.frame : frameNo + 1
    if (f === frameNo) return
    frameNo = f
    const q = L.quality in SHADOWS ? L.quality : 'high'
    const budget = budgetSet > 0 ? budgetSet : BUDGET[q]
    slow = Math.max(1, (asked - askedTop) / Math.max(1, budget - askedTop))
    asked = 0
    askedTop = 0
    const slots = shadowSet >= 0 ? shadowSet : SHADOWS[q]
    seenAt.sort((a, b) => a - b)
    shadowCut = slots <= 0 ? 0 : seenAt.length > slots ? seenAt[slots - 1] : Infinity
    fullCut = seenAt.length > FULL[q] ? seenAt[FULL[q] - 1] : Infinity
    seenAt.length = 0
    const cam = L.camera
    cam.updateMatrixWorld()
    cam.getWorldPosition(camPos)
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  }

  const ready = (name) => { const n = beastName(name); return !!n && !!base && L.gltf.has(urlOf(n)) }

  // Загрузка до старта: имена моделей (чужие и уже загруженные пропускаются). Promise<boolean>: все ли пришли.
  function preload(list) {
    const names = [...new Set((Array.isArray(list) ? list : [list]).map(beastName).filter(Boolean))]
    const jobs = names.map((n) => {
      if (!base || failed.has(n)) return false
      if (ready(n)) return true
      if (!pending.has(n)) {
        pending.set(n, L.gltf.preload(urlOf(n), { palette: false }).then((ok) => {
          pending.delete(n)
          if (!ok) failed.add(n)
          const list2 = waiting.get(n)
          waiting.delete(n)
          if (ok && list2) for (const fn of list2) { try { fn() } catch (e) { console.error('[golem-kit] bestiary: ' + n, e) } }
          return ok
        }))
      }
      return pending.get(n)
    })
    return held(Promise.all(jobs).then((r) => r.every(Boolean)))
  }

  // Склеенная модель (bake): цвета в вершинах, у вершины метка _slot (1 главный материал, 2 второй, 3 глаза). Под
  // цвет — своя геометрия с новыми цветами (остальные атрибуты общие с исходной), одна на модель, цвета и тон особи.
  // own: поля своего монстра (поворот оттенка, цвет глаз), tone: тон особи { light, hue } или null.
  function repaint(geo, key, c1, c2, own, tone) {
    const slot = geo.attributes._slot, col = geo.attributes.color
    if (!slot || !col) return geo
    let v = variants.get(key)
    if (v) return v
    v = new THREE.BufferGeometry()
    for (const k of Object.keys(geo.attributes)) if (k !== 'color') v.setAttribute(k, geo.attributes[k])
    v.setIndex(geo.index)
    for (const gr of geo.groups) v.addGroup(gr.start, gr.count, gr.materialIndex)
    v.boundingBox = geo.boundingBox; v.boundingSphere = geo.boundingSphere
    const arr = tintedColors(col, slot, c1, c2)
    if (own || tone) retone(arr, slot, { c1, c2, hue: own ? own.hue : 0, eyes: own ? own.eyes : null, skin: own ? own.skin : null, light: tone ? tone.light : 1, tone: tone ? tone.hue : 0 })
    v.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    variants.set(key, v)
    return v
  }
  // Геометрии вида: насадки и свечение глаз вклеены в сетки модели (look3d-monster.js). Раз на модель и набор
  // насадок; место насадок считается по первой копии в позе покоя, до подмены геометрий. -> Map: исходная геометрия
  // сетки -> геометрия вида. Не собралось — модель остаётся без насадок.
  function shapes(g, name, def, own) {
    const eyes = !!(own.eyes && def.eye), key = 'shape|' + name + '|' + JSON.stringify(own.add || 0) + '|' + (eyes ? 1 : 0)
    let map = variants.get(key)
    if (map) return map
    map = new Map()
    variants.set(key, map)
    try {
      const meshes = []
      g.traverse((n) => { if (n.isSkinnedMesh && !n.userData.hull) meshes.push(n) })
      if (!meshes.length) return map
      const R = restPose(meshes, g.model, g.rig), parts = own.add ? ownParts(R, def, own.add, L.look) : []
      meshes.forEach((m, k) => { const v = ownShape(k, R, parts.filter((p) => p.skin.k === k), eyes); if (v) map.set(m.geometry.uuid, v) })
    } catch (e) { console.warn('[golem-kit] bestiary: parts of ' + name + ' failed:', e) }
    return map
  }
  // Пиксель-арт: палитра прохода получает два главных цвета модели, какой она вышла после перекраски (цвет темы и
  // следующий по числу вершин), ступенями тени и света. Раз на вид и цвета: мест в палитре всего шестнадцать.
  const inPalette = new Set()
  function palette(g, key) {
    const pass = L.pixelPass, ramp = globalThis.Golem && globalThis.Golem.looks && globalThis.Golem.looks.ramp
    if (!pass || !pass.addColors || !ramp || inPalette.has(key)) return
    inPalette.add(key)
    // Сетка тела — та, где больше вершин (у скелета и орка вторая сетка — доспех и оружие).
    let geo = null
    g.traverse((n) => { if (n.isMesh && !n.userData.hull && n.geometry.attributes.position && (!geo || n.geometry.attributes.position.count > geo.attributes.position.count)) geo = n.geometry })
    vertexColors(geo, 2).forEach((c, i) => pass.addColors(ramp(c, i ? 2 : 3)))
  }
  // Перекраска: у склеенной модели по меткам вершин, иначе копии материала под цвет (одна на модель, материал и цвет).
  // Цвет темы не темнее предела (tintOf): чёрный и тёмно-синий враг остаётся со своими гранями, глазами и зубами.
  // own: поля своего монстра или null; tone: тон особи (varyOf) или null.
  function paint(g, name, def, color, color2, own, tone) {
    const c1 = tintOf(color), c2 = tintOf(color2)
    if (def.bake) {
      const toned = tone && (tone.light !== 1 || tone.hue !== 0) ? tone : null
      const formed = !!(own && (own.add || (own.eyes && def.eye))), dyed = !!(c1 || c2 || toned || (own && (own.hue || own.eyes || (own.skin && def.skin))))
      if (formed || dyed) {
        // Насадки и свечение глаз: свои геометрии у сеток, которых они касаются (у орка вторая сетка — оружие).
        const shaped = formed ? shapes(g, name, def, own) : null
        const tail = (c1 || '') + '|' + (c2 || '') + '|' + (own ? (own.hue || 0) + '|' + (own.eyes || '') + '|' + (own.skin || '') : '||') + '|' + (toned ? toned.light + ':' + toned.hue : '')
        g.traverse((n) => {
          if (!n.isMesh || n.userData.hull) return
          const base = (shaped && shaped.get(n.geometry.uuid)) || n.geometry
          n.geometry = dyed ? repaint(base, name + '|' + base.uuid + '|' + tail, c1, c2, own, toned) : base
          // Обводка стиля — вторая сетка на той же геометрии: насадки обводятся вместе с телом.
          for (const h of n.children) if (h.userData.hull) h.geometry = n.geometry
        })
      }
      palette(g, name + '|' + (c1 || '') + '|' + (c2 || ''))
      return
    }
    if (!c1 && !c2) return
    const swap = (m) => {
      const c = c1 && def.main.includes(m.name) ? c1 : c2 && def.second.includes(m.name) ? c2 : null
      if (!c || !m.color) return m
      const key = name + '|' + m.uuid + '|' + c
      let v = variants.get(key)
      if (!v) {
        // ownMaterial: копия вместе с правкой шейдера стиля (clone() её теряет).
        v = ownMaterial(m); v.name = m.name; v.color.set(c)
        // У модели с текстурой цвет множится на картинку: чистый цвет темы делал её почти чёрной (снимок 28.11.2026).
        // Только оттенок: самый яркий канал цвета равен 1, и цвет на треть сдвинут к белому.
        if (def.tex) v.color.multiplyScalar(1 / Math.max(v.color.r, v.color.g, v.color.b, 1e-3)).lerp(WHITE, 0.35)
        variants.set(key, v)
      }
      return v
    }
    g.traverse((n) => { if (n.isMesh && !n.userData.hull) n.material = Array.isArray(n.material) ? n.material.map(swap) : swap(n.material) })
  }

  // Двойник материала для вспышки попадания: тот же материал со свечением, один на материал и цвет вспышки.
  function flashTwin(m, color) {
    if (!m || !m.emissive) return m
    const key = 'flash|' + m.uuid + '|' + color
    let v = variants.get(key)
    if (!v) { v = ownMaterial(m); v.name = m.name; v.emissive.set(color); variants.set(key, v) }
    return v
  }

  function heightOf(o) { box.setFromObject(o); return Math.max(0.2, box.max.y - Math.max(0, box.min.y)) }
  // Рост человека набора (L.character): мерка для моделей, когда движок не задал height.
  let humanH = 0
  function refHeight() {
    if (!humanH) { try { humanH = heightOf(L.character({ kind: 'human', add: false })) } catch (_) { humanH = 1.6 } }
    return humanH
  }

  // actor(name, { height, color, color2, size, own, fallback, fit, at, add }) -> THREE.Group с play, move, strike.
  // Свой монстр: имя с номером набора полей темы ('Wolf#k1', его даёт beastFor) или own: { hue, eyes, scale, add, vary }.
  function actor(name, o = {}) {
    const n = beastName(name), def = n ? BESTIARY.models[n] : null
    const obj = new THREE.Group()
    const id = serial++
    const kept = ownOf(splitName(name)[1]) || (o.own ? cleanOwn(o.own) : null), own = hasOwn(kept) ? kept : null
    // Особь: рост, ширина и тон чуть свои (у запасной фигуры нет).
    const vary = VARY_ON ? varyOf(id, own && own.vary !== undefined ? own.vary : VARY) : null
    const want = o.height > 0 ? o.height : 0
    let fb = null, g = null, tree = null, gTick = null, meshes = [], hulls = [], lit = true, lined = true, radius = 1
    // acc: время, не отданное дереву анимации; pend: время, не отданное клипам (вне кадра они стоят).
    let mode = 'idle', gait = null, isDead = false, acc = 0, pend = 0, frame = id % 4, onStrike = null, wasSeen = false
    obj.userData.beast = n || true
    obj.speed = 1
    obj.clips = def ? Object.keys(def.clips) : []

    function showFallback() {
      if (fb || typeof o.fallback !== 'function') return
      try { fb = o.fallback() } catch (e) { console.warn('[golem-kit] bestiary fallback:', e) }
      if (!fb) return
      if (o.fit && want) fb.scale.multiplyScalar(want / heightOf(fb))
      obj.add(fb)
      obj.userData.model = !!fb.userData.model
      if (fb.play) fb.play(isDead ? 'die' : mode)
    }
    function mount() {
      if (g || !def || !ready(n)) return false
      // Рост человека для модели: заданный движком, иначе рост человека набора.
      const human = want || refHeight()
      const base = human * (def.rel || 1) * (o.size > 0 ? o.size : 1)
      // detach: скелет вне дерева сцены, кости считаются только после шага анимации (detachRig в look3d-gltf.js).
      g = L.gltf.make(urlOf(n), { height: base, lift: def.fly ? Math.min(def.fly, MAX_FLY) * base : 0, add: false, detach: DETACH })
      if (!g) return false
      // Насадки ищут место по позе покоя: сначала вид, потом пропорции.
      paint(g, n, def, o.color, o.color2, own, vary)
      // Рост и ширина: поле scale (tall, wide) и особь; кости пропорций (head, body, arms, legs) — после шага анимации.
      const sc = own && own.scale ? own.scale : null
      const kTall = (sc && sc.tall ? sc.tall : 1) * (vary ? vary.tall : 1), kWide = (sc && sc.wide ? sc.wide : 1) * (vary ? vary.tall * vary.wide : 1)
      if (kTall !== 1 || kWide !== 1) g.scale.set(kWide, kTall, kWide)
      if (sc) { try { ownBones(g, def, sc) } catch (e) { console.warn('[golem-kit] bestiary: proportions of ' + n + ' failed:', e) } }
      const tall = base * kTall
      g.traverse((m) => { if (!m.isMesh) return; if (m.userData.hull) hulls.push(m); else meshes.push(m) })
      // Шаг модели (анимация, пятно тени) ведёт обёртка: реже для дальних, никак для скрытых.
      gTick = g.userData.tick
      g.userData.tick = null
      tree = makeTree(g, def, tall)
      tree.onStrike = () => { if (onStrike) onStrike() }
      if (fb) { L.remove(fb); fb = null }
      obj.userData.model = false
      obj.userData.tall = tall
      // Шар для проверки «в кадре ли»: с запасом на выпад, лежащее тело, длинный хвост и размах крыльев.
      radius = tall * 1.8 * Math.max(1, kWide / kTall) * (own && own.add ? 1.25 : 1)
      obj.add(g)
      if (isDead) tree.die(); else if (gait !== null) tree.setGait(gait); else tree.setMode(mode)
      tree.update(0.3, 1)
      if (gTick) gTick(0)
      return true
    }

    // play('run' | 'walk' | 'idle' | 'attack' | 'hit' | 'die' | 'cheer'): как у L.character; возвращает сам объект.
    obj.play = (name2) => {
      const m = String(name2 || '').toLowerCase()
      if (m === 'die' || m === 'death' || m === 'dead') { isDead = true; if (tree) tree.die(); else if (fb && fb.play) fb.play('die'); return obj }
      if (m === 'attack') { if (tree) tree.attack(1, 0); else if (fb && fb.play) fb.play('attack'); return obj }
      if (m === 'hit') { if (tree) tree.hurt(); else if (fb && fb.play) fb.play('hit'); return obj }
      mode = m === 'run' || m === 'walk' ? m : 'idle'
      gait = null; isDead = false
      if (tree) tree.setMode(mode); else if (fb && fb.play) fb.play(mode)
      return obj
    }
    // move(v): скорость по земле в м/с; дерево само выбирает покой, шаг или бег.
    obj.move = (v) => {
      gait = v > 0 ? v : 0
      isDead = false
      if (tree) tree.setGait(gait)
      else { const m = gait > 0.3 ? 'run' : 'idle'; if (m !== mode) { mode = m; if (fb && fb.play) fb.play(m) } }
      return obj
    }
    // strike(t): замах, удар через t секунд (0 или без t — клип в родном темпе).
    obj.strike = (t) => {
      if (tree && tree.has('attack')) { const c = def.clips.Attack, p = strikePlan(c.t || 0.8, c.hit === undefined ? 0.5 : c.hit, t); tree.attack(p.rate, p.delay) }
      else if (fb && fb.play) fb.play('attack')
      return obj
    }
    Object.defineProperty(obj, 'onStrike', { get: () => onStrike, set: (fn) => { onStrike = typeof fn === 'function' ? fn : null } })
    Object.defineProperty(obj, 'loaded', { get: () => !!g })
    // Вспышка попадания: L.fx.flash зовёт её вместо своей (та даёт каждой сетке копию материала, и после первого
    // попадания у каждого врага свой материал: 60 материалов на 80 сеток в замере 28.11.2026). Здесь сетки на время
    // получают общий двойник материала со свечением, потом свой материал назад.
    let flashT = 0, plain = null, flashColor = ''
    const unflash = () => { if (!plain) return; meshes.forEach((m, i) => { m.material = plain[i] }); plain = null }
    obj.userData.flash = (color, time) => {
      if (!g) { if (fb) L.fx.flash(fb, color, time); return }
      flashT = time
      // Новая вспышка другого цвета поверх прежней (белая от попадания, цвет угрозы перед ударом) меняет цвет.
      if (plain && flashColor === color) return
      if (!plain) plain = meshes.map((m) => m.material)
      flashColor = color
      meshes.forEach((m, i) => { const src = plain[i]; m.material = Array.isArray(src) ? src.map((x) => flashTwin(x, color)) : flashTwin(src, color) })
    }

    obj.userData.tick = (dt) => {
      if (plain && ((flashT -= dt) <= 0 || !obj.visible)) unflash()
      if (!obj.visible) { if (g && g.parent) obj.remove(g); acc = 0; pend = 0; wasSeen = false; return }
      if (!g) { if (fb) fb.speed = obj.speed; return }
      if (!g.parent) obj.add(g)
      acc += dt
      pend += dt
      frame++
      beginFrame()
      // В кадре ли модель (шар вокруг неё против пирамиды камеры) и как далеко от камеры.
      const sc = obj.scale.y || 1
      obj.getWorldPosition(pos)
      ball.center.copy(pos)
      ball.center.y += radius * sc * 0.3
      ball.radius = radius * sc
      const seen = frustum.intersectsSphere(ball), d = pos.distanceTo(camPos)
      const q = L.quality in SHADOWS ? L.quality : 'high'
      // Настоящая тень: у самых крупных в кадре (порог по рангу прошлого кадра; у того, кто её уже даёт, порог
      // шире, чтобы тень не мигала у двух врагов на одном расстоянии). Обводка: по расстоянию.
      const far = d / Math.max(0.2, (obj.userData.tall || 1) * sc)
      const shade = seen && far <= shadowCut * (lit ? 1.12 : 1), line = d < OUTLINE_FAR[q]
      if (shade !== lit) { lit = shade; for (const m of meshes) m.castShadow = shade }
      if (line !== lined) { lined = line; for (const h of hulls) h.visible = line }
      if (!seen) {
        // Вне кадра позу не видно: клипы стоят (pend копится), счёт замаха и весов идёт редко.
        wasSeen = false
        if (frame % OFF_EVERY === 0) { if (gait === null) tree.setTempo(obj.speed || 1); tree.update(acc, sc); acc = 0 }
        return
      }
      seenAt.push(far)
      // Как часто считать позу: по расстоянию до камеры, по бюджету кадра и не чаще потолка качества.
      let every = d < NEAR ? 1 : d < MID ? 2 : 4
      const gap = POSE_STEP[q], want = (gap > 0 ? Math.min(1, dt / gap) : 1) / every
      asked += want
      if (far <= fullCut) askedTop += want
      else if (slow > 1) every = Math.max(1, Math.round(every * slow))
      if (wasSeen && pend < gap) return
      // Только что вошла в кадр: позу сразу, иначе видна старая. Циклы идут с места, где встали, разовый клип и
      // гибель встают на своё время.
      if (wasSeen && frame % every) return
      if (!wasSeen) { tree.resync(); pend = Math.min(pend, 0.05) }
      wasSeen = true
      if (gait === null) tree.setTempo(obj.speed || 1)
      tree.update(acc, sc)
      if (gTick) gTick(pend)
      acc = 0
      pend = 0
    }
    obj.addEventListener('added', () => L.animate(obj))

    if (!mount()) {
      showFallback()
      if (def && base && !failed.has(n)) {
        let list = waiting.get(n)
        if (!list) waiting.set(n, list = [])
        list.push(() => { if (obj.parent || fb) mount() })
        if (!pending.has(n)) preload([n])
      }
    }
    if (o.at) obj.position.set(o.at[0] || 0, o.at[1] || 0, o.at[2] || 0)
    if (o.add !== false) L.scene.add(obj)
    L.animate(obj)
    return obj
  }

  return {
    preload, actor, ready,
    has: (name) => !!beastName(name),
    names: Object.keys(BESTIARY.models),
    info: (name) => { const n = beastName(name); return n ? BESTIARY.models[n] : null },
    get base() { return base },
  }
}

// Бестиарий сцены: один на L (его зовут движки жанров; look3d.js сам бестиарий не грузит).
export function bestiaryOf(L) { return L.bestiary || (L.bestiary = makeBestiary(L)) }
