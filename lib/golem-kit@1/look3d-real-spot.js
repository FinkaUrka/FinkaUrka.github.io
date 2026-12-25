/*
 * look3d-real-spot.js: одиночные пятна на земле стиля «реализм» (look3d-real.js), кодом в шейдере, без декалей.
 * Ячейка мира 7 м, в части ячеек (по сиду уровня uSeed) одно пятно рваного края: лужа (тёмная, гладкая, ровная —
 * блестит отражением неба), масло на асфальте, трещины, грязь, листья на земле. Только на горизонтальном (пол, земля,
 * дорога) и только на «земляных» поверхностях: бетон, асфальт, плитка, палуба, камень, земля.
 *
 *   REAL_SPOT_GLSL   // void realSpot(vec2 q, vec3 n, int layer, inout vec3 col, inout float wet, inout float fl)
 * Нужны функции ntH ntN из look3d-notile.js (NOTILE_GLSL) и uSeed.
 */
export const REAL_SPOT_GLSL = `
void realSpot(vec2 q, vec3 n, int L, inout vec3 col, inout float wet, inout float fl) {
  bool asph = L == 6, soil = L == 11, hard = L == 1 || L == 7 || L == 8 || L == 10;
  if (n.y < 0.8 || !(asph || soil || hard)) return;
  vec2 c = q / 7.0, ci = floor(c), cf = fract(c);
  float h = ntH(ci + uSeed * 1.7);
  if (h > 0.34) return;
  vec2 ctr = vec2(ntH(ci + 3.1 + uSeed), ntH(ci + 8.7 - uSeed)) * 0.4 + 0.3;
  float rad = mix(0.07, 0.2, ntH(ci + 5.5 + uSeed));
  float d = length((cf - ctr) * vec2(1.0, mix(0.55, 1.45, ntH(ci + 9.9)))) / rad;
  d += (ntN(q * 1.3 + ci) - 0.5) * 0.8 + (ntN(q * 4.1) - 0.5) * 0.25;
  float b = 1.0 - smoothstep(0.7, 1.0, d);
  float rim = (1.0 - smoothstep(1.0, 1.5, d)) * (1.0 - b);
  float k = ntH(ci + 13.3 + uSeed);
  // Виды по поверхности: асфальт — лужа, масло, трещины; земля — лужа, листья, грязь; твёрдое — лужа, трещины, грязь.
  int kind = asph ? (k < 0.45 ? 0 : k < 0.75 ? 1 : 2) : soil ? (k < 0.35 ? 0 : k < 0.7 ? 3 : 4) : (k < 0.5 ? 0 : k < 0.8 ? 2 : 4);
  if (kind == 0) {
    col *= mix(1.0, 0.82, rim) * mix(1.0, 0.5, b);
    wet = max(wet, max(b * 0.97, rim * 0.5));
    fl = max(fl, b * 0.9);
  } else if (kind == 1) {
    float ring = 0.5 + 0.5 * sin(d * 9.0 + q.x * 0.7);
    col *= mix(vec3(1.0), mix(vec3(0.42, 0.42, 0.46), vec3(0.5, 0.44, 0.55), ring * 0.4), b);
    wet = max(wet, b * 0.7);
  } else if (kind == 2) {
    float ln = 1.0 - smoothstep(0.012, 0.03, abs(ntN(q * 2.4 + 3.0) - 0.5)) * 1.0;
    float ln2 = 1.0 - smoothstep(0.01, 0.025, abs(ntN(q * 5.3 + 11.0) - 0.5));
    col *= 1.0 - max(ln, ln2 * 0.6) * (1.0 - smoothstep(0.6, 1.4, d)) * 0.6;
  } else if (kind == 3) {
    vec2 lc = floor(q / 0.22), lf = fract(q / 0.22) - 0.5;
    float lh = ntH(lc + uSeed);
    vec2 lo = vec2(ntH(lc + 1.7), ntH(lc + 4.2)) - 0.5;
    float leaf = (1.0 - smoothstep(0.18, 0.3, length((lf - lo * 0.4) * vec2(1.0, 1.8)))) * step(0.45, lh) * (1.0 - smoothstep(0.5, 1.3, d));
    vec3 lcol = mix(vec3(0.55, 0.3, 0.1), vec3(0.75, 0.55, 0.16), ntH(lc + 2.2)) * mix(0.6, 1.1, lh);
    col = mix(col, lcol, leaf * 0.9);
  } else {
    col *= mix(vec3(1.0), vec3(0.62, 0.55, 0.46), b * 0.85 + rim * 0.3);
    wet = max(wet, b * 0.25);
  }
}
`
