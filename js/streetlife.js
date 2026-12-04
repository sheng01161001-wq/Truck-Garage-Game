// v60 街頭生活：人行道上的路人（會走路、下雨撐傘、卡車靠太近會閃開）、路邊停放的機車、垃圾桶、盆栽、變電箱、販賣機、消防栓
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './util.js';
import { crossings } from './streets.js';

const uRain = { value: 0 };
let people = [], body = null, far2 = 0, clutter = [];
const col3 = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const prep = (g, c) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return col3(h, c); };
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return g; };
// aLimb：0 身體、1 左腿、2 右腿、3 左手、4 右手、5 雨傘。aSlot：0 膚色等固定色、1 上衣（實例顏色）、2 褲子
function personGeo() {
  const L = [], add = (g, c, limb, slot) => { const h = prep(g, c), n = h.attributes.position.count; h.setAttribute('aLimb', new THREE.BufferAttribute(new Float32Array(n).fill(limb), 1)); h.setAttribute('aSlot', new THREE.BufferAttribute(new Float32Array(n).fill(slot), 1)); L.push(h); };
  const cap = (r, l, s = 6) => new THREE.CapsuleGeometry(r, l, 2, s);
  const sc = (g, x, y, z) => g.scale(x, y, z);
  add(at(sc(cap(0.17, 0.34, 9), 1.08, 1, 0.68), 0, 1.17, 0), 0xffffff, 0, 1);            // 上身
  add(at(sc(cap(0.15, 0.1, 8), 1.02, 1, 0.74), 0, 0.9, 0), 0xffffff, 0, 2);               // 臀
  add(at(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), 0, 1.47, 0), 0xc99a7a, 0, 0);
  add(at(sc(new THREE.SphereGeometry(0.108, 10, 8), 0.92, 1.12, 1), 0, 1.6, 0.01), 0xd2a383, 0, 0);
  add(at(sc(new THREE.SphereGeometry(0.117, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56), 0.95, 1.08, 1.04), 0, 1.625, -0.016), 0x17120f, 0, 0);
  for (const s of [1, -1]) {
    const k = s > 0 ? 1 : 2, a = s > 0 ? 3 : 4;
    add(at(cap(0.078, 0.3), s * 0.085, 0.67, 0), 0xffffff, k, 2); add(at(cap(0.058, 0.3), s * 0.085, 0.3, 0), 0xffffff, k, 2); add(at(sc(new THREE.BoxGeometry(0.085, 0.075, 0.235, 1, 1, 1), 1, 1, 1), s * 0.085, 0.04, 0.045), 0x22201f, k, 0);
    add(at(cap(0.05, 0.22), s * 0.235, 1.24, 0, 0, 0, s * 0.09), 0xffffff, a, 1); add(at(cap(0.04, 0.2), s * 0.255, 0.97, 0.01), 0xd2a383, a, 0);
  }
  add(at(new THREE.CylinderGeometry(0.008, 0.008, 0.95, 6), 0.26, 1.55, 0.16), 0x333333, 5, 0); add(at(new THREE.ConeGeometry(0.56, 0.24, 10, 1, true), 0.2, 2.08, 0.14), 0xffffff, 5, 1);
  return mergeGeometries(L, false);
}
// 走路擺手腳、下雨撐傘（畫面和影子用同一段）
function walkShader(sh) {
  sh.uniforms.uUmb = uRain;
  sh.vertexShader = sh.vertexShader.replace('void main() {', `attribute float aLimb;
attribute float aSlot;
attribute vec4 aWalk;
uniform float uUmb;
void main() {
  float wSw = aWalk.y, wLeg = aLimb < 2.5 ? (aLimb > 1.5 ? -1.0 : 1.0) : (aLimb > 3.5 ? 1.0 : -1.0);
  float wAng = aLimb > 0.5 && aLimb < 4.5 ? sin(aWalk.x) * wLeg * wSw * (aLimb < 2.5 ? 0.55 : 0.42) : 0.0; if (aLimb > 2.5 && aLimb < 3.5 && uUmb > 0.5) wAng = -1.1;
  float wC = cos(wAng), wS = sin(wAng);`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  objectNormal = vec3(objectNormal.x, objectNormal.y * wC - objectNormal.z * wS, objectNormal.y * wS + objectNormal.z * wC);`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  { float py = aLimb < 2.5 ? 0.86 : 1.38; vec3 q = transformed - vec3(0.0, py, 0.0); if (aLimb > 0.5 && aLimb < 4.5) transformed = vec3(q.x, q.y * wC - q.z * wS + py, q.y * wS + q.z * wC); }
  if (aLimb > 4.5 && uUmb < 0.5) transformed = vec3(0.0, 1.2, 0.0);
  transformed.y += abs(cos(aWalk.x)) * 0.025 * wSw;`);
}
// ---- 路邊雜物：每種合成一個帶頂點色的網格 ----
function props() {
  const M = (...l) => mergeGeometries(l, false), B = (w, h, d, c, x, y, z, rx, ry, rz) => prep(at(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c), C = (r, r2, h, c, x, y, z, rx, ry, rz, n = 8) => prep(at(new THREE.CylinderGeometry(r, r2, h, n), x, y, z, rx, ry, rz), c), T = (r, t, c, x, y, z, rx, ry, rz) => prep(at(new THREE.TorusGeometry(r, t, 6, 14), x, y, z, rx, ry, rz), c), S = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 9, 7); g.scale(sx, sy, sz); return prep(at(g, x, y, z), c); };
  const K = 0x17181a;
  return {
    // 停放的速克達（白色部分會乘上實例顏色）
    scooter: M(T(0.2, 0.055, K, 0, 0.25, 0.62, 0, Math.PI / 2), T(0.2, 0.055, K, 0, 0.25, -0.6, 0, Math.PI / 2), C(0.11, 0.11, 0.06, 0x8d9297, 0, 0.25, 0.62, 0, 0, Math.PI / 2), C(0.12, 0.12, 0.1, 0x6b7075, 0, 0.25, -0.6, 0, 0, Math.PI / 2), B(0.3, 0.07, 0.5, K, 0, 0.3, 0.1), S(0.3, 0xffffff, 0, 0.55, -0.42, 0.62, 0.62, 1.35), B(0.28, 0.13, 0.66, 0x232323, 0, 0.77, -0.36), B(0.36, 0.5, 0.07, 0xffffff, 0, 0.58, 0.4, -0.22), B(0.14, 0.2, 0.1, 0xffffff, 0, 0.44, 0.62), S(0.14, 0xffffff, 0, 0.96, 0.42, 1.1, 0.8, 0.9), S(0.075, 0xe8eef2, 0, 0.95, 0.53), C(0.018, 0.018, 0.62, K, 0, 1.0, 0.36, 0, 0, Math.PI / 2, 8), C(0.018, 0.018, 0.2, 0x777777, 0.22, 1.1, 0.4), C(0.018, 0.018, 0.2, 0x777777, -0.22, 1.1, 0.4), S(0.045, K, 0.25, 1.2, 0.4, 1.3, 0.7, 0.35), S(0.045, K, -0.25, 1.2, 0.4, 1.3, 0.7, 0.35), B(0.12, 0.06, 0.04, 0xb71c1c, 0, 0.66, -0.83), B(0.18, 0.11, 0.015, 0xf0f0ee, 0, 0.45, -0.84), C(0.05, 0.05, 0.42, 0x555a5f, 0.17, 0.3, -0.55, Math.PI / 2), C(0.02, 0.02, 0.3, 0x555a5f, -0.14, 0.13, -0.05, 0.4, 0, 0.5, 6), C(0.04, 0.04, 0.4, 0x9aa0a5, 0.1, 0.45, 0.58, -0.3)),
    bin: M(B(0.5, 0.78, 0.45, 0x2f6b3c, 0, 0.45, 0), B(0.54, 0.08, 0.5, 0x3c8a4d, 0, 0.88, 0), B(0.3, 0.12, 0.02, 0x10140f, 0, 0.74, 0.232), C(0.05, 0.05, 0.05, K, 0.2, 0.05, -0.15, 0, 0, Math.PI / 2), C(0.05, 0.05, 0.05, K, -0.2, 0.05, -0.15, 0, 0, Math.PI / 2)),
    plant: M(C(0.24, 0.17, 0.38, 0x8a4b2d, 0, 0.19, 0), C(0.22, 0.22, 0.02, 0x2c2018, 0, 0.375, 0), S(0.3, 0x2f6b2a, 0, 0.68, 0, 1, 1.1, 1), S(0.2, 0x3f7f35, 0.16, 0.85, 0.08), S(0.18, 0x295c25, -0.15, 0.82, -0.1), S(0.16, 0x4c8c3e, 0.02, 1.02, 0.05)),
    box: M(B(1.1, 1.25, 0.6, 0x6f8f78, 0, 0.72, 0), B(1.2, 0.1, 0.7, 0x8c9a90, 0, 0.05, 0), B(1.16, 0.06, 0.66, 0x5f7c68, 0, 1.37, 0), B(0.02, 1.1, 0.02, 0x48604f, 0, 0.72, 0.305), B(0.03, 0.14, 0.04, 0x2c2f31, 0.08, 0.75, 0.31), ...[0, 1, 2, 3].map((i) => B(0.34, 0.025, 0.02, 0x48604f, -0.3, 0.95 + i * 0.07, 0.303)), B(0.2, 0.16, 0.01, 0xf2c200, 0.28, 1.0, 0.304)),
    vend: M(B(0.95, 1.85, 0.75, 0xb3202a, 0, 0.95, 0), B(0.82, 0.92, 0.02, 0xdfe9ee, 0, 1.28, 0.38), ...[0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((i) => C(0.045, 0.045, 0.2, [0x1565c0, 0xf9a825, 0x2e7d32, 0xe53935, 0x6d4c41][(i + r) % 5], -0.3 + i * 0.15, 1.0 + r * 0.28, 0.395, 0, 0, 0, 8))), B(0.6, 0.16, 0.02, 0x1a1a1a, 0, 0.34, 0.38), B(0.14, 0.3, 0.02, 0x2b2b2b, 0.36, 0.66, 0.38)),
    hydrant: M(C(0.11, 0.13, 0.6, 0xc62828, 0, 0.32, 0), S(0.12, 0xd43a35, 0, 0.64, 0, 1, 0.8, 1), C(0.06, 0.06, 0.34, 0xb71c1c, 0, 0.44, 0, 0, 0, Math.PI / 2), C(0.16, 0.16, 0.05, 0x8e1c1c, 0, 0.03, 0)),
  };
}
// ctx：{ ROADS, ROAD_W, addSnow, boxes, mode: 'high'|'mid' }
export function buildStreetLife(root, ctx) {
  const R = rng(6060), W2 = ctx.ROAD_W / 2, hi = ctx.mode === 'high', lanes = [];
  people = []; clutter = [];
  const blocks = [[-230, -90], [-70, 70], [90, 230]];
  for (const line of [-80, 80]) for (const side of [1, -1]) for (const ax of ['z', 'x']) for (const [a, b] of blocks) lanes.push({ line, side, ax, a, b });
  const pos = (l, t, o) => (l.ax === 'z' ? [l.line + l.side * o, t] : [t, l.line + l.side * o]);
  const hit = (x, z, r) => ctx.boxes.some((k) => k.top === undefined && x > k.minx - r && x < k.maxx + r && z > k.minz - r && z < k.maxz + r);
  // 路人
  const n = hi ? 110 : 45, geo = personGeo(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  const shirts = [0xe8e4da, 0x2f4f7a, 0x9c2f2f, 0x3d6b4a, 0x202327, 0xd9a441, 0x6d5a86, 0x8fb3c9, 0xc77a9b, 0x5b4636], pants = [0x1c2430, 0x2b2b2e, 0x4a4036, 0x35506e, 0x6c6a63];
  mat.onBeforeCompile = (sh) => {
    walkShader(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = aSlot > 0.5 && aSlot < 1.5 ? instanceColor.rgb : color.rgb * (aSlot > 1.5 ? vec3(aWalk.z, (aWalk.z + aWalk.w) * 0.5, aWalk.w) : vec3(1.0));
        #endif`);
  };
  ctx.addSnow(mat, 0); mat.customProgramCacheKey = () => 'people';
  body = new THREE.InstancedMesh(geo, mat, n); body.castShadow = true; body.receiveShadow = true; body.frustumCulled = false; body.userData.dynamic = true; body.userData.noAO = true;
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); dm.onBeforeCompile = walkShader; dm.customProgramCacheKey = () => 'people-depth'; body.customDepthMaterial = dm;
  const walk = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); walk.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aWalk', walk);
  const c = new THREE.Color(); body.count = 0;
  for (const l of lanes) { l.obs = []; for (const k of ctx.boxes) { if (k.top !== undefined) continue; const lo = l.ax === 'z' ? k.minx : k.minz, hiB = l.ax === 'z' ? k.maxx : k.maxz, e0 = l.line + l.side * (W2 + 0.9), e1 = l.line + l.side * (W2 + 2.6); if (hiB < Math.min(e0, e1) || lo > Math.max(e0, e1)) continue; const t0 = l.ax === 'z' ? k.minz : k.minx, t1 = l.ax === 'z' ? k.maxz : k.maxx; if (t1 > l.a && t0 < l.b) l.obs.push([t0 - 1.4, t1 + 1.4]); } } // 公車亭等障礙
  for (let i = 0; i < n; i++) {
    const l = lanes[Math.floor(R() * lanes.length)], d = R() < 0.5 ? 1 : -1;
    people.push({ l, t: l.a + R() * (l.b - l.a), d, v: 0.95 + R() * 0.55, o: W2 + (d > 0 ? 1.0 : 1.9) + R() * 0.35, side: 0, ph: R() * 6, sc: 0.92 + R() * 0.13, stop: 0, yaw: 0, sw: 0 });
    const P0 = people[i]; P0.shirt = new THREE.Color(shirts[Math.floor(R() * shirts.length)]); P0.pants = new THREE.Color(pants[Math.floor(R() * pants.length)]); body.setColorAt(i, P0.shirt);
  }
  root.add(body);
  // 雜物
  const P = props(), lists = { scooter: [], bin: [], plant: [], box: [], vend: [], hydrant: [] };
  for (const l of lanes) {
    const face = l.ax === 'z' ? (l.side > 0 ? -Math.PI / 2 : Math.PI / 2) : (l.side > 0 ? Math.PI : 0);
    for (let t = l.a + 4; t < l.b - 4; t += 2.6 + R() * 5) {
      const put = (k, tt, o, ry, color, near = 0) => { if (crossings(l.ax, l.line).some((c) => Math.abs(tt - c) < W2 + 2)) return; /* v79：路口（縣市自己的街道）不放東西 */ const [x, z] = pos(l, tt, o); if (!hit(x, z, 0.25) && (near === 0 || hit(x, z, near))) lists[k].push({ x, z, ry, y: o < W2 + 3 ? 0.16 : 0.02, color }); };
      const q = R();
      if (q < 0.3) { const m = 2 + Math.floor(R() * 4); for (let k = 0; k < m && t + k * 0.78 < l.b - 3; k++) put('scooter', t + k * 0.78, W2 + 4.0, face + (R() - 0.5) * 0.14 + (R() < 0.06 ? Math.PI : 0), [0xffffff, 0x2a2d31, 0xb3202a, 0x2d4f8a, 0xd8d3c6, 0x3f6d58, 0xd08a2e][Math.floor(R() * 7)], 6); t += m * 0.78; }
      else if (q < 0.62) put('plant', t, W2 + 3.35, R() * 6);
      else if (q < 0.7) put('bin', t, W2 + 3.4, face);
      else if (q < 0.76) put('box', t, W2 + 3.6, face, 0, 14);
      else if (q < 0.81) put('vend', t, W2 + 4.2, face, 0, 6);
      else if (q < 0.85) put('hydrant', t, W2 + 3.1, face);
    }
  }
  const pm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 }); ctx.addSnow(pm, 0.8);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  for (const [k, list] of Object.entries(lists)) { if (!list.length) continue;
    const cells = new Map(); for (const it of list) { const key = Math.floor(it.x / 160) + ',' + Math.floor(it.z / 160); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(it); }
    for (const items of cells.values()) {
      const im = new THREE.InstancedMesh(P[k], pm, items.length); items.forEach((it, i) => { q4.setFromAxisAngle(up, it.ry); m4.compose(v.set(it.x, it.y, it.z), q4, one); im.setMatrixAt(i, m4); im.setColorAt(i, c.set(it.color || 0xffffff)); });
      im.castShadow = hi; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.dynamic = true; root.add(im); clutter.push({ im, c: im.boundingSphere.center, r: im.boundingSphere.radius + (hi ? 130 : 90) });
    }
  }
  far2 = hi ? 120 ** 2 : 85 ** 2;
  return { people: n, props: Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, l.length])) };
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _u = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _s = new THREE.Vector3();
// cam：鏡頭；truck：{ x, z, v, y }；wet：下雨
export function updateStreetLife(dt, cam, truck, wet) {
  if (!body) return; uRain.value = wet ? 1 : 0;
  const on = cam.y > -50 && Math.abs(cam.x) < 450 && Math.abs(cam.z) < 450; body.visible = on;
  for (const k of clutter) k.im.visible = on && cam.distanceToSquared(k.c) < k.r * k.r;
  if (!on) return;
  const w = body.geometry.attributes.aWalk;
  let i = 0; const W0 = 7; people.forEach((p) => {
    const l = p.l;
    if (p.stop > 0) p.stop -= dt; else { p.t += p.d * p.v * dt; if (Math.random() < dt * 0.012) p.stop = 1.5 + Math.random() * 4; }
    if (p.t > l.b) { p.t = l.b; p.d = -1; } else if (p.t < l.a) { p.t = l.a; p.d = 1; }
    const o = p.o + p.side, x = l.ax === 'z' ? l.line + l.side * o : p.t, z = l.ax === 'z' ? p.t : l.line + l.side * o;
    // 卡車靠近人行道：往房子那邊閃
    const near = truck.y < 3 && (x - truck.x) ** 2 + (z - truck.z) ** 2 < 49, lat = Math.abs((l.ax === 'z' ? truck.x : truck.z) - l.line) > 5.2;
    const blk = l.obs.some((b) => p.t > b[0] && p.t < b[1]); p.side += ((blk ? W0 + 0.45 - p.o : near && lat ? 2.4 : 0) - p.side) * Math.min(1, dt * 4);
    if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > far2) return; // 太遠的不畫
    const yaw = l.ax === 'z' ? (p.d > 0 ? 0 : Math.PI) : (p.d > 0 ? Math.PI / 2 : -Math.PI / 2); let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, dt * 5);
    const moving = p.stop > 0 ? 0 : 1; p.ph += dt * p.v * 4.6 * moving; p.sw += (moving - p.sw) * Math.min(1, dt * 6); w.setXYZW(i, p.ph, p.sw, p.pants.r, p.pants.b); body.setColorAt(i, p.shirt);
    _q.setFromAxisAngle(_u, p.yaw); _m.compose(_p.set(x, o < 10.1 ? 0.16 : 0.02, z), _q, _s.setScalar(p.sc)); body.setMatrixAt(i, _m); i++;
  });
  body.count = i; body.instanceMatrix.needsUpdate = body.instanceColor.needsUpdate = w.needsUpdate = true;
}
