import * as T from 'three'

const radius = 0.052,
  lip = 1.653,
  top = 1.18
const impact = 0.43,
  slide = 0.058,
  gravity = 9.81
const up = new T.Vector3(0, 1, 0),
  forward = new T.Vector3(0, 0, 1)

// A single strip wraps around the can. Its upper band also contains
// the aluminum lid and pull-tab, mapped onto the recessed end cap.
function soda() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = '#be170e'
  g.fillRect(0, 0, 1024, 1024)
  g.fillStyle = '#c9ccc4'
  g.fillRect(0, 0, 1024, 344)
  g.fillRect(0, 951, 1024, 73)
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? '#55514b' : '#f8f6dd'
    g.fillRect(0, 292 + i * 7, 1024, 4)
    g.fillRect(0, 967 + i * 7, 1024, 4)
  }
  g.fillStyle = '#403323'
  g.beginPath()
  g.ellipse(142, 92, 45, 38, 0, 0, 2 * Math.PI)
  g.fill()
  g.lineWidth = 9
  g.strokeStyle = '#7d7a6d'
  g.beginPath()
  g.ellipse(140, 138, 121, 119, 0, 0, 2 * Math.PI)
  g.stroke()
  g.strokeStyle = '#fbfffa'
  g.beginPath()
  g.ellipse(142, 145, 30, 51, 0, 0, 2 * Math.PI)
  g.stroke()
  for (let i = 0; i < 2; i++) {
    g.save()
    g.translate(256 + i * 512, 654)
    g.rotate(-0.16)
    g.fillStyle = '#f4bf4a'
    g.fillRect(-320, 89, 640, 18)
    g.fillStyle = '#fff9cd'
    g.fillRect(-320, 117, 640, 9)
    g.textAlign = 'center'
    g.font = '900 italic 202px Georgia'
    g.fillText('Kola', 0, 39, 419)
    g.font = 'bold 32px Arial'
    g.fillText('O R I G I N A L', 0, -128)
    g.fillText('330 ml', 0, 206)
    g.restore()
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const profile = [
    [0, -0.077],
    [0.04, -0.077],
    [0.042, -0.08],
    [0.045, -0.08],
    [radius, -0.066],
    [radius, 0.061],
    [0.043, 0.073],
    [0.045, 0.076],
    [0.045, 0.08],
    [0.04, 0.08],
    [0.04, 0.076],
    [0, 0.076],
  ]
  const geo = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    24,
  )
  // LatheGeometry makes quads even where a ring collapses to a point.
  const raw = geo.index!.array,
    triangles: number[] = []
  const last = profile.length - 1
  for (let i = 0; i < raw.length; i += 3) {
    const a = raw[i] % profile.length,
      b = raw[i + 1] % profile.length
    if (a === b && (a === 0 || a === last)) continue
    triangles.push(raw[i], raw[i + 1], raw[i + 2])
  }
  geo.setIndex(triangles)
  const { uv, position } = geo.attributes
  for (let i = 0; i < uv.count; i++) {
    const ring = i % profile.length
    if (ring > 8) uv.setXY(i, 0.137 + position.getX(i) * 3, 0.864 + position.getZ(i) * 3)
    else uv.setY(i, 0.025 + (0.69 * (position.getY(i) + 0.08)) / 0.16)
  }
  return new T.Mesh(geo, new T.MeshStandardMaterial({ map, metalness: 0.27, roughness: 0.29 }))
}

function contactShadow() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const shade = g.createRadialGradient(32, 32, 1, 32, 32, 32)
  shade.addColorStop(0, '#000000ff')
  shade.addColorStop(0.4, '#000000c0')
  shade.addColorStop(1, '#00000000')
  g.fillStyle = shade
  g.fillRect(0, 0, 64, 64)
  return new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
  )
}

function rebound(t: number) {
  // Successive flights shrink by the restitution ratio. Each one returns
  // exactly to the support plane, independent of render frame rate.
  let span = 0.218
  for (let i = 0; i < 4; i++) {
    if (t < span) return 0.5 * gravity * t * (span - t)
    t -= span
    span *= 0.47
  }
  return 0
}

export class Cans {
  root = new T.Group()
  private last = 0
  private releases = [0, 0]
  private twist = new T.Quaternion()
  private stocked: ReturnType<typeof soda>[] = []
  private rolling: {
    body: ReturnType<typeof soda>
    shadow: ReturnType<typeof contactShadow>
    age: number
    slot: number
    spin: number
  }[] = []

  constructor() {
    const model = soda(),
      shadow = contactShadow()
    for (let i = 0; i < 4; i++) {
      const body = model.clone()
      body.position.set((i < 2 ? -1 : 1) * lip, top, i % 2 ? -5.6 : -3.4)
      body.rotation.y = i < 2 ? 1.07 : -1.07
      this.stocked.push(body)
      this.root.add(body)
    }
    for (let i = 0; i < 6; i++) {
      const body = model.clone()
      const mark = shadow.clone()
      mark.material = shadow.material.clone()
      mark.rotation.x = -Math.PI / 2
      mark.visible = body.visible = false
      this.root.add(body, mark)
      this.rolling.push({ body, shadow: mark, age: 0, slot: 0, spin: 0 })
    }
  }

  update(index: number, time: number, side: number) {
    if (index === 0) {
      if (this.last === 0) return
      this.releases.fill(0)
      for (const slot of this.stocked) {
        slot.visible = true
        slot.position.x = Math.sign(slot.position.x) * lip
      }
      for (const can of this.rolling) can.shadow.visible = can.body.visible = false
      this.last = 0
      return
    }
    if (index !== this.last) {
      // The shortest interval between events is two seconds; the previous
      // cans have already landed. Reuse the oldest after six spills.
      for (const can of this.rolling) if (can.body.visible) can.age = Math.max(2, can.age)
      const rack = side < 0 ? 0 : 1
      const slot = rack * 2 + (this.releases[rack]++ % 2)
      const item = this.rolling[(index - 1) % this.rolling.length]
      item.slot = slot
      item.age = 0
      item.spin = Math.sin(index * 4.85)
      this.last = index
    }
    for (const slot of this.stocked) {
      slot.visible = true
      slot.position.x = Math.sign(slot.position.x) * lip
    }
    for (let i = 0; i < this.rolling.length; i++) {
      const can = this.rolling[i]
      if (i === (index - 1) % this.rolling.length) can.age = time
      else if (!can.body.visible) continue
      const { slot, body, shadow, age: t, spin } = can
      const s = slot < 2 ? -1 : 1,
        stock = this.stocked[slot]
      // Reveal the next tin behind the one knocked off the shelf.
      if (t < 1.6) {
        stock.visible = t > 0.12
        stock.position.x = s * (lip + 0.135 * (1 - T.MathUtils.smoothstep(t, 0.5, 1.6)))
      }
      const flight = Math.max(0, Math.min(t, impact) - slide)
      const drop = impact - slide,
        speed = (top - radius) / drop - 0.5 * gravity * drop
      const airtime = Math.min(t, impact)
      const elapsed = Math.max(0, t - impact)
      const y =
        t < impact
          ? top - speed * flight - 0.5 * gravity * flight * flight
          : radius + rebound(elapsed)
      const angle = 0.13 + spin * 0.32
      const rate = 1.28 + spin * 0.43
      const roll = Math.min(elapsed, 1.46)
      const travel = rate * (roll - (roll * roll) / 2.92)
      const dist = 0.105 * Math.min(t / slide, 1) + airtime * 0.83 + travel
      body.visible = true
      body.position.set(
        s * (lip - dist * Math.cos(angle)),
        y,
        stock.position.z + dist * Math.sin(angle),
      )
      const tipped = T.MathUtils.smoothstep(t, slide, impact)
      const yaw = s * (Math.PI / 2 + angle) * tipped
      body.quaternion.setFromAxisAngle(up, yaw)
      body.quaternion.multiply(this.twist.setFromAxisAngle(forward, (s * tipped * Math.PI) / 2))
      body.quaternion.multiply(
        this.twist.setFromAxisAngle(up, s * (travel / radius - 1.07 + spin * tipped)),
      )
      shadow.visible = true
      shadow.position.set(body.position.x, 0.002, body.position.z)
      shadow.rotation.z = s * angle
      shadow.scale.set(0.185 + 0.26 * y, 0.321 + 0.11 * y, 1)
      shadow.material.opacity = 0.93 / (1 + 8 * (y - radius))
    }
  }
}
