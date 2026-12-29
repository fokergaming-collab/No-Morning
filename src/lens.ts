import * as T from 'three'

// All lighting, fog and floor reflections use scene-linear values. Convert once
// after exposure, lens scatter and the brief loss of vision on impact.
const fragmentShader = `
varying vec2 uv0;
uniform sampler2D frame;
uniform vec2 pixel;
uniform float aspect, time, power, pulse, danger, damage, distortion, blackout, dawn, brightness;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 halo(vec2 p) {
  vec3 c = texture2D(frame,p).rgb;
  return max(c-.27,vec3(0.));
}
void main() {
  vec2 q=uv0-.5;
  float r=dot(q,q);
  float stamp=mod(floor(time*22.),127.);
  float grain=hash(floor(gl_FragCoord.xy)+stamp)-.5;
  float tear=hash(vec2(floor(uv0.y*47.),stamp));
  vec2 p=q*(.98+.046*r)+.5;
  p.x+=distortion*step(.91,tear)*(.02+.025*grain)*sin(tear*200.);
  vec3 col=texture2D(frame,p).rgb;
  if(distortion>.0){
    vec2 shift=distortion*(q*.036+vec2(.004,0.));
    col.r=texture2D(frame,p+shift).r;
    col.b=texture2D(frame,p-shift).b;
  }
  vec2 dx=vec2(pixel.x*3.,0.), dy=vec2(0.,pixel.y*3.);
  vec3 bloom=halo(p+dx)+halo(p-dx)+halo(p+dy)+halo(p-dy);
  bloom+=.45*(halo(p+dx+dy)+halo(p+dx-dy)+halo(p-dx+dy)+halo(p-dx-dy));
  col+=bloom*.033;
  if(power>.0){
    // Spill and diffused outer edge of the handheld reflector.
    vec2 delta=q*vec2(aspect,1.)-vec2(.01*sin(time),.016*sin(time*1.6));
    float d=length(delta);
    float core=exp(-d*d*13.);
    float ring=exp(-abs(d-.298)*64.);
    col+=(vec3(.043,.04,.031)*core+vec3(.014,.013,.008)*ring)*power;
  }
  col=mix(col,col*vec3(1.,.75,.71),damage*.72);
  col*=max(.10,1.05-r*(2.15+.6*danger));
  col+=vec3(.076,.002,.001)*r*(pulse*danger*.30+damage);
  col=mix(col,col*vec3(3.2,2.4,1.3)+vec3(.3,.18,.07),dawn);
  col*=brightness;
  col=max(col-vec3(.0019,.0019,.0017),vec3(0.));
  col*=1.-blackout;
  gl_FragColor=vec4(col/(1.+col*.42),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=grain*(.034+.079*distortion)*(1.-blackout);
}`
export class Lens {
  private pass = new T.Scene()
  private ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  readonly target: T.WebGLRenderTarget
  readonly u = {
    frame: { value: null as T.Texture | null },
    pixel: { value: new T.Vector2() },
    aspect: { value: 1 },
    time: { value: 0 },
    power: { value: 0 },
    pulse: { value: 0 },
    danger: { value: 0 },
    damage: { value: 0 },
    distortion: { value: 0 },
    blackout: { value: 0 },
    dawn: { value: 0 },
    brightness: { value: 1 },
  }
  constructor(r: T.WebGLRenderer) {
    this.target = new T.WebGLRenderTarget(1, 1, {
      type: r.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    })
    this.u.frame.value = this.target.texture
    const surface = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.u,
        depthTest: false,
        depthWrite: false,
        fragmentShader,
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv; gl_Position=vec4(position.xy,0.,1.);}',
      }),
    )
    surface.frustumCulled = false
    this.pass.add(surface)
  }
  resize(w: number, h: number) {
    this.u.pixel.value.set(1 / w, 1 / h)
    this.target.setSize(w, h)
  }
  resolve(r: T.WebGLRenderer) {
    r.setRenderTarget(null)
    r.render(this.pass, this.ortho)
  }
}
