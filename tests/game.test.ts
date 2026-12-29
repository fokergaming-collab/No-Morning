import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, clock, duration } from '../src/game.ts'
import { deal, deck, initialStats } from '../src/cards.ts'
import { Background, spawn, type Cue } from '../src/events.ts'

// Keep every run reproducible, including background distractions.
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function shift(seed = 15) {
  const cues: Cue[] = []
  const game = new Game((cue) => cues.push(cue), random(seed))
  game.start()
  return { game, cues }
}

function until(game: Game, done: () => boolean, timeout = 20) {
  for (let frame = 0; frame < timeout * 60; frame++) {
    if (done()) return
    game.update(1 / 60)
  }
  assert.fail('Timed out in ' + game.phase + ' / ' + game.enemy?.stage)
}

function card(icon: string) {
  const result = deck.find((c) => c.icon === icon)
  assert.ok(result, 'Missing card ' + icon)
  return result
}

test('a shift runs from midnight to 06:00, with two game minutes per second', () => {
  assert.deepEqual([0, 0.49, 0.5, 30, duration - 0.01, duration, duration + 12].map(clock), [
    '00:00',
    '00:00',
    '00:01',
    '01:00',
    '05:59',
    '06:00',
    '06:00',
  ])
})

test('menu, pause and nonpositive frame times cannot advance or consume a flash', () => {
  const game = new Game()
  game.fire()
  game.update(5)
  assert.deepEqual(game.stats, initialStats())
  game.start()
  until(game, () => game.enemy?.stage === 'approach')
  game.fire()
  assert.match(game.toast, /wcześnie/)
  assert.equal(game.xp, 0)
  game.pause()
  const frozen = JSON.stringify(game)
  game.fire()
  game.update(30)
  game.choose(0)
  assert.equal(JSON.stringify(game), frozen)
  game.pause()
  const resumed = JSON.stringify(game)
  game.update(0)
  game.update(-1)
  assert.equal(JSON.stringify(game), resumed)
  game.update(0.1)
  assert.notEqual(JSON.stringify(game), resumed)
})

test('a flash costs one charge, has a cooldown and cannot overdraw the battery', () => {
  const { game, cues } = shift()
  const s = game.stats
  s.power = s.cost
  game.fire()
  assert.equal(s.power, 0)
  assert.equal(game.cooldown, s.delay)
  assert.ok(game.flash > 0)
  game.fire()
  game.update(s.delay)
  assert.equal(game.flash, 0)
  assert.equal(game.cooldown, 0)
  assert.equal(game.ready, false)
  game.fire()
  assert.equal(s.power, s.delay * s.regen)
  assert.equal(cues.filter((c) => c === 'click').length, 1)
  s.power = 100
  game.update(0.2)
  assert.equal(s.power, 100)
  assert.equal(game.ready, true)
})

test('perfect and ordinary strikes grant different XP and one reward per monster', () => {
  const { game, cues } = shift()
  until(game, () => game.enemy?.stage === 'strike')
  const s = game.stats
  game.fire()
  assert.equal(s.power, 100 - s.cost + s.refund)
  assert.equal(game.enemy?.stage, 'recoil')
  game.fire()
  assert.deepEqual([game.earned, game.xp, game.defenses, game.ideal], [35, 35, 1, 1])
  until(game, () => game.enemy?.stage === 'strike')
  game.update(s.perfect + 0.1)
  assert.ok(game.remaining > 0 && game.remaining < 1)
  const before = s.power
  game.fire()
  assert.equal(s.power, before - s.cost)
  assert.deepEqual([game.earned, game.xp, game.defenses, game.ideal], [60, 60, 2, 1])
  assert.equal(cues.filter((c) => c === 'repel').length, 2)
  until(game, () => game.phase === 'cards')
  assert.equal(game.level, 2)
  assert.equal(game.xp, 10)
  assert.equal(game.goal, 65)
  assert.equal(cues.filter((c) => c === 'reward').length, 1)

  const frozen = JSON.stringify(game)
  game.update(35)
  game.pause()
  game.fire()
  game.choose(-1)
  game.choose(3)
  assert.equal(JSON.stringify(game), frozen)
  const pick = game.offers[1]
  const expected = { ...s }
  pick.use(expected)
  game.choose(1)
  game.choose(2)
  assert.equal(game.phase, 'running')
  assert.deepEqual(game.stats, expected)
  assert.deepEqual(game.selected, [pick])
  assert.equal(game.offers.length, 0)
})

test('red eyes reward waiting, but light triggers immediate damage without XP', () => {
  for (const fire of [true, false]) {
    const { game, cues } = shift()
    game.enemy = spawn(2, 0, 0, random(8))
    assert.equal(game.enemy.kind, 'lure')
    until(game, () => game.enemy?.stage === 'strike')
    if (fire) {
      game.fire()
      assert.equal(game.enemy.stage, 'leap')
      game.fire()
    }
    until(game, () => game.enemy === null)
    assert.equal(game.stats.lives, fire ? 1 : 2)
    assert.equal(game.earned, fire ? 0 : 30)
    assert.equal(game.defenses, fire ? 0 : 1)
    assert.equal(cues.filter((c) => c === 'ambush').length, fire ? 1 : 0)
    assert.ok(!cues.includes('scare'))
  }
})

test('the first five encounters teach each type, danger shortens both reaction phases', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => spawn(i, 0, 0, random(i)).kind),
    ['stalker', 'stalker', 'lure', 'crawler', 'widow'],
  )
  for (const roll of [0.1, 0.4, 0.6, 0.9]) {
    const early = spawn(8, 0, 0, () => roll)
    const late = spawn(8, 1, 0, () => roll)
    const improved = spawn(8, 1, 0.4, () => roll)
    assert.ok(late.approach < early.approach && late.approach > 0)
    assert.ok(late.window < early.window && late.window > 0)
    assert.equal(improved.window, late.window + 0.4)
  }
})

test('widow rattles, scrapes, then lunges from the same side if the flash is late', () => {
  for (const roll of [0.17, 0.81]) {
    const calls: Array<[Cue, number?]> = []
    const game = new Game(
      (name, side) => calls.push([name, side]),
      () => roll,
    )
    game.start()
    game.attacks = 4
    game.background.until = 90
    game.stats.lives = 1
    until(game, () => game.enemy?.stage === 'strike')
    assert.equal(game.enemy?.kind, 'widow')
    const side = roll < 0.5 ? -1 : 1
    assert.deepEqual(calls[0], ['rattle', side])
    const scrapes = calls.filter(([cue]) => cue === 'scrape').map(([, x]) => x! * side)
    assert.ok(scrapes.length >= 2 && scrapes[0] > scrapes.at(-1)! && scrapes.at(-1)! >= 0)
    assert.equal(calls.at(-1)?.[0], 'growl')
    assert.ok(!calls.some(([cue]) => cue === 'step'))
    until(game, () => game.enemy?.stage === 'leap')
    const time = game.stats.time
    game.fire()
    until(game, () => game.phase === 'lost')
    assert.equal(game.stats.time, time)
    assert.equal(game.earned, 0)
    assert.deepEqual(calls.at(-1), ['ambush', side])
  }
})

test('card deals are unique, cover all rarities and skip capped upgrades', () => {
  const rng = random(463)
  const all = new Set<string>()
  for (const full of [true, false]) {
    const stats = {
      ...initialStats(),
      power: full ? 100 : 10,
      lives: full ? 4 : 1,
      refund: full ? 8 : 1,
    }
    for (let i = 0; i < 200; i++) {
      const cards = deal(stats, rng)
      assert.equal(new Set(cards.map((c) => c.name)).size, 3)
      assert.deepEqual(cards.map((c) => c.rarity).sort(), ['Epicka', 'Rzadka', 'Zwykła'])
      for (const c of cards) {
        all.add(c.name)
        if (full) assert.ok(!['battery', 'heart', 'shield'].includes(c.icon))
      }
    }
  }
  assert.equal(all.size, deck.length)
})

test('stat upgrades stack, refunds never exceed cost and charging caps at 100%', () => {
  const { game } = shift()
  const s = game.stats
  s.power = 15
  for (const icon of [
    'battery',
    'heart',
    'bolt',
    'focus',
    'eye',
    'power',
    'brain',
    'cycle',
    'timer',
  ]) {
    card(icon).use(s)
  }
  const base = initialStats()
  assert.deepEqual(s, {
    ...base,
    power: 50,
    lives: 3,
    delay: base.delay * 0.75,
    perfect: base.perfect + 0.25,
    grace: 0.4,
    cost: base.cost * 0.8,
    multiplier: 1.35,
    regen: base.regen + 0.4,
    time: 8,
  })
  card('shield').use(s)
  card('shield').use(s)
  assert.ok(s.refund > s.cost)
  until(game, () => game.enemy?.stage === 'strike')
  const before = s.power
  game.fire()
  assert.equal(s.power, before)
  assert.equal(game.earned, Math.round(35 * s.multiplier))
  s.power = 80
  card('battery').use(s)
  assert.equal(s.power, 100)
})

test('a card can end the night immediately, without passing 06:00', () => {
  const { game, cues } = shift()
  game.phase = 'cards'
  game.stats.time = duration - 2
  game.stats.power = 93
  game.offers = [card('sun')]
  game.choose(0)
  assert.equal(game.phase, 'won')
  assert.equal(game.stats.time, duration)
  assert.equal(game.stats.power, 100)
  game.fire()
  game.update(20)
  assert.equal(cues.filter((c) => c === 'dawn').length, 1)
})

test('a late widow strike is survivable only with a grace card', () => {
  for (const grace of [false, true]) {
    const { game } = shift()
    game.stats.lives = 1
    game.attacks = 4
    if (grace) card('eye').use(game.stats)
    until(game, () => game.enemy?.stage === 'strike')
    const enemy = game.enemy!
    const normal = enemy.window - game.stats.grace
    game.update(normal + 0.22)
    game.fire()
    until(game, () => !game.enemy)
    assert.equal(game.phase, grace ? 'running' : 'lost')
    assert.equal(game.earned, grace ? 25 : 0)
  }
})

test('a falling can causes one delayed, spatialized impact even across uneven frames', () => {
  const bg = new Background()
  const cues: Array<[Cue, number?]> = []
  const tick = (dt: number) =>
    bg.update(
      dt,
      0,
      () => 0.1,
      (cue, side) => cues.push([cue, side]),
    )
  tick(bg.until)
  tick(0.42)
  assert.deepEqual(cues, [])
  tick(0.07)
  tick(0.18)
  assert.deepEqual(cues, [['can', -1]])
})

test('background events consistently pair the visual effect with the right cue and side', () => {
  for (const [roll, name, side] of [
    [0.3, 'scrape', -0.3],
    [0.47, 'breath', -1],
    [0.51, 'breath', 1],
    [0.62, 'flicker', 1],
    [0.74, 'crack', 1],
    [0.9, 'crack', 1],
    [0.97, 'step', 1],
  ] as const) {
    const bg = new Background()
    const calls: Array<[Cue, number?]> = []
    const tick = (dt: number) =>
      bg.update(
        dt,
        0,
        () => roll,
        (cue, x) => calls.push([cue, x]),
      )
    tick(bg.until)
    assert.deepEqual(calls, [[name, side]])
    if (name === 'scrape') assert.equal(bg.doorTime, 0)
    if (name === 'breath') {
      assert.equal(bg.shadowSide, side)
      assert.equal(bg.silhouetteTime, 0)
    }
    if (name === 'flicker') {
      assert.equal(bg.sparkTime, 0)
      assert.ok(bg.flicker > 0)
    }
    assert.equal(bg.outage > 0, roll === 0.74)
    tick(1.6)
    assert.equal(bg.outage, 0)
    assert.equal(bg.flicker, 0)
    assert.ok(bg.doorTime > 0 && bg.silhouetteTime > 0 && bg.sparkTime > 0)
    assert.equal(calls.length, 1)
  }
})

test('the first can event is guaranteed even when every random roll favours footsteps', () => {
  const { game, cues } = shift()
  game.background = new Background()
  const bg = game.background
  const tick = (dt: number) =>
    bg.update(
      dt,
      0.1,
      () => 0.99,
      (cue) => cues.push(cue),
    )
  tick(bg.until)
  assert.equal(bg.canIndex, 1)
  assert.equal(bg.canSide, 1)
  tick(bg.until)
  assert.deepEqual(cues, ['can', 'step'])
  assert.equal(bg.canIndex, 1)
})

test('an unattended night ends in defeat, then restart clears all progress and keeps sound', () => {
  const { game, cues } = shift()
  until(game, () => game.phase === 'lost', 45)
  assert.equal(game.stats.lives, 0)
  assert.equal(cues.filter((c) => c === 'scare').length, 2)
  const lost = JSON.stringify(game)
  game.update(duration)
  game.fire()
  assert.equal(JSON.stringify(game), lost)
  game.start()
  assert.equal(JSON.stringify(game), JSON.stringify(shift().game))
  game.fire()
  assert.equal(cues.at(-1), 'click')
})

test('perfect play survives complete seeded nights at multiple frame rates', () => {
  for (const fps of [30, 60, 120]) {
    const { game, cues } = shift(700 + fps)
    const faced = new Set<string>()
    for (let i = 0; i < fps * (duration + 1) && game.phase !== 'won'; i++) {
      game.update(1 / fps)
      if (game.phase === 'cards') {
        const best = game.offers.findIndex((c) =>
          ['cycle', 'shield', 'power', 'battery'].includes(c.icon),
        )
        game.choose(best < 0 ? 2 : best)
      }
      if (game.enemy?.stage === 'strike') {
        faced.add(game.enemy.kind)
        if (game.enemy.kind !== 'lure') game.fire()
      }
      assert.ok(game.stats.power >= 0 && game.stats.power <= 100)
    }
    assert.equal(game.phase, 'won')
    assert.equal(game.stats.time, duration)
    assert.ok(game.defenses >= 10)
    assert.equal(game.selected.length, game.level - 1)
    assert.ok(game.selected.length > 2)
    assert.deepEqual([...faced].sort(), ['crawler', 'lure', 'stalker', 'widow'])
    assert.ok(cues.includes('rattle') && cues.includes('scrape'))
    assert.ok(!cues.includes('scare') && !cues.includes('ambush'))
    assert.equal(cues.filter((c) => c === 'reward').length, game.selected.length)
    assert.equal(cues.filter((c) => c === 'select').length, game.selected.length)
    assert.equal(cues.at(-1), 'dawn')
    game.start()
    assert.equal(JSON.stringify(game), JSON.stringify(shift().game))
  }
})
