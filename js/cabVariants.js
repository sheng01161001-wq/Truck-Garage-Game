// v71 車頭款式：兩台寫實模型各自變出不同的車身（高頂、低頂、流線、短鼻、長鼻、切頂…）
// 做法：把模型的點依位置移動（變形），車頭、改裝件、零件、大燈位置都用同一個變形，所以會一起對上
import * as THREE from 'three';
import { MODELS } from './modelLoader.js';

const up = (y0, k) => (p) => { if (p.y > y0) p.y = y0 + (p.y - y0) * k; };
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// 引擎蓋：z 在 1.75～2.15 這一段拉長或縮短（輪拱不會變形）
const hood = (d) => (p) => { const a = Math.abs(p.x) > 0.74, s = a && p.y > 1.02 && p.z < 2.2, z0 = s ? 2.06 : a ? 1.8 : 1.75, w = s ? 0.12 : a ? 0.08 : 0.4; if (p.z > z0) p.z += d * Math.min(1, (p.z - z0) / w); }; // 側邊的空氣濾筒不拉寬
export const CABS = [
  { id: 'euro', base: 'euro', name: '歐式標準', price: 0 },
  { id: 'euro_high', base: 'euro', name: '歐式豪華高頂', price: 900, f: up(2.92, 1.8) },
  { id: 'euro_low', base: 'euro', name: '歐式低頂物流', price: 500, f: up(2.92, 0.22) },
  { id: 'euro_aero', base: 'euro', name: '歐式流線', price: 1200, f: (p) => { if (p.y > 1.75 && p.z > 0.4) p.z -= Math.min(0.75, (p.y - 1.75) * 0.34) * smooth((p.z - 0.4) / 1.6); } },
  { id: 'euro_bull', base: 'euro', name: '歐式大鼻頭', price: 1100, f: (p) => { if (p.z > 1.5) { const k = Math.max(0, 1 - Math.abs(p.y - 1.25) / 1.05); p.z += 0.75 * smooth(k * 1.4) * smooth((p.z - 1.5) / 0.8); } } },
  { id: 'us', base: 'us', name: '美式長鼻', price: 400 },
  { id: 'us_long', base: 'us', name: '美式超長鼻', price: 1500, f: hood(0.62) },
  { id: 'us_short', base: 'us', name: '美式短鼻', price: 900, f: hood(-0.33) },
  { id: 'us_high', base: 'us', name: '美式高頂臥鋪', price: 1300, f: (p) => { if (p.y > 2.5) p.y = 2.5 + (p.y - 2.5) * (Math.abs(p.x) > 0.98 && p.z < -0.6 ? 1.25 : 2.3); } },
  { id: 'us_chop', base: 'us', name: '美式切頂低趴', price: 1600, f: (p) => { if (p.y > 1.8) p.y = 1.8 + (p.y - 1.8) * 0.7; } },
];
export const cabDef = (id) => CABS.find((c) => c.id === id) || CABS[0];
export const isUS = (cfg) => /^us/.test(cfg.cabStyle || '');
const _p = new THREE.Vector3();
export const morphPoint = (id, a) => { const f = cabDef(id).f; if (!f) return a; _p.set(a[0], a[1], a[2]); f(_p); return [_p.x, _p.y, _p.z, ...a.slice(3)]; };
// 幾何複製一份再變形（m＝幾何座標 → 模型座標）
function morphGeo(geo, f, m) {
  const g = geo.clone(), P = g.attributes.position, inv = m && m.clone().invert();
  const A = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i); if (m) _p.applyMatrix4(m); f(_p); if (inv) _p.applyMatrix4(inv); A[i * 3] = _p.x; A[i * 3 + 1] = _p.y; A[i * 3 + 2] = _p.z; }
  g.setAttribute('position', new THREE.BufferAttribute(A, 3)); g.boundingBox = g.boundingSphere = null; return g;
}
const CACHE = new Map();
// 變形後的車頭模型（做一次就記住）
export function cabModel(id) {
  const d = cabDef(id), src = MODELS[d.base]; if (!d.f || !src) return src;
  if (CACHE.has(id) && CACHE.get(id).src === src) return CACHE.get(id).out;
  src.updateMatrixWorld(true);
  const root = new THREE.Group(), inv = src.matrixWorld.clone().invert(); root.userData = { ...src.userData };
  for (const nd of src.children) {
    const c = nd.clone(true);
    if (nd.name.startsWith('Wheel_') || nd.name === 'Steering_Wheel') { d.f(c.position); root.add(c); continue; } // 輪子、方向盤只移位置，不變形
    const from = [], to = []; nd.traverse((o) => from.push(o)); c.traverse((o) => to.push(o));
    from.forEach((o, i) => { to[i].userData = { ...o.userData }; if (o.isMesh) to[i].geometry = morphGeo(o.geometry, d.f, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); });
    root.add(c);
  }
  CACHE.set(id, { src, out: root }); return root;
}
const KIT = new Map();
export function kitGeo(id, mesh) {
  const f = cabDef(id).f; if (!f) return mesh.geometry;
  const k = id + mesh.geometry.uuid; if (!KIT.has(k)) { mesh.updateMatrix(); KIT.set(k, morphGeo(mesh.geometry, f, mesh.matrix)); }
  return KIT.get(k);
}
// 自己做的零件：直接改幾何
export function morphInPlace(id, g) { const f = cabDef(id).f; if (!f) return g; const P = g.attributes.position; for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i); f(_p); P.setXYZ(i, _p.x, _p.y, _p.z); } P.needsUpdate = true; g.boundingBox = g.boundingSphere = null; return g; }
