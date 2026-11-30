// 天空、時間（白天／黃昏／晚上／自動日夜循環）、天氣（晴／雨／霧／雪）、雨滴、雪花
import * as THREE from 'three';
import { installCascade, installAtmosphere } from './graphics.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { rng } from './util.js';

const TIMES = {
  dawn: { elev: 3, azim: 95, lightElev: 6, sunColor: 0xffb48a, sunI: 3.0, hemiSky: 0xa9b8d8, hemiGround: 0x4a4038, hemiI: 0.7, turb: 6, ray: 2.6, mie: 0.01, mieG: 0.93, exposure: 0.72, fog: 0xe6c0b0, envI: 0.8, night: 0.35 }, // v37：日出（東邊、粉橘色）
  day: { elev: 50, azim: 140, lightElev: 38, sunColor: 0xffead2, sunI: 3.0, hemiSky: 0xbcd6ff, hemiGround: 0x4f5a3c, hemiI: 1.0, turb: 3, ray: 1.1, mie: 0.004, mieG: 0.8, exposure: 0.62, fog: 0xbfd0df, envI: 1.0, night: 0 },
  dusk: { elev: 2.5, azim: 250, lightElev: 7, sunColor: 0xff9248, sunI: 3.8, hemiSky: 0x9a88b8, hemiGround: 0x4a3a30, hemiI: 0.65, turb: 9, ray: 3, mie: 0.012, mieG: 0.95, exposure: 0.75, fog: 0xd0a080, envI: 0.85, night: 0.45 },
  night: { elev: -14, azim: 200, lightElev: 42, sunColor: 0x9fb4ff, sunI: 0.32, hemiSky: 0x2a3658, hemiGround: 0x0c0e12, hemiI: 0.45, turb: 1.5, ray: 0.4, mie: 0.003, mieG: 0.7, exposure: 0.75, fog: 0x0c1322, envI: 0.25, night: 1 },
};

export function createEnv(renderer, scene, noHdr = false, far = false) {
  const sky = new Sky(); sky.scale.setScalar(2000); sky.renderOrder = -2; scene.add(sky);
  const skyK = { value: 1 }; if (far) { sky.material.uniforms.uSkyK = skyK; sky.material.fragmentShader = sky.material.fragmentShader.replace('void main() {', 'uniform float uSkyK; void main() {').replace('vec4( retColor, 1.0 )', 'vec4( pow( max( retColor, vec3( 0.0 ) ), vec3( mix( 1.0, 2.2, uSkyK ) ) ) * mix( 1.0, 0.75, uSkyK ), 1.0 )'); } // v58：晴天的天空藍一點，雲才看得出來
  const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(2000); envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  // v45：每個時段自己的實拍 HDRI（Poly Haven，CC0）：反射、環境光；黃昏和陰天也當背景天空
  const HDR_FILES = { day: 'textures/sky_partly_cloudy_1k.hdr', dusk: 'public/assets/hdri/qwantani_dusk_2_puresky_1k.hdr', night: 'public/assets/hdri/dikhololo_night_1k.hdr', overcast: 'public/assets/hdri/kloofendal_overcast_puresky_1k.hdr' };
  const HDR = {}, HDR_BG = {}, hdrLoading = {};
  let hdrEnv = null; // 舊程式用：有任何一張載好就不是 null
  function loadHdr(key) {
    if (noHdr || HDR[key] || hdrLoading[key]) return; // v51：LOW 畫質不載 HDRI（每張 1～2 MB，轉換也很耗）
    hdrLoading[key] = import('three/addons/loaders/RGBELoader.js').then(({ RGBELoader }) => new RGBELoader().loadAsync(HDR_FILES[key])).then((hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      HDR[key] = pmrem.fromEquirectangular(hdr).texture; HDR_BG[key] = hdr; hdrEnv = hdrEnv || HDR[key];
      if (state.time) apply(state.time, state.weather);
    }).catch((e) => console.error('HDRI 載入失敗（改用程式天空）：', HDR_FILES[key], e));
  }
  const hdrKey = (time, weather, P) => P.night >= 0.7 ? 'night' : ['overcast', 'rain', 'heavy', 'storm', 'fog', 'snow'].includes(weather) ? 'overcast' : (time === 'dusk' || time === 'dawn' || P.night > 0.3) ? 'dusk' : 'day';
  loadHdr('day');

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  // v57：HIGH／ULTRA 第二層陰影：涵蓋 520 公尺，每 6 格更新一次
  let sun2 = null, farTick = 0;
  if (far) {
    installCascade(); installAtmosphere(); Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46 });
    sun2 = new THREE.DirectionalLight(0xffffff, 1); sun2.castShadow = true; sun2.shadow.mapSize.set(2048, 2048);
    Object.assign(sun2.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 1, far: 900 }); sun2.shadow.bias = -0.0006; sun2.shadow.normalBias = 0.35; sun2.shadow.autoUpdate = false; sun2.shadow.needsUpdate = true;
    scene.add(sun2, sun2.target);
  }
  // v58：會飄的雲（晴天白天、日出；HIGH／ULTRA）
  let clouds = null;
  if (far) {
    clouds = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCol: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uK: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uT; uniform vec3 uSun; uniform vec3 uCol; uniform vec3 uShade; uniform float uK;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vD); if (d.y < 0.015) discard;
          vec2 p = d.xz / (d.y + 0.16) * 1.5 + vec2(uT * 0.006, uT * 0.0025);
          float big = fbm(p * 0.55 + 20.0), c = fbm(p + big * 0.6), den = smoothstep(0.545, 0.79, c * 0.75 + big * 0.42);
          if (den < 0.004) discard;
          float c2 = fbm(p + big * 0.6 + normalize(uSun.xz + 1e-4) * 0.16), lit = clamp(0.62 + (c - c2) * 2.6 - den * 0.28, 0.0, 1.0);
          vec3 col = mix(uShade, uCol, lit) + uCol * pow(max(dot(d, uSun), 0.0), 20.0) * (1.0 - den) * 0.4;
          gl_FragColor = vec4(col, den * smoothstep(0.015, 0.16, d.y) * 0.94 * uK);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    clouds.renderOrder = -1; clouds.frustumCulled = false; clouds.userData.noAO = true; scene.add(clouds);
  }
  // 影子跟著車走時對齊到陰影格子，邊緣才不會一直閃
  const _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sp = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function snapTo(light, focus, dist) {
    const tex = (light.shadow.camera.right - light.shadow.camera.left) / light.shadow.mapSize.x;
    _sr.crossVectors(_up, lightDir).normalize(); _su.crossVectors(lightDir, _sr);
    const a = focus.dot(_sr), b = focus.dot(_su);
    _sp.copy(focus).addScaledVector(_sr, Math.round(a / tex) * tex - a).addScaledVector(_su, Math.round(b / tex) * tex - b);
    light.position.copy(_sp).addScaledVector(lightDir, dist); light.target.position.copy(_sp); light.target.updateMatrixWorld();
  }
  const sunDir = new THREE.Vector3(), lightDir = new THREE.Vector3();

  // 星星
  const r = rng(99), sp = [];
  for (let i = 0; i < 1600; i++) {
    const th = r() * Math.PI * 2, ph = Math.acos(r() * 0.95);
    sp.push(Math.sin(ph) * Math.cos(th) * 2500, Math.cos(ph) * 2500, Math.sin(ph) * Math.sin(th) * 2500);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
  stars.frustumCulled = false; stars.renderOrder = -1; scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf2f0e6, fog: false, depthWrite: false }));
  moon.renderOrder = -1;
  scene.add(moon);

  // 雨
  const RAIN = 2600;
  const rp = new Float32Array(RAIN * 6), rv = new Float32Array(RAIN);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaab4c0, transparent: true, opacity: 0.45 }));
  // 駕駛座視角：鏡頭附近（駕駛室裡面）的雨滴不要畫
  const nearClip = { value: 0 };
  const clipNear = (mat) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uNearClip = nearClip;
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vCamDist;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vCamDist = -mvPosition.z;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uNearClip;\nvarying float vCamDist;\nvoid main() {\n  if (vCamDist < uNearClip) discard;');
    };
  };
  clipNear(rain.material);
  // 雪花
  const SNOW = 2200, snp = new Float32Array(SNOW * 3), snv = new Float32Array(SNOW);
  const sng = new THREE.BufferGeometry(); sng.setAttribute('position', new THREE.BufferAttribute(snp, 3));
  const snowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); return t; })();
  const snow = new THREE.Points(sng, new THREE.PointsMaterial({ map: snowTex, size: 0.32, transparent: true, depthWrite: false, opacity: 0.85, color: 0xffffff, blending: THREE.AdditiveBlending })); // 疊加發亮：雪花是白的不是灰的
  clipNear(snow.material);
  snow.frustumCulled = false; snow.visible = false; scene.add(snow);
  const resetFlake = (i, cx, cy, cz, anyY) => { snp[i * 3] = cx + (r() - 0.5) * 70; snp[i * 3 + 1] = anyY ? cy - 10 + r() * 40 : cy + 22 + r() * 6; snp[i * 3 + 2] = cz + (r() - 0.5) * 70; snv[i] = 1.2 + r() * 1.3; };
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const resetDrop = (i, cx, cy, cz, anyY) => {
    const x = cx + (r() - 0.5) * 70, z = cz + (r() - 0.5) * 70, y = anyY ? cy - 10 + r() * 40 : cy + 25 + r() * 8;
    rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z; rp[i * 6 + 3] = x + 0.08; rp[i * 6 + 4] = y - 0.9; rp[i * 6 + 5] = z + 0.05;
    rv[i] = 22 + r() * 8;
  };

  const state = { time: 'day', weather: 'clear', night: 0, wet: false, snow: false, indoor: false };
  const fogBase = new THREE.Fog(0xbfd0df, 300, 2600);
  scene.fog = fogBase;

  // 兩個時段之間慢慢過渡（自動日夜循環用）：k＝0 是 a、1 是 b
  function mixTimes(a, b, k) {
    const A = TIMES[a], B = TIMES[b], P = {};
    for (const key of Object.keys(A)) {
      if (['sunColor', 'hemiSky', 'hemiGround', 'fog'].includes(key)) P[key] = new THREE.Color(A[key]).lerp(new THREE.Color(B[key]), k).getHex();
      else if (key === 'azim') { let d = B.azim - A.azim; if (d > 180) d -= 360; if (d < -180) d += 360; P.azim = A.azim + d * k; }
      else P[key] = A[key] + (B[key] - A[key]) * k;
    }
    return P;
  }
  function apply(time, weather, mix = null, regen = true) {
    state.time = time; state.weather = weather;
    const P = mix || TIMES[time];
    const thunder = weather === 'storm', storm = thunder || weather === 'heavy', rainy = weather === 'rain' || storm, // v43：heavy＝大雨（沒有打雷）、storm＝雷雨
      foggy = weather === 'fog', snowy = weather === 'snow', over = weather === 'overcast'; // v37：陰天、大雨
    const u = sky.material.uniforms;
    for (const s of [sky, envSky]) {
      const uu = s.material.uniforms;
      uu.turbidity.value = P.turb + (rainy ? 10 : foggy ? 6 : snowy ? 8 : over ? 9 : 0);
      uu.rayleigh.value = rainy || snowy ? P.ray * 0.4 : over ? P.ray * 0.5 : P.ray;
      uu.mieCoefficient.value = P.mie * (rainy || foggy || snowy ? 3 : 1);
      uu.mieDirectionalG.value = P.mieG;
    }
    const phi = THREE.MathUtils.degToRad(90 - P.elev), th = THREE.MathUtils.degToRad(P.azim);
    sunDir.setFromSphericalCoords(1, phi, th);
    u.sunPosition.value.copy(sunDir); envSky.material.uniforms.sunPosition.value.copy(sunDir);
    lightDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - P.lightElev), th + (time === 'night' ? 1.2 : 0));
    sun.color.set(P.sunColor);
    sun.intensity = P.sunI * (storm ? 0.12 : rainy ? 0.25 : foggy ? 0.45 : snowy ? 0.4 : over ? 0.4 : 1);
    hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround);
    hemi.intensity = P.hemiI * (storm ? 0.7 : rainy ? 0.85 : snowy ? 1.25 : over ? 1.15 : 1);
    renderer.toneMappingExposure = (P.exposure * (storm ? 0.72 : rainy ? 0.85 : over ? 0.92 : 1)) * (far && time === 'day' ? 1.28 : far && P.night < 0.3 ? 1.12 : 1);
    const fc = new THREE.Color(P.fog);
    if (rainy) fc.lerp(new THREE.Color(time === 'night' ? 0x0a0d12 : 0x7d8792), 0.6);
    if (foggy) fc.lerp(new THREE.Color(time === 'night' ? 0x1a1e24 : 0xc4c8cc), 0.75);
    if (snowy) fc.lerp(new THREE.Color(time === 'night' ? 0x1c2230 : 0xdfe5ec), 0.7);
    if (over) fc.lerp(new THREE.Color(time === 'night' ? 0x12161c : 0xa9b1ba), 0.6);
    if (storm) fc.lerp(new THREE.Color(0x3a424c), 0.5);
    fogBase.color.copy(fc);
    fogBase.near = foggy ? 4 : storm ? 12 : rainy ? 25 : snowy ? 20 : over ? 90 : 140; // v32：晴天也有一點淡淡的空氣霧，遠處比較有層次
    fogBase.far = foggy ? 120 : storm ? 240 : rainy ? 420 : snowy ? 520 : over ? 1200 : 1900;
    const nightish = P.night > 0.7;
    sky.visible = !nightish;
    scene.background = nightish ? fc.clone() : null;
    stars.visible = nightish && !rainy && !foggy && !snowy;
    moon.visible = nightish && !rainy && !foggy && !snowy;
    moon.position.copy(lightDir).multiplyScalar(2400);
    const sk = weather === 'clear' && time === 'day' ? 1 : weather === 'clear' && time === 'dawn' ? 0.6 : 0; state.skyTo = sk; state.cloudTo = sk > 0 ? 1 : weather === 'clear' && time === 'dusk' ? 0.7 : 0; if (!mix) { skyK.value = sk; if (clouds) clouds.material.uniforms.uK.value = state.cloudTo; } // 自動日夜循環時慢慢變，不要一下子跳
    if (clouds) { clouds.material.uniforms.uSun.value.copy(sunDir); clouds.material.uniforms.uCol.value.set(P.sunColor).lerp(new THREE.Color(0xffffff), 0.55).multiplyScalar(time === 'dawn' || time === 'dusk' ? 1.1 : 1.5); clouds.material.uniforms.uShade.value.set(P.hemiSky).lerp(new THREE.Color(0x9aa4b0), 0.5).multiplyScalar(0.55); }
    rain.visible = rainy; snow.visible = snowy; rain.material.opacity = storm ? 0.62 : 0.45;
    state.night = Math.min(1, P.night * (rainy || snowy ? 1.2 : 1));
    state.wet = rainy; state.snow = snowy; state.storm = thunder;
    // 反射用環境光：白天、黃昏用實拍天空 HDRI（烤漆、電鍍才有真的雲和光），晚上用程式算的暗天空
    if (regen) {
      if (envRT) envRT.dispose();
      envRT = null;
      const key = hdrKey(time, weather, P); loadHdr(key); state.hdrKey = key;
      if (HDR[key]) scene.environment = HDR[key];
      else {
        envSky.visible = true;
        envRT = pmrem.fromScene(envScene, 0, 0.1, 3000);
        scene.environment = envRT.texture;
      }
      // 黃昏、陰天：天空直接用實拍照片（雲比較真）；起霧、晚上不用
      const bgOk = (key === 'dusk' || key === 'overcast') && HDR_BG[key] && !foggy && P.night < 0.7;
      if (bgOk) { scene.background = HDR_BG[key]; scene.backgroundIntensity = key === 'dusk' ? 0.9 : (rainy || snowy ? 0.55 : 0.8); sky.visible = false; }
      else if (scene.background && scene.background.isTexture) { scene.background = nightish ? fc.clone() : null; sky.visible = !nightish; }
    }
    scene.environmentIntensity = (noHdr ? 0.5 : 1) * P.envI * (rainy ? 0.7 : 1) * (HDR[state.hdrKey] ? (state.hdrKey === 'night' ? 4.5 : state.hdrKey === 'overcast' ? (rainy || foggy || snowy ? 0.7 : 0.9) : 1 - P.night * 0.6) : 1);
    state.hemiBase = hemi.intensity; state.envBase = scene.environmentIntensity;
    if (regen) { for (let i = 0; i < RAIN; i++) resetDrop(i, 0, 0, 0, true); for (let i = 0; i < SNOW; i++) resetFlake(i, 0, 0, 0, true); }
    return state;
  }

  // covered＝鏡頭在隧道裡：天空光變暗、不下雨
  function update(dt, focus, cam, covered = false) {
    if (clouds) { const u = clouds.material.uniforms, f = Math.min(1, dt * 0.5); u.uT.value += dt; skyK.value += ((state.skyTo || 0) - skyK.value) * f; u.uK.value += ((state.cloudTo || 0) - u.uK.value) * f; clouds.visible = u.uK.value > 0.01 && !state.indoor; clouds.position.copy(cam); }
    snapTo(sun, focus, 200);
    if (sun2) { if (farTick++ % 6 === 0) { snapTo(sun2, focus, 450); sun2.shadow.needsUpdate = true; } }
    const c0 = state.cov || 0;
    state.cov = c0 + ((covered ? 1 : 0) - c0) * Math.min(1, dt * 3);
    // v37：大雨打雷閃電（每 6～18 秒一次；過一下才聽到雷聲）
    if (state.storm) {
      state.boltT = (state.boltT ?? 4) - dt;
      if (state.boltT <= 0) { state.boltT = 6 + Math.random() * 12; state.flash = 1; state.thunderDelay = 0.3 + Math.random() * 1.8; state.thunderDist = state.thunderDelay / 2.1; }
      if (state.thunderDelay > 0) { state.thunderDelay -= dt; if (state.thunderDelay <= 0) state.thunder = true; }
    }
    state.flash = Math.max(0, (state.flash || 0) - dt * 6);
    if (state.hemiBase !== undefined) {
      hemi.intensity = state.hemiBase * (1 - 0.75 * state.cov) + state.flash * 5 * (1 - state.cov);
      scene.environmentIntensity = state.envBase * (1 - 0.75 * state.cov);
    }
    if (!state.indoor) { rain.visible = ['rain', 'heavy', 'storm'].includes(state.weather) && state.cov < 0.5; snow.visible = state.weather === 'snow' && state.cov < 0.5; }
    if (snow.visible) {
      const tt = performance.now() / 1000;
      for (let i = 0; i < SNOW; i++) {
        snp[i * 3 + 1] -= snv[i] * dt; snp[i * 3] += Math.sin(tt * 0.8 + i) * 0.6 * dt; snp[i * 3 + 2] += Math.cos(tt * 0.6 + i * 1.3) * 0.5 * dt;
        if (snp[i * 3 + 1] < cam.y - 12 || Math.abs(snp[i * 3] - cam.x) > 40 || Math.abs(snp[i * 3 + 2] - cam.z) > 40) resetFlake(i, cam.x, cam.y, cam.z, false);
      }
      sng.attributes.position.needsUpdate = true;
    }
    if (rain.visible) {
      for (let i = 0; i < RAIN; i++) {
        const dy = rv[i] * dt;
        rp[i * 6 + 1] -= dy; rp[i * 6 + 4] -= dy;
        if (rp[i * 6 + 4] < cam.y - 12 || Math.abs(rp[i * 6] - cam.x) > 40 || Math.abs(rp[i * 6 + 2] - cam.z) > 40) resetDrop(i, cam.x, cam.y, cam.z, false);
      }
      rg.attributes.position.needsUpdate = true;
    }
  }

  function setIndoor(on) {
    state.indoor = on;
    if (on) { fogBase.userNear = [fogBase.near, fogBase.far]; fogBase.near = 1e5; fogBase.far = 1e6; } else if (fogBase.userNear) { [fogBase.near, fogBase.far] = fogBase.userNear; fogBase.userNear = null; } // v51：不要把霧拿掉（拿掉會讓所有材質重新編譯，手機會像當機）
    rain.visible = !on && ['rain', 'heavy', 'storm'].includes(state.weather); snow.visible = !on && state.weather === 'snow';
  }
  // 駕駛座：駕駛室裡面不要有雨雪
  function setCabClip(on) { nearClip.value = on ? 3.6 : 0; }

  return { apply, update, setIndoor, setCabClip, mixTimes, state, sun, hemi };
}
