// v63 車身貼紙：全部用程式畫的原創圖案（不用圖檔）。畫的時候以「車頭在左邊」為準，另一側自動左右翻，文字不會反
import { rng } from './util.js';
import { makeGrad } from './lettering.js';

export const STICKERS = [
  { id: 'none', name: '不貼', icon: '✖️', price: 0 },
  { id: 'number', name: '賽車號碼', price: 80 },
  { id: 'text', name: '自訂文字', price: 80 },
  { id: 'twin', name: '雙線條', price: 100 },
  { id: 'arrow', name: '飛箭', price: 120 },
  { id: 'speed', name: '速度線', price: 120 },
  { id: 'blaze', name: '烈焰', price: 200 },
  { id: 'bolt', name: '閃電', price: 160 },
  { id: 'shark', name: '鯊魚嘴', price: 260 },
  { id: 'claw', name: '爪痕', price: 160 },
  { id: 'tribal', name: '圖騰', price: 220 },
  { id: 'wings', name: '翅膀', price: 240 },
  { id: 'wave', name: '海浪', price: 180 },
  { id: 'mount', name: '山林日出', price: 220 },
  { id: 'shards', name: '碎片', price: 200 },
  { id: 'splash', name: '潑漆', price: 160 },
  { id: 'circuit', name: '科技電路', price: 220 },
  { id: 'hex', name: '蜂巢', price: 180 },
  { id: 'fade', name: '方格漸層', price: 160 },
  { id: 'crown', name: '皇冠', price: 200 },
  { id: 'robot', name: '機器人', price: 240 },
  { id: 'burst', name: '星爆', price: 160 },
];
export const STICKER_DEFAULTS = {
  cabSticker: 'none', trailerSticker: 'none', cabStickerColor: '#ffffff', cabStickerColor2: '#ff9f1c', trailerStickerColor: '#1d3557', trailerStickerColor2: '#e63946',
  cabStickerX: 0.05, cabStickerY: 0.14, cabStickerScale: 0.8, trailerStickerX: -0.32, trailerStickerY: 0, trailerStickerScale: 0.9, cabStickerGrad: 'off', cabStickerColor3: '#7b2ff7', trailerStickerGrad: 'off', trailerStickerColor3: '#ff9f1c', stickerText: '88',
};
const FONT = '"Arial Black","Microsoft JhengHei","PingFang TC",sans-serif';

// 一個單位＝貼紙高度的一半：x 大約 -2～2、y -1～1
const D = {
  twin(g, a, b) { g.fillStyle = a; g.fillRect(-2.4, -0.32, 4.8, 0.3); g.fillStyle = b; g.fillRect(-2.4, 0.1, 4.8, 0.14); },
  arrow(g, a, b) {
    for (let i = 0; i < 4; i++) { const x = -1.7 + i * 0.85, k = 1 - i * 0.13; g.globalAlpha = 1 - i * 0.2; g.fillStyle = i % 2 ? b : a; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 0.75 * k, -0.8 * k); g.lineTo(x + 1.2 * k, -0.8 * k); g.lineTo(x + 0.5 * k, 0); g.lineTo(x + 1.2 * k, 0.8 * k); g.lineTo(x + 0.75 * k, 0.8 * k); g.closePath(); g.fill(); }
    g.globalAlpha = 1;
  },
  speed(g, a, b) { const r = rng(21); for (let i = 0; i < 13; i++) { const y = -0.85 + i * 0.14, x = -2 + r() * 0.9, l = 1.4 + r() * 2.2, t = 0.03 + r() * 0.07, gr = g.createLinearGradient(x, 0, x + l, 0); gr.addColorStop(0, i % 3 ? a : b); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.12, y - t); g.lineTo(x + l, y); g.lineTo(x + 0.12, y + t); g.fill(); } },
  blaze(g, a, b) {
    const lick = (s, c1, c2) => {
      const gr = g.createLinearGradient(-2, 0, 2, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.beginPath(); g.moveTo(-2.1, -0.75 * s);
      g.bezierCurveTo(-1.2, -0.95 * s, -0.6, -0.45 * s, 0.2, -0.85 * s); g.bezierCurveTo(-0.1, -0.5 * s, 0.3, -0.35 * s, 1.1, -0.62 * s); g.bezierCurveTo(0.6, -0.2 * s, 0.9, -0.1 * s, 2.0 * s, -0.2 * s);
      g.bezierCurveTo(1.2, 0.05, 0.9, 0.15 * s, 1.5 * s, 0.42 * s); g.bezierCurveTo(0.7, 0.35 * s, 0.4, 0.3 * s, 0.6, 0.75 * s); g.bezierCurveTo(0, 0.35 * s, -0.6, 0.95 * s, -2.1, 0.75 * s); g.closePath(); g.fill();
    };
    lick(1.12, '#000000', b); lick(1, b, b); lick(0.72, a, b); lick(0.42, '#fff6c8', a);
  },
  bolt(g, a, b) { const P = [[-2.1, 0.15], [-0.5, -0.75], [-0.75, -0.12], [0.35, -0.6], [0.15, -0.05], [2.1, -0.5], [0.2, 0.75], [0.45, 0.15], [-0.75, 0.7], [-0.5, 0.1]]; const p = () => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }; g.lineJoin = 'miter'; p(); g.strokeStyle = b; g.lineWidth = 0.16; g.stroke(); g.fillStyle = a; p(); g.fill(); },
  shark(g, a, b) {
    g.fillStyle = '#2b0d0d'; g.beginPath(); g.moveTo(-2, 0.05); g.quadraticCurveTo(-0.4, 0.05, 1.5, -0.35); g.quadraticCurveTo(0.6, 0.85, -2, 0.85); g.closePath(); g.fill();
    g.fillStyle = b; g.beginPath(); g.moveTo(-2, 0.5); g.quadraticCurveTo(-0.6, 0.5, 0.5, 0.2); g.quadraticCurveTo(-0.2, 0.8, -2, 0.78); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; for (let i = 0; i < 9; i++) { const t = i / 9, x = -1.95 + t * 3.2, y = 0.05 - t * t * 0.38; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.32, y - 0.06 * t); g.lineTo(x + 0.14, y + 0.34 - t * 0.14); g.fill(); }
    for (let i = 0; i < 8; i++) { const t = i / 8, x = -1.95 + t * 2.5, y = 0.85 - t * t * 0.45; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.28, y - 0.05 * t); g.lineTo(x + 0.12, y - 0.28 + t * 0.1); g.fill(); }
    g.fillStyle = a; g.beginPath(); g.ellipse(-0.55, -0.55, 0.34, 0.24, -0.2, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.ellipse(-0.6, -0.53, 0.13, 0.19, 0, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(-1.0, -0.85); g.lineTo(-0.1, -0.68); g.stroke();
    g.strokeStyle = a; g.lineWidth = 0.07; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(1.1 + i * 0.28, 0.1 - i * 0.05, 0.5, -0.9, 0.9); g.stroke(); }
  },
  claw(g, a, b) { for (let i = 0; i < 4; i++) { const x = -1.2 + i * 0.75; for (const [c, k] of [[b, 1.35], [a, 0.8]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x + 0.55, -0.95); g.quadraticCurveTo(x + 0.12 * k + 0.12, 0, x - 0.5, 0.95 - i * 0.06); g.quadraticCurveTo(x - 0.16 * k - 0.02, 0, x + 0.55, -0.95); g.fill(); } } },
  tribal(g, a, b) {
    const leaf = (x, y, l, ang, w, c) => { g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.4, -w, l, 0); g.quadraticCurveTo(l * 0.45, -w * 0.15, 0, 0); g.fill(); g.restore(); };
    for (const s of [1, -1]) { g.save(); g.scale(1, s); leaf(-2, 0, 2.6, -0.1, 0.5, a); leaf(-1.5, -0.05, 2.1, -0.55, 0.42, a); leaf(-0.8, -0.1, 1.8, -0.35, 0.4, b); leaf(-0.2, -0.05, 2.3, -0.12, 0.45, a); leaf(0.4, -0.2, 1.3, -0.6, 0.3, b); g.restore(); }
    g.fillStyle = b; g.beginPath(); g.moveTo(-2.1, 0); g.lineTo(-1.7, -0.16); g.lineTo(-1.1, 0); g.lineTo(-1.7, 0.16); g.fill();
  },
  wings(g, a, b) { for (let i = 0; i < 7; i++) { const t = i / 6; g.fillStyle = i % 2 ? b : a; g.beginPath(); g.moveTo(-1.5 + t * 0.35, 0.45 - t * 0.7); g.bezierCurveTo(-0.3, 0.55 - t * 1.0, 0.7, 0.35 - t * 1.0, 2.0 - t * 0.5, 0.35 - t * 1.2); g.bezierCurveTo(1.1, 0.62 - t * 1.0, 0.1, 0.8 - t * 0.9, -1.5 + t * 0.35, 0.62 - t * 0.7); g.fill(); } g.fillStyle = a; g.beginPath(); g.arc(-1.55, 0.2, 0.42, 0, 7); g.fill(); g.fillStyle = b; g.beginPath(); for (let i = 0; i < 10; i++) { const n = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 0.13 : 0.3; g.lineTo(-1.55 + Math.cos(n) * q, 0.2 + Math.sin(n) * q); } g.fill(); },
  wave(g, a, b) { const w = (y, amp, c, ph) => { g.fillStyle = c; g.beginPath(); g.moveTo(-2.4, 1); for (let x = -2.4; x <= 2.41; x += 0.1) g.lineTo(x, y + Math.sin(x * 2.1 + ph) * amp - Math.max(0, Math.sin(x * 1.05 + ph)) * amp); g.lineTo(2.4, 1); g.fill(); }; w(-0.05, 0.3, b, 0.6); w(0.25, 0.24, a, 2.2); w(0.58, 0.16, b, 4); g.fillStyle = '#ffffff'; const r = rng(5); for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(-2 + r() * 4, -0.7 + r() * 0.7, 0.02 + r() * 0.05, 0, 7); g.fill(); } },
  mount(g, a, b) { g.save(); g.beginPath(); g.rect(-2.4, -1, 4.8, 2); g.clip(); g.fillStyle = b; g.beginPath(); g.arc(0.2, 0.2, 0.75, 0, 7); g.fill(); const m = (P, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(-2.4, 1); P.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(2.4, 1); g.fill(); }; m([[-2.4, 0.4], [-1.5, -0.3], [-0.8, 0.25], [0.2, -0.5], [1.2, 0.3], [1.8, -0.1], [2.4, 0.4]], a); g.fillStyle = '#ffffff'; for (const [x, y] of [[-1.5, -0.3], [0.2, -0.5]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.28, y + 0.24); g.lineTo(x + 0.08, y + 0.18); g.lineTo(x - 0.06, y + 0.28); g.lineTo(x - 0.26, y + 0.2); g.fill(); } g.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 15; i++) { const x = -2.3 + i * 0.33, h = 0.4 + (i * 37 % 10) * 0.03; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, 1 - h + k * 0.12); g.lineTo(x + 0.1 + k * 0.05, 1 - h + 0.22 + k * 0.14); g.lineTo(x - 0.1 - k * 0.05, 1 - h + 0.22 + k * 0.14); g.fill(); } } g.restore(); },
  shards(g, a, b) { const r = rng(88); for (let i = 0; i < 34; i++) { const t = i / 34, x = -2.1 + t * 4.2, y = (r() - 0.5) * 1.7 * (1 - t * 0.55), s = 0.16 + r() * 0.42 * (1 - t * 0.6), n = r() * 6; g.fillStyle = r() < 0.5 ? a : b; g.globalAlpha = 0.65 + r() * 0.35; g.beginPath(); for (let k = 0; k < 3; k++) g.lineTo(x + Math.cos(n + k * 2.1) * s * (k === 1 ? 1.6 : 1), y + Math.sin(n + k * 2.1) * s); g.fill(); } g.globalAlpha = 1; },
  splash(g, a, b) { const r = rng(44); for (const [c, n, q] of [[b, 46, 1], [a, 38, 0.8]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 60; i++) { const n2 = i / 60 * Math.PI * 2, d = q * (0.5 + Math.abs(Math.sin(n2 * 5 + q * 3)) * 0.22 + Math.abs(Math.sin(n2 * 11)) * 0.14); g.lineTo(Math.cos(n2) * d * 1.8, Math.sin(n2) * d); } g.fill(); for (let i = 0; i < n; i++) { const n2 = r() * 6.28, d = 0.75 + r() * 0.5; g.beginPath(); g.arc(Math.cos(n2) * d * 1.7, Math.sin(n2) * d * 0.85, 0.02 + r() * 0.08, 0, 7); g.fill(); } } },
  circuit(g, a, b) { const r = rng(9); g.lineWidth = 0.045; g.lineCap = 'round'; for (let i = 0; i < 15; i++) { const y = -0.85 + i * 0.12; let x = -2.1 + r() * 0.3, yy = y; g.strokeStyle = i % 3 ? a : b; g.beginPath(); g.moveTo(x, yy); for (let k = 0; k < 3; k++) { x += 0.35 + r() * 0.7; g.lineTo(x, yy); const d = (r() < 0.5 ? -1 : 1) * 0.12; x += 0.12; yy += d; g.lineTo(x, yy); } x += 0.3 + r() * 0.5; g.lineTo(x, yy); g.stroke(); g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, yy, 0.055, 0, 7); g.fill(); } g.strokeStyle = b; g.lineWidth = 0.07; g.strokeRect(-0.45, -0.4, 0.9, 0.8); g.fillStyle = a; g.fillRect(-0.25, -0.22, 0.5, 0.44); },
  hex(g, a, b) { const s = 0.24; for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { const x = -2 + i * s * 1.5, y = -0.85 + j * s * 1.74 + (i % 2) * s * 0.87, k = 1 - i / 13; if (k < 0.12) continue; g.fillStyle = (i * 3 + j * 5) % 7 < 2 ? b : a; g.globalAlpha = k; g.beginPath(); for (let n = 0; n < 6; n++) g.lineTo(x + Math.cos(n * 1.0472) * s * 0.9 * (0.5 + k * 0.5), y + Math.sin(n * 1.0472) * s * 0.9 * (0.5 + k * 0.5)); g.fill(); } g.globalAlpha = 1; },
  fade(g, a, b) { const n = 18, c = 4.4 / n; for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { if ((i + j) % 2) continue; const k = 1 - i / n; g.fillStyle = j > 5 ? b : a; g.globalAlpha = Math.min(1, k * 1.3); const s = c * (0.35 + 0.65 * k); g.fillRect(-2.2 + i * c + (c - s) / 2, -0.98 + j * c + (c - s) / 2, s, s); } g.globalAlpha = 1; },
  crown(g, a, b) { g.fillStyle = a; g.beginPath(); g.moveTo(-1.1, 0.6); g.lineTo(-1.3, -0.5); g.lineTo(-0.6, 0.02); g.lineTo(0, -0.85); g.lineTo(0.6, 0.02); g.lineTo(1.3, -0.5); g.lineTo(1.1, 0.6); g.closePath(); g.fill(); g.fillStyle = b; g.fillRect(-1.1, 0.4, 2.2, 0.24); for (const [x, y] of [[-1.3, -0.55], [0, -0.9], [1.3, -0.55]]) { g.beginPath(); g.arc(x, y, 0.13, 0, 7); g.fill(); } for (const x of [-0.6, 0, 0.6]) { g.beginPath(); g.ellipse(x, 0.2, 0.1, 0.13, 0, 0, 7); g.fill(); } },
  robot(g, a, b) { const R = (x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, 0.12); g.fill(); }; R(-0.8, -0.6, 1.6, 1.35, a); R(-0.98, -0.2, 0.16, 0.5, b); R(0.82, -0.2, 0.16, 0.5, b); R(-0.62, -0.38, 1.24, 0.5, '#10151b'); g.fillStyle = b; for (const x of [-0.3, 0.3]) { g.beginPath(); g.arc(x, -0.13, 0.15, 0, 7); g.fill(); } R(-0.4, 0.32, 0.8, 0.2, '#10151b'); g.fillStyle = b; for (let i = 0; i < 4; i++) g.fillRect(-0.34 + i * 0.18, 0.36, 0.1, 0.12); g.strokeStyle = a; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0, -0.6); g.lineTo(0, -0.85); g.stroke(); g.fillStyle = b; g.beginPath(); g.arc(0, -0.88, 0.1, 0, 7); g.fill(); },
  burst(g, a, b) { for (const [n, q, p, c] of [[16, 1, 0.55, b], [16, 0.78, 0.45, a]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const t = i * Math.PI / n, d = i % 2 ? p : q; g.lineTo(Math.cos(t) * d * 1.5, Math.sin(t) * d); } g.fill(); } g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? 0.14 : 0.34; g.lineTo(Math.cos(t) * d, Math.sin(t) * d); } g.fill(); },
};
function words(g, id, a, b, text) {
  text = String(text || '88');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (id === 'number') { g.fillStyle = a; g.beginPath(); g.arc(0, 0, 0.98, 0, 7); g.fill(); g.strokeStyle = b; g.lineWidth = 0.12; g.beginPath(); g.arc(0, 0, 0.86, 0, 7); g.stroke(); }
  let s = id === 'number' ? 0.95 : 1.2; g.font = `bold ${s}px ${FONT}`;
  // 字很小時有些瀏覽器量不準：用 100 px 量再換算
  g.save(); g.font = `bold 100px ${FONT}`; const wd = g.measureText(text).width / 100; g.restore();
  s = Math.min(s, (id === 'number' ? 1.35 : 4.4) / Math.max(0.1, wd));
  g.save(); g.scale(s / 100, s / 100); g.font = `bold 100px ${FONT}`;
  if (id === 'text') { g.lineWidth = 18; g.strokeStyle = b; g.strokeText(text, 0, 4); g.fillStyle = a; } else g.fillStyle = b;
  g.fillText(text, 0, 4); g.restore();
}
// prefix＝'cab' 或 'trailer'；flip＝這一側車頭在右邊（圖案左右翻，文字不翻）
// kx＝畫布橫向被拉扁的比例（車頭側面的畫布是正方形，實際車身不是），用來讓圓形維持圓形
export function drawSticker(g, w, h, cfg, prefix, flip = false, kx = 1) {
  const id = cfg[prefix + 'Sticker']; if (!id || id === 'none') return;
  const a0 = cfg[prefix + 'StickerColor'] || '#ffffff', b = cfg[prefix + 'StickerColor2'] || '#ff9f1c';
  const u = Math.min(h * 0.5, w / (4.6 * kx)) * (cfg[prefix + 'StickerScale'] || 0.8), x = cfg[prefix + 'StickerX'] || 0, y = cfg[prefix + 'StickerY'] || 0;
  g.save(); g.translate(w * (0.5 + (flip ? -x : x)), h * (0.5 + y)); g.scale(u * kx, u);
  const a = NO_GRAD.has(id) ? a0 : makeGrad(g, -2, -0.9, 4, 1.8, cfg[prefix + 'StickerGrad'], [a0, cfg[prefix + 'StickerColor3'], b]); // v64 貼紙漸層
  if (id === 'number' || id === 'text') words(g, id, a, b, cfg.stickerText);
  else if (D[id]) { if (flip) g.scale(-1, 1); D[id](g, a, b); }
  g.restore();
}
const NO_GRAD = new Set(['speed', 'blaze']); // 這兩款本來就是漸層
// 選單的小圖
const THUMB = new Map();
export function stickerThumb(id, a, b, text, grad = 'off', c3 = '') {
  const key = [id, a, b, grad, c3, id === 'number' || id === 'text' ? text : ''].join();
  if (THUMB.has(key)) return THUMB.get(key);
  if (THUMB.size > 200) THUMB.clear();
  const c = document.createElement('canvas'); c.width = 192; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#4a5560'; g.fillRect(0, 0, 192, 96);
  drawSticker(g, 192, 96, { cabSticker: id, cabStickerColor: a, cabStickerColor2: b, cabStickerScale: 0.95, stickerText: text, cabStickerGrad: grad, cabStickerColor3: c3 }, 'cab');
  const url = c.toDataURL('image/png'); THUMB.set(key, url); return url;
}

// ---------- 特調色：一按就換好顏色＋第二色＋烤漆效果 ----------
// [名稱, 主色, 第二色, 漸層, 烤漆]
export const SPECIAL_COLORS = [
  ['烈焰紅', '#c1121f', '#5c0008', 'vertical', 'candy'], ['午夜紫', '#3c096c', '#0b5cff', 'off', 'flip'], ['極光綠', '#00c46a', '#7b2ff7', 'off', 'flip'], ['深海藍', '#012a6b', '#00c2ff', 'off', 'flip'],
  ['珍珠白', '#f4f1ea', '#e2d6ff', 'off', 'pearl'], ['玫瑰金', '#c98a7d', '#f3c5b5', 'off', 'satin'], ['香檳金', '#cdb27a', '#f0e0b0', 'vertical', 'metal'], ['24K 金', '#ffc23d', '#8a5a00', 'off', 'mirror'],
  ['槍灰', '#3b4048', '#7a828c', 'off', 'metal'], ['消光黑', '#15171a', '#15171a', 'off', 'matte'], ['水銀鏡面', '#e8edf2', '#9aa7b4', 'off', 'mirror'], ['鋼鐵藍', '#3f6b8f', '#1c3448', 'off', 'brushed'],
  ['螢光黃綠', '#b6ff00', '#4dff00', 'off', 'neon'], ['螢光橘', '#ff5a00', '#ffb300', 'off', 'neon'], ['糖果粉', '#ff4f9a', '#ff9ecb', 'vertical', 'candy'], ['亮片藍', '#0a3fb5', '#69c9ff', 'off', 'flake'],
  ['亮片紅', '#9b0f1c', '#ff6b6b', 'off', 'flake'], ['夕陽', '#ff7a00', '#6a0572', 'horizontal', 'candy'], ['冰霜', '#bfe9ff', '#ffffff', 'vertical', 'frost'], ['熔岩', '#1a0f0c', '#ff4d00', 'off', 'lava'],
  ['銀河', '#150a38', '#ff5edb', 'off', 'galaxy'], ['碳纖黑', '#1b1d20', '#1b1d20', 'off', 'carbon'], ['碳纖紅', '#7d0c14', '#7d0c14', 'off', 'carbon'], ['孔雀', '#007f7f', '#c400ff', 'off', 'flip'],
];
// 新烤漆的紋路（畫在底色上面）。simple＝小畫布（純色零件）不畫細節
export function paintOverlay(g, w, h, paint, c1, c2) {
  const r = rng(99);
  if (paint === 'carbon') { const s = 8; for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const k = ((x / s + y / s) % 4 + 4) % 4 < 2; g.fillStyle = k ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.30)'; g.fillRect(x, y, s, s); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, k ? s : 2, k ? 2 : s); } }
  else if (paint === 'flake') { const n = w * h / 90; for (let i = 0; i < n; i++) { const v = r(); g.fillStyle = v < 0.4 ? 'rgba(255,255,255,.75)' : v < 0.75 ? c2 : 'rgba(0,0,0,.35)'; g.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); } }
  else if (paint === 'galaxy') {
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, s = h * (0.12 + r() * 0.35), k = g.createRadialGradient(x, y, 0, x, y, s); k.addColorStop(0, i % 3 ? c2 : '#39a0ff'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.28; g.fillStyle = k; g.fillRect(x - s, y - s, s * 2, s * 2); }
    g.globalAlpha = 1; for (let i = 0; i < w * h / 900; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`; const s = r() < 0.04 ? 3 : 0.8 + r(); g.fillRect(r() * w, r() * h, s, s); }
  } else if (paint === 'lava') {
    g.lineCap = 'round'; g.lineJoin = 'round'; const paths = []; for (let i = 0; i < Math.max(6, w / 45); i++) { let x = r() * w, y = r() * h, n = r() * 6.28; const p = [[x, y]]; for (let k = 0; k < 9; k++) { n += (r() - 0.5) * 1.5; x += Math.cos(n) * h * 0.06; y += Math.sin(n) * h * 0.06; p.push([x, y]); } paths.push(p); }
    for (const [lw, c, al] of [[0.022, c2, 0.35], [0.010, c2, 1], [0.004, '#ffe9a0', 1]]) { g.strokeStyle = c; g.globalAlpha = al; g.lineWidth = h * lw; for (const p of paths) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } } g.globalAlpha = 1;
  } else if (paint === 'frost') { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(0.6, h / 900); for (let i = 0; i < w * h / 9000; i++) { const x = r() * w, y = r() * h, s = h * (0.012 + r() * 0.03); for (let k = 0; k < 6; k++) { const n = k * 1.0472 + r() * 0.2, ex = x + Math.cos(n) * s, ey = y + Math.sin(n) * s; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.moveTo(x + Math.cos(n) * s * 0.6, y + Math.sin(n) * s * 0.6); g.lineTo(x + Math.cos(n + 0.6) * s * 0.85, y + Math.sin(n + 0.6) * s * 0.85); g.stroke(); } } }
}
export const NEW_PAINTS = [
  { id: 'flip', name: '雙色變幻漆', icon: '🌗', price: 1100 }, { id: 'flake', name: '金屬亮片漆', icon: '🎇', price: 700 }, { id: 'mirror', name: '彩色鏡面', icon: '🔮', price: 900 },
  { id: 'carbon', name: '碳纖維紋', icon: '🏁', price: 850 }, { id: 'galaxy', name: '銀河星空', icon: '🌠', price: 1200 }, { id: 'lava', name: '熔岩裂紋', icon: '🌋', price: 1200 }, { id: 'frost', name: '冰霜', icon: '❄️', price: 800 },
];
