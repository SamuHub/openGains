import { type Horneado, LADO } from "./relieve";

/** Luz de estudio sobre las piezas horneadas (WebGL 2): metal, cristal, incandescencia y un barrido de brillo. */
const VERTICES = `#version 300 es
in vec2 p;uniform mat3 R;uniform float z,esc;out vec2 uv;out vec3 pos;
void main(){vec3 q=R*vec3(p*esc,z);uv=vec2(p.x,-p.y)*.5+.5;pos=q;gl_Position=vec4(q.xy*.94,0.,1.-q.z*.28);}`;

const FRAGMENTOS = `#version 300 es
precision highp float;in vec2 uv;in vec3 pos;out vec4 o;
uniform sampler2D nor,sup,mat;uniform mat3 R;uniform float capa,calor,barrido,t,frio;uniform vec2 luz;uniform vec3 canto,ambiente;
// Foco rectangular visto en el reflejo.
float caja(vec3 r,vec3 d,vec2 s,float b){
  vec3 u=normalize(cross(abs(d.y)>.9?vec3(1,0,0):vec3(0,1,0),d)),v=cross(d,u);float k=dot(r,d);
  vec2 q=abs(vec2(dot(r,u),dot(r,v))/max(k,.001))-s;
  return k>0.?(1.-smoothstep(-b,b,q.x))*(1.-smoothstep(-b,b,q.y)):0.;}
vec3 estudio(vec3 r,float g){
  float b=.05+g*.9;vec3 c=mix(vec3(.025,.023,.022),ambiente*.42,smoothstep(-.7,.9,r.y));
  c+=vec3(1.,.97,.92)*2.6*caja(r,normalize(vec3(-.55+luz.x,.75+luz.y,.62)),vec2(.42,.26),b)/(1.+g*2.2);
  c+=vec3(.86,.93,1.)*1.5*caja(r,normalize(vec3(.95+luz.x,.12+luz.y,.38)),vec2(.13,.75),b)/(1.+g*2.);
  c+=vec3(1.,.9,.8)*.75*caja(r,normalize(vec3(-.9+luz.x,-.35+luz.y,.3)),vec2(.16,.5),b)/(1.+g*2.);
  return c+vec3(.225)*(1.-smoothstep(0.,.16+g*.3,abs(r.y+.05+luz.y*.5)));}
vec3 fuego(float k){return vec3(3.4,1.15,.22)*pow(k,1.4)+vec3(1.2,1.3,1.)*pow(max(k-.55,0.)*2.2,2.);}
vec3 tono(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec4 s=texture(sup,uv);if(s.a<.02)discard;
  vec4 n4=texture(nor,uv),m=texture(mat,uv);vec3 al=s.rgb*s.rgb,V=normalize(vec3(-pos.xy*.28,1.));
  if(capa>.5){ // canto: las capas de detrás dan grosor al girar
    vec3 n=normalize(R*vec3(normalize(uv*vec2(2.,-2.)+vec2(-1.,1.)+1e-4),.25));
    vec3 c=canto*estudio(reflect(-V,n),.45)*.8+mix(fuego(calor),vec3(.2,.7,1.4)*calor,frio)*.5;
    o=vec4(pow(tono(c),vec3(1./2.2)),1.)*s.a;return;}
  vec3 n=vec3(n4.xy,sqrt(max(0.,1.-dot(n4.xy,n4.xy))));vec3 N=normalize(R*n),r=reflect(-V,N);
  float ao=n4.z,g=m.g,fr=pow(1.-max(dot(N,V),0.),5.);
  vec3 F=mix(vec3(.045),al,m.r);vec3 c=(F+(1.-F)*fr*(1.-g)*.6)*estudio(r,g)*mix(1.,ao,.75);
  float dif=max(dot(N,normalize(vec3(-.45+luz.x,.7+luz.y,.75))),0.);
  c+=al*(1.-m.r)*(dif*.95+.16)*ao+al*m.r*n4.w*.30;
  if(m.b>.01){ // cristal: refracción distinta para cada color
    vec3 g3=vec3(0.);
    for(int k=0;k<3;k++){vec3 q=refract(-V,N,.62+.035*float(k));q=q.zxy+N*.55;
      float f=sin(q.x*13.+luz.x*5.)*sin(q.y*11.-luz.y*4.)*sin(q.z*17.+luz.x*3.);g3[k]=pow(abs(f),1.6)*1.9+.10;}
    vec3 ge=al*(g3*1.15+.16)+estudio(r,.02)*(.10+.9*fr)*.75;c=mix(c,ge*mix(1.,ao,.5),m.b);}
  c+=al*m.a*4.*(.8+.2*sin(t*2.2));
  c+=(al*.8+.25)*(1.-smoothstep(0.,.13,abs(uv.x*.8+uv.y*.35-barrido)))*1.6*(1.-g*.6);
  float k=clamp(calor*(.75+.5*(1.-ao)+.25*n4.w),0.,1.4);
  c=c*(1.-.75*clamp(calor,0.,1.))+mix(fuego(k),vec3(.35,.95,1.7)*pow(k,1.3)*1.6,frio);
  o=vec4(pow(tono(c*1.12),vec3(1./2.2)),1.)*s.a;}`;

/** Láminas con las que se da grosor a la insignia al girarla. */
const LAMINAS = 12;

export interface Pose {
  /** Giro en radianes. */
  gx?: number; gy?: number;
  luz?: readonly [number, number];
  /** 0 frío, 1 al rojo. */
  calor?: number;
  /** Posición del brillo que la cruza; fuera de 0–1 no se ve. */
  barrido?: number;
  escala?: number; t?: number;
  /** Incandescencia azul (Diamante). */
  frio?: boolean;
}
export interface Luz { subir: (h: Horneado) => number; pintar: (id: number, pose: Pose) => void; limpiar: () => void; cerrar: () => void }

/** Prepara la luz en un lienzo. Null si el navegador no puede (sin WebGL 2). */
export function crearLuz(lienzo: HTMLCanvasElement): Luz | null {
  const gl = lienzo.getContext("webgl2", { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const programa = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, FRAGMENTOS]] as const) {
    const s = gl.createShader(tipo);
    if (!s) return null;
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    gl.attachShader(programa, s);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return null;
  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(programa, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const u = Object.fromEntries(["nor", "sup", "mat", "R", "z", "esc", "capa", "calor", "barrido", "t", "frio", "luz", "canto", "ambiente"]
    .map((k) => [k, gl.getUniformLocation(programa, k)])) as Record<string, WebGLUniformLocation | null>;
  ["nor", "sup", "mat"].forEach((k, i) => gl.uniform1i(u[k]!, i));

  // Sin esta extensión no se pueden reducir las texturas con decimales, y una a medias se lee vacía.
  const reducible = !!(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"));
  const piezas: { texturas: WebGLTexture[]; h: Pick<Horneado, "canto" | "ambiente" | "frio"> }[] = [];
  const textura = (datos: Float32Array | Uint8Array) => {
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    const conDecimales = datos instanceof Float32Array;
    gl.texImage2D(gl.TEXTURE_2D, 0, conDecimales ? gl.RGBA16F : gl.RGBA8, LADO, LADO, 0, gl.RGBA, conDecimales ? gl.FLOAT : gl.UNSIGNED_BYTE, datos);
    const reducida = reducible || !conDecimales;
    if (reducida) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, reducida ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return x;
  };
  const limpiar = () => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
  return {
    limpiar,
    subir: ({ nor, sup, mat, canto, ambiente, frio }) => piezas.push({ texturas: [textura(nor), textura(sup), textura(mat)], h: { canto, ambiente, frio } }) - 1,
    pintar: (id, { gx = 0, gy = 0, luz = [0, 0], calor = 0, barrido = -1, escala = 1, t = 0, frio }) => {
      const { texturas, h } = piezas[id]!;
      gl.viewport(0, 0, lienzo.width, lienzo.height);
      limpiar();
      const a = Math.cos(gy), b = Math.sin(gy), c = Math.cos(gx), d = Math.sin(gx);
      gl.uniformMatrix3fv(u.R!, false, [a, d * b, -c * b, 0, c, d, b, -d * a, c * a]);
      texturas.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      gl.uniform1f(u.esc!, escala);
      gl.uniform1f(u.calor!, calor);
      gl.uniform1f(u.barrido!, barrido);
      gl.uniform1f(u.t!, t);
      gl.uniform1f(u.frio!, (frio ?? h.frio) ? 1 : 0);
      gl.uniform2f(u.luz!, luz[0], luz[1]);
      gl.uniform3f(u.canto!, ...h.canto);
      gl.uniform3f(u.ambiente!, ...h.ambiente);
      const n = Math.abs(gx) + Math.abs(gy) > 0.02 ? LAMINAS : 1;
      for (let k = 0; k < n; k++) {
        gl.uniform1f(u.capa!, k === n - 1 ? 0 : 1);
        gl.uniform1f(u.z!, -0.085 * (1 - k / Math.max(1, n - 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    // El iPhone solo deja unos pocos contextos a la vez: se suelta en cuanto acaba.
    cerrar: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
