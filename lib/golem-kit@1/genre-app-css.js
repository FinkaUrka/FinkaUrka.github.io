// Base CSS of the game-like app engine (genre-app): tokens, buttons with a press lip, cards, bubbles, the
// bottom sheet, characters, exercises and motion. Colours come from CSS variables set from the theme.
export const CSS_BASE = `
.ga{--r-ico:12px;--r:16px;--r-card:20px;--r-sheet:28px;--ease:cubic-bezier(.2,.8,.2,1);--spring:cubic-bezier(.34,1.56,.64,1);--q:21px;--q-lh:28px;--opt:17px;--opt-lh:24px;--safe-b:env(safe-area-inset-bottom,0px);--safe-t:env(safe-area-inset-top,0px)}
.ga.ga-kids{--q:24px;--q-lh:31px;--opt:19px;--opt-lh:26px}
html,body{background:var(--bg)!important;overflow:clip!important}
body.ga-app .golem-pausebtn,body.ga-app .golem-screen.golem-start,body.ga-app .golem-screen.golem-pause{display:none!important}
.ga{position:fixed;inset:0;overflow:hidden;overflow:clip;background:var(--bg);color:var(--ink);font-family:var(--font-text),system-ui,sans-serif;font-weight:700;-webkit-font-smoothing:antialiased;touch-action:pan-x pan-y;user-select:none;-webkit-user-select:none}
.ga *,.ga *::before,.ga *::after{box-sizing:border-box}
.ga h1,.ga h2,.ga h3,.ga p{margin:0}
.ga h1,.ga h2,.ga h3,.ga .ga-head-font{font-family:var(--font-head),system-ui,sans-serif}
.ga button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;margin:0}
.ga button:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.ga-screen{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;overflow:clip;animation:ga-screen-in .25s var(--ease) both}
.ga-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.ga-ico{width:24px;height:24px;flex:none;display:block}
.ga-pic{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}
.ga-nowrap{white-space:nowrap}
.ga-kicker{font-size:14px;line-height:18px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--ink2)}
.ga-cap{font-size:14px;line-height:18px;color:var(--ink2)}

/* buttons with a press lip */
.ga-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 24px;border:0;border-radius:var(--r);background:var(--surface);color:var(--ink);font-family:var(--font-head),system-ui,sans-serif;font-size:18px;line-height:22px;font-weight:800;letter-spacing:.02em;text-transform:uppercase;box-shadow:0 4px 0 var(--line-edge);transition:transform .08s linear,box-shadow .08s linear,background-color .2s,color .2s}
.ga-btn:active:not(:disabled){transform:translateY(4px);box-shadow:0 0 0 transparent}
.ga-btn.is-main{background:var(--accent);color:#fff;box-shadow:0 4px 0 var(--accent-edge)}
.ga-btn.is-ok{background:var(--ok);color:#fff;box-shadow:0 4px 0 var(--ok-edge)}
.ga-btn.is-bad{background:var(--bad);color:#fff;box-shadow:0 4px 0 var(--bad-edge)}
.ga-btn.is-ghost{background:transparent;box-shadow:none;border:2px solid var(--line);color:var(--ink2)}
.ga-btn:disabled,.ga-btn.is-off{background:var(--off);color:var(--off-ink);box-shadow:0 4px 0 var(--off-edge);cursor:default}
.ga-btn.is-wide{width:100%}
.ga-iconbtn{width:44px;height:44px;flex:none;border-radius:14px;border:2px solid var(--line);background:var(--surface);color:var(--ink2);display:grid;place-items:center;padding:0;box-shadow:0 3px 0 var(--line)}
.ga-iconbtn:active{transform:translateY(3px);box-shadow:none}
.ga-iconbtn.is-flat{border:0;background:transparent;box-shadow:none}
.ga-pill{display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 12px 0 8px;border-radius:999px;background:var(--surface);border:2px solid var(--line);font-size:16px;font-weight:800;color:var(--ink)}
.ga-pill .ga-ico{width:22px;height:22px}
.ga-foot{flex:none;padding:12px 16px calc(16px + var(--safe-b));background:linear-gradient(to top,var(--bg) 70%,transparent);position:relative;z-index:3}
.ga-foot .ga-btn{width:100%;max-width:520px;margin:0 auto;display:flex}

/* answer cards */
.ga-card{position:relative;display:flex;align-items:center;gap:14px;width:100%;min-height:64px;padding:12px 16px;border:2px solid var(--line);border-radius:var(--r-card);background:var(--surface);box-shadow:0 4px 0 var(--line);font-size:var(--opt);line-height:var(--opt-lh);font-weight:700;text-align:left;overflow-wrap:anywhere;transition:transform .15s var(--ease),box-shadow .15s,background-color .2s,border-color .2s,opacity .2s}
.ga-card:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 var(--line)}
.ga-card.is-sel{border-color:var(--accent);background:var(--accent-soft);box-shadow:0 4px 0 var(--accent)}
.ga-card.is-ok{border-color:var(--ok);background:var(--ok-soft);box-shadow:0 4px 0 var(--ok);color:var(--ok-ink);animation:ga-pop .22s var(--spring)}
.ga-card.is-bad{border-color:var(--bad);background:var(--bad-soft);box-shadow:0 4px 0 var(--bad);color:var(--bad-ink);animation:ga-shake .32s linear}
.ga-card.is-miss{border-color:var(--ok);border-style:dashed}
.ga-card.is-gone{opacity:.28;pointer-events:none}
.ga-card:disabled{cursor:default}
.ga-card .ga-mark{position:absolute;right:12px;top:50%;width:26px;height:26px;margin-top:-13px;border-radius:50%;display:grid;place-items:center;color:#fff}
.ga-card.is-ok .ga-mark{background:var(--ok)}.ga-card.is-bad .ga-mark{background:var(--bad)}
.ga-card .ga-mark .ga-ico{width:16px;height:16px}
.ga-card-pic{width:44px;height:44px;flex:none}
.ga-key{display:none;flex:none;width:30px;height:30px;border-radius:9px;border:2px solid var(--line);font-size:14px;font-weight:800;color:var(--ink2);place-items:center}
@media (pointer:fine){.ga-key{display:grid}}
.ga-cards{display:flex;flex-direction:column;gap:12px;width:100%}
.ga-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%}
.ga-tile{flex-direction:column;justify-content:center;text-align:center;gap:8px;min-height:clamp(132px,19dvh,172px);padding:12px 8px}
.ga-tile .ga-card-pic{width:clamp(64px,9.5dvh,96px);height:clamp(64px,9.5dvh,96px)}
.ga-tile .ga-key{position:absolute;left:8px;top:8px}
.ga-tile .ga-mark{top:10px;right:10px;margin:0}

/* speech bubble and characters */
.ga-bubble{position:relative;background:var(--surface);border:2px solid var(--line);border-radius:20px;padding:12px 16px 14px;font-size:var(--q);line-height:var(--q-lh);font-weight:800;overflow-wrap:anywhere}
.ga-bubble.tail-left::before{content:'';position:absolute;left:-9px;bottom:18px;width:14px;height:14px;background:var(--surface);border-left:2px solid var(--line);border-bottom:2px solid var(--line);transform:rotate(45deg)}
.ga-bubble.tail-up::before{content:'';position:absolute;left:var(--tx,40px);top:-9px;width:16px;height:16px;background:var(--surface);border-left:2px solid var(--line);border-top:2px solid var(--line);transform:rotate(45deg);transition:left .3s var(--ease)}
.ga-who{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:14px;line-height:18px;font-weight:800;color:var(--ink2);letter-spacing:.02em}
.ga-avatar{width:36px;height:36px;border-radius:50%;overflow:hidden;flex:none;background:var(--accent-soft);display:block}
.ga-avatar svg{width:100%;height:100%;display:block}
.ga-char{display:block;width:100%;height:auto;overflow:visible}
.ga-breathe{transform-box:view-box;transform-origin:50% 97%;animation:ga-breathe 2.4s ease-in-out infinite}
.ga-blink{transform-box:fill-box;transform-origin:center;animation:ga-blink 4.2s infinite}
.ga-mouthmove{transform-box:fill-box;transform-origin:center;animation:ga-mouth .28s ease-in-out infinite alternate}
.ga-mood-happy .ga-breathe,.ga-mood-party .ga-breathe{animation:ga-hop .6s var(--spring) 2}
.ga-mood-sad .ga-head{transform-box:view-box;transform-origin:50% 60%;transform:rotate(-4deg);transition:transform .3s}
.ga-cloud{animation:ga-drift 14s ease-in-out infinite alternate}
.ga-glow{transform-box:fill-box;transform-origin:center;animation:ga-glow 3s ease-in-out infinite}
.ga-twinkle{animation:ga-twinkle 2s ease-in-out infinite}
.ga-float{animation:ga-bob 3s ease-in-out infinite}
.ga-house-label{font-family:var(--font-head),sans-serif;font-size:19px;font-weight:800}
.ga-scene{position:absolute;inset:0;width:100%;height:100%;display:block}

/* bottom sheet, toast, flash */
.ga-sheet{position:absolute;left:0;right:0;bottom:0;z-index:20;border-radius:var(--r-sheet) var(--r-sheet) 0 0;transform:translateY(110%);transition:transform .26s var(--ease);box-shadow:0 -8px 30px rgba(40,30,60,.14)}
.ga-sheet.is-open{transform:translateY(0)}
.ga-sheet.tone-ok{background:var(--ok-soft)}.ga-sheet.tone-bad{background:var(--bad-soft)}.ga-sheet.tone-info{background:var(--surface)}
.ga-sheet-in{max-width:640px;margin:0 auto;padding:16px 16px calc(16px + var(--safe-b));display:grid;grid-template-columns:36px 1fr;gap:4px 12px;align-items:start}
.ga-sheet-mark{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;margin-top:-2px}
.tone-ok .ga-sheet-mark{background:var(--ok)}.tone-bad .ga-sheet-mark{background:var(--bad)}.tone-info .ga-sheet-mark{background:var(--accent)}
.ga-sheet-mark .ga-ico{width:22px;height:22px}
.ga-sheet h3{font-size:24px;line-height:30px;font-weight:800}
.tone-ok h3{color:var(--ok-ink)}.tone-bad h3{color:var(--bad-ink)}
.ga-sheet-body{grid-column:2;font-size:16px;line-height:22px;color:var(--ink)}
.ga-sheet-body p+p{margin-top:4px}
.ga-answer{display:flex;align-items:center;gap:8px;font-weight:800;color:var(--bad-ink);margin-top:2px}
.ga-answer .ga-pic{width:32px;height:32px;flex:none}
.ga-sheet .ga-btn{grid-column:1/-1;width:100%;margin-top:12px}
.ga-toast{position:absolute;left:50%;top:calc(62px + var(--safe-t));z-index:30;transform:translateX(-50%) scale(.6);opacity:0;background:var(--accent);color:#fff;font-weight:800;font-size:15px;padding:7px 16px;border-radius:999px;pointer-events:none;white-space:nowrap}
.ga-toast.is-on{animation:ga-toast 1.6s var(--ease)}
.ga-modal{position:absolute;inset:0;z-index:40;background:rgba(20,14,30,.42);display:flex;align-items:flex-end;justify-content:center;animation:ga-fade .2s both}
.ga-modal .ga-sheet{position:relative;transform:none;width:100%;max-width:520px}
.ga-confetti{position:absolute;inset:0;z-index:45;pointer-events:none;overflow:hidden}
.ga-confetti i{position:absolute;top:-16px;width:9px;height:14px;border-radius:3px;animation:ga-fall 1.3s cubic-bezier(.3,.6,.5,1) forwards}

/* exercises */
.ga-gap{display:inline-block;min-width:72px;border-bottom:3px solid var(--accent);color:var(--accent-ink);text-align:center;padding:0 4px;transition:all .2s}
.ga-yesno{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%}
.ga-yesno .ga-card{flex-direction:column;justify-content:center;text-align:center;min-height:96px;gap:6px;font-size:19px;font-weight:800}
.ga-yesno .ga-card .ga-ico{width:30px;height:30px}
.ga-yes .ga-ico{color:var(--ok)}.ga-no .ga-ico{color:var(--bad)}
.ga-learn{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:20px 18px;background:var(--surface);border:2px solid var(--line);border-radius:24px;box-shadow:0 4px 0 var(--line);width:100%}
.ga-learn .ga-pic{width:96px;height:96px}
.ga-learn b{font-family:var(--font-head),sans-serif;font-size:26px;line-height:32px;font-weight:800;overflow-wrap:anywhere}
.ga-learn p{font-size:17px;line-height:24px;color:var(--ink2)}
.ga-learn .ga-tag{background:var(--accent-soft);color:var(--accent-ink);border-radius:999px;padding:4px 12px;font-size:13px;letter-spacing:.06em;text-transform:uppercase}
.ga-slots,.ga-bank{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%}
.ga-slot{width:max(28px,min(40px,calc((100% - (var(--n,1) - 1) * 8px) / var(--n,1))));height:50px;border-radius:12px;border:2px dashed var(--line-edge);display:grid;place-items:center;font-size:24px;font-weight:800;background:transparent;padding:0;font-family:var(--font-head),sans-serif}
.ga-slot.is-full{border-style:solid;border-color:var(--line);background:var(--surface);box-shadow:0 3px 0 var(--line);animation:ga-pop .18s var(--spring)}
.ga-slot.is-ok{border-color:var(--ok);background:var(--ok-soft);color:var(--ok-ink)}.ga-slot.is-bad{border-color:var(--bad);background:var(--bad-soft);color:var(--bad-ink)}
.ga-tilekey{width:48px;height:56px;border-radius:14px;border:2px solid var(--line);background:var(--surface);box-shadow:0 4px 0 var(--line);font-size:26px;font-weight:800;padding:0;font-family:var(--font-head),sans-serif;transition:opacity .18s,transform .1s}
.ga-tilekey:active{transform:translateY(3px);box-shadow:0 1px 0 var(--line)}
.ga-tilekey.is-used{opacity:.22;pointer-events:none}
.ga-tools{display:flex;justify-content:center;gap:10px}
.ga-word{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.ga-word .ga-tilekey{width:auto;min-width:48px;padding:0 10px}
.ga-word .ga-tilekey.is-ok{border-color:var(--ok);background:var(--ok-soft);box-shadow:0 4px 0 var(--ok)}
.ga-word .ga-tilekey.is-bad{border-color:var(--bad);background:var(--bad-soft);box-shadow:0 4px 0 var(--bad);animation:ga-shake .32s}
.ga-order-line{display:flex;flex-direction:column;gap:8px;width:100%;min-height:60px;padding:8px;border:2px dashed var(--line-edge);border-radius:var(--r-card)}
.ga-order-line .ga-card{min-height:52px;padding:8px 14px}
.ga-order-line .ga-num{width:28px;height:28px;border-radius:50%;background:var(--accent-soft);color:var(--accent-ink);display:grid;place-items:center;font-size:14px;flex:none}
.ga-layers{position:relative;width:100%;max-width:340px;margin:0 auto;aspect-ratio:2.1/1}
.ga-layers svg{width:100%;height:100%;display:block}
.ga-pairs{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%}
.ga-pairs .ga-card{min-height:56px;padding:8px 12px;justify-content:center;text-align:center;font-size:16px;line-height:21px}
.ga-pairs .ga-card.is-done{opacity:0;transform:scale(.9);pointer-events:none}
.ga-pairs .ga-card.is-blink{animation:ga-blinkbad .3s linear 1;border-color:var(--bad)}
.ga-yard{position:relative;width:100%;height:clamp(176px,26dvh,240px);border-radius:24px;overflow:hidden;display:flex;justify-content:space-around;align-items:flex-end;padding:0 4px 2px;border:2px solid var(--line);flex:none}
.ga-yard>.ga-scene{z-index:0}
.ga-home-btn{position:relative;z-index:1;width:44%;max-width:180px;padding:0;border:0;background:none}
.ga-home-btn svg{display:block;width:100%;height:auto;transition:transform .2s var(--ease)}
.ga-home-btn.is-yes svg{animation:ga-hop .5s var(--spring)}.ga-home-btn.is-no svg{animation:ga-shake .32s linear}
.ga-home-btn .ga-chip{position:absolute;left:50%;top:0;transform:translate(-50%,8px) scale(.8);opacity:0;background:var(--surface);border-radius:12px;padding:5px 10px;font-size:13px;line-height:16px;font-weight:800;width:max-content;max-width:150px;box-shadow:0 3px 0 rgba(40,30,60,.12);transition:opacity .2s,transform .25s var(--spring);z-index:2}
.ga-home-btn.is-yes .ga-chip,.ga-home-btn.is-no .ga-chip{opacity:1;transform:translate(-50%,0) scale(1)}
.ga-home-btn.is-yes .ga-chip{color:var(--ok-ink)}.ga-home-btn.is-no .ga-chip{color:var(--bad-ink)}
.ga-guest-zone{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:150px}
.ga-guest{width:156px;min-height:150px;flex-direction:column;justify-content:center;text-align:center;gap:6px;touch-action:none;cursor:grab;animation:ga-rise .35s var(--spring) backwards;z-index:3}
.ga-guest .ga-card-pic{width:84px;height:84px}
.ga-guest.is-drag{transition:none;box-shadow:0 14px 30px rgba(40,30,60,.2)}
.ga-guest.is-fly{transition:transform .36s cubic-bezier(.5,0,.75,0),opacity .36s ease-in}
.ga-dots{display:flex;justify-content:center;gap:6px;flex-wrap:wrap}
.ga-dots i{width:12px;height:12px;border-radius:50%;background:var(--line);transition:all .25s var(--ease)}
.ga-dots i.is-now{background:var(--accent);transform:scale(1.25)}.ga-dots i.is-done{background:var(--ok)}
.ga-qpic{width:110px;height:110px;margin:0 auto}
.ga-letterbox{display:flex;flex-direction:column;align-items:center;gap:14px;width:100%}

/* motion */
@keyframes ga-fade{from{opacity:0}to{opacity:1}}
/* a new screen starts half seen: from opacity 0 a slow first paint showed an empty page for a second (klass path, second fix 11.12.2026) */
@keyframes ga-screen-in{from{opacity:.5}to{opacity:1}}
@keyframes ga-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes ga-slide-in{from{opacity:0;transform:translateX(44px)}to{opacity:1;transform:none}}
@keyframes ga-slide-out{to{opacity:0;transform:translateX(-44px)}}
@keyframes ga-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
@keyframes ga-pop{0%{transform:scale(1)}45%{transform:scale(1.04)}100%{transform:scale(1)}}
@keyframes ga-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes ga-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-14px)}}
@keyframes ga-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.02,1.015)}}
@keyframes ga-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@keyframes ga-mouth{from{transform:scaleY(.45)}to{transform:scaleY(1.1)}}
@keyframes ga-drift{from{transform:translateX(-8px)}to{transform:translateX(10px)}}
@keyframes ga-glow{0%,100%{opacity:.5;transform:scale(1)}50%{opacity:.9;transform:scale(1.08)}}
@keyframes ga-twinkle{0%,100%{opacity:.9}50%{opacity:.3}}
@keyframes ga-rise{from{opacity:0;transform:translateY(18px) scale(.92)}to{opacity:1;transform:none}}
@keyframes ga-toast{0%{opacity:0;transform:translateX(-50%) scale(.6)}15%{opacity:1;transform:translateX(-50%) scale(1.05)}25%,80%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-8px)}}
@keyframes ga-blinkbad{0%,100%{background:var(--surface)}50%{background:var(--bad-soft)}}
@keyframes ga-fall{to{transform:translate(var(--dx),110vh) rotate(var(--rot));opacity:.9}}
@keyframes ga-spin{to{transform:rotate(360deg)}}
@keyframes ga-wiggle{0%,80%,100%{transform:rotate(0)}85%{transform:rotate(-4deg)}90%{transform:rotate(4deg)}95%{transform:rotate(-2deg)}}
@keyframes ga-prize{from{transform:translate(-50%,0) scale(.2);opacity:0}to{transform:translate(-50%,-118%) scale(1.1);opacity:1}}
@keyframes ga-pulse{0%,100%{transform:translateX(var(--nx,0px)) translateY(0)}50%{transform:translateX(var(--nx,0px)) translateY(-6px)}}
@keyframes ga-fly{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}20%{opacity:1;transform:translate(-50%,0) scale(1.05)}75%{opacity:1;transform:translate(-50%,-8px) scale(1)}100%{opacity:0;transform:translate(-50%,-60px) scale(.8)}}
@media (prefers-reduced-motion:reduce){.ga *,.ga *::before,.ga *::after{animation:none!important;transition:opacity .2s,background-color .2s,color .2s!important}}
`
