/* Sky, sun, terrain, water and the horizon. */
import { THREE, noiseTexture, uTime } from './geo.js';
import { clamp, lerp, step, noise2, fbm } from './util.js';

const NOISE_GLSL = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;

/* the sky is painted once per course into a texture, so clouds cost nothing while racing */
export function makeSky(R, T) {
  const rt = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType, generateMipmaps: false }), sun = new THREE.Vector3(...T.sun).normalize();
  const mat = new THREE.ShaderMaterial({ depthTest: false, uniforms: { top: { value: new THREE.Color(T.sky[0]) }, hor: { value: new THREE.Color(T.sky[1]) }, sun: { value: sun }, sunC: { value: new THREE.Color(T.sunC) }, cov: { value: T.cloud }, night: { value: T.night ? 1 : 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: NOISE_GLSL + `varying vec2 u;uniform vec3 top,hor,sun,sunC;uniform float cov,night;
    void main(){float az=u.x*6.2831853,el=(u.y*u.y)*1.5707963;vec3 d=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));
     float t=pow(clamp(d.y,0.,1.),.5);vec3 c=mix(hor,top,smoothstep(0.,.85,t));float sd=max(dot(d,sun),0.);
     c+=sunC*(pow(sd,6.)*.12+pow(sd,60.)*.3)*(1.-night*.6);
     if(night>.5){vec2 g=vec2(az*60.,el*70.);vec2 id=floor(g);float s=step(.985,h21(id))*smoothstep(.35,.0,length(fract(g)-.5));c+=s*vec3(.9,.95,1.)*smoothstep(.05,.4,d.y)*1.6;}
     float disc=smoothstep(night>.5?.9990:.9992,night>.5?.9993:.9996,dot(d,sun));c=mix(c,night>.5?vec3(1.2,1.2,1.05):sunC*3.,disc);
     vec2 p=d.xz/(d.y+.16)*1.15;float q=fb(p*1.1+3.7);float big=vn(p*.45+9.);float den=smoothstep(1.-cov*.95,1.12-cov*.6,q+big*.42);
     vec2 o=normalize(sun.xz+1e-4)*.12;float q2=fb((p+o)*1.1+3.7);float lit=clamp(.62+(q-q2)*3.2,0.,1.);
     vec3 cl=mix(mix(hor,top,.45)*.82,mix(vec3(1.),sunC,.45)*1.08,lit);if(night>.5)cl=mix(hor*.5,hor*1.3,lit);
     c=mix(c,cl,den*smoothstep(.015,.16,d.y)*.94);gl_FragColor=vec4(c,1.);}` });
  const sc = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); sc.add(q); const tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(rt); R.render(sc, cam); R.setRenderTarget(null); mat.dispose();
  // dome
  const g = new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.56), p = g.attributes.position, uv = g.attributes.uv, seg = 65;
  for (let i = 0; i < p.count; i++) { const el = Math.asin(clamp(p.getY(i), -1, 1)), az = (i % seg) / 64; uv.setXY(i, az, Math.sqrt(clamp(el / (Math.PI / 2), 0, 1))); const a = az * Math.PI * 2, ce = Math.cos(el); p.setXYZ(i, Math.sin(a) * ce, Math.sin(el), Math.cos(a) * ce); }
  rt.texture.wrapS = THREE.RepeatWrapping; const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: rt.texture, side: THREE.DoubleSide, fog: false, depthWrite: false, toneMapped: true })); dome.scale.setScalar(2400); dome.renderOrder = -10; dome.frustumCulled = false;
  // image-based light from the same sky
  const es = new THREE.Scene(), d2 = dome.clone(); d2.scale.setScalar(50); es.add(d2); const gd = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: T.hemi[1], side: THREE.DoubleSide })); gd.position.y = -2; es.add(gd); const pm = new THREE.PMREMGenerator(R), env = pm.fromScene(es, 0.02); pm.dispose(); gd.material.dispose(); gd.geometry.dispose(); R.toneMapping = tm;
  return { dome, env: env.texture, sun, dispose() { rt.dispose(); env.dispose(); g.dispose(); dome.material.dispose(); } };
}

function maskTextures(t) {
  const { F, MW, MH } = t, A = new Uint8Array(MW * MH * 4), B = new Uint8Array(MW * MH * 4), e = v => clamp(Math.round(128 + v * 10), 0, 255), shade = new Float32Array(MW * MH);
  for (const q of t.trees) { const r = q.k === 'cactus' ? 1.6 : (q.k === 'palm' ? 2.6 : 3.6) * q.s, cx = q.x - t.gx, cz = q.z - t.gz; for (let a = Math.max(0, Math.floor(cz - r)); a <= Math.min(MH - 1, cz + r); a++) for (let b = Math.max(0, Math.floor(cx - r)); b <= Math.min(MW - 1, cx + r); b++) { const d = Math.hypot(b - cx, a - cz) / r; if (d < 1) { const k = a * MW + b; shade[k] = Math.max(shade[k], (1 - d * d) * 0.9); } } }
  for (const h of t.houses.concat([{ ...t.club, big: 1 }])) { const r = h.big ? 19 : 8.5, cx = h.x - t.gx, cz = h.z - t.gz; for (let a = Math.max(0, Math.floor(cz - r)); a <= Math.min(MH - 1, cz + r); a++) for (let b = Math.max(0, Math.floor(cx - r)); b <= Math.min(MW - 1, cx + r); b++) { const d = Math.hypot(b - cx, a - cz) / r, k = a * MW + b; if (d < 1) shade[k] = Math.max(shade[k], 0.75 * (1 - d ** 3)); } }
  for (let i = 0; i < MW * MH; i++) { const j = i * 4; A[j] = e(F.fair[i]); A[j + 1] = e(F.green[i]); A[j + 2] = e(F.bunk[i]); A[j + 3] = e(F.road[i] - t.RW); B[j] = e(F.tee[i]); B[j + 1] = e(F.water[i]); B[j + 2] = shade[i] * 255; B[j + 3] = 255; }
  // hide the painted path where a bridge or a gap carries it
  for (let i = 0; i < t.N; i++) if (t.GP[i]) { const x = Math.round(t.X[i] - t.gx), z = Math.round(t.Z[i] - t.gz); for (let a = -9; a <= 9; a++) for (let b = -9; b <= 9; b++) { const k = (z + a) * MW + x + b; if (k < 0 || k >= MW * MH) continue; const n = Math.round((t.gx + x + b - t.gx) / t.C) + t.GW * Math.round((t.gz + z + a - t.gz) / t.C); if (t.ni[n] >= 0 && t.GP[t.ni[n]]) { A[k * 4 + 3] = 255; A[k * 4] = Math.max(A[k * 4], 140); } } }
  const mk = d => { const x = new THREE.DataTexture(d, MW, MH); x.magFilter = x.minFilter = THREE.LinearFilter; x.needsUpdate = true; return x; }; return [mk(A), mk(B)];
}

function groundMaterial(t, tA, tB) {
  const T = t.T, c = h => ({ value: new THREE.Color(h) }), m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.35 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: tA }, tB: { value: tB }, tN: { value: noiseTexture() }, uTime, uO: { value: new THREE.Vector4(t.gx - 0.5, t.gz - 0.5, 1 / t.MW, 1 / t.MH) }, cR0: c(T.rough[0]), cR1: c(T.rough[1]), cF0: c(T.fair[0]), cF1: c(T.fair[1]), cG: c(T.green), cS: c(T.sand), cP: c(T.path), cK: c(T.dry ? 0xb5653c : T.rocks ? 0x8f8d8a : 0x8a7f6c), uRW: { value: t.RW }, uSea: { value: T.sea ? 1 : 0 }, uAng: { value: (t.L.seed % 10) / 10 * 3.1 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec3 vWN; uniform sampler2D tA,tB,tN; uniform vec4 uO; uniform vec3 cR0,cR1,cF0,cF1,cG,cS,cP,cK; uniform float uTime,uRW,uSea,uAng; float gR; vec3 gN;
      float edge(float d,float w){float f=max(fwidth(d)*.8,w);return 1.-smoothstep(-f,f,d);}
      float stripe(float x,float w){float f=fract(x/w),a=fwidth(x/w)*1.5+.03;return mix(smoothstep(0.,a,f)-smoothstep(.5,.5+a,f),.5,clamp((a-.12)*3.,0.,1.));}`)
      .replace('#include <map_fragment>', `
      vec2 p=vW.xz; vec2 uv=(p-uO.xy)*uO.zw; vec4 A=(texture2D(tA,uv)*255.-128.)/10.; vec4 B=texture2D(tB,uv); float dT=(B.r*255.-128.)/10., dW=(B.g*255.-128.)/10.;
      vec4 n1=texture2D(tN,p*.35), n2=texture2D(tN,p*.053+.3), n3=texture2D(tN,p*.0085); float wob=(n1.g-.5)*.35; gN=vec3(0.); gR=.95;
      float far=clamp(length(vW-cameraPosition)/90.,0.,1.);
      vec3 rough=mix(cR0,cR1,clamp(n3.g*1.5-.25+(n2.r-.5)*.5,0.,1.)); rough*=mix(.5+n1.r*1.0,1.,far*.7)*(.86+.28*n2.g);
      vec2 d1=vec2(cos(uAng),sin(uAng)),d2=vec2(-d1.y,d1.x); float s1=stripe(dot(p,d1),13.),s2=stripe(dot(p,d2),13.); float ck=s1*(1.-s2)+s2*(1.-s1);
      vec3 fair=mix(cF0,cF1,ck*.95)*(.93+.14*n2.g)*mix(.84+.32*n1.r,1.,far*.7);
      vec3 cut=mix(rough,cF0,.55)*.94;
      vec3 col=rough; float slope=1.-normalize(vWN).y;
      float rk=smoothstep(.22,.36,slope+(n2.r-.5)*.12); vec3 rock=cK*(.62+.6*n2.r)*(.82+.36*smoothstep(.3,.7,fract(vW.y*.22+n2.g*.5)));
      float dF=A.r+wob; col=mix(col,cut,edge(dF-2.,.12)); float fm=edge(dF,.06); col=mix(col,fair,fm);
      float dG=A.g; col=mix(col,cF0*.92,edge(dG-1.1,.05)); float gm=edge(dG,.04); col=mix(col,cG*(.95+.1*stripe(dot(p,d2),2.6))*(.97+.06*n1.r),gm); gR=mix(gR,.8,gm);
      float tm=edge(dT,.04); col=mix(col,cut*.9,edge(dT-.7,.08)); col=mix(col,mix(cF1,cG,.4)*(.94+.12*stripe(dot(p,d1),2.4)),tm);
      col=mix(col,rock,rk*(1.-gm)*(1.-tm)); 
      if(uSea>.5){float b=smoothstep(2.3,1.2,vW.y+(n2.r-.5)*1.4)*(1.-rk);col=mix(col,cS*(.9+.16*n1.r),b);col=mix(col,cS*.55,b*smoothstep(.35,.0,vW.y));}
      float mud=1.-smoothstep(-.3,1.5,dW+(n1.g-.5)*1.3); col=mix(col,mix(cS*.72,cR0*.8,.35)*(.8+.35*n1.r),mud*.9);
      float dB=A.b+(n1.g-.5)*.5; col=mix(col,rough*.62,edge(dB-.42,.1)*(1.-edge(dB,.05))*.85); float bm=edge(dB,.05);
      float rip=sin(dot(p,vec2(5.1,3.3))+n2.r*9.+n2.g*6.); vec3 sand=cS*(.95+.1*n1.r+.03*rip); sand*=1.-.38*smoothstep(-.9,-.05,dB); col=mix(col,sand,bm); gN+=vec3(rip*.09,0.,rip*.06)*bm*(1.-far); 
      float dR=A.a; float pe=edge(dR+(n1.r-.5)*.25,.05); vec3 dirt=mix(cS,cR0,.45)*.72; col=mix(col,dirt*(.8+.4*n1.r),edge(dR-.55-(n1.g-.5)*.9,.25)*.75);
      float wear=1.-.13*exp(-pow((abs(dR+uRW)-uRW*.36)/(uRW*.17),2.)); vec3 path=cP*(.86+.2*n1.r+.12*n2.r)*wear*(.95+.1*n3.g); path=mix(path,cP*1.13,edge(-dR-.34,.03)*.65); path*=1.-.32*edge(abs(dR+.36)-.035,.02);
      col=mix(col,path,pe*step(dR,8.)); gR=mix(gR,.82,pe);
      col*=1.-.6*B.b*(1.-pe*.4); float cs=texture2D(tN,p*.0021+vec2(uTime*.0016,uTime*.0007)).g; col*=mix(1.,.8,smoothstep(.5,.66,cs));
      gN+=vec3(n1.b-.5,0.,n1.a-.5)*(.5*(1.-fm)+.12)*(1.-far)*(1.-pe*.7)*(1.-gm);
      diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);');
  };
  return m;
}

export function makeLand(t, sky) {
  const grp = new THREE.Group(), T = t.T, [tA, tB] = maskTextures(t), mat = groundMaterial(t, tA, tB), { GW, GH, C, gx, gz, HY } = t, disp = [tA, tB, mat];
  const N3 = 32, hAt = (a, b) => HY[clamp(a, 0, GH - 1) * GW + clamp(b, 0, GW - 1)];
  for (let ca = 0; ca < GH - 1; ca += N3) for (let cb = 0; cb < GW - 1; cb += N3) {
    const ea = Math.min(ca + N3, GH - 1), eb = Math.min(cb + N3, GW - 1); let near = 1e9; for (let a = ca; a <= ea; a += 8) for (let b = cb; b <= eb; b += 8) near = Math.min(near, t.rdist(gx + b * C, gz + a * C)); const st = near < 34 ? 1 : near < 90 ? 2 : 4;
    const as = [], bs = []; for (let a = ca; a < ea; a += st) as.push(a); as.push(ea); for (let b = cb; b < eb; b += st) bs.push(b); bs.push(eb); const nb = bs.length, na = as.length, P = [], N = [], I = [];
    const vert = (a, b, dy) => { P.push(gx + b * C, hAt(a, b) - dy, gz + a * C); const nx = hAt(a, b - 1) - hAt(a, b + 1), nz = hAt(a - 1, b) - hAt(a + 1, b), l = Math.hypot(nx, 2 * C, nz); N.push(nx / l, 2 * C / l, nz / l); };
    for (const a of as) for (const b of bs) vert(a, b, 0); for (let i = 0; i < na - 1; i++) for (let j = 0; j < nb - 1; j++) { const k = i * nb + j; I.push(k, k + nb, k + 1, k + 1, k + nb, k + nb + 1); }
    const rim = []; for (let j = 0; j < nb; j++) rim.push([0, j]); for (let i = 1; i < na; i++) rim.push([i, nb - 1]); for (let j = nb - 2; j >= 0; j--) rim.push([na - 1, j]); for (let i = na - 2; i >= 0; i--) rim.push([i, 0]); const b0 = P.length / 3; rim.forEach(([i, j]) => vert(as[i], bs[j], 2.5 + st)); for (let q = 0; q < rim.length - 1; q++) { const a = rim[q][0] * nb + rim[q][1], b = rim[q + 1][0] * nb + rim[q + 1][1]; I.push(a, b, b0 + q, b, b0 + q + 1, b0 + q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; grp.add(m); disp.push(g);
  }
  { // land beyond the course
    const S = 44, x0 = gx - 24 * S, z0 = gz - 24 * S, nx = Math.ceil(((GW - 1) * C + 48 * S) / S), nz = Math.ceil(((GH - 1) * C + 48 * S) / S), P = [], I = [], X1 = gx + (GW - 1) * C, Z1 = gz + (GH - 1) * C;
    const inR = (x, z, m) => x > gx + m && x < X1 - m && z > gz + m && z < Z1 - m;
    for (let a = 0; a <= nz; a++) for (let b = 0; b <= nx; b++) { const x = x0 + b * S, z = z0 + a * S, ex = Math.max(gx - x, x - X1, 0), ez = Math.max(gz - z, z - Z1, 0), o = Math.hypot(ex, ez), d = t.cdist(clamp(x, gx, X1), clamp(z, gz, Z1)) + o; let h = t.base(x, z, d); if (inR(x, z, 0)) h -= 9; else if (o < 30) h -= 0.6; P.push(x, h, z); }
    const w = nx + 1; for (let a = 0; a < nz; a++) for (let b = 0; b < nx; b++) { if (inR(x0 + b * S, z0 + a * S, 2) && inR(x0 + (b + 1) * S, z0 + (a + 1) * S, 2)) continue; const k = a * w + b; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); grp.add(new THREE.Mesh(g, mat)); disp.push(g);
  }
  { // hills, mesas or snow peaks on the horizon
    const [col, H, kind] = T.far, P = [], Cc = [], I = [], n = 220, base = new THREE.Color(col), hz = new THREE.Color(T.sky[1]), sn = new THREE.Color(0xf6fbff), tmp = new THREE.Color(), cx = gx + GW * C / 2, cz = gz + GH * C / 2, R0 = Math.max(GW, GH) * C / 2 + 820;
    for (const [q, rad, sc, fogv] of [[0, R0 + 420, 1.25, 0.62], [1, R0, 0.8, 0.38]]) { const b0 = P.length / 3; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, u = Math.cos(a) * 5 + q * 9, v = Math.sin(a) * 5; let h = Math.abs(1 - Math.abs(fbm(u, v, 77 + q) * 1.9)); if (kind === 'mesa') h = 0.35 + 0.65 * step(0.0, 0.12, noise2(u * 1.4, v * 1.4, 5)); if (kind === 'snow') h = 0.35 + 0.65 * Math.abs(noise2(u * 1.7, v * 1.7, 5)) + 0.25 * Math.abs(noise2(u * 6, v * 6, 6)); h *= H * sc; for (const [f, yy] of [[0, -60], [1, h * 0.45], [2, h * 0.72], [3, h]]) { P.push(cx + Math.cos(a) * (rad + f * 40), yy, cz + Math.sin(a) * (rad + f * 40)); tmp.copy(base).multiplyScalar(0.8 + 0.3 * noise2(i * 0.5, f * 1.7, 3) + (kind === 'mesa' && f === 2 ? 0.2 : 0)); if (kind === 'snow' && f >= 2) tmp.lerp(sn, f === 3 ? 0.95 : 0.55); tmp.lerp(hz, clamp(fogv + 0.25 * (1 - f / 3), 0, 1)); Cc.push(tmp.r, tmp.g, tmp.b); } } for (let i = 0; i < n; i++) for (let f = 0; f < 3; f++) { const k = b0 + i * 4 + f; I.push(k, k + 1, k + 4, k + 1, k + 5, k + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); m.renderOrder = -5; grp.add(m); disp.push(g, m.material);
  }
  // water
  const c = h => ({ value: new THREE.Color(h) }), wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { deep: c(T.water[0]), shal: c(T.water[1]), top: c(T.sky[0]), hor: c(T.sky[1]), sun: { value: sky.sun.clone() }, sunC: c(T.sunC), nt: { value: T.night ? 1 : 0 } }]),
    vertexShader: 'attribute float dep;varying float vD;varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){vD=dep;vW=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(vW,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `varying float vD;varying vec3 vW;uniform sampler2D tN;uniform float uTime,nt;uniform vec3 deep,shal,top,hor,sun,sunC;\n#include <fog_pars_fragment>
    void main(){vec2 p=vW.xz;vec3 v=cameraPosition-vW;float dist=length(v);v/=dist;vec2 a=texture2D(tN,p*.045+uTime*vec2(.012,.008)).ba-.5,b=texture2D(tN,p*.11-uTime*vec2(.016,-.011)).ab-.5;vec3 n=normalize(vec3((a+b)*.42/(1.+dist*.012),1.).xzy);
    float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);r.y=abs(r.y);vec3 sk=mix(hor,top,smoothstep(0.,.8,sqrt(r.y)));float d=clamp(vD/2.2,0.,1.);vec3 c=mix(shal,deep,smoothstep(0.,1.,d))*(nt>.5?.7:1.);
    c=mix(c,sk,clamp(fr*1.1+.05,0.,.85));c+=sunC*pow(max(dot(r,sun),0.),240.)*3.;float sp=texture2D(tN,p*.21+uTime*.02).r;c+=sunC*.35*smoothstep(.74,.82,sp)*pow(max(dot(r,sun),0.),12.);
    float fo=smoothstep(.42,.1,vD+(texture2D(tN,p*.16+uTime*.02).r-.5)*.55);c=mix(c,vec3(1.)*(nt>.5?.5:1.),fo*.55);float al=mix(.55,.96,smoothstep(0.,.9,vD));gl_FragColor=vec4(c,max(al,fr));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    }` });
  wm.uniforms.uTime = uTime; wm.uniforms.tN = { value: noiseTexture() }; disp.push(wm);
  const P = [], D = [], I = [], id = new Map();
  for (let a = 0; a < GH; a++) for (let b = 0; b < GW; b++) { const x = gx + b * C, z = gz + a * C, w = t.F.water[a * C * t.MW + b * C]; if (w > 5) continue; const lv = t.waters[t.wid[a * C * t.MW + b * C]]?.level; if (lv == null) continue; const h = hAt(a, b); id.set(a * GW + b, P.length / 3); P.push(x, lv, z); D.push(w > 0 ? Math.min(0, lv - h) : lv - h); }
  for (const [k, i] of id) { const r = id.get(k + 1), d = id.get(k + GW), e = id.get(k + GW + 1); if (r == null || d == null || e == null) continue; if (Math.max(P[i * 3 + 1], P[r * 3 + 1], P[d * 3 + 1], P[e * 3 + 1]) - Math.min(P[i * 3 + 1], P[r * 3 + 1], P[d * 3 + 1], P[e * 3 + 1]) > 0.01) continue; if (Math.max(D[i], D[r], D[d], D[e]) < -0.3) continue; I.push(i, d, r, r, d, e); }
  if (I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); const m = new THREE.Mesh(g, wm); m.renderOrder = 2; m.frustumCulled = false; grp.add(m); disp.push(g); }
  if (T.sea) { // sea: fine near the shore for foam, coarse to the horizon
    const S = 8, nx = Math.ceil((GW - 1) * C / S), nz = Math.ceil((GH - 1) * C / S), P2 = [], D2 = [], I2 = []; for (let a = 0; a <= nz; a++) for (let b = 0; b <= nx; b++) { const x = gx + b * S, z = gz + a * S; P2.push(x, 0, z); D2.push(Math.max(-3, -t.Hg(x, z))); } const w = nx + 1; for (let a = 0; a < nz; a++) for (let b = 0; b < nx; b++) { const k = a * w + b; if (Math.max(D2[k], D2[k + 1], D2[k + w], D2[k + w + 1]) < -1) continue; I2.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
    const X0 = gx, X1 = gx + nx * S, Z0 = gz, Z1 = gz + nz * S, F = 3000, add = (a, b, c2, d) => { const k = P2.length / 3; P2.push(a, 0, b, a, 0, d, c2, 0, b, c2, 0, d); D2.push(8, 8, 8, 8); I2.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }; add(X0 - F, Z0 - F, X1 + F, Z0); add(X0 - F, Z1, X1 + F, Z1 + F); add(X0 - F, Z0, X0, Z1); add(X1, Z0, X1 + F, Z1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(D2, 1)); g.setIndex(I2); const m = new THREE.Mesh(g, wm); m.renderOrder = 1; m.frustumCulled = false; grp.add(m); disp.push(g);
  }
  return { grp, dispose() { disp.forEach(d => d.dispose()); } };
}
