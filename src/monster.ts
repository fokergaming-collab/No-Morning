import * as T from 'three'

type Kind = 'stalker' | 'lure' | 'crawler' | 'widow'
type Section = [height: number, width: number, depth: number, x?: number, z?: number]
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const { sin, cos, PI, max, min, abs, sqrt } = Math
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep
const bell = (v: number, w: number) => Math.exp(-((v / w) ** 2))
const headSize = 0.34
const tmp = V(),
  tmp2 = V(),
  down = V(0, -1)
function noise(seed: number) {
  const n = sin(seed * 319.2318 + 1.732) * 2634.823
  return n - Math.floor(n)
}

// Every section is a cross section of a continuous muscle, skull or claw.
// Several disconnected parts can share a single draw call and morph target.
class Surface {
  pos: number[] = []
  change: number[] = []
  indices: number[] = []
  uvs: number[] = []
  add(
    rows: Section[],
    sides = 12,
    sculpt?: (v: T.Vector3, a: number, t: number, d: T.Vector3) => void,
    face = false,
  ) {
    const base = this.pos.length / 3
    rows.forEach(([height, width, depth, x = 0, z = 0], row) => {
      for (let i = 0; i < sides; i++) {
        const a = (2 * PI * i) / sides
        const p = V(x + width * sin(a), height, z + depth * cos(a)),
          delta = V()
        sculpt?.(p, a, row / (rows.length - 1), delta)
        this.pos.push(...p.toArray())
        this.change.push(...delta.toArray())
        if (face) {
          // Project around the temples without a vertical seam.
          this.uvs.push(0.497 + p.x / headSize, 0.5 + height / headSize)
        } else this.uvs.push(i / sides, row / (rows.length - 1))
        if (row === rows.length - 1) continue
        const l = base + row * sides + i,
          r = base + row * sides + ((i + 1) % sides)
        this.indices.push(l, l + sides, r, r, l + sides, r + sides)
      }
    })
    return this
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    if (this.change.some(Boolean)) {
      geo.morphTargetsRelative = true
      geo.morphAttributes.position = [new T.Float32BufferAttribute(this.change, 3)]
    }
    geo.computeVertexNormals()
    return geo
  }
}

function skull(other: boolean) {
  const rows: Section[] = []
  for (let i = 0; i <= 58; i++) {
    const t = i / 58
    const jaw = 1 - 0.27 * ease(t, 0.47, 0.95)
    const w = (other ? 0.121 : 0.14) * Math.pow(max(0.00001, sin(PI * t)), 0.36) * jaw
    rows.push([(0.5 - t) * headSize, w, w * (other ? 1.06 : 0.91), 0, 0.033 * (t - 0.5)])
  }
  return new Surface()
    .add(
      rows,
      64,
      (p, a, t, delta) => {
        const forward = max(0, cos(a))
        const cheek = bell(abs(p.x) - 0.087, 0.025) * bell(p.y - 0.008, 0.018)
        const sockets = bell(abs(p.x) - 0.058, 0.033) * bell(p.y - (other ? 0.076 : 0.055), 0.022)
        const nose = bell(p.x, 0.02) * bell(p.y - 0.018, 0.04)
        const mouth = bell(p.x, 0.068) * bell(p.y + 0.068, 0.033)
        p.z += forward * (0.018 * nose - 0.019 * sockets - 0.024 * mouth + 0.014 * cheek)
        // Pull the cheeks toward the mandible to make the maw longer and
        // more vertical. Keep the original mouth UVs on the deformed jaw.
        if (!other) {
          p.y -= 0.035 * bell(abs(p.x) - 0.103, 0.04) * bell(t - 0.52, 0.115) * forward
        }
        // Mandible pitches open around the hinge near the ear. Only the lower
        // teeth and lip follow the chin, keeping the nose fixed during screams.
        const jaw = ease(t, other ? 0.55 : 0.61, other ? 0.78 : 0.76) * (0.22 + 0.78 * forward)
        delta.set(-0.073 * p.x * jaw, -0.073 * jaw, -0.019 * jaw)
        delta.x += 0.005 * jaw
      },
      true,
    )
    .geometry()
}

function torso() {
  const rows: Section[] = []
  for (let i = 0; i <= 82; i++) {
    const y = 0.822 - i * 0.0115
    const pelvis = bell(y - 0.021, 0.13),
      shoulder = bell(y - 0.692, 0.076),
      rib = bell(y - 0.553, 0.21)
    const taper = ease(y, -0.121, -0.035) * (1 - ease(y, 0.71, 0.83))
    const w = (0.079 + 0.103 * rib + 0.079 * shoulder + 0.076 * pelvis) * taper
    rows.push([
      y,
      w,
      (0.064 + 0.066 * rib + 0.038 * pelvis) * taper,
      0.013 * sin(y * 8),
      -0.059 * bell(y - 0.71, 0.15),
    ])
  }
  const colors: number[] = []
  const geo = new Surface()
    .add(rows, 52, (p, a) => {
      const y = p.y,
        x = abs(p.x)
      const ribs = sin(110 * (y + 0.68 * x * x + 0.16 * x + 0.007 * sin(a * 3) + 0.045 * p.x))
      const chest = ease(y, 0.28, 0.369) * (1 - ease(y, 0.56, 0.64))
      const ridge = bell(y - 0.65 - 0.36 * x, 0.015) * 0.034
      const pit = bell(x - 0.09, 0.055) * bell(y - 0.618, 0.03)
      const tendons = sin(14 * a + y * 9 + 3 * sin(a * 4 + y * 4)) * 0.003
      const vein = sin(a * 23 + sin(y * 45 + a) * 0.76 + y * 23) * 0.0014
      p.z +=
        (0.013 * ribs * chest * (1 - bell(x, 0.024)) +
          ridge -
          0.014 * pit -
          0.015 * bell(x, 0.015) * chest) *
        max(0, cos(a))
      p.z += (tendons + vein) * cos(a) + 0.008 * bell(x, 0.016) * (1 + sin(y * 94)) * min(0, cos(a))
      p.x += (0.007 * chest * ribs + tendons + vein) * sin(a)
      // Occlusion in the intercostal spaces and the hollows under
      // the clavicles remains visible even in direct flashlight light.
      const indent = ribs * chest * (1 - bell(x, 0.03))
      const value = 0.9 + 0.55 * indent + 19 * ridge - 0.52 * pit + 54 * tendons + 80 * vein
      colors.push(value, value * 0.934, value * 0.86)
    })
    .geometry()
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return geo
}

function palm(side: number) {
  const hand = new Surface().add(
    [
      [0.033, 0.013, 0.012],
      [0, 0.03, 0.021],
      [-0.046, 0.045, 0.024],
      [-0.098, 0.061, 0.027],
      [-0.129, 0.052, 0.016],
      [-0.136, 0, 0],
    ],
    16,
  )
  for (let i = 0; i < 5; i++) {
    const thumb = i === 0
    const l = [0.146, 0.225, 0.254, 0.226, 0.183][i]
    const x = side * (i - 2.5) * 0.026
    const spread = side * [-0.08, -0.061, -0.018, 0.021, 0.063][i]
    const y = thumb ? -0.04 : -0.105
    const finger: Section[] = []
    for (const [t, r] of [
      [0, 0.013],
      [0.1, 0.015],
      [0.29, 0.009],
      [0.37, 0.011],
      [0.42, 0.011],
      [0.58, 0.007],
      [0.66, 0.009],
      [0.71, 0.008],
      [0.84, 0.006],
      [0.95, 0.003],
      [1, 0],
    ]) {
      const curl = t ** 3
      finger.push([
        y - l * (t - 0.11 * curl),
        r,
        r,
        x + spread * t * (2 - t) - side * 0.041 * curl,
        0.146 * curl - 0.017 * sin(t * PI) + (thumb ? 0.03 * t : 0),
      ])
    }
    hand.add(finger, 8, (_p, _a, t, d) => {
      d.x = -(0.55 * spread + side * 0.041) * t ** 2
      d.y = 0.145 * t ** 2.5
      d.z = 0.071 * sin(t * PI * 0.72) * t
    })
    hand.add(
      [
        [-0.028, 0.002, 0.003, 0.34 * x, 0.017],
        [-0.075, 0.004, 0.004, 0.8 * x, 0.024],
        [-0.117, 0.005, 0.006, x, 0.022],
        [-0.13, 0, 0, x, 0.012],
      ],
      6,
    )
  }
  return hand.geometry()
}

// Clumped, tapering locks with individual roots and delayed sway. Inverted
// locks follow the widow's scalp down from the ceiling instead of floating.
function hair(inverted: boolean) {
  const locks = new Surface()
  for (let i = 0; i < 112; i++) {
    const s = i % 2 ? -1 : 1,
      d = noise(i)
    const w = 0.002 + 0.012 * d * d
    const a = 1.04 + noise(i + 55) * 2.09
    const length = 0.2 + 0.54 * noise(i + 81)
    const lines: Section[] = []
    for (let k = 0; k <= 13; k++) {
      const u = k / 13,
        rev = inverted ? -1 : 1
      const t = inverted ? 1 - u : u
      const y = rev * (0.146 - length * t)
      const wave = sin(t * 12 + 0.7 * i)
      const radius = 0.145 - 0.059 * (1 - ease(t, 0, 0.18)) + 0.018 * wave * t
      const width = w * (1 - t ** 1.5)
      lines.push([
        y,
        width,
        width * 0.65,
        s * (sin(a) * radius + 0.029 * t + 0.009 * wave),
        cos(a) * radius - 0.052 * t + 0.015 * sin(t * 16 + i),
      ])
    }
    locks.add(lines, 4, (_p, _a, u, delta) => {
      const t = inverted ? 1 - u : u
      delta.x = t * t * (0.076 + 0.037 * sin(i))
      delta.z = t * t * (0.058 * sin(i * 0.61))
    })
  }
  return locks.geometry()
}

function shroud() {
  const cloth = new Surface()
  // The seams overlap the pelvic joint, so the hanging strips can't
  // detach from the waist when the torso is bent or twisting.
  cloth.add(
    [
      [0.164, 0.089, 0.073],
      [0.144, 0.121, 0.092],
      [0.126, 0.155, 0.112],
      [0.09, 0.169, 0.129],
      [0.025, 0.189, 0.142],
      [-0.043, 0.184, 0.131],
      [-0.086, 0.146, 0.114],
    ],
    48,
    (p, a, t) => {
      p.y += 0.011 * sin(4 * a + t * 3) + 0.008 * sin(a * 7)
      p.z += 0.007 * sin(a * 18 + t * 1.6)
    },
  )
  for (let i = 0; i < 72; i++) {
    const a = (PI * 2 * i) / 72
    const length = 0.17 + noise(i + 24) ** 2 * 0.52
    const rows: Section[] = []
    for (let j = 0; j <= 9; j++) {
      const t = j / 9
      const w = (0.022 + 0.012 * noise(i)) * (1 - t ** 2)
      const r = 0.145 + 0.084 * t + 0.011 * sin(a * 11 + t * 4)
      rows.push([0.088 - t * length, w, w * 0.37, r * sin(a), r * cos(a) * 0.76 - 0.035 * t])
    }
    cloth.add(rows, 5, (_p, _a, t, d) => {
      d.x = 0.055 * t * t
      d.z = 0.068 * t * t * sin(a)
    })
  }
  return cloth.geometry()
}

// All active limbs are rendered as one continuous sweep batch. Each ring
// follows an interpolated joint tangent instead of a rigid cylinder axis.
const armProfile = [
  0.031, 0.076, 0.083, 0.073, 0.06, 0.053, 0.051, 0.056, 0.055, 0.05, 0.043, 0.039, 0.037, 0.039, 0.042,
  0.044, 0.043, 0.049, 0.043, 0.039, 0.037, 0.034, 0.031, 0.026, 0.023, 0.024, 0.027, 0.02,
]
const legProfile = [
  0.024, 0.071, 0.084, 0.085, 0.081, 0.079, 0.077, 0.069, 0.061, 0.058, 0.052, 0.05, 0.051, 0.058, 0.055,
  0.051, 0.054, 0.06, 0.058, 0.053, 0.042, 0.036, 0.031, 0.03, 0.028, 0.029, 0.033, 0.026,
]
const spiderProfile = [
  0.027, 0.058, 0.064, 0.057, 0.046, 0.039, 0.034, 0.033, 0.028, 0.029, 0.024, 0.026, 0.027, 0.041,
  0.039, 0.033, 0.028, 0.027, 0.025, 0.023, 0.019, 0.016, 0.015, 0.013, 0.012, 0.011, 0.008, 0,
]
const rings = armProfile.length,
  sides = 14,
  maxLimbs = 8
const frame = V(),
  next = V(),
  axis = V(),
  across = V(),
  normal = V(),
  point = V()
class Limbs {
  geometry = new T.BufferGeometry()
  positions = new T.BufferAttribute(new Float32Array(maxLimbs * rings * sides * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  private angles = Array.from({ length: sides }, (_, i) => (i * PI * 2) / sides)
  private index = 0
  constructor() {
    const colors: number[] = []
    const idx: number[] = [],
      uv: number[] = []
    for (let l = 0; l < maxLimbs; l++)
      for (let r = 0; r < rings; r++)
        for (let j = 0; j < sides; j++) {
          const off = (l * rings + r) * sides
          const a = off + j,
            b = off + ((j + 1) % sides)
          if (r < rings - 1) idx.push(a, b, a + sides, b, b + sides, a + sides)
          uv.push(j / sides, r / (rings - 1))
          const tendon = sin(3 * this.angles[j] + r * 0.19 + l * 0.46)
          const value =
            0.72 +
            0.26 * tendon +
            0.33 * noise(off + j) -
            0.39 * bell(r - 1, 3) +
            0.31 * bell(r - 13, 1.4) -
            0.21 * bell(r - 15.5, 1.3)
          colors.push(value * 1.08, value, value * 0.93)
        }
    this.geometry.setIndex(idx)
    this.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    this.geometry.setAttribute('position', this.positions)
    this.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  }
  limb(start: T.Vector3, joint: T.Vector3, end: T.Vector3, profile: number[], size = 1) {
    frame.subVectors(joint, start).normalize()
    next.subVectors(end, joint).normalize()
    across.set(1, 0, 0.1)
    if (abs(frame.x) > 0.8) across.set(0, 0, 1)
    for (let r = 0; r < rings; r++) {
      const t = (r - 13) / 14
      if (t < 0) point.lerpVectors(joint, start, -t * 1.16)
      else point.lerpVectors(joint, end, t)
      // Smooth the elbow and knee over four rings without moving the
      // wrist, shoulder or ankle out of their attachment points.
      const rounding = bell(r - 13, 1.35) * 0.027
      point.addScaledVector(frame, -rounding).addScaledVector(next, rounding)
      axis.lerpVectors(frame, next, ease(r, 11, 15)).normalize()
      normal.crossVectors(axis, across).normalize()
      across.crossVectors(normal, axis).normalize()
      for (let j = 0; j < sides; j++) {
        const a = this.angles[j]
        const ridge =
          0.13 * sin(a * 3 + t * 4) + 0.065 * sin(a * 7 - t * 1.3) + 0.033 * sin(t * 29 + a * 13)
        const rad = size * profile[r] * (1 + ridge)
        const x = rad * cos(a),
          z = rad * sin(a) * 0.9
        this.positions.setXYZ(
          this.index++,
          point.x + across.x * x + normal.x * z,
          point.y + across.y * x + normal.y * z,
          point.z + across.z * x + normal.z * z,
        )
      }
    }
  }
  upload() {
    this.positions.needsUpdate = true
    this.geometry.setDrawRange(0, (this.index / rings) * (rings - 1) * 6)
    this.geometry.computeVertexNormals()
    this.index = 0
  }
}

// Elongated pore ridges in the stretching direction, with finer mottling
// shared between the diffuse and relief maps to break up specular highlights.
function dermis() {
  const data = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < 65536; i++) {
    const u = ((i % 256) / 256) * 2 * PI,
      v = ((i >> 8) / 256) * 2 * PI
    const stripe = sin(u * 18 + 2.6 * sin(v + 3 * u) + sin(v * 4 + 10 * u))
    const grain = noise(i)
    const knots = sin(3 * u + sin(5 * v + sin(2 * u))) * cos(4 * v + sin(9 * u))
    const fibres = sin(10 * u + sin(7 * v) + 2.2 * sin(4 * u + v * 3) + 0.36 * stripe)
    const veins = bell(fibres, 0.18)
    const value = T.MathUtils.clamp(
      131 +
        78 * (grain - 0.5) +
        35 * stripe +
        26 * sin(5 * u + sin(v * 12)) +
        25 * sin(v * 9 + u * 7) +
        76 * knots -
        79 * veins,
      8,
      255,
    )
    data.set([value, value * (0.907 + 0.082 * knots), value * (0.89 + 0.101 * knots), 255], i * 4)
  }
  const map = new T.DataTexture(data, 256, 256)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
function eyes() {
  const data = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    const d = Math.hypot((i % 64) - 31.5, (i >> 6) - 31.5) / 32
    data.set([255, 255, 255, Math.min(255, 255 * (2 * bell(d, 0.183) + 0.14 * bell(d, 0.44)))], i * 4)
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

function foot() {
  const f = new Surface()
  f.add([
    [0.04, 0, 0],
    [0, 0.041, 0.052],
    [-0.023, 0.053, 0.093, 0, 0.041],
    [-0.049, 0.057, 0.12, 0, 0.069],
    [-0.072, 0.053, 0.112, 0, 0.067],
    [-0.073, 0, 0],
  ])
  for (let j = 0; j < 5; j++) {
    const x = (j - 2) * 0.021
    f.add(
      [
        [-0.036, 0, 0, x, 0.128],
        [-0.051, 0.014, 0.044, x, 0.161],
        [-0.067, 0.01, 0.042, x, 0.168],
        [-0.073, 0, 0, x, 0.174],
      ],
      7,
    )
  }
  return f.geometry()
}
function solveJoint(
  joint: T.Vector3,
  start: T.Vector3,
  end: T.Vector3,
  segment: number,
  x: number,
  y: number,
  z: number,
) {
  const axis = tmp.subVectors(end, start)
  const length = axis.length()
  axis.normalize()
  const pole = tmp2.set(x, y, z)
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  const offset = sqrt(max(0.0002, segment ** 2 - (length * length) / 4))
  joint.lerpVectors(start, end, 0.5).addScaledVector(pole, offset)
}

export class Creature {
  readonly root = new T.Group()
  private skin: T.MeshStandardMaterial
  private faceMaterial: T.MeshStandardMaterial
  private portraits: T.Texture[]
  private skulls = [skull(false), skull(true)]
  private gleam = eyes()
  private lights: T.Sprite[] = []
  private head: T.Mesh
  private body: T.Mesh
  private neck: T.Mesh
  private mane: T.Mesh
  private locks = [hair(false), hair(true)]
  private cloak: T.Mesh
  private sides
  private hips = V()
  private spine = V()
  private limbs = new Limbs()
  private shell: T.Mesh
  private readonly legStart = V()
  private readonly legEnd = V()
  private readonly legKnee = V()

  constructor(face: T.Texture, widowFace: T.Texture = face) {
    const map = dermis()
    this.skin = new T.MeshStandardMaterial({
      color: 0x525b5b,
      roughness: 0.71,
      metalness: 0,
      vertexColors: true,
      map,
      bumpMap: map,
      bumpScale: 0.0042,
    })
    // Simulate weak diffuse bounce off the freezer doors and floor. Keep
    // it local to the skin, allowing the fabric and hair to stay unlit.
    this.skin.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float bounce = max(0., dot(normal, vec3(-.69,.67,.23)));
        float glancing = 1. - max(0., dot(normal, geometryViewDir));
        outgoingLight += diffuseColor.rgb * vec3(.8, .97, .94)
          * (.064 + .25 * bounce + .115 * glancing * glancing);
        #include <opaque_fragment>
      `,
      )
    }
    const velvet = new T.MeshStandardMaterial({ color: 0x281e1a, map, roughness: 0.81 })
    this.portraits = [face, widowFace]
    this.faceMaterial = new T.MeshStandardMaterial({
      map: face,
      color: 0xaaa19d,
      emissiveMap: face,
      emissive: 0xffe6d9,
      emissiveIntensity: 0,
      roughness: 0.7,
      bumpMap: face,
      bumpScale: 0.0013,
    })
    // The stalker portrait has two pinprick reflections baked into its
    // sockets. Only the two animated sprites are valid reaction signals.
    this.faceMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 socketDelta = vec2(abs(vMapUv.x - .503) - .1725, vMapUv.y - .662);
        outgoingLight *= smoothstep(.008,.015,length(socketDelta));
        #include <opaque_fragment>
      `,
      )
    }
    this.head = new T.Mesh(this.skulls[0], this.faceMaterial)
    this.mane = new T.Mesh(this.locks[0], velvet)
    this.head.add(this.mane)
    this.root.add(this.head)
    for (const s of [-1, 1]) {
      const eye = new T.Sprite(this.gleam)
      eye.position.x = 0.058 * s
      this.lights.push(eye)
      this.head.add(eye)
    }
    const piece = (g: T.BufferGeometry, mat = this.skin) => {
      if (mat.vertexColors && !g.hasAttribute('color')) {
        const colors = new Float32Array(g.attributes.position.count * 3)
        colors.fill(1)
        g.setAttribute('color', new T.BufferAttribute(colors, 3))
      }
      const m = new T.Mesh(g, mat)
      this.root.add(m)
      return m
    }
    this.body = piece(torso())
    this.cloak = piece(shroud(), velvet)
    this.neck = piece(
      new Surface()
        .add(
          [
            [0.18, 0.04, 0.039],
            [0, 0.089, 0.073],
            [-0.24, 0.071, 0.061],
            [-0.5, 0.053, 0.054],
            [-0.74, 0.061, 0.059],
            [-1, 0.067, 0.067],
            [-1.09, 0, 0],
          ],
          28,
          (p, a, t) => {
            p.z += 0.005 * sin(a * 8 + t * 4)
            p.x += 0.004 * cos(a * 6 + t * 3)
          },
        )
        .geometry(),
    )
    const abdomen = new Surface()
    const rows: Section[] = []
    for (let i = 0; i <= 28; i++) {
      const t = i / 28,
        r = sin(PI * t) ** 0.65
      rows.push([0.33 - t * 0.66, 0.273 * r, 0.32 * r, 0, -0.17])
    }
    this.shell = piece(
      abdomen
        .add(rows, 26, (p, a, t) => {
          p.z += 0.018 * sin(t * 63) * cos(a)
        })
        .geometry(),
    )
    piece(this.limbs.geometry).frustumCulled = false
    const feet = foot()
    this.sides = [-1, 1].map((s) => ({
      s,
      palm: piece(palm(s)),
      foot: piece(feet),
      hip: V(),
      knee: V(),
      shoulder: V(),
      elbow: V(),
    }))
  }
  pose(time: number, progress: number, kind: Kind, awake: boolean, leap: number, burn: number) {
    const low = kind === 'crawler',
      widow = kind === 'widow',
      lure = kind === 'lure'
    const second = widow || lure
    const charge = leap
    const lunge = sin(PI * leap)
    const q = sin(time * 2.7 + 0.66 * sin(time * 3.1))
    const breath = sin(time * 3.03 - 0.32 * q)
    const reflex = sin(time * 39) * max(0, cos(time * 4.4 + sin(time * 1.52))) ** 12
    const phase = time * (low ? 13.4 : lure ? 4.22 : 7.45)
    // The asymmetric stride hangs just before each foot impact.
    const gait = phase - 0.24 * sin(2 * phase) + 0.16 * sin(phase) + 0.22 * q
    const drive = (1 - charge) * (1 - burn)
    const sway = (low ? 0.083 : lure ? 0.047 : 0.054) * sin(gait + 0.4) * drive
    const startle = sin(PI * burn)
    const stalk = ease(progress, 0.62, 1)
    const hunt = stalk * drive
    const stagger = 0.5 + 0.5 * sin(time * 2.4 + 0.84 * q)
    const swayBack = low ? 0.12 : lure ? 0.48 : 0.29
    const arch = swayBack + stalk * 0.22 + 0.09 * stagger
    const lean = mix(low ? 1.33 + 0.14 * q : arch, 0.83, charge) - 0.74 * startle
    const hips = this.hips.set(
      sway,
      mix(low ? 0.588 : lure ? 0.888 : 1.04, 0.691, charge) -
        (0.03 * cos(2 * gait) + 0.019 * sin(gait)) * drive,
      -0.55 * charge - (low ? 0.25 : lure ? 0.075 : 0) * drive,
    )
    if (widow) {
      // Suspension, then the abdomen tears away from the ceiling and folds
      // backwards as the mandibles descend straight into the camera.
      hips.set(
        sway + 0.059 * q * drive,
        mix(3.21 - 0.49 * progress + 0.095 * breath, 1.71, charge) - 0.27 * lunge + startle * 0.39,
        -0.246 - 0.52 * charge,
      )
      this.body.rotation.set(
        PI - 0.34 - 0.7 * charge - 0.11 * breath,
        0.13 * q,
        0.21 * sin(time * 2.25) * drive,
      )
    } else {
      this.body.rotation.set(
        lean,
        0.22 * cos(gait) * drive + 0.065 * sin(time * 2.6),
        -0.92 * sway + 0.044 * q + 0.04 * reflex + 0.072 * stagger,
      )
    }
    this.body.scale.set(
      (1 + 0.036 * breath) * (low ? 1.17 : lure ? 0.87 : 1),
      widow ? 0.91 : 1,
      1 + 0.07 * breath,
    )
    this.body.position.copy(hips)
    this.shell.visible = widow
    this.shell.position.copy(hips)
    this.shell.rotation.x = 0.24 + 0.09 * breath
    this.cloak.visible = !widow && !low
    this.cloak.position.copy(hips)
    this.cloak.rotation.set(lean * 0.24, -0.23 * cos(gait) * drive, -sway * 0.82)
    this.cloak.scale.y = lure ? 1.38 : 0.79
    this.cloak.morphTargetInfluences![0] = sin(gait - 0.9) * 0.78 + 0.22 * q
    const spine = this.spine
      .set(0, widow ? 0.68 : 0.746, 0)
      .applyQuaternion(this.body.quaternion)
      .add(hips)
    const drop = widow ? -0.272 : low ? 0.149 : 0.21 - 0.065 * hunt
    const z = widow ? 0.17 : low ? 0.245 : 0.113 + 0.104 * stalk
    const head = this.head.position.set(
      mix(spine.x + 0.061 * sin(time * 1.62) + 0.025 * reflex, 0.014 * sin(time * 26), charge),
      mix(spine.y + drop + 0.025 * breath, 1.161 + 0.012 * sin(time * 29), charge) +
        (widow ? -0.18 : 0.082) * lunge,
      mix(spine.z + z - 0.24 * startle, 0.326 + 0.009 * q, charge),
    )
    const pitch = low ? -0.19 : widow ? 0.3 : 0.23 + 0.044 * breath
    const tilt = widow
      ? PI + 0.24 * q
      : lure
        ? -0.61 + 0.37 * q
        : low
          ? 0.36 * stagger - 0.14
          : 0.12 + 0.43 * stagger
    this.head.rotation.set(
      mix(pitch, 0.07 + sin(time * 18) * 0.063, charge) - 0.53 * startle,
      -0.123 * sin(time * 2.1) * drive - 0.1 * reflex,
      mix(tilt + 0.23 * reflex, (widow ? PI * 2 : 0.12) + 0.051 * sin(time * 31), charge),
    )
    this.head.scale.setScalar(1 + charge * 0.117 + (low ? 0.12 : 0) * drive)
    tmp.subVectors(head, spine)
    this.neck.position.copy(spine)
    this.neck.scale.y = tmp.length()
    this.neck.quaternion.setFromUnitVectors(down, tmp.normalize())
    const portrait = second ? 1 : 0
    this.head.geometry = this.skulls[portrait]
    this.mane.geometry = this.locks[widow ? 1 : 0]
    this.mane.visible = second || low
    this.mane.scale.set(low ? 0.97 : 1, low ? 0.54 : 1, 1)
    this.mane.morphTargetInfluences![0] = 0.86 * sin(time * 2.74 - 0.65) + 0.12 * reflex
    this.head.morphTargetInfluences![0] = mix(
      (awake ? 0.23 : -0.18) + 0.1 * breath + 0.15 * reflex + startle * 0.79,
      0.71 + 0.28 * sin(time * 26),
      charge,
    )
    this.faceMaterial.map =
      this.faceMaterial.emissiveMap =
      this.faceMaterial.bumpMap =
        this.portraits[portrait]
    this.faceMaterial.emissiveIntensity =
      0.61 * charge + 0.16 * startle + (awake ? (second ? 0.12 : 0.193) : 0.016) * (1 - charge)
    this.gleam.color.set(lure ? 0xff0a03 : 0xfffdf5)
    this.gleam.opacity = awake ? 1 - charge : 0
    for (const eye of this.lights) {
      const s = Math.sign(eye.position.x)
      eye.position.set(
        second ? 0.0595 * s : 0.0585 * s + 0.002,
        second ? 0.076 : 0.055,
        second ? 0.09 : 0.11,
      )
      eye.visible = awake
      eye.scale.setScalar(mix(0.082, 0.025, charge) * (lure ? 1.19 : 1) * (1 + 0.045 * q))
    }
    for (const b of this.sides) {
      const { s, hip, knee, shoulder, elbow } = b
      const stride = cos(gait) * s * drive
      const lift = max(0, -s * sin(gait)) * drive
      const lateral = s * (0.11 + 0.018 * sin(time))
      const pull = 0.5 + 0.5 * sin(time * 3.76 + s * 1.74 + 0.14 * reflex)
      b.foot.visible = !widow
      if (!widow) {
        const heel = b.foot.position.set(
          low ? s * (0.39 - 0.094 * lift) : lateral + s * 0.067 * lift,
          0.075 + (low ? 0.19 : 0.132) * lift,
          0.31 * stride - (low ? 0.55 : 0) - charge * 0.73,
        )
        b.foot.rotation.set(lift * 0.27, s * (low ? 0.51 : 0.19) - 0.18 * lift, 0)
        hip
          .set(s * 0.071 * this.body.scale.x, 0.013, 0)
          .applyQuaternion(this.body.quaternion)
          .add(hips)
        solveJoint(knee, hip, heel, 0.529, s * (low ? 1.1 : lure ? 0.45 : 0.17), 0.09, low ? 0.62 : 1)
        this.limbs.limb(hip, knee, heel, legProfile, low ? 0.89 : lure ? 0.83 : 1)
      } else {
        this.spider(time, s, drive, charge, startle)
      }
      shoulder
        .set(0.179 * s * this.body.scale.x, widow ? 0.64 : 0.693, -0.044)
        .applyQuaternion(this.body.quaternion)
        .add(hips)
      const reach = (0.22 + 0.78 * pull) * hunt
      const wrist = b.palm.position
      if (low) {
        const plant = max(0, s * sin(gait + 0.23)) * drive
        wrist.set(s * (0.446 + 0.166 * plant), 0.102 + 0.231 * plant, 0.71 - 0.31 * stride)
      } else if (widow) {
        wrist.set(
          shoulder.x + s * (0.51 - 0.22 * reach),
          head.y - 0.28 + 0.14 * stride,
          head.z + 0.32 + 0.26 * reach,
        )
      } else {
        const grip = lure ? 0.64 + pull * 0.29 : reach
        wrist.set(
          shoulder.x + s * (0.139 + 0.104 * pull - 0.273 * grip),
          shoulder.y - 1.153 + 0.064 * abs(stride) + 0.54 * grip,
          shoulder.z + 0.07 - 0.295 * stride + grip * 0.755,
        )
      }
      wrist.x = mix(wrist.x + s * (0.29 * startle + 0.315 * lunge), s * 0.325, charge)
      wrist.y = mix(wrist.y + 0.67 * startle + 0.19 * lunge, 1.17 + 0.106 * s + 0.048 * q, charge)
      wrist.z = mix(wrist.z - 0.48 * startle, 0.196 + 0.095 * sin(time * 16 + s), charge)
      const bend = low ? 0.561 : widow ? 0.557 : 0.626
      solveJoint(
        elbow,
        shoulder,
        wrist,
        bend,
        s * (low ? 1.24 : 0.69),
        widow ? 1.02 : low ? 0.31 : -0.39,
        -0.95,
      )
      this.limbs.limb(shoulder, elbow, wrist, armProfile, low ? 1.11 : lure ? 0.83 : 1)
      const angle = widow ? -0.58 : low ? -1.26 : -0.11 - reach * 0.93 + 0.17 * stride
      b.palm.rotation.set(
        mix(angle, -0.48 - s * 0.43, charge),
        s * (0.22 + 0.37 * charge),
        s * mix(0.08 + 0.17 * stride + startle * 0.64, -1.11, charge),
      )
      b.palm.morphTargetInfluences![0] = mix(
        low ? 0.13 : 0.19 + 0.55 * pull,
        0.28 + 0.37 * sin(time * 21 + s),
        charge,
      )
    }
    this.limbs.upload()
  }
  private spider(time: number, side: number, drive: number, charge: number, recoil: number) {
    for (let i = 0; i < 3; i++) {
      const phase = time * 8.4 + i * 2.16 + side * 1.62
      const step = sin(phase) * drive
      const origin = this.legStart
        .set(side * 0.105, 0.084 + i * 0.165, -0.081)
        .applyQuaternion(this.body.quaternion)
        .add(this.hips)
      const knee = this.legKnee.set(
        side * (0.89 + i * 0.19 + 0.079 * step),
        mix(origin.y - 0.321 - i * 0.119 + 0.092 * step, 1.21 + 0.53 * (1 - i), charge),
        origin.z + 0.523 * (i - 1) + 0.14 * cos(phase),
      )
      const tip = this.legEnd.set(
        side * mix(0.51 + i * 0.243 + 0.128 * step, 0.67 + i * 0.13, charge),
        mix(3.465 - 0.291 * max(0, step) - recoil * 0.35, 1.51 + (i - 1) * 0.92, charge),
        mix((i - 1) * 0.87 + 0.315 * cos(phase), 0.19 + 0.166 * i, charge),
      )
      this.limbs.limb(origin, knee, tip, spiderProfile, 1 + 0.06 * sin(time * 3 + i))
    }
  }
}
