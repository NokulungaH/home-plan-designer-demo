/* Small WebGL2 renderer: one sun with soft shadows, and materials (brick, tiles,
   sheeting, timber...) painted in the shader so there are no image downloads. */
(function () {
  'use strict';
  const HP = (window.HP = window.HP || {});

  /* ---------- vector helpers ---------- */
  const V = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  };
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
  }
  function perspective(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  }
  function ortho(l, r, b, t, n, f) {
    return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  }
  function look(eye, at) {
    const z = V.norm(V.sub(eye, at));
    const x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  }

  /* ---------- mesh builder ---------- */
  const MAT = { plain: 0, brick: 1, plaster: 2, timber: 3, steel: 4, tile: 5, sheet: 6, grass: 7, paving: 8, glass: 9, water: 10, solar: 11, leaf: 12, wood: 13, tarSurface: 14 };
  const rgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  class Mesh {
    constructor() { this.a = []; }
    vert(p, n, t, mat, col) {
      let b = V.cross(n, t);
      if (b[1] < -1e-6 || (Math.abs(b[1]) < 1e-6 && b[2] < 0)) b = [-b[0], -b[1], -b[2]];
      this.a.push(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], t[2], V.dot(p, t), V.dot(p, b), col[0], col[1], col[2], mat);
    }
    tri(a, b, c, mat, col, tan) {
      const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))), t = tan || V.norm(V.sub(b, a));
      [a, b, c].forEach((p) => this.vert(p, n, t, mat, col));
    }
    quad(a, b, c, d, mat, col) { const t = V.norm(V.sub(b, a)); this.tri(a, b, c, mat, col, t); this.tri(a, c, d, mat, col, t); }
    // faces: optional {px,nx,py,ny,pz,nz: [mat, col] or null to skip}
    box(x0, y0, z0, x1, y1, z1, mat, col, faces) {
      const f = faces || {}, g = (k) => (k in f ? f[k] : [mat, col]);
      let m;
      if ((m = g('pz'))) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m[0], m[1]);
      if ((m = g('nz'))) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m[0], m[1]);
      if ((m = g('px'))) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m[0], m[1]);
      if ((m = g('nx'))) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m[0], m[1]);
      if ((m = g('py'))) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m[0], m[1]);
      if ((m = g('ny'))) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m[0], m[1]);
    }
    // slab with a sloped quad on top: four corners in order, thickness downwards
    plate(a, b, c, d, th, mat, col, edgeCol) {
      if (V.cross(V.sub(b, a), V.sub(c, a))[1] < 0) [a, b, c, d] = [b, a, d, c]; // keep the top facing up
      const dn = (p) => [p[0], p[1] - th, p[2]], e = edgeCol || col;
      this.quad(a, b, c, d, mat, col);
      this.quad(dn(a), dn(b), dn(c), dn(d), MAT.plain, e);
      [[a, b], [b, c], [c, d], [d, a]].forEach(([p, q]) => this.quad(dn(p), dn(q), q, p, MAT.plain, e));
    }
    cyl(cx, y0, cz, r, y1, mat, col, seg, r2) {
      seg = seg || 14; r2 = r2 == null ? r : r2;
      const p = (i, rr, y) => { const a = (i / seg) * Math.PI * 2; return [cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr]; };
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)], t0 = [-n0[2], 0, n0[0]], t1 = [-n1[2], 0, n1[0]];
        const A = p(i, r, y0), B = p(i + 1, r, y0), C = p(i + 1, r2, y1), D = p(i, r2, y1);
        [[A, n0, t0], [B, n1, t1], [C, n1, t1], [A, n0, t0], [C, n1, t1], [D, n0, t0]].forEach((q) => this.vert(q[0], q[1], q[2], mat, col));
        this.tri([cx, y1, cz], C, D, mat, col, [1, 0, 0]);
      }
    }
    blob(cx, cy, cz, rx, ry, rz, col, seed) {
      const U = 14, W = 9, pt = (i, j) => {
        const a = (i / U) * Math.PI * 2, b = (j / W) * Math.PI;
        const d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
        const k = 1 + 0.11 * Math.sin(d[0] * 5 + seed) * Math.cos(d[2] * 6 + seed * 2) + 0.07 * Math.sin(d[1] * 9 + seed * 3 + d[0] * 7);
        return [[cx + d[0] * rx * k, cy + d[1] * ry * k, cz + d[2] * rz * k], V.norm([d[0] / rx, d[1] / ry, d[2] / rz])];
      };
      for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) {
        const A = pt(i, j), B = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1);
        [A, B, C, A, C, D].forEach((q) => this.vert(q[0], q[1], [1, 0, 0], MAT.leaf, col));
      }
    }
  }

  /* ---------- shaders ---------- */
  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 t;
  layout(location=3) in vec2 uv; layout(location=4) in vec3 c; layout(location=5) in float m;
  uniform mat4 vp, svp; out vec3 P,N,T,C; out vec2 U; out vec4 S; flat out int M;
  void main(){ P=p;N=n;T=t;C=c;U=uv;M=int(m+.5); S=svp*vec4(p+n*.05,1.); gl_Position=vp*vec4(p,1.); }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 P,N,T,C; in vec2 U; in vec4 S; flat in int M;
  uniform vec3 eye, sun, sky0, sky1, haze; uniform sampler2DShadow sm; out vec4 o;
  float h2(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
  float ns(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fade(float w){ return 1.-smoothstep(.25,.9,w); }
  float groove(float x,float w){ float f=fwidth(x); float d=.5-abs(fract(x)-.5); return (1.-smoothstep(w,w+f*1.4+.001,d))*fade(f); }
  vec3 skyc(vec3 d){ float k=clamp(d.y,0.,1.); return mix(haze,mix(sky1,sky0,smoothstep(.05,.7,k)),smoothstep(-.02,.22,d.y)); }
  float shadow(vec3 nn){
    vec3 q=S.xyz*.5+.5; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.) return 1.;
    float b=.0009, r=0., s=1./2048.;
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) r+=texture(sm,vec3(q.xy+vec2(i,j)*s*1.1,q.z-b));
    return r/9.; }
  void main(){
    vec3 n=normalize(N), v=normalize(eye-P); if(dot(n,v)<0.) n=-n;
    vec3 t=normalize(T); vec3 a=pow(C,vec3(2.2)); float spec=0., refl=0., emis=0.;
    if(M==1){ vec2 b=vec2(U.x/.232,U.y/.086); float row=floor(b.y); b.x+=.5*mod(row,2.);
      float k=fade(fwidth(b.y)); float r=h2(vec2(floor(b.x),row)); a*=mix(.96,.74+.46*r,k);
      float j=max(groove(b.x,.03),groove(b.y,.075)); a=mix(a,vec3(.42,.38,.33),j*.75); }
    else if(M==2){ a*=.95+.07*ns(P.xz*3.+P.y*2.7)+.03*ns(U*24.)*fade(fwidth(U.x*24.)); }
    else if(M==3){ float b=U.y/.16; float r=h2(vec2(floor(b),3.)); a*=mix(1.,.82+.3*r+.12*ns(vec2(U.x*2.5+r*40.,U.y*40.)),fade(fwidth(b))); a*=1.-.62*groove(b,.05); }
    else if(M==4){ float x=U.x*6.2832/.3; float k=fade(fwidth(U.x/.3)); float s=clamp(cos(x)*2.4,-1.,1.); n=normalize(n+t*s*.55*k); a*=1.-.14*k*(1.-smoothstep(-.6,.4,sin(x))); spec=.12; }
    else if(M==5){ vec2 b=vec2(U.x/.3,U.y/.33); float k=fade(fwidth(b.y)); float row=floor(b.y); float r=h2(vec2(floor(b.x),row));
      a*=mix(.93,.8+.32*r,k); n=normalize(n+t*cos(b.x*6.2832)*.45*k); a*=1.-.5*k*smoothstep(.82,1.,1.-fract(b.y)); }
    else if(M==6){ float x=U.x/.38; float k=fade(fwidth(x)); float f=fract(x)-.5; float rib=smoothstep(.16,.1,abs(f)); float sl=(smoothstep(.17,.13,abs(f))-smoothstep(.1,.07,abs(f)))*sign(f);
      n=normalize(n+t*sl*.8*k); a*=1.+.1*rib*k; spec=.18; }
    else if(M==7){ a*=.78+.3*ns(P.xz*1.1)+.16*ns(P.xz*7.)*fade(fwidth(P.x*7.))+.05*ns(P.xz*.15); }
    else if(M==8){ vec2 b=P.xz/.45; float r=h2(floor(b)); a*=mix(.95,.88+.16*r,fade(fwidth(b.x))); a*=1.-.3*max(groove(b.x,.03),groove(b.y,.03)); }
    else if(M==9){ refl=1.; a*=.35; }
    else if(M==10){ refl=.75; n=normalize(n+vec3(ns(P.xz*2.2)-.5,0.,ns(P.zx*2.2+9.)-.5)*.12); }
    else if(M==11){ vec2 b=U/vec2(.17,.17); a*=1.+.9*max(groove(b.x,.04),groove(b.y,.04)); refl=.35; }
    else if(M==12){ float r=ns(P.xz*5.+P.y*6.); a*=.6+.75*r; n=normalize(n+vec3(r-.5,ns(P.zy*6.)-.5,ns(P.xy*6.)-.5)*.9); }
    else if(M==13){ vec2 b=vec2(U.x/1.2,U.y/.14); a*=.86+.26*h2(floor(b+vec2(.5*mod(floor(b.y),2.),0.))); }
    else if(M==14){ a*=.9+.2*ns(P.xz*9.); }
    float nl=max(dot(n,sun),0.); float sh=nl>0.?shadow(n):0.;
    vec3 amb=mix(vec3(.24,.21,.17),vec3(.40,.48,.60),n.y*.5+.5);
    amb*=mix(.72,1.,smoothstep(0.,1.6,P.y+max(n.y,0.)*2.));
    amb+=vec3(.20,.21,.23)*max(dot(n,normalize(vec3(-sun.x,.25,-sun.z))),0.);
    vec3 col=a*(amb*1.12+vec3(1.55,1.42,1.2)*nl*sh);
    vec3 hv=normalize(sun+v); col+=spec*sh*pow(max(dot(n,hv),0.),30.);
    if(refl>0.){ vec3 r=reflect(-v,n); float f=mix(.3,1.,pow(1.-max(dot(n,v),0.),3.)); col=mix(col,skyc(vec3(r.x,abs(r.y),r.z)),f*refl*.85); col+=refl*sh*pow(max(dot(r,sun),0.),220.)*2.; }
    float d=length(eye-P); vec2 g=P.xz; float fg=smoothstep(38.,105.,length(g)); if(M==7||M==14) col=mix(col,haze,fg);
    o=vec4(pow(col/(1.+col*.12),vec3(1./2.2)),1.);
  }`;
  const VS2 = `#version 300 es
  layout(location=0) in vec3 p; uniform mat4 vp; void main(){ gl_Position=vp*vec4(p,1.); }`;
  const FS2 = `#version 300 es
  precision mediump float; void main(){}`;
  const VSQ = `#version 300 es
  uniform mat4 ivp; out vec3 D; void main(){ vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(q,1.,1.);
    vec4 a=ivp*vec4(q,-1.,1.), b=ivp*vec4(q,1.,1.); D=b.xyz/b.w-a.xyz/a.w; }`;
  const FSQ = `#version 300 es
  precision highp float; in vec3 D; uniform vec3 sky0,sky1,haze; out vec4 o;
  void main(){ vec3 d=normalize(D); float k=clamp(d.y,0.,1.); vec3 c=mix(haze,mix(sky1,sky0,smoothstep(.05,.7,k)),smoothstep(-.02,.22,d.y)); o=vec4(pow(c/(1.+c*.12),vec3(1./2.2)),1.); }`;

  function invert(m) {
    const a = Array.from(m), inv = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (let i = 0; i < 4; i++) {
      let pv = i;
      for (let r = i + 1; r < 4; r++) if (Math.abs(a[i * 4 + r]) > Math.abs(a[i * 4 + pv])) pv = r;
      for (let c = 0; c < 4; c++) { let q = a[c * 4 + i]; a[c * 4 + i] = a[c * 4 + pv]; a[c * 4 + pv] = q; q = inv[c * 4 + i]; inv[c * 4 + i] = inv[c * 4 + pv]; inv[c * 4 + pv] = q; }
      const d = a[i * 4 + i];
      for (let c = 0; c < 4; c++) { a[c * 4 + i] /= d; inv[c * 4 + i] /= d; }
      for (let r = 0; r < 4; r++) if (r !== i) { const k = a[i * 4 + r]; for (let c = 0; c < 4; c++) { a[c * 4 + r] -= k * a[c * 4 + i]; inv[c * 4 + r] -= k * inv[c * 4 + i]; } }
    }
    return new Float32Array(inv);
  }

  class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
      if (!gl) throw new Error('WebGL2 is not available');
      this.gl = gl; this.canvas = canvas; this.groups = {};
      const prog = (v, f) => {
        const p = gl.createProgram();
        [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); });
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const u = {}; const k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < k; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
        return { p, u };
      };
      this.main = prog(VS, FS); this.depth = prog(VS2, FS2); this.bg = prog(VSQ, FSQ);
      this.empty = gl.createVertexArray();
      this.sm = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sm);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sm, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.sun = V.norm([-0.52, 0.66, 0.74]);
    }
    load(groups) {
      const gl = this.gl;
      Object.values(this.groups).forEach((g) => { gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.buf); });
      this.groups = {};
      Object.entries(groups).forEach(([k, mesh]) => {
        const d = new Float32Array(mesh.a), vao = gl.createVertexArray(), buf = gl.createBuffer();
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9], [4, 3, 11], [5, 1, 14]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 60, o * 4); });
        this.groups[k] = { vao, buf, n: d.length / 15 };
      });
      gl.bindVertexArray(null);
      this.dirty = true;
    }
    drawGroups(vis) {
      const gl = this.gl;
      Object.entries(this.groups).forEach(([k, g]) => { if (g.n && vis(k)) { gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, 0, g.n); } });
    }
    shadowPass(vis, centre, radius) {
      const gl = this.gl, s = this.sun, c = centre, R = radius;
      const eye = [c[0] + s[0] * R * 2, c[1] + s[1] * R * 2, c[2] + s[2] * R * 2];
      this.svp = mul(ortho(-R, R, -R, R, 0.1, R * 4), look(eye, c));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, 2048, 2048);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.vp, false, this.svp);
      this.drawGroups((k) => k !== 'land' && vis(k));
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    render(cam, vis) {
      const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
      const vp = mul(perspective(cam.fov, w / h, 0.5, 400), look(cam.eye, cam.at));
      const lin = (a) => a.map((v) => Math.pow(v, 2.2));
      const cols = { sky0: lin([0.36, 0.58, 0.82]), sky1: lin([0.68, 0.82, 0.92]), haze: lin([0.87, 0.9, 0.89]) };
      gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const set = (u) => Object.entries(cols).forEach(([k, v]) => gl.uniform3fv(u[k], v));
      gl.disable(gl.DEPTH_TEST); gl.useProgram(this.bg.p); gl.bindVertexArray(this.empty);
      gl.uniformMatrix4fv(this.bg.u.ivp, false, invert(vp)); set(this.bg.u); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      const u = this.main.u; gl.useProgram(this.main.p);
      gl.uniformMatrix4fv(u.vp, false, vp); gl.uniformMatrix4fv(u.svp, false, this.svp);
      gl.uniform3fv(u.eye, cam.eye); gl.uniform3fv(u.sun, this.sun); set(u);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sm); gl.uniform1i(u.sm, 0);
      this.drawGroups(vis); gl.bindVertexArray(null);
    }
  }

  Object.assign(HP, { V, Mesh, MAT, rgb, Renderer });
})();
