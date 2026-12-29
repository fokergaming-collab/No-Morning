export type Kind = 'stalker' | 'crawler' | 'lure' | 'widow'
export type Cue =
  | 'crack'
  | 'step'
  | 'click'
  | 'repel'
  | 'scare'
  | 'can'
  | 'flicker'
  | 'growl'
  | 'reward'
  | 'heart'
  | 'select'
  | 'dawn'
  | 'rattle'
  | 'breath'
  | 'scrape'
  | 'ambush'
export type Signal = (sound: Cue, side?: number) => void
export type Encounter = {
  kind: Kind
  side: number
  elapsed: number
  approach: number
  window: number
  stage: 'approach' | 'strike' | 'recoil' | 'leap'
  nextStep: number
}

// Intro encounters teach the tells. Later shifts mix speeds, sides and feints.
export function spawn(index: number, danger: number, grace: number, rand: () => number): Encounter {
  const roll = rand()
  const kind =
    index < 2
      ? 'stalker'
      : index === 2
        ? 'lure'
        : index === 3
          ? 'crawler'
          : index === 4
            ? 'widow'
            : roll < 0.24
              ? 'lure'
              : roll < 0.48
                ? 'crawler'
                : roll < 0.72
                  ? 'widow'
                  : 'stalker'
  return {
    kind,
    side: rand() < 0.5 ? -1 : 1,
    elapsed: 0,
    stage: 'approach',
    nextStep: 0,
    approach:
      (kind === 'crawler' ? 2.15 : kind === 'widow' ? 3.55 : 3.85) + rand() * 1.25 - danger * 0.95,
    window:
      (index === 0 ? 3.2 : kind === 'lure' ? 2.2 : kind === 'crawler' ? 1.65 : 2.1) -
      danger * 0.88 +
      grace,
  }
}

export class Background {
  until = 1.8
  flicker = 0
  outage = 0
  canTime = 5
  canIndex = 0
  doorTime = 8
  silhouetteTime = 8
  shadowSide = -1
  sparkTime = 2
  canSide = 1
  update(dt: number, danger: number, random: () => number, sound: Signal) {
    this.flicker = Math.max(0, this.flicker - dt)
    this.outage = Math.max(0, this.outage - dt)
    this.doorTime += dt
    this.silhouetteTime += dt
    this.sparkTime += dt
    const old = this.canTime
    this.canTime += dt
    if (old < 0.43 && this.canTime >= 0.43) sound('can', this.canSide)
    this.until -= dt
    if (this.until > 0) return
    this.until = 3 + random() * 5 - danger
    const side = random() < 0.5 ? -1 : 1
    const roll = random()
    if (roll < 0.23 || (this.canIndex === 0 && danger > 0.042)) {
      this.canIndex++
      this.canTime = 0
      this.canSide = side
    } else if (roll < 0.4) {
      this.doorTime = 0
      sound('scrape', -0.3)
    } else if (roll < 0.54) {
      this.shadowSide = side
      this.silhouetteTime = 0
      sound('breath', side)
    } else if (roll < 0.68) {
      this.sparkTime = 0
      this.flicker = 0.8 + random() * 0.6
      sound('flicker', side)
    } else if (roll < 0.83) {
      this.outage = 0.7 + random() * 0.8
      sound('crack', side)
    } else sound(roll < 0.92 ? 'crack' : 'step', side)
  }
}
