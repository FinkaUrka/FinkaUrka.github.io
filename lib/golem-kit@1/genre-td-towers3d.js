/*
 * genre-td-towers3d.js: модели башен движка «защита башнями» для 3D-вида из деталей L.model (одна склейка на часть):
 * основание (стоит) и голова (поворачивается к цели, ствол смотрит в -z). Вид по эпохе сеттинга: old — камень и
 * дерево (лучники, катапульта, ледяной кристалл, баллиста, башня бурь, котёл, знамя), now — бетон и турели,
 * future — тёмный металл и свечение. Уровень 2 и 3: выше, кольца и золотая отделка. Без three: только списки деталей.
 *
 *   towerParts(kind, lv, era, color, P) -> { base: [...], head: [...], headY, spin }
 */
const H = Math.PI / 2

export function towerParts(kind, lv, era, color, P) {
  const k = 1 + (lv - 1) * 0.12, gold = '#ffcf4a', glowC = era === 'future' ? (P.accent || '#5ff3ff') : '#ffe08a'
  const K = color || { gun: '#e0b050', cannon: '#d0603a', frost: '#8ae0ff', sniper: '#c8c8d8', tesla: '#a080ff', poison: '#7ad04a', support: P.accent || '#ffd84a' }[kind]
  const stone = '#a8a294', stone2 = '#8a8478', wood = P.wood || '#7b4f2c', roof = '#a8432f'
  const conc = '#9aa2ac', steel = '#5a626e', dark = '#2e333c', hazard = '#e0b030'
  const fm = '#3a4262', fd = '#22283c'
  const base = [], head = []
  let headY = 1, spin = 0
  const trim = lv >= 3 ? gold : lv === 2 ? '#d8dde4' : null
  if (era === 'old') {
    base.push(['cyl', stone2, [0.78, 0.16, 0.78], [0, 0.16, 0]])
    switch (kind) {
      case 'gun': {
        const h = 0.75 * k
        base.push(['cyl', stone, [0.5, h, 0.5], [0, 0.32 + h, 0]], ['box', wood, [0.12, 0.2, 0.04], [0, 0.6, -0.5]])
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; base.push(['box', stone, [0.11, 0.1, 0.11], [Math.cos(a) * 0.45, 0.42 + h * 2, Math.sin(a) * 0.45]]) }
        headY = 0.36 + h * 2
        head.push(['cyl', wood, [0.32, 0.05, 0.32], [0, 0.05, 0]], ['box', wood, [0.05, 0.05, 0.4], [0, 0.22, -0.15]], ['box', wood, [0.42, 0.035, 0.04], [0, 0.22, -0.48], [0, 0, 0]], ['ball', '#d8b088', [0.12, 0.12, 0.12], [0, 0.32, 0.12]])
        break
      }
      case 'cannon': {
        base.push(['box', wood, [0.5, 0.12, 0.6], [0, 0.42, 0]], ['box', wood, [0.06, 0.4, 0.06], [-0.38, 0.75, 0]], ['box', wood, [0.06, 0.4, 0.06], [0.38, 0.75, 0]])
        headY = 1.1
        head.push(['box', wood, [0.44, 0.06, 0.06], [0, 0, 0]], ['box', wood, [0.06, 0.06, 0.62 * k], [0, 0.18, 0.2], [-0.5, 0, 0]], ['dome', steel, [0.22, 0.14, 0.22], [0, 0.48, 0.62]], ['ball', '#6a6a6a', [0.16, 0.16, 0.16], [0, 0.58, 0.62]])
        break
      }
      case 'frost': {
        const h = 0.55 * k
        base.push(['cyl', stone, [0.36, h, 0.36], [0, 0.32 + h, 0]], ['cyl', stone2, [0.46, 0.08, 0.46], [0, 0.4 + h * 2, 0]])
        headY = 0.95 + h * 2; spin = 0.8
        head.push(['oct', K, [0.32 * k, 0.5 * k, 0.32 * k], [0, 0, 0], null, 1], ['oct', '#ffffff', [0.12, 0.2, 0.12], [0.3, -0.2, 0], null, 1])
        break
      }
      case 'sniper': {
        const h = 0.95 * k
        base.push(['box', stone, [0.42, h, 0.42], [0, 0.32 + h, 0]], ['box', roof, [0.5, 0.06, 0.5], [0, 0.36 + h * 2, 0]])
        headY = 0.42 + h * 2
        head.push(['box', wood, [0.1, 0.1, 0.62], [0, 0.18, -0.1]], ['box', wood, [0.6, 0.05, 0.06], [0, 0.18, -0.55]], ['cone', steel, [0.05, 0.14, 0.05], [0, 0.18, -0.85], [-H, 0, 0]])
        break
      }
      case 'tesla': {
        const h = 0.9 * k
        base.push(['cone', stone, [0.42, h, 0.42], [0, 0.32 + h, 0]])
        for (let i = 0; i < lv; i++) base.push(['torus', '#c08a4a', [0.22 - i * 0.04, 0.22 - i * 0.04, 0.05], [0, 0.6 + i * 0.4, 0], [H, 0, 0]])
        headY = 0.4 + h * 2; spin = 2
        head.push(['ball', K, [0.24 * k, 0.24 * k, 0.24 * k], [0, 0, 0], null, 1], ['torus', '#ffffff', [0.34, 0.34, 0.03], [0, 0, 0], [H, 0, 0], 1])
        break
      }
      case 'poison': {
        base.push(['box', wood, [0.08, 0.2, 0.08], [-0.35, 0.45, 0.2]], ['box', wood, [0.08, 0.2, 0.08], [0.35, 0.45, -0.2]], ['ball', '#ff8a3a', [0.18, 0.14, 0.18], [0, 0.4, 0], null, 1])
        headY = 0.62
        head.push(['dome', '#3a3a3a', [0.55 * k, 0.45 * k, 0.55 * k], [0, 0.45 * k, 0], [Math.PI, 0, 0]], ['cyl', K, [0.48 * k, 0.03, 0.48 * k], [0, 0.42 * k, 0], null, 1], ['ball', K, [0.1, 0.1, 0.1], [0.15, 0.6 * k, 0.1], null, 1])
        break
      }
      default: { // support: знамя
        base.push(['cyl', stone, [0.3, 0.2, 0.3], [0, 0.5, 0]], ['cyl', wood, [0.05, 1.1 * k, 0.05], [0, 0.6 + 1.1 * k, 0]])
        headY = 1.8 * k + 0.5
        head.push(['box', K, [0.02, 0.3, 0.42], [0, -0.05, 0.42]], ['cone', gold, [0.08, 0.14, 0.08], [0, 0.4, 0]])
      }
    }
    if (trim) base.push(['torus', trim, [0.62, 0.62, 0.05], [0, 0.34, 0], [H, 0, 0]])
  } else if (era === 'now') {
    base.push(['box', conc, [0.74, 0.14, 0.74], [0, 0.14, 0]], ['box', hazard, [0.75, 0.03, 0.75], [0, 0.29, 0]])
    switch (kind) {
      case 'gun':
        base.push(['cyl', steel, [0.26, 0.32 * k, 0.26], [0, 0.32 + 0.32 * k, 0]])
        headY = 0.35 + 0.64 * k
        head.push(['box', conc, [0.36, 0.22, 0.4], [0, 0.18, 0]], ['cyl', dark, [0.05, 0.4, 0.05], [-0.12, 0.2, -0.65], [H, 0, 0]], ['cyl', dark, [0.05, 0.4, 0.05], [0.12, 0.2, -0.65], [H, 0, 0]], ['box', K, [0.2, 0.06, 0.04], [0, 0.32, -0.38]])
        if (lv >= 2) head.push(['box', dark, [0.14, 0.14, 0.2], [0.45, 0.15, 0.05]])
        break
      case 'cannon':
        base.push(['cyl', steel, [0.42, 0.18 * k, 0.42], [0, 0.32 + 0.18 * k, 0]])
        headY = 0.35 + 0.36 * k
        head.push(['ball', steel, [0.3, 0.24, 0.3], [0, 0.15, 0]], ['cyl', dark, [0.2 * k, 0.42 * k, 0.2 * k], [0, 0.42, -0.22], [-0.65, 0, 0]], ['torus', K, [0.21 * k, 0.21 * k, 0.04], [0, 0.6, -0.42], [-0.65 + H, 0, 0]])
        break
      case 'frost':
        base.push(['cyl', '#d8f0ff', [0.32, 0.42 * k, 0.32], [0, 0.32 + 0.42 * k, 0]], ['torus', steel, [0.33, 0.33, 0.04], [0, 0.6, 0], [H, 0, 0]])
        headY = 0.36 + 0.84 * k
        head.push(['dome', steel, [0.26, 0.2, 0.26], [0, 0.02, 0]], ['cyl', dark, [0.09, 0.3, 0.09], [0, 0.12, -0.38], [H, 0, 0]], ['ball', K, [0.11, 0.11, 0.11], [0, 0.12, -0.7], null, 1])
        break
      case 'sniper':
        base.push(['box', steel, [0.16, 0.8 * k, 0.16], [0, 0.32 + 0.8 * k, 0]], ['box', conc, [0.36, 0.06, 0.36], [0, 0.36 + 1.6 * k, 0]])
        headY = 0.45 + 1.6 * k
        head.push(['box', dark, [0.14, 0.12, 0.3], [0, 0.1, 0]], ['cyl', dark, [0.035, 0.75, 0.035], [0, 0.12, -0.9], [H, 0, 0]], ['cyl', K, [0.06, 0.14, 0.06], [0, 0.26, -0.05], [H, 0, 0]])
        break
      case 'tesla':
        base.push(['cyl', steel, [0.2, 0.55 * k, 0.2], [0, 0.32 + 0.55 * k, 0]])
        for (let i = 0; i < 3 + lv; i++) base.push(['torus', '#c08a4a', [0.24, 0.24, 0.05], [0, 0.45 + i * 0.2 * k, 0], [H, 0, 0]])
        headY = 0.5 + 1.1 * k; spin = 1.5
        head.push(['ball', K, [0.22, 0.22, 0.22], [0, 0, 0], null, 1], ['torus', steel, [0.3, 0.3, 0.04], [0, 0, 0], [H, 0, 0]])
        break
      case 'poison':
        base.push(['cyl', K, [0.36, 0.34 * k, 0.36], [0, 0.32 + 0.34 * k, 0]], ['box', hazard, [0.2, 0.12, 0.02], [0, 0.6, -0.37]])
        headY = 0.36 + 0.68 * k
        head.push(['dome', steel, [0.3, 0.16, 0.3], [0, 0, 0]], ['cyl', dark, [0.07, 0.3, 0.07], [0, 0.1, -0.4], [H - 0.3, 0, 0]])
        break
      default: // support: радар
        base.push(['box', steel, [0.12, 0.55 * k, 0.12], [0, 0.32 + 0.55 * k, 0]])
        headY = 0.45 + 1.1 * k; spin = 1.4
        head.push(['half', '#e8ecf0', [0.5 * k, 0.16, 0.5 * k], [0, 0.12, 0], [-1.1, 0, 0]], ['cyl', dark, [0.03, 0.2, 0.03], [0, 0.25, -0.15], [0.5, 0, 0]], ['ball', K, [0.06, 0.06, 0.06], [0, 0.42, -0.3], null, 1])
    }
    if (trim) base.push(['box', trim, [0.76, 0.025, 0.76], [0, 0.05, 0]])
  } else {
    base.push(['hex', fd, [0.78, 0.14, 0.78], [0, 0.14, 0]], ['torus', glowC, [0.66, 0.66, 0.03], [0, 0.3, 0], [H, 0, 0], 1])
    switch (kind) {
      case 'gun':
        base.push(['cyl', fm, [0.22, 0.34 * k, 0.22], [0, 0.3 + 0.34 * k, 0]])
        headY = 0.35 + 0.68 * k
        head.push(['oct', fm, [0.3, 0.2, 0.42], [0, 0.15, 0]], ['cyl', K, [0.05, 0.42, 0.05], [0, 0.18, -0.6], [H, 0, 0], 1], ['box', glowC, [0.32, 0.02, 0.1], [0, 0.3, 0], null, 1])
        break
      case 'cannon':
        base.push(['cyl', fm, [0.3, 0.3 * k, 0.3], [0, 0.3 + 0.3 * k, 0]])
        headY = 0.95 + 0.6 * k; spin = 1
        head.push(['ball', K, [0.3 * k, 0.3 * k, 0.3 * k], [0, 0, 0], null, 1], ['torus', fm, [0.42 * k, 0.42 * k, 0.05], [0, 0, 0], [H - 0.4, 0, 0]], ['torus', fm, [0.42 * k, 0.42 * k, 0.05], [0, 0, 0], [H + 0.4, 0.8, 0]])
        break
      case 'frost':
        base.push(['cyl', fm, [0.18, 0.4 * k, 0.18], [0, 0.3 + 0.4 * k, 0]])
        headY = 0.6 + 0.8 * k; spin = 1.2
        for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; head.push(['oct', K, [0.1, 0.32, 0.1], [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], null, 1]) }
        head.push(['ball', '#ffffff', [0.12, 0.12, 0.12], [0, 0, 0], null, 1])
        break
      case 'sniper':
        base.push(['box', fm, [0.2, 0.75 * k, 0.2], [0, 0.3 + 0.75 * k, 0]])
        headY = 0.4 + 1.5 * k
        head.push(['box', fm, [0.16, 0.14, 0.34], [0, 0.1, 0]], ['box', fm, [0.04, 0.05, 0.75], [-0.09, 0.12, -0.8]], ['box', fm, [0.04, 0.05, 0.75], [0.09, 0.12, -0.8]], ['box', K, [0.025, 0.025, 0.7], [0, 0.12, -0.8], null, 1])
        break
      case 'tesla':
        base.push(['cone', fm, [0.36, 0.8 * k, 0.36], [0, 0.3 + 0.8 * k, 0]])
        headY = 0.6 + 1.6 * k; spin = 2.2
        head.push(['torus', K, [0.3, 0.3, 0.04], [0, 0, 0], [H, 0, 0], 1], ['torus', K, [0.2, 0.2, 0.03], [0, 0.25, 0], [H, 0, 0], 1], ['oct', '#ffffff', [0.1, 0.16, 0.1], [0, 0.12, 0], null, 1])
        break
      case 'poison':
        base.push(['dome', fm, [0.48, 0.5 * k, 0.48], [0, 0.28, 0]])
        headY = 0.35 + 0.5 * k; spin = 0.6
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; head.push(['ball', K, [0.08, 0.08, 0.08], [Math.cos(a) * 0.4, 0.2 + (i % 2) * 0.15, Math.sin(a) * 0.4], null, 1]) }
        head.push(['hex', fd, [0.2, 0.08, 0.2], [0, 0.1, 0]])
        break
      default:
        base.push(['box', fm, [0.12, 0.6 * k, 0.12], [0, 0.3 + 0.6 * k, 0]])
        headY = 0.5 + 1.2 * k; spin = 1
        head.push(['torus', K, [0.36 * k, 0.36 * k, 0.05], [0, 0, 0], [H, 0, 0], 1], ['oct', K, [0.12, 0.2, 0.12], [0, 0.1, 0], null, 1])
    }
    if (trim) base.push(['torus', trim, [0.78, 0.78, 0.03], [0, 0.04, 0], [H, 0, 0]])
  }
  return { base, head, headY, spin }
}

// База (что защищаем) и украшения по эпохе: детали L.model.
export function baseParts(era, P) {
  if (era === 'old') return [
    ['box', '#b5ad9c', [1.1, 0.7, 0.9], [0, 0.7, 0]], ['cyl', '#b5ad9c', [0.38, 1.2, 0.38], [-1, 1.2, -0.7]], ['cyl', '#b5ad9c', [0.38, 1.2, 0.38], [1, 1.2, -0.7]],
    ['cone', '#a8432f', [0.48, 0.6, 0.48], [-1, 2.9, -0.7]], ['cone', '#a8432f', [0.48, 0.6, 0.48], [1, 2.9, -0.7]], ['box', '#6a4a2a', [0.3, 0.4, 0.05], [0, 0.4, 0.9]],
    ['cyl', '#6a4a2a', [0.03, 0.6, 0.03], [0, 2, 0]], ['box', P.accent || '#f4c34a', [0.02, 0.18, 0.3], [0, 2.4, 0.3]],
  ]
  if (era === 'now') return [
    ['box', '#8a929c', [1.2, 0.55, 1], [0, 0.55, 0]], ['box', '#5a626e', [1.25, 0.08, 1.05], [0, 1.12, 0]], ['dome', '#d8dde4', [0.6, 0.5, 0.6], [0, 1.2, 0]],
    ['box', '#e0b030', [0.4, 0.3, 0.05], [0, 0.4, 1.02]], ['cyl', '#4a5058', [0.04, 0.5, 0.04], [0.8, 1.6, -0.5]],
  ]
  return [
    ['hex', '#2c3148', [1.2, 0.3, 1.2], [0, 0.3, 0]], ['dome', '#4a5272', [0.95, 0.9, 0.95], [0, 0.6, 0]], ['torus', P.accent || '#5ff3ff', [1, 1, 0.05], [0, 0.65, 0], [H, 0, 0], 1],
    ['oct', P.accent || '#5ff3ff', [0.2, 0.35, 0.2], [0, 1.9, 0], null, 1],
  ]
}
