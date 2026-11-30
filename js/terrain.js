// v57 寫實地表（電腦 HIGH／ULTRA）：草地、泥草、林地、岩石四種實拍貼圖，依坡度、高度、雜訊混合；路面輪胎痕；路面裂縫補丁油漬
import * as THREE from 'three';
import { canvasTex, rng } from './util.js';
import { WET_PARS, WET_COLOR, WET_ROUGH, WET_NORMAL, WET_OUT, wetUniforms } from './wetroad.js';

const LAYERS = ['Grass007', 'Ground037', 'Ground068', 'Rock030'], DIR = 'public/assets/environment/';
let sets = null;
// 八張圖合成兩個貼圖陣列（只佔兩個貼圖位置）
export function terrainReady() {
  if (sets) return sets.p;
  const size = 1024, mk = (srgb) => {
    const t = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * LAYERS.length).fill(srgb ? 90 : 128), size, size, LAYERS.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; return t;
  };
  sets = { col: mk(true), nor: mk(false) };
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d', { willReadFrequently: true });
  const put = (img, tex, i) => { c.setTransform(1, 0, 0, -1, 0, size); c.drawImage(img, 0, 0, size, size); tex.image.data.set(c.getImageData(0, 0, size, size).data, i * size * size * 4); };
  const load = (u) => new THREE.ImageLoader().loadAsync(u);
  sets.p = Promise.all(LAYERS.flatMap((n, i) => [load(`${DIR}${n}/Color.jpg`).then((im) => put(im, sets.col, i)), load(`${DIR}${n}/NormalGL.jpg`).then((im) => put(im, sets.nor, i))]))
    .then(() => { sets.col.needsUpdate = sets.nor.needsUpdate = true; sets.fail.value = 0; return true; }).catch((e) => { console.error('地表貼圖載入失敗', e); return false; });
  sets.fail = { value: 1 }; // 還沒下載完先用純色（v57 網路慢時地面會全黑）
  return sets.p;
}
const NOISE = `
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(tHash(i), tHash(i + vec2(1, 0)), f.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), f.x), f.y); }
float tFbm(vec2 p) { return tNoise(p) * 0.55 + tNoise(p * 2.3 + 7.1) * 0.3 + tNoise(p * 5.1 + 3.3) * 0.15; }`;
// mode：'ground'（平地，不看頂點色）、'hill'（山、路邊坡：頂點色決定哪裡是草、土、雪）
export function terrainMat(mat, mode, addSnow) {
  terrainReady(); const hill = mode === 'hill';
  mat.map = null; mat.normalMap = null; mat.roughnessMap = null; mat.aoMap = null; mat.needsUpdate = true;
  const snowAmt = mat.userData.snowK ? mat.userData.snowK.value : 1; delete mat.userData.snowK;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tCol = { value: sets.col }; sh.uniforms.tNor = { value: sets.nor }; sh.uniforms.tFail = sets.fail;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vTW;\nvarying vec3 vTN;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform mediump sampler2DArray tCol;\nuniform mediump sampler2DArray tNor;\nuniform float tFail;\nvarying vec3 vTW;\nvarying vec3 vTN;\nvec3 tWN;\n${NOISE}\nvoid main() {`)
      .replace('#include <color_fragment>', `
      {
        vec3 N = normalize(vTN); if (!gl_FrontFacing && ${hill ? 'true' : 'false'}) N = -N; N.y = abs(N.y);
        vec2 P = vTW.xz; float dist = length(vTW - cameraPosition), far = smoothstep(35.0, 160.0, dist);
        float m1 = tFbm(P / 23.0), m2 = tFbm(P / 91.0 + 5.0);
        float rock = smoothstep(0.80, 0.62, N.y + (m1 - 0.5) * 0.12), forest = smoothstep(6.0, 34.0, vTW.y + (m1 - 0.5) * 18.0), white = 0.0, bare = 0.0;
        ${hill ? `float lum = dot(vColor.rgb, vec3(0.333)); white = smoothstep(0.45, 0.7, lum); bare = 1.0 - smoothstep(0.0, 0.025, vColor.g - vColor.r); rock = max(rock, bare * smoothstep(0.97, 0.80, N.y)); rock = max(rock, smoothstep(140.0, 190.0, vTW.y));` : ''}
        float dirt = smoothstep(0.44, 0.66, m1 * 0.65 + m2 * 0.45) * 0.9; dirt = max(dirt, bare * (1.0 - rock));
        // 兩種大小混著貼，遠近都不會看出重複
        vec2 uA = P / 3.2, uB = mat2(0.8, -0.6, 0.6, 0.8) * P / 11.0, uC = mat2(0.6, 0.8, -0.8, 0.6) * P / 47.0;
        #define TL(l) mix(mix(texture(tCol, vec3(uA, l)).rgb, texture(tCol, vec3(uB, l)).rgb, 0.45), texture(tCol, vec3(uC, l)).rgb, far * 0.8)
        vec3 g = TL(0.0) * vec3(0.74, 0.62, 0.62), d = TL(1.0) * vec3(0.66, 0.64, 0.56), f = TL(2.0) * vec3(0.74, 0.88, 0.66);
        g = mix(g, vec3(dot(g, vec3(0.33))) * vec3(0.95, 1.1, 0.6), 0.28);
        vec3 w3 = pow(abs(N), vec3(5.0)); w3 /= w3.x + w3.y + w3.z;
        float rs = mix(5.0, 24.0, far);
        vec3 r = texture(tCol, vec3(vTW.zy / rs, 3.0)).rgb * w3.x + texture(tCol, vec3(P / rs, 3.0)).rgb * w3.y + texture(tCol, vec3(vTW.xy / rs, 3.0)).rgb * w3.z;
        ${hill ? 'r = mix(r, r * 0.4 + vColor.rgb * 0.75, bare * 0.7);' : ''}
        vec3 alb = mix(mix(g, d, dirt), f, forest * 0.75); alb = mix(alb, r * 1.5, rock); alb *= 0.66 + m2 * 0.45 + (m1 - 0.5) * 0.35;
        alb = mix(alb, vec3(0.86, 0.89, 0.93), white);
        if (tFail > 0.5) alb = ${hill ? 'vColor.rgb' : 'vec3(0.12, 0.2, 0.06)'};
        diffuseColor.rgb *= alb;
        // 凹凸
        float layer = rock > 0.5 ? 3.0 : forest > 0.6 ? 2.0 : dirt > 0.5 ? 1.0 : 0.0, k = (1.0 - far) * (1.0 - white);
        vec3 nm = texture(tNor, vec3(uA, layer)).xyz * 2.0 - 1.0; vec3 bump = vec3(nm.x, 0.0, nm.y) * w3.y;
        if (rock > 0.2) { vec3 nx = texture(tNor, vec3(vTW.zy / rs, 3.0)).xyz * 2.0 - 1.0, nz = texture(tNor, vec3(vTW.xy / rs, 3.0)).xyz * 2.0 - 1.0; bump += (vec3(0.0, nx.y, nx.x) * w3.x + vec3(nz.x, nz.y, 0.0) * w3.z) * rock; k = max(k, rock * 0.6); }
        tWN = normalize(N + bump * k * 0.9);
      }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n      normal = normalize((viewMatrix * vec4(tWN, 0.0)).xyz);');
  };
  addSnow(mat, snowAmt); mat.customProgramCacheKey = () => 'terrain-' + mode;
  return mat;
}
// 路面：輪胎常壓的地方比較黑、比較亮，再加大片深淺不一。across＝uv.x 就是馬路的橫向（公尺寬 w）
export function roadWear(mat, w, addSnow) {
  const snowAmt = mat.userData.snowK ? mat.userData.snowK.value : 0.35; delete mat.userData.snowK;
  mat.onBeforeCompile = (sh) => {
    wetUniforms(sh);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vTW;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vTW;\n${NOISE}\n${WET_PARS}float tTrack;\nfloat tMac;\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 P = vTW.xz; tMac = tFbm(P / 9.0) * 0.6 + tFbm(P / 2.1) * 0.4; tTrack = 0.0;
        ${w ? `float xm = (vMapUv.x - 0.5) * ${w.toFixed(1)}; float ax = abs(abs(xm) - 3.5); /* 車道中心在 ±1.75、±5.25 */ float lane = abs(ax - 1.75); tTrack = exp(-pow((lane - 0.85) / 0.3, 2.0)) * (0.55 + tFbm(vec2(xm, P.x + P.y) / 6.0) * 0.6);` : ''}
        diffuseColor.rgb *= (0.8 + tMac * 0.42) * (1.0 - tTrack * 0.2);
        ${WET_COLOR} }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n      roughnessFactor = clamp(roughnessFactor * (1.0 - tTrack * 0.16) * (0.9 + tMac * 0.2), 0.04, 1.0);\n      ' + WET_ROUGH)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + WET_NORMAL)
      .replace('#include <opaque_fragment>', WET_OUT + '\n#include <opaque_fragment>');
  };
  addSnow(mat, snowAmt); mat.customProgramCacheKey = () => 'roadwear-' + w; mat.needsUpdate = true;
  return mat;
}
// 裂縫、補丁、油漬、煞車痕（貼在路面上的一張張小圖）。spots＝[{ x, z, ry, y }] 由呼叫的人決定可以放的位置
export function roadDecals(root, spots, addSnow) {
  const r = rng(571), S = 256, atlas = canvasTex(S * 4, S * 2, (c) => {
    const cell = (i, fn) => { c.save(); c.translate((i % 4) * S, Math.floor(i / 4) * S); c.beginPath(); c.rect(2, 2, S - 4, S - 4); c.clip(); fn(); c.restore(); };
    const crack = (x, y, a, len, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(x, y); while (len > 0 && w > 0.4) { const s = 6 + r() * 9; a += (r() - 0.5) * 1.0; x += Math.cos(a) * s; y += Math.sin(a) * s; c.lineTo(x, y); len -= s; if (r() < 0.12) { c.stroke(); crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), len * 0.5, w * 0.65); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); } } c.stroke(); };
    for (const i of [0, 1]) cell(i, () => { c.strokeStyle = 'rgba(8,8,9,.8)'; crack(20, 60 + r() * 130, 0, 300, 3.2); crack(120 + r() * 40, 20, 1.5, 220, 2.4); });
    for (const i of [2, 3]) cell(i, () => { c.fillStyle = i === 2 ? 'rgba(14,14,16,.72)' : 'rgba(52,52,54,.6)'; c.beginPath(); c.roundRect(28, 60, 200, 136, 6); c.fill(); c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 4; c.stroke(); for (let k = 0; k < 500; k++) { const v = (r() * 60) | 0; c.fillStyle = `rgba(${v},${v},${v},.4)`; c.fillRect(30 + r() * 196, 62 + r() * 132, 2, 2); } });
    for (const i of [4, 5]) cell(i, () => { for (let k = 0; k < 7; k++) { const x = 128 + (r() - 0.5) * 90, y = 128 + (r() - 0.5) * 90, R = 16 + r() * 52, g = c.createRadialGradient(x, y, 2, x, y, R); g.addColorStop(0, 'rgba(4,4,6,.6)'); g.addColorStop(0.7, 'rgba(6,6,8,.28)'); g.addColorStop(1, 'rgba(6,6,8,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S); } });
    for (const i of [6, 7]) cell(i, () => { for (const x of [92, 164]) { const g = c.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(6,6,7,0)'); g.addColorStop(0.35, 'rgba(6,6,7,.55)'); g.addColorStop(1, 'rgba(6,6,7,0)'); c.fillStyle = g; for (let k = 0; k < 5; k++) c.fillRect(x - 11 + k * 4.6, 0, 2.6, S); } });
  });
  atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), cell = new Float32Array(spots.length);
  const mat = new THREE.MeshStandardMaterial({ map: atlas, transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aCell;\nvoid main() {').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = (vec2(mod(aCell, 4.0), 1.0 - floor(aCell / 4.0)) + clamp(vMapUv, 0.01, 0.99)) * vec2(0.25, 0.5);'); };
  addSnow(mat, 0.6); mat.customProgramCacheKey = () => 'decal';
  const cells = new Map(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  for (const s of spots) { const k = Math.floor(s.x / 200) + ',' + Math.floor(s.z / 200); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); }
  for (const list of cells.values()) {
    const g = geo.clone(), kind = new Float32Array(list.length), im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((s, i) => {
      const t = r(), k = t < 0.42 ? (r() < 0.5 ? 0 : 1) : t < 0.62 ? (r() < 0.5 ? 2 : 3) : t < 0.86 ? (r() < 0.5 ? 4 : 5) : (r() < 0.5 ? 6 : 7); kind[i] = k;
      const w = k < 2 ? 2.2 + r() * 2.5 : k < 4 ? 1.4 + r() * 2 : k < 6 ? 0.9 + r() * 1.6 : 2.7, l = k >= 6 ? 7 + r() * 9 : w * (0.8 + r() * 0.7);
      q.setFromAxisAngle(up, k >= 2 && k < 4 || k >= 6 ? s.ry : r() * 6.28); m4.compose(v.set(s.x, s.y ?? 0.044, s.z), q, s3.set(w, 1, l)); im.setMatrixAt(i, m4);
    });
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(kind, 1)); im.computeBoundingSphere(); im.receiveShadow = true; im.userData.noAO = true; root.add(im);
  }
}
