// Art files of a theme (theme.art: paid pictures under assets/) for the game-like app engine (genre-app).
// The code-drawn art stays underneath: a file shows over it once it has loaded. A file that fails or takes
// longer than 4 seconds is dropped for the visit with the runtime note "art file failed: <path>".
//   cover    home picture          chapters[i]  chapter banner and scene background
//   hero     { idle, happy, sad }  the hero     rewards[i]   the prize of chapter i
const WAIT_MS = 4000
const HERO_MOOD = { idle: 'idle', talk: 'idle', think: 'idle', happy: 'happy', party: 'happy', wow: 'happy', sad: 'sad' }

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
}

/** Preload every file once; each path becomes 'ok' or 'fail'. Resolves when all are settled (4 s at most). */
function preload(paths, state, onFail) {
  return Promise.all([...new Set(paths)].map((p) => new Promise((resolve) => {
    state[p] = 'wait'
    const img = new Image()
    const timer = setTimeout(() => done('fail'), WAIT_MS)
    function done(v) {
      if (state[p] !== 'wait') return
      clearTimeout(timer)
      state[p] = v
      if (v === 'fail') onFail(p)
      resolve(v)
    }
    img.onload = () => done(img.naturalWidth > 0 ? 'ok' : 'fail')
    img.onerror = () => done('fail')
    img.src = p
  })))
}

/** Install the art hook on the app context. Returns null when the theme has no art. */
export function useArt(A) {
  const art = A.theme.art
  if (!art || typeof Image === 'undefined') return null
  const hero = art.hero || {}
  const paths = [art.cover].concat(art.chapters, art.rewards, Object.values(hero)).filter(Boolean)
  if (!paths.length) return null
  const state = {}
  const failed = []
  const ready = preload(paths, state, (p) => {
    failed.push(p)
    A.warnings = A.warnings.concat(['art file failed: ' + p])
    console.warn('genre-app: art file failed: ' + p + ' (the drawn picture stays)')
    A.root.querySelectorAll('img[data-art]').forEach((n) => { if (n.getAttribute('data-art') === p) n.remove() })
  })
  const usable = (p) => !!p && state[p] !== 'fail'
  const imgHtml = (p, cls) => (usable(p) ? '<img class="ga-artimg' + (cls ? ' ' + cls : '') + (state[p] === 'ok' ? ' is-on' : '') + '" data-art="' + esc(p) + '" src="' + esc(p) + '" alt="" draggable="false">' : '')
  const baseScene = A.scene, baseChar = A.char
  A.scene = (ci, cls) => baseScene(ci, cls) + imgHtml(art.chapters[ci == null ? 0 : ci])
  A.char = (spec, mood, opts) => {
    const p = hero[HERO_MOOD[mood] || 'idle'] || hero.idle
    const isHero = spec && A.theme.hero && spec.name === A.theme.hero.name && spec.kind === A.theme.hero.kind
    if (isHero && p && state[p] === 'ok') return '<img class="ga-char ga-artchar" data-art="' + esc(p) + '" src="' + esc(p) + '" alt="" draggable="false">'
    return baseChar(spec, mood, opts)
  }
  A.on('screen', ({ name }) => decorate(A, name, art, imgHtml))
  return { state, failed, paths, ready }
}

function decorate(A, name, art, imgHtml) {
  const root = A.root
  if (name === 'home' && art.cover) {
    const box = root.querySelector('.ga-home-art')
    if (box) {
      box.querySelectorAll(':scope > .ga-artimg').forEach((n) => n.remove())
      const svg = box.querySelector(':scope > svg')
      if (svg) svg.insertAdjacentHTML('afterend', imgHtml(art.cover)); else box.insertAdjacentHTML('afterbegin', imgHtml(art.cover))
    }
  }
  if (name === 'chest' || name === 'page') {
    const node = A.nodes.find((n) => n.id === A.nodeId)
    const p = node && art.rewards[node.ci]
    const prize = p && root.querySelector('.ga-prize, .ga-atlas-pic')
    if (prize) prize.insertAdjacentHTML('beforeend', imgHtml(p, 'ga-artpic'))
  }
  root.querySelectorAll('img.ga-artimg:not(.is-on)').forEach((img) => {
    const on = () => img.classList.add('is-on')
    if (img.complete && img.naturalWidth > 0) on()
    else { img.addEventListener('load', on, { once: true }); img.addEventListener('error', () => img.remove(), { once: true }) }
  })
}
