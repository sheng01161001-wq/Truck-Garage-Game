// XC卡車改裝 v31（寫實版）— 主程式：存檔、操作、重車物理、送貨任務、鏡頭、儀表、改裝車庫
import * as THREE from 'three';
import {
  buildWorld, rebuildWorld, applyCounty, depotNamesFor, boxes, DEPOTS, GAS, GARAGE_BLD, SPAWN, SHOWROOM, WORLD, surfaceAt,
  setWet, setSnow, setNight, lampPositions, updateTrafficLights, updateWorldAnim, setWorldVisible, SHOWROOM_LAMPS, SHOW_LIGHTS, setShowLight, setShowTheme, ROADS, hasLight, lightState, DISTRICTS,
} from './js/world.js';
import { buildRig, setTruckLights, setTruckGLB, setTruckLow } from './js/truck.js';
import { loadTruckModels, status as MODEL_STATUS, failedModels, allModelsOk } from './js/modelLoader.js';
import { loadEnv, envFailed, envStatus } from './js/envLoader.js';
import { updateTrees } from './js/trees.js';
import { updateGrass } from './js/grass.js';
import { createWetReflection, WET } from './js/wetroad.js';
import { setCabDetail } from './js/cabDetail.js';
import { NEW_DEFAULTS, NEW_CATALOG, NEW_KEYS, PART_TABS, perf, summary } from './js/partsCatalog.js';
import { updateStreetLife } from './js/streetlife.js';
import { STICKERS, STICKER_DEFAULTS, SPECIAL_COLORS, NEW_PAINTS, stickerThumb } from './js/stickers.js';
import { FONTS, GRADS, TEXT_GRADS, FX, TEXT_DEFAULTS, TEXT_NUM, TEXT_PLACES, DECAL_PLACES, COLORABLE, CST_DEFAULTS, fontOf, fontCss, preloadFonts } from './js/lettering.js';
import { createNet, EMOTES, FLAG, MAX_PLAYERS, CODE_LEN, cleanNick, cleanCode, PCOLORS } from './js/net.js';
import { createRemotes } from './js/remotes.js';
import { CABS } from './js/cabVariants.js';
import { RIMS, rimThumb } from './js/rims.js';
import { X_CATALOG, X_DEFAULTS, X_KEYS, X_TABS, X_COLORABLE, faceThumb, tickExtras } from './js/extras.js';
import { createInspector } from './js/inspector.js';
import { REAL_SPEC, realKey } from './js/truckParts.js';
import { terrainReady } from './js/terrain.js';
import { texturesReady } from './js/textures.js';
import { updateScenery } from './js/scenery.js';
import { createEnv } from './js/env.js';
import { gpuInfo, createRenderer, setupShadows, createPost, updatePost } from './js/graphics.js';
import { createTraffic } from './js/traffic.js';
import { Snd } from './js/audio.js';
import { drawCluster, drawDash, drawMinimap, computeRoute, drawWorldMap, mapBounds } from './js/hud.js';
import { clamp, wrapAngle } from './js/util.js';
import { structHeights, deckBlocked } from './js/elevated.js';
import { roadSpots, resetNet } from './js/roadnet.js';
import { CITY_SIZE, LEN as HW_LEN } from './js/highway.js';
import { COUNTIES, COUNTY, COUNTY_IDS, IS_TAICHUNG, BORDER_S, NORTH_OF, SOUTH_OF, NB, EXIT_N, EXIT_S, EXIT_Z, setCounty, countyPath, countyById } from './js/regions.js';
import { groundAt, surfaceY, hwPen, hwAt, hwProject, inCity, inTunnel, nearTunnel, updateHighway, speedLimitAt, restZoneAt, nearRest, isEtcLane, TOLL_S, TUNNEL_LAMPS, PTS as HW_PTS } from './js/highway.js';

const VERSION = 'v84';
const GARAGE_QUIET = 0.3; // v75：不在開車（改裝廠、主選單、暫停）時引擎聲只剩 3 成
const $ = (s) => document.querySelector(s);
const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const PHONE = window.matchMedia('(pointer: coarse)').matches; // 主要用手指操作（手機平板；觸控筆電不算）
if (IS_TOUCH) document.body.classList.add('touch');

// ================= 存檔 =================
const SAVE_KEY = 'truckGarage_save_v1';
const SAVE_VER = 3; // v38：存檔版本（之後改格式時依版本轉換，舊存檔照樣讀得到）
const DEFAULT_TRUCK = {
  cabStyle: 'euro', trailerType: 'box',
  cabColor: '#b71c1c', cabColor2: '#ffb000', cabGradient: 'off', paint: 'normal', pattern: 'none', patternColor: '#ffd60a',
  rims: 'std', bumper: 'std', lightbar: 'off', stacks: 'off', visor: 'off', spoiler: 'off',
  horn: 'normal', glow: 'off',
  tires: 'std', brakes: 'std', suspension: 'std', chassis: 'std', skirts: 'off', tanks: 'alu', interior: 'black', ambient: 'off', headlight: 'white',
  engine: 'e450', gbx: 'g12', sidelights: 'off', cabacc: 'none',
  trailerColor: '#e9ecef', trailerColor2: '#9aa7b4', trailerGradient: 'off', trailerPattern: 'none', trailerPatColor: '#1d3557', name: 'XC卡車改裝',
  cabDecalData: '', cabDecalX: 0, cabDecalY: 0, cabDecalScale: 0.34, cabDecalRotation: 0,
  trailerDecalData: '', trailerDecalX: 0, trailerDecalY: 0, trailerDecalScale: 0.42, trailerDecalRotation: 0,
};
const CATALOG = {
  cabStyle: { title: '車頭款式', items: [
    { id: 'euro', name: '歐式平頭', icon: '🚛', price: 0 },
    { id: 'us', name: '美式長鼻', icon: '🚚', price: 400 },
  ] },
  trailerType: { title: '車斗種類', items: [
    { id: 'box', name: '廂型貨櫃', icon: '📦', price: 0 },
    { id: 'flat', name: '平板車', icon: '🚚', price: 200 },
    { id: 'dump', name: '砂石斗', icon: '⛰️', price: 300 },
  ] },
  paint: { title: '烤漆種類', items: [
    { id: 'normal', name: '原廠亮漆', icon: '🎨', price: 0 },
    { id: 'matte', name: '消光霧面', icon: '🌫️', price: 80 },
    { id: 'metal', name: '金屬亮光', icon: '✨', price: 120 },
    { id: 'pearl', name: '珍珠變色', icon: '💎', price: 300 },
    { id: 'neon', name: '霓虹發光', icon: '🌟', price: 400 },
    { id: 'chrome', name: '電鍍鏡面', icon: '🔮', price: 500 },
    { id: 'chameleon', name: '變色龍', icon: '🦎', price: 800 },
    { id: 'candy', name: '糖果透明漆', icon: '🍬', price: 650 },
    { id: 'satin', name: '緞面金屬漆', icon: '✨', price: 450 },
    { id: 'holographic', name: '極光全息漆', icon: '🌌', price: 950 },
    { id: 'brushed', name: '拉絲金屬漆', icon: '⚙️', price: 550 },
  ] },
  pattern: { title: '彩繪圖案', items: [
    { id: 'none', name: '不要彩繪', icon: '⬜', price: 0 },
    { id: 'dots', name: '圓點點', icon: '🔵', price: 100 },
    { id: 'stripes', name: '賽車條紋', icon: '🏁', price: 120 },
    { id: 'checker', name: '賽車格子', icon: '♟️', price: 150 },
    { id: 'camo', name: '迷彩', icon: '🎖️', price: 150 },
    { id: 'stars', name: '星星', icon: '⭐', price: 150 },
    { id: 'lightning', name: '閃電', icon: '⚡', price: 180 },
    { id: 'flames', name: '火焰', icon: '🔥', price: 200 },
    { id: 'tiger', name: '老虎紋', icon: '🐯', price: 220 },
    { id: 'rainbow', name: '彩虹', icon: '🌈', price: 250 },
  ] },
  bumper: { title: '保險桿', items: [
    { id: 'std', name: '原廠', icon: '▬', price: 0 },
    { id: 'chromeb', name: '電鍍', icon: '✨', price: 120 },
    { id: 'bull', name: '鐵牛欄', icon: '🐂', price: 150 },
  ] },
  rims: { title: '輪框', items: [
    { id: 'std', name: '原廠鋼圈', icon: '⚙️', price: 0 },
    { id: 'color', name: '同車身色', icon: '🎡', price: 100 },
    { id: 'chrome', name: '拋光鋁圈', icon: '💿', price: 150 },
    { id: 'gold', name: '黃金', icon: '📀', price: 300 },
  ] },
  stacks: { title: '直立排氣管', items: [{ id: 'off', name: '不裝', icon: '✖️', price: 0 }, { id: 'on', name: '電鍍排氣管', icon: '🎺', price: 180 }] },
  lightbar: { title: '車頂 LED 燈條', items: [{ id: 'off', name: '不裝', icon: '✖️', price: 0 }, { id: 'on', name: 'LED 燈條', icon: '🚨', price: 120 }] },
  visor: { title: '遮陽板', items: [{ id: 'off', name: '不裝', icon: '✖️', price: 0 }, { id: 'on', name: '遮陽板', icon: '🧢', price: 80 }] },
  spoiler: { title: '車頂導流罩', items: [{ id: 'off', name: '不裝', icon: '✖️', price: 0 }, { id: 'on', name: '導流罩', icon: '🛸', price: 100 }] },
  horn: { title: '喇叭聲音（點了會叫）', items: [
    { id: 'normal', name: '氣喇叭', icon: '📯', price: 0 },
    { id: 'funny', name: '搞笑喇叭', icon: '🤡', price: 80 },
    { id: 'train', name: '火車喇叭', icon: '🚂', price: 100 },
    { id: 'cow', name: '牛叫喇叭', icon: '🐄', price: 120 },
  ] },
  // v26：性能零件（真的會影響開車）
  tires: { title: '輪胎', items: [
    { id: 'std', name: '一般輪胎', icon: '⚫', price: 0 },
    { id: 'allweather', name: '全天候輪胎（雨天不容易滑）', icon: '🌧', price: 260 },
    { id: 'sport', name: '高抓地輪胎（轉彎更穩）', icon: '🏁', price: 380 },
  ] },
  brakes: { title: '煞車', items: [
    { id: 'std', name: '一般煞車', icon: '🛑', price: 0 },
    { id: 'ceramic', name: '陶瓷煞車（煞得快、不怕燙）', icon: '🔥', price: 420 },
  ] },
  suspension: { title: '懸吊', items: [
    { id: 'std', name: '鋼板彈簧', icon: '〰️', price: 0 },
    { id: 'air', name: '氣壓懸吊（更平穩、比較不晃）', icon: '💨', price: 350 },
  ] },
  // v26：車架與外觀零件
  chassis: { title: '車身高度', items: [
    { id: 'std', name: '原廠高度', icon: '🚛', price: 0 },
    { id: 'low', name: '低趴', icon: '⬇️', price: 220 },
    { id: 'lift', name: '加高', icon: '⬆️', price: 220 },
  ] },
  skirts: { title: '側裙（車頭＋拖車）', items: [{ id: 'off', name: '不裝', icon: '✖️', price: 0 }, { id: 'on', name: '空力側裙', icon: '🛡️', price: 200 }] },
  tanks: { title: '油箱', items: [{ id: 'alu', name: '鋁油箱', icon: '🛢️', price: 0 }, { id: 'chrome', name: '電鍍鏡面油箱', icon: '💎', price: 160 }] },
  headlight: { title: '大燈顏色', items: [
    { id: 'white', name: '白光 LED', icon: '⚪', price: 0 },
    { id: 'warm', name: '黃光', icon: '🟡', price: 60 },
    { id: 'blue', name: '冰藍光', icon: '🔵', price: 120 },
  ] },
  // v37：引擎、變速箱（真的會影響開車）
  engine: { title: '引擎', items: [
    { id: 'e450', name: '原廠 750 匹', icon: '⚙️', price: 0 },
    { id: 'e550', name: '強化 900 匹（爬坡有力）', icon: '🔥', price: 900 },
    { id: 'e650', name: '旗艦 1050 匹（最快、最有力）', icon: '🚀', price: 2200 },
  ] },
  gbx: { title: '變速箱', items: [
    { id: 'g12', name: '12 速', icon: '🕹️', price: 0 },
    { id: 'g14', name: '14 速超速檔（高速省油、轉速低）', icon: '⚡', price: 700 },
  ] },
  sidelights: { title: '車側燈（晚上會亮）', items: [
    { id: 'off', name: '不裝', icon: '✖️', price: 0 },
    { id: 'amber', name: '琥珀色 LED', icon: '🟠', price: 150 },
    { id: 'white', name: '白色 LED', icon: '⚪', price: 150 },
    { id: 'blue', name: '藍色 LED', icon: '🔵', price: 180 },
  ] },
  cabacc: { title: '駕駛室配件', items: [
    { id: 'none', name: '不裝', icon: '✖️', price: 0 },
    { id: 'toy', name: '儀表板小卡車模型', icon: '🚚', price: 80 },
    { id: 'charm', name: '後照鏡吊飾＋香氛', icon: '🌲', price: 60 },
    { id: 'curtain', name: '臥鋪窗簾＋小冰箱', icon: '🛏️', price: 200 },
  ] },
  // v26：內裝（駕駛座視角看得到）
  interior: { title: '座艙內裝', items: [
    { id: 'black', name: '黑色', icon: '⬛', price: 0 },
    { id: 'beige', name: '米色真皮', icon: '🟫', price: 240 },
    { id: 'red', name: '紅色跑車', icon: '🟥', price: 300 },
  ] },
  ambient: { title: '車內氣氛燈', items: [
    { id: 'off', name: '不裝', icon: '✖️', price: 0 },
    { id: 'blue', name: '藍色', icon: '💙', price: 120 },
    { id: 'pink', name: '粉紅', icon: '💗', price: 120 },
    { id: 'gold', name: '金色', icon: '💛', price: 150 },
  ] },
  glow: { title: '底盤燈', items: [
    { id: 'off', name: '不裝', icon: '✖️', price: 0 },
    { id: 'blue', name: '藍色', icon: '💙', price: 200 },
    { id: 'pink', name: '粉紅', icon: '💗', price: 200 },
    { id: 'green', name: '綠色', icon: '💚', price: 200 },
    { id: 'rainbow', name: '彩虹閃爍', icon: '🌈', price: 350 },
  ] },
};
// v63：新烤漆、車身貼紙（車頭和拖車共用同一份貼紙，買一次兩邊都能貼）
CATALOG.paint.items.push(...NEW_PAINTS); CATALOG.sticker = { title: '車身貼紙', items: STICKERS };
const SHARE_CAT = { trailerPaint: 'paint', trailerPattern: 'pattern', cabSticker: 'sticker', trailerSticker: 'sticker' };
const catList = (cat) => CATALOG[SHARE_CAT[cat] || cat].items;
const ownKey = (cat, id) => (SHARE_CAT[cat] || cat) + ':' + id;
const itemOf = (cat, id) => catList(cat).find((i) => i.id === id);
function isOwned(cat, id) { const it = itemOf(cat, id); return !!it && (it.price === 0 || !!save.testBak || save.owned.includes(ownKey(cat, id))); }
const ITEM_KEYS = ['cabStyle', 'trailerType', 'paint', 'pattern', 'bumper', 'rims', 'stacks', 'lightbar', 'visor', 'spoiler', 'horn', 'glow', 'trailerPattern', 'tires', 'brakes', 'suspension', 'chassis', 'skirts', 'tanks', 'headlight', 'interior', 'ambient', 'engine', 'gbx', 'sidelights', 'cabacc'];
// v71：車頭款式、輪框樣式、新改裝品、改裝廠場景
CATALOG.cabStyle.items = CABS.map((c) => ({ id: c.id, name: c.name, icon: c.base === 'us' ? '🚚' : '🚛', price: c.price, img: `public/assets/thumbs/${c.id}.jpg` }));
CATALOG.rimStyle = { title: '輪框樣式', items: RIMS.map((r) => ({ id: r.id, name: r.name, icon: '⚙️', price: r.price })) }; CATALOG.rims.title = '輪框顏色／材質';
Object.assign(CATALOG, X_CATALOG); CATALOG.theme.items.forEach((t) => { t.img = `public/assets/thumbs/theme_${t.id}.jpg`; }); Object.assign(COLORABLE, X_COLORABLE); for (const k of Object.keys(X_COLORABLE)) CST_DEFAULTS['c_' + k] = '';
for (const [t, l] of Object.entries(X_TABS)) if (PART_TABS[t]) PART_TABS[t].cats.push(...l); PART_TABS.wheels.cats.unshift('rimStyle');
Object.assign(DEFAULT_TRUCK, X_DEFAULTS, { rimStyle: 'std' });
Object.assign(DEFAULT_TRUCK, NEW_DEFAULTS, STICKER_DEFAULTS, TEXT_DEFAULTS, CST_DEFAULTS, { patternColor2: '#ff3b30', patternGradient: 'off', trailerPatColor2: '#e63946', trailerPatGradient: 'off' }); // v64 文字、自己調色、彩繪漸層
 ITEM_KEYS.push('cabSticker', 'trailerSticker', 'trailerPaint', 'rimStyle', ...X_KEYS); DEFAULT_TRUCK.trailerPaint = 'normal'; Object.assign(CATALOG, NEW_CATALOG); ITEM_KEYS.push(...NEW_KEYS); // v59：新改裝分類（舊存檔沒有的欄位自動補原廠）
const COLOR_KEYS = ['cabColor', 'cabColor2', 'patternColor', 'trailerColor', 'trailerColor2', 'trailerPatColor', 'cabStickerColor', 'cabStickerColor2', 'trailerStickerColor', 'trailerStickerColor2', 'cabStickerColor3', 'trailerStickerColor3', 'patternColor2', 'trailerPatColor2', ...TEXT_PLACES.flatMap(([p]) => ['C1', 'C2', 'C3', 'FxC'].map((k) => p + 'Text' + k))];
const GRAD_KEYS = ['cabGradient', 'trailerGradient', 'patternGradient', 'trailerPatGradient', 'cabStickerGrad', 'trailerStickerGrad'];
const PALETTE = ['#b71c1c', '#e65100', '#f9a825', '#2e7d32', '#00695c', '#0277bd', '#1a237e', '#4a148c',
  '#ad1457', '#f5f5f5', '#9e9e9e', '#37474f', '#111111', '#5d4037', '#c0a062', '#00e5ff'];

// 車子設定一個一個檢查，不合格的用預設（讀存檔、連線收到別人的車都用這個；decal＝要不要收自己上傳的圖片）
function sanitizeTruck(src, decal = true) {
  const out = { truck: { ...DEFAULT_TRUCK } }, s = { truck: src };
  if (!src || typeof src !== 'object') return out.truck;
  for (const k of COLOR_KEYS) if (/^#[0-9a-f]{6}$/i.test(s.truck[k])) out.truck[k] = s.truck[k];
  if (typeof s.truck.stickerText === 'string') out.truck.stickerText = s.truck.stickerText.slice(0, 10);
  for (const p of ['cab', 'trailer']) { for (const k of ['StickerX', 'StickerY']) if (Number.isFinite(s.truck[p + k])) out.truck[p + k] = clamp(s.truck[p + k], -0.45, 0.45); if (Number.isFinite(s.truck[p + 'StickerScale'])) out.truck[p + 'StickerScale'] = clamp(s.truck[p + 'StickerScale'], 0.2, 2); }
  if (typeof s.truck.name === 'string') out.truck.name = s.truck.name.slice(0, 8);
  for (const k of ITEM_KEYS) if (typeof s.truck[k] === 'string') out.truck[k] = s.truck[k];
  for (const k of GRAD_KEYS) if (GRADS.some((g) => g[0] === s.truck[k])) out.truck[k] = s.truck[k];
  for (const k of Object.keys(CST_DEFAULTS)) if (/^#[0-9a-f]{6}$/i.test(s.truck[k])) out.truck[k] = s.truck[k];
  for (const p of TEXT_PLACES.map((q) => q[0] + 'Text')) {
    if (typeof s.truck[p + 'Str'] === 'string') out.truck[p + 'Str'] = s.truck[p + 'Str'].slice(0, 16);
    for (const [k, L] of [['Font', FONTS], ['Grad', TEXT_GRADS], ['Fx', FX]]) if (L.some((g) => g[0] === s.truck[p + k])) out.truck[p + k] = s.truck[p + k];
    if (['on', 'off'].includes(s.truck[p + 'Italic'])) out.truck[p + 'Italic'] = s.truck[p + 'Italic'];
    for (const [k, [a, b]] of Object.entries(TEXT_NUM)) if (Number.isFinite(s.truck[p + k])) out.truck[p + k] = clamp(s.truck[p + k], a, b);
  }
  if (decal) for (const k of ['cabDecalData', 'trailerDecalData']) if (typeof s.truck[k] === 'string' && s.truck[k].startsWith('data:image/')) out.truck[k] = s.truck[k];
  for (const k of ['cabDecalX','cabDecalY','trailerDecalX','trailerDecalY']) if (Number.isFinite(s.truck[k])) out.truck[k] = clamp(s.truck[k], -0.45, 0.45);
  for (const k of ['cabDecalScale','trailerDecalScale']) if (Number.isFinite(s.truck[k])) out.truck[k] = clamp(s.truck[k], 0.08, 0.9);
  for (const k of ['cabDecalRotation','trailerDecalRotation']) if (Number.isFinite(s.truck[k])) out.truck[k] = clamp(s.truck[k], -180, 180);
  return out.truck;
}
// v67：改名：沒改過的舊預設名（卡車、公司）換成新的；收藏、測試模式的備份也一起
function renameDefaults(s) {
  if (!s || typeof s !== 'object') return s;
  const T = (t) => { if (t && t.name === '我的卡車') t.name = 'XC卡車改裝'; }, C = (c) => { if (c && c.name === '小棒槌物流') c.name = 'XC物流'; };
  T(s.truck); C(s.company); if (Array.isArray(s.fleet)) for (const v of s.fleet) if (v) { T(v); T(v.truck); }
  if (s.testBak) { T(s.testBak.truck); C(s.testBak.company); }
  return s;
}
function loadSave() {
  let s = null;
  try { s = renameDefaults(migrateSave(JSON.parse(localStorage.getItem(SAVE_KEY)))); } catch (e) { s = null; }
  const out = { coins: 500, owned: [], deliveries: 0, truck: { ...DEFAULT_TRUCK }, fleet: [], company: { name: 'XC物流', trucks: 1, engineLevel: 0, fuelLevel: 0, revenue: 0, expenses: 0, contracts: 0, wages: 0, maintenance: 0, fuelCost: 0, fleetLog: [], queuedCargo: null, fleetUnits: [] }, fuel: 1, damage: 0, dirt: 0.15,
    settings: { time: 'day', weather: 'clear', quality: PHONE ? 'low' : 'high', traffic: 'normal', volume: 1, post: true, mirrors: true, fps: false, glb: true, gearbox: 'auto', steer: 'normal', shake: true, autoLights: true, air: false, ar: true, revAssist: true, wheel: 'btn' }, odo: 0, loan: 0, loanT: 0, ledger: [], xp: 0, garages: [], ver: SAVE_VER, ach: [], flags: {} };
  if (s && typeof s === 'object') {
    if (Number.isFinite(s.coins) && s.coins >= 0) out.coins = Math.floor(s.coins);
    if (s.testBak && typeof s.testBak === 'object' && Number.isFinite(s.testBak.coins) && Array.isArray(s.testBak.owned) && s.testBak.truck && typeof s.testBak.truck === 'object') out.testBak = s.testBak; // v63 測試模式
    if (Array.isArray(s.owned)) out.owned = s.owned.filter((x) => typeof x === 'string');
    if (Array.isArray(s.fleet)) out.fleet = s.fleet.filter((v) => v && typeof v.id === 'string' && v.truck && typeof v.truck === 'object').slice(0, 8).map((v) => ({ id: v.id.slice(0, 40), name: String(v.name || '我的卡車').slice(0, 16), truck: { ...DEFAULT_TRUCK, ...v.truck }, photo: typeof v.photo === 'string' && v.photo.startsWith('data:image/') ? v.photo : '', savedAt: Number.isFinite(v.savedAt) ? v.savedAt : Date.now(), bought: Number.isFinite(v.bought) ? clamp(Math.round(v.bought), 0, 100000) : 0 }));
    if (s.company && typeof s.company === 'object') {
      const c = s.company;
      if (typeof c.name === 'string') out.company.name = c.name.slice(0, 20);
      if (Number.isFinite(c.trucks)) out.company.trucks = clamp(Math.floor(c.trucks), 1, 8);
      if (Number.isFinite(c.warehouse)) out.company.warehouse = clamp(Math.floor(c.warehouse), 0, 3);
      if (Array.isArray(c.history)) out.company.history = c.history.slice(-12).filter((v) => v && Number.isFinite(v.v)).map((v) => ({ n: String(v.n || '').slice(0, 6), v: Math.round(v.v) }));
      if (Number.isFinite(c.engineLevel)) out.company.engineLevel = clamp(Math.floor(c.engineLevel), 0, 3);
      if (Number.isFinite(c.fuelLevel)) out.company.fuelLevel = clamp(Math.floor(c.fuelLevel), 0, 3);
      for (const k of ['revenue', 'expenses', 'contracts', 'wages', 'maintenance', 'fuelCost']) if (Number.isFinite(c[k])) out.company[k] = Math.max(0, Math.floor(c[k]));
      if (Number.isInteger(c.queuedCargo) && c.queuedCargo >= 0 && c.queuedCargo < 12) out.company.queuedCargo = c.queuedCargo;
      if (Array.isArray(c.fleetLog)) out.company.fleetLog = c.fleetLog.slice(0,20).filter(v=>v&&typeof v.message==='string').map(v=>({time:Number.isFinite(v.time)?v.time:Date.now(),message:String(v.message).slice(0,100)}));
      if (Array.isArray(c.fleetUnits)) out.company.fleetUnits = c.fleetUnits.slice(0, 7).filter(u => u && typeof u.id === 'string').map((u,i) => ({ id:u.id.slice(0,48), name:String(u.name||`車隊 ${i+1}`).slice(0,16), driver:String(u.driver||'待指派司機').slice(0,16), paint:/^#[0-9a-f]{6}$/i.test(u.paint)?u.paint:['#b71c1c','#145da0','#d18a16','#315b45'][i%4], plate:String(u.plate||`BK-${String(i+1).padStart(3,'0')}`).replace(/[^a-zA-Z0-9-]/g,'').slice(0,10), status:['idle','outbound','returning'].includes(u.status)?u.status:'idle', progress:clamp(Number(u.progress)||0,0,1), duration:clamp(Number(u.duration)||90,45,180), fuel:clamp(Number(u.fuel??1),0,1), condition:clamp(Number(u.condition??1),0,1), cargoIndex:Number.isInteger(u.cargoIndex)?clamp(u.cargoIndex,0,11):null, origin:Number.isInteger(u.origin)?clamp(u.origin,0,DEPOTS.length-1):null, destination:Number.isInteger(u.destination)?clamp(u.destination,0,DEPOTS.length-1):null, reward:Math.max(0,Math.floor(Number(u.reward)||0)), earned:Math.max(0,Math.floor(Number(u.earned)||0)), phase:['outbound','unloading','returning'].includes(u.phase)?u.phase:'outbound', stopTimer:clamp(Number(u.stopTimer)||0,0,20), driverState:String(u.driverState||'待命').slice(0,16), fatigue:clamp(Number(u.fatigue)||0,0,1), incidents:Math.max(0,Math.floor(Number(u.incidents)||0)), lastEvent:String(u.lastEvent||'車輛已完成檢查').slice(0,48), eventChecked:!!u.eventChecked, model:['light','std','heavy'].includes(u.model)?u.model:'std', skill:clamp(Math.floor(Number(u.skill)||1),1,3) }));
    }
    if (Number.isFinite(s.deliveries)) out.deliveries = s.deliveries;
    if (Array.isArray(s.ach)) out.ach = s.ach.filter((x) => typeof x === 'string').slice(0, 60); // v31 成就
    if (s.flags && typeof s.flags === 'object') { out.flags = {}; for (const [k, v] of Object.entries(s.flags)) if (typeof v === 'boolean' || Number.isFinite(v)) out.flags[k] = v; }
    if (s.jobs && typeof s.jobs === 'object') out.jobs = { done: Math.max(0, Math.floor(Number(s.jobs.done) || 0)), stars: Math.max(0, Math.floor(Number(s.jobs.stars) || 0)) }; // v28 任務評價紀錄
    for (const k of ['fuel', 'damage', 'dirt']) if (Number.isFinite(s[k])) out[k] = clamp(s[k], 0, 1);
    if (Number.isFinite(s.odo)) out.odo = Math.max(0, s.odo);
    if (Number.isFinite(s.loan)) out.loan = clamp(Math.round(s.loan), 0, 50000);
    if (Number.isFinite(s.xp)) out.xp = Math.max(0, Math.round(s.xp));
    if (COUNTY_IDS.includes(s.region)) out.region = s.region; // v78：現在在哪個縣市
    // v44：上次開到哪裡、手上的任務、拖車接了沒（重新打開遊戲接著開）
    if (s.run && typeof s.run === 'object' && Number.isFinite(s.run.x) && Number.isFinite(s.run.z) && Number.isFinite(s.run.h)) {
      const m = s.run.mission, okM = m && typeof m === 'object' && Number.isInteger(m.from) && Number.isInteger(m.to) && m.from < DEPOTS.length && m.to < DEPOTS.length && ['pickup', 'deliver'].includes(m.stage) && typeof m.cargo === 'string';
      if (okM && m.tc != null && !COUNTY_IDS.includes(m.tc)) { delete m.tc; delete m.toName; delete m.toEmoji; } // v82：跨縣市訂單的目的縣市
      if (okM && m.tc) { m.toName = String(m.toName || '').slice(0, 40); m.toEmoji = String(m.toEmoji || '').slice(0, 8); }
      const P = s.run.parked, okP = P && Number.isFinite(P.x) && Number.isFinite(P.z) && Number.isFinite(P.h);
      out.run = { x: s.run.x, z: s.run.z, y: Number.isFinite(s.run.y) ? s.run.y : null, h: s.run.h, coupled: !!s.run.coupled && okM && m.stage === 'deliver', mission: okM ? m : null, parked: okP ? { x: P.x, z: P.z, h: P.h, y: Number.isFinite(P.y) ? P.y : 0 } : null };
    }
    if (Array.isArray(s.garages)) out.garages = s.garages.filter((i) => Number.isInteger(i) && i >= 0 && i < DEPOTS.length).slice(0, DEPOTS.length);
    else if (Number.isFinite(s.deliveries)) out.xp = Math.round(s.deliveries * 120); // 舊存檔：照送貨次數補經驗值
    if (Number.isFinite(s.loanT)) out.loanT = Math.max(0, s.loanT);
    if (Array.isArray(s.ledger)) out.ledger = s.ledger.filter((e) => e && Number.isFinite(e.v) && typeof e.cat === 'string').slice(0, 200).map((e) => ({ t: Number(e.t) || 0, cat: e.cat.slice(0, 12), note: String(e.note || '').slice(0, 40), v: Math.round(e.v) }));
    if (s.truck && typeof s.truck === 'object') out.truck = sanitizeTruck(s.truck);
    if (s.settings && typeof s.settings === 'object') {
      if (['day', 'dusk', 'night', 'dawn', 'auto'].includes(s.settings.time)) out.settings.time = s.settings.time;
      if (['clear', 'overcast', 'rain', 'heavy', 'storm', 'fog', 'snow'].includes(s.settings.weather)) out.settings.weather = s.settings.weather;
      if (['ultra', 'high', 'mid', 'low'].includes(s.settings.quality)) out.settings.quality = s.settings.quality;
      if (typeof s.settings.glb === 'boolean') out.settings.glb = s.settings.glb;
      if (typeof s.settings.music === 'boolean') out.settings.music = s.settings.music;
      if (['auto', 'manual'].includes(s.settings.gearbox)) out.settings.gearbox = s.settings.gearbox;
      if (['low', 'normal', 'high'].includes(s.settings.steer)) out.settings.steer = s.settings.steer;
      if (['btn', 'slide'].includes(s.settings.wheel)) out.settings.wheel = s.settings.wheel;
      for (const k of ['shake', 'autoLights', 'air', 'fold', 'ar', 'revAssist']) if (typeof s.settings[k] === 'boolean') out.settings[k] = s.settings[k];
      if (['few', 'normal', 'many'].includes(s.settings.traffic)) out.settings.traffic = s.settings.traffic;
      if (typeof s.settings.nick === 'string') out.settings.nick = cleanNick(s.settings.nick);
      if (Number.isFinite(s.settings.volume)) out.settings.volume = clamp(s.settings.volume, 0, 1);
      for (const k of ['post', 'mirrors', 'fps']) if (typeof s.settings[k] === 'boolean') out.settings[k] = s.settings[k];
    }
  }
  return out;
}
let save = loadSave();
const FLEET_DRIVERS = ['阿哲','志明','小宇','建宏','阿凱','家豪'];
function createFleetUnit(index, model = 'std') { return { model, skill: 1, id:`fleet-${Date.now()}-${index}-${Math.random().toString(36).slice(2,6)}`, name:`物流車 ${index+1}`, driver:FLEET_DRIVERS[index % FLEET_DRIVERS.length], paint:['#b71c1c','#145da0','#d18a16','#315b45'][index%4], plate:`BK-${String(index+1).padStart(3,'0')}`, driverState:'待命', fatigue:0, incidents:0, lastEvent:'車輛已完成檢查', eventChecked:false, status:'idle', progress:0, duration:90, fuel:1, condition:1, cargoIndex:null, origin:null, destination:null, reward:0, earned:0, phase:'outbound' }; }
// v29：車款（價錢、運費倍數、速度）、司機技術、倉庫
const TRUCK_MODELS = { light: { name: '小型貨車', price: 5000, mult: 0.75, speed: 1.1 }, std: { name: '標準聯結車', price: 9000, mult: 1, speed: 1 }, heavy: { name: '重型聯結車', price: 15000, mult: 1.4, speed: 0.92 } };
const WAREHOUSE = [{ name: '沒有倉庫', income: 0 }, { name: '小倉庫', income: 40, cost: 4000 }, { name: '物流倉庫', income: 90, cost: 9000 }, { name: '大型物流中心', income: 160, cost: 18000 }];
const fleetCap = () => 5 + (save.company.warehouse || 0);
const truckPrice = (model) => Math.round(TRUCK_MODELS[model].price * (1 + 0.25 * Math.max(0, save.company.trucks - 1)) / 100) * 100;
const DRIVER_NAMES = ['阿哲', '志明', '小宇', '建宏', '阿凱', '家豪', '美玲', '雅婷', '大雄', '阿明', '小芳', '俊傑'];
let driverPool = null;
function makeDrivers() { driverPool = [0, 1, 2].map(() => { const skill = 1 + Math.floor(Math.random() * 3); return { name: DRIVER_NAMES[Math.floor(Math.random() * DRIVER_NAMES.length)], skill, fee: skill * 350 + Math.floor(Math.random() * 6) * 20 }; }); }
function addHistory(n, v) { save.company.history = (save.company.history || []).concat([{ n, v: Math.round(v) }]).slice(-12); }
function companyExtraHtml() {
  const c = save.company; if (!driverPool) makeDrivers();
  const wl = c.warehouse || 0, next = WAREHOUSE[wl + 1];
  const hist = c.history || [], mx = Math.max(50, ...hist.map((h) => Math.abs(h.v)));
  const units = c.fleetUnits.filter((u) => u.status === 'idle');
  return `<div class="company-section"><b>👷 司機招募</b><small>技術越好（星星越多）跑得越快、越少出事，但每趟薪水比較高（30＋15×星）。雇用後會換掉一台待命車的司機。</small>
    ${c.fleetUnits.length ? `<div class="contract-grid">${driverPool.map((d, i) => `<article class="contract-card"><div><b>${escapeHtml(d.name)}</b><span>${'⭐'.repeat(d.skill)}</span></div><small>簽約金 💰 ${d.fee}</small>${units.length ? `<label class="dispatch-pick">派到<select data-hire-unit="${i}">${units.map((u) => `<option value="${u.id}">${escapeHtml(u.name)}（現在 ${'⭐'.repeat(u.skill || 1)}）</option>`).join('')}</select></label><button data-hire="${i}">雇用</button>` : '<small>車都出去送貨了，回來才能換司機</small>'}</article>`).join('')}</div><button class="dispatch-go" data-hire-refresh>🔄 看看其他人（💰 50）</button>` : '<small>先買一台營運卡車才需要司機。</small>'}</div>
    <div class="company-section"><b>🏬 倉庫</b><small>現在：${WAREHOUSE[wl].name}${wl ? `｜每 2 分鐘倉儲收入 💰 ${WAREHOUSE[wl].income}` : ''}｜車隊上限 ${fleetCap()} 台</small>
    ${next ? `<div class="company-upgrade"><span>升級成「${next.name}」<br><small>每 2 分鐘收入 ${next.income}、車隊上限 +1</small></span><button data-company-action="warehouse">升級｜💰 ${next.cost}</button></div>` : '<small>已經是最大的物流中心了！</small>'}</div>
    <div class="company-section"><b>📈 最近 12 筆收支</b><small>綠色是賺、紅色是賠（送貨、車隊、倉庫都算）。</small>
    <div class="fin-bars">${hist.length ? hist.map((h) => `<div class="fin-bar" title="${escapeHtml(h.n)} ${h.v}"><i class="${h.v >= 0 ? 'up' : 'down'}" style="height:${Math.max(3, Math.round(Math.abs(h.v) / mx * 70))}px"></i><small>${escapeHtml(h.n)}</small></div>`).join('') : '<small>還沒有紀錄，送一趟貨就會出現。</small>'}</div></div>`;
}
function logFleetEvent(message) { save.company.fleetLog.unshift({ time: Date.now(), message: String(message).slice(0,100) }); save.company.fleetLog = save.company.fleetLog.slice(0,20); }
while (save.company.fleetUnits.length < Math.max(0, save.company.trucks - 1)) save.company.fleetUnits.push(createFleetUnit(save.company.fleetUnits.length));
save.company.fleetUnits = save.company.fleetUnits.slice(0, Math.max(0, save.company.trucks - 1));
for (const k of ITEM_KEYS) if (!isOwned(k, save.truck[k])) save.truck[k] = DEFAULT_TRUCK[k];
// v35：收支帳本（每一筆收入、支出都記下來，最多 200 筆）
const TEST_COINS = 999999;
function money(amount, cat, note = '') {
  amount = Math.round(amount); if (!amount) return;
  if (amount < 0) amount = -Math.min(save.coins, -amount); // 錢不夠就扣到 0
  if (save.testBak) { // 測試模式：花錢不扣、不記帳；送貨和獎勵賺的記著，關掉後會加回去
    save.coins = TEST_COINS; if (amount < 0 || !['送貨', '獎勵'].includes(cat)) return; save.testBak.coins += amount;
  } else save.coins += amount;
  const L0 = save.ledger && save.ledger[0];
  if (L0 && L0.cat === cat && L0.note === note && Date.now() - L0.t < 60000 && Math.sign(L0.v) === Math.sign(amount)) { L0.v += amount; L0.t = Date.now(); } // 加油這種一點一點扣的合成一筆
  else save.ledger = [{ t: Date.now(), cat, note, v: amount }, ...(save.ledger || [])].slice(0, 200);
  if (typeof updateCoins === 'function' && document.getElementById('coinNum')) updateCoins();
}
// v44：存檔時順便記下位置和任務（遊戲剛載入、S 還沒建立時跳過）
function persist() {
  try { if (S.mode === 'drive' && S.mission) save.run = { x: S.x, z: S.z, y: S.y, h: S.heading, coupled: S.coupled, mission: S.mission, parked: S.parked }; } catch (e) { /* 還沒開始玩 */ }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch (e) { return false; }
}
// v44：存檔格式版本轉換（以後改格式時在這裡加一段，舊存檔照樣讀得到）
function migrateSave(s) { if (!s || typeof s !== 'object') return s; if (!s.ver || s.ver < 3) { /* v1、v2 → v3：缺的欄位 loadSave 會補預設值 */ } return s; }
let draft = { ...save.truck };
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ================= 3D =================
// v32：舊存檔的「順」等於現在的「中」（保留陰影），只轉換一次
save.flags = save.flags || {};
if (!save.flags.q32) { if (save.settings.quality === 'low') save.settings.quality = 'mid'; save.flags.q32 = true; persist(); }
// v51：手機平板一律先用 LOW（之前預設 MEDIUM，iPhone 太慢）；想要漂亮一點可以到設定自己調高
if (PHONE && !save.flags.q51) { save.settings.quality = 'low'; save.flags.q51 = true; persist(); }
// v32：畫質三段　高＝全部效果／中＝柔和陰影＋發光暗角（不做角落陰影）／低＝不做後製、不做陰影
// v43：ULTRA＝高畫質再加 4096 陰影、更細的環境光遮蔽、景深、2 倍解析度
// v56：沒用到顯示卡（瀏覽器硬體加速關著）→ 這次一律用 LOW（不改存檔）；內建顯示卡第一次自動改 LOW
const GPU = gpuInfo();
if (!PHONE && GPU.weak && !GPU.soft && !save.flags.q56) { save.settings.quality = 'low'; save.flags.q56 = true; persist(); }
const QUAL = GPU.soft ? 'low' : save.settings.quality, ULTRA = QUAL === 'ultra', HIGH = QUAL === 'high' || ULTRA, LOWQ = QUAL === 'low';
const canvas = $('#c');
if (GPU.none) { gpuNotice(); $('#loadMsg').textContent = '這個瀏覽器開不了 3D 畫面'; throw new Error('沒有 WebGL2'); }
const { renderer, Q: GQ } = createRenderer(canvas, QUAL); // v45：畫質設定集中在 js/graphics.js（GraphicsManager）
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 3000); camera.layers.enable(1); // 第 1 層＝立體草，後照鏡不畫
if (GPU.soft) renderer.setPixelRatio(0.5); // 沒有顯示卡：解析度減半
const env = createEnv(renderer, scene, LOWQ, HIGH); setTruckLow(LOWQ);
setupShadows(env.sun, GQ); setCabDetail(HIGH);
const wetRefl = HIGH && save.settings.post !== false ? createWetReflection(renderer, scene, ULTRA) : null; // v58：雨天路面反射
// v47：場景模型（建築、工業、街道、樹木）先載好再蓋世界；載不到的那包會用程式畫的簡單場景，並在開始前明確告訴玩家
await loadEnv({ onProgress: (k) => { $('#loadMsg').textContent = `載入寫實場景 ${Math.round(k * 100)}%`; } }).catch((e) => console.error('場景素材載入失敗', e));
await new Promise((r) => setTimeout(r, 30)); // 讓「載入」文字先畫出來
buildWorld(scene, HIGH ? 'high' : 'low', LOWQ, HIGH ? { grass: ULTRA ? 9000 : 5200, rad: ULTRA ? 52 : 40 } : null); // v57：寫實地表、立體草
// 車流密度：少／中／多（多的時候路口會塞車）
const DENSITY = { few: [10, 4], normal: [HIGH ? 22 : 14, HIGH ? 8 : 5], many: [HIGH ? 38 : 26, HIGH ? 12 : 8] }[save.settings.traffic] || [14, 5];
if (GPU.soft) { DENSITY[0] = 4; DENSITY[1] = 2; }
else if (LOWQ) { DENSITY[0] = Math.round(DENSITY[0] * 0.65); DENSITY[1] = Math.max(2, Math.round(DENSITY[1] * 0.6)); }
const traffic = createTraffic(scene, DENSITY[0], DENSITY[1]);

let lampT = 0;
// 晚上：在卡車附近的路燈放真的燈光（最多 6 盞）
const lampLights = [];
for (let i = 0; i < (LOWQ ? 2 : 6); i++) { const l = new THREE.PointLight(0xffc98a, 0, 30, 1.6); scene.add(l); lampLights.push(l); }

// ================= 遊戲狀態 =================
const S = {
  mode: 'title', x: SPAWN.x, z: SPAWN.z, heading: SPAWN.heading, trailerHeading: SPAWN.heading,
  v: 0, steer: 0, thr: 0, brk: 0, gear: 1, shiftT: 0, rpm: 600, revHold: 0,
  wheelAngle: 0, travelled: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, bump: 0, lastV: 0, suspension: 0, suspensionV: 0, brakeTemp: 0, speedLimit: 50, rollover: false, rolloverWarned: false,
  lights: false, ind: null, blinkT: 0, blink: false, indArmed: false, wipers: false, wiperT: 0,
  cam: 0, camYaw: 0, camYawT: 0, shake: 0, cine: null, retarder: true, slip: 0, jackT: 0,
  gAng: 0.9, gDrag: null, gTab: 'model', pending: null, gRadius: 11, gHeight: 4.2, gPitch: 0.22, tAng: 0.62, tPitch: 0.06, tZoom: 1, gAutoRotate: true, gFocus: { x: 0, y: 2.4, z: 0 },
  mission: null, hint: '', time: 0, temp: 0.5, hornT: 0, bumpsThisJob: 0, loadT: 0,
  route: null, routeT: 0, dirtDrawn: save.dirt, fuelCoinAcc: 0, wasStopped: true, lastSurface: 'road',
  y: 0, yA: 0, grade: 0, tunNear: false, tunCam: false, tollSide: null,
  freeYaw: 2.4, freePitch: 0.35, camH: 1, dome: false,
  engineOn: true, crank: 0, cruise: 0, highBeam: false, troll: 0, trollV: 0, physAcc: 0, // v40：引擎發動、定速、遠燈、拖車側傾、物理固定步長
  handbrake: false, air: 1, paused: false, coupled: false, parked: null, pendingPark: null, canCouple: false, camDist: 1, camPitch: 0, // v33：手煞車、氣壓（1＝10 bar）、暫停；v34 鏡頭距離
};
let rig = null;
function rebuildRig(cfg) {
  if (rig) rig.dispose();
  S.builtTrailer = inGarage() ? cfg.trailerType : curTrailer();
  GEARS = save.truck.gbx === 'g14' ? GEARS14 : GEARS12; if (S.gear > GEARS.length) S.gear = GEARS.length;
  rig = buildRig(inGarage() ? cfg : { ...cfg, trailerType: curTrailer() }, save.dirt); // v36：開車時拖的是任務的拖車
  S.rigCfg = JSON.stringify(cfg); setShowTheme(cfg.theme);
  scene.add(rig.tractor, rig.trailer);
  L = rig.wheelbase || 3.8;
  // v39：駕駛室車內燈（O）
  if (!LOWQ) { // 手機不放車內燈（每多一盞燈，所有東西都要多算一次）
  const dome = new THREE.PointLight(0xffe2b0, 0, 3.4, 1.4); dome.position.copy(rig.camLocal).add(new THREE.Vector3(-0.55, 0.6, -0.2)); rig.cabInner.add(dome); rig.dome = dome;
  // v45：駕駛座視角的車內補光（白天從車窗進來的光；駕駛室裡面太暗時看不清儀表板）
  const fill = new THREE.PointLight(0xe4ecff, 0, 4, 1.0); fill.position.copy(rig.camLocal).add(new THREE.Vector3(-0.45, 0.22, -0.1)); rig.cabInner.add(fill); rig.fill = fill;
  }
  rig.setLoaded(!!(S.mission && S.mission.stage === 'deliver'));
  S.dirtDrawn = save.dirt;
  placeRig();
}
function inGarage() { return S.mode === 'garage'; }
function showing() { return S.mode === 'garage' || S.mode === 'title'; } // v59：主選單也在展示間
let showL = SHOW_LIGHTS[0]; // 展示間燈光
let insp = null;
function placeRig() {
  const g = showing();
  const x = g ? SHOWROOM.x : S.x, z = g ? SHOWROOM.z + 5 : S.z, y = g ? SHOWROOM.y + (insp ? insp.lift : 0) : S.y;
  const h = g ? 0 : S.heading, th = g ? 0 : S.trailerHeading;
  // 上下坡：車頭、拖車跟著路面抬頭／低頭
  const pT = g ? 0 : -Math.atan(S.grade), pTr = g ? 0 : -Math.atan((S.y - S.yA) / LT);
  rig.tractor.rotation.order = 'YXZ'; rig.trailer.rotation.order = 'YXZ';
  const tip = !g && S.rollover ? S.tipSide * 1.35 : 0, tipY = tip ? 1.25 : 0; // 翻車：整台倒在地上
  rig.tractor.position.set(x, y + S.bump + S.suspension + tipY, z);
  rig.tractor.rotation.set(S.pitch * 0.25 + pT, h, S.roll * 0.25 + tip);
  rig.cab.rotation.set(S.pitch, 0, S.roll);
  rig.trailer.position.set(x, y + S.bump * 0.6 + S.suspension * 0.55 + tipY, z);
  rig.trailer.rotation.set(pTr, th, tip);
  rig.trailerBody.rotation.set(0, 0, S.roll * 0.3 + S.troll);
  // v36：還沒連接的拖車停在裝貨點（沒有就不顯示）
  const loose = S.mode === 'drive' && !S.coupled; // 主選單、改裝廠：顯示接好的樣子
  rig.trailer.visible = (!loose || !!S.parked) && !S.hideRig && S.mode !== 'title' && !(insp && (insp.on || insp.lift > 0.01)); rig.tractor.visible = !S.hideRig;
  if (loose && S.parked) { const P = S.parked; rig.trailer.position.set(P.x, P.y ?? 0, P.z); rig.trailer.rotation.set(0, P.h, 0); rig.trailerBody.rotation.set(0, 0, 0); }
}

// ================= 送貨任務 =================
const CARGOS = [
  // fragile＝易碎（怕撞、怕急煞）；fresh＝生鮮（時間比較趕）
  // v36：cat＝貨物種類、tr＝要用的拖車（box 廂型／flat 平板／dump 砂石斗）；danger＝危險品、heavy＝重型機械
  { n: '🍌 香蕉', t: 14, fresh: true, cat: '冷凍貨物', tr: 'box' }, { n: '🚗 小汽車', t: 10, fragile: true, cat: '一般貨物', tr: 'flat' }, { n: '🍦 冰淇淋', t: 12, fresh: true, cat: '冷凍貨物', tr: 'box' }, { n: '🔩 鋼筋', t: 24, cat: '鋼材', tr: 'flat' }, { n: '🧱 水泥', t: 22, cat: '建築材料', tr: 'box' },
  { n: '🧸 玩具', t: 6, cat: '一般貨物', tr: 'box' }, { n: '🍉 西瓜', t: 16, fragile: true, cat: '一般貨物', tr: 'box' }, { n: '🦖 恐龍蛋', t: 8, fragile: true, cat: '一般貨物', tr: 'box' }, { n: '🏗️ 砂石', t: 26, cat: '建築材料', tr: 'dump' }, { n: '🎁 禮物', t: 5, fragile: true, cat: '一般貨物', tr: 'box' },
  { n: '🌲 木頭', t: 20, cat: '木材', tr: 'flat' }, { n: '🐟 魚', t: 15, fresh: true, cat: '冷凍貨物', tr: 'box' },
  { n: '📦 貨櫃', t: 18, cat: '貨櫃', tr: 'flat' }, { n: '🚜 挖土機', t: 28, heavy: true, cat: '重型機械', tr: 'flat' }, { n: '⛽ 汽油', t: 20, danger: true, cat: '危險品', tr: 'box' },
  { n: '🧪 化學原料', t: 16, danger: true, cat: '危險品', tr: 'box' }, { n: '🏗️ H 型鋼樑', t: 26, cat: '鋼材', tr: 'flat' }, { n: '🥩 冷凍肉品', t: 17, fresh: true, cat: '冷凍貨物', tr: 'box' },
  { n: '🌳 原木', t: 24, cat: '木材', tr: 'flat' }, { n: '🚧 水泥管', t: 22, cat: '建築材料', tr: 'flat' }, { n: '🏭 發電機組', t: 26, heavy: true, cat: '重型機械', tr: 'flat' }, { n: '📦 雙櫃貨櫃', t: 24, cat: '貨櫃', tr: 'flat' },
  // v42：農產品、工業設備
  { n: '🌾 稻米', t: 18, cat: '農產品', tr: 'box' }, { n: '🍍 鳳梨', t: 14, fragile: true, cat: '農產品', tr: 'box' }, { n: '🥬 高麗菜', t: 12, fresh: true, cat: '農產品', tr: 'box' },
  { n: '⚙️ 工具機', t: 22, fragile: true, cat: '工業設備', tr: 'flat' }, { n: '🔋 變壓器', t: 24, fragile: true, cat: '工業設備', tr: 'flat' },
];
const CARGO_CATS = { '一般貨物': '📦', '農產品': '🌾', '貨櫃': '🚢', '鋼材': '🔩', '木材': '🌲', '建築材料': '🧱', '工業設備': '⚙️', '重型機械': '🚜', '冷凍貨物': '❄️', '危險品': '⚠️' };
const TRAILER_N = { box: '廂型拖車', flat: '平板拖車', dump: '砂石斗' };
const cargoRule = (j) => j.danger ? '危險品，別撞到' : j.heavy ? '超重，轉彎慢慢來' : j.fresh ? '要準時，遲到會壞' : j.fragile ? '易碎，輕輕開' : '';
// v38：職業等級（經驗值每級需要越來越多）、高等級才能接的貨
const levelOf = (xp) => { let lv = 1, need = 500, left = xp; while (left >= need && lv < 50) { left -= need; lv++; need = Math.round(need * 1.18); } return { lv, cur: left, need }; };
const CAT_LEVEL = { '危險品': 3, '重型機械': 4, '貨櫃': 2, '工業設備': 2 };
// 目前拖的拖車種類：有任務就用任務的拖車，不然用自己改裝的
const curTrailer = () => (S.mission && S.mission.tr) || save.truck.trailerType;
const CONTRACTS = [
  { cargo: 0, type: '冷鏈生鮮', multiplier: 1.32, note: '需準時送達，香蕉保鮮運輸' },
  { cargo: 1, type: '高價車輛', multiplier: 1.42, note: '高價貨物，安全抵達最重要' },
  { cargo: 2, type: '冷凍配送', multiplier: 1.5, note: '冰品低溫運送，報酬較高' },
  { cargo: 3, type: '重型鋼材', multiplier: 1.22, note: '重載貨物，考驗爬坡與煞車' },
  { cargo: 7, type: '精密易碎品', multiplier: 1.58, note: '恐龍蛋易碎，零碰撞獎金更重要' },
  { cargo: 9, type: '急件快遞', multiplier: 1.4, note: '高單價急件，適合快速交付' },
  { cargo: 11, type: '水產冷鏈', multiplier: 1.36, note: '魚貨低溫運輸' },
  { cargo: 10, type: '木材運輸', multiplier: 1.14, note: '大型建材，穩定行駛' },
];
function dispatchUnit(id, cargoIndex) {
  const u=save.company.fleetUnits.find(v=>v.id===id); if(!u || u.status!=='idle') return;
  if(u.fuel<0.18){toast(`${u.name} 油量不足，請先補給`);return;}
  if(u.condition<0.25){toast(`${u.name} 車況不佳，請先維修`);return;}
  if((u.fatigue||0)>0.72){toast(`${u.driver} 疲勞過高，請先安排休息`);return;}
  if(!Number.isInteger(cargoIndex)||!CARGOS[cargoIndex]) return;
  let a=Math.floor(Math.random()*DEPOTS.length), b; do{b=Math.floor(Math.random()*DEPOTS.length);}while(a===b);
  const A=DEPOTS[a],B=DEPOTS[b],cargo=CARGOS[cargoIndex],ct=CONTRACTS.find(v=>v.cargo===cargoIndex);
  const dist=Math.hypot(A.x-B.x,A.z-B.z),base=Math.round((80+dist*.45+cargo.t*4)/10)*10;
  u.status='outbound';u.phase='outbound';u.stopTimer=0;u.driverState='執勤中';u.fatigue=clamp(u.fatigue+0.28,0,1);u.eventChecked=false;u.lastEvent='已出車，依導航前往目的地';u.progress=0;const TM=TRUCK_MODELS[u.model||'std'];u.duration=clamp((58+dist*.12)*(1-save.company.engineLevel*.04)*(1-0.08*((u.skill||1)-1))/TM.speed,45,160);u.cargoIndex=cargoIndex;u.origin=a;u.destination=b;u.reward=Math.round(base*(ct?ct.multiplier:1)*TM.mult);
  logFleetEvent(`${u.name} 派遣：${A.name} → ${B.name}｜${cargo.n}`);persist();traffic.syncFleet(save.company.fleetUnits,save.company.name);renderGarage();toast(`${u.name} 已出車：${A.name} → ${B.name}`);Snd.buy();
}
function serviceFleetUnit(id, kind) {
  const u=save.company.fleetUnits.find(v=>v.id===id);if(!u||u.status!=='idle')return;
  const cost=kind==='fuel'?180:kind==='repair'?260:90;if(save.coins<cost){toast(`金幣不足，還差 ${cost-save.coins} 金幣`);return;}
  money(-cost,'車隊',kind==='fuel'?'車隊加油':kind==='repair'?'車隊維修':'司機休息');save.company.expenses+=cost;logFleetEvent(`${u.name} ${kind==='fuel'?'燃油補給':kind==='repair'?'車輛維修':'司機休息'}｜支出 ${cost}`);if(kind==='fuel')u.fuel=1;else if(kind==='repair')u.condition=1;else {u.fatigue=0;u.driverState='待命';u.lastEvent='司機已完成休息';}
  persist();updateCoins();renderGarage();toast(`${u.name} ${kind==='fuel'?'補給完成':'維修完成'}`);Snd.buy();
}
let dispatchSaveT=0, dispatchUiT=0;
S.followFleetId = null;
function updateDispatchFleet(dt) {
  let changed=false;
  for(const u of save.company.fleetUnits){
    if(u.status!=='outbound'&&u.status!=='returning')continue;
    if(u.phase==='unloading'){u.stopTimer=Math.max(0,(u.stopTimer||0)-dt);if(u.stopTimer<=0){u.status='returning';u.phase='returning';u.driverState='返程中';u.progress=0;u.duration=Math.max(55,u.duration*.82);u.lastEvent='卸貨完成，空車返程';changed=true;}continue;}
    u.progress=Math.min(1,u.progress+dt/u.duration);
    if(u.progress>=1){
      if(u.status==='outbound'){
        if(!u.eventChecked){u.eventChecked=true;if(Math.random()<0.16*(1-0.3*((u.skill||1)-1))+(u.condition<0.35?0.15:0)){u.incidents=(u.incidents||0)+1;u.condition=clamp(u.condition-0.08,0,1);u.lastEvent='途中輪胎／路況異常，已扣除車況並完成安全處置';logFleetEvent(`${u.name} 發生道路事件，車況下降`);toast(`⚠️ ${u.name} 發生道路事件，車隊已通報`);}else{u.lastEvent='貨物安全送達，沒有事故紀錄';}}

        const cargo=CARGOS[u.cargoIndex]||CARGOS[0],origin=DEPOTS[u.origin],dest=DEPOTS[u.destination];
        const payout=Math.max(0,u.reward-35);money(payout,'車隊','車隊送貨淨收入');addHistory('車隊',payout);save.company.revenue+=u.reward;save.company.contracts++;u.earned+=u.reward;
        save.company.expenses+=35;save.company.fuelCost=(save.company.fuelCost||0)+35;u.fuel=clamp(u.fuel-.16*(1-save.company.fuelLevel*.1),0,1);u.condition=clamp(u.condition-.025,0,1);
        u.phase='unloading';u.stopTimer=4;u.driverState='裝卸作業';u.progress=1;u.lastEvent=`已抵達 ${dest.name}，正在卸貨`;logFleetEvent(`${u.name} 已抵達 ${dest.name}，完成 ${cargo.n} 交付`);
        toast(`🚛 ${u.name} 已送達 ${dest.name}｜${cargo.n} 淨入帳 +${payout}`);popup(`車隊淨收益 +${payout}`);Snd.coin();
      }else{
        const wage=30+15*(u.skill||1), maintenance=u.condition<0.5?60:25; addHistory('薪資',-(wage+maintenance)); save.company.wages=(save.company.wages||0)+wage; save.company.maintenance=(save.company.maintenance||0)+maintenance; save.company.expenses+=wage+maintenance; save.coins=Math.max(0,save.coins-wage-maintenance); u.status='idle';u.driverState=u.fatigue>0.72?'需要休息':'待命';u.progress=0;u.cargoIndex=null;u.origin=null;u.destination=null;u.reward=0;u.phase='outbound';u.lastEvent=`已返抵物流中心｜司機薪資 ${wage}、保養 ${maintenance}`;u.eventChecked=false;logFleetEvent(`${u.name} 完成往返任務｜薪資 ${wage}、保養 ${maintenance}`);toast(`🚛 ${u.name} 已返抵｜薪資與保養支出 ${wage+maintenance}`);
      }
      changed=true;
    }
  }
  // v29：倉庫每 2 分鐘的倉儲收入
  const wl=save.company.warehouse||0; if(wl){ save.company.whT=(save.company.whT||0)+dt; if(save.company.whT>=120){ save.company.whT=0; const inc=WAREHOUSE[wl].income; money(inc,'倉庫','倉儲收入'); save.company.revenue+=inc; addHistory('倉庫',inc); logFleetEvent(`${WAREHOUSE[wl].name} 倉儲收入 +${inc}`); toast(`🏬 倉儲收入 +${inc}`,1400); changed=true; } }
  dispatchSaveT+=dt;dispatchUiT+=dt;
  if(changed||dispatchSaveT>=5){dispatchSaveT=0;persist();updateCoins();}
  if(dispatchUiT>=1.2){dispatchUiT=0;if(inGarage()&&S.gTab==='company'&&!$('#gBody').contains(document.activeElement))renderGarage();} // 正在選貨物／改車牌時不要重畫，不然選單會被關掉
}
// v74：自己送貨的運費倍數（嫌賺太少／太多改這個數字就好；經驗值不受影響）
const PAY_RATE = 2;
// v28：一張訂單（起點、終點、貨物、時限、運費）
function makeJob(fromIdx = null, cargoIdx = null) {
  const r = Math.random;
  const ci = cargoIdx == null ? Math.floor(r() * CARGOS.length) : clamp(cargoIdx, 0, CARGOS.length - 1);
  const c0 = CARGOS[ci];
  let a = fromIdx ?? Math.floor(r() * DEPOTS.length);
  let b, guard = 0; do { b = Math.floor(r() * DEPOTS.length); } while (b === a && guard++ < 50);
  const A = DEPOTS[a], B = DEPOTS[b], c = CARGOS[ci];
  const contract = CONTRACTS.find(v => CARGOS[v.cargo] === c) || null;
  // v82：約 35% 是跨縣市的單：開出縣市邊界送到 1～3 個縣市外
  let tc = null, hops = 0, routeLen;
  if (r() < 0.35) {
    const cand = COUNTIES.filter((c) => { const p = countyPath(COUNTY.id, c.id); return p && p.length >= 1 && p.length <= 3; });
    if (cand.length) { tc = cand[Math.floor(r() * cand.length)].id; hops = countyPath(COUNTY.id, tc).length; }
  }
  if (tc) {
    const path = countyPath(COUNTY.id, tc), ex = exitPoint(path[0].dir), prev = path.length > 1 ? path[path.length - 2].id : COUNTY.id;
    const inS = NB[tc].s === prev, entry = inS ? { x: EXIT_S + 3.5, z: EXIT_Z - 18, y: 0 } : { x: EXIT_N - 3.5, z: -EXIT_Z + 18, y: 0 }; // 到目的縣市是從哪個出口進去
    routeLen = computeRoute({ x: A.x, z: A.z, y: 0 }, ex).len + (hops - 1) * 900 + computeRoute(entry, B).len; // 中間經過的縣市約 900 公尺（北出口到南出口）
  }
  else routeLen = computeRoute({ x: A.x, z: A.z, y: 0 }, B).len;
  const toPick = computeRoute({ x: S.x, z: S.z, y: S.y }, A).len;
  const urgent = !!c.fresh || r() < 0.25;
  const base = Math.round((80 + routeLen * 0.4 + c.t * 4) / 10) * 10;
  const reward = Math.round(PAY_RATE * base * (contract ? contract.multiplier : 1) * (urgent ? 1.2 : 1) * (c.danger ? 1.6 : c.heavy ? 1.45 : 1) * (tc ? 1.25 : 1));
  // 時限：照平均時速約 30 公里估，再多給一些時間（急件給得少）
  const deadline = Math.round(((toPick + routeLen) / 8.5 + 30) * (urgent ? 1.35 : 1.8));
  const dn = tc ? depotNamesFor(countyById(tc))[b] : null;
  return { ...(tc ? { tc, toName: dn.name, toEmoji: dn.emoji, hops } : {}), from: a, to: b, cargoIdx: ci, cargo: c.n, tons: c.t, fragile: !!c.fragile, fresh: !!c.fresh, danger: !!c.danger, heavy: !!c.heavy, cat: c.cat, tr: c.tr, urgent, reward, payRate: PAY_RATE, baseReward: base, contractType: contract ? contract.type : urgent ? '急件' : c.cat, deadline, routeLen };
}
function newMission(fromIdx = null, cargoIdx = null, job = null) {
  if (cargoIdx == null && !job && Number.isInteger(save.company.queuedCargo)) cargoIdx = save.company.queuedCargo;
  save.company.queuedCargo = null;
  const j = job || makeJob(fromIdx, cargoIdx);
  S.mission = { ...j, stage: 'pickup', wait: 0, elapsed: 0, cargoDmg: 0, fuel0: save.fuel, dmg0: save.damage };
  S.loadT = 0; S.route = null;
  // v36：任務的拖車停在裝貨點，要自己開過去倒車連接（如果剛卸下的拖車就在這裡，就用同一台）
  const pose = depotTrailerPose(j.from);
  if (!S.parked || Math.hypot(S.parked.x - pose.x, S.parked.z - pose.z) < 30) { S.parked = pose; S.pendingPark = null; }
  else S.pendingPark = pose; // 走遠了才把拖車移過去（不會在眼前消失）
  if (rig) { if (S.builtTrailer !== curTrailer() && !inGarage()) rebuildRig(save.truck); else rig.setLoaded(false); }
}
// 裝貨點的拖車位置：車尾朝建築、車頭（大栓）朝路
function depotTrailerPose(i) {
  const D = DEPOTS[i]; let fx = D.x - (D.bx ?? D.x), fz = D.z - (D.bz ?? D.z - 1); const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const x = D.x + fx * 4, z = D.z + fz * 4;
  return { x, z, h: Math.atan2(fx, fz), y: groundAt(x, z, D.y ?? null) };
}
// v36：倒車連接拖車（F）
function coupleTrailer() {
  if (S.coupled) { toast('拖車已經接好了；送到目的地的卸貨區停好就會自動卸貨', 2200); return; }
  if (!S.canCouple) { toast(S.parked && S.mission && S.mission.stage === 'pickup' ? '車頭要對齊拖車，慢慢倒車到拖車前面下方再按 F' : '附近沒有可以接的拖車', 2000); return; }
  const P = S.parked;
  S.coupled = true; S.trailerHeading = S.heading - wrapAngle(S.heading - P.h); S.x = P.x - Math.sin(S.heading) * 0.15; S.z = P.z - Math.cos(S.heading) * 0.15; S.v = 0;
  S.parked = null; S.canCouple = false; Snd.thud(0.35); Snd.airBrake();
  const m = S.mission;
  if (m && m.stage === 'pickup') {
    m.stage = 'deliver'; S.bumpsThisJob = 0; rig.setLoaded(true); S.route = null;
    Snd.coin(); popup(`🔗 拖車接好了！${m.cargo.split(' ')[0]} ${m.tons} 噸`);
    toast(m.danger ? '⚠️ 危險品：小心別撞到東西' : m.heavy ? '🚜 超重貨物：轉彎慢慢來' : m.tons >= 20 ? `載了 ${m.tons} 噸：煞車距離會變長，下坡用排氣煞車` : '跟著導航線把貨送到目的地', 3000);
  }
}
// 接單板：送完貨（或按 📋）挑下一張訂單；第一張一定是「就在這裡裝貨」的
let jobOffers = [], jobReceipt = null, jobHere = null;
const jobFilter = { cat: '全部', from: -1, to: -1, sort: 'pay' };
// v36：貨運市場（12 張單、每種貨物至少一張，可以篩選種類、出發地、目的地）
function showJobBoard(receipt = null, hereIdx = null) {
  jobReceipt = receipt; jobHere = hereIdx;
  jobOffers = [makeJob(hereIdx)];
  for (const cat of Object.keys(CARGO_CATS)) { const idx = CARGOS.map((g, i) => (g.cat === cat ? i : -1)).filter((i) => i >= 0); jobOffers.push(makeJob(null, idx[Math.floor(Math.random() * idx.length)])); }
  while (jobOffers.length < 12) jobOffers.push(makeJob());
  renderJobBoard();
}
function renderJobBoard() {
  const receipt = jobReceipt, hereIdx = jobHere;
  const st = (n) => '⭐'.repeat(n) + '☆'.repeat(5 - n);
  const mmss = (s) => `${Math.floor(s / 60)} 分 ${String(Math.round(s % 60)).padStart(2, '0')} 秒`;
  let h = `<div class="jb-head"><span>${receipt ? '✅ 送達！' : '📋 貨運市場'}</span><button id="jbClose">${receipt ? '先不接' : '關閉'}</button></div>`;
  if (receipt) {
    h += `<div class="receipt"><div class="stars">${st(receipt.stars)}</div>
      <div class="row"><span>運費（${escapeHtml(receipt.cargo)}）</span><b>${receipt.reward}</b></div>
      ${receipt.timeBonus ? `<div class="row"><span>準時獎金</span><b class="pos">+${receipt.timeBonus}</b></div>` : ''}
      ${receipt.dmgPct ? `<div class="row"><span>貨物損傷</span><b>${receipt.dmgPct}%</b></div>` : ''}
      ${receipt.bonus ? `<div class="row"><span>零碰撞獎金</span><b class="pos">+${receipt.bonus}</b></div>` : ''}
      ${receipt.fleet ? `<div class="row"><span>車隊營收</span><b class="pos">+${receipt.fleet}</b></div>` : ''}
      <div class="row"><span>花了 ${mmss(receipt.elapsed)}（時限 ${mmss(receipt.deadline)}）</span><b>${receipt.elapsed <= receipt.deadline ? '準時' : '遲到'}</b></div>
      <div class="row"><span>這趟用掉的油（加油時才付）</span><b>約 ${receipt.fuelCost}</b></div>
      ${receipt.notes.length ? `<div class="row"><span>${receipt.notes.join('、')}</span><b></b></div>` : ''}
      ${receipt.score ? `<div class="score">${receipt.score.map(([k, ok]) => `<span class="${ok ? 'ok' : 'bad'}">${ok ? '✔' : '✖'} ${k}</span>`).join('')}</div>` : ''}
      <div class="row total"><span>實拿</span><span>💰 ${receipt.payout}</span></div></div>`;
  }
  const depOpt = (sel) => `<option value="-1">全部</option>` + DEPOTS.map((d, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${d.emoji} ${d.name}</option>`).join('');
  h += `<div class="jb-filter">${['全部', ...Object.keys(CARGO_CATS)].map((c) => `<button class="${jobFilter.cat === c ? 'sel' : ''}" data-jcat="${c}">${c === '全部' ? '全部' : CARGO_CATS[c] + ' ' + c}</button>`).join('')}</div>
    <div class="jb-sel"><label>出發地 <select data-jsel="from">${depOpt(jobFilter.from)}</select></label><label>目的地 <select data-jsel="to">${depOpt(jobFilter.to)}<option value="-2" ${jobFilter.to === -2 ? 'selected' : ''}>🛣 其他縣市</option></select></label>
      <label>排序 <select data-jsel="sort"><option value="pay" ${jobFilter.sort === 'pay' ? 'selected' : ''}>運費高到低</option><option value="near" ${jobFilter.sort === 'near' ? 'selected' : ''}>離我近</option><option value="short" ${jobFilter.sort === 'short' ? 'selected' : ''}>路程短</option></select></label>
      <button data-jrefresh>🔄 換一批</button></div>`;
  const list = jobOffers.map((j, i) => ({ j, i })).filter(({ j }) => (jobFilter.cat === '全部' || j.cat === jobFilter.cat) && (jobFilter.from < 0 || j.from === jobFilter.from) && (jobFilter.to === -1 || (jobFilter.to === -2 ? !!j.tc : !j.tc && j.to === jobFilter.to)));
  const near = (j) => Math.hypot(DEPOTS[j.from].x - S.x, DEPOTS[j.from].z - S.z);
  list.sort((a, b) => jobFilter.sort === 'pay' ? b.j.reward - a.j.reward : jobFilter.sort === 'near' ? near(a.j) - near(b.j) : a.j.routeLen - b.j.routeLen);
  h += `<div class="jobs">${list.map(({ j, i }) => {
    const A = DEPOTS[j.from], B = jobDest(j), km = j.routeLen >= 1000 ? (j.routeLen / 1000).toFixed(1) + ' 公里' : Math.round(j.routeLen) + ' 公尺';
    const tags = [`${CARGO_CATS[j.cat] || '📦'} ${j.cat || '一般貨物'}`, j.urgent ? '⏱ 急件' : '', j.fragile ? '🥚 易碎' : '', j.fresh ? '🧊 生鮮' : '', j.heavy ? '🏋️ 超重' : j.tons >= 20 ? '🏋️ 重貨' : '', j.tc ? `🛣 跨縣市（經過 ${j.hops} 個交界）` : ''].filter(Boolean).map((t) => `<span>${t}</span>`).join('');
    const rule = cargoRule(j);
    const needLv = CAT_LEVEL[j.cat] || 1, locked = levelOf(save.xp || 0).lv < needLv;
    return `<div class="job ${j.danger ? 'danger' : ''} ${locked ? 'locked' : ''}"><div class="cg">${j.cargo}</div><small>${j.tons} 噸｜${TRAILER_N[j.tr] || '拖車'}｜${km}</small><small>${A.emoji} ${A.name} → ${B.emoji} ${B.name}</small><div class="tags">${tags}</div>${rule ? `<small class="rule">📌 ${rule}</small>` : ''}<small>時限 ${mmss(j.deadline)}｜預估運費</small><div class="pay">💰 ${j.reward}</div><button data-job="${i}" ${locked ? 'disabled' : ''}>${locked ? `🔒 等級 ${needLv} 解鎖` : i === 0 && hereIdx != null ? '就在這裡裝貨' : '接這張'}</button></div>`;
  }).join('') || '<div class="studio-note">沒有符合條件的訂單，換個篩選條件或按「換一批」</div>'}</div>`;
  $('#jobBody').innerHTML = h;
  $('#jobPanel').classList.remove('hidden');
}
function closeJobBoard() { $('#jobPanel').classList.add('hidden'); }
$('#jobBody').addEventListener('change', (e) => { const sel = e.target.closest('[data-jsel]'); if (!sel) return; const k = sel.dataset.jsel; jobFilter[k] = k === 'sort' ? sel.value : Number(sel.value); renderJobBoard(); });
$('#jobBody').addEventListener('click', (e) => {
  if (e.target.closest('#jbClose')) { closeJobBoard(); Snd.click(); return; }
  const fc = e.target.closest('[data-jcat]'); if (fc) { jobFilter.cat = fc.dataset.jcat; renderJobBoard(); Snd.click(); return; }
  if (e.target.closest('[data-jrefresh]')) { showJobBoard(null, jobHere); Snd.click(); return; }
  const b = e.target.closest('[data-job]'); if (!b) return;
  const j = jobOffers[Number(b.dataset.job)]; if (!j) return;
  if (levelOf(save.xp || 0).lv < (CAT_LEVEL[j.cat] || 1)) { toast(`職業等級 ${CAT_LEVEL[j.cat]} 才能接「${j.cat}」`, 1600); return; }
  newMission(null, null, j); closeJobBoard(); Snd.buy(); toast(`📋 接單：${j.cargo}，先到「${DEPOTS[j.from].name}」接${TRAILER_N[j.tr] || '拖車'}，再送到「${jobDest(j).name}」${j.tc ? '（開出縣市邊界，跟著導航走）' : ''}`, 3200);
});
if ($('#bJobs')) $('#bJobs').onclick = () => { if (S.mission && S.mission.stage === 'deliver') { toast('貨還在車上，先送到再接新的單', 1600); return; } showJobBoard(); };
// v82：跨縣市：還沒到目的縣市前，導航目標是往那邊的縣市出口
function exitPoint(dir) { const n = dir === 'n'; return { x: n ? EXIT_N + 3.5 : EXIT_S - 3.5, z: n ? -EXIT_Z - 8 : EXIT_Z + 8 }; }
function crossExit(m) {
  if (!m || m.stage !== 'deliver' || !m.tc || m.tc === COUNTY.id) return null;
  const p = countyPath(COUNTY.id, m.tc); if (!p || !p.length) return null;
  const nx = countyById(p[0].id);
  return { ...exitPoint(p[0].dir), name: `${p[0].dir === 'n' ? '北' : '南'}邊出口（往 ${nx.name}）`, emoji: p[0].dir === 'n' ? '⬆' : '⬇', color: '#ff9f1c', exit: true };
}
// 訂單目的地（跨縣市的先用那個縣市的名字）
function jobDest(j) { return j.tc && j.tc !== COUNTY.id ? { name: `${countyById(j.tc).short} ${j.toName}`, emoji: j.toEmoji } : DEPOTS[j.to]; }
function missionTarget() { const m = S.mission; return crossExit(m) || DEPOTS[m.stage === 'pickup' ? m.from : m.to]; }
// 車斗：空車重量（噸）、重心係數（廂型車斗高、平板車低）
const TRAILER_PHYS = { box: { empty: 7.5, cg: 1.1 }, flat: { empty: 6, cg: 0.85 }, dump: { empty: 9, cg: 1.0 } };
function cargoTons() { return S.mission && S.mission.stage === 'deliver' ? S.mission.tons : 0; }
function checkMission(dt) {
  const m = S.mission; if (!m) return;
  m.elapsed = (m.elapsed || 0) + dt;
  // 貨物損傷：急煞、碎石路高速顛簸（易碎貨更怕）
  if (m.stage === 'deliver') {
    const fr = m.fragile ? 2.2 : 1;
    const decel = -((S.v - (S.prevV ?? S.v)) / Math.max(dt, 1e-3)); S.prevV = S.v;
    if (decel > 6.4) m.cargoDmg = Math.min(1, m.cargoDmg + dt * 0.02 * fr);
    if (S.lastSurface !== 'road' && Math.abs(S.v) > 8) m.cargoDmg = Math.min(1, m.cargoDmg + dt * 0.006 * fr);
    if (S.rollover) m.cargoDmg = 1;
    if ((S.drift || 0) > 0.3) m.cargoDmg = Math.min(1, m.cargoDmg + dt * 0.01 * fr); // v76：載貨甩尾，貨物會受損
  }
  if (m.stage === 'deliver') {
    if (m.fresh && m.elapsed > m.deadline) m.cargoDmg = Math.min(1, m.cargoDmg + dt * 0.003); // 生鮮遲到慢慢壞掉
  }
  if (m.wait > 0) { m.wait -= dt; return; }
  if (m.stage === 'pickup') return; // v36：裝貨＝到裝貨點倒車連接拖車（coupleTrailer）
  const d = missionTarget(), cx = S.x + Math.sin(S.heading) * 2, cz = S.z + Math.cos(S.heading) * 2;
  if (d.exit) return; // 跨縣市：還在路上
  if (Math.hypot(cx - d.x, cz - d.z) < 11) {
    if (Math.abs(S.v) > 0.6) { S.hint = '停進黃色框裡，踩煞車停好'; S.loadT = 0; return; }
    S.loadT += dt;
    S.hint = m.stage === 'pickup' ? `裝貨中… ${Math.min(100, Math.round((S.loadT / 3) * 100))}%` : `卸貨中… ${Math.min(100, Math.round((S.loadT / 3) * 100))}%`;
    if (S.loadT < 3) return;
    S.loadT = 0;
    if (m.stage === 'pickup') {
      m.stage = 'deliver'; S.bumpsThisJob = 0; rig.setLoaded(true); S.route = null;
      Snd.coin(); popup(`${m.cargo.split(' ')[0]} 裝好了！${m.tons} 噸`);
      const TRp = TRAILER_PHYS[curTrailer()] || TRAILER_PHYS.box;
      toast(m.tons >= 20 || TRp.cg > 1.05 ? `載了 ${m.tons} 噸、重心比較高：轉彎和下坡要慢慢開` : `載了 ${m.tons} 噸：煞車距離會變長喔`, 2600);
    } else {
      // v28：結算（準時、損傷、評價）
      const bonus = S.bumpsThisJob === 0 && m.cargoDmg < 0.02 ? Math.round(m.reward * 0.15) : 0;
      const late = Math.max(0, m.elapsed - m.deadline), early = m.elapsed <= m.deadline;
      const timeBonus = early && m.urgent ? Math.round(m.reward * 0.15) : 0;
      const fleetGross = Math.max(0, save.company.trucks - 1) * 120;
      const fleetCost = Math.max(0, save.company.trucks - 1) * 45;
      const payout = Math.max(0, m.reward + bonus + timeBonus + fleetGross - fleetCost);
      let stars = 5; const notes = [];
      if (!early) { stars--; if (late > 60) stars--; }
      if (m.cargoDmg > 0.4) stars -= 2; else if (m.cargoDmg > 0.1) stars--;
      // v42：車輛損壞、駕駛安全（碰撞次數）也算分；油耗只做紀錄
      const vehDmg = Math.max(0, save.damage - (m.dmg0 ?? save.damage)), fuelUsed = Math.max(0, m.fuel0 - save.fuel);
      if (vehDmg > 0.1) { stars--; notes.push(`車損 +${Math.round(vehDmg * 100)}%`); }
      if (S.bumpsThisJob > 2) { stars--; notes.push(`碰撞 ${S.bumpsThisJob} 次`); }
      const score = [['運送時間', early], ['車輛損壞', vehDmg <= 0.1], ['貨物損壞', m.cargoDmg <= 0.1], ['燃油消耗', fuelUsed < 0.25], ['駕駛安全', S.bumpsThisJob <= 2]];
      stars = clamp(stars, 1, 5);
      money(payout, '送貨', m.cargo); save.deliveries++;
      const lv0 = levelOf(save.xp || 0).lv, gain = Math.round(60 + m.reward / (m.payRate || 1) / 8 + stars * 25 + (m.danger || m.heavy ? 60 : 0));
      save.xp = (save.xp || 0) + gain; const lv1 = levelOf(save.xp).lv;
      setTimeout(() => toast(lv1 > lv0 ? `🎖 升級了！職業等級 ${lv1}${Object.entries(CAT_LEVEL).filter(([, l]) => l === lv1).map(([c]) => `，解鎖「${c}」`).join('')}` : `🎖 經驗值 +${gain}`, 2600), 900);
      save.jobs = save.jobs || { done: 0, stars: 0 }; save.jobs.done++; save.jobs.stars += stars; addHistory('送貨', payout);
      // v31：成就用的紀錄
      const fl = save.flags = save.flags || {}, dk = DEPOTS[m.to].kind;
      if (stars === 5) fl.star5 = true; if (dk === 'lumber') fl.lumber = true; if (dk === 'quay') fl.quay = true;
      if (env.state.night > 0.7) fl.night = true; if (env.state.snow) fl.snow = true; if (m.tons >= 24) fl.heavy = true;
      save.company.revenue += m.reward + bonus + timeBonus + fleetGross;
      save.company.expenses += fleetCost; save.company.contracts++;
      persist(); updateCoins();
      Snd.coin(); setTimeout(() => Snd.buy(), 350); popup(`💰 +${payout}`);
      const receipt = { cargo: m.cargo, reward: m.reward, timeBonus, dmgPct: Math.round(m.cargoDmg * 100), bonus, fleet: fleetGross - fleetCost, payout, stars, elapsed: m.elapsed, deadline: m.deadline, fuelCost: Math.max(0, Math.round((m.fuel0 - save.fuel) * 60)), notes, score };
      const here = m.to;
      // v36：卸完貨把拖車留在卸貨區（拖車大栓在第五輪的位置），換成空車頭
      S.coupled = false; S.parked = { x: S.x + Math.sin(S.heading) * 0.15, z: S.z + Math.cos(S.heading) * 0.15, h: S.trailerHeading, y: S.y }; S.trailerHeading = S.heading; S.yA = S.y;
      rig.setLoaded(false); toast('拖車已經放下，接下一張單後去裝貨點接新的拖車', 2600);
      newMission(here); S.mission.wait = 2.2;
      showJobBoard(receipt, here);
    }
  } else S.loadT = 0;
}

// ================= 輸入 =================
const input = { up: false, down: false, left: false, right: false };
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
window.addEventListener('keydown', (e) => {
  if (inGarage() && e.code === 'Escape') { closeGarage(); return; }
  if (e.target && e.target.tagName === 'INPUT') return;
  // v33：地圖、選單（開著時遊戲暫停）
  if (e.code === 'KeyM' && !e.repeat && S.mode !== 'garage') { toggleMap(); e.preventDefault(); return; }
  if (e.code === 'Escape' && !e.repeat) {
    if (!$('#regionPanel').classList.contains('hidden')) { closeRegionPicker(); return; }
    if (!$('#mapPanel').classList.contains('hidden')) { toggleMap(false); return; }
    if (!$('#jobPanel').classList.contains('hidden')) { closeJobBoard(); return; }
    if (!$('#menuPanel').classList.contains('hidden')) { closeMenu(); return; }
    if (S.mode === 'drive') { openMenu('pause'); return; }
  }
  if (S.paused) return;
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = true; S.touchDrive = false; e.preventDefault(); }
  if (e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
  if (e.repeat || S.mode !== 'drive') return;
  const k = e.code;
  if (k === 'KeyH') honk();
  else if (k === 'KeyL') toggleLights();
  else if (k === 'KeyC') switchCam();
  else if (k === 'Backspace') resetTruck();
  else if (k === 'Space') toggleHandbrake();
  else if (k === 'KeyR') toggleGearbox();
  else if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'PageUp') manualShift(1);
  else if (k === 'ControlLeft' || k === 'ControlRight' || k === 'PageDown') manualShift(-1);
  else if (k === 'KeyN') toggleSound();
  else if (k === 'KeyF') coupleTrailer();
  else if (k === 'KeyI') toggleEngine();
  else if (k === 'KeyV') toggleCruise();
  else if (k === 'BracketLeft') S.camH = clamp(S.camH - 0.15, 0.4, 2.2);
  else if (k === 'BracketRight') S.camH = clamp(S.camH + 0.15, 0.4, 2.2);
  else if (k === 'KeyO') { S.dome = !S.dome; Snd.click(); toast(S.dome ? '💡 車內燈：開' : '車內燈：關', 900); }
  else if (k === 'Equal' || k === 'NumpadAdd') S.camDist = clamp(S.camDist / 1.15, 0.55, 2.2);
  else if (k === 'Minus' || k === 'NumpadSubtract') S.camDist = clamp(S.camDist * 1.15, 0.55, 2.2);
  else if (k === 'KeyG') openGarage();
  else if (k === 'KeyQ') setIndicator('L');
  else if (k === 'KeyE') setIndicator('R');
  else if (k === 'KeyZ') toggleReverse();
  else if (k === 'KeyX') setIndicator('H');
  else if (k === 'KeyK') toggleWipers();
  else if (k === 'KeyT') cycleEnv('time');
  else if (k === 'KeyY') cycleEnv('weather');
  else if (k === 'KeyJ') toggleRetarder();
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) wasHidden = true; });
function releaseAll() { for (const k in input) input[k] = false; stickReset(); document.querySelectorAll('.tc').forEach((b) => b.classList.remove('on')); }
window.addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); releaseAll(); Snd.suspend(); } else Snd.resume(); });
window.addEventListener('beforeunload', () => persist());
document.querySelectorAll('.tc').forEach((b) => {
  const k = b.dataset.k;
  const on = (e) => { e.preventDefault(); input[k] = true; S.touchDrive = true; b.classList.add('on'); Snd.init(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* 忽略 */ } };
  const off = () => { input[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});
// v73：方向換回 ◀ ▶ 左右按鈕（可在設定換成左右滑桿）
const stickEl = $('#stick') || document.createElement('div'), stickKnob = stickEl.querySelector('i') || document.createElement('i'); // 網頁還是舊快取時不要當掉
const unstickEl = $('#unstick') || document.createElement('button');
let stickId = null, stickX0 = 0, stickDir = 0;
const slideMode = () => save.settings.wheel === 'slide';
function steerBtn(d) { if (d === stickDir) return; if (stickDir) input[stickDir < 0 ? 'left' : 'right'] = false; stickDir = d; if (d) input[d < 0 ? 'left' : 'right'] = true; stickEl.classList.toggle('l', d < 0); stickEl.classList.toggle('r', d > 0); }
function stickReset() { stickId = null; S.stick = 0; steerBtn(0); stickKnob.style.transform = ''; stickEl.classList.remove('on'); }
stickEl.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation(); if (stickId !== null) stickReset(); Snd.init(); S.touchDrive = true; stickId = e.pointerId; stickEl.classList.add('on');
  const r = stickEl.getBoundingClientRect(), cx = r.left + r.width / 2; stickX0 = Math.abs(e.clientX - cx) < r.width * 0.22 ? e.clientX : cx; // 滑桿：按在旁邊＝直接往那邊轉
  try { stickEl.setPointerCapture(e.pointerId); } catch (_) { /* 忽略 */ }
  stickMove(e);
});
function stickMove(e) {
  if (e.pointerId !== stickId) return;
  const r = stickEl.getBoundingClientRect();
  if (!slideMode()) { // 左右按鈕：按左半邊往左、右半邊往右，手指不用放開也能滑過去換邊
    const x = e.clientX - r.left - r.width / 2; if (Math.abs(x) > 4 || !stickDir) steerBtn(x < 0 ? -1 : 1); return;
  }
  const M = r.width * 0.36, d = clamp(e.clientX - stickX0, -M, M), v = d / M;
  S.stick = Math.abs(v) < 0.05 ? 0.0001 * (Math.sign(v) || 1) : v; stickKnob.style.transform = `translateX(${d}px)`;
}
stickEl.addEventListener('pointermove', stickMove);
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stickEl.addEventListener(ev, (e) => { if (e.pointerId === stickId) stickReset(); });
stickEl.addEventListener('contextmenu', (e) => e.preventDefault());
stickEl.classList.toggle('slide', slideMode());
unstickEl.addEventListener('click', () => rescue());
// 拖曳畫面：車庫轉鏡頭、開車時環顧四周
// v34：兩根手指捏合＝鏡頭遠近（手機平板）
const touchPts = new Map(); let pinch0 = 0, pinchDist0 = 1;
canvas.addEventListener('pointerdown', (e) => {
  if (e.isPrimary || touchPts.size > 2) touchPts.clear(); // v51：上一次的手指沒收到放開（例如滑到動態島、系統手勢）會讓鏡頭卡住，新的第一根手指就清掉
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 忽略 */ }
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2) { const [a, b] = [...touchPts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinchDist0 = inGarage() ? S.gRadius : S.mode === 'title' ? S.tZoom : S.camDist; S.gDrag = null; return; }
  S.gDrag = { id: e.pointerId, ch: S.camH, x: e.clientX, y: e.clientY, a: inGarage() ? S.gAng : S.mode === 'title' ? S.tAng : S.camYaw, p: S.camPitch, fy: S.freeYaw, fp: S.freePitch, gh: S.gHeight, gp: S.gPitch, tp: S.tPitch, pan: e.button === 2 && insp.on ? { ...S.gFocus } : null };
});
window.addEventListener('pointermove', (e) => {
  if (touchPts.has(e.pointerId)) touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2 && pinch0 > 0) {
    const [a, b] = [...touchPts.values()], k = pinch0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
    if (S.mode === 'title') { S.tZoom = clamp(pinchDist0 * k, 0.55, 1.35); return; }
    if (inGarage()) S.gRadius = clamp(pinchDist0 * k, insp.on ? 0.8 : 6.5, 19); else S.camDist = clamp(pinchDist0 * k, 0.55, 2.2);
    return;
  }
  if (!S.gDrag || S.gDrag.id !== e.pointerId) return; // 只看轉鏡頭的那根手指（踩油門的手指不算）
  const v = S.gDrag.a - (e.clientX - S.gDrag.x) * 0.008;
  if (S.mode === 'title') { S.tAng = v; S.tPitch = clamp(S.gDrag.tp + (e.clientY - S.gDrag.y) * 0.004, -0.05, 0.75); return; }
  if (inGarage()) {
    const dx = e.clientX - S.gDrag.x, dy = e.clientY - S.gDrag.y;
    if (S.gDrag.pan) { const k = S.gRadius * 0.0016, o = S.gDrag.pan; S.gFocus = { x: clamp(o.x - Math.cos(S.gAng) * dx * k, -4, 4), y: clamp(o.y + dy * k, 0.1, 5.5), z: clamp(o.z + Math.sin(S.gAng) * dx * k, -6, 8) }; return; } // 右鍵：平移
    S.gAng = v;
    if (insp.on) S.gPitch = clamp((S.gDrag.gp ?? S.gPitch) + dy * 0.006, -1.2, 1.45); else S.gHeight = clamp((S.gDrag.gh ?? S.gHeight) + dy * 0.025, 0.5, 9.5);
  }
  else {
    if (S.cam === 6) { S.freeYaw = S.gDrag.fy - (e.clientX - S.gDrag.x) * 0.008; S.freePitch = clamp(S.gDrag.fp + (e.clientY - S.gDrag.y) * 0.005, 0.05, 1.3); return; }
    S.camYaw = v; S.camYawT = 2.5;
    if (S.cam === 0 || S.cam === 1) S.camH = clamp(S.gDrag.ch + (e.clientY - S.gDrag.y) * 0.006, 0.4, 2.2); // 上下拖：鏡頭高低
    if (S.cam === 2) S.camPitch = clamp(S.gDrag.p - (e.clientY - S.gDrag.y) * 0.004, -0.6, 0.45); // 駕駛座：上下看
  }
});
const endPtr = (e) => { const had = touchPts.delete(e.pointerId); if (touchPts.size < 2) pinch0 = 0; if (S.gDrag && S.gDrag.id === e.pointerId) S.gDrag = null; if (had && touchPts.size === 1 && !S.gDrag) { const [id, p] = [...touchPts][0]; S.gDrag = { id, ch: S.camH, gh: S.gHeight, gp: S.gPitch, tp: S.tPitch, x: p.x, y: p.y, a: inGarage() ? S.gAng : S.mode === 'title' ? S.tAng : S.camYaw, p: S.camPitch, fy: S.freeYaw, fp: S.freePitch }; } };
window.addEventListener('pointerup', endPtr); window.addEventListener('pointercancel', endPtr); canvas.addEventListener('lostpointercapture', endPtr);
window.addEventListener('blur', () => { touchPts.clear(); pinch0 = 0; S.gDrag = null; });

// ================= 介面 =================
let toastTimer = 0;
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms); }
function popup(msg) { const p = $('#popup'); p.textContent = msg; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); }
function updateCoins() { const t = save.testBak ? '測試 ∞' : save.coins; $('#coinNum').textContent = t; $('#gCoins').textContent = t; }
function honk() { Snd.init(); if (S.hornT > 0) return; S.hornT = 0.4; Snd.horn(save.truck.horn); net.sendEvent('horn'); }
// v40：L 依序：關 → 近燈 → 遠燈 → 關
function toggleLights() {
  if (!S.lights) { S.lights = true; S.highBeam = false; } else if (!S.highBeam) S.highBeam = true; else { S.lights = false; S.highBeam = false; }
  S.lightsManual = true; Snd.click(); refreshButtons(); toast(!S.lights ? '大燈：關' : S.highBeam ? '💡 遠燈（對向有車記得切回近燈）' : '💡 近燈', 900);
}
// v40：引擎發動／熄火（I）、定速巡航（V）
function toggleEngine() {
  if (S.crank > 0) return;
  if (S.engineOn) { if (Math.abs(S.v) > 2) { toast('行駛中不能熄火', 1000); return; } S.engineOn = false; S.cruise = 0; Snd.click(); toast('🔑 引擎熄火（按 I 發動）', 1400); refreshButtons(); return; }
  if (save.fuel <= 0) { toast('沒油了，發不動', 1400); Snd.no(); return; }
  S.crank = 1.1; Snd.starter(); toast('🔑 發動中…', 900);
}
function updateEngine(dt) { if (S.crank > 0) { S.crank -= dt; if (S.crank <= 0) { S.crank = 0; S.engineOn = true; refreshButtons(); toast('引擎發動了', 900); } } }
function toggleCruise() {
  if (S.cruise) { S.cruise = 0; toast('定速巡航：關', 900); refreshButtons(); return; }
  if (!S.engineOn || S.v < 8) { toast('時速 30 以上才能開定速巡航', 1300); return; }
  S.cruise = S.v; toast(`🚀 定速巡航：${Math.round(S.v * 3.6)} km/h（踩煞車取消）`, 1600); refreshButtons();
}
// v51：倒車鍵（Z）：按一下進倒檔，再按一下回前進檔。v55：行駛中隨時可以按（踩油門會先自動減速，停了就往新的方向走）
function toggleReverse() {
  S.revSel = !S.revSel; S.gear = S.revSel ? -1 : 1; S.revHold = 0; S.cruise = 0; Snd.shift(); refreshButtons(); toast(S.revSel ? '🔙 倒車檔：踩油門往後退' : '前進檔', 1100);
}
function toggleWipers() { S.wipers = !S.wipers; Snd.click(); refreshButtons(); }
// 排氣煞車（引擎煞車）：放開油門時幫忙減速，下坡比較不用一直踩煞車
function toggleRetarder() { S.retarder = !S.retarder; Snd.click(); refreshButtons(); toast(S.retarder ? '🛑 排氣煞車：開' : '排氣煞車：關', 1000); }
// v33：手煞車（停車時拉起來，車子不會滑；拉著踩油門會提醒）
function toggleHandbrake() {
  if (!S.handbrake && Math.abs(S.v) > 3) { toast('車速太快，先踩煞車停下來再拉手煞車', 1500); return; }
  S.handbrake = !S.handbrake; Snd.airBrake(); if (!S.handbrake) S.air = Math.max(0, S.air - 0.04); refreshButtons(); toast(S.handbrake ? '🅿 手煞車：拉起' : '手煞車：放開', 900);
}
// v33：自排／手排（手排用 Shift 升檔、Ctrl 降檔，平板用畫面上的＋－）
function toggleGearbox() {
  save.settings.gearbox = save.settings.gearbox === 'manual' ? 'auto' : 'manual'; persist(); Snd.click(); refreshButtons();
  toast(save.settings.gearbox === 'manual' ? '⚙️ 手排：Shift 升檔、Ctrl 降檔（平板按 ＋ －）' : '⚙️ 自排：會自己換檔', 2200);
}
function manualShift(dir) {
  if (save.settings.gearbox !== 'manual' || S.shiftT > 0) return;
  // v40：手排 R ↔ N ↔ 1～12（v55：隨時可換）
  if (S.gear <= 0 || (S.gear === 1 && dir < 0)) {
    const ng0 = clamp(S.gear + dir, -1, 1);
    S.gear = ng0; S.revSel = ng0 < 0; refreshButtons(); S.shiftT = 0.25; Snd.shift(); toast(ng0 === 0 ? '空檔 N' : ng0 < 0 ? '倒檔 R' : '1 檔', 700); return;
  }
  const ng = clamp(S.gear + dir, 1, GEARS.length); if (ng === S.gear) return;
  // 降檔後轉速太高會傷引擎：不讓降
  const nrpm = (Math.abs(S.v) / RW) * 60 / (2 * Math.PI) * GEARS[ng - 1] * FINAL;
  if (dir < 0 && nrpm > 2350) { toast('⚠️ 車速太快，降這一檔轉速會太高', 1200); Snd.no(); return; }
  S.gear = ng; S.shiftT = 0.35; Snd.shift();
}
function setIndicator(k) { S.ind = S.ind === k ? null : k; S.blinkT = 0; S.indArmed = false; refreshButtons(); }
// v39：鏡頭 0 車尾追蹤、2 駕駛座、4 車頭、5 側面、6 自由鏡頭（拖曳轉、滾輪遠近）、1 高空、3 路邊轉播
const CAM_NAMES = ['車尾追蹤', '高空鏡頭', '駕駛座', '路邊轉播', '車頭視角', '側面視角', '自由鏡頭（拖曳旋轉）'];
const CAM_ORDER = [0, 2, 4, 5, 6, 1, 3];
function switchCam() { S.followFleetId = null; S.cam = CAM_ORDER[(CAM_ORDER.indexOf(S.cam) + 1) % CAM_ORDER.length]; S.camYaw = 0; S.cine = null; toast('📷 ' + CAM_NAMES[S.cam], 1000); }
// v42：自己的車庫據點：回廠時回到最近的車庫；停在車庫裝卸區半價加油修車
const GARAGE_PRICE = 12000;
function garagePose(i) { const P = depotTrailerPose(i); return { x: P.x + Math.sin(P.h) * 9, z: P.z + Math.cos(P.h) * 9, h: P.h }; }
function resetTruck(home) {
  let sp = SPAWN, name = '改裝廠';
  if (home !== 'home' && (save.garages || []).length) { let best = null, bd = 1e9; for (const i of save.garages) { const p = garagePose(i), d = Math.hypot(p.x - S.x, p.z - S.z); if (d < bd) { bd = d; best = { ...p, i }; } } if (best) { sp = { x: best.x, z: best.z, heading: best.h }; name = DEPOTS[best.i].name + ' 車庫'; } }
  Object.assign(S, { x: sp.x, z: sp.z, heading: sp.heading, trailerHeading: sp.heading, v: 0, steer: 0, gear: 1, revSel: false, y: 0, yA: 0, grade: 0, tunNear: false, tunCam: false, tollSide: null, tollPaid: false, roll: 0, rollV: 0, rollover: false, rolloverWarned: false, tipT: 0, tipSide: 1 });
  S.y = groundAt(S.x, S.z); placeRig(); toast(`🔄 回到${name}`, 1200);
}
function toggleSound() { Snd.init(); Snd.setMuted(!Snd.muted); $('#bSound').firstChild.textContent = Snd.muted ? '🔇' : '🔊'; }
function refreshButtons() {
  $('#cL').classList.toggle('on', S.ind === 'L'); $('#cR').classList.toggle('on', S.ind === 'R'); $('#cH').classList.toggle('on', S.ind === 'H');
  $('#cLights').classList.toggle('on', S.lights); $('#cWipers').classList.toggle('on', S.wipers);
  $('#cRet')?.classList.toggle('on', S.retarder); // 舊版網頁快取沒有這顆按鈕時不要當掉
  $('#cPark')?.classList.toggle('on', S.handbrake); $('#cRev')?.classList.toggle('on', !!S.revSel); document.body.classList.toggle('reversing', !!S.revSel);
  $('#cEngine')?.classList.toggle('on', S.engineOn); $('#cCruise')?.classList.toggle('on', !!S.cruise);
  $('#cCouple')?.classList.toggle('on', S.coupled);
  const man = save.settings.gearbox === 'manual'; document.body.classList.toggle('manual', man);
  if ($('#cGbx')) $('#cGbx').innerHTML = man ? 'M<span>手排</span>' : 'A<span>自排</span>';
}
// v53：右上角選單可以收起來（手機預設收起）
function foldTop(f) { save.settings.fold = f; document.body.classList.toggle('fold', f); if ($('#bFold')) $('#bFold').innerHTML = f ? '◂<span>展開</span>' : '▸<span>收合</span>'; }
foldTop(typeof save.settings.fold === 'boolean' ? save.settings.fold : PHONE);
if ($('#bFold')) $('#bFold').onclick = () => { foldTop(!save.settings.fold); persist(); Snd.click(); };
$('#minimap').onclick = () => toggleMap(true); // 點小地圖開大地圖
$('#bGarage').onclick = () => openGarage();
$('#bCam').onclick = () => switchCam();
$('#bReset').onclick = () => resetTruck();
$('#bSound').onclick = () => toggleSound();
$('#bEnv').onclick = () => { $('#envPanel').classList.toggle('hidden'); renderEnvPanel(); };
$('#cL').onclick = () => setIndicator('L'); $('#cR').onclick = () => setIndicator('R'); $('#cH').onclick = () => setIndicator('H');
if ($('#cPark')) { $('#cPark').onclick = () => toggleHandbrake(); $('#cGbx').onclick = () => toggleGearbox(); $('#cUp').onclick = () => manualShift(1); $('#cDown').onclick = () => manualShift(-1); }
if ($('#bMap')) $('#bMap').onclick = () => toggleMap();
if ($('#cRev')) { $('#cRev').onclick = () => toggleReverse(); $('#cMore').onclick = () => { document.body.classList.toggle('more-btns'); Snd.click(); }; }
if ($('#cCouple')) $('#cCouple').onclick = () => coupleTrailer();
if ($('#cEngine')) { $('#cEngine').onclick = () => toggleEngine(); $('#cCruise').onclick = () => toggleCruise(); }
$('#cLights').onclick = () => toggleLights(); $('#cWipers').onclick = () => toggleWipers(); $('#cHorn').onclick = () => honk(); if ($('#cRet')) $('#cRet').onclick = () => toggleRetarder();
let coinTaps = [];
$('#coins').addEventListener('click', () => {
  const now = performance.now(); coinTaps = coinTaps.filter((t) => now - t < 3000); coinTaps.push(now);
  if (coinTaps.length >= 7) { coinTaps = []; money(1000, '獎勵', '秘密金幣'); persist(); updateCoins(); Snd.coin(); popup('💰 +1000'); }
});

// ---- 環境（時間、天氣、畫質） ----
const TIME_N = { dawn: '🌅 日出', day: '☀️ 白天', dusk: '🌇 黃昏日落', night: '🌙 晚上', auto: '🔄 自動日夜' }, WEATHER_N = { clear: '🌤 晴天', overcast: '☁️ 陰天', rain: '🌦 小雨', heavy: '🌧 大雨', storm: '⛈ 雷雨', fog: '🌫 濃霧', snow: '❄️ 下雪' };
const rainyW = (w) => w === 'rain' || w === 'heavy' || w === 'storm';
// v30：自動日夜循環（12 分鐘一輪：白天 → 黃昏 → 晚上 → 清晨 → 白天，中間慢慢過渡）
const DAY_CYCLE = [['day', 300], ['day>dusk', 30], ['dusk', 30], ['dusk>night', 30], ['night', 240], ['night>dawn', 30], ['dawn', 30], ['dawn>day', 30]]; // v37：早上是日出（東邊、粉橘色）
const DAY_LEN = DAY_CYCLE.reduce((a, b) => a + b[1], 0);
let dayT = 0, dayKey = '', dayMixT = 0;
// v68：加入別人的房間時，時間天氣跟房主一樣（不會改到自己的設定）
let netEnv = null;
const envOf = (k) => (netEnv ? netEnv[k] : save.settings[k]);
const envLocked = () => { if (netEnv) toast('一起玩時，時間和天氣由房主決定', 1600); return !!netEnv; };
function dayPhase() {
  let t = dayT % DAY_LEN;
  for (const [k, len] of DAY_CYCLE) { if (t < len) return { k, f: t / len }; t -= len; }
  return { k: 'day', f: 0 };
}
function updateDayCycle(dt) {
  if (envOf('time') !== 'auto' || inGarage() || S.mode === 'title') return;
  dayT += dt; dayMixT -= dt;
  const ph = dayPhase();
  if (ph.k.includes('>')) {
    if (dayMixT > 0) return; dayMixT = 0.5; // 過渡中每半秒更新一次光線
    const [a, b] = ph.k.split('>'), k = ph.f;
    const st = env.apply(k < 0.5 ? a : b, envOf('weather'), env.mixTimes(a, b, k * k * (3 - 2 * k)), false);
    setNight(st.night); dayKey = ph.k; return;
  }
  if (dayKey !== ph.k) { dayKey = ph.k; applyEnv(); }
}
function effectiveTime() { if (S.mode === 'title') return 'day'; if (LOWQ && inGarage()) return 'day'; /* 手機改裝廠固定白天光，晚上才不會黑 */ if (envOf('time') !== 'auto') return envOf('time'); const k = dayPhase().k; return k.includes('>') ? k.split('>')[1] : k; }
function applyEnv() {
  const st = env.apply(effectiveTime(), S.mode === 'title' || (LOWQ && inGarage()) ? 'clear' : envOf('weather')); // v50：開始畫面固定黃昏晴天，開車才用玩家的設定
  setNight(st.night); setWet(st.wet); setSnow(st.snow ? 1 : 0);
  const wx = S.mode === 'title' ? 'clear' : envOf('weather');
  if (S.mode === 'title') S.lights = true; // 主選單大燈亮著（展示間不投光）
  else if (!S.lightsManual && save.settings.autoLights !== false) S.lights = st.night > 0.3 || !['clear', 'overcast'].includes(wx);
  else if (!S.lightsManual) S.lights = false;
  S.wipers = rainyW(wx) || wx === 'snow';
  refreshButtons();
}
function cycleEnv(kind) {
  if (envLocked()) return;
  const list = kind === 'time' ? ['dawn', 'day', 'dusk', 'night', 'auto'] : ['clear', 'overcast', 'rain', 'heavy', 'storm', 'fog', 'snow'];
  save.settings[kind] = list[(list.indexOf(save.settings[kind]) + 1) % list.length];
  S.lightsManual = false; persist(); applyEnv(); renderEnvPanel();
  toast(kind === 'time' ? TIME_N[save.settings.time] : WEATHER_N[save.settings.weather], 1000);
}
function renderEnvPanel() {
  const b = (kind, id, label) => `<button class="opt ${save.settings[kind] === id ? 'sel' : ''}" data-kind="${kind}" data-id="${id}">${label}</button>`;
  $('#envBody').innerHTML = `<div class="e-sec">時間</div><div class="opts">${Object.entries(TIME_N).map(([k, v]) => b('time', k, v)).join('')}</div>
    <div class="e-sec">天氣</div><div class="opts">${Object.entries(WEATHER_N).map(([k, v]) => b('weather', k, v)).join('')}</div>
    <div class="e-sec">車流（換了會重新載入）</div><div class="opts">${b('traffic', 'few', '少')}${b('traffic', 'normal', '中')}${b('traffic', 'many', '多（會塞車）')}</div>
    <div class="e-sec">畫質（換了會重新載入）</div><div class="opts">${b('quality', 'ultra', 'ULTRA')}${b('quality', 'high', 'HIGH')}${b('quality', 'mid', 'MEDIUM')}${b('quality', 'low', 'LOW')}</div>`;
}
$('#envBody').addEventListener('click', (e) => {
  const o = e.target.closest('.opt'); if (!o) return;
  const { kind, id } = o.dataset;
  if (kind === 'quality' || kind === 'traffic') { if (save.settings[kind] !== id) { save.settings[kind] = id; persist(); location.reload(); } return; }
  if (envLocked()) return;
  save.settings[kind] = id; S.lightsManual = false; persist(); applyEnv(); renderEnvPanel();
});
$('#envClose').onclick = () => $('#envPanel').classList.add('hidden');

// ---- 車庫 ----
const TABS = [
  { id: 'model', name: '🚛 車型' }, { id: 'paint', name: '🎨 烤漆' }, { id: 'pattern', name: '🔥 彩繪' }, { id: 'sticker', name: '🏷️ 貼紙' }, { id: 'text', name: '✍️ 文字' }, { id: 'studio', name: '🖼 自己的圖' },
  { id: 'front', name: 'A 車頭' }, { id: 'body', name: 'B 車身' }, { id: 'under', name: 'C 底盤' }, { id: 'perf', name: 'D 引擎' }, { id: 'wheels', name: 'E 輪胎輪圈' }, { id: 'lights', name: 'F 燈光' }, { id: 'cabin', name: '🛋️ 內裝' }, { id: 'fun', name: '📯 喇叭' }, { id: 'trailer', name: '📦 拖車' },
  { id: 'theme', name: '🏠 改裝廠場景' }, { id: 'fleet', name: '🏆 收藏車庫' }, { id: 'company', name: '🏢 物流經營' }, { id: 'test', name: '🧪 測試金幣' },
];
function openGarage() {
  if (S.mode !== 'drive') return;
  if (Math.abs(S.v) > 3) { toast('先停車再進改裝廠'); return; }
  S.mode = 'garage'; S.v = 0; releaseAll();
  draft = { ...save.truck }; S.pending = null; S.gAng = 0.9; S.gRadius = 11; S.gHeight = 4.2; S.gAutoRotate = true; S.gFocus = { ...SHOWROOM_FOCI.overview };
  $('#rotateToggle').classList.add('active'); $('#rotateToggle').textContent = '⟳ 自動旋轉';
  if (LOWQ) applyEnv();
  env.setIndoor(true); setWorldVisible(false); arMesh.count = bkMesh.count = 0; lampT = 0; camInit = false; S.revSel = false; refreshButtons();
  setShowLight(showL);
  $('#garage').classList.remove('hidden'); $('#showroomHud').classList.remove('hidden'); $('#touch').classList.add('hidden'); $('#hud').classList.add('hidden'); $('#envPanel').classList.add('hidden');
  placeRig(); renderGarage(); Snd.click();
}
function closeGarage() {
  if (!inGarage()) return;
  insp.close(); insp.state.lift = insp.state.liftTo = 0;
  clearTimeout(nameTimer);
  { const n = pendList().length; if (n) toast(`試裝沒買的 ${n} 件拿下來了`, 1800); }
  draft = { ...save.truck }; S.pending = null;
  const changed = S.rigCfg !== JSON.stringify(save.truck);
  S.mode = 'drive';
  env.setIndoor(false); setWorldVisible(true); lampT = 0; camInit = false; if (LOWQ) applyEnv();
  if (changed) rebuildRig(save.truck); else placeRig();
  $('#garage').classList.add('hidden'); $('#showroomHud').classList.add('hidden'); $('#touch').classList.remove('hidden'); $('#hud').classList.remove('hidden');
}
$('#gExit').onclick = () => closeGarage();
// ---- v59：透視檢修、展示間燈光 ----
function nextShowLight() { showL = SHOW_LIGHTS[(SHOW_LIGHTS.indexOf(showL) + 1) % SHOW_LIGHTS.length]; setShowLight(showL); lampT = 0; $('#bLight').textContent = '💡 ' + showL.n; Snd.click(); }
$('#bLight').onclick = nextShowLight;
$('#bInsp').onclick = () => { Snd.click(); if (insp.on) insp.close(); else insp.open('all'); };
$('#viewUnder').onclick = () => { Snd.click(); if (!insp.on) insp.open('chassis'); else insp.preset('chassis'); insp.setLift(true); underView(); };
function underView() { S.gFocus = { x: 0, y: 0.8 + insp.lift, z: 1.6 }; S.gRadius = 5.2; S.gPitch = -0.42; S.gAng = 0.28; }
function setShowroomView(view) {
  S.gAutoRotate = false;
  $('#rotateToggle').classList.remove('active'); $('#rotateToggle').textContent = '▶︎ 手動旋轉';
  if (view === 'front') focusShowroomPart('front');
  else if (view === 'side') focusShowroomPart('side');
  else if (view === 'rear') focusShowroomPart('rear');
  else if (view === 'high') focusShowroomPart('roof');
  else { focusShowroomPart('overview', false); S.gAutoRotate = true; $('#rotateToggle').classList.add('active'); $('#rotateToggle').textContent = '⟳ 自動旋轉'; }
}
$('#viewFront').onclick = () => setShowroomView('front');
$('#viewSide').onclick = () => setShowroomView('side');
$('#viewRear').onclick = () => setShowroomView('rear');
$('#viewHigh').onclick = () => setShowroomView('high');
$('#viewReset').onclick = () => setShowroomView('reset');
$('#showroomHud').addEventListener('click', (e) => { const b = e.target.closest('[data-focus]'); if (!b) return; focusShowroomPart(b.dataset.focus); });
$('#zoomIn').onclick = () => { S.gRadius = insp.on ? clamp(S.gRadius / 1.25, 0.8, 12) : clamp(S.gRadius - 1.5, 6.5, 19); S.gAutoRotate = false; $('#rotateToggle').classList.remove('active'); $('#rotateToggle').textContent = '▶︎ 手動旋轉'; };
$('#zoomOut').onclick = () => { S.gRadius = insp.on ? clamp(S.gRadius * 1.25, 0.8, 12) : clamp(S.gRadius + 1.5, 6.5, 19); S.gAutoRotate = false; $('#rotateToggle').classList.remove('active'); $('#rotateToggle').textContent = '▶︎ 手動旋轉'; };
$('#rotateToggle').onclick = () => { S.gAutoRotate = !S.gAutoRotate; $('#rotateToggle').classList.toggle('active', S.gAutoRotate); $('#rotateToggle').textContent = S.gAutoRotate ? '⟳ 自動旋轉' : '▶︎ 手動旋轉'; };
canvas.addEventListener('wheel', (e) => {
  if (S.mode === 'title') { e.preventDefault(); S.tZoom = clamp(S.tZoom * (e.deltaY > 0 ? 1.07 : 1 / 1.07), 0.55, 1.35); return; }
  if (!inGarage()) { if (S.mode !== 'drive') return; e.preventDefault(); S.camDist = clamp(S.camDist * (e.deltaY > 0 ? 1.1 : 1 / 1.1), 0.55, 2.2); return; } // v34：開車時滾輪＝鏡頭遠近
  e.preventDefault(); S.gRadius = insp.on ? clamp(S.gRadius * (e.deltaY > 0 ? 1.1 : 1 / 1.1), 0.8, 12) : clamp(S.gRadius + Math.sign(e.deltaY) * 1.1, 6.5, 19); S.gAutoRotate = false; $('#rotateToggle').classList.remove('active'); $('#rotateToggle').textContent = '▶︎ 手動旋轉'; }, { passive: false });
const secHtml = (t) => `<div class="g-sec">${t}</div>`;
function swatchHtml(key) {
  return `<div class="swatches">${PALETTE.map((c) => `<button class="sw ${draft[key] === c ? 'sel' : ''}" data-key="${key}" data-col="${c}" style="background:${c}"></button>`).join('')}</div>`;
}
// v64：顏色格、漸層選單、零件自己調色、文字
const colIn = (key, label) => `<label>${label} <input type="color" data-studio="${key}" value="${draft[key] || '#ffffff'}"></label>`;
const selIn = (key, label, list, extra = '') => `<label class="studio-select">${label}<select data-studio="${key}" ${extra}>${list.map(([v, n]) => `<option value="${v}" ${draft[key] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
function cstHtml(cat) {
  if (!COLORABLE[cat]) return '';
  const v = draft['c_' + cat], need = { glow: 'off', ambient: 'off', sidelights: 'off', tireSpec: 'std', visor: 'off', spoiler: 'off', skirts: 'off', stacks: 'off', lightbar: 'off', worklight: 'off' }[cat];
  return `<div class="cst"><label>🎨 ${COLORABLE[cat]}自己調色 <input type="color" data-cst="${cat}" value="${v || '#ff9f1c'}"></label>${v ? `<button data-cst-reset="${cat}">用原廠色</button>` : `<small>${need && draft[cat] === need ? '先選一款裝上' : '現在是原廠色'}</small>`}</div>`;
}
// v70 外觀分「車頭／車身（拖車）／一起改」
const MIRROR = { cabColor: 'trailerColor', cabColor2: 'trailerColor2', cabGradient: 'trailerGradient', paint: 'trailerPaint', pattern: 'trailerPattern', patternColor: 'trailerPatColor', patternColor2: 'trailerPatColor2', patternGradient: 'trailerPatGradient' };
for (const k of ['Sticker', 'StickerColor', 'StickerColor2', 'StickerColor3', 'StickerGrad']) MIRROR['cab' + k] = 'trailer' + k;
for (const k of ['Str', 'Font', 'Grad', 'C1', 'C2', 'C3', 'Fx', 'FxC', 'Italic']) { MIRROR['cabText' + k] = 'trailerText' + k; MIRROR['frontText' + k] = 'rearText' + k; }
const PART_KEYS = { paint: ['cabColor', 'cabColor2', 'cabGradient', 'paint'], pattern: ['pattern', 'patternColor', 'patternColor2', 'patternGradient'], sticker: Object.keys(MIRROR).filter((k) => k.startsWith('cabSticker')), text: Object.keys(MIRROR).filter((k) => /^(cab|front)Text/.test(k)) };
const isTrailerPart = () => S.part === 'trailer';
function setKey(k, v) { draft[k] = save.truck[k] = v; const m = S.part === 'both' && MIRROR[k]; if (m) draft[m] = save.truck[m] = v; }
function partBar(tab) {
  const b = (id, n) => `<button class="${(S.part || 'cab') === id ? 'sel' : ''}" data-part="${id}">${n}</button>`;
  return `<div class="part-bar">${b('cab', '🚛 車頭')}${b('trailer', '📦 車身（拖車）')}${b('both', '🔗 一起改')}</div>
    <div class="part-copy"><button data-copy="c2t" data-tab="${tab}">車頭的套到車身</button><button data-copy="t2c" data-tab="${tab}">車身的套到車頭</button></div>${S.part === 'both' ? '<div class="studio-note">🔗 一起改：車頭和車身會變成一樣（位置、大小各自不動）。</div>' : ''}`;
}
function copyPart(tab, dir) {
  for (const a of PART_KEYS[tab] || []) { const [f, t] = dir === 'c2t' ? [a, MIRROR[a]] : [MIRROR[a], a]; draft[t] = draft[f]; if (!ITEM_KEYS.includes(t) || isOwned(t, draft[t])) save.truck[t] = draft[t]; }
  persist(); Snd.click(); rebuildRig(draft); renderGarage(); toast(dir === 'c2t' ? '車身變成跟車頭一樣了' : '車頭變成跟車身一樣了', 1400);
}
let txtPlace = 'cab';
const textFocus = (p) => ({ cab: 'side', front: 'front', back: 'cabback', trailer: 'trailer', rear: 'tail' }[p] || 'paint');
// 正面、背面常用的高度（滑桿 Y 的值）
const TEXT_SPOTS = { front: [['車頂', -0.38], ['擋風玻璃上緣', -0.205], ['擋風玻璃下面', 0.08], ['保險桿', 0.3]], back: [['上面', -0.32], ['中間', -0.2], ['下面', -0.05]], rear: [['上面', -0.3], ['中間', -0.12], ['下面', 0.05], ['防撞桿', 0.36]] };
function textHtml(p, title) {
  const k = p + 'Text', rng = (n, label, st = 0.01) => `<label>${label} <input type="range" min="${TEXT_NUM[n][0]}" max="${TEXT_NUM[n][1]}" step="${st}" data-stk="${k + n}" value="${draft[k + n]}"></label>`;
  const str = escapeHtml(draft[k + 'Str'] || '卡車 88'), gr = draft[k + 'Grad'];
  return secHtml(title) + `<input class="name-in" data-txt="${k}Str" maxlength="16" value="${escapeHtml(draft[k + 'Str'])}" placeholder="打字就會出現在車上（最多 16 個字）">
    <div class="g-sec">字體</div><div class="font-grid">${FONTS.map(([id, n]) => `<button class="fnt ${draft[k + 'Font'] === id ? 'sel' : ''}" data-font="${k}Font" data-v="${id}"><b style='font:${fontCss(id, 22)}'>${str}</b><small>${n}</small></button>`).join('')}</div>
    <div class="g-sec">顏色和漸層</div>${selIn(k + 'Grad', '漸層', TEXT_GRADS)}
    <div class="studio-color-row">${['off', 'horizontal', 'vertical', 'diagonal', 'tri'].includes(gr) ? colIn(k + 'C1', '顏色一') + (gr === 'off' ? '' : colIn(k + 'C2', '顏色二')) + (gr === 'tri' ? colIn(k + 'C3', '顏色三') : '') : '<span class="studio-note">這種漸層的顏色是固定的</span>'}</div>
    <div class="studio-color-row">${selIn(k + 'Fx', '效果', FX)}${draft[k + 'Fx'] === 'none' ? '' : colIn(k + 'FxC', '效果顏色')}</div>${selIn(k + 'Italic', '斜體', [['off', '正常'], ['on', '往前斜']])}
    ${TEXT_SPOTS[p] ? `<div class="g-sec">位置</div><div class="opts">${TEXT_SPOTS[p].map(([n, y]) => `<button class="opt ${Math.abs(draft[k + 'Y'] - y) < 0.005 ? 'sel' : ''}" data-spot="${k}Y" data-v="${y}">${n}</button>`).join('')}</div>` : ''}
    <div class="art-controls">${rng('X', DECAL_PLACES.includes(p) ? '左右位置' : '前後位置')}${rng('Y', '上下位置')}${rng('S', '大小')}${rng('R', '傾斜角度', 1)}${rng('K', '字距')}</div>`;
}
function specialHtml(K) {
  return `<div class="sp-grid">${SPECIAL_COLORS.map(([n, c, c2, gr, p], i) => `<button class="sp ${draft[K[0]] === c && draft[K[1]] === c2 && draft[K[3]] === p ? 'sel' : ''}" data-sp="${i}"><i style="background:linear-gradient(135deg,${c} 30%,${c2})"></i><b>${n}</b><small>${itemOf('paint', p).name}${isOwned('paint', p) ? '' : ` 💰${itemOf('paint', p).price}`}</small></button>`).join('')}</div>`;
}
function stickerHtml(p, title) {
  const k = p + 'Sticker', num = (key, min, max, label) => `<label>${label} <input type="range" min="${min}" max="${max}" step="0.01" data-stk="${k + key}" value="${draft[k + key] ?? 0}"></label>`;
  return secHtml(title) + `<div class="studio-color-row">${colIn(k + 'Color', '顏色一')}${colIn(k + 'Color2', '顏色二')}</div>${selIn(k + 'Grad', '顏色一漸層', GRADS)}${draft[k + 'Grad'] === 'off' ? '' : `<div class="studio-color-row single">${colIn(k + 'Color3', '漸層到')}</div>`}
    <div class="art-controls">${num('X', -0.45, 0.45, '前後位置')}${num('Y', -0.45, 0.45, '上下位置')}${num('Scale', 0.2, 2, '大小')}</div>` + cardsHtml(k);
}
function cardsHtml(cat) {
  return `<div class="g-cards">${catList(cat).map((it) => {
    const sel = draft[cat] === it.id, owned = isOwned(cat, it.id);
    const pr = owned ? `<span class="pr own">${sel ? '✔ 使用中' : '已擁有'}</span>` : `<span class="pr">💰 ${it.price}</span>`;
    return `<button class="card ${sel ? 'sel' : ''}" data-cat="${cat}" data-id="${it.id}">${it.img ? `<img class="stk cabimg" alt="" src="${it.img}" onerror="this.remove()">` : cat === 'rimStyle' ? `<img class="stk rim" alt="" src="${rimThumb(it.id, draft.c_rims || (draft.rims === 'gold' ? '#e9b64a' : draft.rims === 'color' ? draft.cabColor : '#d7dce1'))}">` : (cat === 'face' || cat === 'drl') && it.id !== 'off' ? `<img class="stk" alt="" src="${faceThumb(cat, it.id, /^us/.test(draft.cabStyle), draft['c_' + cat])}">` : SHARE_CAT[cat] === 'sticker' && it.id !== 'none' ? `<img class="stk" alt="" src="${stickerThumb(it.id, draft[cat + 'Color'], draft[cat + 'Color2'], draft.stickerText, draft[cat + 'Grad'], draft[cat + 'Color3'])}">` : `<span class="ic">${it.icon}</span>`}<span class="nm">${it.name}</span>${pr}</button>`;
  }).join('')}</div>` + cstHtml(cat);
}
const paintKeys = () => (isTrailerPart() ? ['trailerColor', 'trailerColor2', 'trailerGradient', 'trailerPaint'] : ['cabColor', 'cabColor2', 'cabGradient', 'paint']);
const repairCost = () => Math.round(save.damage * 250);
const fuelCost = () => Math.round((1 - save.fuel) * 60);
function renderGarage() {
  $('#gTabs').innerHTML = TABS.map((t) => `<button class="g-tab ${S.gTab === t.id ? 'sel' : ''}" data-tab="${t.id}">${t.name}</button>`).join('');
  let h = '';
  if (S.gTab === 'model') h = secHtml(CATALOG.cabStyle.title) + cardsHtml('cabStyle') + secHtml(CATALOG.trailerType.title) + cardsHtml('trailerType');
  else if (S.gTab === 'paint') { const K = paintKeys(), n = isTrailerPart() ? '車身' : S.part === 'both' ? '車頭＋車身' : '車頭'; h = partBar('paint') + secHtml(n + '顏色（免費換）') + swatchHtml(K[0]) + `<div class="studio-color-row" style="margin-top:10px">${colIn(K[0], '自己調色')}${colIn(K[1], '第二色')}</div>` + selIn(K[2], n + '漸層', GRADS) + secHtml('特調色（一按就換好顏色＋烤漆）') + specialHtml(K) + secHtml('特殊烤漆（套在現在的顏色上）') + cardsHtml(K[3]); }
  else if (S.gTab === 'studio') h = `<div class="studio-intro"><b>自己的圖片</b><small>上傳圖片貼在車頭或車身（拖車）上，透明背景的 PNG 最好看。</small></div>
    <div class="art-editor" data-art-editor="cab">
      <b>車頭彩繪貼圖</b><small>支援 PNG、JPG、WebP，透明 PNG 最適合做車身貼花。</small>
      <label class="art-upload">選擇車頭彩繪圖片<input type="file" accept="image/png,image/jpeg,image/webp" data-art-upload="cab"></label>
      <canvas class="art-preview" width="680" height="210" data-art-preview="cab"></canvas>
      <div class="art-controls"><label>左右位置 <input type="range" min="-0.45" max="0.45" step="0.01" data-art="cabDecalX" value="${draft.cabDecalX || 0}"></label><label>上下位置 <input type="range" min="-0.45" max="0.45" step="0.01" data-art="cabDecalY" value="${draft.cabDecalY || 0}"></label><label>圖案大小 <input type="range" min="0.08" max="0.9" step="0.01" data-art="cabDecalScale" value="${draft.cabDecalScale || 0.34}"></label><label>旋轉角度 <input type="range" min="-180" max="180" step="1" data-art="cabDecalRotation" value="${draft.cabDecalRotation || 0}"></label></div>
      <button class="art-remove" data-art-remove="cab">移除車頭圖片</button>
    </div>
    <div class="art-editor" data-art-editor="trailer">
      <b>拖車彩繪貼圖</b><small>可獨立上傳與定位，車頭與拖車不會互相覆蓋。</small>
      <label class="art-upload">選擇拖車彩繪圖片<input type="file" accept="image/png,image/jpeg,image/webp" data-art-upload="trailer"></label>
      <canvas class="art-preview" width="680" height="210" data-art-preview="trailer"></canvas>
      <div class="art-controls"><label>左右位置 <input type="range" min="-0.45" max="0.45" step="0.01" data-art="trailerDecalX" value="${draft.trailerDecalX || 0}"></label><label>上下位置 <input type="range" min="-0.45" max="0.45" step="0.01" data-art="trailerDecalY" value="${draft.trailerDecalY || 0}"></label><label>圖案大小 <input type="range" min="0.08" max="0.9" step="0.01" data-art="trailerDecalScale" value="${draft.trailerDecalScale || 0.42}"></label><label>旋轉角度 <input type="range" min="-180" max="180" step="1" data-art="trailerDecalRotation" value="${draft.trailerDecalRotation || 0}"></label></div>
      <button class="art-remove" data-art-remove="trailer">移除拖車圖片</button>
    </div>
    <div class="studio-note">圖片會縮圖後保存在本機存檔。可在預覽區直接拖曳圖案定位，也可用滑桿微調；車頭與拖車各自獨立儲存。</div>`;
  else if (S.gTab === 'sticker') h = partBar('sticker') + '<div class="studio-note">買一次，車頭和車身都能貼。貼紙會自動朝向車頭，左右兩邊都對。拖車的貼紙要看廂型貨櫃最清楚。</div>'
    + secHtml('號碼／文字貼紙要寫什麼（最多 10 個字）') + `<input class="name-in" id="stkText" maxlength="10" value="${escapeHtml(draft.stickerText)}" placeholder="例如：88">`
    + (isTrailerPart() ? stickerHtml('trailer', '📦 車身貼紙') : stickerHtml('cab', S.part === 'both' ? '🔗 車頭＋車身貼紙' : '🚛 車頭貼紙'));
  else if (S.gTab === 'text') { preloadFonts(); h = partBar('text') + '<div class="studio-note">先選要寫在哪裡，打字後馬上會出現在車上，左右兩側的字都不會反。有些字體只有英數或部分中文字，缺的字會自動用黑體。拖車打了文字，就會換掉原本的名字。</div>' + '<div class="opts">' + TEXT_PLACES.filter(([p]) => (S.part === 'both' ? ['cab', 'front'] : isTrailerPart() ? ['trailer', 'rear'] : ['cab', 'front', 'back']).includes(p)).map(([p, n]) => `<button class="opt ${txtPlace === p ? 'sel' : ''}" data-place="${p}">${S.part === 'both' ? (p === 'cab' ? '兩邊側面' : '車頭正面＋車尾') : n}${(draft[p + 'TextStr'] || '').trim() ? ' ✔' : ''}</button>`).join('') + '</div>' + textHtml(txtPlace, '✍️ ' + TEXT_PLACES.find((q) => q[0] === txtPlace)[1] + '要寫什麼'); }
  else if (S.gTab === 'test') h = save.testBak
    ? `<div class="studio-note"><b>🧪 測試模式開著</b>：金幣花不完，所有零件、烤漆、貼紙點了直接裝上，不用按買。<br>關掉以後，金幣、車庫、公司和測試時買的卡車會回到開之前的樣子（測試時送貨賺的錢會加回去）。</div><button class="big-act red" data-test="off">關掉測試模式（恢復原狀）</button><button class="big-act gold" data-test="keep">關掉測試模式（保留現在的改裝）</button>`
    : `<div class="studio-note"><b>🧪 測試模式</b>：金幣無限、全部零件都能直接裝，用來看改裝的樣子。關掉會恢復原狀。</div><button class="big-act gold" data-test="on">打開測試模式</button>
      ${secHtml('直接調整金幣')}<div class="studio-color-row"><label>金幣 <input id="coinIn" type="number" min="0" max="99999999" step="1000" value="${save.coins}" style="width:130px"></label><button class="opt sel" data-test="set">設定</button></div>
      <div class="opts"><button class="opt" data-test="+10000">＋1 萬</button><button class="opt" data-test="+100000">＋10 萬</button><button class="opt" data-test="+1000000">＋100 萬</button><button class="opt" data-test="zero">歸零</button></div>`;
  else if (S.gTab === 'pattern') { const T = isTrailerPart(), K = T ? ['trailerPattern', 'trailerPatColor', 'trailerPatColor2', 'trailerPatGradient'] : ['pattern', 'patternColor', 'patternColor2', 'patternGradient']; h = partBar('pattern') + secHtml(T ? '車身彩繪' : S.part === 'both' ? '車頭＋車身彩繪' : '車頭彩繪') + cardsHtml(K[0]) + secHtml('彩繪顏色（免費換）') + swatchHtml(K[1]) + `<div class="studio-color-row" style="margin-top:10px">${colIn(K[1], '自己調色')}${colIn(K[2], '第二色')}</div>` + selIn(K[3], '彩繪漸層（迷彩、火焰、彩虹除外）', GRADS); }
  else if (PART_TABS[S.gTab] && S.gTab !== 'perf') h = (S.gTab === 'under' ? '<div class="studio-note">按左下「🔍 透視檢修」可以看到整個底盤，裝上去馬上變。</div>' : '') + PART_TABS[S.gTab].cats.map((c) => secHtml(CATALOG[c].title) + cardsHtml(c)).join('');
  else if (S.gTab === 'perf') h = `<div class="studio-note">這些零件會真的改變開車的感覺：引擎、渦輪、進氣影響動力，冷卻影響水溫；輪胎、煞車、懸吊在「C 底盤」「E 輪胎輪圈」。</div>` + PART_TABS.perf.cats.map((c) => secHtml(CATALOG[c].title) + cardsHtml(c)).join('') + '<div class="studio-note">公司的引擎調校、節能升級在「🏢 物流經營」分頁（全車隊都有效）。</div>';
  else if (S.gTab === 'cabin') h = `<div class="studio-note">內裝在駕駛座視角（📷 鏡頭 →「駕駛座」）看得到。</div>` + ['interior', 'ambient', 'cabacc'].map((c) => secHtml(CATALOG[c].title) + cardsHtml(c)).join('');
  else if (S.gTab === 'theme') h = '<div class="studio-note">改裝廠和主選單的背景。燈光在左下角「💡 燈光」切換，不同場景配不同燈光更好看。</div>' + cardsHtml('theme');
  else if (S.gTab === 'fun') h = ['horn'].map((c) => secHtml(CATALOG[c].title) + cardsHtml(c)).join('');
  else if (S.gTab === 'trailer') {
    h = '<div class="studio-note">送貨時的拖車種類由訂單決定（廂型／平板／砂石斗）。拖車的顏色、烤漆、彩繪、貼紙、文字：在上面那幾個分頁選「📦 車身（拖車）」。</div>' + secHtml(CATALOG.trailerType.title) + cardsHtml('trailerType') + X_TABS.trailer.map((c) => secHtml(CATALOG[c].title) + cardsHtml(c)).join('')
      + secHtml('寫在拖車上的名字（最多 8 個字）') + `<input class="name-in" id="nameIn" maxlength="8" value="${escapeHtml(draft.name)}" placeholder="例如：小明號">`;
  }
  else if (S.gTab === 'fleet') {
    h = `<div class="fleet-intro"><b>MY TRUCKS / 我的卡車</b><small>買新卡車：整台車連零件一起買，之後隨時換開；買來的車可以用半價賣掉。</small></div>
      <div class="truck-shop">${NEW_TRUCKS.map((t) => `<article><b>${t.icon} ${t.name}</b><small>${t.desc}</small><small>💰 ${t.price.toLocaleString()}</small><button data-buy-truck="${t.id}">購買</button></article>`).join('')}</div>`;
    h += `<div class="fleet-intro"><b>TRUCK COLLECTION / 專屬卡車收藏</b><small>把目前改裝完成的卡車保存成獨立車款。載入收藏不會覆蓋其他收藏；最多保存 8 台。</small><button class="fleet-save-current" data-fleet-save>＋ 收藏目前卡車</button><div class="fleet-count">收藏數：${save.fleet.length} / 8</div></div>`;
    h += save.fleet.length ? `<div class="fleet-grid">${save.fleet.map(v => `<article class="fleet-card"><div class="fleet-photo">${v.photo ? `<img src="${v.photo}" alt="${escapeHtml(v.name)} 展示照">` : '<span>🚛</span><small>尚未拍攝展示照</small>'}</div><div class="fleet-card-info"><input class="fleet-name" maxlength="16" value="${escapeHtml(v.name)}" aria-label="卡車名稱" data-fleet-name="${v.id}"><small>${escapeHtml(v.truck.cabStyle === 'us' ? '美式長鼻' : '歐式平頭')}・${escapeHtml(v.truck.trailerType || 'box')}・${escapeHtml(v.truck.paint || 'normal')} 烤漆</small><div class="fleet-actions"><button data-fleet-load="${v.id}">載入車款</button><button data-fleet-photo="${v.id}">拍攝展示照</button>${v.bought ? `<button class="danger" data-fleet-sell="${v.id}">賣掉 💰${Math.round(v.bought / 2).toLocaleString()}</button>` : `<button class="danger" data-fleet-delete="${v.id}">刪除</button>`}</div></div></article>`).join('')}</div>` : '<div class="fleet-empty">🚛<b>車庫還沒有收藏</b><small>先完成一台喜歡的卡車，再按「收藏目前卡車」。</small></div>';
  }
  else if (S.gTab === 'company') {
    const c = save.company, engineCosts = [3200, 6800, 12500], fuelCosts = [2600, 5600, 9800];
    const truckCost = 15000 + Math.max(0, c.trucks - 1) * 8500;
    const engineLabel = c.engineLevel >= 3 ? '已達最高等級' : `升級至 Lv.${c.engineLevel + 1}｜💰 ${engineCosts[c.engineLevel]}`;
    const fuelLabel = c.fuelLevel >= 3 ? '已達最高等級' : `升級至 Lv.${c.fuelLevel + 1}｜💰 ${fuelCosts[c.fuelLevel]}`;
    const net = c.revenue - c.expenses;
    h = `<div class="company-hero"><div class="company-kicker">LOGISTICS MANAGEMENT / 物流營運中心</div><label>公司名稱<input id="companyName" maxlength="20" value="${escapeHtml(c.name)}"></label><div class="company-stats"><div><small>車隊車輛</small><b>🚛 ${c.trucks} / ${fleetCap()}</b></div><div><small>完成趟次</small><b>${c.contracts}</b></div><div><small>累計營收</small><b>💰 ${c.revenue.toLocaleString()}</b></div><div><small>營運淨收益</small><b class="${net >= 0 ? 'positive' : 'negative'}">${net.toLocaleString()}</b></div></div></div>
      <div class="company-section"><b>🚚 車隊擴編</b><small>每完成一趟親自承運的貨運，其他車輛會同步產生營收 120 金幣，並計入 45 金幣營運成本。</small><div class="company-upgrade"><span>新增一台營運卡車<br><small>目前 ${c.trucks} 台｜最多 ${fleetCap()} 台（升級倉庫可以多放）</small></span></div>${Object.entries(TRUCK_MODELS).map(([id, tm]) => `<div class="level-row"><span>${tm.name}<b>運費 ×${tm.mult}</b></span><button data-company-action="truck" data-model="${id}" ${c.trucks >= fleetCap() ? 'disabled' : ''}>${c.trucks >= fleetCap() ? '車隊已滿' : `購買｜💰 ${truckPrice(id)}`}</button></div>`).join('')}</div>${companyExtraHtml()}
      <div class="company-section"><b>⚙️ 動力升級</b><small>提升引擎輸出，載重起步與爬坡更有力。</small><div class="level-row"><span>引擎動力 <b>Lv.${c.engineLevel}/3</b></span><button data-company-action="engine" ${c.engineLevel >= 3 ? 'disabled' : ''}>${engineLabel}</button></div></div>
      <div class="company-section"><b>⛽ 節能升級</b><small>改善燃油效率，降低行駛時的油耗。</small><div class="level-row"><span>燃油效率 <b>Lv.${c.fuelLevel}/3</b></span><button data-company-action="fuel" ${c.fuelLevel >= 3 ? 'disabled' : ''}>${fuelLabel}</button></div></div>
      <div class="company-section"><b>📦 貨運合約 / CONTRACT BOARD</b><small>選擇專項貨物承運。若目前尚未裝貨，會以新合約取代原本待接任務；已裝貨則排入下一趟。</small><div class="contract-grid">${CONTRACTS.map((ct,i)=>{const cg=CARGOS[ct.cargo];return `<article class="contract-card"><div><b>${cg.n}</b><span>${ct.type}</span></div><small>${cg.t} 噸｜合約加成 +${Math.round((ct.multiplier-1)*100)}%</small><p>${ct.note}</p><button data-contract="${ct.cargo}">承接合約</button></article>`;}).join('')}</div></div>
      <div class="company-section dispatch-section"><b>🛰️ 車隊即時調度 / LIVE DISPATCH</b><small>派遣後，車輛會以專屬烤漆、公司識別與車牌的 3D 聯結車模型，在市區／國道道路網行駛；路口會遵守號誌，抵達後自動返程。</small>
      ${c.fleetUnits.length ? `<div class="dispatch-list">${c.fleetUnits.map((u)=>{const active=u.status!=='idle',cargo=u.cargoIndex==null?null:CARGOS[u.cargoIndex],a=u.origin==null?null:DEPOTS[u.origin],b=u.destination==null?null:DEPOTS[u.destination];const status=u.phase==='unloading'?'📦 物流站裝卸中':u.status==='outbound'?'🚚 前往送貨':u.status==='returning'?'↩️ 空車返程':'🟢 待命';return `<article class="dispatch-card"><div class="dispatch-top"><b>${escapeHtml(u.name)}</b><span>${status}</span></div><div class="dispatch-meta">司機：${escapeHtml(u.driver)}（${escapeHtml(u.driverState||'待命')}）｜疲勞 ${Math.round((u.fatigue||0)*100)}%｜油量 ${Math.round(u.fuel*100)}%｜車況 ${Math.round(u.condition*100)}%</div><div class="fleet-custom-row"><label>車隊烤漆<select data-fleet-paint="${u.id}"><option value="#b71c1c" ${u.paint==='#b71c1c'?'selected':''}>競速紅</option><option value="#145da0" ${u.paint==='#145da0'?'selected':''}>物流藍</option><option value="#d18a16" ${u.paint==='#d18a16'?'selected':''}>工程金</option><option value="#315b45" ${u.paint==='#315b45'?'selected':''}>森林綠</option><option value="#4b3b78" ${u.paint==='#4b3b78'?'selected':''}>幻彩紫</option><option value="#e5e7eb" ${u.paint==='#e5e7eb'?'selected':''}>珍珠白</option></select></label><label>車牌<input data-fleet-plate="${u.id}" maxlength="10" value="${escapeHtml(u.plate||'')}"></label></div><div class="dispatch-event">📋 ${escapeHtml(u.lastEvent||'車輛狀態正常')}｜事件 ${u.incidents||0} 次</div>${active?`<div class="dispatch-route">${escapeHtml(a?.name||'物流中心')} → ${escapeHtml(b?.name||'目的地')}<button class="dispatch-follow" data-follow-fleet="${u.id}">📍 追蹤車輛</button><small>${escapeHtml(cargo?.n||'貨物')}｜${u.phase==='unloading'?'站點裝卸':u.status==='outbound'?'載貨行駛':'返程'} ${Math.round(u.progress*100)}%</small></div><div class="dispatch-progress"><i style="width:${Math.round(u.progress*100)}%"></i></div>`:`<label class="dispatch-pick">選擇貨物<select data-unit-cargo="${u.id}">${CONTRACTS.map(ct=>`<option value="${ct.cargo}">${CARGOS[ct.cargo].n}｜${ct.type}</option>`).join('')}</select></label><button class="dispatch-go" data-dispatch="${u.id}">派遣出車</button><div class="dispatch-service"><button data-unit-service="fuel" data-unit-id="${u.id}">⛽ 補給 180</button><button data-unit-service="repair" data-unit-id="${u.id}">🔧 維修 260</button><button data-unit-service="rest" data-unit-id="${u.id}">🛌 司機休息 90</button></div>`}<div class="dispatch-earned">累計承運收益：💰 ${u.earned.toLocaleString()}</div></article>`;}).join('')}</div>`:'<div class="fleet-empty"><b>目前沒有可派遣車輛</b><small>先在上方擴編車隊，購買第二台營運卡車。</small></div>'}</div>
      <div class="company-ledger"><b>📊 營運報表</b><div><span>累計貨運營收</span><strong>${c.revenue.toLocaleString()}</strong></div><div><span>車隊營運成本</span><strong>${c.expenses.toLocaleString()}</strong></div><div><span>燃油／承運成本</span><strong>${(c.fuelCost||0).toLocaleString()}</strong></div><div><span>司機薪資累計</span><strong>${(c.wages||0).toLocaleString()}</strong></div><div><span>車輛保養累計</span><strong>${(c.maintenance||0).toLocaleString()}</strong></div><div><span>營運淨收益</span><strong>${net.toLocaleString()}</strong></div><div><span>遊戲總送貨趟次</span><strong>${save.deliveries}</strong></div></div><div class="company-ledger fleet-history"><b>🧾 車隊營運歷史</b>${c.fleetLog?.length?c.fleetLog.slice(0,10).map(v=>`<div><span>${new Date(v.time).toLocaleString('zh-TW',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}｜${escapeHtml(v.message)}</span></div>`).join(''):'<small>尚無車隊紀錄，派遣第一趟任務後會顯示。</small>'}</div>`;
  }
  $('#gBody').innerHTML = h;
  const stkText = $('#stkText'); if (stkText) stkText.addEventListener('input', () => { draft.stickerText = save.truck.stickerText = stkText.value.slice(0, 10); persist(); clearTimeout(nameTimer); nameTimer = setTimeout(() => { if (inGarage()) { rebuildRig(draft); } }, 350); });
  const nameIn = $('#nameIn'); if (nameIn) nameIn.addEventListener('input', onNameInput);
  setupArtEditors();
  $('#gService').innerHTML = `
    <button data-svc="wash">🧽 洗車<small>${save.dirt > 0.05 ? '免費' : '很乾淨'}</small></button>
    <button data-svc="repair">🔧 修理<small>${save.damage > 0.01 ? '💰 ' + repairCost() : '沒壞'}</small></button>
    <button data-svc="fuel">⛽ 加油<small>${save.fuel < 0.99 ? '💰 ' + fuelCost() : '滿的'}</small></button>`;
  renderBuyBar(); updateCoins();
}
function artPreviewDraw(kind) {
  const canvas = document.querySelector(`[data-art-preview="${kind}"]`); if (!canvas) return;
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h); ctx.fillStyle = '#101923'; ctx.fillRect(0,0,w,h);
  // stylized side-panel template for decal placement
  ctx.fillStyle = '#344453'; ctx.strokeStyle = '#8293a3'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(28,30,w-56,h-60,12); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(220,230,240,.22)'; ctx.lineWidth = 2;
  for (let x=65;x<w-50;x+=54) { ctx.beginPath();ctx.moveTo(x,34);ctx.lineTo(x,h-34);ctx.stroke(); }
  const key = kind === 'cab' ? 'cabDecal' : 'trailerDecal';
  const data = draft[key+'Data'];
  if (data) {
    const img = new Image(); img.onload=()=>{
      const x = w*(.5+(draft[key+'X']||0)), y=h*(.5+(draft[key+'Y']||0));
      const maxW=(w-100)*(draft[key+'Scale']||.4), ratio=Math.min(maxW/img.width, (h-70)*(draft[key+'Scale']||.4)/img.height);
      ctx.save();ctx.translate(x,y);ctx.rotate((draft[key+'Rotation']||0)*Math.PI/180);ctx.drawImage(img,-img.width*ratio/2,-img.height*ratio/2,img.width*ratio,img.height*ratio);ctx.restore();
      ctx.strokeStyle='#f7b84b';ctx.setLineDash([7,5]);ctx.strokeRect(x-maxW/2,y-(h-70)*(draft[key+'Scale']||.4)/2,maxW,(h-70)*(draft[key+'Scale']||.4));ctx.setLineDash([]);
    }; img.src=data;
  } else { ctx.fillStyle='#c3ced8';ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.fillText('上傳彩繪圖片後，在此拖曳定位',w/2,h/2); }
}
function setupArtEditors() {
  for (const kind of ['cab','trailer']) {
    const canvas=document.querySelector(`[data-art-preview="${kind}"]`); if (!canvas) continue;
    artPreviewDraw(kind);
    if (canvas.dataset.bound) continue; canvas.dataset.bound='1';
    let drag=null;
    canvas.addEventListener('pointerdown',e=>{ const key=kind==='cab'?'cabDecal':'trailerDecal'; if(!draft[key+'Data']) return; drag={x:e.clientX,y:e.clientY,ox:draft[key+'X']||0,oy:draft[key+'Y']||0};canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove',e=>{if(!drag)return;const key=kind==='cab'?'cabDecal':'trailerDecal';const r=canvas.getBoundingClientRect();draft[key+'X']=clamp(drag.ox+(e.clientX-drag.x)/r.width,-.45,.45);draft[key+'Y']=clamp(drag.oy+(e.clientY-drag.y)/r.height,-.45,.45);save.truck[key+'X']=draft[key+'X'];save.truck[key+'Y']=draft[key+'Y'];const x=document.querySelector(`[data-art="${key}X"]`),y=document.querySelector(`[data-art="${key}Y"]`);if(x)x.value=draft[key+'X'];if(y)y.value=draft[key+'Y'];artPreviewDraw(kind);});
    const end=()=>{if(drag){drag=null;persist();rebuildRig(draft);}};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
  }
}
$('#gBody').addEventListener('change', async e=>{
  const up=e.target.closest('[data-art-upload]'); if(up){
    const file=up.files&&up.files[0]; if(!file)return;
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)){toast('請選擇 PNG、JPG 或 WebP 圖片');up.value='';return;}
    if(file.size>12*1024*1024){toast('圖片請小於 12 MB');up.value='';return;}
    const data=await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(file);});
    const img=new Image();img.onload=()=>{const scale=Math.min(1,512/img.width,384/img.height),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);const compact=c.toDataURL('image/webp',.82);const kind=up.dataset.artUpload,key=kind==='cab'?'cabDecal':'trailerDecal';draft[key+'Data']=compact;save.truck[key+'Data']=compact;persist();rebuildRig(draft);renderGarage();toast('彩繪圖片已套用並儲存');};img.onerror=()=>toast('圖片讀取失敗，請換一張圖片');img.src=data;return;
  }
  const range=e.target.closest('[data-art]');if(range){const key=range.dataset.art;draft[key]=Number(range.value);save.truck[key]=draft[key];persist();const kind=key.startsWith('cab')?'cab':'trailer';artPreviewDraw(kind);rebuildRig(draft);focusShowroomPart(kind==='cab'?'paint':'trailer');}
});
$('#gBody').addEventListener('click',e=>{const b=e.target.closest('[data-art-remove]');if(!b)return;const key=b.dataset.artRemove==='cab'?'cabDecal':'trailerDecal';draft[key+'Data']='';save.truck[key+'Data']='';persist();rebuildRig(draft);renderGarage();toast('已移除彩繪圖片');});

// v38：買新卡車（整台含零件）、賣掉買來的車
const NEW_TRUCKS = [
  { id: 'city', icon: '🚚', name: '城市配送型', price: 9000, desc: '美式長鼻、900 匹、全天候輪胎，市區好開', cfg: { cabStyle: 'us', engine: 'e550', tires: 'allweather', cabColor: '#f5f5f5', bumper: 'chromeb', name: '城市配送' } },
  { id: 'long', icon: '🚛', name: '長途旗艦型', price: 22000, desc: '歐式平頭、1050 匹、14 速、氣壓懸吊、導流罩，國道長途最舒服', cfg: { cabStyle: 'euro', engine: 'e650', gbx: 'g14', suspension: 'air', spoiler: 'on', skirts: 'on', cabColor: '#1a237e', sidelights: 'white', name: '長途旗艦' } },
  { id: 'heavy', icon: '🏗️', name: '重載工程型', price: 18000, desc: '歐式平頭、1050 匹、陶瓷煞車、加高底盤、鐵牛欄，重貨山路專用', cfg: { cabStyle: 'euro', engine: 'e650', brakes: 'ceramic', chassis: 'lift', bumper: 'bull', stacks: 'on', cabColor: '#f9a825', name: '重載工程' } },
];
function buyNewTruck(id) {
  const t = NEW_TRUCKS.find((x) => x.id === id); if (!t) return;
  if (save.coins < t.price) { toast(`金幣不夠，還差 ${(t.price - save.coins).toLocaleString()}`, 1800); Snd.no(); return; }
  if (save.fleet.length >= 8) { toast('收藏車庫已滿（最多 8 台），請先賣掉或刪除一台', 2000); return; }
  money(-t.price, '買車', t.name);
  for (const [k, v] of Object.entries(t.cfg)) if (ITEM_KEYS.includes(k) && !isOwned(k, v)) save.owned.push(ownKey(k, v)); // 車上的零件都算你的
  const truck = { ...DEFAULT_TRUCK, ...t.cfg };
  save.fleet.unshift({ id: `truck-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: t.name, truck, photo: '', savedAt: Date.now(), bought: t.price });
  persist(); Snd.buy(); toast(`🚛 買了「${t.name}」！按「載入車款」就能開`, 2400); renderGarage();
}
function sellFleetTruck(id) {
  const i = save.fleet.findIndex((v) => v.id === id); if (i < 0 || !save.fleet[i].bought) return;
  const v = save.fleet[i], price = Math.round(v.bought / 2);
  if (!confirm(`確定用 ${price.toLocaleString()} 金幣賣掉「${v.name}」？`)) return;
  if (save.testBak) { toast('測試模式中不能賣車，先關掉測試模式', 1800); return; }
  save.fleet.splice(i, 1); money(price, '賣車', v.name); persist(); Snd.coin(); toast(`💰 賣掉「${v.name}」+${price.toLocaleString()}`, 2000); renderGarage();
}
// F：多台卡車收藏、切換與展示照
function saveCurrentToFleet() {
  if (save.fleet.length >= 8) { toast('收藏車庫已滿（最多 8 台），請先刪除一台'); return; }
  const entry = { id: `truck-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, name: String(draft.name || 'XC卡車改裝').slice(0,16), truck: JSON.parse(JSON.stringify(draft)), photo: '', savedAt: Date.now() };
  save.fleet.unshift(entry);
  if (!persist()) { save.fleet.shift(); toast('儲存空間不足，請移除大型彩繪圖片或刪除部分收藏'); return; }
  renderGarage(); toast(`🏆 已收藏「${entry.name}」`);
}
function loadFleetTruck(id) {
  const entry = save.fleet.find(v => v.id === id); if (!entry) return;
  save.truck = { ...DEFAULT_TRUCK, ...JSON.parse(JSON.stringify(entry.truck)) };
  for (const k of ITEM_KEYS) if (!isOwned(k, save.truck[k])) save.truck[k] = DEFAULT_TRUCK[k];
  draft = { ...save.truck }; persist(); rebuildRig(save.truck); S.pending = null;
  focusShowroomPart('overview', false); renderGarage(); toast(`🚛 已載入「${entry.name}」`);
}
function captureFleetPhoto(id, afterLoad = false) {
  const entry = save.fleet.find(v => v.id === id); if (!entry) return;
  if (insp.on || insp.lift) { insp.close(); insp.state.lift = insp.state.liftTo = 0; placeRig(); } // 拍照前先關檢修
  if (!afterLoad) { loadFleetTruck(id); requestAnimationFrame(() => captureFleetPhoto(id, true)); return; }
  try {
    renderer.render(scene, camera); // 沒有保留畫面緩衝：拍照前馬上重畫一次再複製
    const src = renderer.domElement, c = document.createElement('canvas'), w = 400, h = 250; c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#101820'; ctx.fillRect(0,0,w,h);
    const scale = Math.min(w/src.width, h/src.height), dw = src.width*scale, dh = src.height*scale; ctx.drawImage(src,(w-dw)/2,(h-dh)/2,dw,dh);
    entry.photo = c.toDataURL('image/jpeg',0.72);
    if (!persist()) { entry.photo = ''; toast('展示照太大，儲存空間不足'); return; }
    renderGarage(); toast(`📸 已更新「${entry.name}」展示照`);
  } catch (err) { toast('拍照失敗，請重新進入展示間後再試'); }
}
$('#gBody').addEventListener('click', e => {
  const saveBtn=e.target.closest('[data-fleet-save]'); if(saveBtn){saveCurrentToFleet();return;}
  const loadBtn=e.target.closest('[data-fleet-load]'); if(loadBtn){loadFleetTruck(loadBtn.dataset.fleetLoad);return;}
  const buyT=e.target.closest('[data-buy-truck]'); if(buyT){buyNewTruck(buyT.dataset.buyTruck);return;}
  const sellT=e.target.closest('[data-fleet-sell]'); if(sellT){sellFleetTruck(sellT.dataset.fleetSell);return;}
  const photoBtn=e.target.closest('[data-fleet-photo]'); if(photoBtn){captureFleetPhoto(photoBtn.dataset.fleetPhoto);return;}
  const delBtn=e.target.closest('[data-fleet-delete]'); if(delBtn){const i=save.fleet.findIndex(v=>v.id===delBtn.dataset.fleetDelete);if(i>=0){const [removed]=save.fleet.splice(i,1);if(!persist()){save.fleet.splice(i,0,removed);toast('刪除失敗，儲存空間異常');return;}renderGarage();toast('已刪除收藏車款');}return;}
});
$('#gBody').addEventListener('change', e => { const input=e.target.closest('[data-fleet-name]'); if(!input)return; const entry=save.fleet.find(v=>v.id===input.dataset.fleetName); if(!entry)return; entry.name=String(input.value||'我的卡車').slice(0,16); persist(); toast('車款名稱已更新'); });
$('#gBody').addEventListener('change', e => { const paint=e.target.closest('[data-fleet-paint]'); const plate=e.target.closest('[data-fleet-plate]'); if(paint){const u=save.company.fleetUnits.find(v=>v.id===paint.dataset.fleetPaint);if(u){u.paint=paint.value;persist();traffic.syncFleet(save.company.fleetUnits,save.company.name);toast(`${u.name} 車隊烤漆已更新`);}} if(plate){const u=save.company.fleetUnits.find(v=>v.id===plate.dataset.fleetPlate);if(u){u.plate=String(plate.value||'').replace(/[^a-zA-Z0-9-]/g,'').slice(0,10)||'BK-000';persist();traffic.syncFleet(save.company.fleetUnits,save.company.name);toast(`${u.name} 車牌已更新`);}} });


// G：物流公司、車隊擴編、貨運合約與車輛升級
$('#gBody').addEventListener('click', e => {
  if (e.target.closest('[data-hire-refresh]')) { if (save.coins < 50) { toast('金幣不夠'); return; } money(-50, '車隊', '刷新司機名單'); makeDrivers(); renderGarage(); Snd.click(); return; }
  const hire = e.target.closest('[data-hire]');
  if (hire) {
    const d = driverPool[Number(hire.dataset.hire)], sel = $(`[data-hire-unit="${hire.dataset.hire}"]`), u = save.company.fleetUnits.find((v) => v.id === sel?.value);
    if (!d || !u) return;
    if (save.coins < d.fee) { toast(`金幣不足，還差 ${d.fee - save.coins} 金幣`); return; }
    money(-d.fee, '車隊', '雇用司機'); save.company.expenses += d.fee; addHistory('簽約', -d.fee);
    logFleetEvent(`${u.name} 新司機 ${d.name}（${'⭐'.repeat(d.skill)}）上任，原司機 ${u.driver} 離職`);
    u.driver = d.name; u.skill = d.skill; u.fatigue = 0; u.driverState = '待命';
    driverPool.splice(Number(hire.dataset.hire), 1, (() => { const s2 = 1 + Math.floor(Math.random() * 3); return { name: DRIVER_NAMES[Math.floor(Math.random() * DRIVER_NAMES.length)], skill: s2, fee: s2 * 350 }; })());
    persist(); updateCoins(); renderGarage(); toast(`👷 ${d.name} 開始幫你開 ${u.name}！`); Snd.buy(); return;
  }
  const follow=e.target.closest('[data-follow-fleet]');if(follow){S.followFleetId=follow.dataset.followFleet;closeGarage();toast('📍 已切換至車隊追蹤鏡頭');return;}
  const dispatch=e.target.closest('[data-dispatch]');if(dispatch){const id=dispatch.dataset.dispatch,select=$(`[data-unit-cargo="${id}"]`);dispatchUnit(id,Number(select?.value));return;}
  const service=e.target.closest('[data-unit-service]');if(service){serviceFleetUnit(service.dataset.unitId,service.dataset.unitService);return;}
  const action = e.target.closest('[data-company-action]');
  if (action) {
    const c = save.company, kind = action.dataset.companyAction;
    const costs = { engine: [3200, 6800, 12500], fuel: [2600, 5600, 9800] };
    let cost = 0, message = '';
    if (kind === 'warehouse') {
      const next = WAREHOUSE[(c.warehouse || 0) + 1]; if (!next) return;
      if (save.coins < next.cost) { toast(`金幣不足，還差 ${next.cost - save.coins} 金幣`); return; }
      money(-next.cost, '車隊', '蓋倉庫'); c.expenses += next.cost; c.warehouse = (c.warehouse || 0) + 1; addHistory('倉庫', -next.cost);
      persist(); updateCoins(); renderGarage(); toast(`🏬 升級成「${next.name}」！`); Snd.buy(); return;
    }
    if (kind === 'truck') {
      if (c.trucks >= fleetCap()) return;
      const model = TRUCK_MODELS[action.dataset.model] ? action.dataset.model : 'std';
      cost = truckPrice(model);
      if (save.coins < cost) { toast(`金幣不足，還差 ${cost - save.coins} 金幣`); return; }
      money(-cost, '買車', '營運卡車'); c.trucks++; c.expenses += cost; addHistory('買車', -cost); c.fleetUnits.push(createFleetUnit(c.fleetUnits.length, TRUCK_MODELS[action.dataset.model] ? action.dataset.model : 'std')); traffic.syncFleet(c.fleetUnits,c.name); message = `車隊擴編完成！現在有 ${c.trucks} 台營運卡車，已新增實體車隊單位`;
    } else if (kind === 'engine' || kind === 'fuel') {
      const key = kind === 'engine' ? 'engineLevel' : 'fuelLevel';
      if (c[key] >= 3) return;
      cost = costs[kind][c[key]];
      if (save.coins < cost) { toast(`金幣不足，還差 ${cost - save.coins} 金幣`); return; }
      money(-cost, '車隊', '公司升級'); c[key]++; c.expenses += cost;
      message = kind === 'engine' ? `引擎動力升級至 Lv.${c[key]}` : `燃油效率升級至 Lv.${c[key]}`;
    }
    persist(); updateCoins(); renderGarage(); toast(message); Snd.buy(); return;
  }
  const contractBtn = e.target.closest('[data-contract]');
  if (contractBtn) {
    const cargoIndex = Number(contractBtn.dataset.contract);
    if (!Number.isInteger(cargoIndex) || !CARGOS[cargoIndex]) return;
    if (S.mission && S.mission.stage === 'deliver') {
      save.company.queuedCargo = cargoIndex; persist();
      toast(`${CARGOS[cargoIndex].n} 已排入下一趟貨運合約`);
    } else {
      newMission(null, cargoIndex); persist();
      toast(`已承接${(CONTRACTS.find(v=>v.cargo===cargoIndex)||{}).type || '貨運'}合約，導航已更新`);
    }
    S.gTab = 'company'; renderGarage(); return;
  }
});
$('#gBody').addEventListener('change', e => {
  const name = e.target.closest('#companyName');
  if (name) { save.company.name = String(name.value || 'XC物流').trim().slice(0,20) || 'XC物流'; persist(); traffic.syncFleet(save.company.fleetUnits,save.company.name); toast('物流公司名稱已儲存，車隊側邊識別同步更新'); }
});

function renderBuyBar() {
  const L = pendList(), el = $('#gBuy');
  if (!L.length) { el.innerHTML = '<span>👆 點一下就能先試看，喜歡再買！拖曳畫面可以轉著看</span>'; return; }
  const total = pendTotal(L);
  el.innerHTML = `<div class="cart">${L.map((c) => { const it = itemOf(c, draft[c]); return `<button class="cart-i" data-unpend="${c}" title="拿掉這一件">${it.icon || ''} ${it.name}<small>${CART_N[c] || ''}</small> ✕</button>`; }).join('')}</div>
    <div class="cart-b"><button data-cart="clear">全部拿掉</button><button id="buyBtn" class="${save.coins >= total ? '' : 'poor'}">買下 ${L.length} 件　💰 ${total.toLocaleString()}</button></div>`;
  $('#buyBtn').onclick = () => buyPending();
}
let nameTimer = 0;
function onNameInput(e) {
  const v = e.target.value.slice(0, 8);
  draft.name = v; save.truck.name = v; persist();
  clearTimeout(nameTimer); nameTimer = setTimeout(() => { if (inGarage()) rebuildRig(draft); }, 350);
}
$('#gTabs').addEventListener('click', (e) => { const b = e.target.closest('.g-tab'); if (!b) return; S.gTab = b.dataset.tab; Snd.click(); renderGarage(); });
$('#gBody').addEventListener('click', (e) => {
  const sw = e.target.closest('.sw');
  const pb = e.target.closest('[data-part]'); if (pb) { S.part = pb.dataset.part; if (S.part !== 'cab' && S.builtTrailer !== draft.trailerType) rebuildRig(draft); txtPlace = S.part === 'trailer' ? 'trailer' : 'cab'; Snd.click(); focusShowroomPart(S.part === 'trailer' ? 'trailer' : S.part === 'both' ? 'whole' : 'paint'); renderGarage(); return; }
  const cp = e.target.closest('[data-copy]'); if (cp) { copyPart(cp.dataset.tab, cp.dataset.copy); return; }
  if (sw) { setKey(sw.dataset.key, sw.dataset.col); persist(); Snd.click(); focusShowroomPart(focusForItem(sw.dataset.key)); rebuildRig(draft); renderGarage(); return; }
  const sp = e.target.closest('[data-sp]');
  if (sp) { // 特調色：顏色直接換，烤漆沒買過的先試看
    const [, c1, c2, gr, p] = SPECIAL_COLORS[+sp.dataset.sp], K = paintKeys(); setKey(K[0], c1); setKey(K[1], c2); setKey(K[2], gr); persist(); selectItem(K[3], p); return;
  }
  const tb = e.target.closest('[data-test]'); if (tb) { testAction(tb.dataset.test); return; }
  const c = e.target.closest('.card'); if (c) selectItem(c.dataset.cat, c.dataset.id);
});
$('#gBody').addEventListener('change', (e) => {
  const el = e.target.closest('[data-studio]'); if (!el) return;
  const key = el.dataset.studio; setKey(key, el.value); persist();
  focusShowroomPart(key.includes('Text') ? textFocus(key.split('Text')[0]) : key.startsWith('trailer') ? 'trailer' : key.startsWith('cabSticker') ? 'side' : 'paint'); rebuildRig(draft); Snd.click(); if (key.includes('Sticker') || key.includes('Text') || el.tagName === 'SELECT') renderGarage();
});
// v64：拉顏色時車上即時變（放開才存檔）；零件調色在檢修面板也能用
let colTimer = 0;
const liveRig = (ms = 110) => { clearTimeout(colTimer); colTimer = setTimeout(() => { if (inGarage()) rebuildRig(draft); }, ms); };
document.addEventListener('input', (e) => {
  const el = e.target; if (!el.dataset) return;
  if (el.dataset.cst) { draft['c_' + el.dataset.cst] = save.truck['c_' + el.dataset.cst] = el.value; liveRig(); }
  else if (el.dataset.studio && el.type === 'color') { setKey(el.dataset.studio, el.value); liveRig(); }
  else if (el.dataset.txt) { setKey(el.dataset.txt, el.value.slice(0, 16)); liveRig(300); }
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset; if (!d) return;
  if (d.cst) { draft['c_' + d.cst] = save.truck['c_' + d.cst] = e.target.value; persist(); liveRig(0); if (!insp.on) focusShowroomPart(focusForItem(d.cst)); renderGarage(); insp.refreshCard(); }
  else if (d.txt) { persist(); renderGarage(); }
});
document.addEventListener('click', (e) => {
  const r = e.target.closest('[data-cst-reset]'); if (r) { draft['c_' + r.dataset.cstReset] = save.truck['c_' + r.dataset.cstReset] = ''; persist(); Snd.click(); rebuildRig(draft); renderGarage(); insp.refreshCard(); return; }
  const pl = e.target.closest('[data-place]'); if (pl) { txtPlace = pl.dataset.place; Snd.click(); focusShowroomPart(textFocus(txtPlace)); if (S.builtTrailer !== draft.trailerType) rebuildRig(draft); renderGarage(); return; }
  const st = e.target.closest('[data-spot]'); if (st) { draft[st.dataset.spot] = save.truck[st.dataset.spot] = Number(st.dataset.v); persist(); Snd.click(); rebuildRig(draft); renderGarage(); return; }
  const f = e.target.closest('[data-font]'); if (f) { setKey(f.dataset.font, f.dataset.v); persist(); Snd.click(); rebuildRig(draft); renderGarage(); }
});
$('#gBody').addEventListener('input', (e) => {
  const el = e.target.closest('[data-stk]'); if (!el) return;
  const k = el.dataset.stk; draft[k] = save.truck[k] = Number(el.value); clearTimeout(nameTimer); nameTimer = setTimeout(() => { persist(); if (inGarage()) { focusShowroomPart(k.includes('Text') ? textFocus(k.split('Text')[0]) : k.startsWith('trailer') ? 'trailer' : 'side'); rebuildRig(draft); } }, 120);
});
$('#gBody').addEventListener('change', (e) => { if (e.target.closest('[data-stk], #stkText')) { persist(); if (e.target.id === 'stkText') renderGarage(); } }); // 放開滑桿、打完字：存檔（小圖也換成新的字）
// v63：測試模式、調整金幣
function testAction(a) {
  Snd.click();
  if (a === 'on') {
    save.testBak = JSON.parse(JSON.stringify({ coins: save.coins, owned: save.owned, truck: save.truck, fleet: save.fleet.map((v) => v.id), garages: save.garages || [], company: save.company, loan: save.loan || 0 }));
    save.coins = TEST_COINS; toast('🧪 測試模式打開了：什麼都可以裝', 2200);
  } else if (a === 'off' || a === 'keep') {
    const b = save.testBak; if (!b) return; save.testBak = null;
    const now = save.truck; Object.assign(save, { coins: Math.max(0, Math.floor(b.coins)), owned: b.owned, loan: b.loan || 0, garages: b.garages || [], fleet: save.fleet.filter((v) => (b.fleet || []).includes(v.id)) });
    if (b.company && typeof b.company === 'object') save.company = { ...save.company, ...b.company };
    if (a === 'keep') for (const k of ITEM_KEYS) { const it = itemOf(k, now[k]); if (it && it.price > 0 && !save.owned.includes(ownKey(k, now[k]))) save.owned.push(ownKey(k, now[k])); }
    else save.truck = { ...DEFAULT_TRUCK, ...b.truck };
    S.pending = null; draft = { ...save.truck }; rebuildRig(save.truck); traffic.syncFleet(save.company.fleetUnits, save.company.name); toast(a === 'keep' ? '🧪 測試模式關掉了，改裝留著' : '🧪 測試模式關掉了，恢復原狀', 2200);
  } else {
    const v = a === 'zero' ? 0 : a === 'set' ? ($('#coinIn').value.trim() === '' ? NaN : Math.floor(Number($('#coinIn').value))) : save.coins + Number(a);
    if (!Number.isFinite(v)) { toast('請輸入數字'); return; }
    money(clamp(v, 0, 99999999) - save.coins, '測試', '調整金幣'); toast(`💰 金幣：${save.coins.toLocaleString()}`, 1500);
  }
  persist(); updateCoins(); renderGarage();
}
$('#gService').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const svc = b.dataset.svc;
  if (svc === 'wash') { if (save.dirt <= 0.05) return; save.dirt = 0; persist(); rig.redrawDirt(0); S.dirtDrawn = 0; Snd.burst(1.2, 'highpass', 1500, 0.2); toast('🧽 洗得亮晶晶！'); }
  else if (svc === 'repair') {
    if (save.damage <= 0.01) return;
    const c = repairCost(); if (save.coins < c) { Snd.no(); toast(`修理要 💰${c}，金幣不夠`); return; }
    money(-c, '維修', '改裝廠修車'); save.damage = 0; persist(); Snd.buy(); toast('🔧 修好了！');
  } else if (svc === 'fuel') {
    if (save.fuel >= 0.99) return;
    const c = Math.min(fuelCost(), save.coins); money(-c, '加油', '改裝廠加油'); save.fuel = 1; persist(); Snd.buy(); toast('⛽ 油加滿了');
  }
  renderGarage();
});
// 依照改裝項目自動將展示鏡頭移到適合的位置（座標以車頭/車身中心為基準）
const SHOWROOM_FOCI = {
  overview: { ang: 0.9, radius: 11, height: 4.2, x: 0, y: 2.4, z: 0 },
  front:    { ang: 0, radius: 8.2, height: 2.8, x: 0, y: 1.5, z: 5.0 },
  side:     { ang: Math.PI / 2, radius: 9.0, height: 3.0, x: 0.8, y: 1.6, z: 1.5 },
  rear:     { ang: Math.PI, radius: 14.5, height: 3.6, x: 0, y: 1.9, z: -4.5 },
  roof:     { ang: 0.45, radius: 10.5, height: 8.0, x: 0, y: 3.4, z: 3.0 },
  wheel:    { ang: Math.PI / 2, radius: 6.8, height: 1.8, x: 1.05, y: 0.9, z: 3.6 },
  exhaust:  { ang: Math.PI * 0.72, radius: 7.5, height: 4.2, x: 0.9, y: 3.0, z: -0.4 },
  trailer:  { ang: Math.PI / 2, radius: 12.5, height: 5.2, x: 0, y: 2.6, z: -7.0 },
  tail:     { ang: Math.PI * 0.94, radius: 14, height: 3.4, x: 0, y: 2.2, z: -9 },
  cabback:  { ang: Math.PI * 0.68, radius: 9, height: 5.2, x: 0, y: 2.6, z: 1 },
  whole:    { ang: 1.15, radius: 17, height: 4.6, x: 0, y: 2.4, z: -3.5 },
  paint:    { ang: 0.72, radius: 9.2, height: 4.0, x: 0, y: 2.6, z: 1.0 },
};
function focusShowroomPart(key, manual = true) {
  const f = SHOWROOM_FOCI[key] || SHOWROOM_FOCI.overview;
  S.gAng = f.ang; S.gRadius = f.radius; S.gHeight = f.height;
  S.gFocus = { x: f.x, y: f.y, z: f.z };
  if (manual) {
    S.gAutoRotate = false;
    $('#rotateToggle').classList.remove('active');
    $('#rotateToggle').textContent = '▶︎ 手動旋轉';
  }
  document.querySelectorAll('[data-focus]').forEach((b) => b.classList.toggle('active', b.dataset.focus === key));
}
function focusForItem(cat) {
  if (cat === 'rims' || cat === 'rimStyle' || cat === 'wheelglow') return 'wheel';
  if (['face', 'drl', 'lip', 'foglamp', 'hood'].includes(cat)) return 'front';
  if (['airhorn', 'roofrack', 'beacon', 'antenna', 'flag', 'wing'].includes(cat)) return 'roof';
  if (['fender', 'step', 'mudflap', 'sidepipe'].includes(cat)) return 'side';
  if (cat === 'trailersign' || cat === 'trailerfin') return 'tail';
  if (cat === 'theme') return 'whole';
  if (cat === 'bumper') return 'front';
  if (cat === 'stacks') return 'exhaust';
  if (cat === 'lightbar' || cat === 'visor' || cat === 'spoiler') return 'roof';
  if (S.part === 'both' && MIRROR[cat]) return 'whole';
  if (cat === 'trailerType' || cat === 'trailerPattern' || cat === 'trailerSticker' || cat === 'trailerPaint' || cat.startsWith('trailer')) return 'trailer';
  if (cat === 'cabSticker') return 'side';
  if (cat === 'cabStyle') return 'front';
  if (cat === 'paint' || cat === 'pattern' || cat === 'cabColor' || cat === 'patternColor') return 'paint';
  if (cat === 'glow' || cat === 'skirts' || cat === 'tanks' || cat === 'chassis' || cat === 'tires' || cat === 'brakes' || cat === 'suspension') return 'side';
  if (cat === 'headlight' || cat === 'grille') return 'front';
  if (cat === 'tireSpec' || cat === 'rearWheel') return 'side';
  if (cat === 'taillight' || cat === 'worklight') return 'rear';
  if (cat === 'interior' || cat === 'ambient') return 'front';
  return 'overview';
}

// v70 試裝混搭：還沒買的可以一次試很多件，最後一起買
const CART_N = { cabSticker: '（車頭）', trailerSticker: '（車身）', pattern: '（車頭）', trailerPattern: '（車身）', paint: '（車頭）', trailerPaint: '（車身）' };
const pendList = () => ITEM_KEYS.filter((k) => draft && draft[k] !== save.truck[k] && itemOf(k, draft[k]) && !isOwned(k, draft[k]));
const pendTotal = (L) => { const seen = new Set(); let t = 0; for (const c of L) { const k = ownKey(c, draft[c]); if (!seen.has(k)) { seen.add(k); t += itemOf(c, draft[c]).price; } } return t; };
$('#gBuy').addEventListener('click', (e) => {
  const u = e.target.closest('[data-unpend]'), all = e.target.closest('[data-cart]'); if (!u && !all) return;
  for (const c of u ? [u.dataset.unpend] : pendList()) draft[c] = save.truck[c];
  Snd.click(); rebuildRig(draft); renderGarage(); insp.refreshCard();
});
function selectItem(cat, id) {
  Snd.init();
  if (draft[cat] !== id && draft['c_' + cat] && id !== 'off' && !['visor', 'spoiler', 'skirts', 'stacks', 'lightbar', 'worklight', 'engine', 'intake', 'exhaust', 'brakes', 'suspension', 'airtank'].includes(cat)) draft['c_' + cat] = save.truck['c_' + cat] = ''; // 換成別款＝用那一款的顏色（之後可以再調）
  draft[cat] = id;
  if (isOwned(cat, id)) { save.truck[cat] = id; persist(); } Snd.click();
  if (cat === 'theme') setShowTheme(id);
  const tw = S.part === 'both' && MIRROR[cat]; if (tw && catList(tw).some((i) => i.id === id)) { draft[tw] = id; if (isOwned(tw, id)) { save.truck[tw] = id; persist(); } } // 「一起改」：車頭車身一樣
  if (cat === 'horn') Snd.horn(id);
  if (!insp.on) focusShowroomPart(focusForItem(cat));
  rebuildRig(draft); renderGarage(); insp.refreshCard();
}
function buyPending(cat) {
  const L = cat ? pendList().filter((c) => c === cat) : pendList(); if (!L.length) return;
  const total = pendTotal(L);
  if (save.coins < total) { Snd.no(); toast(`金幣還差 ${(total - save.coins).toLocaleString()} 個，可以先按 ✕ 拿掉幾件`, 2400); return; }
  for (const c of L) { const it = itemOf(c, draft[c]), k = ownKey(c, draft[c]); if (!save.owned.includes(k)) { money(-it.price, '改裝', it.name || draft[c]); save.owned.push(k); } save.truck[c] = draft[c]; }
  persist(); Snd.buy(); popup(L.length > 1 ? `🛒 買到 ${L.length} 件！` : `${itemOf(L[0], draft[L[0]]).icon || '🔧'} 買到了！`); renderGarage(); insp.refreshCard();
}

insp = createInspector({ S, SHOWROOM, scene, camera, canvas, $, getRig: () => rig, getCfg: () => draft, cardsHtml, pick: selectItem, buy: buyPending, isPending: (c) => !!c && pendList().includes(c), off: (c) => REAL_SPEC[realKey(c)].off, toast, click: () => Snd.click(), inGarage });

// ================= 重車物理 =================
const GEARS12 = [14.9, 11.7, 9.1, 7.1, 5.6, 4.4, 3.4, 2.7, 2.1, 1.6, 1.28, 1.0], GEARS14 = [...GEARS12, 0.86, 0.74], FINAL = 2.1, EFF = 0.88, RW = 0.53, R_GEAR = 7;
let GEARS = GEARS12; // v37：14 速多兩個超速檔
const PULL = 5; // v62：整體動力倍率（v61 是 3）（使用者要開快一點；終傳比 2.85→2.1，最高檔才跑得到 160）
const ENGINE_MUL = { e450: 1, e550: 1.2, e650: 1.4 };
let L = 3.8; const LT = 10.7, VMAX = 45; // v61：最高約 160 公里 // v45：L＝軸距，換成寫實模型時用模型的軸距
function torque(rpm) {
  if (rpm < 1000) return 1700 + (rpm - 600) * 2;
  if (rpm <= 1400) return 2500;
  if (rpm <= 1900) return 2500 - (rpm - 1400) * 1.2;
  return Math.max(0, 1900 - (rpm - 1900) * 9);
}
const tmpV = new THREE.Vector3();
function rigPoints(x, z, h, th) {
  const fx = Math.sin(h), fz = Math.cos(h), tx = Math.sin(th), tz = Math.cos(th);
  if (!S.coupled) return [{ x: x + fx * 2.2, z: z + fz * 2.2, r: 1.6 }, { x: x + fx * (rig.frontZ - 1.1), z: z + fz * (rig.frontZ - 1.1), r: 1.3 }];
  return [
    { x: x + fx * 2.2, z: z + fz * 2.2, r: 1.6 }, { x: x + fx * (rig.frontZ - 1.1), z: z + fz * (rig.frontZ - 1.1), r: 1.3 },
    { x: x - tx * 6, z: z - tz * 6, r: 1.45 }, { x: x - tx * 11.8, z: z - tz * 11.8, r: 1.4 },
  ];
}
// v62：車子有沒有卡進低矮的橋面／斜坡底下（拖車用拖車後輪的高度）
function underDeck(x, z, h, th) { return rigPoints(x, z, h, th).some((p, k) => inCity(p.x, p.z) && deckBlocked(p.x, p.z, k > 1 ? Math.max(S.y, S.yA) : S.y)); }
// v72：碰到的東西（哪一點、往哪邊推、卡多深）。附近的房子和車子先篩好，不用每次全部算
let nearBoxes = [], nearX = 1e9, nearZ = 1e9, carCircles = null;
const EDGE = 458; // v80：地圖邊緣（市區 460 再往內一點，車子永遠不會開出市區範圍）
function contacts(x, z, h, th) {
  if (Math.hypot(x - nearX, z - nearZ) > 12) { nearX = x; nearZ = z; nearBoxes = boxes.filter((b) => b.minx < x + 45 && b.maxx > x - 45 && b.minz < z + 45 && b.maxz > z - 45); }
  if (!carCircles) carCircles = traffic.circles().filter((c) => Math.abs(c.x - x) < 45 && Math.abs(c.z - z) < 45);
  const up = S.y > 2.5, rp = rigPoints(x, z, h, th), out = []; // up＝在高架橋上：不會撞到橋下的車和東西
  for (let k = 0; k < rp.length; k++) {
    const p = rp[k], isOut = Math.abs(p.x) > WORLD - p.r || Math.abs(p.z) > WORLD - p.r;
    const add = (nx, nz, pen, o) => { if (pen > 0) out.push({ k, p, nx, nz, pen, ...o }); };
    // v80：地圖邊緣是一道牆（老房子後面），只有國道出口可以出去；不會再開出去卡在半空中
    const edge = Math.max(Math.abs(p.x), Math.abs(p.z)) + p.r - EDGE, onHw = edge > 0 && hwPen(p.x, p.z, 0) < 2; // 國道、休息站範圍內不算邊緣
    if (edge > 0 && !onHw) { if (Math.abs(p.x) >= Math.abs(p.z)) add(-Math.sign(p.x), 0, edge); else add(0, -Math.sign(p.z), edge); continue; }
    if (isOut || !inCity(p.x, p.z)) { // 城外只能走國道（市區邊緣外那一圈也一樣）
      const pen = hwPen(p.x, p.z, p.r);
      if (pen > 0) { const e = 0.2, nx = hwPen(p.x - e, p.z, p.r) - hwPen(p.x + e, p.z, p.r), nz = hwPen(p.x, p.z - e, p.r) - hwPen(p.x, p.z + e, p.r), n = Math.hypot(nx, nz); if (n > 1e-4) add(nx / n, nz / n, pen); else add(0, 0, pen); }
    }
    if (k < 3 && !isOut && inCity(p.x, p.z)) { // 橋邊有護欄，不會掉下去（拖車尾巴轉彎時會稍微超出橋面，不算）
      const lim = S.y > 1 ? 1 : 2.5;
      if (Math.abs(groundAt(p.x, p.z, S.y) - S.y) > lim) { let nx = 0, nz = 0; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a); if (Math.abs(groundAt(p.x + dx * 1.4, p.z + dz * 1.4, S.y) - S.y) <= lim) { nx += dx; nz += dz; } } const n = Math.hypot(nx, nz); if (n > 0.1) add(nx / n, nz / n, 0.12); else add(0, 0, 0.12); }
    }
    if (!isOut && !up) for (const b of nearBoxes) {
      if (b.top !== undefined && S.y > b.top - 2.5) continue; // 橋墩：開在橋面上的車不會撞到下面的橋墩
      const cx = clamp(p.x, b.minx, b.maxx), cz = clamp(p.z, b.minz, b.maxz), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d >= p.r) continue;
      if (d > 1e-4) add(dx / d, dz / d, p.r - d);
      else { const e = [p.x - b.minx, b.maxx - p.x, p.z - b.minz, b.maxz - p.z], i = e.indexOf(Math.min(...e)); add(i === 0 ? -1 : i === 1 ? 1 : 0, i === 2 ? -1 : i === 3 ? 1 : 0, p.r + e[i]); }
    }
    const circle = (cx, cz, r, o) => { const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < r) add(d > 1e-4 ? dx / d : 1, d > 1e-4 ? dz / d : 0, r - d, o); };
    for (const c of carCircles) if (Math.abs((c.y ?? 0) - S.y) < 2.5) circle(c.x, c.z, p.r + c.r, { car: c.car });
    if (!S.coupled && S.parked) for (const t of [3.6, 7.2, 10.8]) { const P = S.parked; circle(P.x - Math.sin(P.h) * t, P.z - Math.cos(P.h) * t, p.r + 1.35); } // 停著的拖車（車頭下面那段可以倒進去）
  }
  return out;
}
function hitTest(x, z, h, th) { const c = contacts(x, z, h, th)[0]; return c ? (c.car ? { car: c.car } : { wall: true }) : null; }
const penSum = (l) => l.reduce((t, c) => t + c.pen, 0);
// 撞到東西：把車推開、沿著邊滑過去（不會整台定住）；正面撞才會停下來
function collide(px, pz, ph, pth, dt) {
  S.hitT = Math.max(0, (S.hitT || 0) - dt);
  let list = contacts(S.x, S.z, S.heading, S.trailerHeading); if (!list.length) return;
  const sg = Math.sign(S.v) || 1, fx = Math.sin(S.heading) * sg, fz = Math.cos(S.heading) * sg, tx = Math.sin(S.trailerHeading) * sg, tz = Math.cos(S.trailerHeading) * sg; let worst = 0, wcar = null;
  for (const c of list) { const d = !c.nx && !c.nz ? 1 : c.k < 2 ? -(fx * c.nx + fz * c.nz) : -(tx * c.nx + tz * c.nz); if (d > worst) { worst = d; wcar = c.car || null; } }
  const p0 = penSum(contacts(px, pz, ph, pth));
  for (let it = 0; it < 5 && list.length; it++) {
    const c = list.reduce((a, b) => (b.pen > a.pen ? b : a)), P = Math.min(c.pen, 0.3) + 0.004;
    if (c.k < 2) { // 車頭：一半用轉方向、一半平移
      const t = c.k === 0 ? 2.2 : rig.frontZ - 1.1, qx = Math.cos(S.heading), qz = -Math.sin(S.heading), lat = (c.nx * qx + c.nz * qz) * P * 0.5;
      S.heading += lat / t; S.x += c.nx * P - qx * lat; S.z += c.nz * P - qz * lat;
    } else { // 拖車：主要是把拖車轉開
      const t = c.k === 2 ? 6 : 11.8, qx = -Math.cos(S.trailerHeading), qz = Math.sin(S.trailerHeading), lat = (c.nx * qx + c.nz * qz) * P * 0.8;
      S.trailerHeading += lat / t; S.x += c.nx * P - qx * lat; S.z += c.nz * P - qz * lat;
    }
    list = contacts(S.x, S.z, S.heading, S.trailerHeading);
  }
  if (list.length && penSum(list) > Math.max(0.05, p0 + 0.02)) { S.x = px; S.z = pz; S.heading = ph; S.trailerHeading = pth; worst = Math.max(worst, 0.6); } // 推不開（兩邊夾住）：退回上一步
  const impact = Math.abs(S.v) * worst; let flung = false;
  if (impact > 1.5 && !(S.hitT > 0)) {
    const dmg = Math.min(impact, 24) * 0.007 * (wcar ? 0.6 : 1);
    save.damage = clamp(save.damage + dmg * perf(save.truck).dmg, 0, 1); S.bumpsThisJob++;
    Snd.thud(clamp(impact / 12, 0.3, 1)); S.shake = Math.min(1.2, impact / 10);
    toast(wcar ? `撞到車了！車損 +${Math.round(dmg * 100)}%` : `碰撞！車損 +${Math.round(dmg * 100)}%`, 1300);
    if (wcar && impact > 2 && traffic.launch(wcar, S.x, S.z, Math.sin(S.heading) * S.v, Math.cos(S.heading) * S.v)) flung = true; // v77：撞到車把它撞飛（不會停在路上擋路）
    if (S.mission && S.mission.stage === 'deliver') S.mission.cargoDmg = Math.min(1, S.mission.cargoDmg + Math.min(impact, 24) * 0.012 * (S.mission.fragile || S.mission.danger ? 2.2 : 1)); // 貨物也會撞壞
  }
  if (impact > 1.5) S.hitT = 0.5;
  if (flung) S.v *= 0.8; // 撞飛別人：自己只慢一點，不會整台彈回來
  else if (worst > 0.75) S.v = Math.abs(S.v) > 1.5 ? -S.v * 0.15 : S.v * 0.5; else S.v *= Math.exp(-dt * (0.6 + 22 * worst * worst));
}
// 真的卡住、翻車：移回最近的路上（方向、拖車都擺正）
function rescue() {
  const ok = (q) => { const keep = S.y; S.y = groundAt(q.x, q.z, S.y); carCircles = null; nearX = 1e9; const bad = contacts(q.x, q.z, q.h, q.h).length || underDeck(q.x, q.z, q.h, q.h); S.y = keep; carCircles = null; nearX = 1e9; return !bad; };
  let q = inCity(S.x, S.z) ? roadSpots({ x: S.x, z: S.z, y: S.y }, S.heading).find(ok) : null;
  if (!q && !inCity(S.x, S.z)) { // 國道、山路
    const s0 = hwProject(S.x, S.z).s, dir = Math.cos(hwAt(s0).hd - S.heading) >= 0 ? 1 : -1;
    for (const d of [0, 10, -10, 20, -20, 35, -35, 60, -60]) for (const o of [4, 5, 3, 2]) { if (q) break; const a = hwAt(s0 + d, o * dir), c = { x: a.x, z: a.z, h: dir > 0 ? a.hd : a.hd + Math.PI }; if (ok(c)) q = c; }
  }
  S.stuckT = 0; S.rollT = 0; S.stuckShow = false; unstickEl.classList.add('hidden');
  if (!q) { resetTruck(); return; }
  Object.assign(S, { x: q.x, z: q.z, heading: q.h, trailerHeading: q.h, v: 0, steer: 0, gear: 1, revSel: false, revHold: 0, roll: 0, rollV: 0, troll: 0, trollV: 0, rollover: false, rolloverWarned: false, tipT: 0, tipSide: 1, hitT: 0, jackT: 0 });
  S.y = S.yA = groundAt(S.x, S.z, S.y); refreshButtons(); placeRig(); toast('🆘 幫你移回路上了', 1600);
}
function stuckCheck(dt, pedal, blocked) {
  if (S.rollover) { S.rollT = (S.rollT || 0) + dt; if (S.rollT > 3) rescue(); return; }
  S.rollT = 0;
  const push = pedal > 0.5 && S.engineOn && !S.handbrake && save.fuel > 0 && !blocked && Math.abs(S.v) < 0.45;
  S.stuckT = push ? (S.stuckT || 0) + dt : Math.max(0, (S.stuckT || 0) - dt * (Math.abs(S.v) > 1.5 ? 4 : 0.5));
  const show = S.stuckT > 1.6; if (show !== !!S.stuckShow) { S.stuckShow = show; unstickEl.classList.toggle('hidden', !show); }
  if (S.stuckT > 4) rescue();
}
// 倒車輔助：想要的折角（最多約 34 度）→ 前輪該轉多少
function reverseSteer(phi, sx) { const v = -2.2, want = -1.1 * (phi - sx * 0.6) + (v / LT) * Math.sin(phi); return clamp(Math.atan((L / v) * want), -0.6, 0.6); }
function drive(dt) {
  S.hint = '';
  if (S.rollover) { S.v = 0; S.thr = 0; S.hint = '翻車了！等一下會自動扶正'; stuckCheck(dt, 0, true); return; }
  // v25：車斗種類決定空車重量和重心高度；貨越重、重心越高
  const tons = cargoTons(), TR = TRAILER_PHYS[curTrailer()] || TRAILER_PHYS.box;
  const mass = 9000 + (S.coupled ? TR.empty * 1000 + tons * 1000 : 0); // v36：沒接拖車只有車頭的重量
  const cg = S.coupled ? TR.cg * (1 + tons / 70) : 0.8; // 1＝一般；越大越容易翻
  const surf = surfaceAt(S.x, S.z); S.lastSurface = surf;
  const wet = env.state.wet;
  const loadGrip = clamp(1 - tons * 0.0035, 0.88, 1);
  const tireT = save.truck.tires, wetMul = tireT === 'allweather' ? 0.9 : 0.78, dryMul = tireT === 'sport' ? 1.1 : 1;
  const snowMul = env.state.snow ? (tireT === 'allweather' ? 0.78 : 0.6) : 1; // 雪地很滑（全天候輪胎好一點）
  const grip = (surf === 'road' ? 1 : surf === 'gravel' ? 0.72 : 0.78) * (wet ? wetMul : 1) * snowMul * dryMul * loadGrip;
  const crr = surf === 'road' ? 0.008 : surf === 'gravel' ? 0.042 : 0.028;
  S.speedLimit = speedLimitAt(S.x, S.z, S.y);
  // 油門、煞車慢慢踩下去
  if (S.cruise && (input.down || S.handbrake || S.v < 5 || !S.engineOn)) { S.cruise = 0; toast('定速巡航：取消', 900); }
  const cruiseThr = S.cruise && !input.up ? clamp((S.cruise - S.v) * 0.6 + 0.25, 0, 1) : 0; // v40：定速巡航
  S.thr += ((input.up ? 1 : cruiseThr) - S.thr) * Math.min(1, dt * 4);
  const brkIn = input.down ? 1 : 0;
  if (brkIn && S.gear >= 0 && !S.revSel && !S.cruise) S.thr = 0; // v76：踩煞車油門馬上放掉（原本油門要慢慢收，會跟煞車互相抵消，感覺煞車很慢）
  const noFuel = save.fuel <= 0;
  const PF = perf(save.truck); // v59：渦輪、進排氣、冷卻、後輪的效果
  const power = (1 - save.damage * 0.45) * (noFuel || !S.engineOn ? 0 : 1); // v40：熄火沒有動力
  // 倒車：停住後按住煞車 0.3 秒
  if (!S.touchDrive && S.gear > 0 && Math.abs(S.v) < 0.3 && input.down && !input.up) { S.revHold += dt; if (S.revHold > 0.15) { S.gear = -1; Snd.shift(); } } else if (S.gear > 0) S.revHold = 0;
  if (S.gear < 0 && !S.revSel && input.up && Math.abs(S.v) < 0.3) { S.gear = 1; S.revHold = 0; Snd.shift(); }
  if (S.revSel && S.gear >= 0) { S.gear = -1; S.revHold = 0; }
  const rev = S.gear < 0, rs = rev && S.revSel; // v51：按了「倒車」鍵：油門＝往後、煞車＝煞車
  const accelPedal = rev && !rs ? brkIn : S.thr;
  const brakePedal = rev && !rs ? (input.up ? 1 : 0) : brkIn;
  const wrongWay = (rev && S.v > 0.2) || (S.gear > 0 && S.v < -0.2); S.wrongBrake = wrongWay && accelPedal > 0.05; // v55：檔位和車子走的方向相反：油門先當煞車
  // 轉速
  const neutral = S.gear === 0; // v40：手排的空檔 N
  const manualBox = save.settings.gearbox === 'manual', startG = S.grade > 0.04 ? (mass < 15000 ? 3 : 1) : mass < 15000 ? 4 : mass < 30000 ? 3 : 2; // v49：自排依重量、坡度決定起步檔
  const ratio = rev ? R_GEAR : neutral ? 0 : GEARS[S.gear - 1];
  const wheelRpm = (Math.abs(S.v) / RW) * 60 / (2 * Math.PI);
  let rpm = wheelRpm * ratio * FINAL;
  if (neutral) rpm = 600 + accelPedal * 1600; // 空檔踩油門只會空轉
  else if (rpm < 600 + accelPedal * 700 && (rev || S.gear <= (manualBox ? 2 : startG))) rpm = 600 + accelPedal * 700 * (1 - Math.min(1, rpm / 1300)) + rpm * 0.5; // 離合器半聯結
  if (wrongWay) rpm = 600 + accelPedal * 500;
  rpm = Math.max(600, rpm);
  if (!S.engineOn) rpm = S.crank > 0 ? 180 + Math.sin(S.time * 40) * 60 : 0; // 熄火（發動中＝起動馬達轉）
  S.rpm += (rpm - S.rpm) * Math.min(1, dt * 8);
  // 自動排檔
  if (S.shiftT > 0) S.shiftT -= dt;
  else if (!rev && save.settings.gearbox === 'manual') {
    if (Math.abs(S.v) < 0.5 && S.gear > 2 && accelPedal > 0) { S.gear = 1; Snd.shift(); } // 手排停下來忘記降檔：自動退到 1 檔（不會熄火）
    if (neutral && accelPedal > 0.3 && !S.hint) S.hint = '現在是空檔 N：按 Shift（＋）打進 1 檔';
  }
  else if (!rev && !wrongWay) {
    // v49：輕車可以跳檔（換完轉速還在有力的範圍就多跳一檔），換檔 0.2 秒；重車、上坡一檔一檔換
    const rpmIn = (g) => wheelRpm * GEARS[g - 1] * FINAL, keep = mass > 30000 || S.grade > 0.02 ? 1200 : 1010;
    const coast = S.retarder && !input.up && !S.cruise && S.v > 3; // 排氣煞車：保持高轉速才有煞車力（下坡控速）
    if (S.rpm > (coast ? 1750 : 1450 + S.thr * 250) && S.gear < GEARS.length) { let g = S.gear + 1; while (!coast && g < GEARS.length && g < S.gear + 3 && rpmIn(g + 1) >= keep) g++; S.gear = g; S.shiftT = 0.2; Snd.shift(); if (S.thr > 0.5) Snd.blowOff(); }
    else if (S.rpm < (coast ? 1100 : S.thr > 0.6 ? 900 : 800) && S.gear > startG && Math.abs(S.v) > 1) { let g = S.gear - 1; while (g > startG && g > S.gear - 3 && rpmIn(g) < 1050) g--; S.gear = g; S.shiftT = 0.2; Snd.shift(); }
    else if (Math.abs(S.v) < 1 && S.gear !== startG && S.gear > 0) S.gear = startG;
  }
  let F = 0;
  // v33：氣壓（踩煞車用掉、引擎轉著會補回來）；太低時彈簧煞車會自己煞住
  // 每踩一次煞車用掉一些氣（踩住不放不會一直漏），一直連續點煞車才會不夠
  if (!save.settings.air) S.air = 1; // v51：氣壓煞車預設關（設定可開）；之前踩住煞車會一直漏氣是程式錯誤
  else S.air = clamp(S.air - Math.max(0, brakePedal - (S.prevBrk || 0)) * 0.07 + (S.engineOn ? dt * 0.03 * PF.air * Math.min(1.4, S.rpm / 1300) : 0), 0, 1); // 熄火時打氣機不會補氣
  S.prevBrk = brakePedal;
  const springBrake = S.air < 0.18;
  if (S.handbrake && accelPedal > 0.3) S.hint = '🅿 手煞車還拉著！按空白鍵（平板按 🅿）放開';
  else if (springBrake) S.hint = '⚠️ 氣壓太低，煞車自己鎖住了：停著等氣壓回來';
  else if (save.settings.gearbox === 'manual' && !rev && S.rpm > 1950 && accelPedal > 0.3 && S.gear < GEARS.length) S.hint = '轉速太高了，按 Shift（＋）升檔';
  else if (save.settings.gearbox === 'manual' && !rev && S.rpm < 800 && accelPedal > 0.3 && S.gear > 1 && Math.abs(S.v) > 0.5) S.hint = '轉速太低沒力氣，按 Ctrl（－）降檔';
  if (S.shiftT <= 0 && accelPedal > 0 && !S.handbrake && !springBrake && !wrongWay) {
    F = accelPedal * PULL * torque(S.rpm) * (1 + save.company.engineLevel * 0.08) * (ENGINE_MUL[save.truck.engine] || 1) * PF.power * ratio * FINAL * EFF / RW * power;
    F = Math.min(F, 5.4 * mass * grip); // 抓地力上限
    if (!rev && S.v > VMAX + save.company.engineLevel * 0.7) F = 0;
    if (rev && S.v < (S.coupled ? -6 : -8)) F = 0; // v72：倒車加快（拖車約 22、空車約 29 公里）
    if (rev) F = -F;
  }
  const dir = Math.sign(S.v);
  const resist = crr * mass * 9.81 + 3.3 * S.v * S.v + (accelPedal < 0.05 ? 0.035 * mass * Math.min(1, Math.abs(S.v)) : 0);
  let a = F / mass - dir * resist / mass - 9.81 * S.grade; // 上坡變慢、下坡變快
  // 排氣煞車：放開油門時在中高轉速幫忙減速（重車更明顯），下坡用它控速
  if (S.retarder && S.engineOn && !neutral && !rev && accelPedal < 0.05 && S.v > 3) a -= Math.min(1.4, 0.35 + S.rpm / 2400) * (0.6 + 0.4 * Math.min(1, tons / 20));
  // v61：超速、闖紅燈都不提醒也不罰，只有最高速上限
  if (!rev && S.v > VMAX + save.company.engineLevel * 0.7 + 0.3) a -= (S.v - (VMAX + save.company.engineLevel * 0.7)) * 1.5;
  if (rev && S.v < -8.5) a += (-8.5 - S.v) * 1.5; // 倒車下坡也不會越倒越快
  // 煞車：重車煞車距離比較長
  const ceramic = save.truck.brakes === 'ceramic';
  const fade = 1 - clamp((S.brakeTemp - (ceramic ? 0.7 : 0.45)) * 0.62, 0, 0.38);
  // v76：甩尾：時速 30 以上重踩煞車又打方向，車尾會滑出去；放開煞車、方向回正就收回來（接拖車時甩得比較小）
  const steerMax = Math.min(0.6 / (1 + Math.abs(S.v) * 0.07), Math.atan(11 * L / Math.max(1, S.v * S.v))); // 這個車速方向盤最多能打多少
  const driftOn = !rev && S.v > 11 && Math.abs(S.steer) > Math.max(0.05, steerMax * 0.65) && brakePedal > 0.5 && !S.rollover; // 要方向打很多才會甩（一般彎道煞車不會）
  S.drift = clamp((S.drift || 0) + (driftOn ? dt * 6 : -dt * (brakePedal > 0 ? 1.6 : 3.5)), 0, 1); // v83：甩尾反應變快（約 0.17 秒甩滿、放開收得也快）
  let brakeDecel = brakePedal * (ceramic ? 9.6 : 8.6) * grip * (1 - tons / 65) * fade * (1 - 0.6 * S.drift); // 重車煞車距離長：滿載大約是空車的 1.6 倍；v76 煞車力加大；甩尾時輪胎在滑、減速比較少
  if (wrongWay) brakeDecel = Math.max(brakeDecel, accelPedal * 4.6 * grip * (1 - tons / 65));
  if (S.handbrake || springBrake) brakeDecel = Math.max(brakeDecel, 4.5 * grip); // 手煞車／彈簧煞車
  S.v += a * dt;
  if (brakeDecel > 0) { const dv = brakeDecel * dt; S.v = Math.abs(S.v) <= dv ? 0 : S.v - Math.sign(S.v) * dv; }
  // 長時間重煞車會累積煞車溫度；放開煞車後逐漸冷卻，熱衰退會降低制動力。
  S.brakeTemp = clamp(S.brakeTemp + (brakePedal * (Math.abs(S.v) / 34) * 0.22 * (0.7 + mass / 60000) - 0.035) * dt, 0, 1); // 越重越容易熱
  if (S.brakeTemp > 0.6 && brakePedal > 0) S.hint = S.retarder ? '🔥 煞車太燙了！放開煞車讓它涼一下' : '🔥 煞車太燙了！打開「排氣煞車」下坡比較不用踩煞車';
  if (Math.abs(S.v) < 0.05 && accelPedal < 0.05) S.v = 0;
  // 氣壓煞車「嘶」：剛停下來
  const stopped = Math.abs(S.v) < 0.05;
  if (stopped && !S.wasStopped && brakePedal > 0) Snd.airBrake();
  S.wasStopped = stopped;

  // 轉向：方向盤慢慢轉，車速越快能轉的角度越小
  const stickOn = S.stick !== 0 && S.stick !== undefined, sx = stickOn ? -Math.sign(S.stick) * Math.pow(Math.abs(S.stick), 1.35) : (input.left ? 1 : 0) - (input.right ? 1 : 0); // v53：搖桿推多少轉多少（中間比較細）
  let target = sx * Math.min(0.6 / (1 + Math.abs(S.v) * 0.07), Math.atan(11 * L / Math.max(1, S.v * S.v))); // v61：高速時方向盤不會一下打太多
  // v54：倒車輔助：方向推哪邊、拖車尾就往哪邊走；放開就自動拉直（倒聯結車本來會自己越折越彎，折到底就拉不回來）
  const assist = rev && S.coupled && S.v < 0.3 && save.settings.revAssist !== false; S.revAssistOn = assist;
  if (assist) target = reverseSteer(wrapAngle(S.heading - S.trailerHeading), sx);
  const sk = { low: 0.7, normal: 1, high: 1.4 }[save.settings.steer] || 1; // v38：方向盤靈敏度
  const rate = assist ? 2.6 : (target === 0 ? 1.8 : stickOn ? 2.2 : 1.1) * sk;
  S.steer += clamp(target - S.steer, -rate * dt, rate * dt);

  const px = S.x, pz = S.z, ph = S.heading, pth = S.trailerHeading;
  // 輪胎抓地力有上限：太快轉太急會推頭打滑（下雨、碎石路、載重時更早打滑）
  let yawRate = (S.v / L) * Math.tan(S.steer) * grip;
  const latMax = 7.5 * grip * (S.coupled ? 1 - Math.min(0.18, tons / 160) : 1.05); // 公尺/秒²；v40：拖車重壓在第五輪，前輪抓地比例變少（重載容易推頭）
  const latNow = Math.abs(yawRate * S.v);
  S.slip = latNow > latMax ? Math.min(1, (latNow - latMax) / latMax) : Math.max(0, S.slip - dt * 2);
  if (latNow > latMax && Math.abs(S.v) > 1) yawRate *= latMax / latNow;
  if (S.slip > 0.15 && !S.hint) S.hint = wet ? '🌧 路滑打滑了！慢一點再轉' : '輪胎打滑了！慢一點再轉';
  S.yawRate = yawRate; // 翻車、側傾用沒有甩尾的部分（甩尾不會害車子翻）
  if (S.v === 0) { S.drift = 0; S.beta = 0; } // 停下來、回廠、脫困後不要殘留
  const dk = S.drift * (S.coupled ? 0.55 : 1) * Math.min(1, Math.max(0, S.v) / 14);
  if (dk > 0) { yawRate += Math.sign(S.steer || S.beta || 1) * dk * 0.75; S.v = Math.max(0, S.v - dk * 1.2 * dt); }
  S.beta = (S.beta || 0) + ((dk > 0.02 ? Math.sign(S.steer || S.beta || 1) * 0.45 * dk : 0) - (S.beta || 0)) * Math.min(1, dt * 8); // 車頭跟實際行進方向的夾角（v83 跟得更快）
  if (S.drift > 0.25 && !S.hint) S.hint = S.coupled ? '🔥 甩尾中！拖車會跟著甩，放開煞車、方向回正就收回來' : '🔥 甩尾中！放開煞車、方向回正就收回來';
  S.heading += yawRate * dt;
  S.x += Math.sin(S.heading - S.beta) * S.v * dt; S.z += Math.cos(S.heading - S.beta) * S.v * dt;
  if (S.coupled) S.trailerHeading += (S.v / LT) * Math.sin(S.heading - S.trailerHeading) * dt; else S.trailerHeading = S.heading;
  // 折刀（拖車甩尾）：濕地或打滑時重踩煞車又在轉彎，拖車會往外甩
  const relJ = wrapAngle(S.heading - S.trailerHeading);
  if (S.coupled && brakePedal > 0.6 && Math.abs(S.v) > 11 && grip < 0.9 && Math.abs(S.steer) > Math.min(0.08, 22 / (S.v * S.v))) {
    S.jackT += dt; S.trailerHeading -= Math.sign(relJ || S.steer) * 0.5 * Math.min(1, S.jackT) * dt;
    if (S.jackT > 0.6 && !S.hint) S.hint = '⚠️ 拖車快甩尾了！放開煞車、把方向盤回正';
  } else S.jackT = Math.max(0, S.jackT - dt * 2);
  // v40：拖車自己的側傾（跟著拖車的轉彎離心力，載越重越傾）
  { const tyr = wrapAngle(S.trailerHeading - pth) / Math.max(dt, 1e-3), aT = S.coupled ? tyr * S.v : 0, tT = clamp(aT * 0.02 * (1 + tons / 30) * (save.truck.suspension === 'air' ? 0.7 : 1), -0.12, 0.12);
    S.trollV += ((tT - S.troll) * 40 - S.trollV * 7) * dt; S.troll += S.trollV * dt; }
  const rel = wrapAngle(S.heading - S.trailerHeading);
  if (Math.abs(rel) > 1.35) S.trailerHeading = S.heading - Math.sign(rel) * 1.35;
  if (rev && Math.abs(rel) > 0.95 && !S.hint) S.hint = assist ? '↩ 拖車折太彎了：放開方向，會自動拉直' : '↩ 拖車折太彎了：先往前開一點拉直再倒';

  if (underDeck(S.x, S.z, S.heading, S.trailerHeading) && !underDeck(px, pz, ph, pth)) { S.x = px; S.z = pz; S.heading = ph; S.trailerHeading = pth; S.v *= -0.2; } // 本來就卡在裡面的（舊存檔）放它出來
  collide(px, pz, ph, pth, dt);
  stuckCheck(dt, accelPedal, springBrake || wrongWay || neutral || S.canCouple);
  // 路面高度、坡度
  {
    const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
    const y0 = S.y;
    S.y = groundAt(S.x, S.z, y0);
    S.grade = (groundAt(S.x + fx * L, S.z + fz * L, S.y, 1.5) - S.y) / L;
    S.yA = S.coupled ? clamp(groundAt(S.x - Math.sin(S.trailerHeading) * LT, S.z - Math.cos(S.trailerHeading) * LT, S.y, 1.8), S.y - 1.8, S.y + 1.8) : S.y; // 拖車尾巴超出橋面時不要往下栽
    S.tunNear = nearTunnel(S.x, S.z); S.tunCam = nearTunnel(S.x, S.z, 60); // 鏡頭早一點換成隧道角度
    tollCheck(S.x + fx * 4, S.z + fz * 4, fx, fz);
  }
  // v36：倒車連接拖車的提示
  if (!S.coupled && S.parked) {
    const fwx = S.x + Math.sin(S.heading) * 0.15, fwz = S.z + Math.cos(S.heading) * 0.15;
    const dP = Math.hypot(fwx - S.parked.x, fwz - S.parked.z), ang = Math.abs(wrapAngle(S.heading - S.parked.h));
    S.canCouple = dP < 4 && ang < 0.8 && Math.abs(S.v) < 1.5 && !!(S.mission && S.mission.stage === 'pickup');
    if (S.mission && S.mission.stage === 'pickup' && dP < 45 && !S.hint) S.hint = S.canCouple ? '🔗 對準了！按 F（平板按 🔗）連接拖車' : dP < 16 ? `車頭對齊拖車方向，慢慢倒車到拖車前面下方（還差 ${dP.toFixed(1)} 公尺）` : '拖車在前面的裝貨區：開過去，車頭跟拖車同方向再倒車';
  } else S.canCouple = false;
  const dist = Math.abs(S.v) * dt;
  S.travelled += dist; S.wheelAngle += (S.v * dt) / RW;
  save.odo = (save.odo || 0) + Math.abs(dist);
  // 車身側傾、點頭（彈簧＋阻尼）
  const aLat = (S.yawRate || 0) * S.v; // 實際的側向力（打滑時輪胎抓不住，力量有上限：空車會滑、不會翻）
  const aLong = (S.v - S.lastV) / Math.max(dt, 1e-3); S.lastV = S.v;
  // 翻車：轉彎太快（載越重越容易）先提醒，持續太快才會翻；車身只微微側傾
  const risk = Math.abs(aLat) * (1 + tons / 40) * cg;
  S.tipT = risk > 14 ? (S.tipT || 0) + dt : Math.max(0, (S.tipT || 0) - dt * 2);
  if (risk > 10) S.hint = '轉彎太快了，慢一點，小心翻車！';
  const airSus = save.truck.suspension === 'air';
  const rollT = clamp(aLat * (airSus ? 0.011 : 0.016) * (1 + tons / 40), -0.1, 0.1) * (1 + S.tipT * 2), pitchT = clamp(-aLong * (airSus ? 0.005 : 0.008), -0.05, 0.05);
  S.rollV += ((rollT - S.roll) * 70 - S.rollV * 9) * dt; S.roll += S.rollV * dt;
  if (S.tipT > 0.7 && !S.rollover) { S.rollover = true; S.tipSide = Math.sign(aLat) || 1; S.v = 0; S.rolloverWarned = true; Snd.thud(1); S.shake = 1.2; toast('⚠️ 轉太快翻車了！馬上幫你扶正', 2600); }
  S.pitchV += ((pitchT - S.pitch) * 70 - S.pitchV * 9) * dt; S.pitch += S.pitchV * dt;
  const amp = surf === 'road' ? 0.018 : surf === 'gravel' ? 0.075 : 0.055;
  const roughness = Math.min(1.8, Math.abs(S.v) / 12);
  S.bump = Math.sin(S.travelled * 1.9) * Math.sin(S.travelled * 0.71) * amp * roughness;
  // N：底盤懸吊以彈簧／阻尼回應路面起伏，車速越快、碎石路越顛簸。
  const suspensionTarget = S.bump * (surf === 'road' ? 0.65 : 1.15) * (airSus ? 0.45 : 1);
  S.suspensionV += ((suspensionTarget - S.suspension) * 34 - S.suspensionV * 8.5) * dt;
  S.suspension += S.suspensionV * dt;
  // 油、水溫、髒污
  if (S.engineOn) save.fuel = clamp(save.fuel - (0.00012 + S.thr * (S.rpm / 2100) * 0.0011) * (1 - save.company.fuelLevel * 0.1) * PF.fuel * dt, 0, 1);
  S.temp += ((0.5 + PF.temp + S.thr * 0.3 * (S.rpm / 2100)) - S.temp) * dt * 0.05;
  save.dirt = clamp(save.dirt + dist * (surf === 'road' ? 0.000015 : 0.00015) * (wet ? 3 : 1), 0, 1);
  if (Math.abs(save.dirt - S.dirtDrawn) > 0.06) { S.dirtDrawn = save.dirt; rig.redrawDirt(save.dirt); }
  if (noFuel && !S.noFuelWarned) { S.noFuelWarned = true; toast('⛽ 沒油了！開到加油站，或按 🔄 回改裝廠加油', 4000); }
  if (!noFuel) S.noFuelWarned = false;
  // v42：停在自己的車庫：半價加油、修車
  if (stopped && (save.garages || []).length) for (const gi of save.garages) {
    const D = DEPOTS[gi]; if (Math.hypot(S.x - D.x, S.z - D.z) > 14) continue;
    if (save.fuel < 0.999) { const add = Math.min(1 - save.fuel, dt * 0.1); save.fuel += add; S.fuelCoinAcc += add * 30; if (S.fuelCoinAcc >= 1 && save.coins > 0) { money(-1, '加油', '自家車庫'); S.fuelCoinAcc -= 1; } }
    if (save.damage > 0.001) { save.damage = Math.max(0, save.damage - dt * 0.05); S.repairAcc = (S.repairAcc || 0) + dt * 2; if (S.repairAcc >= 1 && save.coins > 0) { money(-1, '維修', '自家車庫'); S.repairAcc -= 1; } }
    if ((save.fuel < 0.999 || save.damage > 0.001) && !S.hint) S.hint = `🏠 自家車庫：半價加油修車中… 油 ${Math.round(save.fuel * 100)}%　車損 ${Math.round(save.damage * 100)}%`;
    break;
  }
  // 加油站
  if (Math.hypot(S.x + Math.sin(S.heading) * 2 - GAS.x, S.z + Math.cos(S.heading) * 2 - GAS.z) < 10 && stopped && save.fuel < 0.999) {
    const add = Math.min(1 - save.fuel, dt * 0.08); save.fuel += add; S.fuelCoinAcc += add * 60;
    if (S.fuelCoinAcc >= 1 && save.coins > 0) { money(-1, '加油', '加油站'); S.fuelCoinAcc -= 1; }
    S.hint = `加油中… ${Math.round(save.fuel * 100)}%`;
  }
  restService(dt, stopped);
  if (wet && Math.abs(S.v) > 16 && !S.hint) S.hint = '🌧 下雨路滑：煞車距離變長，跟前車保持距離';
  if (env.state.snow && Math.abs(S.v) > 12 && !S.hint) S.hint = '❄️ 雪地很滑：慢慢開、提早煞車';
  redLightCheck();
  // 方向燈自動回正
  if ((S.ind === 'L' || S.ind === 'R') && Math.abs(S.steer) > 0.25) S.indArmed = true;
  if (S.indArmed && Math.abs(S.steer) < 0.05) { S.ind = null; S.indArmed = false; refreshButtons(); }
  Snd.update({ rpm: S.rpm, throttle: accelPedal, speed: S.v, surface: surf, rain: wet, running: !noFuel && S.engineOn, inside: S.cam === 2, skid: S.drift || 0, retard: S.retarder, storm: env.state.weather === 'storm' || env.state.weather === 'heavy' });
}

// 紅綠燈：前面紅燈會提醒（v61：闖紅燈不罰錢）
function redLightCheck() {
  if (!inCity(S.x, S.z) || S.y > 2.5) return;
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading), axis = Math.abs(fx) > Math.abs(fz) ? 'x' : 'z';
  const along = axis === 'x' ? S.x : S.z, cross = axis === 'x' ? S.z : S.x, d = (axis === 'x' ? fx : fz) > 0 ? 1 : -1;
  const line = ROADS.find((r) => Math.abs(cross - r) < 8);
  if (line === undefined) return;
  // 前面最近的有燈路口
  let next = null;
  for (const r of ROADS) { const ds = (r - along) * d; if (ds > -8 && ds < 60 && (next === null || ds < (next - along) * d)) next = r; }
  if (next === null) return;
  const cx = axis === 'x' ? next : line, cz = axis === 'x' ? line : next;
  if (!hasLight(cx, cz)) return;
  const ds = (next - along) * d, st = lightState(S.time, axis);
  if (st === 'r' && ds > 8 && ds < 45 && !S.hint && Math.abs(S.v) > 1) S.hint = '🚦 前面紅燈，請停在路口前';
}

// 收費站：車頭經過收費亭扣過路費；太快會提醒減速
const TOLL = 15, TOLL_ETC = 10; // ETC 打折
function tollCheck(px, pz, fx, fz) {
  if (inCity(px, pz)) { S.tollSide = null; S.tollPaid = false; return; }
  const q = hwProject(px, pz);
  if (q.s < 0 || q.s > 200 || Math.abs(q.o) > 23) { S.tollSide = null; S.tollPaid = false; return; }
  if (q.s > 110) { S.tollSide = null; S.tollPaid = false; } // 110～200 只提醒，不算收費
  const side = Math.sign(q.s - TOLL_S) || 1;
  if (S.tollSide && side !== S.tollSide && !S.tollPaid) { // 一次進出收費站只收一次（撞到柵欄退回來不會再扣）
    S.tollPaid = true;
    const etc = isEtcLane(q.o), fee = etc ? TOLL_ETC : TOLL;
    if (save.coins >= fee) { money(-fee, '過路費', etc ? 'ETC' : '現金車道'); persist(); updateCoins(); Snd.coin(); toast(etc ? `📡 ETC 嗶！過路費 −${fee} 金幣` : `🛣️ 現金過路費 −${fee} 金幣`, 1600); }
    else toast('🛣️ 金幣不夠，這次先免費通過', 1600);
  }
  S.tollSide = side;
  const p = HW_PTS[q.i], along = Math.sign((fx * p.fx + fz * p.fz) * S.v);
  const ahead = (TOLL_S - q.s) * along;
  if (ahead > 2 && ahead < Math.max(50, Math.abs(S.v) * 3.2)) {
    if (isEtcLane(q.o)) { if (!S.hint && Math.abs(S.v) > 8) S.hint = 'ETC 車道：不用減速，直接開過去'; }
    else if (Math.abs(S.v) > 16.8) S.hint = '現金車道：減速到 60 以下柵欄才會開（靠中間的紫色 ETC 車道不用減速）';
  }
}
// 國道休息站：停在加油區加油、停在維修區修車
function restService(dt, stopped) {
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
  if (!nearRest(S.x, S.z)) return;
  const zone = restZoneAt(S.x + fx * 2, S.z + fz * 2);
  if (!zone) { if (!S.hint && Math.abs(S.v) < 12) S.hint = '休息站：右邊加油區停車加油、左邊維修區停車修車'; return; }
  if (!stopped) { S.hint = zone === 'fuel' ? '停下來就會加油' : '停下來就會修車'; return; }
  if (zone === 'fuel') {
    if (save.fuel >= 0.999) { S.hint = '油是滿的 ⛽'; return; }
    const add = Math.min(1 - save.fuel, dt * 0.1); save.fuel += add; S.fuelCoinAcc += add * 60;
    if (S.fuelCoinAcc >= 1 && save.coins > 0) { money(-1, '加油', '加油站'); S.fuelCoinAcc -= 1; }
    S.hint = `加油中… ${Math.round(save.fuel * 100)}%`;
  } else {
    if (save.damage <= 0.001) { S.hint = '車子沒有壞 🔧'; return; }
    const fix = Math.min(save.damage, dt * 0.08);
    S.repairAcc = (S.repairAcc || 0) + fix * 250;
    if (S.repairAcc >= 1) { if (save.coins <= 0) { S.hint = '金幣不夠，沒辦法修理'; return; } money(-1, '維修', '休息站維修'); S.repairAcc -= 1; updateCoins(); }
    save.damage -= fix;
    S.hint = `修理中… 車損 ${Math.round(save.damage * 100)}%`;
    if (save.damage <= 0.001) { save.damage = 0; persist(); toast('🔧 修好了！'); }
  }
}

// ================= 鏡頭 =================
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false;
const camBase = new THREE.Vector3(), _hwc = new THREE.Vector3(); let camClip = 1, camKind = '';
// v39：鏡頭防穿牆：從看的點往鏡頭走，碰到建築就停在建築前面；也不鑽到地面下
const _decks = [], _cv = new THREE.Vector3(), _pv = new THREE.Vector3(); let camBoxes = null;
function camAntiClip(look, want, dt) {
  if (!camBoxes) camBoxes = boxes.filter((b) => b.top === undefined && (b.maxx - b.minx) * (b.maxz - b.minz) > 30); // 只看建築（路燈、樹這種小東西不擋鏡頭）
  const N = 14, pv = _pv.set(S.x, S.y + 2.6, S.z); let lastOk = 0; // v72：從車子往鏡頭找（不是從前面看的點），車頭頂到房子時鏡頭才不會被拉進車裡
  for (let i = 1; i <= N; i++) {
    const t = i / N; _cv.lerpVectors(pv, want, t);
    let hit = false;
    if (_cv.y < 30) for (const b of camBoxes) {
      if (_cv.x > b.minx - 0.6 && _cv.x < b.maxx + 0.6 && _cv.z > b.minz - 0.6 && _cv.z < b.maxz + 0.6) { hit = true; break; }
    }
    if (hit) break; lastOk = t;
  }
  // v72：遇到牆馬上拉近，離開後慢慢放遠（不會一跳一跳）
  const lim = lastOk < 1 ? Math.max(0.3, lastOk) : 1; camClip = lim < camClip ? lim + (camClip - lim) * Math.exp(-dt * 18) : Math.min(lim, camClip + dt * 0.7);
  if (camClip < 0.999) { want.lerpVectors(pv, want, camClip); if (S.cam !== 4) want.y = Math.max(want.y, S.y + 4 + (1 - camClip) * 9); } // 拉近時抬高，從上面看車
  // v62：在橋底下時鏡頭也留在橋底下，不會被橋面擋住
  if (S.mode === 'drive' && inCity(S.x, S.z)) for (let i = 1; i <= 6; i++) {
    const t = i / 6; _cv.lerpVectors(look, want, t);
    for (const k of structHeights(_cv.x, _cv.z, _decks)) if (k.y > S.y + 4.5 && _cv.y > k.y - 1.5) want.y = Math.min(want.y, look.y + (k.y - 1.5 - look.y) / t);
  }
  if (!S.tunCam) want.y = Math.max(want.y, surfaceY(want.x, want.z) + 1.2);
}
function updateCamera(dt) {
  if(S.followFleetId){
    const target=traffic.fleetObject(S.followFleetId);
    if(!target || !target.visible){S.followFleetId=null;}
    else {const h=target.rotation.y, fx=Math.sin(h), fz=Math.cos(h);const want=new THREE.Vector3(target.position.x-fx*20,target.position.y+8,target.position.z-fz*20);const look=new THREE.Vector3(target.position.x+fx*7,target.position.y+2.4,target.position.z+fz*7);camPos.lerp(want,Math.min(1,dt*3.5));camLook.lerp(look,Math.min(1,dt*4));camera.position.copy(camPos);camera.lookAt(camLook);return;}
  }
  if (!showing()) { // v53：直立手機下半部是儀表和踏板，畫面整個往上移
    const W = window.innerWidth, H = window.innerHeight, sh = S.mode === 'drive' && H > W && document.body.classList.contains('touch') ? Math.round(H * (S.cam === 2 ? 0.16 : 0.13)) : 0;
    if (sh) { if (!camera.view || !camera.view.enabled || camera.view.offsetY !== sh || camera.view.fullWidth !== W) camera.setViewOffset(W, H, 0, sh, W, H); } else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  }
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
  const want = new THREE.Vector3(), look = new THREE.Vector3();
  if (!insp.on) rig.windshield.forEach((w) => (w.visible = !(S.mode === 'drive' && S.cam === 2)));
  if (inGarage()) {
    const f = S.gFocus || SHOWROOM_FOCI.overview;
    const whole = f.x === 0 && f.z === 0 && f.y === 2.4, phoneG = window.innerHeight < 620 && window.innerWidth > window.innerHeight;
    const tx = SHOWROOM.x + f.x, tz = SHOWROOM.z + 5 + f.z - (whole && phoneG ? 3.2 : 0), y = SHOWROOM.y; // 手機整車視角：對準車頭和拖車中間
    const R = insp.on ? S.gRadius : clamp(S.gRadius + (S.gTab === 'trailer' ? 1.5 : 0), 5.8, 21);
    if (S.gAutoRotate && !S.gDrag) S.gAng += dt * 0.105;
    want.set(tx + Math.sin(S.gAng) * R, y + S.gHeight, tz + Math.cos(S.gAng) * R);
    if (insp.on) want.set(tx + Math.sin(S.gAng) * Math.cos(S.gPitch) * R, y + f.y + Math.sin(S.gPitch) * R, tz + Math.cos(S.gAng) * Math.cos(S.gPitch) * R); // v59：檢修＝真的環繞鏡頭，可以從下面看
    want.x = clamp(want.x, SHOWROOM.x - 19, SHOWROOM.x + 19); want.z = clamp(want.z, SHOWROOM.z - 24, SHOWROOM.z + 25);
    look.set(tx, y + f.y, tz);
    // v51：右邊被選單蓋住多少，鏡頭就往右移多少、退後多少，整台車才看得到
    const gp = $('#garage').getBoundingClientRect(), side = gp.height > window.innerHeight * 0.7, cover = side ? gp.width / window.innerWidth : 0, coverY = side ? 0 : gp.height / window.innerHeight;
    const dirV = new THREE.Vector3().subVectors(want, look), dist0 = dirV.length(), hw = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, need = (whole ? (phoneG ? 11.5 : 5.2) : 3.4) / Math.max(0.2, hw * (1 - cover)), k2 = insp.on ? 1 : clamp(need / dist0, 1, Math.max(1, (phoneG ? 22 : 16) / dist0));
    want.copy(look).addScaledVector(dirV, k2);
    if (phoneG) { want.x = clamp(want.x, SHOWROOM.x - 16.2, SHOWROOM.x + 16.2); want.z = clamp(want.z, SHOWROOM.z - 23, SHOWROOM.z + 23); } // 不要退到牆外面
    const dd = dist0 * k2, up = -Math.tan((camera.fov * Math.PI) / 360) * dd * coverY * 0.8, gw = window.innerWidth, gh2 = window.innerHeight;
    if (cover) camera.setViewOffset(gw, gh2, gw * cover / 2, 0, gw, gh2); else if (camera.view && camera.view.enabled) camera.clearViewOffset(); // 選單蓋住右邊：整個畫面往左平移
    want.y += up; look.y += up; want.y = Math.max(want.y, SHOWROOM.y + (insp.on ? 0.12 : 0.6));
  } else if (S.mode === 'title') {
    // v59：展示間，卡車在正中央，可以拖曳轉、滾輪縮放；左邊選單、右邊資料不擋車
    const tall = window.innerWidth < window.innerHeight, W = window.innerWidth, H = window.innerHeight;
    if (!S.gDrag) S.tAng += dt * 0.07;
    const hw = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, vis = tall ? 1 : Math.max(0.34, 1 - 2 * Math.min(0.31, (W < 900 ? 250 : 320) / W)), R = clamp(4.3 / Math.max(0.16, hw * vis), 8.5, 17) * S.tZoom, cz = SHOWROOM.z + 5 + 3.1;
    want.set(SHOWROOM.x + Math.sin(S.tAng) * Math.cos(S.tPitch) * R, SHOWROOM.y + 1.7 + Math.sin(S.tPitch) * R, cz + Math.cos(S.tAng) * Math.cos(S.tPitch) * R);
    want.x = clamp(want.x, SHOWROOM.x - 16, SHOWROOM.x + 16); want.z = clamp(want.z, SHOWROOM.z - 23, SHOWROOM.z + 23); want.y = Math.max(want.y, SHOWROOM.y + 0.5);
    look.set(SHOWROOM.x, SHOWROOM.y + 1.7, cz);
    const sh = tall ? Math.round(H * 0.24) : 0; if (sh) camera.setViewOffset(W, H, 0, sh, W, H); else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  } else if (S.cam === 2) {
    rig.cab.updateMatrixWorld(true);
    const bob = S.mode === 'drive' ? Math.sin(S.travelled * 1.3) * 0.006 * Math.min(1, Math.abs(S.v) / 10) + (S.engineOn ? Math.sin(S.time * 55) * 0.0012 * Math.max(0.3, 1 - Math.abs(S.v) / 8) : 0) : 0;
    rig.cabInner.localToWorld(want.copy(rig.camLocal).add(tmpV.set(-S.roll * 0.35, S.bump * 0.6 + S.suspension * 0.5 + bob, -S.pitch * 0.4))); // v45：頭部跟著顛簸、側傾、點頭微動
    const q = new THREE.Quaternion(); rig.cab.getWorldQuaternion(q);
    const yaw = S.camYawT > 0 ? S.camYaw : 0;
    if (S.camYawT <= 0 && !S.gDrag) S.camPitch *= Math.max(0, 1 - dt * 2); // 放開滑鼠後慢慢回正
    look.set(Math.sin(yaw) * 10, (rig.realModel ? -2.3 : -0.45) + Math.tan(S.camPitch) * 10, Math.cos(yaw) * 10).applyQuaternion(q).add(want); // 寫實駕駛室：視線往下一點看得到儀表板
    if (S.shake > 0 && save.settings.shake !== false) want.add(tmpV.set((Math.random() - 0.5) * S.shake * 0.25, (Math.random() - 0.5) * S.shake * 0.25, 0));
    camPos.copy(want); camLook.copy(look);
    camera.position.copy(want); camera.lookAt(look); return;
  } else if ((S.cam === 4 || S.cam === 5 || S.cam === 6) && !S.tunCam) {
    // v39：車頭、側面、自由鏡頭
    const rx = -fz, rz = fx, mid = 0.5 * (S.coupled ? 1 : 0); // 右邊方向；有拖車時看整台車的中間
    const cx = S.x - Math.sin(S.trailerHeading) * 5 * mid, cz = S.z - Math.cos(S.trailerHeading) * 5 * mid;
    if (S.cam === 4) { want.set(S.x + fx * 13 * S.camDist + rx * 2.5, S.y + 3.2 * S.camH, S.z + fz * 13 * S.camDist + rz * 2.5); look.set(S.x + fx * 2, S.y + 2.2, S.z + fz * 2); }
    else if (S.cam === 5) { want.set(cx + rx * 14 * S.camDist, S.y + 3.0 * S.camH, cz + rz * 14 * S.camDist); look.set(cx, S.y + 2.0, cz); }
    else { const R = 20 * S.camDist; want.set(cx + Math.sin(S.freeYaw) * Math.cos(S.freePitch) * R, S.y + 2 + Math.sin(S.freePitch) * R, cz + Math.cos(S.freeYaw) * Math.cos(S.freePitch) * R); look.set(cx, S.y + 2.2, cz); }
  } else if (S.cam === 3 && !S.tunCam) {
    const d = S.cine ? Math.hypot(S.cine.x - S.x, S.cine.z - S.z) : 999;
    if (!S.cine || d > 70) { const side = Math.random() < 0.5 ? 1 : -1, cx = S.x + fx * 45 + fz * 9 * side, cz = S.z + fz * 45 - fx * 9 * side; S.cine = new THREE.Vector3(cx, surfaceY(cx, cz) + 2.2, cz); }
    want.copy(S.cine); look.set(S.x - Math.sin(S.trailerHeading) * 4, S.y + 2.5, S.z - Math.cos(S.trailerHeading) * 4);
    camPos.copy(want); camLook.lerp(look, Math.min(1, dt * 5)); camera.position.copy(camPos); camera.lookAt(camLook); return;
  } else {
    // v72：車尾追蹤：鏡頭固定在車子後面跟著一起轉（不會慢半拍），角度、距離都慢慢變
    const K = (r) => 1 - Math.exp(-dt * r), C = S.chase || (S.chase = { yaw: S.heading, back: 19, up: 8.5, ahead: 7, ly: 0.9, y: S.y, tun: 0 });
    if (!camInit || Math.abs(C.y - S.y) > 8 || S.time - (C.t || 0) > 0.4) Object.assign(C, { yaw: S.heading, y: S.y, tun: S.tunCam ? 1 : 0 });
    if (S.camYawT > 0) { S.camYawT -= dt; if (S.camYawT < 1) S.camYaw *= Math.max(0, 1 - dt * 5); if (S.camYawT <= 0) S.camYaw = 0; } // 手指按著不會彈回；放開後慢慢轉正
    C.t = S.time;
    const rel = wrapAngle(S.heading - S.trailerHeading), revCam = S.gear < 0 && S.v < 1.5 && S.cam === 0 && S.camYawT <= 0; // v54：倒車時鏡頭升高，對準車尾，看得到後面的地
    const cd = S.camDist * (window.innerHeight > window.innerWidth ? 1.3 : 1), ch = Math.pow(cd, 0.8) * S.camH, far = S.cam === 1; // 直立手機退遠一點，看得到整台車
    const T = revCam ? { yaw: S.coupled ? S.trailerHeading : S.heading, back: (S.coupled ? 36 : 22) * cd, up: (S.coupled ? 16 : 10) * ch, ahead: S.coupled ? -17 : -8, ly: 0 }
      : { yaw: S.heading - rel * 0.3 + clamp((S.yawRate || 0) * 0.3, -0.22, 0.22), back: ((far ? 42 : S.coupled ? 20 : 15) + clamp(S.v * 0.05, 0, 2)) * cd, up: (far ? 30 : S.coupled ? 8.5 : 6.2) * ch, ahead: 7, ly: far ? 0 : 0.9 };
    C.yaw += wrapAngle(T.yaw - C.yaw) * K(revCam ? 3.2 : 4.6); for (const k of ['back', 'up', 'ahead', 'ly']) C[k] += (T[k] - C[k]) * K(3.5);
    C.y += (S.y - C.y) * K(7); C.tun += ((S.tunCam ? 1 : 0) - C.tun) * K(3);
    const a = C.yaw + (S.camYawT > 0 ? S.camYaw : 0), ux = Math.sin(a), uz = Math.cos(a), hx = C.ahead >= 0 ? fx : ux, hz = C.ahead >= 0 ? fz : uz;
    want.set(S.x - ux * C.back, C.y + C.up, S.z - uz * C.back); look.set(S.x + hx * C.ahead, C.y + C.ly, S.z + hz * C.ahead); // v50：視線低一點，卡車不會被下面的儀表板擋住
    if (C.tun < 0.98) want.y = Math.max(want.y, surfaceY(want.x, want.z) + 3); // 不要鑽進山坡
    if (C.tun > 0.01) { // 隧道：鏡頭沿著路中間跟在車尾後面、在隧道頂底下，整台車都看得到
      const q = hwProject(S.x, S.z), dir = Math.cos(hwAt(q.s).hd - S.heading) >= 0 ? 1 : -1, bk = (S.coupled ? 24 : 13) * Math.min(1.1, cd), p = hwAt(q.s - dir * bk, clamp(q.o, -4.2, 4.2));
      _hwc.set(p.x, p.y + 5.6, p.z); want.lerp(_hwc, C.tun);
      const b = S.coupled ? 3 : 0; _hwc.set(S.x - Math.sin(S.trailerHeading) * b, C.y + 2.3, S.z - Math.cos(S.trailerHeading) * b); look.lerp(_hwc, C.tun);
    }
  }
  if (!inGarage() && S.mode !== 'title') camAntiClip(look, want, dt); // v39：鏡頭不穿過建築、地面
  // v72：跟著車子一起移動（只有相對位置會慢慢變），車速再快也不會被甩在後面
  const kind = showing() ? 's' : 'd', bx = kind === 's' ? SHOWROOM.x : S.x, bz = kind === 's' ? SHOWROOM.z : S.z, dx = bx - camBase.x, dz = bz - camBase.z;
  if (!camInit || kind !== camKind || Math.hypot(dx, dz) > 30) { camPos.copy(want); camLook.copy(look); camInit = true; camClip = 1; if (S.chase) S.chase.yaw = S.heading; }
  else { camPos.x += dx; camPos.z += dz; camLook.x += dx; camLook.z += dz; }
  camBase.set(bx, 0, bz); camKind = kind;
  const k = 1 - Math.exp(-dt * (kind === 's' ? 6 : S.cam === 0 || S.cam === 1 ? 11 : 5)); camPos.lerp(want, k); camLook.lerp(look, k);
  camera.position.copy(camPos);
  if (S.shake > 0 && save.settings.shake !== false) camera.position.add(tmpV.set((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake, 0));
  camera.lookAt(camLook);
}

// ================= HUD =================
const clusterCv = $('#cluster'), mapCv = $('#minimap');
const cabCv = document.createElement('canvas'); cabCv.width = 520; cabCv.height = 230; if (LOWQ) { clusterCv.width = 780; clusterCv.height = 248; } // v50：駕駛室裡的儀表螢幕另外畫（下方儀表板是 clusterCv）
let lastNav = '', lastHint = '', lastCi = '';
// v53：路面上的導航箭頭（畫在前方 110 公尺的路上，不會擋視線）
const AR_N = 14, arGeo = new THREE.BufferGeometry();
arGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1.15, 0, -1.1, 0, 0, 1.1, -1.15, 0, 0, -1.15, 0, -1.1, 0, 0, 0, 0, 0, 1.1, 1.15, 0, -1.1, 1.15, 0, 0, 0, 0, 1.1, 1.15, 0, -1.1, 0, 0, 1.1, 0, 0, 0], 3));
const arMat = new THREE.MeshBasicMaterial({ color: 0x2fb6ff, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
const arMesh = new THREE.InstancedMesh(arGeo, arMat, AR_N); arMesh.count = 0; arMesh.frustumCulled = false; arMesh.renderOrder = 3; arMesh.userData.noAO = true; scene.add(arMesh);
const _am = new THREE.Matrix4(), _aq = new THREE.Quaternion(), _ae = new THREE.Euler(0, 0, 0, 'YXZ'), _as = new THREE.Vector3(1, 1, 1), _ap = new THREE.Vector3();
// v54：倒車預測線：車尾接下來會走的路（左右兩條）
const BK_N = 36, bkMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), BK_N);
bkMesh.count = 0; bkMesh.frustumCulled = false; bkMesh.renderOrder = 3; bkMesh.userData.noAO = true; scene.add(bkMesh);
function updateBackLines() {
  if (S.gear >= 0 || S.v > 1.5 || S.mode !== 'drive') { bkMesh.count = 0; return; }
  let x = S.x, z = S.z, h = S.heading, th = S.trailerHeading, n = 0; const sx = S.stick ? -Math.sign(S.stick) * Math.pow(Math.abs(S.stick), 1.35) : (input.left ? 1 : 0) - (input.right ? 1 : 0), ds = 0.35, tail = S.coupled ? 12.7 : 1;
  for (let i = 0; i <= 51; i++) {
    if (i % 3 === 0 && n < BK_N - 1) for (const sd of [-1.25, 1.25]) {
      const r = S.coupled ? th : h, px = x - Math.sin(r) * tail + Math.cos(r) * sd, pz = z - Math.cos(r) * tail - Math.sin(r) * sd;
      _ae.set(0, r, 0); _aq.setFromEuler(_ae); _am.compose(_ap.set(px, groundAt(px, pz, S.y) + 0.13, pz), _aq, _as); bkMesh.setMatrixAt(n++, _am);
    }
    const st = S.revAssistOn ? reverseSteer(wrapAngle(h - th), sx) : S.steer;
    h -= (ds / L) * Math.tan(st); x -= Math.sin(h) * ds; z -= Math.cos(h) * ds; if (S.coupled) th -= (ds / LT) * Math.sin(h - th);
  }
  bkMesh.count = n; bkMesh.instanceMatrix.needsUpdate = true;
}
function updateRouteArrows() {
  updateBackLines();
  const P = S.route && S.mission && save.settings.ar !== false && !S.followFleetId ? S.route.pts : null;
  if (!P || P.length < 2 || S.route.len < 14 || S.gear < 0) { arMesh.count = 0; return; }
  let n = 0, next = 9, acc = 0; const total = S.route.len, slide = (S.time * 5) % 8; next += slide - 8 < 0 ? slide : 0;
  for (let i = 0; i < P.length - 1 && n < AR_N; i++) {
    const a = P[i], b = P[i + 1], L2 = Math.hypot(b.x - a.x, b.z - a.z); if (L2 < 0.01) continue;
    const ux = (b.x - a.x) / L2, uz = (b.z - a.z) / L2, hd = Math.atan2(ux, uz);
    while (next <= acc + L2 && n < AR_N) {
      const t = next - acc, off = Math.min(3.5, Math.max(0, (total - next - 14) * 0.25)), x = a.x + ux * t - uz * off, z = a.z + uz * t + ux * off; // 靠右邊車道
      const y = groundAt(x, z, S.y), y2 = groundAt(x + ux * 2, z + uz * 2, S.y);
      if (Math.abs(y - S.y) < 12) { _ae.set(-Math.atan2(y2 - y, 2), hd, 0); _aq.setFromEuler(_ae); _am.compose(_ap.set(x, y + 0.12, z), _aq, _as); arMesh.setMatrixAt(n++, _am); }
      next += 8;
    }
    acc += L2; if (acc > 125) break;
  }
  arMesh.count = n; arMesh.instanceMatrix.needsUpdate = true;
}
let lastMission = '', hudT = 0;
// v41：沿著導航路線找下一個轉彎（方向改變超過 30 度）
function navInfo(route) {
  if (!route || route.pts.length < 3) return { text: '' };
  const P = route.pts; let i0 = 1; while (i0 < P.length - 1 && Math.hypot(P[i0].x - S.x, P[i0].z - S.z) < 8) i0++;
  let dist = Math.hypot(P[i0].x - S.x, P[i0].z - S.z);
  for (let i = i0; i < P.length - 1; i++) {
    const a1 = Math.atan2(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z), a2 = Math.atan2(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z), d = wrapAngle(a2 - a1);
    const seg = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z);
    if (Math.abs(d) > 0.52 && seg > 3) { const m = dist < 1000 ? `${Math.round(dist / 10) * 10} 公尺` : `${(dist / 1000).toFixed(1)} 公里`; return { text: `${d > 0 ? '↰' : '↱'} ${m}後${d > 0 ? '左轉' : '右轉'}`, dist }; }
    dist += seg; if (dist > 2500) break;
  }
  return { text: '⬆ 直走' };
}
// v76：目前在哪個縣市、區（顯示在左上，換縣市時跳提示）
function whereAmI(x, z) {
  if (!inCity(x, z)) {
    if (x < -CITY_SIZE) return { county: COUNTY.name, town: '外海' };
    const h = hwProject(x, z);
    if (!IS_TAICHUNG) return Math.abs(h.o) < 40 && h.s > 0 && h.s <= HW_LEN - 90 ? { county: COUNTY.name, town: COUNTY.fw } : { county: COUNTY.name, town: x > CITY_SIZE ? COUNTY.mtn : '' };
    if (Math.abs(h.o) < 40 && h.s > 0) return h.s > HW_LEN * 0.45 ? { county: '南投縣', town: h.s > HW_LEN - 90 ? '國姓鄉 林場' : '國道3號 山區' } : { county: '台中市', town: '國道3號' };
    return x > CITY_SIZE ? { county: '南投縣', town: '山區' } : { county: '台中市', town: '' };
  }
  for (const d of DISTRICTS) if (((x - d.x) / d.rx) ** 2 + ((z - d.z) / d.rz) ** 2 <= 1) return { county: d.county || COUNTY.name, town: d.town || d.short };
  return { county: COUNTY.name, town: '' };
}
// v80：開到地圖最北／最南的出口路，直接進到隔壁縣市（照台灣地理串連）
function edgeCheck() {
  if (S.mode !== 'drive') return;
  const n = S.z < -EXIT_Z && Math.abs(S.x - EXIT_N) < 9 && Math.cos(S.heading) < -0.3, s = S.z > EXIT_Z && Math.abs(S.x - EXIT_S) < 9 && Math.cos(S.heading) > 0.3;
  if (!(n || s) || Math.abs(S.v) < 0.5) { if (Math.abs(S.z) < EXIT_Z - 20) S.edgeLatch = false; return; }
  if (S.edgeLatch) return; S.edgeLatch = true;
  // 到了隔壁縣市：從「通回這裡的那個出口」進去（例如往北開→到北邊縣市的南邊入口，往北開進市區）
  const to = n ? NORTH_OF : SOUTH_OF, back = NB[to.id], atS = back.s === COUNTY.id;
  // 車道：相對出口路中線的位置；如果從同一邊進去（屏東↔台東），方向要掉頭、車道左右對調
  const flip = n !== atS, rel = (S.x - (n ? EXIT_N : EXIT_S)) * (flip ? -1 : 1), turn = flip ? Math.PI : 0;
  travelTo(to.id, { x: (atS ? EXIT_S : EXIT_N) + rel, z: atS ? EXIT_Z - 18 : -EXIT_Z + 18, h: S.heading + turn, th: S.trailerHeading + turn, v: S.v });
}
function openRegionPicker(atBorder = false) {
  const m = S.mission, busy = !!(m && m.stage === 'deliver'), area = ['北部', '中部', '南部', '東部'];
  let h = `<div class="jb-head"><span>🛣 ${atBorder ? '縣市交界：要去哪裡？' : '換縣市'}</span><button id="rgClose">${atBorder ? '繼續往前' : '關閉'}</button></div>`;
  h += `<div class="rg-note">現在在 <b>${COUNTY.name}</b>。選一個縣市，卡車會從那邊的國道開進市區（不用錢）。</div>`;
  if (busy) h += '<div class="rg-note warn">⚠️ 車上有貨，先送到目的地才能換縣市</div>';
  else if (m) h += '<div class="rg-note warn">目前的訂單還沒裝貨，換縣市會取消這張訂單</div>';
  for (const a of area) h += `<div class="rg-area">${a}</div><div class="rg-grid">${COUNTIES.filter((c) => c.area === a).map((c) => c === COUNTY ? `<button class="here" disabled>${c.short}<small>現在在這</small></button>` : `<button data-rg="${c.id}" ${busy ? 'disabled' : ''}>${c.short}<small>${escapeHtml(c.mtn)}</small></button>`).join('')}</div>`;
  if (atBorder) h += `<button class="rg-go" id="rgStay">繼續往前開（往 ${escapeHtml(COUNTY.mtn)}）</button>`;
  $('#regionBody').innerHTML = h; $('#regionPanel').classList.remove('hidden'); releaseAll(); Snd.click();
}
function closeRegionPicker() { $('#regionPanel').classList.add('hidden'); }
$('#regionBody').addEventListener('click', (e) => {
  if (e.target.closest('#rgClose') || e.target.closest('#rgStay')) { closeRegionPicker(); return; }
  const b = e.target.closest('[data-rg]'); if (b) travelTo(b.dataset.rg);
});
// v81：無縫換縣市：不重新載入網頁，原地拆掉舊地圖、蓋新的；從出口開過去的話車速、車道都接著
let switching = false, skipPerf = 0;
function travelTo(id, pose = null) {
  const K = COUNTIES.find((c) => c.id === id); if (!K || K === COUNTY || switching) return false;
  const m0 = S.mission, carry = !!(m0 && m0.stage === 'deliver' && m0.tc && pose); // v82：跨縣市的貨：開車過去，貨跟著
  if (m0 && m0.stage === 'deliver' && !carry) { toast(m0.tc ? '車上有貨：要自己開車過去（跟著導航開出縣市邊界）' : `車上有貨，先送到「${DEPOTS[m0.to].name}」才能換縣市`, 2400); return false; }
  const old = save.region; save.region = id;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { save.region = old; toast('存檔失敗，沒辦法換縣市', 2000); return false; }
  switching = true; closeRegionPicker(); toggleMap(false);
  const dropped = !!S.mission && !carry;
  toast(`🛣 正在進入 ${K.name}…`, 4000);
  setTimeout(() => switchNow(K, id, pose, dropped, carry), 60); // 先讓提示畫出來再換（換的時候會頓一下）
  return true;
}
function switchNow(K, id, pose, dropped, carry) {
  const t0 = performance.now();
  try {
    setCounty(id); applyCounty(); resetNet(); rebuildWorld();
    if (carry && S.mission) { S.route = null; S.parked = null; S.pendingPark = null; S.canCouple = false; } // 拖車和貨都跟著
    else { S.mission = null; S.coupled = false; S.parked = null; S.pendingPark = null; S.route = null; S.canCouple = false; rig.setLoaded(false); }
    if (pose) Object.assign(S, { x: pose.x, z: pose.z, heading: pose.h, trailerHeading: pose.th ?? pose.h, v: pose.v || 0, y: groundAt(pose.x, pose.z, null) });
    else { const P = hwAt(BORDER_S - 20, -3.5); Object.assign(S, { x: P.x, z: P.z, heading: P.hd + Math.PI, trailerHeading: P.hd + Math.PI, v: 0, y: P.y }); } // 選單換的：在國道西行車道，往市區開
    S.yA = S.y; S.edgeLatch = true; S.locCounty = K.name; // 左上角換縣市不要再跳一次「歡迎進入」
    placeRig(); camInit = false; dayKey = ''; applyEnv(); setShowLight(showL);
    try { setShowTheme(JSON.parse(S.rigCfg || '{}').theme); } catch (e) { /* 展示間維持原樣 */ }
    traffic.reshuffle({ x: S.x, z: S.z });
    if (S.mode !== 'drive' || inGarage()) setWorldVisible(false); // 主選單、改裝廠裡不畫外面
    save.run = { x: S.x, z: S.z, y: S.y, h: S.heading, coupled: S.coupled, mission: S.mission, parked: null }; persist();
    const m = S.mission, more = carry && m ? (m.tc === K.id ? `　貨送到「${DEPOTS[m.to].name}」` : `　繼續往 ${countyById(m.tc).name}`) : '';
    Snd.buy(); toast(`🛣 歡迎來到 ${K.name}！${dropped ? '（還沒裝貨的訂單取消了）' : more}`, 3000);
  } catch (e) { console.error('換縣市失敗', e); toast('換縣市出了問題，重新整理網頁就好', 3000); }
  switching = false; skipPerf = 3;
  console.info(`換縣市 ${K.name}：${Math.round(performance.now() - t0)} 毫秒`);
}
function updateHud(dt) {
  hudT += dt; if (hudT < (LOWQ ? 1 / 15 : 1 / 30)) return; hudT = 0;
  const m = S.mission;
  if (m) {
    S.routeT -= 1 / 30;
    const d = missionTarget();
    if (!S.route || S.routeT <= 0) { S.route = computeRoute({ x: S.x, z: S.z, y: S.y, heading: S.heading }, d); S.routeT = 0.5; }
    const km = S.route.len >= 1000 ? (S.route.len / 1000).toFixed(1) + ' 公里' : Math.round(S.route.len) + ' 公尺';
    // 下一個轉彎方向
    const nxt = S.route.pts.find((p, i) => i > 0 && Math.hypot(p.x - S.x, p.z - S.z) > 14) || d;
    const bearing = wrapAngle(Math.atan2(nxt.x - S.x, nxt.z - S.z) - S.heading);
    $('#navArrow').style.transform = `rotate(${-bearing}rad)`;
    // v41：GPS 下一個轉彎、預計抵達時間、走不走國道
    const nav = navInfo(S.route), ab = Math.abs(bearing);
    if (ab > 2.2) nav.text = '⬆ 請迴轉'; else if (ab > 0.65) nav.text = `${bearing > 0 ? '↰' : '↱'} 現在${bearing > 0 ? '左轉' : '右轉'}`; // v50：路口當下的轉彎也要講（和箭頭一致）
    S.navText = nav.text;
    const etaS = Math.round(S.route.len / Math.max(Math.abs(S.v), S.route.len > 1500 ? 16 : 10));
    const viaHw = S.route.pts.some((p) => !inCity(p.x, p.z));
    const eta = `預計 ${Math.floor(etaS / 60)}:${String(etaS % 60).padStart(2, '0')} 到${viaHw ? '　經' + COUNTY.fw : ''}`;
    const navHtml = `<b>${(nav.text || '沿路線開').replace(/^[↰↱⬆]\s*/, '')}</b><small>往 ${escapeHtml(d.name)}　${km}</small>`; // v50：上方綠色路牌
    if (navHtml !== lastNav) { $('#navText').innerHTML = navHtml; lastNav = navHtml; }
    const html = `<div class="m-title">${m.stage === 'pickup' ? '① 去接拖車' : '② 送貨中'}　${m.cargo} <small>${m.tons} 噸</small> <small class="m-contract">${m.contractType || '一般貨運'}</small></div>
      <div class="m-row">${m.stage === 'pickup' ? '到' : '送到'} <b>${d.emoji} ${d.name}</b>　<span class="m-dist">${km}</span>　<span class="m-pay">💰 ${m.reward}</span></div>
      <div class="m-row">${m.deadline ? (() => { const left = Math.round(m.deadline - (m.elapsed || 0)), a = Math.abs(left); return `<span class="m-time ${left < 0 ? 'late' : ''}">⏱ ${left < 0 ? '遲到 ' : '剩 '}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}</span>`; })() : ''}${m.stage === 'deliver' && m.cargoDmg > 0.005 ? `　<span class="m-dmg">📦 貨物損傷 ${Math.round(m.cargoDmg * 100)}%</span>` : ''}${m.fragile ? '　<span class="m-dmg">🥚 易碎，輕輕開</span>' : ''}</div>
      ${d.exit ? `<div class="m-row">🏁 最後送到 <b>${escapeHtml(countyById(m.tc).name)} ${m.toEmoji || ''} ${escapeHtml(m.toName || '')}</b></div>` : ''}
      <div class="m-row m-nav">${eta}</div>`;
    if (html !== lastMission) { $('#missionText').innerHTML = html; lastMission = html; }
  }
  edgeCheck(); // v82：國道過了交界不再跳出選縣市（換縣市＝開出市區最北／最南的出口）
  { const w = whereAmI(S.x, S.z), txt = `📍 ${w.county}${w.town ? ' ' + w.town : ''}`; if (txt !== S.locTxt) { $('#locChip').textContent = txt; if (S.locCounty && S.locCounty !== w.county && S.mode === 'drive') toast(`歡迎進入 ${w.county}`, 1800); S.locTxt = txt; S.locCounty = w.county; } }
  if (S.hint !== lastHint) { lastHint = S.hint; $('#hintBar').textContent = S.hint; $('#hintBar').classList.toggle('hidden', !S.hint); }
  $('#navSign').classList.toggle('hidden', !m); $('#mission').classList.toggle('hidden', !m);
  const tons = cargoTons();
  const dash = {
    rpm: S.rpm, kmh: Math.abs(S.v) * 3.6, speedLimit: S.speedLimit, brakeTemp: S.brakeTemp, rollover: S.rollover, gear: !S.engineOn ? 'OFF' : S.gear === 0 ? 'N' : S.gear < 0 ? 'R' : (Math.abs(S.v) < 0.05 && S.thr < 0.05 && save.settings.gearbox !== 'manual' ? 'N' : (save.settings.gearbox === 'manual' ? 'M' : 'A') + S.gear), handbrake: S.handbrake, air: S.air, highBeam: S.highBeam, cruise: S.cruise ? Math.round(S.cruise * 3.6) : 0, engineOff: !S.engineOn, odo: save.odo || 0, manual: save.settings.gearbox === 'manual',
    fuel: save.fuel, temp: S.temp, damage: save.damage, indL: S.ind === 'L' || S.ind === 'H', indR: S.ind === 'R' || S.ind === 'H', blink: S.blink,
    lights: S.lights, wipers: S.wipers, brake: input.down || S.handbrake, engineWarn: save.damage > 0.6 || save.fuel <= 0 || !S.engineOn, tons: Math.round(9 + (S.coupled ? (TRAILER_PHYS[curTrailer()] || TRAILER_PHYS.box).empty + tons : 0)), retarder: S.retarder, engineOff: !S.engineOn, oil: !S.engineOn || S.rpm < 450, batt: !S.engineOn, coupled: S.coupled,
  };
  if (S.cam === 2) {
    drawCluster(cabCv, dash);
    const ci = $('#cabInfo') && `${Math.round(dash.kmh)}|${dash.gear}|${dash.speedLimit}`;
    if (ci && ci !== lastCi) { lastCi = ci; $('#ciSpd').textContent = Math.round(dash.kmh); $('#ciGear').textContent = dash.gear; $('#ciLim').textContent = dash.speedLimit; }
  } else drawDash(clusterCv, dash);
  updateRouteArrows();
  drawMinimap(mapCv, { navText: S.mission ? S.navText : '', x: S.x, z: S.z, heading: S.heading, route: S.route, target: m ? missionTarget() : null, time: S.time, night: env.state.night > 0.5, cars: traffic.positions(), players: netDots(), incidents: traffic.incidents(), selectedFleet: S.followFleetId ? traffic.fleetObject(S.followFleetId)?.position : null });
}

// ================= v68：一起玩（房號連線） =================
let netSanitize = (c) => { const t = sanitizeTruck(c, false); for (const k of ITEM_KEYS) if (!itemOf(k, t[k])) t[k] = DEFAULT_TRUCK[k]; return t; };
const netSlim = (src) => { const t = { ...src }; delete t.cabDecalData; delete t.trailerDecalData; for (const k of Object.keys(t)) if (t[k] === DEFAULT_TRUCK[k]) delete t[k]; return t; };
const netCfg = () => netSlim(save.truck); // 只傳跟原廠不一樣的
const r3 = (v) => Math.round(v * 1000) / 1000;
const remotes = createRemotes(scene, LOWQ || IS_TOUCH);
const net = createNet({
  getNick: () => save.settings.nick || '', sanitize: netSanitize, slim: netSlim,
  getInfo: () => ({ c: netCfg(), t: curTrailer(), l: !!(S.mission && S.mission.stage === 'deliver'), g: COUNTY.id }),
  getState: () => {
    let f = 0; const on = (k, v) => { if (v) f |= FLAG[k]; };
    on('lights', S.lights); on('high', S.highBeam); on('brake', input.down && S.gear > 0); on('indL', S.ind === 'L' || S.ind === 'H'); on('indR', S.ind === 'R' || S.ind === 'H'); on('rev', S.gear < 0); on('coupled', S.coupled); on('away', S.mode !== 'drive'); on('roll', S.rollover);
    return [r3(S.x), r3(S.y), r3(S.z), r3(S.heading), r3(S.trailerHeading), r3(S.v), r3(S.steer), r3(S.grade), r3(S.yA), r3(S.roll), f];
  },
  getEnv: () => ({ t: r3(S.time), d: r3(dayT), time: save.settings.time, weather: save.settings.weather }),
  onEnv: (e) => {
    if (!e) { netEnv = null; S.lightsManual = false; applyEnv(); return; }
    if (typeof e !== 'object' || !['dawn', 'day', 'dusk', 'night', 'auto'].includes(e.time) || !Object.hasOwn(WEATHER_N, e.weather)) return;
    const was = netEnv; netEnv = { time: e.time, weather: e.weather };
    if (Number.isFinite(e.t) && e.t >= 0 && e.t < 1e7 && Math.abs(e.t - S.time) > 0.4) S.time = e.t; // 紅綠燈一起變
    if (Number.isFinite(e.d) && e.d >= 0 && e.d < 1e7 && Math.abs(e.d - dayT) > 1.5) { dayT = e.d; dayMixT = 0; dayKey = ''; }
    if (!was || was.time !== e.time || was.weather !== e.weather) { S.lightsManual = false; applyEnv(); }
  },
  onJoin: (p) => { remotes.add(p); if (net && net.N.status === 'on' && (net.N.role === 'host' || performance.now() - netOnAt > 2500)) { toast(`👋 ${p.n} 加入了`, 2000); Snd.coin(); } },
  onLeave: (p) => { remotes.remove(p.id); if (net.N.status === 'on') toast(`${p.n} 離開了`, 1800); },
  onInfo: (p) => remotes.info(p),
  onEvent: (p, e, x) => { const r = remotes.list.get(p.id); if (e === 'horn') { if (S.mode === 'drive' && r && r.d < 160) Snd.horn(p.c.horn); } else { remotes.emote(p.id, EMOTES[x]); toast(`${p.n} ${EMOTES[x]}`, 1600); } },
  onStatus: (N) => { if (N.status !== 'on') netOnAt = 0; else if (!netOnAt) netOnAt = performance.now(); netUiKey = ''; if (menuTab === 'net' && !$('#menuPanel').classList.contains('hidden') && !$('#menuPanel').contains(document.activeElement?.closest?.('input'))) renderMenu(); },
});
let netOnAt = 0, netUiKey = '', netOpen = false, netDraft = cleanCode(new URLSearchParams(location.search).get('room'));
const netDots = () => [...remotes.list.values()].filter((r) => r.s && !r.away).map((r) => ({ x: r.s[0], z: r.s[2], color: r.p.color, n: r.p.n }));
const inviteUrl = () => location.origin + location.pathname + '?room=' + net.N.code;
const emoteBtns = () => EMOTES.map((e, i) => `<button data-net="emote" data-x="${i}">${e}</button>`).join('');
function netMenuHtml() {
  const N = net.N, err = N.error ? `<div class="studio-note" style="color:#ff9c8f">${escapeHtml(N.error)}</div>` : '';
  if (N.status === 'busy') return `<div class="studio-note">⏳ ${N.role === 'host' ? '正在開房間…' : `正在加入房間 ${escapeHtml(N.code)}…`}</div>${err}<button class="big-act red" data-net="leave">取消</button>`;
  if (N.status === 'on') {
    const me = { id: N.id, n: cleanNick(save.settings.nick) || '司機', color: PCOLORS[(N.id - 1) % PCOLORS.length] };
    return `<div class="net-code"><small>房號</small><b>${escapeHtml(N.code)}</b></div>${err}
      <button class="big-act gold" data-net="copy">📋 複製邀請網址（貼給朋友）</button>
      <div class="studio-note">目前 ${N.players.size + 1}／${MAX_PLAYERS} 人</div>
      ${[me, ...N.players.values()].map((p) => `<div class="net-row"><i style="background:${p.color}"></i><b>${escapeHtml(p.n)}</b><small>${p.id === 1 ? '房主' : ''}${p === me ? '（我）' : ''}</small></div>`).join('')}
      <div class="net-emo">${emoteBtns()}</div>
      ${S.mode === 'drive' ? '<button class="big-act" data-net="meet">📍 到改裝廠門口集合（沒接拖車時）</button>' : '<div class="studio-note">按「開始駕駛」就會在路上看到對方。</div>'}
      <button class="big-act red" data-net="leave">${N.role === 'host' ? '關閉房間（大家都會離開）' : '離開房間'}</button>
      <div class="studio-note">大家的金幣、改裝、任務各存各的。時間和天氣跟房主一樣；路上的其他車子每個人看到的不一樣；玩家的車不會互撞；遠的卡車會用簡化的樣子，開近就變完整。</div>`;
  }
  return `${err}<div class="studio-note">跟朋友一起開車，最多 ${MAX_PLAYERS} 人。一個人開房間，其他人輸入房號。請用暱稱，不要用真名。<br>人多時請用<b>電腦開房間</b>（房主負責轉送大家的位置，手機關螢幕大家會斷線）。</div>
    <div class="studio-color-row single"><label>我的暱稱 <input id="netNick" class="net-in" maxlength="8" autocomplete="off" value="${escapeHtml(save.settings.nick || '')}" placeholder="最多 8 個字"></label></div>
    <button class="big-act gold" data-net="host">🏠 開房間</button>
    <div class="studio-color-row" style="grid-template-columns:1.4fr 1fr"><label>房號 <input id="netCode" class="net-in" maxlength="${CODE_LEN}" autocomplete="off" autocapitalize="characters" value="${escapeHtml(netDraft)}" placeholder="${CODE_LEN} 碼"></label><button class="opt sel" data-net="join">加入</button></div>
    <div class="studio-note">⚠️ 房號只給認識的朋友：連線是兩台裝置直接互連，對方的裝置技術上查得到你的網路位址。不會有陌生人配對，也沒有打字聊天。</div>`;
}
function netAction(a, x) {
  Snd.init(); Snd.click();
  const nick = $('#netNick'); if (nick) { save.settings.nick = cleanNick(nick.value); persist(); }
  if (a === 'host' || a === 'join') {
    if (!save.settings.nick) { toast('先取一個暱稱', 1600); nick?.focus(); return; }
    document.activeElement?.blur?.();
    if (a === 'host') net.host(); else { netDraft = cleanCode($('#netCode')?.value); net.join(netDraft); }
  } else if (a === 'leave') { net.leave(); netOpen = false; }
  else if (a === 'copy') { const u = inviteUrl(); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('📋 邀請網址複製好了，貼給朋友', 2200), () => toast(`把房號告訴朋友：${net.N.code}`, 4000)); }
  else if (a === 'emote') { const i = Number(x); if (EMOTES[i]) { net.sendEvent('emote', i); toast(`我 ${EMOTES[i]}`, 1200); } }
  else if (a === 'meet') { if (S.coupled) toast('先把貨送完（或按回廠）再集合', 1800); else { resetTruck('home'); closeMenu(); } }
  else if (a === 'toggle') netOpen = !netOpen;
  else if (a === 'menu') { netOpen = false; openMenu('net'); }
  netUiKey = '';
}
$('#netChip').onclick = () => netAction('toggle');
$('#netPanel').addEventListener('click', (e) => { const b = e.target.closest('[data-net]'); if (b) netAction(b.dataset.net, b.dataset.x); });
let netHudT = 0;
function netHud(dt) {
  netHudT -= dt; if (netHudT > 0 && netUiKey) return; netHudT = 0.5;
  const N = net.N, on = N.status === 'on' && S.mode === 'drive';
  const rows = on ? [...remotes.list.values()].sort((a, b) => (a.away - b.away) || (a.d - b.d)).map((r) => [r.p.n, r.p.color, !r.s ? '連線中' : r.away ? '在改裝廠' : r.s ? (r.d > 999 ? (Math.hypot(r.s[0] - S.x, r.s[2] - S.z) / 1000).toFixed(1) + ' 公里' : Math.round(Math.hypot(r.s[0] - S.x, r.s[2] - S.z)) + ' 公尺') : '連線中']) : [];
  const key = JSON.stringify([on, netOpen, N.status, N.error, rows]); if (key === netUiKey) return; netUiKey = key;
  $('#netChip').classList.toggle('hidden', !on); $('#netChip').textContent = `👥 ${N.players.size + 1}`;
  $('#netPanel').classList.toggle('hidden', !on || !netOpen);
  if (on && netOpen) $('#netPanel').innerHTML = '<div class="net-list">' + (rows.length ? rows.map(([n, c, t]) => `<div class="net-row"><i style="background:${c}"></i><b>${escapeHtml(n)}</b><small>${t}</small></div>`).join('') : `<div class="net-row"><small>還沒有人進來，房號 ${escapeHtml(N.code)}</small></div>`) + `</div><div class="net-emo">${emoteBtns()}</div><button class="opt" data-net="menu">房間設定</button>`;
}
// ================= 主迴圈 =================
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = baseFov(); camera.updateProjectionMatrix();
  if (post) post.setSize(w, h);
}
// 駕駛座視角廣一點（看得到兩邊窗外）
const baseFov = () => { if (inGarage() && window.innerHeight < 620 && window.innerWidth > window.innerHeight) return 70; /* 橫的手機改裝廠用廣角，整台車才放得下 */ const portrait = window.innerWidth < window.innerHeight; return S.mode === 'drive' && S.cam === 2 && !inGarage() ? (portrait ? 85 : 68) : (portrait ? 72 : 55); };

// ================= v24：畫面後製（高畫質才開）：環境光遮蔽（角落陰影）、發光、邊緣平滑 =================
let post = null, postP = null;
if (save.settings.post !== false) postP = createPost(renderer, scene, camera, GQ).then((p) => { post = p; }).catch((e) => { console.error('後製效果載入失敗，用一般畫面：', e); WET.on = false; applyEnv(); });
// 數位後照鏡（駕駛座視角才顯示）：畫面左右上方各一個小畫面
// 0、1＝主後照鏡；2、3＝下面的廣角鏡（看得比較寬、比較近，低畫質不畫）
const MIRROR_N = LOWQ ? 2 : 4;
const mirrorCams = [0, 1, 2, 3].slice(0, MIRROR_N).map((i) => new THREE.PerspectiveCamera(i < 2 ? 32 : 64, 1.3, 0.5, i < 2 ? (HIGH ? 380 : 250) : 140)); // 順暢模式看近一點，比較省
const mirrorFrames = mirrorCams.map(() => document.createElement('div'));
mirrorFrames.forEach((d, i) => { d.className = 'mirror-frame' + (i > 1 ? ' wide' : ''); d.innerHTML = `<span>${['左後', '右後', '左廣角', '右廣角'][i]}</span>`; document.body.appendChild(d); });
let slV = null; window.addEventListener('resize', () => { slV = null; });
const safeL = () => { if (slV === null) slV = Math.max(10, parseFloat(getComputedStyle($('.top-left')).left) || 10); return slV; }; // 避開動態島
const mirrorRect = (i) => {
  const W = window.innerWidth, H = window.innerHeight, mw = Math.round(Math.min(W * 0.2, 300)), mh = Math.round(mw / 1.3);
  const top = Math.round(H * (W < 760 ? 0.2 : 0.16)), right = i % 2 === 1, sl = safeL();
  if (i < 2) return { x: right ? W - mw - sl : sl, y: top, w: mw, h: mh }; // 0＝左邊（駕駛座在左）、1＝右邊
  const ww = Math.round(mw * 0.62), wh = Math.round(ww / 1.3);
  return { x: right ? W - ww - sl : sl, y: top + mh + 10, w: ww, h: wh };
};
const _mv = new THREE.Vector3(), _mf = new THREE.Vector3();
// 後照鏡先畫到小貼圖（隔幾格才重畫一次，比較省），每一格再把貼圖貼到畫面角落
const NOPOST = !GQ.bloom || save.settings.post === false;
const mirrorRTs = mirrorCams.map((c, i) => new THREE.WebGLRenderTarget(i < 2 ? 320 : 220, i < 2 ? 246 : 170, { samples: HIGH ? 4 : 0, type: NOPOST ? THREE.UnsignedByteType : THREE.HalfFloatType }));
// v51：沒有後製（LOW）時，後照鏡小畫面用跟主畫面一樣的輸出設定，顯示卡程式才不用再編一套（之前第一次切駕駛座會卡很久）
if (NOPOST) mirrorRTs.forEach((t) => { t.isXRRenderTarget = true; t.texture.colorSpace = THREE.SRGBColorSpace; t.texture.internalFormat = 'RGBA8'; });
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene();
const quadMat = NOPOST ? Object.assign(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = texture2D(t, v); }', depthTest: false }), { raw: true }) : new THREE.MeshBasicMaterial(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat); // 貼到畫面時才做色調（跟主畫面一樣）
quadScene.add(quad);
let mirrorTick = 0;
const mirrorReady = [false, false, false, false];
function renderMirrors() {
  const show = S.mode === 'drive' && S.cam === 2 && !inGarage() && !S.followFleetId;
  document.body.classList.toggle('cab-view', show);
  document.body.classList.toggle('no-mirrors', save.settings.mirrors === false);
  if (!show || !rig.mirrorLocal || save.settings.mirrors === false) return;
  const H = window.innerHeight, every = 3;
  mirrorTick++;
  const auto = renderer.autoClear, shadowAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false; // 後照鏡不用重算陰影
  const fx2 = -Math.sin(S.trailerHeading), fz2 = -Math.cos(S.trailerHeading); // 往後看（沿著拖車）
  const wetLive = WET.live.value; WET.live.value = 0; // 倒影只對主鏡頭有效
  mirrorCams.forEach((cam, i) => {
    const wide = i > 1, ev = wide ? every * 2 : every; // 廣角鏡更新得慢一點，比較省
    if ((mirrorTick + i) % ev !== 0 && mirrorReady[i]) return;
    rig.cabInner.localToWorld(_mv.copy(rig.mirrorLocal[i % 2]));
    if (wide) _mv.y -= 0.6;
    const side = i % 2 ? -1 : 1; // 車頭座標 +x＝左邊：0＝左後照鏡、1＝右後照鏡，鏡頭稍微往外看
    const out = wide ? 7 : 1.2, ox = Math.cos(S.heading) * side * out, oz = -Math.sin(S.heading) * side * out;
    cam.position.copy(_mv);
    cam.lookAt(_mf.set(_mv.x + fx2 * 30 + ox, _mv.y - (wide ? 4.5 : 1.2), _mv.z + fz2 * 30 + oz));
    cam.aspect = 1.3; cam.updateProjectionMatrix();
    renderer.setRenderTarget(mirrorRTs[i]); renderer.autoClear = true; renderer.render(scene, cam);
    mirrorReady[i] = true;
  });
  WET.live.value = wetLive;
  renderer.setRenderTarget(null);
  renderer.autoClear = false; renderer.setScissorTest(true);
  mirrorCams.forEach((cam, i) => {
    const r = mirrorRect(i), vy = H - r.y - r.h;
    renderer.setViewport(r.x, vy, r.w, r.h); renderer.setScissor(r.x, vy, r.w, r.h);
    if (quadMat.raw) quadMat.uniforms.t.value = mirrorRTs[i].texture; else quadMat.map = mirrorRTs[i].texture;
    renderer.render(quadScene, quadCam);
    mirrorFrames[i].style.cssText = `left:${r.x - 3}px;top:${r.y - 3}px;width:${r.w}px;height:${r.h}px`;
  });
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadowAuto;
}
// v43：下雨路面濕：車輪後面噴水霧（車速越快越多）
const SPRAY_N = LOWQ ? 0 : 420, spPos = new Float32Array(SPRAY_N * 3), spVel = new Float32Array(SPRAY_N * 3), spLife = new Float32Array(SPRAY_N);
const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
const spTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const spray = new THREE.Points(spGeo, new THREE.PointsMaterial({ map: spTex, size: 0.9, transparent: true, opacity: 0.32, depthWrite: false, color: 0xc8d2dc }));
spray.frustumCulled = false; scene.add(spray); let spIdx = 0;
for (let i = 0; i < SPRAY_N; i++) spPos[i * 3 + 1] = -999;
function updateSpray(dt) {
  if (!SPRAY_N) return;
  const on = S.mode === 'drive' && env.state.wet && Math.abs(S.v) > 6 && !S.tunNear;
  if (on) {
    const n = Math.min(14, Math.round(Math.abs(S.v) * 0.35)), fx = Math.sin(S.heading), fz = Math.cos(S.heading), tx = Math.sin(S.trailerHeading), tz = Math.cos(S.trailerHeading), rx = fz, rz = -fx;
    const spots = [-0.7, ...(S.coupled ? [-10.7, -12] : [])];
    for (let k = 0; k < n; k++) {
      const off = spots[k % spots.length], side = k % 2 ? 1 : -1, i = spIdx++ % SPRAY_N, onT = off < -5;
      const bx = onT ? S.x - tx * -off : S.x + fx * off, bz = onT ? S.z - tz * -off : S.z + fz * off;
      spPos[i * 3] = bx + rx * side * 1.15 + (Math.random() - 0.5) * 0.3; spPos[i * 3 + 1] = S.y + 0.3; spPos[i * 3 + 2] = bz + rz * side * 1.15 + (Math.random() - 0.5) * 0.3;
      const back = Math.abs(S.v) * 0.25; spVel[i * 3] = -(onT ? tx : fx) * back + rx * side * 0.8 + (Math.random() - 0.5); spVel[i * 3 + 1] = 1.2 + Math.random() * 1.5; spVel[i * 3 + 2] = -(onT ? tz : fz) * back + rz * side * 0.8 + (Math.random() - 0.5);
      spLife[i] = 0.7;
    }
  }
  for (let i = 0; i < SPRAY_N; i++) {
    if (spLife[i] <= 0) continue;
    spLife[i] -= dt; spVel[i * 3 + 1] -= 3 * dt;
    spPos[i * 3] += spVel[i * 3] * dt; spPos[i * 3 + 1] += spVel[i * 3 + 1] * dt; spPos[i * 3 + 2] += spVel[i * 3 + 2] * dt;
    if (spLife[i] <= 0) spPos[i * 3 + 1] = -999;
  }
  spGeo.attributes.position.needsUpdate = true;
}
// v30：駕駛座看出去的擋風玻璃雨滴（開雨刷會刷掉）
const wsCv = document.createElement('canvas'); wsCv.id = 'windshieldDrops'; document.body.appendChild(wsCv);
const wsCtx = wsCv.getContext('2d'); const drops = []; let wsWipe = 0;
function drawWindshield(dt) {
  const on = document.body.classList.contains('cab-view') && (rainyW(envOf('weather')) || envOf('weather') === 'snow') && !S.tunNear;
  wsCv.style.display = on ? 'block' : 'none';
  if (!on) { drops.length = 0; return; }
  const W = window.innerWidth, H = window.innerHeight;
  if (wsCv.width !== W || wsCv.height !== H) { wsCv.width = W; wsCv.height = H; }
  const snowy = envOf('weather') === 'snow';
  const rate = (snowy ? 14 : 40) * (1 + Math.abs(S.v) / 15);
  for (let k = Math.floor(rate * dt + Math.random()); k > 0; k--) if (drops.length < 260) drops.push({ x: Math.random() * W, y: Math.random() * H * 0.62, r: (snowy ? 2.5 : 1.5) + Math.random() * (snowy ? 4 : 3.5), a: 0 });
  // 雨刷掃過去：從左到右刷掉
  if (S.wipers) {
    wsWipe = (wsWipe + dt * 1.6) % 2;
    const sweep = wsWipe < 1 ? wsWipe : 2 - wsWipe, xw = sweep * W;
    for (let i = drops.length - 1; i >= 0; i--) if (Math.abs(drops[i].x - xw) < W * 0.08) drops.splice(i, 1);
  }
  // 開快一點，雨滴會往上往旁邊流
  for (const d of drops) { d.a = Math.min(1, d.a + dt * 4); if (!snowy && Math.abs(S.v) > 8) { d.y -= Math.abs(S.v) * dt * 2; d.x += (d.x - W / 2) * dt * 0.08; } }
  for (let i = drops.length - 1; i >= 0; i--) if (drops[i].y < -10) drops.splice(i, 1);
  wsCtx.clearRect(0, 0, W, H);
  for (const d of drops) {
    wsCtx.globalAlpha = d.a * (snowy ? 0.85 : 0.55);
    wsCtx.fillStyle = snowy ? 'rgba(245,248,255,.9)' : 'rgba(190,205,220,.35)';
    wsCtx.beginPath(); wsCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2); wsCtx.fill();
    if (!snowy) { wsCtx.fillStyle = 'rgba(255,255,255,.7)'; wsCtx.beginPath(); wsCtx.arc(d.x - d.r * 0.35, d.y - d.r * 0.35, d.r * 0.3, 0, Math.PI * 2); wsCtx.fill(); }
  }
  wsCtx.globalAlpha = 1;
}
// 儀表板螢幕、導航螢幕：用 HUD 的儀表和小地圖畫面
let clusterTex = null, navTex = null;
function updateCabScreens() {
  if (!rig.screenMats || !rig.screenMats.cluster) return;
  if (!clusterTex) { clusterTex = new THREE.CanvasTexture(cabCv); clusterTex.colorSpace = THREE.SRGBColorSpace; navTex = new THREE.CanvasTexture(mapCv); navTex.colorSpace = THREE.SRGBColorSpace; }
  if (rig.screenMats.cluster.map !== clusterTex) { rig.screenMats.cluster.map = clusterTex; rig.screenMats.cluster.needsUpdate = true; rig.screenMats.nav.map = navTex; rig.screenMats.nav.needsUpdate = true; }
  if (S.cam === 2) { clusterTex.needsUpdate = true; navTex.needsUpdate = true; }
}
window.addEventListener('resize', resize);
const clock = new THREE.Clock();
const focus = new THREE.Vector3();
let warm = false, wasHidden = false;
function loop() {
  const raw = clock.getDelta();
  if (!warm) { requestAnimationFrame(loop); return; } // v51：還在準備畫面，先不畫（不然會卡住不動）
  if (document.hidden) wasHidden = true; else if (wasHidden) wasHidden = false; // 切到別的分頁回來那一格不算
  else if (skipPerf > 0) skipPerf--; // v81：剛換縣市那幾格很久，不算卡（不要因此降畫質）
  else if (raw < 5) perfTick(Math.min(raw, 0.5)); // 一格超過 1 秒也要算進去（越卡越要降）
  frame(Math.min(raw, 0.05));
  requestAnimationFrame(loop);
}
function frame(dt) {
  S.time += dt;
  if (S.hornT > 0) S.hornT -= dt;
  if (S.pendingPark && (!S.parked || Math.hypot(S.x - S.parked.x, S.z - S.parked.z) > 70)) { S.parked = S.pendingPark; S.pendingPark = null; }
  S.paused = S.mode === 'drive' && (!$('#menuPanel').classList.contains('hidden') || !$('#mapPanel').classList.contains('hidden') || !$('#regionPanel').classList.contains('hidden'));
  if (S.paused) { releaseAll(); if (!$('#mapPanel').classList.contains('hidden')) renderMap(); }
  if (S.mode === 'drive' && !S.paused) {
    // v40：物理用固定步長（每秒 120 次），畫面快慢不影響開車手感
    // v72：每格剛好切成整數步（原本會剩零頭，畫面會一頓一頓的）
    const n = Math.max(1, Math.min(8, Math.ceil(dt * 120 - 0.01))); carCircles = null; for (let i = 0; i < n; i++) drive(dt / n);
    checkMission(dt); updateEngine(dt);
  }
  else Snd.update({ rpm: 600, throttle: 0, speed: 0, surface: 'road', rain: false, running: S.mode !== 'title' || Snd.ctx, inside: false, quiet: GARAGE_QUIET });
  if (S.stuckShow && (S.mode !== 'drive' || S.paused)) { S.stuckShow = false; S.stuckT = 0; unstickEl.classList.add('hidden'); }
  S.shake = Math.max(0, S.shake - dt * 2.5);
  placeRig();
  // 輪子、方向盤、雨刷
  for (const w of rig.spins) w.rotation.x = S.wheelAngle;
  for (const w of rig.trailerSpins) w.rotation.x = S.wheelAngle;
  for (const f of rig.front) f.rotation.y = S.steer;
  rig.steeringWheel.rotation.z = -S.steer * 7;
  if (S.wipers) S.wiperT += dt * (env.state.weather === 'storm' || env.state.weather === 'heavy' ? 3.6 : 2.6); // 大雨刷快一點
  if (S.wipers && S.mode === 'drive') { const ph = Math.floor(S.wiperT / Math.PI); if (ph !== S.wiperPh) { S.wiperPh = ph; Snd.wiper(S.cam === 2); } } // v37：雨刷刷過去的聲音
  if (env.state.thunder) { env.state.thunder = false; if (S.mode !== 'title') Snd.thunder(env.state.thunderDist || 0.5); }
  const wa = S.wipers ? (1 - Math.cos(S.wiperT)) * 0.85 : Math.max(0, Math.abs(rig.wipers[0] ? rig.wipers[0].rotation.z : 0) - dt * 3) ;
  rig.wipers.forEach((w) => { w.rotation.z = -wa; if (w.userData.sign) w.rotation.z = wa * -w.userData.sign; }); // 寫實模型的雨刷：左右各自的方向
  // 方向燈閃爍
  if (S.ind) { S.blinkT += dt; const b = (S.blinkT % 0.8) < 0.4; if (b !== S.blink) { S.blink = b; Snd.tick(b); } } else S.blink = false;
  const braking = S.mode === 'drive' && (S.wrongBrake || (input.down && (S.gear > 0 || S.revSel)) || (input.up && S.gear < 0 && !S.revSel) || Math.abs(S.v) < 0.05);
  setTruckLights({ head: S.lights, brake: braking, indL: S.blink && (S.ind === 'L' || S.ind === 'H'), indR: S.blink && (S.ind === 'R' || S.ind === 'H'), reverse: S.gear < 0 });
  const lightsOn = S.lights && !showing();
  rig.spots.forEach((s) => { s.intensity = lightsOn ? (S.mode === 'title' ? 34 : S.highBeam ? 95 : 140) * (rig.spots.length === 1 ? 1.7 : 1) : 0; s.distance = S.highBeam ? 160 : 90; s.angle = S.highBeam ? 0.42 : 0.5; s.target.position.y = S.highBeam ? 6 : 0; }); // 遠燈：抬高光束（截止線跟著抬高）
  if (rig.dome) rig.dome.intensity = S.dome && !inGarage() ? (rig.realModel ? 9 : 2.4) : 0;
  if (rig.fill) rig.fill.intensity = S.mode === 'drive' && S.cam === 2 ? (9 * (1 - env.state.night) + 1.2) * (env.state.wet ? 0.6 : 1) : 0;
  if (S.mode === 'drive' && Math.abs(S.v) > 20) S.shake = Math.max(S.shake, Math.min(0.055, (Math.abs(S.v) - 20) * 0.003)); // v39：高速時鏡頭輕微震動
  // v32：大燈光錐＋照在路面上的光斑（越暗越明顯；下雨霧天光錐更清楚）
  const beamK = lightsOn && S.mode === 'drive' ? clamp(env.state.night * 1.1 + (env.state.weather === 'fog' || rainyW(env.state.weather) ? 0.25 : 0), 0, 1) : 0;
  // 鏡頭在車頭前面（車頭視角）時光錐調淡，不然整個畫面白掉
  const camAhead = (camera.position.x - S.x) * Math.sin(S.heading) + (camera.position.z - S.z) * Math.cos(S.heading) > rig.frontZ;
  for (const b of rig.beams) { b.visible = beamK > 0.02; b.material.opacity = b.userData.base * beamK * (S.highBeam ? 1.25 : 1) * (camAhead && b.userData.base < 0.3 ? 0.18 : 1); b.scale.set(1, S.highBeam ? 1.5 : 1, 1); }
  if (rig.chameleon) { const c = new THREE.Color().setHSL((S.time * 0.08) % 1, 0.85, 0.5); rig.paint.color.copy(c); rig.paintPlain.color.copy(c); if (rig.rimMat) rig.rimMat.color.copy(c); }
  if (rig.rainbowGlow) { const c = new THREE.Color().setHSL((S.time * 0.5) % 1, 1, 0.55); rig.glowMat.color.copy(c); rig.glowMat.userData.tube.color.copy(c); rig.glowLight.color.copy(c); }
  tickExtras(rig.extras, S.lights || showing(), S.time);
  if (rig.glowMat) rig.glowMat.opacity = showing() ? 0.85 : 0.28 + 0.62 * env.state.night; // 底盤燈：白天淡、晚上亮
  // 紅綠燈、車流、路燈光
  updateTrafficLights(S.time);
  updateWorldAnim(S.time, dt); if (!showing()) { updateTrees(camera.position); updateGrass(camera.position, S.time); updateScenery(camera.position, dt); updateStreetLife(dt, camera.position, S, env.state.wet); }
  updateDayCycle(dt);
  updateMeta(dt);
  updateSpray(dt);
  const pts = rigPoints(S.x, S.z, S.heading, S.trailerHeading);
  // 卡車在高架橋上時，橋下的車不用讓它（車流會比高度）
  const tPts = pts.map((p) => ({ ...p, y: S.y }));
  traffic.update(dt, S.time, tPts, env.state.night > 0.3);
  updateDispatchFleet(dt);
  traffic.updateFleet(save.company.fleetUnits, dt, S.time, save.company.name);
  updateHighway(dt, pts, traffic.positions(), Math.abs(S.v));
  lampT -= dt;
  if (lampT <= 0) {
    lampT = S.tunNear ? 0.2 : 0.5;
    if (showing()) lampLights.forEach((l, i) => { const p = SHOWROOM_LAMPS[LOWQ ? i * 3 : i]; l.color.setHex(showL.lamp); l.distance = 40; if (p) { l.position.copy(p); if (LOWQ) l.position.x = SHOWROOM.x; l.intensity = (LOWQ ? 260 : 80) * (showL.spot ? (LOWQ ? 0.6 : i === 4 ? 4 : 0.12) : showL.k / 80); } else l.intensity = 0; });
    else {
    const on = env.state.night > 0.3;
    const cand = [...(on ? lampPositions() : []), ...(S.tunNear ? TUNNEL_LAMPS : [])];
    const near = cand.map((p) => [p, (p.x - S.x) ** 2 + (p.y - S.y) ** 2 + (p.z - S.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, lampLights.length);
    lampLights.forEach((l, i) => { l.color.setHex(0xffc98a); l.distance = 30; if (near[i]) { l.position.copy(near[i][0]); l.intensity = S.tunNear ? 120 : 260; } else l.intensity = 0; });
    }
  }
  if (showing()) focus.set(SHOWROOM.x, SHOWROOM.y, SHOWROOM.z); else focus.set(S.x, S.y, S.z);
  updateCamera(dt);
  insp.update(dt); env.update(dt, focus, camera.position, !showing() && inTunnel(camera.position.x, camera.position.y, camera.position.z));
  if (showing() && env.state.envBase) scene.environmentIntensity = env.state.envBase * showL.env;
  if (LOWQ && showing()) { env.hemi.intensity = Math.max(env.hemi.intensity, 1.6); scene.environmentIntensity = Math.max(scene.environmentIntensity, 0.55); } // 手機改裝廠燈少，補一點環境光（晚上才不會黑）
  net.tick(); remotes.update(dt, net, camera, S.mode === 'drive', modelsReady, env.state.night, S.time); netHud(dt);
  if (S.mode === 'drive') updateHud(dt);
  updateCabScreens();
  env.setCabClip(document.body.classList.contains('cab-view'));
  drawWindshield(dt);
  const fov = baseFov(); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (post) {
    // 太慢（平均一格超過 30 毫秒）：先關掉角落陰影
    if (S.time > 8) post.slow = post.slow * 0.99 + (dt > 0.03 ? 1 : 0) * 0.01; // 開始玩 8 秒後才算，載入時的卡頓不算
    if (post.slow > 0.75 && post.gtao && post.gtao.enabled) { post.gtao.enabled = false; console.info('畫面太慢，關掉環境光遮蔽'); }
    updatePost(post, { night: env.state.night, focusDist: camera.position.distanceTo(focus), cabView: S.cam === 2 || showing() });
    if (wetRefl) wetRefl.update(camera, dt, env.state.wet && !showing(), env.state.wet, showing() ? camera.position.y > SHOWROOM.y + 0.2 : camera.position.y > 0.3 && camera.position.y < 60 && inCity(camera.position.x, camera.position.z), showing() ? SHOWROOM.y : null);
    post.composer.render(dt);
  } else renderer.render(scene, camera);
  renderMirrors();
}

// ================= v31：成就、新手教學、設定／存檔選單、效能自動調整 =================
const ACH = [
  { id: 'first', ic: '🚚', n: '第一趟', d: '完成第一趟送貨', rw: 100, ok: () => save.deliveries >= 1 },
  { id: 'ten', ic: '📦', n: '小小運輸員', d: '送貨 10 趟', rw: 300, ok: () => save.deliveries >= 10 },
  { id: 'fifty', ic: '🏅', n: '運輸達人', d: '送貨 50 趟', rw: 1200, ok: () => save.deliveries >= 50 },
  { id: 'star5', ic: '⭐', n: '五星司機', d: '拿到一次五顆星評價', rw: 200, ok: () => save.flags?.star5 },
  { id: 'lumber', ic: '🌲', n: '上山送貨', d: '把貨送到國道盡頭山上的送貨點（要過收費站和隧道）', rw: 300, ok: () => save.flags?.lumber },
  { id: 'quay', ic: '⚓', n: '港口卡車', d: '把貨送到港口的貨櫃中心', rw: 200, ok: () => save.flags?.quay },
  { id: 'heavy', ic: '🏋️', n: '大力士', d: '載 24 噸以上送達', rw: 250, ok: () => save.flags?.heavy },
  { id: 'night', ic: '🌙', n: '夜班司機', d: '晚上送達一趟', rw: 200, ok: () => save.flags?.night },
  { id: 'snow', ic: '❄️', n: '雪地老手', d: '下雪天送達一趟', rw: 300, ok: () => save.flags?.snow },
  { id: 'cab', ic: '🚘', n: '真正的司機', d: '用駕駛座視角開 1 公里', rw: 200, ok: () => (save.flags?.cabDist || 0) >= 1000 },
  { id: 'mod', ic: '🔧', n: '改裝入門', d: '買第一個改裝零件', rw: 100, ok: () => save.owned.length >= 1 },
  { id: 'mod10', ic: '🎨', n: '改裝狂', d: '買 10 個改裝零件', rw: 500, ok: () => save.owned.length >= 10 },
  { id: 'fleet', ic: '🚛', n: '開公司', d: '買第一台營運卡車', rw: 300, ok: () => save.company.trucks >= 2 },
  { id: 'hire3', ic: '👷', n: '挖角高手', d: '雇用一位三星司機', rw: 300, ok: () => save.company.fleetUnits.some((u) => u.skill >= 3) },
  { id: 'wh', ic: '🏬', n: '物流中心', d: '蓋好倉庫', rw: 300, ok: () => (save.company.warehouse || 0) >= 1 },
  { id: 'rich', ic: '💰', n: '小富翁', d: '金幣累積到 10000', rw: 500, ok: () => !save.testBak && save.coins >= 10000 },
];
let metaT = 0, fpsEma = 1 / 60, fpsShowT = 0, prBase = renderer.getPixelRatio(), pr = prBase, prT = 0;
function updateMeta(dt) {
  // 駕駛座里程
  if (S.mode === 'drive' && S.cam === 2) { save.flags = save.flags || {}; save.flags.cabDist = (save.flags.cabDist || 0) + Math.abs(S.v) * dt; }
  updateTutorial(dt);
  metaT += dt; if (metaT < 1.5 || S.mode !== 'drive') return; metaT = 0; // 開車時才跳成就
  if (save.loan > 0) { save.loanT = (save.loanT || 0) + 1.5; if (save.loanT >= 300) { save.loanT = 0; const it = Math.ceil(save.loan * 0.02); money(-it, '利息', '貸款利息'); persist(); toast(`🏦 貸款利息 −${it}`, 1400); } }
  save.ach = save.ach || [];
  for (const a of ACH) if (!save.ach.includes(a.id) && a.ok()) {
    save.ach.push(a.id); money(a.rw, '獎勵', '成就 ' + a.n); persist(); updateCoins(); Snd.buy();
    toast(`🏆 達成成就「${a.n}」！獎勵 +${a.rw} 金幣`, 3200); break; // 一次跳一個，比較看得清楚
  }
}
// 效能：真實的每格時間（不是遊戲的 dt），太慢就降低解析度、夠快再調回來
function perfTick(realDt) {
  fpsEma = fpsEma * 0.95 + realDt * 0.05;
  if (save.settings.fps) { fpsShowT -= realDt; if (fpsShowT <= 0) { fpsShowT = 0.5; $('#fpsBox').textContent = `${Math.round(1 / fpsEma)} FPS｜解析度 ${Math.round(pr / prBase * 100)}%`; } }
  $('#fpsBox').classList.toggle('hidden', !save.settings.fps);
  if (S.mode === 'title') return;
  if (inGarage()) { prT = 0; fpsEma = 1 / 60; return; } // v64：改裝廠一直重做車子，不算卡
  prT += realDt; if (prT < 2) return;
  if (fpsEma > (IS_TOUCH ? 1 / 40 : 1 / 28) && pr > Math.min(prBase, Math.max(0.6, prBase * 0.55)) + 0.001) { pr = Math.max(Math.min(prBase, 0.6), pr - 0.1); prT = 0; applyPR(); }
  S.slowT = fpsEma > 1 / 22 ? (S.slowT || 0) + realDt : 0; // 要連續卡 8 秒才問（剛進遊戲的頓一下不算）
  if (S.slowT > 8 && pr <= Math.min(prBase, Math.max(0.6, prBase * 0.55)) + 0.01 && !LOWQ && !S.qWarned) { // 解析度降到底還是卡：問要不要降畫質
    S.qWarned = true; $('#modelError').innerHTML = `<h3>🐢 畫面太卡了</h3><p>現在每秒只有 ${Math.max(1, Math.round(1 / fpsEma))} 格。要不要降低畫質？（進度會先存好，重新載入約 10 秒）</p><div class="opts"><button class="opt sel" data-me="lowq">降低畫質</button><button class="opt" data-me="envok">先不要</button></div>`; $('#modelError').classList.remove('hidden');
  }
  else if (fpsEma < 1 / 56 && pr < prBase && prT > 8) { pr = Math.min(prBase, pr + 0.1); prT = 0; applyPR(); }
}
function applyPR() { renderer.setPixelRatio(pr); if (post) post.composer.setPixelRatio(Math.min(pr, GQ.postPR)); resize(); }
// ---- v45：畫質測試場景：同一台卡車在 6 種情境下拍照、量效能 ----
async function runQualityTest() {
  if (S.mode !== 'drive') { if (S.mode === 'title') { if (startDriving() === false) return; } else { toast('先回到開車畫面再測', 1500); return; } }
  closeMenu(); toast('📸 畫質測試中，約 20 秒，請不要操作…', 3000);
  const keep = { time: save.settings.time, weather: save.settings.weather, cam: S.cam, x: S.x, z: S.z, y: S.y, h: S.heading, th: S.trailerHeading, lights: S.lights, lm: S.lightsManual };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fps = (ms) => Promise.race([new Promise((r) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(tick); else r(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(tick); }), new Promise((r) => setTimeout(() => r(null), ms + 600))]); // 分頁在背景時量不到 FPS
  const hp = HW_PTS[Math.floor(HW_PTS.length * 0.22)], hp2 = HW_PTS[Math.floor(HW_PTS.length * 0.22) + 3];
  const scenes = [
    { n: '晴天白天', time: 'day', weather: 'clear', cam: 0 },
    { n: '黃昏', time: 'dusk', weather: 'clear', cam: 5 },
    { n: '夜間', time: 'night', weather: 'clear', cam: 4, lights: true },
    { n: '大雨', time: 'day', weather: 'heavy', cam: 0, lights: true },
    { n: '高速公路', time: 'day', weather: 'clear', cam: 0, hw: true },
    { n: '駕駛室內部', time: 'day', weather: 'clear', cam: 2 },
  ];
  const res = [];
  for (const sc of scenes) {
    save.settings.time = sc.time; save.settings.weather = sc.weather; S.lightsManual = !!sc.lights; if (sc.lights) S.lights = true; applyEnv();
    if (sc.hw && hp && hp2) { S.x = hp.x; S.z = hp.z; S.heading = S.trailerHeading = Math.atan2(hp2.x - hp.x, hp2.z - hp.z); S.y = groundAt(S.x, S.z); } else { S.x = keep.x; S.z = keep.z; S.y = keep.y; S.heading = keep.h; S.trailerHeading = keep.th; }
    S.v = 0; S.cam = sc.cam; camInit = false; S.cine = null;
    await wait(900);
    const f = await fps(1500);
    // 一格的實際花費時間（CPU＋送出 GPU），跟螢幕更新率無關
    const t0 = performance.now(); for (let i = 0; i < 10; i++) frame(1 / 60); const ms = (performance.now() - t0) / 10;
    renderer.info.autoReset = false; renderer.info.reset(); frame(1 / 60); const info = { ...renderer.info.render }; renderer.info.autoReset = true; // 一整格（含後製、後照鏡）的繪製次數
    let img = ''; try { if (post) post.composer.render(0); else renderer.render(scene, camera); const c = document.createElement('canvas'); c.width = 320; c.height = 180; c.getContext('2d').drawImage(renderer.domElement, 0, 0, 320, 180); img = c.toDataURL('image/jpeg', 0.8); } catch (e) { img = ''; }
    res.push({ n: sc.n, fps: f == null ? '—' : Math.round(f), ms: ms.toFixed(1), calls: info.calls, tris: info.triangles, img });
  }
  // 還原
  Object.assign(save.settings, { time: keep.time, weather: keep.weather }); S.lights = keep.lights; S.lightsManual = keep.lm; applyEnv();
  Object.assign(S, { x: keep.x, z: keep.z, y: keep.y, heading: keep.h, trailerHeading: keep.th, cam: keep.cam }); camInit = false;
  window.__qtest = res.map(({ img, ...r }) => r);
  openMenu('settings');
  const out = $('#qtestOut');
  if (out) out.innerHTML = `<div class="qtest">${res.map((r) => `<figure>${r.img ? `<img src="${r.img}" alt="${r.n}">` : ''}<figcaption><b>${r.n}</b>　${r.fps} FPS　每格 ${r.ms} 毫秒　繪製 ${r.calls} 次　${(r.tris / 1000).toFixed(0)}k 三角形</figcaption></figure>`).join('')}</div><div class="studio-note">畫質：${GQ.label}　解析度倍率 ${renderer.getPixelRatio().toFixed(2)}　顯示卡記憶體：貼圖 ${renderer.info.memory.textures} 張、模型 ${renderer.info.memory.geometries} 個</div>`;
}
// ---- 新手教學 ----
const TUT = [
  { t: '按住 ↑（平板按右下「油門」）往前開', ok: () => S.v > 3 },
  { t: '按 ← →（平板按「方向盤」）轉個彎', ok: () => (S.tutTurn || 0) > 1.2 },
  { t: '按 ↓（平板按「煞車」）把車停下來', ok: () => S.tutMoved && Math.abs(S.v) < 0.3 },
  { t: '跟著橘色導航線開到裝貨區，車頭對齊拖車、慢慢倒車到拖車前面，按 F（平板按 🔗）接上拖車', ok: () => S.mission && S.mission.stage === 'deliver', sub: '上面會告訴你還差幾公尺' },
  { t: '裝好了！現在把貨送到目的地，停進黃色框就會卸貨', ok: () => save.deliveries > (S.tutStartDel ?? 0), sub: '轉彎和下坡要慢慢開，貨物才不會壞' },
];
function startTutorial() { S.tut = 0; S.tutTurn = 0; S.tutMoved = false; S.tutStartDel = save.deliveries; save.flags = save.flags || {}; save.flags.tutSeen = true; persist(); showTut(); }
function showTut() {
  const box = $('#tutBox');
  if (S.tut == null) { box.classList.add('hidden'); return; }
  const st = TUT[S.tut];
  box.innerHTML = `🎓 第 ${S.tut + 1}／${TUT.length} 步：${st.t}${st.sub ? `<small>${st.sub}</small>` : ''}<br><button id="tutSkip">跳過教學</button>`;
  box.classList.remove('hidden');
}
function updateTutorial(dt) {
  if (S.tut == null || S.mode !== 'drive') return;
  if (Math.abs(S.steer) > 0.2 && Math.abs(S.v) > 2) S.tutTurn += dt;
  if (Math.abs(S.v) > 4) S.tutMoved = true;
  if (TUT[S.tut].ok()) {
    S.tut++; Snd.coin();
    if (S.tut >= TUT.length) { S.tut = null; money(200, '獎勵', '教學完成'); persist(); updateCoins(); popup('🎓 教學完成！+200'); toast('🎉 你已經會開大卡車了！之後按上方「📋 接單」挑你想送的貨', 4000); }
    showTut();
  }
}
$('#tutBox').addEventListener('click', (e) => { if (e.target.closest('#tutSkip')) { S.tut = null; showTut(); Snd.click(); } });
// ---- 選單：成就、設定、存檔 ----
let menuTab = 'ach';
function renderTitleStats() {
  const j = save.jobs || { done: 0, stars: 0 };
  const odo = save.odo || 0;
  renderTitleCard();
  const ms = S.mission ? `<span class="ts-m">任務 <b>${escapeHtml(S.mission.cargo || '')}</b></span>` : '';
  $('#tStats').innerHTML = `<span>公司 <b>${escapeHtml(save.company.name)}</b></span><span>卡車 <b>${save.company.trucks}</b> 台</span>${save.loan ? `<span>貸款 <b>${save.loan.toLocaleString()}</b></span>` : ''}${ms}<span>等級 <b>${levelOf(save.xp || 0).lv}</b></span><span>金幣 <b>${save.coins.toLocaleString()}</b></span><span>里程 <b>${(odo / 1000).toLocaleString('zh-TW', { maximumFractionDigits: 1 })} km</b></span>${save.deliveries ? `<span>送貨 <b>${save.deliveries}</b> 趟${j.done ? `　★ <b>${(j.stars / j.done).toFixed(1)}</b>` : ''}</span>` : ''}<span>成就 <b>${(save.ach || []).length}／${ACH.length}</b></span>`;
}
// v59：主選單右邊的車輛資料
function renderTitleCard() {
  const t = save.truck, q = summary(t), pct = (v) => Math.round(v * 100), bar = (n, v, c) => `<div class="tc-bar"><span>${n}</span><i><b style="width:${pct(v)}%;background:${c}"></b></i><em>${pct(v)}%</em></div>`;
  $('#tCard').innerHTML = `<div class="tc-kick">目前車輛</div><h2>${escapeHtml(t.name || 'XC卡車改裝')}</h2><div class="tc-sub">${itemOf('cabStyle', t.cabStyle)?.name || '歐式標準'}　${q.axle}</div>
    <div class="tc-grid"><div><b>${q.hp}</b><small>匹馬力</small></div><div><b>${q.gears}</b><small>速變速箱</small></div><div><b>${q.fuel ? q.fuel + '%' : '原廠'}</b><small>油耗</small></div></div>
    <dl><dt>引擎</dt><dd>${itemOf('engine', t.engine)?.name || ''}</dd><dt>渦輪</dt><dd>${itemOf('turbo', t.turbo)?.name || ''}</dd><dt>懸吊</dt><dd>${q.susp}</dd><dt>煞車</dt><dd>${q.brake}</dd><dt>輪胎</dt><dd>${itemOf('tires', t.tires)?.name || ''}</dd><dt>烤漆</dt><dd>${itemOf('paint', t.paint)?.name || ''}</dd></dl>
    ${bar('車況', 1 - save.damage, '#5fd08a')}${bar('油量', save.fuel, '#ffb547')}${bar('清潔', 1 - save.dirt, '#6db8ff')}
    <div class="tc-btns"><button data-tc="chassis">看底盤</button><button data-tc="engine">看引擎</button><button data-tc="light">切換燈光</button></div>`;
}
$('#tCard').addEventListener('click', (e) => { const b = e.target.closest('[data-tc]'); if (!b) return; Snd.init(); if (b.dataset.tc === 'light') { nextShowLight(); return; } goGarageTab('under'); if (inGarage()) { insp.open(b.dataset.tc); if (b.dataset.tc === 'chassis') { insp.setLift(true); underView(); } } });
function openMenu(tab) { menuTab = tab; renderMenu(); $('#menuPanel').classList.remove('hidden'); Snd.click(); }
function closeMenu() { $('#menuPanel').classList.add('hidden'); renderTitleStats(); }
function renderMenu() {
  const tabs = [...(S.mode === 'drive' ? [['pause', '⏸ 暫停']] : []), ['net', '👥 一起玩'], ['career', '🎖 生涯'], ['money', '💰 財務'], ['drive', '🕹 駕駛'], ['settings', '⚙️ 設定'], ['save', '💾 存檔'], ['ach', '🏆 成就'], ['help', '🎓 說明']];
  if (menuTab === 'pause' && S.mode !== 'drive') menuTab = 'ach';
  let h = `<div class="mp-head"><span>選單</span><button id="mpClose">關閉</button></div><div class="mp-tabs">${tabs.map(([k, n]) => `<button data-mtab="${k}" class="${menuTab === k ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
  const opt = (k, v, label) => `<button class="opt ${save.settings[k] === v ? 'sel' : ''}" data-set="${k}" data-val="${v}">${label}</button>`;
  if (menuTab === 'pause') {
    h += `<div class="studio-note">遊戲暫停中（按 Esc 繼續）</div>
      <button class="big-act gold" data-act="resume">▶ 繼續開車</button>
      <button class="big-act" data-act="jobs">📋 工作任務（接單）</button>
      <button class="big-act" data-act="netmenu">👥 一起玩（連線）</button>
      <button class="big-act" data-act="map">🗺 世界地圖</button>
      <button class="big-act" data-act="money">💰 財務（貸款、收支帳本）</button>
      <button class="big-act" data-act="garage">🔧 改裝廠（要先停車）</button>
      <button class="big-act" data-act="title">🏠 回主選單</button>`;
  } else if (menuTab === 'net') {
    h += netMenuHtml();
  } else if (menuTab === 'career') {
    const L = levelOf(save.xp || 0), j = save.jobs || { done: 0, stars: 0 }, earned = (save.ledger || []).filter((e) => e.cat === '送貨').reduce((a, e) => a + e.v, 0);
    const title = L.lv >= 15 ? '傳奇運輸王' : L.lv >= 10 ? '資深老司機' : L.lv >= 6 ? '專業司機' : L.lv >= 3 ? '正式司機' : '見習司機';
    h += `<div class="career-head"><div class="career-lv">${L.lv}<small>等級</small></div><div><b style="font-size:20px">${escapeHtml(save.truck.name || 'XC卡車改裝')}｜${title}</b><div class="studio-note" style="margin:2px 0">${escapeHtml(save.company.name)}　經驗值 ${L.cur} / ${L.need}</div><div class="xpbar"><i style="width:${Math.round(L.cur / L.need * 100)}%"></i></div></div></div>
      <div class="cstats"><div><small>送貨趟數</small><b>${save.deliveries}</b></div><div><small>平均評價</small><b>${j.done ? '⭐ ' + (j.stars / j.done).toFixed(1) : '—'}</b></div><div><small>總里程</small><b>${((save.odo || 0) / 1000).toFixed(1)} 公里</b></div>
      <div><small>現金</small><b>💰 ${save.coins.toLocaleString()}</b></div><div><small>貸款</small><b>${(save.loan || 0).toLocaleString()}</b></div><div><small>公司卡車</small><b>${save.company.trucks} 台</b></div>
      <div><small>最近送貨收入</small><b>${earned.toLocaleString()}</b></div><div><small>成就</small><b>${(save.ach || []).length} / ${ACH.length}</b></div><div><small>收藏卡車</small><b>${save.fleet.length} 台</b></div></div>
      <div class="studio-note" style="margin-top:6px"><b>🏠 車庫據點</b>（每間 ${GARAGE_PRICE.toLocaleString()}）：按 🔄 回廠會回到最近的車庫；停在車庫的裝卸區可以半價加油、修車。</div>
      <div class="opts" style="margin-bottom:8px">${DEPOTS.map((d, i) => (save.garages || []).includes(i) ? `<button class="opt sel" disabled>✅ ${d.emoji} ${d.name}</button>` : `<button class="opt" data-act="garage-${i}">${d.emoji} ${d.name}</button>`).join('')}</div>
      <div class="unlock"><b>等級解鎖：</b>${Object.entries(CAT_LEVEL).map(([c, l]) => `${L.lv >= l ? '✅' : '🔒'} 等級 ${l}「${c}」`).join('　')}<br>送貨經驗值：基本 60 ＋ 運費 ÷ ${8 * PAY_RATE} ＋ 每顆星 25（危險品、重型機械再加 60）</div>`;
  } else if (menuTab === 'drive') {
    h += `<div class="set-row"><span>手機方向操控</span><div class="opts">${opt('wheel', 'btn', '左右按鈕')}${opt('wheel', 'slide', '左右滑桿')}</div></div>`;
    h += `<div class="set-row"><span>倒車輔助（推哪邊車尾就往哪邊，放開自動拉直）</span><div class="opts">${opt('revAssist', true, '開')}${opt('revAssist', false, '關（真實）')}</div></div>
      <div class="set-row"><span>路面導航箭頭</span><div class="opts">${opt('ar', true, '開')}${opt('ar', false, '關')}</div></div>
      <div class="set-row"><span>氣壓煞車（真實：連續踩煞車氣會不夠，要等）</span><div class="opts">${opt('air', true, '開')}${opt('air', false, '關（簡單）')}</div></div>
      <div class="set-row"><span>變速箱（R 切換）</span><div class="opts">${opt('gearbox', 'auto', '自排')}${opt('gearbox', 'manual', '手排')}</div></div>
      <div class="set-row"><span>方向盤靈敏度</span><div class="opts">${opt('steer', 'low', '慢（穩）')}${opt('steer', 'normal', '標準')}${opt('steer', 'high', '快（靈活）')}</div></div>
      <div class="set-row"><span>鏡頭震動（高速、碰撞）</span><div class="opts">${opt('shake', true, '開')}${opt('shake', false, '關')}</div></div>
      <div class="set-row"><span>天暗自動開大燈</span><div class="opts">${opt('autoLights', true, '開')}${opt('autoLights', false, '關')}</div></div>
      <div class="set-row"><span>駕駛座後照鏡</span><div class="opts">${opt('mirrors', true, '開')}${opt('mirrors', false, '關')}</div></div>
      <div class="studio-note">鍵盤：W/S 油門煞車、A/D 轉向、C 換鏡頭、空白鍵手煞車、R 自排手排、Shift/Ctrl 升降檔、I 發動／熄火、V 定速巡航、L 大燈（再按遠燈）、X 雙黃燈。完整按鍵在「🎓 說明」。</div>`;
  } else if (menuTab === 'money') {
    const L = save.ledger || [], inc = L.filter((e) => e.v > 0).reduce((a, e) => a + e.v, 0), exp = L.filter((e) => e.v < 0).reduce((a, e) => a + e.v, 0);
    const byCat = {}; for (const e of L) byCat[e.cat] = (byCat[e.cat] || 0) + e.v;
    const tm = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    h += `<div class="fin-top"><div><small>現金</small><b>💰 ${save.coins.toLocaleString()}</b></div><div><small>貸款</small><b class="neg">${(save.loan || 0).toLocaleString()}</b></div><div><small>最近收入</small><b class="pos">+${inc.toLocaleString()}</b></div><div><small>最近支出</small><b class="neg">${exp.toLocaleString()}</b></div></div>
      <div class="studio-note">銀行貸款：每開車 5 分鐘收 2% 利息，最多借 50,000。錢夠了記得還。</div>
      <div class="opts fin-btns"><button class="opt" data-act="loan5k">借 5,000</button><button class="opt" data-act="loan20k">借 20,000</button><button class="opt" data-act="repay1k">還 1,000</button><button class="opt" data-act="repayAll">全部還清</button></div>
      <div class="studio-note">各類合計：${Object.entries(byCat).map(([k, v]) => `${k} <b class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${v.toLocaleString()}</b>`).join('　') || '還沒有紀錄'}</div>
      <div class="ledger">${L.slice(0, 60).map((e) => `<div><span>${tm(e.t)}</span><span>${escapeHtml(e.cat)}</span><span>${escapeHtml(e.note)}</span><b class="${e.v >= 0 ? 'pos' : 'neg'}">${e.v >= 0 ? '+' : ''}${e.v.toLocaleString()}</b></div>`).join('') || '<div>還沒有收支紀錄，去送貨賺錢吧！</div>'}</div>`;
  } else if (menuTab === 'ach') {
    const got = save.ach || [];
    h += `<div class="studio-note">完成成就會拿到金幣獎勵（${got.length}／${ACH.length}）</div>` + ACH.map((a) => `<div class="ach ${got.includes(a.id) ? '' : 'locked'}"><span class="ic">${a.ic}</span><div><b>${a.n}${got.includes(a.id) ? ' ✅' : ''}</b><small>${a.d}</small></div><span class="rw">💰 ${a.rw}</span></div>`).join('');
  } else if (menuTab === 'settings') {
    h += `<div class="set-row"><span>音量</span><input type="range" min="0" max="100" value="${Math.round((save.settings.volume ?? 1) * 100)}" data-vol></div>
      <div class="set-row"><span>畫質（換了會重新載入）</span><div class="opts">${opt('quality', 'ultra', 'ULTRA 極致')}${opt('quality', 'high', 'HIGH 高')}${opt('quality', 'mid', 'MEDIUM 中')}${opt('quality', 'low', 'LOW 低')}</div></div>
      ${GPU.soft ? '<div class="studio-note">⚠️ 瀏覽器沒有用到顯示卡，這次固定用 LOW。打開瀏覽器的「硬體加速」後才能調高。</div>' : ''}
      ${modelStatusHtml()}
      <div class="set-row"><span>卡車模型</span><div class="opts">${opt('glb', true, '寫實模型')}${opt('glb', false, '簡單模型')}</div></div>
      <div class="set-row"><span>光影後製（高、中畫質才有）</span><div class="opts">${opt('post', true, '開')}${opt('post', false, '關（比較順）')}</div></div>
      <div class="set-row"><span>配樂（sounds 資料夾有放音樂才會播）</span><div class="opts">${opt('music', true, '開')}${opt('music', false, '關')}</div></div>
      <div class="set-row"><span>變速箱（R 切換）</span><div class="opts">${opt('gearbox', 'auto', '自排')}${opt('gearbox', 'manual', '手排')}</div></div>
      <div class="set-row"><span>車流</span><div class="opts">${opt('traffic', 'few', '少')}${opt('traffic', 'normal', '中')}${opt('traffic', 'many', '多')}</div></div>
      <div class="set-row"><span>駕駛座後照鏡</span><div class="opts">${opt('mirrors', true, '開')}${opt('mirrors', false, '關')}</div></div>
      <div class="set-row"><span>顯示 FPS（畫面順不順）</span><div class="opts">${opt('fps', true, '開')}${opt('fps', false, '關')}</div></div>
      <div class="studio-note">畫面太卡時，遊戲會自動把解析度調低一點，順了再調回來。</div>
      <button class="big-act" data-act="qtest">📸 畫質測試（晴天、黃昏、夜間、大雨、高速公路、駕駛室）</button>
      <div id="qtestOut"></div>`;
  } else if (menuTab === 'save') {
    h += `<div class="studio-note">遊戲會自動存檔在這台裝置上。要換電腦或平板玩，先「匯出存檔」，到新的裝置再「匯入存檔」。</div>
      <div class="studio-note"><b>手動存檔位</b>（遊戲本身每次有變化都會自動存檔）</div>
      ${[1, 2, 3].map((n) => { let info = '空的'; try { const d = JSON.parse(localStorage.getItem(SAVE_KEY + '_slot' + n) || 'null'); if (d) info = `${new Date(d.t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}｜💰 ${Number(d.save.coins).toLocaleString()}｜送貨 ${d.save.deliveries} 趟`; } catch (e) { info = '讀不到'; } return `<div class="set-row"><span>存檔位 ${n}：${info}</span><div class="opts"><button class="opt" data-act="slot-save-${n}">存到這裡</button><button class="opt" data-act="slot-load-${n}">讀取</button></div></div>`; }).join('')}
      <button class="big-act gold" data-act="export">📤 匯出存檔（下載檔案）</button>
      <label class="big-act" style="text-align:center">📥 匯入存檔<input type="file" accept=".json,application/json" data-act="import" style="display:none"></label>
      <button class="big-act red" data-act="reset">🗑 重新開始新遊戲（全部歸零）</button>`;
  } else {
    h += `<div class="howto"><div><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> 油門／煞車（停住後按住＝倒車）／方向盤</div>
      <div><kbd>I</kbd> 發動／熄火　<kbd>V</kbd> 定速巡航　<kbd>空白鍵</kbd> 手煞車　<kbd>R</kbd> 自排／手排　<kbd>Shift</kbd><kbd>Ctrl</kbd> 手排升降檔（1 檔再降＝空檔 N → 倒檔 R）</div>
      <div><kbd>Q</kbd><kbd>E</kbd> 方向燈　<kbd>X</kbd> 警示燈　<kbd>L</kbd> 大燈（再按＝遠燈）　<kbd>K</kbd> 雨刷　<kbd>H</kbd> 喇叭　<kbd>J</kbd> 排氣煞車</div>
      <div><kbd>C</kbd> 換鏡頭（車尾／駕駛座／車頭／側面／自由／高空／路邊）　<kbd>滑鼠拖曳</kbd> 轉頭看　<kbd>滾輪</kbd> 遠近　<kbd>[</kbd><kbd>]</kbd> 高低　<kbd>O</kbd> 車內燈</div>
      <div><kbd>M</kbd> 世界地圖　<kbd>Esc</kbd> 遊戲選單</div>
      <div><kbd>T</kbd> 換時間　<kbd>Y</kbd> 換天氣　<kbd>G</kbd> 改裝廠　<kbd>N</kbd> 聲音　<kbd>Backspace</kbd> 回廠</div>
      <div class="tip">平板手機用畫面上的按鈕。按「📋 接單」到貨運市場挑貨物 → 開到裝貨區倒車接拖車（F）→ 跟著橘色導航線送到卸貨區停好就會自動卸貨。</div></div>
      <button class="big-act gold" data-act="tutorial">🎓 重新開始新手教學</button>
      <div class="studio-note">素材授權：卡車模型 "Tractor Unit"、"Long-Nose Truck"，建築、工業、街道、樹木模型（約 50 個）by vinish.dev（CC BY 4.0，有修改）；材質、天空 Poly Haven、ambientCG（CC0）；路上車輛 Kenney（CC0）；聲音 Pixabay。完整清單見 ASSET_CREDITS.md。</div>`;
  }
  $('#menuBody').innerHTML = h;
}
$('#menuBody').addEventListener('click', (e) => {
  if (e.target.closest('#mpClose')) { closeMenu(); return; }
  const tb = e.target.closest('[data-mtab]'); if (tb) { menuTab = tb.dataset.mtab; renderMenu(); Snd.click(); return; }
  const so = e.target.closest('[data-set]');
  if (so) {
    const k = so.dataset.set, raw = so.dataset.val, v = raw === 'true' ? true : raw === 'false' ? false : raw;
    if (save.settings[k] === v) return;
    save.settings[k] = v; persist(); Snd.click();
    if (k === 'music') Snd.setMusic(v);
    if (k === 'gearbox') refreshButtons();
    if (k === 'wheel') { stickEl.classList.toggle('slide', slideMode()); stickReset(); }
    if (k === 'quality' || k === 'traffic' || k === 'post' || k === 'glb') { location.reload(); return; }
    renderMenu(); return;
  }
  const nb = e.target.closest('[data-net]'); if (nb) { netAction(nb.dataset.net, nb.dataset.x); return; }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'netmenu') { menuTab = 'net'; renderMenu(); return; }
  if (act === 'export') {
    const blob = new Blob([JSON.stringify(save)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `XC卡車改裝存檔-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('📤 存檔已下載', 1800);
  } else if (act === 'reset') {
    if (confirm('真的要全部重新開始嗎？金幣、改裝、公司都會歸零，沒辦法復原。') && confirm('再確認一次：全部歸零？')) { localStorage.removeItem(SAVE_KEY); location.reload(); }
  } else if (act === 'loan5k' || act === 'loan20k') {
    const want = act === 'loan5k' ? 5000 : 20000, can = Math.min(want, 50000 - (save.loan || 0));
    if (can <= 0) { toast('最多只能借 50,000', 1600); return; }
    save.loan = (save.loan || 0) + can; money(can, '貸款', '銀行借款'); persist(); Snd.coin(); toast(`🏦 借了 ${can.toLocaleString()} 金幣`, 1600); renderMenu();
  } else if (act === 'repay1k' || act === 'repayAll') {
    const want = act === 'repay1k' ? 1000 : (save.loan || 0), pay = Math.min(want, save.loan || 0, save.coins);
    if (pay <= 0) { toast(save.loan ? '金幣不夠' : '沒有貸款', 1400); return; }
    save.loan -= pay; money(-pay, '貸款', '還款'); persist(); Snd.buy(); toast(save.loan ? `還了 ${pay.toLocaleString()}，還欠 ${save.loan.toLocaleString()}` : '🎉 貸款全部還清了！', 1800); renderMenu();
  } else if (act && act.startsWith('garage-')) {
    const i = Number(act.slice(7)); if (!(i >= 0 && i < DEPOTS.length) || (save.garages || []).includes(i)) return;
    if (save.coins < GARAGE_PRICE) { toast(`金幣不夠，還差 ${(GARAGE_PRICE - save.coins).toLocaleString()}`, 1600); return; }
    if (!confirm(`用 ${GARAGE_PRICE.toLocaleString()} 金幣買下「${DEPOTS[i].name}」的車庫？`)) return;
    money(-GARAGE_PRICE, '車庫', DEPOTS[i].name); save.garages = [...(save.garages || []), i]; persist(); Snd.buy(); toast(`🏠 買下「${DEPOTS[i].name}」車庫！`, 1800); renderMenu();
  } else if (act && act.startsWith('slot-save-')) {
    const n = act.slice(10); persist();
    try { localStorage.setItem(SAVE_KEY + '_slot' + n, JSON.stringify({ t: Date.now(), save })); toast(`💾 已存到存檔位 ${n}`, 1400); } catch (e) { toast('存檔空間不足（彩繪圖片太大可以先刪掉）', 2200); }
    renderMenu();
  } else if (act && act.startsWith('slot-load-')) {
    const n = act.slice(10); let d = null; try { d = JSON.parse(localStorage.getItem(SAVE_KEY + '_slot' + n) || 'null'); } catch (e) { d = null; }
    if (!d || !d.save) { toast('這個存檔位是空的', 1200); return; }
    if (!confirm(`讀取存檔位 ${n}？目前沒存的進度會被取代。`)) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(d.save)); location.reload();
  } else if (act === 'qtest') { runQualityTest();
  } else if (act === 'money') { menuTab = 'money'; renderMenu();
  } else if (act === 'resume') { closeMenu();
  } else if (act === 'jobs') { closeMenu(); openJobs();
  } else if (act === 'map') { closeMenu(); toggleMap(true);
  } else if (act === 'garage') { closeMenu(); openGarage();
  } else if (act === 'title') { closeMenu(); persist(); location.reload();
  } else if (act === 'tutorial') {
    closeMenu(); if (S.mode === 'title') startDriving(true); else startTutorial();
  }
});
$('#menuBody').addEventListener('input', (e) => { if (e.target.matches('[data-vol]')) { save.settings.volume = Number(e.target.value) / 100; Snd.setVolume(save.settings.volume); persist(); } });
$('#menuBody').addEventListener('change', (e) => {
  const f = e.target.matches('[data-act="import"]') && e.target.files && e.target.files[0]; if (!f) return;
  f.text().then((txt) => {
    let data = null; try { data = JSON.parse(txt); } catch (_) { /* 不是存檔 */ }
    if (!data || typeof data !== 'object' || !Number.isFinite(data.coins)) { toast('這個檔案不是XC卡車改裝的存檔', 2200); return; }
    if (!confirm('匯入後會取代現在的進度，確定嗎？')) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(data)); location.reload(); // 重新載入時 loadSave 會檢查每個欄位
  });
});
document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.menu; if (k === 'tutorial') startDriving(true); else openMenu(k); }));
if ($('#bMenu')) $('#bMenu').onclick = () => openMenu('ach');

// ================= 開始 =================
window.__truck = { S, net, remotes, get save() { return save; }, hit: () => hitTest(S.x, S.z, S.heading, S.trailerHeading), boxes, input,
  step(n = 60) { for (let i = 0; i < n; i++) frame(1 / 60); }, get post() { return post; }, get rig() { return rig; }, rebuild: (c) => rebuildRig(c || save.truck), models: MODEL_STATUS, bootModels, renderer, scene, camera, setDay(t) { dayT = t; dayKey = ''; dayMixT = 0; }, applyEnv, openGarage, closeGarage, traffic, dispatchUnit, get insp() { return insp; }, goGarageTab, nextShowLight };
newMission();
setTruckGLB(save.settings.glb !== false);
rebuildRig(save.truck);
// v46：寫實模型先載好才能開始（不會先看到方塊車）；載不到就明確顯示哪個檔、什麼原因，由玩家決定重試或用簡單模型
let modelsReady = save.settings.glb === false;
const hideRig = (h) => { S.hideRig = h; placeRig(); };
function gpuNotice() { // 沒用到顯示卡：清楚講原因和怎麼開
  if (!GPU.soft) return;
  const edge = /Edg\//.test(navigator.userAgent), fx = /Firefox\//.test(navigator.userAgent);
  const steps = fx ? '選單 → 設定 → 一般 → 效能 → 取消「使用建議的效能設定」→ 勾「可用時使用硬體加速」→ 重開瀏覽器' : `網址列打 <b>${edge ? 'edge' : 'chrome'}://settings/system</b> → 打開「<b>${edge ? '可用時使用圖形加速' : '使用圖形加速功能（硬體加速）'}</b>」→ 按「<b>重新啟動</b>」`;
  $('#modelError').innerHTML = `<h3>⚠️ 瀏覽器沒有用到顯示卡</h3><p>所以會很卡、像當機。遊戲先用最輕的畫面撐著。打開硬體加速就會順：</p><p>${steps}</p><p><small>目前：${escapeHtml(GPU.name || '沒有 3D 支援')}</small></p><div class="opts"><button class="opt sel" data-me="envok">知道了，先這樣玩</button></div>`;
  $('#modelError').classList.remove('hidden');
}
function envNotice() { // 場景素材沒載到：明確顯示，不偷偷換成簡單場景
  const f = envFailed(); if (!f.length) return;
  $('#modelError').innerHTML = `<h3>⚠️ 有場景模型載入失敗</h3><p>下面這些現在是<b>簡單場景</b>：</p><ul>${f.map((x) => `<li><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.error)}</small></li>`).join('')}</ul><div class="opts"><button class="opt sel" data-me="reload">🔄 重新載入遊戲</button><button class="opt" data-me="envok">先這樣玩</button></div>`;
  $('#modelError').classList.remove('hidden');
}
// v51：進遊戲前先把顯示卡程式編譯好、貼圖傳到顯示卡（分批做，畫面不會卡死），之後按開始、進改裝廠就不用等

async function warmUp() {
  const msg = (t) => { $('#loadMsg').textContent = t; }, wait = () => new Promise((r) => setTimeout(r, 0));
  try {
    msg('準備畫面…'); await wait(); if (postP) await Promise.race([postP, new Promise((r) => setTimeout(r, 6000))]);
    await Promise.race([Promise.all([texturesReady(), HIGH ? terrainReady() : 0]), new Promise((r) => setTimeout(r, 12000))]); await wait();
    setWorldVisible(true); scene.updateMatrixWorld(true); placeRig();
    renderer.setRenderTarget(post ? post.composer.renderTarget1 : null);
    const p = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null);
    await Promise.race([p, new Promise((r) => setTimeout(r, 20000))]);
    const texs = new Set(); scene.traverse((o) => { for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap', 'metalnessMap']) if (m[k] && m[k].image && (m[k].image.width || m[k].image.data)) texs.add(m[k]); });
    let i = 0, t0 = performance.now(); for (const t of texs) { renderer.initTexture(t); i++; if (performance.now() - t0 > 24) { msg(`準備畫面… ${Math.round(i / texs.size * 100)}%`); await wait(); t0 = performance.now(); } }
  } catch (e) { console.warn('預先準備畫面沒完成（不影響玩）', e); renderer.setRenderTarget(null); }
  if (S.mode === 'title') setWorldVisible(false);
  warm = true; document.body.classList.add('ready');
}
async function bootModels() {
  modelsReady = false; $('#modelError').classList.add('hidden'); $('#startBtn').disabled = true;
  const ok = await loadTruckModels({ lite: LOWQ, onProgress: (k) => { $('#loadMsg').textContent = `載入寫實卡車模型 ${Math.round(k * 100)}%`; } });
  if (ok) { modelsReady = true; S.hideRig = false; rebuildRig(inGarage() ? draft : save.truck); await warmUp(); $('#loadMsg').textContent = ''; $('#startBtn').disabled = false; gpuNotice(); envNotice(); if (window.__autoStart) { window.__autoStart = false; startDriving(true); } return true; }
  const f = failedModels(); $('#loadMsg').textContent = '';
  $('#modelError').innerHTML = `<h3>❌ 寫實卡車模型載入失敗</h3><p>下面的檔案沒有載到，所以現在<b>不是</b>寫實模型：</p><ul>${f.map((x) => `<li><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.error)}</small></li>`).join('')}</ul><div class="opts"><button class="opt sel" data-me="retry">🔄 重新載入</button><button class="opt" data-me="simple">先用簡單模型玩</button></div>`;
  $('#modelError').classList.remove('hidden'); return false;
}
$('#modelError').addEventListener('click', (e) => {
  const b = e.target.closest('[data-me]'); if (!b) return;
  if (b.dataset.me === 'retry') { bootModels(); return; }
  if (b.dataset.me === 'reload') { persist(); location.reload(); return; }
  if (b.dataset.me === 'lowq') { save.settings.quality = ULTRA ? 'high' : HIGH ? 'mid' : 'low'; persist(); location.reload(); return; }
  if (b.dataset.me === 'envok') { $('#modelError').classList.add('hidden'); return; }
  document.body.classList.add('ready'); modelsReady = true; S.hideRig = false; warm = true; setTruckGLB(false); rebuildRig(save.truck); $('#modelError').classList.add('hidden'); $('#startBtn').disabled = false; $('#simpleBadge').classList.remove('hidden'); envNotice(); if (window.__autoStart) { window.__autoStart = false; startDriving(true); }
});
// 設定頁：每個模型的載入狀態
function modelStatusHtml() {
  const on = !!(rig && rig.realModel), tr = !!(rig && rig.realTrailer);
  return `<div class="studio-note"><b>🚚 卡車模型狀態</b>　現在畫面上：車頭 <b class="${on ? 'pos' : 'neg'}">${on ? '寫實模型' : '簡單模型'}</b>、拖車 <b class="${tr ? 'pos' : 'neg'}">${tr ? '寫實模型' : '簡單模型'}</b></div><div class="mstat">${[...Object.values(MODEL_STATUS), ...Object.values(envStatus)].map((x) => `<div><span>${x.state === 'ok' ? '✅' : x.state === 'fail' ? '❌' : '⏳'} ${x.name}</span><small>${x.state === 'ok' ? `${x.file}　${(x.bytes / 1048576).toFixed(2)} MB　${x.tris.toLocaleString()} 個三角形　${x.ms} 毫秒${x.tried.length ? '　⚠ 用備用檔：' + escapeHtml(x.tried.join('；')) : ''}` : x.state === 'fail' ? escapeHtml(x.error) : '還沒載入'}</small><small>${x.credit}</small></div>`).join('')}</div>`;
}
if (modelsReady) { $('#simpleBadge').classList.remove('hidden'); envNotice(); } else { hideRig(true); bootModels(); }
applyEnv();
env.setIndoor(true); setWorldVisible(false); setShowLight(showL); // v59：主選單在展示間
resize();
updateCoins();
$('#ver').textContent = 'XC卡車改裝 ' + VERSION;
if (netDraft) openMenu('net'); // v68：從邀請網址進來
if (modelsReady) warmUp().then(() => { $('#startBtn').disabled = false; $('#loadMsg').textContent = ''; });
function restoreRun() {
  const R = save.run; if (!R || S.restored) return false; S.restored = true;
  if (Math.abs(R.x) > 3000 || Math.abs(R.z) > 3000) return false;
  Object.assign(S, { x: R.x, z: R.z, heading: R.h, trailerHeading: R.h, v: 0, y: groundAt(R.x, R.z, R.y ?? null) }); // 在高架橋上存的檔，回來還是在橋上
  if (R.mission) { S.mission = { ...R.mission }; if (!S.mission.payRate) { S.mission.payRate = PAY_RATE; S.mission.reward = Math.round((Number(S.mission.reward) || 0) * PAY_RATE); } /* v74 以前接的單補到新運費 */ S.coupled = !!R.coupled; S.parked = R.coupled ? null : R.parked || depotTrailerPose(R.mission.from); S.pendingPark = null; S.route = null; rebuildRig(save.truck); rig.setLoaded(S.coupled); }
  placeRig(); return true;
}
function startDriving(tutorial = false) {
  if (!modelsReady || !warm) { toast('還在準備，請稍等', 1500); return false; }
  Snd.init(); Snd.setVolume(save.settings.volume ?? 1); Snd.setMusic(save.settings.music !== false);
  if (S.mode === 'title') { env.setIndoor(false); setWorldVisible(true); lampT = 0; }
  S.mode = 'drive'; camInit = false; dayKey = ''; applyEnv();
  const resumed = !tutorial && restoreRun();
  if (resumed) setTimeout(() => toast('▶ 接著上次的位置和任務繼續開', 2200), 400);
  $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden'); $('#touch').classList.remove('hidden');
  closeMenu();
  if (tutorial || (!save.deliveries && !(save.flags && save.flags.tutSeen))) startTutorial();
  else toast('沿著橘色導航線去載貨！', 2500);
}
$('#startBtn').onclick = () => startDriving();
// v78：剛換縣市：載入好就直接開車（不用再按開始）
try {
  if (sessionStorage.getItem('xcTravel')) {
    sessionStorage.removeItem('xcTravel');
    $('#travelTo').textContent = `🛣 前往 ${COUNTY.name}`; $('#travelCover').classList.remove('hidden');
    const t0 = Date.now(), iv = setInterval(() => {
      if (!$('#startBtn').disabled) { clearInterval(iv); $('#travelCover').classList.add('hidden'); if (startDriving() !== false) setTimeout(() => toast(`🛣 歡迎來到 ${COUNTY.name}！`, 2600), 600); }
      else if (Date.now() - t0 > 60000) { clearInterval(iv); $('#travelCover').classList.add('hidden'); }
    }, 300);
  }
} catch (e) { /* 不能用 sessionStorage */ }
// v33：主選單 9 項
const hasProgress = save.deliveries > 0 || save.owned.length > 0 || (save.odo || 0) > 200;
if (hasProgress) $('#startBtn').innerHTML = '<b>開始駕駛</b><small>接著上次的位置</small>';
function openJobs() { if (S.mission && S.mission.stage === 'deliver') { toast('貨還在車上，先送到再接新的單', 1800); return; } showJobBoard(); }
function goGarageTab(tab) { if (startDriving() === false) return; S.gTab = tab; openGarage(); }
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
  const g = b.dataset.go; Snd.init(); Snd.click();
  if (g === 'new') {
    if (hasProgress && !(confirm('開始新遊戲會把金幣、改裝、車隊全部歸零，沒辦法復原。確定嗎？') && confirm('再確認一次：全部重新開始？'))) return;
    if (hasProgress) { localStorage.removeItem(SAVE_KEY); sessionStorage.setItem('truckAutoStart', '1'); location.reload(); return; }
    startDriving(true); return;
  }
  if (g === 'jobs') { if (startDriving() !== false) openJobs(); }
  else if (g === 'garage') goGarageTab('fleet');
  else if (g === 'mods') goGarageTab('front');
  else if (g === 'fleet') goGarageTab('company');
  else if (g === 'map') toggleMap(true);
  else if (g === 'settings' || g === 'save' || g === 'career' || g === 'drive') openMenu(g);
}));
if (sessionStorage.getItem('truckAutoStart')) { sessionStorage.removeItem('truckAutoStart'); if (modelsReady) setTimeout(() => startDriving(true), 300); else window.__autoStart = true; }

// ================= v33：世界地圖 =================
const wmCv = $('#worldMap'), WMV = { cx: 0, cz: 0, scale: 0.6, follow: true, drag: null };
function toggleMap(on) {
  const p = $('#mapPanel'), show = on ?? p.classList.contains('hidden');
  p.classList.toggle('hidden', !show);
  if (show) {
    const dpr = Math.min(2, window.devicePixelRatio || 1); wmCv.width = Math.round(innerWidth * dpr); wmCv.height = Math.round(innerHeight * dpr);
    const b = mapBounds(); WMV.min = Math.min(wmCv.width / (b.x1 - b.x0), wmCv.height / (b.z1 - b.z0)) * 0.9; WMV.max = 6 * dpr;
    WMV.scale = clamp(WMV.scale, WMV.min, WMV.max); if (!WMV.init) { WMV.init = true; WMV.scale = clamp(wmCv.height * 0.8 / 920, WMV.min, WMV.max); } /* v84：一打開市區佔畫面 8 成高，上下露出隔壁縣市 */ // v82：一打開看得到上下的隔壁縣市
    WMV.follow = true; renderMap(); Snd.click();
  }
}
function renderMap() {
  if (WMV.follow) { WMV.cx = S.x; WMV.cz = S.z; }
  const t = S.mission ? missionTarget() : null;
  drawWorldMap(wmCv, { x: S.x, z: S.z, heading: S.heading, route: S.route, target: t, tc: S.mission && S.mission.stage === 'deliver' ? S.mission.tc : null, players: netDots(), dpr: Math.min(2, window.devicePixelRatio || 1) }, WMV);
  const m = S.mission;
  $('#wmInfo').textContent = m ? `${m.stage === 'pickup' ? '去載貨' : '送貨中'}：${m.cargo}　→ ${t.name}${S.route ? `（${S.route.len >= 1000 ? (S.route.len / 1000).toFixed(1) + ' 公里' : Math.round(S.route.len) + ' 公尺'}）` : ''}` : '';
}
wmCv.addEventListener('pointerdown', (e) => { WMV.drag = { x: e.clientX, y: e.clientY, cx: WMV.cx, cz: WMV.cz }; WMV.follow = false; wmCv.setPointerCapture(e.pointerId); });
wmCv.addEventListener('pointermove', (e) => {
  if (!WMV.drag) return; const dpr = wmCv.width / innerWidth;
  WMV.cx = WMV.drag.cx - (e.clientX - WMV.drag.x) * dpr / WMV.scale; WMV.cz = WMV.drag.cz - (e.clientY - WMV.drag.y) * dpr / WMV.scale; renderMap(); // v82：北方朝上
});
wmCv.addEventListener('pointerup', () => { WMV.drag = null; });
wmCv.addEventListener('wheel', (e) => { e.preventDefault(); WMV.scale = clamp(WMV.scale * (e.deltaY < 0 ? 1.18 : 1 / 1.18), WMV.min || 0.1, WMV.max || 8); renderMap(); }, { passive: false });
$('#wmIn').onclick = () => { WMV.scale = clamp(WMV.scale * 1.4, WMV.min, WMV.max); renderMap(); };
$('#wmOut').onclick = () => { WMV.scale = clamp(WMV.scale / 1.4, WMV.min, WMV.max); renderMap(); };
$('#wmFollow').onclick = () => { WMV.follow = true; renderMap(); };
$('#wmClose').onclick = () => toggleMap(false);
$('#wmTravel').onclick = () => { toggleMap(false); openRegionPicker(false); };
renderTitleStats();
requestAnimationFrame(loop);
