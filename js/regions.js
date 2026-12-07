// XC卡車改裝：台灣路網區域資料（模組化：之後每做好一個區域，就把 open 改成 true、填上 scene 載入函式）
// 經緯度是真實位置（世界地圖的台灣小圖用），遊戲裡目前開放的是「台中示範區」（js/world.js＋js/highway.js 的地圖）
export const TAIWAN_OUTLINE = [
  [121.53, 25.30], [121.75, 25.18], [121.93, 25.03], [121.85, 24.85], [121.86, 24.60], [121.74, 24.30], [121.63, 24.00],
  [121.50, 23.50], [121.37, 23.10], [121.15, 22.75], [120.95, 22.45], [120.85, 22.20], [120.83, 21.90], [120.72, 21.95],
  [120.62, 22.30], [120.42, 22.48], [120.30, 22.60], [120.17, 22.95], [120.08, 23.20], [120.13, 23.50], [120.22, 23.85],
  [120.42, 24.25], [120.62, 24.55], [120.88, 24.85], [121.03, 25.05], [121.30, 25.15], [121.53, 25.30],
];
// 區域：area 北中南東；open＝目前可以開
// v78：全部縣市都能開（資料在下面的 COUNTIES）
export const REGIONS = [];
// 國道（示意路線，用區域串起來）
export const FREEWAYS = [
  { name: '國道1號', color: '#3a8de0', via: [[121.74, 25.13], [121.56, 25.06], [121.30, 25.00], [120.97, 24.82], [120.70, 24.20], [120.54, 24.07], [120.45, 23.72], [120.45, 23.48], [120.23, 23.00], [120.31, 22.62]] },
  { name: '國道3號', color: '#2bb673', via: [[121.73, 25.10], [121.46, 24.98], [121.25, 24.90], [121.02, 24.75], [120.75, 24.10], [120.66, 23.92], [120.53, 23.70], [120.50, 23.45], [120.32, 22.98], [120.40, 22.60]] },
  { name: '國道5號', color: '#e0a23a', via: [[121.56, 25.03], [121.75, 24.75], [121.80, 24.60]] },
];


// ================= v78：一個縣市一張地圖 =================
// 每個縣市共用同一套路網（路口、送貨點位置一樣），換的是地名、送貨點名字、街景（大都市高樓多、鄉下矮房多）、地標。
// 欄位：id、縣市、簡稱、經度、緯度、地區、街景（metro 大都市／city 城市／town 小城／rural 鄉下）、國道名稱、
//       市中心、港口、工業區、農會所在、山上送貨點（名字、圖示）、西南、北、東、南 四個郊區、商圈（名字、圖示）、小吃（名字、圖示）
const C = (id, name, short, lon, lat, area, style, fw, center, port, ind, farm, mtn, mtnIc, sw, n, e, s, shop, shopIc, snack, snackIc) =>
  ({ id, name, short, lon, lat, area, style, fw, center, port, ind, farm, mtn, mtnIc, sw, n, e, s, shop, shopIc, snack, snackIc });
export const COUNTIES = [
  C('keelung', '基隆市', '基隆', 121.74, 25.13, '北部', 'town', '國道1號', '仁愛區', '基隆港', '大武崙工業區', '七堵區', '暖暖茶園', '🍵', '中正區', '安樂區', '信義區', '七堵區', '廟口夜市', '🏮', '鼎邊趖小吃', '🍜'),
  C('taipei', '台北市', '台北', 121.56, 25.04, '北部', 'metro', '國道1號', '中正區', '社子碼頭', '內湖科技園區', '北投區', '陽明山茶園', '🍵', '萬華區', '士林區', '信義區', '文山區', '西門町', '🛍️', '士林夜市', '🍢'),
  C('newtaipei', '新北市', '新北', 121.46, 25.01, '北部', 'city', '國道3號', '板橋區', '淡水漁人碼頭', '五股工業區', '三芝區', '坪林茶園', '🍵', '樹林區', '淡水區', '汐止區', '新店區', '板橋車站商圈', '🛍️', '淡水老街', '🍡'),
  C('taoyuan', '桃園市', '桃園', 121.30, 24.99, '北部', 'city', '國道1號', '桃園區', '竹圍漁港', '龜山工業區', '大溪區', '拉拉山果園', '🍑', '中壢區', '蘆竹區', '八德區', '龍潭區', '中壢夜市', '🏮', '大溪豆干', '🍢'),
  C('hsinchu', '新竹', '新竹', 120.97, 24.80, '北部', 'town', '國道1號', '東區', '南寮漁港', '新竹科學園區', '新埔鎮', '尖石山區果園', '🍎', '香山區', '竹北市', '竹東鎮', '寶山鄉', '城隍廟商圈', '🏮', '新竹米粉', '🍜'),
  C('miaoli', '苗栗縣', '苗栗', 120.82, 24.56, '北部', 'town', '國道3號', '苗栗市', '通霄漁港', '頭份工業區', '大湖鄉', '南庄山區林場', '🌲', '後龍鎮', '竹南鎮', '公館鄉', '三義鄉', '苗栗市商圈', '🛍️', '公館客家小吃', '🍜'),
  C('taichung', '台中市', '台中', 120.68, 24.15, '中部', 'city', '國道3號', '西區', '台中港', '台中工業區', '和美鎮', '南投林場', '🌲', '大肚區', '豐原區', '太平區', '烏日區', '逢甲商圈', '🧸', '一中冰果室', '🍦'),
  C('changhua', '彰化縣', '彰化', 120.54, 24.08, '中部', 'town', '國道1號', '彰化市', '王功漁港', '彰濱工業區', '溪湖鎮', '八卦山茶園', '🍵', '鹿港鎮', '和美鎮', '芬園鄉', '員林市', '員林商圈', '🛍️', '彰化肉圓', '🥟'),
  C('nantou', '南投縣', '南投', 120.68, 23.91, '中部', 'town', '國道6號', '南投市', '日月潭碼頭', '南崗工業區', '埔里鎮', '清境山區林場', '🌲', '名間鄉', '草屯鎮', '魚池鄉', '竹山鎮', '埔里商圈', '🛍️', '竹山番薯小吃', '🍠'),
  C('yunlin', '雲林縣', '雲林', 120.43, 23.70, '南部', 'rural', '國道1號', '斗六市', '麥寮港', '雲林科技工業區', '西螺鎮', '古坑咖啡園', '☕', '虎尾鎮', '莿桐鄉', '林內鄉', '北港鎮', '斗六商圈', '🛍️', '北港廟口小吃', '🍜'),
  C('chiayi', '嘉義', '嘉義', 120.45, 23.48, '南部', 'town', '國道3號', '西區', '布袋港', '民雄工業區', '太保市', '阿里山茶園', '🍵', '朴子市', '民雄鄉', '竹崎鄉', '水上鄉', '文化路夜市', '🏮', '嘉義雞肉飯', '🍚'),
  C('tainan', '台南市', '台南', 120.21, 22.99, '南部', 'city', '國道1號', '中西區', '安平港', '台南科學園區', '麻豆區', '曾文水庫林場', '🌲', '安南區', '新營區', '新化區', '仁德區', '花園夜市', '🏮', '安平豆花', '🍮'),
  C('kaohsiung', '高雄市', '高雄', 120.31, 22.62, '南部', 'metro', '國道1號', '苓雅區', '高雄港', '臨海工業區', '美濃區', '六龜山區林場', '🌲', '前鎮區', '楠梓區', '鳳山區', '小港區', '六合夜市', '🏮', '旗津海產', '🦐'),
  C('pingtung', '屏東縣', '屏東', 120.49, 22.67, '南部', 'rural', '國道3號', '屏東市', '東港漁港', '屏東加工區', '萬丹鄉', '霧台山區林場', '🌲', '新園鄉', '長治鄉', '內埔鄉', '恆春鎮', '屏東夜市', '🏮', '萬巒豬腳', '🍖'),
  C('yilan', '宜蘭縣', '宜蘭', 121.75, 24.75, '東部', 'town', '國道5號', '宜蘭市', '蘇澳港', '利澤工業區', '三星鄉', '太平山林場', '🌲', '員山鄉', '頭城鎮', '五結鄉', '羅東鎮', '羅東夜市', '🏮', '三星蔥油餅', '🥞'),
  C('hualien', '花蓮縣', '花蓮', 121.60, 23.99, '東部', 'rural', '台9線', '花蓮市', '花蓮港', '和平工業區', '瑞穗鄉', '太魯閣山區林場', '🌲', '吉安鄉', '新城鄉', '壽豐鄉', '鳳林鎮', '東大門夜市', '🏮', '花蓮扁食', '🥟'),
  C('taitung', '台東縣', '台東', 121.15, 22.76, '東部', 'rural', '台9線', '台東市', '富岡漁港', '豐樂工業區', '池上鄉', '鹿野高台茶園', '🍵', '卑南鄉', '鹿野鄉', '成功鎮', '太麻里鄉', '台東觀光夜市', '🏮', '池上便當', '🍱'),
];
export const COUNTY_IDS = COUNTIES.map((c) => c.id);
// 現在在哪個縣市：網址 ?region=xxx（測試用）＞存檔的 region＞台中
export let COUNTY = (() => {
  let id = null;
  try { id = new URLSearchParams(location.search).get('region'); } catch (e) { /* 沒有網址 */ }
  if (!COUNTY_IDS.includes(id)) { try { id = (JSON.parse(localStorage.getItem('truckGarage_save_v1') || 'null') || {}).region; } catch (e) { id = null; } }
  return COUNTIES.find((c) => c.id === id) || COUNTIES.find((c) => c.id === 'taichung');
})();
export let IS_TAICHUNG = COUNTY.id === 'taichung';
// 縣市交界（國道上過了休息站的地方）：往東開過這裡就可以選要去哪個縣市
export const BORDER_S = 236;
export const currentRegion = () => COUNTY;
for (const c of COUNTIES) REGIONS.push({ id: c.id, name: c.short, area: c.area, lon: c.lon, lat: c.lat, open: true, here: c === COUNTY });
// v80：縣市照台灣地理串起來：西部由北往南一條，東部（宜蘭→花蓮→台東）一條；
// 最南的屏東和台東互通（繞過南端），最北的基隆和宜蘭互通。南投在彰化和雲林中間。
const WEST = ['keelung', 'taipei', 'newtaipei', 'taoyuan', 'hsinchu', 'miaoli', 'taichung', 'changhua', 'nantou', 'yunlin', 'chiayi', 'tainan', 'kaohsiung', 'pingtung'], EAST = ['yilan', 'hualien', 'taitung'];
export const NB = {}; // { 縣市: { n: 北邊出口通到哪, s: 南邊出口通到哪 } }
for (const L of [WEST, EAST]) L.forEach((id, i) => { NB[id] = { n: L[i - 1], s: L[i + 1] }; });
NB.keelung.n = 'yilan'; NB.yilan.n = 'keelung'; NB.pingtung.s = 'taitung'; NB.taitung.s = 'pingtung';
const byId = (id) => COUNTIES.find((c) => c.id === id);
export let NORTH_OF = byId(NB[COUNTY.id].n), SOUTH_OF = byId(NB[COUNTY.id].s);
// v81：遊戲中直接換縣市（不重新載入網頁）
export function setCounty(id) {
  const c = byId(id); if (!c) return false;
  COUNTY = c; IS_TAICHUNG = c.id === 'taichung'; NORTH_OF = byId(NB[c.id].n); SOUTH_OF = byId(NB[c.id].s);
  for (const r of REGIONS) r.here = r.id === c.id;
  return true;
}
// 出地圖的路：北邊走 x=-240 那條、南邊走 x=240 那條（其他路的盡頭是老房子擋住）
export const EXIT_N = -240, EXIT_S = 240, EXIT_Z = 446;
// v82：跨縣市送貨：從 a 開到 b 要經過哪些縣市（每一步走北邊 n 還是南邊 s 的出口）
export function countyPath(a, b) {
  if (a === b) return [];
  const prev = { [a]: null }, q = [a];
  while (q.length) {
    const c = q.shift();
    for (const d of ['n', 's']) { const t = NB[c] && NB[c][d]; if (t && !(t in prev)) { prev[t] = { c, d }; if (t === b) q.length = 0; else q.push(t); } }
  }
  if (!(b in prev)) return null;
  const out = []; for (let t = b; prev[t]; t = prev[t].c) out.unshift({ id: t, dir: prev[t].d });
  return out;
}
export const countyById = (id) => COUNTIES.find((c) => c.id === id);
// v84：每個縣市的樣子：terrain 地形（coast 西邊海／harbor 港口加山／hills 丘陵／basin 盆地／mountain 山區／plain 平原稻田／east 東部：西邊高山、東南邊海）、
// trees 路樹（north 榕樹類／south 椰子樹／betel 檳榔椰子＋香蕉）、build 房子（tall 高樓多／brick 紅磚老街／low 矮房子／null 照原本 style）、mark 地標
export const LOOK = {
  keelung: { terrain: 'harbor', trees: 'north', build: null, mark: 'cranes', tint: 0xe8f2e8 },
  taipei: { terrain: 'basin', trees: 'north', build: 'tall', mark: null, tint: 0xeef5e6 },
  newtaipei: { terrain: 'harbor', trees: 'north', build: 'tall', mark: 'bridge', tint: 0xeef5e6 },
  taoyuan: { terrain: 'coast', trees: 'north', build: null, mark: 'airport', tint: 0xf2f5e6 },
  hsinchu: { terrain: 'hills', trees: 'north', build: null, mark: 'science', tint: 0xf2f2e2 },
  miaoli: { terrain: 'hills', trees: 'north', build: 'low', mark: 'arches', tint: 0xe6f2dc },
  taichung: { terrain: 'coast', trees: null, build: null, mark: 'opera', tint: 0xffffff },
  changhua: { terrain: 'plain', trees: 'south', build: 'low', mark: 'buddha', tint: 0xf5f2dc },
  nantou: { terrain: 'mountain', trees: 'north', build: 'low', mark: 'lake', tint: 0xdcefd6 },
  yunlin: { terrain: 'plain', trees: 'south', build: 'low', mark: 'temple', tint: 0xf8f0d4 },
  chiayi: { terrain: 'plain', trees: 'south', build: 'brick', mark: 'train', tint: 0xf8f0d4 },
  tainan: { terrain: 'coast', trees: 'south', build: 'brick', mark: 'fort', tint: 0xfbefd0 },
  kaohsiung: { terrain: 'coast', trees: 'south', build: 'tall', mark: null, tint: 0xfbefd0 },
  pingtung: { terrain: 'coast', trees: 'betel', build: 'low', mark: 'lighthouse', tint: 0xfdeccc },
  yilan: { terrain: 'east', trees: 'north', build: 'low', mark: 'island', tint: 0xdcf0dc },
  hualien: { terrain: 'east', trees: 'north', build: 'low', mark: 'gorge', tint: 0xe2f0dc },
  taitung: { terrain: 'east', trees: 'south', build: 'low', mark: 'balloons', tint: 0xf2efd6 },
};
export const look = () => LOOK[COUNTY.id] || LOOK.taichung;
// 海在哪一邊：'w' 西邊、'e' 東南邊、null 沒有海
export const seaSide = () => { const t = look().terrain; return t === 'basin' || t === 'mountain' ? null : t === 'east' ? 'e' : 'w'; };
