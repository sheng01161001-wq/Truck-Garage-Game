// 地圖：山景地形、道路、城市、港口、工地、農場、加油站、路燈、紅綠燈、室內改裝廠
import * as THREE from 'three';
import { buildStreetLife } from './streetlife.js';
import { WET, floorReflect } from './wetroad.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, makeNoise, clamp, canvasTex, FONT } from './util.js';
import {
  setLowTex, asphaltTex, noiseBumpTex, concreteTex, grassTex, facadeTex, photoMap, photoDetail, corrugatedTex, boardTex, gravelTex, fieldTex, stripeTex, ledTex, pbrDetail,
} from './textures.js';
import { naturalHeight, terrainHeight, buildHighway, LUMBER, nearHighway, inCity, isInterchangeRoad, PIERS, GATES, hwAt, roadY, TUNNEL_LAMPS } from './highway.js';
import { nearStruct, buildElevated } from './elevated.js';
import { ENV } from './envLoader.js';
import { buildLandmark } from './landmarks.js';
export const LANDMARK = { cur: null }; // v84：這個縣市的地標（地圖上標出來）
import { initScenery, setSceneryNight, place, scatter, has, sizeOf } from './scenery.js';
import { buildTrees } from './trees.js';
import { terrainMat as groundTex, roadWear, roadDecals } from './terrain.js';
import { buildGrass } from './grass.js';
import { COUNTY, IS_TAICHUNG, NORTH_OF, SOUTH_OF, EXIT_N, EXIT_S, look, seaSide } from './regions.js';
import { buildStreets, resetStreets, nearRoad, nearCross, pieces, LINES, allNodes, lineOf, boxNearRoad } from './streets.js';

export const ROADS = [-400, -240, -80, 80, 240, 400];
export const ROAD_W = 14;
export const WORLD = 466;
// 可探索區域標記：供世界入口標示與 GPS 小地圖共用。
export const DISTRICTS = [
  { name: '台中市區', short: '市區', county: '台中市', town: '西區', x: 0, z: 0, rx: 92, rz: 92, color: '#d7a84b' },
  { name: '台中港區', short: '台中港', county: '台中市', town: '梧棲區 台中港', x: -226, z: 164, rx: 74, rz: 72, color: '#4a9bd4' },
  { name: '台中工業區', short: '工業區', county: '台中市', town: '西屯區 工業區', x: 202, z: -54, rx: 78, rz: 92, color: '#9aa6b2' },
  { name: '彰化農業區', short: '農業區', county: '彰化縣', town: '和美鎮', x: 164, z: -228, rx: 72, rz: 62, color: '#83b65b' },
  { name: '南投山區', short: '山區', county: '南投縣', town: '國姓鄉', x: 590, z: -100, rx: 110, rz: 150, color: '#7eaa83' },
  { name: '大肚轉運區', short: '大肚', county: '台中市', town: '大肚區', x: -390, z: -110, rx: 78, rz: 100, color: '#c18a5a' },
  { name: '豐原倉儲區', short: '豐原', county: '台中市', town: '豐原區', x: -20, z: -390, rx: 110, rz: 62, color: '#8c9aa8' },
  { name: '太平冷鏈區', short: '太平', county: '台中市', town: '太平區', x: 390, z: 100, rx: 62, rz: 100, color: '#65a9bd' },
  { name: '烏日物流區', short: '烏日', county: '台中市', town: '烏日區', x: 100, z: 390, rx: 100, rz: 62, color: '#b49a55' },
];
export const DEPOTS = [
  { name: '台中港', emoji: '🚢', x: -266, z: 160, bx: -288, bz: 160, color: '#1f5fa8', kind: 'port' },
  { name: '彰化農會', emoji: '🌾', x: 160, z: -264, bx: 160, bz: -287, color: '#4c7a2a', kind: 'farm' },
  { name: '台中工業區', emoji: '🏭', x: 266, z: -20, bx: 288, bz: -20, color: '#5c6670', kind: 'factory' },
  { name: '市區量販店', emoji: '🛒', x: 0, z: 102, bx: 0, bz: 126, color: '#c62828', kind: 'shop' },
  { name: '大肚建材行', emoji: '🧱', x: -160, z: -102, bx: -160, bz: -126, color: '#b5651d', kind: 'site' },
  { name: '逢甲商圈', emoji: '🧸', x: 102, z: 170, bx: 126, bz: 170, color: '#d81b60', kind: 'shop' },
  { name: '一中冰果室', emoji: '🍦', x: -100, z: 264, bx: -100, bz: 287, color: '#0288d1', kind: 'shop' },
  { name: '大肚轉運站', emoji: '📦', x: -425, z: -80, bx: -448, bz: -80, color: '#8d6e63', kind: 'shop' },
  { name: '豐原倉庫', emoji: '🏬', x: -80, z: -425, bx: -80, bz: -448, color: '#607d8b', kind: 'shop' },
  { name: '太平冷鏈倉', emoji: '❄️', x: 425, z: 80, bx: 448, bz: 80, color: '#388eaa', kind: 'shop' },
  { name: '烏日物流中心', emoji: '🚚', x: 80, z: 425, bx: 80, bz: 448, color: '#9b7b35', kind: 'shop' },
  { name: '台中港貨櫃中心', emoji: '⚓', x: -425, z: 160, bx: -448, bz: 160, color: '#0d47a1', kind: 'quay' }, // v27：西邊海港
  LUMBER, // 山上林場（走國道、過收費站和隧道）
];
export const GAS = { x: -58, z: 30, name: '加油站' };
export const GARAGE_BLD = { x: 122, z: -34 };
export const SPAWN = { x: 80 - 3.5, z: -30, heading: 0 };
export const SHOWROOM = { x: 0, y: -400, z: 0 };

// v78：不是台中時，把區域、送貨點的名字換成這個縣市的（位置、種類不變）
// v81：做成 applyCounty()，遊戲中換縣市時再叫一次（先還原成台中的名字）
const ORIG = { d: DISTRICTS.map((d) => ({ name: d.name, short: d.short, county: d.county, town: d.town })), p: DEPOTS.map((d) => ({ name: d.name, emoji: d.emoji })) };
// v82：某個縣市的送貨點名字（跨縣市訂單先顯示目的地的名字用，不會改到現在的 DEPOTS）
export function depotNamesFor(K) {
  const out = ORIG.p.map((v) => ({ ...v })), P = (i, name, emoji) => { out[i] = { name, emoji }; };
  P(DEPOTS.indexOf(LUMBER), K.mtn, K.mtnIc); // 山上林場：照縣市（開始時記的是載入那個縣市的名字）
  if (K.id === 'taichung') return out;
  P(0, K.port, '🚢'); P(1, `${K.farm}農會`, '🌾'); P(2, K.ind, '🏭'); P(3, `${K.center}量販店`, '🛒'); P(4, `${K.sw}建材行`, '🧱'); P(5, K.shop, K.shopIc); P(6, K.snack, K.snackIc);
  P(7, `${K.sw}轉運站`, '📦'); P(8, `${K.n}倉庫`, '🏬'); P(9, `${K.e}冷鏈倉`, '❄️'); P(10, `${K.s}物流中心`, '🚚'); P(11, `${K.port}貨櫃中心`, '⚓');
  return out;
}
export function applyCounty() {
  DISTRICTS.forEach((d, i) => Object.assign(d, ORIG.d[i])); DEPOTS.forEach((d, i) => Object.assign(d, ORIG.p[i]));
  LUMBER.name = COUNTY.mtn; LUMBER.emoji = COUNTY.mtnIc;
  resetStreets();
  if (IS_TAICHUNG) return;
  const K = COUNTY, D = (i, name, short, town) => Object.assign(DISTRICTS[i], { name, short, county: K.name, town });
  D(0, `${K.short}市區`, '市區', K.center); D(1, `${K.port}區`, K.port, K.port); D(2, K.ind, '工業區', K.ind); D(3, `${K.farm}農業區`, '農業區', K.farm);
  D(4, `${K.short}山區`, '山區', K.mtn); D(5, `${K.sw}轉運區`, K.sw, K.sw); D(6, `${K.n}倉儲區`, K.n, K.n); D(7, `${K.e}冷鏈區`, K.e, K.e); D(8, `${K.s}物流區`, K.s, K.s);
  depotNamesFor(K).forEach((v, i) => Object.assign(DEPOTS[i], v));
  // v79：每個縣市自己的街道（台中維持原樣）。送貨點、加油站、改裝廠、高架橋、港區工業區農業區不開路
  const zones = [1, 2, 3].map((i) => DISTRICTS[i]);
  buildStreets(COUNTY.id, COUNTY.id === 'kaohsiung' ? 'avenue' : COUNTY.style, (x, z) =>
    DEPOTS.some((d) => d.bx !== undefined && (Math.hypot(x - d.bx, z - d.bz) < 48 || Math.hypot(x - d.x, z - d.z) < 24)) ||
    Math.hypot(x - SPAWN.x, z - SPAWN.z) < 26 || Math.hypot(x - GARAGE_BLD.x, z - GARAGE_BLD.z) < 40 || Math.hypot(x - GAS.x, z - GAS.z) < 32 ||
    (x > 130 && x < 350 && z > 80 && z < 400) || (x > 330 && z > -240 && z < 80) ||
    zones.some((q) => Math.abs(x - q.x) < q.rx * 0.9 && Math.abs(z - q.z) < q.rz * 0.9) || naturalHeight(x, z) > 0.8);
}
applyCounty();
const N = makeNoise(42);
export const heightAt = naturalHeight;
const cGrass = new THREE.Color(0x56703a), cForest = new THREE.Color(0x2f4a2a), cRock = new THREE.Color(0x6f6a62), cSnow = new THREE.Color(0xeef2f5);
const PADDY = [0x6f9a3c, 0x89a843, 0x5f8a34, 0xb8b25a, 0x7fa64a, 0x9c8f52].map((c) => new THREE.Color(c)), TINT = new THREE.Color();
function terrainColor(x, z, h, out) {
  const n = N.n2(x / 30, z / 30), L = look();
  if (L.terrain === 'plain' && h < 6) { // v84：彰化雲林嘉義平原＝一格一格的稻田
    const i = Math.floor(x / 60), j = Math.floor(z / 60), k = ((i * 73856093) ^ (j * 19349663)) >>> 0;
    out.copy(PADDY[k % PADDY.length]);
  } else if (h < 25) out.copy(cGrass).lerp(cForest, clamp(h / 25, 0, 1) * 0.7);
  else if (h < 170) out.copy(cForest).lerp(cRock, clamp((h - 120) / 50, 0, 1));
  else if (h < 300) out.copy(cRock).lerp(cSnow, clamp((h - 270) / 30, 0, 1));
  else out.copy(cSnow);
  return out.multiplyScalar(0.85 + n * 0.3).multiply(TINT.set(L.tint));
}
const onExitRoad = (x, z) => Math.abs(z) > 440 && Math.abs(x - (z < 0 ? EXIT_N : EXIT_S)) < 12;
export function onRoad(x, z) {
  if (Math.abs(x) > 460 || Math.abs(z) > 460) return false;
  return nearRoad(x, z, ROAD_W / 2 + 0.5);
}
const GRAVEL_ZONES = [];
const YARDS = []; // v47：倉庫、碼頭的水泥場地（當成鋪面，不會像草地一樣慢）
export function surfaceAt(x, z) {
  if (!inCity(x, z)) return 'road'; // 城外只能開在國道上
  if (isInterchangeRoad(x, z) || onRoad(x, z)) return 'road';
  if (Math.hypot(x - GAS.x, z - GAS.z) < 14) return 'road';
  for (const d of DEPOTS) if (Math.abs(x - d.x) < 12 && Math.abs(z - d.z) < 12) return 'road';
  if (YARDS.some((g) => Math.abs(x - g.x) < g.w / 2 && Math.abs(z - g.z) < g.d / 2)) return 'road';
  if (GRAVEL_ZONES.some((g) => Math.abs(x - g.x) < g.w / 2 && Math.abs(z - g.z) < g.d / 2)) return 'gravel';
  return 'grass';
}

export const boxes = []; // 會撞到的東西
const wetMats = []; // 下雨要變濕的材質
const nightMats = []; // 晚上會亮的材質 {mat, on}
let lampPools = null;
const lampHeads = [];
const tlMats = { z: {}, x: {} };
export const SHOWROOM_LAMPS = []; // v51：展示間的燈位置（燈光和路燈共用同一組，燈的數量不變就不用重新編譯）
// v59：展示間燈光（只改顏色和亮度，不加減燈）
const SHOW = { panel: null, ring: null, accent: null, floor: [] };
export const SHOW_LIGHTS = [
  { n: '明亮白光', lamp: 0xfff4e6, k: 80, panel: 0xffffff, pi: 3, ring: 0x8a4d08, ri: 0.75, ac: 0x102b3d, ai: 0.55, env: 1 },
  { n: '暖色展場', lamp: 0xffc98a, k: 62, panel: 0xffd9a8, pi: 2.2, ring: 0xff8a1a, ri: 1.4, ac: 0x7a3a08, ai: 1.2, env: 0.7 },
  { n: '夜間霓虹', lamp: 0x9fc0ff, k: 20, panel: 0x4a78ff, pi: 1.4, ring: 0xff2fa0, ri: 3.2, ac: 0x18c8ff, ai: 3.4, env: 0.32 },
  { n: '聚光燈', lamp: 0xffffff, k: 46, panel: 0xffffff, pi: 1.2, ring: 0xffffff, ri: 0.9, ac: 0x202428, ai: 0.4, env: 0.4, spot: true },
];
export const SHOW_THEMES = {
  std: { floor: 0x565c62, wall: 0xffffff, dark: 0x23272b, steel: 0x4a5056, ceil: 0x3a3d40, stage: 0x202830 },
  neon: { floor: 0x2a2140, wall: 0x3a2a5c, dark: 0x140d22, steel: 0x2c2150, ceil: 0x120c1e, stage: 0x1a1230 },
  white: { floor: 0xd9dde1, wall: 0xffffff, dark: 0xeceff2, steel: 0xd3d8dc, ceil: 0xe6e9ec, stage: 0xc4cace },
  race: { floor: 0x44484d, wall: 0xe9edf1, dark: 0xa3121a, steel: 0x22262a, ceil: 0x2b2e31, stage: 0x1c2024 },
  wood: { floor: 0x8a6a48, wall: 0xb5824c, dark: 0x6b4526, steel: 0x4a2f1a, ceil: 0x6a4a2c, stage: 0x4a3320 },
  space: { floor: 0x2a323c, wall: 0x4a5868, dark: 0x161d26, steel: 0x8592a0, ceil: 0x10151c, stage: 0x121922 },
  gold: { floor: 0x1a1612, wall: 0x2a241a, dark: 0x0e0c0a, steel: 0xd9a941, ceil: 0x0d0b09, stage: 0x15110c },
};
let curTheme = 'std';
const themeG = {};
// 換場景：只換顏色和擺設（不加減燈）
export function setShowTheme(id) {
  const T = SHOW_THEMES[id] || SHOW_THEMES.std; if (!SHOW.th || curTheme === id) return; curTheme = id;
  const M = SHOW.th; M.floor.color.set(T.floor); M.wall.color.set(T.wall); M.dark.color.set(T.dark); M.steel.color.set(T.steel); M.ceil.color.set(T.ceil); M.stage.color.set(T.stage); M.steel.metalness = id === 'gold' ? 1 : 0.7; M.steel.roughness = id === 'gold' ? 0.18 : 0.45;
  for (const g of Object.values(themeG)) g.visible = false;
  if (id !== 'std') { if (!themeG[id]) { themeG[id] = buildTheme(id); showroomG.add(themeG[id]); } themeG[id].visible = true; }
}
function buildTheme(id) {
  const g = new THREE.Group(); g.userData.dynamic = true;
  const mk = (geo, mat, x, y, z, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(0, ry, rz); g.add(m); return m; }, em = (c, k = 3) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: k }), st = (o) => new THREE.MeshStandardMaterial(o), B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const plane = (w, h, f, x, y, z, ry, k = 1) => { const t = canvasTex(1024, Math.round(1024 * h / w), f); return mk(new THREE.PlaneGeometry(w, h), st({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k, roughness: 0.6 }), x, y, z, ry); };
  if (id === 'neon') {
    const A = em(0xff2fa8), C = em(0x21e6ff), P = em(0x8a4dff);
    for (const s of [1, -1]) { const ry = -s * Math.PI / 2; for (let i = 0; i < 5; i++) { const z = -16 + i * 8, m = [A, C, P][i % 3]; if (i % 2) { mk(new THREE.TorusGeometry(1.5, 0.06, 8, 48), m, s * 16.4, 3.4, z, ry); mk(new THREE.TorusGeometry(1.1, 0.04, 8, 48), C, s * 16.4, 3.4, z, ry); } else for (let k = 0; k < 4; k++) mk(B(0.06, 0.08, 4.6 - k * 0.9), m, s * 16.4, 1.6 + k * 0.9, z); } mk(B(0.08, 0.08, 46), A, s * 16.3, 0.12, 0); }
    plane(12, 3, (c, w, h) => { c.fillStyle = '#0a0612'; c.fillRect(0, 0, w, h); c.shadowColor = '#ff2fa8'; c.shadowBlur = 40; c.strokeStyle = '#ffd0ee'; c.lineWidth = 8; c.font = 'italic 900 190px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText('XC CUSTOM', w / 2, h / 2); }, 0, 4, -23.4, 0, 1.6);
  } else if (id === 'white') {
    const s0 = em(0xffffff, 2.2), fr = st({ color: 0x2a2d30, roughness: 0.5 }); for (const [x, z, ry] of [[-13, 8, 0.9], [13, 8, -0.9], [-13, -8, 2.2], [13, -8, -2.2]]) { mk(B(3.4, 2.4, 0.12), fr, x, 4.6, z, ry); const p = mk(new THREE.PlaneGeometry(3.2, 2.2), s0, x + Math.sin(ry) * 0.08, 4.6, z + Math.cos(ry) * 0.08, ry); p.material.side = THREE.DoubleSide; mk(new THREE.CylinderGeometry(0.05, 0.05, 4, 8), fr, x, 2, z); }
  } else if (id === 'race') {
    const chk = (c, w, h) => { const s = h / 4; for (let i = 0; i * s < w; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#0d0e10' : '#f4f5f6'; c.fillRect(i * s, j * s, s, s); } };
    for (const s of [1, -1]) { plane(40, 1.4, chk, s * 16.5, 6.4, 0, -s * Math.PI / 2, 0.25); for (let i = 0; i < 4; i++) plane(5, 2.2, (c, w, h) => { c.fillStyle = ['#c8102e', '#12284b', '#e8b400', '#0f6b3a'][i]; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'italic 900 300px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(['XC', 'RACING', 'PIT 88', 'TURBO'][i], w / 2, h / 2, w * 0.9); }, s * 16.5, 3, -15 + i * 10, -s * Math.PI / 2, 0.35); }
    const strip = plane(30, 1.6, chk, 0, 0.03, 17, 0, 0.1); strip.rotation.set(-Math.PI / 2, 0, 0); for (let i = 0; i < 5; i++) for (const s of [1, -1]) mk(new THREE.TorusGeometry(0.5, 0.2, 10, 24).rotateX(Math.PI / 2), st({ color: i % 2 ? 0xd01822 : 0xf2f2f2, roughness: 0.9 }), s * 15.3, 0.2 + i * 0.36, -20);
  } else if (id === 'wood') {
    const w1 = st({ color: 0x6b4426, roughness: 0.85 }), w2 = st({ color: 0x9a6a3c, roughness: 0.85 }); for (let z = -22; z <= 22; z += 5.5) { mk(B(33, 0.5, 0.5), w1, 0, 9.8, z); for (const s of [1, -1]) { mk(B(0.5, 11, 0.5), w1, s * 16.4, 5.5, z); mk(B(0.4, 3.6, 0.4), w1, s * 15, 8.6, z, 0, s * 0.8); } } for (const s of [1, -1]) for (let y = 0.5; y < 5.4; y += 0.62) mk(B(0.1, 0.56, 46), (y * 10 | 0) % 2 ? w2 : w1, s * 16.5, y, 0); for (let i = 0; i < 6; i++) mk(new THREE.SphereGeometry(0.16, 12, 10), em(0xffb45a, 4), -10 + (i % 3) * 10, 8.6, i < 3 ? -8 : 8);
  } else if (id === 'space') {
    const C = em(0x35d6ff, 2.4), stars = (hue) => (c, w, h) => { const gr = c.createRadialGradient(w * 0.6, h * 0.4, 10, w / 2, h / 2, w * 0.7); gr.addColorStop(0, hue); gr.addColorStop(1, '#02030a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${((i * 37) % 100) / 100})`; c.fillRect((i * 7919) % w, (i * 104729) % h, 2 + (i % 3), 2 + (i % 3)); } c.fillStyle = '#c98a4a'; c.beginPath(); c.arc(w * 0.3, h * 0.62, h * 0.18, 0, 7); c.fill(); c.strokeStyle = '#e8c38a'; c.lineWidth = 10; c.beginPath(); c.ellipse(w * 0.3, h * 0.62, h * 0.32, h * 0.07, -0.4, 0, 7); c.stroke(); };
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const z = -15 + i * 10, t = canvasTex(512, 512, stars(['#2a1a6a', '#0f4a6a', '#5a1a4a', '#103a2a'][i])); mk(new THREE.CircleGeometry(1.9, 48), st({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.1 }), s * 16.45, 3.4, z, -s * Math.PI / 2); mk(new THREE.TorusGeometry(1.95, 0.16, 12, 60), st({ color: 0x8a97a5, metalness: 0.9, roughness: 0.3 }), s * 16.4, 3.4, z, -s * Math.PI / 2); mk(B(0.06, 10, 0.1), C, s * 16.4, 5, z + 5); } for (let z = -20; z <= 20; z += 8) mk(B(33, 0.08, 0.1), C, 0, 10.9, z);
  } else if (id === 'gold') {
    const G = st({ color: 0xe0b04a, metalness: 1, roughness: 0.2 }), L = em(0xffc45a, 2.4); for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const z = -16 + i * 8; for (const [w, h, y, dz] of [[0.1, 0.14, 5, 0], [0.1, 0.14, 0.7, 0]]) mk(B(w, h, 6.6), G, s * 16.45, y, z); for (const dz of [3.3, -3.3]) mk(B(0.1, 4.4, 0.14), G, s * 16.45, 2.85, z + dz); mk(B(0.05, 0.05, 6), L, s * 16.42, 5.2, z); mk(new THREE.CylinderGeometry(0.35, 0.42, 10, 20), G, s * 15.6, 5, z + 4); }
    plane(12, 3, (c, w, h) => { c.fillStyle = '#0c0a07'; c.fillRect(0, 0, w, h); const k = c.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#fff2c4'); k.addColorStop(0.5, '#e0a636'); k.addColorStop(1, '#7a4c08'); c.fillStyle = k; c.font = '900 170px "Microsoft JhengHei"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('XC 黑金殿堂', w / 2, h / 2); }, 0, 4, -23.4, 0, 0.7);
  }
  return g;
}
export function setShowLight(L) { if (!SHOW.panel) return; SHOW.panel.emissive.set(L.panel); SHOW.panel.emissiveIntensity = L.pi; SHOW.ring.emissive.set(L.ring); SHOW.ring.emissiveIntensity = L.ri; SHOW.accent.emissive.set(L.ac); SHOW.accent.emissiveIntensity = L.ai; }
let worldRoot = null, showroomG = null, hiddenKids = null;
// 改裝廠裡不用畫外面的世界（手機差很多）
export function setWorldVisible(on) {
  if (!worldRoot) return;
  if (!on && !hiddenKids) { hiddenKids = worldRoot.children.filter((c) => c !== showroomG && c.visible); hiddenKids.forEach((c) => { c.visible = false; }); }
  else if (on && hiddenKids) { hiddenKids.forEach((c) => { c.visible = true; }); hiddenKids = null; }
}

export function setWet(w) {
  for (const o of wetMats) {
    if (!o.snowK) { o.snowK = true; const had = !!o.mat.userData.snowK; addSnow(o.mat, 0.35); if (!had) o.mat.needsUpdate = true; } // 路面只積一點雪
    o.mat.roughness = w ? o.wet : o.dry;
    o.mat.color.copy(w ? o.wetColor : o.dryColor);
  }
  puddles.forEach((p) => (p.visible = w && !(REAL && WET.on))); // v58：HIGH 的積水畫在路面材質裡，有真的反射
}
export function setNight(level) {
  for (const o of nightMats) o.mat.emissiveIntensity = o.on * level;
  setSceneryNight(level);
  if (lampPools) lampPools.visible = level > 0.3;
}
export function lampPositions() { return lampHeads; }

// 紅綠燈：30 秒一輪（z 向綠 12 秒、黃 3 秒；x 向綠 12 秒、黃 3 秒）
export function lightState(t, axis) {
  const p = t % 30;
  const zs = p < 12 ? 'g' : p < 15 ? 'y' : 'r';
  const xs = p < 15 ? 'r' : p < 27 ? 'g' : 'y';
  return axis === 'z' ? zs : xs;
}
// v23：市中心 4×4 的路口（±80、±240）都有紅綠燈
export const LIGHT_LINES = [-240, -80, 80, 240];
export function hasLight(cx, cz) { return LIGHT_LINES.includes(cx) && LIGHT_LINES.includes(cz); }
// v27：會動的東西（海浪、風車、煙囪的煙）
const anim = { sea: null, blades: [], smoke: [] };
export function updateWorldAnim(t, dt) {
  if (anim.sea) { anim.sea.offset.set(t * 0.012, t * 0.008); }
  for (const b of anim.blades) b.rotation.z = t * 0.9 + b.userData.ph;
  for (const p of anim.smoke) {
    p.userData.life += dt;
    const k = (p.userData.life % 9) / 9;
    p.position.set(p.userData.x + k * 14, p.userData.y + k * 26, p.userData.z + k * 4);
    const sc = 2.5 + k * 9; p.scale.set(sc, sc, sc); p.material.opacity = 0.42 * (1 - k);
  }
}
export function updateTrafficLights(t) {
  for (const axis of ['z', 'x']) {
    const s = lightState(t, axis), m = tlMats[axis];
    m.r.emissiveIntensity = s === 'r' ? 4 : 0.03; m.y.emissiveIntensity = s === 'y' ? 4 : 0.03; m.g.emissiveIntensity = s === 'g' ? 4 : 0.03;
  }
}

const puddles = []; let REAL = false;

// v30：下雪時朝上的面（地面、屋頂、樹頂、山坡）慢慢變白；路面只積一點點
const SNOW = { value: 0 };
export function setSnow(k) { SNOW.value = k; }
export function addSnow(m, amt = 1) {
  if (m.userData.snowK) { m.userData.snowK.value = amt; return m; } // 已經加過：只改積雪量
  const k = { value: amt }, prev = m.onBeforeCompile; m.userData.snowK = k;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uSnow = SNOW; sh.uniforms.uSnowK = k;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uSnow;\nuniform float uSnowK;\nvoid main() {')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 wN = inverseTransformDirection(normal, viewMatrix);
        float sn = uSnow * uSnowK * smoothstep(0.45, 0.85, wN.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), sn);
        roughnessFactor = mix(roughnessFactor, 0.75, sn);
      }`);
  };
  m.customProgramCacheKey = () => 'snow-v1' + (prev ? '+chain' : '');
  return m;
}
function stdMat(opts) { return addSnow(new THREE.MeshStandardMaterial(opts)); }
function mesh(geo, mat, x, y, z, parent, { cast = true, recv = true, ry = 0 } = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}

export function buildWorld(scene, quality, low = false, real = null) { // real＝{ grass, rad }：HIGH／ULTRA 的寫實地表 // low＝LOW 畫質（手機）
  LAST = [scene, quality, low, real];
  const root = new THREE.Group(); scene.add(root);
  const R = rng(IS_TAICHUNG ? 2024 : 2024 + [...COUNTY.id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 100000); worldRoot = root; // v78：每個縣市街景排法不一樣
  setLowTex(quality === 'low' && low);
  initScenery({ low, addSnow, night: (mat, on) => nightMats.push({ mat, on }) });
  const conts = [], CCOL = ['#b03a2e', '#1f618d', '#239b56', '#d4ac0d', '#7d3c98', '#ca6f1e', '#566573', '#cfd3d6', '#8c5a3c'].map((c) => new THREE.Color(c)); // v47：貨櫃最後一次放（InstancedMesh）
  const cont = (x, y, z, ry = 0) => conts.push({ x, y, z, ry, color: CCOL[Math.floor(R() * CCOL.length)] });

  // ---------- 遠方山景地形 ----------
  const seg = quality === 'low' ? 110 : 170;
  const tg = new THREE.PlaneGeometry(3400, 3400, seg, seg); tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, cols = new Float32Array(tp.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), h = terrainHeight(x, z);
    tp.setY(i, h - 0.08);
    terrainColor(x, z, Math.max(0, h), tmp);
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  const terrainMat = stdMat({ vertexColors: true, roughness: 0.95 });
  REAL = !!real;
  if (real) groundTex(terrainMat, 'hill', addSnow);
  mesh(tg, terrainMat, 0, 0, 0, root, { cast: false });

  // 地面草地（遊戲區）
  const gt = grassTex(); gt.repeat.set(70, 70);
  const groundMat = stdMat({ map: gt, roughness: 0.95 });
  // 實拍草地的凹凸細節（照片偏乾黃，所以顏色仍用程式畫的綠草，只借照片的立體感；照片 15 公尺見方 → 重複 72 次）
  if (!real) photoDetail(groundMat, 'aerial_grass_rock', 72, 72, 0.6);
  const gTint = new THREE.Color(look().tint); groundMat.color.copy(gTint); // v84：每個縣市草地色調不同（北部翠綠、南部偏黃）
  wetMats.push({ mat: groundMat, dry: 0.95, wet: 0.6, dryColor: gTint, wetColor: gTint.clone().multiplyScalar(0.77) });
  if (real) groundTex(groundMat, 'ground', addSnow);
  const ground = mesh(new THREE.PlaneGeometry(1080, 1080), groundMat, 0, 0, 0, root, { cast: false }); ground.rotation.x = -Math.PI / 2;

  // ---------- v27：西邊的海、沙灘、貨輪 ----------
  {
    const nt = canvasTex(256, 256, (c, w, h) => {
      const img = c.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = Math.sin(x / w * Math.PI * 8 + Math.sin(y / h * Math.PI * 6) * 1.5), b = Math.cos(y / h * Math.PI * 10 + Math.sin(x / w * Math.PI * 4));
        const i = (y * w + x) * 4; img.data[i] = 128 + a * 40; img.data[i + 1] = 128 + b * 40; img.data[i + 2] = 255; img.data[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }, { srgb: false, repeat: true });
    nt.repeat.set(60, 60); anim.sea = nt;
    const seaMat = new THREE.MeshPhysicalMaterial({ color: 0x1f5c7a, roughness: 0.12, metalness: 0.05, normalMap: nt, normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.2 });
    // v84：海在哪一邊看縣市（西部西邊、東部東南邊、台北南投沒有海）
    const SEA = seaSide(), sandM0 = () => { const m = stdMat({ map: gravelTex([206, 190, 150]), roughness: 1 }); return m; };
    if (SEA === 'e') {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 3200), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(472 + 1300, 0.05, 62 + 1600); sea.receiveShadow = true; root.add(sea);
      const b1 = sandM0(); b1.map.repeat.set(4, 60); const beachA = new THREE.Mesh(new THREE.PlaneGeometry(14, 480), b1); beachA.rotation.x = -Math.PI / 2; beachA.position.set(466, 0.035, 300); root.add(beachA);
      const b2 = sandM0(); b2.map.repeat.set(4, 100); const beachB = new THREE.Mesh(new THREE.PlaneGeometry(14, 900), b2); beachB.rotation.x = -Math.PI / 2; beachB.rotation.z = Math.PI / 2; beachB.position.set(468 + 450, 0.035, 58); root.add(beachB);
      if (has('ship')) place(root, 'ship', 700, 0.6, 420, Math.PI / 2, { sc: 0.8, cast: false });
    } else if (SEA === null) {
      if (look().terrain === 'basin') { const river = new THREE.Mesh(new THREE.PlaneGeometry(56, 3200), seaMat); river.rotation.x = -Math.PI / 2; river.position.set(-499, 0.06, 0); root.add(river); } // 淡水河
    } else {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 3200), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(-472 - 1300, 0.05, 0); sea.receiveShadow = true; root.add(sea);
      const sandM = stdMat({ map: gravelTex([206, 190, 150]), roughness: 1 }); sandM.map.repeat.set(4, 120);
      const beach = new THREE.Mesh(new THREE.PlaneGeometry(14, 1080), sandM); beach.rotation.x = -Math.PI / 2; beach.position.set(-466, 0.035, 0); beach.receiveShadow = true; root.add(beach);
      const wallM = pbrDetail(stdMat({ map: concreteTex(), color: 0xb8b3a8, roughness: 0.9 }), 'public/assets/textures/Concrete047A', 2, 2, 0.8);
      mesh(new THREE.BoxGeometry(1.2, 1.2, 1080), wallM, -472.6, 0.2, 0, root);
      // 貨輪（停在碼頭外面）
      const hullM = stdMat({ color: 0x1b2a3a, roughness: 0.6, metalness: 0.3 }), redM = stdMat({ color: 0x8e1b1b, roughness: 0.7 }), whiteM = stdMat({ color: 0xeeeeee, roughness: 0.5 });
      const ctx2 = ['#b03a2e', '#1f618d', '#239b56', '#d4ac0d', '#7d3c98', '#ca6f1e', '#e5e7e9'].map((c, i) => { const t = corrugatedTex(c, i + 9); t.repeat.set(3, 1); return stdMat({ map: t, roughness: 0.55, metalness: 0.35 }); });
      const cgeo = new THREE.BoxGeometry(2.5, 2.6, 12);
      if (has('ship')) { place(root, 'ship', -515, 0.6, 160, 0, { sc: 0.8 }); place(root, 'ship', -660, 0.6, -120, 0.35, { sc: 0.9, cast: false }); }
      else for (const [sx, sz, len] of [[-508, 160, 120], [-640, -120, 150]]) {
        const ship = new THREE.Group(); ship.position.set(sx, 0, sz); root.add(ship);
        mesh(new THREE.BoxGeometry(24, 9, len), hullM, 0, 2.5, 0, ship);
        mesh(new THREE.BoxGeometry(24.2, 2.2, len + 0.2), redM, 0, -0.6, 0, ship);
        mesh(new THREE.CylinderGeometry(12, 12, 9, 24, 1, false, 0, Math.PI), hullM, 0, 2.5, len / 2, ship).rotation.y = -Math.PI / 2;
        mesh(new THREE.BoxGeometry(20, 14, 12), whiteM, 0, 14, -len / 2 + 10, ship);
        mesh(new THREE.BoxGeometry(22, 1, 4), whiteM, 0, 21.5, -len / 2 + 10, ship);
        for (let i = 0; i < 7; i++) for (let row = 0; row < Math.floor(len / 14) - 2; row++) for (let k = 0; k < 2 + Math.floor(R() * 3); k++) mesh(cgeo, ctx2[Math.floor(R() * ctx2.length)], -7.5 + i * 2.55, 8.3 + k * 2.6, -len / 2 + 22 + row * 13, ship, { cast: k === 0 });
      }
    }
  }

  // ---------- 區域入口指示牌 ----------
  const signEntries = [
    { text: 'DOWNTOWN  台中市區', x: 92, z: 108, ry: Math.PI / 2, color: '#8a5a18' },
    { text: 'TAICHUNG PORT  台中港區', x: -252, z: 112, ry: -Math.PI / 2, color: '#145b86' },
    { text: 'INDUSTRIAL PARK  台中工業區', x: 252, z: -104, ry: Math.PI / 2, color: '#46515c' },
    { text: 'CHANGHUA FARMS  彰化農業區', x: 124, z: -246, ry: 0, color: '#426d2d' },
    { text: 'DADU TRANSIT  大肚轉運區', x: -452, z: -150, ry: -Math.PI / 2, color: '#76533b' },
    { text: 'FENGYUAN  豐原倉儲區', x: -150, z: -452, ry: 0, color: '#536b7b' },
    { text: 'TAIPING COLD CHAIN  太平冷鏈區', x: 452, z: 150, ry: Math.PI / 2, color: '#286f86' },
    { text: 'WURI LOGISTICS  烏日物流區', x: 150, z: 452, ry: Math.PI, color: '#80652d' },
  ];
  if (!IS_TAICHUNG) [0, 1, 2, 3, 5, 6, 7, 8].forEach((di, i) => { signEntries[i].text = `${COUNTY.name}  ${DISTRICTS[di].name}`; }); // v78
  const signPostMat = stdMat({ color: 0x777d82, roughness: 0.55, metalness: 0.65 });
  for (const entry of signEntries) {
    const tex = canvasTex(768, 192, (ctx, w, h) => {
      ctx.fillStyle = entry.color; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e9edf0'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#ffffff'; ctx.font = `bold 48px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(entry.text, w / 2, h / 2);
    });
    const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide });
    const sign = new THREE.Group(); sign.position.set(entry.x, 0, entry.z); sign.rotation.y = entry.ry; root.add(sign);
    mesh(new THREE.BoxGeometry(0.45, 4.2, 0.45), signPostMat, -5.4, 2.1, 0, sign);
    mesh(new THREE.BoxGeometry(0.45, 4.2, 0.45), signPostMat, 5.4, 2.1, 0, sign);
    mesh(new THREE.BoxGeometry(12, 3, 0.35), boardMat, 0, 5.2, 0, sign);
  }

  // ---------- 道路 ----------
  const bump = noiseBumpTex(3, 256, 0.8); bump.repeat.set(4, 8);
  const roadMat = {};
  for (const kind of ['city', 'highway', 'plain']) {
    const t = asphaltTex(kind);
    const m = stdMat({ map: t, bumpMap: bump, bumpScale: 1.2, roughness: 0.88 });
    pbrDetail(m, 'public/assets/roads/Road012A', 4, 8, 1.1);   // v45：ambientCG 磨損柏油的凹凸、粗糙度、環境遮蔽（照片 3.5 公尺見方）
    wetMats.push({ mat: m, dry: 0.88, wet: 0.12, dryColor: new THREE.Color(1, 1, 1), wetColor: new THREE.Color(0.55, 0.56, 0.6) });
    if (real) roadWear(m, kind === 'plain' ? 0 : ROAD_W, addSnow);
    roadMat[kind] = m;
  }
  const lineKind = (r) => (Math.abs(r) >= 240 ? 'highway' : 'city');
  const addSeg = (axis, line, a, b) => {
    const len = b - a; if (len <= 0.1) return;
    const g = new THREE.PlaneGeometry(ROAD_W, len); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (len / 28));
    const mm = mesh(g, roadMat[lineKind(line)], 0, 0.02, 0, root, { cast: false });
    if (axis === 'z') mm.position.set(line, 0.02, (a + b) / 2);
    else { mm.rotation.y = Math.PI / 2; mm.position.set((a + b) / 2, 0.02, line); }
  };
  for (const L of LINES) for (const [a0, b0, ca, cb] of pieces(L)) addSeg(L.axis, L.at, a0 + (ca ? ROAD_W / 2 : 0), b0 - (cb ? ROAD_W / 2 : 0)); // v79：各縣市自己的街道也一起畫
  // v23：每個方向兩條車道，中間畫白色虛線
  {
    const spots = [];
    for (const L of LINES) for (const side of [-1, 1]) for (const [a0, b0] of L.spans) for (let a = Math.ceil((a0 + 455) / 9) * 9 - 455; a <= Math.min(455, b0); a += 9) {
      if (nearCross(L.axis, L.at, a, ROAD_W / 2 + 4)) continue;
      spots.push(L.axis === 'z' ? [L.at + side * 3.5, a, 'z'] : [a, L.at + side * 3.5, 'x']);
    }
    const dg = new THREE.BoxGeometry(0.15, 0.02, 3);
    const dm = new THREE.InstancedMesh(dg, stdMat({ color: 0xf0f0ec, roughness: 0.7 }), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, z, ax], i) => { q.setFromAxisAngle(up, ax === 'z' ? 0 : Math.PI / 2); m4.compose(new THREE.Vector3(x, 0.035, z), q, one); dm.setMatrixAt(i, m4); });
    dm.receiveShadow = true; root.add(dm);
  }
  const ig = new THREE.PlaneGeometry(ROAD_W, ROAD_W); ig.rotateX(-Math.PI / 2);
  for (const n of allNodes()) mesh(ig, roadMat.plain, n.x, 0.025, n.z, root, { cast: false });
  // 斑馬線、停止線（市區路口）
  const zebra = canvasTex(256, 64, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = 'rgba(235,235,235,.85)'; for (let x = 6; x < w; x += 24) ctx.fillRect(x, 0, 12, h); });
  const zebraMat = new THREE.MeshStandardMaterial({ map: zebra, transparent: true, roughness: 0.7, depthWrite: false });
  const zg = new THREE.PlaneGeometry(ROAD_W - 1, 3); zg.rotateX(-Math.PI / 2);
  for (const x of [-80, 80]) for (const z of [-80, 80]) {
    for (const s of [1, -1]) {
      mesh(zg, zebraMat, x, 0.04, z + s * 9, root, { cast: false });
      const m2 = mesh(zg, zebraMat, x + s * 9, 0.04, z, root, { cast: false }); m2.rotation.y = Math.PI / 2;
    }
  }
  // 積水（下雨才出現）
  const pudMat = new THREE.MeshPhysicalMaterial({ color: 0x1c1f24, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.75, depthWrite: false, clearcoat: 1 });
  for (let i = 0; i < 70; i++) {
    const line = ROADS[Math.floor(R() * ROADS.length)], along = (R() * 2 - 1) * 445, off = (R() * 2 - 1) * 5;
    const pg = new THREE.CircleGeometry(1 + R() * 2.2, 18); pg.rotateX(-Math.PI / 2); pg.scale(1, 1, 0.5 + R());
    const p = R() < 0.5 ? mesh(pg, pudMat, line + off, 0.045, along, root, { cast: false }) : mesh(pg, pudMat, along, 0.045, line + off, root, { cast: false });
    p.visible = false; puddles.push(p);
  }

  // 人行道（市區道路兩側）
  const sideMat = stdMat({ map: concreteTex(), roughness: 0.9 }); sideMat.map.repeat.set(1, 8);
  pbrDetail(sideMat, 'public/assets/roads/PavingStones136', 1.5, 12, 0.9, true);   // v47：人行道磚（ambientCG PavingStones136，含凹凸、粗糙度）
  wetMats.push({ mat: sideMat, dry: 0.9, wet: 0.35, dryColor: new THREE.Color(1, 1, 1), wetColor: new THREE.Color(0.7, 0.7, 0.72) });
  for (const line of [-80, 80]) for (const ax of ['z', 'x']) for (const [a0, b0, ca, cb] of pieces(lineOf(ax, line))) {
    const a = a0 + (ca ? ROAD_W / 2 + 3 : 0), b = b0 - (cb ? ROAD_W / 2 + 3 : 0);
    if (a < -240 || b > 240) continue;
    const len = b - a, sg = new THREE.BoxGeometry(3, 0.16, len);
    for (const s of [1, -1]) {
      if (ax === 'z') mesh(sg, sideMat, line + s * (ROAD_W / 2 + 1.5), 0.08, (a + b) / 2, root, { cast: false });
      else { const m2 = mesh(sg, sideMat, (a + b) / 2, 0.08, line + s * (ROAD_W / 2 + 1.5), root, { cast: false }); m2.rotation.y = Math.PI / 2; }
    }
  }

  // ---------- 材質：大樓 ----------
  const facades = { office: [facadeTex('office', 1), facadeTex('office', 2)], apartment: [facadeTex('apartment', 3), facadeTex('apartment', 4)], brick: [facadeTex('brick', 5)], industrial: [facadeTex('industrial', 6)] };
  const roofMat = stdMat({ color: 0x55575a, roughness: 0.9 });
  const keepAway = [...DEPOTS.flatMap((d) => [[d.x, d.z, 34], [d.bx, d.bz, 40]]), [SPAWN.x, SPAWN.z, 30], [GARAGE_BLD.x, GARAGE_BLD.z, 30], [GAS.x, GAS.z, 34]];
  const free = (x, z, sx, sz, margin = 4) => {
    if (Math.abs(x) + sx / 2 > 452 || Math.abs(z) + sz / 2 > 452) return false;
    if (boxNearRoad(x, z, sx / 2, sz / 2, ROAD_W / 2 + 5)) return false;
    if (keepAway.some(([kx, kz, d]) => Math.hypot(x - kx, z - kz) < d + Math.max(sx, sz) / 2)) return false;
    if (nearStruct(x, z, Math.hypot(sx, sz) / 2 + 3)) return false; // 高架橋、匝道底下不蓋房子
    return !boxes.some((b) => x + sx / 2 + margin > b.minx && x - sx / 2 - margin < b.maxx && z + sz / 2 + margin > b.minz && z - sz / 2 - margin < b.maxz);
  };
  const addBox = (x, z, sx, sz) => boxes.push({ minx: x - sx / 2, maxx: x + sx / 2, minz: z - sz / 2, maxz: z + sz / 2 });
  const building = (x, z, sx, sy, sz, type, ry = 0) => {
    const f = facades[type][Math.floor(R() * facades[type].length)];
    const map = f.map.clone(), emi = f.emi.clone();
    for (const t of [map, emi]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(sx / 6)) / 2, Math.max(1, Math.round(sy / 3)) / 4); t.needsUpdate = true; }
    const tint = type === 'office' ? 0xffffff : new THREE.Color().setHSL(0.08 + R() * 0.06, 0.15 + R() * 0.2, 0.75 + R() * 0.2);
    const mat = stdMat({ map, emissiveMap: emi, emissive: 0xffffff, emissiveIntensity: 0, color: tint, roughness: type === 'office' ? 0.2 : 0.85, metalness: type === 'office' ? 0.5 : 0.05 });
    nightMats.push({ mat, on: 0.85 });
    mesh(new THREE.BoxGeometry(sx, sy, sz), [mat, mat, roofMat, roofMat, mat, mat], x, sy / 2, z, root, { ry });
    mesh(new THREE.BoxGeometry(sx + 0.5, 0.5, sz + 0.5), roofMat, x, sy + 0.25, z, root, { ry });
    // 屋頂冷氣、水塔
    for (let i = 0; i < 2 + Math.floor(R() * 3); i++) mesh(new THREE.BoxGeometry(1.5 + R() * 2, 1 + R(), 1.5 + R() * 2), roofMat, x + (R() - 0.5) * (sx - 4), sy + 1, z + (R() - 0.5) * (sz - 4), root);
    addBox(x, z, sx, sz);
  };
  const shed = (x, z, sx, sy, sz, color, ry = 0, board = null, boardColor = '#1d3557') => {
    const t = corrugatedTex(color, Math.floor(R() * 100)); t.repeat.set(sx / 8, sy / 8);
    const mat = pbrDetail(stdMat({ map: t, roughness: 0.55, metalness: 0.4 }), 'public/assets/buildings/CorrugatedSteel005', sx / 3, sy / 3, 0.9);
    mesh(new THREE.BoxGeometry(sx, sy, sz), [mat, mat, roofMat, roofMat, mat, mat], x, sy / 2, z, root, { ry });
    // 鐵捲門
    const door = stdMat({ map: corrugatedTex('#9aa0a6', 9), roughness: 0.5, metalness: 0.5 });
    const dw = Math.min(6, sx * 0.4);
    const dg = new THREE.BoxGeometry(dw, Math.min(5, sy * 0.6), 0.2);
    const d = new THREE.Mesh(dg, door);
    const c = Math.cos(ry), s = Math.sin(ry), off = sz / 2 + 0.05;
    d.position.set(x + s * off, Math.min(5, sy * 0.6) / 2, z + c * off); d.rotation.y = ry; root.add(d);
    if (board) {
      const bt = boardTex(board, boardColor);
      const bm = stdMat({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5 });
      nightMats.push({ mat: bm, on: 1.2 });
      const bg = new THREE.BoxGeometry(Math.min(sx * 0.8, 14), 3, 0.3);
      const b = new THREE.Mesh(bg, [roofMat, roofMat, roofMat, roofMat, bm, bm]);
      b.position.set(x + s * (off + 0.2), sy + 1.8, z + c * (off + 0.2)); b.rotation.y = ry; b.castShadow = true; root.add(b);
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2), roofMat); pole.position.set(x + s * off, sy + 0.5, z + c * off); root.add(pole);
    }
    addBox(x, z, Math.abs(c) > 0.5 ? sx : sz, Math.abs(c) > 0.5 ? sz : sx);
  };

  // ---------- 送貨點 ----------
  const apron = concreteTex(); apron.repeat.set(3, 3);
  const apronMat = pbrDetail(stdMat({ map: apron, roughness: 0.85 }), 'public/assets/roads/Concrete034', 4, 4, 0.9, true);   // v47：水泥路面（ambientCG Concrete034）
  wetMats.push({ mat: apronMat, dry: 0.85, wet: 0.25, dryColor: new THREE.Color(1, 1, 1), wetColor: new THREE.Color(0.7, 0.7, 0.72) });
  const bayTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.strokeStyle = '#f2c200'; ctx.lineWidth = 16; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.save(); ctx.beginPath(); ctx.rect(12, 12, w - 24, 60); ctx.clip();
    for (let x = -60; x < w; x += 40) { ctx.fillStyle = '#f2c200'; ctx.beginPath(); ctx.moveTo(x, 72); ctx.lineTo(x + 20, 72); ctx.lineTo(x + 80, 12); ctx.lineTo(x + 60, 12); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = 'rgba(242,194,0,.9)'; ctx.font = `bold 70px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('裝卸區', w / 2, h / 2 + 25);
  });
  const bayMat = new THREE.MeshStandardMaterial({ map: bayTex, transparent: true, roughness: 0.7, depthWrite: false });
  const pg = new THREE.PlaneGeometry(24, 24); pg.rotateX(-Math.PI / 2);
  for (const d of DEPOTS) {
    if (d.kind === 'lumber') continue; // 林場在 highway.js 蓋
    mesh(pg, apronMat, d.x, 0.03, d.z, root, { cast: false });
    const bay = mesh(pg, bayMat, d.x, 0.05, d.z, root, { cast: false });
    const ry = Math.atan2(d.x - d.bx, d.z - d.bz); // 建築物朝向裝卸區
    bay.rotation.y = ry;
    const label = `${d.name}`;
    // v47：倉庫／廠房模型。正面離裝卸區中心 14.5 公尺，門朝裝卸區
    const dx0 = Math.sin(ry), dz0 = Math.cos(ry); // 從建築指向裝卸區
    const put = (name, { sc = 1, side = 0, back = 14.5, board = true, by = null, col = true } = {}) => {
      const b = ENV[name].box, w = sizeOf(name).x * sc, dp = sizeOf(name).z * sc, off = back + b.max.z * sc;
      const x = d.x - dx0 * off + dz0 * side, z = d.z - dz0 * off - dx0 * side;
      place(root, name, x, 0, z, ry, { sc });
      const along = Math.abs(dz0) > 0.5; if (col) addBox(x - dx0 * (b.max.z + b.min.z) * -0.5 * sc, z - dz0 * (b.max.z + b.min.z) * -0.5 * sc, along ? w - 0.6 : dp - 1.4, along ? dp - 1.4 : w - 0.6);
      if (board) {
        const bt = boardTex(label, d.color, '#ffffff', 1024, 192), bm = stdMat({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5 }); nightMats.push({ mat: bm, on: 1.2 });
        const f = b.max.z * sc + (by === null ? -1.6 : 0.1), m = mesh(new THREE.BoxGeometry(Math.min(13, w * 0.7), Math.min(13, w * 0.7) * 0.19, 0.3), [roofMat, roofMat, roofMat, roofMat, bm, bm], x + dx0 * f, (by === null ? b.max.y * sc + 0.6 : by), z + dz0 * f, root, { ry }); m.castShadow = true;
      }
      return { x, z };
    };
    const yard = (x, z, w, dd) => {
      const g = new THREE.PlaneGeometry(w, dd); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 24, uv.getY(i) * dd / 24);
      mesh(g, apronMat, x, 0.022, z, root, { cast: false }); YARDS.push({ x, z, w, d: dd });
    };
    const docks = (name, n, sc = 1) => { // 卸貨碼頭門＋棧板＋堆高機
      { const al = Math.abs(dz0) > 0.5, o = 20; yard(d.x - dx0 * o, d.z - dz0 * o, al ? 42 : 28, al ? 28 : 42); }
      const c = put(name, { sc, by: ENV[name].box.max.y * sc - 2.1 }), f = ENV[name].box.max.z * sc - 1.0, W = sizeOf(name).x * sc;
      for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * Math.min(5.6, (W - 3) / n); place(root, 'dockdoor', c.x + dx0 * f + dz0 * a, 0, c.z + dz0 * f - dx0 * a, ry); }
      const spot = (nm, a, o, r) => place(root, nm, d.x - dx0 * o + dz0 * a, 0, d.z - dz0 * o - dx0 * a, ry + r);
      if (has('forklift')) { spot('forklift', W / 2 - 2, 11.2, 2.4); for (const [a, o] of [[-W / 2 + 1.5, 12.8], [-W / 2 + 3, 12.8], [-W / 2 + 1.6, 11.6]]) spot('pallet', a, o, a); }
    };
    if (has('wh_big') && has('row_a')) {
      const n = { port: 'wh_big', quay: null, farm: 'wh_farm', factory: 'ind_saw', site: 'ind_workshop' }[d.kind];
      if (d.kind === 'shop') {
        if (/商圈|冰果/.test(d.name)) { const nm = d.name.includes('商圈') ? 'row_b' : 'row_a'; put(nm, { by: 8.2 }); }
        else docks(d.name.includes('冷鏈') ? 'wh_cold' : 'wh_big', 4);
      } else if (d.kind === 'factory') put(n, { sc: 0.82, by: 4.6 });
      else if (d.kind === 'site') put(n, { by: 4.9 });
      else if (n) docks(n, d.kind === 'farm' ? 3 : 4);
    }
    if (d.kind === 'port') {
      if (has('cont40')) {
        yard(-283, 168, 46, 126);
        for (let i = 0; i < 6; i++) for (let k = 0, kk = 1 + Math.floor(R() * 3); k < kk; k++) cont(-282 + (i % 3) * 3, k * 2.62, 212 + Math.floor(i / 3) * 14);
        for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) cont(-282 + i * 3, k * 2.62, 118);
        addBox(-279, 219, 10, 28); addBox(-277.5, 118, 13, 12);
        place(root, 'rtg', -284, 0, 191, 0, { sc: 1.15 }); for (const sx of [-297, -271]) addBox(sx, 191, 2.4, 14);
        continue;
      }
      shed(d.bx - 4, d.bz, 26, 10, 14, '#8d9aa6', ry, label, d.color);
      const cc = ['#b03a2e', '#1f618d', '#239b56', '#d4ac0d', '#7d3c98', '#ca6f1e', '#566573'];
      const cg = new THREE.BoxGeometry(2.5, 2.6, 12);
      const ctex = cc.map((c, i) => { const t = corrugatedTex(c, i); t.repeat.set(3, 1); return stdMat({ map: t, roughness: 0.6, metalness: 0.35 }); });
      for (let i = 0; i < 6; i++) for (let k = 0; k < 1 + Math.floor(R() * 3); k++) {
        const x = -282 + (i % 3) * 3, z = 212 + Math.floor(i / 3) * 14;
        mesh(cg, ctex[Math.floor(R() * cc.length)], x, 1.3 + k * 2.6, z, root);
      }
      addBox(-279, 219, 10, 28);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) mesh(cg, ctex[Math.floor(R() * cc.length)], -282 + i * 3, 1.3 + k * 2.6, 118, root);
      addBox(-277.5, 118, 13, 12);
      // 岸邊起重機
      const crane = stdMat({ color: 0xd35400, roughness: 0.6, metalness: 0.4 });
      for (const [x, z] of [[-292, 185], [-292, 197], [-276, 185], [-276, 197]]) mesh(new THREE.BoxGeometry(0.8, 28, 0.8), crane, x, 14, z, root);
      mesh(new THREE.BoxGeometry(22, 1.5, 1.2), crane, -284, 28, 185, root); mesh(new THREE.BoxGeometry(22, 1.5, 1.2), crane, -284, 28, 197, root);
      mesh(new THREE.BoxGeometry(1.2, 1.5, 34), crane, -284, 30, 191, root);
    } else if (d.kind === 'quay') {
      // 貨櫃碼頭：岸邊橋式起重機、貨櫃堆場
      if (has('sts_crane')) {
        yard(-438, 160, 58, 146);
        for (const [x0, z0] of [[-440, 106], [-440, 214]]) {
          for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0, kk = 1 + Math.floor(R() * 4); k < kk; k++) cont(x0 + i * 3, k * 2.62, z0 + j * 13);
          addBox(x0 + 4.5, z0 + 6.5, 13, 27);
        }
        for (const cz of [140, 182]) {
          place(root, 'sts_crane', -456, 0, cz); cont(-482, 12.3, cz, Math.PI); conts[conts.length - 1].y = 12.3;
          for (const [lx, lz] of [[-451, cz - 6], [-451, cz + 6], [-461, cz - 6], [-461, cz + 6]]) addBox(lx, lz, 1.6, 5);
        }
      } else {
      const cc = ['#b03a2e', '#1f618d', '#239b56', '#d4ac0d', '#7d3c98', '#ca6f1e', '#566573', '#e5e7e9'];
      const cg = new THREE.BoxGeometry(2.5, 2.6, 12);
      const ctex = cc.map((c, i) => { const t = corrugatedTex(c, i + 3); t.repeat.set(3, 1); return stdMat({ map: t, roughness: 0.55, metalness: 0.35 }); });
      for (const [x0, z0] of [[-440, 106], [-440, 214]]) {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 1 + Math.floor(R() * 3); k++) mesh(cg, ctex[Math.floor(R() * cc.length)], x0 + i * 3, 1.3 + k * 2.6, z0 + j * 13, root);
        addBox(x0 + 4.5, z0 + 6.5, 13, 27);
      }
      const crane = stdMat({ color: 0x1565c0, roughness: 0.55, metalness: 0.45 }), white = stdMat({ color: 0xf2f2f2, roughness: 0.5 });
      for (const cz of [140, 182]) {
        for (const [lx, lz] of [[-451, cz - 6], [-451, cz + 6], [-461, cz - 6], [-461, cz + 6]]) { mesh(new THREE.BoxGeometry(1.1, 34, 1.1), crane, lx, 17, lz, root); addBox(lx, lz, 1.4, 1.4); }
        for (const lz of [cz - 6, cz + 6]) mesh(new THREE.BoxGeometry(70, 2.2, 1.4), crane, -470, 34, lz, root); // 伸到海上的吊臂
        mesh(new THREE.BoxGeometry(6, 3, 13.4), white, -456, 31, cz, root);
        const tro = mesh(new THREE.BoxGeometry(3, 1.6, 4), stdMat({ color: 0x263238 }), -490, 32.2, cz, root);
        mesh(new THREE.CylinderGeometry(0.05, 0.05, 18, 6), stdMat({ color: 0x222222 }), -490, 23, cz, root);
        mesh(cg, ctex[Math.floor(R() * cc.length)], -490, 13, cz, root).rotation.y = Math.PI / 2;
      }
      }
      const bt = boardTex('⚓ ' + DEPOTS[11].name, '#0d47a1', '#ffffff', 1024, 160);
      const bm = stdMat({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.15 }); nightMats.push({ mat: bm, on: 1.3 });
      const sg = new THREE.Group(); sg.position.set(-412, 0, 146); sg.rotation.y = Math.PI / 2; root.add(sg);
      mesh(new THREE.BoxGeometry(8, 1.4, 0.15), bm, 0, 4.4, 0, sg); for (const px of [-3, 3]) mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 8), stdMat({ color: 0x8a9096 }), px, 2.2, 0, sg);
    } else if (d.kind === 'farm') {
      if (!has('wh_farm')) shed(d.bx, d.bz, 18, 9, 14, '#8e2b1f', ry, label, d.color);
      const silo = stdMat({ color: 0xcfd3d6, roughness: 0.4, metalness: 0.7 });
      if (has('grainbin')) { for (const x of [d.bx + 18, d.bx + 26]) { place(root, 'grainbin', x, 0, d.bz - 2, 0, { sc: [0.62, 1, 0.62] }); addBox(x, d.bz - 2, 6, 6); } for (let i = 0; i < 4; i++) place(root, 'polytunnel', 203 + i * 6.6, 0, -282, 0, { sc: 1.15 }); addBox(213, -282, 27, 13); }
      else for (const x of [d.bx + 15, d.bx + 21]) { mesh(new THREE.CylinderGeometry(2.6, 2.6, 13, 24), silo, x, 6.5, d.bz - 2, root); mesh(new THREE.ConeGeometry(2.8, 2, 24), silo, x, 14, d.bz - 2, root); addBox(x, d.bz - 2, 5.2, 5.2); }
      const ft = fieldTex(); ft.repeat.set(4, 2);
      const fm = stdMat({ map: ft, roughness: 1 });
      for (const [x, z] of [[105, -280], [215, -282], [118, -205], [205, -205]]) { const f = mesh(new THREE.PlaneGeometry(36, 26), fm, x, 0.03, z, root, { cast: false }); f.rotation.x = -Math.PI / 2; }
      // v27：風力發電機（葉片會轉）
      const tw = stdMat({ color: 0xf4f6f7, roughness: 0.35, metalness: 0.2 });
      const bladeG = new THREE.BoxGeometry(0.9, 17, 0.25); bladeG.translate(0, 8.5, 0);
      for (const [x, z] of [[120, -436], [168, -442], [214, -434]]) {
        mesh(new THREE.CylinderGeometry(0.9, 1.6, 44, 16), tw, x, 22, z, root); addBox(x, z, 3.4, 3.4);
        mesh(new THREE.BoxGeometry(2.2, 2.2, 5), tw, x, 44.5, z + 0.8, root);
        const hub = new THREE.Group(); hub.position.set(x, 44.5, z - 2); hub.userData.ph = x; root.add(hub);
        for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(bladeG, tw); b.rotation.z = (k * Math.PI * 2) / 3; b.castShadow = true; hub.add(b); }
        anim.blades.push(hub);
      }
    } else if (d.kind === 'factory') {
      if (!has('ind_saw')) shed(d.bx + 2, d.bz, 30, 13, 18, '#9aa4ad', ry, label, d.color);
      if (has('ind_plant')) { place(root, 'ind_plant', d.bx + 34, 0, 40, -Math.PI / 2, { sc: 0.9 }); addBox(d.bx + 34, 40, 28, 40); }
      const ch = stdMat({ color: 0x7b7d80, roughness: 0.8 });
      for (const z of [d.bz - 24, d.bz + 24]) { mesh(new THREE.CylinderGeometry(1.2, 1.5, 30, 16), ch, d.bx + 4, 15, z, root); mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.5, 16), stdMat({ map: stripeTex('#c62828', '#eeeeee', 6) }), d.bx + 4, 28, z, root); addBox(d.bx + 4, z, 3, 3);
        // v27：煙囪冒煙
        const smokeTex = canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(235,235,235,1)'); g.addColorStop(1, 'rgba(235,235,235,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
        for (let k = 0; k < 7; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.4 })); sp.userData = { x: d.bx + 4, y: 31, z, life: k * 1.3 }; root.add(sp); anim.smoke.push(sp); }
      }
      // v27：儲槽、管線架
      const tank = stdMat({ color: 0xdfe3e6, roughness: 0.35, metalness: 0.6 });
      for (const [tx, tz] of [[d.bx + 22, d.bz - 40], [d.bx + 22, d.bz - 52]]) { mesh(new THREE.CylinderGeometry(5, 5, 9, 28), tank, tx, 4.5, tz, root); addBox(tx, tz, 10, 10); }
      const pipe = stdMat({ color: 0xb0792f, roughness: 0.5, metalness: 0.6 });
      for (let k = 0; k < 3; k++) { const pp = mesh(new THREE.CylinderGeometry(0.35, 0.35, 30, 10), pipe, d.bx + 14, 5 + k * 0.9, d.bz - 32, root); pp.rotation.z = Math.PI / 2; pp.rotation.y = Math.PI / 2; }
    } else if (d.kind === 'site') {
      if (!has('ind_workshop')) shed(d.bx, d.bz - 4, 14, 7, 10, '#c9b18b', ry, label, d.color);
      GRAVEL_ZONES.push({ x: d.x - 30, z: d.z - 6, w: 34, d: 40 });
      const gm = stdMat({ map: gravelTex([150, 130, 100]), roughness: 1 }); gm.map.repeat.set(6, 6);
      const gp = mesh(new THREE.PlaneGeometry(34, 40), gm, d.x - 30, 0.03, d.z - 6, root, { cast: false }); gp.rotation.x = -Math.PI / 2;
      const sand = stdMat({ map: gravelTex([196, 170, 120]), roughness: 1 }); sand.map.repeat.set(3, 3);
      const sg = stdMat({ map: gravelTex([120, 118, 112]), roughness: 1 }); sg.map.repeat.set(3, 3);
      for (const [x, z, r, h, m] of [[-198, -118, 6, 4.5, sand], [-198, -100, 5, 3.8, sg], [-186, -96, 4, 3, sand]]) { mesh(new THREE.ConeGeometry(r, h, 20), m, x, h / 2, z, root); addBox(x, z, r * 1.2, r * 1.2); }
      // 鋼筋堆
      const rebar = stdMat({ color: 0x6b4a33, roughness: 0.6, metalness: 0.7 });
      const rg = new THREE.CylinderGeometry(0.08, 0.08, 12, 6); rg.rotateX(Math.PI / 2);
      for (let i = 0; i < 30; i++) mesh(rg, rebar, -206 + (i % 10) * 0.2, 0.1 + Math.floor(i / 10) * 0.18, -100, root, { cast: false });
      // 怪手
      const yel = stdMat({ color: 0xf2b705, roughness: 0.45, metalness: 0.3 });
      const ex = new THREE.Group(); ex.position.set(-182, 0, -116); ex.rotation.y = 0.8; root.add(ex);
      mesh(new THREE.BoxGeometry(3.2, 1, 4.6), stdMat({ color: 0x222222, roughness: 0.8 }), 0, 0.5, 0, ex);
      mesh(new THREE.BoxGeometry(2.8, 1.4, 3.2), yel, 0, 1.7, -0.3, ex);
      mesh(new THREE.BoxGeometry(1.2, 1.4, 1.2), stdMat({ color: 0x1a2630, roughness: 0.1, metalness: 0.5 }), -0.6, 2.9, 0.4, ex);
      const arm = mesh(new THREE.BoxGeometry(0.5, 0.5, 5), yel, 0.6, 3.3, 2.8, ex); arm.rotation.x = -0.45;
      const arm2 = mesh(new THREE.BoxGeometry(0.4, 0.4, 3.5), yel, 0.6, 3.3, 5.8, ex); arm2.rotation.x = 0.9;
      mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), stdMat({ color: 0x333333, metalness: 0.7, roughness: 0.4 }), 0.6, 1.2, 6.6, ex);
      addBox(-182, -116, 6, 6);
      // 塔吊
      if (has('towercrane')) { place(root, 'towercrane', -205, 0, -135, 0.9, { sc: 1.7 }); addBox(-205, -135, 8, 8); } else {
      const tc = stdMat({ color: 0xe8b500, roughness: 0.5, metalness: 0.5 });
      mesh(new THREE.BoxGeometry(1.6, 40, 1.6), tc, -205, 20, -135, root);
      mesh(new THREE.BoxGeometry(34, 1.2, 1.2), tc, -195, 40, -135, root);
      mesh(new THREE.BoxGeometry(3, 2.5, 3), stdMat({ color: 0x888888 }), -216, 38.5, -135, root);
      addBox(-205, -135, 3, 3);
      }
      // 紐澤西護欄
      if (has('jersey')) { scatter(root, 'jersey', [0, 1, 2, 3, 4].map((i) => ({ x: -146, z: -128 + i * 3.05, ry: Math.PI / 2 }))); scatter(root, 'waterbar', [0, 1, 2].map((i) => ({ x: -146 + (i % 2) * 0.1, z: -111 + i * 2.1, ry: Math.PI / 2 }))); scatter(root, 'barricade', [{ x: -149, z: -132, ry: 0.3 }, { x: -176, z: -132, ry: -0.2 }]); scatter(root, 'cones', [{ x: -150, z: -134 }, { x: -172, z: -133, ry: 1 }]); }
      const bar = stdMat({ map: stripeTex('#d62828', '#f2f2f2', 6), roughness: 0.7 });
      if (!has('jersey')) for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(0.6, 0.9, 2), bar, -146, 0.45, -128 + i * 2.2, root);
    } else if (!has('wh_big') || !has('row_a')) {
      // 商店：一樓玻璃、上面住家
      const ofs = facades.apartment[0];
      const mm = stdMat({ map: ofs.map.clone(), emissiveMap: ofs.emi.clone(), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.8 });
      mm.map.wrapS = mm.map.wrapT = mm.emissiveMap.wrapS = mm.emissiveMap.wrapT = THREE.RepeatWrapping; mm.map.repeat.set(1.5, 1); mm.emissiveMap.repeat.set(1.5, 1); mm.map.needsUpdate = mm.emissiveMap.needsUpdate = true;
      nightMats.push({ mat: mm, on: 1.3 });
      const g = new THREE.Group(); g.position.set(d.bx, 0, d.bz); g.rotation.y = ry; root.add(g);
      mesh(new THREE.BoxGeometry(18, 9, 14), [mm, mm, roofMat, roofMat, mm, mm], 0, 7.5, 0, g);
      const glass = new THREE.MeshPhysicalMaterial({ color: 0x223440, roughness: 0.05, metalness: 0.2, emissive: 0xfff0d0, emissiveIntensity: 0.05, clearcoat: 1 });
      nightMats.push({ mat: glass, on: 0.6 });
      mesh(new THREE.BoxGeometry(18, 3, 14), glass, 0, 1.5, 0, g);
      mesh(new THREE.BoxGeometry(19, 0.4, 2), stdMat({ color: d.color, roughness: 0.5 }), 0, 3.2, 7.5, g);
      const bt = boardTex(d.name, d.color);
      const bm = stdMat({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.15 }); nightMats.push({ mat: bm, on: 1.5 });
      const b = mesh(new THREE.BoxGeometry(10, 2.4, 0.3), [roofMat, roofMat, roofMat, roofMat, bm, roofMat], 0, 4.8, 7.2, g);
      b.castShadow = false;
      addBox(d.bx, d.bz, 18, 18);
    }
  }

  // ---------- 加油站 ----------
  {
    mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), apronMat, GAS.x, 0.03, GAS.z, root, { cast: false });
    if (has('gas_canopy') && has('cstore')) {
      place(root, 'gas_canopy', GAS.x, 0, GAS.z); for (const dx of [-4, 4]) for (const dz of [-1.7, 1.7]) place(root, 'dispenser', GAS.x + dx, 0.2, GAS.z + dz, Math.PI / 2);
      place(root, 'pricesign', GAS.x - 12.5, 0, GAS.z - 12, Math.PI / 2, { sc: 1.35 }); place(root, 'airwater', GAS.x + 10, 0, GAS.z - 10, -0.6, { sc: 1.1 });
      place(root, 'cstore', GAS.x + 20, 0, GAS.z, -Math.PI / 2); addBox(GAS.x + 20, GAS.z, 10, 14); scatter(root, 'cones', [{ x: GAS.x + 12, z: GAS.z + 11, ry: 0.5 }]);
    } else {
    const white = stdMat({ color: 0xf0f0f0, roughness: 0.4 });
    const red = stdMat({ color: 0xc62828, roughness: 0.4 });
    mesh(new THREE.BoxGeometry(18, 0.8, 13), white, GAS.x, 6.4, GAS.z, root);
    mesh(new THREE.BoxGeometry(18.2, 0.5, 13.2), red, GAS.x, 6.0, GAS.z, root);
    const under = stdMat({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.0 }); nightMats.push({ mat: under, on: 2.5 });
    for (const dx of [-5, 0, 5]) mesh(new THREE.BoxGeometry(1.5, 0.05, 8), under, GAS.x + dx, 5.73, GAS.z, root, { cast: false });
    for (const [dx, dz] of [[-7, -4.5], [7, -4.5], [-7, 4.5], [7, 4.5]]) mesh(new THREE.BoxGeometry(0.5, 6, 0.5), white, GAS.x + dx, 3, GAS.z + dz, root);
    for (const dx of [-4, 4]) {
      mesh(new THREE.BoxGeometry(1.2, 0.3, 4), white, GAS.x + dx, 0.15, GAS.z, root);
      mesh(new THREE.BoxGeometry(0.9, 2, 0.6), red, GAS.x + dx, 1.3, GAS.z, root);
      mesh(new THREE.BoxGeometry(0.7, 0.4, 0.62), stdMat({ color: 0x111111, emissive: 0x30ff60, emissiveIntensity: 0.6 }), GAS.x + dx, 1.9, GAS.z, root);
    }
    shed(GAS.x + 20, GAS.z, 10, 5, 14, '#e8e8e8', -Math.PI / 2, '全日便利商店', '#2e7d32');
    const bt = boardTex('⛽ 加油站', '#c62828');
    const bm = stdMat({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.2 }); nightMats.push({ mat: bm, on: 1.5 });
    mesh(new THREE.BoxGeometry(0.5, 9, 0.5), white, GAS.x - 12, 4.5, GAS.z - 12, root);
    mesh(new THREE.BoxGeometry(6, 1.6, 0.3), bm, GAS.x - 12, 9.5, GAS.z - 12, root, { ry: Math.PI / 2 });
    }
  }
  // 改裝廠（車庫外觀）
  shed(GARAGE_BLD.x, GARAGE_BLD.z, 16, 9, 20, '#3d4a57', -Math.PI / 2, '🔧 XC卡車改裝廠', '#1d3557');

  // ---------- v78：大都市的地標大樓（台北、高雄） ----------
  const ST = COUNTY.style, METRO = ST === 'metro', RURAL = ST === 'rural', TOWN = ST === 'town';
  if (METRO) {
    const spot = [[160, -160], [-160, -160], [160, 160], [-160, 160], [0, -160]].find(([x, z]) => free(x, z, 40, 40, 2));
    if (spot) {
      const [lx, lz] = spot, glass = stdMat({ color: 0x5f8fa6, roughness: 0.12, metalness: 0.75 }), trim = stdMat({ color: 0x2c3a44, roughness: 0.4, metalness: 0.6 });
      const lit = stdMat({ color: 0x223, emissive: 0xffd27a, emissiveIntensity: 0, roughness: 0.5 }); nightMats.push({ mat: lit, on: 1.6 });
      building(lx, lz, 30, 26, 30, 'office'); // 底座
      if (COUNTY.id === 'kaohsiung') { // 兩隻腳撐起上面的塔
        for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(9, 90, 22), glass, lx + s * 8, 26 + 45, lz, root);
        mesh(new THREE.BoxGeometry(28, 10, 24), trim, lx, 120, lz, root);
        mesh(new THREE.BoxGeometry(16, 60, 16), glass, lx, 155, lz, root); mesh(new THREE.BoxGeometry(17, 1.2, 17), lit, lx, 185.6, lz, root);
        mesh(new THREE.CylinderGeometry(0.4, 0.9, 22, 8), trim, lx, 197, lz, root);
      } else { // 一節一節往上疊（像竹節）
        let y = 26;
        mesh(new THREE.BoxGeometry(22, 40, 22), glass, lx, y + 20, lz, root); y += 40;
        for (let i = 0; i < 8; i++) { const g = new THREE.CylinderGeometry(13.5, 10, 14, 4, 1); g.rotateY(Math.PI / 4); mesh(g, glass, lx, y + 7, lz, root); mesh(new THREE.BoxGeometry(19.5, 0.8, 19.5), i % 2 ? trim : lit, lx, y + 14.2, lz, root); y += 14.6; }
        mesh(new THREE.BoxGeometry(12, 14, 12), glass, lx, y + 7, lz, root); mesh(new THREE.CylinderGeometry(0.5, 1.4, 40, 8), trim, lx, y + 34, lz, root);
      }
      addBox(lx, lz, 30, 30);
    }
  }
  // ---------- v84：每個縣市的地標 ----------
  { const L = buildLandmark(look().mark, { root, stdMat, night: (mat, on) => nightMats.push({ mat, on }), th: terrainHeight }); LANDMARK.cur = L; }
  // ---------- 隨機大樓 ----------
  let placed = 0, tries = 0;
  if (has('row_a') && has('ind_docks')) {
    // v47：沿街排（正面朝馬路）→ 市區是透天厝、公寓、辦公大樓，郊區是透天厝、廠房
    let inT = [['row_a', 3], ['row_b', 3], ['row_d', 3], ['apt_balcony', 2], ['apt_corner', 2], ['apt_modern', 1.5], ['off_brick', 1.5], ['off_glass', 1], ['off_fin', 1.5], ['off_terrace', 0.8], ['apt_tower', 0.7]];
    // v78：大都市高樓多、小城鎮少高樓、鄉下幾乎都是透天厝
    if (METRO) inT = [['row_d', 1], ['apt_balcony', 1.5], ['apt_corner', 1.5], ['apt_modern', 2.5], ['off_brick', 1.5], ['off_glass', 3.5], ['off_fin', 3], ['off_terrace', 1.5], ['apt_tower', 3.5]];
    else if (TOWN) inT = inT.filter(([n]) => !['off_glass', 'apt_tower'].includes(n));
    else if (RURAL) inT = [['row_a', 3], ['row_b', 3], ['row_c', 3], ['row_d', 2], ['apt_balcony', 0.8], ['cstore', 1]];
    const BL = look().build; // v84：街景依縣市（新北桃園高雄多高樓、鄉下多透天、台南嘉義紅磚老街）
    if (BL === 'tall' && !METRO) inT = inT.map(([n, w]) => [n, ['apt_tower', 'off_glass', 'apt_modern', 'off_fin'].includes(n) ? w * 2.5 : w]).concat(inT.some(([n]) => n === 'apt_tower') ? [] : [['apt_tower', 2.5], ['off_glass', 2]]);
    else if (BL === 'low') inT = inT.filter(([n]) => !['off_glass', 'apt_tower', 'off_fin'].includes(n)).map(([n, w]) => [n, n.startsWith('row') ? w * 1.6 : w]);
    else if (BL === 'brick') inT = inT.filter(([n]) => !['off_glass', 'apt_tower'].includes(n)).map(([n, w]) => [n, n === 'off_brick' ? w * 3 + 2 : n.startsWith('row') ? w * 1.4 : w]);
    const outT = [['row_a', 2], ['row_b', 1.6], ['row_c', 2.4], ['row_d', 1], ['apt_gallery', 1], ['cstore', 0.9], ['ind_workshop', 2.4], ['ind_cold', 0.9], ['ind_docks', 1], ['ind_saw', 0.6], ['ind_frame', 1.2]];
    const SC = { apt_tower: 0.72, ind_cold: 0.75, ind_docks: 0.72, ind_saw: 0.75, apt_gallery: 0.85, ind_frame: 0.8 };
    const pick = (T) => { let t = R() * T.reduce((a, b) => a + b[1], 0); for (const [n, w] of T) { t -= w; if (t <= 0) return n; } return T[0][0]; };
    const put2 = (name, x, z, ry, margin) => {
      const sc = SC[name] || 1, b = ENV[name].box, w = sizeOf(name).x * sc, dp = sizeOf(name).z * sc, along = Math.abs(Math.cos(ry)) > 0.5, cy = (b.max.z + b.min.z) / 2 * sc;
      const cx = x + Math.sin(ry) * cy, cz = z + Math.cos(ry) * cy, sx = along ? w : dp, sz = along ? dp : w;
      if (!free(cx, cz, sx, sz, margin)) return 0;
      place(root, name, x, 0, z, ry, { sc }); addBox(cx, cz, sx - 0.8, sz - 0.8); placed++; return w;
    };
    const maxN = Math.round((low ? 105 : quality === 'low' ? 130 : 185) * (METRO ? 1.15 : RURAL ? 0.6 : TOWN ? 0.85 : 1))
      + Math.min(low ? 30 : 80, Math.round(LINES.reduce((t, L) => t + (L.base ? 0 : L.spans.reduce((u, [p, q]) => u + q - p, 0)), 0) / 45)); // v79：街道多的縣市房子也多一點
    const INNER = METRO ? 260 : 170; // 市中心範圍
    const fronts = [];
    for (const line of [-80, 80, -240, 240, -400, 400]) for (const ax of ['z', 'x']) for (const side of [1, -1]) fronts.push([line, ax, side, -440, 440]);
    for (const L of LINES) if (!L.base) for (const [a0, b0] of L.spans) for (const side of [1, -1]) fronts.push([L.at, L.axis, side, Math.max(-440, a0), Math.min(440, b0)]); // v79：縣市自己的街道兩旁也蓋房子
    for (const [line, ax, side, f0, f1] of fronts) {
      for (let a = f0; a < f1 && placed < maxN;) {
        const inner = Math.abs(line) < INNER && Math.abs(a) < INNER + 5;
        if (R() < (inner ? 0.12 : 0.4)) { a += 14; continue; }
        const name = pick(inner ? inT : outT), sc = SC[name] || 1, w = sizeOf(name).x * sc, off = ROAD_W / 2 + 5.3 + ENV[name].box.max.z * sc, c = line + side * off;
        const ry = ax === 'z' ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0);
        const ok = ax === 'z' ? put2(name, c, a + w / 2, ry, 0.6) : put2(name, a + w / 2, c, ry, 0.6);
        a += ok ? ok + 1 + R() * 4 : 5;
      }
    }
    // 街廓裡面再補一些
    for (let i = 0; i < 1200 && placed < maxN + 25; i++) {
      const x = (R() * 2 - 1) * 440, z = (R() * 2 - 1) * 440, inner = Math.max(Math.abs(x), Math.abs(z)) < INNER;
      put2(pick(inner ? inT : outT), x, z, Math.floor(R() * 4) * Math.PI / 2, 5);
    }
  } else while (placed < 165 && tries < 9000) {
    tries++;
    const x = (R() * 2 - 1) * 445, z = (R() * 2 - 1) * 445;
    const inner = Math.max(Math.abs(x), Math.abs(z)) < 170;
    const sx = 12 + R() * 16, sz = 12 + R() * 16;
    if (!free(x, z, sx, sz)) continue;
    const dc = Math.hypot(x, z);
    let type, sy;
    if (inner) { type = R() < 0.5 ? 'office' : R() < 0.6 ? 'apartment' : 'brick'; sy = type === 'office' ? 24 + R() * Math.max(10, 70 - dc * 0.3) : 12 + R() * 18; }
    else if (R() < 0.45) { shed(x, z, sx + 6, 7 + R() * 5, sz + 6, ['#8d99a6', '#a3a9ad', '#6f7f8f', '#b0a490'][Math.floor(R() * 4)], 0); placed++; continue; }
    else { type = R() < 0.5 ? 'apartment' : 'brick'; sy = 9 + R() * 12; }
    building(x, z, sx, sy, sz, type);
    placed++;
  }

  // ---------- v80：地圖邊緣一圈老房子（擋住開不過去的地方），北邊、南邊各留一條路通到隔壁縣市 ----------
  {
    const RE = rng(8080), FRONT = 462;
    const rowA = ['row_a', 'row_b', 'row_c', 'row_d', 'apt_balcony', 'cstore', 'apt_gallery'].filter((n) => has(n));
    const rowB = ['apt_corner', 'apt_modern', 'apt_balcony', 'apt_gallery', 'off_brick', 'row_d'].filter((n) => has(n));
    const SC2 = { apt_gallery: 0.85 }, lists = new Map(), boxesF = [];
    const gap = (side, a, b) => (side === 'n' ? EXIT_N : side === 's' ? EXIT_S : null) !== null && Math.max(a, b) > (side === 'n' ? EXIT_N : EXIT_S) - 12 && Math.min(a, b) < (side === 'n' ? EXIT_N : EXIT_S) + 12;
    const pose = (side, c, off) => (side === 'n' ? [c, -off, 0] : side === 's' ? [c, off, Math.PI] : [off, c, -Math.PI / 2]);
    for (const side of ['n', 's', 'e']) for (const [names, back] of [[rowA, 0], [rowB, 26]]) {
      for (let a = -505; a < 505;) {
        const name = names.length ? names[Math.floor(RE() * names.length)] : null, sc = name ? SC2[name] || 1 : 1;
        const w = name ? sizeOf(name).x * sc : 12 + RE() * 8, mz = name ? ENV[name].box.max.z * sc : 8, c = a + w / 2;
        if (gap(side, a, a + w)) { a += 3; continue; }
        const [x, z, ry] = pose(side, c, FRONT + back + mz), h = naturalHeight(x, z);
        if (!nearHighway(x, z, 10) && h > -0.5 && h < 6) {
          if (name) { if (!lists.has(name)) lists.set(name, []); lists.get(name).push({ x, z, y: Math.max(0, h) - 0.3, ry, sc }); }
          else boxesF.push([x, z, w, 10 + RE() * (back ? 22 : 10), ry]);
        }
        a += w + 0.4 + RE() * 1.2;
      }
    }
    for (const [name, list] of lists) scatter(root, name, list, { cell: 5000, cast: !low }); // 一種房子一批（手機才不會多出幾百次繪圖）
    if (boxesF.length) { // 沒有模型（載不到）時：方塊老公寓
      const f = facadeTex('apartment', 3), mat = stdMat({ map: f.map, emissiveMap: f.emi, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.85 }); nightMats.push({ mat, on: 0.85 });
      for (const [x, z, w, hh, ry] of boxesF) mesh(new THREE.BoxGeometry(w, hh, 14), mat, x, hh / 2, z, root, { ry });
    }
    // 出口路：路面一直延伸到房子後面，看起來接得下去；上面掛往隔壁縣市的路牌
    for (const sg of [-1, 1]) { let e = 460; while (e < 560 && Math.abs(naturalHeight(sg < 0 ? EXIT_N : EXIT_S, sg * (e + 5))) < 0.5) e += 5; if (sg < 0) addSeg('z', EXIT_N, -e, -460); else addSeg('z', EXIT_S, 460, e); } // 地勢平的地方才鋪
    const postM = stdMat({ color: 0x6b7178, metalness: 0.6, roughness: 0.4 });
    const board = (x, z, ry, text, sub) => {
      const t = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#0f6b3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 96px ${FONT}`; g.fillText(text, w / 2, h * 0.42, w * 0.9); g.font = `bold 44px ${FONT}`; g.fillText(sub, w / 2, h * 0.78, w * 0.9); });
      const m = stdMat({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.6 });
      const pl = mesh(new THREE.PlaneGeometry(14, 3.5), m, x, 7.6, z, root, { cast: false }); pl.rotation.y = ry;
    };
    for (const [ex, zz, to, here] of [[EXIT_N, -452, NORTH_OF, 1], [EXIT_S, 452, SOUTH_OF, -1]]) {
      for (const dx of [-8.2, 8.2]) { mesh(new THREE.CylinderGeometry(0.25, 0.3, 9.4, 10), postM, ex + dx, 4.7, zz, root); addBox(ex + dx, zz, 0.6, 0.6); }
      mesh(new THREE.BoxGeometry(17, 0.5, 0.4), postM, ex, 9.6, zz, root);
      board(ex, zz + here * 0.25, here > 0 ? 0 : Math.PI, `${here > 0 ? '↑' : '↓'} 往 ${to.name}`, '開過去就到了'); // 朝市區（開出去的人看得到）
      board(ex, zz - here * 0.25, here > 0 ? Math.PI : 0, `歡迎光臨 ${COUNTY.name}`, `${here > 0 ? '從北邊' : '從南邊'}進入`);
    }
    // 其他路的盡頭：紅白路障
    const barM = stdMat({ map: stripeTex('#c62828', '#eeeeee', 6), roughness: 0.6 });
    for (const line of ROADS) for (const [ax, sg] of [['z', -1], ['z', 1], ['x', 1], ['x', -1]]) {
      if ((ax === 'z' && sg < 0 && line === EXIT_N) || (ax === 'z' && sg > 0 && line === EXIT_S) || (ax === 'x' && sg > 0 && line === -80)) continue;
      const x = ax === 'z' ? line : sg * 455, z = ax === 'z' ? sg * 455 : line;
      if (DEPOTS.some((d) => Math.hypot(x - d.bx, z - d.bz) < 30) || naturalHeight(x, z) < -0.5) continue;
      const b = mesh(new THREE.BoxGeometry(ROAD_W, 1.1, 0.5), barM, x, 0.9, z, root); if (ax === 'x') b.rotation.y = Math.PI / 2;
      for (const o of [-5.5, 5.5]) mesh(new THREE.BoxGeometry(0.2, 0.9, 0.2), postM, ax === 'z' ? x + o : x, 0.45, ax === 'z' ? z : z + o, root);
    }
  }
  // ---------- 樹 ----------
  const pine = mergeGeometries([new THREE.ConeGeometry(2.4, 4.5, 8).translate(0, 4.5, 0), new THREE.ConeGeometry(1.9, 3.6, 8).translate(0, 6.6, 0), new THREE.ConeGeometry(1.3, 2.8, 8).translate(0, 8.4, 0)]);
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 3, 6).translate(0, 1.5, 0);
  const round = new THREE.IcosahedronGeometry(2.6, 1).translate(0, 5, 0);
  const pineM = stdMat({ color: 0x2c4a2a, roughness: 0.95 }), roundM = stdMat({ color: 0x4a6b2f, roughness: 0.95 }), trunkM = stdMat({ color: 0x5a4030, roughness: 1 });
  const placeTrees = (count, area, minH, maxH, geo, mat) => {
    const crowns = new THREE.InstancedMesh(geo, mat, count), trunks = new THREE.InstancedMesh(trunk, trunkM, count);
    crowns.castShadow = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    let n = 0, t = 0;
    while (n < count && t < count * 30) {
      t++;
      const x = (R() * 2 - 1) * area, z = (R() * 2 - 1) * area, h = heightAt(x, z);
      if (h < minH || h > maxH) continue;
      if (nearHighway(x, z)) continue;
      if (onExitRoad(x, z)) continue; // v80：出口路上不長樹
      if (nearStruct(x, z, 2.5)) continue; // 樹不要長在高架和匝道上
      if (Math.max(Math.abs(x), Math.abs(z)) < 465) {
        if (nearRoad(x, z, 12)) continue;
        if (keepAway.some(([kx, kz, d]) => Math.hypot(x - kx, z - kz) < d * 0.7)) continue;
        if (boxes.some((b) => x > b.minx - 3 && x < b.maxx + 3 && z > b.minz - 3 && z < b.maxz + 3)) continue;
        if (GRAVEL_ZONES.some((g) => Math.abs(x - g.x) < g.w / 2 + 2 && Math.abs(z - g.z) < g.d / 2 + 2)) continue;
      }
      const sc = 0.7 + R() * 0.9;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28); s.set(sc, sc * (0.85 + R() * 0.4), sc); p.set(x, h - 0.2, z);
      m4.compose(p, q, s); crowns.setMatrixAt(n, m4); trunks.setMatrixAt(n, m4);
      col.setHSL(0.25 + R() * 0.08, 0.35 + R() * 0.2, 0.5 + R() * 0.2); crowns.setColorAt(n, col);
      n++;
    }
    crowns.count = trunks.count = n;
    root.add(crowns, trunks);
  };
  if (has('plane')) {
    // v47：台灣常見的行道樹（大王椰子、榕樹、樟樹類）、香蕉、山上的針葉林和蕨類
    const list = [], okAt = (x, z) => {
      if (nearHighway(x, z) || nearStruct(x, z, 4) || onExitRoad(x, z)) return false;
      { const L = LANDMARK.cur; if (L && L.clear && Math.hypot(x - L.x, z - L.z) < L.clear) return false; } // v84：地標旁邊不長樹
      if (Math.max(Math.abs(x), Math.abs(z)) < 465) {
        if (nearRoad(x, z, 9)) return false;
        if (keepAway.some(([kx, kz, d]) => Math.hypot(x - kx, z - kz) < d * 0.7)) return false;
        if (boxes.some((b) => x > b.minx - 3 && x < b.maxx + 3 && z > b.minz - 3 && z < b.maxz + 3)) return false;
        if (GRAVEL_ZONES.some((g) => Math.abs(x - g.x) < g.w / 2 + 2 && Math.abs(z - g.z) < g.d / 2 + 2)) return false;
      }
      return true;
    };
    const add = (kind, x, z, sc, sy = 0.9 + R() * 0.2) => {
      const tint = new THREE.Color().setHSL(0.24 + R() * 0.1, 0.06 + R() * 0.12, 0.66 + R() * 0.16).multiplyScalar(heightAt(x, z) > 5 ? 0.95 + R() * 0.25 : 1.35);
      list.push({ kind, x, z, y: Math.max(heightAt(x, z), 0) - 0.1, ry: R() * 6.28, sc, sy, tint });
    };
    // 路邊的大王椰子（港區、農業區外環路）和行道樹（市區人行道外側）
    for (const line of ROADS) for (const ax of ['z', 'x']) for (const side of [1, -1]) {
      const TR = look().trees, inner = Math.abs(line) === 80, kind = inner ? (TR === 'betel' ? 'palm' : line > 0 ? 'lime' : 'beech') : Math.abs(line) === 400 || TR === 'south' || TR === 'betel' ? 'palm' : TR === 'north' ? 'beech' : 'banyan', step = inner ? 17 : Math.abs(line) === 400 ? 21 : 26;
      for (let a = -446; a < 446; a += step * (0.85 + R() * 0.3)) {
        if (R() < 0.3 || nearCross(ax, line, a, 16)) continue;
        const o = line + side * (ROAD_W / 2 + 3.9), x = ax === 'z' ? o : a, z = ax === 'z' ? a : o; if (heightAt(x, z) > 1 || !okAt(x, z)) continue;
        add(kind, x, z, (kind === 'palm' ? 0.5 : kind === 'banyan' ? 0.55 : 0.42) + R() * 0.14);
      }
    }
    const spread = (count, area, minH, maxH, kinds) => {
      for (let n = 0, t = 0; n < count && t < count * 30; t++) {
        const x = (R() * 2 - 1) * area, z = (R() * 2 - 1) * area, h = heightAt(x, z); if (h < minH || h > maxH || !okAt(x, z)) continue;
        let w = R() * kinds.reduce((q, k) => q + k[1], 0), kind = kinds[0][0]; for (const [k, v] of kinds) { w -= v; if (w <= 0) { kind = k; break; } }
        add(kind, x, z, kind === 'bush' ? 0.8 + R() * 0.7 : kind === 'banana' ? 0.8 + R() * 0.4 : kind === 'fern' ? 0.7 + R() * 0.4 : (0.45 + R() * 0.4)); n++;
      }
    };
    const lo = quality === 'low', tk = low ? 0.55 : 1;
    const TRK = look().trees; // v84：北部多落葉樹、南部多椰子香蕉、屏東滿滿檳榔（用椰子代替）
    spread(lo ? 420 * tk : 900, 455, -1, 1, TRK === 'betel' ? [['palm', 6], ['banana', 3], ['banyan', 1], ['bush', 2]] : TRK === 'south' ? [['palm', 3], ['banana', 2.5], ['banyan', 3], ['plane', 1], ['bush', 3]] : TRK === 'north' ? [['plane', 3], ['lime', 3], ['beech', 3], ['banyan', 1], ['bush', 3]] : [['plane', 2], ['banyan', 3], ['lime', 2], ['beech', 2], ['palm', 1], ['banana', 1.2], ['bush', 3]]);
    spread(lo ? 2400 * tk : 8500, 1050, 5, 95, TRK === 'betel' || TRK === 'south' ? [['palm', 3], ['banana', 2], ['banyan', 3], ['beech', 1.5], ['fern', 1.5]] : [['beech', 3], ['lime', 3], ['plane', 2], ['banyan', 1.5], ['fern', 1], ['pine', 1.5], ['spruce', 1]]);
    spread(lo ? 1200 * tk : 4200, 1150, 60, 175, [['spruce', 4], ['pine', 3], ['beech', 1]]);
    buildTrees(root, list, { addSnow, low: lo, lite: low });
  } else {
    placeTrees(quality === 'low' ? 450 : 850, 455, -1, 1, round, roundM);
    placeTrees(quality === 'low' ? 900 : 2200, 1200, 8, 160, pine, pineM);
  }

  // ---------- 城外國道、收費站、隧道、林場 ----------
  const lampSpots = [];
  buildHighway(root, {
    stdMat, real: real ? (m) => groundTex(m, 'hill', addSnow) : null, wear: real ? (m) => roadWear(m, 0, addSnow) : null, colorAt: terrainColor, bayMat, lamps: lampSpots, quality,
    wet: (mat, dry, wet, wetColor) => wetMats.push({ mat, dry, wet, dryColor: mat.color.clone(), wetColor }),
    night: (mat, on) => nightMats.push({ mat, on }),
  });
  // v22：東門環狀交流道（國道入口）
  buildElevated(root, {
    stdMat, onRoad, piers: PIERS,
    wet: (mat, dry, wet, wetColor) => wetMats.push({ mat, dry, wet, dryColor: mat.color.clone(), wetColor }),
    night: (mat, on) => nightMats.push({ mat, on }),
  });
  for (const p of PIERS) if (inCity(p.x, p.z)) boxes.push({ minx: p.x - p.sx / 2, maxx: p.x + p.sx / 2, minz: p.z - p.sz / 2, maxz: p.z + p.sz / 2, top: p.top ?? 7 }); // top＝橋面高度：在橋上的車不會撞到

  // ---------- 路燈 ----------
  for (const line of ROADS) {
    const inner = Math.abs(line) === 80, step = inner ? 34 : 50;
    for (let a = -450, i = 0; a <= 450; a += step, i++) {
      if (ROADS.some((r) => Math.abs(a - r) < 12)) continue;
      const side = inner ? (i % 2 ? 1 : -1) : 1;
      const off = ROAD_W / 2 + (inner ? 2.2 : 1.6);
      if (DEPOTS.some((d) => Math.hypot(line + side * off - d.x, a - d.z) < 14 || Math.hypot(a - d.x, line + side * off - d.z) < 14)) continue;
      if (!nearCross('z', line, a, 12)) lampSpots.push({ x: line + side * off, z: a, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      if (!nearCross('x', line, a, 12)) lampSpots.push({ x: a, z: line + side * off, ry: side > 0 ? Math.PI : 0 });
    }
  }
  // v79：縣市自己的街道也有路燈
  for (const L of LINES) if (!L.base) for (const [a0, b0] of L.spans) for (let a = a0 + 25; a < b0 - 12; a += 50) {
    if (nearCross(L.axis, L.at, a, 12)) continue;
    const off = ROAD_W / 2 + 1.6;
    lampSpots.push(L.axis === 'z' ? { x: L.at + off, z: a, ry: -Math.PI / 2 } : { x: a, z: L.at + off, ry: Math.PI });
  }
  // 市區路燈不要立在高架橋下、匝道上（路燈有 9 公尺高會穿過橋面）
  for (let i = lampSpots.length - 1; i >= 0; i--) { const l = lampSpots[i]; if (l.y === undefined && nearStruct(l.x, l.z, 2.5)) lampSpots.splice(i, 1); }
  const poleG = new THREE.CylinderGeometry(0.12, 0.18, 9, 8).translate(0, 4.5, 0);
  const armG = new THREE.BoxGeometry(0.12, 0.12, 2.6).translate(0, 8.9, 1.2);
  const headG = new THREE.BoxGeometry(0.5, 0.18, 0.9).translate(0, 8.82, 2.4);
  const poleM = stdMat({ color: 0x7c8288, roughness: 0.5, metalness: 0.7 });
  const headM = stdMat({ color: 0xdddddd, emissive: 0xffd9a0, emissiveIntensity: 0 }); nightMats.push({ mat: headM, on: 6 });
  const poles = new THREE.InstancedMesh(poleG, poleM, lampSpots.length), arms = new THREE.InstancedMesh(armG, poleM, lampSpots.length), heads = new THREE.InstancedMesh(headG, headM, lampSpots.length);
  poles.castShadow = true;
  const poolTex = ledTex();
  const poolM = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffcf8a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  const poolG = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2);
  lampPools = new THREE.InstancedMesh(poolG, poolM, lampSpots.length); lampPools.visible = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  lampSpots.forEach((l, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.ry);
    const y = l.y || 0;
    m4.compose(new THREE.Vector3(l.x, y, l.z), q, one);
    poles.setMatrixAt(i, m4); arms.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
    const hx = l.x + Math.sin(l.ry) * 2.4, hz = l.z + Math.cos(l.ry) * 2.4;
    lampHeads.push(new THREE.Vector3(hx, y + 8, hz));
    m4.makeTranslation(hx, y + 0.06, hz); lampPools.setMatrixAt(i, m4);
  });
  for (const d of DEPOTS) if (d.kind !== 'lumber') { const k = Math.hypot(d.x - d.bx, d.z - d.bz); lampHeads.push(new THREE.Vector3(d.x + (d.bx - d.x) / k * 2, 10, d.z + (d.bz - d.z) / k * 2)); }
  lampHeads.push(new THREE.Vector3(GAS.x - 4, 5.4, GAS.z), new THREE.Vector3(GAS.x + 4, 5.4, GAS.z)); // v47：裝卸區、加油站晚上也有燈光
  if (has('lamp_city')) { scatter(root, 'lamp_city', lampSpots, { far: 520 }); root.add(lampPools); }
  else root.add(poles, arms, heads, lampPools);

  // ---------- v47：電線桿＋電線、公車亭、高壓電塔 ----------
  if (has('utilpole')) {
    const poles2 = [], wire = [], line3 = (a, b, sag, dy, off) => {
      const n = 8, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), px = -dz / L * off, pz = dx / L * off; let pr = null;
      for (let i = 0; i <= n; i++) { const t = i / n, q = [a.x + dx * t + px, a.y + (b.y - a.y) * t + dy - sag * 4 * t * (1 - t), a.z + dz * t + pz]; if (pr) wire.push(...pr, ...q); pr = q; }
    };
    for (const line of [-400, -240, 240, 400]) for (const ax of ['z', 'x']) {
      let prev = null;
      for (let a = -440; a <= 440; a += 44) {
        const o = line - (ROAD_W / 2 + 2.6), x = ax === 'z' ? o : a, z = ax === 'z' ? a : o;
        if (nearCross(ax, line, a, 13) || nearRoad(x, z, ROAD_W / 2 + 1) || nearStruct(x, z, 5) || nearHighway(x, z) || heightAt(x, z) > 1 || DEPOTS.some((d) => Math.hypot(x - d.x, z - d.z) < 18) || boxes.some((b) => x > b.minx - 1 && x < b.maxx + 1 && z > b.minz - 1 && z < b.maxz + 1)) { prev = null; continue; }
        const it = { x, y: 0, z, ry: ax === 'z' ? 0 : Math.PI / 2 }; poles2.push(it); addBox(x, z, 0.5, 0.5);
        if (prev && Math.abs(a - prev.a) < 60) for (const off of [-0.9, 0, 0.9]) line3(prev, it, 0.7, 11.6, off);
        prev = Object.assign(it, { a });
      }
    }
    scatter(root, 'utilpole', poles2, { far: 380 });
    // 山腰高壓電塔
    const tw = []; for (let i = 0; i < 9; i++) { const x = -420 + i * 118, z = 600 + Math.sin(i * 1.3) * 60; if (!nearHighway(x, z)) tw.push({ x, y: Math.max(0, heightAt(x, z)) - 0.4, z, ry: Math.PI / 2 }); }
    scatter(root, 'pylon', tw, { cell: 400 });
    for (let i = 1; i < tw.length; i++) if (tw[i].x - tw[i - 1].x < 130) for (const [dy, off] of [[33, -6], [33, 6], [27.5, -5.5], [27.5, 5.5]]) line3(tw[i - 1], tw[i], 4, dy, off);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); root.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x14161a, transparent: true, opacity: 0.75 })));
    const bs = []; for (const [line, a, side, ax] of [[-80, -25, 1, 'z'], [80, -120, -1, 'z'], [-80, -30, -1, 'x'], [80, 48, 1, 'x'], [-80, 150, 1, 'x'], [80, 150, -1, 'z'], [-80, -160, -1, 'z'], [80, -165, 1, 'x']]) {
      const o = line + side * (ROAD_W / 2 + 2.1); bs.push(ax === 'z' ? { x: o, y: 0.16, z: a, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2 } : { x: a, y: 0.16, z: o, ry: side > 0 ? Math.PI : 0 });
    }
    scatter(root, 'busstop', bs, { far: 260 }); for (const b of bs) addBox(b.x, b.z, Math.abs(Math.sin(b.ry)) > 0.5 ? 1.6 : 4, Math.abs(Math.sin(b.ry)) > 0.5 ? 4 : 1.6);
  }
  if (conts.length) scatter(root, 'cont40', conts);

  // ---------- 紅綠燈 ----------
  for (const axis of ['z', 'x']) for (const c of ['r', 'y', 'g']) {
    tlMats[axis][c] = stdMat({ color: 0x111111, emissive: c === 'r' ? 0xff2020 : c === 'y' ? 0xffb000 : 0x20ff60, emissiveIntensity: 0.03 });
  }
  const tlPole = stdMat({ color: 0x444a50, roughness: 0.5, metalness: 0.6 });
  const lens = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14).rotateX(Math.PI / 2);
  if (has('signal')) {
    const by = { z: [], x: [] };
    for (const cx of LIGHT_LINES) for (const cz of LIGHT_LINES) for (const [dx, dz, ry, axis] of [[-8.5, -8.5, 0, 'z'], [8.5, 8.5, Math.PI, 'z'], [-8.5, 8.5, Math.PI / 2, 'x'], [8.5, -8.5, -Math.PI / 2, 'x']]) by[axis].push({ x: cx + dx, z: cz + dz, ry });
    scatter(root, 'signal', [...by.z, ...by.x], { only: ['VC', 'PED', 'ROADNAME'], far: 420 });
    for (const axis of ['z', 'x']) scatter(root, 'signal', by[axis], { only: ['LR', 'LY', 'LG'], override: { LR: tlMats[axis].g, LY: tlMats[axis].y, LG: tlMats[axis].r } /* 台灣橫式：從駕駛看紅燈在左 */, cast: false });
  } else for (const cx of LIGHT_LINES) for (const cz of LIGHT_LINES) {
    for (const [dx, dz, ry, axis] of [[-8.5, -8.5, 0, 'z'], [8.5, 8.5, Math.PI, 'z'], [-8.5, 8.5, Math.PI / 2, 'x'], [8.5, -8.5, -Math.PI / 2, 'x']]) {
      const g = new THREE.Group(); g.position.set(cx + dx, 0, cz + dz); g.rotation.y = ry; root.add(g);
      mesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 8), tlPole, 0, 3, 0, g);
      mesh(new THREE.BoxGeometry(4.2, 0.1, 0.1), tlPole, 2.0, 5.9, 0, g);
      mesh(new THREE.BoxGeometry(0.5, 1.3, 0.35), stdMat({ color: 0x1a1a1a }), 3.9, 5.3, 0, g);
      ['r', 'y', 'g'].forEach((c, i) => { const l = new THREE.Mesh(lens, tlMats[axis][c]); l.position.set(3.9, 5.7 - i * 0.4, -0.2); g.add(l); });
    }
  }

  // ---------- 室內改裝廠（在地底下的展示間） ----------
  {
    const S = SHOWROOM, g = new THREE.Group(); g.position.set(S.x, S.y, S.z); root.add(g); showroomG = g;
    const fl = concreteTex(); fl.repeat.set(5, 4);
    const floor = stdMat({ map: fl, color: 0x565c62, roughness: 0.25, metalness: 0.1 });
    if (real) floorReflect(floor);
    mesh(new THREE.BoxGeometry(34, 0.2, 48), floor, 0, -0.1, 0, g, { cast: false });
    const lineM = stdMat({ color: 0xf2c200, roughness: 0.6 });
    for (const x of [-6.5, 6.5]) mesh(new THREE.BoxGeometry(0.2, 0.02, 40), lineM, x, 0.01, 0, g, { cast: false });
    // 中央車輛展示區：地坪環形燈帶與定位刻度，保持地面齊平不影響車輪高度
    const stageDark = stdMat({ color: 0x202830, roughness: 0.42, metalness: 0.55 });
    if (real) floorReflect(stageDark);
    const stageRing = stdMat({ color: 0xe7a52e, emissive: 0x8a4d08, emissiveIntensity: 0.75, roughness: 0.28, metalness: 0.65 });
    mesh(new THREE.CylinderGeometry(8.6, 8.6, 0.035, 96), stageDark, 0, 0.015, 5, g, { cast: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8.25, 0.055, 8, 120), stageRing); ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.055, 5); ring.receiveShadow = false; g.add(ring);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(7.65, 0.018, 6, 120), lineM); innerRing.rotation.x = -Math.PI / 2; innerRing.position.set(0, 0.045, 5); g.add(innerRing);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.055), stageRing);
      tick.position.set(Math.cos(a) * 8.25, 0.06, 5 + Math.sin(a) * 8.25); tick.rotation.y = -a; g.add(tick);
    }
    const floorLabel = boardTex('XC卡車改裝　/　SHOWROOM', '#101820', '#e9b653', 1024, 128);
    const floorSign = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 1.05), new THREE.MeshBasicMaterial({ map: floorLabel, transparent: true, depthWrite: false }));
    floorSign.rotation.x = -Math.PI / 2; floorSign.position.set(0, 0.035, -16.5); g.add(floorSign);
    const wt = corrugatedTex('#c7ccd1', 3); wt.repeat.set(6, 2);
    const wall = stdMat({ map: wt, roughness: 0.6, metalness: 0.3 });
    mesh(new THREE.BoxGeometry(34, 12, 0.4), wall, 0, 6, -24, g); mesh(new THREE.BoxGeometry(34, 12, 0.4), wall, 0, 6, 24, g);
    mesh(new THREE.BoxGeometry(0.4, 12, 48), wall, -17, 6, 0, g); mesh(new THREE.BoxGeometry(0.4, 12, 48), wall, 17, 6, 0, g);
    const ceilM = stdMat({ color: 0x3a3d40, roughness: 0.8 }); mesh(new THREE.BoxGeometry(34, 0.4, 48), ceilM, 0, 12, 0, g);
    const panel = stdMat({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3 });
    for (const z of [-15, -5, 5, 15]) for (const x of [-7, 7]) mesh(new THREE.BoxGeometry(3, 0.1, 1.2), panel, x, 11.7, z, g, { cast: false });
    const bt = boardTex('XC卡車改裝　改裝廠', '#1d3557', '#ffffff', 1024, 160);
    mesh(new THREE.BoxGeometry(16, 2.5, 0.1), stdMat({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.4 }), 0, 8, -23.7, g);
    const accent = stdMat({ color: 0x263746, emissive: 0x102b3d, emissiveIntensity: 0.55, metalness: 0.65, roughness: 0.35 });
    for (const x of [-16.65, 16.65]) mesh(new THREE.BoxGeometry(0.08, 9.5, 0.12), accent, x, 6, 0, g, { cast: false });
    for (const z of [-18, -12, 12, 18]) mesh(new THREE.BoxGeometry(0.08, 0.08, 3.8), stageRing, -16.72, 8.8, z, g, { cast: false });
    SHOW.panel = panel; SHOW.ring = stageRing; SHOW.accent = accent;
    // v59：現代化展場：牆上深色隔板＋LED 線燈、天花板燈條、鋼骨
    const charcoal = stdMat({ color: 0x23272b, roughness: 0.55, metalness: 0.35 }), steelB = stdMat({ color: 0x4a5056, roughness: 0.45, metalness: 0.7 });
    SHOW.th = { floor, wall, dark: charcoal, steel: steelB, ceil: ceilM, stage: stageDark };
    for (const sx of [1, -1]) for (let z = -20; z <= 20; z += 8) { mesh(new THREE.BoxGeometry(0.16, 5.2, 7.4), charcoal, sx * 16.7, 2.8, z, g, { cast: false }); mesh(new THREE.BoxGeometry(0.06, 0.07, 7.2), accent, sx * 16.58, 5.46, z, g, { cast: false }); mesh(new THREE.BoxGeometry(0.06, 4.9, 0.06), accent, sx * 16.58, 2.8, z + 3.8, g, { cast: false }); }
    for (const z of [-23.6, 23.6]) { mesh(new THREE.BoxGeometry(33, 5.2, 0.16), charcoal, 0, 2.8, z, g, { cast: false }); mesh(new THREE.BoxGeometry(32, 0.07, 0.06), accent, 0, 5.46, z * 0.994, g, { cast: false }); }
    for (let z = -20; z <= 20; z += 8) { mesh(new THREE.BoxGeometry(33.4, 0.34, 0.2), steelB, 0, 11.2, z, g, { cast: false }); for (const sx of [1, -1]) mesh(new THREE.BoxGeometry(0.3, 12, 0.3), steelB, sx * 16.6, 6, z + 4, g, { cast: false }); }
    for (const x of [-3.4, 3.4]) mesh(new THREE.BoxGeometry(0.22, 0.08, 34), panel, x, 10.9, 2, g, { cast: false });
    const red = stdMat({ color: 0xb71c1c, roughness: 0.35, metalness: 0.4 });
    for (let i = 0; i < 4; i++) mesh(new RoundedBoxGeometry(2, 1.8, 0.8, 2, 0.05), red, -12 + i * 2.2, 0.9, -23.2, g);
    const tireM = stdMat({ color: 0x151515, roughness: 0.9 });
    const torusTires = [];
    for (let k = 0; k < 4; k++) torusTires.push(mesh(new THREE.TorusGeometry(0.42, 0.18, 10, 24).rotateX(Math.PI / 2), tireM, 13, 0.2 + k * 0.36, -20, g));
    for (let k = 0; k < 3; k++) torusTires.push(mesh(new THREE.TorusGeometry(0.42, 0.18, 10, 24).rotateX(Math.PI / 2), tireM, 14.2, 0.2 + k * 0.36, -18.6, g));
    torusTires.forEach((t) => (t.userData.dynamic = true)); // 道具模型載好會藏起來：不要合併
    // 實拍道具（Poly Haven，CC0，models/props/）：背景載入，載不到就維持原樣
    // [檔名, x, z, 轉向, 放在多高, 放大倍數, 平放（輪胎）]
    const PROPS = [
      ['metal_toolbox', -11.6, -23.0, 0.2, 1.8, 1.6], ['metal_toolbox', -7.2, -23.0, -0.15, 1.8, 1.6],
      ['portable_welding_cart', -15.3, -16.5, 0.6, 0, 1],
      ['Barrel_01', 15.6, 9.5, 0, 0, 1.15], ['Barrel_01', 15.7, 10.9, 1, 0, 1.15], ['Barrel_01', 14.5, 10.2, 2, 0, 1.15],
      ['plastic_crate_01', -15.6, 12.0, 0, 0, 1.6], ['plastic_crate_01', -15.6, 12.7, 0.1, 0, 1.6], ['plastic_crate_01', -15.6, 12.35, -0.1, 0.42, 1.6],
    ];
    for (let k = 0; k < 4; k++) PROPS.push(['old_tyre', 13, -20, k * 0.7, k, 1.8, true]);
    for (let k = 0; k < 3; k++) PROPS.push(['old_tyre', 14.2, -18.6, k * 1.1, k, 1.8, true]);
    if (!low) import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => { // 手機不載（省 3 MB）
      const L = new GLTFLoader(), cache = {};
      const get = (n) => cache[n] || (cache[n] = L.loadAsync(`models/props/${n}.glb`).then((gl) => {
        gl.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        return gl.scene;
      }));
      for (const [n, x, z, ry, y0, sc, flat] of PROPS) get(n).then((model) => {
        const o = new THREE.Group(), m = model.clone(true); o.add(m);
        m.scale.setScalar(sc);
        if (flat) m.rotation.x = Math.PI / 2;
        o.rotation.y = ry; o.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(o);
        // 輪胎：y0＝第幾層（照實際厚度往上疊）；其他：y0＝放在多高（公尺）
        const y = flat ? y0 * (b.max.y - b.min.y) : y0;
        o.position.set(x, y - b.min.y, z); g.add(o);
        if (n === 'old_tyre') torusTires.forEach((t) => (t.visible = false));
      }).catch((e) => console.warn('改裝廠道具載入失敗：', n, e));
    }).catch(() => {});
    const yel = stdMat({ color: 0xf2b705, roughness: 0.5, metalness: 0.4 });
    for (const [x, z] of [[-4, -12], [4, -12], [-4, 12], [4, 12]]) mesh(new THREE.BoxGeometry(0.5, 4, 0.5), yel, x * 2.6, 2, z * 1.6, g);
    for (const [x, y, z] of [[-8, 10, -12], [8, 10, -12], [-8, 10, 12], [8, 10, 12], [0, 10, 0]]) {
      SHOWROOM_LAMPS.push(new THREE.Vector3(S.x + x, S.y + y, S.z + z));
    }
  }

  if (!low && has('gantry')) { const q = hwAt(22, 0); place(root, 'gantry', q.x, roadY(22), q.z, q.hd + Math.PI / 2); } // v60：收費站前的 ETC 感應門架
  if (!low) buildStreetLife(root, { ROADS, ROAD_W, addSnow, boxes, mode: real ? 'high' : 'mid' }); // v60：路人、停放機車、路邊雜物
  // v57：路面裂縫補丁油漬、路邊立體草
  if (real) {
    const rr = rng(5757), spots = [];
    for (const line of ROADS) for (const ax of ['z', 'x']) for (let a = -452; a < 452; a += 5 + rr() * 11) {
      const o = line + (rr() * 2 - 1) * 6.2, x = ax === 'z' ? o : a, z = ax === 'z' ? a : o; if (!nearStruct(x, z, 1)) spots.push({ x, z, ry: ax === 'z' ? 0 : Math.PI / 2 });
    }
    for (const L of LINES) if (!L.base) for (const [a0, b0] of L.spans) for (let a = a0 + 8; a < b0 - 8; a += 5 + rr() * 11) { // v79：縣市自己的街道也有裂縫補丁
      const o = L.at + (rr() * 2 - 1) * 6.2, x = L.axis === 'z' ? o : a, z = L.axis === 'z' ? a : o; spots.push({ x, z, ry: L.axis === 'z' ? 0 : Math.PI / 2 });
    }
    roadDecals(root, spots, addSnow);
    buildGrass(root, { addSnow, boxes, max: real.grass, rad: real.rad, ok: (x, z) => {
      if (Math.abs(x) > 458 || Math.abs(z) > 458 || surfaceAt(x, z) !== 'grass' || nearStruct(x, z, 1.5)) return false;
      if (ROADS.some((r) => { const m = Math.abs(r) === 80 ? 11.4 : 8.4; return Math.abs(x - r) < m || Math.abs(z - r) < m; }) || nearRoad(x, z, 8.4)) return false;
      if ([[105, -280], [215, -282], [118, -205], [205, -205]].some(([fx, fz]) => Math.abs(x - fx) < 18.5 && Math.abs(z - fz) < 13.5)) return false; // 農田
      return Math.hypot(x - GAS.x, z - GAS.z) > 23;
    } });
  }
  // v45：靜態物件合併（同材質、同 200 公尺一區合成一個，畫面外照樣不畫）：繪製次數從幾千次降到幾百次
  if (showroomG) batchStatic(showroomG, new Set());
  const skip = new Set([showroomG, ...anim.blades, ...anim.smoke, ...puddles, ...GATES.map((g) => g.mesh).filter(Boolean)]);
  batchStatic(root, skip);
  return root;
}
// v81：遊戲中換縣市（不重新載入網頁）：拆掉舊的世界、清空這裡記的東西，再用同樣的畫質重蓋一次
let LAST = null;
export function rebuildWorld() {
  if (!LAST || !worldRoot) return null;
  const keep = new Set(); for (const e of Object.values(ENV)) for (const p of e.parts || []) keep.add(p.geo); // 模型原始形狀共用，不丟
  const geos = new Set(), mats = new Set();
  worldRoot.traverse((o) => { if (o.geometry && !keep.has(o.geometry)) geos.add(o.geometry); for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) mats.add(m); });
  worldRoot.parent && worldRoot.parent.remove(worldRoot);
  for (const g of geos) g.dispose();
  for (const m of mats) { for (const v of Object.values(m)) if (v && (v.isCanvasTexture || v.isDataTexture)) v.dispose(); m.dispose(); } // 載入的照片貼圖共用，不丟
  for (const a of [boxes, YARDS, GRAVEL_ZONES, wetMats, nightMats, lampHeads, SHOWROOM_LAMPS, puddles, anim.blades, anim.smoke, PIERS, TUNNEL_LAMPS]) a.length = 0;
  tlMats.z = {}; tlMats.x = {}; lampPools = null; anim.sea = null;
  Object.assign(SHOW, { panel: null, ring: null, accent: null, floor: [], th: null });
  for (const k of Object.keys(themeG)) delete themeG[k];
  curTheme = 'std'; worldRoot = null; showroomG = null; hiddenKids = null; REAL = false;
  for (const g of GATES) g.mesh = null;
  return buildWorld(...LAST);
}
function batchStatic(root, skip) {
  const CELL = 200, buckets = new Map();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), c = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || o.userData.dynamic) return;
    for (let q = o; q && q !== root; q = q.parent) { if (skip.has(q) || !q.visible || q.userData.dynamic) return; }
    const m = o.material, g = o.geometry;
    if (Array.isArray(m) || m.transparent || !g.attributes.position || g.morphAttributes.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const sig = Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join(',') + (g.index ? 'i' : 'n');
    const key = `${m.uuid}|${sig}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  let before = 0, after = 0;
  for (const list of buckets.values()) {
    before += list.length;
    if (list.length < 2) { after++; continue; }
    const geos = list.map((o) => { const gg = o.geometry.clone(); gg.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); return gg; });
    const merged = mergeGeometries(geos, false);
    geos.forEach((gg) => gg.dispose());
    if (!merged) { after += list.length; continue; }
    const mesh = new THREE.Mesh(merged, list[0].material); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
    root.add(mesh); after++;
    for (const o of list) o.parent.remove(o);
  }
  console.info(`靜態物件合併：${before} 個 → ${after} 個`);
}
