// v57 路邊立體草（電腦 HIGH／ULTRA）：鏡頭附近長真的草葉，會被風吹；走遠了換位置
import * as THREE from 'three';
import { rng } from './util.js';

const STEP = 1.05, G = 2, HALF = 470, N = (HALF * 2) / G;
let im = null, occ = null, MAX = 0, RAD = 40, last = null;
const uT = { value: 0 }, uC = { value: new THREE.Vector3() }, uR = { value: 40 };
const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
function tuft() {
  const r = rng(77), pos = [], nor = [], col = [], idx = [];
  for (let b = 0; b < 8; b++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.34, x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, h = 0.28 + r() * 0.34, lean = 0.05 + r() * 0.16, la = r() * 6.28, w = 0.013 + r() * 0.011, dx = Math.cos(la), dz = Math.sin(la), px = -dz * w, pz = dx * w, n0 = pos.length / 3;
    const lv = [[0, 1], [0.5, 0.75], [1, 0]];
    for (const [t, k] of lv) { const ox = x0 + dx * lean * t * t, oz = z0 + dz * lean * t * t, c = 0.45 + t * 0.6; for (const s of k ? [-1, 1] : [0]) { pos.push(ox + px * k * s, h * t, oz + pz * k * s); nor.push(dx * 0.25, 0.95, dz * 0.25); col.push(c * 0.92, c, c * 0.7); } }
    idx.push(n0, n0 + 1, n0 + 2, n0 + 1, n0 + 3, n0 + 2, n0 + 2, n0 + 3, n0 + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
// ctx：{ ok(x,z)＝這裡是草地、boxes、addSnow, max, rad }
export function buildGrass(root, ctx) {
  MAX = ctx.max; RAD = ctx.rad; uR.value = RAD; last = null; occ = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (ctx.ok(-HALF + (i + 0.5) * G, -HALF + (j + 0.5) * G)) occ[j * N + i] = 1;
  for (const b of ctx.boxes) { if (b.top !== undefined) continue; const i0 = Math.max(0, Math.floor((b.minx - 0.4 + HALF) / G)), i1 = Math.min(N - 1, Math.floor((b.maxx + 0.4 + HALF) / G)), j0 = Math.max(0, Math.floor((b.minz - 0.4 + HALF) / G)), j1 = Math.min(N - 1, Math.floor((b.maxz + 0.4 + HALF) / G)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * N + i] = 0; }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT; sh.uniforms.uC = uC; sh.uniforms.uR = uR;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float uT;\nuniform vec3 uC;\nuniform float uR;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 wp = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float d = distance(wp.xz, uC.xz), k = 1.0 - smoothstep(uR * 0.6, uR, d);
          transformed *= k; float sw = position.y * position.y * 1.4; transformed.x += sin(uT * 1.7 + wp.x * 0.35 + wp.z * 0.2) * 0.22 * sw; transformed.z += cos(uT * 1.3 + wp.z * 0.4) * 0.16 * sw; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
  };
  ctx.addSnow(mat, 0.8); mat.customProgramCacheKey = () => 'grass';
  im = new THREE.InstancedMesh(tuft(), mat, MAX); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.frustumCulled = false; im.layers.set(1); im.castShadow = false; im.receiveShadow = true; im.userData.noAO = true; root.add(im);
}
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
export function updateGrass(cam, t) {
  if (!im) return; uT.value = t; uC.value.copy(cam);
  if (cam.y > 60 || cam.y < -50) { im.visible = false; last = null; return; } im.visible = true;
  if (last && Math.hypot(cam.x - last.x, cam.z - last.z) < 3.5) return; last = { x: cam.x, z: cam.z };
  const i0 = Math.floor((cam.x - RAD) / STEP), i1 = Math.ceil((cam.x + RAD) / STEP), j0 = Math.floor((cam.z - RAD) / STEP), j1 = Math.ceil((cam.z + RAD) / STEP), R2 = RAD * RAD; let n = 0;
  for (let j = j0; j <= j1 && n < MAX; j++) for (let i = i0; i <= i1 && n < MAX; i++) {
    const x = (i + hash(i, j, 1)) * STEP, z = (j + hash(i, j, 2)) * STEP, d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2; if (d2 > R2) continue;
    if (hash(i, j, 3) > 1.05 - Math.sqrt(d2) / RAD * 0.6) continue;   // 越遠越稀
    const gi = Math.floor((x + HALF) / G), gj = Math.floor((z + HALF) / G); if (gi < 0 || gj < 0 || gi >= N || gj >= N || !occ[gj * N + gi]) continue;
    const patch = Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) * 0.5 + 0.5, sc = (0.55 + hash(i, j, 4) * 0.7) * (0.65 + patch * 0.6);
    q.setFromAxisAngle(up, hash(i, j, 5) * 6.28); m4.compose(p.set(x, 0, z), q, s3.set(sc * 1.25, sc, sc * 1.25)); im.setMatrixAt(n, m4);
    const dry = hash(i, j, 6); col.setRGB(0.17 + dry * 0.22, 0.25 + dry * 0.09, 0.07); im.setColorAt(n, col); n++;
  }
  im.count = n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
}
