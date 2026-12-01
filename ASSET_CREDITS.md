# 素材來源與授權（ASSET_CREDITS）

XC卡車改裝 只使用免費、可商用、授權清楚的素材。CC BY 的素材依規定標示作者。

## 3D 模型
| 檔案 | 來源 | 作者 | 授權 |
|---|---|---|---|
| public/assets/trucks/tractor-unit.glb | https://vinish.dev/free-3d-models/trucks | vinish.dev | **CC BY 4.0** — "Tractor Unit" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 |
| public/assets/trucks/long-nose-truck.glb | https://vinish.dev/free-3d-models/trucks | vinish.dev | **CC BY 4.0** — "Long-Nose Truck" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 |
| public/assets/trucks/tractor-unit.draco.glb、.lite.glb | 上面 Tractor Unit 修改：烘接觸陰影（頂點 AO）、Draco 壓縮；lite 另外減面到 40% | vinish.dev（修改：XC卡車改裝） | **CC BY 4.0** |
| public/assets/trucks/long-nose-truck.draco.glb、.lite.glb | 上面 Long-Nose Truck 修改：同上 | vinish.dev（修改：XC卡車改裝） | **CC BY 4.0** |
| public/assets/trucks/kits.glb（立體改裝件） | 自己用 Blender 建模（tools/blender/build_trailer_kits.py） | XC卡車改裝 | 原創 |
| public/assets/trailers/semi-trailer.glb（半拖車） | 自己用 Blender 建模（同上）；輪子在遊戲裡用 Tractor Unit 的輪子（CC BY 4.0，vinish.dev） | XC卡車改裝 | 原創 |
| models/cars/*.glb（路上的小客車、計程車、貨車等 13 台） | https://kenney.nl/assets/car-kit | Kenney | CC0（models/cars/License_Kenney.txt） |
| models/props/*.glb（改裝廠道具） | https://polyhaven.com/models | Poly Haven | CC0 |
| models/truck/truck.glb、assets/side/blender/* | 自己用 Blender 指令建模（tools/blender/build_truck.py） | XC卡車改裝 | 原創 |

### 場景模型（v47）
處理程式 tools/blender/build_environment.py、build_tree_atlas.py。下面沒特別寫的都是 **"模型名" by vinish.dev（https://vinish.dev/free-3d-models/），CC BY 4.0；修改：去掉基地與路邊車、合併材質、減面、Draco 壓縮**。

| 檔案 | 用到的 vinish.dev 模型（分類／模型名） | 自己用 Blender 建的（原創） |
|---|---|---|
| public/assets/buildings/city.glb | apartment-buildings：Balcony Apartment Building、Concrete Tower Block、Corner Apartments with Shops、Gallery-Access Apartments、Modern Apartment Building；office-buildings：Brick Office Block、Glass Office Block、Concrete Fin Office、Terraced Office | 台灣透天厝 4 種（鐵窗、招牌、騎樓、水塔、鐵皮加蓋）、便利商店 |
| public/assets/buildings/industry.glb | factories-and-warehouses：Warehouse with Loading Docks、Cold Storage Warehouse、Small Workshop、Sawtooth Roof Factory、Process Plant with Tanks、Steel Frame Shed；cranes-and-lifts：Rubber-Tyred Gantry Crane、Self-Erecting Tower Crane；cargo-ships-and-tankers：Large Container Ship；warehouse：Counterbalance Forklift、Loading Dock Door、Shrink-Wrapped Pallet；farm-buildings：Grain Bin、Polytunnel | 20／40 呎貨櫃、岸邊橋式起重機、物流倉庫 3 種 |
| public/assets/environment/street.glb | street-lamps：Cobra Head Street Light；highway-kit：Twin-Arm Highway Light、Median Barrier Glare Screen、Highway Noise Wall、Overhead Sign Gantry；power-lines-and-substations：Concrete Utility Pole、Lattice Transmission Tower；bus-stops-and-shelters：Bus Shelter with Light Box；gas-station：Fuel Dispenser、Price Sign Pylon、Air and Water Machine；traffic-lights-and-barriers：Jersey Barrier、Highway Crash Cushion、Traffic Cone Set、Road Barricade、Water-Filled Barrier | 台灣橫式紅綠燈、加油站雨遮 |
| public/assets/environment/trees.glb、tree_atlas.webp | broadleaf-trees：Plane Tree、Spreading Oak、Lime Tree、Beech Tree；palms：Royal Palm、Banana Plant、Tree Fern；conifers：Norway Spruce、Scots Pine；bushes-and-hedges：Hydrangea Bush | （遠景立牌圖是用上面模型算圖） |
| 國道 W 型護欄（js/highway.js） | | 程式建立斷面（原創） |

授權全文：CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ ；CC0 https://creativecommons.org/publicdomain/zero/1.0/

## 材質（PBR 貼圖：顏色、法線、粗糙度、環境遮蔽）
| 檔案 | 來源 | 授權 |
|---|---|---|
| public/assets/roads/Road012A/* | ambientCG — Road012A（https://ambientcg.com/view?id=Road012A） | CC0 |
| public/assets/roads/Asphalt026C/* | ambientCG — Asphalt026C（https://ambientcg.com/view?id=Asphalt026C） | CC0 |
| public/assets/textures/Concrete047A/* | ambientCG — Concrete047A（https://ambientcg.com/view?id=Concrete047A） | CC0 |
| public/assets/roads/Concrete034/*、PavingStones136/*（水泥場地、人行道） | ambientCG（https://ambientcg.com/view?id=Concrete034 、?id=PavingStones136） | CC0 |
| public/assets/buildings/Tiles133A、Tiles139、PaintedPlaster017、CorrugatedSteel005（外牆磁磚、粉刷、鐵皮） | ambientCG（https://ambientcg.com/view?id=名稱） | CC0 |
| public/assets/environment/Grass007、Ground037、Ground068、Rock030（草地、泥草、林地、岩石） | ambientCG（https://ambientcg.com/view?id=名稱） | CC0 |
| textures/*.jpg（柏油、人行道、紅磚、草地） | Poly Haven（textures/LICENSE_PolyHaven.txt） | CC0 |

## HDRI 天空（環境光與反射）
| 檔案 | 來源 | 授權 |
|---|---|---|
| textures/sky_partly_cloudy_1k.hdr | Poly Haven | CC0 |
| public/assets/hdri/qwantani_dusk_2_puresky_1k.hdr（黃昏、日出） | https://polyhaven.com/a/qwantani_dusk_2_puresky | CC0 |
| public/assets/hdri/dikhololo_night_1k.hdr（晚上） | https://polyhaven.com/a/dikhololo_night | CC0 |
| public/assets/hdri/kloofendal_overcast_puresky_1k.hdr（陰天、雨天） | https://polyhaven.com/a/kloofendal_overcast_puresky | CC0 |

## 聲音
見 sounds/LICENSE_Pixabay.txt（Pixabay 授權：免費商用、不用標示作者；這裡還是列出來源）。

## 遊戲裡的標示
遊戲「⚙️ 設定 → 🎓 說明」最下面也列出 CC BY 素材的作者（CC BY 4.0 規定要標示）。

## 車身文字字體（v64）
- 從 jsDelivr 的 Fontsource 載入，沒有放在專案裡：Noto Sans TC、Noto Serif TC、LXGW WenKai TC、Huninn、Iansui、Yuji Boku、Dela Gothic One、Rampart One、DotGothic16、Racing Sans One、Black Ops One、Bungee、Orbitron、Pacifico、Monoton、Creepster、Press Start 2P（SIL Open Font License 1.1）、Permanent Marker（Apache License 2.0）

## 連線（v68）
- PeerJS 1.5.5（MIT），從 jsDelivr 載入；配對用 PeerJS 公開伺服器
