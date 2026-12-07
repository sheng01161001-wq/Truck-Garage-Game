// 儀表板（轉速表、速度表、檔位、油量、水溫、損傷）、GPS 小地圖與導航路線
import { ROAD_W, DEPOTS, GAS, GARAGE_BLD, DISTRICTS, LANDMARK } from './world.js';
import { LINES } from './streets.js';
import { clamp, roundRectPath } from './util.js';
import { PTS as HW_PTS, hwProject, inCity, LEN as HW_LEN, CITY_SIZE } from './highway.js';
import { netRoute } from './roadnet.js';
import { STRUCTS } from './elevated.js';
import { TAIWAN_OUTLINE, REGIONS, FREEWAYS, NB, COUNTY, NORTH_OF, SOUTH_OF, EXIT_Z, EXIT_N, EXIT_S, seaSide, look } from './regions.js';
import { BASE } from './streets.js';
// v83：通往外縣市的兩條路（北出口那條、南出口那條）用紫色畫出來
export const EXIT_COLOR = '#c77dff';
function drawExitRoads(ctx, lw) {
  ctx.save(); ctx.strokeStyle = EXIT_COLOR; ctx.lineWidth = lw; ctx.lineCap = 'butt'; ctx.beginPath();
  if (NORTH_OF) { ctx.moveTo(EXIT_N, 0); ctx.lineTo(EXIT_N, -EXIT_Z - 14); } // 只畫通出口的那一半（另一頭是路障）
  if (SOUTH_OF) { ctx.moveTo(EXIT_S, 0); ctx.lineTo(EXIT_S, EXIT_Z + 14); }
  ctx.stroke(); ctx.restore();
}
const exitLabels = () => [NORTH_OF && { x: EXIT_N, z: -EXIT_Z + 10, t: `⬆ 往${NORTH_OF.short}` }, SOUTH_OF && { x: EXIT_S, z: EXIT_Z - 10, t: `⬇ 往${SOUTH_OF.short}` }].filter(Boolean);
// v79：畫路（各縣市自己的街道也畫）
function drawStreets(ctx) {
  ctx.beginPath();
  for (const L of LINES) for (const [a0, b0] of L.spans) {
    const a = Math.max(a0, -CITY_SIZE), b = Math.min(b0, CITY_SIZE);
    if (L.axis === 'z') { ctx.moveTo(L.at, a); ctx.lineTo(L.at, b); } else { ctx.moveTo(a, L.at); ctx.lineTo(b, L.at); }
  }
  ctx.stroke();
}

// ---------- 導航：地面道路＋高架／匝道（js/roadnet.js）----------
// 國道上從 s0 走到 s1 的點（每 12 公尺一點）
function hwSlice(s0, s1) {
  const out = [], a = clamp(s0, 0, HW_LEN), b = clamp(s1, 0, HW_LEN), step = a < b ? 12 : -12;
  for (let s = a; (b - s) * Math.sign(step) > 0; s += step) { const p = HW_PTS[Math.round(s / 4)]; out.push({ x: p.x, z: p.z }); }
  const e = HW_PTS[Math.round(b / 4)]; out.push({ x: e.x, z: e.z });
  return out;
}
export function computeRoute(from, to) {
  const fOut = !inCity(from.x, from.z), tOut = !inCity(to.x, to.z);
  let pts;
  if (!fOut && !tOut) pts = netRoute(from, to);
  else {
    const fs = fOut ? hwProject(from.x, from.z).s : 0, ts = tOut ? hwProject(to.x, to.z).s : 0;
    const gate = HW_PTS[0];
    if (fOut && tOut) pts = [{ x: from.x, z: from.z }, ...hwSlice(fs, ts), { x: to.x, z: to.z }];
    else if (fOut) pts = [{ x: from.x, z: from.z }, ...hwSlice(fs, 0), ...netRoute({ x: gate.x, z: gate.z, y: 0 }, to)];
    else pts = [...netRoute(from, { x: gate.x, z: gate.z, y: 0 }), ...hwSlice(0, ts), { x: to.x, z: to.z }];
  }
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return { pts, len };
}

// ---------- 小地圖 ----------
export function drawMinimap(cv, st) {
  const ctx = cv.getContext('2d'), W = cv.width, cx = W / 2, cy = W / 2;
  const s = W / 920, th = st.heading;
  const a = -s * Math.cos(th), c = s * Math.sin(th), b = -s * Math.sin(th), d = -s * Math.cos(th);
  const e = cx - (a * st.x + c * st.z), f = cy - (b * st.x + d * st.z);
  const toScreen = (x, z) => [a * x + c * z + e, b * x + d * z + f];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = st.night ? '#101820' : '#2a3a2c'; ctx.fillRect(0, 0, W, W);
  ctx.setTransform(a, b, c, d, e, f);
  // 半透明區域輪廓與名稱，讓玩家在 GPS 上辨識不同物流地帶。
  for (const zone of DISTRICTS) {
    ctx.save(); ctx.fillStyle = zone.color + '22'; ctx.strokeStyle = zone.color + 'bb'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(zone.x, zone.z, zone.rx, zone.rz, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = st.night ? '#f2f5f7' : '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,.72)'; ctx.lineWidth = 3;
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeText(zone.short, zone.x, zone.z); ctx.fillText(zone.short, zone.x, zone.z); ctx.restore();
  }
  ctx.strokeStyle = st.night ? '#4a5866' : '#8e979f'; ctx.lineWidth = ROAD_W; ctx.lineCap = 'butt';
  drawStreets(ctx);
  drawExitRoads(ctx, ROAD_W * 0.75);
  // 高架橋、匝道、環道（淺色、比地面路亮一點）
  ctx.save(); ctx.strokeStyle = st.night ? '#b8c8d8' : '#dce4eb'; ctx.lineJoin = 'round';
  for (const S of STRUCTS) { ctx.lineWidth = S.hw * 1.6; ctx.beginPath(); S.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke(); }
  ctx.restore();
  ctx.lineJoin = 'round'; ctx.beginPath(); HW_PTS.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke();
  for (const p of HW_PTS) if (p.w > 7.5) { ctx.lineWidth = p.w * 2; ctx.beginPath(); ctx.moveTo(p.x - p.fx * 2.2, p.z - p.fz * 2.2); ctx.lineTo(p.x + p.fx * 2.2, p.z + p.fz * 2.2); ctx.stroke(); }
  ctx.strokeStyle = st.night ? '#2a3038' : '#5d646b'; ctx.lineWidth = ROAD_W * 0.9;
  for (const p of HW_PTS) if (p.tun) { ctx.beginPath(); ctx.moveTo(p.x - p.fx * 2.2, p.z - p.fz * 2.2); ctx.lineTo(p.x + p.fx * 2.2, p.z + p.fz * 2.2); ctx.stroke(); }
  if (st.route) {
    ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.beginPath(); st.route.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (st.cars) { ctx.fillStyle = '#d0d6dc'; for (const p of st.cars) { const [x, y] = toScreen(p.x, p.z); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); } }
  if (st.players) for (const p of st.players) { const [x, y] = toScreen(p.x, p.z); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); } // v68 一起玩的人
  if (st.incidents) for (const p of st.incidents) { const [x, y] = toScreen(p.x, p.z); ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 5.5, y + 4); ctx.lineTo(x - 5.5, y + 4); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 0.7, y - 2.5, 1.4, 3.5); } // 事故：紅色三角
  if (st.selectedFleet) { const [x,y]=toScreen(st.selectedFleet.x,st.selectedFleet.z);ctx.fillStyle='#ff9f1c';ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke(); } 
  const dot = (x, z, col, r, label) => {
    const [sx, sy] = toScreen(x, z); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    if (label) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, sx, sy - r - 3); }
  };
  for (const dp of DEPOTS) dp === st.target ? null : dot(dp.x, dp.z, dp.color, 4);
  for (const L of exitLabels()) { // 出口在小地圖上：貼邊顯示「往 X」（看不到出口時也指出方向）
    let [sx, sy] = toScreen(L.x, L.z); const dx = sx - cx, dy = sy - cy, dd = Math.hypot(dx, dy), R = W / 2 - 16;
    if (dd > R) { sx = cx + dx / dd * R; sy = cy + dy / dd * R; }
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const tw = ctx.measureText(L.t).width + 8;
    ctx.fillStyle = 'rgba(70,20,110,.88)'; roundRectPath(ctx, sx - tw / 2, sy - 8, tw, 16, 5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(L.t, sx, sy);
  }
  dot(GAS.x, GAS.z, '#c62828', 4, '油');
  dot(GARAGE_BLD.x, GARAGE_BLD.z, '#1d3557', 4, '修');
  if (st.target) dot(st.target.x, st.target.z, Math.sin(st.time * 6) > 0 ? '#ff9f1c' : '#ffd166', 7, st.target.name);
  // 自己的卡車（永遠朝上）
  ctx.fillStyle = '#ff9f1c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx + 7, cy + 7); ctx.lineTo(cx, cy + 3); ctx.lineTo(cx - 7, cy + 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); ctx.stroke();
  // v41：導航提示（駕駛座的導航螢幕也看得到）
  if (st.navText) {
    ctx.font = `bold ${Math.round(W * 0.07)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(st.navText).width + W * 0.08;
    ctx.fillStyle = 'rgba(10,14,19,.85)'; roundRectPath(ctx, cx - tw / 2, W * 0.76, tw, W * 0.12, W * 0.04); ctx.fill();
    ctx.fillStyle = '#ffd27a'; ctx.fillText(st.navText, cx, W * 0.82);
  }
}

// ---------- v33：世界地圖（北方朝上，可以縮放拖曳） ----------
let MAP_BOUNDS = null;
export function mapBounds() {
  if (MAP_BOUNDS) return MAP_BOUNDS;
  let x0 = -CITY_SIZE, x1 = CITY_SIZE, z0 = -CITY_SIZE, z1 = CITY_SIZE;
  for (const p of HW_PTS) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return (MAP_BOUNDS = { x0: x0 - 60, x1: x1 + 60, z0: Math.min(z0, -EXIT_Z * 2 - CITY_SIZE) - 60, z1: Math.max(z1, EXIT_Z * 2 + CITY_SIZE) + 60 }); // v82：上下連著隔壁縣市
}
// view = { cx, cz, scale（像素／公尺） }；跟小地圖車頭朝北時一樣：z 越大越上面、x 越大越左邊
// v84：大地圖樣式（使用者選紙本地圖）
export const MAP_THEMES = {
  paper: { n: '紙本地圖', bg: '#e9e1cf', land: '#efe7d4', city: '#f5efe2', ghost: '#ebe3d0', ghostRoad: '#d8ceb8', mtn: ['#e6dcc0', '#dfd3b2', '#d6c9a4', '#cdbf97', '#c3b48a'], contour: 'rgba(120,95,50,.25)', sea: ['#9cc3dd', '#bcd8ea'], wave: 'rgba(60,110,150,.45)', zoneA: '30', zoneLine: false, roadCase: '#b9ad95', road: '#ffffff', struct: '#8fb2d6', hwCase: '#c46a2a', hw: '#f6b26b', tunnel: '#8d7f66', border: '#b5452f', vig: 'rgba(120,100,70,.55)', title: '#7a3b1d', ghostText: 'rgba(80,60,30,.55)', zoneText: 'rgba(60,45,25,.75)', scale: '#3a2c18' },
};
export function drawWorldMap(cv, st, view) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, k = view.scale, dpr = st.dpr || 1;
  const toS = (x, z) => [W / 2 + (x - view.cx) * k, H / 2 + (z - view.cz) * k]; // v82：北方（-z）朝上、東方（+x）朝右
  // v84：大地圖＝紙本地圖樣式
  const T = MAP_THEMES.paper;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(k, 0, 0, k, W / 2 - view.cx * k, H / 2 - view.cz * k);
  const ghosts = [[NORTH_OF, -1], [SOUTH_OF, 1]].filter(([c]) => c);
  const zTop = NORTH_OF ? -EXIT_Z * 2 - CITY_SIZE : -CITY_SIZE, zBot = SOUTH_OF ? EXIT_Z * 2 + CITY_SIZE : CITY_SIZE;
  // 陸地（整條縣市帶＋東邊山區），四周淡出、不是一整片平平的底色
  const peak = HW_PTS[HW_PTS.length - 1] || { x: 900, z: 0 };
  ctx.fillStyle = T.land; ctx.fillRect(-6000, -6000, 12000, 12000); // 陸地鋪很大，邊緣交給四周淡出
  // 東邊山：等高線
  ctx.save(); ctx.beginPath(); ctx.rect(CITY_SIZE + 4, -6000, 9000, 12000); ctx.clip();
  for (let r = 900, i = 0; r > 40; r -= 70, i++) { ctx.fillStyle = T.mtn[Math.min(T.mtn.length - 1, i >> 1)]; ctx.beginPath(); ctx.ellipse(peak.x + 40, peak.z, r * 1.15, r * 0.95, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = T.contour; ctx.lineWidth = 1.2 / k; ctx.stroke(); }
  ctx.restore();
  // 海＋海岸浪線（v84：跟 3D 一樣看縣市：西部西邊、東部東南邊、台北淡水河、南投日月潭）
  const SEA = seaSide(), wat = T.sea[1];
  if (SEA === 'w') {
    const seaG = ctx.createLinearGradient(-1400, 0, -468, 0); seaG.addColorStop(0, T.sea[0]); seaG.addColorStop(1, T.sea[1]);
    ctx.fillStyle = seaG; ctx.fillRect(-6000, -6000, 6000 - 468, 12000);
    ctx.strokeStyle = T.wave; ctx.lineWidth = 1.5 / k;
    for (let n = 1; n <= 4; n++) { ctx.globalAlpha = 1 - n * 0.2; ctx.beginPath(); for (let z = zTop - 1400; z <= zBot + 1400; z += 16) { const x = -468 - n * 26 + Math.sin(z / 40 + n) * 5; z === zTop - 1400 ? ctx.moveTo(x, z) : ctx.lineTo(x, z); } ctx.stroke(); }
    ctx.globalAlpha = 1;
  } else if (SEA === 'e') { ctx.fillStyle = wat; ctx.fillRect(472, 62, 6000, 6000); }
  else if (look().terrain === 'basin') { ctx.fillStyle = wat; ctx.fillRect(-527, -6000, 56, 12000); }
  if (look().mark === 'lake') { ctx.fillStyle = wat; ctx.beginPath(); ctx.arc(660, 330, 130, 0, Math.PI * 2); ctx.fill(); }
  // 市區（這個縣市）
  ctx.fillStyle = T.city; ctx.fillRect(-CITY_SIZE, -CITY_SIZE, CITY_SIZE * 2, CITY_SIZE * 2);
  // 隔壁縣市（淡淡的路網）
  for (const [, dir] of ghosts) {
    const oz = dir * EXIT_Z * 2, z0 = dir < 0 ? oz - CITY_SIZE : CITY_SIZE, z1 = dir < 0 ? -CITY_SIZE : oz + CITY_SIZE;
    ctx.fillStyle = T.ghost; ctx.fillRect(-CITY_SIZE, z0, CITY_SIZE * 2, z1 - z0);
    ctx.strokeStyle = T.ghostRoad; ctx.lineWidth = Math.max(ROAD_W, 3 / k); ctx.beginPath();
    for (const r of BASE) { ctx.moveTo(r, z0); ctx.lineTo(r, z1); if (oz + r > z0 && oz + r < z1) { ctx.moveTo(-CITY_SIZE, oz + r); ctx.lineTo(CITY_SIZE, oz + r); } }
    ctx.stroke();
  }
  for (const zone of DISTRICTS) {
    ctx.fillStyle = zone.color + T.zoneA; ctx.beginPath(); ctx.ellipse(zone.x, zone.z, zone.rx, zone.rz, 0, 0, Math.PI * 2); ctx.fill();
    if (T.zoneLine) { ctx.strokeStyle = zone.color + '88'; ctx.lineWidth = 1.5 / k; ctx.stroke(); }
  }
  const roadW = Math.max(ROAD_W, 3 / k);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = T.roadCase; ctx.lineWidth = roadW + 4 / k; drawStreets(ctx); // 路的外框
  ctx.strokeStyle = T.road; ctx.lineWidth = roadW; drawStreets(ctx);
  drawExitRoads(ctx, roadW * 0.8);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = T.struct;
  for (const S of STRUCTS) { ctx.lineWidth = Math.max(S.hw * 1.6, 3 / k); ctx.beginPath(); S.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke(); }
  for (const [c, w] of [[T.hwCase, Math.max(20, 7 / k)], [T.hw, Math.max(14, 4 / k)]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); HW_PTS.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke(); }
  ctx.strokeStyle = T.tunnel; ctx.lineWidth = Math.max(10, 3 / k); ctx.setLineDash([10, 8]);
  ctx.beginPath(); let on = false;
  for (const p of HW_PTS) { if (p.tun) { if (!on) { ctx.moveTo(p.x, p.z); on = true; } else ctx.lineTo(p.x, p.z); } else on = false; }
  ctx.stroke(); ctx.setLineDash([]);
  // 縣市交界：虛線
  for (const [, dir] of ghosts) { ctx.strokeStyle = T.border; ctx.lineWidth = Math.max(3, 2.5 / k); ctx.setLineDash([18, 12]); ctx.beginPath(); ctx.moveTo(-CITY_SIZE - 40, dir * CITY_SIZE); ctx.lineTo(CITY_SIZE + 40, dir * CITY_SIZE); ctx.stroke(); ctx.setLineDash([]); }
  if (st.route) { ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = Math.max(8, 5 / k); ctx.beginPath(); st.route.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke(); }
  // 四周淡出（不會看到一大片多餘的底色）
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, T.vig); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 地名、物流點
  const fs = Math.round(13 * dpr);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (LANDMARK.cur) { const L = LANDMARK.cur, [x, y] = toS(L.x, L.z); ctx.font = `bold ${Math.round(fs * 1.1)}px sans-serif`; ctx.lineWidth = 4 * dpr; ctx.strokeStyle = 'rgba(255,250,235,.9)'; ctx.strokeText(`${L.emoji} ${L.name}`, x, y); ctx.fillStyle = '#7a2e12'; ctx.fillText(`${L.emoji} ${L.name}`, x, y); } // v84：縣市地標
  for (const L of exitLabels()) { const [x, y] = toS(L.x, L.z); ctx.font = `bold ${Math.round(fs * 1.15)}px sans-serif`; const tw = ctx.measureText(L.t + ' 出口').width + 14 * dpr; ctx.fillStyle = 'rgba(80,24,124,.92)'; roundRectPath(ctx, x - tw / 2, y - fs, tw, fs * 2, 6 * dpr); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(L.t + ' 出口', x, y); }
  { const [x, y] = toS(CITY_SIZE - 10, -CITY_SIZE + 30); ctx.textAlign = 'right'; /* 放右上，避開北邊出口的標籤 */ ctx.font = `bold ${Math.round(fs * 1.4)}px sans-serif`; ctx.fillStyle = T.title; ctx.fillText(`📍 ${COUNTY.name}`, x, y); ctx.textAlign = 'center'; }
  for (const [c, dir] of ghosts) { // 隔壁縣市名字＋出口
    const [x, y] = toS(0, dir * (CITY_SIZE + 160)); ctx.font = `bold ${Math.round(fs * 2)}px sans-serif`; ctx.fillStyle = c.id === st.tc ? 'rgba(255,159,28,.9)' : T.ghostText; ctx.fillText(`${dir < 0 ? '⬆' : '⬇'} ${c.name}`, x, y);
    ctx.font = `${fs}px sans-serif`; ctx.fillStyle = T.ghostText; ctx.fillText('開出市區最' + (dir < 0 ? '北' : '南') + '邊的出口就到了', x, y + fs * 2);
  }
  for (const zone of DISTRICTS) { const [x, y] = toS(zone.x, zone.z - zone.rz * 0.7); ctx.font = `bold ${fs}px sans-serif`; ctx.fillStyle = T.zoneText; ctx.fillText(zone.name || zone.short, x, y); }
  const pin = (x, z, col, label, big) => {
    const [sx, sy] = toS(x, z), r = (big ? 9 : 6) * dpr;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr; ctx.stroke();
    if (label) { ctx.font = `bold ${fs}px sans-serif`; ctx.lineWidth = 4 * dpr; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(label, sx, sy - r - fs * 0.8); ctx.fillStyle = '#fff'; ctx.fillText(label, sx, sy - r - fs * 0.8); }
  };
  for (const p of st.players || []) pin(p.x, p.z, p.color, p.n, true); // v68 一起玩的人
  for (const dp of DEPOTS) pin(dp.x, dp.z, dp === st.target ? '#ff9f1c' : dp.color, `${dp.emoji || ''} ${dp.name}`, dp === st.target);
  if (st.target && st.target.exit) pin(st.target.x, st.target.z, '#ff9f1c', `${st.target.emoji} ${st.target.name}`, true); // v82：跨縣市先開到出口
  pin(GAS.x, GAS.z, '#c62828', '⛽ 加油站');
  pin(GARAGE_BLD.x, GARAGE_BLD.z, '#1d6fb8', '🔧 改裝廠');
  for (const e of st.extra || []) pin(e.x, e.z, e.color, e.label);
  // 自己
  const [px, py] = toS(st.x, st.z), h = st.heading, sz = 11 * dpr;
  ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI - h);
  ctx.fillStyle = '#ff9f1c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * dpr;
  ctx.beginPath(); ctx.moveTo(0, -sz * 1.2); ctx.lineTo(sz, sz); ctx.lineTo(0, sz * 0.4); ctx.lineTo(-sz, sz); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  // v41：右下角「台灣路網」小圖：亮的是目前開放的區域
  { const iw = 190 * dpr, ih = 290 * dpr, ix = W - iw - 14 * dpr, iy = H - ih - 56 * dpr;
    ctx.fillStyle = 'rgba(8,12,18,.86)'; ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = dpr; roundRectPath(ctx, ix, iy, iw, ih, 10 * dpr); ctx.fill(); ctx.stroke();
    const P = (lon, lat) => [ix + 10 * dpr + (lon - 119.95) / 2.1 * (iw - 20 * dpr), iy + 26 * dpr + (25.4 - lat) / 3.6 * (ih - 40 * dpr)];
    ctx.beginPath(); TAIWAN_OUTLINE.forEach(([lo, la], i) => { const [x, y] = P(lo, la); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fillStyle = '#26342a'; ctx.fill(); ctx.strokeStyle = '#6f8a74'; ctx.stroke();
    for (const fw of FREEWAYS) { ctx.strokeStyle = fw.color; ctx.lineWidth = 1.6 * dpr; ctx.beginPath(); fw.via.forEach(([lo, la], i) => { const [x, y] = P(lo, la); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
    ctx.font = `${Math.round(9 * dpr)}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    // v82：縣市怎麼串（開出市區北／南出口通到哪）
    const RP = Object.fromEntries(REGIONS.map((r) => [r.id, P(r.lon, r.lat)]));
    ctx.strokeStyle = 'rgba(255,214,120,.75)'; ctx.lineWidth = 1.6 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]); ctx.beginPath();
    for (const [id, v] of Object.entries(NB)) for (const t of [v.n, v.s]) if (t && id < t && RP[id] && RP[t]) { ctx.moveTo(...RP[id]); ctx.lineTo(...RP[t]); }
    ctx.stroke(); ctx.setLineDash([]);
    if (st.tc && RP[st.tc]) { const [x, y] = RP[st.tc]; ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 2.5 * dpr; ctx.beginPath(); ctx.arc(x, y, 7 * dpr, 0, Math.PI * 2); ctx.stroke(); }
    for (const r of REGIONS) { const [x, y] = P(r.lon, r.lat); ctx.fillStyle = r.here ? '#ff9f1c' : '#7fb3d9'; ctx.beginPath(); ctx.arc(x, y, (r.here ? 5 : 2.6) * dpr, 0, Math.PI * 2); ctx.fill(); if (r.here || r.id === st.tc || !['newtaipei', 'keelung', 'changhua', 'chiayi'].includes(r.id)) { ctx.fillStyle = r.here ? '#ffd27a' : '#b8c6d2'; ctx.fillText(r.name, x + 6 * dpr, y); } } // v78：橘色＝目前所在縣市
    ctx.fillStyle = '#e8edf2'; ctx.font = `bold ${Math.round(11 * dpr)}px sans-serif`; ctx.fillText('全台縣市', ix + 10 * dpr, iy + 13 * dpr);
    ctx.fillStyle = '#93a1ae'; ctx.font = `${Math.round(9 * dpr)}px sans-serif`; ctx.fillText('● 目前　◯ 送貨目的地　┅ 相通', ix + 62 * dpr, iy + 13 * dpr); }
  // 比例尺
  const meters = [50, 100, 200, 500, 1000, 2000].find((m) => m * k > 80 * dpr) || 2000;
  const bx = 20 * dpr, by = H - 60 * dpr;
  ctx.strokeStyle = T.scale; ctx.lineWidth = 3 * dpr; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + meters * k, by); ctx.stroke();
  ctx.fillStyle = T.scale; ctx.font = `${fs}px sans-serif`; ctx.textAlign = 'left'; ctx.fillText(meters >= 1000 ? meters / 1000 + ' 公里' : meters + ' 公尺', bx, by - 12 * dpr);
}

// ---------- 儀表 ----------
function dial(ctx, x, y, r, value, max, step, label, unit, opts) {
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (v) => a0 + (a1 - a0) * clamp(v / max, 0, 1);
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  g.addColorStop(0, '#1b2129'); g.addColorStop(1, '#0b0e12');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,180,255,.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (const band of opts.bands || []) { ctx.strokeStyle = band.c; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r - 9, ang(band.from), ang(band.to)); ctx.stroke(); }
  ctx.fillStyle = '#cfd8e3'; ctx.strokeStyle = '#cfd8e3'; ctx.font = `bold ${Math.round(r * 0.15)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let v = 0; v <= max + 0.001; v += step / 2) {
    const A = ang(v), major = Math.abs((v / step) - Math.round(v / step)) < 0.01;
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(A) * (r - 4), y + Math.sin(A) * (r - 4)); ctx.lineTo(x + Math.cos(A) * (r - (major ? 15 : 10)), y + Math.sin(A) * (r - (major ? 15 : 10))); ctx.stroke();
    if (major) ctx.fillText(String(opts.labelDiv ? v / opts.labelDiv : v), x + Math.cos(A) * (r - 27), y + Math.sin(A) * (r - 27));
  }
  ctx.fillStyle = '#7f8c99'; ctx.font = `${Math.round(r * 0.12)}px sans-serif`; ctx.fillText(label, x, y - r * 0.32);
  const A = ang(value);
  ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - Math.cos(A) * 8, y - Math.sin(A) * 8); ctx.lineTo(x + Math.cos(A) * (r - 12), y + Math.sin(A) * (r - 12)); ctx.stroke();
  ctx.fillStyle = '#2a323c'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = `bold ${Math.round(r * 0.3)}px sans-serif`; ctx.fillText(opts.big, x, y + r * 0.42);
  ctx.fillStyle = '#7f8c99'; ctx.font = `${Math.round(r * 0.11)}px sans-serif`; ctx.fillText(unit, x, y + r * 0.66);
}
function bar(ctx, x, y, w, label, v, col, warn) {
  ctx.fillStyle = '#7f8c99'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y);
  const bx = x + 34, bw = w - 34;
  ctx.fillStyle = '#1d242c'; roundRectPath(ctx, bx, y - 5, bw, 10, 5); ctx.fill();
  ctx.fillStyle = warn ? '#ff4d4d' : col; roundRectPath(ctx, bx, y - 5, Math.max(4, bw * clamp(v, 0, 1)), 10, 5); ctx.fill();
}
function arrow(ctx, x, y, dir, on) {
  ctx.fillStyle = on ? '#2bff7a' : '#24302a';
  ctx.beginPath(); ctx.moveTo(x + dir * 12, y); ctx.lineTo(x - dir * 2, y - 10); ctx.lineTo(x - dir * 2, y - 4); ctx.lineTo(x - dir * 12, y - 4); ctx.lineTo(x - dir * 12, y + 4); ctx.lineTo(x - dir * 2, y + 4); ctx.lineTo(x - dir * 2, y + 10); ctx.closePath(); ctx.fill();
}
export function drawCluster(cv, d) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(18,22,28,.92)'); g.addColorStop(1, 'rgba(6,8,10,.95)');
  ctx.fillStyle = g; roundRectPath(ctx, 2, 2, W - 4, H - 4, 26); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2; ctx.stroke();
  const r = 86;
  dial(ctx, 112, 104, r, d.rpm, 2500, 500, '轉速 ×100', `檔位 ${d.gear}`, { labelDiv: 100, bands: [{ from: 1000, to: 1500, c: '#2ecc71' }, { from: 2100, to: 2500, c: '#e74c3c' }], big: d.gear });
  dial(ctx, W - 112, 104, r, d.kmh, 180, 20, '公里/小時', d.cruise ? `定速 ${d.cruise}` : '速度', { big: String(Math.round(d.kmh)) });
  const mx = W / 2;
  arrow(ctx, mx - 16, 24, -1, d.indL && d.blink);
  arrow(ctx, mx + 16, 24, 1, d.indR && d.blink);
  // v60：警示燈圖示（兩排）
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  [[d.highBeam ? 'high' : 'low', d.lights, d.highBeam ? '#4aa3ff' : '#35d06e'], ['wiper', d.wipers, '#9fe3ff'], ['brake', d.brake, '#ff5a45'], ['park', d.handbrake, '#ff3b30'], ['air', d.air < 0.4, '#ff3b30'], ['engine', d.engineWarn, '#ffb020'], ['oil', d.oil, '#ff3b30'], ['batt', d.batt, '#ff3b30']].forEach(([k, on, c], i) => lampIcon(ctx, mx - 17 + (i % 2) * 34, 56 + Math.floor(i / 2) * 27, k, on ? c : '#39414a', false));
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = 1; ctx.fillStyle = d.manual ? '#ffd166' : '#8fd3ff'; ctx.fillText(d.manual ? '手排 M' : '自排 A', mx, 154);
  bar(ctx, 14, H - 18, 120, '油量', d.fuel, '#2ecc71', d.fuel < 0.15);
  bar(ctx, 140, H - 18, 118, '水溫', d.temp, '#4aa3ff', d.temp > 0.9);
  bar(ctx, 264, H - 18, 118, '氣壓', d.air, '#b38cff', d.air < 0.4);
  bar(ctx, 388, H - 18, 120, '車損', d.damage, '#ffb020', d.damage > 0.7);
  ctx.fillStyle = '#7f8c99'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  const odo = d.odo >= 1000 ? (d.odo / 1000).toFixed(1) + ' km' : Math.round(d.odo) + ' m';
  ctx.fillText(`總重 ${d.tons} 噸｜里程 ${odo}｜氣壓 ${(d.air * 10).toFixed(1)} bar${d.retarder ? '｜排氣煞車' : ''}`, mx, 174);
  ctx.fillStyle = '#a9c4d8'; ctx.font = 'bold 12px sans-serif';
  const bt = d.brakeTemp > 0.3 ? `　煞車 ${Math.round(80 + d.brakeTemp * 420)}°C` : '';
  ctx.fillText(`速限 ${d.speedLimit} km/h${bt}${d.rollover ? '　側翻救援：按 Backspace' : ''}`, mx, 193);
}

// ---------- v50：下方整塊卡車儀表板（真車雙圓錶）。畫布 1040×330 ----------
let LITE = false;
function bigDial(ctx, x, y, r, value, max, step, label, opts) {
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (v) => a0 + (a1 - a0) * clamp(v / max, 0, 1);
  const rim = ctx.createLinearGradient(x, y - r, x, y + r); rim.addColorStop(0, '#d5dbe1'); rim.addColorStop(0.45, '#5b636b'); rim.addColorStop(0.55, '#3a4047'); rim.addColorStop(1, '#a7b0b8');
  ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  const f = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r); f.addColorStop(0, '#181c21'); f.addColorStop(1, '#050607');
  ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r - 6, 0, Math.PI * 2); ctx.fill();
  for (const b of opts.bands || []) { ctx.strokeStyle = b.c; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(x, y, r - 13, ang(b.from), ang(b.to)); ctx.stroke(); }
  if (opts.limit) { const A = ang(opts.limit); ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(x + Math.cos(A) * (r - 20), y + Math.sin(A) * (r - 20)); ctx.lineTo(x + Math.cos(A - 0.07) * (r - 6), y + Math.sin(A - 0.07) * (r - 6)); ctx.lineTo(x + Math.cos(A + 0.07) * (r - 6), y + Math.sin(A + 0.07) * (r - 6)); ctx.fill(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${Math.round(r * 0.17)}px sans-serif`;
  for (let v = 0; v <= max + 0.001; v += step / 2) {
    const A = ang(v), major = Math.abs(v / step - Math.round(v / step)) < 0.01, c = Math.cos(A), q = Math.sin(A), red = opts.red && v >= opts.red;
    ctx.strokeStyle = red ? '#ff5a4d' : '#f3f6f8'; ctx.lineWidth = major ? 4 : 2;
    ctx.beginPath(); ctx.moveTo(x + c * (r - 10), y + q * (r - 10)); ctx.lineTo(x + c * (r - (major ? 25 : 18)), y + q * (r - (major ? 25 : 18))); ctx.stroke();
    if (major) { ctx.fillStyle = red ? '#ff8a80' : '#eef2f5'; ctx.fillText(String(opts.div ? v / opts.div : v), x + c * (r - 43), y + q * (r - 43)); }
  }
  ctx.fillStyle = '#9fb0bd'; ctx.font = `${Math.round(r * 0.125)}px sans-serif`; ctx.fillText(label, x, y + r * 0.36);
  if (opts.sub) { ctx.fillStyle = opts.subCol || '#ffd166'; ctx.font = `bold ${Math.round(r * 0.15)}px sans-serif`; ctx.fillText(opts.sub, x, y + r * 0.6); }
  const A = ang(value); ctx.save(); ctx.translate(x, y); ctx.rotate(A); if (!LITE) { ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 6; }
  ctx.fillStyle = '#ff4d1f'; ctx.beginPath(); ctx.moveTo(-18, -5); ctx.lineTo(r - 22, -1.5); ctx.lineTo(r - 22, 1.5); ctx.lineTo(-18, 5); ctx.fill(); ctx.restore();
  const hub = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, 15); hub.addColorStop(0, '#6b747c'); hub.addColorStop(1, '#15181b'); ctx.fillStyle = hub; ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
}
export function drawDash(cv, d) {
  const ctx = cv.getContext('2d'), W = 1040, H = 330, kk = cv.width / W; // kk＜1：手機用小畫布
  ctx.setTransform(kk, 0, 0, kk, 0, 0); ctx.clearRect(0, 0, W, H); LITE = kk < 1;
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2b3036'); g.addColorStop(0.12, '#1a1e22'); g.addColorStop(1, '#0a0c0e');
  ctx.fillStyle = g; roundRectPath(ctx, 2, 2, W - 4, H + 60, 64); ctx.fill(); ctx.strokeStyle = '#6a737c'; ctx.lineWidth = 3; ctx.stroke();
  const r = 148, y = 168;
  bigDial(ctx, 172, y, r, d.rpm, 2500, 500, '轉速 ×100', { div: 100, red: 2100, bands: [{ from: 1000, to: 1500, c: '#2ecc71' }, { from: 2100, to: 2500, c: '#e74c3c' }], sub: d.manual ? '手排' : '自排' });
  bigDial(ctx, W - 172, y, r, d.kmh, 180, 20, '公里／時', { limit: d.speedLimit, sub: d.cruise ? `定速 ${d.cruise}` : '', subCol: '#7dffb0' });
  // 中間：數字時速、檔位、速限
  const mx = W / 2;
  arrow2(ctx, mx - 150, 36, -1, d.indL && d.blink); arrow2(ctx, mx + 150, 36, 1, d.indR && d.blink);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8ef0ff'; ctx.font = 'bold 92px sans-serif'; ctx.fillText(String(Math.round(d.kmh)), mx, 78);
  ctx.fillStyle = '#93a1ae'; ctx.font = '20px sans-serif'; ctx.fillText('km/h', mx, 130);
  ctx.fillStyle = '#11202a'; roundRectPath(ctx, mx - 132, 146, 112, 50, 12); ctx.fill(); ctx.fillStyle = d.gear === 'R' ? '#ff8a80' : '#ffd166'; ctx.font = 'bold 36px sans-serif'; ctx.fillText(d.gear, mx - 76, 172);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx + 76, 171, 30, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#e02020'; ctx.beginPath(); ctx.arc(mx + 76, 171, 26, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = 'bold 26px sans-serif'; ctx.fillText(String(d.speedLimit), mx + 76, 173);
  // v60：警示燈（真車的圖示，亮＝開著或有狀況）
  const icons = [['low', d.lights && !d.highBeam, '#35d06e'], ['high', d.lights && d.highBeam, '#4aa3ff'], ['wiper', d.wipers, '#9fe3ff'], ['brake', d.brake, '#ff5a45'], ['park', d.handbrake, '#ff3b30'], ['air', d.air < 0.4, '#ff3b30'], ['engine', d.engineWarn, '#ffb020'], ['oil', d.oil, '#ff3b30'], ['batt', d.batt, '#ff3b30'], ['temp', d.temp > 0.9, '#ff3b30'], ['ret', d.retarder, '#c9a4ff']];
  icons.forEach(([k, on, c], i) => lampIcon(ctx, mx - 190 + i * 38, 224, k, on ? c : '#39414a', on && !LITE));
  // 油量、水溫、氣壓、車損：刻度＋數字
  [['油量', d.fuel, '#2ecc71', d.fuel < 0.15, `${Math.round(d.fuel * 100)}%`, 0.15], ['水溫', clamp((d.temp - 0.2) / 0.8, 0.04, 1), '#4aa3ff', d.temp > 0.9, `${Math.round(40 + d.temp * 62)}°C`, -1], ['氣壓', d.air, '#b38cff', d.air < 0.4, `${(d.air * 10).toFixed(1)} bar`, 0.4], ['車損', d.damage, '#ffb020', d.damage > 0.7, `${Math.round(d.damage * 100)}%`, -1]].forEach(([t, v, c, warn, txt, red], i) => {
    const bx = mx - 190 + i * 97, bw = 88; ctx.fillStyle = warn ? '#ff6b5e' : '#8f9aa4'; ctx.font = '14px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(t, bx, 262); ctx.textAlign = 'right'; ctx.fillStyle = warn ? '#ff6b5e' : '#e6edf2'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(txt, bx + bw, 262);
    ctx.fillStyle = '#05070a'; roundRectPath(ctx, bx, 273, bw, 11, 5); ctx.fill(); ctx.fillStyle = warn ? '#ff4d4d' : c; roundRectPath(ctx, bx, 273, Math.max(6, bw * clamp(v, 0, 1)), 11, 5); ctx.fill();
    if (red > 0) { ctx.fillStyle = '#ff4d4d'; ctx.fillRect(bx, 286, bw * red, 3); }
    ctx.fillStyle = '#56616b'; for (let k = 0; k <= 4; k++) ctx.fillRect(bx + (bw - 2) * k / 4, 286, 2, k % 2 ? 4 : 7);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = d.rollover ? '#ff6b5e' : '#93a1ae'; ctx.font = '17px sans-serif';
  const odo = d.odo >= 1000 ? (d.odo / 1000).toFixed(1) + ' km' : Math.round(d.odo) + ' m';
  ctx.fillText(d.rollover ? '翻車了：按 Backspace 救援' : `總重 ${d.tons} 噸　里程 ${odo}${d.brakeTemp > 0.3 ? `　煞車 ${Math.round(80 + d.brakeTemp * 420)}°C` : ''}`, mx, 315);
}
// 警示燈圖示（畫在 30×30 的格子裡）
function lampIcon(ctx, x, y, k, c, glowOn) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = 2.4; ctx.lineCap = ctx.lineJoin = 'round'; if (glowOn) { ctx.shadowColor = c; ctx.shadowBlur = 8; }
  const L = (...a) => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]); ctx.stroke(); }, A = (cx, cy, r, a0 = 0, a1 = 6.2832) => { ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke(); }, T = (t, s = 14, dy = 1) => { ctx.font = `bold ${s}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, 0, dy); };
  if (k === 'low' || k === 'high') { ctx.beginPath(); ctx.moveTo(1, -9); ctx.quadraticCurveTo(14, -8, 14, 0); ctx.quadraticCurveTo(14, 8, 1, 9); ctx.closePath(); ctx.stroke(); for (const d of [-7, 0, 7]) L(-3, d, -13, k === 'low' ? d + 4 : d); }
  else if (k === 'wiper') { A(0, 10, 18, Math.PI * 1.22, Math.PI * 1.78); L(-10, 8, 11, 8); L(0, 8, 8, -6); }
  else if (k === 'brake') { A(0, 0, 8.5); A(0, 0, 13, 2.2, 4.1); A(0, 0, 13, -0.95, 0.95); T('!', 14); }
  else if (k === 'park') { A(0, 0, 8.5); A(0, 0, 13, 2.2, 4.1); A(0, 0, 13, -0.95, 0.95); T('P', 12); }
  else if (k === 'air') { A(0, 2, 10, 2.5, 6.9); L(0, 2, 5, -5); T('AIR', 8, 11); }
  else if (k === 'engine') { L(-6, -9, 4, -9); L(-1, -9, -1, -6); L(-8, -5, 5, -5, 8, -1, 12, -1, 12, 8, 8, 8, 6, 10, -3, 10, -8, 5, -8, -5); L(-12, -3, -12, 5); L(-12, 1, -8, 1); }
  else if (k === 'oil') { L(-13, -2, -8, -3, -5, 6, 8, 6, 13, -4, 9, -3, 6, 0, -4, 0); L(0, 0, 0, -5); L(-3, -5, 3, -5); ctx.beginPath(); ctx.arc(13, 4, 1.8, 0, 7); ctx.fill(); }
  else if (k === 'batt') { ctx.strokeRect(-12, -6, 24, 15); L(-8, -6, -8, -9, -4, -9, -4, -6); L(4, -6, 4, -9, 8, -9, 8, -6); L(-8, 1, -3, 1); L(3, 1, 8, 1); L(5.5, -1.5, 5.5, 3.5); }
  else if (k === 'temp') { L(0, -11, 0, 3); L(0, -11, 4, -11); L(0, -6, 4, -6); ctx.beginPath(); ctx.arc(0, 5, 3.6, 0, 7); ctx.fill(); L(-12, 10, -8, 8, -4, 10); L(4, 10, 8, 8, 12, 10); }
  else { A(0, 0, 10); A(0, 0, 3.5); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; L(Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a + 0.5) * 9, Math.sin(a + 0.5) * 9); } }
  ctx.restore();
}
function arrow2(ctx, x, y, dir, on) {
  ctx.fillStyle = on ? '#2bff7a' : '#2a332e'; ctx.beginPath(); ctx.moveTo(x + dir * 26, y); ctx.lineTo(x - dir * 2, y - 21); ctx.lineTo(x - dir * 2, y - 9); ctx.lineTo(x - dir * 24, y - 9); ctx.lineTo(x - dir * 24, y + 9); ctx.lineTo(x - dir * 2, y + 9); ctx.lineTo(x - dir * 2, y + 21); ctx.fill();
}
