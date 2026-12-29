import { deal, initialStats, type Card } from './cards.ts'
import { Background, spawn, type Encounter, type Signal } from './events.ts'

export type Phase = 'menu' | 'running' | 'paused' | 'cards' | 'lost' | 'won'
export const duration = 180
export function clock(seconds: number) {
  const min = Math.min(360, Math.floor(seconds * 2))
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0')
}

export class Game {
  phase: Phase = 'menu'
  stats = initialStats()
  background = new Background()
  enemy: Encounter | null = null
  offers: Card[] = []
  selected: Card[] = []
  level = 1
  xp = 0
  earned = 0
  defenses = 0
  ideal = 0
  attacks = 0
  wait = 3.1
  cooldown = 0
  flash = 0
  beat = 0
  tension = 0.06
  toast = ''
  toastTime = 0
  reason = ''
  private rng: () => number
  private sound: Signal
  constructor(sound: Signal = () => {}, random = Math.random) {
    this.sound = sound
    this.rng = random
  }
  get goal() {
    return 50 + (this.level - 1) * 15
  }
  get danger() {
    return this.stats.time / duration
  }
  get ready() {
    return this.cooldown <= 0 && this.stats.power >= this.stats.cost
  }
  get remaining() {
    const e = this.enemy
    return e?.stage === 'strike' ? Math.max(0, 1 - e.elapsed / e.window) : 1
  }
  notice(text: string, duration = 1.6) {
    this.toast = text
    this.toastTime = duration
  }
  start() {
    Object.assign(this, new Game(this.sound, this.rng))
    this.phase = 'running'
  }
  pause() {
    if (this.phase === 'running') this.phase = 'paused'
    else if (this.phase === 'paused') this.phase = 'running'
  }
  fire() {
    if (this.phase !== 'running') return
    const e = this.enemy
    if (e?.stage === 'leap' || e?.stage === 'recoil') return
    if (!this.ready) {
      this.notice(this.cooldown > 0 ? 'Ładowanie…' : 'Brak energii', 0.7)
      return
    }
    const s = this.stats
    this.sound('click')
    s.power -= s.cost
    this.cooldown = s.delay
    this.flash = 0.62
    if (!e || e.stage !== 'strike') {
      this.notice(e ? 'Za wcześnie' : 'Pusta alejka', 1)
      return
    }
    if (e.kind === 'lure') {
      this.hit(e, 'Zwabiłeś coś z ciemności.')
      return
    }
    const ideal = e.elapsed <= s.perfect
    if (ideal) {
      s.power += Math.min(s.refund, s.cost)
      this.ideal++
    }
    this.sound('repel', e.side * 0.26)
    this.reward(e, ideal ? 35 : 25, ideal ? 'Idealny błysk' : 'Odparcie')
  }
  private reward(e: Encounter, value: number, message: string) {
    e.stage = 'recoil'
    e.elapsed = 0
    this.defenses++
    const points = Math.round(value * this.stats.multiplier)
    this.earned += points
    this.xp += points
    this.notice(message + '   +' + points + ' EXP')
  }
  private hit(e: Encounter, reason: string) {
    this.reason = reason
    this.stats.lives--
    this.flash = 0
    e.stage = 'leap'
    e.elapsed = 0
    this.toastTime = 0
    this.sound(e.kind === 'widow' || e.kind === 'lure' ? 'ambush' : 'scare', e.side)
  }
  private finishEncounter(damage: boolean) {
    this.enemy = null
    this.wait = 2.7 + this.rng() * 3.7 - this.danger * 1.65
    if (damage) {
      if (this.stats.lives <= 0) this.phase = 'lost'
      else {
        this.notice('−1 życie', 1.8)
        this.stats.power = Math.min(100, this.stats.power + 10)
      }
    } else if (this.xp >= this.goal) {
      this.xp -= this.goal
      this.level++
      this.offers = deal(this.stats, this.rng)
      this.phase = 'cards'
      this.sound('reward')
    }
  }
  choose(index: number) {
    const c = this.offers[index]
    if (this.phase !== 'cards' || !c) return
    c.use(this.stats)
    this.selected.push(c)
    this.offers = []
    this.phase = 'running'
    this.notice(c.name)
    this.sound('select')
    this.checkDawn()
  }
  private checkDawn() {
    if (this.stats.time >= duration) {
      this.stats.time = duration
      this.phase = 'won'
      this.enemy = null
      this.sound('dawn')
    }
  }
  update(dt: number) {
    if (this.phase !== 'running' || dt <= 0) return
    const e = this.enemy
    if (e?.stage === 'leap') {
      e.elapsed += dt
      if (e.elapsed >= 1.12) this.finishEncounter(true)
      return
    }
    this.stats.time += dt
    this.checkDawn()
    if (this.phase !== 'running') return
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.flash = Math.max(0, this.flash - dt)
    this.toastTime = Math.max(0, this.toastTime - dt)
    this.stats.power = Math.min(100, this.stats.power + dt * this.stats.regen)
    this.background.update(dt, this.danger, this.rng, this.sound)
    const target =
      e?.stage === 'strike'
        ? 1
        : e?.stage === 'approach'
          ? 0.34 + (0.56 * e.elapsed) / e.approach
          : 0.08 + this.danger * 0.22
    this.tension += (target - this.tension) * (1 - Math.exp(-dt * 3))
    this.beat -= dt
    if (this.beat <= 0) {
      this.beat = 1.12 - this.tension * 0.71
      if (this.tension > 0.3) this.sound('heart')
    }
    if (!e) {
      this.wait -= dt
      if (this.wait <= 0) {
        this.enemy = spawn(this.attacks++, this.danger, this.stats.grace, this.rng)
        this.background.flicker = 0.63
        this.sound(this.enemy.kind === 'widow' ? 'rattle' : 'crack', this.enemy.side)
      }
      return
    }
    e.elapsed += dt
    if (e.stage === 'recoil') {
      if (e.elapsed > 0.85) this.finishEncounter(false)
    } else if (e.stage === 'approach') {
      if (e.elapsed >= e.nextStep) {
        e.nextStep += e.kind === 'crawler' ? 0.41 : e.kind === 'widow' ? 1.25 : 0.8
        this.sound(e.kind === 'widow' ? 'scrape' : 'step', e.side * (1 - e.elapsed / e.approach))
      }
      if (e.elapsed >= e.approach) {
        e.elapsed = 0
        e.stage = 'strike'
        this.sound('growl', e.side * 0.12)
      }
    } else if (e.elapsed >= e.window) {
      if (e.kind === 'lure') this.reward(e, 30, 'Unik')
      else
        this.hit(e, this.stats.power < this.stats.cost ? 'Latarka zgasła.' : 'Nie dotrwałeś do świtu.')
    }
  }
}
