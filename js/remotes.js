// v68 一起玩：畫出其他玩家的卡車（含顏色、貼紙、文字）、頭上的名字和表情
// v69（10 人）：近的幾台畫完整、其他用輕量車、太遠只留名字；一次只做一台；名字牌不疊在一起
import * as THREE from 'three';
import { COUNTY } from './regions.js';
import { buildRig, setTruckLights } from './truck.js';
import { tickExtras } from './extras.js';
import { buildProxy } from './proxyTruck.js';
import { FLAG } from './net.js';

const LT = 10.7, RW = 0.53, NEAR = 60, NEAR_OUT = 76, FAR = 340;
// 別人的車上看不到的：內裝、螺絲、煞車盤、管線、車底
const SKIP = /^(Seat|Seat_Insert|Trim|Trim_Grey|Skin|Carpet|Headliner|Screens?|Belt|Pedal|Nut|Bolt|Drum|Disc|Hub|Hose|Gap|Under|Axle|Cast|Wiper|Seal|bag|steel)/;
const SHADOW = /Paint|TP_|Tyre|Glass|Chassis|crate|frame/;
let GLASS = null;
function labelTex(name, color, emote) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 160; const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (emote) { g.font = '72px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.fillText(emote, 160, 44); }
  g.font = 'bold 44px "Microsoft JhengHei","PingFang TC",sans-serif'; const w = Math.min(304, g.measureText(name).width + 44);
  g.fillStyle = color; g.beginPath(); g.roundRect(160 - w / 2, 88, w, 64, 18); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke();
  g.fillStyle = '#10151b'; g.fillText(name, 160, 121, 290);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function createRemotes(scene, low = false) {
  const MAXFULL = low ? 2 : 4;
  const list = new Map(), root = new THREE.Group(); root.userData.dynamic = true; scene.add(root);
  const drop = (r, k) => { if (r[k]) { r[k].dispose(); r[k] = null; } };
  const keyOf = (p) => p.key || (p.key = JSON.stringify([p.c, p.t])); // 車子有改時 info() 會清掉重算
  function buildFull(r, p) {
    drop(r, 'rig');
    const rig = buildRig({ ...p.c, trailerType: p.t }, 0.08, { remote: true });
    GLASS = GLASS || new THREE.MeshStandardMaterial({ color: 0x0a1015, roughness: 0.06, metalness: 0.2 });
    // 燈的數量不能在遊戲中變（全部材質會重編）：別人的車不放真的燈，只留會亮的燈殼和光束
    for (const o of [rig.tractor, rig.trailer]) {
      const out = []; o.traverse((q) => {
        if (q.isLight) out.push(q);
        else if (q.isMesh && !rig.beams.includes(q)) { const n = (q.material.name || '') + ''; if (SKIP.test(n) || SKIP.test((q.name.split('__')[1] || ''))) out.push(q); else { if (/^Glass/.test(n)) q.material = GLASS; q.castShadow = q.castShadow && (SHADOW.test(n) || !n); } }
      });
      for (const q of out) q.removeFromParent();
    }
    for (const k of ['cluster', 'nav']) if (rig.screenMats[k]) rig.screenMats[k].color.set(0x0a1016);
    rig.setLoaded(p.l); rig.tractor.rotation.order = rig.trailer.rotation.order = 'YXZ';
    root.add(rig.tractor, rig.trailer); r.rig = rig; r.rigKey = keyOf(p); r.usedAt = performance.now();
  }
  function buildLite(r, p) { drop(r, 'lite'); r.lite = buildProxy(p.c, p.t); r.lite.setLoaded(p.l); root.add(r.lite.tractor, r.lite.trailer); r.liteKey = keyOf(p); }
  function label(r, p) { const old = r.spr.material.map; r.spr.material.map = labelTex(p.n, p.color, r.emote); r.spr.material.needsUpdate = !old; if (old) old.dispose(); }
  const hide = (g) => { if (g) g.tractor.visible = g.trailer.visible = false; };
  function place(g, r, s, f, dt, night, time, cam) {
    const tip = f & FLAG.roll ? 1.35 : 0, pT = -Math.atan(s[7]), pTr = -Math.atan((s[1] - s[8]) / LT), y = s[1] + (tip ? 1.25 : 0);
    g.tractor.visible = true; g.trailer.visible = !!(f & FLAG.coupled);
    g.tractor.position.set(s[0], y, s[2]); g.tractor.rotation.set(pT, s[3], s[9] * 0.25 + tip); g.trailer.position.set(s[0], y, s[2]); g.trailer.rotation.set(pTr, s[4], tip);
    const blink = (time % 0.8) < 0.4, L = { head: !!(f & FLAG.lights), brake: !!(f & FLAG.brake), indL: blink && !!(f & FLAG.indL), indR: blink && !!(f & FLAG.indR), reverse: !!(f & FLAG.rev) };
    if (g.proxy) { g.lights(L); return; }
    g.cab.rotation.set(0, 0, s[9]); g.trailerBody.rotation.set(0, 0, s[9] * 0.3);
    r.wheel += s[5] * dt / RW; for (const w of g.spins) w.rotation.x = r.wheel; for (const w of g.trailerSpins) w.rotation.x = r.wheel; for (const w of g.front) w.rotation.y = s[6];
    setTruckLights(L, g.mats); tickExtras(g.extras, L.head, time);
    const bk = L.head ? Math.min(1, night * 1.1) : 0, ahead = (cam.position.x - s[0]) * Math.sin(s[3]) + (cam.position.z - s[2]) * Math.cos(s[3]) > 3; // 我在它前面時光束調淡，不會整片白
    for (const b of g.beams) { b.visible = bk > 0.02; b.material.opacity = b.userData.base * bk * (ahead && b.userData.base < 0.3 ? 0.18 : 1); }
    if (g.chameleon) { const c = new THREE.Color().setHSL((time * 0.08) % 1, 0.85, 0.5); g.paint.color.copy(c); g.paintPlain.color.copy(c); }
    if (g.glowMat) { g.glowMat.opacity = 0.3 + 0.6 * night; if (g.rainbowGlow) { g.glowMat.color.setHSL((time * 0.5) % 1, 1, 0.55); g.glowMat.userData.tube.color.copy(g.glowMat.color); } }
  }
  // 名字牌：近的先放，後面的如果會疊到就往上移；移不開就先不顯示
  const _v = new THREE.Vector3();
  function layoutLabels(shown, cam) {
    const tan = Math.tan(cam.fov * Math.PI / 360), rects = [];
    for (const r of shown) {
      const s = r.s, d = r.d, k = Math.max(1, d / 20), w = 4.2 * k, h = 2.1 * k; let y = s[1] + 4.9 + k * 0.9;
      const nh = h / (d * tan || 1), nw = w / ((d * tan || 1) * cam.aspect); let ok = true;
      _v.set(s[0], y, s[2]).project(cam);
      if (_v.z < 1 && Math.abs(_v.x) < 1.3) {
        let ny = _v.y, n = 0; const hit = () => rects.find((q) => Math.abs(q.x - _v.x) < (q.w + nw) * 0.36 && Math.abs(q.y - ny) < (q.h + nh) * 0.22);
        for (let q = hit(); q && n < 8; q = hit(), n++) ny = q.y + (q.h + nh) * 0.23; // 名字只佔牌子下半部
        ok = !hit(); if (ok) { rects.push({ x: _v.x, y: ny, w: nw, h: nh }); y += (ny - _v.y) * d * tan; }
      }
      r.spr.visible = ok; r.spr.position.set(s[0], y, s[2]); r.spr.scale.set(w, h, 1);
    }
  }
  let buildT = 0;
  return {
    list,
    stats() { let full = 0, lite = 0; for (const r of list.values()) { if (r.rig && r.rig.tractor.visible) full++; if (r.lite && r.lite.tractor.visible) lite++; } return { full, lite }; },
    add(p) { const spr = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); spr.renderOrder = 50; spr.userData.noAO = true; spr.visible = false; root.add(spr); p.key = ''; const r = { p, spr, rig: null, lite: null, rigKey: '', liteKey: '', emote: '', emoteT: 0, wheel: 0, full: false, rebuildAt: 0, usedAt: 0, d: 1e9, s: null, away: true }; list.set(p.id, r); label(r, p); },
    info(p) { const r = list.get(p.id); if (!r) return; p.key = ''; r.p = p; label(r, p); if (r.rig) r.rig.setLoaded(p.l); if (r.lite) r.lite.setLoaded(p.l); },
    remove(id) { const r = list.get(id); if (!r) return; drop(r, 'rig'); drop(r, 'lite'); r.spr.removeFromParent(); if (r.spr.material.map) r.spr.material.map.dispose(); r.spr.material.dispose(); list.delete(id); },
    emote(id, e) { const r = list.get(id); if (!r) return; r.emote = e; r.emoteT = 4; label(r, r.p); },
    // show＝我在開車（在改裝廠、主選單時不畫別人）
    update(dt, net, cam, show, ready, night, time) {
      const now = performance.now(), shown = []; buildT -= dt;
      for (const r of list.values()) {
        const s = net.sample(r.p), f = s ? s[10] : 0; r.s = s; r.away = !s || !!(f & FLAG.away);
        if (r.emoteT > 0) { r.emoteT -= dt; if (r.emoteT <= 0) { r.emote = ''; label(r, r.p); } }
        if (!show || r.away || (r.p.g && r.p.g !== COUNTY.id)) { hide(r.rig); hide(r.lite); r.spr.visible = false; r.full = false; continue; } // v78：在別的縣市的人看不到
        r.d = Math.hypot(cam.position.x - s[0], cam.position.z - s[2]); shown.push(r);
      }
      shown.sort((a, b) => a.d - b.d);
      // 最近的幾台畫完整（進出用不同距離，不會在邊界一直換）
      let n = 0; for (const r of shown) { r.full = n < MAXFULL && r.d < (r.full ? NEAR_OUT : NEAR); if (r.full) n++; }
      // 一次只做一台：先做輕量的（很快），再做近的完整車；對方一直改車時最快 3 秒重做一次
      if (ready && buildT <= 0) {
        const L = shown.find((r) => r.d < FAR && (!r.lite || (r.liteKey !== keyOf(r.p) && now > r.rebuildAt)));
        const F = L ? null : shown.find((r) => r.full && (!r.rig || (r.rigKey !== keyOf(r.p) && now > r.rebuildAt + 400)));
        if (L) { buildLite(L, L.p); L.rebuildAt = now + 3000; buildT = 0.12; } else if (F) { buildFull(F, F.p); F.rebuildAt = now + 3000; buildT = 0.45; }
        // 用不到的完整車最多多留 2 台（回頭就不用重做），再多就丟掉最久沒用的
        const idle = [...list.values()].filter((r) => r.rig && !r.full).sort((a, b) => b.usedAt - a.usedAt); for (const r of idle.slice(2)) drop(r, 'rig');
      }
      for (const r of shown) {
        const full = r.full && r.rig ? r.rig : null, g = full || (r.d < FAR ? r.lite : null);
        if (full) { r.usedAt = now; hide(r.lite); } else hide(r.rig);
        if (g) place(g, r, r.s, r.s[10], dt, night, time, cam); else hide(r.lite);
      }
      layoutLabels(shown, cam);
    },
  };
}
