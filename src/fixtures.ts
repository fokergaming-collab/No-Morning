import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Keep the shop layout fixed across runs, independently of encounter RNG.
function seed(n: number) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Each family of props gets one draw call, irrespective of how much stock is left.
class Batch {
  matrices: T.Matrix4[] = []
  colors: T.Color[] = []
  put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: T.ColorRepresentation,
    pitch = 0,
    yaw = 0,
  ) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'))
    this.matrices.push(m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z))
    this.colors.push(new T.Color(color))
  }
  build(group: T.Group, material: T.Material, geo: T.BufferGeometry = new T.BoxGeometry()) {
    const mesh = new T.InstancedMesh(geo, material, this.colors.length)
    this.matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, this.colors[i])
    })
    group.add(mesh)
  }
}

function worn() {
  const rand = seed(37)
  return paint(1024, 512, (c) => {
    const img = c.createImageData(1024, 512)
    for (let i = 0; i < img.data.length; i += 4) {
      const shade = 196 + rand() * 55
      img.data[i] = img.data[i + 1] = img.data[i + 2] = shade
      img.data[i + 3] = 255
    }
    c.putImageData(img, 0, 0)
    for (let i = 0; i < 3800; i++) {
      const x = rand() * 1024,
        y = rand() * 512
      c.strokeStyle = rand() < 0.7 ? '#24190945' : '#ffffff85'
      c.lineWidth = rand() + 0.25
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + (rand() - 0.5) * 60, y + (rand() - 0.5) * 36)
      c.stroke()
    }
    for (let i = 0; i < 130; i++) {
      const x = rand() * 1024,
        y = rand() * 512
      for (let j = 0; j < 90; j++) {
        c.fillStyle = j % 3 ? '#1e120855' : '#622d1066'
        c.fillRect(
          x + Math.sin(j) * rand() * 19,
          y + Math.cos(j) * rand() * 12,
          rand() * 4,
          rand() * 3,
        )
      }
    }
    c.strokeStyle = '#4b392658'
    c.lineWidth = 2
    for (const x of [348, 575, 724]) {
      c.beginPath()
      c.arc(x, 44 + rand() * 68, 26, 0.1, 5.6)
      c.stroke()
    }
  })
}

function glass() {
  const rand = seed(16)
  return paint(256, 512, (c) => {
    const frost = c.createLinearGradient(0, 0, 0, 512)
    frost.addColorStop(0, '#e1fff7ee')
    frost.addColorStop(0.21, '#b6fce277')
    frost.addColorStop(0.6, '#a4dfcf59')
    frost.addColorStop(1, '#55877f8c')
    c.fillStyle = frost
    c.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 880; i++) {
      const x = rand() * 256,
        y = rand() * 512
      c.fillStyle = i % 3 ? '#eefefa6b' : '#000e1028'
      c.fillRect(x, y, rand() * 2.2, rand() * 3)
      if (i < 42) c.fillRect(x, y, rand() * 2, rand() * 116)
    }
    for (const x of [4, 17, 240, 244]) {
      c.fillStyle = '#edfff95c'
      c.fillRect(x, 0, rand() * 8, 512)
    }
  })
}

// Cylindrical packaging with a baked highlight from the fridge's two LED rails.
function packageShape(bottle: boolean) {
  const profile = bottle
    ? [
        [0.86, -0.5],
        [1, -0.46],
        [1, 0.17],
        [0.91, 0.24],
        [0.43, 0.34],
        [0.4, 0.48],
        [0.34, 0.5],
      ]
    : [
        [0.84, -0.5],
        [1, -0.45],
        [1, 0.45],
        [0.84, 0.5],
      ]
  const geo = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(0.5 * r, y)),
    10,
  )
  const pos = geo.attributes.position,
    color = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const k = 0.48 + x * x + 0.42 * pos.getY(i) + 1.4 * Math.exp(-((x + 0.305) ** 2) * 1400)
    color.push(k, k, k)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  return geo
}

// Each digit has its own pivot at the knuckle. The taper and hooked tips
// keep the silhouette legible through the narrow gap between the doors.
function makeClaw() {
  const arm = new T.Group()
  const hand = new T.Group()
  const fingers: T.Mesh[] = []
  const hide = new T.MeshStandardMaterial({
    color: 0x141d1b,
    metalness: 0.05,
    roughness: 0.31,
  })
  const joint = (x: number, y: number, z: number, r: number) =>
    new T.SphereGeometry(r, 8, 6).translate(x, y, z)
  const bone = (r0: number, r1: number, a: number[], b: number[]) => {
    const start = new T.Vector3().fromArray(a)
    const end = new T.Vector3().fromArray(b)
    const segment = new T.CylinderGeometry(r1, r0, start.distanceTo(end), 8)
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      end.clone().sub(start).normalize(),
    )
    const mid = start.lerp(end, 0.5)
    return segment.applyQuaternion(q).translate(mid.x, mid.y, mid.z)
  }
  const wrist = [0, 0.24, 0.53]
  arm.add(
    new T.Mesh(
      mergeGeometries([
        // A huddled shoulder inside the case, with a folded upper arm.
        joint(0, 0, 0, 1).scale(0.235, 0.4, 0.22).translate(-0.14, -0.59, 0.082),
        joint(-0.055, -0.28, 0.135, 0.152),
        bone(0.109, 0.077, [-0.05, -0.28, 0.13], [-0.264, -0.48, 0.24]),
        joint(-0.264, -0.48, 0.24, 0.086),
        bone(0.081, 0.048, [-0.264, -0.48, 0.24], wrist),
        bone(0.036, 0.019, [-0.21, -0.49, 0.24], [0.048, 0.24, 0.53]),
        joint(0, 0.24, 0.53, 0.061),
      ]),
      hide,
    ),
  )
  hand.position.fromArray(wrist)
  arm.add(hand)
  const palm: T.BufferGeometry[] = [
    joint(0, 0, 0, 1).scale(0.105, 0.147, 0.05).translate(0, 0.115, 0),
  ]
  for (let i = 0; i < 5; i++) {
    const thumb = i === 4
    const x = thumb ? 0.093 : (i - 1.5) * 0.068
    const y = thumb ? 0.111 : 0.258 - Math.abs(i - 2) * 0.025
    palm.push(bone(0.015, 0.029, [x * 0.29, 0.017, 0.008], [x, y, 0]))
    const length = thumb ? 0.095 : 0.15 - Math.abs(2 - i) * 0.018
    const tip = length * 1.74
    const finger = new T.Mesh(
      mergeGeometries([
        joint(0, 0, 0, 0.033),
        bone(0.027, 0.018, [0, 0, 0], [0, length, 0.02]),
        joint(0, length, 0.02, 0.024),
        bone(0.022, 0.016, [0, length, 0.02], [0, tip, 0.081]),
        joint(0, tip, 0.081, 0.019),
        bone(0.017, 0.01, [0, tip, 0.081], [0, tip + 0.038, 0.143]),
        bone(0.01, 0.001, [0, tip + 0.038, 0.143], [0, tip - 0.032, 0.197]),
      ]),
      hide,
    )
    finger.position.set(x, y, 0)
    finger.rotation.order = 'ZXY'
    finger.rotation.z = thumb ? -1.32 : (1.5 - i) * 0.27
    fingers.push(finger)
    hand.add(finger)
  }
  hand.add(new T.Mesh(mergeGeometries(palm), hide))
  return { arm, hand, fingers }
}

export class Fixtures {
  root = new T.Group()
  private hinge = new T.Group()
  private claw = makeClaw()
  private stock = new T.MeshBasicMaterial({ vertexColors: true })
  private cold = new T.MeshBasicMaterial()
  private mist = new T.MeshBasicMaterial({
    map: glass(),
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  private red = new T.MeshBasicMaterial()
  private haze = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: false,
  })
  private aura = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })

  constructor() {
    const map = worn()
    const metal = new T.MeshStandardMaterial({
      map,
      metalness: 0.27,
      roughness: 0.48,
      bumpMap: map,
      bumpScale: 0.0012,
      emissive: 0x030605,
    })
    const trim = new Batch()
    this.fridges(trim, metal)
    this.sign(trim)
    this.checkout(trim, metal)
    trim.build(this.root, metal)
    this.update(0, 1, 1, 0)
  }

  private fridges(trim: Batch, metal: T.Material) {
    const rand = seed(7403)
    const lit = new Batch(),
      cans = new Batch(),
      bottles = new Batch(),
      glassPanels = new Batch()
    const openTrim = new Batch(),
      openPane = new Batch()
    const palette = [0x963c28, 0x687874, 0x21533f, 0x155775, 0x888949, 0x814827, 0x365660, 0x8e665c]
    trim.put(0, 1.175, -12.49, 5.43, 2.35, 0.76, 0x212624)
    trim.put(0, 0.1, -12.077, 5.42, 0.19, 0.09, 0x343936)
    for (let i = 0; i < 5; i++)
      trim.put(0, 0.039 + i * 0.029, -12.028, 5.32, 0.014, 0.006, 0x060809)
    // Doors hinge on their left edge. Only one opens, the other five are batched.
    for (let bay = 0; bay < 6; bay++) {
      const x = (bay - 2.5) * 0.9
      // Failing ballast on the left. Its lamps, stock and frosted glass all
      // pick up correspondingly less light, even with the overhead power on.
      const power = [0.61, 0.21, 1.12, 1.38, 0.67, 0.95][bay]
      const tint = new T.Color([0xecfff3, 0xace2ef, 0xfcfff2, 0xdfffff, 0xe9f9ff, 0xdfffe9][bay])
      const cold = (color: T.ColorRepresentation) =>
        new T.Color(color).multiply(tint).multiplyScalar(power)
      const railLight = cold(new T.Color(1.75, 2.7, 2.14))
      const swing = bay === 2
      const tx = swing ? 0.45 : x,
        tz = swing ? 0 : -12
      const rail = swing ? openTrim : trim
      for (const sign of [-1, 1]) {
        rail.put(tx + sign * 0.423, 1.237, tz, 0.05, 2.08, 0.085, 0x161b1b)
        rail.put(tx, 1.237 + sign * 1.02, tz, 0.88, 0.056, 0.084, 0x242c2b)
        rail.put(tx + sign * 0.394, 1.237, tz + 0.014, 0.008, 2, 0.026, 0x8b9b93)
        rail.put(tx + 0.368, 1.16 + sign * 0.35, tz + 0.073, 0.027, 0.035, 0.092, 0x242a29)
        const litSide = sign === (bay % 2 === 0 ? -1 : 1)
        lit.put(
          x + sign * 0.377,
          1.23,
          -12.019,
          0.023,
          1.95,
          0.009,
          litSide ? railLight : cold(0x39817f),
        )
      }
      rail.put(tx + 0.368, 1.16, tz + 0.123, 0.035, 0.735, 0.046, 0x171b18)
      rail.put(tx + 0.374, 1.16, tz + 0.148, 0.009, 0.696, 0.006, 0x899083)
      ;(swing ? openPane : glassPanels).put(tx, 1.24, tz, 0.81, 2, 1, cold(0xe4fff6))
      lit.put(x, 1.24, -12.101, 0.827, 2, 0.012, cold(0x39635e))
      lit.put(x, 2.194, -12.059, 0.72, 0.061, 0.041, cold(new T.Color(3, 5, 4.2)))
      for (let row = 0; row < 5; row++) {
        const base = 0.278 + row * 0.383
        lit.put(x, base - 0.024, -12.091, 0.81, 0.032, 0.15, cold(0x4c6761))
        lit.put(x, base - 0.006, -12.043, 0.805, 0.012, 0.03, cold(0xbed9c9))
        const bottle = rand() > 0.24
        const count = bottle ? 8 : 9
        const h = bottle ? 0.26 + rand() * 0.064 : 0.171 + rand() * 0.037
        let body = palette[Math.floor(rand() * palette.length)]
        for (let i = 0; i < count; i++) {
          if (rand() < 0.104) continue
          const cx = x + 0.773 * ((i + 0.5) / count - 0.5)
          if (rand() < 0.24) body = palette[Math.floor(rand() * palette.length)]
          const shape = bottle ? bottles : cans
          const z = -12.065
          const w = 0.69 / count
          shape.put(cx, base + h * 0.5, z, w, h, w, cold(body))
          shape.put(
            cx,
            base + h * 0.4,
            z,
            w + 0.003,
            h * 0.34,
            w + 0.003,
            cold(rand() < 0.6 ? 0x9aaf93 : 0xb98d5a),
          )
          shape.put(
            cx,
            base + h,
            z,
            bottle ? 0.037 : w * 0.91,
            0.018,
            bottle ? 0.037 : w * 0.91,
            cold(0xced8c3),
          )
        }
      }
    }
    this.hinge.position.set(-0.9, 0, -12)
    this.root.add(this.hinge, this.claw.arm)
    openTrim.build(this.hinge, metal)
    openPane.build(this.hinge, this.mist, new T.PlaneGeometry())
    glassPanels.build(this.root, this.mist, new T.PlaneGeometry())
    lit.build(this.root, this.cold)
    cans.build(this.root, this.stock, packageShape(false))
    bottles.build(this.root, this.stock, packageShape(true))
    // Broad, soft spill at the bank and narrow glints along the lit rails.
    // Depth testing keeps foreground limbs and the moving door in silhouette.
    this.haze.map = paint(768, 440, (c) => {
      const glow = (x: number, y: number, w: number, h: number, alpha: number) => {
        c.save()
        c.translate(x, y)
        c.scale(w, h)
        c.globalAlpha = alpha
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, '#a5fff0')
        g.addColorStop(0.47, '#84ffe352')
        g.addColorStop(1, '#63dec800')
        c.fillStyle = g
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
      glow(384, 220, 375, 212, 0.44)
      for (let bay = 0; bay < 6; bay++) {
        const x = 384 + (bay - 2.5) * 90
        const power = bay === 1 ? 0.18 : bay === 4 ? 0.65 : 1
        glow(x, 123, 88, 102, power * 0.94)
        glow(x + (bay % 2 ? 38 : -38), 218, 34, 142, power)
      }
    })
    const spill = new T.Mesh(new T.PlaneGeometry(7.68, 4.4), this.haze)
    spill.position.set(0, 1.24, -11.78)
    this.root.add(spill)
  }

  private sign(trim: Batch) {
    const x = 1.55,
      y = 2.88,
      z = -12
    trim.put(x, y, z - 0.07, 1.2, 0.69, 0.086, 0x241011)
    for (const offset of [-0.412, 0.412])
      trim.put(x + offset, y, z - 0.44, 0.042, 0.32, 0.72, 0x262727)
    // Use the same bent-tube pattern for the tubes and their diffuse red bloom.
    const paths = [
      [
        [-0.464, 0.096],
        [-0.439, 0.168],
        [-0.374, 0.202],
        [-0.285, 0.193],
        [-0.238, 0.131],
        [-0.245, 0.065],
        [-0.313, -0.014],
        [-0.432, -0.125],
        [-0.459, -0.19],
        [-0.222, -0.19],
      ],
      [
        [0.081, 0.2],
        [-0.093, -0.064],
        [0.162, -0.064],
      ],
      [
        [0.089, 0.117],
        [0.089, -0.192],
      ],
      [
        [0.257, 0.2],
        [0.257, -0.19],
      ],
      [
        [0.489, 0.2],
        [0.489, -0.19],
      ],
      [
        [0.257, 0.012],
        [0.489, 0.012],
      ],
    ]
    const pieces = paths.map((p) => {
      const curve = new T.CatmullRomCurve3(
        p.map(([px, py]) => new T.Vector3(px, py, 0)),
        false,
        'catmullrom',
        0.16,
      )
      return new T.TubeGeometry(curve, p.length * 6, 0.018, 7, false)
    })
    const tubes = new T.Mesh(mergeGeometries(pieces), this.red)
    tubes.position.set(x, y, z)
    this.root.add(tubes)
    this.aura.map = paint(768, 512, (c) => {
      c.translate(384, 256)
      c.scale(256, -256)
      c.lineCap = c.lineJoin = 'round'
      c.strokeStyle = '#ff1508'
      c.shadowColor = '#ff0800'
      for (const blur of [65, 34, 11]) {
        c.shadowBlur = blur
        c.lineWidth = 0.043
        for (const p of paths) {
          c.beginPath()
          for (const [px, py] of p) c.lineTo(px, py)
          c.stroke()
        }
        c.lineWidth = 0.009
        c.strokeRect(-0.574, -0.315, 1.148, 0.63)
      }
      c.scale(1.5, 1)
      const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      glow.addColorStop(0, '#ff0a0088')
      glow.addColorStop(0.47, '#ff1b094d')
      glow.addColorStop(1, '#ff000000')
      c.fillStyle = glow
      c.fillRect(-1, -1, 2, 2)
    })
    const bloom = new T.Mesh(new T.PlaneGeometry(3, 2), this.aura)
    bloom.position.set(x, y, z + 0.03)
    this.root.add(bloom)
  }

  private checkout(trim: Batch, metal: T.MeshStandardMaterial) {
    const props = this.root
    trim.put(0, 0.732, -0.384, 2.7, 0.076, 0.86, 0x675f51)
    trim.put(0, 0.765, -0.812, 2.7, 0.022, 0.021, 0xb7b9aa)
    trim.put(0, 0.771, -0.788, 2.7, 0.004, 0.008, 0x302a1e)
    const register = new T.Group()
    register.position.set(-0.504, 0.813, -0.62)
    register.rotation.y = 0.18
    props.add(register)
    const casing = metal.clone()
    casing.color.setHex(0x383c39)
    const shell = (w: number, h: number, d: number, x: number, y: number, z: number, pitch = 0) => {
      const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.009), casing)
      mesh.position.set(x, y, z)
      mesh.rotation.x = pitch
      register.add(mesh)
    }
    shell(0.34, 0.042, 0.332, 0, -0.021, 0)
    shell(0.34, 0.056, 0.332, 0, 0.028, 0)
    shell(0.332, 0.065, 0.222, 0, 0.069, 0.03, -0.125)
    shell(0.332, 0.115, 0.109, 0, 0.103, -0.097, -0.31)
    shell(0.216, 0.084, 0.063, -0.043, 0.168, -0.089, -0.5)
    const display = paint(416, 130, (c) => {
      c.fillStyle = '#001210'
      c.fillRect(0, 0, 416, 130)
      c.font = 'bold 34px monospace'
      c.fillStyle = '#62eec3'
      c.shadowColor = '#42ffe3'
      c.shadowBlur = 10
      c.fillText('SUMA', 24, 53)
      c.fillText('PLN', 24, 103)
      c.textAlign = 'right'
      c.font = 'bold 60px monospace'
      c.fillText('0.00', 392, 87)
      c.fillStyle = '#031d214d'
      for (let i = 0; i < 130; i += 4) c.fillRect(0, i, 416, 1)
    })
    const lcd = new T.Mesh(
      new T.PlaneGeometry(0.184, 0.0575),
      new T.MeshBasicMaterial({ map: display }),
    )
    lcd.rotation.x = -0.5
    lcd.position.set(-0.043, 0.184, -0.059)
    register.add(lcd)
    const keys = new Batch()
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 5; j++) {
        const color = i === 8 ? (j === 0 ? 0xb44231 : 0x255e54) : i < 3 ? 0x9a907a : 0x1d2424
        keys.put(
          (i - 4) * 0.033,
          0.121 - j * 0.004,
          0.002 + j * 0.032,
          0.028,
          0.017,
          0.026,
          color,
          -0.13,
        )
      }
    }
    keys.build(register, metal, new RoundedBoxGeometry(1, 1, 1, 1, 0.12))
    const thermal = paint(192, 540, (c) => {
      c.fillStyle = '#f0eee3'
      c.fillRect(0, 0, 192, 540)
      c.fillStyle = '#383736'
      c.textAlign = 'center'
      c.font = 'bold 14px monospace'
      c.fillText('PARAGON FISKALNY', 96, 42)
      c.font = '11px monospace'
      const rand = seed(18)
      for (let j = 0; j < 22; j++) {
        c.fillText('TOWAR ' + (420 + j) + '     ' + (rand() * 25).toFixed(2), 96, 68 + j * 16)
      }
      for (let i = 21; i < 164; i += 4) c.fillRect(i, 440, rand() * 3, 50)
    })
    const slip = new T.PlaneGeometry(0.069, 0.197, 1, 32)
    const p = slip.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = (0.0985 - p.getY(i)) / 0.197
      p.setY(i, 0.194 - 0.032 * t - 0.04 * t * t + 0.007 * Math.sin(t * 7))
      p.setZ(i, -0.137 + 0.181 * t)
    }
    slip.computeVertexNormals()
    const receipt = new T.Mesh(
      slip,
      new T.MeshStandardMaterial({ map: thermal, side: T.DoubleSide, roughness: 0.95 }),
    )
    receipt.position.x = 0.109
    register.add(receipt)
    const coins = new Batch()
    for (const [x, z, r] of [
      [-0.328, -0.769, 0.015],
      [-0.31, -0.724, 0.012],
      [-0.367, -0.753, 0.013],
      [-0.277, -0.749, 0.011],
    ]) {
      coins.put(x, 0.772, z, r, 0.003, r, r > 0.013 ? 0xceb885 : 0x857149)
      coins.put(x, 0.774, z, r * 0.82, 0.001, r * 0.82, 0x76664d)
    }
    coins.build(props, metal, new T.CylinderGeometry(1, 1, 1, 20))
  }

  update(time: number, fridge: number, neon: number, door: number) {
    const power = 0.008 + fridge * 0.97
    this.stock.color.setRGB(0.63 * power, power, 0.92 * power)
    this.cold.color.setRGB(0.73 * power, power, 0.94 * power)
    this.mist.opacity = 0.12 + 0.48 * fridge
    this.mist.color.setScalar(0.035 + 0.965 * fridge)
    this.hinge.rotation.y = -door * 1.26
    const { arm, hand, fingers } = this.claw
    const reach = T.MathUtils.smoothstep(door, 0.4, 0.97)
    arm.visible = reach > 0
    if (arm.visible) {
      arm.position.set(-0.3, 0.78 + 0.24 * reach, -12.98 + 0.95 * reach)
      hand.rotation.z = 0.46 - 0.68 * reach + Math.sin(time * 5.7) * 0.045
      hand.rotation.x = -0.16 + 0.24 * reach
      fingers.forEach((finger, i) => {
        finger.rotation.x = 1.1 * (1 - reach) + 0.23 + 0.41 * Math.sin(time * 5.1 + i * 1.35)
      })
    }
    const strength = neon * (0.97 + 0.03 * Math.sin(time * 32))
    this.red.color.setRGB(3.35 * strength, 0.66 * strength, 0.45 * strength)
    this.haze.opacity = 0.16 * fridge
    this.aura.opacity = strength
  }
}
