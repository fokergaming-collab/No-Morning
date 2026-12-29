import * as T from 'three'
import { Encounter } from './encounter.ts'
import { Torch } from './torch.ts'
import { Fixtures } from './fixtures.ts'
import { Shelves } from './shelves.ts'
import { Cans } from './cans.ts'
import { Interior } from './interior.ts'
import { Floor } from './floor.ts'
import { Lens } from './lens.ts'
import type { Game } from './game.ts'

const smooth = T.MathUtils.smoothstep
export class Store {
  static async load(canvas: HTMLCanvasElement) {
    const loader = new T.TextureLoader()
    const [face, widow, tiles] = await Promise.all(
      ['face', 'widow', 'tiles'].map(async (name) => {
        const texture = await loader.loadAsync('/' + name + '.webp')
        texture.colorSpace = T.SRGBColorSpace
        return texture
      }),
    )
    return new Store(canvas, face, widow, tiles)
  }
  private renderer: T.WebGLRenderer
  private world = new T.Scene()
  private view = new T.PerspectiveCamera(59, 16 / 9, 0.025, 30)
  private lens: Lens
  private shelves = new Shelves()
  private fixtures = new Fixtures()
  private cans = new Cans()
  private interior: Interior
  private encounter: Encounter
  private torch = new Torch()
  private floor: Floor
  private hidden: T.Object3D[]
  private ceiling = new T.PointLight(0xbeffee, 6, 8, 1.82)
  private cold = new T.PointLight(0x71deda, 7, 9, 1.64)
  private neon = new T.PointLight(0xff2821, 3, 7, 1.45)
  private lamp = new T.SpotLight(0xffeed7, 0, 15, 0.486, 0.64, 1.4)
  private rim = new T.DirectionalLight(0x9fe8e3, 0.37)
  private fill = new T.HemisphereLight(0xafdfdb, 0x55403a, 0.16)
  private aspect = 1
  private quality = 1
  private prev = 0
  private slow = 0

  private constructor(canvas: HTMLCanvasElement, face: T.Texture, widow: T.Texture, tiles: T.Texture) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.lens = new Lens(this.renderer)
    this.encounter = new Encounter(face, widow)
    this.interior = new Interior(tiles)
    this.floor = new Floor(tiles)
    this.world.fog = new T.FogExp2(0x0c1816, 0.045)
    this.view.position.y = 1.15
    this.rim.position.set(-1.6, 1.2, -2.8)
    this.ceiling.position.set(0, 2.93, -5.58)
    this.cold.position.set(0.2, 1.48, -11.65)
    this.neon.position.set(1.37, 2.52, -10.65)
    this.lamp.position.set(0.32, 0.93, -0.12)
    this.hidden = [this.shelves.root, this.cans.root]
    this.world.add(
      this.ceiling,
      this.cold,
      this.neon,
      this.lamp,
      this.lamp.target,
      this.rim,
      this.fill,
      this.interior.root,
      this.fixtures.root,
      this.shelves.root,
      this.floor.root,
      this.cans.root,
      this.encounter.root,
    )
    this.resize()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    const scale = this.quality * Math.min(devicePixelRatio, 1.5, Math.sqrt(1900000 / (w * h)))
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    this.lens.resize(this.renderer.domElement.width, this.renderer.domElement.height)
    this.aspect = w / h
    this.view.aspect = this.aspect
    this.view.fov = 59 + 10 * (1 - smooth(this.aspect, 0.5, 1.15))
    this.view.updateProjectionMatrix()
    this.view.updateMatrixWorld()
  }
  draw(g: Game, t: number, brightness: number, reduced: boolean) {
    // Avoid repeated reallocation around the target rate. Only sustained slow
    // gameplay lowers the render resolution. HUD and menus always stay native.
    const delta = t - this.prev
    this.prev = t
    this.slow = Math.max(0, this.slow + (delta > 0.042 ? 1 : -0.5))
    if (this.slow > 20 && this.quality > 0.61) {
      this.quality -= 0.2
      this.slow = 0
      this.resize()
    }
    const e = g.enemy,
      b = g.background,
      u = this.lens.u
    const leap = this.encounter.update(g, t, reduced)
    const attack = e?.stage === 'leap' ? e.elapsed : 0
    const flash = Math.min(1, g.flash * 2.7) * (reduced ? 0.35 : 1)
    const ripple = b.flicker > 0 && !reduced
    const outage = b.outage > 0
    const noise = Math.sin(47 * t) + Math.sin(20 * t)
    const light =
      (outage ? 0.04 : ripple && noise < 0 ? 0.075 : 0.88 + 0.025 * Math.sin(t * 7)) * (1 - leap * 0.85)
    const fridge = (outage ? 0.035 : ripple && noise < 0.2 ? 0.125 : 0.96) * (1 - leap * 0.93)
    const neon = outage ? 0.31 : 0.98
    const door = smooth(b.doorTime, 0, 1.55) * (1 - smooth(b.doorTime, 2.9, 3.25))
    this.fixtures.update(t, fridge, neon, door)
    this.interior.update(t, light, flash, b.sparkTime, b.silhouetteTime, b.shadowSide, reduced)
    this.cans.update(b.canIndex, b.canTime, b.canSide)
    this.ceiling.intensity = 5.1 * light
    this.cold.intensity = 5.7 * fridge
    this.neon.intensity = neon * 2.35
    this.fill.intensity = 0.043 + 0.097 * light + 0.021 * fridge
    this.rim.intensity = 0.11 + 0.39 * light
    this.lamp.target.position.set(0.042 * Math.sin(t), 1.14 + 0.064 * Math.sin(t * 1.6), -4.1)
    this.lamp.intensity = flash * 61 + leap * 0.26
    // The camera is seated at the register. A tiny breathing motion gives
    // actual parallax between the register, products and back wall.
    const jolt = reduced ? 0 : leap * (1 - smooth(attack, 0.39, 0.95))
    const breathe = reduced ? 0 : 1 - leap
    this.view.position.set(
      0.018 * Math.sin(0.84 * t) * breathe,
      1.15 + 0.009 * Math.sin(t * 1.78) * breathe,
      0.012 * Math.cos(t * 1.4) * breathe,
    )
    this.view.rotation.set(
      Math.sin(t * 56) * jolt * 0.021 + 0.0025 * Math.sin(t * 1.79) * breathe,
      Math.cos(t * 37) * jolt * 0.018 + 0.005 * Math.cos(t * 0.56) * breathe,
      Math.cos(t * 42) * jolt * 0.04 + 0.003 * Math.sin(0.91 * t) * breathe,
    )
    this.view.updateMatrixWorld()
    u.time.value = t
    u.brightness.value = brightness
    u.danger.value = g.tension
    u.dawn.value = g.phase === 'won' ? 1 : 0
    u.aspect.value = this.aspect
    u.power.value = flash
    u.damage.value = leap
    u.blackout.value = smooth(attack, 0.81, 0.97)
    u.distortion.value = jolt * (0.56 + 0.42 * Math.cos(t * 25))
    u.pulse.value = reduced ? 0 : Math.max(0, 1 - g.beat * 4)
    const r = this.renderer
    this.floor.update(r, this.world, this.view, this.hidden, this.encounter.shadow, light, flash, t)
    r.setRenderTarget(this.lens.target)
    r.render(this.world, this.view)
    this.lens.resolve(r)
    this.torch.draw(r, this.aspect, reduced ? 0 : t, flash, g.stats.power, 1 - leap)
  }
}
