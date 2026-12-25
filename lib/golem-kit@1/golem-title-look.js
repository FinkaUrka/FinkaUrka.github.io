/*
 * golem-title-look.js: вид главного меню Golem (golem-title.js) — пять раскладок и цвета из палитры игры.
 * Ставит golem-kit.js рядом с собой (как audio.js), в игре его не подключают. Golem._titleLook:
 *   colors(look, accent) -> { acc, ink, deep, sky, hor, danger, gold, text, sub, light }
 *   css(look, layout, accent) -> строка CSS для <style id="golem-title-css">
 *   icons: { levels, online, settings, help, lock, star } — SVG строками.
 * Раскладки: side (слева колонка, сцена справа), poster (по центру афиша), cards (карточки уровней снизу),
 * arcade (ретро-аркада: пиксельный шрифт, мигающее «нажми старт»), gothic (тёмная готика: засечки, орнамент).
 * Скин кнопок и надписи берётся из ui стиля (round, block, clean, glow, grim), шрифт из стиля.
 * Затемнения на весь экран нет: только полосы и края под надписями, сцена игры видна.
 * Лобби и ангар (lobby, hangar): тёмная колонка слева, «Играть» справа сверху, значки в углу; телефон стоя:
 * сцена сверху, выбор ниже, «Играть» внизу во всю ширину. emblems: знаки сторон (выдуманные, не армейские).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G._titleLook) return
  const L = G.looks || {}
  const rgbOf = (h) => { let s = String(h || '').replace('#', ''); if (s.length === 3) s = s.split('').map((c) => c + c).join(''); const n = parseInt(s.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const hexOf = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
  const mix = (a, b, t) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)) }
  const rgba = (h, a) => 'rgba(' + rgbOf(h).join(',') + ',' + a + ')'
  const lum = (h) => { const c = rgbOf(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
  // Палитра набора без вида игры (своё меню без look2d/look3d): тёмно-синий и жёлтый, как прежнее меню.
  const BASE = { sky: '#1d2340', horizon: '#3a4370', accent: '#ffd23f', danger: '#ff5a5f', gold: '#ffc83d', ink: '#14121f' }
  const ROUND = '"Arial Rounded MT Bold","Trebuchet MS","Nunito",system-ui,sans-serif'
  const PIXEL = '"Press Start 2P","Courier New",ui-monospace,Menlo,monospace'
  const SERIF = '"Cinzel","Palatino Linotype","Book Antiqua",Georgia,"Times New Roman",serif'

  // Цвета меню: акцент игры (или theme.menu.accent), глубокий тон под надписями (тёмный из неба и чернил),
  // светлый вариант для стиля clean (минимализм: светлая полоса и тёмный текст).
  function colors(look, accent) {
    const p = Object.assign({}, BASE, (look && look.palette) || {})
    const acc = accent || p.accent
    const ink = p.ink || BASE.ink
    let deep = mix(mix(ink, p.sky, 0.3), '#000000', 0.35)
    if (lum(deep) > 0.06) deep = mix(deep, '#000000', 0.5)
    const light = !!(look && look.ui === 'clean')
    return { acc, ink, deep, sky: p.sky, hor: p.horizon || p.sky, danger: p.danger || BASE.danger, gold: p.gold || BASE.gold, light, text: light ? '#1f2430' : '#ffffff', sub: light ? 'rgba(31,36,48,.78)' : 'rgba(255,255,255,.86)', paper: light ? mix(p.sky, '#ffffff', 0.86) : deep, accInk: lum(acc) > 0.35 ? mix(ink, '#000000', 0.2) : '#ffffff' }
  }

  const stroke = (c, w) => [[w, 0], [-w, 0], [0, w], [0, -w], [w, w], [-w, w], [w, -w], [-w, -w]].map(([x, y]) => x + 'px ' + y + 'px 0 ' + c).join(',')
  const steps = (c, n) => { const out = []; for (let i = 1; i <= n; i++) out.push(i + 'px ' + i + 'px 0 ' + c); return out.join(',') }

  // Надпись названия, кнопки и полосы под стиль: что даёт ui стиля.
  function skin(ui, c, font, weight) {
    const f = 'font-family:' + font + ';font-weight:' + weight
    const S = {
      round: {
        name: 'color:' + c.acc + ';text-shadow:' + stroke(c.ink, 4) + ',0 8px 0 ' + c.ink + ',0 14px 24px rgba(0,0,0,.35)',
        btn: 'background:rgba(255,255,255,.94);color:' + c.ink + ';border:3px solid ' + c.ink + ';border-radius:999px;box-shadow:0 4px 0 ' + c.ink,
        on: 'background:' + mix(c.acc, '#ffffff', 0.55),
        panel: 'background:linear-gradient(#fffdf6,' + mix(c.acc, '#ffffff', 0.84) + ');color:' + c.ink + ';border:4px solid ' + c.ink + ';border-radius:26px;box-shadow:0 8px 0 ' + c.ink + ',0 22px 50px rgba(0,0,0,.35)',
      },
      block: {
        name: 'color:' + c.acc + ';text-transform:uppercase;letter-spacing:.04em;text-shadow:' + stroke(c.ink, 3) + ',6px 6px 0 ' + c.ink,
        btn: 'background:' + c.deep + ';color:#fff;border:3px solid #fff;border-radius:0;box-shadow:0 0 0 3px ' + c.ink + ',5px 5px 0 3px rgba(0,0,0,.4);text-transform:uppercase',
        on: 'background:' + mix(c.deep, c.acc, 0.35),
        panel: 'background:' + c.deep + ';color:#fff;border:4px solid #fff;border-radius:0;box-shadow:0 0 0 4px ' + c.ink + ',10px 10px 0 4px rgba(0,0,0,.45);text-transform:uppercase',
      },
      clean: {
        name: 'color:' + c.text + ';font-weight:800;letter-spacing:-.02em;text-shadow:0 2px 18px rgba(255,255,255,.6)',
        btn: 'background:rgba(255,255,255,.92);color:#23262e;border:0;border-radius:14px;box-shadow:0 6px 18px rgba(20,24,40,.16)',
        on: 'background:#ffffff;box-shadow:0 0 0 3px ' + rgba(c.acc, 0.6),
        panel: 'background:rgba(255,255,255,.97);color:#23262e;border:0;border-radius:22px;box-shadow:0 24px 60px rgba(20,24,40,.3)',
      },
      glow: {
        name: 'color:#fff;text-shadow:0 0 6px ' + c.acc + ',0 0 18px ' + c.acc + ',0 0 42px ' + c.acc + ',0 0 80px ' + c.danger + ';text-transform:uppercase;letter-spacing:.06em',
        btn: 'background:rgba(4,3,14,.55);color:' + c.acc + ';border:2px solid ' + c.acc + ';border-radius:14px;box-shadow:0 0 14px ' + rgba(c.acc, 0.45) + ',inset 0 0 10px ' + rgba(c.acc, 0.25) + ';text-shadow:0 0 8px ' + c.acc + ';text-transform:uppercase;letter-spacing:.08em',
        on: 'background:' + rgba(c.acc, 0.18) + ';color:#fff',
        panel: 'background:rgba(8,6,24,.92);color:#f2ecff;border:2px solid ' + c.acc + ';border-radius:18px;box-shadow:0 0 28px ' + rgba(c.acc, 0.5) + ',inset 0 0 22px ' + rgba(c.acc, 0.2),
      },
      grim: {
        name: 'color:#ece4cc;text-transform:uppercase;letter-spacing:.14em;text-shadow:0 2px 0 rgba(0,0,0,.6),0 4px 26px rgba(0,0,0,.85)',
        btn: 'background:rgba(10,14,17,.62);color:#e2dccb;border:1px solid rgba(214,204,168,.45);border-radius:3px;box-shadow:none;text-transform:uppercase;letter-spacing:.14em',
        on: 'background:rgba(214,204,168,.2);color:#fff',
        panel: 'background:rgba(10,14,17,.9);color:#d8d4c8;border:1px solid rgba(214,204,168,.35);border-radius:4px;box-shadow:0 20px 60px rgba(0,0,0,.6);text-transform:uppercase;letter-spacing:.06em',
      },
    }
    const s = S[ui] || S.round
    s.f = f
    return s
  }

  // Раскладки: где название, где кнопки, полосы под ними. Общие правила, потом раскладка, потом телефон.
  function layoutCss(lay, c, s) {
    const A = '.gt.gt-' + lay
    const safeT = 'env(safe-area-inset-top,0px)', safeB = 'env(safe-area-inset-bottom,0px)', safeL = 'env(safe-area-inset-left,0px)', safeR = 'env(safe-area-inset-right,0px)'
    const band = (dir, a1, a2, stop) => 'linear-gradient(' + dir + ',' + rgba(c.paper, a1) + ' 0%,' + rgba(c.paper, a2) + ' ' + stop + '%,' + rgba(c.paper, 0) + ' ' + (stop + 30) + '%)'
    const R = {
      side:
        A + ' .gt-shade{background:' + band('90deg', 0.86, 0.6, 30) + '}' +
        A + ' .gt-main{left:calc(max(24px,6vw) + ' + safeL + ');top:calc(16px + ' + safeT + ');bottom:calc(16px + ' + safeB + ');width:min(460px,46vw);justify-content:center;align-items:flex-start;text-align:left}' +
        A + ' .gt-nav{width:min(330px,100%)}' + A + ' .gt-more{flex-direction:column}' +
        A + ' .gt-name{font-size:clamp(38px,5.6vw,78px)}',
      poster:
        A + ' .gt-shade{background:linear-gradient(180deg,' + rgba(c.paper, 0.4) + ' 0%,' + rgba(c.paper, 0) + ' 46%),linear-gradient(0deg,' + rgba(c.paper, 0.55) + ' 0%,' + rgba(c.paper, 0) + ' 30%)}' +
        A + ' .gt-main{left:calc(20px + ' + safeL + ');right:calc(20px + ' + safeR + ');top:calc(7vh + ' + safeT + ');bottom:calc(5vh + ' + safeB + ');align-items:center;justify-content:space-between;text-align:center}' +
        A + ' .gt-name{font-size:clamp(46px,9vw,118px)}' + A + ' .gt-head{align-items:center}' +
        A + ' .gt-nav{align-items:center;width:100%}' + A + ' .gt-more{flex-direction:row;flex-wrap:wrap;justify-content:center}' +
        A + ' .gt-play{min-width:min(320px,80vw)}' + A + ' .gt-stats{position:absolute;right:0;top:-4vh}',
      cards:
        A + ' .gt-shade{background:' + band('160deg', 0.8, 0.45, 26) + ',linear-gradient(0deg,' + rgba(c.paper, 0.8) + ' 0%,' + rgba(c.paper, 0) + ' 36%)}' +
        A + ' .gt-main{left:calc(max(20px,4vw) + ' + safeL + ');right:calc(max(20px,4vw) + ' + safeR + ');top:calc(max(16px,5vh) + ' + safeT + ');align-items:flex-start;text-align:left}' +
        A + ' .gt-name{font-size:clamp(36px,6vw,84px)}' +
        A + ' .gt-nav{flex-direction:row;flex-wrap:wrap;align-items:center}' + A + ' .gt-more{flex-direction:row;flex-wrap:wrap}' +
        A + ' .gt-stats{position:absolute;right:0;top:0;flex-direction:column;align-items:flex-end;gap:4px}' +
        A + ' .gt-strip{display:flex}',
      arcade:
        A + ' .gt-shade{background:repeating-linear-gradient(0deg,rgba(0,0,0,.16) 0 2px,rgba(0,0,0,0) 2px 4px),radial-gradient(ellipse at 50% 50%,' + rgba(c.paper, 0.55) + ' 0%,' + rgba(c.paper, 0.2) + ' 50%,' + rgba('#000000', 0.55) + ' 100%)}' +
        A + ' .gt-main{left:calc(16px + ' + safeL + ');right:calc(16px + ' + safeR + ');top:calc(10px + ' + safeT + ');bottom:calc(10px + ' + safeB + ');align-items:center;justify-content:center;text-align:center;gap:min(3.2vh,22px)}' +
        A + ',' + A + ' .gt-btn,' + A + ' .gt-play{font-family:' + PIXEL + ';font-weight:700}' +
        A + ' .gt-name{font-family:' + PIXEL + ';font-size:clamp(30px,6.4vw,84px);line-height:1.05;text-transform:uppercase;letter-spacing:.02em;color:' + c.acc + ';text-shadow:' + steps(c.danger, 4) + ',' + steps(c.ink, 9).split(',').slice(4).join(',') + '}' +
        A + ' .gt-tag,' + A + ' .gt-press,' + A + ' .gt-stats{text-shadow:2px 2px 0 ' + c.ink + ',0 0 10px rgba(0,0,0,.6)}' +
        A + ' .gt-tag{text-transform:uppercase;letter-spacing:.08em;font-size:clamp(12px,1.5vw,17px);color:#fff}' +
        A + ' .gt-press{display:block}' + A + ' .gt-nav,' + A + ' .gt-head{align-items:center}' +
        A + ' .gt-more{flex-direction:column;align-items:center;gap:2px}' +
        A + ' .gt-more .gt-btn{background:transparent;border:0;box-shadow:none;color:#fff;text-shadow:2px 2px 0 ' + c.ink + ',0 0 10px rgba(0,0,0,.6);text-transform:uppercase;letter-spacing:.06em;min-width:220px;justify-content:center}' +
        A + ' .gt-more .gt-btn:hover,' + A + ' .gt-more .gt-btn:focus-visible,' + A + ' .gt-more .gt-btn.gt-f{color:' + c.acc + ';outline:0}' +
        A + ' .gt-more .gt-btn:hover::before,' + A + ' .gt-more .gt-btn:focus-visible::before,' + A + ' .gt-more .gt-btn.gt-f::before{content:"\\25B6";position:absolute;left:8px;color:' + c.acc + '}' +
        A + ' .gt-play{border-radius:0;text-transform:uppercase}' + A + ' .gt-more .gt-ico{display:none}' +
        A + ' .gt-stats{position:absolute;left:0;right:0;top:0;justify-content:center;gap:28px;text-transform:uppercase;letter-spacing:.08em}' + A + ' .gt-stat b{color:' + c.acc + '}',
      gothic:
        // Тень под надписями посередине (сцена бывает светлой) и тёмные края; сцена по краям видна.
        A + ' .gt-shade{background:radial-gradient(ellipse 62% 58% at 50% 52%,rgba(0,0,0,.6) 0%,rgba(0,0,0,.34) 55%,rgba(0,0,0,0) 100%),radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 34%,rgba(0,0,0,.62) 78%,rgba(0,0,0,.86) 100%)}' +
        A + ' .gt-main{left:calc(16px + ' + safeL + ');right:calc(16px + ' + safeR + ');top:calc(12px + ' + safeT + ');bottom:calc(max(16px,5vh) + ' + safeB + ');align-items:center;justify-content:center;text-align:center}' +
        A + ' .gt-name{font-family:' + SERIF + ';font-weight:600;font-size:clamp(38px,7vw,96px);text-transform:uppercase;letter-spacing:.16em;color:' + mix(c.gold, '#efe6cf', 0.6) + ';text-shadow:0 2px 0 rgba(0,0,0,.7),0 0 36px rgba(0,0,0,.9),0 0 70px ' + rgba(c.danger, 0.35) + '}' +
        A + ' .gt-head::before,' + A + ' .gt-head::after{content:"";display:block;height:1px;width:min(420px,70vw);margin:0 auto;background:linear-gradient(90deg,transparent,' + rgba('#e8dcc0', 0.7) + ',transparent)}' +
        A + ' .gt-head::before{margin-bottom:14px}' + A + ' .gt-head::after{margin-top:14px}' +
        A + ' .gt-tag{font-family:' + SERIF + ';font-style:italic;letter-spacing:.06em;color:rgba(240,232,212,.92);text-shadow:0 1px 8px rgba(0,0,0,.95)}' +
        A + ' .gt-head{align-items:center}' + A + ' .gt-nav{align-items:center;margin-top:3vh}' + A + ' .gt-more{flex-direction:column;align-items:center;gap:0}' +
        A + ' .gt-btn,' + A + ' .gt-play{font-family:' + SERIF + '}' +
        A + ' .gt-play{background:rgba(0,0,0,.28);color:#efe6cf;text-shadow:0 1px 6px rgba(0,0,0,.9);border:1px solid rgba(232,220,192,.6);border-left:0;border-right:0;border-radius:0;box-shadow:none;letter-spacing:.3em;text-transform:uppercase;min-width:min(300px,80vw)}' +
        A + ' .gt-play:hover,' + A + ' .gt-play:focus-visible{background:' + rgba(c.danger, 0.22) + ';outline:0}' +
        A + ' .gt-more .gt-btn{background:transparent;border:0;box-shadow:none;color:rgba(232,224,204,.86);text-shadow:0 1px 8px rgba(0,0,0,.95);letter-spacing:.22em;text-transform:uppercase;min-width:240px;justify-content:center}' +
        A + ' .gt-more .gt-btn:hover,' + A + ' .gt-more .gt-btn:focus-visible,' + A + ' .gt-more .gt-btn.gt-f{color:#fff;outline:0;text-shadow:0 0 12px ' + rgba(c.danger, 0.8) + '}' +
        A + ' .gt-more .gt-ico{display:none}' + A + ' .gt-stats{justify-content:center;font-family:' + SERIF + ';letter-spacing:.12em;text-transform:uppercase}' +
        A + ' .gt-panel{font-family:' + SERIF + '}',
    }
    // Телефон боком (844x390): название меньше, второстепенные кнопки сеткой в два столбца или строкой.
    const low = '@media (max-height:500px){' +
      A + ' .gt-main{gap:8px}' + A + ' .gt-tag{font-size:13px;-webkit-line-clamp:2}' +
      A + ' .gt-btn,' + A + ' .gt-play{min-height:44px;font-size:15px;padding:0 14px}' +
      (lay === 'side' ? A + ' .gt-name{font-size:clamp(28px,8.5vh,44px)}' + A + ' .gt-more{display:grid;grid-template-columns:1fr 1fr;gap:8px}' + A + ' .gt-main{width:min(400px,50vw)}' : '') +
      (lay === 'poster' ? A + ' .gt-name{font-size:clamp(32px,12vh,56px)}' + A + ' .gt-main{top:calc(16px + ' + safeT + ');bottom:calc(12px + ' + safeB + ')}' + A + ' .gt-stats{top:0}' : '') +
      (lay === 'cards' ? A + ' .gt-name{font-size:clamp(26px,8.5vh,42px)}' + A + ' .gt-strip{bottom:calc(8px + ' + safeB + ')}' + A + ' .gt-card{width:84px;height:78px}' : '') +
      (lay === 'arcade' ? A + ' .gt-name{font-size:clamp(22px,9vh,40px)}' + A + ' .gt-more{flex-direction:row;flex-wrap:wrap;justify-content:center}' + A + ' .gt-more .gt-btn{min-width:0;padding:0 22px}' + A + ' .gt-press{font-size:12px}' + A + ' .gt-stats{font-size:11px}' : '') +
      (lay === 'gothic' ? A + ' .gt-name{font-size:clamp(28px,10vh,48px)}' + A + ' .gt-more{flex-direction:row;flex-wrap:wrap;justify-content:center}' + A + ' .gt-more .gt-btn{min-width:0;padding:0 16px}' + A + ' .gt-nav{margin-top:0}' + A + ' .gt-head::before{margin-bottom:6px}' + A + ' .gt-head::after{margin-top:6px}' : '') +
      '}'
    // Телефон стоя (390x844): название наверху, кнопки внизу во всю ширину.
    const tall = '@media (max-width:600px) and (orientation:portrait){' +
      A + ' .gt-main{left:calc(16px + ' + safeL + ');right:calc(16px + ' + safeR + ');width:auto;top:calc(max(28px,6vh) + ' + safeT + ');bottom:calc(20px + ' + safeB + ');justify-content:space-between}' +
      A + ' .gt-nav{width:100%}' + A + ' .gt-play{width:100%;min-width:0}' +
      (lay === 'side' ? A + ' .gt-shade{background:' + band('0deg', 0.88, 0.6, 34) + ',' + band('180deg', 0.7, 0.3, 14) + '}' + A + ' .gt-more{display:grid;grid-template-columns:1fr 1fr;gap:10px}' + A + ' .gt-name{font-size:clamp(34px,11vw,52px)}' : '') +
      (lay === 'poster' ? A + ' .gt-name{font-size:clamp(40px,13vw,64px)}' + A + ' .gt-stats{position:static}' : '') +
      (lay === 'cards' ? A + ' .gt-main{bottom:auto}' + A + ' .gt-nav{flex-direction:column;align-items:stretch}' + A + ' .gt-more{display:grid;grid-template-columns:1fr 1fr;gap:10px}' + A + ' .gt-stats{position:static;flex-direction:row}' : '') +
      (lay === 'arcade' ? A + ' .gt-name{font-size:clamp(26px,9vw,44px)}' + A + ' .gt-main{justify-content:center}' : '') +
      (lay === 'gothic' ? A + ' .gt-name{font-size:clamp(30px,10vw,52px);letter-spacing:.1em}' + A + ' .gt-main{justify-content:center}' : '') +
      '}'
    if (lay === 'lobby' || lay === 'hangar') return lobbyCss(A, c, lay)
    return (R[lay] || R.poster) + low + tall
  }

  // Окна набора (пауза, победа, поражение, связь потеряна, сеть без меню) в игре с лобби или ангаром: тёмная
  // панель со срезанными углами и кнопки лобби вместо карточки стиля. body.gt-skin-lobby ставит golem-title.js.
  function screenSkin(c, line, tile, cut) {
    const S = 'body.gt-skin-lobby .golem-screen:not(.gt)', acc = c.acc
    return [
      S + '{background:rgba(5,7,10,.55)}',
      S + ' .golem-card{max-width:400px;padding:22px 22px 20px;color:#eef0f3;background:rgba(11,13,17,.93);border:1px solid ' + line + ';border-radius:0;' + cut(18) + ';box-shadow:none;text-transform:none;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
      S + ' .golem-title{font-size:clamp(24px,4vw,32px);color:#fff;text-shadow:none;text-transform:uppercase;letter-spacing:.06em}',
      S + '.golem-win .golem-title{color:' + acc + '}' + S + '.golem-over .golem-title{color:' + c.danger + '}',
      S + ' .golem-sub{color:rgba(255,255,255,.72);opacity:1}',
      S + ' .golem-btn{display:flex;align-items:center;justify-content:center;width:100%;min-width:0;min-height:56px;margin:18px 0 0;padding:0 18px;font-size:19px;text-transform:uppercase;letter-spacing:.06em;color:' + c.accInk + ';background:' + acc + ';border:0;border-radius:0;' + cut(12) + ';box-shadow:inset 0 -5px 0 ' + mix(acc, '#000000', 0.35) + ',inset 0 2px 0 ' + mix(acc, '#ffffff', 0.35) + ';text-shadow:none;opacity:1}',
      S + ' .golem-btn.golem-btn2{min-height:48px;margin:10px 0 0;font-size:14px;color:#eef0f3;background:' + tile + ';border:1px solid ' + line + ';' + cut(8) + ';box-shadow:none}',
      S + ' .golem-btn.golem-btn2:hover,' + S + ' .golem-btn.golem-btn2:focus-visible{color:#fff;background:' + rgba(acc, 0.16) + ';border-color:' + acc + ';outline:0}',
      S + ' .golem-btn:not(.golem-btn2):hover{filter:brightness(1.07)}',
      S + ' .golem-togs{gap:8px;margin-top:16px}',
      S + ' .golem-tog{min-height:40px;padding:0 14px;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#eef0f3;background:' + tile + ';border:1px solid ' + line + ';border-radius:0;' + cut(8) + '}',
      S + ' .golem-tog.off{opacity:.5}' + S + ' .golem-tog:hover{border-color:' + acc + '}',
      S + ' .golem-stat{border-radius:0;background:' + tile + '}',
    ]
  }

  // Лобби: колонка слева (стороны, плитки, карусель, полосы), справа сверху значки и «Играть», stage под моделью.
  function lobbyCss(A, c, lay) {
    const safeT = 'env(safe-area-inset-top,0px)', safeB = 'env(safe-area-inset-bottom,0px)', safeL = 'env(safe-area-inset-left,0px)', safeR = 'env(safe-area-inset-right,0px)'
    const acc = c.acc, line = 'rgba(255,255,255,.12)', tile = 'rgba(255,255,255,.06)', W = 'min(400px,40vw)'
    const hidden = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap'
    // Срез левого верхнего и правого нижнего углов на n пикселей.
    const cut = (n) => 'border-radius:0;clip-path:polygon(' + n + 'px 0,100% 0,100% calc(100% - ' + n + 'px),calc(100% - ' + n + 'px) 100%,0 100%,0 ' + n + 'px)'
    return [
      A + ' .gt-shade{background:linear-gradient(90deg,rgba(5,7,10,.78) 0%,rgba(5,7,10,.5) 30%,rgba(5,7,10,0) 50%),linear-gradient(180deg,rgba(5,7,10,.45) 0%,rgba(5,7,10,0) 22%)}',
      A + ' .gt-lob{position:absolute;left:calc(16px + ' + safeL + ');top:calc(14px + ' + safeT + ');bottom:calc(14px + ' + safeB + ');width:' + W + ';box-sizing:border-box;display:flex;flex-direction:column;gap:12px;padding:16px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;color:#eef0f3;background:rgba(11,13,17,.8);border:1px solid ' + line + ';border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.45);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transition:opacity .18s}',
      A + ' .gt-name{font-size:clamp(24px,2.8vw,38px)}' + A + ' .gt-tag{font-size:14px;-webkit-line-clamp:2}',
      A + ' .gt-sides{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px}',
      A + ' .gt-sidebtn{display:flex;align-items:center;gap:10px;min-height:62px;padding:6px 12px;cursor:pointer;color:#eef0f3;background:' + tile + ';border:2px solid ' + line + ';border-radius:10px;font-size:15px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;text-align:left;opacity:.72;transition:opacity .12s,background .12s}',
      A + ' .gt-sidebtn>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      A + ' .gt-sidebtn.gt-on{opacity:1;background:' + rgba(acc, 0.14) + ';box-shadow:inset 0 0 0 2px ' + acc + '}',
      A + ' .gt-emb{flex:none;width:34px;height:34px;display:inline-flex}' + A + ' .gt-emb svg{width:100%;height:100%}',
      A + ' .gt-sec h3{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 6px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.58)}',
      A + ' .gt-count{letter-spacing:.04em;font-variant-numeric:tabular-nums;color:rgba(255,255,255,.8)}',
      A + ' .gt-opts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}',
      A + ' .gt-opt{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;min-height:54px;padding:6px 10px;box-sizing:border-box;cursor:pointer;color:#fff;text-align:left;background:' + tile + ';border:1px solid ' + line + ';border-radius:8px}',
      A + ' .gt-opt small{font-size:11px;text-transform:uppercase;letter-spacing:.08em;opacity:.6}' + A + ' .gt-opt b{font-size:14px;line-height:1.15;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow-wrap:normal;word-break:normal;-webkit-hyphens:auto;hyphens:auto}',
      A + ' .gt-opt.gt-fixed{cursor:default;background:transparent}',
      A + ' button.gt-opt:hover,' + A + ' .gt-opt.gt-f,' + A + ' .gt-rcard:hover,' + A + ' .gt-arrow:hover{border-color:' + acc + '}',
      A + ' .gt-car{display:flex;align-items:center;gap:6px}',
      A + ' .gt-arrow{position:relative;flex:none;width:34px;height:84px;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;color:#fff;background:' + tile + ';border:1px solid ' + line + ';border-radius:8px}',
      A + ' .gt-arrow>span:last-child,' + A + ' .gt-ibtn>span:last-child{' + hidden + '}',
      A + ' .gt-rail{flex:1;min-width:0;display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding:0;scrollbar-width:none;padding:3px 0;-webkit-overflow-scrolling:touch}' + A + ' .gt-rail::-webkit-scrollbar{display:none}',
      A + ' .gt-rcard{position:relative;flex:0 0 calc((100% - 16px) / 3);min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px 5px 6px;box-sizing:border-box;cursor:pointer;color:#fff;background:' + tile + ';border:2px solid transparent;border-radius:10px;scroll-snap-align:start}',
      A + ' .gt-rcard.gt-on{border-color:' + acc + ';background:' + rgba(acc, 0.12) + '}' + A + ' .gt-rcard:disabled{opacity:.45;cursor:default}',
      A + ' .gt-rcard b,' + A + ' .gt-rcard small{display:block;width:100%;text-align:center}' + A + ' .gt-rcard b{font-size:13px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' + A + ' .gt-rcard small{font-size:11px;opacity:.65;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      A + ' .gt-rcard>.gt-ico{position:absolute;right:6px;top:6px;width:16px;height:16px}',
      A + ' .gt-thumb{width:100%;height:60px;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:6px;background:rgba(0,0,0,.35)}' + A + ' .gt-thumb canvas{display:block;width:100%;height:100%;object-fit:cover}',
      A + ' .gt-chip{width:40px;height:40px;display:flex;align-items:center;justify-content:center;border-radius:50%;font-size:19px;font-weight:800;color:#fff;background:#56606e;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25)}',
      A + ' .gt-statbox{display:grid;gap:7px;padding:10px 12px;background:rgba(0,0,0,.3);border-radius:10px}',
      A + ' .gt-shead{display:flex;align-items:center;justify-content:space-between;gap:10px}' + A + ' .gt-sname{font-size:19px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      A + ' .gt-badge{flex:none;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;background:' + acc + ';color:' + c.accInk + '}',
      A + ' .gt-bar{display:grid;grid-template-columns:minmax(0,8em) 1fr auto;align-items:center;gap:8px;font-size:13px}' + A + ' .gt-bar span{opacity:.8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      A + ' .gt-bar i{display:block;height:6px;border-radius:3px;overflow:hidden;background:rgba(255,255,255,.12)}' + A + ' .gt-bar em{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,' + mix(acc, '#ffffff', 0.25) + ',' + acc + ');transition:width .25s}',
      A + ' .gt-bar b{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:3.4em}',
      A + ' .gt-keys{margin-top:auto;display:grid;gap:3px;font-size:12px;line-height:1.35;color:rgba(255,255,255,.5)}',
      A + ' .gt-right{position:absolute;right:calc(16px + ' + safeR + ');top:calc(14px + ' + safeT + ');width:min(300px,34vw);display:flex;flex-direction:column;align-items:flex-end;gap:12px;transition:opacity .18s}',
      A + ' .gt-icons{display:flex;gap:8px}',
      A + ' .gt-icons .gt-ibtn{width:44px;min-height:44px;height:44px;padding:0;justify-content:center;color:#fff;background:rgba(11,13,17,.72);border:1px solid ' + line + ';border-radius:10px;box-shadow:none}',
      A + ' .gt-go{display:flex;flex-direction:column;gap:10px;width:100%}' + A + ' .gt-go .gt-btn{justify-content:center}',
      A + ' .gt-go .golem-btn.gt-play{width:100%;min-height:68px;padding:0 20px;font-size:clamp(20px,2.2vw,28px);text-transform:uppercase;letter-spacing:.06em;color:' + c.accInk + ';background:' + acc + ';border:0;border-radius:12px;box-shadow:0 6px 0 ' + mix(acc, '#000000', 0.4) + ',0 16px 34px rgba(0,0,0,.45);text-shadow:none}',
      A + ' .gt-go .golem-btn.gt-play:active{transform:translateY(3px);box-shadow:0 3px 0 ' + mix(acc, '#000000', 0.4) + '}',
      A + ' .gt-stage{position:absolute;left:calc(' + W + ' + 32px + ' + safeL + ');right:0;top:0;bottom:0;pointer-events:none}',
      A + ' .gt-stage.gt-drag{pointer-events:auto;cursor:grab;touch-action:none}' + A + ' .gt-stage.gt-drag:active{cursor:grabbing}',
      A + ' .gt-hint{position:absolute;left:50%;bottom:calc(18px + ' + safeB + ');transform:translateX(-50%);font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.55);text-shadow:0 1px 4px rgba(0,0,0,.8);pointer-events:none;white-space:nowrap}',
      A + '.gt-panel-on .gt-lob,' + A + '.gt-panel-on .gt-right,' + A + '.gt-panel-on .gt-hint{opacity:0;visibility:hidden}',
      // Один вид у всего лобби: прямые края и срезанные углы (как у военных меню), без круглых и «пилюль».
      // Срез clip-path съедает наружные тени, поэтому объём кнопки «Играть» внутренней полосой снизу.
      A + ' .gt-lob{' + cut(18) + '}' + A + ' .gt-sidebtn,' + A + ' .gt-rcard,' + A + ' .gt-statbox{' + cut(10) + '}',
      A + ' .gt-opt,' + A + ' .gt-arrow,' + A + ' .gt-icons .gt-ibtn,' + A + ' .gt-chip{' + cut(8) + '}' + A + ' .gt-thumb{' + cut(6) + '}' + A + ' .gt-badge{' + cut(5) + '}',
      A + ' .gt-sidebtn.gt-on{box-shadow:inset 0 0 0 2px ' + acc + ',inset 0 -3px 0 ' + acc + '}',
      A + ' .gt-go .golem-btn.gt-play{' + cut(14) + ';border:0;outline:0;box-shadow:inset 0 -6px 0 ' + mix(acc, '#000000', 0.35) + ',inset 0 2px 0 ' + mix(acc, '#ffffff', 0.35) + '}',
      A + ' .gt-go .golem-btn.gt-play:active{transform:translateY(2px);box-shadow:inset 0 -3px 0 ' + mix(acc, '#000000', 0.35) + '}',
      A + ' .gt-go .gt-btn{' + cut(10) + ';min-height:48px;color:#eef0f3;background:rgba(11,13,17,.78);border:1px solid ' + line + ';box-shadow:none;text-shadow:none;text-transform:uppercase;letter-spacing:.06em;font-size:15px}',
      A + ' .gt-go .gt-btn:hover,' + A + ' .gt-go .gt-btn.gt-f,' + A + ' .gt-icons .gt-ibtn:hover{color:#fff;background:' + rgba(acc, 0.16) + ';border-color:' + acc + '}',
      A + ' .gt-panel{' + cut(18) + '}' + A + ' .gt-panel .gt-btn{' + cut(8) + ';box-shadow:none}',
      // Окна лобби (настройки, как играть, по сети) тёмные, как колонка: светлая карточка стиля сюда не идёт (Дима 09.12).
      A + ' .gt-panel{color:#eef0f3;background:rgba(11,13,17,.93);border:1px solid ' + line + ';box-shadow:none;text-transform:none;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
      A + ' .gt-ph h2{color:#fff;text-shadow:none;font-size:20px;text-transform:uppercase;letter-spacing:.06em}',
      A + ' .gt-panel .gt-btn{min-height:44px;font-size:14px;text-transform:uppercase;letter-spacing:.05em;text-shadow:none}',
      A + ' .gt-panel .gt-btn:not(.gt-sel){color:#eef0f3;background:' + tile + ';border:1px solid ' + line + '}',
      A + ' .gt-panel .gt-btn:not(.gt-sel):hover,' + A + ' .gt-panel .gt-btn.gt-f:not(.gt-sel){color:#fff;background:' + rgba(acc, 0.16) + ';border-color:' + acc + '}',
      A + ' .gt-panel .gt-row>span{color:rgba(255,255,255,.72)}' + A + ' .gt-panel .gt-help div{color:#eef0f3}',
      A + ' .gt-panel .golem-tog{' + cut(8) + ';min-height:40px;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#eef0f3;background:' + tile + ';border:1px solid ' + line + '}',
      // Сеть в окне лобби (net.js рисует шаги сюда): подпись, поле кода, список игроков, кнопки во всю ширину.
      A + ' .gt-net{display:flex;flex-direction:column;gap:10px}' + A + ' .gt-net .golem-sub{margin:0;font-size:15px;line-height:1.45;color:rgba(255,255,255,.72);opacity:1}' + A + ' .gt-net .golem-sub:empty{display:none}',
      A + ' .gt-net .golem-btn{display:flex;align-items:center;justify-content:center;width:100%;min-width:0;min-height:56px;margin:4px 0 0;padding:0 18px;font-size:19px;text-transform:uppercase;letter-spacing:.06em;color:' + c.accInk + ';background:' + acc + ';border:0;border-radius:0;' + cut(12) + ';box-shadow:inset 0 -5px 0 ' + mix(acc, '#000000', 0.35) + ',inset 0 2px 0 ' + mix(acc, '#ffffff', 0.35) + ';text-shadow:none;opacity:1}',
      A + ' .gt-net .golem-btn[hidden]{display:none}' + A + ' .gt-net .golem-btn.golem-net-wait{opacity:.55;cursor:default}',
      A + ' .gt-net .golem-btn.golem-btn2,' + A + ' .gt-net .gt-btn{justify-content:center;width:100%;min-height:48px;margin:0;font-size:14px;color:#eef0f3;background:' + tile + ';border:1px solid ' + line + ';' + cut(8) + ';box-shadow:none}',
      A + ' .gt-net .golem-btn.golem-btn2:hover,' + A + ' .gt-net .gt-btn:hover,' + A + ' .gt-net .gt-btn.gt-f{color:#fff;background:' + rgba(acc, 0.16) + ';border-color:' + acc + '}',
      A + ' .gt-net .golem-net-field{max-width:none;margin:0;border-radius:0;border:1px solid ' + line + ';background:rgba(0,0,0,.35);' + cut(8) + '}' + A + ' .gt-net .golem-net-field:focus{outline:0;border-color:' + acc + '}',
      A + ' .gt-net .golem-net-list{max-width:none;margin:0}' + A + ' .gt-net .golem-net-list div{border-radius:0;background:' + tile + ';' + cut(6) + '}' + A + ' .gt-net .golem-net-note{margin:0;font-size:13px;color:rgba(255,255,255,.6);opacity:1}',
      // Пауза, итог и прочие окна набора в игре с лобби: тот же вид, что у меню (класс ставит golem-title.js).
      ...screenSkin(c, line, tile, cut),
      lay === 'hangar' ? A + ' .gt-shade{background:linear-gradient(90deg,rgba(5,7,10,.5) 0%,rgba(5,7,10,0) 40%)}' : '',
      // Телефон боком: всё плотнее, колонка шире.
      '@media (max-height:500px){' + A + ' .gt-lob{width:min(360px,46vw);top:calc(8px + ' + safeT + ');bottom:calc(8px + ' + safeB + ');gap:8px;padding:10px}' +
        A + ' .gt-name{font-size:22px}' + A + ' .gt-tag{display:none}' + A + ' .gt-sidebtn{min-height:42px;font-size:13px}' + A + ' .gt-emb{width:24px;height:24px}' +
        A + ' .gt-opt{min-height:42px;padding:4px 8px}' + A + ' .gt-opt b{font-size:12px}' + A + ' .gt-keys{display:none}' + A + ' .gt-thumb{height:44px}' + A + ' .gt-arrow{height:66px}' +
        A + ' .gt-statbox{gap:4px;padding:8px 10px}' + A + ' .gt-sname{font-size:16px}' + A + ' .gt-bar{font-size:12px}' +
        A + ' .gt-right{top:calc(8px + ' + safeT + ');width:min(240px,30vw);gap:8px}' + A + ' .gt-go .golem-btn.gt-play{min-height:52px;font-size:18px}' + A + ' .gt-icons .gt-ibtn{width:40px;height:40px;min-height:40px}' +
        A + ' .gt-stage{left:calc(min(360px,46vw) + 16px + ' + safeL + ')}}',
      // Телефон стоя: сцена сверху (у ангара), выбор ниже, «Играть» внизу во всю ширину.
      '@media (max-width:600px) and (orientation:portrait){' + A + ' .gt-shade{background:linear-gradient(0deg,rgba(5,7,10,.8) 0%,rgba(5,7,10,.4) 60%,rgba(5,7,10,0) 100%)}' +
        A + ' .gt-lob{left:calc(10px + ' + safeL + ');right:calc(10px + ' + safeR + ');width:auto;top:' + (lay === 'hangar' ? '40vh' : 'calc(66px + ' + safeT + ')') + ';bottom:calc(84px + ' + safeB + ');padding:12px;gap:10px}' +
        A + ' .gt-stage{left:0;right:0;top:0;bottom:auto;height:40vh}' + A + ' .gt-right{left:calc(10px + ' + safeL + ');right:calc(10px + ' + safeR + ');top:calc(10px + ' + safeT + ');width:auto}' +
        A + ' .gt-go{position:fixed;left:calc(10px + ' + safeL + ');right:calc(10px + ' + safeR + ');bottom:calc(12px + ' + safeB + ');width:auto;flex-direction:row}' + A + ' .gt-go .golem-btn.gt-play{flex:2;min-height:60px}' + A + ' .gt-go .gt-btn{flex:1;min-height:60px}' +
        A + ' .gt-hint{bottom:8px}' + A + ' .gt-keys{display:none}' + A + ' .gt-opts{grid-template-columns:repeat(2,minmax(0,1fr))}' + (lay === 'hangar' ? A + ' .gt-lob .gt-head{display:none}' : '') + '}',
    ].join('')
  }

  function css(look, layout, accent) {
    const lk = look || {}
    const c = colors(lk, accent)
    const font = lk.font || ROUND, weight = lk.weight || 800
    const s = skin(lk.ui, c, font, weight)
    const A = '.gt'
    const safeB = 'env(safe-area-inset-bottom,0px)', safeL = 'env(safe-area-inset-left,0px)', safeR = 'env(safe-area-inset-right,0px)'
    return [
      // Экран набора .golem-screen: без плашки на весь экран, без «щелчок мимо начинает игру».
      'body .golem-screen.gt{display:block;padding:0;background:transparent;cursor:default;color:' + c.text + ';' + s.f + ';animation:golem-tin .35s ease-out}',
      A + ' .gt-shade{position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none}',
      A + ' .gt-main{position:absolute;display:flex;flex-direction:column;gap:14px;transition:opacity .18s}',
      A + '.gt-panel-on .gt-main,' + A + '.gt-panel-on .gt-strip{opacity:0;visibility:hidden}',
      A + ' .gt-head{display:flex;flex-direction:column;gap:8px;max-width:100%}',
      A + ' .gt-name{margin:0;line-height:1.02;overflow-wrap:anywhere;' + s.name + '}',
      A + ' .gt-tag{font-size:clamp(14px,1.7vw,20px);line-height:1.35;max-width:34em;color:' + c.sub + ';display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;text-shadow:' + (c.light ? 'none' : '0 1px 6px rgba(0,0,0,.6)') + '}',
      A + ' .gt-nav{display:flex;flex-direction:column;gap:12px}',
      A + ' .gt-more{display:flex;gap:10px}',
      A + ' button{font:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
      A + ' .golem-btn.gt-play{margin:0;min-width:0;min-height:58px;padding:0 34px;font-size:22px;position:relative}',
      A + ' .gt-btn{position:relative;display:flex;align-items:center;gap:10px;min-height:48px;padding:0 20px;font-size:17px;cursor:pointer;transition:transform .08s,background .12s;' + s.btn + '}',
      A + ' .gt-btn:hover,' + A + ' .gt-btn.gt-f{' + s.on + '}',
      A + ' .gt-btn:active,' + A + ' .gt-card:active{transform:translateY(2px)}',
      A + ' button:focus-visible{outline:3px solid ' + c.acc + ';outline-offset:3px}',
      A + ' .gt-ico{display:inline-flex;width:20px;height:20px;flex:none}' + A + ' .gt-btn>span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      // Второстепенные кнопки сеткой в два столбца (телефон): нечётная последняя во всю ширину.
      A + ' .gt-more>.gt-btn:last-child:nth-child(odd){grid-column:1/-1}' + A + ' .gt-ico svg{width:100%;height:100%}',
      A + ' .gt-stats{display:flex;gap:18px;font-size:14px;color:' + c.sub + ';text-shadow:' + (c.light ? 'none' : '0 1px 4px rgba(0,0,0,.7)') + '}',
      A + ' .gt-stat b{margin-right:6px;font-size:19px;color:' + (c.light ? c.text : '#fff') + ';font-variant-numeric:tabular-nums}',
      A + ' .gt-press{display:none;font-size:clamp(12px,1.6vw,18px);letter-spacing:.14em;text-transform:uppercase;color:#fff;animation:golem-tblink 1.1s steps(1) infinite}',
      // Карточки уровней: полоса внизу (раскладка cards) и сетка в окне «Уровни».
      A + ' .gt-strip{display:none;position:absolute;left:calc(max(20px,4vw) + ' + safeL + ');right:calc(max(20px,4vw) + ' + safeR + ');bottom:calc(max(14px,3vh) + ' + safeB + ');gap:12px;overflow-x:auto;scrollbar-width:none;padding:6px 2px}',
      A + ' .gt-strip::-webkit-scrollbar{display:none}',
      A + ' .gt-card{position:relative;flex:none;width:112px;height:96px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:6px;cursor:pointer;' + s.btn + ';border-radius:' + (lk.ui === 'block' ? '0' : '16px') + '}',
      A + ' .gt-card b{font-size:24px;line-height:1}' + A + ' .gt-card small{font-size:12px;opacity:.85;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      A + ' .gt-card .gt-stars{font-size:13px;letter-spacing:1px;color:' + c.gold + ';text-shadow:0 1px 0 rgba(0,0,0,.5)}',
      A + ' .gt-card.gt-cur{box-shadow:0 0 0 3px ' + c.acc + '}',
      A + ' .gt-card:disabled{opacity:.55;cursor:default}' + A + ' .gt-card:disabled .gt-ico{width:22px;height:22px}',
      // Окна: настройки, уровни, как играть. На месте колонки или по центру.
      A + ' .gt-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,calc(100% - 32px));max-height:calc(100% - 24px);display:flex;flex-direction:column;gap:12px;padding:20px 22px;overflow:auto;animation:golem-tpop .2s ease-out;' + s.panel + '}',
      A + ' .gt-panel[hidden]{display:none}',
      A + ' .gt-ph{display:flex;align-items:center;justify-content:space-between;gap:12px}' + A + ' .gt-ph h2{margin:0;font-size:24px;line-height:1.1}',
      A + ' .gt-panel .gt-btn{min-height:44px}',
      A + ' .gt-row{display:flex;align-items:center;gap:14px;min-height:44px}' + A + ' .gt-row>span{flex:0 0 7.5em;font-size:16px}',
      A + ' .gt-row input[type=range]{flex:1;height:44px;margin:0;accent-color:' + c.acc + ';cursor:pointer;background:transparent}',
      A + ' .gt-row output{flex:0 0 3em;text-align:right;font-variant-numeric:tabular-nums}',
      A + ' .gt-seg{flex:1;display:flex;gap:6px}' + A + ' .gt-seg .gt-btn{flex:1;justify-content:center;padding:0 8px;font-size:15px}',
      A + ' .gt-seg .gt-btn.gt-sel{background:' + c.acc + ';color:' + c.accInk + ';border-color:' + c.acc + '}',
      A + ' .gt-panel .golem-togs{margin-top:4px;justify-content:flex-start}',
      A + ' .gt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px}' + A + ' .gt-grid .gt-card{width:auto;height:88px}',
      A + ' .gt-help{display:grid;gap:8px;font-size:16px;line-height:1.35}' + A + ' .gt-help div{padding-left:14px;border-left:3px solid ' + c.acc + '}',
      // Узкий телефон: подпись строки над кнопками качества, ползунки короче.
      '@media (max-width:480px){' + A + ' .gt-row{flex-wrap:wrap;gap:4px 12px}' + A + ' .gt-row>span{flex:0 0 5.5em}' + A + ' .gt-seg{flex:1 1 100%}}',
      '@media (max-height:500px){' + A + ' .gt-panel{padding:12px 16px;gap:8px}' + A + ' .gt-ph h2{font-size:20px}' + A + ' .gt-row{min-height:40px}' + A + ' .gt-grid .gt-card{height:72px}' + A + ' .gt-help{font-size:14px}}',
      layoutCss(layout, c, s),
      '@keyframes golem-tin{from{opacity:0}}@keyframes golem-tpop{from{opacity:0;transform:translate(-50%,-46%)}}@keyframes golem-tblink{50%{opacity:0}}',
      '@media (prefers-reduced-motion:reduce){body .golem-screen.gt,' + A + ' .gt-panel,' + A + ' .gt-press{animation:none}}',
    ].join('')
  }

  // Значки кнопок: линии в цвет текста (currentColor).
  const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'
  const icons = {
    levels: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    online: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>'),
    settings: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
    help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.8"/><path d="M12 17.2v.1"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    next: svg('<path d="M9 5l7 7-7 7"/>'),
    full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  }
  // Знаки сторон лобби: простые фигуры заливкой (цвет стороны), не знаки настоящих армий и стран.
  const fill = (d) => '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + d + '</svg>'
  const emblems = {
    star: fill('<path d="M12 2.5l2.9 6.4 6.9.7-5.2 4.6 1.5 6.8L12 17.5 5.9 21l1.5-6.8-5.2-4.6 6.9-.7z"/>'),
    circle: fill('<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/>'),
    shield: fill('<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/>'),
    wing: fill('<path d="M2 8.5c4 0 7.2 1.2 10 4 2.8-2.8 6-4 10-4-.8 3.2-3 5.2-6 5.8 1 .8 1.6 1.9 1.6 3.2-2.2 0-4.1-.9-5.6-2.5-1.5 1.6-3.4 2.5-5.6 2.5 0-1.3.6-2.4 1.6-3.2-3-.6-5.2-2.6-6-5.8z"/>'),
    bolt: fill('<path d="M13.5 2L5 13.5h6L9.5 22 19 9.5h-6z"/>'),
    diamond: fill('<path d="M12 2.5l8.5 9.5-8.5 9.5L3.5 12z"/>'),
    cross: fill('<path d="M5.6 3.5L12 9.9l6.4-6.4 2.1 2.1-6.4 6.4 6.4 6.4-2.1 2.1-6.4-6.4-6.4 6.4-2.1-2.1 6.4-6.4-6.4-6.4z"/>'),
  }

  G._titleLook = { colors, css, icons, emblems, mix, rgba }
})(typeof window !== 'undefined' ? window : globalThis)
