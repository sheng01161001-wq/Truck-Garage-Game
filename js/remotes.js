// v68 一起玩：畫出其他玩家的卡車（含顏色、貼紙、文字）、頭上的名字和表情
import * as THREE from 'three';
import { buildRig, setTruckLights } from './truck.js';
import { FLAG } from './net.js';

const LT = 10.7, RW = 0.53;
function labelTex(name, color, emote) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 160; const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (emote) { g.font = '72px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.fillText(emote, 160, 44); }
  g.font = 'bold 44px "Microsoft JhengHei","PingFang TC",sans-serif'; const w = Math.min(304, g.measureText(name).width + 44);
  g.fillStyle = color; g.beginPath(); g.roundRect(160 - w / 2, 88, w, 64, 18); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke();
  g.fillStyle = '#10151b'; g.fillText(name, 160, 121, 290);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function createRemotes(scene) {
  const list = new Map(), root = new THREE.Group(); root.userData.dynamic = true; scene.add(root);
  function drop(r) { if (r.rig) { r.rig.dispose(); r.rig = null; } }
  function build(r, p, ready) {
    drop(r); if (!ready) return;
    const rig = buildRig({ ...p.c, trailerType: p.t }, 0.08, { remote: true });
    // 燈的數量不能在遊戲中變（全部材質會重編）：別人的車不放真的燈，只留會亮的燈殼和光束
    for (const o of [rig.tractor, rig.trailer]) { const L = []; o.traverse((q) => { if (q.isLight) L.push(q); }); for (const l of L) l.removeFromParent(); }
    for (const k of ['cluster', 'nav']) if (rig.screenMats[k]) rig.screenMats[k].color.set(0x0a1016);
    rig.setLoaded(p.l); rig.tractor.rotation.order = rig.trailer.rotation.order = 'YXZ';
    root.add(rig.tractor, rig.trailer); r.rig = rig; r.key = JSON.stringify([p.c, p.t]);
  }
  function label(r, p) {
    const old = r.spr.material.map; r.spr.material.map = labelTex(p.n, p.color, r.emote); r.spr.material.needsUpdate = !old; if (old) old.dispose();
  }
  return {
    list,
    add(p) { const spr = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); spr.renderOrder = 50; spr.userData.noAO = true; spr.visible = false; root.add(spr); const r = { p, spr, rig: null, key: '', emote: '', emoteT: 0, wheel: 0, buildT: 0 }; list.set(p.id, r); label(r, p); },
    info(p) { const r = list.get(p.id); if (r) { r.p = p; label(r, p); if (r.rig) r.rig.setLoaded(p.l); } },
    remove(id) { const r = list.get(id); if (!r) return; drop(r); r.spr.removeFromParent(); if (r.spr.material.map) r.spr.material.map.dispose(); r.spr.material.dispose(); list.delete(id); },
    emote(id, e) { const r = list.get(id); if (!r) return; r.emote = e; r.emoteT = 4; label(r, r.p); },
    // show＝我在開車（在改裝廠、主選單時不畫別人）
    update(dt, net, cam, show, ready, night, time) {
      for (const r of list.values()) {
        const p = r.p, s = net.sample(p), f = s ? s[10] : 0, vis = show && !!s && !(f & FLAG.away); r.s = s; r.away = !s || !!(f & FLAG.away);
        if (r.emoteT > 0) { r.emoteT -= dt; if (r.emoteT <= 0) { r.emote = ''; label(r, p); } }
        r.buildT -= dt;
        // 車子有改就重做（最快 3 秒一次，免得對方一直調色時卡頓）；太遠的先不做
        if (vis && ready && r.buildT <= 0 && (!r.rig || r.key !== JSON.stringify([p.c, p.t]))) { r.buildT = 3; build(r, p, ready); }
        const g = r.rig; r.spr.visible = vis; if (g) { g.tractor.visible = vis; g.trailer.visible = vis && !!(f & FLAG.coupled); }
        if (!vis) continue;
        const d = Math.hypot(cam.position.x - s[0], cam.position.z - s[2]), k = Math.max(1, d / 20); r.d = d;
        r.spr.position.set(s[0], s[1] + 4.9 + k * 0.9, s[2]); r.spr.scale.set(4.2 * k, 2.1 * k, 1);
        if (!g) continue;
        const tip = f & FLAG.roll ? 1.35 : 0, pT = -Math.atan(s[7]), pTr = -Math.atan((s[1] - s[8]) / LT);
        g.tractor.position.set(s[0], s[1] + (tip ? 1.25 : 0), s[2]); g.tractor.rotation.set(pT, s[3], s[9] * 0.25 + tip); g.cab.rotation.set(0, 0, s[9]);
        g.trailer.position.set(s[0], s[1] + (tip ? 1.25 : 0), s[2]); g.trailer.rotation.set(pTr, s[4], tip); g.trailerBody.rotation.set(0, 0, s[9] * 0.3);
        r.wheel += s[5] * dt / RW; for (const w of g.spins) w.rotation.x = r.wheel; for (const w of g.trailerSpins) w.rotation.x = r.wheel; for (const w of g.front) w.rotation.y = s[6]; g.steeringWheel.rotation.z = -s[6] * 7;
        const blink = (time % 0.8) < 0.4; setTruckLights({ head: !!(f & FLAG.lights), brake: !!(f & FLAG.brake), indL: blink && !!(f & FLAG.indL), indR: blink && !!(f & FLAG.indR), reverse: !!(f & FLAG.rev) }, g.mats);
        const bk = f & FLAG.lights ? Math.min(1, night * 1.1) : 0; const ahead = (cam.position.x - s[0]) * Math.sin(s[3]) + (cam.position.z - s[2]) * Math.cos(s[3]) > 3; // 我在它前面時光束調淡，不會整片白
        for (const b of g.beams) { b.visible = bk > 0.02; b.material.opacity = b.userData.base * bk * (ahead && b.userData.base < 0.3 ? 0.18 : 1); }
        if (g.chameleon) { const c = new THREE.Color().setHSL((time * 0.08) % 1, 0.85, 0.5); g.paint.color.copy(c); g.paintPlain.color.copy(c); }
        if (g.rainbowGlow) g.glowMat.color.setHSL((time * 0.5) % 1, 1, 0.55);
      }
    },
  };
}
