// v59 透視檢修：把車身變透明或藏起來，看底盤、引擎、管線；點零件看說明、直接升級；升降機、展示間燈光
import * as THREE from 'three';
import { buildMechanics, PARTS, INFO, LAYERS } from './mechanics.js';

// 改裝設定裡會影響機械結構的欄位：這些沒變就不用重建
const KEYS = ['cabStyle', 'frame', 'suspension', 'brakes', 'tanks', 'airtank', 'exhaust', 'turbo', 'intake', 'cooling', 'engine', 'gbx', 'stacks'];
// GLB 車身裡屬於底盤的材質：檢修時由細緻的機械模型取代
const GLB_CHASSIS = /^(Chassis|Axle|Engine|Spring|Damper|Cast|Bolt|Strap|Alu|Under|Steel|Chequer)$/;
const PRESETS = {
  all: { n: '全部', body: 2, off: [], f: null },
  chassis: { n: '底盤', body: 0, off: ['engine', 'pipe'], f: 'rail' },
  engine: { n: '引擎', body: 0, off: ['wheel', 'susp', 'brake', 'fuel', 'frame'], f: 'block' },
  pipe: { n: '管線', body: 0, off: ['wheel', 'susp', 'frame', 'drive'], f: 'block' },
  body: { n: '車身', body: 1, off: [], f: null },
};
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9fc4dd, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
ghostMat.userData.shared = true;

export function createInspector(x) {
  const { S, SHOWROOM, scene, camera, canvas, $, getRig, getCfg, cardsHtml, pick: pickItem, buy, off, toast, click } = x;
  const I = { on: false, body: 0, layers: {}, hidden: new Set(), solo: null, sel: null, mech: null, key: '', lift: 0, liftTo: 0 };
  const panel = $('#inspPanel'), card = $('#inspCard'), ray = new THREE.Raycaster(), box = new THREE.Box3(), v = new THREE.Vector3();
  const hl = new Map(); let rigSeen = null;

  // ---- 升降機（四柱） ----
  const liftG = new THREE.Group(); liftG.visible = false; liftG.position.set(SHOWROOM.x, SHOWROOM.y, SHOWROOM.z + 5); scene.add(liftG);
  const yel = new THREE.MeshStandardMaterial({ color: 0xe0a800, roughness: 0.45, metalness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.5, metalness: 0.6 }), runs = [];
  for (const sx of [1, -1]) { for (const z of [-1.9, 6.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 0.24), yel); p.position.set(sx * 1.85, 1.3, z); p.castShadow = true; liftG.add(p); const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.6), dark); b.position.set(sx * 1.85, 0.06, z); liftG.add(b); } const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 8.7), dark); r.position.set(sx * 1.05, 0, 2.35); r.castShadow = r.receiveShadow = true; liftG.add(r); runs.push(r); }
  for (const z of [-1.9, 6.6]) { const c = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.14), yel); c.position.set(0, 0, z); liftG.add(c); runs.push(c); }

  const setAuto = (on) => { S.gAutoRotate = on; $('#rotateToggle').classList.toggle('active', on); $('#rotateToggle').textContent = on ? '⟳ 自動旋轉' : '▶︎ 手動旋轉'; };
  function clearHl() { for (const [m, mat] of hl) { m.material.dispose(); m.material = mat; } hl.clear(); }
  function highlight(id) {
    clearHl(); const g = I.mech && I.mech.parts.get(id); if (!g) return;
    g.traverse((m) => { if (!m.isMesh) return; const k = m.material.clone(); k.emissive = new THREE.Color(0xff8c1a); k.emissiveIntensity = 0.2; hl.set(m, m.material); m.material = k; });
  }
  // 車身：0 隱藏、1 實體、2 透明；輪子、改裝件、拖車跟著圖層
  function applyBody() {
    const rig = getRig(); if (!rig) return;
    const set = (o, st, chassisToo) => o.traverse((m) => {
      if (!m.isMesh || rig.beams.includes(m)) return; if (m.userData.inspMat === undefined) { m.userData.inspMat = m.material; m.userData.inspVis = m.visible; m.userData.inspRO = m.renderOrder; }
      const orig = m.userData.inspMat, n = orig && orig.name || '';
      if (chassisToo && GLB_CHASSIS.test(n) && I.on) { m.visible = false; return; }
      m.visible = st !== 0 && m.userData.inspVis; m.material = st === 2 ? ghostMat : orig; m.renderOrder = st === 2 ? 6 : m.userData.inspRO;
    });
    const st = !I.on ? 1 : I.layers.body === false ? 0 : I.body;
    set(rig.cab, st, true);
    if (rig.chG) for (const ch of rig.chG.children) { if (ch.name.startsWith('Wheel_')) set(ch, !I.on || I.layers.wheel !== false ? 1 : 0, false); else set(ch, st, false); }
    if (I.mech) for (const [id, g] of I.mech.parts) g.visible = I.solo ? I.solo === id : I.layers[INFO[id][0]] !== false && !I.hidden.has(id);
    if (I.solo) { set(rig.cab, 0, true); if (rig.chG) for (const ch of rig.chG.children) set(ch, 0, false); }
  }
  // 換零件會重建整台車：重新掛上去
  function attach() {
    const rig = getRig(), cfg = getCfg(); if (!I.on || !rig) return; rigSeen = rig;
    if (!rig.realModel) { close(); toast('簡單模型不能透視檢修，請到設定換成寫實模型'); return; }
    const k = KEYS.map((q) => cfg[q]).join('|');
    if (k !== I.key || !I.mech) { clearHl(); if (I.mech) I.mech.dispose(); I.mech = buildMechanics(cfg); I.key = k; }
    I.mech.group.position.z = off(cfg); rig.tractor.add(I.mech.group);
    applyBody(); if (I.sel) highlight(I.sel);
  }
  // side＝順便轉到零件那一側
  function focus(id, close = false, side = false) {
    const g = I.mech && I.mech.parts.get(id); if (!g) return;
    g.updateWorldMatrix(true, true); box.setFromObject(g); box.getCenter(v); const s = box.getSize(new THREE.Vector3()).length();
    S.gFocus = { x: v.x - SHOWROOM.x, y: v.y - SHOWROOM.y, z: v.z - SHOWROOM.z - 5 }; S.gRadius = Math.min(9, Math.max(1.1, s * (close ? 1.15 : 1.9))); setAuto(false);
    if (side) { const s0 = v.x - SHOWROOM.x; if (Math.abs(s0) > 0.12 && Math.sin(S.gAng) * s0 < 0.25 * Math.abs(s0)) S.gAng = s0 > 0 ? 1.15 : -1.15; S.gPitch = Math.max(S.gPitch, v.y - SHOWROOM.y - I.lift < 0.75 && I.lift > 1 ? -0.3 : 0.18); }
  }
  function focusOverview() { S.gFocus = { x: 0, y: 1.1 + I.lift, z: 2.6 }; S.gRadius = 7.4; S.gPitch = 0.22; }
  function preset(k) {
    const p = PRESETS[k]; I.preset = k; I.body = p.body; I.solo = null; I.hidden.clear(); I.layers = {}; for (const [l] of LAYERS) I.layers[l] = !p.off.includes(l);
    I.layers.body = p.body !== 0; if (p.body === 0) I.body = 2;
    applyBody(); if (p.f === 'block') { focus('block'); S.gRadius = 3.1; S.gPitch = 0.3; S.gAng = 1.2; } else { focusOverview(); if (k === 'chassis') { S.gPitch = I.lift > 0.5 ? -0.12 : 0.42; } }
    render();
  }
  function select(id, fly = true) {
    I.sel = id; highlight(id); if (fly) focus(id, false, true); render(); renderCard();
  }
  function setLift(on) { I.liftTo = on ? 1.75 : 0; liftG.visible = true; render(); }
  function render() {
    if (!I.on) return;
    const btn = (a, t, sel, extra = '') => `<button data-i="${a}" class="${sel ? 'active' : ''}" ${extra}>${t}</button>`;
    panel.innerHTML = `<div class="ip-head"><b>透視檢修</b><button data-i="close" title="關閉">✕</button></div>
      <div class="ip-row">${Object.entries(PRESETS).map(([k, p]) => btn('p:' + k, p.n, I.preset === k)).join('')}</div>
      <div class="ip-lab">圖層（點一下顯示／隱藏）</div>
      <div class="ip-row">${LAYERS.map(([k, n]) => btn('l:' + k, n, I.layers[k] !== false)).join('')}</div>
      <div class="ip-row">${btn('ghost', I.layers.body === false ? '車身：隱藏' : I.body === 1 ? '車身：實體' : '車身：透明', false)}${btn('lift', I.liftTo ? '⬇ 降下來' : '⬆ 升起來看底盤', !!I.liftTo)}${I.solo || I.hidden.size ? btn('showall', '全部顯示', false) : ''}</div>
      <div class="ip-lab">零件清單（點模型也可以）</div>
      <div class="ip-list">${['chassis', 'engine'].map((g) => `<i>${g === 'chassis' ? '底盤' : '引擎'}</i>${PARTS.filter((p) => p.group === g).map((p) => `<button data-i="s:${p.id}" class="${I.sel === p.id ? 'active' : ''} ${I.hidden.has(p.id) ? 'off' : ''}">${p.name}</button>`).join('')}`).join('')}</div>`;
  }
  function renderCard() {
    const p = PARTS.find((q) => q.id === I.sel), cfg = getCfg(); card.classList.toggle('hidden', !p || !I.on); if (!p) return;
    card.innerHTML = `<div class="ip-head"><b>${p.name}</b><button data-i="unsel" title="關閉">✕</button></div><small>${p.groupName}</small><p>${p.desc}</p>
      <div class="ip-spec"><span>目前規格</span><b>${p.spec(cfg, /^us/.test(cfg.cabStyle) ? 'us' : 'euro')}</b></div>
      <div class="ip-row"><button data-i="zoom">🔍 放大看</button><button data-i="solo" class="${I.solo === p.id ? 'active' : ''}">${I.solo === p.id ? '取消單獨看' : '只看這個'}</button><button data-i="hide">${I.hidden.has(p.id) ? '顯示' : '隱藏'}</button></div>
      ${p.cat ? `<div class="ip-lab">升級選項</div>${cardsHtml(p.cat)}${x.isPending(p.cat) ? '<button class="ip-buy" data-i="buy">買下來！</button>' : ''}` : '<div class="ip-none">這個零件目前沒有升級選項</div>'}`;
  }
  function act(a) {
    click();
    if (a === 'close') { close(); return; }
    if (a === 'unsel') { I.sel = null; clearHl(); renderCard(); render(); return; }
    if (a.startsWith('p:')) return preset(a.slice(2));
    if (a.startsWith('l:')) { const k = a.slice(2); I.layers[k] = I.layers[k] === false; I.preset = ''; I.solo = null; applyBody(); render(); return; }
    if (a === 'ghost') { if (I.layers.body === false) { I.layers.body = true; I.body = 2; } else I.body = I.body === 1 ? 2 : 1; applyBody(); render(); return; }
    if (a === 'lift') return setLift(!I.liftTo);
    if (a === 'showall') { I.solo = null; I.hidden.clear(); applyBody(); render(); renderCard(); return; }
    if (a.startsWith('s:')) { const id = a.slice(2); I.hidden.delete(id); if (I.solo) I.solo = id; I.layers[INFO[id][0]] = true; applyBody(); return select(id); }
    if (a === 'zoom') return focus(I.sel, true);
    if (a === 'solo') { I.solo = I.solo === I.sel ? null : I.sel; applyBody(); render(); renderCard(); return; }
    if (a === 'hide') { if (I.hidden.has(I.sel)) I.hidden.delete(I.sel); else I.hidden.add(I.sel); applyBody(); render(); renderCard(); return; }
    if (a === 'buy') { buy(); renderCard(); }
  }
  for (const el of [panel, card]) el.addEventListener('click', (e) => {
    const c = e.target.closest('.card'); if (c) { pickItem(c.dataset.cat, c.dataset.id); renderCard(); return; }
    const b = e.target.closest('[data-i]'); if (b) act(b.dataset.i);
  });
  // 點模型
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (!I.on || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) return; down = null;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const list = []; I.mech.group.traverse((m) => { if (m.isMesh && m.parent.visible) list.push(m); });
    const h = ray.intersectObjects(list, false)[0]; if (h) { click(); select(h.object.userData.part, false); }
  });
  canvas.addEventListener('contextmenu', (e) => { if (I.on) e.preventDefault(); });

  function open(k = 'all') {
    if (!getRig() || !getRig().realModel) { toast('簡單模型不能透視檢修，請到設定換成寫實模型'); return; }
    I.on = true; I.sel = null; I.key = ''; document.body.classList.add('insp'); panel.classList.remove('hidden'); $('#bInsp').classList.add('active'); S.gPitch = 0.22; attach(); preset(k); renderCard();
  }
  function close() {
    if (!I.on) return; clearHl(); I.solo = null; I.on = false; applyBody(); if (I.mech) { I.mech.dispose(); I.mech = null; I.key = ''; } I.sel = null;
    document.body.classList.remove('insp'); panel.classList.add('hidden'); card.classList.add('hidden'); $('#bInsp').classList.remove('active'); I.liftTo = 0; S.gRadius = 11; S.gHeight = 4.2; S.gFocus = { x: 0, y: 2.4, z: 0 };
  }
  // 每格：升降機動畫、換車後重掛
  function update(dt) {
    if (I.on && getRig() !== rigSeen) attach();
    const d = I.liftTo - I.lift; if (Math.abs(d) > 0.001) { const s = Math.sign(d) * Math.min(Math.abs(d), dt * 0.7); I.lift += s; if (I.on) S.gFocus.y += s; } else if (!I.liftTo && I.lift < 0.002) { I.lift = 0; }
    if (!I.on && !x.inGarage()) I.lift = I.liftTo = 0;
    liftG.visible = I.lift > 0.001 || I.liftTo > 0; for (const r of runs) r.position.y = Math.max(0.02, I.lift - 0.06);
  }
  return { get on() { return I.on; }, get lift() { return I.lift; }, state: I, open, close, update, select, preset, refreshCard: renderCard, setLift };
}
