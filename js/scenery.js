// v47 場景佈置：把 envLoader 載好的模型配上材質、放進世界（單個擺放、大量重複用 InstancedMesh 分區）
import * as THREE from 'three';
import { ENV } from './envLoader.js';
import { pbrSet } from './textures.js';
import { canvasTex, FONT, rng } from './util.js';

const NIGHT = { value: 0 };                       // 夜晚程度 0～1（setNight 更新）
export function setSceneryNight(k) { NIGHT.value = k; }
const DIR = 'public/assets/buildings/';
let addSnow = (m) => m, night = () => {}, mats = new Map(), LOW = false;
export function initScenery(ctx) { LOW = !!ctx.low; addSnow = ctx.addSnow; night = ctx.night; mats = new Map(); farList.length = 0; }

// 著色器改法共用：下雪會接在後面；每種要有自己的快取鍵（不然會拿到別種材質編好的程式）
function hook(m, key, fn, snow = 1) {
  m.onBeforeCompile = fn; addSnow(m, snow);
  m.customProgramCacheKey = () => 'scenery-' + key; return m;
}
// 「VC」：頂點色 A 決定 霧面／金屬／玻璃／亮燈的窗／燈
function vcMat() {
  return hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), 'vc', (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uNight;\nvoid main() {')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float vk = vColor.a;
        if (vk > 0.1 && vk < 0.25) { roughnessFactor = 0.42; metalnessFactor = 0.7; }
        else if (vk > 0.25 && vk < 0.4) { roughnessFactor = 0.07; metalnessFactor = 0.25; }
        else if (vk > 0.4 && vk < 0.7) { roughnessFactor = 0.1; metalnessFactor = 0.2; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vk > 0.8) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + uNight * 2.4);
        else if (vk > 0.4 && vk < 0.7) totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * uNight * 0.85;`);
  });
}
// 有窗戶的外牆貼圖：晚上用「窗戶顏色」認出玻璃，每扇窗自己決定亮不亮
const WINS = { T_Brick_Office: [5, 2], T_Curtain_Blue: [5, 2], T_Curtain_Teal: [5, 2], T_Curtain_Dark: [5, 2], T_Brick_Hall: [1, 1] };
function facadeMat(src, name) {
  const [kx, ky] = WINS[name] || [2, 2], curtain = name.includes('Curtain'), lo = name === 'T_Curtain_Dark' ? 0.002 : curtain ? -0.002 : 0.012;
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, color: src.color, roughness: curtain ? 0.18 : 0.8, metalness: curtain ? 0.35 : 0 });
  if (src.normalScale) m.normalScale.copy(src.normalScale);
  if (m.map) m.map.anisotropy = 8;
  return hook(m, `fac${kx}${ky}${lo}`, (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vSeed;\nvoid main() {\n  vSeed = modelMatrix[3].xz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uNight;\nvarying vec2 vSeed;\nvoid main() {')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float winK = smoothstep(${lo.toFixed(3)}, ${(lo + 0.02).toFixed(3)}, sampledDiffuseColor.b - sampledDiffuseColor.r);
        roughnessFactor = mix(roughnessFactor, 0.1, winK); metalnessFactor = mix(metalnessFactor, 0.25, winK);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 cell = floor(vMapUv * vec2(${kx.toFixed(1)}, ${ky.toFixed(1)})) + floor(vSeed * 0.37);
          float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), rn2 = fract(rnd * 57.31);
          totalEmissiveRadiance += mix(vec3(1.0, 0.75, 0.45), vec3(0.85, 0.93, 1.0), step(0.7, rn2)) * winK * step(0.58, rnd) * (0.35 + rn2 * 0.5) * uNight; }`);
  });
}
// 公尺 UV＋ambientCG 材質；顏色＝頂點色 × 照片
function pbrMat(dir, size, opts = {}) {
  const m = addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: opts.metal || 0 }));
  pbrSet(dir).then(({ col, nor, rou, ao }) => {
    const c = (t) => { const k = t.clone(); k.repeat.set(1 / size, 1 / size); k.needsUpdate = true; return k; };
    if (!opts.noColor) m.map = c(col);
    m.normalMap = c(nor); m.normalScale = new THREE.Vector2(opts.n || 1, opts.n || 1);
    if (rou) { m.roughnessMap = c(rou); m.aoMap = c(ao); } else m.roughness = 0.75;
    m.needsUpdate = true;
  }).catch(() => { m.roughness = 0.85; });
  return m;
}
// 招牌圖集：上面 12 格橫招牌、最下面一排 16 格直招牌（都是自己取的店名）
function signAtlas() {
  const H = ['好味早餐店', '阿明牛肉麵', '大同五金行', '順安藥局', '小林鎖匙', '福氣便當', '永發機車行', '好鄰居超市', '香香飲料店', '金園文具', '美美髮廊', '東方水電行'];
  const V = ['鍋貼', '牙醫', '麵館', '旅社', '眼鏡', '補習班', '網咖', '茶行', '書局', '寵物', '洗衣', '診所', '房屋', '滷味', '冰店', '電器'];
  const C = [['#c62828', '#fff'], ['#f9a825', '#7a1200'], ['#1565c0', '#fff'], ['#2e7d32', '#fff'], ['#f5f5f5', '#c62828'], ['#e65100', '#fff'], ['#4527a0', '#ffe082'], ['#00695c', '#fff'], ['#ad1457', '#fff'], ['#fffde7', '#1b5e20'], ['#37474f', '#ffeb3b'], ['#0277bd', '#fff']];
  const r = rng(7);
  return canvasTex(1024, 1024, (c, w, h) => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    H.forEach((t, i) => {
      const x = (i % 4) * 256, y = h - 256 - (Math.floor(i / 4) + 1) * 256, [bg, fg] = C[i % C.length];
      c.fillStyle = bg; c.fillRect(x, y, 256, 256); c.strokeStyle = fg; c.lineWidth = 5; c.strokeRect(x + 7, y + 10, 242, 236);
      c.save(); c.translate(x + 128, y + 128); c.scale(1, 3.4); c.fillStyle = fg; c.font = `900 ${Math.min(46, 216 / t.length)}px ${FONT}`; c.fillText(t, 0, 0); c.restore();
    });
    V.forEach((t, i) => {
      const x = i * 64, y = h - 256, [bg, fg] = C[Math.floor(r() * C.length)], n = t.length;
      c.fillStyle = bg; c.fillRect(x, y, 64, 256); c.fillStyle = fg; c.font = `900 ${Math.min(54, 230 / n)}px ${FONT}`;
      for (let k = 0; k < n; k++) c.fillText(t[k], x + 32, y + 128 + (k - (n - 1) / 2) * (256 / (n + 0.4)));
    });
  });
}
const label = (w, h, bg, fg, text) => canvasTex(w, h, (c) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const s = h * 0.62; c.font = `900 ${s}px ${FONT}`; const tw = c.measureText(text).width; if (tw > w * 0.92) c.font = `900 ${(s * w * 0.92) / tw}px ${FONT}`;
  c.fillText(text, w / 2, h / 2);
});
function glow(tex, on) { tex.flipY = false; /* GLB 的貼圖座標是上下相反的，不關掉字會飛倒 */ const m = addSnow(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.45 }), 0.4); night(m, on); return m; }
function make(name, src) {
  if (name === 'VC') return vcMat();
  if (name === 'TILE') return pbrMat(DIR + 'Tiles133A', 1.1, { n: 0.8 });
  if (name === 'TILE2') return pbrMat(DIR + 'Tiles139', 2.4, { n: 0.7 });
  if (name === 'PLASTER') return pbrMat(DIR + 'PaintedPlaster017', 3, { n: 0.8 });
  if (name === 'SHEET' || name === 'CLAD') return pbrMat(DIR + 'CorrugatedSteel005', name === 'SHEET' ? 2 : 2.6, { n: 1.1, metal: 0.35, noColor: true });
  if (name === 'PAINTBOX') return addSnow(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.3 }));
  if (name === 'SIGN') return glow(signAtlas(), 1.0);
  if (name === 'SIGNBAND') return glow(label(1024, 96, '#2e7d32', '#fff', '全日便利商店　24H'), 1.4);
  if (name === 'ROADNAME') return glow(label(256, 64, '#0b5d3b', '#fff', '台灣大道'), 0.25);
  if (name === 'PED') return glow(canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#050505'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff3b30'; c.beginPath(); c.arc(32, 34, 11, 0, 7); c.fill(); c.fillRect(20, 48, 24, 34); c.fillRect(21, 80, 9, 34); c.fillRect(34, 80, 9, 34); }), 1.6);
  if (name === 'VC_GLASS') return new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  if (name === 'T_Brand_Panel') return glow(label(512, 256, '#c62828', '#fff', '大台灣加油站'), 1.3);
  if (!src) return addSnow(new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8 }));
  if (/^T_(Facade|Curtain|Brick_Office|Brick_Hall)/.test(name)) return facadeMat(src, name);
  const m = addSnow(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, color: src.color, roughness: src.roughness, metalness: src.metalness, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap }));
  if (/Poster|Sign$|Timetable|Price_Panel|Screen/.test(name) && src.map) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = src.map; m.emissiveIntensity = 0.05; night(m, 1); }
  return m;
}
export function sceneryMat(asset, part) {
  const key = part.mat.startsWith('T_') ? `${asset}|${part.mat}` : part.mat;
  if (!mats.has(key)) mats.set(key, make(part.mat, part.src));
  return mats.get(key);
}
export const has = (n) => !!ENV[n];
export const sizeOf = (n) => ENV[n].size;
// 放一個。o：{ sc 縮放（數字或 [x,y,z]）, cast, override: { 材質名: 材質 } }。userData.dynamic＝不進靜態合併（幾何共用，比較省記憶體）
export function place(root, name, x, y, z, ry = 0, o = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.userData.dynamic = true; g.name = name;
  if (o.sc) { if (Array.isArray(o.sc)) g.scale.set(...o.sc); else g.scale.setScalar(o.sc); }
  for (const p of ENV[name].parts) {
    const m = new THREE.Mesh(p.geo, (o.override && o.override[p.mat]) || sceneryMat(name, p)); m.castShadow = o.cast !== false && !m.material.transparent; m.receiveShadow = true; g.add(m);
  }
  if (LOW) { const r = ENV[name].size.length() * 0.5 * (Array.isArray(o.sc) ? 1 : o.sc || 1); farList.push({ im: g, c: g.position, far: 300 + r }); } // v51：手機只畫 300 公尺內的房子
  root.add(g); g.updateMatrixWorld(true); g.matrixAutoUpdate = g.matrixWorldAutoUpdate = false; g.children.forEach((c) => { c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; }); return g; // 不會動：位置只算一次
}
// 放很多個：list＝[{ x, y, z, ry, sc, color }]，依 cell 公尺分區，看不到的區不畫。only＝只放這些材質；far＝超過幾公尺整區不畫（小東西用）
const farList = [];
export function scatter(root, name, list, { cell = 220, cast = true, only = null, override = null, far = 0 } = {}) {
  const groups = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();
  for (const it of list) { const k = Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
  for (const items of groups.values()) for (const p of ENV[name].parts) {
    if (only && !only.includes(p.mat)) continue;
    const im = new THREE.InstancedMesh(p.geo, (override && override[p.mat]) || sceneryMat(name, p), items.length);
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.ry || 0); m4.compose(v.set(it.x, it.y || 0, it.z), q, s.setScalar(it.sc || 1)); im.setMatrixAt(i, m4);
      if (it.color && p.mat === 'PAINTBOX') im.setColorAt(i, it.color);
    });
    im.castShadow = cast && !im.material.transparent; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
    const ff = LOW ? Math.min(far || 420, 260) : far;
    if (ff) farList.push({ im, c: im.boundingSphere.center, far: ff + im.boundingSphere.radius });
  }
}
let farT = 0;
export function updateScenery(cam, dt) {
  farT -= dt; if (farT > 0) return; farT = 0.4;
  for (const f of farList) f.im.visible = cam.distanceTo(f.c) < f.far;
}
