// v69 輕量卡車：遠處的玩家用（整台約 6 個物件、一千多個面），顏色、彩繪、貼紙、文字照樣有
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawPattern, fillPaint } from './truck.js';
import { drawSticker, paintOverlay } from './stickers.js';
import { drawLettering } from './lettering.js';
import { makeCanvas } from './util.js';

const box = (w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); return g; };
const cyl = (r, w, x, y, z) => { const g = new THREE.CylinderGeometry(r, r, w, 14); g.rotateZ(Math.PI / 2); g.translate(x, y, z); return g; };
const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
// 側面依前後位置貼圖：左側用左半張、右側用右半張（車頭在右邊），其他面用底色
function sideUV(g) {
  g.computeBoundingBox(); const b = g.boundingBox, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const n = N.getX(i), f = (b.max.z - P.getZ(i)) / (b.max.z - b.min.z), v = (P.getY(i) - b.min.y) / (b.max.y - b.min.y);
    if (n > 0.6) U.setXY(i, f * 0.5, v * 0.96 + 0.04); else if (n < -0.6) U.setXY(i, 0.5 + (1 - f) * 0.5, v * 0.96 + 0.04); else U.setXY(i, 0.25, 0.012);
  }
  return g;
}
let SH = null;
function shared() {
  if (SH) return SH;
  const wheels = (list, r) => list.flatMap(([x, z, w]) => [tint(cyl(r, w, x, r, z), 0x141516), tint(cyl(r * 0.6, w + 0.02, x, r, z), 0xb9bec3)]);
  const geo = {};
  // 車頭：烤漆（會依玩家換色）、其他（玻璃、底盤、輪子，共用）
  geo.euroPaint = sideUV(mergeGeometries([box(2.5, 2.75, 2.1, 0, 2.33, 3.85)]));
  geo.euroRest = mergeGeometries([tint(box(2.3, 0.92, 0.05, 0, 2.45, 4.91), 0x0b1116), tint(box(2.52, 0.7, 0.85, 0, 2.5, 4.2), 0x0b1116), tint(box(2.1, 0.5, 0.05, 0, 1.35, 4.92), 0x15181b), tint(box(2.5, 0.45, 0.3, 0, 0.65, 4.8), 0x25282c), tint(box(0.9, 0.3, 5.6, 0, 0.85, 1.7), 0x17191c), tint(box(2.3, 0.55, 1.4, 0, 0.85, 1.6), 0xaeb4ba), ...wheels([[1.02, 3.4, 0.34], [-1.02, 3.4, 0.34], [0.98, -0.2, 0.6], [-0.98, -0.2, 0.6]], 0.52)]);
  geo.usPaint = sideUV(mergeGeometries([box(2.3, 1.95, 2.9, 0, 2.15, 2.95), box(1.7, 1.0, 2.0, 0, 1.55, 5.4), box(2.4, 0.5, 1.0, 0, 1.05, 5.5)]));
  geo.usRest = mergeGeometries([tint(box(2.1, 0.62, 0.05, 0, 2.45, 4.42), 0x0b1116), tint(box(2.32, 0.55, 0.9, 0, 2.45, 3.85), 0x0b1116), tint(box(1.2, 0.95, 0.06, 0, 1.45, 6.42), 0xd5dade), tint(box(2.4, 0.4, 0.25, 0, 0.7, 6.5), 0xc6ccd2), tint(box(0.9, 0.3, 7, 0, 0.85, 2.4), 0x17191c), tint(box(2.4, 0.6, 1.5, 0, 0.9, 2.6), 0xc6ccd2), tint(cyl(0.12, 0.12, 0, 0, 0), 0x17191c), tint(box(0.2, 2.9, 0.2, 1.1, 2.6, 1.4), 0xd5dade), tint(box(0.2, 2.9, 0.2, -1.1, 2.6, 1.4), 0xd5dade), ...wheels([[1.0, 5.5, 0.34], [-1.0, 5.5, 0.34], [0.98, 0.95, 0.6], [-0.98, 0.95, 0.6], [0.98, -0.35, 0.6], [-0.98, -0.35, 0.6]], 0.52)]);
  geo.euroHead = mergeGeometries([box(0.45, 0.22, 0.06, 0.95, 0.78, 4.95), box(0.45, 0.22, 0.06, -0.95, 0.78, 4.95)]); geo.usHead = mergeGeometries([box(0.4, 0.25, 0.06, 1.0, 1.15, 6.3), box(0.4, 0.25, 0.06, -1.0, 1.15, 6.3)]);
  geo.tail = mergeGeometries([box(0.4, 0.16, 0.05, 0.85, 0.8, -1.05), box(0.4, 0.16, 0.05, -0.85, 0.8, -1.05)]);
  // 拖車
  const tw = wheels([-9.4, -10.7, -12].flatMap((z) => [[1.04, z, 0.36], [-1.04, z, 0.36]]), 0.5), fr = [tint(box(1.0, 0.35, 12.8, 0, 1.15, -6.2), 0x17191c), tint(box(2.4, 0.12, 0.12, 0, 0.6, -12.9), 0xb9bec3)];
  geo.boxSide = sideUV(box(2.55, 3.0, 13.6, 0, 2.95, -5.9)); geo.boxRest = mergeGeometries([...fr, ...tw.map((g) => g.clone())]);
  geo.dumpSide = sideUV(box(2.5, 1.9, 11.2, 0, 2.6, -6.7)); geo.dumpRest = mergeGeometries([...fr.map((g) => g.clone()), ...tw.map((g) => g.clone()), tint(box(2.2, 0.3, 10.6, 0, 3.6, -6.7), 0x8a8170)]);
  geo.flatSide = sideUV(box(2.5, 0.25, 13.6, 0, 1.5, -5.9)); geo.flatRest = mergeGeometries([...fr.map((g) => g.clone()), ...tw.map((g) => g.clone()), tint(box(2.4, 1.5, 0.1, 0, 2.4, 0.75), 0xb9bec3)]);
  geo.flatLoad = mergeGeometries([-1.6, -4.6, -7.6].map((z) => tint(box(2.2, 1.4, 2.6, 0, 2.35, z), 0xb08a55)));
  geo.ttail = mergeGeometries([box(0.45, 0.18, 0.05, 0.9, 1.0, -13.0), box(0.45, 0.18, 0.05, -0.9, 1.0, -13.0)]);
  SH = { geo, rest: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }) };
  return SH;
}
export function buildProxy(cfg, type) {
  const { geo, rest } = shared(), own = [], us = /^us/.test(cfg.cabStyle) ? 'us' : 'euro', base = cfg.paint === 'chameleon' ? '#8a5cff' : cfg.cabColor;
  const surf = (w, h, paint) => { const c = makeCanvas(w, h), g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const draw = () => { g.setTransform(1, 0, 0, 1, 0, 0); paint(g, draw); t.needsUpdate = true; }; draw(); own.push(t); return t; };
  const halves = (g, w, h, f) => [0, 1].forEach((s) => { g.save(); g.beginPath(); g.rect(s * w / 2, 0, w / 2, h); g.clip(); g.translate(s * w / 2, 0); f(s === 1); g.restore(); });
  const kx = us === 'us' ? 0.45 : 1.25; // 車頭側面的寬高比
  const cabT = surf(512, 256, (g, again) => halves(g, 512, 256, (flip) => { fillPaint(g, 256, 256, base, cfg.cabColor2, cfg.cabGradient); paintOverlay(g, 256, 256, cfg.paint, base, cfg.cabColor2); drawPattern(g, 256, 256, cfg.pattern, cfg.patternColor, cfg.patternColor2, cfg.patternGradient); drawSticker(g, 256, 256, cfg, 'cab', flip, kx); drawLettering(g, 256, 256, cfg, 'cab', flip, kx, again); g.fillStyle = base; g.fillRect(0, 248, 256, 8); }));
  const trT = surf(1024, 110, (g, again) => halves(g, 1024, 110, (flip) => { fillPaint(g, 512, 110, cfg.trailerColor, cfg.trailerColor2, cfg.trailerGradient); paintOverlay(g, 512, 110, cfg.trailerPaint, cfg.trailerColor, cfg.trailerColor2); drawPattern(g, 512, 110, cfg.trailerPattern, cfg.trailerPatColor, cfg.trailerPatColor2, cfg.trailerPatGradient); if (type !== 'flat') { drawSticker(g, 512, 110, cfg, 'trailer', flip); drawLettering(g, 512, 110, cfg, 'trailer', flip, 1, again); } g.fillStyle = cfg.trailerColor; g.fillRect(0, 106, 512, 4); }));
  const M = (o) => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
  const paint = M({ map: cabT, roughness: cfg.paint === 'matte' ? 0.85 : 0.3, metalness: cfg.paint === 'chrome' || cfg.paint === 'mirror' ? 0.9 : 0.35 }), side = M({ map: trT, roughness: 0.5, metalness: 0.15 });
  const head = M({ color: 0xdfe8ef, emissive: cfg.c_headlight || 0xfff2dd, emissiveIntensity: 0.1 }), tail = M({ color: 0x4a0000, emissive: cfg.c_taillight || 0xff0004, emissiveIntensity: 0.15 });
  const tractor = new THREE.Group(), trailer = new THREE.Group(); tractor.rotation.order = trailer.rotation.order = 'YXZ';
  const add = (p, g, m, sh) => { const o = new THREE.Mesh(g, m); o.castShadow = !!sh; o.receiveShadow = true; p.add(o); return o; };
  add(tractor, geo[us + 'Paint'], paint, true); add(tractor, geo[us + 'Rest'], rest, false); add(tractor, geo[us + 'Head'], head); add(tractor, geo.tail, tail);
  add(trailer, geo[type + 'Side'], side, true); add(trailer, geo[type + 'Rest'], rest, false); add(trailer, geo.ttail, tail); const load = type === 'flat' ? add(trailer, geo.flatLoad, rest, true) : null;
  return {
    tractor, trailer, proxy: true, setLoaded(v) { if (load) load.visible = v; },
    lights(s) { head.emissiveIntensity = s.head ? 5 : 0.1; tail.emissiveIntensity = s.brake ? 2.2 : s.head ? 0.7 : 0.15; },
    dispose() { tractor.removeFromParent(); trailer.removeFromParent(); own.forEach((o) => o.dispose()); },
  };
}
