// v59 卡車機械結構：底盤、傳動、懸吊、煞車、氣壓、燃油、排氣、引擎與全部管線（程式建模，依改裝設定變化）
// 模型座標跟 truckParts.js 一樣：車頭 +Z、左 +X、輪胎中心 y 0.52
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isUS, morphInPlace } from './cabVariants.js';
import { HP, perf } from './partsCatalog.js';

const LAY = {
  euro: { r0: -3.4, r1: 2.02, fA: 0.95, rA: [-2.65], ez: 1.3, gz: 0.12, rad: 2.06, tank: -0.75, air: -0.6, muf: -1.15, batt: -1.75, kp: -2.5, ey: 1.0 },
  us: { r0: -3.9, r1: 3.5, fA: 2.75, rA: [-1.75, -3.07], ez: 2.12, gz: 0.9, rad: 3.22, tank: 0.2, air: -0.65, muf: 0.1, batt: -0.85, kp: -2.4, ey: 1.06 },
};
// 圖層
export const LAYERS = [['body', '車身駕駛室'], ['wheel', '輪胎輪圈'], ['frame', '車架'], ['susp', '懸吊車軸'], ['drive', '傳動'], ['brake', '煞車氣壓'], ['fuel', '燃油排氣'], ['engine', '引擎本體'], ['pipe', '引擎管線']];
const GROUP_NAME = { chassis: '底盤', engine: '引擎' };
// 零件資料：圖層、分類、名稱、功能、升級分類、規格
const c = (x, o) => (o && o[x]) || '—';
export const INFO = {
  rail: ['frame', 'chassis', '主車架（大樑）', '整台車的骨架，引擎、車軸、駕駛室、拖車的重量都壓在它上面。', 'frame', (t) => `${c(t.frame, { std: '高強度鋼 8 mm 黑色防鏽漆', red: '強化鋼 9.5 mm 紅色粉體烤漆', galv: '強化鋼 9.5 mm 熱浸鍍鋅' })}`],
  cross: ['frame', 'chassis', '橫樑', '把左右大樑鎖在一起，車架才不會扭曲。', 'frame', () => '沖壓鋼橫樑，每根 8 支高張力螺栓'],
  fifth: ['frame', 'chassis', '第五輪（鞍座）', '拖車的大栓卡在這裡，可以轉彎、可以脫開。', null, () => '50 mm（2 吋）大栓鎖爪，承載 20 噸'],
  battery: ['frame', 'chassis', '電瓶箱', '供應發動引擎和全車 24 V 電力。', null, () => '2 × 12 V 180 Ah 串聯'],
  faxle: ['susp', 'chassis', '前軸', '支撐車頭重量，兩端的轉向節讓前輪轉彎。', null, () => '鍛造 I 字樑，額定 7.5 噸'],
  steer: ['susp', 'chassis', '轉向機與拉桿', '把方向盤的轉動放大，推動前輪。', null, () => '循環滾珠式動力轉向，24.5 : 1'],
  fsusp: ['susp', 'chassis', '前懸吊', '吸收路面震動，讓車頭不會一直跳。', 'suspension', () => '兩片拋物線鋼板彈簧＋雙筒避震器'],
  raxle: ['susp', 'chassis', '驅動後軸', '把動力傳到後輪，也支撐拖車前半的重量。', null, (t, k) => (k === 'us' ? '雙後軸，合計 18 噸' : '單後軸，13 噸')],
  rsusp: ['susp', 'chassis', '後懸吊', '鋼板彈簧耐重；氣囊更平穩，還可以調車高。', 'suspension', (t) => (t.suspension === 'air' ? '空氣懸吊氣囊，每軸 4 顆，可調高度' : '多片鋼板彈簧')],
  clutch: ['drive', 'chassis', '離合器殼', '接在引擎後面，換檔時把引擎和變速箱分開。', null, () => '單片乾式 430 mm'],
  gearbox: ['drive', 'chassis', '變速箱', '換不同齒輪比：低檔有力、高檔跑得快又省油。', 'gbx', (t) => (t.gbx === 'g14' ? '14 速自手排，最高檔 0.74（超速檔）' : '12 速自手排，最高檔 1.00')],
  shaft: ['drive', 'chassis', '傳動軸', '把變速箱的動力傳到後軸，兩端有萬向接頭。', null, () => '兩段式，中間軸承支撐，直徑 120 mm'],
  diff: ['drive', 'chassis', '差速器', '轉彎時讓左右輪轉速不同，並再減速一次增加力量。', null, () => '最終減速比 2.85，可鎖定'],
  brakes: ['brake', 'chassis', '煞車（鼓／碟）', '用摩擦把車子停下來。碟煞散熱快，連續下坡比較不會失靈。', 'brakes', (t) => (t.brakes === 'ceramic' ? '430 mm 陶瓷通風碟盤＋六活塞卡鉗' : '410 mm 鑄鐵煞車鼓')],
  chamber: ['brake', 'chassis', '煞車氣室', '壓縮空氣推動裡面的膜片，帶動煞車。', null, () => '前 24 型、後 30/30 雙氣室（含駐煞彈簧）'],
  airtank: ['brake', 'chassis', '儲氣筒', '存壓縮空氣給煞車、懸吊、喇叭用。', 'airtank', (t) => (t.airtank === 'alu' ? '3 × 30 L 拋光鋁，充氣快 40%' : '3 × 30 L 鋼製')],
  airline: ['brake', 'chassis', '氣壓管路', '紅色、藍色尼龍管，把空氣送到煞車和氣囊。', null, () => '尼龍 12 mm，工作壓力 8.5 bar'],
  brakeline: ['brake', 'chassis', '煞車管線', '從繼動閥接到每個輪子的煞車氣室。', null, () => '鋼管＋耐壓橡膠軟管'],
  tank: ['fuel', 'chassis', '油箱', '存柴油。', 'tanks', (t) => (t.tanks === 'chrome' ? '2 × 400 L 電鍍鏡面鋁' : '2 × 400 L 鋁合金')],
  fuelline: ['fuel', 'chassis', '燃油管線', '把柴油從油箱送到引擎，沒用完的再流回來。', null, () => '送油管＋回油管，含粗濾器'],
  muffler: ['fuel', 'chassis', '消音器（含後處理）', '降低排氣聲音，並過濾黑煙、分解廢氣。', 'exhaust', (t) => c(t.exhaust, { std: '原廠消音器（DPF＋SCR）', sport: '不鏽鋼直通消音器', ti: '燒鈦輕量消音器' })],
  exhaust: ['fuel', 'chassis', '排氣管路', '把渦輪出來的廢氣帶到消音器再排出去。', 'exhaust', (t) => `${c(t.exhaust, { std: '鍍鋁鋼 114 mm', sport: '304 不鏽鋼 127 mm（動力 +2%）', ti: '鈦合金 127 mm（動力 +4%）' })}`],
  block: ['engine', 'engine', '引擎本體（汽缸體）', '六個活塞在裡面上下跑，把柴油燃燒變成轉動。', 'engine', (t) => `直列六缸 16 L，${Math.round((HP[t.engine] || 750) * perf(t).power)} 匹`],
  head: ['engine', 'engine', '汽缸頭', '裝著進排氣門和噴油嘴，蓋在汽缸上面。', 'engine', () => '四氣門頂置凸輪軸，24 氣門'],
  oilpan: ['engine', 'engine', '油底殼', '存機油，潤滑所有會動的零件。', null, () => '38 L，鑄鋁'],
  turbo: ['engine', 'engine', '渦輪增壓器', '用廢氣吹動葉輪，把更多空氣壓進引擎。', 'turbo', (t) => c(t.turbo, { std: '固定截面 1.8 bar', big: '大口徑 2.3 bar（動力 +5%）', vgt: '可變截面 2.4 bar（動力 +8%、省油 2%）' })],
  intake: ['engine', 'engine', '進氣歧管', '把空氣平均分到六個汽缸。', 'intake', () => '鑄鋁，六支分管'],
  exman: ['engine', 'engine', '排氣歧管', '收集六個汽缸的廢氣，送進渦輪。', 'exhaust', () => '耐熱鑄鐵，脈衝式分管'],
  cooling: ['engine', 'engine', '冷卻風扇與水泵', '水泵讓冷卻水一直流動，風扇吹水箱散熱。', 'cooling', () => '電控離合風扇 750 mm'],
  radiator: ['engine', 'engine', '水箱', '讓熱水吹風變涼，再流回引擎。', 'cooling', (t) => (t.cooling === 'big' ? '加大鋁水箱 52 mm 厚（水溫較低）' : '原廠鋁水箱 42 mm 厚')],
  intercooler: ['engine', 'engine', '中冷器', '把渦輪壓縮後變熱的空氣降溫，空氣密度更高、更有力。', 'cooling', () => '前置空對空中冷器'],
  fuelsys: ['engine', 'engine', '燃油系統（高壓泵、共軌）', '把柴油加到很高的壓力，再用噴油嘴噴進汽缸。', 'engine', () => '共軌 2,500 bar，6 支電控噴油嘴'],
  airfilter: ['engine', 'engine', '空氣濾清器', '擋住灰塵，只讓乾淨的空氣進引擎。', 'intake', (t) => (t.intake === 'cold' ? '冷空氣高流量濾芯（動力 +2%）' : '乾式紙濾芯')],
  accessory: ['engine', 'engine', '發電機、皮帶、空壓機、啟動馬達', '皮帶帶動發電機充電；空壓機打氣；啟動馬達負責發動。', null, () => '發電機 24 V 150 A；空壓機 720 cc 雙缸'],
  pipeair: ['pipe', 'engine', '增壓空氣管', '空氣的路：濾清器 → 渦輪 → 中冷器 → 進氣歧管。', 'intake', () => '鋁管＋四層矽膠軟管＋T 型束環'],
  pipewater: ['pipe', 'engine', '冷卻水管', '上水管把熱水送到水箱，下水管把涼水送回來。', 'cooling', () => '矽膠水管 60 mm'],
  pipeoil: ['pipe', 'engine', '機油管路', '供應渦輪潤滑，並經過機油濾清器。', null, () => '不鏽鋼編織管，雙機油濾芯'],
  pipefuel: ['pipe', 'engine', '高壓油管', '從共軌接到六支噴油嘴的鋼管。', 'engine', () => '鍛造鋼管 6 支'],
  harness: ['pipe', 'engine', '引擎線束', '連接感知器、噴油嘴和引擎電腦。', null, () => '波紋管包覆，防水接頭'],
};
export const PARTS = Object.entries(INFO).map(([id, [layer, group, name, desc, cat, spec]]) => ({ id, layer, group, groupName: GROUP_NAME[group], name, desc, cat, spec }));

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function makeMats(t) {
  const M = (color, r, m, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...o });
  const frameC = { std: [0x1b1d20, 0.5, 0.45], red: [0x9c1414, 0.38, 0.35], galv: [0xaab0b4, 0.42, 0.85] }[t.frame] || [0x1b1d20, 0.5, 0.45];
  const ex = { std: [0x6b5a4c, 0.6, 0.75], sport: [0xd4d8db, 0.18, 1], ti: [0x7d86c8, 0.22, 1] }[t.exhaust] || [0x6b5a4c, 0.6, 0.75];
  const eng = { e450: 0x4a5a5e, e550: 0x1f4f8c, e650: 0x9d1b1b }[t.engine] || 0x4a5a5e;
  return {
    frame: M(t.c_frame || frameC[0], frameC[1], frameC[2]), cast: M(0x3a3c3f, 0.72, 0.55), steel: M(0x8b9096, 0.4, 0.85), bright: M(0xd5d9dc, 0.2, 1), alu: M(0xb9bec2, 0.38, 0.9), black: M(0x141517, 0.6, 0.3), rubber: M(0x161616, 0.85, 0), bolt: M(0xa7a28c, 0.35, 0.9),
    eng: M(t.c_engine || eng, 0.42, 0.35), cover: M(0x202326, 0.45, 0.3), rust: M(0x7a4b34, 0.8, 0.5), ex: M(t.c_exhaust || ex[0], ex[1], ex[2]), silic: M(t.c_intake || (t.intake === 'cold' ? 0x1763b8 : 0x1d1d1f), 0.55, 0.05), water: M(0x24272b, 0.75, 0), braid: M(0x9a9ea3, 0.45, 0.8), copper: M(0xb87333, 0.35, 0.9),
    airR: M(0xc62828, 0.5, 0), airB: M(0x1565c0, 0.5, 0), airY: M(0xe0a800, 0.5, 0), fuel: M(0x2b2f33, 0.55, 0.1), fuelR: M(0x6d4c41, 0.55, 0.1), wire: M(0x0f0f10, 0.8, 0), yellow: M(0xf2b705, 0.5, 0.1), fin: M(t.cooling === 'big' ? 0xc9ced2 : 0x4c5055, 0.5, 0.7),
    tank: t.tanks === 'chrome' ? M(t.c_tanks || 0xffffff, 0.05, 1) : M(t.c_tanks || 0xb4b9bd, 0.36, 0.9), airT: t.airtank === 'alu' ? M(t.c_airtank || 0xe8ebee, 0.1, 1) : M(t.c_airtank || 0x23262a, 0.45, 0.5), bag: M(t.c_suspension || 0x1a1a1b, 0.8, 0.05), disc: M(t.c_brakes || (t.brakes === 'ceramic' ? 0x5b5f63 : 0x44474a), 0.35, 0.85), cal: M(0xc21f1f, 0.35, 0.3), turboH: M(t.turbo === 'vgt' ? 0x8a6bd0 : 0xc6cbd0, 0.25, 1),
  };
}
// cfg → { group, parts: Map(id → Group), mats, dispose() }
export function buildMechanics(cfg) {
  const key = isUS(cfg) ? 'us' : 'euro', L = LAY[key], M = makeMats(cfg), bins = new Map(), root = new THREE.Group(), parts = new Map(), geos = [];
  let cur = null;
  const P = (id) => { cur = id; if (!bins.has(id)) bins.set(id, new Map()); };
  const put = (g, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    let h = g.index ? g.toNonIndexed() : g; if (h !== g) g.dispose();
    for (const n of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(n)) h.deleteAttribute(n);
    h.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    const b = bins.get(cur); if (!b.has(mat)) b.set(mat, []); b.get(mat).push(h);
  };
  const box = (mat, w, h, d, x, y, z, rx, ry, rz) => put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  const rbox = (mat, w, h, d, r, x, y, z, rx, ry, rz) => put(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z, rx, ry, rz);
  const cy = (mat, r1, r2, h, x, y, z, rx = 0, ry = 0, rz = 0, n = 20) => put(new THREE.CylinderGeometry(r1, r2, h, n), mat, x, y, z, rx, ry, rz);
  const tor = (mat, r, t, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2) => put(new THREE.TorusGeometry(r, t, 10, 28, arc), mat, x, y, z, rx, ry, rz);
  const pipe = (mat, r, pts, seg = 0) => { const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', 0.3); put(new THREE.TubeGeometry(cv, seg || Math.max(12, pts.length * 9), r, r > 0.03 ? 12 : 7), mat); };
  const clamp = (mat, r, x, y, z, rx = 0, ry = 0, rz = 0) => tor(mat, r, 0.006, x, y, z, rx, ry, rz);
  const bolts = (n, r, x, y, z, axis = 'x', s = 0.012) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r; if (axis === 'x') cy(M.bolt, s, s, s * 1.6, x, y + u, z + v, 0, 0, Math.PI / 2, 6); else if (axis === 'z') cy(M.bolt, s, s, s * 1.6, x + u, y + v, z, Math.PI / 2, 0, 0, 6); else cy(M.bolt, s, s, s * 1.6, x + u, y, z + v, 0, 0, 0, 6); } };

  // ---- 車架 ----
  const RX = 0.42, RY = 0.82, RH = 0.26, len = L.r1 - L.r0, mid = (L.r0 + L.r1) / 2;
  P('rail');
  for (const s of [1, -1]) { // C 型大樑：腹板＋上下翼板
    box(M.frame, 0.012, RH, len, s * RX, RY, mid); for (const k of [1, -1]) box(M.frame, 0.08, 0.012, len, s * (RX - 0.036), RY + k * RH / 2, mid);
    for (let z = L.r0 + 0.12; z < L.r1; z += 0.2) for (const k of [0.07, -0.07]) cy(M.black, 0.011, 0.011, 0.016, s * RX, RY + k, z, 0, 0, Math.PI / 2, 8); // 孔
    rbox(M.frame, 0.03, 0.34, 0.5, 0.01, s * (RX + 0.018), RY - 0.02, L.rA[0] + 0.02); // 後軸補強板
  }
  box(M.frame, 0.9, 0.2, 0.06, 0, RY, L.r0 + 0.03);
  P('cross');
  const xz = [L.r1 - 0.1]; for (let z = L.gz - 0.55; z > L.r0 + 0.3; z -= 0.85) xz.push(z);
  for (const z of xz) { box(M.frame, 0.82, 0.16, 0.012, 0, RY, z); for (const k of [1, -1]) { box(M.frame, 0.82, 0.012, 0.07, 0, RY + k * 0.08, z - 0.03); box(M.frame, 0.1, 0.2, 0.1, k * 0.37, RY, z - 0.04); for (const a of [0.06, -0.06]) cy(M.bolt, 0.014, 0.014, 0.05, k * (RX - 0.01), RY + a, z - 0.04, 0, 0, Math.PI / 2, 6); } }
  P('fifth');
  rbox(M.cast, 0.86, 0.07, 0.8, 0.02, 0, 1.17, L.kp); for (const s of [1, -1]) { box(M.cast, 0.16, 0.06, 0.5, s * 0.25, 1.15, L.kp - 0.5, 0.16); rbox(M.cast, 0.14, 0.2, 0.36, 0.02, s * 0.36, 1.05, L.kp); cy(M.steel, 0.04, 0.04, 0.2, s * 0.36, 1.08, L.kp, 0, 0, Math.PI / 2); }
  tor(M.steel, 0.07, 0.025, 0, 1.2, L.kp, Math.PI / 2); box(M.black, 0.05, 0.03, 0.36, 0, 1.205, L.kp - 0.24); box(M.frame, 1.0, 0.02, 0.9, 0, 0.965, L.kp); pipe(M.steel, 0.012, [[0.2, 1.12, L.kp + 0.1], [0.55, 1.11, L.kp + 0.1], [0.62, 1.13, L.kp + 0.1]]);
  P('battery');
  rbox(M.black, 0.36, 0.34, 0.5, 0.02, 0.68, 0.68, L.batt); for (const k of [0.12, -0.12]) { rbox(M.cover, 0.3, 0.03, 0.2, 0.01, 0.68, 0.87, L.batt + k); cy(M.bolt, 0.014, 0.014, 0.04, 0.74, 0.9, L.batt + k); cy(M.bolt, 0.014, 0.014, 0.04, 0.62, 0.9, L.batt + k); } pipe(M.airR, 0.014, [[0.74, 0.91, L.batt + 0.12], [0.5, 0.97, L.batt + 0.3], [0.3, 0.9, L.gz - 0.1], [0.25, 0.8, L.ez - 0.5]]); pipe(M.wire, 0.014, [[0.62, 0.91, L.batt - 0.12], [0.45, 0.95, L.batt - 0.1], [0.42, 0.9, L.batt - 0.1]]);

  // ---- 前軸、轉向、前懸吊 ----
  P('faxle');
  rbox(M.cast, 1.5, 0.12, 0.1, 0.02, 0, 0.42, L.fA); for (const k of [1, -1]) { box(M.cast, 1.4, 0.02, 0.13, 0, 0.42 + k * 0.06, L.fA); rbox(M.cast, 0.16, 0.2, 0.16, 0.03, k * 0.78, 0.46, L.fA); cy(M.steel, 0.035, 0.035, 0.34, k * 0.84, 0.5, L.fA); cy(M.cast, 0.1, 0.13, 0.14, k * 0.93, 0.52, L.fA, 0, 0, Math.PI / 2); rbox(M.cast, 0.2, 0.05, 0.22, 0.02, k * 0.42, 0.49, L.fA); }
  P('steer');
  cy(M.steel, 0.022, 0.022, 1.5, 0, 0.44, L.fA - 0.24, 0, 0, Math.PI / 2); for (const s of [1, -1]) { put(new THREE.SphereGeometry(0.04, 14, 10), M.cast, s * 0.75, 0.44, L.fA - 0.24); box(M.cast, 0.05, 0.05, 0.26, s * 0.79, 0.46, L.fA - 0.12); }
  rbox(M.alu, 0.16, 0.3, 0.2, 0.03, 0.55, 0.86, L.fA + 0.72); cy(M.steel, 0.05, 0.05, 0.14, 0.62, 0.72, L.fA + 0.72, 0, 0, Math.PI / 2); box(M.cast, 0.04, 0.3, 0.06, 0.66, 0.6, L.fA + 0.7, 0.1); cy(M.steel, 0.02, 0.02, 0.66, 0.68, 0.48, L.fA + 0.36, Math.PI / 2 - 0.05); cy(M.steel, 0.018, 0.018, 0.5, 0.55, 1.2, L.fA + 0.78, 0.2);
  P('fsusp');
  for (const s of [1, -1]) {
    for (let i = 0; i < 2; i++) { const g = new THREE.BoxGeometry(0.085, 0.022, 1.44 - i * 0.16, 1, 1, 20), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + Math.pow(p.getZ(k) / 0.72, 2) * 0.16); g.computeVertexNormals(); put(g, M.steel, s * 0.42, 0.535 + (1 - i) * 0.03 - 0.03, L.fA); }
    for (const k of [1, -1]) { rbox(M.cast, 0.1, 0.2, 0.12, 0.02, s * 0.44, 0.74, L.fA + k * 0.74); cy(M.steel, 0.03, 0.03, 0.12, s * 0.43, 0.68, L.fA + k * 0.72, 0, 0, Math.PI / 2); for (const j of [0.06, -0.06]) pipe(M.bolt, 0.011, [[s * 0.42 + j, 0.4, L.fA + k * 0.07], [s * 0.42 + j, 0.58, L.fA + k * 0.07]]); }
    cy(M.black, 0.035, 0.035, 0.26, s * 0.56, 0.6, L.fA - 0.14, 0.25); cy(M.bright, 0.016, 0.016, 0.3, s * 0.56, 0.82, L.fA - 0.2, 0.25); cy(M.black, 0.045, 0.045, 0.14, s * 0.56, 0.76, L.fA - 0.18, 0.25); box(M.cast, 0.14, 0.06, 0.06, s * 0.5, 0.94, L.fA - 0.23);
  }
  pipe(M.steel, 0.02, [[-0.56, 0.56, L.fA - 0.05], [-0.52, 0.5, L.fA + 0.35], [0, 0.5, L.fA + 0.4], [0.52, 0.5, L.fA + 0.35], [0.56, 0.56, L.fA - 0.05]]); // 防傾桿

  // ---- 後軸、差速器、後懸吊 ----
  for (const z of L.rA) {
    P('raxle');
    cy(M.cast, 0.085, 0.085, 1.5, 0, 0.52, z, 0, 0, Math.PI / 2, 24); for (const s of [1, -1]) { cy(M.cast, 0.15, 0.1, 0.2, s * 0.3, 0.52, z, 0, 0, s * Math.PI / 2); cy(M.steel, 0.12, 0.12, 0.05, s * 0.74, 0.52, z, 0, 0, Math.PI / 2); bolts(10, 0.1, s * 0.77, 0.52, z); }
    P('diff');
    put(new THREE.SphereGeometry(0.235, 28, 20), M.cast, 0, 0.52, z - 0.03); cy(M.cast, 0.2, 0.22, 0.14, 0, 0.52, z + 0.18, Math.PI / 2, 0, 0, 28); cy(M.cast, 0.1, 0.18, 0.22, 0, 0.53, z + 0.34, Math.PI / 2, 0, 0, 24); cy(M.steel, 0.075, 0.075, 0.05, 0, 0.53, z + 0.47, Math.PI / 2); bolts(12, 0.2, 0, 0.52, z + 0.26, 'z', 0.014); cy(M.bolt, 0.03, 0.03, 0.03, 0, 0.52, z - 0.27, Math.PI / 2, 0, 0, 6);
    for (let i = 0; i < 6; i++) box(M.cast, 0.02, 0.36, 0.1, Math.cos(i / 6 * Math.PI * 2) * 0.17, 0.52 + Math.sin(i / 6 * Math.PI * 2) * 0.04, z - 0.12);
    P('rsusp');
    for (const s of [1, -1]) {
      if (cfg.suspension === 'air') {
        for (const k of [0.36, -0.36]) { for (let i = 0; i < 4; i++) tor(M.bag, 0.1, 0.034, s * 0.42, 0.45 + i * 0.048, z + k, Math.PI / 2); cy(M.bag, 0.115, 0.115, 0.2, s * 0.42, 0.52, z + k); cy(M.steel, 0.12, 0.12, 0.015, s * 0.42, 0.655, z + k); cy(M.cast, 0.1, 0.07, 0.1, s * 0.42, 0.38, z + k); bolts(4, 0.06, s * 0.42, 0.67, z + k, 'y'); }
        rbox(M.cast, 0.1, 0.07, 0.86, 0.02, s * 0.42, 0.33, z); cy(M.black, 0.035, 0.035, 0.3, s * 0.3, 0.56, z - 0.2, -0.3); cy(M.bright, 0.016, 0.016, 0.3, s * 0.3, 0.74, z - 0.25, -0.3); box(M.cast, 0.05, 0.05, 0.6, s * 0.42, 0.46, z + 0.55, 0.15); rbox(M.cast, 0.1, 0.24, 0.12, 0.02, s * 0.44, 0.6, z + 0.82);
      } else {
        for (let i = 0; i < 6; i++) { const ln = 1.24 - i * 0.16, g = new THREE.BoxGeometry(0.085, 0.022, ln, 1, 1, 16), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + Math.pow(p.getZ(k) / 0.62, 2) * 0.1); g.computeVertexNormals(); put(g, M.steel, s * 0.42, 0.7 - i * 0.026, z); }
        for (const k of [1, -1]) { rbox(M.cast, 0.1, 0.18, 0.12, 0.02, s * 0.44, 0.78, z + k * 0.6); pipe(M.bolt, 0.013, [[s * 0.42 + 0.05, 0.42, z + k * 0.08], [s * 0.42 + 0.05, 0.75, z + k * 0.08]]); pipe(M.bolt, 0.013, [[s * 0.42 - 0.05, 0.42, z + k * 0.08], [s * 0.42 - 0.05, 0.75, z + k * 0.08]]); } box(M.cast, 0.12, 0.03, 0.24, s * 0.42, 0.43, z);
      }
    }
    pipe(M.steel, 0.026, [[0, 0.78, z - 0.04], [0.32, 0.87, z + 0.4]]); pipe(M.steel, 0.026, [[0, 0.78, z - 0.04], [-0.32, 0.87, z + 0.4]]); // V 型推力桿
  }
  // ---- 煞車、氣室 ----
  const wheels = [[L.fA, 1], ...L.rA.map((z) => [z, 0])];
  for (const [z, fr] of wheels) for (const s of [1, -1]) {
    const bx = s * (fr ? 0.93 : 0.8);
    P('brakes');
    if (cfg.brakes === 'ceramic') {
      cy(M.disc, 0.215, 0.215, 0.018, bx - s * 0.02, 0.52, z, 0, 0, Math.PI / 2, 40); cy(M.disc, 0.215, 0.215, 0.018, bx + s * 0.022, 0.52, z, 0, 0, Math.PI / 2, 40); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; box(M.cast, 0.03, 0.012, 0.1, bx, 0.52 + Math.sin(a) * 0.15, z + Math.cos(a) * 0.15, -a); } cy(M.steel, 0.12, 0.12, 0.09, bx, 0.52, z, 0, 0, Math.PI / 2);
      for (let i = 0; i < 3; i++) rbox(M.cal, 0.14, 0.11, 0.1, 0.02, bx, 0.52 + Math.sin(0.9 + i * 0.42) * 0.2, z - Math.cos(0.9 + i * 0.42) * 0.2, 0.9 + i * 0.42);
    } else { cy(M.disc, 0.21, 0.21, 0.2, bx, 0.52, z, 0, 0, Math.PI / 2, 36); for (const k of [-0.06, 0, 0.06]) tor(M.cast, 0.212, 0.01, bx + k, 0.52, z, 0, Math.PI / 2); cy(M.steel, 0.2, 0.2, 0.01, bx - s * 0.105, 0.52, z, 0, 0, Math.PI / 2, 36); cy(M.steel, 0.02, 0.02, 0.3, bx - s * 0.22, 0.58, z - 0.14, 0, 0, Math.PI / 2); }
    P('chamber');
    const cx = s * (fr ? 0.62 : 0.5), czz = z + (fr ? 0.3 : 0.24), ch = fr ? 0.1 : 0.2;
    cy(M.black, 0.085, 0.085, ch, cx, 0.62, czz, Math.PI / 2, 0, 0, 24); tor(M.steel, 0.088, 0.012, cx, 0.62, czz - ch * 0.1); cy(M.black, 0.05, 0.085, 0.05, cx, 0.62, czz + ch / 2 + 0.02, -Math.PI / 2); cy(M.bright, 0.012, 0.012, 0.16, cx, 0.62, czz - ch / 2 - 0.07, Math.PI / 2); box(M.cast, 0.03, 0.13, 0.04, cx + s * 0.02, 0.58, czz - ch / 2 - 0.15);
  }
  // ---- 儲氣筒、氣管、煞車管 ----
  P('airtank');
  for (let i = 0; i < 3; i++) { const y = 0.72 - (i === 2 ? 0.2 : 0), z = L.air - 0.02 - (i === 1 ? 0.6 : 0) - (i === 2 ? 0.3 : 0), x = -0.2 + (i === 2 ? 0.28 : 0); cy(M.airT, 0.1, 0.1, 0.46, x, y, z, Math.PI / 2, 0, 0, 28); for (const k of [1, -1]) { const g = new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.5, 1); put(g, M.airT, x, y, z + k * 0.23, k * Math.PI / 2); } for (const k of [0.14, -0.14]) tor(M.steel, 0.103, 0.008, x, y, z + k); cy(M.copper, 0.012, 0.012, 0.05, x, y - 0.11, z); }
  P('airline');
  const ay = RY + 0.16;
  pipe(M.airR, 0.011, [[-0.3, ay, L.r0 + 0.4], [-0.3, ay, L.air - 0.6], [-0.28, ay, L.air + 0.3], [-0.3, ay, L.gz], [-0.36, ay + 0.02, L.ez - 0.6], [-0.36, 1.02, L.ez + 0.2]], 70);
  pipe(M.airB, 0.011, [[-0.27, ay, L.r0 + 0.4], [-0.27, ay, L.air - 0.6], [-0.25, ay, L.air + 0.3], [-0.27, ay, L.gz], [-0.33, ay + 0.02, L.ez - 0.6], [-0.33, 1.0, L.ez + 0.2]], 70);
  pipe(M.airY, 0.009, [[-0.2, 0.83, L.air], [-0.22, ay, L.air + 0.2], [-0.24, ay, L.gz - 0.2], [-0.3, 0.98, L.ez - 0.4]], 40);
  for (const [z, fr] of wheels) for (const s of [1, -1]) pipe(s > 0 ? M.airB : M.airR, 0.009, [[s * 0.28, ay - 0.02, z + 0.5], [s * 0.4, 0.9, z + 0.4], [s * (fr ? 0.6 : 0.48), 0.72, z + 0.34], [s * (fr ? 0.62 : 0.5), 0.68, z + 0.3]]);
  if (cfg.suspension === 'air') for (const z of L.rA) for (const s of [1, -1]) pipe(M.airY, 0.008, [[s * 0.2, ay, z + 0.5], [s * 0.3, 0.8, z + 0.4], [s * 0.4, 0.68, z + 0.36]]);
  for (const s of [1, -1]) { const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 12; pts.push([s * 0.14 + Math.cos(a) * 0.035, 1.5 - i / 90 * 0.02 + Math.sin(a) * 0.035, (key === 'us' ? -1.25 : -0.55) - i / 90 * 0.6]); } pipe(s > 0 ? M.airB : M.airR, 0.008, pts, 260); }  // 拖車螺旋氣管
  box(M.black, 0.5, 0.1, 0.04, 0, 1.52, key === 'us' ? -1.22 : -0.52); box(M.black, 0.05, 0.6, 0.04, 0, 1.22, key === 'us' ? -1.22 : -0.52); for (const s of [1, -1]) cy(s > 0 ? M.airB : M.airR, 0.03, 0.03, 0.05, s * 0.14, 1.5, key === 'us' ? -1.26 : -0.56, Math.PI / 2); // 拖車氣管座
  P('brakeline');
  rbox(M.alu, 0.14, 0.1, 0.12, 0.02, 0, 0.8, L.rA[0] + 0.75); rbox(M.alu, 0.12, 0.1, 0.1, 0.02, 0.1, 0.8, L.fA - 0.5); for (const [z] of wheels) for (const s of [1, -1]) pipe(M.braid, 0.008, [[0, 0.76, z + 0.7], [s * 0.2, 0.7, z + 0.5], [s * 0.45, 0.66, z + 0.1], [s * 0.72, 0.6, z - 0.06]]);
  pipe(M.steel, 0.007, [[0.32, 0.93, L.r0 + 0.5], [0.32, 0.93, 0], [0.32, 0.93, L.fA - 0.5]], 30);
  // ---- 傳動 ----
  P('clutch'); cy(M.alu, 0.27, 0.31, 0.22, 0, L.ey - 0.12, L.gz + 0.42, Math.PI / 2, 0, 0, 36); bolts(14, 0.29, 0, L.ey - 0.12, L.gz + 0.54, 'z', 0.014);
  P('gearbox');
  rbox(M.alu, 0.42, 0.42, 0.62, 0.05, 0, L.ey - 0.14, L.gz); for (let i = 0; i < 6; i++) { box(M.alu, 0.45, 0.02, 0.5, 0, L.ey - 0.3 + i * 0.065, L.gz); box(M.alu, 0.02, 0.45, 0.02, 0.2, L.ey - 0.14, L.gz - 0.25 + i * 0.1); } rbox(M.cover, 0.22, 0.12, 0.36, 0.03, 0.03, L.ey + 0.12, L.gz); cy(M.alu, 0.13, 0.18, 0.26, 0, L.ey - 0.16, L.gz - 0.42, -Math.PI / 2); cy(M.steel, 0.09, 0.09, 0.05, 0, L.ey - 0.16, L.gz - 0.57, Math.PI / 2); bolts(8, 0.13, 0, L.ey - 0.16, L.gz - 0.31, 'z'); rbox(M.black, 0.1, 0.16, 0.2, 0.02, 0.26, L.ey - 0.1, L.gz + 0.06); cy(M.bolt, 0.02, 0.02, 0.03, 0, L.ey - 0.37, L.gz, 0, 0, 0, 6);
  if (cfg.gbx === 'g14') { rbox(M.eng, 0.34, 0.34, 0.16, 0.03, 0, L.ey - 0.16, L.gz - 0.34); bolts(10, 0.15, 0, L.ey - 0.16, L.gz - 0.425, 'z'); }
  P('shaft');
  const sh = (y0, z0, y1, z1) => { const d = Math.hypot(y1 - y0, z1 - z0), a = Math.atan2(y1 - y0, z1 - z0); cy(M.steel, 0.06, 0.06, d - 0.24, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.PI / 2 - a, 0, 0, 24); for (const [y, z, k] of [[y0, z0, 1], [y1, z1, -1]]) { const zz = z + k * 0.1 * Math.sign(z1 - z0); cy(M.cast, 0.075, 0.075, 0.03, 0, y, z, Math.PI / 2); box(M.cast, 0.05, 0.15, 0.1, 0, y, zz); box(M.cast, 0.15, 0.05, 0.1, 0, y, zz); cy(M.bright, 0.02, 0.02, 0.17, 0, y, zz); cy(M.bright, 0.02, 0.02, 0.17, 0, y, zz, 0, 0, Math.PI / 2); } };
  const y0 = L.ey - 0.16, z0 = L.gz - 0.6, z1 = L.rA[0] + 0.5, zm = z0 + (z1 - z0) * 0.45, ym = y0 + (0.53 - y0) * 0.45;
  sh(y0, z0, ym, zm + 0.04); sh(ym, zm - 0.04, 0.53, z1); box(M.cast, 0.82, 0.06, 0.06, 0, ym + 0.16, zm); rbox(M.rubber, 0.2, 0.2, 0.06, 0.04, 0, ym, zm); if (L.rA[1]) sh(0.56, L.rA[0] - 0.26, 0.53, L.rA[1] + 0.5);
  // ---- 油箱、燃油管 ----
  P('tank');
  for (const s of [1, -1]) { const tl = key === 'us' ? 1.5 : 1.15, tz = L.tank, x = s * 0.92; if (key === 'us') cy(M.tank, 0.31, 0.31, tl, x, 0.64, tz, Math.PI / 2, 0, 0, 44); else rbox(M.tank, 0.52, 0.58, tl, 0.09, x, 0.66, tz); for (const k of [0.3, -0.3]) { if (key === 'us') tor(M.bright, 0.315, 0.012, x, 0.64, tz + k * tl); else rbox(M.bright, 0.54, 0.6, 0.05, 0.02, x, 0.66, tz + k * tl); box(M.black, 0.3, 0.06, 0.07, s * 0.56, 0.4, tz + k * tl); } cy(M.black, 0.06, 0.06, 0.06, x + s * 0.08, 0.97, tz + 0.34); cy(M.bright, 0.02, 0.02, 0.02, x + s * 0.08, 1.01, tz + 0.34); }
  P('fuelline');
  pipe(M.fuel, 0.013, [[0.85, 0.95, L.tank + 0.2], [0.55, 0.98, L.tank + 0.2], [0.36, 0.95, L.tank + 0.3], [0.34, 0.95, L.gz + 0.2], [0.4, 1.0, L.ez - 0.35], [0.42, 1.02, L.ez]], 60); pipe(M.fuelR, 0.011, [[0.85, 0.95, L.tank + 0.1], [0.55, 1.0, L.tank + 0.1], [0.38, 0.98, L.tank + 0.2], [0.37, 0.98, L.gz + 0.2], [0.44, 1.05, L.ez - 0.35], [0.45, 1.1, L.ez]], 60); pipe(M.fuel, 0.013, [[-0.85, 0.95, L.tank], [-0.5, 1.0, L.tank], [0.2, 0.99, L.tank + 0.05], [0.36, 0.96, L.tank + 0.25]], 40);
  cy(M.cover, 0.05, 0.05, 0.2, 0.5, 0.86, L.gz + 0.35); cy(M.bright, 0.052, 0.052, 0.03, 0.5, 0.97, L.gz + 0.35);

  // ================= 引擎 =================
  const E = L.ez, Y = L.ey, EL = 1.12, cyl = (i) => E + 0.45 - i * 0.18;
  P('block');
  rbox(M.eng, 0.4, 0.46, EL, 0.03, 0, Y - 0.08, E); rbox(M.eng, 0.46, 0.14, EL + 0.02, 0.02, 0, Y - 0.26, E);
  for (let i = 0; i < 6; i++) { for (const s of [1, -1]) { rbox(M.eng, 0.03, 0.3, 0.13, 0.012, s * 0.205, Y - 0.06, cyl(i)); cy(M.steel, 0.026, 0.026, 0.012, s * 0.222, Y - 0.14, cyl(i), 0, 0, Math.PI / 2); cy(M.bolt, 0.012, 0.012, 0.02, s * 0.235, Y - 0.26, cyl(i) + 0.09, 0, 0, Math.PI / 2, 6); } }
  rbox(M.alu, 0.46, 0.5, 0.05, 0.02, 0, Y - 0.06, E + EL / 2 + 0.02); cy(M.cast, 0.15, 0.15, 0.06, 0, Y - 0.2, E + EL / 2 + 0.08, Math.PI / 2, 0, 0, 30); rbox(M.cast, 0.54, 0.54, 0.07, 0.05, 0, Y - 0.1, E - EL / 2 - 0.02);
  for (const s of [1, -1]) { rbox(M.cast, 0.14, 0.12, 0.14, 0.02, s * 0.32, Y - 0.24, E + 0.36); rbox(M.rubber, 0.12, 0.06, 0.12, 0.02, s * 0.36, Y - 0.32, E + 0.36); }
  P('head');
  rbox(M.eng, 0.38, 0.14, EL - 0.02, 0.02, 0, Y + 0.22, E); rbox(M.cover, 0.34, 0.13, EL - 0.06, 0.05, 0, Y + 0.35, E); for (let i = 0; i < 6; i++) { box(M.cover, 0.3, 0.012, 0.03, 0, Y + 0.42, cyl(i)); for (const s of [1, -1]) cy(M.bolt, 0.013, 0.013, 0.03, s * 0.165, Y + 0.31, cyl(i) + 0.08, 0, 0, 0, 6); } cy(M.yellow, 0.045, 0.045, 0.04, 0.06, Y + 0.43, E + 0.36); rbox(M.eng, 0.1, 0.02, 0.5, 0.008, 0, Y + 0.425, E - 0.05);
  P('oilpan'); rbox(M.cast, 0.4, 0.2, EL - 0.1, 0.04, 0, Y - 0.42, E); rbox(M.cast, 0.34, 0.1, 0.5, 0.04, 0, Y - 0.54, E - 0.18); for (let i = 0; i < 7; i++) box(M.cast, 0.42, 0.02, 0.02, 0, Y - 0.46, E - 0.4 + i * 0.13); cy(M.bolt, 0.022, 0.022, 0.03, 0.18, Y - 0.55, E - 0.2, 0, 0, Math.PI / 2, 6); pipe(M.yellow, 0.008, [[0.22, Y - 0.3, E - 0.1], [0.27, Y, E - 0.1], [0.25, Y + 0.14, E - 0.1]]); tor(M.yellow, 0.022, 0.006, 0.25, Y + 0.16, E - 0.1);
  // 右側（-X）：排氣歧管、渦輪
  P('exman'); pipe(M.rust, 0.05, [[-0.3, Y + 0.16, cyl(0)], [-0.31, Y + 0.16, cyl(2)], [-0.31, Y + 0.15, E], [-0.31, Y + 0.16, cyl(3)], [-0.3, Y + 0.16, cyl(5)]], 40); for (let i = 0; i < 6; i++) { pipe(M.rust, 0.036, [[-0.19, Y + 0.23, cyl(i)], [-0.25, Y + 0.22, cyl(i)], [-0.3, Y + 0.17, cyl(i)]]); rbox(M.rust, 0.02, 0.1, 0.11, 0.008, -0.2, Y + 0.23, cyl(i)); for (const k of [1, -1]) cy(M.bolt, 0.01, 0.01, 0.03, -0.215, Y + 0.23 + k * 0.035, cyl(i) + k * 0.04, 0, 0, Math.PI / 2, 6); }
  P('turbo');
  const ts = cfg.turbo === 'big' ? 1.25 : cfg.turbo === 'vgt' ? 1.15 : 1, tx = -0.44, ty = Y + 0.02, tz = E;
  cy(M.rust, 0.06, 0.05, 0.1, -0.36, Y + 0.09, E, 0, 0, 1.0); tor(M.rust, 0.1 * ts, 0.055 * ts, tx, ty, tz - 0.1 * ts); cy(M.rust, 0.1 * ts, 0.1 * ts, 0.09, tx, ty, tz - 0.1 * ts, Math.PI / 2, 0, 0, 28); cy(M.cast, 0.06, 0.06, 0.14, tx, ty, tz, Math.PI / 2); tor(M.turboH, 0.115 * ts, 0.05 * ts, tx, ty, tz + 0.12 * ts); cy(M.turboH, 0.11 * ts, 0.11 * ts, 0.07, tx, ty, tz + 0.12 * ts, Math.PI / 2, 0, 0, 30); cy(M.turboH, 0.06 * ts, 0.075 * ts, 0.1, tx, ty, tz + 0.21 * ts, Math.PI / 2, 0, 0, 28);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; box(M.bright, 0.006, 0.045 * ts, 0.02, tx + Math.cos(a) * 0.035 * ts, ty + Math.sin(a) * 0.035 * ts, tz + 0.262 * ts, 0, 0.5, a - Math.PI / 2); } cy(M.bolt, 0.018, 0.018, 0.03, tx, ty, tz + 0.27 * ts, Math.PI / 2, 0, 0, 6); bolts(8, 0.1 * ts, tx, ty, tz + 0.065, 'z', 0.01);
  if (cfg.turbo === 'vgt') { rbox(M.black, 0.1, 0.09, 0.1, 0.015, tx - 0.15, ty + 0.1, tz - 0.06); pipe(M.bright, 0.008, [[tx - 0.15, ty + 0.06, tz - 0.06], [tx - 0.12, ty - 0.02, tz - 0.08]]); } else { cy(M.alu, 0.05, 0.05, 0.07, tx - 0.16, ty + 0.08, tz + 0.02, Math.PI / 2); pipe(M.bright, 0.007, [[tx - 0.16, ty + 0.08, tz - 0.02], [tx - 0.14, ty + 0.04, tz - 0.14]]); }
  // 左側（+X）：進氣歧管、共軌、機油濾清
  P('intake'); rbox(M.alu, 0.13, 0.15, EL - 0.16, 0.05, 0.3, Y + 0.24, E); for (let i = 0; i < 6; i++) { pipe(M.alu, 0.036, [[0.19, Y + 0.23, cyl(i)], [0.27, Y + 0.23, cyl(i)]]); box(M.alu, 0.015, 0.1, 0.1, 0.2, Y + 0.23, cyl(i)); cy(M.bolt, 0.01, 0.01, 0.02, 0.305, Y + 0.32, cyl(i), 0, 0, 0, 6); } pipe(M.alu, 0.055, [[0.31, Y + 0.28, E + 0.36], [0.33, Y + 0.36, E + 0.42], [0.36, Y + 0.38, E + 0.52]]); clamp(M.bright, 0.058, 0.36, Y + 0.38, E + 0.52);
  P('fuelsys'); cy(M.steel, 0.024, 0.024, EL - 0.2, 0.25, Y + 0.08, E, Math.PI / 2); rbox(M.alu, 0.16, 0.2, 0.22, 0.03, 0.32, Y - 0.1, E + 0.28); for (const k of [0.06, -0.06]) cy(M.steel, 0.035, 0.035, 0.1, 0.32, Y + 0.04, E + 0.28 + k); for (let i = 0; i < 6; i++) { cy(M.steel, 0.02, 0.016, 0.12, 0.1, Y + 0.45, cyl(i)); rbox(M.black, 0.035, 0.03, 0.05, 0.006, 0.1, Y + 0.52, cyl(i)); } cy(M.cover, 0.055, 0.055, 0.22, 0.36, Y - 0.14, E + 0.02); cy(M.cover, 0.055, 0.055, 0.22, 0.36, Y - 0.14, E - 0.12); rbox(M.alu, 0.12, 0.06, 0.28, 0.02, 0.34, Y - 0.01, E - 0.05);
  P('pipefuel'); for (let i = 0; i < 6; i++) pipe(M.steel, 0.007, [[0.25, Y + 0.1, cyl(i) + 0.03], [0.24, Y + 0.18, cyl(i) + 0.05], [0.22, Y + 0.4, cyl(i) + 0.04], [0.16, Y + 0.48, cyl(i) + 0.02], [0.11, Y + 0.47, cyl(i)]], 24); pipe(M.steel, 0.009, [[0.32, Y + 0.1, E + 0.34], [0.3, Y + 0.14, E + 0.3], [0.25, Y + 0.09, E + 0.24]]); pipe(M.fuel, 0.012, [[0.36, Y, E - 0.05], [0.38, Y + 0.04, E + 0.1], [0.36, Y - 0.04, E + 0.2]]);
  // 前端：水泵、風扇、皮帶、發電機、空壓機、啟動馬達
  P('cooling'); const fz = E + EL / 2 + 0.22; cy(M.alu, 0.1, 0.12, 0.1, 0, Y + 0.04, E + EL / 2 + 0.09, Math.PI / 2); cy(M.cast, 0.11, 0.11, 0.07, 0, Y + 0.04, fz - 0.06, Math.PI / 2); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; box(M.black, 0.1, 0.24, 0.01, Math.cos(a) * 0.22, Y + 0.04 + Math.sin(a) * 0.22, fz, 0, 0.5, a - Math.PI / 2); } tor(M.black, 0.35, 0.012, 0, Y + 0.04, fz); cy(M.black, 0.08, 0.08, 0.06, 0, Y + 0.04, fz, Math.PI / 2);
  P('accessory'); const bz = E + EL / 2 + 0.1; cy(M.alu, 0.085, 0.085, 0.16, 0.27, Y + 0.12, bz - 0.1, Math.PI / 2); for (let i = 0; i < 8; i++) box(M.black, 0.012, 0.05, 0.1, 0.27 + Math.cos(i / 8 * 6.283) * 0.082, Y + 0.12 + Math.sin(i / 8 * 6.283) * 0.082, bz - 0.1); cy(M.steel, 0.05, 0.05, 0.05, 0.27, Y + 0.12, bz, Math.PI / 2); cy(M.steel, 0.07, 0.07, 0.04, -0.2, Y - 0.04, bz, Math.PI / 2); pipe(M.rubber, 0.016, [[0.27, Y + 0.18, bz], [0.02, Y + 0.16, bz], [-0.2, Y + 0.03, bz], [-0.27, Y - 0.06, bz], [-0.15, Y - 0.24, bz], [0, Y - 0.35, bz], [0.14, Y - 0.22, bz], [0.32, Y + 0.08, bz], [0.27, Y + 0.18, bz]], 60); cy(M.cast, 0.15, 0.15, 0.05, 0, Y - 0.2, bz, Math.PI / 2, 0, 0, 30);
  rbox(M.alu, 0.14, 0.2, 0.2, 0.02, 0.32, Y - 0.12, E - 0.36); for (let i = 0; i < 5; i++) box(M.alu, 0.17, 0.01, 0.22, 0.32, Y - 0.06 + i * 0.03, E - 0.36); cy(M.black, 0.06, 0.06, 0.28, -0.28, Y - 0.26, E - 0.36, Math.PI / 2); cy(M.steel, 0.035, 0.035, 0.14, -0.28, Y - 0.17, E - 0.36, Math.PI / 2);
  // 水箱、中冷器
  P('radiator'); const rw = 0.84, rh = 0.8, rt = cfg.cooling === 'big' ? 0.1 : 0.06, ry = Y + 0.04; box(M.fin, rw, rh, rt, 0, ry, L.rad - 0.12); for (let i = 0; i < 26; i++) box(M.alu, rw, 0.006, rt + 0.012, 0, ry - rh / 2 + (i + 0.5) * rh / 26, L.rad - 0.12); for (const s of [1, -1]) rbox(M.black, 0.07, rh + 0.06, rt + 0.04, 0.02, s * (rw / 2 + 0.03), ry, L.rad - 0.12); box(M.black, rw, 0.05, rt + 0.03, 0, ry + rh / 2 + 0.02, L.rad - 0.12); box(M.black, rw, 0.05, rt + 0.03, 0, ry - rh / 2 - 0.02, L.rad - 0.12); rbox(M.alu, 0.32, 0.14, 0.12, 0.04, -0.3, ry + rh / 2 + 0.14, L.rad - 0.2); cy(M.yellow, 0.035, 0.035, 0.04, -0.3, ry + rh / 2 + 0.23, L.rad - 0.2); tor(M.black, 0.38, 0.02, 0, Y + 0.04, L.rad - 0.2);
  P('intercooler'); box(M.fin, 0.8, 0.5, 0.045, 0, ry + 0.06, L.rad - 0.02); for (let i = 0; i < 40; i++) box(M.alu, 0.006, 0.5, 0.055, -0.4 + (i + 0.5) * 0.02, ry + 0.06, L.rad - 0.02); for (const s of [1, -1]) rbox(M.alu, 0.09, 0.54, 0.07, 0.03, s * 0.44, ry + 0.06, L.rad - 0.02);
  // 空氣濾清器
  P('airfilter'); const af = key === 'us' ? [-0.62, Y + 0.3, E - 0.1] : [-0.72, Y + 0.12, E - 0.75]; cy(cfg.intake === 'cold' ? M.silic : M.cover, 0.17, 0.17, 0.42, ...af, 0, 0, 0, 34); for (const k of [0.16, 0, -0.16]) tor(M.black, 0.172, 0.012, af[0], af[1] + k, af[2], Math.PI / 2); cy(M.black, 0.14, 0.17, 0.06, af[0], af[1] + 0.24, af[2]); if (cfg.intake === 'cold') for (let i = 0; i < 18; i++) box(M.black, 0.02, 0.34, 0.02, af[0] + Math.cos(i / 18 * 6.283) * 0.17, af[1], af[2] + Math.sin(i / 18 * 6.283) * 0.17);
  // 管線
  P('pipeair');
  pipe(M.silic, 0.06, [[af[0] + 0.12, af[1] + 0.1, af[2] + 0.08], [(af[0] + tx) / 2 - 0.05, ty + 0.16, (af[2] + tz) / 2 + 0.2], [tx - 0.02, ty + 0.06, tz + 0.42], [tx, ty, tz + 0.26 * ts]], 36); clamp(M.bright, 0.064, tx, ty, tz + 0.29 * ts);
  pipe(M.alu, 0.048, [[tx - 0.02, ty - 0.14, tz + 0.12], [tx - 0.04, ty - 0.22, tz + 0.3], [-0.52, ry - 0.2, L.rad - 0.4], [-0.52, ry - 0.06, L.rad - 0.1], [-0.46, ry, L.rad - 0.03]], 40); pipe(M.silic, 0.056, [[-0.52, ry - 0.17, L.rad - 0.34], [-0.52, ry - 0.08, L.rad - 0.14]]); clamp(M.bright, 0.06, -0.52, ry - 0.17, L.rad - 0.34); clamp(M.bright, 0.06, -0.52, ry - 0.08, L.rad - 0.14);
  pipe(M.alu, 0.048, [[0.46, ry + 0.16, L.rad - 0.03], [0.52, ry + 0.26, L.rad - 0.14], [0.5, Y + 0.42, L.rad - 0.36], [0.4, Y + 0.4, E + 0.62], [0.36, Y + 0.38, E + 0.52]], 36); pipe(M.silic, 0.056, [[0.5, Y + 0.415, L.rad - 0.34], [0.46, Y + 0.415, L.rad - 0.44]]);
  P('pipewater');
  pipe(M.water, 0.036, [[-0.08, Y + 0.3, E + 0.52], [-0.14, Y + 0.44, E + 0.62], [-0.3, ry + 0.4, L.rad - 0.26], [-0.4, ry + 0.34, L.rad - 0.14]], 30); pipe(M.water, 0.04, [[0.06, Y - 0.04, E + 0.6], [0.2, Y - 0.28, E + 0.68], [0.4, ry - 0.34, L.rad - 0.28], [0.44, ry - 0.34, L.rad - 0.14]], 30); pipe(M.water, 0.018, [[-0.3, ry + 0.5, L.rad - 0.22], [-0.1, Y + 0.52, E + 0.6], [0, Y + 0.3, E + 0.56]], 30); clamp(M.bright, 0.04, -0.38, ry + 0.35, L.rad - 0.17, 0, 0.4); clamp(M.bright, 0.044, 0.43, ry - 0.34, L.rad - 0.17, 0, 0.3); pipe(M.water, 0.018, [[-0.18, Y - 0.06, E + 0.2], [-0.3, Y - 0.08, E - 0.2], [-0.2, Y - 0.06, E - 0.5], [0.1, Y + 0.05, L.gz + 0.3]], 30);
  P('pipeoil');
  pipe(M.braid, 0.012, [[-0.21, Y - 0.1, E + 0.12], [-0.34, Y + 0.02, E + 0.1], [-0.42, ty + 0.14, tz + 0.04], [tx, ty + 0.07, tz]], 24); pipe(M.braid, 0.018, [[tx, ty - 0.06, tz], [-0.4, Y - 0.2, E], [-0.22, Y - 0.34, E - 0.04]], 20); pipe(M.braid, 0.014, [[0.22, Y - 0.2, E - 0.2], [0.32, Y - 0.28, E - 0.2], [0.4, Y - 0.24, E - 0.14]], 20); for (const k of [-0.22, -0.02]) { cy(M.airY, 0.065, 0.065, 0.2, -0.32, Y - 0.34, E + k + 0.34); } rbox(M.alu, 0.14, 0.07, 0.36, 0.02, -0.28, Y - 0.22, E + 0.22);
  P('harness');
  pipe(M.wire, 0.016, [[0.14, Y + 0.45, cyl(0) + 0.1], [0.15, Y + 0.47, E + 0.2], [0.15, Y + 0.46, E - 0.2], [0.14, Y + 0.45, cyl(5)], [0.2, Y + 0.3, E - 0.62], [0.3, Y + 0.05, E - 0.6], [0.34, Y - 0.05, E - 0.5]], 60); for (let i = 0; i < 6; i++) pipe(M.wire, 0.007, [[0.15, Y + 0.465, cyl(i) + 0.04], [0.13, Y + 0.52, cyl(i) + 0.02], [0.1, Y + 0.53, cyl(i)]], 10); rbox(M.alu, 0.06, 0.2, 0.26, 0.012, 0.4, Y + 0.08, E - 0.28); for (let i = 0; i < 6; i++) box(M.alu, 0.075, 0.008, 0.24, 0.4, Y + i * 0.03, E - 0.28); rbox(M.black, 0.05, 0.06, 0.12, 0.01, 0.43, Y - 0.06, E - 0.28); pipe(M.wire, 0.012, [[0.43, Y - 0.06, E - 0.28], [0.42, Y - 0.2, E - 0.5], [0.3, Y - 0.1, L.gz + 0.2], [0.27, Y - 0.05, L.gz]], 24);
  // 排氣
  P('exhaust');
  const mx = -0.78, mz = L.muf; pipe(M.ex, 0.06, [[tx, ty, tz - 0.14 * ts], [tx - 0.02, ty - 0.04, tz - 0.3], [tx - 0.06, ty - 0.2, tz - 0.5], [-0.6, 0.62, (tz + mz) / 2], [mx, 0.6, mz + 0.62], [mx, 0.6, mz + 0.45]], 60); for (let i = 0; i < 6; i++) tor(M.bright, 0.066, 0.01, tx - 0.02 - i * 0.004, ty - 0.02 - i * 0.012, tz - 0.22 - i * 0.02); clamp(M.bolt, 0.068, mx, 0.6, mz + 0.56);
  if (cfg.stacks === 'on') pipe(M.ex, 0.06, [[mx, 0.6, mz - 0.45], [mx, 0.62, mz - 0.6], [-1.0, 0.8, key === 'us' ? -1.1 : -0.7], [-1.08, 1.1, key === 'us' ? -1.25 : -0.7]], 40); else pipe(M.ex, 0.06, [[mx, 0.6, mz - 0.42], [mx, 0.56, mz - 0.6], [mx - 0.1, 0.46, mz - 0.74], [mx - 0.26, 0.42, mz - 0.8]], 30);
  P('muffler'); if (cfg.exhaust === 'std' || !cfg.exhaust) { rbox(M.ex, 0.5, 0.5, 0.86, 0.1, mx - 0.06, 0.6, mz); for (const k of [0.3, 0, -0.3]) rbox(M.steel, 0.515, 0.515, 0.03, 0.1, mx - 0.06, 0.6, mz + k); cy(M.copper, 0.02, 0.02, 0.06, mx - 0.1, 0.88, mz + 0.2); pipe(M.wire, 0.009, [[mx - 0.1, 0.9, mz + 0.2], [mx + 0.15, 0.98, mz + 0.2], [-0.4, 0.95, mz + 0.3]]); } else { cy(M.ex, 0.16, 0.16, 0.8, mx, 0.6, mz, Math.PI / 2, 0, 0, 36); for (const k of [1, -1]) cy(M.ex, 0.065, 0.16, 0.12, mx, 0.6, mz + k * 0.46, k * Math.PI / 2, 0, 0, 30); for (const k of [0.25, -0.25]) tor(M.bright, 0.163, 0.01, mx, 0.6, mz + k); if (cfg.exhaust === 'ti') for (let i = 0; i < 5; i++) tor(M.copper, 0.161, 0.004, mx, 0.6, mz + 0.3 + i * 0.016); }
  for (const k of [0.25, -0.25]) box(M.frame, 0.3, 0.04, 0.05, -0.56, 0.86, mz + k);

  for (const [id, b] of bins) {
    const g = new THREE.Group(); g.name = id; g.userData.part = id;
    for (const [mat, list] of b) { const geo = morphInPlace(cfg.cabStyle, mergeGeometries(list, false)); list.forEach((x) => x.dispose()); geos.push(geo); const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.userData.part = id; g.add(m); }
    parts.set(id, g); root.add(g);
  }
  return { group: root, parts, dispose() { root.removeFromParent(); geos.forEach((g) => g.dispose()); Object.values(M).forEach((m) => m.dispose()); } };
}
