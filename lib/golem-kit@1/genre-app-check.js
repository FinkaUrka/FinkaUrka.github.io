// Serious problems of a normalized genre-app theme: an app a person cannot learn anything in. Theme notes stay
// warnings (the app still opens), these are reported as errors (console.error in the page, problems in simulate,
// a lost autoplay) so the self-check of the game fails and the agent fixes the theme. No DOM.

/** Exercise nodes of the path: lessons, exams and life events. */
export const EXERCISE_KINDS = ['lesson', 'exam', 'life']

/** List of English problem texts; empty when the theme is playable. */
export function themeProblems(theme, nodes) {
  const out = []
  const chapters = theme && Array.isArray(theme.chapters) ? theme.chapters : []
  if (!chapters.length) return ['the theme has no chapters: write chapters with lessons (or give words, the engine builds lessons from them)']
  const list = Array.isArray(nodes) ? nodes : []
  if (!list.some((n) => EXERCISE_KINDS.includes(n.kind))) {
    out.push('the app has no exercises: every lesson was dropped. Generator names (pick, build, pairs...) take words from theme.words, chapter.words or lesson.words; give words or write typed steps like { type: \'choose\', q, a, wrong }')
    return out
  }
  chapters.forEach((ch, i) => {
    const has = list.some((n) => n.ci === i && EXERCISE_KINDS.includes(n.kind) && !n.course)
    if (!has) out.push('chapters[' + i + '] "' + String(ch.title).slice(0, 30) + '" has no lessons, exam or events: it is only a scene and a gift. Give it lessons with steps or words')
  })
  return out
}
