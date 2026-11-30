// v58 雨天路面真反射（電腦 HIGH／ULTRA）：用鏡像鏡頭把場景畫進半解析度貼圖，濕路面、積水再用螢幕位置取樣
import * as THREE from 'three';

const dummy = new THREE.DataTexture(new Uint8Array([60, 64, 70, 255]), 1, 1); dummy.needsUpdate = true;
export const WET = { on: false, live: { value: 0 }, k: { value: 0 }, tex: { value: dummy }, m: { value: new THREE.Matrix4() }, t: { value: 0 }, rain: { value: 0 } };
// 路面材質的著色器片段（terrain.js 的 roadWear 用）
export const WET_PARS = 'uniform float uWetK;\nuniform sampler2D uRefl;\nuniform mat4 uReflM;\nuniform float uWetT;\nuniform float uRain;\nuniform float uReflOn;\nfloat wPud;\n';
export function wetUniforms(sh) { sh.uniforms.uWetK = WET.k; sh.uniforms.uRefl = WET.tex; sh.uniforms.uReflM = WET.m; sh.uniforms.uWetT = WET.t; sh.uniforms.uReflOn = WET.live; sh.uniforms.uRain = WET.rain; }
export const WET_COLOR = 'wPud = uWetK * smoothstep(0.47, 0.60, tFbm(vTW.xz / 5.5 + 31.0) * 0.7 + tFbm(vTW.xz / 1.9) * 0.3 + tTrack * 0.03); diffuseColor.rgb *= 1.0 - wPud * 0.45;';
export const WET_ROUGH = 'roughnessFactor = mix(roughnessFactor, 0.34, wPud);';
export const WET_NORMAL = `
      if (wPud > 0.01) {
        vec2 rp = vTW.xz; vec2 rip = vec2(0.0);
        if (uRain > 0.0) for (int i = 0; i < 2; i++) { vec2 q = rp * (2.2 + float(i) * 1.3) + float(i) * 17.0, ce = floor(q), fr = fract(q) - 0.5; float h1 = tHash(ce + floor(uWetT * 1.6 + tHash(ce) * 9.0)), ph = fract(uWetT * 1.6 + tHash(ce) * 9.0); vec2 d = fr - (vec2(h1, fract(h1 * 7.3)) - 0.5) * 0.5; float l = length(d); rip += normalize(d + 1e-4) * sin((l - ph * 0.5) * 42.0) * smoothstep(0.09, 0.0, abs(l - ph * 0.5)) * (1.0 - ph); }
        vec3 rw = normalize(mat3(viewMatrix) * vec3(rip.x * 0.16, 1.0, rip.y * 0.16));
        normal = normalize(mix(normal, rw, wPud * 0.95));
      }`;
export const WET_OUT = `
      if (uWetK > 0.01 && abs(vTW.y) < 0.35) {
        vec3 V = normalize(cameraPosition - vTW), wn = inverseTransformDirection(normal, viewMatrix);
        float Fr = 0.025 + 0.975 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
        vec4 rq = uReflM * vec4(vTW.x, 0.02, vTW.z, 1.0); vec2 ruv = rq.xy / rq.w + wn.xz * vec2(0.05, 0.09);
        float lod = (1.0 - wPud) * 3.2, sm = (1.0 - wPud) * 0.03;
        vec3 rc = (textureLod(uRefl, ruv, lod).rgb * 2.0 + textureLod(uRefl, ruv + vec2(0.0, sm), lod).rgb + textureLod(uRefl, ruv - vec2(0.0, sm), lod).rgb) * 0.25;
        vec2 ed = smoothstep(vec2(0.0), vec2(0.04), ruv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - ruv);
        float rk = uWetK * mix(Fr * 0.8, 0.10 + 0.9 * Fr, wPud) * ed.x * ed.y * smoothstep(260.0, 160.0, length(cameraPosition - vTW));
        outgoingLight = mix(outgoingLight, min(rc, vec3(2.2)), clamp(rk, 0.0, 0.92) * uReflOn);
        outgoingLight = min(outgoingLight, vec3(mix(1.15, 0.9, wPud))); // 路燈、大燈在水面的亮斑壓住，不要一團白光
      }`;
// v59：展示間地板（磨石子亮面）：沿用同一張反射貼圖
export function floorReflect(mat) {
  mat.onBeforeCompile = (sh) => {
    wetUniforms(sh);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vTW;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vTW;\nuniform sampler2D uRefl;\nuniform mat4 uReflM;\nuniform float uReflOn;\nvoid main() {').replace('#include <opaque_fragment>', `
      if (uReflOn > 0.5 && vTW.y < -300.0) {
        vec3 V = normalize(cameraPosition - vTW); float Fr = 0.05 + 0.95 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
        vec4 rq = uReflM * vec4(vTW, 1.0); vec2 ruv = rq.xy / rq.w; float lod = 1.6;
        vec3 rc = (textureLod(uRefl, ruv, lod).rgb * 2.0 + textureLod(uRefl, ruv + vec2(0.0, 0.006), lod + 0.6).rgb + textureLod(uRefl, ruv - vec2(0.0, 0.006), lod + 0.6).rgb) * 0.25;
        outgoingLight = mix(outgoingLight, min(rc, vec3(1.6)), clamp(Fr * 0.8 + 0.06, 0.0, 0.75));
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'showfloor';
}
export function createWetReflection(renderer, scene, ultra) {
  WET.on = true;
  let rt = null; const cam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), look = new THREE.Vector3(), pos = new THREE.Vector3(), rot = new THREE.Matrix4(); let tick = 0;
  let Y = 0.03;
  return {
    // active＝下雨而且在市區平地
    update(camera, dt, wet, rain, active, floorY = null) {
      Y = floorY === null ? 0.03 : floorY + 0.035; // 展示間：地板高度
      WET.k.value += ((wet ? 1 : 0) - WET.k.value) * Math.min(1, dt * 1.5); if (!wet && WET.k.value < 0.01) WET.k.value = 0; WET.t.value += dt; WET.rain.value = rain ? 1 : 0;
      if (!WET.on || !active || (floorY === null && WET.k.value < 0.02)) { WET.tex.value = dummy; WET.live.value = 0; return; }
      const sz = renderer.getDrawingBufferSize(new THREE.Vector2()), f = ultra ? 0.6 : 0.42, w = Math.max(64, Math.round(sz.x * f)), h = Math.max(64, Math.round(sz.y * f));
      if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
      else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      if (tick++ % (ultra ? 2 : 3) === 0 || WET.tex.value === dummy) {
        camera.updateMatrixWorld(); pos.setFromMatrixPosition(camera.matrixWorld); if (pos.y <= Y + 0.1) { WET.live.value = 0; return; }
        rot.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(pos);
        cam.position.set(pos.x, 2 * Y - pos.y, pos.z);
        look.y = 2 * Y - look.y; cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.reflect(new THREE.Vector3(0, 1, 0)); cam.lookAt(look);
        cam.far = 340; cam.near = camera.near; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
        cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        WET.m.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
        // 斜的近平面：路面以下的東西不要畫
        plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, Y + 0.03, 0)).applyMatrix4(cam.matrixWorldInverse);
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam.projectionMatrix.elements;
        q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q));
        P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        const old = renderer.getRenderTarget(), sa = renderer.shadowMap.autoUpdate, ac = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; WET.tex.value = dummy; WET.live.value = 0; // 正在畫這張貼圖，路面不能同時讀它
        renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sa; renderer.autoClear = ac;
      }
      WET.tex.value = rt.texture; WET.live.value = 1;
    },
  };
}
