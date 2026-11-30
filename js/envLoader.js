// v47 場景素材載入：建築、工業、街道設施、樹木四包 GLB。每包記錄狀態；載不到會明確顯示，並改用程式畫的簡單場景
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { download, getLoader, ASSET_DIR } from './modelLoader.js';

const C1 = 'vinish.dev　CC BY 4.0＋本專案 Blender 建模', OWN = 'vinish.dev　CC BY 4.0';
export const ENV_FILES = {
  city: { name: '城市建築（公寓、辦公大樓、台灣透天厝、便利商店）', file: 'buildings/city.glb', need: ['apt_balcony', 'off_brick', 'row_a', 'cstore'], credit: C1 },
  industry: { name: '工業與港口（倉庫、廠房、貨櫃、起重機、貨輪）', file: 'buildings/industry.glb', need: ['wh_big', 'cont40', 'sts_crane', 'ship'], credit: C1 },
  street: { name: '街道設施（路燈、紅綠燈、電線桿、公車亭、加油站）', file: 'environment/street.glb', need: ['lamp_city', 'signal', 'gas_canopy', 'jersey'], credit: C1 },
  trees: { name: '樹木（10 種，遠近兩種細緻度）', file: 'environment/trees.glb', need: ['plane', 'palm', 'spruce', 'bush'], credit: OWN },
};
export const ENV = {};        // 模型名 → { parts: [{ mat, geo, src }], size: Vector3, box, pack }
export const envStatus = {};
for (const [k, f] of Object.entries(ENV_FILES)) envStatus[k] = { state: 'wait', name: f.name, credit: f.credit, tried: [] };

// 沒有貼圖的材質合成一份網格「VC」：顏色在頂點色 RGB，A＝種類（霧面／金屬／玻璃／亮燈的窗／燈），一棟房子只要 1～3 次繪製
const KIND = { VC_MATTE: 0, CONC: 0, SHUTTER: 0.16, VC_METAL: 0.16, VC_GLASS: 0.33, WIN: 0.33, WIN_LIT: 0.5, LAMP: 1 };
const FIXCOL = { WIN: [0.02, 0.035, 0.05], WIN_LIT: [0.05, 0.07, 0.085] };
const KEEP_GLASS = new Set(['busstop', 'polytunnel', 'pallet']); // 這些是透明的玻璃／塑膠膜，不能當成大樓的深色玻璃
const DROP = /Seed_Ball|Spruce_Cone|Fiddlehead|Banana_Fruit|Banana_Bud|Berry/;   // 樹上看不到的小零件不畫
function toVC(geo, mat) {
  const g = new THREE.BufferGeometry(), n = geo.attributes.position.count, a = KIND[mat], fix = FIXCOL[mat];
  for (const k of ['position', 'normal']) {
    const src = geo.attributes[k], o = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { o[i * 3] = src.getX(i); o[i * 3 + 1] = src.getY(i); o[i * 3 + 2] = src.getZ(i); }
    g.setAttribute(k, new THREE.BufferAttribute(o, 3));
  }
  const src = geo.attributes.color, o = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    o[i * 4] = fix ? fix[0] : src ? src.getX(i) : 0.6; o[i * 4 + 1] = fix ? fix[1] : src ? src.getY(i) : 0.6; o[i * 4 + 2] = fix ? fix[2] : src ? src.getZ(i) : 0.6; o[i * 4 + 3] = a;
  }
  g.setAttribute('color', new THREE.BufferAttribute(o, 4));
  if (geo.index) g.setIndex(Array.from(geo.index.array)); else g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}
function ingest(pack, scene) {
  scene.updateMatrixWorld(true);
  const groups = new Map(); let tris = 0, meshes = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const i = o.name.indexOf('__'); if (i < 0) return;
    meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    const name = o.name.slice(0, i), mat = o.name.slice(i + 2);
    if (DROP.test(mat)) return;
    o.geometry.applyMatrix4(o.matrixWorld);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ mat, geo: o.geometry, src: o.material });
  });
  for (const [name, list] of groups) {
    const vc = [], parts = [];
    for (const p of list) (pack !== 'trees' && p.mat in KIND && !(p.mat === 'VC_GLASS' && KEEP_GLASS.has(name)) ? vc : parts).push(p);
    if (vc.length) parts.push({ mat: 'VC', geo: vc.length === 1 ? toVC(vc[0].geo, vc[0].mat) : mergeGeometries(vc.map((p) => toVC(p.geo, p.mat)), false), src: null });
    const box = new THREE.Box3();
    for (const p of parts) { p.geo.computeBoundingBox(); p.geo.computeBoundingSphere(); box.union(p.geo.boundingBox); }
    ENV[name] = { parts, size: box.getSize(new THREE.Vector3()), box, pack };
  }
  return { tris: Math.round(tris), meshes };
}
async function loadPack(key, report) {
  const f = ENV_FILES[key], st = envStatus[key], t0 = performance.now(); Object.assign(st, { state: 'loading', got: 0, tried: [] });
  for (let k = 0; k < 2; k++) {
    try {
      const buf = await download(ASSET_DIR + f.file, (n, total) => { st.got = total ? Math.min(1, n / total) : 0.5; report(); });
      if (buf.byteLength < 20 || new DataView(buf).getUint32(0, true) !== 0x46546C67) throw new Error('下載到的不是 GLB 檔');
      const loader = await getLoader();
      const gltf = await Promise.race([loader.parseAsync(buf, ''), new Promise((_, no) => setTimeout(() => no(new Error('解壓縮逾時（Draco 解壓器載不到）')), 45000))]);
      const info = ingest(key, gltf.scene), miss = f.need.filter((n) => !ENV[n]); if (miss.length) throw new Error('缺少模型：' + miss.join('、'));
      Object.assign(st, { state: 'ok', file: f.file, bytes: buf.byteLength, ms: Math.round(performance.now() - t0), got: 1, ...info }); report(); return true;
    } catch (e) { st.tried.push(`${f.file}：${e.message || e}`); console.error('場景素材載入失敗：', f.file, e); }
  }
  for (const n of Object.keys(ENV)) if (ENV[n].pack === key) delete ENV[n];   // 半套的不用
  Object.assign(st, { state: 'fail', error: st.tried.join('；') }); report(); return false;
}
export async function loadEnv({ onProgress = () => {} } = {}) {
  const keys = Object.keys(ENV_FILES), report = () => onProgress(keys.reduce((a, k) => a + (envStatus[k].got || 0), 0) / keys.length);
  await Promise.all(keys.map((k) => loadPack(k, report)));
  return keys.every((k) => envStatus[k].state === 'ok');
}
export const envFailed = () => Object.values(envStatus).filter((s) => s.state === 'fail');
