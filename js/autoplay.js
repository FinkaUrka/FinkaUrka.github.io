Golem.test.autoplay(async (bot) => {
  let s = bot.state()
  while (!s.won && !s.lost) {
    if (s.mode === 'walk' && s.target != null && !s.busy && !s.hold) {
      const d = s.target - s.x
      bot.hold('right', d > 30)
      bot.hold('left', d < -30)
      if (Math.abs(d) <= 30) await bot.press('action', 60)
    } else {
      bot.hold('right', false)
      bot.hold('left', false)
      if (s.mode === 'mirror') await (s.hold ? bot.wait(1000) : bot.press('action', 60))
      if (s.mode === 'talk') {
        if (s.hold) await bot.wait(1000)
        else for (const k of ['i1', 'action']) { await bot.press(k, 60); await bot.wait(200) }
      }
      // покупка на работе, затем ужин дома и следующий день
      if (s.mode === 'shop' && s.hold) await bot.wait(1000)
      else if (s.mode === 'shop') for (const k of ['i1', 'tab', 'i1', 'action']) { await bot.press(k, 60); await bot.wait(200) }
      if (s.mode === 'shift' && s.phase === 'answer' && !s.cooking) {
        if (s.energy < 40 && !s.drank) await bot.press('drink', 60)
        for (const i of s.order) { await bot.press('i' + (i + 1), 50); await bot.wait(50) }
        for (let n = 0; bot.state().cooking && n < 100; n++) await bot.wait(100)
        await bot.press('action', 60)
      }
    }
    await bot.wait(60)
    s = bot.state()
  }
  return s.won ? 'win' : 'lose'
})
