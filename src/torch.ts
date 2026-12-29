import * as T from 'three'

// Coordinates run from the bezel to the grip. The ring profile and the
// painted markings use the same scale along the barrel.
const profile = [
  [0, 0.17],
  [0.002, 0.18],
  [0.007, 0.184],
  [0.026, 0.184],
  [0.029, 0.18],
  [0.032, 0.173],
  [0.035, 0.173],
  [0.039, 0.182],
  [0.043, 0.184],
  [0.074, 0.184],
  [0.078, 0.174],
  [0.081, 0.173],
  [0.085, 0.18],
  [0.184, 0.18],
  [0.191, 0.176],
  [0.194, 0.169],
  [0.199, 0.169],
  [0.203, 0.172],
  [0.217, 0.172],
  [0.221, 0.164],
  [0.226, 0.149],
  // Cooling fins
  ...[0, 1, 2, 3].flatMap((i) => {
    const x = 0.231 + 0.031 * i,
      r = 0.169 - i * 0.013
    return [
      [x, r - 0.031],
      [x, r - 0.004],
      [x + 0.004, r],
      [x + 0.014, r],
      [x + 0.018, r - 0.004],
      [x + 0.018, r - 0.031],
    ]
  }),
  [0.356, 0.104],
  [0.365, 0.11],
  [0.374, 0.11],
  [0.379, 0.106],
  [0.383, 0.1],
  [0.391, 0.1],
  [0.396, 0.112],
  [0.403, 0.114],
  [0.619, 0.114],
  [0.623, 0.11],
  [0.626, 0.102],
  [0.638, 0.102],
  [0.642, 0.112],
  [0.652, 0.112],
  [0.658, 0.109],
  [0.665, 0.101],
  [0.677, 0.101],
  [0.679, 0.103],
  [1.32, 0.103],
]

function barrel() {
  const positions: number[] = [],
    normals: number[] = [],
    coords: number[] = []
  const index: number[] = []
  const slices = 64
  for (let i = 1; i < profile.length; i++) {
    const [x0, r0] = profile[i - 1],
      [x1, r1] = profile[i]
    const dx = x1 - x0,
      dr = r1 - r0
    const length = Math.hypot(dx, dr)
    const base = positions.length / 3
    for (let j = 0; j <= slices; j++) {
      const v = j / slices,
        angle = (v - 0.5) * Math.PI * 2
      const y = Math.sin(angle),
        z = Math.cos(angle)
      for (const [x, r] of [profile[i - 1], profile[i]]) {
        positions.push(x, r * y, r * z)
        normals.push(-dr / length, (y * dx) / length, (z * dx) / length)
        coords.push(x / 1.5, v)
      }
      if (j < slices) {
        const k = base + j * 2
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  g.setIndex(index)
  return g
}

function finish() {
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 1024
  const g = c.getContext('2d')!
  const stripe = (x: number, w: number, color: string) => {
    g.fillStyle = color
    g.fillRect(x * 1024, 0, w * 1024, 1024)
  }
  stripe(0, 1.5, '#333638')
  stripe(0, 0.08, '#191c1e')
  stripe(0.625, 0.013, '#531a11')
  stripe(0.382, 0.01, '#0c1112')
  stripe(0.191, 0.01, '#121517')
  stripe(0.23, 0.128, '#161b1f')
  for (let i = 0; i < 4; i++) stripe(0.231 + i * 0.031, 0.018, '#43494b')
  for (let i = 0; i < 4; i++) stripe(0.438 + i * 0.009, 0.004, '#171b1b')
  // The head and grip have different knurl pitches.
  for (const [x, w, pitch] of [
    [43, 33, 14],
    [695, 835, 13],
  ]) {
    g.save()
    g.beginPath()
    g.rect(x, 0, w, 1024)
    g.clip()
    g.fillStyle = '#101212'
    g.fillRect(x, 0, w, 1024)
    for (let i = x; i < x + w; i += pitch * 0.7) {
      for (let j = 0; j < 1024 + pitch; j += pitch) {
        g.save()
        g.translate(i, j + (Math.round((i - x) / (pitch * 0.7)) % 2) * pitch * 0.5)
        g.beginPath()
        g.moveTo(-pitch * 0.6, 0)
        g.lineTo(0, -pitch * 0.445)
        g.lineTo(pitch * 0.6, 0)
        g.lineTo(0, pitch * 0.445)
        g.closePath()
        g.fillStyle = '#303335'
        g.fill()
        g.restore()
      }
    }
    g.restore()
  }
  // Worn safety decal on the machined shroud
  g.save()
  g.translate(139, 505)
  g.rotate(-Math.PI / 2)
  g.fillStyle = '#b2934e'
  g.fillRect(-115, -39, 230, 78)
  g.fillStyle = '#191911'
  g.fillRect(-114, -38, 228, 76)
  g.fillStyle = '#d1ae65'
  g.fillRect(-111, -35, 222, 38)
  g.fillStyle = '#171715'
  g.font = 'bold 34px Arial'
  g.fillText('⚠  CAUTION', -103, -5, 201)
  g.fillStyle = '#c9c4a4'
  g.font = 'bold 19px Arial'
  g.fillText('HIGH INTENSITY LED', -104, 26, 204)
  g.restore()
  // Bare metal at the seams. Dither its coverage so the edges don't
  // resolve into perfect parallel pinstripes.
  let state = 4622
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  for (const t of [
    0.006, 0.026, 0.041, 0.074, 0.086, 0.184, 0.216, 0.233, 0.264, 0.295, 0.326, 0.365, 0.4, 0.621,
    0.643, 0.655,
  ]) {
    for (let j = 0; j < 600; j++) {
      g.fillStyle = 'rgba(177,168,152,' + random() * 0.44 + ')'
      g.fillRect(1024 * t + random() * 4 - 2, random() * 1024, random() * 3, random() * 12)
    }
  }
  for (let i = 0; i < 1000; i++) {
    const x = random() * 900,
      y = random() * 1024
    g.strokeStyle = random() < 0.5 ? '#07080988' : '#bbb49c55'
    g.lineWidth = 0.3 + random()
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + random() * 30 - 15, y + random() * 60 - 30)
    g.stroke()
  }
  const pixels = g.getImageData(0, 0, c.width, c.height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (random() - 0.5) * 24
    for (let n = 0; n < 3; n++) pixels.data[i + n] += noise
  }
  g.putImageData(pixels, 0, 0)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export class Torch {
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(30, 1, 0.05, 8)
  private prop = new T.Group()
  private button = new T.Mesh(
    new T.CylinderGeometry(0.047, 0.054, 0.014, 32),
    new T.MeshStandardMaterial({ color: 0xb42318, roughness: 0.65 }),
  )
  private diode = new T.MeshBasicMaterial()
  private bounce = new T.DirectionalLight(0xffefd6, 0)
  private rim = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  private axis = new T.Vector3()
  private up = new T.Vector3()
  private normal = new T.Vector3()
  private basis = new T.Matrix4()

  constructor() {
    const paint = finish()
    const body = new T.Mesh(
      barrel(),
      new T.MeshStandardMaterial({
        map: paint,
        bumpMap: paint,
        bumpScale: 0.00075,
        metalness: 0.39,
        roughness: 0.39,
      }),
    )
    this.prop.add(body)
    const steel = new T.MeshStandardMaterial({ color: 0x66696b, metalness: 0.48, roughness: 0.28 })
    const black = new T.MeshStandardMaterial({ color: 0x141719, roughness: 0.55 })
    const ring = new T.Mesh(new T.TorusGeometry(0.181, 0.004, 6, 64), this.rim)
    ring.rotation.y = Math.PI / 2
    ring.position.x = 0.002
    this.prop.add(ring)
    const pad = new T.Group()
    pad.rotation.x = -0.35
    this.prop.add(pad)
    const disc = (x: number, z: number, r: number, h: number, m: T.Material) => {
      const mesh = new T.Mesh(new T.CylinderGeometry(r * 0.96, r, h, 32), m)
      mesh.rotation.x = Math.PI / 2
      mesh.position.set(x, 0, z)
      pad.add(mesh)
      return mesh
    }
    disc(0.545, 0.105, 0.076, 0.031, black)
    disc(0.545, 0.122, 0.069, 0.009, steel)
    disc(0.545, 0.128, 0.062, 0.007, black)
    this.button.rotation.x = Math.PI / 2
    this.button.position.x = 0.545
    pad.add(this.button)
    const engraving = new T.MeshStandardMaterial({ color: 0x481311 })
    const mark = new T.Mesh(new T.TorusGeometry(0.024, 0.0028, 5, 28, 0.8 * 2 * Math.PI), engraving)
    mark.rotation.x = -Math.PI / 2
    mark.rotation.z = Math.PI * 1.2
    mark.position.y = 0.007
    this.button.add(mark)
    const bar = new T.Mesh(new T.BoxGeometry(0.024, 0.001, 0.005), engraving)
    bar.position.set(-0.018, 0.007, 0)
    this.button.add(bar)
    disc(0.422, 0.113, 0.018, 0.012, black)
    disc(0.422, 0.12, 0.011, 0.004, this.diode)

    this.scene.add(this.prop, new T.HemisphereLight(0xbde7e2, 0x443630, 0.63))
    const key = new T.DirectionalLight(0xbcfcf0, 2.4)
    key.position.set(-2, 4, -2)
    const red = new T.DirectionalLight(0xff392b, 2.5)
    red.position.set(3, 1, -1)
    this.bounce.position.set(-3, 4, 1)
    this.scene.add(key, red, this.bounce)
  }

  draw(
    renderer: T.WebGLRenderer,
    aspect: number,
    time: number,
    flash: number,
    battery: number,
    visibleAmount: number,
  ) {
    if (visibleAmount <= 0) return
    if (aspect !== this.camera.aspect) {
      this.camera.aspect = aspect
      this.camera.updateProjectionMatrix()
    }
    const s = T.MathUtils.clamp(Math.sqrt(aspect / 1.6), 0.5, 1.05)
    // Keep the bezel above the thumb control on tall displays. Lower it
    // smoothly as the viewport widens and the button moves to the centre.
    const lift = 0.18 * (1 - T.MathUtils.smoothstep(aspect, 0.62, 1.05))
    this.prop.scale.setScalar(s)
    const breath = Math.sin(time * 1.79) * 0.009 + Math.cos(time * 3.1) * 0.003
    this.prop.position.set(
      0.485 * aspect + s * 0.009 * Math.cos(time * 0.91),
      -1 + lift * visibleAmount + s * (0.37 + breath - 0.025 * flash - 0.7 * (1 - visibleAmount)),
      -3.732 + 0.045 * flash,
    )
    this.axis.set(0.43 * Math.min(1, aspect / 1.5), -0.315 + breath, 0.86).normalize()
    this.up.crossVectors(this.axis, this.prop.position).normalize()
    this.normal.crossVectors(this.axis, this.up)
    this.prop.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.axis, this.up, this.normal))
    this.button.position.z = 0.14 - 0.009 * flash
    this.diode.color.setHex(battery > 20 ? 0x7affbb : battery > 0 ? 0xff5442 : 0x390e08)
    this.bounce.intensity = flash * 4
    this.rim.opacity = flash * 0.9
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
    renderer.autoClear = clear
  }
}
