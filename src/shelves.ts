import * as T from 'three'

// Coordinates in the product atlas. Every package uses one tile for the
// entire wrapper, including the back panel.
const TIN = 0,
  POP = 6,
  PET = 12,
  JAR = 18,
  BOX = 24,
  BAG = 30
const STEEL = 36,
  POST = 37,
  BACK = 38,
  TRIM = 39,
  CAP = 40,
  INFO = 41,
  PRICE = 42
const flavors = [
  ['Pomidory', 'Groszek', 'Kukurydza', 'Fasola', 'Tuńczyk', 'Gulasz'],
  ['Kola', 'VOLT', 'Fresh!', 'Tonic', 'LIME', 'SODA'],
  ['Cola', 'Rosa', 'Limo', 'Nektar', 'Kola', 'Górska'],
  ['Ogórki', 'Oliwki', 'Wiśnia', 'Chrzan', 'Morela', 'Papryka'],
  ['Frost', 'Miodki', 'Choco', 'Musli', 'Płatki', 'Kakao'],
  ['Chipsy', 'Chips', 'Chrup!', 'Czips', 'Chips', 'Solone'],
]

// Keep shelf dressing stable across retries without touching gameplay RNG.
function randomStream() {
  let state = 1437
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
}

function packageAtlas() {
  const rng = randomStream()
  const palette = ['#b52f1c', '#284e67', '#d8952d', '#813520', '#46723c', '#71402a']
  const cream = '#fff2ca'
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')!
  const rect = (col: string | CanvasGradient, x = 0, y = 0, w = 256, h = 256) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const oval = (col: string, x: number, y: number, rx: number, ry: number, tilt = 0) => {
    c.beginPath()
    c.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2)
    c.fillStyle = col
    c.fill()
  }
  function print(
    str: string,
    x: number,
    y: number,
    size: number,
    width: number,
    ink: string,
    font = 'Arial',
  ) {
    c.fillStyle = ink
    c.font = '900 ' + size + 'px ' + font
    c.textAlign = 'center'
    c.fillText(str, x, y, width)
  }
  function barcode(x: number, y: number, w: number, h: number) {
    rect('#e7dec6', x, y, w, h)
    for (let i = 3; i < w - 3; i += 2 + rng() * 2)
      rect('#131715', x + i, y + 2, 1 + rng() * 1.5, h * 0.82)
  }
  function cover(tile: number) {
    const flavor = tile % 6,
      kind = tile - flavor
    const main = palette[flavor],
      accent = palette[(flavor + 3) % 6]
    rect(kind === BOX && flavor % 2 === 0 ? '#efe3bd' : main)
    const drink = kind === PET || kind === POP
    const side = kind !== BOX && kind !== BAG
    if (kind === JAR || kind === PET) {
      rect(
        kind === JAR
          ? ['#5b6221', '#636032', '#5c101c', '#baa877', '#b2550c', '#922611'][flavor]
          : ['#311209', '#89a6a2', '#264e24', '#df7320', '#26100c', '#3d5d67'][flavor],
      )
      for (let i = 0; i < 80; i++) {
        oval('#10080832', rng() * 256, rng() * 256, 10 + 10 * rng(), 8 + 5 * rng(), rng() * 2)
      }
      for (let y = 213; y < 246; y += 9) {
        rect('#06030266', 0, y, 256, 2)
        rect('#cae4df42', 0, y + 3, 256, 1)
      }
      rect(main, 0, kind === JAR ? 88 : 115, 256, kind === JAR ? 120 : 95)
      rect(flavor % 2 ? accent : '#942417', 0, 0, 256, kind === JAR ? 39 : 28)
      for (let x = 0; x < 256; x += 6) rect('#1a141234', x, 0, 2, kind === JAR ? 39 : 27)
      rect('#fffde392', 0, 3, 256, 3)
      rect('#0009099a', 0, kind === JAR ? 34 : 27, 256, 4)
    }

    if (drink) {
      c.save()
      c.translate(128, kind === PET ? 165 : 121)
      c.rotate(-0.16)
      c.scale(1, kind === PET ? 0.54 : 1)
      oval(cream, 0, 0, 52, 61)
      oval(accent, 0, 0, 50, 54)
      rect('#ebbb63', -85, 12, 170, 7)
      rect(main, -57, -32, 114, 64)
      print(flavors[kind / 6][flavor], 1, 24, 63, 92, '#201711', 'Georgia')
      print(flavors[kind / 6][flavor], 0, 18, 63, 92, cream, 'Georgia')
      print('ORIGINAL', 0, -39, 14, 55, cream)
      print('CLASSIC', 0, 49, 14, 53, cream)
      c.restore()
    } else {
      c.save()
      c.translate(128, kind === JAR ? 143 : 123)
      c.scale(side ? 0.49 : 1, kind === JAR ? 0.48 : 1)
      c.rotate(flavor % 2 ? 0.054 : -0.06)
      oval('#0a090832', 5, 52, 104, 61)
      oval('#ebc17e', 0, 50, 99, 61)
      oval('#68361b', 0, 52, 89, 51)
      // Handful of cereal, vegetables, or potato chips.
      for (let i = 0; i < 37; i++) {
        const theta = rng() * Math.PI * 2,
          r = Math.sqrt(rng())
        const x = 75 * r * Math.sin(theta),
          y = 49 + 47 * r * Math.cos(theta)
        const chip = kind === BAG
        const color =
          kind === BOX || chip
            ? flavor === 2
              ? '#9e572a'
              : '#e5af53'
            : ['#bd401a', '#62862d', '#edb232', '#834029', '#d49d66', '#9b4026'][flavor]
        const angle = rng() * 3.14
        oval('#532908', x, y + 3, chip ? 27 : 13, chip ? 14 : 11, angle)
        oval(color, x, y, chip ? 27 : 13, chip ? 14 : 11, angle)
        oval('#ffe28aab', x - 3, y - 5, 6, 2, angle)
      }
      c.rotate(-0.05)
      oval(accent, 0, -41, 120, 49)
      oval('#e8b359', 0, -50, 118, 45)
      oval(main, 0, -47, 116, 43)
      const word = flavors[kind / 6][flavor]
      print(word, 3, -15, 89, 217, '#301507', 'Georgia')
      print(word, 0, -21, 89, 217, cream, 'Georgia')
      print(kind === BAG ? 'KLASYCZNE' : 'TRADYCJA', 0, -91, 15, 113, cream)
      c.restore()
    }
    if (side) {
      for (const x of [3, 199]) {
        rect('#efddbcbd', x, 124, 54, 42)
        for (let i = 0; i < 6; i++) rect('#281909b8', x + 2, 128 + 6 * i, 36 + rng() * 15, 3)
      }
      barcode(205, 172, 46, 29)
      for (const x of [40, 82, 156, 194]) {
        const glint = c.createLinearGradient(x - 10, 0, x + 10, 0)
        glint.addColorStop(0, '#e5faff00')
        glint.addColorStop(0.5, '#e5faff35')
        glint.addColorStop(1, '#e5faff00')
        rect(glint, x - 10, 0, 20, 256)
      }
    }
    if (kind === POP || kind === TIN) {
      for (const y of [0, 244]) {
        rect('#a39c83', 0, y, 256, 12)
        rect('#e0d9c9', 0, y + 2, 256, 4)
        rect('#3c362d', 0, y + 8, 256, 3)
      }
      if (kind === TIN)
        for (let y = 15; y < 238; y += 16) {
          rect('#11080522', 0, y, 256, 3)
          rect('#ffffed30', 0, y + 3, 256, 1)
        }
    }
    if (kind === BAG) {
      for (let x = 0; x < 256; x += 6) for (const y of [0, 242]) rect('#28201466', x, y, 3, 14)
      for (let i = 0; i < 62; i++) {
        const x = rng() * 256,
          y = rng() < 0.5 ? 0 : 256
        c.fillStyle = i % 2 ? '#fffbd447' : '#27140938'
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + 7, y)
        c.lineTo(x + rng() * 46 - 23, y + (y === 0 ? 1 : -1) * rng() * 95)
        c.fill()
      }
    }
    const shade = c.createLinearGradient(0, 0, 256, 0)
    shade.addColorStop(0, '#04040462')
    shade.addColorStop(0.27, '#04040400')
    shade.addColorStop(0.69, '#04040400')
    shade.addColorStop(1, '#0404046a')
    rect(shade)
  }
  for (let i = 0; i < 54; i++) {
    c.save()
    c.translate((i % 8) * 256, Math.floor(i / 8) * 256)
    c.beginPath()
    c.rect(0, 0, 256, 256)
    c.clip()
    if (i < STEEL) cover(i)
    else if (i === BACK || i === POST) {
      rect(i === BACK ? '#35372f' : '#545d5c')
      const n = i === BACK ? 16 : 6
      for (let y = 0; y < 256; y += 256 / n)
        for (let x = 0; x < 256; x += 256 / n) {
          if (i === POST && x > 0 && x < 220) continue
          rect('#aaa899', x + 5, y + 5, 7, 9)
          rect('#131916', x + 5, y + 4, 7, 9)
        }
    } else if (i === TRIM || i === STEEL) {
      rect('#5b615c')
      if (i === TRIM) {
        rect('#282f2e', 0, 31, 256, 192)
        rect('#928468', 0, 175, 256, 12)
        rect('#b1b8b7', 0, 7, 256, 14)
        rect('#101211', 0, 208, 256, 48)
      }
      // Rust freckles and broad abrasions must survive the lowest mips.
      for (let j = 0; j < 46; j++) {
        const x = rng() * 256,
          y = rng() * 256
        oval('#35190469', x, y, 3 + rng() * 6, 13 + rng() * 39, rng() * 0.13)
        for (let l = 0; l < 5; l++) {
          oval(
            l % 2 ? '#140e094b' : '#83381548',
            x + 14 * rng() - 7,
            y + 52 * rng() - 26,
            2 + rng() * 6,
            3 + rng() * 17,
          )
        }
      }
      for (let j = 0; j < 800; j++) {
        rect(j % 2 ? '#48180343' : '#f6eadb4a', rng() * 256, rng() * 256, rng() * 3, rng() * 7)
      }
    } else if (i === CAP) {
      rect('#777a74')
      oval('#adafa9', 128, 128, 117, 117)
      oval('#434537', 128, 128, 107, 107)
      oval('#979c8e', 128, 128, 101, 101)
      oval('#4e4b45', 128, 83, 48, 35)
      oval('#dfddd2', 128, 130, 25, 48)
    } else if (i === INFO) {
      rect('#bd9b60')
      rect('#e3d5bc', 22, 15, 212, 221)
      for (let j = 28; j < 173; j += 8) rect('#28211d', 33, j, 160 + rng() * 38, 4)
      barcode(39, 180, 167, 42)
    } else {
      rect(i % 4 === 0 ? '#ebbf49' : '#efe9ce')
      rect(i % 4 === 0 ? '#b42310' : '#334135', 0, 0, 256, 40)
      print(i % 4 === 0 ? 'PROMOCJA' : 'CENA ZA SZTUKĘ', 128, 32, 31, 217, cream)
      print(2 + (i % 8) + ', ' + (i % 2 ? '99' : '49'), 130, 177, 154, 215, '#171912')
      barcode(19, 191, 147, 50)
      print('PLN', 204, 229, 32, 62, '#161c16')
    }
    c.restore()
  }
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}

// Static geometry is packed in three batches. AO is baked into the vertex
// colors; light direction and specular highlights respond to the scene.
class Batch {
  pos: number[] = []
  uv: number[] = []
  colors: number[] = []
  idx: number[] = []
  side = 1
  depth = 0
  height = 0
  row = 0
  shade = 1
  place(side: number, depth: number, height: number, row: number, shade: number) {
    this.side = side
    this.depth = depth
    this.height = height
    this.row = row
    this.shade = shade
  }
  vertex(x: number, y: number, z: number, tile: number, u: number, v: number, ao = 1) {
    this.pos.push(this.side * (this.depth - z), this.height + y, -this.row + this.side * x)
    this.uv.push(
      ((tile % 8) + 0.015 + u * 0.97) / 8,
      1 - (Math.floor(tile / 8) + 0.985 - v * 0.97) / 8,
    )
    const light = ao * this.shade
    this.colors.push(light, light, light)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d)
  }
  panel(w: number, h: number, z: number, tile: number, tilt = 0) {
    const i = this.pos.length / 3,
      a = w / 2,
      b = h / 2
    this.vertex(-a, -b - tilt, z, tile, 0, 0)
    this.vertex(a, -b + tilt, z, tile, 1, 0)
    this.vertex(a, b + tilt, z, tile, 1, 1)
    this.vertex(-a, b - tilt, z, tile, 0, 1)
    this.quad(i, i + 1, i + 2, i + 3)
  }
  box(
    width: number,
    h: number,
    depth: number,
    face: number,
    side = STEEL,
    product = false,
    rotation = 0,
  ) {
    const a = width / 2,
      d = depth / 2
    const corners = [
      [-a, d],
      [a, d],
      [a, -d],
      [-a, -d],
    ].map(([x, z]) => [
      x * Math.cos(rotation) + z * Math.sin(rotation),
      z * Math.cos(rotation) - x * Math.sin(rotation),
    ])
    for (let j = 0; j < 4; j++) {
      const i = this.pos.length / 3
      for (let k = 0; k < 2; k++) {
        const [x, z] = corners[(j + k) % 4],
          tile = j === 0 ? face : side
        const ao = z < 0 ? 0.3 : 1
        this.vertex(x, 0, z, tile, k, 0, ao * (product ? 0.57 : 0.8))
        this.vertex(x, h, z, tile, k, 1, ao)
      }
      this.quad(i, i + 2, i + 3, i + 1)
    }
    for (let j = 0; j < 2; j++) {
      const i = this.pos.length / 3
      for (const [x, z] of corners) {
        this.vertex(
          x,
          h * j,
          z,
          product ? face : STEEL,
          x < 0 ? 0 : 1,
          z < 0 ? 1 : 0,
          (z < 0 ? 0.2 : 0.8) * (j ? 1 : 0.27),
        )
      }
      if (j) this.quad(i, i + 1, i + 2, i + 3)
      else this.quad(i + 3, i + 2, i + 1, i)
    }
  }
  mesh(map: T.Texture, roughness: number, metalness: number) {
    const geo = new T.BufferGeometry()
    geo.setIndex(this.idx)
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    return new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ map, roughness, metalness, vertexColors: true }),
    )
  }
}

const profiles: Record<number, number[][]> = {
  [TIN]: [
    [0, 1],
    [0.05, 0.98],
    [0.95, 0.98],
    [1, 1],
  ],
  [POP]: [
    [0, 0.81],
    [0.05, 1],
    [0.92, 1],
    [1, 0.85],
  ],
  [PET]: [
    [0, 0.83],
    [0.05, 1],
    [0.63, 1],
    [0.7, 0.93],
    [0.86, 0.34],
    [1, 0.35],
  ],
  [JAR]: [
    [0, 0.91],
    [0.07, 1],
    [0.77, 1],
    [0.85, 0.86],
    [1, 0.88],
  ],
}

function packageMesh(
  b: Batch,
  kind: number,
  tile: number,
  r: number,
  h: number,
  n: number,
  turn: number,
) {
  if (kind === BOX) {
    b.box(r * 1.94, h, 0.087, tile, INFO, true, turn * 0.32)
    return
  }
  if (kind === BAG) {
    for (let j = 0; j < 4; j++) {
      const base = b.pos.length / 3,
        v = [0, 0.18, 0.72, 1][j]
      for (let i = 0; i < 5; i++) {
        const u = i * 0.25
        const bulge = Math.sin(Math.PI * u) * (j === 0 || j === 3 ? 0.07 : 0.64)
        b.vertex(
          (u - 0.5) * 2 * r * (1 - bulge * 0.08),
          h * (v + v * turn * 0.07 * (u - 0.5)),
          r * (bulge + 0.062 * Math.sin(i * 3 + j + turn * 10) - turn * (u - 0.5) * 0.8),
          tile,
          u,
          v,
          j === 0 ? 0.39 : 0.89 + bulge * 0.11,
        )
        if (i && j) b.quad(base + i - 6, base + i - 5, base + i, base + i - 1)
      }
    }
    return
  }
  const rings = profiles[kind]
  for (let j = 0; j < rings.length; j++) {
    const [y, rad] = rings[j],
      base = b.pos.length / 3
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        a = (u - 0.5) * Math.PI * 2 + turn
      b.vertex(
        Math.sin(a) * r * rad,
        y * h,
        Math.cos(a) * r * rad,
        tile,
        u,
        y,
        (0.77 + 0.23 * Math.cos(a)) * (j === 0 ? 0.28 : j === 1 ? 0.72 : 1),
      )
      if (i && j) {
        const k = base + i
        b.quad(k - n - 2, k - n - 1, k, k - 1)
      }
    }
  }
  if (b.height < 1.15) {
    const base = b.pos.length / 3
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + turn,
        x = Math.sin(a),
        z = Math.cos(a),
        radius = r * rings[rings.length - 1][1]
      b.vertex(x * radius, h, z * radius, CAP, 0.5 + x * 0.5, 0.5 + z * 0.5)
      if (i >= 2) b.idx.push(base, base + i - 1, base + i)
    }
  }
}

export class Shelves {
  root = new T.Group()
  constructor() {
    const metal = new Batch(),
      gloss = new Batch(),
      paper = new Batch()
    const rng = randomStream()
    const span = 9.55 / 7
    const levels = [0.1, 0.44, 0.77, 1.1, 1.435, 1.77]
    for (const s of [-1, 1]) {
      for (let bay = 0; bay < 7; bay++) {
        const start = 1.05 + bay * span,
          mid = start + span * 0.5
        metal.place(s, 2.15, 0, mid, 0.35)
        metal.box(span, 2.05, 0.034, BACK)
        for (let l = 0; l < levels.length; l++) {
          const y = levels[l]
          const wear = 0.6 + 0.34 * rng()
          metal.place(s, 1.91, y - 0.043, mid, wear)
          metal.box(span, 0.037, 0.52, TRIM)
          metal.place(s, 1.906, y - 0.006, mid, 0.82 * wear)
          metal.box(span, 0.006, 0.53, STEEL)
          const left = s < 0
          // Merchandising runs across adjacent bays. Preserve the prominent
          // cereal and snack rows nearest the register in every run.
          const layout = left
            ? [
                [PET, JAR, PET, TIN, BAG, BOX],
                [PET, JAR, TIN, BAG, BOX, POP],
                [JAR, PET, POP, TIN, BAG, TIN],
                [TIN, BAG, BOX, POP, PET, JAR],
                [BOX, PET, JAR, BOX, POP, TIN],
                [POP, BOX, PET, TIN, JAR, PET],
                [TIN, PET, POP, JAR, BOX, BAG],
              ]
            : [
                [PET, JAR, BAG, POP, PET, TIN],
                [PET, PET, BAG, TIN, BOX, JAR],
                [POP, TIN, JAR, BAG, PET, BOX],
                [JAR, BOX, TIN, POP, TIN, BAG],
                [PET, BAG, BOX, TIN, POP, TIN],
                [JAR, POP, TIN, PET, BAG, BOX],
                [TIN, PET, BAG, JAR, BOX, POP],
              ]
          const kind = layout[bay][l]
          const large = kind === BAG || kind === BOX
          const count =
            kind === BAG ? 5 : kind === BOX ? 6 : kind === JAR ? 11 : kind === POP ? 14 : 12
          const pitch = (span - 0.066) / count
          const r = pitch * 0.466
          const height =
            kind === BAG
              ? 0.271
              : kind === BOX
                ? l === 5
                  ? 0.363
                  : 0.275
                : kind === PET
                  ? l === 5
                    ? 0.352
                    : 0.265
                  : kind === JAR
                    ? 0.191
                    : kind === POP
                      ? 0.195
                      : 0.159
          let variant = kind
          for (let i = 0; i < count; i++) {
            const z = start + 0.033 + pitch * (i + 0.5)
            if (i % (large ? 2 : 4) === 0) {
              variant = kind + Math.floor(rng() * 6)
              paper.place(s, 1.636, y - 0.03, z, 1.25)
              paper.panel(0.105, 0.055, 0, PRICE + Math.floor(rng() * 12), (rng() - 0.5) * 0.012)
            }
            if (large && bay < 3)
              variant = kind + [1, 2, 3, 0, 4, 5][(i + bay + (left ? 0 : 3)) % 6]
            const batch = large ? paper : gloss
            const reserved = l === 3 && (Math.abs(z - 3.4) < 0.115 || Math.abs(z - 5.6) < 0.115)
            let support = 0
            for (let row = 1; row >= 0; row--) {
              if (rng() < (large && bay < 2 ? 0.01 : 0.08) || (!row && reserved)) continue
              batch.place(
                s,
                (large ? 1.648 : 1.682) + r + row * Math.max(0.13, pitch * 0.78) + rng() * 0.02,
                y,
                z + (rng() - 0.5) * 0.009,
                (row ? 0.31 : large ? 1.55 : 1) * (0.83 + rng() * 0.18),
              )
              if (!row) support = batch.depth
              packageMesh(
                batch,
                kind,
                variant,
                r,
                height * (large ? 0.955 + 0.045 * rng() : 1),
                row ? 6 : z < 4 ? 12 : 8,
                s * (0.29 + rng() * 0.57),
              )
            }
            if (kind === TIN && rng() < 0.75 && support) {
              gloss.place(s, support, y + height, z, 0.86)
              packageMesh(gloss, kind, variant, r, 0.129, 8, s * rng())
            }
          }
        }
      }
      for (let i = 0; i <= 7; i++) {
        const z = 1.05 + span * i
        metal.place(s, 1.682, 0, z, 0.72)
        metal.box(0.042, 2.08, 0.079, POST)
        metal.place(s, 1.676, 0, z, 0.55)
        metal.box(0.078, 0.136, 0.11, STEEL)
      }
    }
    const map = packageAtlas()
    this.root.add(
      metal.mesh(map, 0.56, 0.34),
      gloss.mesh(map, 0.21, 0.12),
      paper.mesh(map, 0.61, 0.03),
    )
  }
}
