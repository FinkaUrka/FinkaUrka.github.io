// Class mode of the game-like app engine (genre-app): two to four teams take turns on the questions of a lesson.
// mode 'teams': the whole class sees the screen (a projector), the turn is shown on the scoreboard.
// mode 'pass': before each question a cover asks to pass the phone to the next team.
// The scoreboard sits in the lesson top bar; totals live in the saved progress (teams).
import { el, button } from './genre-app-ui.js'
import { esc } from './genre-app-art-places.js'
import { icon } from './genre-app-art-items.js'
import { withTeams } from './genre-app-run.js'

function boardHtml(A, scores, turn) {
  return '<ol class="ga-board">' + A.theme.klass.teams.map((t, i) => '<li class="' + (i === turn ? 'is-turn' : '') + '" style="--team:' + t.color + '"><span>' + esc(t.name) + '</span><b>' + (scores[i] || 0) + '</b></li>').join('') + '</ol>'
}
const scoresOf = (A) => A.theme.klass.teams.map((t, i) => A.save.teams[i] || 0)

/** Class mode object for the app context (A.klass) or null when the theme has no class mode. */
export function makeClass(A) {
  const K = A.theme.klass
  if (!K) return null
  let turns = 0
  const api = {
    mount(S) {
      const head = S.root.querySelector('.ga-lhead')
      const box = el('div', 'ga-boardbox')
      box.setAttribute('data-ga', 'board')
      head.querySelector('[data-ga="streak"]').replaceWith(box)
      S.board = box
      api.draw(S, -1)
    },
    draw(S, turn) { if (S.board) S.board.innerHTML = boardHtml(A, scoresOf(A), turn) },
    /** A new question: the next team's turn; in pass mode a cover waits for "we are ready". */
    turn(S) {
      const k = turns % K.teams.length
      turns++
      S.team = k
      api.draw(S, k)
      S.root.style.setProperty('--team', K.teams[k].color)
      S.root.classList.add('has-turn')
      const tag = S.root.querySelector('[data-ga="task"]')
      if (tag) tag.innerHTML = '<span class="ga-turntag" style="--team:' + K.teams[k].color + '">' + esc(A.t('turnOf', { team: K.teams[k].name })) + '</span>'
      if (K.mode === 'pass') cover(A, S, K.teams[k])
    },
    score(S, ok) {
      if (!ok || S.team == null) return
      const sc = scoresOf(A).map((n, i) => (i === S.team ? n + 1 : n))
      A.commit(withTeams(A.save, sc))
      api.draw(S, S.team)
    },
    boardHtml: () => boardHtml(A, scoresOf(A), -1),
    /** Scoreboard block for the lesson result and the finale; final adds the winner line. */
    resultHtml(final) {
      const sc = scoresOf(A)
      const top = Math.max(...sc)
      const lead = sc.filter((n) => n === top).length > 1 ? A.t('drawGame') : A.t('winner', { team: K.teams[sc.indexOf(top)].name })
      return '<div class="ga-teamsres"><p class="ga-kicker">' + esc(A.t('teamsResult')) + '</p>' + boardHtml(A, sc, final ? sc.indexOf(top) : -1) + (final ? '<p class="ga-winner">' + icon('trophy') + esc(lead) + '</p>' : '') + '</div>'
    },
  }
  return api
}

function cover(A, S, team) {
  const c = el('div', 'ga-passcover')
  c.style.setProperty('--team', team.color)
  c.innerHTML = '<div class="ga-cover-in"><span class="ga-cover-ico">' + icon('phone2') + '</span><p class="ga-kicker">' + esc(A.t('turnOf', { team: team.name })) + '</p>' +
    '<h2>' + esc(A.t('passPhone', { team: team.name })) + '</h2>' + button(A.t('ready'), { tone: 'main', bot: 'ready', wide: true }) + '</div>'
  S.root.appendChild(c)
  const btn = c.querySelector('[data-bot="ready"]')
  S.cover = btn
  btn.addEventListener('click', () => { if (S.cover !== btn) return; S.cover = null; A.sound.tap(); c.classList.add('is-gone'); setTimeout(() => c.remove(), 220) })
}
