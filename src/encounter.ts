import { Group, MathUtils, Vector3 } from 'three'
import type { Texture } from 'three'
import type { Encounter as Attack, Kind } from './events.ts'
import type { Game } from './game.ts'
import { Creature } from './monster.ts'

const { smoothstep: ease, lerp: mix } = MathUtils
const { sin, cos, PI } = Math

// Distances to the chair at the opening and end of the reaction window.
// Pace is travel in metres per second for one unscaled walk cycle.
const paths: Record<Kind, { near: number; reach: number; pace: number; impact: number }> = {
  stalker: { near: 3.6, reach: 2.67, pace: 1.58, impact: 0.27 },
  crawler: { near: 3.35, reach: 2.62, pace: 3.12, impact: 0.24 },
  lure: { near: 3.5, reach: 2.91, pace: 1.06, impact: 0.265 },
  widow: { near: 3.46, reach: 2.73, pace: 2.17, impact: 0.285 },
}

export class Encounter {
  readonly root = new Group()
  /** Ground contact in world XZ, followed by its strength. */
  readonly shadow = new Vector3()
  private readonly actor: Creature
  private last: Attack | null = null
  private strike = 0

  constructor(face: Texture, widow: Texture) {
    this.actor = new Creature(face, widow)
    this.root.add(this.actor.root)
    this.root.visible = false
  }

  update(g: Game, t: number, reduced: boolean) {
    const e = g.enemy
    this.root.visible = !!e
    if (!e) {
      this.last = null
      this.shadow.set(0, 0, 0)
      return 0
    }

    const { kind, stage, side, elapsed } = e
    const path = paths[kind]
    // Preserve the actual position occupied when a player interrupted
    // a strike. The game resets elapsed on both successful and failed input.
    if (this.last !== e) {
      this.strike = stage === 'leap' || stage === 'recoil' ? 1 : 0
      this.last = e
    }
    if (stage === 'approach') this.strike = 0
    if (stage === 'strike') this.strike = 1 - g.remaining

    const p = stage === 'approach' ? Math.min(1, elapsed / e.approach) : 1
    const strike = this.strike
    const leap = stage === 'leap' ? ease(elapsed, 0, path.impact) : 0
    const burn = stage === 'recoil' ? Math.min(1, elapsed / 0.85) : 0
    const widow = kind === 'widow'
    const low = kind === 'crawler'
    const lure = kind === 'lure'

    // Round the rear corner before surging down the unobstructed aisle.
    // The widow unfurls above the aisle instead of crossing the shelf ends.
    const enter = ease(p, 0, low ? 0.23 : 0.29)
    const advance = Math.max(0, low ? (p - 0.125) / 0.875 : (p - 0.15) / 0.85)
    const walk = low
      ? 0.63 * advance + 0.37 * ease(advance, 0.43, 0.88)
      : widow
        ? 0.45 * advance + 0.55 * ease(advance, 0.21, 0.98)
        : lure
          ? 0.38 * advance + 0.39 * ease(advance, 0, 0.31) + 0.23 * ease(advance, 0.64, 1)
          : 0.43 * advance + 0.57 * advance ** 1.65
    const rush = lure ? ease(strike, 0.32, 1) : 0.18 * strike + 0.82 * strike ** 2.2
    const rear = widow ? 10.71 : 11.3
    const distance = rear - (rear - path.near) * walk - (path.near - path.reach) * rush
    const weave = sin(PI * walk) * (low ? 0.42 * cos(walk * 8) : lure ? -0.22 : 0.11)
    const emerge = widow ? 0.21 : 2.33
    let x = side * (emerge * (1 - enter) + weave)
    let z = -distance
    const crossing = 1 - ease(enter, low ? 0.58 : 0.4, 1)
    let yaw = -side * ((widow ? 0.085 : PI / 2) * crossing + 0.28 * weave)
    // Narrow the crawler's wide stance while it squeezes behind the shelf.
    this.actor.root.scale.x = low ? 0.65 + 0.35 * ease(p, 0.2, 0.34) : 1
    let y = widow ? 1.18 * (1 - ease(p, 0, 0.37)) : 0

    // A surviving lure slinks away. A blinded intruder first recoils,
    // then bolts backwards and vanishes beyond the end of the display.
    if (burn > 0) {
      const retreat = lure ? ease(burn, 0.06, 0.89) : ease(burn ** 0.72, 0, 0.98)
      z = mix(z, -rear, retreat)
      x = side * (widow ? 0 : 2.48 * ease(burn, 0.72, 1))
      yaw += side * (lure ? 2.81 : 0.41) * ease(burn, 0, 0.64)
      if (widow) y += 1.9 * ease(burn, 0.15, 1)
      if (!reduced && !widow && !lure) y += 0.11 * sin(PI * burn)
    }
    const arc = reduced ? 0 : sin(PI * leap)
    x += arc * side * (widow ? 0.106 : low ? -0.077 : 0.043)
    y += arc * (low ? 0.19 : widow ? -0.087 : 0)
    yaw += side * arc * (lure ? 0.31 : -0.08)
    this.root.position.set(x, y, mix(z, -0.75, leap))
    this.root.rotation.y = yaw

    // Weight the gait by travelled distance. This keeps feet moving during
    // a rush and permits a slow breath when the creature is standing still.
    const travel = rear - distance + 1.48 * enter
    const poseTime = t * (reduced ? 0.24 : 0.39) + (travel * 0.61) / path.pace
    const impact = stage === 'leap' ? elapsed * (reduced ? 0.12 : 0.68) : 0
    this.actor.pose(
      poseTime + impact + burn * 0.68,
      p,
      kind,
      stage === 'strike' || stage === 'leap',
      leap,
      lure ? burn ** 2 : burn,
    )
    const strength = (widow ? 0.16 : 1) * enter * (1 - leap) * (1 - ease(burn, 0.25, 0.8))
    this.shadow.set(x, this.root.position.z, strength)
    return leap
  }
}
