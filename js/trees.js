// v47 樹木：近的用 3D 模型（枝葉一片片），遠的用兩片交叉立牌（Blender 算好的圖集）。隨鏡頭自動切換
import * as THREE from 'three';
import { ENV } from './envLoader.js';

const ORDER = ['plane', 'banyan', 'lime', 'beech', 'palm', 'banana', 'fern', 'spruce', 'pine', 'bush'];   // 圖集左到右
const TREE_H = { plane: 15.8, banyan: 10.42, lime: 15.19, beech: 13.18, palm: 16.95, banana: 4.35, fern: 5.58, spruce: 19.19, pine: 17.86, bush: 1.45 };
const TREE_R = { plane: 6.92, banyan: 7.44, lime: 5.71, beech: 5.14, palm: 3.54, banana: 2.37, fern: 2.96, spruce: 4.85, pine: 6.11, bush: 1.15 };
const NORM = 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;';   // 葉片兩面用同一個法線，背面才不會變黑
const CELL = 60, BIG = 260, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
let addSnow, near = [], byCell = new Map(), last = null, RAD = 60;
function leafHook(m, key) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', NORM); };
  addSnow(m, 0.4); m.customProgramCacheKey = () => 'tree-' + key; return m;
}
function cross(kind) {
  const i = ORDER.indexOf(kind), w = TREE_R[kind] * 1.02, h = TREE_H[kind] * 1.02, n = ORDER.length, pad = 0.6 / 256, pos = [], uv = [], nor = [], idx = [];
  for (let k = 0; k < 2; k++) {
    const u0 = (i + pad) / n, u1 = (i + 1 - pad) / n, v0 = k ? 0.001 : 0.501, v1 = v0 + 0.498, b = pos.length / 3, c = k ? [0, -1] : [1, 0];   // 第二片轉 90 度（側面照片）
    for (const [s, y, u, v] of [[-1, 0, u0, v0], [1, 0, u1, v0], [1, h, u1, v1], [-1, h, u0, v1]]) { pos.push(c[0] * s * w, y, c[1] * s * w); uv.push(u, v); nor.push(c[0] * s * 0.35, 0.85, c[1] * s * 0.35 + (k ? 0 : 0.2)); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// list＝[{ kind, x, y, z, ry, sc, sy, tint }]
export function buildTrees(root, list, ctx) {
  addSnow = ctx.addSnow; near = []; byCell = new Map(); last = null; RAD = ctx.lite ? 26 : ctx.low ? 38 : 62; const cap = ctx.lite ? 4 : ctx.low ? 10 : 26;
  const tex = new THREE.TextureLoader().load('public/assets/environment/tree_atlas.webp', undefined, undefined, () => console.error('樹木圖集載入失敗')); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const impM = leafHook(new THREE.MeshPhysicalMaterial({ map: tex, specularIntensity: 0.12, color: new THREE.Color(1.45, 1.75, 1.2), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, metalness: 0, envMapIntensity: 0.7 }), 'imp');
  const cells = new Map(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  const push = (map, k, t) => { if (!map.has(k)) map.set(k, []); map.get(k).push(t); };
  for (const t of list) {
    q.setFromAxisAngle(up, t.ry); t.m = new THREE.Matrix4().compose(v.set(t.x, t.y, t.z), q, s.set(t.sc, t.sc * (t.sy || 1), t.sc));
    push(cells, `${t.kind}|${Math.floor(t.x / BIG)},${Math.floor(t.z / BIG)}`, t); push(byCell, `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`, t);
  }
  const geos = {};
  for (const [k, items] of cells) {
    const kind = k.split('|')[0], im = new THREE.InstancedMesh(geos[kind] || (geos[kind] = cross(kind)), impM, items.length);
    items.forEach((t, i) => { im.setMatrixAt(i, t.m); im.setColorAt(i, t.tint); t.im = im; t.i = i; });
    im.computeBoundingSphere(); im.castShadow = !ctx.low; im.receiveShadow = false; im.userData.noAO = true; root.add(im);
  }
  for (const kind of new Set(list.map((t) => t.kind))) {
    if (!ENV[kind]) continue;
    const meshes = ENV[kind].parts.map((p) => {
      const leaf = p.src.alphaTest > 0 || p.src.transparent || /Leaves|Leaf|Needles|Frond|Flowers|Dry/.test(p.mat);
      const m = leaf ? leafHook(new THREE.MeshPhysicalMaterial({ map: p.src.map, specularIntensity: 0.3, color: p.src.color.clone().multiplyScalar(1.15), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: 0.7 }), 'leaf')
        : addSnow(new THREE.MeshStandardMaterial({ map: p.src.map, normalMap: p.src.normalMap, color: p.src.color, roughness: 0.95 }), 0.4);
      const im = new THREE.InstancedMesh(p.geo, m, cap); im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.leaf = leaf; if (leaf) im.userData.noAO = true; root.add(im); return im;
    });
    near.push({ kind, meshes, cap, cur: new Set() });
  }
}
export function updateTrees(cam) {
  if (!near.length || (last && Math.hypot(cam.x - last.x, cam.z - last.z) < 4)) return;
  last = { x: cam.x, z: cam.z };
  const want = new Map(near.map((n) => [n.kind, []])), r = Math.ceil(RAD / CELL), cx = Math.floor(cam.x / CELL), cz = Math.floor(cam.z / CELL), dirty = new Set();
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const t of byCell.get(`${cx + i},${cz + j}`) || []) {
    const d = (t.x - cam.x) ** 2 + (t.z - cam.z) ** 2; if (d < RAD * RAD && want.has(t.kind)) { t.d = d; want.get(t.kind).push(t); }
  }
  for (const n of near) {
    let list = want.get(n.kind); if (list.length > n.cap) list = list.sort((a, b) => a.d - b.d).slice(0, n.cap);
    const set = new Set(list);
    for (const t of n.cur) if (!set.has(t)) { t.im.setMatrixAt(t.i, t.m); dirty.add(t.im); }
    list.forEach((t, i) => {
      if (!n.cur.has(t)) { t.im.setMatrixAt(t.i, ZERO); dirty.add(t.im); }
      for (const im of n.meshes) { im.setMatrixAt(i, t.m); if (im.userData.leaf) im.setColorAt(i, t.tint); }
    });
    n.cur = set;
    for (const im of n.meshes) { im.count = list.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.visible = list.length > 0; }
  }
  for (const im of dirty) im.instanceMatrix.needsUpdate = true;
}
