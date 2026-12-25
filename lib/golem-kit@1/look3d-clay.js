/*
 * look3d-clay.js: стиль «пластилин» (clay) для look3d. Приём по мотивам Claybound (только идея, код свой):
 * модели из простых фигур выглядят слепленными руками.
 *   материал матовый (MeshStandardMaterial, roughness 0.94, metalness 0);
 *   рельеф отпечатков пальцев и вмятин поверх всех материалов стиля: шум в шейдере по положению точки
 *     в координатах объекта, умноженному на его размер (отпечатки одного размера на любом предмете и не
 *     растягиваются вместе с моделью), вдали гаснет (нет ряби);
 *   форма комковатая: вершины сдвинуты гладким полем шума на 1-2 % (одинаковые точки сдвигаются одинаково,
 *     швы деталей не рвутся и не прячутся);
 *   сжатие-растяжение сильнее (look3d-hero.js, look3d-fx.js берут CLAY_SQUASH).
 * Подключает look3d-parts.js (patch), сам ничего не рисует. DOM не нужен.
 */

import * as THREE from 'three'

export const CLAY_SQUASH = 1.7
// k: размер клетки отпечатка (м), bump сила рельефа, lump комковатость (доля метра у шума формы), fade дальность.
export const CLAY_DEFAULT = { cell: 0.11, bump: 1, lump: 0.03, fade: [7, 22] }
export const clayOf = (look) => ({ ...CLAY_DEFAULT, ...(typeof look.clay === 'object' ? look.clay : {}) })

const VERT_PARS = `varying vec3 vClayPos;
uniform float uClayLump;
vec3 clayH3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) - 0.5; }
vec3 clayField(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(clayH3(i), clayH3(i + vec3(1, 0, 0)), f.x), mix(clayH3(i + vec3(0, 1, 0)), clayH3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(clayH3(i + vec3(0, 0, 1)), clayH3(i + vec3(1, 0, 1)), f.x), mix(clayH3(i + vec3(0, 1, 1)), clayH3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`

// Размер объекта: длины столбцов матрицы модели (и экземпляра у InstancedMesh).
const VERT_MAIN = `vec3 clS = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
#ifdef USE_BATCHING
clS *= vec3(length(batchingMatrix[0].xyz), length(batchingMatrix[1].xyz), length(batchingMatrix[2].xyz));
#endif
#ifdef USE_INSTANCING
clS *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#endif
vec3 clW = transformed * clS;
transformed += clayField(clW * 3.2) * uClayLump * 2.0 / max(clS, vec3(1e-3));
vClayPos = clW;`

const FRAG_PARS = `varying vec3 vClayPos;
uniform float uClayCell; uniform float uClayBump; uniform vec2 uClayFade;
float clayHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// Высота рельефа: в каждой клетке иногда отпечаток пальца (кольца вокруг центра, края мягкие) и вмятина.
float clayHeight(vec3 q) {
  vec3 b = floor(q - 0.5); float h = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 o = b + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    float r1 = clayHash(o), r2 = clayHash(o + 7.13), r3 = clayHash(o + 3.71);
    vec3 c = o + 0.5 + (vec3(r1, r2, r3) - 0.5) * 0.7;
    vec3 dv = q - c; dv.y *= 1.0 + r2 * 0.6;
    float d = length(dv), w = 1.0 - smoothstep(0.18, 0.62, d);
    float print = step(0.45, r1) * (0.5 + 0.5 * sin(d * 46.0 + r3 * 6.28)) * w;
    h += print * 0.55 - w * w * 0.7 * r2;
  }
  return h;
}
vec3 clayNormal(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos)), vSigmaY = normalize(dFdy(surf_pos)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`

const FRAG_MAIN = `{
  float clFade = 1.0 - smoothstep(uClayFade.x, uClayFade.y, length(vViewPosition));
  if (clFade > 0.0) {
    float clH = clayHeight(vClayPos / uClayCell);
    vec2 clD = vec2(dFdx(clH), dFdy(clH)) * 0.65 * uClayBump * clFade;
    normal = clayNormal(-vViewPosition, normal, clD, faceDirection);
  }
}`

// Вставка в шейдер материала стиля (зовёт patch из look3d-parts.js после своих замен).
export function clayShader(sh, clay) {
  sh.uniforms.uClayLump = { value: clay.lump }
  sh.uniforms.uClayCell = { value: clay.cell }
  sh.uniforms.uClayBump = { value: clay.bump }
  sh.uniforms.uClayFade = { value: new THREE.Vector2(clay.fade[0], clay.fade[1]) }
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_PARS)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN)
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_MAIN)
}
