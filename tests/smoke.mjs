import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = process.env.GAME_URL || 'http://127.0.0.1:5173'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
await mkdir('.qa', { recursive: true })
const snap = (p, name) => p.screenshot({ path: '.qa/' + name + '.jpg', quality: 90 })
async function open(w, h, touch = false) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch })
  p.setDefaultTimeout(90000)
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  await p.goto(url, { waitUntil: 'networkidle' })
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(260)
  return p
}
try {
  const p = await open(1152, 720)
  await snap(p, 'title')
  await p.click('#how')
  await p.locator('#okay').waitFor()
  await p.waitForTimeout(350)
  await snap(p, 'rules')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#hint,#countdown').count(), 0)
  await p.click('#settings')
  await p.click('#reduced')
  await p.locator('#volume').fill('40')
  await p.click('#okay')
  await p.click('#start')
  await p.locator('#hud').waitFor()
  await p.waitForTimeout(650)
  await p.keyboard.press('Space')
  await p.waitForFunction(() => document.querySelector('#pct').textContent !== '100%')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#resume')
  const paused = await p.textContent('#clock')
  await p.waitForTimeout(650)
  assert.equal(await p.textContent('#clock'), paused)
  await p.click('#resume')
  await p.waitForSelector('#hud')
  const dev = await p.evaluate(() => !!window.nm)
  if (dev) {
    await p.waitForFunction(() => window.nm.sound.ready && window.nm.sound.level > 0.0001)
    console.log('10 clips decoded, audible peak', await p.evaluate(() => window.nm.sound.level))
    await p.click('#sound')
    await p.waitForFunction(() => window.nm.sound.level < 0.00001)
    await p.click('#sound')
    await p.waitForFunction(() => window.nm.sound.level > 0.0001)
    const peaks = await p.evaluate(async () => {
      const s = window.nm.sound
      const out = {}
      for (const [name, b] of s.buffers) {
        const samples = b.getChannelData(0)
        out[name] = samples.reduce((a, x) => Math.max(a, Math.abs(x)), 0).toFixed(3)
      }
      return out
    })
    console.log('Decoded sample peaks', peaks)
    assert.equal(Object.keys(peaks).length, 10)
    assert.ok(Object.values(peaks).every((v) => Number(v) > 0.001))
  }
  // The introductory attack is active at 8.5 s for every random seed.
  // Read only the player's clock, which works on production builds too.
  await p.waitForFunction(
    () => document.querySelector('#clock').textContent >= '00:17',
    undefined,
    { timeout: 90000 },
  )
  await p.keyboard.press('Space')
  await p.waitForSelector('#toast:not(:empty)')
  assert.match(await p.textContent('#toast'), /EXP/)
  console.log('Keyboard, pause, sound, first defense OK')
  if (dev) {
    // Fast-forward between cues only. Use browser input for every decision.
    const seek = () =>
      p.evaluate(() => {
        const g = window.nm.game
        for (let i = 0; i < 2000 && g.phase === 'running' && g.enemy?.stage !== 'strike'; i++)
          g.update(1 / 60)
        return g.enemy?.kind
      })
    assert.equal(await seek(), 'stalker')
    await p.mouse.click(576, 360)
    await p.waitForSelector('.card')
    assert.equal(await p.locator('.card').count(), 3)
    const time = await p.evaluate(() => window.nm.game.stats.time)
    await p.waitForTimeout(450)
    await snap(p, 'cards')
    assert.equal(await p.evaluate(() => window.nm.game.stats.time), time)
    await p.keyboard.press('2')
    await p.waitForSelector('#hud')
    assert.equal(await p.evaluate(() => window.nm.game.selected.length), 1)
    assert.equal(await seek(), 'lure')
    await p.waitForFunction(() => window.nm.game.defenses === 3)
    console.log('Level, card pause, keyboard choice, red eyes OK')
    console.log(
      'After unattended play',
      await p.evaluate(() => {
        const g = window.nm.game
        // Repeated red-eye decoys can yield another level even without input.
        for (let i = 0; i < 3600 && g.phase !== 'lost'; i++) {
          if (g.phase === 'cards') g.choose(0)
          g.update(1 / 30)
        }
        return [g.phase, g.stats.time, g.level, g.xp, g.stats.lives]
      }),
    )
    await p.waitForTimeout(500)
    await snap(p, 'loss')
    await p.waitForSelector('#retry')
    assert.equal(await p.evaluate(() => window.nm.game.phase), 'lost')
    await p.click('#retry')
    await p.waitForSelector('#hud')
    await p.evaluate(() => {
      window.nm.game.stats.time = 179.9
    })
    await p.waitForSelector('.won')
    await p.click('#homeBtn')
    await p.waitForSelector('#menu')
    console.log('Defeat, retry, dawn, return to menu OK')

    // Measure the direct stereo effects bus without ambience or previous tails.
    // No browser prototype overrides or production-only instrumentation.
    const levels = await p.evaluate(async () => {
      const { sound, game } = window.nm
      const { ctx, bus } = sound
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      const splitter = ctx.createChannelSplitter(2)
      const meters = [0, 1].map((side) => {
        const meter = ctx.createAnalyser()
        meter.fftSize = 2048
        splitter.connect(meter, side)
        return meter
      })
      const signal = new Float32Array(2048)
      bus.effects.connect(splitter)
      await wait(3800)
      const results = {}
      try {
        for (const [name, roll, duration] of [
          ['breath', 0.46, 2000],
          ['scrape', 0.32, 1100],
          ['rattle', null, 1200],
          ['ambush', null, 1400],
        ]) {
          if (roll === null) sound.play(name, 1)
          else {
            const bg = game.background
            bg.until = 0
            bg.update(
              0.02,
              0,
              () => roll,
              (cue, side) => sound.play(cue, side),
            )
            if ((name === 'breath' ? bg.silhouetteTime : bg.doorTime) !== 0)
              throw Error('Missing event ' + name)
          }
          const end = ctx.currentTime + duration / 1000
          const timeout = performance.now() + 10000
          const peak = [0, 0]
          while (ctx.currentTime < end) {
            if (performance.now() > timeout) throw Error('Audio clock stalled during ' + name)
            for (let channel = 0; channel < 2; channel++) {
              meters[channel].getFloatTimeDomainData(signal)
              for (const sample of signal) peak[channel] = Math.max(peak[channel], Math.abs(sample))
            }
            await wait(20)
          }
          results[name] = peak
        }
      } finally {
        bus.effects.disconnect(splitter)
        splitter.disconnect()
      }
      return results
    })
    console.log('Stereo event peaks', levels)
    for (const [cue, peak] of Object.entries(levels)) {
      assert.ok(
        peak.every((value) => value > 0.0001),
        cue + ' missing audio on one or both channels',
      )
    }
  }
  await p.close()
  const mobile = await open(393, 852, true)
  await snap(mobile, 'small')
  await mobile.tap('#start')
  await mobile.waitForSelector('#hud')
  await mobile.waitForTimeout(520)
  await snap(mobile, 'smallscreen')
  await mobile.tap('#fire')
  await mobile.waitForFunction(() => document.querySelector('#pct').textContent !== '100%')
  await mobile.tap('#pause')
  await mobile.tap('#pauseSettings')
  await mobile.tap('#okay')
  await mobile.tap('#resume')
  await mobile.waitForSelector('#hud')
  console.log('Mobile controls OK')
  await mobile.close()
} finally {
  await browser.close()
  console.log('Browser errors/warnings:', errors)
}
assert.deepEqual(errors, [])
