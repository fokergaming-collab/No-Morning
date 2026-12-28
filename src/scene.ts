import * as T from 'three'
import { Creature } from './monster.ts'
import { Torch } from './torch.ts'
import type { Game } from './game.ts'

// The player's fixed viewpoint allows relighting a single background plate.
// Coordinates refer to the un-cropped 16:9 image, with the origin at bottom left.
const fragmentShader = `
varying vec2 screen;
uniform sampler2D shop, actor;
uniform vec2 crop, foot, beam;
uniform float time, power, fridge, ceiling, pulse, danger, damage, alpha, dawn, brightness;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float spot(vec2 p,vec2 origin,vec2 size){vec2 d=(p-origin)/size;return exp(-dot(d,d));}
void main(){
  vec2 p=(screen-.5)*crop+.5;
  float grain=hash(floor(gl_FragCoord.xy)+mod(floor(time*19.),127.))-.5;
  vec3 src=texture2D(shop,p).rgb;
  vec2 r=abs(p-vec2(.497,.52));
  float doors=(1.-smoothstep(.078,.088,r.x))*(1.-smoothstep(.065,.092,r.y));
  float tubes=spot(p,vec2(.5,.835),vec2(.075,.16));
  float floorLight=spot(p,vec2(.5,.25),vec2(.09,.24));
  float red=spot(p,vec2(.588,.664),vec2(.055,.078))+spot(p,vec2(.6,.25),vec2(.04,.22));
  float shade=.35+.26*ceiling;
  shade*=1.-.52*danger;
  shade=mix(shade,.08+.81*fridge,max(doors,floorLight*.8));
  shade=mix(shade,.06+.94*ceiling,tubes);
  shade=mix(shade,.81+.12*sin(time*4.),red);
  vec2 delta=(p-beam)*vec2(1.7778,1.);
  float dist=length(delta);
  float cone=(1.-smoothstep(.225,.335,dist))*.72+exp(-dist*dist*11.)+.18*exp(-abs(dist-.31)*94.);
  vec3 color=src*shade;
  // Sparse motes illuminated under the strip light or in the beam.
  vec2 grid=p*vec2(34.,19.)+time*vec2(.055,.185);
  vec2 cell=floor(grid);
  vec2 q=fract(grid)-.5;
  float seed=hash(cell);
  q+=.29*vec2(cos(seed*120.+time*.56),sin(seed*177.+time*.29));
  float dust=exp(-dot(q,q)*1800.)*smoothstep(.72,.99,seed);
  color+=vec3(.76,.89,.86)*dust*(power*cone*.36+ceiling*.095*spot(p,vec2(.5,.53),vec2(.21,.32)));
  color+=power*(src*4.+vec3(.11,.104,.09))*cone;
  color+=vec3(.018,.056,.053)*doors*fridge*.33;
  float contact=spot(screen,foot,vec2(.055,.012)/(crop*max(.35,foot.y*3.)));
  color*=1.-contact*alpha*.94;
  // A low-contrast rippled floor reflection, anchored to the feet in screen space.
  if(screen.y<foot.y && p.y>.10){
    vec2 uv=vec2(screen.x+.004*grain+.003*sin(screen.y*153.),foot.y*2.-screen.y);
    float falloff=exp((screen.y-foot.y)*4.);
    color*=1.-texture2D(actor,uv).a*alpha*falloff*.78;
  }
  vec4 a=texture2D(actor,screen);
  color*=1.-damage*.98;
  color=color*(1.-a.a*alpha)+a.rgb*alpha;
  color+=vec3(.045,.035,.02)*power*cone;
  float vig=dot(screen-.5,screen-.5);
  color*=max(.15,1.-vig*1.9);
  color+=vec3(.11,.001,.0)*vig*(pulse*danger*.65+damage*1.25);
  color=mix(color,color*vec3(3.2,2.4,1.3)+vec3(.3,.18,.07),dawn);
  gl_FragColor=vec4(color*brightness,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=grain*.035;
}`

function soda() {
  const mesh = new T.Group()
  const silver = new T.MeshStandardMaterial({ color: 0xaaaa99, metalness: 0.4, roughness: 0.43 })
  const body = new T.Mesh(
    new T.CylinderGeometry(0.055, 0.055, 0.16, 20),
    new T.MeshStandardMaterial({ color: 0x9e1914 }),
  )
  mesh.add(body)
  for (const height of [-0.079, 0.079, 0]) {
    const band = new T.Mesh(new T.CylinderGeometry(0.056, 0.056, 0.009, 20), silver)
    band.position.y = height
    if (!height) band.rotation.z = 0.33
    mesh.add(band)
  }
  return mesh
}

export class Store {
  static async load(canvas: HTMLCanvasElement) {
    const tex = new T.TextureLoader()
    const [face, aisle] = await Promise.all([tex.loadAsync('/face.webp'), tex.loadAsync('/aisle.webp')])
    face.colorSpace = aisle.colorSpace = T.SRGBColorSpace
    return new Store(canvas, face, aisle)
  }
  private renderer: T.WebGLRenderer
  private world = new T.Scene()
  private view = new T.PerspectiveCamera(59, 16 / 9, 0.025, 30)
  private plate = new T.Scene()
  private ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  private target = new T.WebGLRenderTarget(1, 1)
  private creature: Creature
  private torch = new Torch()
  private can = soda()
  private lamp = new T.PointLight(0xffe6c6, 0, 16, 1.6)
  private rim = new T.DirectionalLight(0x9fffee, 2)
  private fill = new T.HemisphereLight(0xb7d4da, 0x44332f, 1)
  private aspect = 1
  private u = {
    shop: { value: new T.Texture() },
    actor: { value: this.target.texture },
    crop: { value: new T.Vector2() },
    foot: { value: new T.Vector2() },
    beam: { value: new T.Vector2() },
    time: { value: 0 },
    power: { value: 0 },
    fridge: { value: 1 },
    ceiling: { value: 1 },
    pulse: { value: 0 },
    danger: { value: 0 },
    damage: { value: 0 },
    alpha: { value: 1 },
    dawn: { value: 0 },
    brightness: { value: 1 },
  }
  private home = new T.Vector3()
  private projected = new T.Vector3()

  private constructor(canvas: HTMLCanvasElement, face: T.Texture, aisle: T.Texture) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.u.shop.value = aisle
    this.creature = new Creature(face)
    this.view.position.y = 1.15
    this.rim.position.set(0.56, 1.4, -2)
    const neon = new T.DirectionalLight(0xff2220, 0.85)
    neon.position.set(1, 0.4, -0.6)
    this.lamp.position.set(0.35, 0.91, -0.16)
    this.world.add(this.creature.root, this.rim, this.fill, neon, this.lamp, this.can)
    const surface = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.u,
        vertexShader:
          'varying vec2 screen; void main(){screen=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader,
        depthTest: false,
        depthWrite: false,
      }),
    )
    surface.frustumCulled = false
    this.plate.add(surface)
    this.resize()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    const scale = Math.min(devicePixelRatio, 1.65, Math.sqrt(2190000 / (w * h)))
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    this.target.setSize(this.renderer.domElement.width, this.renderer.domElement.height)
    this.aspect = w / h
    const crop = this.u.crop.value
    crop.set(Math.min(1, (this.aspect * 9) / 16), Math.min(1, 16 / 9 / this.aspect))
    this.view.aspect = this.aspect
    this.view.fov = T.MathUtils.radToDeg(2 * Math.atan(0.565 * crop.y))
    this.view.updateProjectionMatrix()
    this.view.updateMatrixWorld()
  }
  draw(g: Game, t: number, brightness: number, reduced: boolean) {
    const e = g.enemy,
      u = this.u,
      b = g.background
    const attack = e?.stage === 'leap' ? Math.min(1, e.elapsed * 3.2) : 0
    const leap = attack * attack * (3 - 2 * attack)
    const burn = e?.stage === 'recoil' ? Math.min(1, e.elapsed / 0.79) : 0
    const flash = Math.min(1, g.flash * 2.7) * (reduced ? 0.39 : 1)
    const ripple = b.flicker > 0 && !reduced
    const outage = b.outage > 0
    const noise = Math.sin(47 * t) + Math.sin(20 * t)
    const light = outage ? 0.09 : ripple && noise < 0 ? 0.12 : 0.94 + 0.06 * Math.sin(t * 7)
    const blink = outage ? 0.06 : ripple && noise < 0.2 ? 0.18 : 0.96
    u.time.value = t
    u.brightness.value = brightness
    u.danger.value = g.tension
    u.dawn.value = g.phase === 'won' ? 1 : 0
    u.power.value = flash
    u.fridge.value = blink
    u.ceiling.value = light
    u.damage.value = leap
    u.pulse.value = reduced ? 0 : Math.max(0, 1 - g.beat * 4)
    u.alpha.value = 1 - Math.pow(burn, 2)
    this.rim.intensity = 2.7 * light + 0.65
    this.fill.intensity = 0.34 + 0.19 * blink
    this.lamp.intensity = flash * 83 + leap * 0.25
    // A close impact jolts the viewpoint without moving the seated player.
    const shake = reduced ? 0 : leap * 0.025
    this.view.rotation.set(
      Math.sin(t * 56) * shake,
      Math.cos(t * 37) * shake,
      Math.cos(t * 42) * shake * 2,
    )
    this.view.updateMatrixWorld()
    const c = this.creature
    c.root.visible = !!e
    if (e) {
      const progress = e.stage === 'approach' ? e.elapsed / e.approach : 1
      const x = e.side * (1 - progress) * 1.23 + Math.sin(t * 2) * 0.039
      const z = -(11.6 - 7.8 * progress ** 1.4)
      this.home.set(x, 0, z - burn * 5)
      if (e.stage === 'strike') this.home.z += 1.36 * (1 - g.remaining) ** 2
      if (e.stage === 'leap') this.home.z = -2.44
      c.root.position.copy(this.home).lerp(this.projected.set(0, 0, -0.75), leap)
      c.pose(t, progress, e.kind, e.stage === 'strike' || e.stage === 'leap', leap, burn)
      const foot = this.projected.copy(c.root.position).project(this.view)
      u.foot.value.set(foot.x * 0.5 + 0.5, foot.y * 0.5 + 0.5)
    } else u.foot.value.set(-1, -1)
    u.beam.value.set(0.495 + 0.015 * Math.sin(t), 0.51 + 0.02 * Math.cos(t * 2))
    const canT = b.canTime
    this.can.visible = canT < 4
    if (this.can.visible) {
      const d = Math.max(0, canT - 0.43)
      const y =
        canT <= 0.43
          ? 1.02 - 5.2 * canT * canT
          : 0.056 + Math.abs(Math.sin(d * 15)) * 0.2 * Math.exp(-d * 4)
      this.can.position.set(b.canSide * (1.64 - 0.46 * canT), y, -4.05 + 0.28 * canT)
      this.can.rotation.z = Math.min(1, canT / 0.43) * Math.PI * 0.5 * b.canSide
      this.can.rotation.y = canT * 7
      this.can.position.y -= Math.max(0, d - 3)
    }
    const r = this.renderer
    r.setRenderTarget(this.target)
    r.setClearColor(0, 0)
    r.render(this.world, this.view)
    r.setRenderTarget(null)
    r.render(this.plate, this.ortho)
    this.torch.draw(r, this.aspect, reduced ? 0 : t, flash, g.stats.power, 1 - leap)
  }
}
