import * as T from 'three'

// Each ring goes from the front (+Z) clockwise around the bone.
// Sections are given from the top of the bone downwards, in metres.
type Section = [height: number, width: number, depth: number, x?: number, z?: number]
type Sculpt = (point: T.Vector3, angle: number, row: number) => void
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const { sin, cos, PI, max, abs, sqrt } = Math
const mix = T.MathUtils.lerp
const down = V(0, -1)
const temp = V()
const bell = (value: number, width: number) => Math.exp(-((value / width) ** 2))
const headSize = 0.34

class Surface {
  private positions: number[] = []
  private indices: number[] = []
  private uvs: number[] = []

  add(sections: Section[], sides = 12, sculpt?: Sculpt, face = false) {
    const base = this.positions.length / 3
    sections.forEach(([height, width, depth, x = 0, z = 0], row) => {
      for (let i = 0; i < sides; i++) {
        const angle = (2 * PI * i) / sides
        const point = V(x + sin(angle) * width, height, z + cos(angle) * depth)
        sculpt?.(point, angle, row)
        this.positions.push(point.x, point.y, point.z)
        // The back of the skull samples a dark corner of the photograph.
        if (face && cos(angle) >= -0.01)
          this.uvs.push(0.497 + point.x / headSize, 0.5 + height / headSize)
        else this.uvs.push(0, 0)
        if (row === sections.length - 1) continue
        const a = base + row * sides + i
        const b = base + row * sides + ((i + 1) % sides)
        this.indices.push(a, a + sides, b, b, a + sides, b + sides)
      }
    })
    return this
  }

  geometry() {
    const geo = new T.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    geo.computeVertexNormals()
    return geo
  }
}

function skull() {
  const sections: Section[] = []
  for (let i = 0; i <= 48; i++) {
    const t = i / 48
    const jaw = 1 - 0.25 * T.MathUtils.smoothstep(t, 0.48, 0.95)
    const w = 0.14 * Math.pow(max(0.00001, sin(PI * t)), 0.36) * jaw
    sections.push([(0.5 - t) * headSize, w, w * 0.91, 0, 0.04 * (t - 0.5)])
  }
  return new Surface()
    .add(
      sections,
      64,
      (p, a) => {
        if (cos(a) < 0) return
        const sockets = bell(abs(p.x) - 0.058, 0.033) * bell(p.y - 0.055, 0.022)
        const nose = bell(p.x, 0.02) * bell(p.y - 0.018, 0.04)
        const mouth = bell(p.x, 0.069) * bell(p.y + 0.07, 0.033)
        p.z += cos(a) * (0.018 * nose - 0.019 * sockets - 0.022 * mouth)
      },
      true,
    )
    .geometry()
}

function torso() {
  const sections: Section[] = [
    [0.828, 0.025, 0.02],
    [0.799, 0.09, 0.07],
    [0.75, 0.184, 0.086],
    [0.734, 0.244, 0.079],
    [0.692, 0.243, 0.1],
    [0.64, 0.196, 0.12],
  ]
  // Sculpt each pair of ribs into the continuous surface, thinning towards the spine.
  for (let i = 0; i <= 40; i++) {
    const u = i / 40
    sections.push([
      0.63 - u * 0.36,
      0.186 - 0.078 * u ** 1.5,
      0.128 - 0.055 * u * u,
      0,
      0.012 * sin(u * PI),
    ])
  }
  sections.push(
    [0.215, 0.094, 0.069],
    [0.151, 0.103, 0.071],
    [0.075, 0.143, 0.093],
    [0.009, 0.133, 0.085],
    [-0.075, 0.088, 0.058],
    [-0.107, 0.026, 0.008],
    [-0.109, 0, 0],
  )
  return new Surface()
    .add(sections, 50, (p, a) => {
      const y = p.y,
        x = abs(p.x)
      const ribs = sin(111 * (y + 0.66 * x * x + 0.3 * x - 0.008 * sin(a * 3)))
      const chest = T.MathUtils.smoothstep(y, 0.27, 0.39) * (1 - T.MathUtils.smoothstep(y, 0.586, 0.635))
      const ridge = bell(y - 0.66 - 0.35 * x, 0.018) * 0.024
      p.z += (0.006 * ribs * chest + ridge - 0.013 * bell(x, 0.015) * chest) * max(0, cos(a))
      p.x += 0.003 * chest * ribs * sin(a)
    })
    .geometry()
}

function palm(side: number) {
  const h = new Surface().add([
    [0.022, 0.02, 0.02],
    [0, 0.029, 0.024],
    [-0.072, 0.053, 0.024],
    [-0.116, 0.056, 0.021],
    [-0.137, 0.041, 0.013],
    [-0.141, 0, 0],
  ])
  for (let i = 0; i < 5; i++) {
    const thumb = i === 0
    const length = [0.171, 0.244, 0.268, 0.252, 0.201][i]
    const x = side * (i - 2.5) * 0.026
    const splay = side * [-0.081, -0.037, -0.008, 0.021, 0.055][i]
    const y = thumb ? -0.052 : -0.104
    const finger: Section[] = []
    for (const [t, r] of [
      [0, 0.013],
      [0.12, 0.014],
      [0.4, 0.009],
      [0.46, 0.011],
      [0.69, 0.006],
      [0.76, 0.008],
      [0.94, 0.003],
      [1, 0],
    ]) {
      finger.push([
        y - t * length,
        r,
        r,
        x + splay * t * (2 - t) - side * 0.023 * t ** 4,
        0.018 * sin(t * PI) + 0.086 * t ** 4 + (thumb ? 0.032 * t : 0),
      ])
    }
    h.add(finger, 8)
  }
  return h.geometry()
}

function eyes() {
  const data = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    const d = Math.hypot((i % 64) - 31.5, (i >> 6) - 31.5) / 32
    data.set([255, 255, 255, Math.min(255, 255 * (1.35 * bell(d, 0.167) + 0.36 * bell(d, 0.52)))], i * 4)
  }
  const map = new T.DataTexture(data, 64, 64)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.SpriteMaterial({
    map,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  })
}

// Segment meshes have a unit length and a joint at the local origin.
function bone(mesh: T.Mesh, from: T.Vector3, to: T.Vector3) {
  temp.subVectors(to, from)
  mesh.position.copy(from)
  mesh.scale.y = temp.length()
  mesh.quaternion.setFromUnitVectors(down, temp.normalize())
}

export class Creature {
  readonly root = new T.Group()
  private skin = new T.MeshStandardMaterial({ color: 0x151b1a, roughness: 0.61, metalness: 0.12 })
  private faceMaterial: T.MeshStandardMaterial
  private gleam = eyes()
  private lights: T.Sprite[] = []
  private head: T.Mesh
  private body: T.Mesh
  private neck: T.Mesh
  private sides
  private hips = V()
  private spine = V()

  constructor(face: T.Texture) {
    this.faceMaterial = new T.MeshStandardMaterial({
      map: face,
      color: 0x938e89,
      emissiveMap: face,
      emissive: 0xffe6d9,
      emissiveIntensity: 0,
      roughness: 0.64,
    })
    this.head = new T.Mesh(skull(), this.faceMaterial)
    this.root.add(this.head)
    for (const s of [-1, 1]) {
      const eye = new T.Sprite(this.gleam)
      eye.position.set(0.058 * s, 0.055, 0.107)
      this.lights.push(eye)
      this.head.add(eye)
    }
    const piece = (g: T.BufferGeometry) => {
      const m = new T.Mesh(g, this.skin)
      this.root.add(m)
      return m
    }
    const shape = (rows: Section[]) => new Surface().add(rows).geometry()
    this.body = piece(torso())
    this.neck = piece(
      shape([
        [0.08, 0.063, 0.049],
        [-0.21, 0.074, 0.061],
        [-0.6, 0.044, 0.05],
        [-1, 0.059, 0.053],
      ]),
    )
    const arm = shape([
      [0.084, 0, 0],
      [0.05, 0.05, 0.058],
      [0, 0.072, 0.077],
      [-0.14, 0.067, 0.067],
      [-0.3, 0.048, 0.045],
      [-0.51, 0.045, 0.054],
      [-0.82, 0.028, 0.029],
      [-0.98, 0.039, 0.037],
      [-1.056, 0.011, 0.014],
      [-1.06, 0, 0],
    ])
    const forearm = shape([
      [0.054, 0, 0],
      [0, 0.031, 0.034],
      [-0.12, 0.042, 0.044],
      [-0.24, 0.043, 0.048],
      [-0.57, 0.026, 0.029],
      [-0.89, 0.021, 0.024],
      [-1, 0.026, 0.023],
      [-1.026, 0, 0],
    ])
    const thigh = shape([
      [0.13, 0, 0],
      [0.07, 0.062, 0.066],
      [-0.09, 0.075, 0.091],
      [-0.26, 0.073, 0.081],
      [-0.55, 0.062, 0.065],
      [-0.82, 0.048, 0.041],
      [-0.99, 0.052, 0.059],
      [-1.066, 0.033, 0.036],
      [-1.079, 0, 0],
    ])
    const shin = shape([
      [0.08, 0, 0],
      [0, 0.041, 0.055],
      [-0.11, 0.044, 0.05],
      [-0.29, 0.056, 0.059, 0, -0.013],
      [-0.41, 0.054, 0.057, 0, -0.015],
      [-0.68, 0.03, 0.031],
      [-0.95, 0.026, 0.026],
      [-1, 0.035, 0.038],
      [-1.049, 0, 0],
    ])
    const foot = shape([
      [0.04, 0, 0],
      [0, 0.041, 0.052],
      [-0.023, 0.053, 0.093, 0, 0.041],
      [-0.049, 0.057, 0.137, 0, 0.079],
      [-0.072, 0.053, 0.127, 0, 0.078],
      [-0.073, 0, 0],
    ])
    this.sides = [-1, 1].map((s) => ({
      s,
      arm: piece(arm),
      forearm: piece(forearm),
      palm: piece(palm(s)),
      thigh: piece(thigh),
      shin: piece(shin),
      foot: piece(foot),
      hip: V(),
      knee: V(),
      shoulder: V(),
      elbow: V(),
    }))
  }

  pose(
    time: number,
    progress: number,
    kind: 'stalker' | 'crawler' | 'lure',
    awake: boolean,
    leap: number,
    burn: number,
  ) {
    const low = kind === 'crawler',
      lure = kind === 'lure'
    const gait = time * (low ? 9.8 : lure ? 3.7 : 5.7)
    const breath = sin(time * 3.1)
    const slam = T.MathUtils.smoothstep(leap, 0, 1)
    const gaitScale = (1 - slam) * (1 - burn)
    const sway = 0.05 * sin(gait) * gaitScale
    const startle = sin(burn * PI)
    const twitch = sin(37 * time) * Math.pow(max(0, cos(4 * time)), 12)
    const lean = mix((low ? 1.12 : 0.17) + progress * 0.16, 0.69, slam) - startle * 0.72
    const hips = this.hips.set(
      sway,
      mix(low ? 0.57 : 1.074, 0.68, slam) - 0.04 * cos(gait * 2) * gaitScale,
      -0.55 * slam,
    )
    this.body.position.copy(hips)
    this.body.rotation.set(lean, 0.13 * cos(gait) * gaitScale, -sway * 0.82 + 0.05 * breath)
    this.body.scale.x = 1 + 0.025 * breath
    const spine = this.spine.set(0, 0.747, 0).applyQuaternion(this.body.quaternion).add(hips)
    const head = this.head.position.set(
      mix(spine.x + 0.058 * sin(time * 1.6) + 0.02 * twitch, 0.012 * twitch, slam),
      mix(spine.y + (low ? 0.17 : 0.242) + 0.015 * breath, 1.15 + 0.008 * sin(time * 25), slam),
      mix(spine.z + (low ? 0.223 : 0.142) - 0.3 * startle, 0.333, slam),
    )
    this.head.rotation.set(
      mix(low ? -0.19 : 0.11 + 0.067 * breath, 0.02, slam) - 0.53 * startle,
      -0.12 * sin(time * 2.1) * gaitScale,
      mix(
        (lure ? -0.83 : 0.37) + 0.19 * sin(time * 1.7) + 0.21 * twitch,
        0.09 + 0.053 * sin(time * 31),
        slam,
      ),
    )
    this.head.scale.setScalar(1 + slam * 0.17)
    bone(this.neck, spine, head)
    this.faceMaterial.emissiveIntensity = 0.58 * slam + 0.25 * startle
    this.gleam.color.set(lure ? 0xff1710 : 0xfffce5)
    this.gleam.opacity = awake ? 1 - slam : 0
    for (const eye of this.lights) {
      eye.visible = awake
      eye.scale.setScalar(mix(0.13, 0.041, Math.max(progress * 0.73, slam)) * (lure ? 1.18 : 1))
    }

    for (const b of this.sides) {
      const { s, hip, knee, shoulder, elbow } = b
      const stride = cos(gait) * s * gaitScale
      const lift = max(0, s * sin(gait)) * gaitScale
      const heel = b.foot.position.set(
        s * (low ? 0.33 : 0.147),
        0.074 + 0.138 * lift,
        0.24 * stride - (low ? 0.32 : 0) - slam * 0.73,
      )
      b.foot.rotation.set(lift * 0.3, s * 0.165, 0)
      hip.copy(hips).x += s * 0.086
      // Bend the knee away from the straight hip-to-ankle segment.
      knee.lerpVectors(hip, heel, 0.5)
      const bend = sqrt(max(0.002, 0.534 ** 2 - hip.distanceToSquared(heel) * 0.25))
      knee.z += bend * (low ? 0.62 : 0.98)
      knee.x += s * bend * (low ? 0.78 : 0.19)
      bone(b.thigh, hip, knee)
      bone(b.shin, knee, heel)

      shoulder
        .set(0.218 * s, 0.7, 0)
        .applyQuaternion(this.body.quaternion)
        .add(hips)
      elbow.set(
        shoulder.x + s * (low ? 0.45 : 0.108) + s * (0.33 * slam + 0.26 * startle),
        mix(shoulder.y - (low ? 0.294 : 0.645), 0.96, slam) + startle * 0.28,
        shoulder.z - (low ? 0.34 : 0.145) - stride * 0.23 + 0.48 * slam,
      )
      const wrist = b.palm.position.set(
        mix(elbow.x + s * (low ? -0.133 : 0.046) + 0.04 * breath, s * 0.332, slam),
        mix(low ? 0.224 + 0.21 * lift : elbow.y - 0.638 + 0.059 * abs(stride), 1.31, slam) +
          0.24 * startle,
        mix(elbow.z + (low ? 0.55 : 0.166) - 0.13 * stride + 0.108 * progress, 0.43, slam),
      )
      b.palm.rotation.set(
        mix(low ? -1.12 : -0.15, -1.89, slam),
        s * (0.28 + slam * 0.26),
        s * (0.08 + 0.11 * sin(gait) + startle * 0.5 + slam * 0.53),
      )
      bone(b.arm, shoulder, elbow)
      bone(b.forearm, elbow, wrist)
    }
  }
}
