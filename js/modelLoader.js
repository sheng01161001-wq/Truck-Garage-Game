// v46 模型載入：卡車、拖車、改裝件 GLB。每個檔案都記錄狀態（大小、三角形、花多久、錯誤原因），失敗會明確顯示，不會偷偷換成方塊車
import { prepareModel } from './truckMaterials.js';

const DIR = new URL('../public/assets/', import.meta.url).href;
const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
const VIN = 'vinish.dev　CC BY 4.0';
const OWN = '本專案用 Blender 建模（原創）';
// files：依序嘗試。第一個是 Draco 壓縮版；解壓器載不到時改用同一台車的原始檔（外形一樣，只是檔案大）
export const MODEL_FILES = {
  euro: { name: '歐式平頭車頭（Tractor Unit）', files: ['trucks/tractor-unit.draco.glb', 'trucks/tractor-unit.glb'], lite: ['trucks/tractor-unit.lite.glb', 'trucks/tractor-unit.draco.glb', 'trucks/tractor-unit.glb'], need: ['Body', 'Steering_Wheel', 'Wheel_1_Left', 'Wheel_2_Left'], credit: VIN },
  us: { name: '美式長頭車頭（Long-Nose Truck）', files: ['trucks/long-nose-truck.draco.glb', 'trucks/long-nose-truck.glb'], lite: ['trucks/long-nose-truck.lite.glb', 'trucks/long-nose-truck.draco.glb', 'trucks/long-nose-truck.glb'], need: ['Body', 'Steering_Wheel', 'Wheel_1_Left', 'Wheel_3_Left'], credit: VIN },
  trailer: { name: '13.6 公尺半拖車（廂型／平板／砂石斗）', files: ['trailers/semi-trailer.glb'], need: ['chassis__frame', 'box__TP_SIDE', 'flat__wood', 'dump__TP_SIDE'], credit: OWN },
  kits: { name: '立體改裝件（兩種車頭各一套）', files: ['trucks/kits.glb'], need: ['euro__bull__chrome', 'us__stacks__chrome'], credit: OWN },
};
export const MODELS = {};   // key → 準備好的 scene
export const status = {};   // key → { state: 'wait'|'loading'|'ok'|'fail', name, file, bytes, tris, meshes, ms, error, tried, credit }
for (const [k, f] of Object.entries(MODEL_FILES)) status[k] = { state: 'wait', name: f.name, credit: f.credit };

export const ASSET_DIR = DIR;
let loaderP = null;
export function getLoader() {
  if (!loaderP) loaderP = Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]).then(([{ GLTFLoader }, { DRACOLoader }]) => {
    const d = new DRACOLoader(); d.setDecoderPath(DRACO);
    const l = new GLTFLoader(); l.setDRACOLoader(d); return l;
  }).catch((e) => { loaderP = null; throw new Error('GLTFLoader 程式載不到（' + e.message + '）'); });
  return loaderP;
}
// 下載（有進度；30 秒都沒有新資料就算斷線）
export async function download(url, onBytes) {
  const ctl = new AbortController(); let timer = 0;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 30000); };
  try {
    alive();
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}（檔案不存在或伺服器拒絕）`);
    const total = Number(r.headers.get('content-length')) || 0;
    if (!r.body) { const b = await r.arrayBuffer(); onBytes(b.byteLength, total); return b; }
    const rd = r.body.getReader(), chunks = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; alive(); chunks.push(value); n += value.length; onBytes(n, total); }
    const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
    return out.buffer;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('連線中斷（30 秒沒有收到資料）');
    if (e instanceof TypeError) throw new Error('連不上網路');
    throw e;
  } finally { clearTimeout(timer); }
}
async function loadOne(key, lite, report) {
  const spec = MODEL_FILES[key], st = status[key], list = lite && spec.lite ? spec.lite : spec.files, t0 = performance.now();
  Object.assign(st, { state: 'loading', error: '', tried: [], got: 0 });
  for (const file of list) {
    try {
      const buf = await download(DIR + file, (n, total) => { st.got = total ? Math.min(1, n / total) : 0.5; report(); });
      if (buf.byteLength < 20 || new DataView(buf).getUint32(0, true) !== 0x46546C67) throw new Error('下載到的不是 GLB 檔');
      const loader = await getLoader();
      const gltf = await Promise.race([loader.parseAsync(buf, ''), new Promise((_, no) => setTimeout(() => no(new Error('解壓縮逾時（Draco 解壓器載不到）')), 45000))]);
      const scene = gltf.scene, names = new Set(); let tris = 0, meshes = 0;
      scene.traverse((o) => { names.add(o.name); if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
      const miss = spec.need.filter((n) => !names.has(n)); if (miss.length) throw new Error('模型缺少零件：' + miss.join('、'));
      prepareModel(key, scene);
      MODELS[key] = scene;
      Object.assign(st, { state: 'ok', file, bytes: buf.byteLength, tris: Math.round(tris), meshes, ms: Math.round(performance.now() - t0), got: 1 });
      if (st.tried.length) console.warn(`模型 ${key} 改用備用檔 ${file}：`, st.tried);
      report(); return true;
    } catch (e) { st.tried.push(`${file}：${e.message || e}`); console.error('模型載入失敗：', DIR + file, e); }
  }
  Object.assign(st, { state: 'fail', error: st.tried.join('；') }); report(); return false;
}
// 載入全部（已經成功的不重載）。onProgress(0～1)。回傳全部成功與否
export async function loadTruckModels({ lite = false, onProgress = () => {} } = {}) {
  const keys = Object.keys(MODEL_FILES), report = () => onProgress(keys.reduce((a, k) => a + (status[k].got || 0), 0) / keys.length);
  await Promise.all(keys.map((k) => (MODELS[k] ? true : loadOne(k, lite, report))));
  return allModelsOk();
}
export const allModelsOk = () => Object.values(status).every((s) => s.state === 'ok');
export const failedModels = () => Object.entries(status).filter(([, s]) => s.state === 'fail').map(([key, s]) => ({ key, ...s }));
