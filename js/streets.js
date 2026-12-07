// v79：每個縣市自己的街道（主幹道 6×6 不變，各縣市依特色多加自己的街道）
// 線＝{ axis, at, spans:[[a,b]...] }：axis 'z'＝南北向的路（x＝at 固定、沿 z 跑），axis 'x'＝東西向的路（z＝at 固定）
// 主幹道全長 -460～460；加的街道兩頭一定接在主幹道上（T 字或十字路口），不會有死路。
import { rng } from './util.js';

export const BASE = [-400, -240, -80, 80, 240, 400];
export const LINES = [];
for (const axis of ['z', 'x']) for (const at of BASE) LINES.push({ axis, at, spans: [[-460, 460]], base: true });
export const EXTRA = []; // 這個縣市加的街道：{ axis, at, a, b }

const crossCache = new Map();
const key = (axis, at) => axis + at;
const covers = (L, s, pad = 0) => L.spans.some(([a, b]) => s >= a - pad && s <= b + pad);
export const lineOf = (axis, at) => LINES.find((L) => L.axis === axis && L.at === at);
export function hasRoad(axis, at, s, pad = 0) { const L = lineOf(axis, at); return !!L && covers(L, s, pad); }
// 這條路上所有的路口位置（由小到大）
export function crossings(axis, at) {
  const k = key(axis, at);
  if (crossCache.has(k)) return crossCache.get(k);
  const L = lineOf(axis, at), out = [];
  if (L) for (const P of LINES) if (P.axis !== axis && covers(P, at) && covers(L, P.at)) out.push(P.at);
  out.sort((a, b) => a - b);
  crossCache.set(k, out);
  return out;
}
// (x,z) 離任何一條路的中線在 m 公尺以內
export function nearRoad(x, z, m) {
  for (const L of LINES) {
    const off = L.axis === 'z' ? x - L.at : z - L.at, s = L.axis === 'z' ? z : x;
    if (Math.abs(off) < m && covers(L, s, m)) return true;
  }
  return false;
}
// 沿著某條路走到 s 時，前後 m 公尺內有路口
export const nearCross = (axis, at, s, m) => crossings(axis, at).some((c) => Math.abs(c - s) < m);
// 每條路切成「路口到路口」的一段一段（畫路面、虛線、路樹用）
export function pieces(L) {
  const cs = crossings(L.axis, L.at), out = [];
  for (const [a, b] of L.spans) {
    const pts = [a, ...cs.filter((c) => c > a && c < b), b];
    for (let i = 0; i < pts.length - 1; i++) out.push([pts[i], pts[i + 1], cs.includes(pts[i]), cs.includes(pts[i + 1])]);
  }
  return out;
}
export const allNodes = () => { const out = []; for (const L of LINES) if (L.axis === 'z') for (const c of crossings('z', L.at)) out.push({ x: L.at, z: c }); return out; };

// ---- 產生這個縣市的街道 ----
// style：metro 大都市（每個街廓中間都加路，80 公尺一格）、city 城市、town 小城、rural 鄉下（少、不規則）
// avoid(x,z)：這一點不能蓋路（送貨點、加油站、高架橋…）
const STYLE = {
  metro: { p: 1, q: 0.95, jit: 0 },
  avenue: { p: 1, q: 0.92, jit: 0, onlyZ: true }, // 高雄：南北向的長大道
  city: { p: 0.6, q: 0.8, jit: 0.18 },
  town: { p: 0.55, q: 0.72, jit: 0.2 },
  rural: { p: 0.5, q: 0.62, jit: 0.24 },
};
export function resetStreets() { // v81：換縣市時把加的街道拿掉
  EXTRA.length = 0;
  for (let i = LINES.length - 1; i >= 0; i--) if (!LINES[i].base) LINES.splice(i, 1);
  crossCache.clear();
}
export function buildStreets(id, style, avoid) {
  if (!style || !STYLE[style]) return;
  const S = STYLE[style], R = rng([...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7));
  for (const axis of ['z', 'x']) for (let g = 0; g < BASE.length - 1; g++) {
    const lo = BASE[g], hi = BASE[g + 1];
    let p = S.p; if (S.onlyZ && axis === 'x') p = g === 2 ? 1 : 0;
    if (R() >= p) { R(); continue; }
    const at = Math.round((lo + (hi - lo) * (0.5 + (R() * 2 - 1) * S.jit)) / 2) * 2;
    // 一格一格（主幹道到主幹道）決定要不要開路
    let run = null;
    const flush = () => { if (run) { EXTRA.push({ axis, at, a: run[0], b: run[1] }); run = null; } };
    for (let u = 0; u < BASE.length - 1; u++) {
      const a = BASE[u], b = BASE[u + 1];
      let ok = R() < S.q;
      for (let s = a; ok && s <= b; s += 4) { const x = axis === 'z' ? at : s, z = axis === 'z' ? s : at; if (avoid(x, z)) ok = false; }
      if (ok) run = run ? [run[0], b] : [a, b]; else flush();
    }
    flush();
  }
  for (const e of EXTRA) {
    let L = lineOf(e.axis, e.at);
    if (!L) { L = { axis: e.axis, at: e.at, spans: [], base: false }; LINES.push(L); }
    L.spans.push([e.a, e.b]);
  }
  crossCache.clear();
}
// 方框（中心 x,z、半寬 hx,hz）離路面不到 m 公尺
export function boxNearRoad(x, z, hx, hz, m) {
  for (const L of LINES) {
    const off = L.axis === 'z' ? x - L.at : z - L.at, s = L.axis === 'z' ? z : x, ho = L.axis === 'z' ? hx : hz, hs = L.axis === 'z' ? hz : hx;
    if (Math.abs(off) < ho + m && covers(L, s, hs + m)) return true;
  }
  return false;
}
