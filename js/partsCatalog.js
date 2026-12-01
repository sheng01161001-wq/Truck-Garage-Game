// v59 新增的改裝分類（加到 CATALOG）、分頁、規格數字。效果都是真的：perf() 給開車物理用
export const NEW_DEFAULTS = { grille: 'std', worklight: 'off', taillight: 'std', frame: 'std', airtank: 'std', exhaust: 'std', turbo: 'std', intake: 'std', cooling: 'std', tireSpec: 'std', rearWheel: 'dual' };
export const NEW_CATALOG = {
  grille: { title: '水箱護罩', items: [
    { id: 'std', name: '原廠', icon: '▦', price: 0 }, { id: 'chrome', name: '電鍍護罩', icon: '✨', price: 260 }, { id: 'black', name: '消光黑護罩', icon: '⬛', price: 180 } ] },
  worklight: { title: '車頭後方工作燈（跟大燈一起亮）', items: [
    { id: 'off', name: '不裝', icon: '✖️', price: 0 }, { id: 'on', name: 'LED 工作燈', icon: '🔦', price: 160 } ] },
  taillight: { title: '尾燈', items: [
    { id: 'std', name: '原廠紅燈', icon: '🔴', price: 0 }, { id: 'smoke', name: '燻黑尾燈', icon: '⚫', price: 140 }, { id: 'bright', name: '高亮 LED', icon: '🟥', price: 200 } ] },
  frame: { title: '車架（大樑）', items: [
    { id: 'std', name: '原廠黑色大樑', icon: '➖', price: 0 }, { id: 'red', name: '紅色強化大樑（撞擊損傷 -15%）', icon: '🟥', price: 600 }, { id: 'galv', name: '鍍鋅強化大樑（撞擊損傷 -15%）', icon: '⬜', price: 700 } ] },
  airtank: { title: '儲氣筒', items: [
    { id: 'std', name: '鋼製儲氣筒', icon: '🥫', price: 0 }, { id: 'alu', name: '拋光鋁儲氣筒（充氣快 40%）', icon: '🥈', price: 320 } ] },
  exhaust: { title: '底盤排氣管', items: [
    { id: 'std', name: '原廠消音器', icon: '🟤', price: 0 }, { id: 'sport', name: '不鏽鋼直通（動力 +2%）', icon: '🥈', price: 520 }, { id: 'ti', name: '燒鈦排氣（動力 +4%）', icon: '🔷', price: 1200 } ] },
  turbo: { title: '渦輪增壓器', items: [
    { id: 'std', name: '原廠渦輪', icon: '🌀', price: 0 }, { id: 'big', name: '大口徑渦輪（動力 +5%）', icon: '🌪️', price: 980 }, { id: 'vgt', name: '可變截面渦輪（動力 +8%、省油 2%）', icon: '💠', price: 1900 } ] },
  intake: { title: '進氣系統', items: [
    { id: 'std', name: '原廠空氣濾清器', icon: '🫁', price: 0 }, { id: 'cold', name: '冷空氣套件（動力 +2%、省油 2%）', icon: '❄️', price: 460 } ] },
  cooling: { title: '冷卻系統', items: [
    { id: 'std', name: '原廠水箱', icon: '💧', price: 0 }, { id: 'big', name: '加大鋁水箱（水溫低、省油 1%）', icon: '🧊', price: 540 } ] },
  tireSpec: { title: '輪胎規格（胎壁）', items: [
    { id: 'std', name: '315/80 R22.5 一般', icon: '⚫', price: 0 }, { id: 'white', name: '315/80 R22.5 白圈胎', icon: '⚪', price: 180 }, { id: 'red', name: '315/80 R22.5 紅線胎', icon: '🔴', price: 180 } ] },
  rearWheel: { title: '後輪配置', items: [
    { id: 'dual', name: '雙胎（每邊兩條）', icon: '⚙️', price: 0 }, { id: 'wide', name: '寬單胎 455（省油 3%）', icon: '⭕', price: 800 } ] },
};
export const NEW_KEYS = Object.keys(NEW_CATALOG);
// A～F 分類（舊零件全部都在，只是換位置）
export const PART_TABS = {
  front: { name: 'A 車頭', cats: ['bumper', 'grille', 'headlight', 'visor', 'spoiler'] },
  body: { name: 'B 車身', cats: ['skirts', 'stacks'] },
  under: { name: 'C 底盤', cats: ['frame', 'chassis', 'suspension', 'brakes', 'tanks', 'airtank', 'exhaust'] },
  perf: { name: 'D 引擎', cats: ['engine', 'turbo', 'intake', 'cooling', 'gbx'] },
  wheels: { name: 'E 輪胎輪圈', cats: ['rims', 'tires', 'tireSpec', 'rearWheel'] },
  lights: { name: 'F 燈光', cats: ['headlight', 'taillight', 'worklight', 'lightbar', 'sidelights', 'glow'] },
};
// 零件對開車的影響
export function perf(t) {
  const power = 1 + ({ sport: 0.02, ti: 0.04 }[t.exhaust] || 0) + ({ big: 0.05, vgt: 0.08 }[t.turbo] || 0) + (t.intake === 'cold' ? 0.02 : 0);
  const fuel = 1 - (t.turbo === 'vgt' ? 0.02 : 0) - (t.intake === 'cold' ? 0.02 : 0) - (t.cooling === 'big' ? 0.01 : 0) - (t.rearWheel === 'wide' ? 0.03 : 0);
  return { power, fuel, temp: t.cooling === 'big' ? -0.1 : 0, air: t.airtank === 'alu' ? 1.4 : 1, dmg: t.frame && t.frame !== 'std' ? 0.85 : 1 };
}
export const HP = { e450: 750, e550: 900, e650: 1050 };
export function summary(t) {
  const p = perf(t);
  return { hp: Math.round((HP[t.engine] || 750) * p.power), gears: t.gbx === 'g14' ? 14 : 12, axle: /^us/.test(t.cabStyle) ? '6×4 雙後軸' : '4×2 單後軸', susp: t.suspension === 'air' ? '氣壓懸吊' : '鋼板彈簧', brake: t.brakes === 'ceramic' ? '陶瓷碟煞' : '鼓式煞車', fuel: Math.round((p.fuel - 1) * 100) };
}
