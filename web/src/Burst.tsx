import { useEffect, useRef } from 'react'
import { Mark } from './Cast.tsx'
import { still } from './motion.ts'
/** The last section of the main page: light bursting out of Dor's kite, through torn clouds. Every pixel is worked out on the graphics chip; no picture is used. */
const PAINT = `precision highp float;
uniform vec2 size; uniform vec2 mid; uniform float now, unit, px;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return v;}
// Mostly fire, with a little violet and cyan.
vec3 hue(float t){t=fract(t);vec3 c=mix(vec3(1.,.72,.2),vec3(1.,.36,.06),smoothstep(0.,.3,t));c=mix(c,vec3(1.,.1,.22),smoothstep(.3,.5,t));c=mix(c,vec3(1.,.25,.75),smoothstep(.5,.66,t));c=mix(c,vec3(.36,.3,1.),smoothstep(.68,.8,t));return mix(c,vec3(.15,.85,1.),smoothstep(.84,.95,t));}
// One ring of rays: each has its own place, length, thickness and colour.
vec3 rays(float a,float r,float n,float seed,float reach,float thin){
  float s=a/6.28318*n,id=floor(s),f=fract(s);vec3 sum=vec3(0);
  for(int k=-1;k<=1;k++){float c=mod(id+float(k),n);float h=hash(vec2(c,seed)),g=hash(vec2(c,seed+7.)),j=hash(vec2(c,seed+13.));
    float len=reach*(.12+pow(h,3.5)*1.5)*(1.+.1*sin(now*.5+g*40.)),off=abs(f-float(k)-.2-.6*g)/n*6.28318*r;
    float w=thin*(.35+j)*(1.-smoothstep(0.,len,r)*.8);
    sum+=mix(vec3(1.,.95,.85),hue(j*.86+r*.16/len)*1.25,smoothstep(.0,.22*len,r))*exp(-off*off/(w*w))*exp(-r/len*2.1)*(1.-smoothstep(len*.8,len*1.5,r));}
  return sum;}
void main(){
  vec2 f=gl_FragCoord.xy/px;f.y=size.y-f.y;vec2 p=(f-mid)/unit;float r=length(p),a=atan(p.y,p.x)+3.14159;
  // Torn clouds: deep blue inside, burning at the edge nearest the light.
  vec2 q=p*1.15+vec2(4.2,1.7)+vec2(now*.006,0.);vec2 warp=vec2(fbm(q+1.3),fbm(q+vec2(5.2,8.3)));float n=fbm(q+warp*1.9+vec2(0.,-now*.004)),fine=fbm(p*7.+warp*5.);
  float body=smoothstep(.575,.655,n),near=exp(-r*1.5);
  vec3 col=vec3(.032,.034,.03);
  vec3 blue=mix(vec3(.035,.05,.17),vec3(.17,.23,.56),smoothstep(.3,.75,fine));
  col=mix(col,blue,body*.85);
  float edge=exp(-pow((n-.592-.03*(fine-.5))/.015,2.))*smoothstep(.36,.62,fine);
  col+=edge*mix(vec3(.55,.6,.85),vec3(1.35,.72,.26),smoothstep(.12,.6,near))*(.3+2.*near);
  col+=smoothstep(.7,.8,n)*smoothstep(.42,.72,fine)*vec3(.85,.78,.8)*.7;
  // The burst.
  col+=rays(a,r,38.,1.,1.,.011)*1.7+rays(a,r,96.,2.,.62,.006)*1.6+rays(a+.4,r,15.,3.,1.6,.014)*1.15;
  col+=vec3(1.,.8,.55)*exp(-r*r*40.)*1.5+vec3(1.,.36,.1)*exp(-r*6.)*.6+vec3(.75,.2,.45)*exp(-r*3.)*.1;
  // Small stars, some shaped like a plus.
  vec2 g=p*13.,ci=floor(g),cf=fract(g)-.5;float h=hash(ci+9.);
  if(h>.86){vec2 d=abs(cf-(vec2(hash(ci+2.),hash(ci+4.))-.5)*.6);float t=.55+.45*sin(now*.9+h*300.),big=step(.965,h);
    float arm=.05+.12*big;col+=mix(vec3(1.),hue(h*37.),.55)*t*(smoothstep(.035,.0,length(d))+big*(smoothstep(.016,0.,d.x)*smoothstep(arm,0.,d.y)+smoothstep(.016,0.,d.y)*smoothstep(arm,0.,d.x)));}
  // Keep the words readable, soften the corners, then add film grain.
  vec2 t=(f-vec2(size.x*.5,size.y-WORDS))/vec2(min(size.x*.52,620.),150.);col*=1.-.82*exp(-dot(t,t)*.9);
  vec2 v=f/size-.5;col*=1.-dot(v,v)*.75;
  col=1.-exp(-col*1.35);col+=(hash(floor(f*1.)+17.)-.5)*(.05+.09*(1.-abs(2.*col.g-1.)));
  gl_FragColor=vec4(col,1.);}`
export function Burst() {
  const ref = useRef<HTMLCanvasElement>(null), kite = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!g) return   // the plain glow in the stylesheet stays
    const make = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s)); return s }
    const p = g.createProgram(); g.attachShader(p, make(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); g.attachShader(p, make(g.FRAGMENT_SHADER, PAINT.replace('WORDS', '190.'))); g.linkProgram(p); g.useProgram(p)
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0)
    const at = (n: string) => g.getUniformLocation(p, n), size = at('size'), mid = at('mid'), now = at('now'), unit = at('unit'), px = at('px')
    let raf = 0, last = 0, w = 0
    const paint = (t: number) => { if (w) { g.uniform1f(now, t / 1000 % 3600); g.drawArrays(g.TRIANGLES, 0, 3) } }
    const loop = (t: number) => { raf = requestAnimationFrame(loop); if (t - last > 29) { last = t; paint(t) } }
    const fit = new ResizeObserver(() => { const d = Math.min(1.5, devicePixelRatio), h = c.clientHeight, k = kite.current!; w = c.clientWidth; c.width = w * d; c.height = h * d; g.viewport(0, 0, c.width, c.height); g.uniform2f(size, w, h); g.uniform2f(mid, k.offsetLeft + k.offsetWidth / 2, k.offsetTop + k.offsetHeight / 2); g.uniform1f(unit, w < 600 ? 330 : 520); g.uniform1f(px, d); paint(performance.now()) })
    const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting && !still()) raf = requestAnimationFrame(loop) })
    fit.observe(c); seen.observe(c)
    return () => { cancelAnimationFrame(raf); fit.disconnect(); seen.disconnect() }
  }, [])
  return <><canvas ref={ref} className="burst" aria-hidden="true" /><span ref={kite} className="burst-kite"><Mark size={104} /></span></>
}
