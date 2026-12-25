// Треки лежат в assets/music. Названия должны совпадать с файлами буква в букву.
// Пока файла нет, играет встроенная музыка.
window.GAME_MUSIC = {
  days: 'assets/music/neon.mp3',   // дни 1-4
  last: 'assets/music/truce.mp3',  // день 5
  finale: 'assets/music/hell.mp3'  // финальная заставка
}

;(() => {
  // на Яндекс Играх и при запуске из папки треки ищутся; для другого сайта поставьте true
  const HOSTED = /(^|\.)yandex\./.test(location.hostname)
  // игра открыта прямо из папки: движок не может прочитать файл, трек играет обычный плеер браузера
  const local = location.protocol === 'file:'
  const found = {}
  if (local || HOSTED) {
    for (const [key, path] of Object.entries(window.GAME_MUSIC)) {
      const probe = new Audio()
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => { found[key] = encodeURI(path) }
      probe.src = encodeURI(path)
    }
  }
  let now = null
  const player = new Audio()
  player.loop = true
  player.volume = 0.6
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.pause() })
  const keep = () => {
    if (Golem.sound.music.playing) Golem.sound.music.stop() // встроенная мелодия не должна звучать поверх
    player.muted = Golem.sound.muted
    if (player.paused) player.play().catch(() => {})
  }
  window.Soundtrack = {
    reset () { now = null },
    // day: номер дня с нуля; mode: 'cut' во время финала, 'sleep' пока Винсент спит
    update (day, mode) {
      if (mode === 'sleep') return
      const path = found[mode === 'cut' ? 'finale' : day === 4 ? 'last' : 'days']
      if (!path) return
      if (path !== now) {
        now = path
        if (local) player.src = path
        else Golem.sound.music.startFile(path, { loop: true })
      }
      if (local) keep()
    }
  }
})()
