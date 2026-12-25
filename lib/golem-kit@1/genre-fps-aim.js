/*
 * genre-fps-aim.js: прицеливание в шутере genre-fps.js (Дима 02.12: «везде сразу нужно добавлять возможность
 * прицеливания»). Есть во всех играх движка без поля темы: ПК — правая кнопка мыши, держать; телефон — кнопка
 * «прицел» у огня, переключатель (нажал — в прицеле, нажал ещё раз — вышел), как в Last Beacon и мобильных шутерах:
 * большой палец правой руки нужен, чтобы вести взгляд и жать огонь, держать им ещё и прицел нельзя.
 *
 * В прицеле (доля входа ads 0..1, плавно за AIM.in, выход за AIM.out): ствол уходит в центр к линии взгляда
 * (look3d-guns.js: целик или коллиматор и мушка ровно по центру), перекрестие гаснет; у оружия из деталей без мушки
 * (лук, арбалет, посох) по центру маленькая красная точка HUD; обзор уже в zoom
 * раз (по типу оружия), поворот мыши и стика во столько же раз медленнее, разброс и отдача взгляда меньше, ход
 * медленнее, бега нет. Во время перезарядки и смены оружия прицел снят (ствол уходит вниз), потом сам возвращается,
 * если кнопка ещё держится. Числа ниже можно крутить, ничего не ломая.
 *
 *   stepAim(H, want, block, dt) -> 'in' | 'out' | ''   шаг боя (genre-fps-sim.js), H.ads и H.aim
 *   aimFov(fov, zoom, ads), aimSens(zoom, ads)          обзор камеры и чувствительность (genre-fps.js, вид)
 */
export const AIM = {
  in: 0.18, out: 0.15, // вход и выход, секунды
  // Обзор уже во столько раз (по типу оружия темы, genre-fps-theme.js GUNS); иначе def.
  zoom: { pistol: 1.3, rifle: 1.4, shotgun: 1.3, sniper: 1.5, plasma: 1.4, bow: 1.35, crossbow: 1.45, magic: 1.3 }, def: 1.35,
  scope: 3, // оптика модели (вид прицела 'scope', look3d-guns.js): увеличение через трубу
  spread: 0.35, // разброс в прицеле: доля разброса от бедра
  kick: 0.65, // отдача взгляда: доля
  speed: 0.62, // ход: доля
  // Подпись кнопки телефона (читает экранный диктор; на кнопке значок).
  label: { ru: 'Прицел', en: 'Aim', pt: 'Mira' },
}

const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0)
// Плавный вход: медленно в начале и в конце (камера и ствол без рывка).
export const aimEase = (a) => { const t = clamp01(a); return t * t * (3 - 2 * t) }
export const zoomOf = (g, sight) => (sight === 'scope' ? AIM.scope : (g && AIM.zoom[g.type]) || AIM.def)
// Обзор в прицеле: тангенс полуугла уже в zoom раз (а не сам угол): картинка увеличена ровно в zoom раз.
export function aimFov(fov, zoom, ads) {
  const k = 1 + ((zoom || 1) - 1) * aimEase(ads)
  return (2 * Math.atan(Math.tan((fov * Math.PI) / 360) / k) * 180) / Math.PI
}
// Чувствительность: во столько же раз ниже, во сколько увеличена картинка (цель под пальцем ходит с той же скоростью).
export const aimSens = (zoom, ads) => 1 / (1 + ((zoom || 1) - 1) * aimEase(ads))
// Разброс, отдача и ход в прицеле: доля от бедра.
export const aimSpread = (ads) => 1 - (1 - AIM.spread) * clamp01(ads)
export const aimKick = (ads) => 1 - (1 - AIM.kick) * clamp01(ads)
export const aimSpeed = (ads) => 1 - (1 - AIM.speed) * clamp01(ads)

// Шаг прицела героя: want — кнопка держится (переключатель телефона включён), block — перезарядка, смена оружия,
// подкат или герой пал. H.aim: прицел включён сейчас; смена — 'in' или 'out' (звук), иначе ''.
export function stepAim(H, want, block, dt) {
  const on = !!want && !block, was = !!H.aim
  H.aim = on
  const a = H.ads || 0
  H.ads = on ? Math.min(1, a + dt / AIM.in) : Math.max(0, a - dt / AIM.out)
  return on === was ? '' : on ? 'in' : 'out'
}

// Перекрестие от бедра своё у каждого типа оружия (Дима 04.12: «прицелы у всех оружий стали одинаковыми»): пути SVG
// в поле -24..24, рисуются белым с тёмной обводкой, как перекрестие L.juice (.gj-cross; разлёт при стрельбе он же).
// Точка в центре — путь 'M0 0h.01' с круглым концом.
const DOT = 'M0 0h.01'
const ring = (r) => 'M' + -r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0'
export const CROSS = {
  rifle: 'M0-14V-6M0 6V14M-14 0H-6M6 0H14',
  smg: 'M0-12V-7M0 7V12M-12 0H-7M7 0H12' + DOT,
  pistol: 'M0-9V-4M0 4V9M-9 0H-4M4 0H9',
  shotgun: ring(12) + 'M-15 0H-12M12 0H15' + DOT,
  sniper: 'M0-17V-12M0 12V17M-17 0H-12M12 0H17' + DOT,
  plasma: ring(7) + 'M0-14V-10M-12 7L-9 5M12 7L9 5',
  bow: 'M-8 7L0-1L8 7' + DOT,
  crossbow: 'M-13 0H-5M5 0H13M0 5V11' + DOT,
  harpoon: 'M-13 0H-5M5 0H13M0 5V11' + DOT,
  magic: 'M0-9L9 0L0 9L-9 0Z' + DOT,
  // The tactical match (genre-fps-tac-sights.js): one reticle per gun class, all with a centre dot and a gap, so the target is not covered.
  tacPistol: 'M-10 0H-5M5 0H10M0 5V10' + DOT,
  tacRevolver: 'M-10 0H-5M5 0H10M0-10V-5' + DOT,
  tacSmg: 'M-9 0H-4M4 0H9' + DOT,
  tacRifle: 'M0-15V-7M0 7V15M-15 0H-7M7 0H15' + DOT,
  tacShotgun: 'M-13-13H-8M-13-13V-8M13-13H8M13-13V-8M-13 13H-8M-13 13V8M13 13H8M13 13V8' + DOT,
  tacSniper: 'M0-21V-7M0 7V21M-21 0H-7M7 0H21M-3-11H3M-3 11H3M-11-3V3M11-3V3' + DOT,
}
const crossSvg = (d) => '<svg viewBox="-24 -24 48 48" width="100%" height="100%" fill="none"><path d="' + d + '" stroke="rgba(0,0,0,.55)" stroke-width="4.7" stroke-linecap="round" stroke-linejoin="round"/><path d="' + d + '" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
// Оптика (вид прицела 'scope', look3d-guns.js): ствол прячется, вид через трубу — тёмное поле вокруг круга линзы,
// сетка с толстыми концами и метками, красная точка в центре.
const SCOPE_SVG = '<svg viewBox="-50 -50 100 100" width="100%" height="100%" fill="none">' +
  '<path d="M-50 0H-11M11 0H50M0-50V-11M0 11V50" stroke="#0b0b0b" stroke-width="1.6"/>' +
  '<path d="M-11 0H11M0-11V11" stroke="#0b0b0b" stroke-width="0.35"/>' +
  '<path d="M-8 -.9V.9M-5.5 -.9V.9M-3 -.9V.9M3 -.9V.9M5.5 -.9V.9M8 -.9V.9M-.9-8H.9M-.9-5.5H.9M-.9-3H.9M-.9 3H.9M-.9 5.5H.9M-.9 8H.9" stroke="#0b0b0b" stroke-width="0.3"/>' +
  '<circle r="0.55" fill="#ff3b30"/></svg>'
const CSS = '.gfp-dot{position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#ff3b30;box-shadow:0 0 0 1px rgba(0,0,0,.55),0 0 6px rgba(255,59,48,.9);pointer-events:none;z-index:9310;opacity:0}' +
  '.gfp-scope{position:fixed;inset:0;pointer-events:none;z-index:9290;opacity:0;display:none;background:radial-gradient(circle at 50% 50%,rgba(0,0,0,0) 0,rgba(0,0,0,0) 37vmin,rgba(0,0,0,.35) 41vmin,rgba(0,0,0,.92) 43.5vmin,#000 45vmin)}' +
  '.gfp-scope svg{position:absolute;left:50%;top:50%;width:90vmin;height:90vmin;margin:-45vmin 0 0 -45vmin}'
// Гаснущее перекрестие L.juice (.gj-cross), точка по центру (dot: у оружия без своей мушки) и вид через оптику: раз в
// кадр set(ads, dot, sight); sight — { kind, type } от вида (genre-fps-view.js): перекрестие по type, оптика при kind 'scope'.
export function aimHud() {
  const doc = globalThis.document
  let el = null, scope = null, cross = null, was = -1, shape = ''
  return {
    set(ads, dot = true, sight = null) {
      if (!doc || !doc.body) return
      if (!cross || !cross.isConnected) { cross = doc.querySelector('.gj-cross'); shape = '' }
      const type = (sight && (sight.cross || sight.type)) || '', d = CROSS[type] || CROSS.rifle
      if (cross && shape !== d) { shape = d; cross.innerHTML = crossSvg(d) }
      const scoped = !!sight && sight.kind === 'scope'
      const a = Math.round(clamp01(ads) * 20) / 20, key = a + (dot ? 1 : 0) * 10 + (scoped ? 100 : 0)
      if (key === was) return
      was = key
      if (!el) {
        const st = doc.createElement('style'); st.textContent = CSS; (doc.head || doc.documentElement).appendChild(st)
        el = doc.createElement('div'); el.className = 'gfp-dot'; doc.body.appendChild(el)
        scope = doc.createElement('div'); scope.className = 'gfp-scope'; scope.innerHTML = SCOPE_SVG; doc.body.appendChild(scope)
      }
      // оптика: вид через трубу проявляется к концу входа (ствол прячется при SCOPE_HIDE, look3d-guns.js)
      const sc = scoped ? clamp01((aimEase(a) - 0.8) / 0.1) : 0
      scope.style.display = sc > 0 ? 'block' : 'none'
      scope.style.opacity = String(sc)
      el.style.opacity = String(dot && !scoped && a > 0.5 ? (a - 0.5) * 2 : 0)
      if (cross) cross.style.opacity = String(1 - a)
    },
  }
}
