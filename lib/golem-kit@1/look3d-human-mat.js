/*
 * look3d-human-mat.js: материалы людей (look3d-human.js): материал стиля набора (look3d-parts.js: мульт со ступенями
 * и цветной рампой, пластилин с отпечатками пальцев, реализм PBR, неон со свечением, воксель гранями) плюс кожа в шейдере.
 *
 * Поза, палитра и одежда каждого человека — строка текстуры hPose (POSE_W текселей RGBA float на человека), номер строки —
 * атрибут экземпляра hRow. Шейдер сам: морфы (женская фигура, полнота), скелет (две кости на вершину), цвет части
 * (кожа, верх, низ, обувь, волосы, глаза…) с ровной границей рукава, штанины и ворота, вспышку удара и скрытые куски.
 *   const m = humanMaterials(look, poseTexture)   // { main, depth, hull | null }
 */
import * as THREE from 'three'
import { styleMaterial } from './look3d-parts.js'
import { BONE_COUNT } from './look3d-human-skel.js'
import { PART } from './look3d-human-shape.js'
import { PIECE } from './look3d-human-look.js'

// Строка человека: 3 текселя на кость, затем палитра и параметры.
// horn, shell, glow — монстры (look3d-human-kinds.js): рога и когти, панцирь, свечение глаз и полос.
export const PAL = { skin: 0, hair: 1, top: 2, bottom: 3, shoes: 4, accent: 5, gear: 6, eye: 7, pack: 8, horn: 9, shell: 10, glow: 11 }
export const PAL_AT = BONE_COUNT * 3
export const PAR_AT = PAL_AT + 12
// Параметры: PAR_AT (женская, полнота, ворот, рукав), +1 (штанина, маска кусков, -, неон), +2 (вспышка, рваная
// одежда, пятна кожи, кровь), +3 (свечение 0..1, -, -, -).
export const POSE_W = 72

const PARS = `
uniform highp sampler2D hPose;
uniform float hMouth;
attribute vec3 hFem;
attribute vec3 hFat;
attribute vec4 hSkin;
attribute vec2 hInfo;
attribute float hRow;
attribute float hGlow;
mat4 hM;
float hHide;
vec4 hPA;
vec4 hPB;
vec4 hT(int x) { return texelFetch(hPose, ivec2(x, int(hRow + 0.5)), 0); }
mat4 hBone(float b) { int i = int(b + 0.5) * 3; vec4 a = hT(i), c = hT(i + 1), d = hT(i + 2);
  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
float hBit(float v, float b) { return mod(floor(v / exp2(b) + 0.001), 2.0); }
void hPrep() {
  hPA = hT(${PAR_AT}); hPB = hT(${PAR_AT + 1});
  hHide = hInfo.y >= 0.0 ? 1.0 - hBit(hPB.y, hInfo.y) : 0.0;
  // лохмотья зомби (look3d-human-body.js rags): видны при рваной одежде и только у края, где кончается ткань
  if (hInfo.y > 29.5) { int p = int(hSkin.w + 0.5); float th = p == ${PART.arm} ? hPA.w : p == ${PART.leg} ? hPB.x : 0.24;
    float a = hInfo.y > 30.5 ? hInfo.x - 0.1 : hInfo.x + 0.1; hHide = hT(${PAR_AT + 2}).y > 0.0 && abs(th - a) < 0.02 ? 0.0 : 1.0; }
  hM =hBone(hSkin.x) * (1.0 - hSkin.z) + hBone(hSkin.y) * hSkin.z;
}`

// Цвет части тела: три цвета по доле u вдоль части — выше hT.x (hC0), между (hC1), ниже hT.y (hC2). У корпуса это кожа,
// верх и низ (ворот и пояс), у руки кожа и рукав, у ноги кожа и штанина; у остальных частей цвет один. Все вершины
// треугольника из одной части, поэтому цвета и пороги одинаковы на треугольнике, а граница ровная (по hU во фрагменте).
const COLOR = `
varying vec3 hLP;
varying vec4 hZ;
varying vec3 hC0;
varying vec3 hC1;
varying vec3 hC2;
varying vec2 hTh;
varying float hU;
varying float hFlash;
vec3 hPal(int i) { return hT(${PAL_AT} + i).rgb; }
void hColor() {
  int p = int(hSkin.w + 0.5);
  vec3 skin = hPal(${PAL.skin}), top = hPal(${PAL.top}), bot = hPal(${PAL.bottom});
  vec3 c = skin;
  hTh = vec2(9.0, -9.0);
  float armor = hBit(hPB.y, ${PIECE.armor}.0);
  if (p == ${PART.torso}) { hC0 = skin; hC1 = top; hC2 = bot; hTh = vec2(hPA.z, 0.24); }
  else if (p == ${PART.arm}) { hC0 = skin; hC1 = top; hC2 = top; hTh = vec2(hPA.w, -9.0); }
  else if (p == ${PART.leg}) { hC0 = skin; hC1 = bot; hC2 = bot; hTh = vec2(hPB.x, -9.0); }
  else {
    if (p == ${PART.hand}) c = mix(skin, hPal(${PAL.gear}) * 0.55, armor);
    else if (p == ${PART.shoe}) c = hPal(${PAL.shoes});
    else if (p == ${PART.hair}) c = hPal(${PAL.hair});
    else if (p == ${PART.white}) c = vec3(0.93, 0.92, 0.88);
    else if (p == ${PART.iris}) c = hPal(${PAL.eye});
    else if (p == ${PART.brow}) c = hPal(${PAL.hair}) * 0.72;
    else if (p == ${PART.mouth}) c = mix(skin * 0.82, vec3(0.36, 0.08, 0.1), hMouth);
    else if (p == ${PART.skirt}) c = bot;
    else if (p == ${PART.jacket}) c = top * 0.86;
    else if (p == ${PART.gear}) c = hPal(${PAL.gear});
    else if (p == ${PART.pack}) c = hPal(${PAL.pack});
    else if (p == ${PART.spark}) c = vec3(1.0);
    else if (p == ${PART.belt}) c = vec3(0.16, 0.12, 0.09);
    else if (p == ${PART.visor} || p == ${PART.cap}) c = hPal(${PAL.accent});
    else if (p == ${PART.horn}) c = hPal(${PAL.horn});
    else if (p == ${PART.claw}) c = hPal(${PAL.horn}) * 0.8;
    else if (p == ${PART.shell}) c = hPal(${PAL.shell});
    else if (p == ${PART.joint}) c = hPal(${PAL.gear}) * 0.5;
    else if (p == ${PART.glow}) c = hPal(${PAL.glow});
    else if (p == ${PART.plate}) c = top;
    hC0 = c; hC1 = c; hC2 = c;
  }
  float g = hGlow * hPB.w;
  vec3 acc = hPal(${PAL.accent});
  hC0 = mix(hC0, acc, g); hC1 = mix(hC1, acc, g); hC2 = mix(hC2, acc, g);
  vec4 z = hT(${PAR_AT + 2});
  hU = hInfo.x; hFlash = z.x;
  // зомби: рваная одежда (только тело, руки, ноги), пятна кожи и кровь (и голова, кисти)
  hLP = position;
  hZ = vec4(z.yzw, p == ${PART.torso} || p == ${PART.arm} || p == ${PART.leg} ? 1.0 : p == ${PART.head} || p == ${PART.hand} || p == ${PART.skin} ? 2.0 : 0.0);
}`

const FRAG_PARS = `
varying vec3 hLP;
varying vec4 hZ;
varying vec3 hC0;
varying vec3 hC1;
varying vec3 hC2;
varying vec2 hTh;
varying float hU;
varying float hFlash;
// Пятна без шума по решётке (8 хэшей на пиксель дороги на телефоне): четыре синуса с перекосом, 0..1.
float hNoise(vec3 q) { vec3 p = q * 1.8; return 0.5 + 0.5 * sin(p.x * 1.7 + 2.1 * sin(p.y * 1.3 + p.z * 0.9)) * sin(p.y * 1.9 + 1.7 * sin(p.z * 1.1 - p.x * 0.7)); }`
// Зомби (hZ: рваная одежда, пятна кожи, кровь, часть): край рукава, штанины и ворота рваный, в ткани дыры до кожи
// с тёмной бахромой, кожа в пятнах, бурые пятна крови. Без зомби (hZ.xyz = 0) — прежняя ровная граница.
const FRAG_COLOR = `
{ float hw = max(fwidth(hU), 1e-4);
  vec2 th = hTh;
  float tz = hZ.w > 0.5 && hZ.w < 1.5 ? hZ.x : 0.0;
  if (tz > 0.0) { float n = hNoise(hLP * 34.0) - 0.5; th += vec2(n * 0.1, n * 0.08) * tz; }
  float k0 = clamp((hU - th.x) / hw + 0.5, 0.0, 1.0), k1 = clamp((hU - th.y) / hw + 0.5, 0.0, 1.0);
  vec3 hc = mix(mix(hC2, hC1, k1), hC0, k0);
  if (hZ.w > 0.5 && hZ.x + hZ.y + hZ.z > 0.0) {
    float skin = hZ.w > 1.5 ? 1.0 : k0;
    if (tz > 0.0) {
      float h = hNoise(hLP * 13.0 + 3.1), cloth = (1.0 - k0) * tz;
      hc = mix(hc, hc * 0.45, smoothstep(0.7, 0.74, h) * cloth);
      float hole = smoothstep(0.76, 0.78, h) * cloth;
      hc = mix(hc, hC0 * 0.8, hole);
      skin = max(skin, hole);
    }
    hc *= 1.0 - hZ.y * skin * 0.32 * smoothstep(0.35, 0.75, hNoise(hLP * 19.0 + 11.0));
    hc = mix(hc, vec3(0.32, 0.04, 0.03), hZ.z * 0.8 * smoothstep(0.8, 0.88, hNoise(hLP * 7.0 + 5.3)));
  }
  diffuseColor.rgb *= hc;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.9), hFlash); }`

// PBR (реализм): шероховатость и металл по части тела.
const RM = `
varying vec2 hRM;
void hRough() {
  int p = int(hSkin.w + 0.5);
  hRM = vec2(0.86, 0.0);
  if (p == ${PART.head} || p == ${PART.skin} || p == ${PART.hand}) hRM = vec2(0.52, 0.0);
  else if (p == ${PART.hair}) hRM = vec2(0.62, 0.0);
  else if (p == ${PART.white} || p == ${PART.iris} || p == ${PART.spark}) hRM = vec2(0.12, 0.0);
  else if (p == ${PART.mouth}) hRM = vec2(0.4, 0.0);
  else if (p == ${PART.shoe}) hRM = vec2(0.55, 0.0);
  else if (p == ${PART.gear}) hRM = vec2(0.42, 0.55);
  else if (p == ${PART.visor}) hRM = vec2(0.1, 0.3);
  else if (p == ${PART.belt}) hRM = vec2(0.6, 0.0);
  else if (p == ${PART.horn} || p == ${PART.claw}) hRM = vec2(0.42, 0.0);
  else if (p == ${PART.shell}) hRM = vec2(0.48, 0.08);
  else if (p == ${PART.joint}) hRM = vec2(0.5, 0.7);
  else if (p == ${PART.plate}) hRM = vec2(0.34, 0.55);
  else if (p == ${PART.glow}) hRM = vec2(0.2, 0.0);
  if (p == ${PART.torso} && hInfo.x > hPA.z) hRM = vec2(0.52, 0.0);
}`

const SKIN_POS = `
transformed = (hM * vec4(transformed, 1.0)).xyz;
if (hHide > 0.5) transformed = vec3(0.0);`

// Вставка скелета в шейдер; hull: обводка (раздувание по нормали, лицо без обводки).
function inject(sh, o) {
  sh.uniforms.hPose = o.pose
  sh.uniforms.hMouth = o.mouth
  if (o.hullW) sh.uniforms.hHullW = o.hullW
  let v = sh.vertexShader
  v = v.replace('#include <common>', '#include <common>\n' + PARS + (o.color ? COLOR : '') + (o.pbr ? RM : '') + (o.hullW ? '\nuniform float hHullW;' : ''))
  v = v.replace('void main() {', 'void main() {\n  hPrep();' + (o.color ? '\n  hColor();' : '') + (o.pbr ? '\n  hRough();' : ''))
  v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mat3(hM) * objectNormal);')
  let morph = 'transformed += hFem * hPA.x + hFat * hPA.y;'
  if (o.hullW) {
    const face = [PART.white, PART.iris, PART.brow, PART.mouth, PART.spark].map((p) => `p == ${p}`).join(' || ')
    morph += `\n{ int p = int(hSkin.w + 0.5); if (${face}) hHide = 1.0; transformed += normalize(normal) * hHullW; }`
  }
  v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + morph)
  v = v.replace('#include <project_vertex>', SKIN_POS + '\n#include <project_vertex>')
  if (o.color) v = v.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor = vec3(1.0);\n#endif')
  sh.vertexShader = v
  if (o.color) {
    let f = sh.fragmentShader
    f = f.replace('#include <common>', '#include <common>\n' + FRAG_PARS + (o.pbr ? '\nvarying vec2 hRM;' : ''))
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
    if (o.pbr) {
      f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = hRM.x;')
      f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = hRM.y;')
    }
    sh.fragmentShader = f
  }
}

// Материалы людей стиля: main (материал стиля + кожа), depth (тень), hull (обводка мульта, null без неё).
// o.night: () => true, когда ночь у реализма (L.real.time): у look.night её нет (ночь там — время, а не сеттинг).
export function humanMaterials(look, poseTex, o = {}) {
  const pose = { value: poseTex }
  const mouth = { value: look.real ? 0.3 : look.mat === 'clay' ? 0.85 : look.mat === 'neon' ? 0.2 : 1 }
  const main = styleMaterial(look)
  const prev = main.onBeforeCompile
  const pbr = main.isMeshStandardMaterial
  // Ночь (Дима 01.12): у реализма монстры были силуэтами — контровой свет луны по краю (одна степень на пиксель) и
  // светящиеся глаза зомби и зверей (у людей глаза обычные).
  const isNight = () => !!(look.night || (o.night && o.night()))
  main.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r)
    const night = isNight(), rim = night && pbr ? 0.8 : 0
    inject(sh, { pose, mouth, color: true, pbr })
    if (night) {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
{ int p = int(hSkin.w + 0.5); if (p == ${PART.iris} && (hT(${PAR_AT + 2}).y > 0.0 || hPA.z > 5.0)) vGlow = max(vGlow, 0.85); }`)
    }
    if (rim) {
      sh.uniforms.hNightRim = { value: new THREE.Color('#9fb8ff').multiplyScalar(rim) }
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 hNightRim;')
        .replace('#include <opaque_fragment>', 'outgoingLight += hNightRim * (diffuseColor.rgb * 1.4 + 0.08) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2);\n#include <opaque_fragment>')
    }
  }
  const key = main.customProgramCacheKey
  main.customProgramCacheKey = () => 'golem-human-' + (isNight() ? 'night-' : '') + (key ? key() : main.type)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.onBeforeCompile = (sh) => inject(sh, { pose, mouth })
  depth.customProgramCacheKey = () => 'golem-human-depth'
  let hull = null
  if (look.outline) {
    const ink = look.mat === 'neon' ? look.palette.glow : look.palette.ink
    hull = new THREE.MeshBasicMaterial({ color: new THREE.Color(ink), side: THREE.BackSide, toneMapped: look.mat !== 'neon' })
    const hullW = { value: 0.011 * (look.outline / 0.045) }
    hull.onBeforeCompile = (sh) => inject(sh, { pose, mouth, hullW })
    hull.customProgramCacheKey = () => 'golem-human-hull'
    hull.userData.width = hullW
  }
  return { main, depth, hull, pose }
}
