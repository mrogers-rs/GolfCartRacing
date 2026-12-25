/* Geometry helpers. Every solid thing in the game is merged into one vertex-coloured mesh with an "aux" attribute:
   aux = (tint, roughness, metalness). tint 1 means the per-instance colour applies to that vertex. One material draws it all. */
import * as THREE from '../vendor/three.module.min.js';
export const uTime = { value: 0 };
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color();
export const lin = hex => new THREE.Color(hex);

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; }
  /* o: pos [x,y,z], rot [x,y,z], sc number|[x,y,z], tint, r(oughness), m(etalness), fn(x,y,z) -> shade multiplier */
  add(g, color, o = {}) {
    const s = o.sc == null ? [1, 1, 1] : typeof o.sc === 'number' ? [o.sc, o.sc, o.sc] : o.sc;
    M4.compose(P3.set(...(o.pos || [0, 0, 0])), Q.setFromEuler(E.set(...(o.rot || [0, 0, 0]), o.ord || 'XYZ')), S3.set(...s));
    const h = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(M4), p = h.attributes.position, n = h.attributes.normal; C.set(color); const flip = s[0] * s[1] * s[2] < 0;
    for (let j = 0; j < p.count; j++) {
      const i = flip ? j - (j % 3) + 2 - (j % 3) : j, x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = o.fn ? o.fn(x, y, z) : 1;
      this.p.push(x, y, z); this.n.push(n.getX(i), n.getY(i), n.getZ(i)); this.c.push(C.r * k, C.g * k, C.b * k); this.a.push(o.tint || 0, o.r ?? 0.7, o.m || 0);
    }
    return this;
  }
  quad(a, b, c, d, color, o = {}) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return this.add(g, color, o); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 3)); g.computeBoundingSphere(); return g; }
}
export function solidMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: o.double ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: o.env ?? 0.8 });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = uTime; if (o.noise) s.uniforms.tN = { value: o.noise };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aux; varying vec3 vAux; varying vec3 vWP; uniform float uTime;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAux = aux;\n#ifdef USE_INSTANCING_COLOR\nvColor.xyz = color * mix(vec3(1.0), instanceColor.xyz, aux.x);\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${o.sway ? `#ifdef USE_INSTANCING
        { float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .17; float k = ${o.sway.toFixed(3)} * aux.x * position.y; transformed.x += sin(uTime * 1.3 + ph + position.y * .4) * k; transformed.z += cos(uTime * 1.7 + ph) * k * .6; }
        #endif` : ''}
        { vec4 q = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        q = instanceMatrix * q;
        #endif
        vWP = (modelMatrix * q).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAux; varying vec3 vWP;' + (o.noise ? 'uniform sampler2D tN;' : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.noise ? 'if (vAux.x > .5) { float n = texture2D(tN, vWP.xy * .33 + vWP.z * .21).r * .6 + texture2D(tN, vWP.zy * .11 + vWP.x * .07).g * .4; diffuseColor.rgb *= .42 + 1.16 * n; }' : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAux.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAux.z;');
  };
  m.customProgramCacheKey = () => 'solid' + (o.sway || 0) + (o.noise ? 'n' : '');
  return m;
}
/* primitives */
export const cyl = (r0, r1, h, n = 12, open) => new THREE.CylinderGeometry(r0, r1, h, n, 1, !!open);
export const sph = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
export const boxG = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
export const caps = (r, l, n = 8) => new THREE.CapsuleGeometry(r, l, 4, n);
export function rbox(w, h, d, r = 0.06, seg = 3) { r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3); const x = w / 2 - r, y = h / 2 - r, s = new THREE.Shape(); s.moveTo(-x, -y - r * 0); const q = r; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: q, bevelSegments: seg, curveSegments: 4 }); g.translate(0, 0, -(d - 2 * r) / 2); return smooth(g); }
/* extrude a (z, y) side profile across x */
export function profile(pts, w, bev = 0.05, curved) { const s = new THREE.Shape(); if (curved) { s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map(p => new THREE.Vector2(...p))); } else pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -(w - 2 * bev) / 2); g.rotateY(-Math.PI / 2); return smooth(g, 0.75); }
/* average normals of touching faces that meet at less than about 45 degrees */
export function smooth(g, lim = 0.7) {
  if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, map = new Map(), key = i => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
  const out = new Float32Array(p.count * 3); for (const L of map.values()) for (const i of L) { let x = 0, y = 0, z = 0; for (const j of L) { const d = n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j); if (d > lim) { x += n.getX(j); y += n.getY(j); z += n.getZ(j); } } const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
/* tiling noise texture: R fine grain, G blotches, B/A gradient-ish channels for ripples */
let NT = null;
export function noiseTexture() {
  if (NT) return NT; const N = 256, d = new Uint8Array(N * N * 4), lay = (f, s) => { const G = new Float32Array(f * f); let a = s; for (let i = 0; i < G.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; G[i] = a / 4294967296; } return (x, y) => { const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, sx = (u - i) ** 2 * (3 - 2 * (u - i)), sy = (v - j) ** 2 * (3 - 2 * (v - j)), g = (a2, b2) => G[(b2 % f) * f + a2 % f]; return (g(i, j) * (1 - sx) + g(i + 1, j) * sx) * (1 - sy) + (g(i, j + 1) * (1 - sx) + g(i + 1, j + 1) * sx) * sy; }; };
  const a = lay(128, 1), b = lay(64, 2), c = lay(16, 3), e = lay(8, 4), f = lay(32, 5), h = lay(256, 6), k = lay(24, 8), l = lay(48, 9);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * (h(x, y) * 0.35 + a(x, y) * 0.35 + b(x, y) * 0.3); d[i + 1] = 255 * (e(x, y) * 0.5 + c(x, y) * 0.3 + f(x, y) * 0.2); d[i + 2] = 255 * (k(x, y) * 0.6 + b(x, y) * 0.4); d[i + 3] = 255 * (c(x, y) * 0.6 + l(x, y) * 0.4); }
  NT = new THREE.DataTexture(d, N, N); NT.wrapS = NT.wrapT = THREE.RepeatWrapping; NT.magFilter = THREE.LinearFilter; NT.minFilter = THREE.LinearMipmapLinearFilter; NT.generateMipmaps = true; NT.anisotropy = 4; NT.needsUpdate = true; return NT;
}
export { THREE };
