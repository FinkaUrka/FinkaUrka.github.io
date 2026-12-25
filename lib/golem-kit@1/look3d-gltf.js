/*
 * look3d-gltf.js: свои 3D-модели (GLB) и небо-панорама для look3d.js.
 *
 *   const knight = await L.gltf('assets/models/knight.glb', { height: 1.3, at: [0, 0, 0], rotY: 0 })
 *   knight.play('run'); knight.stop(); knight.clips
 *   await L.sky('assets/sky/sunset.jpg')
 *
 * Файлы игры (модели и картинки, сделанные для неё) лежат в папке проекта рядом с index.html:
 * так они одного источника с игрой, и песочнице не нужен CORS хранилища.
 *
 * Модель грузится один раз на путь (GLTFLoader из three/addons; при importmap без аддонов из
 * папки three рядом с набором), дальше копии (у моделей со скелетом SkeletonUtils.clone).
 * Подготовка один раз на путь:
 * - материалы в стиле набора (toon ступенями, lowpoly гранями, ...): цвет, текстура и
 *   прозрачность свои, металл и шероховатость PBR уходят (в сцене набора нет карты окружения,
 *   металл был бы чёрным); { style: false } оставляет материалы модели;
 * - обводка стиля (toon, anime): оболочка по сглаженным нормалям, у скелетной модели своя
 *   SkinnedMesh на тех же костях; толщина как у персонажей набора при любом масштабе файла;
 * - рост { height } в единицах сцены (герой набора около 1.3); без него родной, если он
 *   разумный (0.3-30), иначе 1.3; ноги на y = 0, центр по x и z;
 * - лицом к -z, как L.character (у glTF перед смотрит в +z); rotY поворачивает сверху.
 * Тени по правилам набора: модель с анимациями как персонаж (настоящая тень и пятно под
 * ногами), неподвижная как окружение: силуэт в атласе look3d-shadow.js (заместитель на high,
 * наклейка на mid и low), сама модель в карту теней не идёт.
 * Анимации: AnimationMixer крутится в цикле L.render; play(name) ищет клип без учёта регистра,
 * по началу и по синонимам (run: running, sprint; idle: stand; attack: punch, slash; die: death).
 * Не загрузилась модель: console.error и персонаж набора на её месте, игра не падает.
 */
import * as THREE from 'three'
import { styleMaterial, hullMaterial, smoothNormals } from './look3d-parts.js'
import { foldMesh } from './look3d-palette.js'

const SANE = [0.3, 30]
const HERO_HEIGHT = 1.3
// Мест для неподвижных копий одной модели в атласе теней; дальше копии с настоящей тенью.
const SLOTS = 64
const ONCE = new Set(['attack', 'hit', 'die', 'jump', 'cheer'])
// Синонимы по замеру моделей Quaternius (27.11.2026): у слизи удар Bite_Front, у летуна Headbutt, ходьбы у
// летуна нет (Flying_Idle, Fast_Flying), боль зовётся HitReact и HitRecieve.
const SYN = {
  idle: ['idle', 'stand', 'breath', 'wait', 'rest'],
  walk: ['walk', 'fly', 'crawl', 'swim'],
  run: ['run', 'sprint', 'jog', 'gallop', 'fast'],
  jump: ['jump', 'leap'],
  attack: ['attack', 'punch', 'slash', 'swing', 'strike', 'bite', 'headbutt', 'claw', 'stab', 'weapon', 'shoot', 'kick', 'hit'],
  hit: ['hitreact', 'hitrec', 'hurt', 'damage', 'react', 'pain', 'hit'],
  die: ['die', 'death', 'dead', 'dying'],
  cheer: ['cheer', 'victory', 'dance', 'wave', 'yes', 'thumbs'],
}
// Клип боли: слово «hit» в его имени не удар (у слизи play('attack') находил HitRecieve).
const PAIN = /hit(react|rec|taken)|gethit|takehit|hurt|damage|pain|flinch/
// Нет своего клипа: бег идёт клипом шага и наоборот (летуны, слизи).
const FALL = { run: 'walk', walk: 'run' }
// «Death», «dead», «dying» — тоже гибель: клип играет раз и остаётся в последнем кадре.
const DIE = new Set(SYN.die)
export const roleOf = (name) => { const n = norm(name); return DIE.has(n) ? 'die' : n }

// Аддоны three: строки в import() постоянные, чтобы сборщик (Играть.html) их нашёл.
const gltfModule = () => import('three/addons/loaders/GLTFLoader.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/loaders/GLTFLoader.js', import.meta.url).href))
// Сжатая геометрия (Дима 02.12: герои и персонажи Tripo «для игр» — EXT_meshopt_compression, golemAssetJobs.ts packForGame).
// Декодер подгружается, только когда его попросит первая такая модель: старые игры и модели без сжатия его не качают.
let meshoptReal = null
const meshoptModule = () => (meshoptReal ??= import('three/addons/libs/meshopt_decoder.module.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js', import.meta.url).href))
  .then((m) => m.MeshoptDecoder.ready.then(() => m.MeshoptDecoder)))
const lazyMeshopt = {
  supported: true,
  get ready() { return meshoptModule().then(() => undefined) },
  decodeGltfBufferAsync: (...a) => meshoptModule().then((d) => d.decodeGltfBufferAsync(...a)),
}
const skeletonModule = () => import('three/addons/utils/SkeletonUtils.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/utils/SkeletonUtils.js', import.meta.url).href))

// Экран загрузки набора не видит import() аддонов: держим его через Golem.loading, пока модель не пришла.
const held = (p) => (globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p)

const norm = (s) => String(s || '').toLowerCase().replace(/^.*[|:]/, '').replace(/[^a-z0-9]/g, '')

// Текстуры под память телефона: сторона не больше предела качества набора (Golem.quality.maxTexture:
// 4096, на телефоне 2048, на слабом 1024; min поднимает его, небу нужно не меньше 2048). Картинка
// больше предела заменяется копией поменьше; исходный ImageBitmap отпускается, только если файл
// грузил сам набор (own): чужую текстуру игры не трогаем.
const TEX_KEYS = ['map', 'alphaMap', 'aoMap', 'emissiveMap', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'lightMap', 'specularMap']
export function limitTexture(tex, min = 0, own = false) {
  const q = globalThis.Golem && globalThis.Golem.quality
  if (!q || !q.shrink || !tex || !tex.isTexture || tex.isCompressedTexture || tex.isDataTexture) return false
  let max = 0
  try { max = q.maxTexture } catch (_) { return false }
  if (!(max > 0)) return false
  const img = tex.image
  const out = q.shrink(img, Math.max(max, min))
  if (!out || out === img) return false
  tex.image = out
  tex.needsUpdate = true
  if (own && img && typeof img.close === 'function') { try { img.close() } catch (_) { /* уже отпущен */ } }
  return true
}
function limitModel(root, own) {
  const seen = new Set()
  root.traverse((n) => {
    if (!n.isMesh) return
    for (const m of [].concat(n.material)) {
      for (const k of TEX_KEYS) {
        const t = m && m[k]
        if (!t || !t.isTexture || seen.has(t.source || t)) continue
        seen.add(t.source || t)
        limitTexture(t, 0, own)
      }
    }
  })
}

// Клип по имени: точное, по началу, вхождение, затем синонимы набора.
export function findClip(clips, name, deep = true) {
  const n = norm(name)
  if (!n || !clips.length) return null
  const names = clips.map((c) => norm(c.name))
  // Для удара клипы боли не годятся, хотя в их имени есть «hit».
  const ok = n === 'attack' ? (x) => !PAIN.test(x) : () => true
  const by = (w) => {
    let i = names.findIndex((x) => x === w && ok(x))
    if (i < 0) i = names.findIndex((x) => x.startsWith(w) && ok(x))
    if (i < 0) i = names.findIndex((x) => x.includes(w) && ok(x))
    return i < 0 ? null : clips[i]
  }
  const direct = by(n)
  if (direct) return direct
  for (const w of SYN[n] || []) { const c = by(w); if (c) return c }
  return deep && FALL[n] ? findClip(clips, FALL[n], false) : null
}

// Атрибут в Float32Array по 3 (у glTF бывают перемежённые и квантованные).
function floats(attr) {
  const out = new Float32Array(attr.count * 3)
  for (let i = 0; i < attr.count; i++) { out[i * 3] = attr.getX(i); out[i * 3 + 1] = attr.getY(i); out[i * 3 + 2] = attr.getZ(i) }
  return out
}

// Средний цвет полосы картинки (0..1 по высоте), sRGB 0..1; null, если пиксели не прочитать.
export function bandColor(image, from, to) {
  try {
    let data, w, h
    if (image && image.data && image.width && image.height) { data = image.data; w = image.width; h = image.height }
    else {
      const c = document.createElement('canvas'); w = c.width = 64; h = c.height = 32
      const x = c.getContext('2d', { willReadFrequently: true })
      x.drawImage(image, 0, 0, w, h)
      data = x.getImageData(0, 0, w, h).data
    }
    const step = data.length / (w * h)
    const y0 = Math.max(0, Math.floor(from * h)), y1 = Math.min(h, Math.max(y0 + 1, Math.ceil(to * h)))
    let r = 0, g = 0, b = 0, n = 0
    for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * step; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++ }
    const k = data instanceof Float32Array ? 1 : 255
    return n ? { r: r / n / k, g: g / n / k, b: b / n / k } : null
  } catch (_) { return null }
}

// Тон-маппинг ACES рендерера набора (константы three r170, tonemapping_pars_fragment).
export function acesFilmic(c, exposure) {
  const k = exposure / 0.6, r = c[0] * k, g = c[1] * k, b = c[2] * k
  const f = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)
  const x = f(0.59719 * r + 0.35458 * g + 0.04823 * b), y = f(0.076 * r + 0.90834 * g + 0.01566 * b), z = f(0.0284 * r + 0.13383 * g + 0.83777 * b)
  return [1.60475 * x - 0.53108 * y - 0.07367 * z, -0.10208 * x + 1.10813 * y - 0.00605 * z, -0.00327 * x - 0.07276 * y + 1.07602 * z].map((v) => Math.min(1, Math.max(0, v)))
}
// Цвет до тон-маппинга, который на экране станет target (линейный): туман сходится с картинкой.
export function unToneMap(target, exposure) {
  const t = target.map((v) => Math.min(0.985, Math.max(0.002, v)))
  let c = t.slice()
  for (let i = 0; i < 40; i++) {
    const a = acesFilmic(c, exposure)
    c = c.map((v, j) => Math.min(20, Math.max(1e-5, v * Math.pow(t[j] / Math.max(1e-5, a[j]), 0.8))))
  }
  return c
}

// Кость по имени: точно (без приставки вроде mixamorig:), иначе привычные варианты кисти —
// RightHand, hand_r, Hand.R, palm.R (робот) и то же для левой; предплечье — RightForeArm, LowerArm.R.
const HAND = {
  righthand: [/(^|[^a-z])right_?hand$/i, /hand[._]?r$/i, /^r(ight)?[._]?hand/i, /palm\d*[._]?r$/i, /wrist[._]?r$/i],
  lefthand: [/(^|[^a-z])left_?hand$/i, /hand[._]?l$/i, /^l(eft)?[._]?hand/i, /palm\d*[._]?l$/i, /wrist[._]?l$/i],
  rightforearm: [/right_?fore_?arm$/i, /fore_?arm[._]?r$/i, /lower_?arm[._]?r$/i, /elbow[._]?r$/i],
}
export function findBone(root, name) {
  // Загрузчик вырезает «:» из имён узлов: mixamorig:RightHand приходит как mixamorigRightHand.
  const strip = (s) => String(s).toLowerCase().replace(/^.*[:|]/, '').replace(/^mixamorig\d*/, '')
  const want = strip(name)
  const bones = []
  root.traverse((n) => { if (n.isBone) bones.push(n) })
  const clean = (n) => strip(n.name)
  const exact = bones.find((b) => clean(b) === want)
  if (exact) return exact
  for (const re of HAND[want.replace(/[^a-z]/g, '')] || []) { const b = bones.find((x) => re.test(clean(x))); if (b) return b }
  return null
}

// Кисть для hold: кость кисти, а у скелета без кистей (двуногие Ultimate Monsters: рука кончается на LowerArm)
// запястье — пустой узел на конце предплечья. Раньше hold молча вставал на локоть, и ружьё ложилось поперёк руки.
// Длина предплечья: до дочерней кости, иначе как у плеча (смещение предплечья от своего родителя).
const FOREARM = { righthand: [/lower_?arm[._]?r$/i, /fore_?arm[._]?r$/i, /^r(ight)?_?(fore|lower)_?arm/i, /^arm[._]?r(_end)?$/i], lefthand: [/lower_?arm[._]?l$/i, /fore_?arm[._]?l$/i, /^l(eft)?_?(fore|lower)_?arm/i, /^arm[._]?l(_end)?$/i] }
export function handBone(root, name) {
  const found = findBone(root, name)
  if (found) return found
  const side = String(name).toLowerCase().replace(/^.*[:|]/, '').replace(/^mixamorig\d*/, '').replace(/[^a-z]/g, '')
  const list = FOREARM[side]
  if (!list) return null
  const bones = []
  root.traverse((n) => { if (n.isBone) bones.push(n) })
  let arm = null
  for (const re of list) { arm = bones.find((b) => re.test(b.name)); if (arm) break }
  if (!arm) return null
  const old = arm.children.find((c) => c.userData.golemWrist)
  if (old) return old
  const next = arm.children.find((c) => c.isBone)
  const tip = next ? next.position.clone() : new THREE.Vector3(0, arm.position.length() || 0.1, 0)
  const wrist = new THREE.Object3D()
  wrist.name = 'GolemWrist' + (side === 'lefthand' ? 'L' : 'R')
  wrist.userData.golemWrist = true
  wrist.position.copy(tip)
  arm.add(wrist)
  return wrist
}

// SkeletonUtils.clone даёт каждой сетке копии свой Skeleton. У модели из десяти сеток (по сетке на материал, так
// у монстров Quaternius) кости тогда пересчитываются и уходят на видеокарту десять раз за кадр: 60 врагов в кадре
// давали 10 к/с на телефоне (замер 28.11.2026). Сетки с одними и теми же костями делят один скелет.
export function shareSkeletons(root) {
  const seen = []
  let merged = 0
  root.traverse((n) => {
    if (!n.isSkinnedMesh || !n.skeleton) return
    const sk = n.skeleton
    const same = seen.find((x) => x.bones.length === sk.bones.length && x.bones.every((b, i) => b === sk.bones[i]) && x.boneInverses.every((m, i) => m === sk.boneInverses[i] || m.equals(sk.boneInverses[i])))
    if (same) { n.skeleton = same; merged++ } else seen.push(sk)
  })
  return merged
}

// Запас ограничивающей сферы скелетной сетки: её считают один раз в позе привязки, а клип уводит сетку от этой позы
// (выпад, тело лежит во весь рост).
const BOUND_K = 2

// Скелет вне дерева сцены: для толпы (бестиарий зовёт L.gltf.make с { detach: true }). Пока кости лежат в дереве,
// у врага с 43 костями сцена получает 43 узла, и каждый кадр их обходят updateMatrixWorld, обход сцены и проход
// тени; three r170 к тому же пересчитывает скелет дважды за кадр у того, кто даёт тень (счётчик кадра растёт между
// обходом сцены и тенью), и каждый раз шлёт текстуру костей на видеокарту. Замер 28.11.2026, fps, 40 врагов,
// процессор замедлен вчетверо: 14,5 к/с против 23 у прежних фигур.
// Кости переезжают под свой корень вне сцены, сетки встают прямо под модель в режиме 'detached': врага по сцене
// ведёт матрица сетки, а кости считаются только в rig.update() (после шага анимации), и только тогда three
// обновляет их текстуру. Не кость под костью (глаза летучей мыши, рога оленя) остаётся в модели и ходит за костью.
// rig.socket(имя кости) -> узел в модели, который ходит за костью (вещь в руке, насадка).
export function detachRig(inner) {
  inner.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(inner.matrixWorld).invert()
  const skinned = [], tops = []
  inner.traverse((n) => {
    if (n.isSkinnedMesh && n.skeleton) skinned.push(n)
    else if (n.isBone && !(n.parent && n.parent.isBone)) tops.push(n)
  })
  if (!skinned.length || !tops.length) return null
  const root = new THREE.Group()
  root.name = 'GolemRig'
  root.matrixAutoUpdate = false
  // Узел, под которым висела верхняя кость (Armature с масштабом 100 и поворотом): его место относительно модели.
  const proxies = new Map()
  for (const b of tops) {
    const p = b.parent
    let px = proxies.get(p)
    if (!px) { px = new THREE.Object3D(); px.matrixAutoUpdate = false; px.matrix.multiplyMatrices(inv, p.matrixWorld); root.add(px); proxies.set(p, px) }
    px.add(b)
  }
  // Сетка под моделью на месте своей привязки: мир вершины = мир модели × кости × привязка, как и было.
  for (const m of skinned) {
    inner.add(m)
    m.bindMatrix.decompose(m.position, m.quaternion, m.scale)
    m.bindMode = THREE.DetachedBindMode
  }
  const riders = []
  root.traverse((n) => { if (n.isBone) for (const c of n.children) if (!c.isBone) riders.push(c) })
  const follow = riders.map((node) => {
    const bone = node.parent
    node.updateMatrix()
    const local = node.matrix.clone()
    inner.add(node)
    node.matrixAutoUpdate = false
    return { node, bone, local }
  })
  // Скелет пересчитывается, только когда кости сдвинулись: three зовёт update() каждый кадр, у дающих тень дважды.
  let stamp = 1
  const skeletons = [...new Set(skinned.map((m) => m.skeleton))]
  for (const sk of skeletons) {
    let seen = 0
    sk.update = function () { if (seen === stamp) return; seen = stamp; THREE.Skeleton.prototype.update.call(sk) }
  }
  const sockets = new Map()
  const rig = {
    root, skeletons,
    update() {
      root.updateMatrixWorld(true)
      for (const f of follow) { f.node.matrix.multiplyMatrices(f.bone.matrixWorld, f.local); f.node.matrixWorldNeedsUpdate = true }
      stamp++
    },
    socket(name) {
      const bone = findBone(root, String(name).replace(/\./g, ''))
      if (!bone) return null
      let s = sockets.get(bone)
      if (!s) {
        s = new THREE.Object3D()
        s.name = 'GolemSocket' + bone.name
        s.matrixAutoUpdate = false
        s.matrix.copy(bone.matrixWorld)
        inner.add(s)
        follow.push({ node: s, bone, local: new THREE.Matrix4() })
        sockets.set(bone, s)
      }
      return s
    },
  }
  rig.update()
  return rig
}

// Главные цвета вершин сетки (у склеенных моделей бестиария цвета материалов лежат в вершинах): '#hex' по убыванию
// числа вершин. Палитре пиксель-арта нужны они, а не белый цвет материала.
export function vertexColors(geometry, max = 4) {
  const col = geometry && geometry.attributes && geometry.attributes.color
  if (!col) return []
  const count = new Map(), c = new THREE.Color()
  for (let i = 0; i < col.count; i++) {
    const hex = '#' + c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHexString()
    count.set(hex, (count.get(hex) || 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, max).map((x) => x[0])
}

// Масштаб, которым вершины сетки попадают в мир (от него толщина обводки). У скелетной вершины ведут кости:
// мир(кость) × обратная привязки × bindMatrix, а узел сетки ни при чём. У Meshy узел сетки висит под
// Armature 0.01 при сетке в метрах: по узлу обводка героя выходила в 100 раз толще — тёмная туча вместо
// героя в игре (Golem 22.11.2026).
export function meshScale(n) {
  if (n.isSkinnedMesh && n.skeleton && n.skeleton.bones.length) {
    const b = n.skeleton.bones[0]
    b.updateWorldMatrix(true, false)
    const m = new THREE.Matrix4().multiplyMatrices(b.matrixWorld, n.skeleton.boneInverses[0]).multiply(n.bindMatrix)
    const s = m.getMaxScaleOnAxis()
    if (s > 0 && Number.isFinite(s)) return s
  }
  return n.matrixWorld.getMaxScaleOnAxis() || 1
}

// Бег на месте (Golem 21.11.2026): из дорожки положения корня (Hips) убирается ровный уход по x и z от первого
// кадра к последнему; качание внутри шага и подпрыгивание остаются. Смерть и клипы без ухода не трогаются.
// Так же делает сайт (app/utils/golemInPlace.ts) в студии и предпросмотре.
export function rootBoneName(root) {
  let found = null
  root.traverse((n) => { if (!found && n.isBone && !(n.parent && n.parent.isBone)) found = n.name })
  return found
}
export function inPlaceClip(clip, rootName) {
  if (/die|death|dead|fall/i.test(clip.name)) return false
  const track = (rootName && clip.tracks.find((t) => t.name === rootName + '.position'))
    || clip.tracks.find((t) => /(^|[^a-z])(hips|pelvis)[^.]*\.position$/i.test(t.name) || /hips\.position$/i.test(t.name))
  if (!track) return false
  const n = track.times.length, v = track.values
  if (n < 2 || v.length !== n * 3) return false
  const dx = v[(n - 1) * 3] - v[0], dz = v[(n - 1) * 3 + 2] - v[2]
  if (Math.hypot(dx, dz) < 1e-6) return false
  const t0 = track.times[0], span = track.times[n - 1] - t0 || 1
  for (let i = 0; i < n; i++) { const k = (track.times[i] - t0) / span; v[i * 3] -= dx * k; v[i * 3 + 2] -= dz * k }
  return true
}

// hold(item, { aim: 'LeftHand' }): вещь в кисти смотрит на вторую кисть, если та рядом (ружьё, молот двумя
// руками, хват на 28% длины от приклада), иначе продолжает предплечье (хват посередине). Верх вещи к небу.
// Каждый кадр, после анимации. Так же держит студия модели сайта (app/utils/golemHold.ts, Дима 21.11.2026).
// Вещь: длинная ось — ствол, дуло — её конец +x (flip: true — другой конец); размер вещи не меняется.
const AIM_IN = 0.4, AIM_OUT = 0.5, AIM_GRIP = 0.28
// Прошлая вещь с прицелом уходит из руки вместе со своим шагом кадра (новый hold любого вида).
function dropAim(obj, tick) {
  if (obj.userData.holdPivot) obj.userData.holdPivot.removeFromParent()
  const i = tick.indexOf(obj.userData.holdTick)
  if (i >= 0) tick.splice(i, 1)
  obj.userData.holdPivot = null
  obj.userData.holdTick = null
}
// Вещь в обёртке: центр в начале, длинная ось по +x (ствол, дуло на +x; flip — другой конец), length —
// длина по длинной оси в единицах сцены, как рост героя (мушкет ≈ 0,65 роста). Обёртку ставит вызывающий.
function wrapHeld(item, ho) {
  if (item.parent) item.parent.remove(item)
  item.position.set(0, 0, 0)
  item.rotation.set(0, 0, 0)
  item.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(item)
  const size = box.getSize(new THREE.Vector3())
  const ax = size.y > size.x && size.y >= size.z ? 1 : size.z > size.x ? 2 : 0
  let length = [size.x, size.y, size.z][ax] || 1
  if (ho.length > 0) {
    item.scale.multiplyScalar(ho.length / length)
    item.updateMatrixWorld(true)
    box.setFromObject(item)
    length = ho.length
  }
  item.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1)
  const align = new THREE.Group()
  if (ax === 1) align.rotation.z = -Math.PI / 2
  if (ax === 2) align.rotation.y = Math.PI / 2
  align.add(item)
  const turn = new THREE.Group()
  if (ho.flip) turn.rotation.y = Math.PI
  turn.add(align)
  const pivot = new THREE.Group()
  pivot.add(turn)
  return { pivot, length }
}

// hold(item, { gun: 'runShoot', length, flip }): огнестрел намертво в кисти, как «сокет» в играх (Дима 21.11.2026:
// прицел на вторую кисть клал мушкет поперёк груди). Положение считается один раз по кадру клипа стрельбы: ствол
// вперёд по лицу героя, ровно, верх к небу, хват на 28% от приклада; дальше вещь просто едет с костью. Проверено
// на герое v3: ствол вперёд на всём Run_and_Shoot с разбросом до 2°, в покое мушкет висит дулом вниз. Студия
// модели сайта держит так же (app/utils/golemStudioView.ts).
const GUN_AT = 0.35

// Поза клипа в доле frac (без клипа — нынешняя поза), fn считает по ней, поза возвращается назад.
function withPose(obj, inner, clip, frac, fn) {
  const saved = []
  inner.traverse((n) => { if (n.isBone) saved.push([n, n.position.clone(), n.quaternion.clone(), n.scale.clone()]) })
  const mx = clip ? new THREE.AnimationMixer(inner) : null
  if (mx) { mx.clipAction(clip).play(); mx.setTime(clip.duration * frac) }
  obj.updateMatrixWorld(true)
  try { return fn() } finally {
    if (mx) { mx.stopAllAction(); mx.uncacheRoot(inner) }
    for (const [n, p, q, s] of saved) { n.position.copy(p); n.quaternion.copy(q); n.scale.copy(s) }
    obj.updateMatrixWorld(true)
  }
}
// Лицо героя в мире, ровно по земле.
function faceOf(obj, holder) {
  const f = new THREE.Vector3(0, 0, 1).applyEuler(holder.rotation).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()))
  f.y = 0
  return f.lengthSq() < 1e-9 ? f.set(0, 0, 1) : f.normalize()
}
// Крепление вещи в осях кости в нынешней позе: вещь смотрит по dir (мир), верх к небу (у отвесной — к лицу),
// хват grip от приклада. Масштаб возмещает масштаб кости (Meshy: Armature 0.01).
function socketHere(obj, holder, bone, dir, grip, length) {
  const bw = bone.getWorldScale(new THREE.Vector3()).x || 1
  const ow = obj.getWorldScale(new THREE.Vector3()).x || 1
  const bqi = bone.getWorldQuaternion(new THREE.Quaternion()).invert()
  const sky = new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3().crossVectors(dir, Math.abs(dir.dot(sky)) > 0.92 ? faceOf(obj, holder) : sky).normalize()
  const up = new THREE.Vector3().crossVectors(side, dir)
  const wq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, up, side))
  const off = dir.clone().multiplyScalar((0.5 - grip) * length * ow)
  return { q: bqi.clone().multiply(wq), p: off.applyQuaternion(bqi).divideScalar(bw), s: ow / bw }
}
function mount(obj, bone, pivot, sock) {
  pivot.quaternion.copy(sock.q)
  pivot.position.copy(sock.p)
  pivot.scale.setScalar(sock.s)
  bone.add(pivot)
  obj.userData.holdPivot = pivot
}

function holdGun(obj, inner, holder, bone, item, ho, clips) {
  const clip = findClip(clips, ho.gun)
  if (!clip) console.warn('[golem-kit] hold: no clip ' + ho.gun + ', placing the weapon by the idle pose')
  const { pivot, length } = wrapHeld(item, ho)
  const sock = withPose(obj, inner, clip, GUN_AT, () => socketHere(obj, holder, bone, faceOf(obj, holder), AIM_GRIP, length))
  mount(obj, bone, pivot, sock)
  return item
}

// hold(item, { melee: 'smash', length, flip }): холодное (молот, топор, меч) — два крепления, как в играх
// (Golem 21.11.2026, босс с молотом). Удар: по кадру клипа удара, где кисти ближе всего (обе на рукояти);
// правая кисть ближе к бойку, левая у конца рукояти (так в Heavy_Hammer_Swing Meshy: проверено кадрами),
// боёк смотрит от левой кисти к правой и дальше; вещь едет с кистью — замах из-за спины и удар в землю
// перед героем. В остальное время (покой, ходьба): в опущенной руке, бойком вниз и вперёд, хват у конца
// рукояти. Пока играет клип удара — крепление удара, иначе второе; между ними плавно. melee: true — без клипа
// удара, только второе. Боёк — конец +x вещи (flip: true — другой; SAM-3 кладёт его как придётся).
// Хват в ударе: обе кисти у конца рукояти (Golem 22.11.2026: при хвате у бойка рукоять торчала за спину на
// два метра, а боёк замирал на высоте кисти и не доставал земли).
const MELEE_GRIP = 0.15
function holdMelee(obj, inner, holder, bone, item, ho, clips, tick) {
  const strikeClip = typeof ho.melee === 'string' ? findClip(clips, ho.melee) : null
  if (typeof ho.melee === 'string' && !strikeClip) console.warn('[golem-kit] hold: no clip ' + ho.melee + ', holding the weapon in the lowered hand')
  const left = handBone(inner, ho.aim || 'LeftHand')
  const { pivot, length } = wrapHeld(item, ho)
  const v = new THREE.Vector3(), w = new THREE.Vector3()
  let strike = null
  if (strikeClip && left) {
    let best = 0.1, gap = Infinity
    for (let i = 0; i < 24; i++) {
      const g = withPose(obj, inner, strikeClip, i / 24, () => bone.getWorldPosition(v).distanceTo(left.getWorldPosition(w)))
      if (g < gap) { gap = g; best = i / 24 }
    }
    // Боёк от левой кисти к правой; кисти вместе у конца рукояти (MELEE_GRIP от него), боёк далеко впереди.
    strike = withPose(obj, inner, strikeClip, best, () => {
      const hand = bone.getWorldPosition(new THREE.Vector3())
      return socketHere(obj, holder, bone, hand.clone().sub(left.getWorldPosition(new THREE.Vector3())).normalize(), MELEE_GRIP, length)
    })
  }
  const carry = withPose(obj, inner, findClip(clips, 'idle'), 0.3, () =>
    socketHere(obj, holder, bone, new THREE.Vector3(0, -1, 0).addScaledVector(faceOf(obj, holder), 0.8).normalize(), 0.12, length))
  mount(obj, bone, pivot, carry)
  const step = (dt) => {
    if (obj.userData.holdPivot !== pivot) return
    const want = strike && obj.userData.clip === strikeClip.name ? strike : carry
    const k = 1 - Math.exp(-(dt || 1 / 60) * 14)
    pivot.quaternion.slerp(want.q, k)
    pivot.position.lerp(want.p, k)
  }
  obj.userData.holdTick = step
  tick.push(step)
  return item
}

function holdAim(obj, inner, holder, bone, item, ho, tick, height) {
  const other = handBone(inner, ho.aim)
  // У кисти-запястья (скелет без кисти) локоть — сама кость предплечья.
  const elbow = bone.userData.golemWrist ? bone.parent : findBone(inner, ho.elbow || 'RightForeArm')
  const { pivot, length } = wrapHeld(item, ho)
  obj.add(pivot)
  obj.userData.holdPivot = pivot
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const dir = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), hint = new THREE.Vector3(), m = new THREE.Matrix4()
  const sky = new THREE.Vector3(0, 1, 0)
  const face = new THREE.Vector3(0, 0, 1).applyEuler(holder.rotation)
  let two = false
  const step = () => {
    if (obj.userData.holdPivot !== pivot) return
    obj.updateMatrixWorld(true)
    const hand = obj.worldToLocal(bone.getWorldPosition(v[0]))
    const left = other ? obj.worldToLocal(other.getWorldPosition(v[1])) : null
    const gap = left ? hand.distanceTo(left) : Infinity
    two = gap < height * (two ? AIM_OUT : AIM_IN)
    if (two) dir.subVectors(left, hand)
    else if (elbow) dir.subVectors(hand, obj.worldToLocal(elbow.getWorldPosition(v[2])))
    else dir.set(0, -1, 0)
    if (dir.lengthSq() < 1e-12) dir.set(0, -1, 0)
    dir.normalize()
    // Опорный верх: к небу, у почти отвесной вещи плавно к лицу героя (как golemHoldFace студии).
    const t = Math.min(1, Math.max(0, (Math.abs(dir.dot(sky)) - 0.8) / 0.17)), k = t * t * (3 - 2 * t)
    hint.copy(sky).multiplyScalar(1 - k).addScaledVector(face, k)
    side.crossVectors(dir, hint).normalize()
    up.crossVectors(side, dir)
    m.makeBasis(dir, up, side)
    pivot.quaternion.setFromRotationMatrix(m)
    pivot.position.copy(hand).addScaledVector(dir, (0.5 - (two ? AIM_GRIP : 0.5)) * length)
  }
  obj.userData.holdTick = step
  tick.push(step)
  step()
  return item
}

// env от look3d.js: animated (Set для цикла), place(obj, o), blob(size), shadows, sky, land, stars, clouds, pass, parts.
export function makeGltf(L, env) {
  const look = L.look
  const cache = new Map()
  const hullCache = new Map()
  const warned = new Set()
  let loader = null

  // Материал глубины скелетных сеток (проход тени), один на сцену: как у three, но только для сеток со скелетом.
  let depthMat = null
  const skinDepth = () => depthMat || (depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }))

  const hullOf = (base, width) => {
    const key = base.uuid + ':' + width.toFixed(5)
    let m = hullCache.get(key)
    if (!m) { m = hullMaterial('#' + base.color.getHexString(), width); hullCache.set(key, m) }
    return m
  }

  function styled(src, mats, colors) {
    if (Array.isArray(src)) return src.map((m) => styled(m, mats, colors))
    if (mats.has(src)) return mats.get(src)
    const color = src.color ? '#' + src.color.getHexString() : '#ffffff'
    colors.add(color)
    const m = styleMaterial(look, color)
    for (const k of ['map', 'alphaMap', 'aoMap', 'emissiveMap']) if (src[k] && k in m) m[k] = src[k]
    if (src.normalMap && look.mat !== 'toon' && 'normalMap' in m) m.normalMap = src.normalMap
    if (src.emissive && m.emissive) { m.emissive.copy(src.emissive); m.emissiveIntensity = src.emissiveIntensity === undefined ? 1 : src.emissiveIntensity }
    m.transparent = !!src.transparent; m.opacity = src.opacity === undefined ? 1 : src.opacity
    m.alphaTest = src.alphaTest || 0; m.side = src.side; m.vertexColors = !!src.vertexColors
    m.name = src.name
    mats.set(src, m)
    return m
  }

  // Шаблон модели: материалы стиля, нормали обводки, размеры. Один раз на путь.
  async function template(path, o) {
    if (!loader) loader = held(gltfModule().then((m) => new m.GLTFLoader().setMeshoptDecoder(lazyMeshopt)))
    const ld = await loader
    const gltf = await (path && path.scene ? Promise.resolve(path) : held(ld.loadAsync(path)))
    const root = gltf.scene || gltf.scenes[0]
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root, true)
    const size = box.getSize(new THREE.Vector3())
    if (!(size.y > 0)) throw new Error('empty model')
    let skinned = false
    const mats = new Map(), colors = new Set(), vcolors = new Set()
    root.traverse((n) => {
      if (!n.isMesh) return
      if (n.isSkinnedMesh) skinned = true
      n.userData.relScale = meshScale(n)
      // { palette: true }: цвета простых сеток сводятся в клетки палитры мира (look3d-palette.js), сетка на общем материале
      // мира. Только по просьбе: материал общий, и игра, красящая материал модели, перекрасила бы весь мир.
      if (o.style !== false && !(env.parts.cells && o.palette === true && foldMesh(n, env.parts.cells, env.parts.material))) n.material = styled(n.material, mats, colors)
      const g = n.geometry
      if (!g.attributes.normal) g.computeVertexNormals()
      if (env.parts.hull && !g.attributes.onrm) g.setAttribute('onrm', smoothNormals(floats(g.attributes.position), floats(g.attributes.normal)))
      // Цвета в вершинах (склеенные модели бестиария): палитре пиксель-арта нужны они, материал там белый.
      if (env.pass && [].concat(n.material).some((m) => m && m.vertexColors)) for (const c of vertexColors(g, 4)) vcolors.add(c)
    })
    limitModel(root, !(path && path.scene))
    // { palette: false }: цвета в палитру добавит сам вызывающий (бестиарий: после перекраски, цвета темы).
    if (env.pass && o.palette !== false && globalThis.Golem && Golem.looks.ramp) {
      const list = vcolors.size ? [...vcolors, ...[...colors].filter((c) => c !== '#ffffff')] : [...colors]
      for (const c of list.slice(0, 4)) env.pass.addColors(Golem.looks.ramp(c, 3))
    }
    // Бег на месте: клипы Meshy уводят бёдра вперёд (Run_and_Shoot на 1,25 м за 0,7 с), герой дёргался бы.
    const clips = gltf.animations || []
    const rootBone = rootBoneName(root)
    for (const c of clips) inPlaceClip(c, rootBone)
    // Границы скелетных сеток один раз на шаблон, в позе привязки с запасом: копии берут их готовыми. Без этого
    // каждая копия в первом кадре сама обходит все вершины с костями (отсечение по видимости и рамка для числа
    // урона): рывок на каждого нового врага. bounds: те же границы в осях модели, для копий со скелетом вне сцены.
    const bounds = [], bones = new Set()
    if (skinned) {
      const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert(), rel = new THREE.Matrix4()
      root.traverse((n) => {
        if (n.isBone) bones.add(n.name)
        if (!n.isSkinnedMesh) return
        n.computeBoundingBox()
        n.boundingSphere = n.boundingBox.getBoundingSphere(new THREE.Sphere())
        n.boundingSphere.radius *= BOUND_K
        rel.multiplyMatrices(rootInv, n.matrixWorld)
        bounds.push({ sphere: n.boundingSphere.clone().applyMatrix4(rel), box: n.boundingBox.clone().applyMatrix4(rel) })
      })
    }
    return {
      root, clips, skinned, box, size, bounds,
      // Скелет можно вынести из дерева сцены (detachRig), если клипы ведут только кости.
      detachable: skinned && clips.every((c) => c.tracks.every((tr) => bones.has(tr.name.slice(0, tr.name.lastIndexOf('.'))))),
      center: box.getCenter(new THREE.Vector3()),
      clone: skinned ? (await held(skeletonModule())).clone : (r) => r.clone(true),
      shadow: new Map(),
    }
  }

  // Неподвижная модель в атласе теней: одна группа на путь и поворот, места по копиям.
  function shadowGroup(t, rot) {
    const key = rot.toFixed(4)
    if (t.shadow.has(key)) return t.shadow.get(key)
    let rec = null
    try {
      const pos = [], v = new THREE.Vector3(), turn = new THREE.Matrix4().makeRotationY(rot)
      t.root.traverse((n) => {
        if (!n.isMesh) return
        const g = n.geometry, idx = g.index, count = idx ? idx.count : g.attributes.position.count
        for (let i = 0; i < count; i++) {
          n.getVertexPosition(idx ? idx.getX(i) : i, v)
          v.applyMatrix4(n.matrixWorld).sub(t.center).setY(v.y + t.center.y - t.box.min.y).applyMatrix4(turn)
          pos.push(v.x, v.y, v.z)
        }
      })
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.computeBoundingSphere()
      const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), SLOTS)
      im.castShadow = true
      im.count = 0
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      const zero = new THREE.Matrix4().makeScale(0, 0, 0)
      for (let i = 0; i < SLOTS; i++) im.setMatrixAt(i, zero)
      const ok = env.shadows && env.shadows.mode !== 'real' && env.shadows.add([{ im }])
      if (ok) rec = { im, free: [], used: 0, zero }
    } catch (e) { console.warn('[golem-kit] L.gltf: the silhouette shadow failed to build', e) }
    t.shadow.set(key, rec)
    return rec
  }

  function attachHulls(inner, width) {
    const list = []
    inner.traverse((n) => { if (n.isMesh && !n.userData.hull) list.push(n) })
    for (const n of list) {
      const scale = (n.userData.relScale || 1) * inner.scale.x
      const mats = [].concat(n.material).map(() => hullOf(env.parts.hullChar || env.parts.hull, width / scale))
      const mat = mats.length > 1 ? mats : mats[0]
      let h
      if (n.isSkinnedMesh) {
        h = new THREE.SkinnedMesh(n.geometry, mat)
        h.bind(n.skeleton, n.bindMatrix)
        // Скелет вне сцены (detachRig): обводка в том же режиме, с теми же готовыми границами.
        h.bindMode = n.bindMode
        if (n.boundingSphere) h.boundingSphere = n.boundingSphere.clone()
        if (n.boundingBox) h.boundingBox = n.boundingBox.clone()
      } else h = new THREE.Mesh(n.geometry, mat)
      h.userData.hull = true
      h.castShadow = false
      h.raycast = () => {}
      n.add(h)
    }
  }

  function animate(obj, t, inner, alias) {
    const mixer = new THREE.AnimationMixer(inner)
    let loop = null, current = null, once = null
    obj.mixer = mixer
    obj.clips = t.clips.map((c) => c.name)
    // play('run') постоянно; attack hit die jump cheer один раз поверх, потом назад (die остаётся).
    obj.play = (name, o = {}) => {
      // Запасной клип модели ({ clips: { walk: { as: 'Idle', speed: 1.4 } } }): у летуна шаг — это полёт на месте быстрее.
      const sub = alias && alias[norm(name)]
      const clip = sub ? findClip(t.clips, sub.as) : findClip(t.clips, name)
      if (!clip) {
        if (!warned.has(name)) { warned.add(name); console.warn('[golem-kit] L.gltf: no animation ' + name + ', available: ' + obj.clips.join(', ')) }
        return null
      }
      // Какой клип играет: по нему hold({ melee }) выбирает крепление вещи (удар или в опущенной руке).
      obj.userData.clip = clip.name
      const fade = o.fade === undefined ? 0.2 : o.fade
      const a = mixer.clipAction(clip)
      a.timeScale = (o.speed || 1) * (sub && sub.speed > 0 ? sub.speed : 1)
      const role = roleOf(name)
      const single = o.once !== undefined ? !!o.once : ONCE.has(role)
      if (single) {
        a.reset().setLoop(THREE.LoopOnce, 1)
        a.clampWhenFinished = true
        if (current && current !== a) current.crossFadeTo(a, fade, false)
        a.play()
        once = { a, back: role === 'die' ? null : loop }
        current = a
        return a
      }
      if (current === a && a.isRunning()) return a
      a.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveWeight(1).play()
      if (current && current !== a) current.crossFadeTo(a, fade, false)
      current = loop = a
      once = null
      return a
    }
    obj.stop = (fade = 0.2) => { if (current) current.fadeOut(fade); current = loop = once = null; obj.userData.clip = null }
    mixer.addEventListener('finished', (e) => {
      if (!once || e.action !== once.a) return
      const back = once.back
      once = null
      if (back) { back.reset().setEffectiveWeight(1).play(); current.crossFadeTo(back, 0.2, false); current = back; obj.userData.clip = back.getClip().name }
    })
    return mixer
  }

  // Персонаж набора на месте модели, которая не загрузилась.
  function fallback(path, o, err) {
    console.error('[golem-kit] L.gltf: failed to load model ' + path + ': ' + (err && err.message ? err.message : err))
    const h = L.character({ color: '#9aa4b2', scale: (o.height || HERO_HEIGHT) / HERO_HEIGHT, add: o.add, at: o.at })
    h.clips = []
    h.stop = () => h.play('idle')
    h.failed = true
    return h
  }

  const keyOf = (path) => (typeof path === 'string' ? path : (path && path.scene && path.scene.uuid) || String(path))
  // Готовые шаблоны: из них make() собирает копию сразу, без ожидания (бестиарий ставит врагов посреди боя).
  const ready = new Map()
  function templateOf(path, o) {
    const key = keyOf(path)
    if (!cache.has(key)) cache.set(key, template(path, o).then((t) => { ready.set(key, t); return t }))
    return cache.get(key)
  }
  // preload(path) -> Promise<boolean>: файл загружен и разобран; false — не загрузился (в консоли причина).
  function preload(path, o = {}) {
    const key = keyOf(path)
    return templateOf(path, o).then(() => true, (e) => { cache.delete(key); console.error('[golem-kit] L.gltf: failed to load model ' + key + ': ' + (e && e.message ? e.message : e)); return false })
  }
  // make(path, o): копия уже загруженной модели сразу; null, если её ещё нет в кэше.
  function make(path, o = {}) {
    const key = keyOf(path), t = ready.get(key)
    return t ? build(t, key, o) : null
  }
  async function load(path, o = {}) {
    const key = keyOf(path)
    let t
    try { t = await templateOf(path, o) } catch (e) { cache.delete(key); return fallback(key, o, e) }
    return build(t, key, o)
  }
  function build(t, key, o) {
    const hy = t.size.y
    const want = o.height || (hy >= SANE[0] && hy <= SANE[1] ? hy : HERO_HEIGHT)
    const s = want / hy
    const rot = Math.PI + (o.rotY || 0)
    const inner = t.clone(t.root)
    const skins = []
    if (t.skinned) { shareSkeletons(inner); inner.traverse((n) => { if (n.isSkinnedMesh) skins.push(n) }) }
    // Толпа ({ detach: true }, бестиарий): скелет вне дерева сцены; у остальных моделей кости в сцене, как раньше.
    const rig = t.skinned && o.detach && t.detachable ? detachRig(inner) : null
    skins.forEach((m, i) => {
      // Свой материал глубины у скелетных сеток: общий материал тени three иначе переключается «скелет / не скелет»
      // на каждой такой сетке и заново подбирает программу. Вырезанные по альфе сетки three ведёт сам.
      if (![].concat(m.material).some((x) => x && x.alphaTest > 0)) m.customDepthMaterial = skinDepth()
      const b = rig && t.bounds[i]
      if (!b) return
      const back = new THREE.Matrix4().copy(m.bindMatrix).invert()
      m.boundingSphere = b.sphere.clone().applyMatrix4(back)
      m.boundingBox = b.box.clone().applyMatrix4(back)
    })
    inner.scale.setScalar(s)
    inner.position.set(-t.center.x * s, -t.box.min.y * s + (o.lift > 0 ? o.lift : 0), -t.center.z * s)
    const holder = new THREE.Group()
    holder.rotation.y = rot
    holder.add(inner)
    const obj = new THREE.Group()
    obj.add(holder)
    obj.model = inner
    // Скелет вне сцены (detachRig) или null: rig.socket(имя кости) даёт узел, который ходит за костью.
    obj.rig = rig
    obj.ground = 0
    obj.userData.kind = 'gltf'
    obj.userData.path = key
    // Клипы модели (общие у копий): по ним бестиарий строит своё дерево анимации.
    obj.animations = t.clips
    const moving = t.clips.length > 0
    if (env.parts.hull && o.outline !== false) attachHulls(inner, (moving ? (env.parts.hullChar || env.parts.hull) : env.parts.hull).userData.width)
    const meshes = []
    inner.traverse((n) => { if (n.isMesh && !n.userData.hull) meshes.push(n) })
    const tick = []
    if (moving) {
      // Скелет вне сцены: клипы ищут кости под его корнем, после шага анимации кости пересчитываются тут же.
      const mixer = animate(obj, t, rig ? rig.root : inner, o.clips)
      tick.push(rig ? (dt) => { mixer.update(dt); rig.update() } : (dt) => mixer.update(dt))
      if (o.shadow !== false) {
        meshes.forEach((m) => { m.castShadow = true })
        const fp = Math.max(t.size.x, t.size.z) * s
        const b = env.blob(Math.max(0.3, (fp * 1.15) / 1.3))
        const base = b.scale.x
        obj.add(b)
        tick.push(() => {
          const hgt = Math.max(0, obj.position.y - (obj.ground || 0))
          b.position.y = -hgt / (obj.scale.y || 1) + 0.03
          b.scale.setScalar(base / (1 + hgt * 0.5))
        })
      }
    } else {
      obj.clips = []
      obj.play = () => null
      obj.stop = () => {}
      const g = o.shadow === false ? null : shadowGroup(t, rot)
      let slot = -1
      if (g) slot = g.free.length ? g.free.pop() : g.used < SLOTS ? g.used++ : -1
      if (slot >= 0) {
        const m4 = new THREE.Matrix4(), last = new THREE.Matrix4(), sm = new THREE.Matrix4().makeScale(s, s, s)
        g.im.count = Math.max(g.im.count, slot + 1)
        tick.push(() => {
          obj.updateWorldMatrix(true, false)
          m4.multiplyMatrices(obj.matrixWorld, sm)
          if (!m4.equals(last)) { last.copy(m4); g.im.setMatrixAt(slot, m4); g.im.instanceMatrix.needsUpdate = true }
        })
        obj.addEventListener('removed', () => { if (slot < 0) return; g.im.setMatrixAt(slot, g.zero); g.im.instanceMatrix.needsUpdate = true; g.free.push(slot); slot = -1; tick.length = 0 })
      } else meshes.forEach((m) => { m.castShadow = o.shadow !== false })
    }
    obj.userData.tick = (dt) => { for (const f of tick) f(dt) }
    // hold(item, { bone, at, rot }): вещь в руке, ходит за костью (Дима 20.11.2026: оружие отдельной
    // моделью, иначе авторигинг впаивает длинный мушкет в ногу, и он тянется «змеёй»). Размер вещи
    // сохраняется: кости часто лежат под узлом с масштабом (Meshy: Armature 0.01), его возмещаем.
    obj.hold = (item, ho = {}) => {
      // Скелет вне сцены: вещь встаёт на узел, который ходит за костью; хваты с прицелом считают позы по костям сцены.
      if (rig && (ho.gun || ho.melee || ho.aim)) { console.warn('[golem-kit] hold: gun, melee and aim need a model made without { detach }'); return null }
      const bone = rig ? rig.socket(ho.bone || 'RightHand') : handBone(inner, ho.bone || 'RightHand')
      if (!bone) { console.warn('[golem-kit] hold: no bone ' + (ho.bone || 'RightHand')); return null }
      dropAim(obj, tick)
      if (ho.gun) return holdGun(obj, inner, holder, bone, item, ho, t.clips)
      if (ho.melee) return holdMelee(obj, inner, holder, bone, item, ho, t.clips, tick)
      if (ho.aim) return holdAim(obj, inner, holder, bone, item, ho, tick, want)
      obj.updateMatrixWorld(true)
      const bw = bone.getWorldScale(new THREE.Vector3()).x || 1
      const ow = obj.getWorldScale(new THREE.Vector3()).x || 1
      const k = ow / bw
      if (item.parent) item.parent.remove(item)
      item.position.set(0, 0, 0).fromArray((ho.at || [0, 0, 0]).map((v) => v * k))
      item.rotation.set(...(ho.rot || [0, 0, 0]))
      item.scale.multiplyScalar(k)
      bone.add(item)
      return item
    }
    // Цикл набора отпускает объекты без родителя; вернули в сцену — снова в цикле.
    obj.addEventListener('added', () => env.animated.add(obj))
    env.animated.add(obj)
    return env.place(obj, o)
  }

  // Небо-панорама 2:1 (эквидистантная): небо и дальний фон, туман цвета её горизонта.
  async function sky(src, o = {}) {
    const tex = src && src.isTexture ? src : await new THREE.TextureLoader().loadAsync(src)
    limitTexture(tex, 2048, !(src && src.isTexture))
    tex.colorSpace = THREE.SRGBColorSpace
    // Изнутри сферы картинка зеркальная: отражаем по u обратно.
    tex.wrapS = THREE.RepeatWrapping
    tex.repeat.x = -1
    tex.needsUpdate = true
    const mesh = env.sky
    const old = mesh.material
    // Картинка как есть (без тон-маппинга): небо такое, каким его нарисовали.
    mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false })
    if (old && old.dispose) old.dispose()
    if (!mesh.userData.panorama) { mesh.geometry.dispose(); mesh.geometry = new THREE.SphereGeometry(10, 64, 32) }
    mesh.userData.panorama = true
    // Панорама на сфере радиуса 10, а не на дальней плоскости: рисуется первой, как фон (небо
    // набора, look3d-sky.js, наоборот последнее из непрозрачного).
    mesh.renderOrder = -10
    // Середина картинки впереди (-z), как у раннера набора.
    mesh.rotation.y = Math.PI / 2 + (o.rotate || 0)
    // Звёзды и облака набора поверх картинки лишние (облака снизу серые): прячем, { stars, clouds } оставляет.
    if (env.stars) env.stars.visible = !!o.stars
    if (env.clouds) for (const gr of env.clouds.groups) { gr.im.visible = !!o.clouds; if (gr.hull) gr.hull.visible = !!o.clouds }
    if (env.land && env.land.backdrop) env.land.backdrop.visible = !!o.backdrop
    const hz = bandColor(tex.image, 0.47, 0.53)
    if (hz && o.fog !== false) {
      // Туман проходит тон-маппинг, небо нет: цвет тумана подбираем так, чтобы на экране он
      // совпал с горизонтом панорамы, и дальняя земля уходила в картинку без шва.
      const c = new THREE.Color().setRGB(hz.r, hz.g, hz.b, THREE.SRGBColorSpace)
      const r = L.renderer
      if (r && r.toneMapping === THREE.ACESFilmicToneMapping) c.fromArray(unToneMap([c.r, c.g, c.b], r.toneMappingExposure))
      if (L.scene.fog) L.scene.fog.color.copy(c)
      L.scene.background = c.clone()
    }
    const top = bandColor(tex.image, 0.12, 0.35)
    if (top && L.hemi && o.light !== false) L.hemi.color.lerp(new THREE.Color().setRGB(top.r, top.g, top.b, THREE.SRGBColorSpace), 0.35)
    return { texture: tex, horizon: hz }
  }

  // Карты игры на материал стиля (assets/textures/<имя>_basecolor.jpg и _normal.png): цвет и
  // рельеф, повтор repeat (число или [u, v]). Картинки грузятся в фоне, материал годен сразу.
  // Не загрузилась карта: console.error, материал остаётся без неё.
  const texCache = new Map()
  function texOf(src, srgb, rep) {
    const key = src + (srgb ? '|c' : '|n')
    let base = texCache.get(key)
    if (!base) {
      base = new THREE.TextureLoader().loadAsync(src).then((t) => {
        limitTexture(t, 0, true)
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 4
        return t
      })
      texCache.set(key, base)
    }
    // Свой повтор у каждого материала: копия делит картинку с остальными.
    return base.then((t) => { const c = t.clone(); c.repeat.set(rep[0], rep[1]); c.needsUpdate = true; return c })
  }
  function textured(m, o = {}) {
    const r = Array.isArray(o.repeat) ? o.repeat : [o.repeat || 1, o.repeat || 1]
    const rep = [Number(r[0]) || 1, Number(r[1] === undefined ? r[0] : r[1]) || 1]
    if (o.map) texOf(o.map, true, rep).then((t) => { m.map = t; m.needsUpdate = true }).catch((e) => console.error('[golem-kit] L.mat map', o.map, e))
    if (o.normal && m.normalScale) {
      texOf(o.normal, false, rep).then((t) => { m.normalMap = t; m.normalScale.set(o.bump || 1, o.bump || 1); m.needsUpdate = true })
        .catch((e) => console.error('[golem-kit] L.mat normal', o.normal, e))
    }
    return m
  }

  return { load, preload, make, has: (path) => ready.has(keyOf(path)), sky, findClip, textured }
}
