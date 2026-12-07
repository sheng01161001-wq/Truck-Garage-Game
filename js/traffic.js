// 路上的車流：靠右行駛、每個方向兩條車道（跟車、換車道、超車）、路口轉彎、遇紅燈停、事故拋錨
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROADS, DEPOTS, lightState, hasLight } from './world.js';
import { LINES, crossings, hasRoad } from './streets.js';
import { bridgeAt, underBridge } from './elevated.js';
import { rng, clamp } from './util.js';
import { groundAt, hwAt, hwProject, LEN as HW_LEN, TOLL_S, PTS as HW_PTS, CITY_SIZE, REST_FUEL, REST_REPAIR } from './highway.js';

const LANE = 3.5;
const inCityXZ = (x, z) => Math.abs(x) <= CITY_SIZE && Math.abs(z) <= CITY_SIZE;
const COLORS = ['#f2f2f2', '#c9ccd1', '#1c1c1f', '#2b3a55', '#8a1f1f', '#5b6770', '#d9d1c0', '#0f4c5c', '#e8e8e8', '#3d3d3d'];

// off＝離道路中線多遠（右手邊）：內側車道 1.75、外側車道 5.25
const LANES = [1.75, 5.25];
function lanePos(axis, line, dir, s, off = LANE) {
  return axis === 'z' ? { x: line - off * dir, z: s } : { x: s, z: line + off * dir };
}
// v79：隨便挑一段路（兩個路口中間），各縣市自己的街道也算
function randomSpot(r, m = 12) {
  for (let k = 0; k < 20; k++) {
    const L = LINES[Math.floor(r() * LINES.length)], cs = crossings(L.axis, L.at);
    if (cs.length < 2) continue;
    const i = Math.floor(r() * (cs.length - 1)), a = cs[i] + m, b = cs[i + 1] - m;
    if (b > a && L.spans.some(([p, q]) => p <= cs[i] && q >= cs[i + 1])) return { axis: L.axis, line: L.at, a, b };
  }
  return { axis: 'x', line: -80, a: -68, b: 68 };
}
function headingOf(axis, dir) { return axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2); }

let SH = null;
function shared() {
  if (SH) return SH;
  SH = {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0f1820, roughness: 0.05, metalness: 0.3, clearcoat: 1 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }),
    hub: new THREE.MeshStandardMaterial({ color: 0xbfc3c7, metalness: 0.9, roughness: 0.3 }),
    black: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dd, emissiveIntensity: 0.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.2 }),
    wheel: new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18).rotateZ(Math.PI / 2),
    hubG: new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12).rotateZ(Math.PI / 2),
    paints: COLORS.map((c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 })),
    geo: {},
  };
  const g = SH.geo;
  g.sedanBody = new RoundedBoxGeometry(1.8, 0.7, 4.5, 3, 0.2);
  g.sedanCab = new RoundedBoxGeometry(1.62, 0.62, 2.3, 3, 0.22);
  g.suvBody = new RoundedBoxGeometry(1.9, 0.9, 4.7, 3, 0.2);
  g.suvCab = new RoundedBoxGeometry(1.78, 0.75, 2.9, 3, 0.2);
  g.vanBody = new RoundedBoxGeometry(1.95, 1.9, 5.2, 3, 0.25);
  g.vanWin = new THREE.BoxGeometry(1.9, 0.7, 0.05);
  g.lamp = new THREE.BoxGeometry(0.35, 0.14, 0.05);
  // 國道上的小貨車：車頭＋貨箱
  g.lorryCab = new RoundedBoxGeometry(2.2, 2.1, 2.0, 3, 0.15);
  g.lorryBox = new THREE.BoxGeometry(2.3, 2.6, 6.2);
  g.lorryWin = new THREE.BoxGeometry(2.0, 0.8, 0.05);
  SH.box = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.6, metalness: 0.1 });
  // v41：機車（台灣街頭）
  g.scDeck = new RoundedBoxGeometry(0.42, 0.42, 1.5, 2, 0.12); g.scShield = new RoundedBoxGeometry(0.5, 0.8, 0.18, 2, 0.08); g.scSeat = new RoundedBoxGeometry(0.34, 0.14, 0.62, 2, 0.06);
  g.rider = new THREE.CylinderGeometry(0.2, 0.24, 0.68, 10); g.helmet = new THREE.SphereGeometry(0.17, 12, 10); g.legs = new THREE.BoxGeometry(0.34, 0.4, 0.5);
  SH.skin = new THREE.MeshStandardMaterial({ color: 0x31465e, roughness: 0.85 }); SH.helmets = [0xd32f2f, 0xf2f2f2, 0x1565c0, 0xfbc02d, 0x212121].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 1 }));
  // v35：市區公車、國道聯結車
  g.busBody = new RoundedBoxGeometry(2.5, 2.9, 11.6, 3, 0.18);
  g.busWin = new THREE.BoxGeometry(2.54, 1.0, 10.2);
  g.busFront = new THREE.BoxGeometry(2.2, 1.5, 0.05);
  g.busSign = new THREE.BoxGeometry(1.6, 0.28, 0.06);
  g.semiCab = new RoundedBoxGeometry(2.5, 3.0, 2.3, 3, 0.16);
  g.semiRoof = new RoundedBoxGeometry(2.4, 0.6, 2.1, 3, 0.2);
  g.semiWin = new THREE.BoxGeometry(2.2, 1.0, 0.05);
  g.semiBox = new RoundedBoxGeometry(2.55, 2.9, 12.4, 2, 0.05);
  g.semiChassis = new THREE.BoxGeometry(1.0, 0.35, 15.4);
  g.semiGrille = new THREE.BoxGeometry(1.8, 0.9, 0.05);
  SH.busPaint = [0x1f8a4c, 0x1e5fa8, 0xd7a21f, 0xc8352e].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }));
  SH.dark = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.5, metalness: 0.3 });
  SH.sign = new THREE.MeshStandardMaterial({ color: 0x221a00, emissive: 0xffa000, emissiveIntensity: 1.4 });
  SH.trailerPaint = [0xf2f2f0, 0x2b4c7e, 0xb33a2e, 0x6b7d5a, 0x9aa1a8].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.25 }));
  return SH;
}

// ---------- 真實車款模型（Kenney Car Kit，CC0，models/cars/）----------
// 先用方塊車出場，模型載完再換上；載不到（離線）就一直用方塊車。
const MODEL_SETS = {
  sedan: ['sedan', 'sedan-sports', 'hatchback-sports', 'taxi', 'police'],
  suv: ['suv', 'suv-luxury', 'truck'],
  van: ['van', 'ambulance'],
  lorry: ['delivery', 'garbage-truck', 'firetruck'],
};
// 各車種的目標大小（寬、高、長，公尺）：模型是玩具比例，照這個拉成真實比例
const MODEL_SIZE = { sedan: [1.85, 1.5, 4.5], suv: [1.95, 1.8, 4.7], van: [2.0, 2.2, 5.2], lorry: [2.4, 3.3, 8.8] };
const MODEL_CACHE = new Map();   // 檔名 → Promise<{ scene, box }>
let PALETTE = null;              // 每台車都用同一張調色盤貼圖，只留一份
function loadModel(name) {
  if (!MODEL_CACHE.has(name)) {
    MODEL_CACHE.set(name, import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().loadAsync(`models/cars/${name}.glb`)).then((gl) => {
      const scene = gl.scene;
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material;
        if (m.map) {
          if (!PALETTE) {
            // 調色盤貼圖：用最近點取樣，色塊邊緣才不會糊
            PALETTE = m.map; PALETTE.magFilter = THREE.NearestFilter; PALETTE.minFilter = THREE.NearestFilter; PALETTE.generateMipmaps = false; PALETTE.needsUpdate = true;
          } else if (m.map !== PALETTE) { m.map.dispose(); m.map = PALETTE; }
        }
      });
      return { scene, box: new THREE.Box3().setFromObject(scene) };
    }));
  }
  return MODEL_CACHE.get(name);
}
// 真實質感：模型原本是卡通調色盤，用顯示卡依顏色分辨「烤漆／車窗／其他」——
// 烤漆換成真實車色（白、銀、黑、深藍…）並加亮光清漆；車窗變深色玻璃；輪胎、飾條變霧面。
// 警車、計程車、救護車、消防車、垃圾車保留原本塗裝，只換質感。
const SPECIAL = new Set(['police', 'taxi', 'ambulance', 'firetruck', 'garbage-truck']);
const CAR_MATS = new Map();   // 'special' 或 顏色編號 → 材質
function carMaterial(colorIdx, special) {
  const key = special ? 'special' : colorIdx % COLORS.length;
  if (CAR_MATS.has(key)) return CAR_MATS.get(key);
  const m = new THREE.MeshPhysicalMaterial({ map: PALETTE, roughness: 0.8, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06 });
  const uPaint = { value: new THREE.Color(special ? '#ffffff' : COLORS[key]) }, uRecolor = { value: special ? 0 : 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = uPaint; sh.uniforms.uRecolor = uRecolor;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform vec3 uPaint;
uniform float uRecolor;
float gBody = 0.0;
float gGlass = 0.0;
void main() {`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 tc = diffuseColor.rgb;
          float mx = max(tc.r, max(tc.g, tc.b)), mn = min(tc.r, min(tc.g, tc.b));
          // 車窗：偏藍的灰（r≈g、b 稍大、不亮）
          gGlass = step(abs(tc.r - tc.g), 0.02) * step(tc.r * 1.25, tc.b) * step(tc.b - tc.r, 0.15) * step(mx, 0.35);
          // 烤漆：顏色鮮艷的地方
          gBody = step(0.18, mx - mn) * (1.0 - gGlass);
          float shade = clamp(mx / 0.65, 0.55, 1.25);
          diffuseColor.rgb = mix(tc, uPaint * shade, gBody * uRecolor);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.016, 0.022), gGlass);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor = mix(roughnessFactor, 0.3, gBody);
 roughnessFactor = mix(roughnessFactor, 0.05, gGlass);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
 metalnessFactor = mix(metalnessFactor, 0.45, gBody * uRecolor);
 metalnessFactor = mix(metalnessFactor, 0.1, gGlass);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
 material.clearcoat *= max(gBody, gGlass);`);
  };
  m.customProgramCacheKey = () => 'kenney-car-v1';
  CAR_MATS.set(key, m);
  return m;
}

function upgradeCar(g, type, pick, keep, colorIdx) {
  const list = MODEL_SETS[type];
  if (!list) return;
  const name = list[pick % list.length];
  loadModel(name).then(({ scene, box }) => {
    const [W, H, L] = MODEL_SIZE[type];
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const sx = W / size.x, sy = H / size.y, sz = L / size.z;
    const m = scene.clone(true);
    m.scale.set(sx, sy, sz);
    const mat = carMaterial(colorIdx, SPECIAL.has(name));
    m.traverse((o) => { if (o.isMesh) o.material = mat; });
    // 底部貼地、左右前後置中（跟碰撞長度 len 對齊）
    m.position.set(-c.x * sx, -box.min.y * sy, -c.z * sz);
    // 拿掉方塊車（車燈留著，晚上才會亮），車燈高度改成新車身的高度
    for (const ch of [...g.children]) if (!keep.has(ch)) g.remove(ch);
    for (const lamp of keep) lamp.position.y = H * (type === 'lorry' ? 0.3 : 0.4);
    g.add(m);
    g.userData.model = name;
  }).catch((e) => console.warn('車輛模型載入失敗，繼續用方塊車：', name, e));
}

export function makeCar(type, colorIdx, pick = colorIdx, upgrade = true) {
  const s = shared(), g = new THREE.Group(), paint = s.paints[colorIdx % s.paints.length];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  let len = 4.5, axles = null;
  if (type === 'scooter') { // v41：機車＋騎士
    len = 1.9; axles = [0.68, -0.68];
    add(s.geo.scDeck, paint, 0, 0.45, 0); add(s.geo.scShield, paint, 0, 0.78, 0.62); add(s.geo.scSeat, s.dark || paint, 0, 0.78, -0.25);
    add(s.geo.legs, s.skin, 0, 0.88, 0.05); add(s.geo.rider, s.skin, 0, 1.3, -0.12); add(s.geo.helmet, s.helmets[colorIdx % s.helmets.length], 0, 1.78, -0.08);
  } else if (type === 'bus') {
    len = 11.6; const bp = s.busPaint[colorIdx % s.busPaint.length];
    add(s.geo.busBody, bp, 0, 1.75, 0); add(s.geo.busWin, s.glass, 0, 2.35, -0.4);
    add(s.geo.busFront, s.glass, 0, 2.15, 5.81); add(s.geo.busSign, s.sign, 0, 3.0, 5.82);
    axles = [3.9, -3.4];
  } else if (type === 'semi') {
    len = 16.2; const cp = paint, tp = s.trailerPaint[colorIdx % s.trailerPaint.length];
    add(s.geo.semiCab, cp, 0, 2.15, 6.85); add(s.geo.semiRoof, cp, 0, 3.85, 6.75); add(s.geo.semiWin, s.glass, 0, 2.85, 8.01);
    add(s.geo.semiGrille, s.dark, 0, 1.55, 8.01); add(s.geo.semiChassis, s.dark, 0, 0.75, 0.2);
    add(s.geo.semiBox, tp, 0, 2.85, -1.6);
    axles = [7.2, 4.6, 3.3, -5.2, -6.5, -7.8];
  } else if (type === 'sedan') { add(s.geo.sedanBody, paint, 0, 0.68, 0); add(s.geo.sedanCab, s.glass, 0, 1.28, -0.25); }
  else if (type === 'suv') { add(s.geo.suvBody, paint, 0, 0.82, 0); add(s.geo.suvCab, s.glass, 0, 1.6, -0.3); len = 4.7; }
  else if (type === 'lorry') {
    len = 8.8;
    add(s.geo.lorryCab, paint, 0, 1.55, 3.3); add(s.geo.lorryWin, s.glass, 0, 2.05, 4.31);
    add(s.geo.lorryBox, s.box, 0, 2.05, -1.0);
  }
  else { add(s.geo.vanBody, paint, 0, 1.25, 0); add(s.geo.vanWin, s.glass, 0, 1.75, 2.58); len = 5.2; }
  const keep = new Set();
  const big = type === 'lorry' || type === 'bus' || type === 'semi';
  const ws = big ? 1.6 : type === 'scooter' ? 0.75 : 1; // 大車輪子大一點、機車小一點
  for (const sx of type === 'scooter' ? [0] : [1, -1]) {
    for (const z of axles || [len / 2 - 0.9, -(len / 2 - 0.9)]) {
      const w = add(s.wheel, s.tire, sx * (big ? 1.05 : 0.82), 0.33 * ws, z); w.scale.set(1, ws, ws);
      const hb = add(s.hubG, s.hub, sx * (big ? 1.06 : 0.83), 0.33 * ws, z); hb.scale.set(1, ws, ws);
    }
    const front = type === 'semi' ? 8.03 : type === 'scooter' ? 0.72 : len / 2 + 0.01;
    keep.add(add(s.geo.lamp, s.head, sx * (big ? 0.85 : 0.6), type === 'van' || big ? 0.95 : 0.8, front));
    keep.add(add(s.geo.lamp, s.tail, sx * (big ? 1.0 : 0.62), type === 'van' || big ? 1.0 : 0.85, -len / 2 - 0.01));
  }
  if (upgrade) upgradeCar(g, type, pick, keep, colorIdx);
  return { g, len };
}

export function createTraffic(scene, count = 16, hwCount = 4) {
  const r = rng(555);
  const cars = [];
  const types = ['sedan', 'sedan', 'suv', 'van'];
  for (let i = 0; i < count; i++) {
    // v35：每 7 台有一台公車
    const { g, len } = makeCar(i % 7 === 6 ? 'bus' : i % 5 === 2 ? 'scooter' : types[i % types.length], Math.floor(r() * COLORS.length));
    scene.add(g);
    // 起點：兩個路口之間
    const { axis, line, a, b } = randomSpot(r), dir = r() < 0.5 ? 1 : -1;
    const lane = len < 3 ? 1 : r() < 0.5 ? 0 : 1; // 機車騎外側車道
    cars.push({ g, len, axis, line, dir, s: a + r() * (b - a), v: 8, vmax: len < 3 ? 11 + r() * 3 : 10 + r() * 4, turn: null, stall: 0, lane, lo: LANES[lane], laneCD: 0, yaw: 0 });
  }
  // 國道上的車（往西開回市區、往東開到林場前面迴轉）
  const hwCars = [];
  for (let i = 0; i < hwCount; i++) {
    // v35：國道上有聯結車、小貨車、一般車
    const { g, len } = makeCar(i % 4 === 0 ? 'semi' : i % 4 === 2 ? 'lorry' : types[(i + 1) % types.length], Math.floor(r() * COLORS.length));
    g.rotation.order = 'YXZ'; scene.add(g);
    const dir = i % 2 ? 1 : -1;
    const hl = len > 8 ? 1 : r() < 0.5 ? 0 : 1; // 大車走外側
    hwCars.push({ g, len, dir, s: 200 + r() * (HW_LEN - 350), v: 12, vmax: len > 8 ? 12 + r() * 2 : 15 + r() * 5, hw: true, ut: null, stall: 0, o: dir * LANES[hl], hl, laneCD: 0, rest: null });
  }
  let ALL = cars.concat(hwCars);
  const managedFleet = new Map();
  const allCars = () => ALL;
  const UT_S = HW_LEN - 92, UT_R = 3.5; // 林場前面迴轉
  // 卡在原地太久（例如卡車停在路中間擋住）：換到離卡車很遠的地方
  const STALL_MAX = 25;
  function respawnFar(c, me) {
    for (let k = 0; k < 30; k++) {
      let p;
      if (c.hw) { const s = 120 + r() * (UT_S - 150), d = r() < 0.5 ? 1 : -1; p = hwAt(s, d * 3.5); if (far(p, me)) { Object.assign(c, { s, dir: d, ut: null, v: 0, stall: 0, o: d * LANES[1], hl: 1, rest: null, crashT: 0 }); return true; } }
      else {
        const sp = randomSpot(r, 14), axis = sp.axis, line = sp.line, dir = r() < 0.5 ? 1 : -1;
        const s = sp.a + r() * (sp.b - sp.a), lane = r() < 0.5 ? 0 : 1; p = lanePos(axis, line, dir, s, LANES[lane]);
        if (far(p, me)) { Object.assign(c, { axis, line, dir, s, turn: null, passed: null, v: 0, stall: 0, lane, lo: LANES[lane], plan: null, crashT: 0 }); return true; }
      }
    }
    c.stall = 0; return false;
  }
  function far(p, me) {
    if (Math.hypot(p.x - me.x, p.z - me.z) < 140) return false;
    return !allCars().some((o) => Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 15);
  }

  function nextCross(c) {
    // 前方下一個路口
    let best = null;
    for (const rr of crossings(c.axis, c.line)) if ((rr - c.s) * c.dir > -0.01 && (best === null || Math.abs(rr - c.s) < Math.abs(best - c.s))) best = rr;
    return best;
  }

  // 右轉？（靠右行駛：右轉走外側車道、左轉走內側車道）
  const isRight = (c, nd) => (c.axis === 'z' ? nd === -c.dir : nd === c.dir);
  // 到路口前先決定要直走還是轉彎，才來得及換到對的車道
  function chooseTurn(c, cross) {
    const lastX = ROADS[ROADS.length - 1];
    if (c.axis === 'x' && c.line === -80 && c.dir > 0 && cross === lastX) return { straight: true }; // 最東邊的路口：直走上國道（出城只有這條路）
    if (c.axis === 'z' ? underBridge(c.line, cross) : underBridge(cross, c.line)) return { straight: true }; // v62：橋上和橋下的車都直走
    const opts = [];
    if (hasRoad(c.axis, c.line, cross + c.dir * 10) && crossings(c.axis, c.line).some((k) => (k - cross) * c.dir > 1)) opts.push({ straight: true }); // v79：路有接下去、前面還有路口才直走
    if (c.axis === 'x' && c.line === -80 && c.dir > 0 && cross >= lastX - 160) opts.push({ straight: true }, { straight: true });
    const pa = c.axis === 'z' ? 'x' : 'z';
    for (const nd of [1, -1]) if (hasRoad(pa, cross, c.line + nd * 10) && crossings(pa, cross).some((k) => (k - c.line) * nd > 1)) opts.push({ nd });
    if (!opts.length) for (const nd of [1, -1]) if (hasRoad(pa, cross, c.line + nd * 10)) return { nd }; // v79：沒路口可選時至少轉進有路的那邊
    return opts[Math.floor(r() * opts.length)] || { straight: true };
  }
  function startTurn(c, cross, o) {
    c.plan = null;
    if (!o || o.straight) { c.passed = cross; return; }
    const naxis = c.axis === 'z' ? 'x' : 'z', nline = cross, nd = o.nd, lane = isRight(c, nd) ? 1 : 0, offB = LANES[lane];
    const p0 = lanePos(c.axis, c.line, c.dir, cross - c.dir * 7, c.lo);
    const p2 = lanePos(naxis, nline, nd, c.line + nd * 7, offB);
    const p1 = c.axis === 'z' ? { x: c.line - c.lo * c.dir, z: nline + offB * nd } : { x: nline - offB * nd, z: c.line + c.lo * c.dir };
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z) + Math.hypot(p2.x - p1.x, p2.z - p1.z);
    c.turn = { p0, p1, p2, t: 0, len: len * 0.8, naxis, nline, nd, ns: c.line + nd * 7, lane };
  }
  // ---- 換車道 ----
  const sameRoad = (a, b) => !b.turn && !b.hw && b.axis === a.axis && b.line === a.line && b.dir === a.dir;
  function leaderOf(c) {
    let best = null, bd = 32;
    for (const o of cars) {
      if (o === c || o.fly || !sameRoad(c, o) || Math.abs(o.lo - c.lo) > 1.8) continue;
      const ds = (o.s - c.s) * c.dir;
      if (ds > 0 && ds < bd) { bd = ds; best = o; }
    }
    return best;
  }
  function laneFree(c, lane, rigPts) {
    const off = LANES[lane];
    for (const o of cars) {
      if (o === c || o.fly || !sameRoad(c, o)) continue;
      if (Math.abs(o.lo - off) > 2.2 && Math.abs(LANES[o.lane] - off) > 0.1) continue;
      const ds = (o.s - c.s) * c.dir;
      if (ds > -12 && ds < 22) return false;
    }
    for (const p of rigPts) { // 玩家的卡車
      if (Math.abs((p.y ?? 0) - c.g.position.y) > 2.5) continue;
      const lat = c.axis === 'z' ? (c.line - p.x) * c.dir : (p.z - c.line) * c.dir, ds = ((c.axis === 'z' ? p.z : p.x) - c.s) * c.dir;
      if (Math.abs(lat - off) < 3 && ds > -16 && ds < 26) return false;
    }
    return true;
  }
  function laneLogic(c, dist, carFree, redStop, rigPts, dt) {
    const other = 1 - c.lane;
    const needed = c.plan && c.plan.o && !c.plan.o.straight ? (isRight(c, c.plan.o.nd) ? 1 : 0) : null;
    let want = null;
    if (needed !== null && needed !== c.lane) { if (dist > 14) want = needed; }
    else if (dist > 35 && carFree < 24 && !redStop) {
      const lead = leaderOf(c); // 前面的車太慢（或拋錨）、或是卡車停在車道上：從旁邊車道繞過去
      const stuck = carFree < 15 && c.v < 1.5 && (!lead || lead.v < 0.5); // 前面整個停住（拋錨、卡車停在路上）：就算等一下要轉彎也先繞過去
      if (((lead && lead.v < c.vmax * 0.6) || stuck) && (needed === null || needed === other || stuck)) want = other;
    } else if (c.lane === 0 && needed !== 0 && dist > 40 && carFree > 45 && r() < dt * 0.3) want = 1; // 超完車回外側
    if (want !== null && laneFree(c, want, rigPts)) { c.lane = want; c.laneCD = 3; }
  }
  // ---- 事故／拋錨：車停在原地閃故障燈，後面的車換車道繞過去 ----
  const hazMat = new THREE.MeshStandardMaterial({ color: 0x552200, emissive: 0xff8c00, emissiveIntensity: 0 });
  const hazG = new THREE.BoxGeometry(0.22, 0.14, 0.06);
  function setHazard(c, on, t) {
    if (on && (!c.hazard || !c.hazard.parent)) {
      c.hazard = new THREE.Group();
      for (const x of [-0.85, 0.85]) for (const z of [1, -1]) { const m = new THREE.Mesh(hazG, hazMat); m.position.set(x, 0.85, z * (c.len / 2 + 0.03)); c.hazard.add(m); }
      c.g.add(c.hazard);
    }
    if (c.hazard) c.hazard.visible = on && (t % 0.8) < 0.4;
  }
  // 警告三角架＋三角錐（同一時間只有一個隨機事故現場）
  const scenery = new THREE.Group(); scenery.visible = false; scene.add(scenery);
  {
    const red = new THREE.MeshStandardMaterial({ color: 0xd32f2f, emissive: 0x550000, roughness: 0.5 }), white = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.5 });
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.8, 3), red); tri.position.set(0, 0.4, -12); tri.rotation.y = Math.PI / 2; scenery.add(tri);
    for (let k = 0; k < 3; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 12), k % 2 ? white : red); cone.position.set(-0.6 + k * 0.6, 0.38, -5.5 - k * 1.6); scenery.add(cone);
    }
  }
  let incT = 50 + r() * 40, incCar = null;
  // v77：被卡車撞到的車會被撞飛（不再停在路上擋路），落地滑一下，幾秒後換到遠處重新上路
  function launch(car, fromX, fromZ, tvx, tvz) {
    if (!car || car.fly || !(cars.includes(car) || hwCars.includes(car))) return false;
    const p = car.g.position, dx = p.x - fromX, dz = p.z - fromZ, d = Math.hypot(dx, dz) || 1, sp = Math.hypot(tvx, tvz);
    const k = car.len > 9 ? 0.45 : car.len < 3 ? 1.3 : 1; // 公車、大車比較重；機車飛比較遠
    car.fly = { vx: (tvx * 0.9 + (dx / d) * (3 + sp * 0.35)) * k, vz: (tvz * 0.9 + (dz / d) * (3 + sp * 0.35)) * k, vy: Math.min(11, 3 + sp * 0.4) * k,
      wx: (r() - 0.5) * 7 * k, wz: (r() - 0.5) * 7 * k, wy: (r() - 0.5) * 5 * k, ground: p.y, t: 0, bounce: 0, down: false };
    car.v = 0; car.crashT = 0; setHazard(car, false, 0);
    return true;
  }
  function flyStep(c, dt, me) {
    const F = c.fly, p = c.g.position, R = c.g.rotation; F.t += dt;
    if (!F.down) {
      F.vy -= 9.81 * dt; p.x += F.vx * dt; p.y += F.vy * dt; p.z += F.vz * dt; R.x += F.wx * dt; R.z += F.wz * dt; R.y += F.wy * dt;
      const gy = groundAt(p.x, p.z, F.ground, 3); // 掉出橋外就落到下面的地上
      if (p.y <= gy && F.vy < 0) {
        p.y = gy;
        if (F.bounce < 1 && F.vy < -4) { F.bounce++; F.vy *= -0.3; F.vx *= 0.5; F.vz *= 0.5; F.wx *= 0.4; F.wz *= 0.4; F.wy *= 0.4; }
        else { F.down = true; R.x = 0; R.z = 0; }
      }
    } else { const f = Math.exp(-3 * dt); F.vx *= f; F.vz *= f; p.x += F.vx * dt; p.z += F.vz * dt; }
    if (F.t > 6) { c.g.visible = false; if (respawnFar(c, me)) { c.fly = null; c.g.visible = true; R.set(0, R.y, 0); } } // 找不到地方就先藏著，下一格再找
  }
  function crash(car, secs = 25) {
    if (!car || !(cars.includes(car) || hwCars.includes(car))) return;
    car.crashT = Math.max(car.crashT || 0, secs); car.v = 0;
  }
  function randomIncident(dt, rigPts) {
    if (incCar && incCar.crashT > 0) {
      const p = incCar.g.position, h = incCar.g.rotation.y;
      scenery.position.set(p.x, p.y, p.z); scenery.rotation.y = h; scenery.visible = true;
      return;
    }
    scenery.visible = false; incCar = null;
    incT -= dt; if (incT > 0) return;
    incT = 70 + r() * 60;
    const me = rigPts[0];
    const cand = cars.filter((c) => !c.turn && !c.fly && !(c.crashT > 0) && (() => {
      const cr = nextCross(c), d = cr === null ? 99 : (cr - c.s) * c.dir, pr = crossings(c.axis, c.line).filter((k) => (c.s - k) * c.dir > 0), back = pr.length ? Math.min(...pr.map((k) => Math.abs(c.s - k))) : 99; // 離上一個路口多遠
      const dm = Math.hypot(c.g.position.x - me.x, c.g.position.z - me.z);
      return d > 40 && back > 30 && dm > 110 && dm < 420;
    })());
    if (!cand.length) return;
    incCar = cand[Math.floor(r() * cand.length)];
    crash(incCar, 75);
  }

  // 卡車（玩家）位置點：用來讓車子停下來、也用來算碰撞
  function obstacleAhead(c, pos, fwd, rigPts) {
    let d = Infinity; const cy = c.g.position.y;
    for (const p of rigPts) {
      if (Math.abs((p.y ?? 0) - cy) > 2.5) continue; // 橋上橋下不用讓
      const dx = p.x - pos.x, dz = p.z - pos.z, f = dx * fwd.x + dz * fwd.z, l = Math.abs(dx * fwd.z - dz * fwd.x);
      if (f > 0 && f < 30 && l < 3.0) d = Math.min(d, f - c.len / 2 - 3.5);
    }
    for (const o of allCars()) {
      if (o === c || o.fly) continue;
      const op = o.g.position, dx = op.x - pos.x, dz = op.z - pos.z, f = dx * fwd.x + dz * fwd.z, l = Math.abs(dx * fwd.z - dz * fwd.x);
      if (Math.abs(op.y - cy) < 2.5 && f > 0 && f < 30 && l < 1.8) d = Math.min(d, f - (c.len + o.len) / 2 - 2.5);
    }
    // 一般車流也會把玩家公司派遣中的聯結車視為前方障礙，避免直接穿車。
    for (const item of managedFleet.values()) {
      if (!item.g.visible) continue;
      const op=item.g.position, dx=op.x-pos.x, dz=op.z-pos.z, f=dx*fwd.x+dz*fwd.z, l=Math.abs(dx*fwd.z-dz*fwd.x);
      if(Math.abs(op.y-cy)<2.5&&f>0&&f<34&&l<2.7)d=Math.min(d,f-(c.len+8.5)/2-2.8);
    }
    return d;
  }

  function update(dt, t, rigPts, night) {
    ALL = cars.concat(hwCars);
    const toHw = [], toCity = [];
    randomIncident(dt, rigPts);
    for (const c of cars) {
      if (c.fly) { flyStep(c, dt, rigPts[0]); continue; }
      if (c.lo === undefined) { c.lane = c.lane ?? 1; c.lo = LANES[c.lane]; }
      c.laneCD = Math.max(0, (c.laneCD || 0) - dt);
      let pos, h;
      if (c.turn) {
        const T = c.turn, u = T.t, a = 1 - u;
        pos = { x: a * a * T.p0.x + 2 * a * u * T.p1.x + u * u * T.p2.x, z: a * a * T.p0.z + 2 * a * u * T.p1.z + u * u * T.p2.z };
        const dx = 2 * a * (T.p1.x - T.p0.x) + 2 * u * (T.p2.x - T.p1.x), dz = 2 * a * (T.p1.z - T.p0.z) + 2 * u * (T.p2.z - T.p1.z);
        h = Math.atan2(dx, dz);
      } else { pos = lanePos(c.axis, c.line, c.dir, c.s, c.lo); h = headingOf(c.axis, c.dir) - (c.yaw || 0); }
      const fwd = { x: Math.sin(h), z: Math.cos(h) };
      let free = obstacleAhead(c, pos, fwd, rigPts);
      const carFree = free;
      let target = c.turn ? 6 : c.vmax;
      if (!c.turn) {
        const cross = nextCross(c);
        let dist = Infinity, redStop = false;
        if (cross !== null) {
          dist = (cross - c.s) * c.dir;
          const over = c.axis === 'z' && underBridge(c.line, cross); // 在橋上：下面的紅綠燈不關它的事
          if (!over && (hasLight(cross, c.line) || hasLight(c.line, cross))) {
            const st = lightState(t, c.axis);
            const stopAt = dist - 10;
            if ((st === 'r' || (st === 'y' && stopAt > 4)) && stopAt > -1) { free = Math.min(free, stopAt); redStop = true; }
          }
          if (dist < 75 && c.passed !== cross && (!c.plan || c.plan.cross !== cross)) c.plan = { cross, o: chooseTurn(c, cross) };
          if (dist < 18 && !over) target = Math.min(target, 8);
          if (dist <= 7 && c.passed !== cross && !(c.crashT > 0)) startTurn(c, cross, c.plan && c.plan.cross === cross ? c.plan.o : chooseTurn(c, cross));
        }
        if (!c.turn && !(c.crashT > 0) && c.laneCD <= 0) laneLogic(c, dist, carFree, redStop, rigPts, dt);
        // 換車道：慢慢往旁邊移，車頭跟著偏一點
        const k = Math.max(0.4, Math.min(1, c.v / 3)), step = clamp(LANES[c.lane] - c.lo, -1.5 * dt * k, 1.5 * dt * k); // 停著也能慢慢切出去（繞過停在路上的東西）
        c.lo += step; c.yaw = Math.atan2(step / Math.max(dt, 1e-3), Math.max(c.v, 1)) * 0.8;
      }
      // 跟車：保持大約 1.3 秒的車距，不會一直貼著前車
      const brakeV = free < 0 ? 0 : Math.min(Math.sqrt(2 * 5 * Math.max(0, free)), 1.5 + free / 1.3);
      target = Math.min(target, brakeV);
      if (c.crashT > 0) { target = 0; c.crashT -= dt; if (c.crashT <= 0) c.crashT = 0; }
      setHazard(c, c.crashT > 0, t);
      c.v += Math.max(-8 * dt, Math.min(2.5 * dt, target - c.v));
      if (c.v < 0) c.v = 0;
      c.stall = c.v < 0.2 && !(c.crashT > 0) ? c.stall + dt : 0;
      if (c.stall > STALL_MAX) { respawnFar(c, rigPts[0]); continue; }
      if (c.turn) {
        c.turn.t += (c.v * dt) / c.turn.len;
        if (c.turn.t >= 1) { const T = c.turn; c.axis = T.naxis; c.line = T.nline; c.dir = T.nd; c.s = T.ns; c.passed = null; c.turn = null; c.lane = T.lane; c.lo = LANES[T.lane]; c.yaw = 0; c.laneCD = 2; }
      } else {
        c.s += c.v * c.dir * dt;
        // 跑出地圖就換到別條路
        if (c.axis === 'x' && c.line === -80 && c.dir > 0 && c.s > CITY_SIZE) toHw.push(c); // 往東開上國道
        else if (Math.abs(c.s) > CITY_SIZE) { c.dir = -c.dir; c.s = Math.sign(c.s) * (CITY_SIZE - 1); }
      }
      const bd = c.turn ? null : bridgeAt(c.axis, c.line, c.s); // v62：有橋的路就開上橋
      c.g.rotation.order = 'YXZ'; c.g.position.set(pos.x, bd ? bd.y : 0, pos.z); c.g.rotation.set(bd ? -Math.atan(bd.grade * c.dir) : 0, h, 0);
    }
    // 國道上的車：往西開到市區就變回市區的車；往東開到林場前面迴轉
    const place = (c) => {
      if (c.ut !== null) {
        const th = c.ut, Q = hwAt(UT_S + UT_R * Math.sin(th), UT_R * Math.cos(th));
        const fx = Math.sin(Q.hd), fz = Math.cos(Q.hd), rx = -fz, rz = fx;
        const dx = fx * Math.cos(th) - rx * Math.sin(th), dz = fz * Math.cos(th) - rz * Math.sin(th);
        return { x: Q.x, y: Q.y, z: Q.z, h: Math.atan2(dx, dz), grade: 0 };
      }
      const Q = hwAt(c.s, c.o ?? c.dir * 3.5);
      return { x: Q.x, y: Q.y, z: Q.z, h: c.dir > 0 ? Q.hd : Q.hd + Math.PI, grade: Q.grade * c.dir };
    };
    // 休息站：有些車會開進去加油／修車，停一下再開回主線
    const REST_STOP = { 1: { zone: REST_FUEL, o: 16.75, s: 132 }, [-1]: { zone: REST_REPAIR, o: -14.5, s: 136 } };
    // 國道的車道：平常兩線（大車走外側、超車走內側）；收費站附近和迴轉前只有一線
    const hwBase = (c) => {
      if (c.s < 100) return c.dir * 3.5;
      if (c.dir > 0 && c.s > UT_S - 60) return 3.5;
      return c.dir * LANES[c.hl ?? 1];
    };
    const restPlan = (c) => {
      const R = REST_STOP[c.dir], before = (R.s - c.s) * c.dir;
      if (c.rest === null && before > 60 && before < 110) c.rest = r() < 0.35 ? { t: 0, done: false } : false;
      if (!c.rest) { if (before < -40) c.rest = null; return hwBase(c); }
      if (c.rest.done) { if (before < -40) c.rest = null; return before < -15 ? hwBase(c) : R.o; }
      return before < 57 ? R.o : hwBase(c);
    };
    const hwLeader = (c) => {
      let best = null, bd = 36;
      for (const o of hwCars) { if (o === c || o.fly || o.dir !== c.dir || o.ut !== null || Math.abs((o.o ?? 0) - c.o) > 1.8) continue; const ds = (o.s - c.s) * c.dir; if (ds > 0 && ds < bd) { bd = ds; best = o; } }
      return best;
    };
    const hwFree = (c, lane) => {
      const off = c.dir * LANES[lane];
      for (const o of hwCars) { if (o === c || o.fly || o.dir !== c.dir || o.ut !== null) continue; if (Math.abs((o.o ?? 0) - off) > 2.2) continue; const ds = (o.s - c.s) * c.dir; if (ds > -15 && ds < 25) return false; }
      for (const p of rigPts) { if (inCityXZ(p.x, p.z)) continue; const q = hwProject(p.x, p.z); if (Math.abs(q.o - off) < 3 && (q.s - c.s) * c.dir > -18 && (q.s - c.s) * c.dir < 28) return false; }
      return true;
    };
    for (const c of hwCars) {
      if (c.fly) { flyStep(c, dt, rigPts[0]); continue; }
      const P = place(c);
      const pos = { x: P.x, z: P.z }, fwd = { x: Math.sin(P.h), z: Math.cos(P.h) };
      let free = obstacleAhead(c, pos, fwd, rigPts);
      let target = c.ut !== null ? 3 : c.s > 110 ? c.vmax * 0.75 : c.vmax;
      if (c.ut === null && Math.abs(c.s - TOLL_S) < 40) target = Math.abs(c.o ?? 3.5) < 7 ? 9 : 4.5; // ETC 車道 30 公里通過
      let wantO = hwBase(c);
      c.laneCD = Math.max(0, (c.laneCD || 0) - dt);
      if (c.ut === null && !c.rest && !(c.crashT > 0) && c.s > 110 && c.s < UT_S - 80 && c.laneCD <= 0) {
        const lead = hwLeader(c), other = 1 - (c.hl ?? 1);
        if (((lead && lead.v < c.vmax * 0.8) || (!lead && free < 15 && c.v < 1.5)) && hwFree(c, other)) { c.hl = other; c.laneCD = 4; } // 超車（或繞過停在路上的卡車）
        else if ((c.hl ?? 1) === 0 && !lead && hwFree(c, 1) && r() < dt * 0.25) { c.hl = 1; c.laneCD = 4; } // 超完回外側
      }
      if (c.ut === null) {
        wantO = restPlan(c);
        const R = REST_STOP[c.dir];
        if (c.rest && !c.rest.done) {
          const left = (R.s - c.s) * c.dir;
          target = Math.min(target, Math.max(0, Math.sqrt(2 * 1.2 * Math.max(0, left))), 7);
          if (left < 0.6) { target = 0; c.rest.t += dt; c.stall = 0; if (c.rest.t > 7) c.rest.done = true; }
        } else if (c.rest && c.rest.done) target = Math.min(target, 7);
      }
      if (c.o === undefined) c.o = c.dir * 3.5;
      const ko = c.laneCD > 0 ? Math.max(0.4, Math.min(1, c.v / 4)) : Math.min(1, c.v / 4); // 剛決定換車道：停著也能切出去
      c.o += clamp(wantO - c.o, -2.2 * dt * ko, 2.2 * dt * ko);
      if (c.ut === null && c.dir > 0 && c.s > UT_S - 30) target = Math.min(target, 5);
      const brakeV = free < 0 ? 0 : Math.min(Math.sqrt(2 * 5 * Math.max(0, free)), 1.5 + free / 1.3);
      target = Math.min(target, brakeV);
      if (c.crashT > 0) { target = 0; c.crashT = Math.max(0, c.crashT - dt); }
      setHazard(c, c.crashT > 0, t);
      c.v += Math.max(-8 * dt, Math.min(2.5 * dt, target - c.v));
      if (c.v < 0) c.v = 0;
      c.stall = c.v < 0.2 && !(c.rest && !c.rest.done) && !(c.crashT > 0) ? c.stall + dt : 0;
      if (c.stall > STALL_MAX) respawnFar(c, rigPts[0]);
      if (c.ut !== null) {
        c.ut += (c.v * dt) / UT_R;
        if (c.ut >= Math.PI) { c.ut = null; c.dir = -1; c.s = UT_S; c.o = -3.5; c.rest = null; c.hl = c.len > 8 ? 1 : (r() < 0.5 ? 0 : 1); }
      } else {
        c.s += c.v * c.dir * dt;
        if (c.dir > 0 && c.s >= UT_S) { c.s = UT_S; c.ut = 0; }
        if (c.dir < 0 && c.s < 0) toCity.push(c);
      }
      const Q = place(c);
      // 換車道時車頭跟著偏一點
      let h = Q.h;
      if (c.ut === null) { const dx = Q.x - c.g.position.x, dz = Q.z - c.g.position.z; if (dx * dx + dz * dz > 1e-4 && dx * dx + dz * dz < 4) h = Math.atan2(dx, dz); }
      c.g.position.set(Q.x, Q.y, Q.z);
      c.g.rotation.set(-Math.atan(Q.grade), h, 0);
    }
    // 國道上的車太少：把離卡車很遠的市區車搬到國道上（國道不要空空的）
    if (hwCars.length + toHw.length < hwCount && !toCity.length) {
      const me = rigPts[0];
      const c = cars.find((k) => !toHw.includes(k) && !k.turn && !k.fly && Math.hypot(k.g.position.x - me.x, k.g.position.z - me.z) > 160);
      if (c) {
        const ns = 200 + r() * (UT_S - 260), nd = r() < 0.5 ? 1 : -1, Q = hwAt(ns, nd * 3.5);
        if (Math.hypot(Q.x - me.x, Q.z - me.z) > 160 && !allCars().some((o) => Math.hypot(o.g.position.x - Q.x, o.g.position.z - Q.z) < 20)) {
          cars.splice(cars.indexOf(c), 1); hwCars.push(c);
          Object.assign(c, { hw: true, ut: null, dir: nd, s: ns, v: 8, vmax: c.len > 8 ? 12 + r() * 2 : 15 + r() * 5, turn: null, stall: 0, o: nd * LANES[1], hl: 1, rest: null, crashT: 0 });
          c.g.rotation.order = 'YXZ'; c.g.position.set(Q.x, Q.y, Q.z);
        }
      }
    }
    for (const c of toHw) {
      cars.splice(cars.indexOf(c), 1); hwCars.push(c);
      Object.assign(c, { hw: true, ut: null, dir: 1, s: Math.max(0, c.s - CITY_SIZE), vmax: c.len > 8 ? 12 + r() * 2 : 15 + r() * 5, turn: null, stall: 0, o: 3.5, hl: 1, rest: null, plan: null });
      c.g.rotation.order = 'YXZ';
    }
    for (const c of toCity) {
      hwCars.splice(hwCars.indexOf(c), 1); cars.push(c);
      Object.assign(c, { hw: false, ut: null, axis: 'x', line: -80, dir: -1, s: CITY_SIZE + c.s, turn: null, passed: null, vmax: 10 + r() * 4, stall: 0, lane: 1, lo: LANES[1], plan: null, yaw: 0 });
      c.g.rotation.x = 0;
    }
    ALL = cars.concat(hwCars);
    const s = shared();
    s.head.emissiveIntensity = night ? 4 : 0.2; s.tail.emissiveIntensity = night ? 1.5 : 0.2;
  }

  // J：車隊專屬塗裝與公司識別。Canvas 貼圖只在車輛建立／識別變更時產生。
  function fleetLabelTexture(companyName, unitName, plate) {
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
    const ctx=canvas.getContext('2d');
    const grad=ctx.createLinearGradient(0,0,1024,0);grad.addColorStop(0,'#101820');grad.addColorStop(.5,'#263746');grad.addColorStop(1,'#101820');
    ctx.fillStyle=grad;ctx.fillRect(0,0,1024,256);
    ctx.strokeStyle='#e5b65b';ctx.lineWidth=12;ctx.strokeRect(12,12,1000,232);
    ctx.fillStyle='#f4d18b';ctx.font='bold 76px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(companyName||'物流車隊').slice(0,16),512,94);
    ctx.fillStyle='#ffffff';ctx.font='bold 42px sans-serif';ctx.fillText(`${String(unitName||'車隊車輛').slice(0,12)}  /  ${String(plate||'BK-000').slice(0,10)}`,512,184);
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  // J：物流公司車隊模型，具備獨立車色、公司標識與車牌。
  function makeManagedTruck(color = '#1f5fa8', companyName='XC物流', unitName='物流車 01', plate='BK-001') {
    const root = new THREE.Group();
    const bodyMat = new THREE.MeshPhysicalMaterial({ color, metalness: 0.48, roughness: 0.28, clearcoat: 0.8 });
    const trailerMat = new THREE.MeshPhysicalMaterial({ color: '#c7cdd2', metalness: 0.28, roughness: 0.42, clearcoat: 0.35 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#172631', roughness: 0.12, metalness: 0.25, clearcoat: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: '#151719', roughness: 0.82 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#b9c2c8', metalness: 0.9, roughness: 0.22 });
    const box = (w,h,d,mat,x,y,z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; root.add(m); return m; };
    // 前方朝 +Z：駕駛室、車架與半掛車
    box(2.45,1.35,2.55,bodyMat,0,1.45,2.1);
    box(2.25,0.82,1.35,glass,0,2.48,2.35);
    box(2.5,0.22,0.18,chrome,0,1.1,3.42);
    box(2.42,0.16,0.18,dark,0,0.83,3.42);
    box(2.45,2.45,7.4,trailerMat,0,2.0,-3.9);
    box(2.5,0.16,7.5,chrome,0,0.78,-3.9);
    for (const x of [-1.28,1.28]) {
      for (const z of [2.7,1.0,-5.8,-4.5,-3.2]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.28,18).rotateZ(Math.PI/2),dark); tire.position.set(x,0.48,z); tire.castShadow=true; root.add(tire);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25,0.25,0.3,14).rotateZ(Math.PI/2),chrome); hub.position.set(x*1.01,0.48,z); root.add(hub);
      }
    }
    for (const x of [-0.82,0.82]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42,0.22,0.08),new THREE.MeshStandardMaterial({color:'#fff2d5',emissive:'#fff0c2',emissiveIntensity:0.8})); lamp.position.set(x,1.35,3.42); root.add(lamp);
    }
    const brandMap=fleetLabelTexture(companyName,unitName,plate);
    const brandMat=new THREE.MeshBasicMaterial({map:brandMap,transparent:false,side:THREE.DoubleSide});
    for(const side of [-1,1]){const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.7,1.12),brandMat);sign.position.set(side*1.263,2.05,-3.85);sign.rotation.y=side*Math.PI/2;root.add(sign);}
    const plateCanvas=document.createElement('canvas');plateCanvas.width=512;plateCanvas.height=160;const pc=plateCanvas.getContext('2d');pc.fillStyle='#f2f2e8';pc.fillRect(0,0,512,160);pc.strokeStyle='#202830';pc.lineWidth=10;pc.strokeRect(5,5,502,150);pc.fillStyle='#17212a';pc.font='bold 86px monospace';pc.textAlign='center';pc.textBaseline='middle';pc.fillText(String(plate||'BK-001').slice(0,10),256,84);const plateTex=new THREE.CanvasTexture(plateCanvas);plateTex.colorSpace=THREE.SRGBColorSpace;const plateMesh=new THREE.Mesh(new THREE.PlaneGeometry(1.15,.36),new THREE.MeshBasicMaterial({map:plateTex,side:THREE.DoubleSide}));plateMesh.position.set(0,.91,3.515);root.add(plateMesh);
    return root;
  }
  function nearestRoad(v) { return ROADS.reduce((best,r)=>Math.abs(r-v)<Math.abs(best-v)?r:best,ROADS[0]); }
  function pushPoint(out,p) { const last=out[out.length-1]; if(!last||Math.hypot(last.x-p.x,last.z-p.z)>0.5)out.push({x:p.x,z:p.z,y:p.y??0}); }
  function cityAccess(dep,out) {
    const rx=nearestRoad(dep.bx), rz=nearestRoad(dep.bz);
    pushPoint(out,{x:dep.bx,z:dep.bz,y:0});
    pushPoint(out,{x:rx,z:dep.bz,y:0});
    pushPoint(out,{x:rx,z:rz,y:0});
    return {x:rx,z:rz,y:0};
  }
  function buildFleetRoute(unit) {
    const a=DEPOTS[unit.origin], b=DEPOTS[unit.destination]; if(!a||!b)return [{x:0,z:0,y:0},{x:0,z:80,y:0}];
    const out=[]; const aLumber=a.kind==='lumber', bLumber=b.kind==='lumber';
    if(aLumber){const reversed=buildFleetRoute({...unit,origin:unit.destination,destination:unit.origin});return reversed.reverse();}
    const start=cityAccess(a,out);
    if(bLumber){
      const gate={x:nearestRoad(CITY_SIZE),z:nearestRoad(-80),y:0};
      const lx=start.x===gate.x?240:start.x; // 不能從高架上直接轉去國道
      pushPoint(out,{x:lx,z:start.z,y:0});pushPoint(out,{x:lx,z:gate.z,y:0});pushPoint(out,gate);pushPoint(out,hwAt(0));
      for(let s=24;s<=HW_LEN-8;s+=24)pushPoint(out,hwAt(s));pushPoint(out,hwAt(HW_LEN-8));
    } else {
      const endX=nearestRoad(b.bx),endZ=nearestRoad(b.bz);
      const goX=Math.abs(endX-start.x)+Math.abs(endZ-start.z);
      let mid=goX>=0?{x:endX,z:start.z,y:0}:null;
      if(mid&&underBridge(mid.x,mid.z))mid={x:start.x,z:endZ,y:0}; // 橋下的路口不能轉彎
      pushPoint(out,mid);pushPoint(out,{x:endX,z:endZ,y:0});
    }
    if(!bLumber){
      pushPoint(out,{x:nearestRoad(b.bx),z:b.bz,y:0});pushPoint(out,{x:b.bx,z:b.bz,y:0});
    } else { pushPoint(out,{x:b.bx,z:b.bz,y:b.y??0}); }
    return out.length>1?out:[{x:a.bx,z:a.bz,y:0},{x:b.bx,z:b.bz,y:0}];
  }
  function routeAt(points,progress) {
    const lens=[];let total=0;for(let i=1;i<points.length;i++){const d=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);lens.push(d);total+=d;}
    let dist=Math.max(0,Math.min(1,progress))*total;
    for(let i=0;i<lens.length;i++){if(dist<=lens[i]||i===lens.length-1){const a=points[i],b=points[i+1],t=lens[i]?dist/lens[i]:0;return{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:(a.y??0)+((b.y??0)-(a.y??0))*t,hd:Math.atan2(b.x-a.x,b.z-a.z),segment:i,segmentT:t,next:b};}dist-=lens[i];}
    return { ...points[points.length-1], hd:0, segment:lens.length-1, segmentT:1, next:points[points.length-1] };
  }
  function syncFleet(units = [], companyName='XC物流') {
    const ids = new Set(units.map(u => u.id));
    for (const [id, item] of managedFleet) if (!ids.has(id)) { scene.remove(item.g); managedFleet.delete(id); }
    for (const u of units) {
      const color=u.paint||'#145da0', plate=u.plate||'BK-000';
      const key=[color,companyName,u.name,plate].join('|');
      let item=managedFleet.get(u.id);
      if(item && item.liveryKey!==key){scene.remove(item.g);managedFleet.delete(u.id);item=null;}
      if(!item){const g=makeManagedTruck(color,companyName,u.name,plate);scene.add(g);item={g,unit:u,routeKey:'',route:[],liveryKey:key};managedFleet.set(u.id,item);}
      item.unit=u;
    }
  }
  function updateFleet(units = [], dt = 1/60, time = 0, companyName='XC物流') {
    syncFleet(units,companyName);
    for (const u of units) {
      const item=managedFleet.get(u.id); if(!item) continue;
      const active=u.status==='outbound'||u.status==='returning';
      item.g.visible=active; if(!active) continue;
      const key=`${u.origin}-${u.destination}-${u.status}`;
      if(item.routeKey!==key){const forward=buildFleetRoute(u);item.route=u.status==='returning'?[...forward].reverse():forward;item.routeKey=key;}
      let q=routeAt(item.route,Math.max(0,Math.min(1,Number(u.progress)||0)));
      const next=q.next, atSignal=next&&hasLight(Math.round(next.x),Math.round(next.z));
      let blocked=false;
      const vx=Math.sin(q.hd),vz=Math.cos(q.hd);
      for(const other of allCars()) {if(other.fly)continue;const dx=other.g.position.x-q.x,dz=other.g.position.z-q.z,forward=dx*vx+dz*vz,lateral=Math.abs(dx*vz-dz*vx);if(Math.abs(other.g.position.y-item.g.position.y)<2.5&&forward>0&&forward<13&&lateral<3.1){blocked=true;break;}}
      if(!blocked){for(const [otherId,other] of managedFleet){if(otherId===u.id||!other.g.visible)continue;const dx=other.g.position.x-q.x,dz=other.g.position.z-q.z,forward=dx*vx+dz*vz,lateral=Math.abs(dx*vz-dz*vx);if(forward>0&&forward<15&&lateral<3.2){blocked=true;break;}}}
      if((blocked||(atSignal&&q.segmentT>0.82&&(()=>{const axis=Math.abs(next.x-item.route[q.segment].x)>Math.abs(next.z-item.route[q.segment].z)?'x':'z';return lightState(time,axis)==='r';})()))){u.progress=Math.max(0,u.progress-dt/Math.max(1,u.duration));q=routeAt(item.route,u.progress);}
      q={...q}; if(Math.abs(Math.sin(q.hd))<0.1){const line=nearestRoad(q.x);if(Math.abs(q.x-line)<4&&inCityXZ(q.x,q.z))q.y=bridgeAt('z',line,q.z).y;}
      const old=item.g.rotation.y, delta=Math.atan2(Math.sin(q.hd-old),Math.cos(q.hd-old));
      item.g.position.set(q.x,q.y,q.z);item.g.rotation.set(0,old+delta*0.18,0);
    }
  }
  function fleetPositions() { return [...managedFleet.values()].filter(v=>v.g.visible).map(v=>v.g.position); }
  function fleetObject(id) { const item=managedFleet.get(id); return item ? item.g : null; }

  // 碰撞用：每台車兩個圓
  function circles() {
    const out = [];
    for (const c of allCars()) {
      if (c.fly) continue; // 飛走的車不擋卡車
      // v35：長的車（公車、聯結車）多放幾個圓，中間才不會撞穿
      const p = c.g.position, h = c.g.rotation.y, fx = Math.sin(h), fz = Math.cos(h), o = Math.max(0.3, c.len / 2 - 1.0), n = Math.max(2, Math.ceil(c.len / 3.5)), r = c.len > 9 ? 1.3 : c.len < 3 ? 0.6 : 1.1;
      for (let k = 0; k < n; k++) { const t = -o + (2 * o * k) / (n - 1); out.push({ x: p.x + fx * t, z: p.z + fz * t, y: p.y, r, car: c }); }
    }
    for (const item of managedFleet.values()) if(item.g.visible) { const p=item.g.position,h=item.g.rotation.y,fx=Math.sin(h),fz=Math.cos(h); out.push({x:p.x+fx*4,z:p.z+fz*4,y:p.y,r:1.6,car:item},{x:p.x-fx*4,z:p.z-fz*4,y:p.y,r:1.6,car:item}); }
    return out;
  }
  function positions() { return allCars().map((c) => c.g.position).concat(fleetPositions()); }
  function setVisible(v) { allCars().forEach((c) => (c.g.visible = v)); for(const item of managedFleet.values()) item.g.visible=v && item.unit && (item.unit.status==='outbound'||item.unit.status==='returning'); }
  // 小地圖用：拋錨／事故車的位置
  function incidents() { return allCars().filter((c) => c.crashT > 0).map((c) => c.g.position); }
  // v81：換縣市（街道變了）：市區的車全部重新放到新的路上
  function reshuffle(me) {
    for (const c of cars) {
      c.fly = null; c.g.visible = true; c.g.rotation.set(0, c.g.rotation.y, 0);
      if (!respawnFar(c, me)) { const sp = randomSpot(r, 14), lane = r() < 0.5 ? 0 : 1; Object.assign(c, { axis: sp.axis, line: sp.line, dir: r() < 0.5 ? 1 : -1, s: sp.a + r() * (sp.b - sp.a), turn: null, passed: null, v: 0, stall: 0, lane, lo: LANES[lane], plan: null, crashT: 0 }); }
    }
  }
  return { update, circles, positions, setVisible, syncFleet, updateFleet, fleetPositions, fleetObject, crash, launch, incidents, allCars, reshuffle };
}
