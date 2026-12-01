// v71 輪框樣式：用程式做的立體鋁圈（半徑 1，放大到實際大小）。同一份孔洞資料也拿來畫選單小圖
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, pol = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
// 扇形孔：內外半徑、佔幾成、內外轉多少（做渦輪）
const wedge = (n, r0, r1, f0, f1, tw = 0, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + i / n * TAU, p = [], s = TAU / n; for (let k = 0; k <= 5; k++) p.push(pol(r0, a + tw * 0 + s * f0 * (k / 5 - 0.5))); for (let k = 5; k >= 0; k--) p.push(pol(r1, a + tw + s * f1 * (k / 5 - 0.5))); return p; });
const holes = (n, r, size, off = 0, el = 1) => Array.from({ length: n }, (_, i) => { const a = off + i / n * TAU, [cx, cy] = pol(r, a); return Array.from({ length: 14 }, (_, k) => { const t = k / 14 * TAU, u = Math.cos(t) * size * el, v = Math.sin(t) * size; return [cx + u * Math.cos(a) - v * Math.sin(a), cy + u * Math.sin(a) + v * Math.cos(a)]; }); });
const tri = (n, r0, r1, w, off = 0, flip = false) => Array.from({ length: n }, (_, i) => { const a = off + i / n * TAU; return flip ? [pol(r1, a), pol(r0, a - w), pol(r0, a + w)] : [pol(r0, a), pol(r1, a + w), pol(r1, a - w)]; });
export const RIMS = [
  { id: 'std', name: '原廠樣式', price: 0 },
  { id: 'five', name: '五爪運動', price: 380, h: () => wedge(5, 0.3, 0.8, 0.5, 0.72) },
  { id: 'six', name: '六爪越野', price: 380, h: () => wedge(6, 0.36, 0.78, 0.42, 0.62) },
  { id: 'ten', name: '十孔鋁圈', price: 260, h: () => holes(10, 0.6, 0.105) },
  { id: 'oval', name: '八孔橢圓', price: 320, h: () => holes(8, 0.58, 0.1, 0, 1.75) },
  { id: 'star', name: '十五爪放射', price: 520, h: () => wedge(15, 0.26, 0.82, 0.42, 0.66) },
  { id: 'turbine', name: '渦輪刀鋒', price: 680, h: () => wedge(9, 0.28, 0.8, 0.5, 0.6, 0.42) },
  { id: 'split', name: 'Y 字雙爪', price: 620, h: () => [...wedge(6, 0.46, 0.82, 0.3, 0.62), ...tri(6, 0.28, 0.44, 0.2, Math.PI / 6, true), ...tri(6, 0.6, 0.82, 0.07, Math.PI / 6)] },
  { id: 'mesh', name: '編織網狀', price: 720, h: () => [...tri(12, 0.28, 0.5, 0.17), ...tri(12, 0.54, 0.8, 0.1, Math.PI / 12, true), ...tri(12, 0.56, 0.82, 0.11)] },
  { id: 'hex', name: '蜂巢', price: 700, h: () => [0.36, 0.55, 0.72].flatMap((r, j) => holes(8 + j * 4, r, 0.075 + j * 0.008, j * 0.2)) },
  { id: 'disc', name: '月亮實心蓋', price: 460, h: () => [] },
  { id: 'dish', name: '深碟電鍍', price: 820, h: () => holes(8, 0.3, 0.05), deep: true },
  { id: 'spike', name: '尖刺螺帽', price: 900, h: () => holes(10, 0.62, 0.09), spike: true },
];
export const rimDef = (id) => RIMS.find((r) => r.id === id) || RIMS[0];
const GEO = new Map();
// 朝 +x 的輪框；左右輪用旋轉
export function rimGeo(id) {
  if (GEO.has(id)) return GEO.get(id);
  const d = rimDef(id), parts = [], depth = d.deep ? 0.42 : 0.16;
  const s = new THREE.Shape(); s.absarc(0, 0, 0.88, 0, TAU, false);
  for (const h of (d.h ? d.h() : [])) { const p = new THREE.Path(); h.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); s.holes.push(p); }
  const face = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 28 }); face.translate(0, 0, -depth); parts.push(face);
  // 外圈＋內桶
  const L = [[0.99, 0.02], [1.0, -0.02], [0.96, -0.06], [0.9, -0.1], [0.88, -depth], [0.87, -0.62], [0.95, -0.7]].map(([x, y]) => new THREE.Vector2(x, y)), lathe = new THREE.LatheGeometry(L, 48); lathe.rotateX(Math.PI / 2); parts.push(lathe);
  const cap = new THREE.CylinderGeometry(0.15, 0.19, 0.12, 24); cap.rotateX(Math.PI / 2); cap.translate(0, 0, -depth + 0.11); parts.push(cap);
  for (let i = 0; i < 10; i++) { const [x, y] = pol(0.245, i / 10 * TAU), len = d.spike ? 0.36 : 0.06, n = d.spike ? new THREE.ConeGeometry(0.034, len, 8) : new THREE.CylinderGeometry(0.026, 0.026, len, 6); n.rotateX(Math.PI / 2); n.translate(x, y, -depth + 0.07 + len / 2); parts.push(n); }
  if (d.spike) for (let i = 0; i < 20; i++) { const [x, y] = pol(0.82, i / 20 * TAU), n = new THREE.ConeGeometry(0.03, 0.2, 6); n.rotateX(Math.PI / 2); n.translate(x, y, -depth + 0.19); parts.push(n); }
  const g = mergeGeometries(parts.map((q) => { const n = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }));
  g.rotateY(Math.PI / 2); // 正面朝 +x
  const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); // 給 withAO 用
  GEO.set(id, g); return g;
}
// 煞車碟盤（從輪框孔看得到，不會看穿）
let BACK = null;
export function rimBack() { if (!BACK) { BACK = new THREE.CylinderGeometry(0.84, 0.84, 0.05, 36); BACK.rotateZ(Math.PI / 2); } return BACK; }
const THUMB = new Map();
export function rimThumb(id, col = '#d7dce1') {
  const k = id + col; if (THUMB.has(k)) return THUMB.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 120; const g = c.getContext('2d'), d = rimDef(id); g.translate(60, 60);
  g.fillStyle = '#16181b'; g.beginPath(); g.arc(0, 0, 58, 0, TAU); g.fill(); g.fillStyle = '#0a0b0c'; g.beginPath(); g.arc(0, 0, 45, 0, TAU); g.fill();
  const gr = g.createLinearGradient(-40, -44, 40, 44); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, col); gr.addColorStop(1, '#5d656d'); g.fillStyle = gr; g.strokeStyle = 'rgba(0,0,0,.55)';
  g.beginPath(); g.arc(0, 0, 44, 0, TAU); (d.h ? d.h() : holes(8, 0.6, 0.12)).forEach((h) => { h.forEach(([x, y], i) => (i ? g.lineTo(x * 44, -y * 44) : g.moveTo(x * 44, -y * 44))); g.closePath(); }); g.fill('evenodd');
  g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 38.5, 0, TAU); g.stroke(); if (d.deep) { g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 33, 0, TAU); g.stroke(); }
  g.fillStyle = '#eef2f5'; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.fillStyle = d.spike ? '#ffffff' : '#30363c'; for (let i = 0; i < 10; i++) { const [x, y] = pol(11, i / 10 * TAU); g.beginPath(); g.arc(x, y, d.spike ? 2.6 : 1.6, 0, TAU); g.fill(); }
  const u = c.toDataURL(); THUMB.set(k, u); return u;
}
