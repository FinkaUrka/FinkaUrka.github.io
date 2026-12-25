/*
 * genre-fight-rig.js: скелет бойца файтинга в 3D и работа с позами. Поза: повороты 20 костей и сдвиг таза; клипы
 * набора golem-fight@1 (30 кадров в секунду) и свои позы ударов (genre-fight-pose.js) одного вида, поэтому их можно
 * смешивать. Тело лицом +Z, ноги в нуле, рост мужчины 1,83 м.
 *
 *   const P = makePose(M); sample(M, 'Punch_Jab', 0.2, P)      // поза клипа в секунде t (loop: по кругу)
 *   blend(P, Q, 0.5, P)                                        // смесь поз
 *   const R = makeRig(K, 'male'); R.set(P); R.skin('m_body')   // кости и кожа на них
 */
export const makePose = (M) => ({ q: new Float32Array(M.bones.length * 4), p: new Float32Array(3) })
export const copyPose = (a, b) => { b.q.set(a.q); b.p.set(a.p); return b }
export const lengthOf = (M, name) => (M.clips[name] ? (M.clips[name].n - 1) / M.fps : 0)

function mix4(a, i, b, j, t, o, k) {
  const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -t : t, w = 1 - t
  const x = a[i] * w + b[j] * s, y = a[i + 1] * w + b[j + 1] * s, z = a[i + 2] * w + b[j + 2] * s, v = a[i + 3] * w + b[j + 3] * s, l = 1 / (Math.hypot(x, y, z, v) || 1)
  o[k] = x * l; o[k + 1] = y * l; o[k + 2] = z * l; o[k + 3] = v * l
}
// Поза клипа в секунде t: между кадрами по нормированной прямой (шаг 1/30 с, разницы не видно).
export function sample(M, name, t, out, loop) {
  const c = M.clips[name]
  if (!c) return out
  let f = t * M.fps
  const last = c.n - 1
  if (loop) f = ((f % last) + last) % last; else f = Math.max(0, Math.min(last, f))
  const i = Math.min(last - 1, Math.floor(f)), u = f - i, nb = M.bones.length, A = c.r + i * nb * 4, B = A + nb * 4
  for (let k = 0; k < nb * 4; k += 4) mix4(M.rot, A + k, M.rot, B + k, u, out.q, k)
  const pa = c.p + i * 3
  for (let k = 0; k < 3; k++) out.p[k] = M.pel[pa + k] * (1 - u) + M.pel[pa + 3 + k] * u
  return out
}
// Смесь a и b с долей t в out; mask: доли по костям (Float32Array) или null.
export function blend(a, b, t, out, mask) {
  for (let i = 0, k = 0; i < a.q.length; i += 4, k++) mix4(a.q, i, b.q, i, mask ? t * mask[k] : t, out.q, i)
  const u = mask ? t * mask[0] : t
  for (let k = 0; k < 3; k++) out.p[k] = a.p[k] * (1 - u) + b.p[k] * u
  return out
}

const FIST = { index: [1.25, 1.5, 1.1], middle: [1.3, 1.55, 1.1], ring: [1.35, 1.55, 1.1], pinky: [1.4, 1.5, 1.1] }
export function makeRig(K, sex) {
  const { THREE, people, moves: M } = K, S = people.skin(sex === 'female' ? 'f' : 'm'), group = new THREE.Group(), bone = {}, list = []
  S.names.forEach((n, i) => {
    const b = new THREE.Bone(), t = S.trs, o = i * 10
    b.name = n; b.position.set(t[o], t[o + 1], t[o + 2]); b.quaternion.set(t[o + 3], t[o + 4], t[o + 5], t[o + 6]); b.scale.set(t[o + 7], t[o + 8], t[o + 9])
    bone[n] = b; list.push(b)
  })
  S.parent.forEach((p, i) => (p >= 0 ? list[p] : group).add(list[i]))
  const order = M.bones.map((n) => bone[n]), base = bone.pelvis.position.clone(), k = base.z / M.pelvis[2], rest = {}
  for (const b of list) rest[b.name] = b.quaternion.clone()
  const q = new THREE.Quaternion(), e = new THREE.Euler()
  // Кулаки: сгиб пальцев (в клипах пальцев нет), v 0..1; side: 'l', 'r' или обе.
  function fists(v, side) {
    for (const s of side ? [side] : ['l', 'r']) {
      for (const f of Object.keys(FIST)) for (let i = 0; i < 3; i++) { const b = bone[f + '_0' + (i + 1) + '_' + s]; if (b) b.quaternion.copy(rest[b.name]).multiply(q.setFromEuler(e.set(FIST[f][i] * v, 0, 0))) }
      const g = s === 'l' ? 1 : -1, T = [[0.25, 0, 0.35 * g], [0.7, 0, 0], [0.7, 0, 0]]
      T.forEach((a, i) => { const b = bone['thumb_0' + (i + 1) + '_' + s]; if (b) b.quaternion.copy(rest[b.name]).multiply(q.setFromEuler(e.set(a[0] * v, a[1] * v, a[2] * v))) })
    }
  }
  fists(1)
  const skeletons = {}
  const skeleton = (name) => skeletons[name] || (skeletons[name] = new THREE.Skeleton(people.skin(name).names.map((n) => bone[n] || bone.root || list[0]), people.skin(name).inverses))
  return {
    group, bone, order, rest, k, sex, fists, skeleton,
    /** Кожа на кости: geo со скелетом набора skin (имя из people.bin). */
    skin(geo, mat, skin) {
      const m = new THREE.SkinnedMesh(geo, mat)
      m.frustumCulled = false
      m.bind(skeleton(skin), new THREE.Matrix4())
      group.add(m)
      return m
    },
    set(P) {
      for (let i = 0; i < order.length; i++) order[i].quaternion.fromArray(P.q, i * 4)
      bone.pelvis.position.set(P.p[0] * k, P.p[1] * k, P.p[2] * k)
    },
    get(P) {
      for (let i = 0; i < order.length; i++) order[i].quaternion.toArray(P.q, i * 4)
      P.p[0] = bone.pelvis.position.x / k; P.p[1] = bone.pelvis.position.y / k; P.p[2] = bone.pelvis.position.z / k
      return P
    },
    dispose() { for (const s of Object.values(skeletons)) s.dispose(); group.removeFromParent() },
  }
}
