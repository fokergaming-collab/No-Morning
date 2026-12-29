import * as T from 'three'

const vertexShader = `
  uniform mat4 mirrorVP;
  varying vec4 projected;
  varying vec3 surface;
  void main() {
    vec4 worldPoint = modelMatrix * vec4(position,1.);
    surface = worldPoint.xyz;
    projected = mirrorVP * worldPoint;
    gl_Position = projectionMatrix * viewMatrix * worldPoint;
  }
`

const fragmentShader = `
  uniform sampler2D tiles, mirror;
  uniform vec3 contact, mist, signUV;
  uniform vec2 texel;
  uniform float strip, flash, seconds;
  varying vec4 projected;
  varying vec3 surface;

  float hash(vec2 p) {
    vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    n+=dot(n,n.yzx+33.33);
    return fract((n.x+n.y)*n.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
               mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
  }
  float pool(vec2 p) { return exp(-dot(p,p)); }

  // Longitudinal roughness scatters the fluorescent tubes into broken
  // streaks. Keep several taps near the center for the moving monster.
  vec3 reflected(vec2 p, float rough) {
    vec2 r=texel*rough;
    vec3 col=.28*texture2D(mirror,p).rgb;
    vec2 a=r*vec2(.31,1.3);
    vec2 b=r*vec2(-.65,3.8);
    vec2 c=r*vec2(.52,9.);
    col+=.17*(texture2D(mirror,p+a).rgb+texture2D(mirror,p-a).rgb);
    col+=.12*(texture2D(mirror,p+b).rgb+texture2D(mirror,p-b).rgb);
    col+=.07*(texture2D(mirror,p+c).rgb+texture2D(mirror,p-c).rgb);
    return col;
  }
  void main() {
    vec2 p=surface.xz;
    vec3 eye=cameraPosition-surface;
    float depth=length(eye);
    vec3 view=eye/depth;
    // Four tiles across two metres. Preserve grout at grazing angles
    // even once the mipmaps average out the hairline in the photograph.
    vec2 uv=vec2(p.x,-p.y)*.5;
    vec3 base=texture2D(tiles,uv).rgb;
    vec2 tile=uv*4.;
    vec2 line=abs(fract(tile+.5)-.5);
    vec2 footprint=max(fwidth(tile),vec2(.0001));
    vec2 borders=smoothstep(vec2(.0),.014+.52*footprint,line);
    float ceramic=mix(.20,1.,borders.x*borders.y);
    float age=hash(floor(tile));
    float grit=dot(base,vec3(.27,.58,.15));
    float streak=noise(p*vec2(11.,74.));
    float puddle=noise(p*1.63)+.28*noise(p*6.)+.18*grit;
    float wet=smoothstep(.35,.91,puddle+.14*age);
    float fresnel=.16+.72*pow(1.-clamp(view.y,0.,1.),4.);
    vec2 glare=projected.xy/projected.w*.5+.5;
    vec2 dent=vec2(noise(p*vec2(13.,47.)),streak)-.5;
    dent+=vec2(age-.5,grit-.33)*.73;
    glare+=dent*vec2(.013,.072)*mix(1.,.58,wet);
    vec3 reflection=reflected(glare,mix(1.13,.37,wet));
    // Sample the *actual* photographed luminance of the neon in the
    // mirror. Drag only that light through the shallow film of water.
    // Occluders, power cuts and camera shake affect the reflected source.
    vec3 signColor=texture2D(mirror,signUV.xy).rgb;
    float glow=clamp(signColor.r-signColor.g,0.,1.);
    vec2 bleed=(glare-signUV.xy)*vec2(texel.y/texel.x,1.);
    float stripMask=pool(bleed*vec2(41.,5.8))+.28*pool(bleed*vec2(20.,6.5));
    float glint=.56+1.11*streak+.43*dent.x;
    reflection+=vec3(1.,.025,.009)*glow*stripMask*glint*3.35;
    // Thin films around the seams give up most of their specularity.
    float film=ceramic*mix(.39,1.,wet)*clamp(.57+grit*1.3,0.,1.25);
    float under=pool((p-vec2(0.,-5.58))*vec2(.59,.32));
    float aisle=1.-smoothstep(1.12,1.72,abs(p.x));
    float shade=mix(1.,.12+.88*aisle,smoothstep(.7,1.7,-p.y)*(1.-smoothstep(10.,11.,-p.y)));
    float footprintShadow=pool((p-contact.xy)*vec2(1.74,2.4));
    float castShadow=pool((p-contact.xy-vec2(0.,.42))*vec2(1.9,.86));
    float shadowing=1.-contact.z*min(.96,.75*footprintShadow+.61*castShadow);
    float pulsing=1.+.014*sin(seconds*14.);
    vec3 diffuse=vec3(.004,.008,.008)+vec3(.054,.102,.107)*(.12+.88*under)*strip*pulsing;
    // A spill below the cone, fading into the far cabinet.
    float beam=pool((view.xy+vec2(.025,-.13))*vec2(3.35,4.35));
    diffuse+=vec3(.99,.88,.69)*flash*beam/(.7+depth*.15);
    vec3 color=base*ceramic*diffuse*shadowing;
    color+=reflection*(fresnel*film)*mix(.56,1.,shadowing);
    color*=shade;
    color=mix(color,mist,.43*smoothstep(4.,14.,depth));
    gl_FragColor=vec4(color,1.);
  }
`

export class Floor {
  readonly root: T.Mesh
  private readonly camera = new T.PerspectiveCamera()
  private readonly buffer = new T.WebGLRenderTarget(360, 202, { type: T.HalfFloatType })
  private readonly visibility: boolean[] = []
  private readonly uniforms = {
    tiles: { value: new T.Texture() },
    mirror: { value: this.buffer.texture },
    mirrorVP: { value: new T.Matrix4() },
    texel: { value: new T.Vector2() },
    contact: { value: new T.Vector3() },
    signUV: { value: new T.Vector3() },
    mist: { value: new T.Color(0x0c1816) },
    strip: { value: 1 },
    flash: { value: 0 },
    seconds: { value: 0 },
  }

  constructor(tiles: T.Texture) {
    const map = tiles.clone()
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    map.needsUpdate = true
    this.uniforms.tiles.value = map
    this.root = new T.Mesh(
      new T.PlaneGeometry(8, 14.1).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms }),
    )
    this.root.name = 'Wet terrazzo'
    this.root.position.z = -6.05
  }

  update(
    r: T.WebGLRenderer,
    world: T.Scene,
    camera: T.PerspectiveCamera,
    hidden: T.Object3D[],
    shadow: T.Vector3,
    light: number,
    flash: number,
    time: number,
  ) {
    const target = this.buffer,
      eye = this.camera,
      u = this.uniforms
    const aspect = camera.aspect
    const w = Math.max(1, Math.round(Math.min(360, 360 * aspect)))
    const h = Math.max(1, Math.round(Math.min(360, 360 / aspect)))
    // Choose before the framebuffer is first allocated, matching the lens pass.
    if (!u.texel.value.x && !r.extensions.has('EXT_color_buffer_float')) {
      target.texture.type = T.UnsignedByteType
    }
    target.setSize(w, h)
    u.texel.value.set(1 / w, 1 / h)
    u.strip.value = light
    u.flash.value = flash
    u.seconds.value = time
    u.contact.value.copy(shadow)
    // Reflect both the view and the local vertical axis to keep a right-
    // handed camera (including roll). The projected lookup handles the flip.
    camera.getWorldPosition(eye.position)
    eye.position.y *= -1
    camera.getWorldQuaternion(eye.quaternion)
    eye.quaternion.x *= -1
    eye.quaternion.z *= -1
    eye.near = camera.near
    eye.far = camera.far
    eye.fov = camera.fov
    eye.aspect = aspect
    eye.projectionMatrix.copy(camera.projectionMatrix)
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    eye.updateMatrixWorld()
    u.mirrorVP.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    u.signUV.value.set(1.55, 2.88, -12).project(eye).multiplyScalar(0.5).addScalar(0.5)

    const previous = r.getRenderTarget()
    const shown = this.root.visible
    const shadows = r.shadowMap.autoUpdate
    this.root.visible = false
    for (let i = 0; i < hidden.length; i++) {
      this.visibility[i] = hidden[i].visible
      hidden[i].visible = false
    }
    try {
      r.shadowMap.autoUpdate = false
      r.setRenderTarget(target)
      if (!r.autoClear) r.clear()
      r.render(world, eye)
    } finally {
      for (let i = hidden.length - 1; i >= 0; i--) hidden[i].visible = this.visibility[i]
      this.root.visible = shown
      r.shadowMap.autoUpdate = shadows
      r.setRenderTarget(previous)
    }
  }
}
