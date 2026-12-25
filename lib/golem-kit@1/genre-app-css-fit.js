// Fit fixes of the game-like app engine (genre-app) for short and wide screens (review 11.12.2026): the "more below"
// fade of genre-app-fit.js, the PC lesson in two columns (scene and question left, answers right, so four answers
// and the Check button fit 1280x720), and the phone lying down (844x390): smaller pictures above the answers, the
// sort yard with its house labels inside, the finale in two columns. Appended after the other engine CSS.

export const CSS_FIT = `
/* more below: a soft fade at the bottom edge of a scroll box that hides content */
.ga-scroll.ga-more{-webkit-mask-image:linear-gradient(#000 calc(100% - 44px),rgba(0,0,0,.18));mask-image:linear-gradient(#000 calc(100% - 44px),rgba(0,0,0,.18))}

/* PC lesson: two columns */
.ga-pc:not(.ga-big) .ga-lhead,.ga-pc:not(.ga-big) .ga-lmain{width:min(1100px,94vw)}
.ga-pc:not(.ga-big) .ga-lmain{flex-direction:row;align-items:stretch;gap:20px}
.ga-pc:not(.ga-big) .ga-lleft{width:42%;justify-content:center;padding:0 0 24px}
.ga-pc:not(.ga-big) .ga-strip{height:min(290px,40vh)}
.ga-pc:not(.ga-big) .ga-lright{width:58%;justify-content:center}
/* answers and the Check button are one block in the middle of the column, the button as wide as the answers */
.ga-pc .ga-lright .ga-exscroll{flex:0 1 auto;padding:12px 16px 4px}
.ga-pc .ga-lright .ga-lfoot{background:none;padding:10px 16px 16px}
.ga-pc .ga-lright .ga-lfoot .ga-btn{width:100%;max-width:none}

/* class mode on a projector (klass): two columns, the place picture whole, a large question and large answers.
   Sizes are those of 1280x720 and grow with the screen height (1920x1080 is 1.5 times), so a big projector screen
   is filled, and the answer sheet and the team scores are read from the back row too (second fix 11.12.2026). */
.ga-pc.ga-big{--q:max(36px,5vh);--q-lh:calc(var(--q) * 1.22);--opt:max(32px,4.45vh);--opt-lh:calc(var(--opt) * 1.2)}
.ga-pc.ga-big .ga-lhead,.ga-pc.ga-big .ga-lmain{width:min(96vw,max(1200px,166vh))}
.ga-pc.ga-big .ga-lhead{height:max(64px,8.9vh)}
.ga-pc.ga-big .ga-lmain{flex-direction:row;align-items:stretch;gap:max(28px,3.9vh)}
.ga-pc.ga-big .ga-lleft{width:42%;justify-content:center;padding:0 0 20px}
.ga-pc.ga-big .ga-strip{height:max(min(300px,40vh),41.6vh);width:auto;aspect-ratio:400/260;align-self:center;margin:0}
.ga-pc.ga-big .ga-task{padding:16px 0 8px}
.ga-pc.ga-big .ga-ask{padding:0}
.ga-pc.ga-big .ga-guide{width:max(110px,15.3vh)}
.ga-pc.ga-big .ga-lright{width:58%;justify-content:center}
.ga-pc.ga-big .ga-card{min-height:max(92px,12.8vh);padding:10px max(20px,2.8vh)}
.ga-pc.ga-big .ga-count-pic{width:max(64px,8.9vh);height:max(64px,8.9vh)}
.ga-pc.ga-big .ga-countrow{max-width:none}
.ga-pc.ga-big .ga-key{width:max(30px,4.2vh);height:max(30px,4.2vh);font-size:max(14px,2vh)}
.ga-pc.ga-big .ga-lhead .ga-board li{height:max(42px,5.8vh);font-size:max(18px,2.5vh);padding:0 max(14px,2vh)}
.ga-pc.ga-big .ga-lhead .ga-board li b{font-size:max(22px,3.1vh)}
.ga-pc.ga-big .ga-lhead .ga-board li span{max-width:10ch}
.ga-pc.ga-big .ga-turntag{height:max(36px,5vh);font-size:max(17px,2.4vh);padding:0 max(16px,2.2vh)}
/* the answer sheet of a class: the right answer and the fact as large as the answers */
.ga-pc.ga-big .ga-sheet-in{max-width:min(96vw,max(760px,120vh));grid-template-columns:max(44px,6.1vh) 1fr;gap:6px 16px;padding:20px 24px 24px}
.ga-pc.ga-big .ga-sheet-mark{width:max(44px,6.1vh);height:max(44px,6.1vh)}
.ga-pc.ga-big .ga-sheet-mark .ga-ico{width:60%;height:60%}
.ga-pc.ga-big .ga-sheet h3{font-size:max(32px,4.45vh);line-height:1.2}
.ga-pc.ga-big .ga-sheet-body{font-size:max(26px,3.6vh);line-height:1.3}
.ga-pc.ga-big .ga-answer .ga-pic{width:max(44px,6.1vh);height:max(44px,6.1vh)}
.ga-pc.ga-big .ga-sheet .ga-btn{min-height:max(60px,8.3vh);font-size:max(22px,3vh)}
/* lesson result and finale of a class: the team scores are the main number */
.ga-pc.ga-big .ga-reward-in{max-width:min(96vw,max(640px,100vh))}
.ga-pc.ga-big .ga-result .ga-title{font-size:max(36px,5vh);line-height:1.2}
.ga-pc.ga-big .ga-xp{font-size:max(30px,4.2vh);line-height:1.2}
.ga-pc.ga-big .ga-teamsres{gap:max(10px,1.4vh);margin-top:max(10px,1.4vh)}
.ga-pc.ga-big .ga-teamsres .ga-kicker{font-size:max(20px,2.8vh);line-height:1.2}
.ga-pc.ga-big .ga-teamsres .ga-board{gap:max(12px,1.7vh)}
.ga-pc.ga-big .ga-teamsres .ga-board li{height:max(68px,9.4vh);padding:0 max(22px,3vh);gap:max(10px,1.4vh);font-size:max(26px,3.6vh);border-width:3px}
.ga-pc.ga-big .ga-teamsres .ga-board li b{font-size:max(38px,5.3vh)}
.ga-pc.ga-big .ga-teamsres .ga-board li span{max-width:14ch}
.ga-pc.ga-big .ga-winner{font-size:max(30px,4.2vh);line-height:1.25}
.ga-pc.ga-big .ga-winner .ga-ico{width:1.2em;height:1.2em}
.ga-pc.ga-big .ga-foot .ga-btn{min-height:max(56px,7.8vh);font-size:max(20px,2.8vh)}
/* class finale: the scene and the lines grow with the screen too (the rules of the PC finale are below and win, so here
   only the class sizes, with one more class in the selector) */

/* phone lying down */
.ga-land .ga-qpic{width:52px;height:52px}
.ga-land .ga-bigword{font-size:24px;line-height:28px}
.ga-land .ga-card{min-height:46px;padding:5px 14px}
.ga-land .ga-yard{height:176px}
.ga-land .ga-home-btn{width:34%;max-width:150px}
.ga-land .ga-guest-zone{min-height:0;gap:6px}
.ga-land .ga-final .ga-reward-in{display:grid;grid-template-columns:42% 1fr;column-gap:20px;row-gap:8px;align-items:start;justify-content:stretch;max-width:none;text-align:left;padding:12px 20px 8px}
.ga-land .ga-final .ga-reward-in>*{grid-column:2}
.ga-land .ga-final .ga-final-stage{grid-column:1;grid-row:1/span 12;position:sticky;top:0;height:min(250px,calc(100dvh - 120px))}
.ga-land .ga-final .ga-thread-back{display:none}
.ga-land .ga-final .ga-title{margin:0}
.ga-land .ga-final .ga-bubble{font-size:16px;line-height:22px}

/* the big word of where and hear says itself on a tap */
.ga-sayword{display:inline-flex;align-items:center;justify-content:center;gap:10px;max-width:100%;border:0;background:none;color:var(--ink);padding:2px 10px;border-radius:14px;cursor:pointer}
.ga-sayword .ga-ico{flex:none;width:28px;height:28px;color:var(--accent)}
.ga-sayword:active{transform:scale(.97)}

/* pairs: a matched pair stays in place, faded, so the field is not empty when the answer sheet opens */
.ga-pairs .ga-card.is-done{opacity:.42;transform:none;pointer-events:none;background:var(--ok-soft,var(--surface));border-color:var(--ok)}

/* true or false: the answer mark sits in the corner, so it never covers the word (large class text ran into it) */
.ga-yesno .ga-card .ga-mark{top:8px;right:8px;margin:0;width:24px;height:24px}
.ga-yesno .ga-card .ga-mark .ga-ico{width:14px;height:14px;color:#fff}

/* a list where some options have a picture: the text of an option without one starts in the same column */
.ga-cards:has(.ga-card-pic)>.ga-card:not(.ga-tile):not(:has(.ga-card-pic))>span:first-of-type{margin-left:calc(var(--cpic,44px) + 14px)}
.ga-land .ga-life-event{--cpic:32px}

/* confetti falls behind the cards, the text and the buttons of a reward screen */
.ga-screen>.ga-confetti{z-index:0}
.ga-reward>.ga-scroll{position:relative;z-index:1}

/* path: the stuck chapter banner keeps an 8px gap to the top, so that band of the scroll box is cut off (stops that
   went under the banner peeked out above it, second fix 11.12.2026); with the "more below" fade both at once */
.ga-path .ga-path-scroll{-webkit-mask-image:linear-gradient(transparent 8px,#000 8px);mask-image:linear-gradient(transparent 8px,#000 8px)}
.ga-path .ga-path-scroll.ga-more{-webkit-mask-image:linear-gradient(transparent 8px,#000 8px,#000 calc(100% - 44px),rgba(0,0,0,.18));mask-image:linear-gradient(transparent 8px,#000 8px,#000 calc(100% - 44px),rgba(0,0,0,.18))}
/* phone lying down: a low banner, so the hero at the current stop fits under it */
.ga-land .ga-banner{margin:10px 16px 6px;padding:7px 10px 7px 14px;border-radius:16px}
.ga-land .ga-banner h2{font-size:19px;line-height:23px}
.ga-land .ga-banner .ga-kicker{font-size:12px;line-height:15px}
.ga-land .ga-banner-art{width:70px;height:44px;border-radius:10px}
.ga-land .ga-banner-pic{width:26px;height:26px}

/* PC finale in two columns: the scene left, every line of the finale and the buttons right, nothing under the fade */
.ga-pc .ga-final .ga-reward-in{display:grid;grid-template-columns:minmax(0,46%) minmax(0,1fr);column-gap:36px;row-gap:10px;align-items:start;align-content:center;justify-content:stretch;max-width:1120px;text-align:left;padding:24px 32px 12px}
.ga-pc .ga-final .ga-reward-in>*{grid-column:2}
.ga-pc .ga-final .ga-final-stage{grid-column:1;grid-row:1/span 12;align-self:center;position:sticky;top:0;height:min(420px,calc(100dvh - 160px))}
.ga-pc .ga-final .ga-thread-back{margin:0 0 22px}
.ga-pc .ga-final .ga-title{margin:0}
.ga-pc .ga-final .ga-foot .ga-two{max-width:1120px;grid-template-columns:repeat(2,minmax(0,260px));justify-content:end;padding:0 32px}
.ga-pc.ga-big .ga-final .ga-reward-in,.ga-pc.ga-big .ga-final .ga-foot .ga-two{max-width:min(96vw,max(1120px,156vh))}
.ga-pc.ga-big .ga-final .ga-final-stage{height:min(max(420px,52vh),calc(100dvh - 160px))}
.ga-pc.ga-big .ga-final .ga-title{font-size:max(30px,4.2vh);line-height:1.2}
.ga-pc.ga-big .ga-final .ga-bubble{font-size:max(16px,2.4vh);line-height:1.35}
.ga-pc.ga-big .ga-final .ga-foot .ga-two{grid-template-columns:repeat(2,minmax(0,max(260px,24vh)))}
`
