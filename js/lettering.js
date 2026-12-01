// v64 車身文字（字體、顏色、漸層、描邊立體）＋漸層工具＋可以自己調色的零件清單
import { makeCanvas } from './util.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@fontsource/'; // 免費授權字體（SIL OFL）；載不到就用系統字體
// [id, 名稱, 字體名, 檔案, 粗細]；沒有檔案＝系統字體
export const FONTS = [
  ['jheng', '微軟正黑', '"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif', '', 900], ['kai', '標楷體', '"DFKai-SB","BiauKai","KaiTi",serif', '', 700],
  ['black', '黑體特粗', 'Noto Sans TC', 'noto-sans-tc/900', 900], ['ming', '明體特粗', 'Noto Serif TC', 'noto-serif-tc/900', 900], ['wenkai', '文楷', 'LXGW WenKai TC', 'lxgw-wenkai-tc/700', 700],
  ['huninn', '粉圓體', 'Huninn', 'huninn/400', 400], ['iansui', '手寫體', 'Iansui', 'iansui/400', 400], ['brush', '毛筆（部分字）', 'Yuji Boku', 'yuji-boku/400', 400],
  ['dela', '超粗海報（部分字）', 'Dela Gothic One', 'dela-gothic-one/400', 400], ['rampart', '立體空心（部分字）', 'Rampart One', 'rampart-one/400', 400], ['pixel', '像素（部分字）', 'DotGothic16', 'dotgothic16/400', 400],
  ['race', '賽車（英數）', 'Racing Sans One', 'racing-sans-one/400', 400], ['ops', '軍規噴字（英數）', 'Black Ops One', 'black-ops-one/400', 400], ['bungee', '招牌（英數）', 'Bungee', 'bungee/400', 400], ['orbit', '科幻（英數）', 'Orbitron', 'orbitron/900', 900],
  ['script', '花體（英數）', 'Pacifico', 'pacifico/400', 400], ['marker', '麥克筆（英數）', 'Permanent Marker', 'permanent-marker/400', 400], ['monoton', '霓虹線條（英數）', 'Monoton', 'monoton/400', 400], ['creep', '恐怖（英數）', 'Creepster', 'creepster/400', 400], ['press', '電玩（英數）', 'Press Start 2P', 'press-start-2p/400', 400],
];
export const fontOf = (id) => FONTS.find((f) => f[0] === id) || FONTS[0];
const FALL = ',"Microsoft JhengHei","PingFang TC",sans-serif';
export const fontCss = (id, px) => { const f = fontOf(id); return `${f[4]} ${px}px ${f[3] ? `"${f[2]}"${FALL}` : f[2]}`; };
const LINKS = new Map(), READY = new Map();
function linkFont(id) {
  const f = fontOf(id); if (!f[3]) return Promise.resolve();
  if (!LINKS.has(id)) LINKS.set(id, new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CDN + f[3] + '.css'; l.onload = ok; l.onerror = () => { l.remove(); LINKS.delete(id); ok(); }; document.head.appendChild(l); }));
  return LINKS.get(id);
}
export const preloadFonts = () => FONTS.forEach((f) => linkFont(f[0]));
// 字體（這幾個字）準備好了沒；還沒就載，載好呼叫 again 重畫一次
function fontReady(id, text, again) {
  const f = fontOf(id), key = id + '|' + text; if (!f[3]) return;
  if (READY.get(key) === true) return; // 試過了（成功或失敗都只試一次，不會一直重畫）
  if (!READY.has(key)) READY.set(key, linkFont(id).then(() => document.fonts.load(fontCss(id, 100), text)).catch(() => {}).then(() => { READY.set(key, true); }));
  if (again) READY.get(key).then(again); // 還在下載：每一台等著的車都要重畫（不然剛好重建的那台會一直是舊字體）
}

// ---------- 漸層 ----------
export const GRADS = [['off', '單色'], ['horizontal', '左右漸層'], ['vertical', '上下漸層'], ['diagonal', '斜向漸層'], ['radial', '中心放射']];
export const TEXT_GRADS = [...GRADS.slice(0, 4), ['tri', '三色漸層'], ['rainbow', '彩虹'], ['gold', '黃金'], ['chrome', '鍍鉻'], ['fire', '火焰'], ['ice', '冰藍'], ['neon', '霓虹紫']];
const PRESET = { rainbow: ['#ff3b30', '#ff9500', '#ffe600', '#34c759', '#00c7ff', '#4f6bff', '#c44dff'], gold: ['#fff6cf', '#f3c64a', '#8a5a08', '#ffd968', '#fff1b0', '#a8720f'], chrome: ['#ffffff', '#aebccb', '#3b4652', '#e9f1f8', '#8d9baa', '#ffffff'], fire: ['#fff8b0', '#ffc400', '#ff6a00', '#c40d00'], ice: ['#ffffff', '#9be7ff', '#1c8cff', '#0a2f8a'], neon: ['#ff4dd8', '#a04bff', '#37d6ff'] };
// 在 x,y,w,h 這個框裡做漸層；off 就直接回傳顏色
export function makeGrad(g, x, y, w, h, mode, cols) {
  if (!mode || mode === 'off') return cols[0];
  const list = PRESET[mode] || (mode === 'tri' ? cols.slice(0, 3) : cols.slice(0, 2));
  const gr = mode === 'radial' ? g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(w, h) * 0.6)
    : mode === 'vertical' || (PRESET[mode] && mode !== 'rainbow' && mode !== 'neon') ? g.createLinearGradient(0, y, 0, y + h) : mode === 'diagonal' ? g.createLinearGradient(x, y, x + w, y + h) : g.createLinearGradient(x, 0, x + w, 0);
  list.forEach((c, i) => gr.addColorStop(i / Math.max(1, list.length - 1), c || cols[0]));
  return gr;
}
// 把畫好的圖案換成漸層色
export function tintGrad(ctx, w, h, mode, c1, c2, paint) {
  const c = makeCanvas(Math.ceil(w), Math.ceil(h)), g = c.getContext('2d'); paint(g, w, h);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = makeGrad(g, 0, 0, w, h, mode, [c1, c2]); g.fillRect(0, 0, w, h); ctx.drawImage(c, 0, 0);
}

// ---------- 文字 ----------
export const FX = [['none', '沒有'], ['outline', '描邊'], ['shadow', '陰影'], ['block', '立體'], ['glow', '發光'], ['double', '雙描邊']];
export const TEXT_DEFAULTS = {}, TEXT_NUM = { X: [-0.45, 0.45], Y: [-0.45, 0.45], S: [0.15, 2.2], R: [-45, 45], K: [-0.1, 0.6] };
// 可以打字的地方：[代號, 名稱, 預設前後（左右）, 預設上下, 預設大小]；front/back/rear 是 v65 貼在正面、背面的
export const TEXT_PLACES = [['cab', '車頭側面', 0.04, 0.1, 0.36], ['front', '車頭正面', 0, -0.205, 0.45], ['back', '車頭背面', 0, -0.2, 0.6], ['trailer', '拖車側面', 0, 0, 0.9], ['rear', '拖車車尾', 0, -0.12, 0.8]];
export const DECAL_PLACES = ['front', 'back', 'rear'];
for (const [p, , x, y, s] of TEXT_PLACES) Object.assign(TEXT_DEFAULTS, {
  [p + 'TextStr']: '', [p + 'TextFont']: 'black', [p + 'TextGrad']: 'off', [p + 'TextC1']: '#ffd60a', [p + 'TextC2']: '#ff3b30', [p + 'TextC3']: '#7b2ff7', [p + 'TextFx']: 'outline', [p + 'TextFxC']: '#111111', [p + 'TextItalic']: 'off',
  [p + 'TextX']: x, [p + 'TextY']: y, [p + 'TextS']: s, [p + 'TextR']: 0, [p + 'TextK']: 0.02,
});
export function drawLettering(ctx, w, h, cfg, p, flip = false, kx = 1, redraw = null) {
  const T = (k) => cfg[p + 'Text' + k], text = String(T('Str') || '').trim(); if (!text) return;
  fontReady(T('Font'), text, redraw);
  const px = 100, chars = [...text]; ctx.save(); ctx.font = fontCss(T('Font'), px);
  const sp = (T('K') || 0) * px, ws = chars.map((c) => ctx.measureText(c).width), wide = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  let u = h * 0.5 * (T('S') || 0.5) / px; u = Math.min(u, w * 0.94 / kx / Math.max(1, wide)); // 太長自動縮
  const X = T('X') || 0, Y = T('Y') || 0, R = (T('R') || 0) * Math.PI / 180;
  ctx.translate(w * (0.5 + (flip ? -X : X)), h * (0.5 + Y)); ctx.scale(u * kx, u); ctx.rotate(flip ? -R : R);
  if (T('Italic') === 'on') ctx.transform(1, 0, -0.22, 1, 0, 0);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const each = (f) => { let x = -wide / 2; chars.forEach((c, i) => { f(c, x); x += ws[i] + sp; }); };
  const fx = T('Fx'), fc = T('FxC') || '#111111', cols = [T('C1'), T('C2'), T('C3')];
  if (fx === 'block') { ctx.fillStyle = fc; for (let k = 12; k > 0; k--) each((c, x) => ctx.fillText(c, x + (flip ? -k : k), 4 + k)); }
  if (fx === 'shadow') { ctx.save(); ctx.shadowColor = fc; ctx.shadowBlur = 14 * u; ctx.shadowOffsetX = 7 * u * kx; ctx.shadowOffsetY = 7 * u; ctx.fillStyle = fc; each((c, x) => ctx.fillText(c, x, 4)); ctx.restore(); }
  if (fx === 'glow') { ctx.save(); ctx.shadowColor = fc; ctx.shadowBlur = 34 * u; ctx.fillStyle = fc; for (let k = 0; k < 3; k++) each((c, x) => ctx.fillText(c, x, 4)); ctx.restore(); }
  if (fx === 'double') { ctx.strokeStyle = fc; ctx.lineWidth = 26; each((c, x) => ctx.strokeText(c, x, 4)); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 13; each((c, x) => ctx.strokeText(c, x, 4)); }
  if (fx === 'outline') { ctx.strokeStyle = fc; ctx.lineWidth = 15; each((c, x) => ctx.strokeText(c, x, 4)); }
  ctx.fillStyle = makeGrad(ctx, -wide / 2, -px * 0.5, wide, px, T('Grad'), cols); each((c, x) => ctx.fillText(c, x, 4));
  ctx.restore();
}

// ---------- 可以自己調色的零件：c_零件＝'' 用原廠色，'#xxxxxx'＝自己調的 ----------
export const COLORABLE = {
  rims: '輪框', bumper: '保險桿', grille: '水箱護罩', visor: '遮陽板', spoiler: '導流罩', skirts: '側裙', stacks: '直立排氣管', headlight: '大燈光', taillight: '尾燈', worklight: '工作燈光', lightbar: 'LED 燈條光', sidelights: '車側燈',
  glow: '底盤燈', ambient: '氣氛燈', interior: '座椅內裝', frame: '車架大樑', tanks: '油箱', airtank: '儲氣筒', exhaust: '底盤排氣管', tireSpec: '胎壁圈', engine: '引擎本體', intake: '進氣矽膠管', brakes: '煞車盤', suspension: '懸吊氣囊',
};
export const CST_DEFAULTS = Object.fromEntries(Object.keys(COLORABLE).map((k) => ['c_' + k, '']));
