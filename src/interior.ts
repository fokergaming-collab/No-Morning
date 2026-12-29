import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Small pools of light, hanging conduits and worn commercial fixtures overhead.
function graphic(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function haze() {
  return graphic(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.15, '#ffffff8a')
    g.addColorStop(0.47, '#ffffff27')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export class Interior {
  root = new T.Group()
  private light = new T.MeshBasicMaterial({ color: 0xdeffef })
  private fog = new T.SpriteMaterial({
    map: haze(),
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    color: 0x84fede,
  })
  private sign = new T.Group()
  private dust: T.Points
  private spark: T.Points
  private scatter = new T.ShaderMaterial({
    uniforms: { amount: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
    varying vec2 v;
    uniform float amount;
    void main() {
      float spread=.04+.48*(1.-v.y);
      float x=(v.x-.5)/spread;
      float falloff=smoothstep(.04,.87,v.y)*(1.-smoothstep(.93,1.,v.y));
      float lens=exp(-x*x*3.)*falloff;
      gl_FragColor=vec4(.34,.95,.8,amount*lens*pow(v.y,3.));
    }`,
  })
  private silhouette = new T.Group()
  constructor(tiles: T.Texture) {
    const noisy = tiles.clone()
    noisy.wrapS = noisy.wrapT = T.RepeatWrapping
    noisy.repeat.set(3, 5)
    noisy.needsUpdate = true
    const attic = new T.Mesh(
      new T.BoxGeometry(8, 0.08, 16),
      new T.MeshStandardMaterial({ color: 0x373f3d, map: noisy, roughness: 0.97 }),
    )
    attic.position.set(0, 3.54, -6)
    this.root.add(attic)
    const parts: T.BufferGeometry[] = []
    function add(g: T.BufferGeometry, color: number, x: number, y: number, z: number) {
      const rgb = new T.Color(color)
      const n = g.getAttribute('position').count
      const tint = new T.BufferAttribute(new Float32Array(n * 3), 3)
      for (let i = 0; i < n; i++) tint.setXYZ(i, rgb.r, rgb.g, rgb.b)
      parts.push(g.setAttribute('color', tint).translate(x, y, z))
    }
    function box(x: number, y: number, z: number, w: number, h: number, d: number, col: number) {
      add(new T.BoxGeometry(w, h, d), col, x, y, z)
    }
    const steel = 0x5d645e,
      tar = 0x292f2c
    box(0, 1.75, -13.02, 8, 3.5, 0.1, 0x3c4740)
    for (const side of [-1, 1]) {
      box(side * 3.9, 1.75, -5, 0.08, 3.5, 17, 0x454947)
      for (let k = 0; k < 6; k++) box(side * (0.3 + k * 0.6), 3.493, -6, 0.021, 0.022, 15, steel)
      for (const [x, r, col] of [
        [0.72, 0.026, steel],
        [0.91, 0.067, tar],
        [1.08, 0.044, 0x92302a],
        [2.12, 0.148, steel],
      ]) {
        add(new T.CylinderGeometry(r, r, 14, 12).rotateX(Math.PI / 2), col, x * side, 3.27, -6)
        for (let z = 2; z < 13; z += 2)
          add(
            new T.CylinderGeometry(r + 0.01, r + 0.01, 0.055, 12).rotateX(Math.PI / 2),
            steel,
            x * side,
            3.27,
            -z,
          )
      }
      for (let k = 0; k < 6; k++) {
        box(side * 1.23, 3.193, -2 * k - 1.6, 1.33, 0.034, 0.05, steel)
        box(side * 0.615, 3.36, -2 * k - 1.6, 0.02, 0.29, 0.02, tar)
      }
    }
    for (let i = 0; i < 24; i++) box(0, 3.49, -i * 0.6, 7, 0.025, 0.02, steel)
    for (const x of [-1.4, 1.78]) {
      const cable = new T.CatmullRomCurve3([
        new T.Vector3(x, 3.27, -2),
        new T.Vector3(x + 0.08, 2.87, -3.22),
        new T.Vector3(x - 0.26, 3.23, -4.88),
        new T.Vector3(x - 0.45, 2.65, -7),
        new T.Vector3(x, 3.18, -9),
      ])
      add(new T.TubeGeometry(cable, 48, 0.011, 5, false), tar, 0, 0, 0)
    }
    for (const z of [-2.1, -5.58, -9.6]) {
      box(0, 3.15, z, 0.26, 0.1, 1.54, steel)
      box(0, 3.09, z, 0.21, 0.03, 1.42, tar)
      for (const side of [-1, 1]) {
        box(0, 3.33, z + side * 0.66, 0.022, 0.34, 0.018, steel)
        box(0, 3.06, z + side * 0.72, 0.24, 0.085, 0.044, steel)
        const tube = new T.CylinderGeometry(0.026, 0.026, 1.42, 12).rotateX(Math.PI / 2)
        if (z !== -5.58) add(tube, 0x5e645d, 0.052 * side, 3.047, z)
        else {
          const on = new T.Mesh(tube, this.light)
          on.position.set(0.052 * side, 3.047, z)
          this.root.add(on)
        }
      }
    }
    const lamp = new T.Sprite(this.fog)
    lamp.position.set(0, 3, -4.85)
    lamp.scale.set(1.86, 1.48, 1)
    const shaft = new T.Mesh(new T.PlaneGeometry(3.55, 3.14), this.scatter)
    shaft.position.set(0, 1.58, -5.27)
    this.root.add(lamp, shaft)
    const signMap = graphic(512, 340, (c) => {
      c.fillStyle = '#182321'
      c.fillRect(0, 0, 512, 340)
      c.strokeStyle = '#cbb88b'
      c.lineWidth = 7
      c.strokeRect(12, 12, 488, 316)
      c.fillStyle = '#eee4c6'
      c.textAlign = 'center'
      c.font = 'bold 34px monospace'
      c.fillText('A L E J K A', 256, 65)
      c.font = 'bold 255px Arial'
      c.fillText('03', 256, 281)
      for (let i = 0; i < 2400; i++) {
        c.fillStyle = i % 2 ? '#0c100e6a' : '#5f462352'
        c.fillRect(Math.random() * 512, Math.random() * 340, Math.random() * 5, Math.random() * 9)
      }
    })
    const plaque = new T.Mesh(
      new T.BoxGeometry(0.61, 0.405, 0.036),
      new T.MeshStandardMaterial({
        map: signMap,
        roughness: 0.48,
        emissiveMap: signMap,
        emissive: 0x5e493a,
      }),
    )
    plaque.position.y = -0.83
    this.sign.add(plaque)
    this.sign.position.set(-1.32, 3.44, -3.96)
    for (const side of [-1, 1]) {
      const chain = new T.Mesh(
        new T.CylinderGeometry(0.005, 0.005, 0.63, 5),
        new T.MeshStandardMaterial({ color: steel }),
      )
      chain.position.set(0.24 * side, -0.315, 0)
      this.sign.add(chain)
    }
    this.root.add(this.sign)
    // Creased scraps of packaging in the gutter by the kick rails.
    for (let i = 0; i < 17; i++) {
      const g = new T.PlaneGeometry(0.09 + (i % 4) * 0.027, 0.073 + (i % 5) * 0.045, 6, 6)
      const p = g.attributes.position
      for (let k = 0; k < p.count; k++)
        p.setZ(k, 0.008 * Math.sin(k * 17 + i) + 0.022 * Math.pow(k / p.count, 5))
      g.rotateX(-Math.PI / 2).rotateY(i * 5)
      g.computeVertexNormals()
      add(
        g,
        i % 3 ? 0xb7af8e : 0x992d21,
        (i % 2 ? 1 : -1) * (1.08 + Math.sin(i * 81) * 0.43),
        0.012,
        -2.62 - i * 0.46,
      )
    }
    const structure = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.19, roughness: 0.66 }),
    )
    this.root.add(structure)
    for (const g of parts) g.dispose()
    const motes = new Float32Array(680 * 3)
    for (let i = 0; i < motes.length; i += 3) {
      motes[i] = (Math.random() - 0.5) * 3
      motes[i + 1] = Math.random() * 3.2
      motes[i + 2] = -Math.random() * 9 - 1.2
    }
    this.dust = new T.Points(
      new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(motes, 3)),
      new T.PointsMaterial({
        color: 0xc2eedb,
        opacity: 0.14,
        transparent: true,
        size: 0.013,
        map: this.fog.map,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    this.spark = new T.Points(
      new T.BufferGeometry().setAttribute(
        'position',
        new T.BufferAttribute(new Float32Array(34 * 3), 3),
      ),
      new T.PointsMaterial({
        color: 0xffe6aa,
        transparent: true,
        size: 0.042,
        map: this.fog.map,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    this.spark.frustumCulled = false
    this.root.add(this.dust, this.spark)
    const shadow = new T.MeshBasicMaterial({ color: 0x020705 })
    for (const [w, h, d, y] of [
      [0.14, 0.2, 0.16, 1.79],
      [0.257, 0.61, 0.163, 1.13],
      [0.18, 0.54, 0.12, 0.43],
    ]) {
      const segment = new T.Mesh(new T.SphereGeometry(1, 14, 12), shadow)
      segment.position.y = y
      segment.scale.set(w, h, d)
      this.silhouette.add(segment)
    }
    this.root.add(this.silhouette)
  }
  update(
    time: number,
    light: number,
    flash: number,
    sparks: number,
    ghost: number,
    side: number,
    reduced: boolean,
  ) {
    this.light.color.setRGB(1.9 * light, 3 * light, 2.64 * light)
    this.fog.opacity = 0.24 * light
    this.scatter.uniforms.amount.value = 0.073 * light
    this.sign.rotation.z =
      0.025 * Math.sin(1.4 * time) + Math.sin(ghost * 5) * Math.exp(-ghost * 1.3) * 0.1
    this.sign.rotation.y = 0.23 + 0.042 * Math.sin(1.9 * time)
    this.dust.position.set(
      0.19 * Math.sin(time * 0.44),
      0.13 * Math.sin(time * 0.29),
      0.14 * Math.sin(time * 0.51),
    )
    ;(this.dust.material as T.PointsMaterial).opacity = 0.19 * light + 0.66 * flash
    this.spark.visible = sparks < 0.78 && !reduced
    if (this.spark.visible) {
      const p = this.spark.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const s = Math.max(0.001, sparks - (i % 10) * 0.015)
        p.setXYZ(
          i,
          0.07 + Math.sin(i * 31) * s * 1.13,
          3.044 - 4.9 * s * s + (Math.cos(77 * i) * 0.8 - 0.4) * s,
          -4.95 + s * Math.cos(i * 23),
        )
      }
      p.needsUpdate = true
      ;(this.spark.material as T.PointsMaterial).opacity = Math.min(1, (0.78 - sparks) * 3)
    }
    this.silhouette.visible = ghost < 1.38
    this.silhouette.position.set(side * (ghost * 4.4 - 3), 0.015 * Math.sin(ghost * 30), -11.18)
    this.silhouette.rotation.z = side * 0.19
  }
}
