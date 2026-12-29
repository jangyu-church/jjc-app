/* 표지(천 + 금박)와 봉투 장면. 화면 카드(WebGL2)로 빛과 그림자를 직접 계산합니다.
 * 기기가 지원하지 않거나 「움직임 줄이기」면 쓰지 않고, 화면은 그대로 열립니다(app.js). */
'use strict';
window.Scene = (() => {
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const DPR = () => Math.min(devicePixelRatio || 1, 2);
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const out = x => 1 - Math.pow(1 - x, 3);
  const sm = x => x * x * (3 - 2 * x);
  const mix = (a, b, t) => a + (b - a) * t;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255);
  const pics = {};
  const pic = u => pics[u] || (pics[u] = new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = no; i.src = u; }));
  const LIGHT = (() => { const v = [-.45, -.7, .9], n = Math.hypot(...v); return v.map(x => x / n); })();

  /* ---- 화면 카드 준비 ---- */
  function Gl(canvas, vs, fs, opt) {
    const g = canvas.getContext('webgl2', Object.assign({ antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' }, opt));
    if (!g) return null;
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; };
    const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, vs)); g.attachShader(p, sh(g.FRAGMENT_SHADER, fs));
    g.bindAttribLocation(p, 0, 'aP'); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    g.useProgram(p);
    const loc = {}, u = n => n in loc ? loc[n] : (loc[n] = g.getUniformLocation(p, n));
    const set = (n, ...v) => { const l = u(n); if (l) g['uniform' + v.length + 'f'](l, ...v); };
    const tex = (unit, name, src, o = {}) => {
      const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.pre); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
      if (src) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
      const w = o.rep ? g.REPEAT : g.CLAMP_TO_EDGE; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, w);
      g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      const an = g.getExtension('EXT_texture_filter_anisotropic'); if (an) g.texParameterf(g.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      g.uniform1i(u(name), unit); return t;
    };
    return { g, p, u, set, tex, size(w, h, q = 1) { const d = DPR() * q; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); g.viewport(0, 0, canvas.width, canvas.height); }, free() { const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
  }

  /* 화면에 놓인 글자를 같은 자리·같은 크기로 그림에 옮김 */
  function ink(root, box, k, color, maxH) {
    const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(box.width * k)); c.height = Math.max(2, Math.round((maxH || box.height) * k));
    const x = c.getContext('2d'); x.scale(k, k); x.textBaseline = 'alphabetic';
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), r = document.createRange(), lim = box.top + (maxH || box.height);
    let n, count = 0;
    while ((n = w.nextNode()) && count < 2600) {
      if (!n.data.trim()) continue;
      const el = n.parentElement, b = el.getBoundingClientRect(); if (el.closest('[data-noink]') || !b.width || b.top > lim || b.bottom < box.top) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
      x.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; { const on = !color && el.closest('[aria-selected=true]'); x.fillStyle = color || (on ? getComputedStyle(on).backgroundColor : cs.color); }
      const asc = x.measureText('가').fontBoundingBoxAscent;
      for (let i = 0; i < n.data.length; i++) {
        const ch = n.data[i]; if (!ch.trim()) continue;
        r.setStart(n, i); r.setEnd(n, i + 1); const q = r.getClientRects()[0]; if (!q || !q.width) continue;
        x.fillText(ch, q.left - box.left, q.top - box.top + asc); count++;
      }
    }
    return c;
  }

  /* ================= 표지 ================= */
  const CV = `in vec2 aP;out vec2 vP;uniform vec2 uR;void main(){vP=vec2(aP.x*.5+.5,.5-aP.y*.5)*uR;gl_Position=vec4(aP,0.,1.);}`;
  const CF = `in vec2 vP;out vec4 o;uniform vec2 uR,uL;uniform vec4 uB;uniform float uN,uE,uW,uD;uniform sampler2D sC,sM;uniform highp sampler2D sH;
  float base(float i){float k=i/(uN-1.);return uB.y+(uB.w-uB.y)*(.5*k+.5*k*k);}
  vec2 hgt(int i,float x){float u=clamp((x-uB.x)/(uB.z-uB.x),0.,1.)*254.;int a=int(u);float f=u-float(a);float p=texelFetch(sH,ivec2(a,i),0).r,q=texelFetch(sH,ivec2(min(a+1,255),i),0).r;return vec2(mix(p,q,f),(q-p)*254./(uB.z-uB.x));}
  void main(){
    vec2 p=vP;vec4 c=texture(sC,p/uD);vec2 n=c.rg*2.-1.;
    float m=0.,ed=0.;
    if(p.x>=uB.x&&p.x<=uB.z&&p.y>uB.y-uW*1.35&&p.y<uB.w+4.){
      float g=clamp((p.y-uB.y)/(uB.w-uB.y),0.,1.),k=(-.5+sqrt(.25+2.*g))*(uN-1.);int s=int(k)-1;
      for(int j=0;j<16;j++){int i=s+j;if(i<0||float(i)>uN-1.)continue;vec2 h=hgt(i,p.x);float q=float(i)/(uN-1.);
        float d=(p.y-base(float(i))+h.x)/sqrt(1.+h.y*h.y),w=mix(.48,.86,q);m=max(m,(1.-smoothstep(w-.42,w+.42,abs(d)))*mix(.78,1.,q));}
    }
    vec2 e=1./vec2(textureSize(sM,0));vec2 t=p/uR;float b=texture(sM,t).g;vec2 bev=vec2(texture(sM,t+vec2(e.x*2.,0.)).g-texture(sM,t-vec2(e.x*2.,0.)).g,texture(sM,t+vec2(0.,e.y*2.)).g-texture(sM,t-vec2(0.,e.y*2.)).g);
    float tx=texture(sM,t).r;m=max(m,tx);
    /* 책등 쪽 접는 홈 */
    float x=p.x-uE,gr=exp(-x*x/30.),gd=-x/15.*gr;
    vec3 N=normalize(vec3(n*1.05+vec2(gd*1.5,0.)-bev*.9*(1.-tx),1.));
    vec3 lp=vec3((.26+uL.x*.30)*uR.x,(.16+uL.y*.22)*uR.y,.62*length(uR)),lv=lp-vec3(p,0.);float D=length(lv);vec3 L=lv/D;
    float fall=pow(lp.z/D,2.4),df=max(dot(N,L),0.);vec3 H=normalize(L+vec3(0.,0.,1.));
    vec3 cloth=vec3(.262,.022,.232)*(.20+1.30*df*fall)*(.55+.62*c.b);cloth+=vec3(.75,.42,.72)*pow(max(dot(N,H),0.),14.)*.050*fall;
    cloth*=1.-.45*gr;cloth*=1.-.28*b*(1.-tx);
    /* 금박: 빛의 자리에 따라 밝고 어두운 띠가 흐름 */
    vec3 F=normalize(vec3(n*.17+bev*.5,1.));vec2 s=(p-uR*.5)/length(uR);
    float a=s.x*2.1+s.y*3.0+F.x*2.2+F.y*2.6-uL.x*1.5-uL.y*1.0;float v=.5+.5*sin(a*2.7+.6),v2=.5+.5*sin(a*7.3+1.9);
    float z=v*.78+v2*.22;vec3 gold=mix(vec3(.50,.315,.135),vec3(.86,.655,.36),smoothstep(.05,.55,z));gold=mix(gold,vec3(1.,.945,.80),smoothstep(.62,1.,z)*.9);
    gold*=.80+.26*fall+.10*(c.b-.5);
    vec3 col=mix(cloth,gold,m);
    col*=1.-.30*smoothstep(.35,.95,length(s*vec2(1.25,1.)));
    o=vec4(pow(col,vec3(.93)),1.);}`;
  function cover(canvas, root, lines) {
    const N = 46, S = 256; let S1 = null, stop = false, t0 = 0, n0 = 0, prev = 0, lx = 0, ly = 0, tx = 0, ty = 0, moved = 0, data, seed, hT, W, H, raf;
    const hsh = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) - .5; };
    const lay = () => {
      const b = root.getBoundingClientRect(), l = lines.getBoundingClientRect(); W = b.width; H = b.height; if (!W || !H) return;
      S1.size(W, H); const k = DPR(), a = ink(root, b, k, '#fff'), x = a.getContext('2d');
      x.save(); x.setTransform(k, 0, 0, k, 0, 0); root.querySelectorAll('[data-logo]').forEach(e => { const q = e.getBoundingClientRect(); logo(x, q.left - b.left, q.top - b.top, q.width); }); x.restore();
      const m = document.createElement('canvas'); m.width = a.width; m.height = a.height; const y = m.getContext('2d');
      y.fillStyle = '#000'; y.fillRect(0, 0, m.width, m.height); y.globalCompositeOperation = 'lighter';
      const tint = (c, f) => { const z = document.createElement('canvas'); z.width = c.width; z.height = c.height; const q = z.getContext('2d'); q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = f; q.fillRect(0, 0, z.width, z.height); return z; };
      y.drawImage(tint(a, '#f00'), 0, 0);
      const small = document.createElement('canvas'), f = 2.4 * k; small.width = Math.max(1, m.width / f); small.height = Math.max(1, m.height / f); const sx = small.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(tint(a, '#0f0'), 0, 0, small.width, small.height); y.imageSmoothingQuality = 'high'; y.drawImage(small, 0, 0, m.width, m.height);
      S1.tex(1, 'sM', m); S1.set('uR', W, H); S1.set('uB', l.left - b.left, l.top - b.top, l.right - b.left, l.bottom - b.top); S1.set('uN', N); S1.set('uE', Math.min(30, W * .055)); S1.set('uD', 210); S1.set('uW', l.height * .22);
      seed = new Float32Array(S * N); const Wd = l.width, amp = l.height * .20;
      for (let i = 0; i < N; i++) { let e = 0; for (let j = 0; j < S; j++) { const u = j / (S - 1), px = u * Wd / 5.2; e = e * .35 + hsh(i, j * 1.7 + 3) * .9; let v = 0; for (let q = 1; q < 6; q++) v += Math.sin(px * .19 * q + i * 1.9 * q + q * q) * hsh(i, q + 90) * 1.5 / q; const env = .30 + .70 * Math.exp(-Math.pow((u - .56 - .10 * Math.sin(i * .5)) / .27, 2)); seed[i * S + j] = amp * env * (Math.abs(v) * .52 + e * .62); } }
    };
    const frame = now => {
      if (stop) return; const still = reduce.matches; if (!still) raf = requestAnimationFrame(frame); if (!t0) t0 = still ? now - 5000 : now; const t = (now - t0) / 1000, g = S1.g;
      if (t > 5 && !still && now - prev < 30) return; prev = now; if (++n0 === 12 && !still && (now - t0) / 11 > 42) S1.size(W, H, .55);
      if (!moved || now - moved > 2600) { tx = Math.sin(t * .42 + .4) * .75; ty = Math.sin(t * .31) * .5; }
      lx += (tx - lx) * .045; ly += (ty - ly) * .045;
      if (t < 4.6 || !data) {
        data = data || new Float32Array(S * N); const q = out(cl(t / 4.2));
        for (let i = 0; i < N; i++) { const k = i / (N - 1), rest = Math.pow(1 - k, 2.6), a = mix(1.05 - .25 * k, rest, sm(cl(q * 1.9 - (1 - k) * .75))); const jit = (1 - q) * .9; for (let j = 0; j < S; j++) { const o = i * S + j; data[o] = seed[o] * a * (1 + jit * Math.sin(t * 9 + j * .33 + i * 2.1)); } }
        g.activeTexture(g.TEXTURE2); if (!hT) { hT = g.createTexture(); g.bindTexture(g.TEXTURE_2D, hT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.uniform1i(S1.u('sH'), 2); }
        g.bindTexture(g.TEXTURE_2D, hT); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.R32F, S, N, 0, g.RED, g.FLOAT, data);
      }
      S1.set('uL', lx, ly); g.drawArrays(g.TRIANGLES, 0, 3);
    };
    const mv = e => { moved = performance.now(); tx = (e.clientX / innerWidth - .5) * 2.4; ty = (e.clientY / innerHeight - .5) * 2.4; };
    const tilt = e => { if (e.gamma == null) return; moved = performance.now(); tx = cl(e.gamma / 28, -1.4, 1.4); ty = cl((e.beta - 45) / 28, -1.4, 1.4); };
    const rs = () => { if (S1 && !stop) { lay(); data = null; t0 = performance.now() - 4300; if (reduce.matches) raf = requestAnimationFrame(frame); } };
    return pic('img/cloth-n.webp').then(im => {
      S1 = Gl(canvas, CV, CF, { alpha: false, antialias: false }); if (!S1) throw 0;
      const g = S1.g, b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      S1.tex(0, 'sC', im, { rep: true }); lay(); addEventListener('pointermove', mv, { passive: true }); addEventListener('deviceorientation', tilt); addEventListener('resize', rs); raf = requestAnimationFrame(frame);
      return { end() { stop = true; cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('deviceorientation', tilt); removeEventListener('resize', rs); S1.free(); } };
    });
  }
  const LG = ['M40 259H233L70 454H40z', 'M275 238V270L256 292V470H82z'];
  function logo(x, l, t, s) { x.save(); x.translate(l, t); x.scale(s / 400, s / 400); x.translate(-56, -56); x.lineWidth = 9; x.strokeStyle = x.fillStyle = '#fff'; x.beginPath(); x.arc(256, 256, 194, 0, 7); x.stroke(); x.beginPath(); x.arc(256, 256, 190, 0, 7); x.clip(); LG.forEach(p => x.fill(new Path2D(p))); x.restore(); }

  /* ================= 봉투 ================= */
  const EV = `in vec3 aP;in vec3 aN;in vec3 aT;in vec2 aL;out vec3 vW,vN,vT;out vec2 vL;uniform vec2 uV;uniform float uD;
  void main(){vW=aP;vN=aN;vT=aT;vL=aL;gl_Position=vec4(aP.x*2./uV.x,-aP.y*2./uV.y,-aP.z/uD*.5,1.-aP.z/uD);}`;
  const EF = `in vec3 vW,vN,vT;in vec2 vL;out vec4 o;
  uniform int uK;uniform vec3 uC,uI,uG,uLt;uniform vec2 uS,uE;uniform float uA,uF0,uF1,uCr,uZ,uOp,uIn,uPh,uUn;uniform vec3 uSeal;uniform vec4 uLe;
  uniform sampler2D sP,sX,sF,sW;
  float hp(vec2 p,vec2 a,vec2 b){vec2 d=normalize(b-a);return dot(p-a,vec2(d.y,-d.x));}
  float smx(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
  float flap(vec2 p){vec2 t=vec2(uS.x*.5,uS.y*.665);return smx(hp(p,t,vec2(0.)),hp(p,vec2(uS.x,0.),t),uS.x*.13);}
  float bot(vec2 p){vec2 t=vec2(uS.x*.5,uS.y*.405);return smx(hp(p,vec2(0.,uS.y+1.),t),hp(p,t,vec2(uS.x,uS.y+1.)),uS.x*.10);}
  float sid(vec2 p){p.x=min(p.x,uS.x-p.x);vec2 t=vec2(uS.x*.515,uS.y*.52);return smx(hp(p,vec2(-1.,-1.),t),hp(p,t,vec2(-1.,uS.y+1.)),uS.x*.05);}
  float box(vec2 p,vec2 c,vec2 h,float r){vec2 q=abs(p-c)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
  float aa(float d){return clamp(.5-d/max(fwidth(d),1e-4),0.,1.);}
  float F(float v,float r){return .5+.5*tanh(clamp(v*1.5/r,-8.,8.));}
  float bx(vec2 q,vec2 h,float r){return (F(q.x+h.x,r)-F(q.x-h.x,r))*(F(q.y+h.y,r)-F(q.y-h.y,r));}
  float hs(float n){return fract(sin(n*91.345)*47453.5453);}
  float ns(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hs(i),hs(i+1.),f)-.5;}
  /* 경첩에서 a만큼 들린 판이 드리우는 그림자 */
  float shad(vec2 p,vec3 l,float a,float kind){vec3 n=vec3(0.,-sin(a),cos(a));float dn=dot(n,l),t=(cos(a)*1.6+sin(a)*p.y)/(abs(dn)<.02?.02:dn);if(t<=0.)return 0.;vec3 q=vec3(p,0.)+l*t;float s=q.y*cos(a)+(q.z-1.6)*sin(a);float d=kind<.5?flap(vec2(q.x,s)):box(vec2(q.x,s),vec2(uE.x*.5,uPh*.5),vec2(uE.x*.5,uPh*.5),1.);d=max(d,-s);float w=1.3+t*.16;return (1.-smoothstep(-w,w,d))/(1.+t*.0035);}
  vec3 lin(vec2 p){float y=p.y,k=clamp(y/uS.y*1.05,0.,1.),v=0.;float g=y/8.5,i0=floor(g);for(int j=0;j<3;j++){float i=i0+float(j);float c=i*8.5-(ns(p.x*.085+i*17.3)+ns(p.x*.21+i*7.7)*.8+.35)*15.*pow(1.-k,1.7);v=max(v,1.-smoothstep(.35,.95,abs(y-c)));}return mix(uI,uG,v*.8);}
  void main(){
    vec2 p=vL;vec3 N=normalize(vN),T=normalize(vT);bool bk=!gl_FrontFacing;vec3 B=cross(N,T);float al=1.,sh=1.,rough=1.;vec3 base=uC;vec4 pn=texture(sP,p/235.);vec2 n=(pn.rg*2.-1.)*.95;vec3 add=vec3(0.);
    vec2 lo=-uLt.xy/uLt.z;
    /* 책상에 지는 그림자: 넓고 옅은 것 + 닿은 자리의 짙은 것 */
    if(uK==6){float z=max(uZ,0.),r=z*.42+9.;vec2 q=p-lo*z*.46-vec2(0.,1.5),h=uS*.5;float sa=bx(q-h,h,r),sb=bx(q-h,h,3.+z*.16);if(uA>1.6){vec2 f=vec2(q.x,-q.y/max(-cos(uA),.05));float d=max(max(flap(f),q.y),max(-q.x,q.x-uS.x));sa=max(sa,1.-smoothstep(-r*.7,r*.7,d));sb=max(sb,1.-smoothstep(-2.,4.,d));}
      float a=.34*sa+.24*sb/(1.+z*.02);o=vec4(.10,.02,.11,1.)*a*uOp;return;}
    if(uK==7){float z=max(uZ,0.),r=z*.40+7.;vec2 q=p-lo*z*.5,h=uE*.5;float a=.24*bx(q-h,h,r)+.16*bx(q-h,h,3.+z*.12);o=vec4(.10,.02,.11,1.)*a*uOp;return;}
    if(uK==0){al=aa(box(p,uS*.5,uS*.5,uS.x*.010));base=texture(sF,p/uS).rgb;vec4 x=texture(sX,p/uS);base=base*(1.-x.a)+x.rgb;n*=.0;}
    if(uK==1){al=aa(box(p,uS*.5,uS*.5,uS.x*.010));base=lin(p+vec2(0.,uS.y*.2));n*=.55;float d=min(bot(p+lo*-5.),sid(p+lo*-5.));sh*=1.-.50*(1.-smoothstep(-3.,17.,d));sh*=1.-.30*exp(-p.y/9.);
      vec2 q=p-lo*7.;sh*=1.-.45*(1.-smoothstep(-7.,7.,box(q,(uLe.xy+uLe.zw)*.5,(uLe.zw-uLe.xy)*.5,1.)));}
    if(uK==2){float b=bot(p),s=sid(p),d=min(b,s);al=aa(d)*aa(box(p,uS*.5,uS*.5,uS.x*.010));
      if(b>0.){sh*=1.-.30*(1.-smoothstep(-1.,8.,bot(p-lo*4.)));sh*=.965;d=s;}
      add+=.13*exp(-pow((d+.9)/.8,2.))*vec3(1.);sh*=1.-.05*exp(-pow((d+4.)/3.,2.));
      sh*=1.-.62*shad(p,uLt,uA,0.);float e=min(min(p.x,uS.x-p.x),uS.y-p.y);n+=.30*exp(-e/2.2)*(p.x<4.?vec2(-1.,0.):p.x>uS.x-4.?vec2(1.,0.):vec2(0.,1.));}
    if(uK==3){float d=flap(p);al=aa(d);if(bk){float m=smoothstep(-uS.x*.021-.5,-uS.x*.021+.5,d);base=mix(lin(vec2(p.x,uS.y*.62-p.y)),uC,m);n*=mix(.55,1.,m);sh*=1.-.13*(1.-smoothstep(0.,2.5,abs(d+uS.x*.021)));sh*=1.-.32*exp(-p.y/8.);
        vec2 q=vec2(p.x,-p.y*max(-cos(uA),0.))-lo*8.;sh*=1.-.45*(1.-smoothstep(-8.,8.,box(q,(uLe.xy+uLe.zw)*.5,(uLe.zw-uLe.xy)*.5,1.)));}
      else{n+=vec2(0.,-.9)*exp(-p.y/3.);vec2 q=p-uSeal.xy-lo*4.5;sh*=1.-.42*(1.-smoothstep(-5.,6.,length(q)-uSeal.z*.86));}
      add+=.14*exp(-pow((d+.9)/.8,2.))*vec3(1.);}
    if(uK==4){n*=.40;base=uC;float H=uPh;al=1.;vec2 t=vec2(p.x/uE.x,(p.y)/uE.y);vec4 x=texture(sX,t);
      if(!bk){base=base*(1.-x.a*uUn)+x.rgb*uUn;}else base*=1.-.045*texture(sX,t).a;
      float y=mod(p.y+.001,H),e=min(y,H-y);bool ee=p.y<2.||p.y>uE.y-2.;if(!ee){sh*=1.-.10*uCr*exp(-e*e/5.);n.y+=(y<H*.5?1.:-1.)*.32*uCr*exp(-e/5.);}
      vec2 q=vW.xy-uSeal.xy;if(uIn>0.){float d=min(bot(q-lo*4.),sid(q-lo*4.));sh*=1.-.42*uIn*(1.-smoothstep(-2.,13.,d));}
      if(uF0>.01&&p.y>=H&&p.y<H*2.&&!bk)sh*=1.-.55*shad(vec2(p.x,p.y-H),uLt,3.14159-uF0,1.);
      if(uF1>.01&&p.y>=H&&p.y<H*2.&&!bk)sh*=1.-.55*shad(vec2(p.x,H*2.-p.y),vec3(uLt.x,-uLt.y,uLt.z),3.14159-uF1,1.);
      vec2 ed=min(p,uE-p);add+=.03*(exp(-ed.x*ed.x)+exp(-ed.y*ed.y));}
    if(uK==5){vec4 w=texture(sW,p);al=w.a;n=(w.rg*2.-1.)*1.05;if(bk){n*=.12;base*=.85;}rough=0.;}
    if(al<.004)discard;
    if(bk){N=-N;n.y=n.y;B=-B;}
    vec3 M=normalize(T*n.x+(bk?-B:B)*n.y+N*sqrt(max(1.-dot(n,n),.02)));
    vec3 V=normalize(vec3(-vW.xy,1500.));vec3 L=uLt;float d0=uLt.z,df=max(dot(M,L),0.);vec3 col;
    if(rough>.5){float am=uK==4?.74:.54,k=1./(am+(1.-am)*1.);col=base*(am+(1.-am)*mix(df/d0,1.,uK==0&&abs(vN.z)>.9995?1.:0.))*k;
      float s=pow(max(dot(M,normalize(L+V)),0.),18.);col+=vec3(1.)*(s*.05-.05*pow(max(dot(vec3(0.,0.,1.),normalize(L+vec3(0.,0.,1.))),0.),18.));col+=add*.55;col*=sh;}
    else{vec3 R=reflect(-V,M);float w1=smoothstep(.80,.97,dot(R,normalize(L*1.6+vec3(0.,0.,.5)))),w2=pow(max(dot(R,normalize(vec3(.8,.35,.55))),0.),9.),fr=pow(1.-max(dot(M,V),0.),3.);
      col=base*(.30+.92*df)+base*base*.35*smoothstep(-.3,.9,df);col+=mix(vec3(1.),base*1.6,.25)*(w1*.62+w2*.16)+fr*vec3(.9,.8,.9)*.20;col*=sh;}
    al*=uOp;o=vec4(clamp(col,0.,1.)*al,al);}`;

  /* 판 하나를 가로 2 × 세로 n 칸으로. at(s): 세로 방향 위치 s에서의 [y, z, 기울기] */
  function strip(x0, x1, len, n, at, l0, l1, flip) {
    const v = [], idx = [];
    for (let i = 0; i <= n; i++) { const s = i / n, q = at(s * len); for (const e of [0, 1]) v.push([e ? x1 : x0, q[0], q[1]], [0, -Math.sin(q[2]), Math.cos(q[2])], [1, 0, 0], [e ? l1[0] : l0[0], mix(l0[1], l1[1], s)]); }
    for (let i = 0; i < n; i++) { const a = i * 2; flip ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    return { v, idx };
  }
  const bend = (a0, k) => s => Math.abs(k) < 1e-5 ? [Math.cos(a0) * s, Math.sin(a0) * s, a0] : [(Math.sin(a0 + k * s) - Math.sin(a0)) / k, (Math.cos(a0) - Math.cos(a0 + k * s)) / k, a0 + k * s];

  let S2 = null, vbo, ibo;
  async function warm(front) {
    const need = [pic('img/paper-n.webp'), pic('img/wax.webp')]; if (front) need.push(pic(front)); return Promise.all(need);
  }
  /* card: 누른 봉투(자리·글자), sheet: 펼쳐질 종이(자리·글자), o: 색 */
  async function open(canvas, card, sheet, o) {
    const [pn, wx, fr] = await Promise.race([warm(o.front), new Promise((_, no) => setTimeout(no, 2500))]);
    const VW = innerWidth, VH = innerHeight;
    if (!S2 || S2.g.isContextLost()) {
      S2 = Gl(canvas, EV, EF, { alpha: true }); if (!S2) throw 0; const g = S2.g;
      vbo = g.createBuffer(); ibo = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, vbo); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ibo);
      ['aP', 'aN', 'aT', 'aL'].forEach((a, i) => { const l = g.getAttribLocation(S2.p, a); if (l >= 0) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, i < 3 ? 3 : 2, g.FLOAT, false, 44, i * 12); } });
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); S2.tex(0, 'sP', pn, { rep: true }); S2.tex(3, 'sW', wx);
    }
    const g = S2.g, set = S2.set, d = DPR(); S2.size(VW, VH);
    const cb = card.getBoundingClientRect(), W = Math.min(VW * .86, VH * .62, 560), H = W * .6607, sb = sheet.getBoundingClientRect();
    const pw = sb.width, k3 = VH / 3 / pw * .84 <= .628, nF = k3 ? 3 : 2, LW = W * .84;
    /* 화면이 길면 종이도 길게, 넓으면 반으로만 접음 */
    let PH = VH - Math.max(0, sb.top); PH = Math.min(PH, nF * pw * .735); if (nF === 2) PH = Math.min(PH, 2 * pw * .62);
    const ls = LW / pw, ph = PH / nF * ls, Lh = PH * ls;
    const tF = S2.tex(1, 'sF', fr), tX1 = S2.tex(2, 'sX', ink(card, cb, W * d / cb.width * (cb.width / cb.width)), { pre: true }), tX2 = S2.tex(2, 'sX', ink(sheet, { left: sb.left, top: Math.max(0, sb.top), width: pw, height: PH }, d, null, PH), { pre: true });
    const T = o.fast ? .56 : 1, END = 4.75; let t = 0, last = 0, speed = 1, done, fin = false;
    set('uV', VW, VH); const cam = 1500; set('uD', cam); set('uLt', ...LIGHT); set('uS', W, H); set('uE', LW, Lh); set('uPh', ph);
    const env = rgb(o.color), lin = rgb(o.lining), thr = rgb(o.thread), wax = rgb(o.wax), paper = rgb(o.paper);
    const sealS = H * .665 * .845, sealR = W * .098;
    const draw = (kind, mesh, M, color) => {
      const f = new Float32Array(mesh.v.length / 4 * 11); let j = 0;
      for (let i = 0; i < mesh.v.length; i += 4) { const p = M.p(mesh.v[i]), n = M.n(mesh.v[i + 1]), q = M.n(mesh.v[i + 2]), l = mesh.v[i + 3]; f.set([...p, ...n, ...q, ...l], j); j += 11; }
      g.uniform1i(S2.u('uK'), kind); set('uC', ...color); g.bufferData(g.ARRAY_BUFFER, f, g.DYNAMIC_DRAW); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.idx), g.DYNAMIC_DRAW); g.drawElements(g.TRIANGLES, mesh.idx.length, g.UNSIGNED_SHORT, 0);
    };
    /* 옮기기·크기·가로축/세로축/평면 돌리기 */
    const mat = (x, y, z, s, ry, rx, rz) => {
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz || 0), sz = Math.sin(rz || 0);
      const rot = v => { let [a, b, c] = v; [a, b] = [a * cz - b * sz, a * sz + b * cz]; [b, c] = [b * cx - c * sx, b * sx + c * cx]; [a, c] = [a * cy + c * sy, -a * sy + c * cy]; return [a, b, c]; };
      return { p: v => { const r = rot(v); return [r[0] * s + x, r[1] * s + y, r[2] * s + z]; }, n: rot };
    };
    const quad = (w, h, l) => ({ v: [[-w / 2, -h / 2, 0], [0, 0, 1], [1, 0, 0], l[0], [w / 2, -h / 2, 0], [0, 0, 1], [1, 0, 0], l[1], [-w / 2, h / 2, 0], [0, 0, 1], [1, 0, 0], l[2], [w / 2, h / 2, 0], [0, 0, 1], [1, 0, 0], l[3]], idx: [0, 2, 1, 1, 2, 3] });
    const rectL = (w, h) => [[0, 0], [w, 0], [0, h], [w, h]];
    const x0 = cb.left + cb.width / 2 - VW / 2, y0 = cb.top + cb.height / 2 - VH / 2, s0 = cb.width / W;

    function render() {
      g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      const a = io(seg(t, 0, .95)), cy = VH * .10;
      const lift = Math.sin(Math.PI * seg(t, 0, .95)) * 190 + 34 * a, fall = Math.pow(seg(t, 2.72, 3.5), 2.2), brk = seg(t, 1.12, 1.5), op = seg(t, 1.44, 2.12);
      const ry = Math.PI * (1 - a), ex = mix(x0, 0, a), ey = mix(y0, cy, a) + fall * (VH * .5 + H * 1.35), ez = lift - fall * 60, es = mix(s0, 1, a), rx = -Math.sin(Math.PI * a) * .16 - fall * .12;
      const E = mat(ex, ey, ez, es, ry, rx, (1 - a) * 0 + Math.sin(Math.PI * a) * .05), eo = t < 3.5 ? 1 : 0;
      const ang = sm(brk) * .30 - Math.sin(brk * Math.PI) * .03 + (Math.PI * .985 - .30) * io(op), curl = Math.sin(Math.PI * brk) * .30 + Math.sin(Math.PI * op) * -.42 + sm(brk) * (1 - op) * .55;
      set('uA', ang); set('uSeal', W / 2, sealS, sealR); set('uIn', 0); set('uUn', 1);
      /* 편지 자리: 봉투 안 → 위로 → 가운데 앞으로 → 펴짐 → 화면 가득 */
      const up = io(seg(t, 2.0, 2.78)), go = io(seg(t, 2.68, 3.42)), un = seg(t, 3.12, 3.98), grow = io(seg(t, 3.78, END - .1));
      const inY = H / 2 - ph / 2 - H * .035, outY = -ph / 2 - H * .02;
      const ly0 = cy + mix(inY, outY - H / 2 + 0, up) + (up < 1 ? 0 : 0), mid = (nF === 3 ? 0 : -ph / 2 * 0);
      let lx = 0, ly = ly0, lz = 36, lsz = 1;
      const topY = Math.max(0, sb.top) - VH / 2, finY = topY + PH / nF * (nF === 3 ? 1.5 : .5), finX = sb.left + pw / 2 - VW / 2;
      const hoverS = Math.min(1.0 / ls * .80, 1.12), fY = nF === 3 ? 0 : -ph * hoverS / 2;
      ly = mix(ly, fY, go); lz = mix(lz, 60, go); lsz = mix(1, hoverS, go);
      lx = mix(lx, finX, grow); ly = mix(ly, finY, grow); lz = mix(lz, 0, grow); lsz = mix(lsz, 1 / ls, grow);
      const lt = Math.sin(Math.PI * go) * -.10 + Math.sin(Math.PI * un) * .05 * (1 - grow), Lm = mat(lx, ly, lz, lsz, Math.sin(Math.PI * go) * .10, lt, Math.sin(Math.PI * seg(t, 2.7, 4.1)) * -.022);
      const inEnv = go <= 0; set('uLe', W / 2 - LW / 2, (ly - ey) + H / 2 - ph / 2, W / 2 + LW / 2, (ly - ey) + H / 2 + ph / 2);
      if (t < 2.0) set('uLe', W / 2 - LW / 2, H * .1, W / 2 + LW / 2, H * .9);
      set('uOp', eo);
      if (eo > 0) {
        /* 책상 그림자 */
        set('uZ', Math.max(4, ez + 0) * 1); const D = mat(ex, ey, 0, es, 0, 0, 0), m = 260, sq = Math.max(.12, Math.abs(Math.cos(ry)));
        const dq = quad(W + m * 2, H + m * 2 + H, [[-m, -m - H], [W + m, -m - H], [-m, H + m], [W + m, H + m]]); dq.v.forEach((q, i) => { if (i % 4 === 0) { q[0] *= sq; q[1] -= H / 2; } }); draw(6, dq, D, [0, 0, 0]);
        if (Math.cos(ry) < 0) {
          g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, tX1); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tF);
          const f = quad(W, H, rectL(W, H)); for (let i = 0; i < 16; i += 4) { f.v[i][0] *= -1; f.v[i + 1] = [0, 0, -1]; f.v[i + 2] = [-1, 0, 0]; } draw(0, f, E, env);
        } else {
          set('uI', ...lin); set('uG', ...thr);
          draw(1, quad(W, H, rectL(W, H)), E, env);
          const bf = bend(ang, curl / (H * .665)), fm = strip(-W / 2, W / 2, H * .70, 26, s => { const q = bf(s); return [q[0] - H / 2, q[1] + 2.2, q[2]]; }, [0, 0], [W, H * .70]);
          const seal = () => { const q = bf(sealS), n = [-Math.sin(q[2]), Math.cos(q[2])], R = sealR * 1.08, h = 3.2, pt = (e, f) => [e * R, q[0] - H / 2 + Math.cos(q[2]) * f * R + n[0] * h, q[1] + 2.2 + Math.sin(q[2]) * f * R + n[1] * h], N = [0, n[0], n[1]], v = []; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(c => v.push(pt(...c), N, [1, 0, 0], [c[0] * .5 + .5, c[1] * .5 + .5])); return { v, idx: [0, 2, 1, 1, 2, 3] }; };
          const back = ang > Math.PI / 2;
          if (back) { draw(5, seal(), E, wax); draw(3, fm, E, env); }
          if (inEnv && t > 1.1) letter(1);
          draw(2, quad(W, H, rectL(W, H)), E, env);
          if (!back) { draw(3, fm, E, env); draw(5, seal(), E, wax); }
        }
      }
      if (!inEnv) letter(0);
      function letter(ins) {
        const f0 = Math.PI * (1 - io(cl(un * 1.55))), f1 = nF === 3 ? Math.PI * (1 - io(cl(un * 1.55 - .55))) : 0, w = LW;
        g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, tX2);
        set('uF0', f0); set('uF1', f1); set('uCr', 1 - grow); set('uOp', 1); set('uIn', ins); set('uSeal', ex - W / 2, ey - H / 2, 1);
        if (!ins) { set('uZ', 26 + 60 * (1 - grow)); const top = -ph / 2 - (nF === 3 || 1 ? ph * cl(-Math.cos(f0)) * 0 + ph * cl(Math.cos(f0)) : 0), btm = ph / 2 + (nF === 3 ? ph * cl(Math.cos(f1)) : 0), hh = btm - top, m = 90; set('uE', w, hh); const q = quad(w + 2 * m, hh + 2 * m, [[-m, -m], [w + m, -m], [-m, hh + m], [w + m, hh + m]]); q.v.forEach((c, i) => { if (i % 4 === 0) { c[1] += (top + btm) / 2; c[2] = -30; } }); set('uOp', cl(go * 2) * (1 - grow * .7)); draw(7, q, Lm, [0, 0, 0]); set('uE', LW, Lh); set('uOp', 1); }
        const cv = a => Math.sin(a) * .55 / ph;
        draw(4, strip(-w / 2, w / 2, ph, 6, s => [s - ph / 2, 0, 0], [0, ph], [w, ph * 2]), Lm, paper);
        if (nF === 3) { const b = bend(f1, -cv(f1)); draw(4, mirror(strip(-w / 2, w / 2, ph, 16, s => { const q = b(s); return [q[0] + ph / 2, q[1] + (f1 > .02 ? .8 : 0), q[2]]; }, [0, ph * 2], [w, ph * 3])), Lm, paper); }
        const b0 = bend(f0, -cv(f0)); draw(4, strip(-w / 2, w / 2, ph, 16, s => { const q = b0(s); return [-q[0] - ph / 2, q[1] + (f0 > .02 ? 1.6 : 0), -q[2]]; }, [0, ph], [w, 0], 1), Lm, paper);
      }
      function mirror(m) { return m; }
    }
    let cnt = 0, t1 = 0;
    return new Promise((ok, no) => {
      const frame = now => {
        if (fin) return; if (g.isContextLost()) { fin = true; S2 = null; return no(); }
        if (!last) last = now; t += Math.min(.05, (now - last) / 1000) * speed / T; last = now;
        try { render(); } catch (x) { fin = true; return no(x); }
        if (o.tick) o.tick(t); if (++cnt === 8 && (now - t1) / 7 > 45) S2.size(VW, VH, .6); if (cnt === 1) t1 = now; if (t >= END) { fin = true; [tF, tX1, tX2].forEach(x => g.deleteTexture(x)); return ok(); } requestAnimationFrame(frame);
      };
      o.ctl = { skip() { speed = 5; }, at(v) { t = v; render(); } }; if (o.hold) { o.hold(o.ctl); return; } requestAnimationFrame(frame);
    });
  }
  const can = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); const y = !!g; if (g) { const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } return y; } catch (e) { return false; } };
  return { can, cover, open, warm, reduce, clear(c) { if (S2 && !S2.g.isContextLost()) { S2.g.clearColor(0, 0, 0, 0); S2.g.clear(S2.g.COLOR_BUFFER_BIT); } } };
})();
