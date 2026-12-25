// Files of the game-like app engine (genre-app) in the sibling folders golem-pics@1 (pictures) and golem-fonts@1
// (fonts). Three homes: next to the kit on the site, the same lib/ folders in a downloaded archive (both through
// import.meta.url of this file), and a one-file "Play.html" where the files sit in window.__golemPlayFiles and
// window.__golemPlayUrl turns a page-relative lib/ address into a blob: address (scripts/golem-play-file.mjs).
// A bundled one-file page has import.meta.url of the page, so the folder next to the kit is not reachable there.

const ROOT = typeof window !== 'undefined' ? window : null

function pageDir() {
  return String(ROOT.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '')
}

/** Address of file in a sibling library folder (dir like 'golem-pics@1'). Never throws. */
export function siblingUrl(dir, file) {
  const rel = dir + '/' + file
  if (ROOT && ROOT.__golemPlayFiles && typeof ROOT.__golemPlayUrl === 'function') {
    try { return ROOT.__golemPlayUrl(pageDir() + 'lib/' + rel) } catch (_) { return 'lib/' + rel }
  }
  try { return new URL('../' + rel, import.meta.url).href } catch (_) { return '/lib/' + rel }
}

/** Soft placeholder drawn by code when a picture file fails to load (offline copy without golem-pics@1). */
export const PIC_FALLBACK = '<circle cx="32" cy="32" r="24" fill="currentColor" opacity=".14"/>'
  + '<path d="M32 17l4.4 9 9.9 1.2-7.3 6.8 1.9 9.8L32 39l-8.9 4.8 1.9-9.8-7.3-6.8 9.9-1.2Z" fill="currentColor" opacity=".45"/>'

/** Swap broken picture files of the engine (img.ga-pic) for the placeholder; one listener for the page. */
export function guardPictures(doc) {
  if (!doc || doc.__gaPicGuard) return
  doc.__gaPicGuard = true
  doc.addEventListener('error', (e) => {
    const img = e.target
    if (!img || img.tagName !== 'IMG' || !img.classList || !img.classList.contains('ga-pic')) return
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', img.getAttribute('class') || 'ga-pic')
    svg.setAttribute('viewBox', '0 0 64 64')
    svg.setAttribute('aria-hidden', 'true')
    svg.innerHTML = PIC_FALLBACK
    img.replaceWith(svg)
    console.warn('genre-app: picture file not loaded, drew a placeholder: ' + String(img.src).slice(-60))
  }, true)
}
