// v68 房號連線（WebRTC，PeerJS）。房主在中間轉送：每個人只跟房主連線。
// 別人傳來的東西一律當成不可信：數字檢查範圍、文字截斷、車子設定交給 sanitize 檢查、編號由房主決定
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const PREFIX = 'xctruck1-', ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', PROTO = 2;
export const MAX_PLAYERS = 10, CODE_LEN = 5, EMOTES = ['👋', '👍', '😂', '❤️', '🏁', '🆘'];
export const PCOLORS = ['#ffb020', '#4aa3ff', '#5fd38d', '#ff6bd0', '#b38cff', '#ff6b5e', '#3fe0d0', '#c6e84a', '#e9c9a0', '#dfe6ee'];
export const cleanNick = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"'`]/g, '').trim().match(/[\s\S]/gu)?.slice(0, 8).join('') || '';
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '').slice(0, CODE_LEN);
const num = (v, lo, hi, d = 0) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const TRAILERS = ['box', 'flat', 'dump'];

// 位置資料：[x, y, z, 車頭方向, 拖車方向, 車速, 前輪, 坡度, 拖車高度, 側傾, 開關, 左右搖]
export const FLAG = { lights: 1, high: 2, brake: 4, indL: 8, indR: 16, rev: 32, coupled: 64, away: 128, roll: 256 };
function cleanState(d) {
  if (!Array.isArray(d) || d.length < 11) return null;
  for (const i of [0, 1, 2, 3, 4]) if (!Number.isFinite(d[i])) return null;
  return [num(d[0], -4000, 4000), num(d[1], -50, 400), num(d[2], -4000, 4000), num(d[3], -1e5, 1e5), num(d[4], -1e5, 1e5), num(d[5], -60, 60), num(d[6], -0.8, 0.8), num(d[7], -0.6, 0.6), num(d[8], -50, 400), num(d[9], -0.6, 0.6), Math.floor(num(d[10], 0, 1023))];
}
let libP = null;
function loadLib() {
  if (window.Peer) return Promise.resolve();
  if (!libP) libP = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous';
    s.onload = () => ok(); s.onerror = () => { libP = null; s.remove(); bad(new Error('lib')); }; document.head.appendChild(s);
  });
  return libP;
}
const randCode = () => { const a = new Uint32Array(CODE_LEN); crypto.getRandomValues(a); return [...a].map((v) => ABC[v % ABC.length]).join(''); };

// hooks：getNick、getInfo（{c,t,l}）、getState、getEnv、onEnv、sanitize（車子設定）、onJoin、onLeave、onInfo、onEvent、onStatus
export function createNet(hooks) {
  const N = { role: null, code: '', id: 0, status: 'off', players: new Map(), error: '' }; // status：off／busy／on
  let peer = null, up = null, gen = 0, sendT = 0, infoT = 0, envT = 0, pingT = 0, lastInfo = '', retry = 0, joinTimer = 0;
  const conns = new Map(); // 房主：id → 連線
  const fresh = new Map(); // v69 房主：這一輪收到的新位置，合併成一包再送（10 人時訊息少很多）
  const setStatus = (s, err = '') => { N.status = s; N.error = err; hooks.onStatus(N); };
  const wire = (m) => (m.c ? { ...m, c: hooks.slim(m.c) } : m); // 車子只送跟原廠不一樣的（PeerJS 一則上限約 16KB）
  const put = (c, m) => { try { if (c && c.open) c.send(wire(m)); } catch (e) { /* 剛好斷線 */ } };
  const toAll = (m, except = 0) => { for (const [id, c] of conns) if (id !== except) put(c, m); };
  const cleanInfo = (m) => ({ n: cleanNick(m.n) || '司機', c: hooks.sanitize(m.c), t: TRAILERS.includes(m.t) ? m.t : 'box', l: !!m.l, g: typeof m.g === 'string' && /^[a-z]{1,12}$/.test(m.g) ? m.g : '' }); // v78：g＝在哪個縣市
  const myInfo = () => { const i = hooks.getInfo(); return { n: cleanNick(hooks.getNick()) || '司機', c: i.c, t: i.t, l: i.l, g: i.g }; };
  const addPlayer = (id, info) => { const old = N.players.get(id), p = old || { id, buf: [], at: performance.now() }; Object.assign(p, info, { color: PCOLORS[(id - 1) % PCOLORS.length] }); N.players.set(id, p); if (old) hooks.onInfo(p); else hooks.onJoin(p); hooks.onStatus(N); return p; };
  const dropPlayer = (id, why) => { const p = N.players.get(id); if (!p) return; N.players.delete(id); hooks.onLeave(p, why); hooks.onStatus(N); };
  const gotState = (id, d) => { const p = N.players.get(id), s = cleanState(d); if (!p || !s) return null; p.at = performance.now(); p.buf.push({ t: p.at, d: s }); if (p.buf.length > 24) p.buf.splice(0, p.buf.length - 24); return s; };
  const flush = () => { if (!fresh.size) return; for (const [id, c] of conns) { const b = []; for (const [q, d] of fresh) if (q !== id) b.push([q, ...d]); if (b.length) put(c, { k: 'S', b }); } fresh.clear(); };
  const gotEvent = (id, m) => { const p = N.players.get(id); if (!p) return null; if (m.e === 'horn') { hooks.onEvent(p, 'horn', 0); return { k: 'e', id, e: 'horn' }; } if (m.e === 'emote' && Number.isInteger(m.x) && m.x >= 0 && m.x < EMOTES.length) { hooks.onEvent(p, 'emote', m.x); return { k: 'e', id, e: 'emote', x: m.x }; } return null; };
  // 每條連線一秒最多 60 則，太多就不理（不會把遊戲塞爆）
  const limiter = () => { let t = 0, n = 0; return () => { const now = performance.now(); if (now - t > 1000) { t = now; n = 0; } return ++n <= 60; }; };

  function teardown() {
    gen++; clearTimeout(joinTimer);
    for (const c of conns.values()) { try { c.close(); } catch (e) { /* */ } } conns.clear();
    try { if (up) up.close(); } catch (e) { /* */ } up = null;
    try { if (peer) peer.destroy(); } catch (e) { /* */ } peer = null;
    for (const id of [...N.players.keys()]) dropPlayer(id, ''); fresh.clear();
  }
  function leave(err = '') {
    if (N.role === 'host') toAll({ k: 'end' }); else put(up, { k: 'bye' });
    const was = N.role; N.status = 'off'; N.role = null; N.id = 0; N.code = ''; retry = 0; teardown(); if (was === 'guest') hooks.onEnv(null); setStatus('off', err);
  }
  const ERR = { 'browser-incompatible': '這個瀏覽器不支援連線，換 Chrome 或 Safari 試試', 'peer-unavailable': '找不到這個房號（房主離開了或打錯字）', network: '連不上網路，等一下再試', 'server-error': '連線服務忙線中，等一下再試', 'socket-error': '連線服務忙線中，等一下再試', 'socket-closed': '連線服務斷了，等一下再試', webrtc: '兩邊的網路連不起來，換 Wi-Fi 試試' };
  async function start() { try { await loadLib(); return true; } catch (e) { return false; } }

  async function host() {
    if (N.role) return; const g = ++gen; N.role = 'host'; setStatus('busy');
    if (!(await start())) { if (g === gen) leave('連線程式載不到，檢查網路'); return; }
    if (g !== gen) return;
    const open = (n) => {
      const code = randCode(), P = new window.Peer(PREFIX + code, { debug: 0 }); peer = P;
      P.on('open', () => { if (g !== gen) return; N.code = code; N.id = 1; setStatus('on'); });
      P.on('connection', (c) => { if (g === gen) accept(c, g); else c.close(); });
      P.on('disconnected', () => { if (g === gen && !P.destroyed) setTimeout(() => { try { if (g === gen && !P.destroyed && P.disconnected) P.reconnect(); } catch (e) { /* */ } }, 2500); }); // 只是跟配對服務斷線，已經在玩的人不受影響
      P.on('error', (e) => { if (g !== gen) return; if (e.type === 'unavailable-id' && n < 4) { P.destroy(); open(n + 1); return; } if (N.status !== 'on') leave(ERR[e.type] || '開房間失敗，再試一次'); });
    };
    open(0);
  }
  function accept(c, g) {
    let id = 0; const ok = limiter(), kick = setTimeout(() => { if (!id) c.close(); }, 12000);
    c.on('data', (m) => {
      if (g !== gen || !m || typeof m !== 'object' || !ok()) return;
      if (!id) {
        if (m.k !== 'hi') return;
        if (m.v !== PROTO) { put(c, { k: 'no', r: 'ver' }); setTimeout(() => c.close(), 500); return; }
        if (conns.size >= MAX_PLAYERS - 1) { put(c, { k: 'no', r: 'full' }); setTimeout(() => c.close(), 500); return; }
        for (let k = 2; k <= MAX_PLAYERS; k++) if (!conns.has(k)) { id = k; break; }
        clearTimeout(kick); const info = cleanInfo(m); conns.set(id, c);
        put(c, { k: 'wel', id, env: hooks.getEnv() }); put(c, { k: 'in', id: 1, ...myInfo() });
        for (const p of N.players.values()) put(c, { k: 'in', id: p.id, n: p.n, c: p.c, t: p.t, l: p.l, g: p.g }); // 一個人一則，全部包一起會超過上限
        toAll({ k: 'in', id, ...info }, id); addPlayer(id, info); return;
      }
      if (conns.get(id) !== c) return;
      const p = N.players.get(id); if (p) p.at = performance.now();
      if (m.k === 's') { const s = gotState(id, m.d); if (s) { fresh.set(id, s); if (performance.now() - sendT > 140) { sendT = performance.now(); fresh.set(1, hooks.getState()); flush(); } } } // 房主分頁在背景時也會繼續轉送
      else if (m.k === 'in') { const info = cleanInfo(m); addPlayer(id, info); toAll({ k: 'in', id, ...info }, id); }
      else if (m.k === 'e') { const e = gotEvent(id, m); if (e) toAll(e, id); }
      else if (m.k === 'bye') gone('');
    });
    const gone = (why) => { clearTimeout(kick); if (id && conns.get(id) === c) { conns.delete(id); fresh.delete(id); dropPlayer(id, why); toAll({ k: 'by', id }); } id = id || -1; try { c.close(); } catch (e) { /* */ } };
    c.on('close', () => { if (g === gen) gone(''); }); c.on('error', () => { if (g === gen) gone(''); });
  }

  async function join(raw) {
    if (N.role) return; const code = cleanCode(raw); if (code.length !== CODE_LEN) { setStatus('off', `房號是 ${CODE_LEN} 個英文數字`); return; }
    const g = ++gen; N.role = 'guest'; N.code = code; setStatus('busy');
    if (!(await start())) { if (g === gen) leave('連線程式載不到，檢查網路'); return; }
    if (g === gen) connect(g, code);
  }
  function connect(g, code) {
    const P = new window.Peer({ debug: 0 }); peer = P; clearTimeout(joinTimer);
    joinTimer = setTimeout(() => { if (g === gen && N.status !== 'on') leave('連線逾時：兩邊的網路可能連不起來，換 Wi-Fi 試試'); }, 20000);
    P.on('error', (e) => { if (g !== gen || N.status === 'on') return; if (retry) { lost(); return; } leave(ERR[e.type] || '加入失敗，再試一次'); });
    P.on('open', () => {
      if (g !== gen) return; const c = P.connect(PREFIX + code, { reliable: true, serialization: 'json' }), ok = (() => { const a = limiter(), b = limiter(), d = limiter(), e = limiter(); return () => a() || b() || d() || e(); })(); up = c; // 房主會轉送三個人的資料
      c.on('open', () => { if (g === gen) put(c, { k: 'hi', v: PROTO, ...myInfo() }); });
      c.on('data', (m) => {
        if (g !== gen || up !== c || !m || typeof m !== 'object' || !ok()) return;
        const id = Number.isInteger(m.id) && m.id >= 1 && m.id <= MAX_PLAYERS ? m.id : 0;
        if (m.k === 'wel' && id) {
          clearTimeout(joinTimer); retry = 0; N.id = id; hostAt = performance.now();
          setStatus('on'); hooks.onEnv(m.env);
        } else if (m.k === 'no') leave(m.r === 'full' ? `房間滿了（最多 ${MAX_PLAYERS} 人）` : '版本不一樣：兩邊都重新整理頁面再試');
        else if (m.k === 'end') leave('房主關掉房間了');
        else if (N.status !== 'on') return;
        else if (m.k === 'S' && Array.isArray(m.b)) { hostAt = performance.now(); for (const e of m.b.slice(0, MAX_PLAYERS)) if (Array.isArray(e) && Number.isInteger(e[0]) && e[0] !== N.id) gotState(e[0], e.slice(1, 12)); }
        else if (m.k === 'in' && id && id !== N.id) addPlayer(id, cleanInfo(m));
        else if (m.k === 'e' && id && id !== N.id) gotEvent(id, m);
        else if (m.k === 'by' && id) dropPlayer(id, '');
        else if (m.k === 'env') { hostAt = performance.now(); hooks.onEnv(m.env); }
      });
      c.on('close', () => { if (g === gen && up === c) lost(); }); c.on('error', () => { if (g === gen && up === c && N.status === 'on') lost(); });
    });
  }
  let hostAt = 0;
  // 連線斷了：自己再連幾次
  function lost() {
    if (N.role !== 'guest') return; const code = N.code;
    if (retry >= 3) { leave('跟房主斷線了'); return; }
    retry++; N.status = 'busy'; teardown(); const g = gen; setStatus('busy', '斷線了，重新連線中…'); setTimeout(() => { if (g === gen && N.role === 'guest') connect(g, code); }, 1500);
  }

  // 每一格呼叫：位置一秒 12 次、車子有改才傳、房主每 2 秒傳時間天氣
  function tick() {
    if (N.status !== 'on') return; const now = performance.now();
    if (now - sendT > 83) { sendT = now; const d = hooks.getState(); if (N.role === 'host') { fresh.set(1, d); flush(); } else put(up, { k: 's', d }); }
    if (now - infoT > 1000) { infoT = now; const i = myInfo(), s = JSON.stringify(i); if (s !== lastInfo) { lastInfo = s; if (N.role === 'host') toAll({ k: 'in', id: 1, ...i }); else put(up, { k: 'in', ...i }); } }
    if (N.role === 'host' && now - envT > 2000) { envT = now; toAll({ k: 'env', env: hooks.getEnv() }); }
    if (now - pingT > 3000) { pingT = now; if (N.role === 'guest' && hostAt && now - hostAt > 25000) lost(); if (N.role === 'host') for (const [id, c] of conns) { const p = N.players.get(id); if (p && now - p.at > 45000) { conns.delete(id); dropPlayer(id, ''); toAll({ k: 'by', id }); try { c.close(); } catch (e) { /* */ } } } }
  }
  // 分頁在背景時畫面會停：還是要讓大家知道「我還在」
  setInterval(() => { if (document.hidden) tick(); }, 1000);
  window.addEventListener('pagehide', () => { if (N.role) leave(); });
  const sendEvent = (e, x) => { if (N.status !== 'on') return; if (N.role === 'host') toAll({ k: 'e', id: 1, e, x }); else put(up, { k: 'e', e, x }); };
  // 某個玩家現在（延遲 0.15 秒）的位置，中間用內插補
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function sample(p) {
    const B = p.buf; if (!B.length) return null; const t = performance.now() - 150;
    let i = B.length - 1; while (i > 0 && B[i].t > t) i--;
    const a = B[i], b = B[i + 1];
    if (!b) { const s = a.d.slice(), k = Math.min(0.35, Math.max(0, (t - a.t) / 1000)); s[0] += Math.sin(s[3]) * s[5] * k; s[2] += Math.cos(s[3]) * s[5] * k; return s; }
    const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))); if (Math.hypot(b.d[0] - a.d[0], b.d[2] - a.d[2]) > 40) return b.d.slice(); // 瞬間移動（回廠）不要滑過去
    return a.d.map((v, j) => (j === 10 ? b.d[10] : j === 3 || j === 4 ? v + wrap(b.d[j] - v) * k : v + (b.d[j] - v) * k));
  }
  return { N, host, join, leave, tick, sendEvent, sample };
}
