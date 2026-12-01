// v46 零件組裝：把載好的車頭、改裝件、拖車裝到遊戲的卡車骨架上（駕駛室 C、底盤 tractor、拖車 trailer/T）
import * as THREE from 'three';
import { MODELS } from './modelLoader.js';
import { withAO, upgradePaint, interiorTint, contactShadow, PAINT_NAME } from './truckMaterials.js';
import { addCabDetail, cabMaterial } from './cabDetail.js';
import { KIT_ON, KIT_ON_CAB, SIDE_COLORS, AMBIENT_COLORS, rimMaterial } from './truckCustomization.js';

// 模型座標：車頭 +Z、左 +X、輪胎半徑 0.52。off＝整台往前移多少，讓牽引座對到拖車大栓（遊戲原點）、拖車轉彎不會撞到車頭
export const REAL_SPEC = {
  euro: { off: 2.45, front: 2.54, rearAxle: -2.65, frontAxle: 0.95, eye: [0.66, 2.44, 0.92], mirror: [1.45, 2.45, 2.3], head: [1.02, 0.74, 2.3], dash: [1.98, 1.72, 1.1], wipers: { wipL: [0.1, 1.84, 2.365, -1], wipR: [-0.625, 1.84, 2.335, -1] }, len: 6.0 },
  us: { off: 2.75, front: 3.78, rearAxle: -2.41, frontAxle: 2.75, eye: [0.52, 2.24, 0.52], mirror: [1.25, 2.08, 1.65], head: [0.92, 1.14, 3.43], dash: [1.94, 1.28, 0.92], wipers: { wipL: [0.2, 1.82, 1.76, -1], wipR: [-0.2, 1.82, 1.76, 1] }, len: 7.8 },
};
export const realKey = (cfg) => (cfg.cabStyle === 'us' ? 'us' : 'euro');
const cloneMesh = (o, mat) => { const n = new THREE.Mesh(o.geometry, mat || o.material); n.name = o.name; n.position.copy(o.position); n.quaternion.copy(o.quaternion); n.scale.copy(o.scale); n.castShadow = o.castShadow; n.receiveShadow = true; return n; };

// 車頭。x：{ cfg, m（遊戲共用燈材質等）, paintMat, own, geos, tractor, C, front, spins, windshield, wipers, spots, beams, screenMats, setWheel }
export function applyRealTruck(x) {
  const { cfg, m, own, tractor, C } = x, key = realKey(cfg), sp = REAL_SPEC[key], src = MODELS[key], off = sp.off;
  const paint = upgradePaint(x.paintMat), rim0 = rimMaterial(cfg, x.base), rim = rim0 && withAO(rim0, 1);
  if (rim) own.push(rim);
  const chromeB = cfg.bumper === 'chromeb' || cfg.c_bumper ? withAO(new THREE.MeshPhysicalMaterial({ color: cfg.c_bumper || 0xffffff, metalness: cfg.bumper === 'chromeb' ? 1 : 0.45, roughness: cfg.bumper === 'chromeb' ? 0.05 : 0.3, clearcoat: cfg.bumper === 'chromeb' ? 0 : 1, envMapIntensity: 1.4 }), 0.8) : null; if (chromeB) own.push(chromeB);
  const tank = cfg.tanks === 'chrome' || cfg.c_tanks ? withAO(new THREE.MeshPhysicalMaterial({ color: cfg.c_tanks || 0xffffff, metalness: cfg.tanks === 'chrome' ? 1 : 0.7, roughness: cfg.tanks === 'chrome' ? 0.05 : 0.28, envMapIntensity: 1.4 }), 0.8) : null; if (tank) own.push(tank);
  // v59：車架、水箱護罩、胎壁
  const mk = (o) => { const q = withAO(new THREE.MeshPhysicalMaterial(o), 0.8); own.push(q); return q; };
  const tint = (c, metal = 0.5, rough = 0.3) => mk({ color: c, metalness: metal, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.15 });
  const frameM = cfg.c_frame ? mk({ color: cfg.c_frame, metalness: cfg.frame === 'galv' ? 0.85 : 0.4, roughness: 0.4 }) : cfg.frame === 'red' ? mk({ color: 0x9c1414, metalness: 0.35, roughness: 0.38 }) : cfg.frame === 'galv' ? mk({ color: 0xaab0b4, metalness: 0.85, roughness: 0.42 }) : null;
  const grilleM = cfg.c_grille ? mk({ color: cfg.c_grille, metalness: cfg.grille === 'chrome' ? 1 : 0.4, roughness: cfg.grille === 'chrome' ? 0.08 : 0.4, envMapIntensity: 1.3, side: THREE.DoubleSide }) : cfg.grille === 'chrome' ? mk({ color: 0xffffff, metalness: 1, roughness: 0.06, envMapIntensity: 1.4, side: THREE.DoubleSide }) : cfg.grille === 'black' ? mk({ color: 0x0c0d0e, metalness: 0.3, roughness: 0.62, side: THREE.DoubleSide }) : null;
  const ringC = cfg.tireSpec === 'white' || cfg.tireSpec === 'red' ? cfg.c_tireSpec || (cfg.tireSpec === 'white' ? 0xe8e6df : 0xc21a1a) : 0;
  const glass = [], tints = new Map();
  for (const k of ['cluster', 'nav']) { x.screenMats[k] = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); own.push(x.screenMats[k]); }
  const matOf = (o) => {
    const mt = o.material, n = mt.name, part = o.userData.part;
    if (n === PAINT_NAME[key]) return part === 'bumper' && chromeB ? chromeB : paint;
    if (n === 'Projector') return m.head;
    if (n === 'LED') return m.drl;
    if (n === 'Lamp_Red') return m.tail;
    if (n === 'Lamp_Amber') return part === 'indL' ? m.indL : part === 'indR' ? m.indR : m.marker;
    if (n === 'Lens_Dim' && part === 'reverse') return m.reverse;
    if (n === 'Screens') return x.screenMats[part];
    if (rim && (n === 'Rim' || n === 'Rim_Alu')) return rim;
    if (tank && n === 'Alu') return tank;
    if (frameM && n === 'Chassis') return frameM;
    if (grilleM && (n === 'Grille' || n === 'Mesh')) return grilleM;
    cabMaterial(mt);
    if (!tints.has(n)) { const t = interiorTint(mt, cfg.interior, cfg.c_interior); if (t) own.push(t); tints.set(n, t); }
    return tints.get(n) || mt;
  };
  const ringMat = ringC ? new THREE.MeshStandardMaterial({ color: ringC, roughness: 0.75 }) : null, ringGeo = ringC ? new THREE.TorusGeometry(0.405, cfg.tireSpec === 'white' ? 0.016 : 0.008, 6, 56) : null; if (ringC) { own.push(ringMat); x.geos.push(ringGeo); }
  const addRing = (g, out) => { if (!ringC) return; const r = new THREE.Mesh(ringGeo, ringMat); r.rotation.y = Math.PI / 2; r.position.x = out; r.scale.z = 0.5; g.add(r); };
  const cabG = new THREE.Group(), chG = new THREE.Group(); cabG.position.z = chG.position.z = off; C.add(cabG); tractor.add(chG);
  for (const nd of src.children) {
    if (nd.name.startsWith('Wheel_')) {
      const g = new THREE.Group(); g.name = nd.name; g.position.copy(nd.position); g.rotation.order = 'YXZ';
      const rear = !nd.name.startsWith('Wheel_1'), wide = rear && cfg.rearWheel === 'wide', side = nd.name.endsWith('Left') ? 1 : -1; // v59：後輪寬單胎＝用單胎模型加寬
      const nd2 = wide ? src.children.find((q) => q.name === 'Wheel_1_' + (side > 0 ? 'Left' : 'Right')) || nd : nd;
      (nd2.isMesh ? [nd2] : nd2.children).forEach((o) => { if (o.isMesh) { const c = cloneMesh(o, matOf(o)); if (nd2.isMesh) c.position.set(0, 0, 0); if (wide) { c.scale.x *= 1.45; c.position.x -= side * 0.07; } g.add(c); } });
      addRing(g, side * (wide ? 0.17 : 0.158));
      chG.add(g); x.spins.push(g); if (nd.name.startsWith('Wheel_1')) x.front.push(g);
    } else if (nd.name === 'Steering_Wheel') {
      const s = nd.clone(true); s.traverse((o) => { if (o.isMesh) o.material = matOf(o); }); cabG.add(s); x.setWheel(s);
    } else {
      nd.traverse((o) => {
        if (!o.isMesh) return;
        const part = o.userData.part, w = part && sp.wipers[part];
        if (w) { // 真的雨刷：繞自己的轉軸擺
          const pv = new THREE.Group(); pv.position.set(w[0], w[1], w[2]); pv.userData.sign = w[3]; const c = cloneMesh(o, o.material); c.position.sub(pv.position); pv.add(c); cabG.add(pv); x.wipers.push(pv); return;
        }
        const c = cloneMesh(o, matOf(o)); cabG.add(c);
        if (o.material.name === 'Glass') { c.renderOrder = 4; glass.push(c); }
      });
    }
  }
  x.windshield.push(...glass); // 駕駛座視角時玻璃不畫（雨滴另外畫）
  // 立體改裝件
  const side = cfg.sidelights !== 'off' && cfg.c_sidelights ? cfg.c_sidelights : SIDE_COLORS[cfg.sidelights]; if (side) m.side.emissive.set(side);
  const kitC = {}; for (const k of ['visor', 'spoiler', 'skirts', 'stacks']) if (cfg['c_' + k] && cfg[k] === 'on') kitC[k] = tint(cfg['c_' + k], k === 'stacks' ? 1 : 0.45, k === 'stacks' ? 0.12 : 0.3);
  if (cfg.c_bumper && cfg.bumper === 'bull') kitC.bull = tint(cfg.c_bumper, 0.6, 0.28);
  const kitMat = (n) => ({ PAINT: x.kitPaint, lamp_bar: m.bar, lamp_mark: m.marker, lamp_side: m.side }[n]);
  for (const o of MODELS.kits.children) {
    const [k, kit] = o.name.split('__'); if (k !== key || !KIT_ON[kit] || !KIT_ON[kit](cfg)) continue;
    const c = cloneMesh(o, kitMat(o.material.name) && o.material.name !== 'PAINT' ? kitMat(o.material.name) : kitC[kit] || kitMat(o.material.name)); (KIT_ON_CAB.has(kit) ? cabG : chG).add(c);
  }
  // 氣氛燈：儀表板下緣、兩邊門板的燈條
  const amb = cfg.ambient !== 'off' && cfg.c_ambient ? cfg.c_ambient : AMBIENT_COLORS[cfg.ambient];
  if (amb) {
    const am = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: amb, emissiveIntensity: 3 }); own.push(am);
    const [dy, dz, hw] = sp.dash, strip = (w, h, d, px, py, pz) => { const g = new THREE.BoxGeometry(w, h, d); x.geos.push(g); const s = new THREE.Mesh(g, am); s.position.set(px, py, pz); cabG.add(s); };
    strip(hw * 1.8, 0.012, 0.012, 0, dy - 0.3, dz - 0.06); for (const s of [1, -1]) strip(0.012, 0.012, 0.8, s * (hw - 0.03), dy - 0.06, dz - 0.55);
    if (x.spots.length > 1) { const l = new THREE.PointLight(amb, 0.7, 2.2, 1.6); l.position.set(0, dy - 0.2, dz - 0.5); cabG.add(l); }
  }
  // v59：車頭後方工作燈（跟著大燈亮）
  if (cfg.worklight === 'on') {
    const bz = key === 'us' ? -1.2 : -0.42, by = key === 'us' ? 2.2 : 2.5, hb = new THREE.BoxGeometry(0.2, 0.14, 0.07), lb = new THREE.BoxGeometry(0.17, 0.11, 0.012), br = new THREE.BoxGeometry(0.03, 0.1, 0.16); x.geos.push(hb, lb, br);
    for (const s of [1, -1]) { const h = new THREE.Mesh(hb, m.black), l = new THREE.Mesh(lb, m.work), k = new THREE.Mesh(br, m.black); h.position.set(s * 0.72, by, bz); h.rotation.x = -0.3; l.position.set(0, 0, -0.04); h.add(l); k.position.set(s * 0.72, by - 0.02, bz + 0.1); cabG.add(h, k); }
  }
  x.geos.push(...addCabDetail(cabG, key, sp));
  // 大燈光移到模型的大燈
  const [hx, hy, hz] = sp.head;
  x.spots.forEach((s, i) => { const sx = x.spots.length === 1 ? 0 : i ? -1 : 1; s.position.set(sx * hx, hy, hz + off + 0.08); s.target.position.set(sx * 1.5, 0, hz + off + 30); });
  x.beams.forEach((b, i) => { if (i < 2) b.position.set((i ? -1 : 1) * hx, hy, hz + off + 0.12); else b.position.z = hz + off + 13; });
  const cs = contactShadow(2.5, sp.len); cs.position.set(0, 0.02, off + (sp.front + sp.rearAxle - 0.7) / 2); tractor.add(cs); x.geos.push(cs.geometry);
  const V = (a, s = 1) => new THREE.Vector3(a[0] * s, a[1], a[2] + off);
  return { camLocal: V(sp.eye), mirrorLocal: [V(sp.mirror), V(sp.mirror, -1)], frontZ: sp.front + off + 0.1, wheelbase: sp.frontAxle - sp.rearAxle, rimMat: rim, chG, cabG };
}

// 拖車。t：{ cfg, m, type, sideMat, plainMat, own, geos, trailer, T, tSpins, rim }。回傳載貨群組（沒有就 null）
export function buildRealTrailer(t) {
  const { cfg, m, type, T, trailer } = t, src = MODELS.trailer, load = new THREE.Group();
  const mats = { TP_SIDE: t.sideMat, TP_PLAIN: t.plainMat, lamp_red: m.tail, lamp_white: m.reverse, lamp_mark: SIDE_COLORS[cfg.sidelights] ? m.side : m.marker, gravel: m.gravel, wood: null };
  const skirtM = cfg.c_skirts && cfg.skirts === 'on' ? withAO(new THREE.MeshPhysicalMaterial({ color: cfg.c_skirts, metalness: 0.4, roughness: 0.35, clearcoat: 0.6 }), 1) : null; if (skirtM) t.own.push(skirtM);
  const show = { chassis: 1, tail_l: 1, tail_r: 1, [type]: 1, [cfg.skirts === 'on' ? 'skirts' : 'guard']: 1 };
  for (const o of src.children) {
    const [g, mn] = o.name.split('__');
    if (g === 'load_' + type) { load.add(cloneMesh(o, mats[mn])); continue; }
    if (!show[g]) continue;
    (g === type ? T : trailer).add(cloneMesh(o, g === 'tail_l' ? m.indL : g === 'tail_r' ? m.indR : g === 'skirts' && skirtM && !/^lamp/.test(mn) ? skirtM : mn === 'TP_SIDE' && o.userData.part === 'R' ? t.sideMatR : mats[mn]));
  }
  // 三軸輪子：用車頭模型的真實單胎（胎紋、胎側、輪框、螺絲、煞車盤）
  const rim = rimMaterial(cfg, t.base); if (rim) { withAO(rim, 1); t.own.push(rim); }
  for (const z of [-9.4, -10.7, -12.0]) for (const side of ['Left', 'Right']) {
    const nd = MODELS.euro.children.find((c) => c.name === 'Wheel_1_' + side), g = new THREE.Group(); g.position.set(side === 'Left' ? 1.04 : -1.04, 0.52, z);
    (nd.isMesh ? [nd] : nd.children).forEach((o) => { if (o.isMesh) { const c = cloneMesh(o, rim && o.material.name === 'Rim' ? rim : o.material); if (nd.isMesh) c.position.set(0, 0, 0); g.add(c); } });
    trailer.add(g); t.tSpins.push(g);
  }
  const cs = contactShadow(2.5, 13.6); cs.position.set(0, 0.018, -5.9); trailer.add(cs); t.geos.push(cs.geometry);
  if (load.children.length) { T.add(load); return load; }
  return null;
}
