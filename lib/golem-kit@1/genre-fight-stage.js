/*
 * genre-fight-stage.js: арены файтинга в 3D (12 видов темы: castle throne dojo temple forest beach cave street rooftop
 * lab ship ring). Детали из набора golem-fight@1, полы и стены с рисунками golem-tex@1, остальное кодом. Метры:
 * середина арены в нуле, пол y = 0, бойцы идут вдоль x при z = 0, задник уходит в минус z.
 *
 *   const A = await buildStage(K, renderer, { kind, floor, time, light }, { setting, soft })
 *   A.group, A.sky, A.fog, A.env; A.step(t, dt); A.dispose()
 */
import { loadPlace, libUrl } from './genre-fight-pack.js'

const TEX = () => libUrl('golem-tex@1/')
const TIME = {
  day: { top: '#1f66c8', hor: '#a9d2ee', sun: '#fff2d8', sunI: 3.1, amb: 1.15, dim: 0.86, sunAt: [-0.45, 0.75, 0.5], ridge: '#7f9bb5', star: 0, cloud: 0.75 },
  dusk: { top: '#3b3a78', hor: '#ff9d5c', sun: '#ffd9b4', sunI: 2.8, amb: 1.0, dim: 0.78, sunAt: [0.55, 0.42, 0.6], ridge: '#6a4a6c', star: 0.25, cloud: 0.8 },
  night: { top: '#0a1030', hor: '#2c3d74', sun: '#dbe5ff', sunI: 2.7, amb: 0.95, dim: 0.56, sunAt: [-0.5, 0.7, 0.55], ridge: '#1a2448', star: 1, cloud: 0.4 },
}
const FLOOR = { wood: ['medieval-toon-planks', 2.6, 0.8], stone: ['medieval-toon-cobblestone', 3, 0.85], mat: ['', 2, 0.9], asphalt: ['modern-toon-asphalt', 4, 0.75], sand: ['modern-toon-beach-sand', 4, 1], metal: ['space-toon-deck-panels', 3, 0.6], grass: ['medieval-toon-grass', 3.4, 0.95] }
const rnd = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
const IN = { throne: 1, lab: 1, cave: 1, ring: 1 } // под крышей: неба нет

export async function buildStage(K, renderer, arena, o = {}) {
  const T = K.THREE, t0 = TIME[arena.time] || TIME.day, kind = arena.kind, sealed = !!IN[kind], group = new T.Group(), R = rnd(7 + kind.length * 13), ticks = [], own = [], tex = new Map()
  const dimC = new T.Color(1, 1, 1).multiplyScalar(t0.dim); if (arena.time === 'night') dimC.multiply(new T.Color('#d3dcff')); if (arena.time === 'dusk') dimC.multiply(new T.Color('#ffece0'))
  const keep = (x) => { own.push(x); return x }
  const loads = []
  function tx(name, rep, nor) {
    const key = name + rep + (nor || '')
    if (tex.has(key)) return tex.get(key)
    const t = keep(new T.Texture()); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8
    if (!nor) t.colorSpace = T.SRGBColorSpace
    loads.push(new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { t.image = i; t.needsUpdate = true; ok() }; i.onerror = ok; i.src = TEX() + name + (nor ? '_n' : '') + '.jpg' }))
    tex.set(key, t)
    return t
  }
  const tone = (c, k = 1) => new T.Color(c).multiply(dimC).multiplyScalar(k)
  const flat = (c, p = {}) => keep(new T.MeshStandardMaterial({ color: tone(c), roughness: 0.85, ...p }))
  const lit = (name, rep, c = '#ffffff', p = {}) => keep(new T.MeshStandardMaterial({ map: tx(name, rep), normalMap: tx(name, rep, 1), color: tone(c), roughness: 0.88, ...p }))
  const glow = (c, k = 1) => keep(new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) }))
  const mesh = (g, m, x = 0, y = 0, z = 0, ry = 0) => { const a = new T.Mesh(keep(g), m); a.position.set(x, y, z); a.rotation.y = ry; a.receiveShadow = true; group.add(a); return a }
  const box = (w, h, d, m, x, y, z, ry) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, ry)
  const cyl = (r0, r1, h, m, x, y, z, n = 20) => mesh(new T.CylinderGeometry(r0, r1, h, n), m, x, y, z)
  // Детали набора: копии одной модели одним вызовом. at: [x, y, z, поворот, масштаб или [sx, sy, sz]].
  const placeMat = (pack) => (m, name) => {
    const p = { color: tone(m.color ? new T.Color(m.color[0], m.color[1], m.color[2]) : '#ffffff'), roughness: m.rough, metalness: Math.min(0.75, m.metal || 0), side: m.two ? T.DoubleSide : T.FrontSide }
    if (m.base) p.map = pack.tex(m.base, true)
    if (m.nor) p.normalMap = pack.tex(m.nor)
    if (m.cut && m.base) p.alphaTest = Math.max(0.35, m.cut)
    if (m.cut) p.roughness = 1 // листья не блестят небом
    if (name === 'MI_Vine') p.color = tone('#6f9a34')
    if (/^M_Glass/.test(name)) { p.color = new T.Color('#16304a'); p.roughness = 0.08; p.transparent = true; p.opacity = 0.35; p.depthWrite = false } else if (/Glass/.test(name)) { p.color = new T.Color(arena.time === 'day' ? '#9cc4dc' : '#ffc878'); p.roughness = 0.1; if (arena.time !== 'day') { p.emissive = p.color; p.emissiveIntensity = 0.8 } }
    if (/FakeInterior/.test(name) && m.base && arena.time !== 'day') { p.emissiveMap = p.map; p.emissive = new T.Color('#ffd9a0'); p.emissiveIntensity = 1.1 }
    if (/^M_Light|Screen/.test(name)) { p.emissive = new T.Color(arena.light || '#7fe0ff'); p.emissiveIntensity = 1.6; if (p.map) p.emissiveMap = p.map }
    return keep(new T.MeshStandardMaterial(p))
  }
  const makers = new Map(), M4 = new T.Matrix4(), Q = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), tint = new T.Color()
  function put(pack, name, at, opt = {}) {
    if (!makers.has(pack)) makers.set(pack, { make: placeMat(pack), mats: new Map() })
    const mk = makers.get(pack)
    for (const e of pack.geo(name)) {
      const mn = e.mat + (opt.tint || '')
      if (!mk.mats.has(mn)) { const m = mk.make(pack.mat(e.mat), e.mat); if (opt.tint) m.color.multiply(tint.set(opt.tint)); mk.mats.set(mn, m) }
      const im = new T.InstancedMesh(e.geo, mk.mats.get(mn), at.length)
      at.forEach((a, i) => { const s = a[4] === undefined ? 1 : a[4], v = Array.isArray(s) ? s : [s, s, s]; im.setMatrixAt(i, M4.compose(new T.Vector3(a[0], a[1], a[2]), Q.setFromAxisAngle(UP, a[3] || 0), new T.Vector3(...v))) })
      im.castShadow = !!opt.shadow; im.receiveShadow = true; im.frustumCulled = false
      group.add(im)
    }
  }
  const spots = (n, x0, x1, z0, z1, s0, s1) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * (i + 0.2 + R() * 0.6)) / n, 0, z0 + (z1 - z0) * R(), R() * 6.28, s0 + (s1 - s0) * R()])
  // ---------- пол ----------
  function floor(w = 44, d = 18, near = 24) {
    const f = FLOOR[arena.floor] || FLOOR.stone, sand = arena.floor === 'sand' && o.setting === 'desert' ? 'desert-toon-desert-sand' : f[0]
    const m = sand ? lit(sand, [w / f[1], d / f[1]], '#ffffff', { roughness: f[2], metalness: arena.floor === 'metal' ? 0.35 : 0 }) : keep(new T.MeshStandardMaterial({ map: tatami(w, d), color: tone('#ffffff'), roughness: 0.9 }))
    const p = mesh(new T.PlaneGeometry(w, d), m, 0, 0, 5 - d / 2); p.rotation.x = -Math.PI / 2
    // Тот же пол дальше к камере: в высоком окне телефона видно и то, что ближе бойцов.
    if (near) {
      const n = Math.ceil(near / d), g = new T.PlaneGeometry(w, d * n), uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) - 1) * n)
      const q = mesh(g, m, 0, -(d + d * n) / 2, 0); p.add(q)
    }
    return p
  }
  function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (rep) t.repeat.set(...rep); return t }
  const tatami = (w, d) => canvasTex(256, 256, (g) => {
    if (kind === 'ring') { g.fillStyle = '#3f74b8'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.05})`; g.fillRect(R() * 256, R() * 256, 3, 2) } return }
    g.fillStyle = '#c9b878'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 128; i++) { g.fillStyle = i % 2 ? 'rgba(90,80,30,.16)' : 'rgba(255,250,210,.12)'; g.fillRect(0, i * 2, 256, 1) }
    g.fillStyle = '#2f4a36'; g.fillRect(0, 0, 256, 7); g.fillRect(0, 128, 256, 7); g.fillRect(0, 0, 4, 128); g.fillRect(128, 128, 4, 128)
  }, [w / 3.6, d / 3.6])
  // ---------- огонь, пыль, лепестки ----------
  const flames = []
  function fire(x, y, z, s = 0.5, c = '#ff9a3c', light = 6) {
    if (!group.userData.fireMat) group.userData.fireMat = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 v;varying float k;void main(){v=uv;k=modelMatrix[3].x;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 v;varying float k;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){vec2 p=v*2.-1.;float y=v.y;float w=n(vec2(v.x*3.+k,y*3.-t*3.5))*.6+n(vec2(v.x*7.-k,y*6.-t*6.))*.4;p.x+=(w-.5)*y*1.1;float d=length(vec2(p.x*(1.2+y*1.6),(y-.28)*1.5));float a=smoothstep(.62,.05,d+w*.28*y);gl_FragColor=vec4(mix(vec3(1.,.28,.04),vec3(1.,.86,.45),smoothstep(.25,.9,a))*a*1.5,a);}' }))
    const f = new T.Mesh(group.userData.fireGeo || (group.userData.fireGeo = keep(new T.PlaneGeometry(1, 1))), group.userData.fireMat); f.position.set(x, y + s * 0.42, z); f.scale.set(s, s * 1.5, 1); group.add(f)
    if (light && flames.length < (o.soft ? 0 : 3)) { const L = new T.PointLight(c, light, 7, 1.6); L.position.set(x, y + 0.3, z + 0.35); group.add(L); flames.push([L, light, R() * 9]) }
  }
  ticks.push((t) => { if (group.userData.fireMat) group.userData.fireMat.uniforms.t.value = t; for (const [L, k, p] of flames) L.intensity = k * (0.85 + 0.15 * Math.sin(t * 11 + p) * Math.sin(t * 7.3 + p * 2)) })
  function drift(n, c, size, o2 = {}) {
    if (o.soft) return
    const g = keep(new T.BufferGeometry()), p = new Float32Array(n * 3), s = []
    for (let i = 0; i < n; i++) { p[i * 3] = (R() - 0.5) * 18; p[i * 3 + 1] = R() * 5; p[i * 3 + 2] = -5 + R() * 6.5; s.push(R() * 6.28) }
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    const dot = canvasTex(32, 32, (x) => { const q = x.createRadialGradient(16, 16, 1, 16, 16, 15); q.addColorStop(0, '#fff'); q.addColorStop(o2.hard ? 0.7 : 0.2, o2.hard ? '#fff' : 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 32, 32) })
    const P = new T.Points(g, keep(new T.PointsMaterial({ color: c, map: dot, size, transparent: true, depthWrite: false, opacity: o2.a || 0.6, blending: o2.add ? T.AdditiveBlending : T.NormalBlending }))); P.frustumCulled = false; group.add(P)
    ticks.push((t, dt) => { for (let i = 0; i < n; i++) { p[i * 3] += (Math.sin(t * 0.6 + s[i]) * 0.15 + (o2.wind || 0)) * dt; p[i * 3 + 1] += ((o2.up || 0) + Math.sin(t + s[i]) * 0.08) * dt; if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 5; if (p[i * 3 + 1] > 5) p[i * 3 + 1] = 0; if (p[i * 3] > 9) p[i * 3] = -9 } g.attributes.position.needsUpdate = true })
  }
  // ---------- небо ----------
  const U = { top: { value: new T.Color(t0.top) }, hor: { value: new T.Color(t0.hor) }, sunC: { value: new T.Color(t0.sun) }, sunD: { value: new T.Vector3(arena.time === 'dusk' ? 0.22 : -0.3, arena.time === 'dusk' ? 0.07 : 0.32, -0.9).normalize() }, ridge: { value: new T.Color(t0.ridge) }, star: { value: t0.star }, cloud: { value: t0.cloud }, t: { value: 0 }, hills: { value: o.setting === 'space' ? 0 : kind === 'ship' || kind === 'beach' ? 0.25 : 1 } }
  let sky = null
  if (!sealed) {
    sky = new T.Mesh(keep(new T.SphereGeometry(70, 48, 32)), keep(new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,sunD,ridge;uniform float star,cloud,t,hills;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float b(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p*=2.07;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.42,y),.7));float s=max(dot(v,sunD),0.);
c+=sunC*(pow(s,900.)*3.+pow(s,60.)*.28+pow(s,8.)*.16);
vec2 q=v.xz/(y+.12)*1.1+vec2(t*.008,0.);float k=smoothstep(.48,.82,b(q))*cloud*smoothstep(.02,.22,y);c=mix(c,mix(hor*1.12,vec3(1.),.45*(1.-star))*(.72+.4*b(q*1.7+3.)),k*.82);
if(star>.1){vec2 g=floor(v.xy*190.);float r=h(g);c+=step(.9965,r)*star*(.5+.5*sin(t*2.+r*90.))*(1.-k);}
float a=v.x/max(.2,-v.z);for(int i=0;i<3;i++){float f=float(i);float m=(b(vec2(a*(2.4+f*1.6)+f*9.,f*3.))-.28)*(.3-f*.07)*hills;c=mix(c,mix(hor,ridge,.38+.28*f),smoothstep(m+.004,m-.004,v.y));}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })))
    sky.renderOrder = -10; group.add(sky); ticks.push((t) => { U.t.value = t })
  }
  // ---------- свет ----------
  const hemi = new T.HemisphereLight(sealed ? '#c8d0e8' : t0.hor, sealed ? '#4a4038' : '#6a5c4c', t0.amb), sun = new T.DirectionalLight(arena.light && sealed ? arena.light : t0.sun, t0.sunI), rim = new T.DirectionalLight(arena.light || (arena.time === 'day' ? '#cfe6ff' : arena.time === 'dusk' ? '#ff9a5a' : '#7fa0ff'), arena.time === 'day' ? 1.5 : 2.4)
  sun.position.set(t0.sunAt[0] * 12, t0.sunAt[1] * 12, t0.sunAt[2] * 12); rim.position.set(3, 5, -6)
  if (!o.soft) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -5, near: 1, far: 30 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4 }
  group.add(hemi, sun, sun.target, rim, rim.target)

  const X = { T, R, group, put, box, cyl, mesh, flat, lit, glow, fire, drift, floor, spots, canvasTex, tone, keep, tick: (f) => ticks.push(f), arena, o, t0, night: arena.time !== 'day', accent: arena.light || '#ff5a6a' }
  const need = NEED[kind] || [], packs = await Promise.all(need.map(loadPlace))
  need.forEach((n, i) => { X[n] = packs[i] })
  ;(STAGES[kind] || STAGES.castle)(X)
  const fog = new T.Fog(new T.Color(sealed ? X.fogColor || '#14121c' : t0.hor), sealed ? 12 : 13, sealed ? 34 : 60)
  // Отражения: небо или зал одним маленьким снимком, иначе латы чёрные.
  const pm = new T.PMREMGenerator(renderer), es = new T.Scene(), g0 = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { a: { value: new T.Color(sealed ? '#5a6078' : t0.top).lerp(new T.Color('#ffffff'), 0.25) }, b: { value: new T.Color(sealed ? '#a08a70' : t0.hor) } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b;void main(){vec3 n=normalize(p);float y=n.y;vec3 c=mix(vec3(.16,.14,.13),mix(b,a,smoothstep(0.,.7,y)),smoothstep(-.15,.12,y));c+=vec3(2.2)*smoothstep(.93,.97,dot(n,normalize(vec3(-.5,.6,.6))));c+=vec3(1.1)*smoothstep(.9,.96,dot(n,normalize(vec3(.8,.2,.4))));gl_FragColor=vec4(c,1.);}' }))
  es.add(g0); const env = pm.fromScene(es, 0.02); pm.dispose(); g0.geometry.dispose(); g0.material.dispose()
  await Promise.all([...loads, ...packs.map((p) => p.ready())])
  return {
    group, sky, fog, env: env.texture, envI: sealed ? 0.55 : arena.time === 'night' ? 0.5 : 0.8, exposure: 1.08, sun,
    step(t, dt) { for (const f of ticks) f(t, dt) },
    dispose() { env.dispose(); for (const x of own) x.dispose(); group.traverse((m) => { if (m.isInstancedMesh) m.dispose() }); if (sun.shadow.map) sun.shadow.map.dispose(); group.removeFromParent() },
  }
}

const NEED = { castle: ['old', 'nature'], throne: ['old'], dojo: ['old', 'nature'], temple: ['old', 'nature'], forest: ['nature'], beach: ['nature'], cave: ['nature', 'old'], street: ['city'], rooftop: ['city'], lab: ['scifi'], ship: ['old'], ring: [] }
const row = (n, step, f) => Array.from({ length: n }, (_, i) => f((i - (n - 1) / 2) * step, i))
// Башня: круглая кладка с зубцами или крышей.
function tower(X, x, z, r, h, roof) {
  const m = X.lit('medieval-toon-stone-wall', [Math.round(r * 2.4), h / 2.6], '#cfc8c0')
  X.cyl(r, r * 1.08, h, m, x, h / 2, z, 28)
  if (roof) X.put(X.old, 'roof_tower', [[x, h - 0.1, z, 0.4, (r / 2.8) * 1.15]], { tint: '#b9c4e8' })
  else { X.cyl(r * 1.14, r * 1.02, 0.5, m, x, h + 0.2, z, 28); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; X.box(r * 0.42, 0.55, 0.3, m, x + Math.sin(a) * r * 1.02, h + 0.7, z + Math.cos(a) * r * 1.02, a) } }
  for (let i = 0; i < 3; i++) X.box(0.13, 0.62, 0.06, X.glow(X.night ? '#ffb85a' : '#4d443c'), x + Math.sin((i - 1) * 0.7) * r * 1.03, h * (0.45 + i * 0.16), z + Math.cos((i - 1) * 0.7) * r * 1.03, (i - 1) * 0.7)
}
function column(X, x, z, h, m, r = 0.42) {
  X.mesh(new X.T.LatheGeometry([[r * 1.5, 0], [r * 1.5, 0.2], [r * 1.2, 0.32], [r, 0.5], [r * 0.94, h * 0.5], [r * 0.86, h - 0.6], [r * 1.1, h - 0.45], [r * 1.5, h - 0.2], [r * 1.5, h]].map((p) => new X.T.Vector2(p[0], p[1])), 24), m, x, 0, z)
}
function sea(X, z0, y = -0.15) {
  const T = X.T, m = X.keep(new T.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: new T.Color(X.arena.time === 'night' ? '#0c1c3c' : X.arena.time === 'dusk' ? '#4a3a66' : '#1f7fb0') }, b: { value: new T.Color(X.t0.hor) } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `varying vec3 w;uniform float t;uniform vec3 a,b;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){float d=clamp((-w.z-4.)/46.,0.,1.);vec2 q=vec2(w.x*.7,w.z*1.5);float k=n(q+t*.6)*.5+n(q*2.3-t*.8)*.3+n(q*5.+t)*.2;vec3 c=mix(a,b,.12+.75*d*d);c+=smoothstep(.62,.78,k)*.28*(1.-d*.6)*b;c=mix(c,b,smoothstep(.75,1.,d));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }))
  const p = X.mesh(new T.PlaneGeometry(140, 60), m, 0, y, z0 - 30); p.rotation.x = -Math.PI / 2; X.tick((t) => { m.uniforms.t.value = t })
}
const STAGES = {
  castle(X) {
    const { old, nature } = X, w = X.lit('medieval-toon-stone-wall', [11, 1.8], '#d6cfc6')
    X.floor(); X.box(30, 4.6, 1, w, 0, 2.3, -6.2); X.box(30.2, 0.25, 1.3, w, 0, 4.7, -6.2)
    for (const x of row(19, 1.6, (v) => v)) X.box(0.85, 0.75, 0.4, w, x, 5.1, -5.8)
    tower(X, -6.4, -6.6, 1.7, 6.4, true); tower(X, 6.4, -6.6, 1.7, 6.4, true); tower(X, -13, -8, 2.2, 9, false); tower(X, 14, -9, 2.4, 10, true)
    // Ворота.
    X.box(3.2, 3.7, 0.3, X.lit('medieval-toon-stone-wall', [1.6, 1.8], '#b7aea4'), 0, 1.85, -5.62); X.box(2.3, 3, 0.2, X.lit('medieval-toon-planks', [0.9, 1.2], '#9a6a44'), 0, 1.5, -5.45); for (const y of [0.7, 1.7, 2.6]) X.box(2.3, 0.12, 0.06, X.flat('#3a3a42', { metalness: 0.7, roughness: 0.5 }), 0, y, -5.33)
    X.put(old, 'banner', [[-2.9, 4.3, -5.6, 0, 1.3], [2.9, 4.3, -5.6, 0, 1.3], [-9.4, 4.3, -5.6, 0, 1.3], [9.4, 4.3, -5.6, 0, 1.3]], { tint: X.arena.light || '#c8303a' }); X.put(old, 'torch', [[-1.95, 2.1, -5.5], [1.95, 2.1, -5.5], [-4.5, 2.2, -5.7], [4.5, 2.2, -5.7]])
    for (const x of [-1.95, 1.95, -4.5, 4.5]) X.fire(x, 2.5, -5.1, 0.5)
    X.put(old, 'barrel', [[-4.3, 0, -4.9], [-3.7, 0, -4.6, 1], [-4.1, 0.9, -4.8, 2, 0.8], [8.6, 0, -4.4]], { shadow: 1 }); X.put(old, 'crate', [[4.2, 0, -4.7, 0.3], [5.1, 0, -4.9, -0.2], [4.5, 0.95, -4.8, 0.6, 0.8]]); X.put(old, 'weapons', [[-7.6, 0, -4.4, 0.2, 1.2], [7.2, 0, -4.4, -0.2, 1.2]]); X.put(old, 'dummy', [[-9.2, 0, -4.3, 0.5]]); X.put(old, 'stall', [[10, 0, -4.8, -0.3, 1.2]]); X.put(old, 'wagon', [[-11.5, 0, -4.6, 1.3]])
    X.put(old, 'vine', [[-8, 4.4, -5.65, 0, 1.4], [8, 4.4, -5.65, 0, 1.4], [3.6, 4.5, -5.65, 0, 1.1]]); X.put(nature, 'grass', X.spots(26, -13, 13, -5.5, -4.8, 0.15, 0.3)); X.put(nature, 'tree', [[-17, 0, -12, 0, 1.3], [18, 0, -13, 2, 1.4]]); X.drift(40, '#fff4d8', 0.05, { wind: 0.2 })
  },
  throne(X) {
    const { old, T } = X, w = X.lit('medieval-toon-stone-wall', [10, 3], '#9a92a4'), p = X.lit('medieval-toon-stone-wall', [2, 3], '#b9b0bc'), gold = X.flat('#e6b450', { metalness: 0.8, roughness: 0.3 })
    X.fogColor = '#241d34'; X.floor(); X.group.add(new T.HemisphereLight('#ffe0b8', '#6a4a3a', 0.55)); X.box(32, 9, 0.6, w, 0, 4.5, -7.6)
    for (const x of [-9, -5.4, 5.4, 9, -12.6, 12.6]) { column(X, x, -5.4, 8, p, 0.5); X.put(old, 'banner2', [[x, 5, -4.8, 0, 1.6]], { tint: X.arena.light || '#b02a3c' }) }
    // Окна с лунным светом.
    const g = X.canvasTex(64, 128, (c) => { const q = c.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#dff0ff'); q.addColorStop(1, X.arena.time === 'dusk' ? '#ff9d5c' : '#5f86d8'); c.fillStyle = '#171420'; c.fillRect(0, 0, 64, 128); c.fillStyle = q; c.beginPath(); c.moveTo(6, 126); c.lineTo(6, 40); c.quadraticCurveTo(8, 12, 32, 3); c.quadraticCurveTo(56, 12, 58, 40); c.lineTo(58, 126); c.fill(); c.strokeStyle = '#171420'; c.lineWidth = 3; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16, 128); c.stroke() } for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 22); c.lineTo(64, i * 22); c.stroke() } }), wm = X.keep(new T.MeshBasicMaterial({ map: g }))
    for (const x of [-7.2, 7.2, -10.8, 10.8, -3.4, 3.4]) X.mesh(new T.PlaneGeometry(1.7, 4.4), wm, x, 4.4, -7.25)
    // Трон на ступенях, ковёр.
    for (let i = 0; i < 3; i++) X.box(5 - i * 0.9, 0.22, 2.2 - i * 0.4, p, 0, 0.11 + i * 0.22, -6.1); const red = X.flat(X.arena.light || '#8e1c2c'); X.box(1.7, 0.02, 9, red, 0, 0.012, -1.2); X.box(1.72, 0.7, 2.1, red, 0, 0.34, -6.0)
    X.box(1.5, 0.35, 1, gold, 0, 1.0, -6.4); X.box(1.5, 2.7, 0.22, gold, 0, 2, -6.85); X.box(1.1, 2, 0.1, red, 0, 2.1, -6.7); X.box(1.1, 0.14, 0.85, red, 0, 1.22, -6.35); for (const s of [-1, 1]) { X.box(0.2, 0.75, 0.95, gold, s * 0.68, 1.35, -6.4); X.mesh(new T.ConeGeometry(0.2, 0.8, 4), gold, s * 0.65, 3.7, -6.85); X.mesh(new T.SphereGeometry(0.13, 12, 8), gold, s * 0.68, 1.8, -5.95) } X.mesh(new T.OctahedronGeometry(0.3), X.glow(X.arena.light || '#ff4a5a', 1.5), 0, 3.6, -6.8)
    X.put(old, 'chandelier', [[-3.6, 6.2, -3.4, 0, 1.6], [3.6, 6.2, -3.4, 0, 1.6]]); X.put(old, 'candles', [[-2.6, 0, -5.2, 0, 1.2], [2.6, 0, -5.2, 0, 1.2], [-7.2, 0, -5.6, 0, 1.3], [7.2, 0, -5.6, 0, 1.3]]); for (const x of [-2.6, 2.6, -7.2, 7.2]) X.fire(x, 1.5, -5.2, 0.35); X.drift(50, '#ffd9a0', 0.04, { add: 1, up: 0.06 })
  },
  dojo(X) {
    const { old, nature, T } = X, wood = X.lit('medieval-toon-planks', [0.4, 1.4], '#7a4a2c'), paper = X.keep(new T.MeshStandardMaterial({ color: '#f4ead2', emissive: '#ffdca6', emissiveIntensity: X.night ? 0.55 : 0.28, roughness: 1 })), dark = X.flat('#3a2418')
    X.floor(44, 12); X.box(44, 0.3, 0.5, wood, 0, 0.1, -5.1)
    // Раздвижные стены: посередине открыто в сад.
    const pane = (x) => { X.box(1.72, 3.1, 0.04, paper, x, 1.75, -5); for (let i = 0; i <= 4; i++) X.box(0.045, 3.1, 0.07, dark, x - 0.86 + i * 0.43, 1.75, -4.98); for (let i = 0; i <= 5; i++) X.box(1.76, 0.045, 0.07, dark, x, 0.2 + i * 0.62, -4.98) }
    for (const x of [-4.5, -6.3, -8.1, -9.9, -11.7, 4.5, 6.3, 8.1, 9.9, 11.7]) pane(x)
    for (const x of [-3.5, 3.5, -9, 9, -13, 13]) X.box(0.26, 5, 0.26, wood, x, 2.5, -4.8); X.box(44, 0.34, 0.3, wood, 0, 3.5, -4.8); X.box(44, 1.6, 0.1, X.flat('#e9dcc0'), 0, 4.45, -4.95); X.box(44, 0.3, 0.4, wood, 0, 5.2, -4.7)
    X.put(nature, 'maple', [[-1.6, -0.3, -13, 2.4, 0.62]], { tint: '#ffb0a0' }); X.put(nature, 'maple2', [[4.6, -0.3, -15, 1, 0.6]], { tint: '#ff9a9a' }); X.put(nature, 'rock', [[-1.9, 0, -8, 0.5, 0.55], [2.2, 0, -8.6, 2, 0.7]]); X.put(nature, 'bush', X.spots(9, -6, 6, -11, -8, 0.7, 1.2)); X.put(nature, 'path', [[0, 0.02, -7], [0.4, 0.02, -9]]); const gr = X.mesh(new T.PlaneGeometry(40, 30), X.lit('nature-toon-grass', [12, 9]), 0, -0.05, -20.3); gr.rotation.x = -Math.PI / 2
    X.put(old, 'weapons', [[-5.6, 0, -4.3, 0, 1.2], [5.6, 0, -4.3, 0, 1.2]], { shadow: 1 }); X.put(old, 'dummy', [[-8.4, 0, -4, 0.4], [8.6, 0, -4, -0.4]])
    // Фонари и свиток.
    for (const x of [-3.5, 3.5, -9, 9]) { X.mesh(new T.SphereGeometry(0.24, 16, 12), X.glow('#ff8a4a', 1.25), x, 3.0, -4.35).scale.y = 1.25; X.cyl(0.12, 0.12, 0.05, dark, x, 3.31, -4.35); X.cyl(0.12, 0.12, 0.05, dark, x, 2.69, -4.35) }
    const L = new T.PointLight('#ff9a5a', 5, 8, 1.6); L.position.set(0, 3, -3.6); if (!X.o.soft) X.group.add(L); X.drift(46, '#ff9fb4', 0.085, { wind: 0.35, up: -0.35, hard: 1, a: 0.9 })
  },
  temple(X) {
    const { old, nature, T } = X, st = X.lit('desert-toon-sandstone-slabs', [1.6, 3], X.o.setting === 'desert' ? '#e8cda0' : '#c8c2b4'), wall = X.lit(X.o.setting === 'desert' ? 'desert-toon-sandstone' : 'nature-toon-fieldstone', [9, 1], '#c9c0b0')
    X.floor(); for (let i = 0; i < 4; i++) X.box(17 - i * 1.4, 0.3, 4 - i * 0.6, st, 0, 0.15 + i * 0.3, -8)
    for (const x of [-6, -3.6, -1.3, 1.3, 3.6, 6]) column(X, x, -8.2, 5.4, st, 0.42)
    X.box(15, 0.7, 2.4, st, 0, 5.75, -8.2); const roof = X.mesh(new T.CylinderGeometry(0.01, 8.2, 2.2, 4, 1), X.lit(X.o.setting === 'desert' ? 'desert-toon-sandstone' : 'medieval-toon-roof-tiles', [6, 1], X.o.setting === 'desert' ? '#d8b888' : '#b08a8a'), 0, 7.2, -8.6); roof.rotation.y = Math.PI / 4; roof.scale.set(1.28, 1, 0.5)
    // Гонг между колоннами.
    { const br = X.flat('#c9923a', { metalness: 0.8, roughness: 0.32, side: T.DoubleSide }), g = X.mesh(new T.LatheGeometry([[0.001, 0.16], [0.28, 0.15], [0.34, 0.05], [1.02, 0.07], [1.12, 0], [1.1, -0.12]].map((p) => new T.Vector2(p[0], p[1])), 48), br, 0, 3.15, -7.2); g.rotation.x = Math.PI / 2; const f = X.flat('#6b2f22'); for (const x of [-1.5, 1.5]) X.box(0.2, 3.4, 0.2, f, x, 2.9, -7.25); X.box(3.8, 0.22, 0.26, f, 0, 4.65, -7.25) }
    // Статуи-стражи и жаровни.
    for (const s of [-1, 1]) { X.box(1.3, 1, 1.3, st, s * 8.2, 0.5, -5.2); const b = X.flat('#8f9a94', { roughness: 0.6 }); X.mesh(new T.SphereGeometry(0.55, 18, 14), b, s * 8.2, 1.5, -5.2).scale.set(1, 1.1, 0.9); X.mesh(new T.SphereGeometry(0.36, 18, 14), b, s * 8.2, 2.35, -5.05); for (const e of [-1, 1]) X.mesh(new T.ConeGeometry(0.12, 0.3, 6), b, s * 8.2 + e * 0.2, 2.72, -5.1); X.cyl(0.42, 0.2, 0.35, X.flat('#5a4634', { metalness: 0.6 }), s * 4.4, 1.1, -5.4); X.cyl(0.1, 0.22, 0.95, st, s * 4.4, 0.47, -5.4); X.fire(s * 4.4, 1.2, -5.4, 0.8, '#ff9a3c', 8) }
    X.box(14, 1.2, 0.5, wall, -15.5, 0.6, -7); X.box(14, 1.2, 0.5, wall, 15.5, 0.6, -7)
    if (X.o.setting !== 'desert') { X.put(nature, 'maple', [[-12.5, -0.2, -12, 1, 0.7]]); X.put(nature, 'maple2', [[12, -0.2, -13, 3, 0.62]]); X.put(nature, 'pine2', [[-17, 0, -16, 0, 1.1], [17.5, 0, -15, 1, 1.2], [-9, 0, -18, 2, 1.2], [9.5, 0, -18, 2, 1.1]]); X.put(nature, 'fern', X.spots(12, -12, 12, -6.6, -5.6, 0.4, 0.8)); X.put(old, 'vine2', [[-5, 5.6, -7, 0, 1.2], [4.8, 5.7, -7, 0, 1.2]], { tint: '#b6c46a' }) } else X.put(nature, 'rock3', [[-12, 0, -10, 1, 1.8], [12.5, 0, -11, 2, 2]], { tint: '#ffcf9a' })
    X.drift(40, X.o.setting === 'desert' ? '#ffe0a8' : '#ffb0c0', 0.07, { wind: 0.4, up: -0.2, hard: 1, a: 0.8 })
  },
  forest(X) {
    const { nature: n } = X
    X.floor(60, 34); X.put(n, 'tree', [[-5.8, 0, -7.5, 0.4, 1.15], [6.4, 0, -8, 2, 1.2], [-11.5, 0, -9.5, 1, 1.3], [12, 0, -9, 3, 1.25], [1.2, 0, -13, 2, 1.35]], { shadow: 1 }); X.put(n, 'tree2', [[-2.6, 0, -10.5, 0, 1.1], [3.8, 0, -11.5, 1.5, 1.15], [9.2, 0, -13, 1, 1.2], [-8.6, 0, -13.5, 2, 1.25]]); X.put(n, 'pine', X.spots(8, -20, 20, -22, -16, 1.2, 1.7)); X.put(n, 'pine2', X.spots(9, -24, 24, -28, -20, 1.3, 1.8))
    X.put(n, 'bush', X.spots(9, -13, 13, -7.5, -5, 0.6, 1.1)); X.put(n, 'bush2', X.spots(7, -12, 12, -7, -5, 0.6, 1)); X.put(n, 'rock', [[-4.2, -0.1, -4.6, 0.6, 0.6], [8, -0.1, -5, 2, 0.9]], { shadow: 1 }); X.put(n, 'rock3', [[3.6, -0.1, -5.6, 1, 0.5], [-9.4, 0, -5.6, 3, 0.9]]); X.put(n, 'fern', X.spots(12, -12, 12, -5.5, -3.6, 0.35, 0.65)); X.put(n, 'grass', X.spots(70, -14, 14, -8, -2.4, 0.16, 0.34)); X.put(n, 'grass2', X.spots(40, -14, 14, -6, -2, 0.14, 0.26)); X.put(n, 'grass', X.spots(16, -9, 9, 1.9, 2.5, 0.12, 0.2)); X.put(n, 'flower', X.spots(10, -11, 11, -5, -3, 0.2, 0.32)); X.put(n, 'mushroom', X.spots(9, -9, 9, -5, -3, 0.5, 0.9))
    if (!X.o.soft) shafts(X, X.arena.time === 'night' ? '#8fb0ff' : '#ffe9b0'); X.drift(50, X.night ? '#d8ff8a' : '#fff6c8', X.night ? 0.09 : 0.05, { add: 1, up: 0.05, a: 0.9 })
  },
  beach(X) {
    const { nature: n, T } = X
    const f = X.floor(60, 13); f.position.z = -1.5; sea(X, -6.6, -0.06)
    const foam = X.mesh(new T.PlaneGeometry(60, 1.4), X.keep(new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, map: X.canvasTex(256, 32, (c) => { for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + X.R() * 0.7})`; c.beginPath(); c.ellipse(X.R() * 256, 16 + (X.R() - 0.5) * 20, 3 + X.R() * 9, 1 + X.R() * 2.5, 0, 0, 7); c.fill() } }, [5, 1]), depthWrite: false })), 0, 0.01, -7.2); foam.rotation.x = -Math.PI / 2; X.tick((t) => { foam.position.z = -7.3 + Math.sin(t * 0.7) * 0.5; foam.material.opacity = 0.35 + 0.25 * Math.sin(t * 0.7 + 1) })
    palm(X, -5.6, -5, 5.2, 0.5); palm(X, -7.2, -5.8, 4.2, -0.6); palm(X, 6.6, -5.2, 5.6, -0.5); palm(X, 9.6, -5.6, 4.6, 0.4)
    X.put(n, 'rock3', [[-13, -0.2, -12, 0.5, 2.6], [12.5, -0.2, -14, 2, 3], [16, -0.2, -16, 1, 3.4]], { tint: '#d8c4a8' }); X.put(n, 'rock', [[-10, -0.1, -5.6, 0.6, 0.9], [4.6, -0.1, -5.8, 2, 0.45], [11.6, 0, -5, 1, 0.8]], { shadow: 1 }); X.put(n, 'plant', X.spots(7, -11, 11, -5.6, -4.8, 0.3, 0.55)); X.drift(30, '#ffffff', 0.05, { wind: 0.5 })
  },
  cave(X) {
    const { nature: n, old, T } = X, c = X.arena.light || '#4ad8ff'
    X.fogColor = '#1a1a30'; X.floor(); const t = '#c4bedc'; X.group.add(new T.HemisphereLight('#8aa0ff', c, 0.9))
    X.put(n, 'rock', [[-9, -0.5, -8, 0.4, [3.4, 3.6, 2.4]], [-4.4, -0.5, -9.4, 2, [3.2, 4, 2.4]], [0.6, -0.5, -10, 1, [3.4, 3, 2.4]], [5.4, -0.5, -9.2, 3, [3.2, 4.2, 2.6]], [10, -0.5, -8, 0, [3.4, 3.8, 2.4]]], { tint: t }); X.put(n, 'rock3', [[-12.5, -0.4, -6, 1, 3], [13, -0.4, -6, 2, 3], [-2, 5.6, -9, 1, [4, 2.4, 2.6]], [4, 6, -9, 2, [4, 2.2, 2.6]], [-8, 6, -8, 3, [4, 2.2, 2.4]], [10, 6, -8, 0, [4, 2.4, 2.4]]], { tint: t }); X.put(n, 'rock2', X.spots(8, -10, 10, -5.8, -4.8, 0.3, 0.7), { tint: t, shadow: 1 })
    const m = X.lit('nature-toon-fieldstone', [1, 1], '#6f6a86'); for (let i = 0; i < 16; i++) { const h = 0.8 + X.R() * 2.2, s = X.mesh(new T.ConeGeometry(0.2 + h * 0.13, h, 7), m, -11 + i * 1.45 + X.R(), 5.6 - h / 2, -5 - X.R() * 3); s.rotation.x = Math.PI }
    const cr = X.keep(new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.1, roughness: 0.15, transparent: true, opacity: 0.92 })); for (const [x, z, s] of [[-6.4, -5.6, 1], [3.2, -6.6, 1.3], [8.4, -5.6, 0.9], [-1.6, -7.2, 0.8]]) for (let i = 0; i < 5; i++) { const q = X.mesh(new T.ConeGeometry(0.14 * s, (0.7 + X.R() * 0.9) * s, 6), cr, x + (i - 2) * 0.22 * s, 0.4 * s, z + (X.R() - 0.5) * 0.4); q.rotation.set((X.R() - 0.5) * 0.6, X.R() * 6, (i - 2) * -0.28) }
    if (!X.o.soft) for (const [x, z] of [[-6.4, -4.8], [3.2, -5.6]]) { const L = new T.PointLight(c, 7, 8, 1.6); L.position.set(x, 1, z); X.group.add(L) } X.put(old, 'torch', [[-3.4, 1.9, -6.6], [6.2, 1.9, -6.4]]); X.fire(-3.4, 2.3, -6.1, 0.55); X.fire(6.2, 2.3, -5.9, 0.55); X.drift(50, c, 0.045, { add: 1, up: 0.1, a: 0.9 })
  },
  street(X) {
    const { city: c, T } = X, neon = [X.accent, '#35e0ff', '#ffd23f', '#b46cff', '#4dff9a']
    X.floor(60, 9); const sw = row(15, 3, (x) => [x, 0.14, -5.2]); X.put(c, 'sidewalk', sw); X.put(c, 'sidewalk', sw.map((a) => [a[0], a[1], -8.1]))
    X.put(c, 'medium', [[-12.5, 0.1, -8.4], [12.2, 0.1, -8.4, 0]]); X.put(c, 'small', [[2.2, 0.1, -10]]); X.put(c, 'large', [[-26, 0, -9], [27, 0, -10]])
    X.put(c, 'bollard', row(7, 3.4, (x) => [x, 0.14, -3.95]), { shadow: 1 }); X.put(c, 'planter', [[-3.6, 0.14, -6.6, 0, [0.9, 0.9, 0.6]], [7.8, 0.14, -6.6, 0, [0.9, 0.9, 0.6]]]); X.put(c, 'manhole', [[-2.4, 0.005, -1.4], [5.2, 0.005, -2.6]])
    const iron = X.flat('#2a2d36', { metalness: 0.6, roughness: 0.4 }); for (const x of [-5.4, 4.6, 10.8, -11.4]) { X.cyl(0.06, 0.09, 4.6, iron, x, 2.4, -4.6); X.box(0.9, 0.07, 0.07, iron, x + 0.4, 4.7, -4.6); X.box(0.5, 0.08, 0.2, X.glow(X.night ? '#ffe2a8' : '#e8ecf0', X.night ? 1.8 : 1), x + 0.75, 4.63, -4.6) }
    if (X.night) { signs(X, [[-9.6, 3.4, -7.75], [-5.4, 4.4, -7.75], [0.6, 3.7, -7.3], [4, 5, -7.5], [9.6, 3.6, -7.75], [14.6, 4.6, -7.75]], neon); if (!X.o.soft) for (const [x, k] of [[-5, 0], [5, 1]]) { const L = new T.PointLight(neon[k], 9, 9, 1.5); L.position.set(x, 2.8, -4.4); X.group.add(L) } }
    for (const [x, col] of [[-8.6, '#2f6d4a'], [-7.8, '#2f6d4a'], [1.2, '#4a5a78']]) { X.box(0.66, 1.1, 0.6, X.flat(col, { roughness: 0.5 }), x, 0.7, -6.2); X.box(0.72, 0.1, 0.66, X.flat('#22242a'), x, 1.29, -6.2) }
    X.drift(30, X.night ? '#9fd0ff' : '#ffffff', 0.04, { up: 0.04 })
  },
  rooftop(X) {
    const { city: c, T } = X; X.floor(44, 12); const b = X.flat('#6d7484', { roughness: 0.8 }); X.box(44, 0.8, 0.35, b, 0, 0.4, -6.3); X.box(44, 0.12, 0.5, X.flat('#8b93a4'), 0, 0.84, -6.3)
    skyline(X); X.put(c, 'ac', [[-4.4, 0, -5.6, 0, 1.8], [-3.2, 0, -5.6, 0, 1.8], [7.2, 0, -5.6, 0, 1.8], [-9.6, 0, -5.4, 0, 2]], { shadow: 1 }); X.put(c, 'small', [[-17.5, -10, -9], [19, -12, -10]])
    // Водонапорный бак, будка, антенна.
    const iron = X.flat('#3a3f4a', { metalness: 0.5 }), w = X.lit('medieval-toon-planks', [3, 0.8], '#8a6248'); for (const [x, z] of [[4, -5.6], [5.6, -5.6], [4, -4.6], [5.6, -4.6]]) X.cyl(0.06, 0.06, 1.8, iron, x, 0.9, z); X.cyl(1.1, 1.1, 2, w, 4.8, 2.8, -5.1, 24); X.mesh(new T.ConeGeometry(1.25, 0.8, 24), iron, 4.8, 4.2, -5.1)
    X.box(3, 2.8, 2, X.flat('#59606f'), -7.2, 1.4, -5.4); X.box(1, 2, 0.06, X.flat('#8a3a30'), -7.2, 1, -4.38); X.box(0.4, 0.16, 0.1, X.glow('#ffe2a8', 1.6), -7.2, 2.3, -4.34); X.cyl(0.03, 0.05, 5, iron, 10, 2.5, -5.6); X.mesh(new T.SphereGeometry(0.09, 8, 6), X.glow('#ff3a3a', 2), 10, 5.05, -5.6)
    if (X.night) signs(X, [[-1.2, 2, -6.5, 1.4]], [X.accent]); X.drift(30, '#cfe0ff', 0.04, { wind: 0.5 })
  },
  lab(X) {
    const { scifi: s, T } = X, c = X.arena.light || '#5ad8ff', H = Math.PI / 2
    X.fogColor = '#0f1620'; X.floor(); const f = []; for (let x = -12; x <= 12; x += 4) f.push([x, 0, -7.7, -H]); X.put(s, 'wall', f.filter((_, i) => i % 2 === 0)); X.put(s, 'wall_window', f.filter((_, i) => i % 2)); X.put(s, 'top', f); X.box(40, 4, 0.2, X.flat('#1c2430'), 0, 6.8, -5.9)
    X.put(s, 'column', [[-6, 0, -5.2], [6, 0, -5.2], [-12.6, 0, -5.2], [12.6, 0, -5.2]].map((a) => [a[0], 0, a[2], 0, 0.62])); X.put(s, 'computer', [[-3.4, 0, -5, 0, 1.15], [-2.4, 0, -5, 0, 1.15], [3.2, 0, -5, 0, 1.15], [9, 0, -5, 0, 1.15]], { shadow: 1 }); X.put(s, 'barrel', [[-8, 0, -4.8], [-8.7, 0, -5]]); X.put(s, 'crate2', [[8.1, 0.6, -5.2, 0.2, 0.9], [10.6, 0.6, -5, 0.5]]); X.put(s, 'crate', [[8.2, 1.6, -5.2, 0.5, 0.8]])
    // Колбы со светом и звёзды за окнами.
    const gl = X.keep(new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, transparent: true, opacity: 0.55, roughness: 0.05 })), m = X.flat('#3a4454', { metalness: 0.7, roughness: 0.35 }); for (const x of [-4.6, 0, 4.7]) { X.cyl(0.6, 0.7, 0.4, m, x, 0.2, -5.6); X.cyl(0.5, 0.5, 2.4, gl, x, 1.6, -5.6); X.cyl(0.66, 0.6, 0.4, m, x, 3, -5.6); if (!X.o.soft && x) { const L = new T.PointLight(c, 7, 7, 1.6); L.position.set(x, 1.6, -4.6); X.group.add(L) } }
    X.box(44, 12, 0.1, X.keep(new T.MeshBasicMaterial({ map: X.canvasTex(512, 256, (g) => { g.fillStyle = '#050a1c'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${X.R()})`; g.fillRect(X.R() * 512, X.R() * 256, 1.5, 1.5) } const q = g.createRadialGradient(330, 120, 10, 330, 120, 90); q.addColorStop(0, '#6aa8ff'); q.addColorStop(0.75, '#1c3f8a'); q.addColorStop(0.8, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(200, 0, 260, 256) }) })), 0, 3, -13)
    for (const x of [-9, -3, 3, 9]) X.box(2.4, 0.06, 0.2, X.glow(c, 1.6), x, 4.9, -5.1); X.drift(24, c, 0.035, { add: 1, up: 0.05 })
  },
  ship(X) {
    const { old, T } = X, wood = X.lit('medieval-toon-planks', [6, 0.4], '#a8714a'), dark = X.lit('medieval-toon-planks', [0.5, 3], '#7a4c30'), iron = X.flat('#2b2d34', { metalness: 0.7, roughness: 0.4 })
    if (X.o.setting === 'space' || X.arena.floor === 'metal') return X.o.packs ? null : spaceDeck(X)
    const f = X.floor(44, 9); f.position.z = 0.6; sea(X, -5, -1.6); X.box(44, 0.8, 0.3, wood, 0, 0.3, -4.1); X.box(44, 0.12, 0.5, dark, 0, 1.12, -4.1); for (const x of row(23, 1.1, (v) => v)) X.mesh(new T.LatheGeometry([[0.05, 0], [0.09, 0.12], [0.05, 0.25], [0.05, 0.4]].map((p) => new T.Vector2(p[0], p[1])), 10), dark, x, 0.7, -4.1)
    for (const [x, h] of [[-4.6, 11], [5.4, 12]]) { X.cyl(0.2, 0.27, h, dark, x, h / 2, -3.2); const y = X.cyl(0.09, 0.09, 6.6, dark, x, 5.6, -3.2); y.rotation.z = Math.PI / 2; const s = X.mesh(new T.PlaneGeometry(6.2, 4, 16, 8), X.keep(new T.MeshStandardMaterial({ color: X.tone('#efe4cc'), side: T.DoubleSide, roughness: 1 })), x, 7.7, -3.3), p = s.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.cos((p.getX(i) / 6.2) * 3.14) * Math.cos((p.getY(i) / 4) * 3.14) * 0.8); s.geometry.computeVertexNormals() }
    const rope = X.flat('#8a7350'); for (const [x0, x1] of [[-4.6, -9], [-4.6, -1], [5.4, 1.6], [5.4, 10]]) for (let i = 0; i < 4; i++) { const a = new T.Vector3(x0, 8, -3.2), b = new T.Vector3(x1 + i * 0.4, 1.1, -4.1), L = a.distanceTo(b), r = X.mesh(new T.CylinderGeometry(0.02, 0.02, L, 5), rope); r.position.copy(a).lerp(b, 0.5); r.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize()) }
    X.put(old, 'barrel', [[-7.6, 0, -3.2], [-7, 0, -3.5, 1], [8.4, 0, -3.3]], { shadow: 1 }); X.put(old, 'crate', [[2.6, 0, -3.4, 0.3], [3.5, 0, -3.5, -0.2]]); X.put(old, 'rope', [[-2.6, 0.02, -2.8, 0, 1.2], [7.2, 0.02, -2.9]]); X.put(old, 'chest', [[0.4, 0, -3.4, 0.1]]); X.put(old, 'lantern', [[-4.6, 2, -3, 0], [5.4, 2, -3, 0]]); for (const x of [-9.4, 10.2]) { const g = X.cyl(0.16, 0.24, 1.7, iron, x, 0.65, -3.3); g.rotation.x = -Math.PI / 2 + 0.1; X.box(0.7, 0.4, 1, dark, x, 0.25, -3) }
    X.tick((t) => { X.group.rotation.z = Math.sin(t * 0.5) * 0.006 }); X.drift(24, '#ffffff', 0.04, { wind: 0.7 })
  },
  ring(X) {
    const { T } = X, c = [X.accent, '#f2f4f8', '#3f7fff']
    X.fogColor = '#0b0c16'; const f = X.floor(13.6, 9, 0); f.position.z = -0.6; X.box(13.8, 0.9, 9.1, X.flat('#1c2233'), 0, -0.46, -0.6); X.box(60, 0.1, 80, X.flat('#12141f'), 0, -0.95, 12)
    for (const x of [-6.6, 6.6]) { X.cyl(0.1, 0.1, 1.9, X.flat('#c8ced8', { metalness: 0.8, roughness: 0.3 }), x, 0.95, -4.8); for (let i = 0; i < 3; i++) X.box(0.3, 0.3, 0.24, X.flat(x < 0 ? c[0] : c[2]), x - Math.sign(x) * 0.12, 0.55 + i * 0.5, -4.66) }
    for (let i = 0; i < 3; i++) { const r = X.cyl(0.032, 0.032, 13.2, X.flat(c[i], { roughness: 0.4 }), 0, 0.55 + i * 0.5, -4.8, 10); r.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const q = X.cyl(0.032, 0.032, 9, X.flat(c[i], { roughness: 0.4 }), s * 6.6, 0.55 + i * 0.5, -0.4, 10); q.rotation.x = Math.PI / 2 } }
    crowd(X); if (!X.o.soft) for (const [x, k] of [[-5, c[0]], [0, '#ffffff'], [5, c[2]]]) { const m = X.keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(k) } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec3 c;void main(){gl_FragColor=vec4(c,v.y*v.y*.16);}' })), q = X.mesh(new T.CylinderGeometry(0.2, 2.2, 8, 28, 1, true), m, x, 3.6, -4.6); X.tick((t) => { q.rotation.z = Math.sin(t * 0.7 + x) * 0.16 }) }
    for (const x of row(8, 3, (v) => v)) X.box(1.3, 0.35, 0.3, X.glow('#fff4dc', 1.7), x, 6.4, -7); X.drift(40, '#ffffff', 0.035, { add: 1 })
  },
}
function spaceDeck(X) {
  const { T } = X, c = X.arena.light || '#5ad8ff', m = X.lit('space-toon-hull-plates', [7, 1], '#aab4d0', { metalness: 0.4, roughness: 0.4 })
  X.floor(); X.box(40, 1.1, 0.4, m, 0, 0.55, -5.4); X.box(40, 0.06, 0.44, X.glow(c, 1.6), 0, 1.13, -5.4); X.box(40, 1.2, 0.6, m, 0, 6.2, -5.4)
  for (const x of row(7, 4, (v) => v)) { const p = X.box(0.4, 6, 0.6, m, x, 3, -5.5); p.rotation.z = x > 0 ? 0.12 : x < 0 ? -0.12 : 0; X.box(0.06, 4, 0.04, X.glow(c, 1.4), x, 3.3, -5.17) }
  const planet = X.mesh(new T.SphereGeometry(13, 48, 32), X.keep(new T.MeshStandardMaterial({ color: '#6a8fd8', map: X.canvasTex(256, 128, (g) => { for (let y = 0; y < 128; y++) { g.fillStyle = `hsl(${205 + Math.sin(y * 0.16) * 24},55%,${45 + Math.sin(y * 0.37) * 14}%)`; g.fillRect(0, y, 256, 1) } }), roughness: 1, fog: false })), 9, 6, -48); planet.rotation.z = 0.4
  X.drift(20, c, 0.035, { add: 1 })
}
function shafts(X, c) {
  const T = X.T, m = X.keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(c) }, t: { value: 0 } }, vertexShader: 'varying vec2 v;varying float k;void main(){v=uv;k=modelMatrix[3].x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;varying float k;uniform vec3 c;uniform float t;void main(){float a=smoothstep(0.,.5,v.x)*smoothstep(1.,.5,v.x)*smoothstep(0.,.35,v.y)*smoothstep(1.,.7,v.y);gl_FragColor=vec4(c,a*.16*(.7+.3*sin(t*.6+k)));}' }))
  for (const x of [-7, -3.4, 1.4, 5, 9]) { const p = X.mesh(new T.PlaneGeometry(1.5, 9), m, x, 3.6, -4.8 - X.R() * 2); p.rotation.z = -0.42 }
  X.tick((t) => { m.uniforms.t.value = t })
}
function palm(X, x, z, h, lean) {
  const T = X.T, bark = X.lit('medieval-toon-planks', [1, 5], '#a88a68'), leaf = X.keep(new T.MeshStandardMaterial({ color: X.tone('#4f9a3c'), side: T.DoubleSide, roughness: 0.7 })), C = new T.CatmullRomCurve3([[0, 0, 0], [lean * 0.4, h * 0.4, 0], [lean * 1.4, h * 0.8, 0], [lean * 2.1, h, 0]].map((p) => new T.Vector3(...p)))
  const t = X.mesh(new T.TubeGeometry(C, 16, 0.15, 10), bark, x, 0, z); t.castShadow = true
  for (let i = 0; i < 10; i++) {
    const g = new T.PlaneGeometry(0.62, 2.5, 4, 12), p = g.attributes.position, a = (i / 10) * 6.28 + x
    for (let j = 0; j < p.count; j++) { const v = (p.getY(j) + 1.25) / 2.5, u = p.getX(j), w = Math.sin(Math.min(1, v * 1.15) * 3.0) * 0.9 + 0.1; p.setXYZ(j, u * w * (j % 2 ? 1 : 0.86), v * 0.75 - v * v * 1.75 - Math.abs(u) * 0.7, v * 2.4) }
    g.computeVertexNormals(); const m = X.mesh(g, leaf, x + lean * 2.1, h, z, a); m.castShadow = true
  }
  for (let i = 0; i < 3; i++) X.mesh(new T.SphereGeometry(0.13, 10, 8), X.flat('#6a4426'), x + lean * 2.1 + Math.sin(i * 2.1) * 0.2, h - 0.15, z + Math.cos(i * 2.1) * 0.2)
}
function signs(X, at, cols) {
  const T = X.T, W = ['龍', '★', 'BAR', '24h', 'NEON', '武', 'CLUB', '♥', 'FIGHT']
  at.forEach((a, i) => { const c = cols[i % cols.length], v = i % 2, w = (v ? 0.9 : 2.1) * (a[3] || 1), h = (v ? 2.4 : 0.9) * (a[3] || 1), t = X.canvasTex(v ? 96 : 256, v ? 256 : 96, (g, gw, gh) => { g.fillStyle = '#0c0c16'; g.fillRect(0, 0, gw, gh); g.strokeStyle = c; g.lineWidth = 6; g.strokeRect(6, 6, gw - 12, gh - 12); g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 14; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px Arial'; if (v) ['武', '★', '龍'].forEach((s, j) => g.fillText(s, gw / 2, 48 + j * 80)); else g.fillText(W[(i * 3 + 2) % W.length], gw / 2, gh / 2 + 4) })
    const m = X.mesh(new T.BoxGeometry(w, h, 0.12), X.keep(new T.MeshBasicMaterial({ map: t, color: new T.Color(1.35, 1.35, 1.35) })), a[0], a[1], a[2] + 0.1); if (i % 3 === 0) X.tick((s) => { m.material.color.setScalar(Math.sin(s * 23) * Math.sin(s * 3.1) > 0.82 ? 0.5 : 1.35) }) })
}
function skyline(X) {
  const T = X.T, t = X.canvasTex(128, 256, (g) => { g.fillStyle = X.night ? '#141a30' : '#8da0b8'; g.fillRect(0, 0, 128, 256); for (let y = 6; y < 250; y += 12) for (let x = 6; x < 122; x += 12) { const on = X.R() < (X.night ? 0.42 : 0.1); g.fillStyle = on ? (X.R() < 0.8 ? '#ffd890' : '#a8dcff') : X.night ? '#1c2440' : '#6d829c'; g.fillRect(x, y, 7, 8) } }), m = X.keep(new T.MeshBasicMaterial({ map: t, color: X.night ? '#c8d0ff' : '#ffffff' }))
  for (let i = 0; i < 30; i++) { const h = 7 + X.R() * 17, w = 3 + X.R() * 3, z = -16 - (i % 3) * 8; X.box(w, h, w, m, -38 + i * 2.6 + X.R() * 2, h / 2 - 8, z) }
}
// Публика ринга: силуэты на трёх рядах, встают волной, вспышки камер.
function crowd(X) {
  const T = X.T
  for (let k = 0; k < 4; k++) {
    const t = X.canvasTex(1024, 160, (g) => {
      for (let i = 0; i < 26; i++) {
        const x = (i + 0.5) * 39.4 + (X.R() - 0.5) * 12, y = 62 + X.R() * 20, s = 0.9 + X.R() * 0.25, up = X.R() < 0.34, hue = X.R() * 360, b = 17 + (3 - k) * 5
        g.fillStyle = `hsl(${hue},20%,${b * 0.75}%)`; g.beginPath(); g.moveTo(x - 25 * s, 160); g.quadraticCurveTo(x - 27 * s, y + 30, x - 9 * s, y + 21); g.lineTo(x + 9 * s, y + 21); g.quadraticCurveTo(x + 27 * s, y + 30, x + 25 * s, 160); g.fill()
        if (up) { g.strokeStyle = g.fillStyle; g.lineWidth = 9 * s; g.lineCap = 'round'; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(x + e * 20 * s, y + 34); g.quadraticCurveTo(x + e * 31 * s, y + 8, x + e * (20 + X.R() * 8) * s, y - 24); g.stroke() } }
        g.fillStyle = `hsl(${18 + X.R() * 14},30%,${b + 4}%)`; g.beginPath(); g.ellipse(x, y + 4, 10.5 * s, 13 * s, 0, 0, 7); g.fill(); g.fillStyle = `hsl(${X.R() * 40},30%,${6 + X.R() * 14}%)`; g.beginPath(); g.ellipse(x, y - 2, 11.5 * s, 10.5 * s, 0, Math.PI, 0); g.fill()
      }
    }, [2, 1]), m = X.keep(new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })), p = X.mesh(new T.PlaneGeometry(30, 2.4), m, (k % 2) * 0.5, 0.15 + k * 0.72, -6.4 - k * 1.3)
    p.renderOrder = -k; m.map.offset.x = k * 0.31; X.tick((s) => { p.position.y = 0.15 + k * 0.72 + Math.abs(Math.sin(s * 2.6 + k)) * 0.09 })
  }
  const f = X.keep(new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: T.AdditiveBlending, depthWrite: false, map: X.canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 1, 32, 32, 31); q.addColorStop(0, '#fff'); q.addColorStop(0.2, 'rgba(220,235,255,.7)'); q.addColorStop(1, 'rgba(120,150,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64) }) })), L = Array.from({ length: 5 }, () => { const q = X.mesh(new T.PlaneGeometry(0.8, 0.8), f, 0, -5, -6); q.userData.at = X.R() * 3; return q })
  X.tick((t) => { for (const q of L) { if (t > q.userData.at) { q.userData.at = t + 0.5 + X.R() * 3; q.position.set((X.R() - 0.5) * 18, 1 + X.R() * 2.6, -6.2 - X.R() * 3); q.userData.on = t } q.visible = t - (q.userData.on || -9) < 0.09 } })
}
