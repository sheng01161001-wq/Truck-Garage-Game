// v46 卡車材質：PBR 參數、接觸陰影（Blender 烘的頂點 AO，只影響環境光）、灰塵（下面比較髒、跟著髒污值即時變）、烤漆細刮痕
import * as THREE from 'three';
import { makeCanvas, rng } from './util.js';

const uDirt = { value: 0 };
export function setTruckDirt(d) { uDirt.value = Math.max(0, Math.min(1, d || 0)); }

// 頂點 AO＋灰塵。dust＝這個材質沾灰的程度（玻璃、燈、內裝少一點）
const INJ = 'truck-ao-dust';
export function withAO(mat, dust = 1) {
  if (mat.userData.ao) return mat;
  mat.userData.ao = true; mat.vertexColors = true; const flip = mat.userData.flip; // v63 雙色變幻漆：斜看變第二色
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDirt = uDirt; if (flip) sh.uniforms.uFlip = { value: flip };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uDirt; varying vec3 vTP;${flip ? '\nuniform vec3 uFlip;' : ''}
float tHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
float tNoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(mix(tHash(i),tHash(i+vec3(1,0,0)),f.x),mix(tHash(i+vec3(0,1,0)),tHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(tHash(i+vec3(0,0,1)),tHash(i+vec3(1,0,1)),f.x),mix(tHash(i+vec3(0,1,1)),tHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float gDust = 0.;`)
      .replace('#include <color_fragment>', `${flip ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uFlip, smoothstep(.3, .85, 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)))));' : ''}{ float n = tNoise(vTP*2.3)*.55 + tNoise(vTP*11.)*.3 + tNoise(vTP*37.)*.15;
 float low = 1. - smoothstep(.25, 2.4, vTP.y);
 gDust = clamp(uDirt * ${dust.toFixed(2)} * (low*.9 + .22) * smoothstep(.2, .72, n + low*.3), 0., .85);
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19,.165,.13), gDust); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .92, gDust);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - gDust;')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>')
      .replace('#include <aomap_fragment>', `{ float ao = mix(.22, 1., clamp(vColor.r, 0., 1.));
 reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= mix(ao, 1., .15);
 reflectedLight.directDiffuse *= mix(1., ao, .3); reflectedLight.directSpecular *= mix(1., ao, .3);
 #ifdef USE_CLEARCOAT
 clearcoatSpecularIndirect *= mix(ao, 1., .25) * (1. - gDust); clearcoatSpecularDirect *= 1. - gDust;
 #endif
}`);
  };
  mat.customProgramCacheKey = () => INJ + dust.toFixed(2) + (flip ? 'flip' : '');
  return mat;
}

// 烤漆細刮痕：貼在清漆粗糙度上（平常看不到，反光斜照時才有細細的痕跡）
let SCR = null;
export function scratchTex() {
  if (SCR) return SCR;
  const c = makeCanvas(1024, 1024), g = c.getContext('2d'), r = rng(77);
  g.fillStyle = 'rgb(255,70,0)'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 900; i++) {
    const x = r() * 1024, y = r() * 1024, a = r() * Math.PI * 2, l = 6 + r() * r() * 110;
    g.strokeStyle = `rgba(255,${150 + r() * 105 | 0},0,${0.12 + r() * 0.35})`; g.lineWidth = 0.4 + r() * 0.7;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 160; i++) { const x = r() * 1024, y = r() * 1024, s = 10 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(255,${130 + r() * 80 | 0},0,.22)`); gr.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
  SCR = new THREE.CanvasTexture(c); SCR.wrapS = SCR.wrapT = THREE.RepeatWrapping; SCR.repeat.set(2, 2); SCR.anisotropy = 8; return SCR;
}
// 把遊戲的烤漆材質升級成車用等級（清漆刮痕、接觸陰影、灰塵）
export function upgradePaint(m) {
  if (m.clearcoat > 0.3) { m.clearcoatRoughness = Math.max(m.clearcoatRoughness, 0.22); m.clearcoatRoughnessMap = scratchTex(); }
  m.envMapIntensity = 1.15;
  return withAO(m, 1);
}

// 平面投影 UV（畫布分三格）：左側面、右側面、車頭車頂車尾，每一面的文字方向都對
function planarUV(geo, box) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, uv = new Float32Array(P.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const sx = box.max.x - box.min.x, sy = box.max.y - box.min.y, sz = box.max.z - box.min.z;
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    n.copy(b).sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((v, k) => {
      let u, w;
      if (ax >= az && ax >= ay) { u = (n.x > 0 ? (box.max.z - v.z) / sz : 1 + (v.z - box.min.z) / sz) / 3; w = (v.y - box.min.y) / sy; }
      else if (az >= ay) { u = (2 + (n.z > 0 ? (v.x - box.min.x) / sx : (box.max.x - v.x) / sx)) / 3; w = (v.y - box.min.y) / sy; }
      else { u = (2 + (v.x - box.min.x) / sx) / 3; w = (v.z - box.min.z) / sz; }
      uv[(i + k) * 2] = u; uv[(i + k) * 2 + 1] = w;
    });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// 依三角形中心把一個網格拆成好幾個（方向燈左右、雨刷、螢幕、保險桿）
export function splitMesh(mesh, classify) {
  const g0 = mesh.geometry, g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, groups = {}, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, i + k)); const key = classify(c.multiplyScalar(1 / 3)); (groups[key] = groups[key] || []).push(i, i + 1, i + 2); }
  for (const [key, idx] of Object.entries(groups)) {
    const ng = new THREE.BufferGeometry();
    for (const [n, at] of Object.entries(g.attributes)) { const arr = new at.array.constructor(idx.length * at.itemSize); idx.forEach((s, d) => { for (let k = 0; k < at.itemSize; k++) arr[d * at.itemSize + k] = at.array[s * at.itemSize + k]; }); ng.setAttribute(n, new THREE.BufferAttribute(arr, at.itemSize, at.normalized)); }
    const nm = new THREE.Mesh(ng, mesh.material); nm.userData.part = key; nm.name = mesh.name; nm.position.copy(mesh.position); nm.quaternion.copy(mesh.quaternion); nm.scale.copy(mesh.scale);
    mesh.parent.add(nm);
  }
  mesh.parent.remove(mesh);
}
// 各車頭要拆的地方（座標用模型的）
const BUMPER = { euro: (c) => c.y < 1.0 && c.z > 1.98, us: () => false };
const SPLIT = {
  euro: {
    Lamp_Amber: (c) => (c.y > 2 ? 'marker' : c.x > 0 ? 'indL' : 'indR'), Lens_Dim: (c) => (c.z < -3 ? 'reverse' : 'dim'),
    Screens: (c) => (c.x > 0.35 ? 'cluster' : 'nav'), Wiper: (c) => (c.x < 0.074 ? 'wipR' : 'wipL'),
  },
  us: {
    Lamp_Amber: (c) => (c.y > 1.22 ? 'marker' : c.x > 0 ? 'indL' : 'indR'), Lens_Dim: (c) => (c.z < -3 ? 'reverse' : 'dim'),
    Screens: (c) => (c.x > 0.25 ? 'cluster' : 'nav'), Wiper: (c) => (c.x < 0 ? 'wipR' : 'wipL'),
  },
};
export const PAINT_NAME = { euro: 'Paint_Blue', us: 'Paint_Maroon' };
const INTERIOR = /^(Seat|Seat_Insert|Trim|Trim_Grey|Skin|Carpet|Headliner|Screen|Belt|Pedal)/;

// 模型載好後做一次：拆零件、烤漆 UV、材質升級
export function prepareModel(key, scene) {
  const each = (f) => { const l = []; scene.traverse((o) => o.isMesh && l.push(o)); l.forEach(f); };
  const hasAO = (o) => !!o.geometry.attributes.color;
  if (key === 'euro' || key === 'us') {
    each((o) => { const f = SPLIT[key][o.material.name]; if (f) splitMesh(o, f); else if (o.material.name === PAINT_NAME[key]) splitMesh(o, (c) => (BUMPER[key](c) ? 'bumper' : 'body')); });
    const box = new THREE.Box3(); each((o) => { if (o.material.name === PAINT_NAME[key]) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
    each((o) => { if (o.material.name === PAINT_NAME[key]) o.geometry = planarUV(o.geometry, box); });
    scene.userData.paintBox = box;
    // 螢幕：每個螢幕自己的 0～1 UV（左右上下照原本的方向）
    each((o) => {
      if (o.material.name !== 'Screens') return;
      const uv = o.geometry.attributes.uv; let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
      for (let i = 0; i < uv.count; i++) { u0 = Math.min(u0, uv.getX(i)); u1 = Math.max(u1, uv.getX(i)); v0 = Math.min(v0, uv.getY(i)); v1 = Math.max(v1, uv.getY(i)); }
      const arr = new Float32Array(uv.count * 2); for (let i = 0; i < uv.count; i++) { arr[i * 2] = (uv.getX(i) - u0) / (u1 - u0); arr[i * 2 + 1] = 1 - (uv.getY(i) - v0) / (v1 - v0); }
      o.geometry.setAttribute('uv', new THREE.BufferAttribute(arr, 2));
    });
  }
  if (key === 'trailer') each((o) => { if (o.material.name === 'TP_SIDE' || /__TP_SIDE/.test(o.name)) splitMesh(o, (c) => (c.x > 0 ? 'L' : 'R')); }); // v63：左右側板分開，貼紙才能都朝車頭
  const done = new Map();
  each((o) => {
    o.castShadow = o.receiveShadow = true;
    const m0 = o.material, k = m0.uuid + (hasAO(o) ? 'a' : ''); let m = done.get(k);
    if (!m) {
      const n = m0.name; m = m0.clone(); m.name = n; m.vertexColors = false;
      if (n === 'Chrome' || n === 'Lamp_Chrome') { m.roughness = 0.045; m.envMapIntensity = 1.35; }
      if (n === 'Alu' || n === 'Rim_Alu') { m.roughness = 0.24; m.envMapIntensity = 1.2; }
      if (n === 'Mirror') { m.roughness = 0.02; m.envMapIntensity = 1.3; }
      if (/^(Tyre|Tread|Sidewall)/.test(n) && m.normalScale) m.normalScale.set(1.35, 1.35);
      if (/^Glass/.test(n)) m = new THREE.MeshPhysicalMaterial({ name: n, color: n === 'Glass' ? 0x10191f : 0x05080a, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.52, transparent: true, opacity: n === 'Glass' ? 0.34 : 0.86, envMapIntensity: 1.6, depthWrite: false });
      if (n === 'Lens' || n === 'Visor') { m.transparent = true; m.depthWrite = false; m.envMapIntensity = 1.5; if (n === 'Lens') m.opacity = 0.22; }
      m.name = n;
      if (hasAO(o) && !m.transparent && n !== 'Screens') withAO(m, INTERIOR.test(n) || /^Lamp|^LED|^Projector|^Mirror/.test(n) ? 0.06 : 1);
      done.set(k, m);
    }
    o.material = m;
    if (m.transparent) o.castShadow = false;
  });
}
// 內裝顏色：座椅、門板飾條換色（保留皮革紋理）
export function interiorTint(m, which, own = '') {
  const k = own ? { Seat: 1, Seat_Insert: 0.75, Trim: 0.45, Skin: 0.6 }[m.name] : 0; // 自己調的顏色：座椅最亮、飾條深一點
  const c = own ? (k ? { [m.name]: new THREE.Color(own).multiplyScalar(k) } : null) : { beige: { Seat: 0xc9b08a, Seat_Insert: 0xb89a70, Trim: 0x6b5a45, Skin: 0x8a755a }, red: { Seat: 0x8f1616, Seat_Insert: 0x1b1b1d, Trim: 0x2a1012, Skin: 0x3a1416 } }[which];
  if (!c || !(m.name in c)) return null;
  const t = m.clone(); t.name = m.name; t.color.set(c[m.name]); t.userData = { ...m.userData, ao: false }; if (m.vertexColors) withAO(t, 0.06); return t;
}
// 車底接觸陰影（地上一片柔和的暗影，低畫質沒有陰影時車子也不會像浮著）
let CS = null;
export function contactShadow(w, l) {
  if (!CS) {
    const c = makeCanvas(128, 256), g = c.getContext('2d'); g.filter = 'blur(13px)'; g.fillStyle = 'rgba(0,0,0,1)'; g.fillRect(26, 26, 76, 204);
    const t = new THREE.CanvasTexture(c); CS = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, l * 1.18).rotateX(-Math.PI / 2), CS); m.renderOrder = 1; return m;
}
