/*
 * genre-fps-view.js: подвижная часть вида движка genre-fps.js на look3d: камера из глаз героя, оружие в руках,
 * враги и босс, снаряды, подборы, подсказки угроз (круг удара по земле, метки дождя, полоса тарана).
 *
 *   const view = makeView(L, T, sim, stage); view.sync(dt, time) каждый кадр; view.arm(gunDef) смена оружия
 *
 * Враги: модель бестиария (look.model темы или замена зверька по имени врага, genre-bestiary.js; шаг и бег по
 * скорости, замах к моменту удара, клип гибели, тело лежит), иначе L.character по виду темы или свой L.model из
 * деталей (figure); рост приведён к 1,75 м на size,
 * присевший за ящиком ниже; бег, покой, замах, гибель (L.juice.kill), элита и громила-ключник светятся.
 * Оружие от первого лица: модель ствола библиотеки (look3d-guns.js) по типу, названию и эпохе оружия темы
 * (genre-guns.js): в кадре не целиком, рукоять за нижним краем, рук нет; покачивание в такт шагам, отдача по типу,
 * перезарядка и смена вниз и обратно. Пока модель не пришла, её нет (лук, арбалет, посох) или тема дала свою
 * модель из деталей — прежнее оружие L.juice.gun из деталей в прежнем месте (отдача, покачивание и перезарядка у
 * L.juice). Камера: глаза героя, присед плавно, приземление проседает, лёгкое покачивание на ходу.
 * Взрослый бой (style: 'real' или humans: true, genre-fps-tactics.js): у людей кодом ноги бегут по ходу, корпус целится
 * (split), раненый в ногу хромает, в руку — опускает ствол, от попаданий вздрагивает по направлению выстрела,
 * падает от удара: в голову — оседает, от взрыва — отлетает, от пули — по направлению и силе попадания.
 * Прицел (genre-fps-aim.js): ствол плавно в центр кадра (модель — look3d-guns.js, из деталей — здесь), обзор уже,
 * покачивание тише. Ствол в руках поднят на GUN_LIFT (Дима 02.12: «оружие чуть повыше»).
 */
import { figure } from './genre-topdown-hooks.js'
import { body } from './genre-fps-ai.js'
import { beastFor, beastMode, plainLook } from './genre-bestiary.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { gunFor, gunMode, gunModels, sightOf } from './genre-guns.js'
import { tacSight, tacCross, flashInAim, tacRun } from './genre-fps-tac-sights.js'
import { gunsOf } from './look3d-guns.js'
import { makeFeel, FEEL } from './genre-fps-feel.js'
import { isPortrait, PORTRAIT_LIFT } from './genre-fps-hud.js'
import { humanCast, humanKind, castMode, foeCode } from './genre-humans.js'
import { TAC_CAST, tacCast, tacFigureOn, tacActorOpts, heroSide } from './genre-fps-tac-cast.js'
import { tacHands } from './genre-fps-tac-hands.js'
import { tacKnife } from './genre-fps-tac-knife.js'
import { beastZone } from './genre-beasts.js'
import { proOf } from './genre-fps-tactics.js'
import { aimEase, aimFov, zoomOf } from './genre-fps-aim.js'
import { nadeParts } from './genre-fps-nade-look.js'
import { CS, CRATE_H } from './genre-fps-level.js'

const X = Math.PI / 2
const NEAR_HUMAN = 1 // ближе этого (м по земле от камеры) человек кодом не рисуется
// Ствол в руках выше прежнего места на эту долю полуэкрана (горизонтальный экран; в портрете свой подъём PORTRAIT_LIFT):
// на телефоне выше, чем на ПК, — внизу справа кнопки.
export const GUN_LIFT = { pc: 0.12, touch: 0.16 }
// tactical match: a pistol in gloved hands higher (both hands and forearms under its grip stay in the frame)
const TAC_PISTOL_LIFT = 0.16
// Оружие из деталей в прицеле (своей мушки нет, по центру точка HUD): глубина (м от глаз) и на сколько верх ниже линии
// взгляда (м) — ствол низко, приклад ближе плоскости камеры не рисуется.
const PART_ADS = { z: -0.5, gap: 0.08 }
// Tactical match: a milder reload pose of the library gun (look3d-guns.js equip o.reload): the gun tilts and rises
// less, a long gun no longer covers half of the screen while the magazine is changed.
// size 1.25: the library guns were small and far on the screen next to the old stands (Dima 11.12: like Last Beacon)
const TAC_HAND = { reload: { x: -0.06, y: 0.05, z: -0.04, rx: 0.2, ry: 0.2, rz: -0.34 }, hold: { size: 1.25 } }
// A pistol in the tactical match: while reloading the gun stays up on the right (the hand on the grip and the support
// hand with the new magazine stay in the frame), the butt of the grip turned toward the centre, the nose a little up,
// clear of the crosshair; the ejected case is smaller (the pistol is held close to the eye).
const TAC_PISTOL = { reload: { x: -0.03, y: 0.06, z: 0.01, rx: 0.14, ry: 0.24, rz: -0.65 }, shell: 0.55, hold: { at: [0.075, -0.15, -0.4] } }
const TAC_SHELL = 0.75
const touch = () => !!(globalThis.Golem && globalThis.Golem.isTouch)
// Свои виды оружия от первого лица: детали в метрах, ствол смотрит в -z, muzzle: дуло.
const OWN_GUNS = {
  sniper: (c) => ({ muzzle: [0, 0.015, -0.78], parts: [
    ['box', '#2b2d36', [0.04, 0.055, 0.3], [0, 0, -0.02]], ['cyl', '#9aa3b5', [0.016, 0.24, 0.016], [0, 0.015, -0.54], [X, 0, 0]],
    ['cyl', '#2b2d36', [0.035, 0.1, 0.035], [0, 0.1, -0.08], [X, 0, 0]], ['torus', c.accent, [0.035, 0.035, 0.02], [0, 0.1, -0.19], null, 1],
    ['box', '#5a4636', [0.035, 0.06, 0.13], [0, -0.03, 0.3]], ['box', '#2b2d36', [0.03, 0.08, 0.035], [0, -0.1, 0.08], [0.3, 0, 0]]] }),
  crossbow: () => ({ muzzle: [0, 0.03, -0.45], parts: [
    ['box', '#7a5236', [0.04, 0.045, 0.32], [0, 0, -0.05]], ['box', '#6b4a2c', [0.035, 0.07, 0.1], [0, -0.05, 0.25], [0.2, 0, 0]],
    ['cyl', '#6b4a2c', [0.018, 0.26, 0.018], [0, 0.03, -0.32], [0, 0, X]], ['box', '#9aa3b5', [0.02, 0.02, 0.02], [-0.25, 0.03, -0.32]], ['box', '#9aa3b5', [0.02, 0.02, 0.02], [0.25, 0.03, -0.32]],
    ['cyl', '#f1e6cc', [0.003, 0.17, 0.003], [-0.13, 0.03, -0.24], [0, 0.55, X]], ['cyl', '#f1e6cc', [0.003, 0.17, 0.003], [0.13, 0.03, -0.24], [0, -0.55, X]],
    ['cyl', '#e8d2a8', [0.006, 0.18, 0.006], [0, 0.045, -0.25], [X, 0, 0]], ['cone', '#c3cbd8', [0.014, 0.03, 0.014], [0, 0.045, -0.44], [-X, 0, 0]]] }),
  staff: (c) => ({ muzzle: [0, 0.1, -0.58], parts: [
    ['cyl', '#6b4a2c', [0.016, 0.32, 0.016], [0, -0.03, -0.25], [1.25, 0, 0]], ['torus', '#e8c060', [0.05, 0.05, 0.04], [0, 0.08, -0.53], [0.3, 0, 0], 0.6],
    ['ball', c.accent, [0.06, 0.06, 0.06], [0, 0.1, -0.57], null, 1], ['oct', '#ffffff', [0.025, 0.04, 0.025], [0, 0.1, -0.57], null, 1]] }),
}
const HELD_PROP = { rifle: 'gun', pistol: 'gun', blaster: 'blaster', bow: 'bow', crossbow: 'bow', staff: 'blaster' }
const SHOT_MODEL = (P) => ({
  bullet: [['ball', '#ffe08a', [0.06, 0.06, 0.18], [0, 0, 0], null, 1]],
  arrow: [['cyl', '#8a5a34', [0.02, 0.32, 0.02], [0, 0, 0], [X, 0, 0]], ['cone', '#c3cbd8', [0.04, 0.08, 0.04], [0, 0, -0.36], [-X, 0, 0]], ['box', '#f1e6cc', [0.05, 0.004, 0.06], [0, 0, 0.28]]],
  orb: [['ball', P.danger, [0.17, 0.17, 0.17], [0, 0, 0], null, 1], ['ball', '#ffffff', [0.08, 0.08, 0.08], [0, 0, 0], null, 1]],
  spit: [['ball', '#9be04a', [0.16, 0.14, 0.2], [0, 0, 0], null, 0.8], ['ball', '#e8ff9a', [0.07, 0.07, 0.07], [0, 0.04, -0.04], null, 1]],
  fire: [['ball', '#ff8a2a', [0.18, 0.18, 0.18], [0, 0, 0], null, 1], ['ball', '#fff2a0', [0.09, 0.09, 0.09], [0, 0, 0], null, 1]],
})

// Смерть по удару (взрослый бой): куда летел удар (dir), сила по урону; в голову — оседает на месте, взрыв — подбрасывает.
export function deathOf(u, ev) {
  const d = ev && ev.dir, l = d ? Math.hypot(d[0], d[2]) : 0
  u.dir = l > 0.01 ? { x: d[0] / l, z: d[2] / l } : null
  u.slump = !!(ev && ev.head)
  u.up = ev && ev.blast ? 3.4 : ev && ev.head ? 0 : 0.7
  u.power = ev && ev.blast ? 2.8 : ev && ev.head ? 0.25 : Math.min(1.9, Math.max(0.7, 0.6 + ((ev && ev.dmg) || 20) / 55))
  return u
}

export function makeView(L, T, sim, stage) {
  const THREE = L.THREE, P = L.palette, J = L.juice, scene = L.scene, cam = L.camera
  cam.rotation.order = 'YXZ'
  if (!cam.parent) scene.add(cam)
  // ---------- враги ----------
  const pools = {}, actors = new Map(), dying = [], heights = {}
  // Бестиарий: модели темы и замена зверька по имени врага; выключатель в адресе (gbeast=0).
  const BEAST = bestiaryOf(L), beastOn = beastMode(), ghost = new THREE.Object3D()
  // Люди кодом (genre-humans.js) при humans: true или ?ghuman=1: враги-люди без своей модели и без
  // модели бестиария — look3d-human.js ростом ровно 1,75 м на size (голова в зоне попадания body()), ствол или дубинка
  // из оружия вида, стрелок целится и стреляет, присевший за ящиком приседает. Без выключателя всё как было.
  // Без поля темы (Дима 01.12): зомби и звери кодом по умолчанию, остальные — при humans: true (castMode, genre-beasts.js);
  // humans: false и ?ghuman=0 — всё прежнее.
  // Ноги на пол уровня (look3d-feet.js, Дима 04.12): ступени и пандусы геометрии (L.solid, genre-fps-solid.js), без неё
  // верх ящика по сетке; ступня берёт опору не выше колена (+0,6 м).
  // Лестница в L.solid ровный склон по кромкам ступеней (до 0,27 м ниже их верха): на ней ступня берёт верх ступени под собой
  // (ступени как в drawRamps, genre-fps-solid.js), иначе носок уходит в ступень.
  let stairsOf = null, stairs = []
  const stepTop = (x, z, h, top) => {
    if (!(h > 0.01 && h < CRATE_H - 0.01)) return h
    const lv = sim.level
    if (lv !== stairsOf) { stairsOf = lv; stairs = (lv && lv.ramps || []).filter((r) => r.kind === 'stairs').map((r) => ({ r, x: (r.cx - lv.W / 2 + 0.5) * CS, z: (r.cz - lv.H / 2 + 0.5) * CS })) }
    for (const s of stairs) {
      const ax = x - s.x, az = z - s.z, t = ax * s.r.dx + az * s.r.dz + CS / 2
      if (t < 0 || t > CS || Math.abs(az * s.r.dx - ax * s.r.dz) > CS * 0.43 + 0.02) continue
      const y = CRATE_H * Math.min(4, Math.floor(t / (CS / 4)) + 1) / 4
      return y <= top ? y : h
    }
    return h
  }
  const ground = (x, z, y) => {
    const S = L.solid
    if (S && S.groundAt) { const h = S.groundAt(x, z, y + 0.6); return h === -Infinity ? null : stepTop(x, z, h, y + 0.6) }
    return sim.world ? sim.world.floorAt(x, z, y + 0.6, 0.05) : null
  }
  const mode = castMode(T, 'fps'), cast = mode ? humanCast(L, { unit: 1.75, max: 64, gore: T.gore === true, ground, ...(T.tac ? TAC_CAST : {}) }) : null
  // tactical match: the soldier of the lobby with a library gun (genre-fps-tac-cast.js)
  const tac = cast && T.tac ? tacCast(L, T, sim, cast) : null
  // Взрослый бой: ноги к ходу, корпус к цели у людей и монстров кодом (genre-humans.js split).
  const pro = proOf(T)
  const poolKey = (e) => (e.boss ? '#boss' : e.kind + (e.elite ? '*' : e.mini ? '!' : ''))
  function enemyActor(e) {
    const key = poolKey(e), pool = pools[key] || (pools[key] = [])
    let o = pool.pop()
    if (o) { o.visible = true; o.rotation.set(0, 0, 0); o.scale.setScalar(o.userData.base); o.play('run') } else {
      // Монстр кодом (зомби, чудище, робот, пришелец, слизень; genre-humans.js monsterKind) — зомби по умолчанию, остальные за тем же выключателем, что
      // люди, ростом ровно 1,75 м на size; робот-стрелок с винтовкой, остальные бьют и плюются приёмом вида.
      const k = sim.defOf(e), fc = foeCode(k, mode), mk = fc && fc.monster, bk = fc && fc.beast, pick = mk || bk ? null : beastFor(k, beastOn)
      const plain = () => figure(L, { angry: true, ...plainLook(k.look) }, k.model, 'fps')
      const melee = k.role === 'melee' || k.role === 'runner' || k.role === 'bomber'
      if (bk) {
        // зверь на четырёх ногах кодом своего роста на size; зона попадания — его тело (genre-beasts.js beastZone)
        o = cast.actor({ look: k.look, beast: bk, fixed: true, seed: 500 + (e.id % 997) })
        o.userData.front = beastZone(bk, T.style).front
        heights[key] = 1.75
      } else if (mk) {
        o = cast.actor({ look: k.look, kind: mk, fixed: true, split: pro, hold: (k.look && k.look.weapon) || (mk === 'robot' && !melee ? 'rifle' : ''), seed: 500 + (e.id % 997) })
        heights[key] = 1.75
      // Модель бестиария в обёртке ростом 1,75 м (пока не загрузилась или не пришла — прежняя фигура того же роста).
      } else if (cast && mode === 'all' && !pick && !k.model && humanKind(k.look)) {
        // tactical map: no pack (a soldier rolls one half of the time, and a red pack on a defender read as the charge)
        const fig = tacFigureOn(T, k.look)
        o = cast.actor({ look: k.look, fixed: true, split: pro, opts: fig ? tacActorOpts() : T.tac ? { bottom: 'pants', backpack: false } : { bottom: 'pants' }, hold: (k.look && k.look.weapon) || (melee ? '' : 'rifle'), seed: 500 + (e.id % 997) })
        o.userData.tac = fig
        heights[key] = 1.75
      } else if (pick) { o = BEAST.actor(pick.model, { height: 1.75, fit: true, color: pick.color, color2: pick.color2, size: pick.size, fallback: plain }); heights[key] = 1.75 } else o = plain()
      // Рост к 1,75 м на size: персонажи набора ниже, детали темы около 1,8.
      if (!heights[key]) { const b = new THREE.Box3().setFromObject(o); heights[key] = Math.max(0.4, b.max.y - Math.max(0, b.min.y)) }
      o.userData.base = 1.75 * e.size / heights[key]
      o.scale.setScalar(o.userData.base)
      if (e.elite) L.glow(o, P.gold, 1.6)
      if (e.mini || e.keeper) L.glow(o, P.danger, 2)
      o.play('run')
    }
    o.userData.kind = key; o.userData.mode = 'run'; o.userData.hitAt = -9
    o.position.set(e.x, e.y, e.z)
    return o
  }
  function release(o) { o.visible = false; (pools[o.userData.kind] || (pools[o.userData.kind] = [])).push(o) }

  // ---------- снаряды, подборы, подсказки ----------
  const SM = SHOT_MODEL(P), shotPool = {}, shots = new Map()
  function shotMesh(s) {
    const look = SM[s.look] ? s.look : 'orb', pool = shotPool[look] || (shotPool[look] = [])
    const m = pool.pop() || L.model(SM[look])
    m.visible = true; m.userData.look = look; m.scale.setScalar(s.size || 1)
    return m
  }
  const drops = new Map()
  function dropMesh(p) {
    let o
    if (p.kind === 'heal') o = L.prop('heart', { size: 0.6 })
    else if (p.kind === 'ammo') o = L.model([['box', '#4a5a3a', [0.28, 0.18, 0.2], [0, 0.18, 0]], ['box', P.gold, [0.29, 0.03, 0.21], [0, 0.3, 0], null, 0.7]])
    else if (p.kind === 'armor') o = L.model([['box', P.accent, [0.26, 0.32, 0.1], [0, 0.4, 0], null, 0.3], ['box', '#ffffff', [0.18, 0.04, 0.11], [0, 0.5, 0], null, 0.8], ['ball', P.accent, [0.12, 0.12, 0.12], [0, 0.78, 0], null, 1]])
    else if (p.kind === 'nade') o = L.model([...nadeParts(T, 2.2).map((q) => [q[0], q[1], q[2], [q[3][0], q[3][1] + 0.2, q[3][2]], q[4]]), ['box', P.gold, [0.2, 0.025, 0.2], [0, 0.02, 0], null, 0.6]])
    else { const g = sim.gunOf(p.gun); o = L.prop(HELD_PROP[g && g.held] || 'gun', { size: 1.2 }) }
    o.position.set(p.x, p.kind === 'gun' ? 0.7 : 0.25, p.z)
    o.userData.y0 = o.position.y
    L.glow(o, p.kind === 'heal' ? P.danger : p.kind === 'armor' ? P.accent : P.gold, p.kind === 'gun' ? 2.2 : 1.4)
    return o
  }
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; scene.add(m); return m }
  const ringGeo = new THREE.RingGeometry(0.88, 1, 48), discGeo = new THREE.CircleGeometry(1, 40), laneGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const marks = new Map()
  // Подсказка угрозы на полу: круг удара и метки дождя растут к сроку, полоса тарана по курсу.
  function mark(e, kind, r, time) {
    const lane = kind === 'charge', m = lane ? flat(laneGeo, P.danger, 0.3) : flat(discGeo, P.danger, 0.2), edge = lane ? null : flat(ringGeo, P.danger, 0.85)
    marks.set(e.id, { m, edge, kind, r: r || 2, t: 0, time: time || 0.8, e })
  }
  function unmark(id) { const k = marks.get(id); if (!k) return; for (const m of [k.m, k.edge]) if (m) { scene.remove(m); m.material.dispose() } marks.delete(id) }

  // ---------- оружие в руках ----------
  // Стволы библиотеки: модели оружия темы грузятся до старта боя (экран загрузки набора ждёт); выключатель в адресе (gguns=0).
  const HAND = gunsOf(L), gunsOn = gunMode(), asked = new Set()
  // tactical match: gloved hands on the library gun (genre-fps-tac-hands.js); other games have none
  const hands = T.tac ? tacHands(L, HAND) : null
  const knife = T.tac ? tacKnife(THREE, cam, heroSide(T, sim)) : null
  let knifeWas = false
  const gunsReady = HAND.preload(gunModels(T.weapons, T.era, gunsOn))
  // Звуки перезарядки ствола-модели по ходу анимации (звуки набора, audio.js): магазин вышел — щелчок защёлки (у
  // револьвера ещё звон гильз), новый вошёл — 'reload', затвор — два щелчка, у помпового дробовика — 'pump' после
  // патронов, каждый патрон в окно — щелчок.
  HAND.cue = (k) => {
    const snd = globalThis.Golem && globalThis.Golem.sound
    if (!snd || !snd.play) return
    if (k === 'out') {
      snd.play('click', { vol: 0.35, pitch: -7 })
      if (/^Revolver/.test(heldModel)) { snd.play('casing', { vol: 0.5, delay: 0.1 }); snd.play('casing', { vol: 0.4, delay: 0.19, pitch: 4 }) }
    } else if (k === 'in') snd.play('reload', { vol: 0.55 })
    else if (k === 'bolt') {
      // помпа у ружей (не у обреза): по модели, вид прицела теперь задаёт тема
      if (/^Shotgun(?!_Sawed)/.test(heldModel)) snd.play('pump', { vol: 0.6 })
      else { snd.play('click', { vol: 0.45, pitch: -5 }); snd.play('click', { vol: 0.3, pitch: 3, delay: 0.07 }) }
    } else snd.play('click', { vol: 0.3, pitch: 2 })
  }
  // Гильзы огнестрела: пул заводится сейчас, шейдер соберётся прогревом под меню, а не на первом выстреле.
  if (T.weapons.some((g) => gunFor(g, T.era, gunsOn) && g.type !== 'plasma')) HAND.warm()
  let heldModel = '', held = null, restY = 0, next = null, drop = 0, partW = null, partX = 0, partZ = 0, partTop = 0
  // Вид прицела ствола в руке (look3d-guns.js SIGHTS): у модели свой, у оружия из деталей нет ('').
  const sightNow = () => (J.weapon && J.weapon.model ? HAND.sight : '')
  const sightInfo = { kind: '', type: '' }
  // Смена: ствол-модель сначала уходит вниз, потом снизу поднимается новый (как у Kenney).
  function arm(g) {
    if (!g) return
    const model = !!(J.weapon && J.weapon.model)
    if (held && held !== g && model && !HAND.down) { next = g; HAND.lower(); return }
    // Передумал (1, 2, 1 подряд): ствол, который уже пошёл вниз, возвращается, а не достаётся заново.
    if (held === g && model && next) { next = null; HAND.raise(); return }
    next = null
    equip(g)
  }
  // Tactical match: the paint bought with gold (genre-fps-tac-gold.js) on every gun of the hero but energy guns.
  const paintFor = (p) => (T.tac && T.tac.paint && T.tac.paint !== 'steel' && p.paint !== 'energy' ? T.tac.paint : p.paint)
  // Модель в «руку»; не вышло (негодный файл) — false, оружие останется из деталей.
  function fit(g, pick) {
    try {
      const gun = J.gun(g.view, HAND.options()), ok = HAND.equip(gun, pick, g.type, T.tac ? (pick.hold === 'pistol' ? { ...TAC_PISTOL, run: tacRun(pick.model) } : { ...TAC_HAND, shell: TAC_SHELL }) : undefined)
      if (hands) hands.fit(ok ? gun : null, ok ? pick.model : '')
      return ok
    } catch (e) { console.warn('[fps] gun model ' + pick.model, e); if (hands) hands.fit(null, ''); return false }
  }
  function equip(g) {
    held = g
    // прицел: поле sight темы или слово в названии (genre-guns.js sightOf), иначе по модели
    const p0 = gunFor(g, T.era, gunsOn), pick = p0 ? { ...p0, sight: sightOf(g, p0) || (T.tac ? tacSight(p0) : null), paint: paintFor(p0) } : null, here = !!pick && HAND.ready(pick.model)
    heldModel = pick ? pick.model : ''
    if (here && fit(g, pick)) return
    // Модель ещё грузится: встанет на место деталей, когда придёт (если это оружие ещё в руках).
    if (pick && !here && !asked.has(pick.model)) {
      asked.add(pick.model)
      HAND.whenReady(pick.model, () => { asked.delete(pick.model); const p = held && !next ? gunFor(held, T.era, gunsOn) : null; if (p && p.model === pick.model) equip(held) })
    }
    const gun = J.gun(g.view)
    if (hands) hands.fit(null, '')
    // Поза оружия из деталей своя (как у L.juice), но в прицеле без поворота к центру: ствол ровно посередине.
    gun.pose = partFeel
    // Смена: новое оружие поднимается снизу. Место выше прежнего на GUN_LIFT.pc полуэкрана (на его глубине; оружие из
    // деталей и так ближе к центру, чем модель, на телефоне его выше не поднимаем: закрыло бы перекрестие).
    restY = gun.rest.y + GUN_LIFT.pc * Math.tan((cam.fov * Math.PI) / 360) * Math.abs(gun.rest.z); drop = -0.35; gun.rest.y = restY + drop
    const own = g.model ? { muzzle: muzzleOf(g.model), parts: g.model } : g.own && OWN_GUNS[g.own] ? OWN_GUNS[g.own](P) : null
    if (own) {
      // Своя модель в той же руке: детали в 25 раз крупнее, меш набора в 25 раз меньше (обводка тонкая).
      const k = 25, m = L.model(own.parts.map(([sh, c, s, at, r, gl]) => [sh, c, s.map((v) => v * k), at.map((v) => v * k), r, gl]), { add: false })
      gun.mesh.geometry = m.geometry
      const hull = gun.mesh.children.find((c) => c.userData.hull), mh = m.children.find((c) => c.userData.hull)
      if (hull && mh) hull.geometry = mh.geometry
      gun.muzzle.position.set(...own.muzzle.map((v) => v * k))
    }
    gun.mesh.traverse((n) => { n.castShadow = false; n.renderOrder = 5 })
  }
  // Дуло своей модели: самая дальняя по -z деталь.
  function muzzleOf(parts) { let best = [0, 0, -0.4]; for (const p of parts) if (p[3][2] - p[2][2] < best[2]) best = [p[3][0], p[3][1], p[3][2] - p[2][2]]; return best }

  // ---------- камера ----------
  // Ощущение героя (genre-fps-feel.js, по мотивам Doodle District): пружина просадки, покачивание и шаги от скорости,
  // крен подката, тряска после сильной посадки. Идёт по времени боя (на паузе стоит).
  const feel = makeFeel()
  let eyeH = 1.62, lastT = -1, fov0 = 0
  const tmp = new THREE.Vector3()
  // Куда смотрит боец кодом: его цель (e.tg командных целей) или герой; союзник без цели смотрит вперёд.
  const aim = { x: 0, y: 0, z: 0 }
  function aimAt(e, S) {
    const F = e.tg || (e.ally ? null : S.hero), low = pro && e.armT > 2.2 ? 1.2 : 0
    if (F) { aim.x = F.x; aim.y = (F.y || 0) + 1.35 - low; aim.z = F.z; return aim }
    aim.x = e.x - Math.sin(e.yaw) * 6; aim.y = e.y + 1.35; aim.z = e.z - Math.cos(e.yaw) * 6
    return aim
  }
  function sync(dt, time) {
    const S = sim.S, H = S.hero
    const fdt = lastT < 0 ? 0 : Math.max(0, Math.min(0.1, S.t - lastT))
    lastT = S.t
    // Камера: глаза героя, присед плавно, просадка при посадке, покачивание на ходу, крен в подкате.
    eyeH += ((H.crouch ? 1.05 : 1.62) - eyeH) * Math.min(1, dt * 12)
    const sp = Math.hypot(H.vx, H.vz)
    const f = feel.update(fdt, { speed: sp, ground: H.ground, ads: H.ads || 0, slide: !!H.slide, crouch: H.crouch && !H.slide ? 1 : 0 })
    cam.position.set(H.x + Math.cos(H.yaw) * f.eyeX, H.y + eyeH + f.eyeY, H.z - Math.sin(H.yaw) * f.eyeX)
    cam.rotation.set(H.pitch + f.pitch, H.yaw + f.yaw, f.roll)
    if (!fov0) fov0 = cam.fov
    // Прицел: картинка увеличена в zoom раз по типу оружия (genre-fps-aim.js).
    const fov = aimFov(fov0 + f.fov, zoomOf(held, sightNow()), H.ads || 0)
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix() }
    // Смена оружия: старое ушло вниз, новое поднимается (как у Kenney). Ствол-модель ведёт «рука»: ей шаг и взгляд героя.
    if (next && HAND.down) { const g = next; next = null; equip(g) }
    // Портрет телефона: внизу кнопки, ствол выше них (genre-fps-hud.js); иначе место ствола по экрану, как раньше.
    HAND.lift = isPortrait(L.camera.aspect, 1, touch()) ? PORTRAIT_LIFT : touch() ? GUN_LIFT.touch : GUN_LIFT.pc
    if (hands && hands.pistol) HAND.lift += TAC_PISTOL_LIFT
    if (T.tac && J.weapon && J.weapon.model) flashInAim(J.weapon, H.ads || 0)
    // Фаза шага руки: полный период её покачивания (bob) это два шага, у feel шаг это π.
    HAND.move({ speed: sp, run: H.run, ground: H.ground, bob: f.phase * 2, yaw: H.yaw, pitch: H.pitch, vy: H.vy, dip: f.gunDip, busy: H.noFire > 0, dipY: FEEL.gun.y, dipRx: FEEL.gun.rx, aim: H.ads || 0 })
    if (knife) {
      // key 3: the gun goes down, the knife rises; any other key brings the gun back
      const on = !!H.knife
      if (on) HAND.lower()
      else if (knifeWas && !next) HAND.raise()
      knifeWas = on
      knife.update(dt, { on, down: HAND.down, speed: sp, bob: f.phase * 2 })
    }
    if (hands) hands.update(heroSide(T, sim))
    // Реализм (look3d-real.js): ствол металлический, с отражениями окружения.
    if (L.real && J.weapon && J.weapon.mesh && J.weapon.mesh.material !== L.real.gunMaterial()) J.weapon.mesh.material = L.real.gunMaterial()
    if (J.weapon && J.weapon.rest && !J.weapon.model) partPose(J.weapon, aimEase(H.ads || 0), dt)
    // Враги и союзники командных целей (S.allies пуст в прежних темах: список тот же).
    const seen = new Set(), units = S.allies && S.allies.length ? S.enemies.concat(S.allies) : S.enemies
    const allyIds = tac && S.allies ? new Set(S.allies.map((a) => a.id)) : null
    for (const e of units) {
      let o = actors.get(e.id)
      if (!o) { o = enemyActor(e); actors.set(e.id, o) }
      seen.add(e.id)
      o.position.set(e.x, e.y, e.z)
      // tac: the drawn fighter follows the simulation a few frames behind (about 35 ms), so the short stop-and-go steps of a bot do not jerk in the sight
      if (tac) {
        const u = o.userData, k = Math.min(1, dt * 28)
        if (u.sx === undefined || Math.hypot(e.x - u.sx, e.z - u.sz) > 1.5 || e.hp <= 0) { u.sx = e.x; u.sz = e.z; u.sy = e.yaw }
        else { u.sx += (e.x - u.sx) * k; u.sz += (e.z - u.sz) * k; u.sy += Math.atan2(Math.sin(e.yaw - u.sy), Math.cos(e.yaw - u.sy)) * Math.min(1, dt * 22) }
        o.position.set(u.sx, e.y, u.sz)
      }
      // Человек кодом при ударе подаётся корпусом и головой вперёд: вплотную (0,65 м) он влезал в камеру. Рисуем его не
      // ближе NEAR_HUMAN, сдвиг по лучу от камеры: на экране он там же, попадания и бой как были (30.11).
      if (o.person) {
        const dx = e.x - cam.position.x, dz = e.z - cam.position.z, d = Math.hypot(dx, dz)
        // зверь: морда впереди центра — не ближе NEAR_HUMAN и морда
        const near = NEAR_HUMAN + (o.userData.front ? o.userData.front * e.size : 0)
        if (d < near && d > 1e-3) o.position.set(cam.position.x + dx / d * near, e.y, cam.position.z + dz / d * near)
      }
      o.rotation.y = tac && o.userData.sy !== undefined ? o.userData.sy : e.yaw
      const sc = o.userData.base
      o.scale.set(sc, sc * (e.crouch ? 0.64 : 1), sc)
      const vel = Math.hypot(e.vx, e.vz), moving = vel > 0.4
      const mode = e.st === 'wind' || e.st === 'slam' ? 'attack' : moving ? 'run' : 'idle'
      if (o.person && pro) wound(o, e)
      // ранен в руку (взрослый бой): первые 0,8 с ствол опущен к ногам героя
      if (tac && o.person) tac.dress(o, e, allyIds.has(e.id))
      if (o.person) cast.state(o, e.st, { at: aimAt(e, S), ranged: sim.defOf(e).role === 'shooter' || sim.defOf(e).role === 'tank' || !!e.boss, alert: !!e.vis && e.st !== 'patrol', t: e.t })
      else if (o.userData.beast) {
        // Модель: покой, шаг и бег по скорости врага; замах начат так, чтобы кадр удара пришёлся на удар боя.
        if (mode === 'attack' && o.userData.mode !== 'attack') o.strike(e.st === 'wind' ? e.t : 0)
        o.move(mode === 'attack' ? 0 : vel)
        o.userData.mode = mode
      } else if (o.userData.mode !== mode) { o.play(mode); o.userData.mode = mode }
      o.speed = e.st === 'charge' ? 2.2 : Math.max(0.6, Math.hypot(e.vx, e.vz) / 3)
      if (e.st === 'fuse' && Math.floor(time * 10) % 2 === 0) L.fx.flash(o, '#ffffff', 0.05)
      if (o.userData.model && moving) o.position.y = e.y + Math.abs(Math.sin(time * 9 + e.id)) * 0.08
    }
    for (const [id, o] of actors) if (!seen.has(id)) { actors.delete(id); unmark(id); if (o.userData.dead) dying.push({ o, t: 0 }); else release(o) }
    // Тело модели бестиария лежит 1,3 с и уходит под пол; прежние фигуры разлетаются (L.juice.kill) за 0,6 с.
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i], body = d.o.userData.corpse
      d.t += dt
      if (body && d.t > 1.3) d.o.position.y -= dt * 1.6
      if (d.t > (body ? 1.9 : 0.6)) { if (d.o.person) d.o.position.y = 0; release(d.o); d.o.userData.dead = false; d.o.userData.corpse = false; dying.splice(i, 1) }
    }
    // Подсказки угроз.
    for (const [id, k] of marks) {
      k.t += dt
      const e = k.e, u = Math.min(1, k.t / k.time)
      if (k.kind === 'rain' ? !S.marks.includes(e) : (e.hp <= 0 || (k.kind === 'charge' ? e.st !== 'aim' && e.st !== 'charge' : k.t > k.time + 0.1))) { unmark(id); continue }
      k.m.visible = true
      if (k.kind === 'charge') {
        k.m.position.set(e.x, 0.05, e.z); k.m.rotation.set(-Math.PI / 2, 0, e.yaw)
        k.m.scale.set(e.r * 2.2, 14, 1); k.m.material.opacity = 0.15 + 0.25 * u
      } else {
        k.m.position.set(e.x, 0.05, e.z); k.m.scale.setScalar(k.r * u); k.m.material.opacity = 0.12 + 0.2 * u
        k.edge.visible = true; k.edge.position.set(e.x, 0.06, e.z); k.edge.scale.setScalar(k.r)
      }
    }
    // Снаряды и подборы по спискам боя.
    const sseen = new Set()
    for (const s of S.shots) {
      let m = shots.get(s.id)
      if (!m) { m = shotMesh(s); shots.set(s.id, m) }
      sseen.add(s.id)
      m.position.set(s.x, s.y, s.z)
      m.lookAt(tmp.set(s.x + s.vx, s.y + s.vy, s.z + s.vz))
    }
    for (const [id, m] of shots) if (!sseen.has(id)) { m.visible = false; shotPool[m.userData.look].push(m); shots.delete(id) }
    const dseen = new Set()
    for (const p of S.drops) {
      let o = drops.get(p.id)
      if (!o) { o = dropMesh(p); drops.set(p.id, o) }
      dseen.add(p.id)
      o.visible = p.life > 5 || Math.floor(time * 6) % 2 === 0
      o.rotation.y += dt * 1.6
      o.position.y = o.userData.y0 + Math.sin(time * 2.5 + p.id) * 0.08
    }
    for (const [id, o] of drops) if (!dseen.has(id)) { L.remove(o); drops.delete(id) }
    if (cast) cast.update(dt)
    if (tac) tac.draw()
    stage.update(dt, time)
  }
  // Оружие из деталей (L.juice.gun, без «руки»): подъём после смены (drop к 0) и прицел — в центр кадра, верх ствола
  // чуть ниже линии взгляда. Покачивание и отдачу ставит L.juice от места rest.
  let partE = 0
  function partFeel(gun, dt, time) {
    const G0 = globalThis.Golem, ax = G0 && G0.input && G0.input.axis ? G0.input.axis() : { x: 0, y: 0 }
    const walk = Math.min(1, Math.hypot(ax.x, ax.y)), bob = Math.sin(time * 9) * 0.012 * walk * (1 - 0.85 * partE)
    const r = gun.rec, rl = gun.rd && gun.rt > 0 ? Math.sin(Math.PI * (1 - gun.rt / gun.rd)) : 0
    // перезарядка в кадре (Дима 02.12): не вниз за край, а к центру, чуть выше, дулом вверх — взвод
    gun.mesh.position.set(gun.rest.x + bob * 0.6 - rl * 0.025, gun.rest.y + Math.abs(bob) + rl * 0.02 + r * gun.kick * 0.25, gun.rest.z + r * gun.kick)
    // ось ствола параллельна взгляду: точка схода в перекрестии, след стрелы или заряда идёт по линии ствола (Дима 04.12)
    gun.mesh.rotation.set(r * gun.rise + rl * 0.45, rl * 0.2, rl * 0.35)
  }
  function partPose(w, e, dt) {
    partE = e
    if (w !== partW) {
      partW = w; partX = w.rest.x; partZ = w.rest.z
      const g = w.mesh.geometry
      if (g && !g.boundingBox && g.computeBoundingBox) g.computeBoundingBox()
      partTop = g && g.boundingBox ? g.boundingBox.max.y * w.mesh.scale.y : 0.05
    }
    drop += (0 - drop) * Math.min(1, dt * 9)
    w.rest.x = partX * (1 - e)
    w.rest.y = restY * (1 - e) - (partTop + PART_ADS.gap) * e + drop
    w.rest.z = partZ * (1 - e) + PART_ADS.z * e
  }
  // Нога (взрослый бой): хромает, пока рана свежая; своя хромота вида (зомби) остаётся.
  function wound(o, e) {
    const M = o.person.M, u = o.userData
    if (u.limp0 === undefined) { u.limp0 = M.limp || 0; if (M.limpS === undefined) M.limpS = e.id % 2 }
    M.limp = e.limpT > 0 ? Math.max(u.limp0, 0.85) : u.limp0
  }
  function reset() {
    for (const [id, o] of actors) { release(o); actors.delete(id) }
    for (const d of dying) release(d.o)
    dying.length = 0
    for (const id of [...marks.keys()]) unmark(id)
    for (const [id, m] of shots) { m.visible = false; shotPool[m.userData.look].push(m); shots.delete(id) }
    for (const [id, o] of drops) { L.remove(o); drops.delete(id) }
    eyeH = 1.62; lastT = -1; feel.reset()
    held = null; next = null
  }
  return {
    sync, reset, mark, arm, stage, gunsReady,
    // Выстрел героя: гильза из окна ствола-модели.
    shot() { if (J.weapon && J.weapon.model) HAND.shell(J.weapon) },
    knifeSwing() { if (knife) knife.swing() },
    // Посадка со скоростью падения v: пружина просадки (L > 0.8: тряска и короткая вибрация телефона).
    land(v) { feel.land(v) },
    jump() { feel.jump() },
    // feel.onStep(k): шаг по пройденному пути (genre-fps.js играет звук), feel.onBuzz(L): сильная посадка.
    feel,
    actorOf: (e) => actors.get(e.id) || null,
    // Гибель: L.juice.kill разносит фигуру, потом она уходит в пул.
    // Модель бестиария падает своим клипом и лежит: вспышку и разлёт получает пустышка на её месте.
    // ev — событие kill боя: во взрослом бою смерть по удару (направление, сила, голова, взрыв).
    killed(e, ev) {
      const o = actors.get(e.id)
      if (!o) return o
      o.userData.dead = true
      if (o.person && pro) deathOf(o.userData, ev)
      // человек кодом падает сам (ближние рэгдоллом) и лежит, как модель бестиария
      if (o.person) { o.userData.from = ev && ev.by && ev.by.x != null ? ev.by : sim.S.hero; o.play('die'); o.userData.corpse = true; ghost.position.set(e.x, e.y + 0.9 * e.size, e.z); return ghost }
      if (!o.userData.beast || !o.loaded) return o
      o.play('die'); o.userData.corpse = true
      ghost.position.set(e.x, e.y + 0.9 * e.size, e.z)
      return ghost
    },
    head: (e) => body(e).headY,
    // Попадание во взрослом бою: человек кодом вздрагивает по направлению выстрела (в голову сильнее, в ногу слабее).
    flinch(ev) {
      const o = pro ? actors.get(ev.e.id) : null, d = ev.dir
      if (!o || !o.person || !d || o.person.dead) return
      const l = Math.hypot(d[0], d[2]) || 1
      o.person.hit({ dir: { x: d[0] / l, z: d[2] / l }, power: ev.zone === 'head' ? 1.6 : ev.zone === 'leg' || ev.zone === 'arm' ? 0.7 : Math.min(1.4, 0.6 + ev.dmg / 50) })
    },
    get held() { return held },
    // У ствола-модели своя мушка (look3d-guns.js SIGHTS): точка HUD в прицеле не нужна.
    get sighted() { return !!(J.weapon && J.weapon.model) },
    // Прицел для HUD (genre-fps-aim.js aimHud): kind — вид прицела ствола ('scope' — вид через трубу), type — тип оружия
    // темы (перекрестие от бедра своё у каждого типа).
    get sight() { sightInfo.kind = sightNow(); sightInfo.type = held ? held.type || '' : ''; sightInfo.cross = T.tac && held ? tacCross(held, heldModel) : ''; return sightInfo },
  }
}
