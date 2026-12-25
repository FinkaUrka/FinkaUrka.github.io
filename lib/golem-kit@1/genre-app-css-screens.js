// Screen CSS of the game-like app engine (genre-app): home, talk, path, lesson, rewards, album and the three
// layouts: phone portrait (default), phone lying down (.ga-land, 844x390) and PC (.ga-pc, from 1024).
export const CSS_SCREENS = `
.ga-title{font-size:30px;line-height:36px;font-weight:800;overflow-wrap:anywhere}
.ga-goal{font-size:17px;line-height:24px;color:var(--ink2);font-weight:700}
.ga-close{position:absolute;top:calc(10px + var(--safe-t));left:10px;z-index:6;background:color-mix(in srgb,var(--surface) 86%,transparent)}
.ga-actors{position:absolute;inset:0;pointer-events:none}
.ga-actor{position:absolute;bottom:5%;left:50%;height:72%;transform:translateX(-50%);display:flex;align-items:flex-end;justify-content:center;transition:transform .25s var(--ease)}
.ga-actor .ga-char{height:100%;width:auto;max-width:none}
.ga-actor.is-animal{height:44%}
.ga-actor.is-speaking{transform:translateX(-50%) scale(1.04)}
.ga-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ga-still .ga-breathe,.ga-still .ga-blink,.ga-still .ga-mouthmove,.ga-still .ga-cloud{animation:none!important}
.ga-why{font-size:16px;line-height:22px;color:var(--ink2);background:var(--surface);border-radius:14px;padding:10px 12px;border:2px dashed var(--line);font-weight:700}
.ga-fly{position:absolute;z-index:30;transform:translate(-50%,0);background:var(--accent);color:#fff;font-weight:800;border-radius:999px;padding:6px 14px;pointer-events:none;animation:ga-fly 1.2s var(--ease) forwards}

/* home */
.ga-home-art{position:relative;flex:none;height:44%;overflow:hidden;overflow:clip;background:var(--bg)}
.ga-home-side{flex:1;min-height:0;display:flex;flex-direction:column}
.ga-home-text{padding:20px 20px 8px;display:flex;flex-direction:column;gap:8px;max-width:620px;margin:0 auto;width:100%}
.ga-chapters{list-style:none;margin:6px 0 0;padding:2px 0 6px;display:flex;flex-wrap:wrap;gap:8px}
.ga-chapters li{flex:none;display:flex;align-items:center;gap:6px;background:var(--chip);border-radius:14px;padding:5px 12px 5px 5px;font-size:14px;line-height:18px;font-weight:800;color:var(--ink)}
.ga-residents{list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ga-residents li{display:grid;grid-template-columns:44px 1fr;grid-template-rows:auto auto;column-gap:10px;align-items:center;background:var(--surface);border:2px solid var(--line);border-radius:18px;padding:10px}
.ga-residents .ga-avatar{width:44px;height:44px;grid-row:1/3}
.ga-residents b{font-size:17px;line-height:21px;display:flex;align-items:center;gap:6px}
.ga-res-label{font-family:var(--font-head),sans-serif;font-weight:800;color:var(--accent-ink);font-size:15px}
.ga-residents small{font-size:13px;line-height:17px;color:var(--ink2);font-weight:700}
.ga-chip-pic{width:30px;height:30px;border-radius:10px;background:var(--surface);padding:3px;display:block}
.ga-cover .ga-actor{left:40%}
.ga-cover .ga-actor.is-side{left:70%}
.ga-ages .ga-arc{position:absolute;inset:0;width:100%;height:100%}
.ga-age-row{position:absolute;left:6px;right:84px;bottom:6px;height:74%;display:flex;align-items:flex-end;gap:2px}
.ga-age{flex:1 1 0;min-width:0;margin:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
.ga-age-fig{flex:1;min-height:0;width:100%}
.ga-age-fig .ga-char{width:100%;height:100%}
.ga-age figcaption{font-size:11px;line-height:15px;font-weight:800;white-space:nowrap;background:var(--surface);border-radius:8px;padding:1px 5px;margin-top:2px;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.ga-age-guide{position:absolute;right:6px;bottom:10px;width:76px}
.ga-homes .ga-house-row{position:absolute;left:0;right:0;bottom:5%;display:flex;justify-content:space-between;padding:0 4%}
.ga-home-house{flex:0 1 40%;max-width:190px}
.ga-home-house svg{width:100%;height:auto;display:block}
.ga-homes .ga-actor.is-front{left:50%;height:38%;bottom:2%;z-index:2}

/* talk and choice */
.ga-talk{display:flex;flex-direction:column}
.ga-tscene{position:relative;height:42%;flex:none;overflow:hidden;overflow:clip;background:var(--fill)}
.ga-tside{flex:1;min-height:0;display:flex;flex-direction:column}
.ga-tbody{padding:16px 16px 8px;display:flex;flex-direction:column;gap:12px}
.ga-tbody>*{max-width:640px;width:100%;margin-left:auto;margin-right:auto}
.ga-tfoot{display:flex;flex-direction:column;gap:10px}
.ga-bubble.is-narrator{background:transparent;border-style:dashed;font-style:italic;font-weight:700}
.ga-replies{display:flex;flex-direction:column;align-items:flex-end;gap:10px}
.ga-reply{max-width:88%;border:2px solid var(--accent);background:var(--accent-soft);color:var(--accent-ink);border-radius:20px 20px 6px 20px;padding:12px 16px;font-size:19px;line-height:25px;font-weight:800;text-align:right;box-shadow:0 3px 0 var(--accent)}
.ga-reply.is-picked{background:var(--accent);color:#fff}
.ga-reply:disabled:not(.is-picked){opacity:.4}
.ga-reply-b{border-color:var(--accent);animation:ga-in .25s var(--ease) both}
.ga-font-book .ga-talk .ga-bubble{font-family:var(--font-text);font-size:19px;line-height:28px;font-weight:500}
.ga-choice .ga-kicker{margin-bottom:-4px}

/* path */
.ga-top{flex:none;display:flex;align-items:center;gap:8px;padding:calc(8px + var(--safe-t)) 12px 8px;border-bottom:2px solid var(--line);background:var(--bg);z-index:2}
.ga-top-title{flex:1;min-width:0;font-size:17px;line-height:21px;font-weight:800;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ga-pill-star .ga-ico{color:var(--gold)}
.ga-path{display:flex;flex-direction:column}
.ga-path-main{flex:1;min-height:0;display:flex}
.ga-path-scroll{flex:1}
.ga-path-col{padding:4px 0 48px;max-width:480px;margin:0 auto}
.ga-pside{display:none}
.ga-banner{display:flex;align-items:center;gap:12px;margin:20px 16px 10px;padding:14px 14px 14px 18px;border-radius:20px;background:var(--fill);box-shadow:0 4px 0 var(--edge);color:var(--ink)}
.ga-banner-text{flex:1;min-width:0}
.ga-banner .ga-kicker{color:inherit;opacity:.72}
.ga-banner h2{font-size:24px;line-height:30px;font-weight:800;overflow-wrap:anywhere}
.ga-banner-art{position:relative;width:92px;height:64px;border-radius:14px;overflow:hidden;flex:none;background:var(--surface)}
.ga-banner-pic{position:absolute;right:4px;bottom:4px;width:34px;height:34px}
.ga-chsec{position:relative;padding-bottom:6px}
.ga-chsec>.ga-banner{position:sticky;top:8px;z-index:3}
.ga-trail{position:absolute;left:0;top:0;z-index:0;overflow:visible;pointer-events:none}
.ga-trail path{fill:none;stroke-width:9;stroke-linecap:round}
.ga-trail-rest{stroke:var(--off-edge);stroke-dasharray:1 17;opacity:.9}
.ga-trail-gold{stroke:var(--gold);opacity:.75}
.ga-node-row{--k:1;position:relative;z-index:1;display:flex;justify-content:center;padding:11px 0}
.ga-node-row.is-now{padding-top:96px}
.ga-node{position:relative;width:72px;height:74px;border:0;background:none;padding:0;transform:translateX(calc(var(--nx,0px) * var(--k)));flex:none}
.ga-node > svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ga-node .ga-nf{fill:var(--off)}.ga-node .ga-ne{fill:var(--off-edge)}.ga-node .ga-nh{fill:var(--bg)}.ga-node .ga-nfold{fill:rgba(0,0,0,.1)}
.ga-node.is-done .ga-nf{fill:var(--gold)}.ga-node.is-done .ga-ne{fill:var(--gold-edge)}
.ga-node.is-now .ga-nf{fill:var(--accent)}.ga-node.is-now .ga-ne{fill:var(--accent-edge)}
.ga-node-ico{position:absolute;left:0;right:0;top:0;height:66px;display:grid;place-items:center;color:var(--off-ink)}
.ga-node-ico .ga-ico{width:30px;height:30px}
.ga-node.is-done .ga-node-ico{color:var(--gold-ink)}
.ga-node.is-now .ga-node-ico{color:#fff}
.ga-node.is-now::before{content:'';position:absolute;left:-9px;right:-9px;top:-9px;bottom:-3px;border-radius:50%;border:6px solid var(--accent-soft)}
.ga-nodes-stamp .ga-node.is-now::before,.ga-nodes-page .ga-node.is-now::before{border-radius:20px}
.ga-node.is-now{animation:ga-pulse 1.6s ease-in-out infinite}
.ga-node:active svg{transform:translateY(3px)}
.ga-node-tip{position:absolute;bottom:calc(100% + 12px);left:50%;transform:translateX(-50%);background:var(--surface);color:var(--accent-ink);border:2px solid var(--line);border-radius:12px;padding:5px 12px;font-size:14px;line-height:18px;font-weight:800;white-space:nowrap;text-transform:uppercase;letter-spacing:.04em}
.ga-node-tip::after{content:'';position:absolute;left:50%;bottom:-7px;width:10px;height:10px;margin-left:-5px;background:var(--surface);border-right:2px solid var(--line);border-bottom:2px solid var(--line);transform:rotate(45deg)}
.ga-path-hero{position:absolute;bottom:8px;width:96px;height:150px;pointer-events:none}
.ga-path-hero.is-right{left:calc(50% + var(--nx,0px) * var(--k) + 42px)}
.ga-path-hero.is-left{right:calc(50% - var(--nx,0px) * var(--k) + 42px)}
.ga-path-hero .ga-char{position:relative;height:100%;width:auto;margin:0 auto}
.ga-path-spot{position:absolute;left:4%;right:4%;bottom:-6px;height:22px;border-radius:50%;background:radial-gradient(closest-side,var(--accent-soft),transparent)}
.ga-thread{position:absolute;right:-20px;bottom:0;width:40px;height:40px;padding:5px;border-radius:50%;background:var(--surface);box-shadow:0 3px 0 var(--line);pointer-events:auto}
.ga-thread .ga-pic{width:100%;height:100%}
.ga-deco{position:absolute;top:50%;width:62px;height:62px;transform:translateY(-50%);pointer-events:none}
.ga-deco.is-l{right:calc(50% + 80px)}
.ga-deco.is-r{left:calc(50% + 80px)}
.ga-deco.is-prop{width:70px;height:80px}
.ga-deco-svg{width:100%;height:100%;display:block}
.ga-deco-pic{display:grid;place-items:center;width:100%;height:100%;padding:12px;border-radius:50%;background:var(--fill);opacity:.92;box-shadow:0 4px 0 rgba(40,30,60,.06)}
.ga-deco-pic .ga-pic{width:100%;height:100%}
.ga-tabs{flex:none;display:flex;border-top:2px solid var(--line);background:var(--surface);padding-bottom:var(--safe-b)}
.ga-tab{flex:1;height:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:13px;line-height:16px;font-weight:800;color:var(--ink2);border:0;background:none}
.ga-tab.is-on{color:var(--accent)}
.ga-week{list-style:none;margin:6px 0 0;padding:0;display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.ga-week li{display:flex;flex-direction:column;align-items:center;gap:3px}
.ga-week span{width:32px;height:32px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;color:var(--gold-ink)}
.ga-week span .ga-ico{width:18px;height:18px}
.ga-week li.is-on span{background:var(--gold);border-color:var(--gold-edge)}
.ga-week li.is-today span{box-shadow:0 0 0 3px var(--accent-soft)}
.ga-week small{font-size:12px;color:var(--ink2)}
.ga-card-flat{background:var(--surface);border:2px solid var(--line);border-radius:18px;padding:12px 14px}
.ga-herocard{background:var(--surface);border:2px solid var(--line);border-radius:20px;overflow:hidden;padding-bottom:12px}
.ga-herocard>p{padding:0 14px}
.ga-herocard .ga-kicker{margin-top:10px}
.ga-herocard-art{position:relative;height:150px;background:var(--fill);overflow:hidden}
.ga-herocard-art .ga-actor{height:86%;bottom:4%}
.ga-chlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.ga-chlist li{display:flex;align-items:center;gap:10px;background:var(--surface);border:2px solid var(--line);border-radius:16px;padding:8px}
.ga-side-pic{width:40px;height:40px;border-radius:12px;background:var(--fill);padding:5px;flex:none}
.ga-side-t{display:flex;flex-direction:column;font-size:15px;line-height:19px;font-weight:800;min-width:0}
.ga-side-t small{font-size:12px;color:var(--ink2)}
.ga-menu{display:flex;flex-direction:column;gap:10px;grid-column:1/-1;margin-top:8px}
.ga-menu .ga-btn{width:100%}

/* lesson */
.ga-lesson{display:flex;flex-direction:column}
.ga-lhead{flex:none;display:flex;align-items:center;gap:10px;height:calc(56px + var(--safe-t));padding:var(--safe-t) 12px 0}
.ga-prog{flex:1;height:16px;border-radius:99px;background:var(--off);overflow:hidden}
.ga-prog i{position:relative;display:block;height:100%;width:0;background:var(--ok);border-radius:inherit;transition:width .4s var(--ease)}
.ga-prog i::after{content:'';position:absolute;left:8px;right:8px;top:3px;height:4px;border-radius:4px;background:rgba(255,255,255,.38)}
.ga-streak{min-width:44px;display:flex;align-items:center;justify-content:flex-end;gap:2px;color:var(--gold-edge);font-weight:800;font-size:17px;opacity:0;transition:opacity .2s}
.ga-streak.is-on{opacity:1}
.ga-lmain{flex:1;min-height:0;display:flex;flex-direction:column;width:100%}
.ga-lleft{flex:none;display:flex;flex-direction:column}
.ga-strip{position:relative;flex:none;height:92px;margin:0 16px;border-radius:20px;overflow:hidden;background:var(--fill);transition:height .25s var(--ease),opacity .2s}
.ga-aud-adults .ga-strip{height:80px}
.ga-strip .ga-actor{left:22%;height:90%;bottom:4%}
.ga-strip .ga-actor .ga-char{height:100%}
.ga-strip-full{position:absolute;inset:0;display:none}
.ga-strip-band{position:absolute;inset:0;display:flex;align-items:center;gap:12px;padding:0 12px}
.ga-strip-art{position:relative;z-index:1;flex:none;width:76px;height:52px;margin-left:auto;border-radius:12px;overflow:hidden;background:var(--surface);box-shadow:0 3px 0 rgba(40,30,60,.1)}
.ga-land .ga-strip-art{display:none}
@media (max-width:379px){.ga-strip-art{display:none}}
.ga-strip-face{position:relative;z-index:1;flex:none;width:70px;height:70px;border-radius:50%;background:var(--surface);border:4px solid var(--surface);box-shadow:0 3px 0 rgba(40,30,60,.1);overflow:hidden;display:grid;place-items:center}
.ga-aud-adults .ga-strip-face{width:60px;height:60px}
.ga-strip-face .ga-face{width:100%;height:100%;display:block}
.ga-strip-face.is-pic{padding:10px}
.ga-strip-face.is-pic .ga-pic{width:100%;height:100%}
.ga-strip-face.is-happy,.ga-strip-face.is-sad{animation:ga-pop .35s var(--spring)}
.ga-strip-t{position:relative;z-index:1;flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px;color:var(--ink)}
.ga-strip-t small{font-size:12px;line-height:15px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ga-strip-t b{font-family:var(--font-head),sans-serif;font-size:19px;line-height:23px;font-weight:800;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ga-pc .ga-strip-full{display:block}
.ga-pc .ga-strip-band{display:none}
.ga-task{padding:12px 16px 6px}
.ga-ask{display:flex;align-items:flex-end;gap:10px;padding:0 16px}
.ga-guide{width:92px;flex:none}
.ga-kids .ga-guide{width:104px}
.ga-qwrap{flex:1;min-width:0;padding-bottom:12px}
.ga-lright{flex:1;min-height:0;display:flex;flex-direction:column;position:relative}
.ga-exscroll{display:flex;flex-direction:column;padding:12px 16px}
.ga-ex{margin:auto 0;width:100%;display:flex;flex-direction:column;align-items:stretch;gap:12px;animation:ga-slide-in .28s var(--ease) both}
.ga-lesson.no-check .ga-lfoot{display:none}
.ga-phone .ga-lesson.is-answered .ga-strip{height:0;opacity:0}
.ga-gap.is-full{background:var(--accent-soft);border-radius:8px}
.ga-resident{display:inline-flex;align-items:center;gap:8px;border:2px solid var(--line);background:var(--surface);border-radius:999px;padding:4px 14px 4px 4px;font-size:20px;font-weight:800;color:var(--ink)}
.ga-bigword{font-family:var(--font-head),sans-serif;font-size:34px;line-height:40px;font-weight:800;letter-spacing:.04em;text-align:center;overflow-wrap:anywhere}
.ga-sound-opts .ga-card{justify-content:center;text-align:center}
.ga-slot-gap{display:inline-block;width:14px}
.ga-layer-t{font-family:var(--font-head),sans-serif;font-size:13px;font-weight:800;fill:#3b2f4a}
.ga-count{text-align:center}
.ga-ex-sort{gap:10px}
.ga-learn .ga-iconbtn{margin-top:4px}

/* rewards */
.ga-reward{display:flex;flex-direction:column}
.ga-reward-in{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:28px 20px 16px;max-width:560px;margin:0 auto;width:100%}
.ga-party{width:150px}
.ga-storyline{font-size:18px;line-height:25px;color:var(--ink2)}
.ga-stars{display:flex;gap:8px;margin:4px 0}
.ga-bigstar{color:var(--off);animation:ga-rise .4s var(--spring) both}
.ga-bigstar .ga-ico{width:52px;height:52px}
.ga-bigstar.is-on{color:var(--gold)}
.ga-statline{font-size:15px;color:var(--ink2)}
.ga-xp{font-family:var(--font-head),sans-serif;font-size:26px;line-height:32px;font-weight:800;color:var(--accent-ink)}
.ga-streakline{display:flex;align-items:center;gap:6px;font-size:15px;color:var(--ink2)}
.ga-streakline .ga-ico{width:20px;height:20px;color:var(--gold-edge)}
.ga-chest-stage{position:relative;width:230px;height:210px;display:grid;place-items:center;cursor:pointer;margin:8px 0}
.ga-chest{width:210px;height:auto;position:relative;z-index:1}
.ga-chest-stage::before{content:'';position:absolute;left:0;right:0;top:4%;bottom:-2%;border-radius:50%;background:var(--accent-soft)}
.ga-chest-s:not(.is-open) .ga-chest{animation:ga-wiggle 2.6s ease-in-out infinite}
.ga-lid{transform-box:fill-box;transform-origin:0% 100%;transition:transform .5s var(--spring)}
.ga-chest-s.is-open .ga-lid{transform:rotate(-22deg) translate(-4px,-16px)}
.ga-glow-ring{position:absolute;inset:-30px;border-radius:50%;background:radial-gradient(circle,var(--gold) 0,transparent 62%);opacity:0;transition:opacity .5s}
.ga-chest-s.is-open .ga-glow-ring{opacity:.8}
.ga-prize{position:absolute;left:50%;top:44%;width:100px;height:100px;z-index:2;opacity:0;transform:translate(-50%,0) scale(.2)}
.ga-chest-s.is-open .ga-prize{animation:ga-prize .75s var(--spring) .2s forwards}
.ga-atlas{position:relative;width:min(100%,340px);aspect-ratio:1;border-radius:20px;background-color:var(--surface);background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:20px 20px;border:2px solid var(--line)}
.ga-atlas-lines{position:absolute;inset:0;width:100%;height:100%;stroke:var(--ink2);stroke-width:.45;fill:var(--ink2)}
.ga-atlas-pic{position:absolute;left:50%;top:50%;width:38%;height:38%;transform:translate(-50%,-50%);background:var(--fill);border-radius:50%;padding:5%;box-shadow:0 0 0 4px var(--surface)}
.ga-callout{position:absolute;transform:translate(var(--tx,-50%),-50%);background:var(--surface);border:2px solid var(--line);border-radius:10px;padding:3px 8px;font-size:13px;line-height:17px;font-weight:800;max-width:44%;text-align:center;animation:ga-fade .4s var(--ease) both}
.ga-grow-row{--fh:220px;position:relative;display:flex;align-items:flex-start;justify-content:center;gap:4px;width:100%;max-width:380px;padding-top:6px}
.ga-grow-row figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:15px;line-height:19px;font-weight:800;color:var(--ink)}
.ga-grow-row figcaption{display:flex;flex-direction:column;align-items:center;padding:4px 12px 6px;border-radius:12px;background:var(--surface);border:2px solid var(--line)}
.ga-grow-row figcaption small{font-size:11px;line-height:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink2)}
.ga-grow-row .is-new figcaption{border-color:var(--accent);background:var(--accent-soft)}
.ga-grow-row .is-old .ga-grow-fig{opacity:.78;filter:saturate(.7)}
.ga-grow-row .is-new .ga-grow-fig{background:radial-gradient(closest-side,var(--accent-soft),transparent);border-radius:50%}
.ga-grow-fig{width:calc(var(--fh) * .62);height:var(--fh)}
.ga-grow-fig .ga-char{width:100%;height:100%}
.ga-grow-line{position:absolute;left:4%;right:4%;top:calc(6px + var(--t) * var(--fh));border-top:2px dashed var(--accent);opacity:.55;pointer-events:none}
.ga-grow-arrow{color:var(--accent);align-self:center;margin-top:-30px}
.ga-grow-arrow .ga-ico{width:34px;height:34px}
.ga-postcard{position:relative;width:min(100%,320px);height:150px;border-radius:20px;overflow:hidden;border:5px solid var(--surface);box-shadow:0 8px 20px rgba(40,30,60,.16);transform:rotate(-2deg);background:var(--fill);margin-top:6px}
.ga-postcard p{position:absolute;left:8px;right:8px;bottom:8px;background:var(--surface);border-radius:12px;padding:6px 10px;font-weight:800;text-align:left;display:flex;flex-direction:column;font-size:16px}
.ga-postcard small{font-size:12px;color:var(--ink2)}
.ga-album{display:flex;flex-direction:column}
.ga-album-in{display:flex;flex-direction:column;gap:18px;padding:16px 16px 24px;max-width:720px;margin:0 auto;width:100%}
.ga-album-grid{list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.ga-album-item{background:var(--surface);border:2px solid var(--line);border-radius:18px;padding:12px;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;font-size:15px;line-height:19px}
.ga-album-item small{font-size:13px;line-height:17px;color:var(--ink2);font-weight:700}
.ga-album-pic{width:68px;height:68px;border-radius:50%;background:var(--fill);padding:10px}
.ga-album-item:not(.is-got){background:transparent;border-style:dashed;color:var(--ink2)}
.ga-album-item:not(.is-got) .ga-album-pic{background:var(--off)}
.ga-album-item:not(.is-got) .ga-pic{filter:brightness(0);opacity:.18}
.ga-album-foot{padding-bottom:12px}
.ga-chips{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.ga-chips li{background:var(--accent-soft);color:var(--accent-ink);border-radius:999px;padding:5px 12px;font-size:14px;font-weight:800}
.ga-final-stage{position:relative;width:100%;height:230px;border-radius:24px;overflow:hidden;background:var(--fill);flex:none}
.ga-final-row{position:absolute;left:4%;right:4%;bottom:4%;height:86%;display:flex;justify-content:center;align-items:flex-end;gap:2px}
.ga-final-fig{flex:1 1 0;min-width:0;height:100%;max-width:130px}
.ga-final-fig .ga-char{width:100%;height:100%}
.ga-thread-back{width:72px;height:72px;margin-top:-40px;position:relative;z-index:2;background:var(--surface);border-radius:50%;padding:12px;box-shadow:0 4px 0 var(--line);animation:ga-bob 2.4s ease-in-out infinite;margin-bottom:18px}
.ga-thread-back small{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:4px;white-space:nowrap;font-size:13px;line-height:17px;font-weight:800;color:var(--ink2)}
.ga-final .ga-bubble{width:100%;text-align:left;font-size:18px;line-height:25px}
.ga-two{display:grid;grid-template-columns:1fr 1fr;gap:12px;max-width:520px;margin:0 auto}
.ga-foot .ga-two .ga-btn{width:100%;padding:0 12px}

/* phone lying down */
.ga-land .ga-foot{padding:8px 16px calc(10px + var(--safe-b))}
.ga-land .ga-btn{min-height:48px}
.ga-land .ga-title{font-size:24px;line-height:30px}
.ga-land .ga-home{flex-direction:row}
.ga-land .ga-home-art{width:45%;height:100%;flex:none}
.ga-land .ga-home-side{flex:1 1 0;min-width:0;width:auto}
.ga-land .ga-home-text{padding:14px 18px 4px;gap:6px}
.ga-land .ga-talk{flex-direction:row}
.ga-land .ga-tscene{width:40%;height:100%}
.ga-land .ga-tbody{padding:12px 16px 6px}
.ga-land .ga-pside-r{display:flex;flex-direction:column;gap:10px;width:40%;padding:10px 12px;overflow:auto}
.ga-land .ga-herocard-art{height:120px}
.ga-land .ga-pside-r>*{flex:none}
.ga-land .ga-pside-r .ga-card-flat:last-child{display:none}
.ga-land .ga-tab{height:48px}
.ga-land .ga-lhead{height:48px}
.ga-land .ga-lmain{flex-direction:row}
.ga-land .ga-lleft{width:40%;overflow:auto;padding-bottom:8px}
.ga-land .ga-strip{height:84px}
.ga-land .ga-task{padding:8px 16px 4px}
.ga-land .ga-guide{width:76px}
.ga-land .ga-lright{width:60%}
.ga-land .ga-exscroll{padding:6px 16px}
.ga-land .ga-ex{gap:8px}
.ga-land .ga-cards{gap:8px}
.ga-land .ga-card{min-height:52px;padding:7px 14px}
.ga-land .ga-grid2{grid-template-columns:repeat(4,1fr);gap:8px}
.ga-land .ga-tile{min-height:112px;padding:8px 4px;gap:4px}
.ga-land .ga-tile .ga-card-pic{width:56px;height:56px}
.ga-land .ga-yard{height:150px}
.ga-land .ga-guest-zone{min-height:120px}
.ga-land .ga-guest{min-height:110px;width:140px}
.ga-land .ga-guest .ga-card-pic{width:56px;height:56px}
.ga-land .ga-yesno .ga-card{min-height:72px}
.ga-land .ga-learn{padding:10px 14px;gap:6px}
.ga-land .ga-learn .ga-pic{width:64px;height:64px}
.ga-land .ga-qpic{width:72px;height:72px}
.ga-land .ga-bigword{font-size:28px;line-height:34px}
.ga-land .ga-reward-in{padding:14px 20px 8px;gap:6px}
.ga-land .ga-party{width:96px}
.ga-land .ga-chest-stage{width:170px;height:150px}
.ga-land .ga-chest{width:150px}
.ga-land .ga-final-stage{height:160px}
.ga-land .ga-grow-row{--fh:150px}
.ga-land .ga-postcard{height:110px}
.ga-land .ga-atlas{width:min(100%,250px)}

/* PC */
.ga-pc .ga-home{flex-direction:row}
.ga-pc .ga-home-art{width:56%;height:100%}
.ga-pc .ga-home-side .ga-scroll{display:flex;flex-direction:column;justify-content:center}
.ga-pc .ga-home-text{padding:32px 40px 12px}
.ga-pc .ga-title{font-size:36px;line-height:44px}
.ga-pc .ga-talk{align-items:center}
.ga-pc .ga-tscene{width:min(960px,92vw);height:min(55vh,520px);margin-top:20px;border-radius:24px}
.ga-pc .ga-tside{width:min(720px,92vw)}
.ga-pc .ga-path-main{justify-content:center;gap:8px}
.ga-pc .ga-pside{display:flex;flex-direction:column;gap:12px;padding:16px;overflow:auto}
.ga-pc .ga-pside-l{width:240px}
.ga-pc .ga-pside-r{width:320px}
.ga-pc .ga-path-scroll{width:560px;flex:none}
.ga-pc .ga-path-col{max-width:560px}
.ga-pc .ga-node-row{--k:1.35}
.ga-pc .ga-deco.is-l{right:calc(50% + 120px)}
.ga-pc .ga-deco.is-r{left:calc(50% + 120px)}
.ga-pc .ga-deco{transform:translateY(-50%) scale(1.15)}
.ga-pc .ga-tabs{justify-content:center}
.ga-pc .ga-tab{flex:0 0 160px}
.ga-pc .ga-lhead,.ga-pc .ga-lmain{width:600px;max-width:100%;margin:0 auto}
.ga-pc .ga-lhead{height:64px}
.ga-pc .ga-strip{height:120px}
.ga-pc .ga-reward-in{max-width:640px}
`
