// Entry of the open kit (a module that open.js puts next to itself): hands the parts to the calls of open.js.
import { attachCast } from './open-cast.js'
import { attachStage } from './open-stage.js'
import { attachPortrait } from './open-portrait.js'
import { icon, makeHud, toast, hudPlaying, hudClear } from './open-hud.js'
import { makeUi } from './open-ui.js'
import { figureOf, itemOf } from './open-art.js'
import { placeOf, placeIds } from './open-words.js'

const parts = { attach(scene, L) { attachCast(scene, L); attachStage(scene, L); attachPortrait(scene, L) }, icon, makeHud, toast, hudPlaying, hudClear, makeUi, figureOf, itemOf, placeOf, placeIds }
if (globalThis.Golem && globalThis.Golem.open && globalThis.Golem.open.take) globalThis.Golem.open.take(parts)
export default parts
