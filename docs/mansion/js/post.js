// 화면 후처리: 번짐, 필름 입자, 가장자리 어둠, 공포도에 따른 일그러짐
import * as THREE from '../vendor/three.module.min.js';
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.sc.add(this.q);
    const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'), o = { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false }, rt = (x) => new THREE.WebGLRenderTarget(4, 4, { ...o, ...x });
    this.main = rt({ depthBuffer: true, samples: 2 }); this.b = [rt(), rt(), rt(), rt()];
    const mat = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.bright = mat('uniform sampler2D t; uniform vec2 p; void main(){ vec3 c=(texture2D(t,v+p*vec2(1.,1.)).rgb+texture2D(t,v+p*vec2(-1.,1.)).rgb+texture2D(t,v+p*vec2(1.,-1.)).rgb+texture2D(t,v-p).rgb)*.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(min(c*smoothstep(.45,1.4,l),vec3(6.)),1.); }', { t: { value: null }, p: { value: new THREE.Vector2() } });
    this.blur = mat('uniform sampler2D t; uniform vec2 p; void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316; c+=(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }', { t: { value: null }, p: { value: new THREE.Vector2() } });
    const u = this.u = { t: { value: null }, b1: { value: null }, b2: { value: null }, uT: { value: 0 }, exp: { value: 1 }, fear: { value: 0 }, hurt: { value: 0 }, fade: { value: 0 }, white: { value: 0 }, asp: { value: .5 }, slats: { value: 0 } };
    this.fin = mat(`uniform sampler2D t,b1,b2; uniform float uT,exp,fear,hurt,fade,white,asp,slats;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 c=v-.5; float r=dot(c,c); vec2 w=v; w+=c*r*(.06+fear*.12); w.x+=sin(w.y*9.+uT*1.7)*.006*fear; w.y+=sin(w.x*11.+uT*1.3)*.005*fear;
        float gl=step(.985,h(vec2(floor(v.y*60.),floor(uT*14.))))*fear; w.x+=gl*(h(vec2(uT,v.y))-.5)*.05;
        vec2 a=c*r*(.012+fear*.05+hurt*.05); vec3 o=vec3(texture2D(t,w+a).r,texture2D(t,w).g,texture2D(t,w-a).b);
        o+=texture2D(b1,w).rgb*.35+texture2D(b2,w).rgb*.4; o*=exp;
        float l=dot(o,vec3(.3,.59,.11)); o=mix(vec3(l),o,.88-fear*.45); o*=mix(vec3(.88,.98,1.12),vec3(1.06,1.,.92),smoothstep(0.,.5,l));
        o=mix(o,vec3(l*1.6,l*.08,l*.05),hurt*.8); vec2 q=c*vec2(mix(1.,asp,.35),1.); o*=1.-smoothstep(.14,.62+.1*(1.-fear),length(q)*(1.+fear*.28))*.88;
        o=aces(o); o=pow(o,vec3(1./2.2)); float g=h(gl_FragCoord.xy+fract(uT*7.13)*vec2(311.,173.))-.5; o+=g*(.05+fear*.07)*(1.-min(l,1.)*.75);
        if(slats>0.){ float s=fract(v.y*15.); float m=smoothstep(.0,.1,s)*smoothstep(.62,.5,s)*smoothstep(.06,.12,abs(v.x-.5)); o*=mix(1.,.03+m*.97,slats); }
        o=mix(o,vec3(0.),fade); o=mix(o,vec3(.93,.96,1.),white); gl_FragColor=vec4(o,1.); }`, u);
  }
  size(w, h) { this.main.setSize(w, h); const a = Math.max(2, w >> 2), b = Math.max(2, h >> 2); this.b[0].setSize(a, b); this.b[1].setSize(a, b); this.b[2].setSize(a >> 2 || 2, b >> 2 || 2); this.b[3].setSize(a >> 2 || 2, b >> 2 || 2); this.u.asp.value = w / h; }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam, over, overCam) {
    const { r, b, bright, blur, main } = this, B = (from, to, x, y) => { blur.uniforms.t.value = from.texture; blur.uniforms.p.value.set(x / to.width, y / to.height); this.pass(blur, to); };
    r.setRenderTarget(main); r.clear(); r.render(scene, cam); r.autoClear = false; r.clearDepth(); r.render(over, overCam); r.autoClear = true;
    bright.uniforms.t.value = main.texture; bright.uniforms.p.value.set(1 / main.width, 1 / main.height); this.pass(bright, b[0]);
    B(b[0], b[1], 1, 0); B(b[1], b[0], 0, 1); B(b[0], b[2], 1, 0); B(b[2], b[3], 0, 1.4); B(b[3], b[2], 1.8, 0);
    this.u.t.value = main.texture; this.u.b1.value = b[0].texture; this.u.b2.value = b[2].texture; this.pass(this.fin, null);
  }
}
