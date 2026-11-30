// v58 駕駛室細節（電腦 HIGH／ULTRA）：皮革和塑膠的細紋、儀表台上的小東西（行車記錄器、無線電、面紙盒、飲料、手機架、送貨單、平安符）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MODELS } from './modelLoader.js';
import { canvasTex, rng, FONT } from './util.js';

let ON = false; export function setCabDetail(v) { ON = v; }
// 細紋法線（程式算的皮革顆粒）
let grainT = null;
function grain() {
  if (grainT) return grainT;
  const S = 128, r = rng(88), pts = []; for (let i = 0; i < 150; i++) pts.push([r() * S, r() * S]);
  const H = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let a = 1e9, b = 1e9; for (const p of pts) { let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } H[y * S + x] = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / 4); }
  grainT = canvasTex(S, S, (c) => { const im = c.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const g = (X, Y) => H[((Y + S) % S) * S + ((X + S) % S)], dx = (g(x + 1, y) - g(x - 1, y)) * 0.8, dy = (g(x, y + 1) - g(x, y - 1)) * 0.8, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4; im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); }, { srgb: false, repeat: true });
  return grainT;
}
// 內裝材質加細紋（每種只做一次）
export function cabMaterial(m) {
  if (!ON || !/^(Seat|Seat_Insert|Trim|Skin)$/.test(m.name) || m.userData.grain || !m.map) return; m.userData.grain = true;
  if (!m.normalMap) { const t = grain().clone(); t.repeat.copy(m.map.repeat).multiplyScalar(m.name.startsWith('Seat') ? 8 : 14); t.needsUpdate = true; m.normalMap = t; m.normalScale = new THREE.Vector2(0.55, 0.55); }
  m.roughness = m.name.startsWith('Seat') ? 0.5 : 0.62; m.envMapIntensity = 0.75; m.needsUpdate = true;
}
const topCache = new Map();
// 從上往下找儀表台表面的高度
function topY(key, x, z, from) {
  const k = key + x.toFixed(2) + z.toFixed(2); if (topCache.has(k)) return topCache.get(k);
  const ms = []; MODELS[key].updateMatrixWorld(true); MODELS[key].traverse((o) => { if (o.isMesh && /^(Trim|Trim_Grey|Skin|Plastic|Wood|Screen_Edge|Frit)$/.test(o.material.name)) ms.push(o); });
  const rc = new THREE.Raycaster(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0), 0, 1.2), h = rc.intersectObjects(ms, false)[0], y = h ? h.point.y : null; topCache.set(k, y); return y;
}
let shared = null;
function mats() {
  if (shared) return shared;
  const S = (c, r = 0.6, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: 0.3, ...o });
  const paper = canvasTex(256, 360, (c, w, h) => { c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#b71c1c'; c.font = `900 30px ${FONT}`; c.textAlign = 'center'; c.fillText('送貨單', w / 2, 44); c.strokeStyle = '#8a8a84'; for (let i = 0; i < 9; i++) c.strokeRect(22, 66 + i * 30, w - 44, 30); c.fillStyle = '#444'; c.font = `15px ${FONT}`; c.textAlign = 'left'; ['貨名', '件數', '重量', '送到', '電話', '簽收'].forEach((t, i) => c.fillText(t, 30, 87 + i * 30)); });
  const tissue = canvasTex(256, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#2e7d5b'); g.addColorStop(1, '#8fd3b0'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `900 44px ${FONT}`; c.textAlign = 'center'; c.fillText('柔柔面紙', w / 2, 80); });
  const cup = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#f6efe2'; c.fillRect(0, 0, w, h); c.fillStyle = '#b8552b'; c.font = `900 40px ${FONT}`; c.textAlign = 'center'; c.fillText('香香飲料', w / 2, 78); c.fillRect(0, 104, w, 10); });
  const amu = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#b71c1c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd54f'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#ffd54f'; c.font = `900 30px ${FONT}`; c.textAlign = 'center'; '平安'.split('').forEach((t, i) => c.fillText(t, w / 2, 54 + i * 38)); });
  const phone = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#0b1220'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2fb6ff'; c.lineWidth = 12; c.beginPath(); c.moveTo(60, 250); c.lineTo(60, 150); c.lineTo(100, 100); c.lineTo(100, 20); c.stroke(); c.strokeStyle = '#33415c'; c.lineWidth = 5; c.strokeRect(10, 60, 40, 60); c.fillStyle = '#0b6b3f'; c.fillRect(0, 0, w, 42); c.fillStyle = '#fff'; c.font = `900 22px ${FONT}`; c.fillText('↑ 直走', 22, 30); });
  shared = { black: S(0x101113, 0.5), rubber: S(0x17181a, 0.85), grey: S(0x33363a, 0.55), steel: S(0xb9bec3, 0.25, 0.9), lens: S(0x0a0d14, 0.05, 0.4), red: S(0xb71c1c, 0.6), cord: S(0x1a1a1c, 0.7), white: S(0x8e8c86, 0.8), paper: S(0x8c8a84, 0.9, 0, { map: paper, side: THREE.DoubleSide }), tissue: S(0x888888, 0.7, 0, { map: tissue }), cup: S(0x888888, 0.6, 0, { map: cup }), amulet: S(0xaaaaaa, 0.7, 0, { map: amu, side: THREE.DoubleSide }), gold: S(0xe0b040, 0.35, 0.8), led: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x35ff6a, emissiveIntensity: 1.4 }), phone: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, emissive: 0xffffff, emissiveMap: phone, emissiveIntensity: 0.75 }) };
  for (const m of Object.values(shared)) if (m.map) m.map.anisotropy = 8;
  return shared;
}
// g＝駕駛室群組（模型座標）。回傳建立的幾何（丟掉卡車時一起釋放）
export function addCabDetail(g, key, sp) {
  if (!ON) return []; const M = mats(), geos = [], [dy, dz, hw] = sp.dash;
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, par = g) => { geos.push(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = false; m.receiveShadow = true; m.userData.cabProp = true; par.add(m); return m; };
  const at = (x, z) => topY(key, x, z, dy + 0.55);
  const zs = key === 'us' ? dz + 0.05 : dz + 0.12;
  // 面紙盒、飲料、送貨單（放在副駕那邊的儀表台上）
  let y = at(-hw * 0.62, zs); if (y !== null) { const b = add(new RoundedBoxGeometry(0.24, 0.085, 0.12, 2, 0.008), M.tissue, -hw * 0.62, y + 0.043, zs, 0, 0.12); add(new THREE.ConeGeometry(0.05, 0.07, 7), M.white, 0, 0.065, 0, 0.2, 0, 0.25, b); }
  y = at(-hw * 0.3, zs + 0.02); if (y !== null) for (let i = 0; i < 3; i++) add(new THREE.PlaneGeometry(0.2, 0.28), M.paper, -hw * 0.3 + i * 0.012, y + 0.006 + i * 0.002, zs + i * 0.006, -Math.PI / 2, 0, Math.PI + 0.25 - i * 0.12);
  y = at(-0.02, zs - 0.06); if (y !== null) { add(new THREE.CylinderGeometry(0.041, 0.033, 0.13, 20), M.cup, -0.06, y + 0.066, zs - 0.02); add(new THREE.CylinderGeometry(0.043, 0.043, 0.012, 20), M.white, -0.06, y + 0.135, zs - 0.02); add(new THREE.CylinderGeometry(0.005, 0.005, 0.13, 8), M.red, -0.055, y + 0.18, zs - 0.02, 0, 0, 0.12); }
  // 手機架＋手機（方向盤右邊）
  const px = key === 'us' ? 0.14 : 0.2; y = at(px, zs - 0.05); if (y !== null) { add(new THREE.CylinderGeometry(0.03, 0.036, 0.02, 16), M.black, px, y + 0.01, zs - 0.05); add(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 8), M.steel, px, y + 0.05, zs - 0.05, -0.3); const ph = add(new RoundedBoxGeometry(0.082, 0.165, 0.01, 2, 0.005), M.black, px, y + 0.15, zs - 0.07, 0.28, Math.PI, 0); add(new THREE.PlaneGeometry(0.074, 0.152), M.phone, 0, 0, 0.0056, 0, 0, 0, ph); }
  // 無線電：黑盒子＋綠燈＋手持話筒＋捲線
  y = at(-0.28, zs - 0.16); if (y !== null) { add(new RoundedBoxGeometry(0.18, 0.05, 0.14, 2, 0.006), M.black, -0.28, y + 0.026, zs - 0.12); add(new THREE.BoxGeometry(0.05, 0.016, 0.002), M.led, -0.25, y + 0.032, zs - 0.191); for (const k of [0, 1]) add(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 14), M.steel, -0.345 + k * 0.035, y + 0.026, zs - 0.196, Math.PI / 2); const mx = -0.28, my = y + 0.075; add(new RoundedBoxGeometry(0.055, 0.03, 0.085, 2, 0.01), M.rubber, mx, my - 0.008, zs - 0.12, 0, 0.5); class Coil extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 2 * 14; return o.set(mx + 0.04 + t * 0.12 + Math.cos(a) * 0.007, my - 0.02 - Math.sin(t * Math.PI) * 0.05 + Math.sin(a) * 0.007, zs - 0.13 - t * 0.06); } } add(new THREE.TubeGeometry(new Coil(), 160, 0.0028, 5), M.cord, 0, 0, 0); }
  // 行車記錄器（擋風玻璃上緣中間）
  const wy = key === 'us' ? dy + 0.62 : dy + 0.82, wz = key === 'us' ? dz + 0.28 : dz + 0.44; add(new RoundedBoxGeometry(0.085, 0.05, 0.035, 2, 0.008), M.black, -0.12, wy, wz); add(new THREE.CylinderGeometry(0.017, 0.017, 0.02, 18), M.lens, -0.12, wy, wz + 0.024, Math.PI / 2); add(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6), M.black, -0.12, wy + 0.06, wz + 0.01, 0.3); add(new THREE.BoxGeometry(0.004, 0.004, 0.002), M.led, -0.09, wy + 0.012, wz - 0.0185);
  // 平安符（吊在擋風玻璃上緣）
  const hang = new THREE.Group(); hang.position.set(0.02, wy + 0.05, wz - 0.02); g.add(hang); add(new THREE.CylinderGeometry(0.0015, 0.0015, 0.1, 5), M.gold, 0, -0.05, 0, 0, 0, 0, hang); add(new THREE.PlaneGeometry(0.042, 0.078), M.amulet, 0, -0.14, 0, 0, Math.PI, 0, hang); add(new THREE.CylinderGeometry(0.004, 0.009, 0.05, 8), M.red, 0, -0.205, 0, 0, 0, 0, hang);
  return geos;
}
