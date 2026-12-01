// v65 車頭正面、背面、拖車車尾的文字：沿著車身表面起伏貼上去（不是浮在空中的平板）
import * as THREE from 'three';

const CELL = 0.03, X0 = -1.35, NX = 90, NY = 145; // 寬 2.7、高 4.35 公尺的深度格
export const DECAL_W = 2.4, DECAL_H = 1.2;
const FIELDS = new Map();

// 從正前方（dir=1）或正後方（dir=-1）看過去，每一格最外面的表面在哪裡
function depthField(key, meshes, root, dir) {
  if (FIELDS.has(key)) return FIELDS.get(key);
  const F = new Float32Array(NX * NY).fill(-1e9), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], inv = new THREE.Matrix4(), M = new THREE.Matrix4();
  root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
  const put = (i, j, z) => { if (i >= 0 && j >= 0 && i < NX && j < NY && z > F[j * NX + i]) F[j * NX + i] = z; };
  for (const o of meshes) {
    const P = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : P.count; M.multiplyMatrices(inv, o.matrixWorld);
    for (let k = 0; k < n; k += 3) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let q = 0; q < 3; q++) { v[q].fromBufferAttribute(P, ix ? ix.getX(k + q) : k + q).applyMatrix4(M); v[q].x = (v[q].x - X0) / CELL - 0.5; v[q].y = v[q].y / CELL - 0.5; v[q].z *= dir; x0 = Math.min(x0, v[q].x); x1 = Math.max(x1, v[q].x); y0 = Math.min(y0, v[q].y); y1 = Math.max(y1, v[q].y); put(Math.round(v[q].x), Math.round(v[q].y), v[q].z); }
      const [a, b, c] = v, d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y); if (Math.abs(d) < 1e-6) continue;
      for (let j = Math.max(0, Math.ceil(y0)); j <= Math.min(NY - 1, Math.floor(y1)); j++) for (let i = Math.max(0, Math.ceil(x0)); i <= Math.min(NX - 1, Math.floor(x1)); i++) {
        const s = ((b.y - c.y) * (i - c.x) + (c.x - b.x) * (j - c.y)) / d, t = ((c.y - a.y) * (i - c.x) + (a.x - c.x) * (j - c.y)) / d;
        if (s >= -1e-4 && t >= -1e-4 && s + t <= 1.0001) put(i, j, a.z * s + b.z * t + c.z * (1 - s - t));
      }
    }
  }
  // 中位數濾波：天線、雨刷這種細細的東西不要把字頂出來
  const G = new Float32Array(F.length), w = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { w.length = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const a = i + p, b = j + q; if (a >= 0 && b >= 0 && a < NX && b < NY) w.push(F[b * NX + a]); } w.sort((a, b) => a - b); G[j * NX + i] = w[w.length >> 1]; }
  let top = 0; for (let j = NY - 1; j > 0 && !top; j--) { let c = 0; for (let i = 0; i < NX; i++) if (G[j * NX + i] > -1e8) c++; if (c > 12) top = (j + 1) * CELL; }
  const R = { G, dir, top }; if (top) FIELDS.set(key, R); return R;
}
const at = (R, x, y) => { const i = Math.round((x - X0) / CELL - 0.5), j = Math.round(y / CELL - 0.5); return i < 0 || j < 0 || i >= NX || j >= NY ? -1e9 : R.G[j * NX + i]; };

// 貼紙網格。cx、cy＝中心（公尺）
function decalGeo(R, cx, cy) {
  const nx = 60, ny = 30, pos = [], uv = [], ix = [], ok = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = cx + (i / nx - 0.5) * DECAL_W, y = cy + (j / ny - 0.5) * DECAL_H, z = at(R, x, y);
    ok.push(z > -1e8 ? z : null); pos.push(x, y, (z > -1e8 ? z + 0.012 : 0) * R.dir); uv.push(R.dir > 0 ? i / nx : 1 - i / nx, j / ny);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, q = [a, a + 1, a + nx + 1, a + nx + 2], zs = q.map((k) => ok[k]); if (zs.includes(null)) continue;
    if (Math.max(...zs) - Math.min(...zs) > 0.22) continue; // 表面突然斷開的地方不要拉出一片
    if (R.dir > 0) ix.push(q[0], q[1], q[2], q[1], q[3], q[2]); else ix.push(q[0], q[2], q[1], q[1], q[2], q[3]);
  }
  if (!ix.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// key＝快取名稱；pick(mesh)＝要不要算進表面；tex＝文字貼圖；X、Y＝滑桿（-0.45～0.45）
export function makeDecal({ key, root, pick, dir, tex, X, Y, mat }) {
  const meshes = []; if (!FIELDS.has(key)) root.traverse((o) => { if (o.isMesh && pick(o)) meshes.push(o); });
  const R = depthField(key, meshes, root, dir); if (!R.top) return null;
  // 高度用「沒裝改裝件」的車高算，裝上導流罩時文字才不會自己往上跑
  const bk = key + '|base', plain = []; if (!FIELDS.has(bk)) root.traverse((o) => { if (o.isMesh && pick(o) && !/^(euro|us)__/.test(o.name)) plain.push(o); });
  const H = depthField(bk, plain, root, dir).top || R.top;
  const g = decalGeo(R, X * 2.4 * (dir > 0 ? 1 : -1), typeof Y === 'object' ? Y.y : H * (0.5 - Y)); if (!g) return null;
  const m = mat || new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.45, metalness: 0.15, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; mesh.userData.noAO = true; mesh.receiveShadow = true; return mesh;
}
