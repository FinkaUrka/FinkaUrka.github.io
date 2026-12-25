/*
 * genre-fps-tac-skin.js: the CS:GO look of the in-game windows of the tactical match (Dima 11.12): the pause card, the
 * buy window, the scoreboard and the HUD boxes become flat dark panels with square corners, a narrow type, a gold edge
 * and a green main button. The lobby has its own skin (genre-fps-tac-menu.js). Everything hangs on html.gtac-cs, so other
 * themes are untouched.
 *
 *   tacSkin(document)   // once, for a tactical theme
 */
const CSS = `
html.gtac-cs{--cs-gold:#e0ab3d;--cs-line:#3b4048;--cs-bg:rgba(22,24,29,.93);--cs-ink:#d7dbe2;--cs-dim:#8d95a1;--cs-font:Bahnschrift,'Roboto Condensed','Arial Narrow','Segoe UI',system-ui,sans-serif}
html.gtac-cs .golem-pause .golem-card{font-family:var(--cs-font)!important;background:var(--cs-bg)!important;border:1px solid var(--cs-line)!important;border-top:3px solid var(--cs-gold)!important;border-radius:0!important;clip-path:none!important;box-shadow:0 8px 28px rgba(0,0,0,.55)}
html.gtac-cs .golem-pause .golem-title{font-family:var(--cs-font)!important;letter-spacing:.14em!important;text-transform:uppercase!important;color:#f2f4f7!important;text-shadow:none}
html.gtac-cs .golem-pause .golem-btn{font-family:var(--cs-font)!important;font-weight:700!important;letter-spacing:.1em!important;text-transform:uppercase!important;border-radius:0!important;clip-path:none!important;background:#23272e!important;color:var(--cs-ink)!important;border:1px solid var(--cs-line)!important;box-shadow:none!important;text-shadow:none}
html.gtac-cs .golem-pause .golem-btn:hover{background:#2d323a!important;border-color:#6b7380}
html.gtac-cs .golem-pause .golem-btn:first-of-type{background:linear-gradient(180deg,#6cb33a,#4a8a22)!important;border-color:#8ed25a!important;color:#f4fff0}
html.gtac-cs .gtb-win{font-family:var(--cs-font);background:var(--cs-bg);border:1px solid var(--cs-line);border-top:3px solid var(--cs-gold);border-radius:0;box-shadow:0 8px 28px rgba(0,0,0,.55)}
html.gtac-cs .gtb-head b{color:#f2f4f7;letter-spacing:.1em;text-transform:uppercase}
html.gtac-cs .gtb-head span{color:#9ad06a}
html.gtac-cs .gtb-col h4{letter-spacing:.14em;text-transform:uppercase;color:var(--cs-dim);opacity:1;padding-bottom:3px;border-bottom:1px solid var(--cs-line)}
html.gtac-cs .gtb-card{border-radius:0;background:#1b1e23;border:1px solid var(--cs-line)}
html.gtac-cs .gtb-card:hover{background:#262a31;border-color:#6b7380}
html.gtac-cs .gtb-card.have{border-color:#e8eaee;background:#2a2e35;box-shadow:inset 0 -3px 0 var(--cs-gold)}
html.gtac-cs .gtb-stat u,html.gtac-cs .gtb-stat u s{border-radius:0}
html.gtac-cs .gtb-stat u s{background:var(--cs-gold)}
html.gtac-cs .gtb-btn{border-radius:0;font-weight:700;letter-spacing:.08em;text-transform:uppercase;background:linear-gradient(180deg,#6cb33a,#4a8a22);color:#f4fff0;border:1px solid #8ed25a}
html.gtac-cs .gtb-btn.ghost{background:#23272e;color:var(--cs-ink);border-color:var(--cs-line)}
html.gtac-cs .gtb-btn kbd{border-radius:0}
html.gtac-cs .gtx{font-family:var(--cs-font)}
html.gtac-cs .gtx-card,html.gtac-cs .gtx-col{border-radius:0}
html.gtac-cs .gtx-head b{letter-spacing:.1em;text-transform:uppercase}
html.gtac-cs .gfp-box{font-family:var(--cs-font);border-radius:0;background:rgba(22,24,29,.82);border:1px solid var(--cs-line)}
html.gtac-cs .gfp-score,html.gtac-cs .gfp-toast,html.gtac-cs .gfp-goal{font-family:var(--cs-font);border-radius:0}
html.gtac-cs .gfp-banner{font-family:var(--cs-font);text-transform:uppercase;letter-spacing:.12em}
html.gtac-cs .gfp-hp{border-radius:0}
`
export function tacSkin(doc) {
  if (!doc || !doc.head || doc.getElementById('gtac-cs-skin')) return
  const st = doc.createElement('style')
  st.id = 'gtac-cs-skin'
  st.textContent = CSS
  doc.head.appendChild(st)
  doc.documentElement.classList.add('gtac-cs')
}
