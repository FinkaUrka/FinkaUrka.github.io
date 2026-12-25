/*
 * genre-fight-pack.js: чтение набора golem-fight@1 (люди, движения, детали арен) для 3D-вида файтинга. Набор
 * собирает scripts/golem-fight-pack.mjs в своём виде: файтинг живёт на странице Phaser без importmap, поэтому здесь
 * только three.module.min.js по относительному адресу, без GLTFLoader.
 *
 *   const K = await loadPeople()                   // { THREE, people, moves } один раз на страницу
 *   const A = await loadPlace('old')               // детали арены: A.geo('wall') -> [{ geo, mat }], A.material(mat, make)
 */
export const FIGHT_DIR = 'golem-fight@1'
// Игра одним файлом («Играть.html»): файлы лежат в самой странице по путям lib/..., соседней папки у неё нет.
export const libUrl = (rel) => (globalThis.__golemPlayFiles ? new URL('lib/' + rel, location.href) : new URL('../' + rel, import.meta.url)).href
const DIR = () => libUrl(FIGHT_DIR + '/')
let threeP = null
export const loadThree = () => threeP || (threeP = import('../three@0.170.0/build/three.module.min.js').catch((e) => { threeP = null; throw e }))

const files = new Map()
const bytes = (name) => {
  if (!files.has(name)) files.set(name, fetch(DIR() + name).then((r) => { if (!r.ok) throw new Error('fight: ' + name + ' ' + r.status); return r.arrayBuffer() }).catch((e) => { files.delete(name); throw e }))
  return files.get(name)
}

/** Разбор файла GFP1: шапка, массивы (deflate-raw), картинки. Без DOM: тесты под node. */
export async function parsePack(buf) {
  const d = new DataView(buf)
  if (d.getUint32(0, false) !== 0x47465031) throw new Error('fight: not a GFP1 file')
  const n = d.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), z = d.getUint32(8 + n, true), at = 12 + n
  const data = await new Response(new Blob([new Uint8Array(buf, at, z)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
  return { head, data, image: (name) => { const t = head.tex[name]; return t ? new Uint8Array(buf, at + z + t.o, t.n) : null } }
}
const spread = (src, n, size, lo, hi) => {
  const out = new Float32Array(n * size)
  for (let k = 0; k < size; k++) { const a = lo[k], m = (hi[k] - a) / 65535; for (let i = k; i < out.length; i += size) out[i] = a + src[i] * m }
  return out
}

/** Набор с геометрией three: geo(имя) список кусков { geo, mat, skin }, tex(имя), skin(имя). */
export function openPack(THREE, P) {
  const { head, data } = P, geos = new Map(), texs = new Map(), skins = new Map(), mats = new Map()
  const waits = []
  const G = {
    head, has: (n) => !!head.meshes[n],
    geo(name) {
      if (geos.has(name)) return geos.get(name)
      const list = (head.meshes[name] || []).map((e) => {
        const g = new THREE.BufferGeometry(), n = e.n
        g.setAttribute('position', new THREE.BufferAttribute(spread(new Uint16Array(data, e.p.o, n * 3), n, 3, e.p.lo, e.p.hi), 3))
        g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, e.r, n * 3), 3, true))
        if (e.u) g.setAttribute('uv', new THREE.BufferAttribute(spread(new Uint16Array(data, e.u.o, n * 2), n, 2, e.u.lo, e.u.hi), 2))
        if (e.c !== undefined) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(data, e.c, n * 4), 4, true))
        if (e.j !== undefined) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(data, e.j, n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(data, e.w, n * 4), 4, true)) }
        g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(data, e.i, e.k) : new Uint16Array(data, e.i, e.k), 1))
        return { geo: g, mat: e.m, skin: e.s }
      })
      geos.set(name, list)
      return list
    },
    tex(name, srgb) {
      if (!name || !head.tex[name]) return null
      if (texs.has(name)) return texs.get(name)
      const t = new THREE.Texture()
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4
      if (srgb) t.colorSpace = THREE.SRGBColorSpace
      texs.set(name, t)
      const w = createImageBitmap(new Blob([P.image(name)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then((b) => { t.image = b; t.needsUpdate = true })
      waits.push(w)
      return t
    },
    // Картинки приходят сами; ready: все заказанные на этот миг.
    ready: () => Promise.all(waits.splice(0)),
    mat: (name) => head.mats[name] || {},
    material(name, make) { if (!mats.has(name)) mats.set(name, make(head.mats[name] || {}, name)); return mats.get(name) },
    skin(name) {
      if (skins.has(name)) return skins.get(name)
      const s = head.skins[name], n = s.names.length, trs = new Float32Array(data, s.trs, n * 10), inv = new Float32Array(data, s.inv, n * 16)
      const out = { names: s.names, parent: s.parent, trs, inverses: s.names.map((_, i) => new THREE.Matrix4().fromArray(inv, i * 16)) }
      skins.set(name, out)
      return out
    },
  }
  return G
}

// Движения: [uint32 длина шапки][JSON][int16 повороты][float32 сдвиги таза].
export function parseMoves(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
  const a = 4 + n, pelAt = a + (head.rot + (head.rot % 2)) * 2
  return { fps: head.fps, bones: head.bones, pelvis: head.pelvis, clips: head.clips, rot: new Int16Array(buf, a, head.rot), pel: pelAt % 4 ? new Float32Array(buf.slice(pelAt)) : new Float32Array(buf, pelAt, head.pel) }
}

let peopleP = null
export function loadPeople() {
  if (!peopleP) {
    peopleP = Promise.all([loadThree(), bytes('people.bin').then(parsePack), bytes('moves.bin')]).then(([THREE, p, m]) => ({ THREE, people: openPack(THREE, p), moves: parseMoves(m) }))
    peopleP.catch(() => { peopleP = null })
  }
  return peopleP
}
const places = new Map()
export function loadPlace(kind) {
  if (!places.has(kind)) { const p = Promise.all([loadThree(), bytes('place-' + kind + '.bin').then(parsePack)]).then(([THREE, f]) => openPack(THREE, f)); p.catch(() => places.delete(kind)); places.set(kind, p) }
  return places.get(kind)
}
