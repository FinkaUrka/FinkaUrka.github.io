/*
 * genre-fight-wear.js: наряды бойцов файтинга в 3D: рыцарь, викинг, самурай, ниндзя, маг, боксёр, робот... Наряд,
 * шлем и оружие берутся из темы (outfit, head, weapon, shield, sex), а если их нет, угадываются по имени, приёмам и
 * реплике бойца, поэтому старые игры получают их сами.
 *
 *   dressOf(fighter, T)            // { sex, outfit, head, weapon, shield, hair }: полный вид бойца, без three
 *   const D = makeWardrobe(K, F)   // один на страницу
 *   D.dress(fighter, T)            // { rig, group, weapon, shield, ribbons, mats } боец в наряде
 */
import { makeRig } from './genre-fight-rig.js'
import { makeTailor, makeRibbon } from './genre-fight-cloth.js'
import { headgear, weaponOf, COVERS_HAIR, COVERS_FACE, OUTFITS, HEADS, WEAPONS, SHIELDS } from './genre-fight-gear.js'

export { OUTFITS, HEADS, WEAPONS, SHIELDS }
// Слова ищем с начала слова: «меч» не должен находиться в «семечках». \b не знает кириллицы, поэтому свои границы.
const words = (rows) => rows.map((r) => [new RegExp('(?:^|[^\\p{L}])(?:' + r[0].source.replace(/(^|\|)\\b/g, '$1').replace(/\\b/g, '(?!\\p{L})') + ')', 'iu'), ...r.slice(1)])
// Наряд по словам: [выражение, наряд, шлем, оружие, щит].
const WORDS = words([
  [/робот|андроид|киборг|\bмех\b|robot|android|cyborg|mech\b|robô|ciborgue/i, 'robot', 'robot', 'none'],
  [/тень$|shadow$|shade$|sombra$|ниндзя|синоби|шиноби|убийц|ассасин|ninja|shinobi|assass/i, 'ninja', 'ninja', 'katana'],
  [/кадзе|мусаси|хаттори|кэнси|акира|самурай|ронин|с[её]гун|катан|samurai|ronin|shogun|katana|bushido/i, 'samurai', 'kabuto', 'katana'],
  [/викинг|ярл|берсерк|варвар|конунг|один\b|тор\b|viking|jarl|berserk|barbari|bárbar/i, 'viking', 'horned', 'axe'],
  [/султан|халиф|эмир|падишах|бедуин|джинн|аль-|шейх|sultan|caliph|emir|sheikh|djinn|genie|\bal-/i, 'sultan', 'turban', 'sabre'],
  [/лучни|робин|следопыт|охотни|эльф|archer|robin|ranger|hunter|\belf|arqueir|caçador|elfo/i, 'ranger', 'hood', 'bow'],
  [/рыцар|паладин|сэр |храмовник|крестонос|латник|knight|paladin|\bsir |templar|crusader|cavaleir/i, 'knight', 'helm', 'sword', 'shield'],
  [/маг\b|маги|мага\b|волшеб|колдун|колдунь|ведьм|чароде|чернокниж|некромант|алхим|wizard|witch|mage\b|sorcer|warlock|necromancer|bruxo|bruxa|feiticeir/i, 'mage', 'wizard', 'staff'],
  [/монах|шаолин|настоятел|лама\b|monk|shaolin|monge/i, 'monk', 'none', 'staff'],
  [/боксёр|боксер|чемпион ринга|кикбокс|boxer|boxing|boxeador/i, 'boxer', 'none', 'none'],
  [/пират|корсар|капитан|флибуст|pirat|corsair|buccaneer|captain|capitão/i, 'pirate', 'tricorne', 'sabre'],
  [/солдат|спецназ|десант|коммандос|сержант|снайпер|soldier|commando|marine|sergeant|sniper|soldado/i, 'soldier', 'soldier', 'none'],
  [/демон|дьявол|чёрт|оборотень|вампир|зверь|монстр|чудовищ|тролль|\bорк|голем|demon|devil|werewolf|vampire|beast|monster|troll|\borc\b|golem|demôni|monstro|fera/i, 'beast', 'horns', 'none'],
  [/корол|император|царь|цариц|принц|властел|хранител|повелител|король|king|queen|emperor|empress|prince|guardian|\brei\b|rainha|imperador|guardião/i, 'royal', 'crown', 'greatsword'],
  [/супергеро|капитан америк|superhero|super-herói/i, 'hero', 'mask', 'none'],
  [/кибер|хакер|неон|cyber|hacker|neon/i, 'cyber', 'visor', 'energy'],
  [/каратист|дзюдо|сэнсэй|сенсей|каратэ|карате|karate|judo|sensei/i, 'gi', 'headband', 'none'],
  [/гопник|бандит|хулиган|браток|братан|пацан|авторитет|мафи|гангстер|уличн|gangster|thug|bandit|mafia|\bgang|bandido/i, 'street', 'cap', 'none'],
])
const TOOLS = words([
  [/катан|katana/i, 'katana'], [/двуруч|большой меч|клеймор|greatsword|claymore|montante/i, 'greatsword'], [/сабл|ятаган|скимитар|sab(re|er)|scimitar|cimitarra/i, 'sabre'], [/меч|клинок|клинк|лезви|sword|blade|espada/i, 'sword'],
  [/секир|двусторонн|battle ?axe/i, 'battleaxe'], [/топор|axe|machado/i, 'axe'], [/молот|кувалд|hammer|martelo/i, 'hammer'], [/булав|палиц|дубин|mace|\bclub\b|maça/i, 'mace'], [/копь|пик[аи]\b|трезуб|алебард|spear|lance\b|halberd|trident|lança/i, 'spear'],
  [/\bкос[аыу]\b|жнец|scythe|reaper|foice/i, 'scythe'], [/лук\b|стрел|bow\b|arrow|arco|flecha/i, 'bow'], [/кинжал|нож|стилет|dagger|knife|adaga|faca/i, 'dagger'], [/посох|жезл|шест|staff|wand|cajado/i, 'staff'], [/когт|claw|garra/i, 'claws'], [/бит[аы]\b|\bbat\b/i, 'bat'], [/светов(ой|ые) меч|лазерн|плазм|lightsaber|laser|plasma/i, 'energy'],
])
// Без подсказок: наряд по сеттингу и типу бойца.
const BY_SET = {
  medieval: { balanced: ['knight', 'helm', 'sword', 'shield'], rush: ['ranger', 'hood', 'dagger'], zoner: ['mage', 'wizard', 'staff'], grappler: ['viking', 'horned', 'axe'] },
  fantasy: { balanced: ['knight', 'circlet', 'sword'], rush: ['ranger', 'none', 'dagger'], zoner: ['mage', 'hood', 'staff'], grappler: ['viking', 'none', 'battleaxe'] },
  cyberpunk: { balanced: ['cyber', 'visor', 'none'], rush: ['ninja', 'ninja', 'energy'], zoner: ['street', 'visor', 'none'], grappler: ['robot', 'robot', 'none'] },
  space: { balanced: ['cyber', 'visor', 'none'], rush: ['cyber', 'none', 'energy'], zoner: ['mage', 'hood', 'energy'], grappler: ['robot', 'robot', 'none'] },
  desert: { balanced: ['sultan', 'turban', 'sabre'], rush: ['ninja', 'ninja', 'dagger'], zoner: ['mage', 'turban', 'staff'], grappler: ['sultan', 'none', 'none'] },
  underwater: { balanced: ['pirate', 'tricorne', 'sabre'], rush: ['street', 'headband', 'none'], zoner: ['mage', 'circlet', 'staff'], grappler: ['pirate', 'none', 'none'] },
  retro: { balanced: ['street', 'headband', 'none'], rush: ['street', 'cap', 'none'], zoner: ['gi', 'headband', 'none'], grappler: ['boxer', 'none', 'none'] },
  any: { balanced: ['gi', 'headband', 'none'], rush: ['street', 'none', 'none'], zoner: ['monk', 'none', 'none'], grappler: ['boxer', 'none', 'none'] },
}
// Босс без подсказок: в наши дни не король, а главный на районе.
const BOSS_BY = { cyberpunk: ['cyber', 'visor', 'energy'], space: ['cyber', 'visor', 'energy'], modern: ['street', 'none', 'none'], retro: ['street', 'none', 'bat'], underwater: ['pirate', 'tricorne', 'sabre'], desert: ['sultan', 'turban', 'greatsword'] }
const FEMALE = words([[/королев|императриц|цариц|принцесс|ведьм|колдунь|воительниц|амазонк|девушк|девочк|валькир|леди\b|госпож|жриц|queen|empress|princess|witch|amazon|\blady\b|\bmiss\b|valkyr|priestess|\bgirl\b|rainha|princesa|bruxa|guerreira|sacerdotisa/i]])[0][0]
const MALE_A = /^(л[её]ха|сер[её]га|миха|вован\S*|вася|петя|коля|толя|витя|гоша|паша|миша|ваня|костя|федя|юра|гена|слава|стёпа|степа|саня|дядя|батя|никита|илья|лука|фома|кузьма|данила|савва|гора|скала|гроза|волна|акула|горилла|пантера|кобра|тьма|буря|вьюга|luca|joshua|ninja|\S*ма|кисти|\S*ba)$/i
const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : null)

const has = (f, k) => !f.given || f.given[k]
export function sexOf(f) {
  const L = f.look || {}, n = String(f.name || '')
  if (f.sex === 'female' || f.sex === 'male') return f.sex
  if ((L.beard && has(f, 'beard')) || (L.build === 'heavy' && has(f, 'build'))) return 'male'
  if (FEMALE.test(n)) return 'female'
  const w = n.split(/[\s,-]+/).filter(Boolean), last = w[w.length - 1] || ''
  return w.length && /[аяaá]$/i.test(last) && last.length > 2 && !w.some((x) => MALE_A.test(x)) ? 'female' : 'male'
}
/** Вид бойца: что задано темой, что угадано. */
export function dressOf(f, T = {}) {
  const L = f.look || {}, text = [f.name, f.special, f.line, f.win].filter(Boolean).join(' . '), set = BY_SET[T.setting] || BY_SET.any
  const hit = WORDS.find((w) => w[0].test(String(f.name || ''))) || WORDS.find((w) => w[0].test(text)), tool = TOOLS.find((t) => t[0].test(text))
  // «Дуэль ниндзя» в названии игры одевает всех, про кого своих слов нет.
  const theme = hit || f.boss ? null : WORDS.find((w) => w[0].test([T.title, T.subtitle].join(' . ')))
  let base = hit ? hit.slice(1) : theme ? theme.slice(1) : f.boss ? BOSS_BY[T.setting] || ['royal', 'crown', 'greatsword'] : set[f.type] || set.balanced
  if ((f.moves || []).includes('shuriken') && !hit && T.setting !== 'modern' && T.setting !== 'retro') base = ['ninja', 'ninja', 'katana']
  if (f.outfit && pick(f.outfit, OUTFITS) && f.outfit !== base[0]) { const row = WORDS.find((w) => w[1] === f.outfit); base = row ? row.slice(1) : [f.outfit, 'none', 'none'] }
  const weapon = pick(f.weapon, WEAPONS) || (tool ? tool[1] : base[2]), two = weapon !== 'sword' && weapon !== 'axe' && weapon !== 'mace' && weapon !== 'sabre' && weapon !== 'hatchet'
  return { sex: sexOf(f), outfit: pick(f.outfit, OUTFITS) || base[0], head: pick(f.head, HEADS) || base[1], weapon, shield: pick(f.shield, SHIELDS) || (two ? 'none' : base[3] || 'none'), hair: (has(f, 'hairStyle') && L.hairStyle) || (sexOf(f) === 'female' ? 'long' : L.hairStyle || 'spiky'), beard: !!L.beard && (has(f, 'beard') || sexOf(f) === 'male'), build: has(f, 'build') || sexOf(f) === 'male' ? L.build || '' : '' }
}

// Весь ростер: двое в одном шлеме различаются, у женщин вместо глухого шлема видно лицо. Заданное темой не трогаем.
const BARE = { helm: 'circlet', kabuto: 'headband', horned: 'none', wizard: 'hood', crown: 'circlet', turban: 'none', tricorne: 'headband', hood: 'none', visor: 'none', headband: 'none', robot: 'robot' }
export function castOf(T) {
  const out = new Map(), seen = new Set()
  for (const f of [...T.fighters, T.boss]) {
    const W = dressOf(f, T)
    if (!f.head && BARE[W.head]) {
      if (W.sex === 'female' && (W.head === 'helm' || W.head === 'kabuto')) W.head = BARE[W.head]
      else if (!f.boss && seen.has(W.outfit + W.head)) W.head = BARE[W.head]
    }
    seen.add(W.outfit + W.head); out.set(f, W)
  }
  return out
}

// ---------- цвет ----------
const rgb = (h) => { const s = h.replace('#', ''), f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) }
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
export const shade = (h, k) => hex(rgb(h).map((v) => (k < 0 ? v * (1 + k) : v + (255 - v) * k)))
const lum = (h) => { const [r, g, b] = rgb(h); return (r * 0.3 + g * 0.59 + b * 0.11) / 255 }

export function makeWardrobe(K, F) {
  const { THREE: T, people } = K, C = makeTailor(K), skins = new Map(), tints = new Map()
  F.vertex = () => F.vc || (F.vc = weaponMat())
  function weaponMat() {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1 })
    // Прозрачность вершины 1: металл (пишет сборщик набора).
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vColor.a > 0.9 ? 0.82 : 0.0; roughnessFactor = vColor.a > 0.9 ? 0.26 : 0.75;').replace('#include <color_fragment>', 'diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2)) * (vColor.a > 0.9 ? 1.25 : 1.0);') }
    return m
  }
  function skinMat(sex, tone) {
    const key = sex + tone
    if (skins.has(key)) return skins.get(key)
    const n = sex === 'female' ? 'f_skin' : 'm_skin', base = new T.Color('#cf9a72'), c = new T.Color(tone || '#e0ac82'), k = new T.Color(Math.min(1.5, c.r / base.r), Math.min(1.5, c.g / base.g), Math.min(1.6, c.b / base.b))
    const m = new T.MeshStandardMaterial({ map: people.tex(n, true), normalMap: people.tex(n + '_n'), roughness: 0.58, color: k })
    skins.set(key, m)
    return m
  }
  // Вещи набора перекрашиваются: яркость рисунка остаётся, тон даёт цвет бойца; keep доля родных цветов.
  function tinted(name, col, keep) {
    const key = name + col + keep
    if (tints.has(key)) return tints.get(key)
    const orm = people.tex(name + '_orm'), m = new T.MeshStandardMaterial({ map: people.tex(name, true), normalMap: people.tex(name + '_n'), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, side: T.DoubleSide }), c = new T.Color(col)
    m.onBeforeCompile = (s) => {
      s.uniforms.uTint = { value: c }; s.uniforms.uKeep = { value: keep }
      s.fragmentShader = 'uniform vec3 uTint; uniform float uKeep;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float lumT = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(uTint * clamp(0.3 + lumT * 5.0, 0.25, 1.5), diffuseColor.rgb, uKeep);')
    }
    m.customProgramCacheKey = () => 'tint'
    tints.set(key, m)
    return m
  }
  const hairMat = (col) => F.mat('plate', col, { metalness: 0, roughness: 0.55 })

  function colors(f) {
    const L = f.look || {}, main = L.color || '#f3efe6', accent = L.accent || '#d8343c'
    return { main, pants: L.pants || shade(main, -0.35), accent, hair: L.hair || '#2a1d16', skin: L.skin || '#e0ac82', leather: '#5b3b26', dark: lum(main) < 0.2 ? shade(main, -0.3) : '#2a2430', metal: '#a9b1bf' }
  }
  /** Боец в наряде: скелет, меши, оружие в руках, ленты и плащ. */
  function dress(f, theme, cast) {
    const W = cast || dressOf(f, theme), sex = W.sex, rig = makeRig(K, sex), c = colors(f), sk = sex === 'female' ? 'f' : 'm', wsk = sk + 'w', covers = [], ribbons = []
    const ctx = {
      THREE: T, F, c, people, sex,
      shell(spec, mat, cover = true) { const m = rig.skin(C.shell(sex, spec), mat, sk); if (cover) covers.push(spec); return m },
      skirt: (o, mat) => rig.skin(C.skirt(sex, o), mat, sk),
      pack(part, col, keep = 0, cover) { for (const e of people.geo(sk + '_' + part)) rig.skin(e.geo, tinted(e.mat, col, keep), wsk); if (cover) covers.push(...[].concat(cover)) },
      // Жёсткая вещь в позе «руки в стороны» на кость.
      put(bone, mesh, own) { if (sex === 'female' && !own) { mesh.position.multiplyScalar(0.977) } rig.group.add(mesh); rig.group.updateMatrixWorld(true); rig.bone[bone].attach(mesh) },
      tail(bone, p, len, w, mat) { const h = C.height(sex); ribbons.push(makeRibbon(K, rig, bone, [0, 1, 2, 3].map((i) => [p[0], p[1] * h - (len * i) / 3, p[2] - 0.02 - i * 0.015]), () => w, mat, { cols: 1 })) },
      cape(mat, o = {}) { const h = C.height(sex), y0 = 1.47 * h, y1 = (o.y1 || 0.35) * h; ribbons.push(makeRibbon(K, rig, 'spine_03', [0, 1, 2, 3, 4].map((i) => [0, y0 - ((y0 - y1) * i) / 4, -0.17 - i * 0.02]), (v) => 0.17 + v * 0.17, mat, { cols: 10, bow: 0.05 })) },
    }
    ;(SUITS[W.outfit] || SUITS.gi)(ctx, W)
    headgear(ctx, W.head)
    face(ctx, W, rig, sk)
    const b = rig.skin(C.body(sex, covers), skinMat(sex, c.skin), sk)
    const R = { rig, group: rig.group, dress: W, body: b, ribbons, colors: c, weapon: null, shield: null }
    R.arm = (kind) => weaponOf(ctx, kind)
    R.weapon = weaponOf(ctx, W.weapon)
    if (W.shield !== 'none') R.shield = weaponOf(ctx, W.shield)
    const wide = W.build === 'heavy' ? 1.1 : W.build === 'slim' ? 0.94 : 1
    rig.group.userData.wide = wide
    rig.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    return R
  }
  function face(ctx, W, rig, sk) {
    const { c } = ctx
    for (const e of people.geo(sk + '_eyes')) rig.skin(e.geo, F.eye || (F.eye = new T.MeshStandardMaterial({ map: people.tex('eye', true), roughness: 0.2 })), e.skin)
    if (COVERS_FACE[W.head]) return
    for (const e of people.geo(sk + '_brow')) rig.skin(e.geo, hairMat(shade(c.hair, -0.3)), e.skin)
    const h = C.height(ctx.sex), hair = (n) => { for (const e of people.geo('h_' + n)) ctx.put('Head', new T.Mesh(fit(e.geo, n, h), hairMat(c.hair)), true) }
    if (W.beard) hair('beard')
    if (COVERS_HAIR[W.head]) { if (W.hair === 'long' && /horned|wizard|tricorne|cap|straw/.test(W.head)) ctx.tail('Head', [0, 1.66, -0.11], 0.34, 0.05, hairMat(c.hair)); return }
    if (W.hair === 'bald') return
    hair(W.hair === 'long' ? 'long' : W.hair === 'bun' ? 'bun' : W.hair === 'buzz' ? 'buzz' : 'short')
    if (W.hair === 'spiky') spikes(ctx)
  }
  // Причёски сняты с разных голов (длинные с женской, короткие с мужской): подгоняем по высоте.
  const low = new Map()
  function fit(g, name, h) {
    const key = name + h, dy = /long|bun/.test(name) ? (h === 1 ? 0.04 : 0) : h === 1 ? 0 : -0.038
    if (!dy) return g
    if (!low.has(key)) low.set(key, g.clone().translate(0, dy, 0))
    return low.get(key)
  }
  function spikes(ctx) {
    const m = hairMat(ctx.c.hair)
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * 6.2832 * 2.6, r = 0.02 + (i / 15) * 0.07, g = new T.ConeGeometry(0.026, 0.095, 6), o = new T.Mesh(g, m)
      o.position.set(Math.sin(a) * r, 1.815 - r * r * 5, Math.cos(a) * r * 1.1 - 0.025); o.rotation.set(Math.cos(a) * r * 7 - 0.25, 0, -Math.sin(a) * r * 7)
      ctx.put('Head', o)
    }
  }
  return { dress, tailor: C }
}

// ---------- наряды ----------
const boots = (x, m, top = 0.42) => x.shell({ id: 'boot' + top, trunk: [-1, top], thick: (a, y) => 0.014 + Math.max(0, y - top + 0.05) * 0.12, smooth: 3 }, m)
const bracers = (x, m) => x.shell({ id: 'brac', arm: [0.5, 0.7], thick: 0.014, smooth: 3 }, m)
const gloves = (x, m) => x.shell({ id: 'glove', arm: [0.62, 2], thick: 0.006, smooth: 0 }, m)
const belt = (x, m, y = 1.0, h = 0.05, t = 0.034) => x.shell({ id: 'belt' + y + h + t, trunk: [y, y + h], thick: t, smooth: 12, rim: 0.03 }, m, false)
const buckle = (x, m, y = 1.025) => x.put('pelvis', at(new x.THREE.Mesh(new x.THREE.TorusGeometry(0.026, 0.008, 6, 4), m), 0, y, 0.165))
const pants = (x, m, o = {}) => x.shell({ id: 'pants' + (o.id || ''), trunk: [o.y || 0.1, 1.03], thick: o.thick || ((a, y) => 0.016 + Math.max(0, 0.75 - y) * 0.02), smooth: 6 }, m)
const shirt = (x, m, o = {}) => x.shell({ id: 'shirt' + (o.id || ''), trunk: [o.y === undefined ? 0.96 : o.y, 1.525], arm: o.arm === undefined ? [0, 0.66] : o.arm, v: o.v, thick: o.thick || 0.016, smooth: o.smooth || 6 }, m)
const at = (o, x, y, z) => { o.position.set(x, y, z); return o }
// Наплечник: чаша на плече, растёт ярусами.
function pauldron(x, m, tiers = 2, r = 0.115) {
  const T = x.THREE
  for (const s of [-1, 1]) for (let i = 0; i < tiers; i++) { const o = new T.Mesh(new T.SphereGeometry(r - i * 0.008, 22, 12, 0, 6.2832, 0, 1.35), m); o.scale.set(1.05, 0.85, 1.05); o.rotation.z = -s * (0.28 + i * 0.42); x.put('upperarm_' + (s > 0 ? 'l' : 'r'), at(o, s * (0.205 + i * 0.045), 1.452 - i * 0.004, -0.055)) }
}
const SUITS = {
  gi(x, W) {
    const { F, c } = x, m = F.mat('cloth', c.main), a = F.mat('cloth', c.accent), v = [1.17, 0.42]
    pants(x, F.mat('cloth', c.main === c.pants ? c.main : c.pants), { id: 'wide', thick: (q, y) => 0.02 + Math.max(0, 0.8 - y) * 0.055 })
    x.shell({ id: 'gi', trunk: [0.98, 1.53], arm: [0, 0.5], v, thick: (q, y) => (y > 1.3 ? 0.018 + Math.max(0, q - 0.25) * 0.12 : y < 1 ? 0.034 + (1 - y) * 0.08 : 0.024), smooth: 8 }, m)
    x.shell({ id: 'lapel', trunk: [1.0, 1.54], v, keep: (q, y, z) => (z < -0.06 ? -1 : 0.034 - (Math.abs(q) - (y - v[0]) * v[1])), hole: 0.2, thick: 0.034, smooth: 8 }, F.mat('cloth', c.accent), false)
    x.skirt({ y0: 1.02, y1: 0.78, r: 0.185, flare: 0.06, folds: 0.04, slit: 0.22 }, m)
    belt(x, a, 0.985, 0.06, 0.05); x.tail('pelvis', [0.03, 1.0, 0.2], 0.3, 0.02, a); x.tail('pelvis', [-0.03, 1.0, 0.2], 0.25, 0.02, a)
    if (x.sex === 'female') x.shell({ id: 'wrap', trunk: [1.13, 1.4], thick: 0.008, smooth: 3 }, F.mat('cloth', '#f2eee6'))
    x.shell({ id: 'wrist', arm: [0.6, 0.79], thick: 0.006, smooth: 1 }, F.mat('cloth', '#ece6da'))
  },
  boxer(x) {
    const { F, c, THREE: T } = x, g = F.mat('leather', c.accent, { roughness: 0.35 })
    x.shell({ id: 'shorts', trunk: [0.62, 1.05], thick: (q, y) => 0.02 + Math.max(0, 0.95 - y) * 0.1, smooth: 8 }, F.mat('cloth', c.main, { roughness: 0.5 })); belt(x, F.mat('cloth', c.accent), 1.0, 0.07, 0.034)
    boots(x, F.mat('leather', c.pants), 0.3)
    if (x.sex === 'female') x.shell({ id: 'top', trunk: [1.16, 1.42], thick: 0.01, smooth: 2 }, F.mat('cloth', c.main))
    // Перчатка: шар с большим пальцем поверх кулака.
    for (const s of [-1, 1]) { const b = s > 0 ? 'hand_l' : 'hand_r', o = new T.Mesh(new T.SphereGeometry(0.083, 20, 14), g); o.scale.set(1.15, 0.95, 1.05); x.put(b, at(o, s * 0.82, 1.43, -0.045)); const t = new T.Mesh(new T.CapsuleGeometry(0.03, 0.05, 4, 10), g); t.rotation.z = s * 1.3; x.put(b, at(t, s * 0.79, 1.43, 0.035)); const k = new T.Mesh(new T.CylinderGeometry(0.052, 0.048, 0.09, 18), F.mat('cloth', '#f1ece2')); k.rotation.z = Math.PI / 2; x.put(b, at(k, s * 0.725, 1.435, -0.05)) }
  },
  street(x, W) {
    const { F, c } = x
    pants(x, F.mat('cloth', c.pants), { id: 'jeans' })
    shirt(x, F.mat('cloth', '#e9e6df'), { id: 'tee', arm: [0, 0.3], thick: 0.01, smooth: 3, y: 0.98 })
    x.shell({ id: 'jacket', trunk: [0.93, 1.535], arm: [0, 0.67], v: [0.9, 0.17], thick: (q, y) => 0.026 + (y < 1.02 ? 0.01 : 0), smooth: 7 }, F.mat('leather', c.main))
    x.shell({ id: 'collar', trunk: [1.485, 1.57], v: [1.3, 0.2], hole: 0.14, thick: 0.034, smooth: 6, keep: (q) => 0.13 - Math.abs(q) }, F.mat('leather', c.accent), false)
    x.shell({ id: 'cuff', arm: [0.62, 0.69], thick: 0.032, smooth: 6 }, F.mat('cloth', c.accent), false); x.shell({ id: 'hem', trunk: [0.925, 0.965], v: [0.9, 0.17], thick: 0.04, smooth: 8 }, F.mat('cloth', c.accent), false)
    boots(x, F.mat('leather', '#f2f0ec'), 0.13); x.shell({ id: 'sole', trunk: [-1, 0.022], thick: 0.024, smooth: 3 }, F.mat('leather', c.accent), false)
    x.shell({ id: 'mitt', arm: [0.68, 0.8], thick: 0.007, smooth: 0 }, F.mat('leather', '#26222a'))
  },
  ninja(x) {
    const { F, c } = x, m = F.mat('cloth', c.main), a = F.mat('cloth', c.accent), l = F.mat('leather', c.dark)
    pants(x, F.mat('cloth', c.pants), { id: 'nin', thick: (q, y) => (y < 0.45 ? 0.01 : 0.016 + Math.max(0, 0.9 - y) * 0.03) })
    x.shell({ id: 'ntop', trunk: [0.985, 1.56], arm: [0, 0.6], thick: (q, y) => (y < 1 ? 0.028 : 0.014), smooth: 5 }, m)
    x.shell({ id: 'nvest', trunk: [1.06, 1.53], v: [1.3, 0.5], hole: 0.17, thick: 0.024, smooth: 8 }, l, false)
    x.shell({ id: 'nwrap', trunk: [0.1, 0.43], thick: 0.013, smooth: 3 }, a, false); boots(x, l, 0.12); bracers(x, l); x.shell({ id: 'nmitt', arm: [0.68, 0.8], thick: 0.006, smooth: 0 }, l)
    belt(x, a, 0.99, 0.065, 0.034); x.tail('pelvis', [0.09, 1.0, -0.13], 0.42, 0.028, a)
    x.shell({ id: 'nscarf', trunk: [1.49, 1.585], keep: (q) => 0.14 - Math.abs(q), hole: 0.2, thick: 0.034, smooth: 6 }, a, false); x.tail('spine_03', [0.05, 1.52, -0.14], 0.6, 0.035, a); x.tail('spine_03', [-0.05, 1.52, -0.14], 0.5, 0.035, a)
  },
  samurai(x) {
    const { F, c, THREE: T } = x, lac = F.mat('scales', c.main), under = F.mat('cloth', c.dark), cord = F.mat('cloth', c.accent), gold = F.mat('plate', '#caa046')
    pants(x, F.mat('cloth', c.pants), { id: 'hakama', y: 0.36, thick: (q, y) => 0.02 + Math.max(0, 0.95 - y) * 0.11 })
    x.shell({ id: 'kosode', trunk: [0.95, 1.54], arm: [0, 0.6], v: [1.36, 0.5], thick: (q, y) => (y > 1.3 ? 0.02 + Math.max(0, q - 0.3) * 0.1 : 0.02), smooth: 7 }, under)
    x.shell({ id: 'do', trunk: [1.03, 1.47], hole: 0.16, thick: 0.036, smooth: 14, rim: 0.03 }, lac, false); x.shell({ id: 'doTop', trunk: [1.39, 1.475], hole: 0.16, thick: 0.041, smooth: 14, rim: 0.03 }, F.mat('plate', c.dark), false)
    belt(x, cord, 1.03, 0.045, 0.052)
    for (let i = 0; i < 6; i++) x.skirt({ y0: 1.03, y1: 0.7, r: 0.185, flare: 0.075, folds: 0, rows: 6, cols: 6, arc: [i * 60 + 3, i * 60 + 57] }, lac)
    for (const s of [-1, 1]) { const b = 'upperarm_' + (s > 0 ? 'l' : 'r'), o = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 0.25, 14, 1, true, 0.72, 1.7), lac), p = new T.Mesh(new T.CylinderGeometry(0.124, 0.124, 0.022, 14, 1, true, 0.72, 1.7), gold); o.rotation.z = p.rotation.z = Math.PI / 2; x.put(b, at(o, s * 0.31, 1.445, -0.055)); x.put(b, at(p, s * 0.19, 1.445, -0.055)) }
    x.shell({ id: 'kote', arm: [0.48, 0.76], thick: 0.016, smooth: 3 }, F.mat('plate', c.dark)); x.shell({ id: 'sune', trunk: [0.1, 0.44], thick: 0.02, smooth: 5 }, F.mat('plate', c.dark)); boots(x, F.mat('cloth', '#e8e2d4'), 0.11)
  },
  knight(x, W) {
    const { F, c } = x, p = F.mat('plate', c.metal), mail = F.mat('mail', '#8d95a3'), cl = F.mat('cloth', c.main), l = F.mat('leather', c.leather), gold = F.mat('plate', '#d9ab45')
    x.shell({ id: 'kmail', trunk: [0.8, 1.575], arm: [0, 0.6], thick: (q, y) => (y < 1 ? 0.03 : 0.014), smooth: 5 }, mail); pants(x, mail, { id: 'kleg', y: 0.05, thick: 0.01 })
    x.shell({ id: 'kchest', trunk: [1.07, 1.49], hole: 0.165, thick: (q, y, z) => 0.03 + (z > 0 ? Math.max(0, 0.05 - q) * 0.35 : 0), smooth: 16, rim: 0.03 }, p, false)
    x.shell({ id: 'kgorget', trunk: [1.48, 1.57], keep: (q) => 0.12 - Math.abs(q), hole: 0.2, thick: 0.03, smooth: 8 }, p, false)
    x.shell({ id: 'kcuis', trunk: [0.56, 0.86], keep: (q, y, z) => z + 0.04, thick: 0.026, smooth: 8 }, p, false); x.shell({ id: 'kgreave', trunk: [-1, 0.5], thick: (q, y) => (y < 0.1 ? 0.016 : 0.02), smooth: 6 }, p)
    const T = x.THREE; for (const s of ['l', 'r']) { const o = new T.Mesh(new T.SphereGeometry(0.068, 16, 10), p); o.scale.set(0.95, 1.15, 0.7); const g = s === 'l' ? 1 : -1; x.put('calf_' + s, at(o, g * 0.125, 0.505, 0.035)) }
    x.shell({ id: 'kgaunt', arm: [0.5, 2], thick: (q) => 0.008 + Math.max(0, 0.66 - q) * 0.12, smooth: 2 }, p); pauldron(x, p, 3, 0.125)
    // Котта: полотно цвета бойца спереди и сзади, с золотой каймой.
    for (const a of [[-38, 38], [142, 218]]) x.skirt({ y0: 1.05, y1: 0.52, r: 0.19, flare: 0.06, folds: 0.04, rows: 8, cols: 14, arc: a }, cl)
    x.shell({ id: 'kcoat', trunk: [1.04, 1.43], keep: (q) => 0.095 - Math.abs(q), thick: 0.045, smooth: 16, rim: 0.014 }, cl, false)
    belt(x, l, 1.03, 0.05, 0.052); buckle(x, gold, 1.055)
    if (W.head !== 'helm') x.cape(F.mat('cloth', c.accent), { y1: 0.45 })
  },
  viking(x) {
    const { F, c } = x, fur = F.mat('cloth', '#6e533c', { roughness: 1 })
    x.pack('peasant_body', c.main, 0.1, { trunk: [1.0, 1.5], arm: [0, 0.3], margin: 0.02 }); x.pack('peasant_legs', c.pants, 0.1, { trunk: [0.44, 1.05] }); x.pack('ranger_feet', c.leather, 0.4, { trunk: [-1, 0.46], margin: 0.03 })
    if (x.sex === 'female') x.pack('peasant_arms', c.main, 0.2, { arm: [0.2, 0.62] })
    x.shell({ id: 'fur', trunk: [1.36, 1.565], arm: [0, 0.29], thick: (q, y, z) => 0.045 + 0.022 * Math.sin(q * 90 + y * 60) * Math.sin(z * 80 + y * 45), smooth: 8, rim: 0.05 }, fur, false)
    bracers(x, F.mat('leather', c.leather)); belt(x, F.mat('leather', c.leather), 1.0, 0.065, 0.045); buckle(x, F.mat('plate', '#c9a24a'), 1.03)
    x.skirt({ y0: 1.02, y1: 0.72, r: 0.19, flare: 0.06, folds: 0.1, n: 22 }, fur)
  },
  ranger(x, W) {
    const { c } = x
    x.pack('ranger_body', c.main, 0.15, { trunk: [0.98, 1.5], margin: 0.02 }); x.pack('ranger_legs', c.pants, 0.15, { trunk: [0.46, 1.06] }); x.pack('ranger_arms', c.main, 0.2, { arm: [0.19, 0.62] }); x.pack('ranger_feet', c.leather, 0.5, { trunk: [-1, 0.46], margin: 0.03 }); x.pack('ranger_bracer', c.leather, 0.6); x.pack('ranger_belt', c.leather, 0.7); x.pack('ranger_pauldron', c.accent, 0.5); x.pack('ranger_knee', c.leather, 0.5)
    if (W.head !== 'hood') x.cape(x.F.mat('cloth', c.accent), { y1: 0.5 })
  },
  peasant(x) { const { c } = x; x.pack('peasant_body', c.main, 0.15, { trunk: [0.98, 1.5], arm: [0, 0.3], margin: 0.02 }); x.pack('peasant_legs', c.pants, 0.15, { trunk: [0.44, 1.05] }); x.pack('peasant_arms', c.accent, 0.4); x.pack('peasant_feet', c.leather, 0.6, { trunk: [-1, 0.42], margin: 0.03 }) },
  mage(x, W) {
    const { F, c } = x, m = F.mat('cloth', c.main), a = F.mat('cloth', c.accent), gold = F.mat('plate', '#d9ab45')
    x.shell({ id: 'robe', trunk: [0.93, 1.545], arm: [0, 0.69], v: [1.42, 0.5], thick: (q, y) => (y > 1.3 ? 0.018 + Math.max(0, q - 0.4) * 0.26 : 0.022), smooth: 9 }, m)
    x.skirt({ y0: 1.05, y1: 0.1, r: 0.185, flare: 0.2, folds: 0.1, n: 14, slit: 0.1, rows: 12 }, m); x.skirt({ y0: 1.04, y1: 0.14, r: 0.197, flare: 0.205, folds: 0.03, rows: 10, cols: 8, arc: [-17, 17] }, a)
    pants(x, F.mat('cloth', c.pants), { id: 'mpants', thick: 0.012 }); boots(x, F.mat('leather', c.leather), 0.28)
    x.shell({ id: 'mantle', trunk: [1.37, 1.56], arm: [0, 0.3], v: [1.46, 0.6], thick: (q, y) => 0.036 + Math.max(0, q - 0.1) * 0.06, smooth: 10, rim: 0.03 }, a, false)
    x.shell({ id: 'mcuff', arm: [0.635, 0.7], thick: (q) => 0.03 + Math.max(0, q - 0.4) * 0.26, smooth: 9 }, a, false); belt(x, F.mat('leather', c.leather), 1.02, 0.045, 0.036); buckle(x, gold, 1.045)
    if (W.head === 'crown' || W.head === 'circlet') x.cape(a, { y1: 0.25 })
  },
  monk(x) {
    const { F, c, THREE: T } = x, m = F.mat('cloth', c.main), a = F.mat('cloth', c.accent)
    pants(x, F.mat('cloth', c.pants), { id: 'monk', y: 0.36, thick: (q, y) => 0.018 + Math.max(0, 0.9 - y) * 0.08 }); x.shell({ id: 'mwrap', trunk: [0.08, 0.38], thick: 0.01, smooth: 3 }, F.mat('cloth', '#ece4d2')); boots(x, F.mat('cloth', c.dark), 0.1)
    // Одеяние через одно плечо.
    x.shell({ id: 'kesa', trunk: [0.9, 1.54], hole: 0.2, keep: (q, y) => (y > 1.1 ? 0.9 * (q + 0.16 - (y - 1.1) * 0.42) : 1), thick: 0.024, smooth: 8 }, m); x.shell({ id: 'kesaEdge', trunk: [1.0, 1.545], hole: 0.2, keep: (q, y) => 0.022 - Math.abs(q + 0.14 - (y - 1.1) * 0.42), thick: 0.032, smooth: 8 }, a, false)
    if (x.sex === 'female') x.shell({ id: 'wrap', trunk: [1.13, 1.4], thick: 0.008, smooth: 3 }, F.mat('cloth', '#f2eee6'))
    x.skirt({ y0: 1.02, y1: 0.62, r: 0.19, flare: 0.07, folds: 0.08, slit: 0.35 }, m); belt(x, a, 0.99, 0.065, 0.044); x.tail('pelvis', [0.05, 1.0, 0.19], 0.36, 0.025, a); bracers(x, F.mat('cloth', a.color ? c.accent : c.main))
    for (let i = 0; i < 22; i++) { const u = (i / 22) * 6.2832, o = new T.Mesh(new T.SphereGeometry(0.0155, 10, 8), F.mat('flat', '#5a2f1a', { roughness: 0.3 })), z = Math.cos(u); x.put('spine_03', at(o, Math.sin(u) * 0.105, z > 0 ? 1.5 - z * 0.15 : 1.505 - z * 0.01, z > 0 ? 0.055 + Math.sin(Math.min(1, z * 1.4) * 1.57) * 0.07 : z * 0.1 - 0.02)) }
  },
  royal(x, W) {
    const { F, c, THREE: T } = x, m = F.mat('cloth', c.main, { roughness: 0.6 }), gold = F.mat('plate', '#dcae48', { roughness: 0.28 }), p = F.mat('plate', shade(c.metal, -0.25)), fur = F.mat('cloth', '#efe8dc', { roughness: 1 })
    x.shell({ id: 'rmail', trunk: [0.99, 1.56], arm: [0, 0.62], thick: 0.016, smooth: 6 }, m); pants(x, F.mat('cloth', c.pants), { id: 'rp', y: 0.05 })
    x.shell({ id: 'rchest', trunk: [1.08, 1.49], hole: 0.165, thick: (q, y, z) => 0.03 + (z > 0 ? Math.max(0, 0.05 - q) * 0.35 : 0), smooth: 16, rim: 0.03 }, p, false); x.shell({ id: 'rtrim', trunk: [1.07, 1.1], thick: 0.038, smooth: 16, rim: 0.03 }, gold, false); x.shell({ id: 'rrib', trunk: [1.08, 1.47], keep: (q, y, z) => (z < 0 ? -1 : 0.013 - Math.abs(q)), thick: 0.054, smooth: 16 }, gold, false)
    x.skirt({ y0: 1.05, y1: 0.3, r: 0.187, flare: 0.13, folds: 0.07, slit: 0.12, rows: 10 }, m)
    x.shell({ id: 'rgr', trunk: [-1, 0.48], thick: 0.018, smooth: 6 }, p); x.shell({ id: 'rgl', arm: [0.5, 2], thick: (q) => 0.008 + Math.max(0, 0.66 - q) * 0.12, smooth: 2 }, p); pauldron(x, p, 2, 0.13); pauldron(x, gold, 1, 0.105)
    belt(x, gold, 1.03, 0.04, 0.042); x.cape(F.mat('cloth', c.accent, { roughness: 0.7 }), { y1: 0.12 })
    x.shell({ id: 'rfur', trunk: [1.47, 1.575], keep: (q) => 0.17 - Math.abs(q), hole: 0.2, thick: (q, y, z) => 0.04 + 0.014 * Math.sin(q * 110 + y * 60) * Math.sin(z * 90), smooth: 8, rim: 0.05 }, fur, false)
  },
  sultan(x) {
    const { F, c } = x, gold = F.mat('plate', '#dcae48', { roughness: 0.3 }), a = F.mat('cloth', c.accent)
    pants(x, F.mat('cloth', c.pants, { roughness: 0.7 }), { id: 'harem', y: 0.16, thick: (q, y) => 0.02 + Math.max(0, Math.sin(Math.min(1, Math.max(0, (0.95 - y) / 0.75)) * 3.1)) * 0.045 })
    x.shell({ id: 'svest', trunk: [0.97, 1.52], hole: 0.21, v: [0.95, 0.22], thick: 0.022, smooth: 7 }, F.mat('cloth', c.main)); x.shell({ id: 'svedge', trunk: [0.97, 1.525], hole: 0.21, v: [0.95, 0.22], keep: (q, y, z) => (z < -0.02 ? -1 : 0.018 - (Math.abs(q) - (y - 0.95) * 0.22)), thick: 0.03, smooth: 7 }, gold, false)
    if (x.sex === 'female') x.shell({ id: 'top', trunk: [1.16, 1.42], thick: 0.012, smooth: 2 }, a)
    belt(x, a, 0.97, 0.1, 0.042); x.tail('pelvis', [0.1, 1.0, 0.17], 0.45, 0.035, a); buckle(x, gold, 1.02); bracers(x, gold); x.shell({ id: 'armlet', arm: [0.3, 0.33], thick: 0.016, smooth: 3 }, gold, false); boots(x, F.mat('leather', c.accent), 0.11); x.shell({ id: 'sank', trunk: [0.13, 0.17], thick: 0.026, smooth: 4 }, gold, false)
  },
  pirate(x) {
    const { F, c } = x, m = F.mat('cloth', c.main), gold = F.mat('plate', '#dcae48')
    pants(x, F.mat('cloth', c.pants), { id: 'pir', y: 0.4, thick: (q, y) => 0.018 + Math.max(0, 0.9 - y) * 0.05 }); shirt(x, F.mat('cloth', '#efe9dc'), { id: 'pshirt', v: [1.3, 0.4], thick: 0.014, smooth: 6 }); boots(x, F.mat('leather', c.leather), 0.46)
    x.shell({ id: 'pcoat', trunk: [0.96, 1.54], arm: [0, 0.6], v: [0.8, 0.2], thick: (q, y) => (y > 1.3 ? 0.028 + Math.max(0, q - 0.4) * 0.1 : 0.03), smooth: 8 }, m); x.skirt({ y0: 1.0, y1: 0.42, r: 0.195, flare: 0.13, folds: 0.07, slit: 0.75 }, m)
    x.shell({ id: 'pcuff', arm: [0.52, 0.61], thick: (q) => 0.042 + Math.max(0, q - 0.4) * 0.1, smooth: 8 }, F.mat('cloth', c.accent), false); x.shell({ id: 'pedge', trunk: [0.97, 1.545], v: [0.8, 0.2], keep: (q, y, z) => (z < -0.02 ? -1 : 0.022 - (Math.abs(q) - (y - 0.8) * 0.2)), thick: 0.038, smooth: 8 }, gold, false)
    belt(x, F.mat('cloth', c.accent), 0.98, 0.08, 0.026); buckle(x, gold, 1.02)
  },
  soldier(x) {
    const { F, c } = x, m = F.mat('cloth', c.main), v = F.mat('leather', c.dark), T = x.THREE
    pants(x, F.mat('cloth', c.pants), { id: 'sol', thick: (q, y) => 0.02 + (y > 0.55 && y < 0.8 ? 0.012 : 0) }); shirt(x, m, { id: 'solsh' }); boots(x, v, 0.3); x.shell({ id: 'vest', trunk: [1.02, 1.48], hole: 0.16, thick: 0.04, smooth: 14, rim: 0.03 }, v, false); gloves(x, v); belt(x, v, 0.99, 0.045, 0.036)
    for (let i = -1; i <= 1; i++) { const o = new T.Mesh(new T.BoxGeometry(0.07, 0.1, 0.045), m); x.put('spine_02', at(o, i * 0.082, 1.13, 0.155 - Math.abs(i) * 0.016)) }
    x.shell({ id: 'knee', trunk: [0.43, 0.57], keep: (q, y, z) => z + 0.01, thick: 0.03, smooth: 6 }, v, false); x.shell({ id: 'patch', arm: [0.27, 0.34], thick: 0.022, smooth: 6 }, F.mat('cloth', c.accent), false)
  },
  cyber(x) {
    const { F, c } = x, s = F.mat('leather', c.dark), p = F.mat('plate', c.main, { metalness: 0.55, roughness: 0.35 }), g = F.mat('glow', c.accent)
    x.shell({ id: 'csuit', trunk: [-1, 1.56], arm: [0, 2], thick: 0.006, smooth: 1 }, s); x.shell({ id: 'cchest', trunk: [1.16, 1.49], hole: 0.16, v: [1.43, 1.2], thick: 0.032, smooth: 12, rim: 0.03 }, p, false); x.shell({ id: 'cabs', trunk: [1.03, 1.13], keep: (q, y, z) => z, thick: 0.022, smooth: 8 }, p, false)
    x.shell({ id: 'cshin', trunk: [0.06, 0.48], keep: (q, y, z) => z + 0.06, thick: 0.022, smooth: 5 }, p, false); x.shell({ id: 'cthigh', trunk: [0.6, 0.86], keep: (q, y, z) => q - 0.1, thick: 0.02, smooth: 6 }, p, false); x.shell({ id: 'cfore', arm: [0.5, 0.71], thick: 0.022, smooth: 5 }, p, false); pauldron(x, p, 2, 0.112)
    for (const [id, o] of Object.entries({ g1: { trunk: [1.19, 1.205], thick: 0.038 }, g2: { arm: [0.585, 0.6], thick: 0.028 }, g3: { trunk: [0.3, 0.312], thick: 0.028 }, g4: { trunk: [0.995, 1.008], thick: 0.022 }, g5: { arm: [0.4, 0.41], thick: 0.014 } })) x.shell({ id: 'cglow' + id, smooth: 10, rim: 0.006, ...o }, g, false)
  },
  robot(x) {
    const { F, c } = x, p = F.mat('plate', c.main, { metalness: 0.7, roughness: 0.32 }), d = F.mat('plate', '#30343d'), g = F.mat('glow', c.accent), a = F.mat('plate', c.pants, { metalness: 0.6 }), T = x.THREE
    x.shell({ id: 'rbase', trunk: [-1, 1.58], arm: [0, 2], thick: 0.004, smooth: 8 }, d); x.shell({ id: 'rbch', trunk: [1.13, 1.5], hole: 0.175, thick: (q, y, z) => 0.05 + (z > 0 ? 0.02 : 0), smooth: 22, rim: 0.04 }, p, false); x.shell({ id: 'rbpel', trunk: [0.83, 1.0], thick: 0.034, smooth: 16, rim: 0.03 }, a, false)
    for (const y of [1.03, 1.065, 1.1]) x.shell({ id: 'rbr' + y, trunk: [y - 0.012, y + 0.012], thick: 0.026, smooth: 18 }, p, false)
    x.shell({ id: 'rbth', trunk: [0.57, 0.8], thick: 0.034, smooth: 14, rim: 0.03 }, p, false); x.shell({ id: 'rbsh', trunk: [0.1, 0.46], thick: (q, y) => 0.03 + y * 0.03, smooth: 12, rim: 0.03 }, p, false); x.shell({ id: 'rbft', trunk: [-1, 0.085], thick: 0.03, smooth: 6 }, a, false)
    x.shell({ id: 'rbua', arm: [0.27, 0.43], thick: 0.026, smooth: 12, rim: 0.02 }, a, false); x.shell({ id: 'rbfa', arm: [0.49, 0.71], thick: (q) => 0.026 + (q - 0.49) * 0.08, smooth: 12, rim: 0.03 }, p, false); pauldron(x, p, 1, 0.145)
    const core = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.02, 24), g); core.rotation.x = Math.PI / 2; x.put('spine_03', at(core, 0, 1.35, 0.185)); const ring = new T.Mesh(new T.TorusGeometry(0.056, 0.012, 8, 24), d); x.put('spine_03', at(ring, 0, 1.35, 0.185))
  },
  hero(x) {
    const { F, c } = x, m = F.mat('cloth', c.main, { roughness: 0.55 }), a = F.mat('cloth', c.accent, { roughness: 0.55 })
    x.shell({ id: 'hsuit', trunk: [0.08, 1.55], arm: [0, 0.72], thick: 0.005, smooth: 1 }, m); x.shell({ id: 'htr', trunk: [0.83, 1.03], thick: 0.013, smooth: 3 }, a, false); boots(x, a, 0.43); x.shell({ id: 'hgl', arm: [0.53, 2], thick: (q) => 0.008 + Math.max(0, 0.6 - q) * 0.12, smooth: 1 }, a); belt(x, F.mat('plate', '#e0b040'), 1.0, 0.045, 0.026); x.cape(a, { y1: 0.2 })
  },
  beast(x) {
    const { F, c } = x, l = F.mat('leather', c.main), fur = F.mat('cloth', c.pants, { roughness: 1 })
    x.skirt({ y0: 1.01, y1: 0.6, r: 0.18, flare: 0.07, folds: 0.14, n: 18 }, fur); x.shell({ id: 'bsh', trunk: [0.78, 1.02], thick: 0.012, smooth: 5 }, fur); belt(x, l, 0.98, 0.075, 0.036); bracers(x, l); x.shell({ id: 'bwrap', trunk: [0.08, 0.36], thick: 0.014, smooth: 3 }, l); pauldron(x, F.mat('plate', c.dark), 2, 0.12)
    if (x.sex === 'female') x.shell({ id: 'top', trunk: [1.16, 1.42], thick: 0.012, smooth: 2 }, l)
    x.shell({ id: 'bstrap', trunk: [1.0, 1.52], hole: 0.2, keep: (q, y) => 0.028 - Math.abs(q * 0.8 + 0.1 - (y - 1.1) * 0.5), thick: 0.014, smooth: 5 }, l, false)
  },
}
