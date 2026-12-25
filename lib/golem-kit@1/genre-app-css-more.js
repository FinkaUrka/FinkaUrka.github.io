// CSS of the newer parts of the game-like app engine (genre-app): the typed answer with its own keyboard, a row
// of pictures to count, flip cards, the mini chat, the timeline, the exam screens, the life screen with bars,
// the class mode (scoreboard, turn tag, pass-the-phone cover, big text) and the art-file frame.
export const CSS_MORE = `
/* typed answer */
.ga-typefield{position:relative;display:flex;align-items:center;justify-content:center;min-height:60px;padding:8px 16px;border:2px solid var(--line);border-radius:var(--r-card);background:var(--surface);box-shadow:inset 0 3px 0 rgba(40,30,60,.05);font-family:var(--font-head),sans-serif;font-size:28px;line-height:34px;font-weight:800;letter-spacing:.03em;overflow-wrap:anywhere;text-align:center}
.ga-typefield.is-num{font-size:34px}
.ga-typefield .ga-caret{display:inline-block;width:3px;height:30px;margin-left:2px;border-radius:2px;background:var(--accent);animation:ga-caret 1s steps(1) infinite}
.ga-typefield.is-empty .ga-caret{margin-left:0}
.ga-typefield.is-ok{border-color:var(--ok);background:var(--ok-soft);color:var(--ok-ink)}
.ga-typefield.is-bad{border-color:var(--bad);background:var(--bad-soft);color:var(--bad-ink);animation:ga-shake .32s linear}
.ga-typefield.is-ok .ga-caret,.ga-typefield.is-bad .ga-caret{display:none}
.ga-keyboard{display:flex;flex-direction:column;gap:6px;width:100%}
.ga-krow{display:flex;justify-content:center;gap:4px}
.ga-key2{flex:1 1 0;min-width:0;max-width:46px;height:46px;padding:0;border:0;border-radius:10px;background:var(--surface);box-shadow:0 3px 0 var(--line-edge);font-family:var(--font-head),sans-serif;font-size:19px;font-weight:800;color:var(--ink);display:grid;place-items:center}
.ga-key2:active:not(:disabled){transform:translateY(3px);box-shadow:none;background:var(--accent-soft)}
.ga-key2:disabled{opacity:.45}
.ga-krow:first-child .ga-key2{background:var(--accent-soft);color:var(--accent-ink)}
.ga-key2.is-wide{flex:1.6 1 0;max-width:70px;color:var(--ink2)}
.ga-key2.is-space{flex:none;width:min(60%,260px);max-width:none}
.ga-keyboard.is-num{max-width:300px;margin:0 auto}
.ga-keyboard.is-num .ga-krow:first-child .ga-key2{background:var(--surface);color:var(--ink)}
.ga-key2.is-num{max-width:none;height:52px;font-size:24px}
.ga-countrow{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;max-width:320px;margin:0 auto}
.ga-count-pic{width:40px;height:40px;display:block;animation:ga-rise .3s var(--spring) both}

/* flip cards */
.ga-flashwrap{display:flex;flex-direction:column;align-items:stretch;gap:12px;width:100%}
.ga-flash{perspective:900px;width:100%}
.ga-flip{display:block;width:100%;height:clamp(180px,30dvh,260px);padding:0;border:0;background:none;transition:transform .26s var(--ease),opacity .26s}
.ga-flip-in{position:relative;display:block;width:100%;height:100%;transform-style:preserve-3d;transition:transform .45s var(--ease)}
.ga-flip.is-back .ga-flip-in{transform:rotateY(180deg)}
.ga-flip-f,.ga-flip-b{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;border:2px solid var(--line);border-radius:24px;background:var(--surface);box-shadow:0 5px 0 var(--line);backface-visibility:hidden;-webkit-backface-visibility:hidden;text-align:center}
.ga-flip-b{transform:rotateY(180deg);background:var(--accent-soft);border-color:var(--accent);box-shadow:0 5px 0 var(--accent)}
.ga-flip b{font-family:var(--font-head),sans-serif;font-size:30px;line-height:36px;font-weight:800;overflow-wrap:anywhere}
.ga-flip-b b{color:var(--accent-ink)}
.ga-flip small{font-size:14px;line-height:18px;color:var(--ink2);font-weight:700}
.ga-flip-pic{width:84px;height:84px}
.ga-flip.is-gone-r{transform:translateX(60px) rotate(6deg);opacity:0}
.ga-flip.is-gone-l{transform:translateX(-60px) rotate(-6deg);opacity:0}
.ga-flashbtns{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ga-flashbtns .ga-btn{padding:0 10px;font-size:16px}
.ga-flashbtns .ga-btn.is-ghost:not(:disabled){border-color:var(--line-edge);color:var(--ink)}

/* mini chat */
.ga-chat{display:flex;flex-direction:column;gap:10px;width:100%}
.ga-msg{display:flex;align-items:flex-end;gap:8px;max-width:88%;animation:ga-in .25s var(--ease) both}
.ga-msg p{padding:10px 14px;border-radius:18px;font-size:var(--opt);line-height:var(--opt-lh);font-weight:700;overflow-wrap:anywhere}
.ga-msg.is-them p{background:var(--surface);border:2px solid var(--line);border-bottom-left-radius:6px}
.ga-msg.is-you{align-self:flex-end}
.ga-msg.is-you p{background:var(--accent);color:#fff;border-bottom-right-radius:6px}
.ga-msg.is-fixed p{background:var(--ok-soft);color:var(--ok-ink);border:2px dashed var(--ok)}
.ga-replies2{margin-top:4px}
.ga-reply2{min-height:56px}

/* timeline */
.ga-tl{position:relative;list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;width:100%}
.ga-tl::before{content:'';position:absolute;left:calc(var(--tl-date,76px) + 9px);top:14px;bottom:14px;width:3px;border-radius:2px;background:var(--line-edge)}
.ga-tl-row{display:grid;grid-template-columns:var(--tl-date,76px) 20px 1fr;align-items:center;gap:0 8px;min-height:50px}
.ga-tl-date{font-family:var(--font-head),sans-serif;font-size:17px;font-weight:800;color:var(--accent-ink);text-align:right;overflow-wrap:anywhere}
.ga-tl[data-long] .ga-tl-date{font-size:14px;line-height:17px;overflow-wrap:normal}
.ga-tl-dot{position:relative;z-index:1;width:16px;height:16px;margin:0 auto;border-radius:50%;background:var(--surface);border:3px solid var(--accent)}
.ga-tl-slot{position:relative;min-height:50px;padding:8px 36px 8px 12px;border:2px dashed var(--line-edge);border-radius:14px;background:transparent;font-size:16px;line-height:21px;font-weight:700;text-align:left;overflow-wrap:anywhere}
.ga-tl-slot.is-full{border-style:solid;border-color:var(--line);background:var(--surface);box-shadow:0 3px 0 var(--line);animation:ga-pop .18s var(--spring)}
.ga-tl-slot.is-ok{border-color:var(--ok);background:var(--ok-soft);color:var(--ok-ink)}
.ga-tl-slot.is-bad{border-color:var(--bad);background:var(--bad-soft);color:var(--bad-ink)}
.ga-tl-slot .ga-mark{position:absolute;right:8px;top:50%;width:22px;height:22px;margin-top:-11px;border-radius:50%}
.ga-tl-slot.is-ok .ga-mark{background:var(--ok)}.ga-tl-slot.is-bad .ga-mark{background:var(--bad)}
.ga-tl-slot .ga-mark{display:grid;place-items:center;color:#fff}.ga-tl-slot .ga-mark .ga-ico{width:14px;height:14px}
.ga-tl-bank .ga-card{min-height:50px;padding:8px 14px;font-size:16px;line-height:21px}

/* exam */
.ga-exam-title{display:flex;align-items:center;gap:10px}
.ga-exam-medal{width:44px;height:44px;flex:none}
.ga-exam-rule{margin-top:10px}
.ga-examscreen .ga-tbody{padding:16px 16px 8px}
.ga-examscreen .ga-bubble{margin-top:10px}
.ga-exam-badge{width:110px;height:110px;filter:grayscale(.85);opacity:.6;animation:ga-rise .4s var(--spring) both}
.ga-exam-badge.is-ok{filter:none;opacity:1;animation:ga-rise .45s var(--spring) both,ga-bob 3s ease-in-out .5s infinite}
.ga-examres .ga-party{width:110px}
.ga-exam-score{font-size:20px}
.ga-lesson.is-exam .ga-prog i{background:var(--gold,#ffc83d)}

/* life */
.ga-life{display:flex;flex-direction:column}
.ga-lifehead{flex:none;display:flex;align-items:center;gap:10px;padding:calc(8px + var(--safe-t)) 12px 6px}
.ga-lifehead-t{flex:1;min-width:0}
.ga-age-big{font-size:30px;line-height:36px;font-weight:800;overflow-wrap:anywhere}
.ga-life-main{flex:1;min-height:0;display:flex;flex-direction:column}
.ga-life-left{flex:none;display:flex;flex-direction:column;gap:8px;padding:0 16px 8px}
.ga-life-stage{position:relative;height:clamp(110px,18dvh,170px);border-radius:20px;overflow:hidden;background:var(--fill)}
.ga-life-stage .ga-actor{height:92%;bottom:3%}
.ga-life-stage .ga-actor.is-animal{height:62%}
.ga-life-right{flex:1;min-height:0;display:flex;flex-direction:column}
.ga-life-scroll{padding:4px 16px 8px}
.ga-life-event{display:flex;flex-direction:column;gap:10px}
.ga-event-pic{width:72px;height:72px;margin:0 auto}
.ga-lifeopt{flex-wrap:wrap}
.ga-lifeopt .ga-card-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding-right:28px}
.ga-lifeopt small{display:flex;align-items:center;gap:4px;font-size:13px;line-height:17px;color:var(--ink2)}
.ga-lifeopt small .ga-ico{width:15px;height:15px}
.ga-lifeopt.is-locked{opacity:.6;box-shadow:none;border-style:dashed}
.ga-lifeopt.is-sel{border-color:var(--accent);background:var(--accent-soft);box-shadow:0 4px 0 var(--accent)}
.ga-reply-b{font-size:17px;line-height:24px;font-weight:700}
.ga-bars{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
.ga-bars li{display:grid;grid-template-columns:24px 6.9em 1fr 34px 34px;align-items:center;gap:8px;font-size:14px;line-height:18px}
.ga-bar-ico{width:24px;height:24px;color:var(--bar)}
.ga-bar-name{color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ga-bar-track{height:12px;border-radius:99px;background:var(--off);overflow:hidden}
.ga-bar-track i{display:block;height:100%;border-radius:inherit;background:var(--bar);transition:width .6s var(--ease)}
.ga-bar-val{text-align:right;font-size:15px}
.ga-bar-delta{font-size:14px;font-weight:800;opacity:0}
.ga-bar-delta.is-up{color:var(--ok-ink);animation:ga-delta 1.6s var(--ease) both}
.ga-bar-delta.is-down{color:var(--bad-ink);animation:ga-delta 1.6s var(--ease) both}
.ga-barchips{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.ga-barchips li{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 10px 0 6px;border-radius:999px;background:var(--surface);border:2px solid var(--line);font-size:15px}
.ga-barchips .ga-ico{width:20px;height:20px;color:var(--bar)}

/* class mode */
.ga-status{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;padding:0 12px 8px}
.ga-status .ga-boardbox,.ga-status .ga-board{max-width:100%}
.ga-boardbox{flex:none;max-width:52%}
.ga-board{list-style:none;margin:0;padding:0;display:flex;gap:4px}
.ga-board li{display:flex;align-items:center;gap:5px;min-width:0;height:34px;padding:0 9px;border-radius:999px;border:2px solid var(--team);background:var(--surface);font-size:14px;transition:background .2s,color .2s}
.ga-board li span{max-width:7ch;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink2)}
.ga-board li b{font-size:17px}
.ga-board li.is-turn{background:var(--team);color:#fff}
.ga-board li.is-turn span{color:#fff}
.ga-turntag{display:inline-flex;align-items:center;height:30px;padding:0 12px;border-radius:999px;background:var(--team);color:#fff;font-size:14px;letter-spacing:.04em;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ga-lesson.has-turn .ga-prog i{background:var(--team)}
.ga-passcover{position:absolute;inset:0;z-index:25;display:grid;place-items:center;padding:24px;background:color-mix(in srgb,var(--team) 88%,#1c1530);animation:ga-fade .2s both;transition:opacity .2s}
.ga-passcover.is-gone{opacity:0;pointer-events:none}
.ga-cover-in{width:min(420px,100%);display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px 20px 20px;border-radius:28px;background:var(--surface);text-align:center}
.ga-cover-in h2{font-size:26px;line-height:32px;font-weight:800}
.ga-cover-ico{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:var(--team);color:#fff}
.ga-cover-ico .ga-ico{width:34px;height:34px}
.ga-teamsres{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:6px}
.ga-teamsres .ga-board{flex-wrap:wrap;justify-content:center}
.ga-teamsres .ga-board li span{max-width:12ch}
.ga-winner{display:flex;align-items:center;gap:6px;font-family:var(--font-head),sans-serif;font-size:22px;line-height:28px;font-weight:800;color:var(--accent-ink)}
.ga.ga-big{--q:28px;--q-lh:36px;--opt:23px;--opt-lh:30px}
.ga-big .ga-kicker{font-size:16px;line-height:20px}
.ga-big .ga-typefield{font-size:34px}
.ga.ga-big .ga-card,.ga.ga-big .ga-tl-slot{font-size:var(--opt);line-height:var(--opt-lh)}
.ga-pc.ga-big .ga-ex>.ga-cards{display:grid;grid-template-columns:1fr 1fr}
.ga-pc.ga-big .ga-turntag{height:36px;font-size:17px;padding:0 16px}

/* art files from the theme (paid pictures): shown over the drawn scene when loaded */
.ga-artimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .3s;pointer-events:none}
.ga-artimg.is-on{opacity:1}
.ga-artpic{object-fit:contain}
.ga-prize:has(.ga-artimg.is-on)>.ga-pic,.ga-atlas-pic:has(.ga-artimg.is-on)>.ga-pic{opacity:0}
.ga-atlas-pic{position:relative}

/* phone lying down */
.ga-land .ga-key2{height:32px;font-size:16px;border-radius:8px}
.ga-land .ga-ex-type{gap:6px}
.ga-land .ga-ex-type .ga-qpic{width:44px;height:44px}
.ga-land .ga-key2.is-num{height:40px}
.ga-land .ga-keyboard{gap:4px}
.ga-land .ga-typefield{min-height:46px;font-size:24px;padding:4px 12px}
.ga-land .ga-countrow{max-width:none}
.ga-land .ga-count-pic{width:30px;height:30px}
.ga-land .ga-flip{height:150px}
.ga-land .ga-flip b{font-size:24px;line-height:30px}
.ga-land .ga-flip-pic{width:56px;height:56px}
.ga-land .ga-tl-row,.ga-land .ga-tl-slot{min-height:42px}
.ga-land .ga-life-main{flex-direction:row}
.ga-land .ga-life-left{width:42%;overflow:auto}
.ga-land .ga-life-right{width:58%}
.ga-land .ga-lifehead{padding:4px 12px 2px}
.ga-land .ga-age-big{font-size:22px;line-height:28px}
.ga-land .ga-life-stage{height:110px;flex:none}
.ga-land .ga-life-event{gap:6px}
.ga-land .ga-life-event>.ga-kicker{display:none}
.ga-land .ga-life-event .ga-bubble{font-size:17px;line-height:23px;padding:8px 12px 10px}
.ga-land .ga-life-event .ga-card{min-height:44px;padding:5px 12px;font-size:16px;line-height:21px}
.ga-land .ga-life-event .ga-card-pic{width:32px;height:32px}
.ga-land .ga-exam-badge{width:72px;height:72px}
.ga-land .ga-examres .ga-party{display:none}
.ga-land .ga-board li{height:30px;padding:0 7px}
.ga-land .ga-cover-in{padding:14px 16px;gap:8px}

/* PC */
.ga-pc .ga-life-main{flex-direction:row;width:min(1100px,94vw);margin:0 auto;gap:24px}
.ga-pc .ga-lifehead{width:min(1100px,94vw);margin:0 auto;padding-top:20px}
.ga-pc .ga-life-left{width:44%;padding:0 0 16px}
.ga-pc .ga-life-stage{height:300px}
.ga-pc .ga-life-right{width:56%}
.ga-pc .ga-life-scroll{padding:4px 0 8px}
.ga-pc .ga-bars{gap:8px}
.ga-pc .ga-bars li{font-size:16px}
.ga-pc .ga-boardbox{max-width:60%}
.ga-pc.ga-big .ga-board li{height:42px;font-size:18px;padding:0 14px}
.ga-pc.ga-big .ga-board li b{font-size:22px}
.ga-pc.ga-big .ga-flip{height:300px}
.ga-pc .ga-flip b{font-size:34px;line-height:40px}

@keyframes ga-caret{0%,50%{opacity:1}51%,100%{opacity:0}}
@keyframes ga-delta{0%{opacity:0;transform:translateY(6px)}15%{opacity:1;transform:none}80%{opacity:1}100%{opacity:.75}}
@media (prefers-reduced-motion:reduce){.ga-flip-in,.ga-flip,.ga-bar-track i{transition:none}.ga-typefield .ga-caret{animation:none}}
`
