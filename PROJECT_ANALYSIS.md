# TRUCK GARAGE X｜專案分析（v58 → v59）

> 2026-11-30 整理。升級前備份：分支 `backup-v58`、標籤 `backup-v58-tag`（GitHub 上都有）。
> 還原方法：`git checkout backup-v58`（只看）；真的要退回就 `git revert` 之後的版本。

## 1. 目前架構
- 純網頁、不用安裝、不用打包：`index.html` → `style.css`＋`titlex.css` → `game.js`（ES 模組）→ `js/*.js`。
- 主循環：`loop()` → 固定步長物理 `drive()`（120 次／秒）→ `frame()`（燈光、車流、鏡頭、HUD、後製、後照鏡）。
- 狀態：`S`（這次遊玩的狀態）、`save`（存檔）、`draft`（改裝廠試裝中的設定）。
- 模式：`S.mode`＝`title`（主選單）／`drive`（開車）／`garage`（改裝廠）。

## 2、3. 現有功能與所在檔案
| 功能 | 檔案 |
|---|---|
| 主選單、暫停、設定、存檔、成就、生涯、財務、說明 | game.js `renderMenu()`、index.html |
| 玩家進度、金錢、帳本、貸款 | game.js `loadSave()` `money()` |
| 車輛物理、變速箱、煞車、氣壓、翻車、折刀、拖車倒車輔助 | game.js `drive()` |
| 鏡頭 7 種、後照鏡 | game.js `updateCamera()` `renderMirrors()` |
| 儀表板、小地圖、世界地圖、導航 | js/hud.js、js/roadnet.js |
| 改裝廠、烤漆、噴漆工坊、收藏車庫 | game.js `renderGarage()`、js/truck.js、js/truckParts.js、js/truckCustomization.js |
| 車輛模型、材質、駕駛室小物 | js/modelLoader.js、js/truckMaterials.js、js/cabDetail.js |
| 貨運任務、評分、合約 | game.js `newMission()` `checkMission()` `renderJobBoard()` |
| 車隊、司機、倉庫、即時調度 | game.js `updateDispatchFleet()`、js/traffic.js |
| 市區、國道、高架、隧道、港口、林場、休息站、加油站、收費站 | js/world.js、js/highway.js、js/elevated.js、js/scenery.js |
| 地表、草、樹、濕路面反射 | js/terrain.js、js/grass.js、js/trees.js、js/wetroad.js |
| 天空、雲、日夜、雨雪霧、雷 | js/env.js |
| 畫質、陰影、後製、霧氣 | js/graphics.js |
| 音效、配樂 | js/audio.js、sounds/、public/assets/audio/ |
| 2.5D 橫向模式 | side.html、js/side*.js |

操作：鍵盤、滑鼠、觸控（搖桿、踏板、兩指縮放）。沒有帳號系統，玩家資料存在這台裝置。

## 4. 引擎與技術
Three.js 0.170（jsDelivr CDN importmap）、WebGL2、GLB（含 Draco）、PBR 貼圖、HDRI、EffectComposer（GTAO、Bloom、暗角、景深）。物理是自己寫的。
存檔：localStorage `truckGarage_save_v1`（另有 `_slot1～3` 手動存檔位）。`loadSave()` 逐欄檢查，缺的欄位補預設值；`migrateSave()` 依版本轉換。沒有用 IndexedDB。

## 5. 車輛模型
- 車頭：GLB（vinish.dev CC BY 4.0，歐式 6 萬面、美式 6.6 萬面），輪子、方向盤是獨立節點；車身與底盤在同一個 `Body`（依材質分開）。
- 改裝件：`kits.glb`（自製）；拖車：`semi-trailer.glb`（自製）。
- 缺點：引擎只有 88 面的簡單方塊、沒有管線；底盤不能單獨看、不能點。**v59 的重點就是這裡。**

## 6. 問題
1. `game.js` 23 萬字，太大（新功能一律另開模組，不再往裡面塞）。
2. 底盤、引擎沒有可以檢視的結構。
3. 改裝分類太散，缺水箱護罩、渦輪、進排氣、冷卻、車架、儲氣筒、尾燈、工作燈、輪胎規格、後輪配置。
4. 主選單在戶外、沒有車輛資料。
5. 改裝廠鏡頭只能左右轉，不能從下面看。

## 7. 保留（不動）
物理手感、任務、車隊、經濟、存檔鍵名、成就、路網、2.5D 模式、手機操作、低畫質路線。

## 8. 必須升級
主選單、3D 展示、底盤與引擎結構、改裝分類與新零件、檢視模式。

## 9. 升級後架構（新增的模組）
| 檔案 | 用途 |
|---|---|
| js/mechanics.js | 底盤、引擎、管線的 3D 模型（依改裝設定變化）與每個零件的名稱、功能、規格 |
| js/inspector.js | 透視檢修：圖層、點零件、亮起來、單獨看、隱藏、升降機、零件資料卡 |
| js/partsCatalog.js | 新改裝分類與規格數字（動力、油耗、重量） |
| titlex.css | 新主選單與檢修介面樣式 |

## 10. 風險與對策
| 風險 | 對策 |
|---|---|
| 舊存檔讀不到 | 鍵名不變；新欄位都有預設值；`ITEM_KEYS` 加新分類，不刪舊的 |
| 換燈數量讓所有材質重編譯（會卡） | 展示間燈光只改顏色亮度，不加減盞數 |
| 機械模型拖慢開車 | 只在改裝廠檢修時才建，離開就釋放 |
| GitHub Pages 子路徑 `/Truck-Garage-Game/` | 一律相對路徑 |
| 手機變慢 | 主選單與檢修在 LOW 不開反射與後製 |
