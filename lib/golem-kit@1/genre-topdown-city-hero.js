/*
 * genre-topdown-city-hero.js: герой-модель города с камерой из-за спины (человек Human бестиария, его ставит
 * genre-topdown-view.js). Три правки поверх модели (Дима 28.11.2026: «стоит сутуло, пистолета в руке не видно,
 * силуэта сквозь машины нет»):
 *   1. Стойка. Клип Idle набора — полуприсед (колени согнуты на ~30°, спина и шея вперёд), Walk и Run тоже с наклоном.
 *      После шага анимации кости спины, шеи и ног подтягиваются к позе покоя модели (она прямая) на долю STRAIGHT:
 *      в покое сильнее, на ходу слабее (шаг остаётся шагом); ступни не уходят в землю — таз поднимается на столько же.
 *      Гибель и разовые клипы не трогаются.
 *   2. Ствол в руке: модель Quaternius (golem-models@1/guns, подбор genre-guns.js по оружию темы: пистолет, автомат,
 *      дробовик...) у кисти hand_r. Место — по кости кисти, направление — по взгляду героя (дуло вперёд и чуть вниз,
 *      пистолет ниже, длинный ствол у бедра), поперёк руки он не встаёт. Модели ствола нет (лук, своя модель темы,
 *      gguns=0) — без ствола, как раньше.
 *   3. Силуэт: скелетная сетка героя и ствол получают двойника, который рисуется только там, где героя закрыли
 *      (машина, мелочь, дом), как silhouette() у фигуры. На телефоне без него (вызовы), как раньше.
 *
 *   const R = cityHero(L, T, { xray: '#hex' | null })
 *   R.sync(hero, weapon, dead)   // каждый кадр после hero.play: hero — обёртка бестиария, weapon — оружие темы
 */
import * as THREE from 'three'
import { gunFor, gunMode } from './genre-guns.js'
import { gunsOf } from './look3d-guns.js'

// Доля пути к позе покоя: idle — стоит, move — шаг и бег.
export const STRAIGHT = {
  idle: { pelvis: 0.6, spine: 0.75, neck: 0.65, legs: 0.7 },
  move: { pelvis: 0.4, spine: 0.55, neck: 0.5, legs: 0.35 },
}
const GROUPS = { pelvis: ['pelvis'], spine: ['spine_01', 'spine_02', 'spine_03'], neck: ['neck_01', 'Head'], legs: ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] }
// Ствол у кисти по хвату модели (look3d-guns HOLDS): pitch — дуло вниз (рад) стоя и на ходу, up/fwd — опорная точка
// ствола (ось над рукоятью) от кисти, метры; size — масштаб модели. Пистолет ниже и ближе, длинный ствол у бедра.
export const HAND_HOLDS = {
  pistol: { pitch: [0.55, 0.4], up: 0.06, fwd: 0.04, size: 0.78 },
  sawed: { pitch: [0.45, 0.32], up: 0.06, fwd: 0.04, size: 0.8 },
  smg: { pitch: [0.4, 0.28], up: 0.06, fwd: 0.05, size: 0.8 },
  rifle: { pitch: [0.3, 0.2], up: 0.07, fwd: 0.06, size: 0.8 },
  shotgun: { pitch: [0.3, 0.2], up: 0.07, fwd: 0.06, size: 0.8 },
  sniper: { pitch: [0.3, 0.2], up: 0.07, fwd: 0.06, size: 0.78 },
}
// Геометрия вида ствола (look3d-guns view) в метрах × K.
const K = 25

// Доли выпрямления по весам клипов: idle — вес покоя, other — вес разовых (удар, попадание, гибель): их не трогаем.
export function straightOf(idle, other) {
  const q = Math.max(0, 1 - Math.min(1, other))
  const out = {}
  for (const k of Object.keys(STRAIGHT.idle)) out[k] = (STRAIGHT.idle[k] * idle + STRAIGHT.move[k] * (1 - idle)) * q
  return out
}

function xrayOf(color) {
  // Как xrayMaterial в look3d-camera.js: рисуется только за преградой, полупрозрачно; у скелетной сетки three сам
  // включает скиннинг.
  return new THREE.MeshBasicMaterial({ color, opacity: 0.55, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
}

export function cityHero(L, T, o = {}) {
  const xmat = o.xray ? xrayOf(o.xray) : null
  const guns = gunMode() === 'off' ? null : gunsOf(L)
  let g = null, fix = null, socket = null
  let gunKey = null, gun = null, hold = HAND_HOLDS.pistol, moving = 0
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3(), v = new THREE.Vector3()

  // ---------- стойка ----------
  function setupPose(model) {
    // Скелет вне сцены (detachRig, толпа) или кости в самой модели (без detach): правка одна и та же.
    const mixer = model.mixer, root = model.rig ? model.rig.root : model.model
    if (!mixer || !root) return null
    const B = {}
    root.traverse((n) => { if (n.isBone) B[n.name] = n })
    let sk = null
    model.traverse((n) => { if (!sk && n.isSkinnedMesh && n.skeleton) sk = n.skeleton })
    if (!sk || !B.pelvis || !B.foot_l || !B.foot_r) return null
    // Поза покоя каждой кости в осях родителя: из обратных матриц привязки скелета.
    const rest = new Map(), world = (b) => { const i = sk.bones.indexOf(b); return i < 0 ? null : new THREE.Matrix4().copy(sk.boneInverses[i]).invert() }
    const list = []
    for (const [grp, names] of Object.entries(GROUPS)) for (const name of names) {
      const b = B[name], w = b && world(b), pw = b && b.parent && b.parent.isBone ? world(b.parent) : null
      if (!w || !pw) continue
      const local = new THREE.Matrix4().copy(pw).invert().multiply(w), rq = new THREE.Quaternion()
      local.decompose(new THREE.Vector3(), rq, new THREE.Vector3())
      rest.set(b, rq); list.push([b, grp])
    }
    if (!list.length) return null
    const clips = {}
    for (const a of mixer._actions || []) clips[a.getClip().name] = a
    const footY = () => { root.updateMatrixWorld(true); return Math.min(B.foot_l.matrixWorld.elements[13], B.foot_r.matrixWorld.elements[13]) }
    const update = mixer.update.bind(mixer)
    // Правка встаёт сразу после шага клипов (до пересчёта скелета в rig.update): клипы каждый шаг ставят кости
    // заново, поправка не копится.
    mixer.update = (dt) => {
      const r = update(dt)
      try {
        const w = (n) => (clips[n] && clips[n].isRunning() ? clips[n].getEffectiveWeight() : 0)
        const f = straightOf(w('Idle'), w('Attack') + w('Hit') + w('Death') * 4)
        if (f.legs + f.spine + f.pelvis + f.neck < 0.01) return r
        const y0 = footY()
        for (const [b, grp] of list) if (f[grp] > 0) b.quaternion.slerp(rest.get(b), f[grp])
        // Прямые ноги длиннее согнутых: ступни ушли бы в землю — таз вверх на столько же (в осях его родителя).
        const dy = footY() - y0
        if (Math.abs(dy) > 1e-5 && B.pelvis.parent) {
          m3.setFromMatrix4(m4.copy(B.pelvis.parent.matrixWorld).invert())
          B.pelvis.position.add(v.set(0, -dy, 0).applyMatrix3(m3))
        }
      } catch (_) { /* поза как есть */ }
      return r
    }
    return true
  }

  // Кисть: узел, который ходит за костью hand_r (скелет вне сцены) или сама кость.
  function handOf(model) {
    if (model.rig) return model.rig.socket('hand_r')
    let b = null
    if (model.model) model.model.traverse((n) => { if (!b && n.isBone && n.name === 'hand_r') b = n })
    return b
  }

  // ---------- силуэт ----------
  function ghostSkin(model) {
    if (!xmat) return
    const list = []
    model.traverse((n) => { if (n.isSkinnedMesh && !n.userData.hull && !n.userData.xray) list.push(n) })
    for (const n of list) {
      // Двойник на той же геометрии и скелете, с той же привязкой: стоит там же, ходит так же.
      const x = new THREE.SkinnedMesh(n.geometry, xmat)
      x.bindMode = n.bindMode
      x.bind(n.skeleton, n.bindMatrix)
      x.userData.xray = true; x.renderOrder = 1; x.castShadow = false; x.receiveShadow = false; x.frustumCulled = false
      x.raycast = () => {}
      // Сама сетка и её обводка рисуются после двойника: иначе он виден сквозь обводку пятнами на теле.
      n.renderOrder = Math.max(n.renderOrder, 2)
      for (const h of n.children) if (h.userData.hull) h.renderOrder = Math.max(h.renderOrder, 2)
      n.add(x)
    }
  }

  // ---------- ствол ----------
  function dropGun() { if (gun) { if (gun.parent) gun.parent.remove(gun); gun = null } }
  function buildGun(pick, key, hero) {
    if (gunKey !== key) return
    const vw = guns.view(pick.model, pick.paint)
    if (!vw) return
    dropGun()
    const mesh = L.model([['box', '#808080', [0.1, 0.1, 0.1]]], { add: false })
    const hull = mesh.children.find((c) => c.userData.hull)
    mesh.geometry = vw.geometry
    if (hull) hull.geometry = vw.geometry
    mesh.castShadow = false; mesh.receiveShadow = false
    mesh.rotation.order = 'YXZ'
    if (xmat) {
      const x = new THREE.Mesh(vw.geometry, xmat)
      x.userData.xray = true; x.renderOrder = 1; x.raycast = () => {}
      mesh.renderOrder = Math.max(mesh.renderOrder, 2)
      if (hull) hull.renderOrder = Math.max(hull.renderOrder, 2)
      mesh.add(x)
    }
    hold = HAND_HOLDS[pick.hold] || HAND_HOLDS.rifle
    gun = mesh
    hero.add(gun)
  }
  function setWeapon(weapon, hero) {
    const pick = guns && weapon ? gunFor(weapon, T.era) : null
    const key = pick ? pick.model + '|' + pick.paint : ''
    if (key === gunKey) return
    gunKey = key
    dropGun()
    if (pick) guns.whenReady(pick.model, () => buildGun(pick, key, hero))
  }
  function placeGun(hero, dead) {
    if (!gun) return
    gun.visible = !!socket && !dead
    if (!gun.visible) return
    if (gun.parent !== hero) hero.add(gun)
    // Кисть в осях героя (обёртка смотрит в -z), опорная точка ствола над ладонью и чуть впереди.
    socket.updateWorldMatrix(true, false)
    p.setFromMatrixPosition(socket.matrixWorld)
    hero.worldToLocal(p)
    const k = hero.scale.x || 1
    gun.position.set(p.x, p.y + hold.up / k, p.z - hold.fwd / k)
    gun.rotation.set(-(hold.pitch[0] * (1 - moving) + hold.pitch[1] * moving), 0, 0)
    gun.scale.setScalar(hold.size / (K * k))
  }

  function sync(hero, weapon, dead) {
    if (!hero) return
    // Модель пришла (или сменилась): настроить один раз.
    const model = hero.children.find((c) => c.animations && c.mixer)
    if (model && model !== g) {
      g = model
      fix = setupPose(g)
      ghostSkin(g)
      socket = handOf(g)
    }
    if (!g) return
    if (guns) setWeapon(weapon, hero)
    const run = g.mixer && (g.mixer._actions || []).find((a) => a.getClip().name === 'Idle')
    moving = run && run.isRunning() ? 1 - run.getEffectiveWeight() : 1
    placeGun(hero, dead)
  }
  return { sync, get gun() { return gun }, get posed() { return !!fix } }
}
