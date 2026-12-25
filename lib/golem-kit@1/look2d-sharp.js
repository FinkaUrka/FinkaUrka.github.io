/*
 * look2d-sharp.js: a 2D Phaser game drawn in the real pixels of the screen. 12.12.2026, the game of sadr.msk: a 960 x 540
 * frame was stretched over a 1900 px window, and every text and picture was blurred. The game keeps its own coordinates
 * (960 x 540): only the canvas is bigger, and the camera of the scene is zoomed by the same number.
 *
 *   const HD = Golem.sharp2d(960, 540)                 // once, before the game
 *   new Phaser.Game({ scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: HD.width, height: HD.height }, ... })
 *   create() { HD.fit(this); ... }                     // a scene with a fixed camera: everything stays in 960 x 540
 *   HD.k                                               // a map scene with its own zoom: multiply its zooms by HD.k
 *   HD.x(pointer), HD.y(pointer)                       // the pointer in 960 x 540 (or pointer.worldX, worldY)
 */
(function (root) {
  'use strict'
  const G = (root.Golem = root.Golem || {})
  const TOP = 2

  // How many real pixels one game pixel takes on the whole screen of the device: 1..max.
  function ratio(w, h, max) {
    const s = root.screen || {}, dpr = Math.min(root.devicePixelRatio || 1, 3)
    const a = Math.max(s.width || 0, s.height || 0, root.innerWidth || 0, root.innerHeight || 0) * dpr
    const b = Math.max(Math.min(s.width || 0, s.height || 0), Math.min(root.innerWidth || 0, root.innerHeight || 0)) * dpr
    const top = G.quality && G.quality.tier === 'low' ? Math.min(max, 1.5) : max
    const k = Math.min(Math.max(a, 1) / Math.max(w, h), Math.max(b, 1) / Math.min(w, h))
    return Math.max(1, Math.min(top, Math.ceil(k * 4) / 4))
  }

  // Texts are made in the same resolution, also the ones the kit makes by itself.
  function sharpText(k) {
    const P = root.Phaser, F = P && P.GameObjects && P.GameObjects.GameObjectFactory
    if (!F || !F.prototype.text || F.prototype.text._golemSharp) return
    const was = F.prototype.text
    F.prototype.text = function (x, y, text, style) { return was.call(this, x, y, text, Object.assign({ resolution: k }, style)) }
    F.prototype.text._golemSharp = true
  }

  G.sharp2d = function (width, height, opts) {
    const k = ratio(width, height, (opts && opts.max) || TOP)
    sharpText(k)
    return {
      k,
      width: Math.round(width * k),
      height: Math.round(height * k),
      fit(scene) { scene.cameras.main.setOrigin(0, 0).setZoom(k); return scene },
      x: (pointer) => pointer.x / k,
      y: (pointer) => pointer.y / k,
    }
  }
})(typeof window !== 'undefined' ? window : globalThis)
