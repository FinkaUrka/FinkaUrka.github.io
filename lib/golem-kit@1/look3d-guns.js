/*
 * look3d-guns.js: стволы от первого лица для look3d.js — готовые модели вместо оружия из коробок
 * (docs/golem-engine-godot-2026-11-27.md, этап 3). Модели CC0 (Quaternius Ultimate Guns) лежат в папке
 * golem-models@1/guns рядом с набором, данные — look3d-guns-data.js, подбор модели по оружию темы — genre-guns.js.
 * Рук нет (решение Димы 27.11.2026): ствол в кадре не целиком, рукоять и приклад уходят за нижний край.
 *
 *   const hand = gunsOf(L)                              один на сцену; его зовёт вид движка genre-fps
 *   await hand.preload(['Pistol', 'Shotgun_Sawed_Off']) до старта боя; экран загрузки набора ждёт (Golem.loading)
 *   const gun = L.juice.gun('shotgun', hand.options())  оружие L.juice в «руке»: позу каждый кадр ставит она
 *   hand.equip(gun, { model, hold, paint }, 'shotgun')  модель на место деталей; false — модели ещё нет
 *   hand.move({ speed, run, ground, bob, yaw, pitch, vy, aim })   раз в кадр: шаг героя, поворот взгляда, доля прицела
 *   hand.lower() ... hand.down                           смена оружия: старый ствол ушёл вниз
 *
 * Модель склеивается в одну сетку того же вида, что детали набора (position, normal, color, glow, onrm): материал
 * стиля и обводка общие со сценой, один вызов отрисовки на ствол (и один на обводку), как у прежнего оружия.
 * Окраска по роли материала модели (металл, тёмный металл, дерево, стекло прицела...): PAINTS; в пиксель-арте
 * два главных цвета ствола идут в палитру прохода, как у бестиария.
 * Место в кадре задано для экрана 16:9 в метрах от глаз (HOLDS), остальным экранам его приводит матрица «руки»:
 * широкий телефон сдвигает ствол к правому краю, узкий (портрет) уменьшает картинку ствола и опускает её в угол.
 * Глубина ствола сжата к ближнему краю буфера: он не уходит в стену, к которой герой стоит вплотную.
 * Движение: покачивание в такт шагам камеры, отставание при повороте взгляда, отдача по типу оружия (у дробовика и
 * винтовки сильнее, с передёргиванием), смена оружия вниз и вверх. Перезарядка видна (look3d-guns-reload.js): ствол в
 * кадре наклоняется к центру, магазин выходит вниз и вставляется новый, у дробовика патроны по одному; hand.cue(имя)
 * зовётся на щелчках ('out', 'in', 'shell').
 * Прицел (aim 0..1, шутер genre-fps-aim.js): у каждой модели прицел кодом (SIGHTS: целик с прорезью или у автомата и
 * винтовки коллиматор — рамка со светящейся точкой, и мушка у дула), линия прицела выше верха модели. В прицеле ствол
 * плавно встаёт так, что мушка и целик ровно в центре кадра, а сам ствол низко (ADS: целик в eye м от глаз; что ближе
 * плоскости камеры, не рисуется), без сдвига «руки» под экран; покачивание, отставание и отдача тише. aim 0 — поза прежняя.
 */
import * as THREE from 'three'
import { GUNS, gunName } from './genre-guns.js'
import { smoothNormals } from './look3d-parts.js'
import { vertexColors } from './look3d-gltf.js'
import { modelsBase } from './look3d-bestiary.js'
import { HAND_DEPTH } from './look3d-post.js'
import { RELOAD, reloadPose, magSplit, pistolMag, energyCell, speedLoader, shell as shellParts } from './look3d-guns-reload.js'

// Метров в единице файла модели: пистолет 0,28 м, автомат 0,84 м, винтовка около 1,1 м.
export const UNIT = 0.155
// Детали в K раз крупнее, меш в K раз меньше, как у оружия из деталей (look3d-juice.js): обводка стиля тонкая.
const K = 25
// Экран, для которого заданы места стволов.
const REF = 16 / 9
// Широкий экран: какую долю лишней ширины ствол уходит вправо. Узкий: размер картинки ствола s = S0 + S1 * стороны
// и сдвиг влево на долю NARROW недостающей ширины (иначе в портрете от длинного ствола виден один кончик).
const WIDE = 0.5, S0 = 0.42, S1 = 0.6, NARROW = 0.2
// Глубина ствола в буфере: ближняя доля (её же знает затенение look3d-post.js и точки ствола пропускает).
const DEPTH = HAND_DEPTH
// Вспышка у дула: модель стоит ближе к глазам, чем оружие из деталей (дуло в 0,6–0,9 м против 0,9–1,2 м), и та же
// вспышка L.juice закрывала бы полкадра.
const FLASH = 0.65
// Оптика: с какой доли прицела ствол прячется и виден только вид через трубу (genre-fps-aim.js).
export const SCOPE_HIDE = 0.9

// Хват: at — место опорной точки (ось ствола над рукоятью) от глаз на экране 16:9, метры; rot — тангаж (дуло вверх),
// рысканье (дуло влево), крен; size — размер модели; low — на сколько ствол уходит вниз при перезарядке и смене.
// От первого лица тангаж и рысканье берёт наводка «руки» (ось ствола в перекрестие, AIMR в makeGuns), из rot — крен.
export const HOLDS = {
  pistol: { at: [0.19, -0.145, -0.38], rot: [0.03, 0.07, -0.06], size: 1.25, low: 0.3 },
  smg: { at: [0.2, -0.155, -0.34], rot: [0.02, 0.06, -0.05], size: 1, low: 0.34 },
  rifle: { at: [0.21, -0.16, -0.3], rot: [0.015, 0.055, -0.05], size: 1, low: 0.38 },
  shotgun: { at: [0.21, -0.16, -0.3], rot: [0.02, 0.055, -0.05], size: 1, low: 0.38 },
  sawed: { at: [0.2, -0.15, -0.38], rot: [0.03, 0.07, -0.06], size: 1.1, low: 0.34 },
  sniper: { at: [0.22, -0.2, -0.34], rot: [0.02, 0.05, -0.04], size: 1, low: 0.42 },
}
// Прицел: глубина опорной точки по хвату (м от глаз), верх ствола ниже линии взгляда на gap (м); в прицеле остаётся
// 1 − quiet покачивания и отставания и 1 − rec отдачи ствола.
export const ADS = { eye: { pistol: 0.18, smg: 0.14, rifle: 0.14, shotgun: 0.14, sawed: 0.14, sniper: 0.13 }, quiet: 0.85, rec: 0.55 }
// Прицел кодом по хвату, метры: rise — линия прицела выше верха модели, rear — целик впереди хвата, front — мушка позади
// дула; dot — коллиматор (рамка и светящаяся точка) вместо прорези, мушка тогда ниже точки (видна под ней).
// tall — высокий прицел над затвором (Дима 02.12, пистолет и обрез): в прицеле стойки во весь rise, и ствол уходит вниз
// под край кадра; от бедра они сжаты до доли tall (обычный низкий прицел). tilt — в прицеле ствол наклонён дулом вниз
// на столько (рад), мушка выше целика ровно на это: линия прицела та же, а дальний конец ствола уходит вниз (затвор
// не тянется к центру кадра). glow — светящиеся точки (как тритиевые).
// Прицел у каждой модели свой (Дима 04.12: «прицелы у всех оружий стали одинаковыми» — раньше вид прицела шёл только по
// хвату, и автомат, пистолет-пулемёт и снайперка получали одну и ту же рамку коллиматора). Вид: SIGHT_OF по модели,
// иначе по хвату. iron — открытый целик и мушка с намушником (автомат), holo — голографический: широкое окно с
// козырьком и кольцом из светящихся точек (булл-пап, пистолет-пулемёт), ring — диоптр: кольцо целика и мушка в кольце,
// bead — планка и светлая бусина у дула (дробовик), scope — свой оптический прицел модели (стекло), в прицеле вид через
// трубу (genre-fps-aim.js), revolver — высокий целик, светится только мушка. glowRear: false — точки только на мушке.
// eye — целик в стольких м от глаз в прицеле (иначе ADS.eye по хвату): открытый целик автомата дальше, диоптр ближе.
export const SIGHTS = {
  pistol: { rise: 0.06, rear: 0, front: 0.012, tall: 0.2, tilt: 0.25, glow: '#7dff8a' },
  revolver: { rise: 0.055, rear: 0, front: 0.012, tall: 0.2, tilt: 0.24, glow: '#ffc94a', glowRear: false },
  smg: { rise: 0.03, rear: 0.03, front: 0.03, dot: true },
  rifle: { rise: 0.032, rear: 0.04, front: 0.035, dot: true },
  shotgun: { rise: 0.03, rear: 0.04, front: 0.02 },
  sawed: { rise: 0.045, rear: 0.02, front: 0.015, tall: 0.3, tilt: 0.2 },
  sniper: { rise: 0.035, rear: 0.05, front: 0.04, dot: true },
  iron: { rise: 0.013, rear: 0.075, front: 0.03, hood: true, eye: 0.26, tip: '#ffd34a' },
  // окно низко на плоской колодке (Дима 09.12: «квадратик на палочке» — рамка стояла на высокой стойке)
  holo: { rise: 0.0115, rear: 0.05, front: 0.03, holo: true, eye: 0.17 },
  ring: { rise: 0.03, rear: 0.02, front: 0.03, ring: true, eye: 0.12 },
  bead: { rise: 0.008, rear: 0.02, front: 0.012, bead: true, eye: 0.16 },
  scope: { scope: true },
  // живое и придуманное оружие (Дима 09.12): без рамки, светящаяся мушка у дула и две точки целика по бокам
  glow: { rise: 0.01, rear: 0.03, front: 0.014, glowSight: true, eye: 0.16 },
  // без прицела: смотрят поверх ствола
  none: { rise: 0.005, none: true, eye: 0.16 },
  // Only asked for by name (the tactical match, genre-fps-tac-sights.js): a low three-dot pistol sight (two rear posts and
  // a front post with a dot each, no tall stalk over the target) and a revolver blade (a notched rear bar, an amber ramp).
  red: { rise: 0.0115, rear: 0.05, front: 0.03, holo: true, plain: true, eye: 0.17 },
  dots: { rise: 0.0125, rear: 0, front: 0.012, dots: true, eye: 0.19 },
  notch: { rise: 0.02, rear: 0, front: 0.012, notch: true, eye: 0.19 },
}
export const SIGHT_OF = {
  Assault_Rifle: 'iron', Assault_Rifle_2: 'iron', Assault_Rifle_3: 'rifle', Bullpup: 'holo',
  Submachine_Gun: 'holo', Submachine_Gun_2: 'ring',
  Revolver: 'revolver', Revolver_2: 'revolver', Revolver_3: 'revolver',
  Shotgun: 'bead', Shotgun_2: 'bead', Shotgun_Short_Stock: 'bead',
  Sniper_Rifle: 'scope', Sniper_Rifle_2: 'scope', Sniper_Rifle_3: 'scope', Sniper_Rifle_4: 'scope',
}
// want — прицел темы (genre-guns.js sightOf), иначе по модели и хвату.
export const sightKind = (name, hold, want) => (want && SIGHTS[want] ? want : SIGHT_OF[name] || (SIGHTS[hold] ? hold : 'rifle'))
// Отдача по типу оружия темы: back — откат назад (м), rise — подброс дула (рад), twist — случайный увод в сторону и
// крен (рад), decay — возврат (1/с); cycle — передёргивание после выстрела (цевьё дробовика, затвор винтовки).
export const KICKS = {
  pistol: { back: 0.035, rise: 0.15, twist: 0.03, decay: 11 },
  rifle: { back: 0.02, rise: 0.035, twist: 0.014, decay: 15 },
  shotgun: { back: 0.085, rise: 0.27, twist: 0.05, decay: 7, cycle: [0.16, 0.34, 0.03, 0.1] },
  sniper: { back: 0.1, rise: 0.24, twist: 0.04, decay: 6, cycle: [0.22, 0.5, 0.025, 0.16] },
  plasma: { back: 0.012, rise: 0.02, twist: 0.008, decay: 16 },
}
// Гильзы: у какого типа оружия они вылетают и какого размера (доля гильзы набора).
const SHELLS = { pistol: 0.1, rifle: 0.12, sniper: 0.14, shotgun: 0.15 }
const SHELL_COLOR = { shotgun: '#b3402e' }

// Роль материала модели Quaternius.
const ROLE = { Metal: 'metal', LightMetal: 'light', DarkMetal: 'dark', Grey: 'grey', Black: 'black', Black2: 'black', Wood: 'wood', DarkWood: 'wood2', Glass: 'glass', Green: 'body', Main: 'main', MainDark: 'mainDark', MainLight: 'mainLight' }
// Окраска: роль -> цвет или [цвет, свечение 0..1]; '@' — акцент палитры сцены. Родные цвета моделей почти чёрные
// (#28292a–#5c4c42): ночью и в помещении ствол был бы тёмным пятном, поэтому тона взяты у прежнего оружия набора.
export const PAINTS = {
  steel: { metal: '#8d95a6', light: '#b4bbc8', dark: '#4b505c', grey: '#6a7080', black: '#2b2d36', wood: '#9a6438', wood2: '#7b4d2b', glass: ['#7fd0ff', 0.7], body: '#69744f', main: '#434854', mainDark: '#2b2d36', mainLight: '#6a7080' },
  future: { metal: '#aab3c4', light: '#cdd4e0', dark: '#3b404d', grey: ['@', 1], black: '#272b35', wood: '#5d6373', wood2: '#484d5b', glass: ['@', 1], body: '#8a93a6', main: '#c3cad7', mainDark: '#313644', mainLight: ['@', 0.55] },
  old: { metal: '#8b8576', light: '#c9a55a', dark: '#514b42', grey: '#c9a55a', black: '#2f2b27', wood: '#8a5630', wood2: '#6c4222', glass: '#d9c98f', body: '#8a5630', main: '#5c4c3b', mainDark: '#3a3028', mainLight: '#c9a55a' },
  deep: { metal: '#84a0a8', light: '#b9d2d6', dark: '#36525c', grey: ['@', 1], black: '#22353d', wood: '#407076', wood2: '#30585e', glass: ['@', 1], body: '#508b85', main: '#b9d2d6', mainDark: '#2b4852', mainLight: ['@', 0.55] },
  energy: { metal: '#aab3c4', light: '#cdd4e0', dark: '#3b404d', grey: ['@', 1], black: '#272b35', wood: '#5d6373', wood2: '#484d5b', glass: ['#ffffff', 1], body: '#8a93a6', main: '#c3cad7', mainDark: '#313644', mainLight: ['@', 1] },
  // Gun paints bought with the gold of a tactical match (genre-fps-tac-gold.js TAC_PAINTS).
  sand: { metal: '#b49a72', light: '#d8c39a', dark: '#7d6a4c', grey: '#a08a66', black: '#4a4034', wood: '#9a7448', wood2: '#7b5a36', glass: ['#ffd9a0', 0.5], body: '#b8a07a', main: '#a8916c', mainDark: '#6e5d44', mainLight: '#cdb68c' },
  forest: { metal: '#5f6b4c', light: '#8a9a6a', dark: '#3a4230', grey: '#6d7a55', black: '#262b20', wood: '#6b5a3a', wood2: '#4f4229', glass: ['#9fe08a', 0.6], body: '#56643f', main: '#4c5a38', mainDark: '#2e3624', mainLight: '#7f8f5e' },
  arctic: { metal: '#d6dde4', light: '#f2f5f8', dark: '#8c96a2', grey: '#b9c2cc', black: '#5b6470', wood: '#c9cfd6', wood2: '#a9b1ba', glass: ['#9fd8ff', 0.7], body: '#e3e8ee', main: '#cfd7df', mainDark: '#7f8994', mainLight: '#f4f7fa' },
  crimson: { metal: '#a3343a', light: '#d0545a', dark: '#3a1e22', grey: '#7a2a30', black: '#1e1416', wood: '#5a2228', wood2: '#3e171b', glass: ['#ff8a80', 0.8], body: '#9c2e34', main: '#8a272d', mainDark: '#2a1517', mainLight: '#c64950' },
  gilded: { metal: '#d9b24a', light: '#f3d77a', dark: '#6e5520', grey: '#b8913a', black: '#2d2416', wood: '#7a4f26', wood2: '#5c3a1c', glass: ['#ffe9a8', 0.8], body: '#c9a040', main: '#caa346', mainDark: '#5a4420', mainLight: '#f0cf6e' },
}
// Светящиеся кольца у дула энергетического оружия: [отступ от дула назад, радиус, толщина], метры; у пистолета мельче.
const COILS = [[0.03, 0.03, 0.02], [0.085, 0.03, 0.02], [0.14, 0.03, 0.02]]
const COIL_SIZE = { pistol: 0.72, smg: 0.85 }

const held = (p) => (globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
// Горка 0..1..0 на отрезке [a, a + d].
const bump = (a, d, v) => { const t = (v - a) / d; return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) }

// Матрица «руки» под экран со стороной aspect: [sx, сдвиг x на метр глубины, sy, сдвиг y на метр глубины].
// На 16:9 единичная; шире — ствол уходит вправо на долю WIDE лишней ширины; уже — картинка ствола меньше и ниже
// (точка схода ствола остаётся посередине экрана по горизонтали). lift: поднять картинку ствола на долю полуэкрана
// (портрет телефона в genre-fps: внизу кнопки, ствол встаёт над ними); без него место прежнее.
export function handFit(aspect, tan, lift) {
  const a = aspect > 0 ? aspect : REF
  const s = clamp(S0 + S1 * a, S0, 1)
  return { s, dx: a > REF ? tan * (a - REF) * WIDE : a < 1 ? -tan * (1 - a) * NARROW : 0, dy: lift > 0 ? tan * (lift - (1 - s)) : -tan * (1 - s) }
}

// Нужны L.gltf.preload, L.gltf.make, L.gltf.has (look3d-gltf.js), L.model и L.juice.
export function makeGuns(L) {
  const T = L.THREE || THREE, camera = L.camera, P = L.palette
  const base = modelsBase(import.meta.url, typeof document !== 'undefined' ? document : null)
  const urlOf = (n) => base + GUNS.guns[n].file
  const failed = new Set(), pending = new Map(), waiting = new Map(), views = new Map(), inPalette = new Set()
  const ready = (name) => { const n = gunName(name); return !!n && !!base && L.gltf.has(urlOf(n)) }

  // Загрузка до старта: имена моделей (чужие и уже загруженные пропускаются). Promise<boolean>: все ли пришли.
  function preload(list) {
    const names = [...new Set([].concat(list || []).map(gunName).filter(Boolean))]
    const jobs = names.map((n) => {
      if (!base || failed.has(n)) return false
      if (ready(n)) return true
      if (!pending.has(n)) {
        // style: false — материалы файла как есть (нужны их имена и только), palette: false — цвета в палитру кладёт view.
        pending.set(n, L.gltf.preload(urlOf(n), { palette: false, style: false }).then((ok) => {
          pending.delete(n)
          if (!ok) failed.add(n)
          const list2 = waiting.get(n)
          waiting.delete(n)
          if (ok && list2) for (const fn of list2) { try { fn() } catch (e) { console.error('[golem-kit] guns: ' + n, e) } }
          return ok
        }))
      }
      return pending.get(n)
    })
    return held(Promise.all(jobs).then((r) => r.every(Boolean)))
  }
  // Модель придёт позже: fn() один раз, когда она загрузится (не загрузится — не позовётся).
  function whenReady(name, fn) {
    const n = gunName(name)
    if (!n || !base || failed.has(n)) return
    if (ready(n)) { fn(); return }
    let list = waiting.get(n)
    if (!list) waiting.set(n, list = [])
    list.push(fn)
    if (!pending.has(n)) preload([n])
  }

  // ---------- модель: одна сетка в осях вида ----------
  const tone = (v) => (Array.isArray(v) ? [v[0] === '@' ? P.accent : v[0], v[1]] : [v === '@' ? P.accent : v, 0])
  // view(имя, окраска) -> { geometry, muzzle, eject } в единицах меша (метры × K), ствол смотрит в -z, начало —
  // точка на оси ствола над рукоятью. Одна на модель и окраску. null: модели ещё нет.
  function view(name, paint, want) {
    const n = gunName(name)
    if (!n || !ready(n)) return null
    const key = n + '|' + paint + '|' + (want || '')
    if (views.has(key)) return views.get(key)
    const def = GUNS.guns[n], colors = PAINTS[paint] || PAINTS.steel
    const src = L.gltf.make(urlOf(n), { add: false, shadow: false, outline: false })
    if (!src) return null
    src.updateMatrixWorld(true)
    const root = src.getObjectByName('Gun') || src.model
    const k = UNIT * K, A = [def.grip[0], def.muzzle[1], def.muzzle[2]]
    // Файл: дуло на +x. Вид: дуло в -z, верх +y; начало в опорной точке.
    const pre = new T.Matrix4().makeScale(k, k, k).multiply(new T.Matrix4().makeRotationY(Math.PI / 2)).multiply(new T.Matrix4().makeTranslation(-A[0], -A[1], -A[2])).multiply(new T.Matrix4().copy(root.matrixWorld).invert())
    const pos = [], nrm = [], col = [], glw = [], idx = []
    const v = new T.Vector3(), nv = new T.Vector3(), m4 = new T.Matrix4(), n3 = new T.Matrix3(), c = new T.Color()
    const y0 = (-def.muzzle[1]) * k, yh = def.size[1] * k
    // стекло оптики (роль glass): по нему ось трубы и окуляр (прицел scope)
    let glass = null
    src.traverse((m) => {
      if (!m.isMesh || m.userData.hull) return
      const g = m.geometry, p = g.attributes.position, nr = g.attributes.normal
      if (!p || !nr) return
      const mat = Array.isArray(m.material) ? m.material[0] : m.material
      const role = ROLE[mat && mat.name] || 'metal'
      const [hex, glow] = tone(colors[role] || colors.metal)
      c.set(hex)
      m4.multiplyMatrices(pre, m.matrixWorld)
      n3.getNormalMatrix(m4)
      const at = pos.length / 3
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m4)
        if (role === 'glass') {
          if (!glass) glass = { y0: v.y, y1: v.y, z0: v.z, z1: v.z }
          glass.y0 = Math.min(glass.y0, v.y); glass.y1 = Math.max(glass.y1, v.y); glass.z0 = Math.min(glass.z0, v.z); glass.z1 = Math.max(glass.z1, v.z)
        }
        nv.fromBufferAttribute(nr, i).applyMatrix3(n3).normalize()
        pos.push(v.x, v.y, v.z); nrm.push(nv.x, nv.y, nv.z)
        // Низ ствола чуть темнее верха (как затенение низа у деталей набора): объём читается и без света.
        const sh = glow ? 1 : 0.84 + 0.16 * clamp((v.y - y0 + yh * 0.5) / yh, 0, 1)
        col.push(c.r * sh, c.g * sh, c.b * sh); glw.push(glow)
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(at + g.index.getX(i))
      else for (let i = 0; i < p.count; i++) idx.push(at + i)
    })
    if (!pos.length) return null
    // Перезарядка: магазин модели — отдельная часть сетки (тело рисуется без него, он движется сам).
    // У энергетического оружия магазина нет: своё движение — светящаяся батарея выходит снизу позади рукояти и входит.
    const sp = magSplit(pos, idx, paint === 'energy' ? 'cell' : def.hold, K)
    if (sp.mag) { idx.length = 0; for (const i of sp.body) idx.push(i) }
    const mz = -(def.muzzle[0] - def.grip[0]) * k
    // Энергетическое оружие: светящиеся кольца у дула (детали набора, приклеены к той же сетке).
    if (paint === 'energy') {
      const cs = COIL_SIZE[def.hold] || 1
      const rings = L.model(COILS.map(([back, r, w]) => ['torus', P.accent, [r * cs * K, r * cs * K, w * cs * K], [0, 0, mz + back * cs * K], null, 1]), { add: false })
      const g = rings.geometry, at = pos.length / 3
      for (const [name2, out] of [['position', pos], ['normal', nrm], ['color', col], ['glow', glw]]) out.push(...g.attributes[name2].array)
      for (let i = 0; i < g.index.count; i++) idx.push(at + g.index.getX(i))
    }
    // Прицел кодом: детали приклеены к той же сетке (вызов отрисовки тот же). Высокий прицел (tall) — своя сетка от
    // верха затвора: от бедра она сжата по высоте, в прицеле во весь рост.
    const sight = sightParts(def, n, mz, pos, colors, glass, paint, want)
    let tallGeo = null
    if (sight.tall) tallGeo = L.model(sight.parts.map(([sh, c, h, at, r, gl]) => [sh, c, h, [at[0], at[1] - sight.top, at[2]], r, gl]), { add: false }).geometry
    else if (sight.parts.length) {
      const sg = L.model(sight.parts, { add: false }).geometry, s0 = pos.length / 3
      for (const [name2, out] of [['position', pos], ['normal', nrm], ['color', col], ['glow', glw]]) out.push(...sg.attributes[name2].array)
      for (let i = 0; i < sg.index.count; i++) idx.push(s0 + sg.index.getX(i))
    }
    const geometry = new T.BufferGeometry()
    const fp = new Float32Array(pos), fn = new Float32Array(nrm)
    geometry.setAttribute('position', new T.BufferAttribute(fp, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(fn, 3))
    geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3))
    geometry.setAttribute('glow', new T.BufferAttribute(new Float32Array(glw), 1))
    geometry.setAttribute('onrm', smoothNormals(fp, fn))
    geometry.setIndex(new T.BufferAttribute(fp.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1))
    geometry.computeBoundingSphere()
    geometry.computeBoundingBox()
    // Части перезарядки: магазин модели (те же вершины, свои треугольники), магазин пистолета кодом, патрон дробовика.
    let magGeo = null
    if (sp.mag) {
      magGeo = new T.BufferGeometry()
      for (const a of ['position', 'normal', 'color', 'glow', 'onrm']) magGeo.setAttribute(a, geometry.getAttribute(a))
      magGeo.setIndex(new T.BufferAttribute(fp.length / 3 > 65535 ? new Uint32Array(sp.mag.idx) : new Uint16Array(sp.mag.idx), 1))
      magGeo.computeBoundingSphere()
    }
    // Магазин кодом из рукояти: у пистолета (не револьвера) и у ствола, где магазин в рукояти (своего не нашлось).
    const inGrip = paint !== 'energy' && (def.hold === 'pistol' && !/^Revolver/.test(n)) || ((def.hold === 'rifle' || def.hold === 'smg' || def.hold === 'sniper') && !sp.mag)
    const revolver = paint !== 'energy' && /^Revolver/.test(n)
    const codeGeo = paint === 'energy' ? L.model(energyCell(sp, K, P.accent), { add: false }).geometry
      : revolver ? L.model(speedLoader(K, -0.008 * K, -0.028 * K), { add: false }).geometry
      : inGrip && sp.grip ? L.model(pistolMag(sp.grip, K, tone(colors.black)[0]).parts, { add: false }).geometry : null
    const shellGeo = def.hold === 'shotgun' || def.hold === 'sawed' ? L.model(shellParts(K), { add: false }).geometry : null
    // Гильзы вылетают справа над рукоятью.
    const out = { name: n, paint, geometry, muzzle: [0, 0, mz], eject: [0.03 * K, 0.015 * K, -0.07 * K], tris: idx.length / 3, sight: { kind: sight.kind, eye: sight.eye, line: sight.line, rear: sight.rear, dot: sight.dot, tilt: sight.tilt, tall: tallGeo ? { geometry: tallGeo, base: sight.top, hip: sight.tall } : null },
      reload: { mag: magGeo, code: codeGeo, shell: shellGeo, port: sp.port, pivot: sp.mag ? [0, sp.mag.top, sp.mag.z] : sp.grip ? [0, sp.grip.y + 0.1 * K, sp.grip.z] : [0, 0, 0], sawed: def.hold === 'sawed', revolver } }
    views.set(key, out)
    return out
  }
  // Прицел кодом в единицах сетки (метр = K / size): мушка от оси ствола до линии прицела, целик (две щёчки с прорезью
  // на стойке) или коллиматор (стойка, рамка, красная точка ровно на линии). line и rear — высота линии и место целика.
  function sightParts(def, name, mz, pos, colors, glass, paint, want) {
    let kind = sightKind(name, def.hold, want)
    // оптика без стекла в модели — коллиматор
    if (kind === 'scope' && !glass) kind = 'sniper'
    const Q = SIGHTS[kind], u = K / ((HOLDS[def.hold] || HOLDS.rifle).size || 1)
    let top = 0
    for (let i = 1; i < pos.length; i += 3) if (pos[i] > top) top = pos[i]
    // оптика модели: линия прицела — ось трубы (середина стекла), целик — окуляр (ближний к глазу край стекла)
    if (Q.scope) return { parts: [], line: (glass.y0 + glass.y1) / 2, rear: glass.z1, dot: false, tall: 0, tilt: 0, top, kind, eye: Q.eye }
    const rz = -Q.rear * u, fz = mz + Q.front * u, dark = tone(colors.black)[0]
    // the height of the body under the sight at depth z: a sight base goes down to it, not to the highest point of the gun
    const topAt = (z) => { let t = -Infinity; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 2] - z) < 0.03 * u && Math.abs(pos[i]) < 0.03 * u && pos[i + 1] > t) t = pos[i + 1]; return Number.isFinite(t) ? t : top }
    const low = { rear: topAt(rz), front: topAt(fz) }
    // a revolver blade stands on its own frame and the front ramp, not on the highest point (the rib or the hammer)
    // plain (tac collimator): the window sits just over the receiver at the sight, not over the highest point of the model (a tall front post)
    const line = (Q.plain ? Math.min(top, low.rear + 0.0034 * u) : Q.notch ? Math.max(low.rear, low.front) : top) + Q.rise * u
    if (Q.hood || Q.holo || Q.ring || Q.bead || Q.glowSight || Q.none || Q.dots || Q.notch) return { parts: sightKit(Q, u, top, line, rz, fz, dark, paint, low), line, rear: rz, dot: false, tall: 0, tilt: 0, top, kind, eye: Q.eye }
    const tip = Q.dot ? line - 0.004 * u : line + (Q.tilt ? Math.tan(Q.tilt) * (rz - fz) : 0), b0 = top - 0.004 * u, b1 = Q.dot ? line - 0.0068 * u : line - 0.004 * u
    // мушка: обычная — от оси ствола, высокая — тонкая стойка от верха затвора
    const f0 = Q.tall ? top - 0.004 * u : 0
    const parts = [
      ['box', dark, [(Q.tall ? 0.0014 : 0.0018) * u, (tip - f0) / 2, (Q.tall ? 0.002 : 0.003) * u], [0, (tip + f0) / 2, fz]],
      ['box', dark, [(Q.dot ? 0.003 : Q.tall ? 0.0035 : 0.006) * u, (b1 - b0) / 2, (Q.dot ? 0.006 : Q.tall ? 0.003 : 0.005) * u], [0, (b0 + b1) / 2, rz]],
    ]
    if (Q.dot) {
      // компактная тонкая рамка (≈6 % ширины кадра в прицеле) и подсвеченный край стекла по её внутренней стороне
      const W = 0.0085 * u, Hh = 0.007 * u, t = 0.0012 * u, d = 0.002 * u, g = 0.0005 * u, lit = '#9fe8ff'
      parts.push(['box', dark, [W, t / 2, d], [0, line - Hh + t / 2, rz]], ['box', dark, [W, t / 2, d], [0, line + Hh - t / 2, rz]],
        ['box', dark, [t / 2, Hh, d], [-W + t / 2, line, rz]], ['box', dark, [t / 2, Hh, d], [W - t / 2, line, rz]],
        ['ball', '#ff3b30', [0.0009 * u, 0.0009 * u, 0.0009 * u], [0, line, rz - d], null, 1],
        ['box', lit, [W - t, g / 2, g], [0, line + Hh - t - g / 2, rz - d + g], null, 0.6], ['box', lit, [g / 2, Hh - t, g], [-W + t + g / 2, line, rz - d + g], null, 0.35])
    } else {
      for (const sx of [-1, 1]) parts.push(['box', dark, [0.0025 * u, 0.004 * u, 0.005 * u], [sx * 0.0055 * u, line + 0.0005 * u, rz]])
      // светящиеся точки: на мушке и по одной на щёчках целика (смотрят на глаз)
      if (Q.glow) parts.push(['ball', Q.glow, [0.0011 * u, 0.0011 * u, 0.0006 * u], [0, tip - 0.0013 * u, fz + 0.0022 * u], null, 1])
      if (Q.glow && Q.glowRear !== false) parts.push(['ball', Q.glow, [0.0011 * u, 0.0011 * u, 0.0006 * u], [-0.0055 * u, line - 0.0008 * u, rz + 0.0052 * u], null, 1],
        ['ball', Q.glow, [0.0011 * u, 0.0011 * u, 0.0006 * u], [0.0055 * u, line - 0.0008 * u, rz + 0.0052 * u], null, 1])
    }
    return { parts, line, rear: rz, dot: !!Q.dot, tall: Q.tall || 0, tilt: Q.tilt || 0, top, kind }
  }
  // Детали прицелов iron, holo, ring, bead (единицы сетки, u — метр): линия прицела line, целик в rz, мушка в fz.
  function sightKit(Q, u, top, line, rz, fz, dark, paint, low) {
    const b0 = top - 0.004 * u, parts = []
    const box = (c, sx, sy, sz, x, y, z, gl, rot) => parts.push(['box', c, [sx * u, sy * u, sz * u], [x * u, y, z], rot || null, gl || 0])
    const ball = (c, r, x, y, z, gl) => parts.push(['ball', c, [r * u, r * u, r * u], [x * u, y, z], null, gl == null ? 1 : gl])
    const lit = paint === 'energy' || paint === 'future' || paint === 'deep' ? P.accent : '#ff3b30'
    if (Q.hood) {
      // мушка-столбик от оси ствола, вокруг намушник (два «уха» выше мушки); целик — тонкая планка поперёк ствола с
      // прорезью сверху (щёчки по бокам), как у автомата
      // (Дима 04.12: «целик сплошным блоком закрывает центр, мушки не видно»): мушка толще и со светлым верхом ровно
      // на линии прицела, уши намушника шире, целик уже и ниже, прорезь шире мушки — верх мушки виден в центре
      box(dark, 0.0021, (line - 0.003 * u) / u / 2, 0.0025, 0, (line - 0.003 * u) / 2, fz)
      box(Q.tip, 0.0021, 0.0015, 0.0025, 0, line - 0.0015 * u, fz, 0.9)
      for (const sx of [-1, 1]) box(dark, 0.001, 0.0045, 0.0035, sx * 0.0078, line - 0.0025 * u, fz)
      box(dark, 0.0088, 0.001, 0.0035, 0, line - 0.0075 * u, fz)
      box(dark, 0.0046, (line - 0.0012 * u - b0) / u / 2, 0.0015, 0, (line - 0.0012 * u + b0) / 2, rz)
      for (const sx of [-1, 1]) box(dark, 0.0011, 0.0011, 0.0015, sx * 0.0039, line - 0.0001 * u, rz)
    } else if (Q.holo && Q.plain) {
      // tac collimator (Dima 11.12, like the sights of the shooters): a window with an arched top in an even frame, a small
      // crisp red dot, a wide base on the receiver; every bar of the frame has the same thickness
      const W = 0.0125, Hh = 0.0085, t = 0.0012, d = 0.0045, zc = rz - d * u, bm = low.rear - 0.004 * u, cut = 0.0042
      box(dark, 0.0185, (line - Hh * u - bm) / u / 2, 0.017, 0, (line - Hh * u + bm) / 2, rz - 0.004 * u)          // base block
      box(dark, W + t, t / 2, d + 0.002, 0, line - Hh * u + t / 2 * u, rz)                                          // bottom bar
      for (const sx of [-1, 1]) box(dark, t / 2, Hh - cut / 2, d, sx * (W + t / 2), line - cut / 2 * u, rz)          // side posts
      box(dark, W - cut, t / 2, d, 0, line + Hh * u - t / 2 * u, rz)                                                // top bar, shorter than the window
      for (const sx of [-1, 1]) box(dark, cut * 1.35, t, d, sx * (W - cut / 2 + t * 0.2), line + (Hh - cut / 2 + t * 0.1) * u, rz, 0, [0, 0, sx * 0.78]) // the rounded corners
      ball(lit, 0.00075, 0, line, zc)
      ball(lit, 0.0013, 0, line, zc + 0.0004 * u, 0.25)
    } else if (Q.holo) {
      // колодка, широкое окно с козырьком, сетка — кольцо светящихся точек и точка в центре (на линии прицела)
      const W = Q.plain ? 0.0118 : 0.0135, Hh = Q.plain ? 0.0072 : 0.0085, t = Q.plain ? 0.0011 : 0.0014, d = Q.plain ? 0.0032 : 0.004, zc = rz - d * u
      // plain: the mount goes down into the receiver, so it does not float above a body lower than the highest point
      const bm = Q.plain ? low.rear - 0.004 * u : b0
      box(dark, Q.plain ? 0.0165 : 0.011, (line - Hh * u - bm) / u / 2, Q.plain ? 0.016 : 0.016, 0, (line - Hh * u + bm) / 2, rz - 0.004 * u)
      box(dark, W, t / 2, d, 0, line - Hh * u + t / 2 * u, rz)
      box(dark, W + 0.0012, t, d + 0.003, 0, line + Hh * u - t / 2 * u, rz - 0.0015 * u)
      for (const sx of [-1, 1]) box(dark, t / 2, Hh, d, sx * (W - t / 2), line, rz)
      // plain (the tactical match): one red dot in the window, no ring of dots around it
      ball(lit, Q.plain ? 0.0012 : 0.0007, 0, line, zc)
      if (Q.plain) ball(lit, 0.0021, 0, line, zc + 0.0006 * u, 0.3)
      if (!Q.plain) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ball(lit, 0.00042, Math.cos(a) * 0.0042, line + Math.sin(a) * 0.0042 * u, zc) }
    } else if (Q.ring) {
      // диоптр: кольцо целика на стойке, мушка-столбик в кольце намушника
      parts.push(['torus', dark, [0.0055 * u, 0.0055 * u, 0.0016 * u], [0, line, rz]])
      box(dark, 0.003, (line - 0.0055 * u - b0) / u / 2, 0.006, 0, (line - 0.0055 * u + b0) / 2, rz)
      box(dark, 0.0016, (line - 0.0012 * u) / u / 2, 0.003, 0, (line - 0.0012 * u) / 2, fz)
      parts.push(['torus', dark, [0.0062 * u, 0.0062 * u, 0.0018 * u], [0, line - 0.0012 * u, fz]])
    } else if (Q.bead) {
      // прицельная планка вдоль ствола и светлая бусина у дула; целика нет
      const len = (rz - fz) / u
      box(dark, 0.0045, (line - 0.0022 * u - b0) / u / 2, len / 2, 0, (line - 0.0022 * u + b0) / 2, (rz + fz) / 2)
      ball('#ffe9a8', 0.0022, 0, line, fz, 0.95)
    } else if (Q.dots) {
      // three dots: two low rear posts with a gap and a front post, each with a light dot facing the eye; every top on the line
      const dotC = '#e8ffe6', bR = low.rear - 0.004 * u, bF = low.front - 0.004 * u, hR = (line - bR) / u / 2, hF = (line - bF) / u / 2
      for (const sx of [-1, 1]) { box(dark, 0.0023, hR, 0.0028, sx * 0.0068, (line + bR) / 2, rz); ball(dotC, 0.0013, sx * 0.0068, line - 0.0036 * u, rz + 0.003 * u) }
      box(dark, 0.0021, hF, 0.0028, 0, (line + bF) / 2, fz)
      ball(dotC, 0.0014, 0, line - 0.0036 * u, fz + 0.003 * u)
    } else if (Q.notch) {
      // a revolver blade: a wide rear bar with a square notch (two cheeks), a thick ramp front with an amber top on the line
      const amber = '#ffc94a', bR = low.rear - 0.004 * u, bF = low.front - 0.004 * u, hb = (line - 0.007 * u - bR) / u / 2
      box(dark, 0.0085, hb, 0.0028, 0, (line - 0.007 * u + bR) / 2, rz)
      for (const sx of [-1, 1]) box(dark, 0.0026, 0.0035, 0.0028, sx * 0.0059, line - 0.0035 * u, rz)
      box(dark, 0.0026, (line - 0.0016 * u - bF) / u / 2, 0.0035, 0, (line - 0.0016 * u + bF) / 2, fz)
      box(amber, 0.0026, 0.0016, 0.0036, 0, line - 0.0016 * u, fz, 0.9)
    } else if (Q.glowSight) {
      // тонкая мушка от оси ствола со светящейся каплей на линии прицела; целик — низкая колодка и две светящиеся
      // точки по бокам линии (как тритиевые): три точки в ряд, рамки нет
      // тёплый янтарь: на любом стволе и в бирюзовом неоне виден (цвет темы с фоном сливался)
      const c = '#ffc247'
      box(dark, 0.0012, (line - 0.0016 * u) / u / 2, 0.002, 0, (line - 0.0016 * u) / 2, fz)
      ball(c, 0.0016, 0, line, fz, 0.8)
      box(dark, 0.0068, (line - 0.0018 * u - b0) / u / 2, 0.003, 0, (line - 0.0018 * u + b0) / 2, rz)
      for (const sx of [-1, 1]) ball(c, 0.0011, sx * 0.0052, line - 0.0006 * u, rz - 0.003 * u, 0.8)
    }
    return parts
  }
  // Пиксель-арт: два главных цвета ствола идут в палитру прохода ступенями тени и света (как у бестиария: иначе
  // серый металл уходит в ближайший цвет земли). Раз на модель и окраску.
  function palette(vw) {
    const pass = L.pixelPass, ramp = globalThis.Golem && globalThis.Golem.looks && globalThis.Golem.looks.ramp
    const key = vw.name + '|' + vw.paint
    if (!pass || !pass.addColors || !ramp || inPalette.has(key)) return
    inPalette.add(key)
    vertexColors(vw.geometry, 2).forEach((c, i) => pass.addColors(ramp(c, i ? 2 : 3)))
  }

  // ---------- «рука»: место ствола в кадре ----------
  let rig = null, fitted = 0, fov0 = 0, lift = 0, lift0 = 0, aim0 = 0
  // Наводка ствола: рысканье и тангаж, при которых ось ствола после сдвига «руки» смотрит ровно в перекрестие (точка
  // схода ствола в центре экрана). Тогда след пули из дула идёт по линии ствола на любую дальность (Дима 04.12: «дуло
  // смотрит выше, а пули летят ниже»).
  const AIMR = { yaw: 0, pitch: 0 }
  function rigOf() {
    if (rig) return rig
    rig = new T.Group()
    rig.matrixAutoUpdate = false
    camera.add(rig)
    return rig
  }
  function fit() {
    const a = camera.aspect || REF, fov = camera.fov || 60, e = smooth(0, 1, I.aim)
    if (!rig || (a === fitted && fov === fov0 && lift === lift0 && e === aim0)) return
    fitted = a; fov0 = fov; lift0 = lift; aim0 = e
    const f = handFit(a, Math.tan((fov * Math.PI) / 360), lift), s = f.s + (1 - f.s) * e, k = 1 - e
    // Сдвиг пропорционален глубине (-z): на экране это перенос картинки ствола, а не поворот. В прицеле «рука» без
    // сдвига и уменьшения: ствол встаёт ровно в центр.
    rig.matrix.set(s, 0, -f.dx * k, 0, 0, s, -f.dy * k, 0, 0, 0, 1, 0, 0, 0, 0, 1)
    rig.matrixWorldNeedsUpdate = true
    // направление d в «руке» уходит в M·d; M·d ∥ (0, 0, −1) при d = (−dx·k/s, −dy·k/s, −1)
    const ax = (f.dx * k) / s, ay = (f.dy * k) / s
    AIMR.yaw = Math.atan(ax); AIMR.pitch = -Math.atan2(ay, Math.hypot(ax, 1))
  }
  // Глубина ствола сжата к ближнему краю буфера: стена, к которой герой стоит вплотную, его не режет.
  const gl = L.renderer && L.renderer.getContext ? L.renderer.getContext() : null
  const near = () => { if (gl) gl.depthRange(0, DEPTH) }
  const far = () => { if (gl) gl.depthRange(0, 1) }
  // Ствол с обеих сторон (Дима 04.12: «при прицеливании оружие становится прозрачным»): в прицеле коробка и приклад
  // ближе ближней плоскости камеры (0,1 м) и срезаются, а без задних граней в срез видно мир. С обеими сторонами в
  // срезе видна внутренняя сторона ствола. Своя копия материала (общий материал моделей не трогаем), правки шейдера
  // стиля переходят вместе с ней.
  const sides = new WeakMap()
  function bothSides(m) {
    if (!m || !m.isMaterial || m.userData.handSides) return m
    let c = sides.get(m)
    if (!c) {
      c = m.clone()
      c.onBeforeCompile = m.onBeforeCompile
      if (m.customProgramCacheKey !== T.Material.prototype.customProgramCacheKey) c.customProgramCacheKey = m.customProgramCacheKey
      c.side = T.DoubleSide
      c.userData = { ...m.userData, handSides: true }
      sides.set(m, c)
    }
    return c
  }

  // ---------- движение ----------
  // S: состояние позы ствола в руке; I: шаг героя и взгляд за кадр (hand.move).
  const I = { speed: 0, run: false, ground: true, bob: 0, yaw: 0, pitch: 0, vy: 0, dip: 0, busy: false, dipY: 0.35, dipRx: 0.5, aim: 0 }
  const S = { hold: HOLDS.rifle, kick: KICKS.rifle, type: 'rifle', line: 0.08, tilt: 0, lineZ: 0, adsZ: -0.13, up: 1, want: 1, rec: 0, tw: 0, roll: 0, last: -9, shotAt: -9, walk: 0, run: 0, lagX: 0, lagY: 0, air: 0, yaw: 0, pitch: 0, seen: false, t: 0, sight: '', scoped: false, runY: 0.022, runRx: 0.07, runX: 0.01, runRy: 0.12 }
  // pose(gun, dt, time): зовёт L.juice каждый кадр вместо своей позы (look3d-juice.js, update).
  function pose(gun, dt, time) {
    fit()
    if (gun.mesh.material && !Array.isArray(gun.mesh.material) && !gun.mesh.material.userData.handSides) gun.mesh.material = bothSides(gun.mesh.material)
    const H = S.hold, Kk = S.kick
    S.t += dt
    // Выстрел: L.juice.shot ставит gun.last.
    if (gun.last !== S.last) {
      S.last = gun.last
      if (gun.last > -1) { S.shotAt = S.t; S.rec = Math.min(1.6, S.rec + 1); S.tw = (Math.random() - 0.5) * 2; S.roll = (Math.random() - 0.5) * 2 }
    }
    S.rec *= Math.exp(-dt * Kk.decay)
    // Подъём и опускание (смена оружия).
    S.up += clamp(S.want - S.up, -dt / 0.12, dt / 0.22)
    const down = 1 - smooth(0, 1, S.up)
    // Перезарядка: ствол в кадре наклоняется к центру, магазин и патроны движутся сами (reloadParts).
    const rp = gun.rd && gun.rt > 0 ? 1 - gun.rt / gun.rd : -1, RP = reloadPose(rp), rl = RP.w, RD = S.rld || RELOAD
    reloadParts(gun, rp, RP)
    // Оптика: почти полностью в прицеле ствол прячется, вид через трубу рисует HUD (genre-fps-aim.js); выйти — ствол снова виден.
    const scoped = S.sight === 'scope' && smooth(0, 1, I.aim) > SCOPE_HIDE
    if (scoped !== S.scoped) { S.scoped = scoped; gun.mesh.visible = !scoped }
    if (S.tall) { const hk = S.tall.userData.hip; S.tall.scale.y = hk + (1 - hk) * smooth(0, 1, I.aim); if (S.tall.material !== gun.mesh.material) S.tall.material = gun.mesh.material }
    // Шаг: вес ходьбы и бега, фаза общая с покачиванием камеры.
    const k = 1 - Math.exp(-dt * 8)
    S.walk += ((I.ground ? clamp(I.speed / 4.5, 0, 1) : 0) - S.walk) * k
    // Огонь снял бег (busy): поза бега уходит ровно за 0,1 с, к первому выстрелу ствол уже в позе стрельбы.
    if (I.busy && !I.run) S.run = Math.max(0, S.run - dt / 0.1)
    else S.run += ((I.ground && I.run && I.speed > 5 ? 1 : 0) - S.run) * k
    const amp = S.walk * (1 + S.run * 0.7), bx = Math.cos(I.bob * 0.5) * 0.011 * amp, by = -Math.abs(Math.sin(I.bob * 0.5)) * 0.012 * amp
    // Поворот взгляда: ствол отстаёт (взгляд ушёл влево — ствол на миг остался правее) и догоняет.
    if (S.seen && dt > 0) {
      let dy = I.yaw - S.yaw
      if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2
      S.lagX += clamp(dy * 0.35, -0.05, 0.05)
      S.lagY += clamp((I.pitch - S.pitch) * 0.35, -0.05, 0.05)
    }
    S.yaw = I.yaw; S.pitch = I.pitch; S.seen = true
    const back = Math.exp(-dt * 9)
    S.lagX = clamp(S.lagX * back, -0.09, 0.09); S.lagY = clamp(S.lagY * back, -0.07, 0.07)
    // Прыжок и падение: ствол чуть отстаёт по высоте.
    S.air += ((I.ground ? 0 : clamp(-I.vy * 0.004, -0.025, 0.03)) - S.air) * k
    // Передёргивание после выстрела: назад и на бок.
    const cy = Kk.cycle ? bump(Kk.cycle[0], Kk.cycle[1], S.t - S.shotAt) : 0
    const r = S.rec, idle = Math.sin(S.t * 1.7) * 0.0022, low = H.low * down
    // Прицел: место и наклон от хвата к центру кадра (e), покачивание и отставание тише (q), отдача ствола тише (rq).
    const e = smooth(0, 1, I.aim), h = 1 - e, q = 1 - ADS.quiet * e, rq = 1 - ADS.rec * e
    gun.mesh.position.set(
      H.at[0] * h + (bx + S.lagX * 0.12) * q + rl * RD.x + S.run * S.runX,
      H.at[1] * h - (S.line * Math.cos(S.tilt * e) + S.lineZ * Math.sin(S.tilt * e)) * e + (by + idle + S.air - I.dip * I.dipY - S.lagY * 0.1) * q - low + rl * RD.y - S.run * S.runY - (Kk.cycle ? cy * 0.012 : 0) * rq + RP.seat * RELOAD.seat,
      H.at[2] * h + S.adsZ * e + rl * RD.z + RP.bolt * RELOAD.bolt[0] + (r * Kk.back + (Kk.cycle ? cy * Kk.cycle[2] : 0)) * rq)
    // Тангаж и рысканье хвата — наводка в перекрестие (AIMR, без сдвига «руки» в прицеле она 0), крен свой.
    gun.mesh.rotation.set(
      AIMR.pitch - S.tilt * e + r * Kk.rise * rq - down * 0.55 + rl * RD.rx + (-S.lagY * 0.5 + Math.sin(S.t * 1.3) * 0.003 + I.dip * I.dipRx) * q - S.run * S.runRx,
      AIMR.yaw + r * Kk.twist * S.tw * rq - S.lagX * 0.6 * q + S.run * S.runRy + rl * RD.ry,
      H.rot[2] * h + r * Kk.twist * S.roll * 1.5 * rq + (S.lagX * 0.5 + bx * 2.2) * q + rl * RD.rz + RP.bolt * RELOAD.bolt[1] + (Kk.cycle ? cy * Kk.cycle[3] : 0) * rq)
  }

  // Части перезарядки (дети сетки ствола, единицы сетки): магазин вниз и обратно, магазин пистолета из рукояти,
  // патроны дробовика по одному снизу в окно (обрез — сзади в казённик). Щелчки — hand.cue.
  const RL = { down: new T.Vector3(), q: new T.Quaternion(), pv: new T.Vector3(), side: new T.Vector3(), turn: new T.Vector3() }
  function reloadParts(gun, p, RP) {
    const R = S.rl
    if (!R) return
    const u = K / S.hold.size, drop = RELOAD.drop * u, on = p >= 0
    for (const m of [R.mag, R.code, R.shell]) if (m && m.material !== gun.mesh.material) m.material = gun.mesh.material
    // старый магазин падает с ускорением и кувырком за нижний край, новый входит снизу носиком вперёд
    const fall = RELOAD.fall * u, o = RP.out, i = 1 - RP.inn
    // падает вниз экрана (не вниз ствола: ствол в перезарядке наклонён), поворот вокруг верха магазина
    const down = RL.down.set(0, -1, 0).applyQuaternion(RL.q.copy(gun.mesh.quaternion).invert())
    const magAt = (m, k) => {
      const pv = RL.pv.fromArray(R.v.pivot || [0, 0, 0])
      if (o > 0) { m.rotation.set(o * 1.1, 0, -o * 0.5); m.position.copy(down).multiplyScalar(fall * o * o * k).add(RL.side.set(0.015 * u * o, 0, -0.02 * u * o)) }
      else { m.rotation.set(0.45 * i, 0, 0); m.position.copy(down).multiplyScalar(drop * i * k).add(RL.side.set(0, 0, -0.012 * u * i)) }
      m.position.add(pv).sub(RL.turn.copy(pv).applyEuler(m.rotation))
    }
    if (R.mag) { R.mag.visible = RP.show && o < 1; magAt(R.mag, 1) }
    if (R.code && R.v.revolver) {
      // револьвер: гильзы назад и вниз, заряжатель снизу сзади вперёд в барабан
      R.code.visible = on && RP.show && (o > 0 ? o < 1 : i > 0.01)
      if (o > 0) { R.code.position.set(0, -fall * 0.7 * Math.max(0, o - 0.3) ** 2, 0.05 * u * Math.min(1, o * 2.5)); R.code.rotation.set(Math.max(0, o - 0.3) * 1.4, 0, 0) }
      else { R.code.position.set(0, -0.06 * u * i, 0.07 * u * i); R.code.rotation.set(-0.3 * i, 0, 0) }
    } else if (R.code) { R.code.visible = on && RP.show && RP.off > 0.01 && o < 1; magAt(R.code, 0.8) }
    if (R.shell) {
      const n = clamp(Math.round((gun.rd || 1) * 2), 1, 6), c = (p - 0.18) / 0.54 * n, f = c - Math.floor(c), s = smooth(0, 0.7, f), P0 = R.v.port
      R.shell.visible = on && c >= 0 && c < n && f < 0.8
      if (R.v.sawed) R.shell.position.set(0, -0.01 * u * (1 - s), (0.07 * (1 - s) - 0.01) * u)
      else R.shell.position.set(0, P0.y - 0.055 * u * (1 - s), P0.z)
      if (on && c >= 0 && c < n && Math.floor(c) !== R.shells) { R.shells = Math.floor(c); cue('shell') }
    }
    for (const [t, name] of RELOAD.cues) if (name === 'bolt' || R.mag || R.code) { if (R.prev < t && p >= t) cue(name) }
    R.prev = on ? p : -1
    if (!on) R.shells = -1
  }
  let cueFn = null
  const cue = (name) => { if (cueFn) try { cueFn(name) } catch (_) {} }
  // equip(gun, pick, type, o): модель на место деталей оружия L.juice. gun — от L.juice.gun(kind, hand.options()).
  // false: модели ещё нет (оружие остаётся из деталей в прежнем месте, позу ставит L.juice).
  // o.reload (optional): own shift and tilt of the gun while reloading over RELOAD ({ x, y, z, rx, ry, rz }).
  function equip(gun, pick, type, o) {
    const vw = pick && gun && gun.pose === pose ? view(pick.model, pick.paint, pick.sight) : null
    if (!vw) return false
    S.rld = o && o.reload ? { ...RELOAD, ...o.reload } : null
    // Optional o.shell: size factor of the ejected case (1 by default, other engines unchanged).
    S.shellK = o && o.shell > 0 ? o.shell : 1
    palette(vw)
    const mesh = gun.mesh, hull = mesh.children.find((ch) => ch.userData.hull)
    mesh.geometry = vw.geometry
    // Части перезарядки — дети сетки ствола (прежние, от другой модели, убираем).
    for (const ch of [...mesh.children]) if (ch.userData.reloadPart) mesh.remove(ch)
    const part = (geo, show) => {
      if (!geo) return null
      const m = new T.Mesh(geo, mesh.material)
      m.userData.reloadPart = true; m.visible = show; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.renderOrder = -5
      m.onBeforeRender = near; m.onAfterRender = far
      mesh.add(m)
      return m
    }
    // высокий прицел: своя сетка на верхе затвора, высота по доле прицела (pose)
    S.tall = vw.sight.tall ? part(vw.sight.tall.geometry, true) : null
    if (S.tall) { S.tall.position.y = vw.sight.tall.base; S.tall.userData.hip = vw.sight.tall.hip; S.tall.scale.y = vw.sight.tall.hip }
    S.rl = { mag: part(vw.reload.mag, true), code: part(vw.reload.code, false), shell: part(vw.reload.shell, false), v: vw.reload, prev: -1, shells: -1 }
    if (hull) hull.geometry = vw.geometry
    S.hold = HOLDS[pick.hold] || HOLDS.rifle
    // Optional o.hold: fields over the hold (the tactical pistol sits nearer the middle: its barrel then runs up the screen)
    if (o && o.hold) S.hold = { ...S.hold, ...o.hold }
    // Optional o.run { y, rx }: how far the gun drops (m) and tips its nose down (rad) in a sprint; negative: lifts, nose up
    S.runY = o && o.run && Number.isFinite(o.run.y) ? o.run.y : 0.022; S.runRx = o && o.run && Number.isFinite(o.run.rx) ? o.run.rx : 0.07
    // Optional o.run.x (m, to the right) and o.run.ry (rad, the muzzle turns to the left): a sprint pose like in the doodle shooter
    S.runX = o && o.run && Number.isFinite(o.run.x) ? o.run.x : 0.01; S.runRy = o && o.run && Number.isFinite(o.run.ry) ? o.run.ry : 0.12
    // Прицел: линия прицела над осью ствола (м) встаёт на линию взгляда, целик — в ADS.eye м от глаз.
    const m = S.hold.size / K
    S.line = vw.sight.line * m; S.tilt = vw.sight.tilt || 0; S.lineZ = vw.sight.rear * m; S.sight = vw.sight.kind || ''
    if (S.scoped) { S.scoped = false; mesh.visible = true }
    S.adsZ = -(vw.sight.eye || ADS.eye[pick.hold] || 0.13) - vw.sight.rear * m
    S.type = KICKS[type] ? type : 'rifle'
    S.kick = KICKS[S.type]
    S.rec = 0; S.last = gun.last; S.shotAt = -9; S.up = 0; S.want = 1; S.lagX = S.lagY = 0; S.seen = false
    mesh.rotation.order = 'YXZ'
    mesh.scale.setScalar(S.hold.size / K)
    gun.muzzle.position.set(vw.muzzle[0], vw.muzzle[1], vw.muzzle[2])
    gun.muzzle.scale.setScalar((K / S.hold.size) * FLASH)
    gun.eject = vw.eject
    gun.model = vw.name
    // Ствол рисуется первым из непрозрачного (с ближней глубиной): мир за ним не закрашивается зря. Крупная модель
    // закрывает до десятой части кадра, а нарисованная последней (как оружие из деталей) красила бы эти точки дважды.
    for (const m of [mesh, hull]) {
      if (!m) continue
      m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.renderOrder = -5
      m.onBeforeRender = near; m.onAfterRender = far
    }
    pose(gun, 0, 0)
    return true
  }

  const side = new T.Vector3(), at = new T.Vector3()
  // shell(gun): гильза из окна ствола вправо (после выстрела); у энергетического оружия и лука гильз нет.
  function shell(gun) {
    const size = SHELLS[S.type] * (S.shellK || 1)
    if (!size || !gun || !gun.eject || !L.juice.shell) return
    gun.mesh.updateWorldMatrix(true, false)
    at.set(gun.eject[0], gun.eject[1], gun.eject[2]).applyMatrix4(gun.mesh.matrixWorld)
    side.set(1, 0.25, 0.1).transformDirection(camera.matrixWorld)
    L.juice.shell(at, side, { size, speed: 1.6, color: SHELL_COLOR[S.type], sound: false, stay: 1.6 })
  }

  // warm(): пул гильз заводится до боя (одна гильза под полом): первый выстрел не собирает шейдер посреди кадра.
  function warm() { if (L.juice && L.juice.shell) L.juice.shell(at.set(0, -90, 0), side.set(1, 0, 0), { size: 0.1, sound: false, stay: 0.01 }) }

  return {
    preload, ready, whenReady, view, equip, shell, pose, warm,
    has: (name) => !!gunName(name),
    failed: (name) => failed.has(gunName(name)),
    names: Object.keys(GUNS.guns),
    // options(): что передать в L.juice.gun, чтобы оружие встало в «руку».
    options: () => ({ rig: rigOf(), pose }),
    // move(o): раз в кадр — скорость героя по земле (м/с), бег, на земле ли, фаза шага камеры, взгляд, скорость по высоте.
    // Необязательно: dip — просадка при посадке (пружина, genre-fps-feel.js), dipY и dipRx — её сила вниз и носом вверх;
    // busy — огонь снял бег (поза бега уходит быстро).
    // aim — доля прицела 0..1 (ствол в центр кадра; без него поза прежняя).
    move(o) { I.speed = o.speed || 0; I.run = !!o.run; I.ground = o.ground !== false; I.bob = o.bob || 0; I.yaw = o.yaw || 0; I.pitch = o.pitch || 0; I.vy = o.vy || 0; I.dip = o.dip || 0; I.busy = !!o.busy; I.aim = clamp(+o.aim || 0, 0, 1); if (o.dipY !== undefined) I.dipY = o.dipY; if (o.dipRx !== undefined) I.dipRx = o.dipRx },
    // Смена оружия: lower() — ствол уходит вниз; down — ушёл; raise() — вернуть (смену отменили).
    lower() { S.want = 0 },
    raise() { S.want = 1 },
    get down() { return S.up <= 0.001 },
    // lift: поднять ствол в кадре на долю полуэкрана (0: место по экрану, как раньше).
    get lift() { return lift },
    set lift(v) { lift = v > 0 ? Math.min(0.6, +v) : 0 },
    get state() { return S },
    // sight: вид прицела ствола в руке ('iron', 'holo', 'ring', 'bead', 'scope', 'rifle' — коллиматор, 'pistol'...)
    get sight() { return S.sight },
    // cue(имя): щелчки перезарядки 'out' (магазин вышел), 'in' (вошёл), 'shell' (патрон) — звук ставит движок.
    set cue(fn) { cueFn = typeof fn === 'function' ? fn : null },
    get base() { return base },
  }
}

// «Рука» сцены: одна на L (её зовёт вид движка genre-fps; look3d.js сам стволы не грузит).
export function gunsOf(L) { return L.guns || (L.guns = makeGuns(L)) }
