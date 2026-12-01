// v46 改裝對應：改裝設定（cfg）→ 要顯示哪些立體改裝件、材質怎麼換、烤漆畫布怎麼畫
import * as THREE from 'three';

// 改裝件群組名（kits.glb 裡的「車型__群組__材質」）→ 這個設定要不要顯示
export const KIT_ON = {
  lightbar: (c) => c.lightbar === 'on', bull: (c) => c.bumper === 'bull', stacks: (c) => c.stacks === 'on', visor: (c) => c.visor === 'on', spoiler: (c) => c.spoiler === 'on',
  skirts: (c) => c.skirts === 'on', sidelights: (c) => c.sidelights && c.sidelights !== 'off', toy: (c) => c.cabacc === 'toy', charm: (c) => c.cabacc === 'charm', curtain: (c) => c.cabacc === 'curtain',
};
// 跟著駕駛室點頭的（其餘裝在底盤上）
export const KIT_ON_CAB = new Set(['lightbar', 'visor', 'spoiler', 'toy', 'charm', 'curtain']);
export const SIDE_COLORS = { amber: 0xffa020, white: 0xf2f6ff, blue: 0x3aa0ff };
export const AMBIENT_COLORS = { blue: 0x2f8cff, pink: 0xff4fc8, gold: 0xffb43a };

// 輪框：沿用模型的立體輪框，只換表面
export function rimMaterial(cfg, base) {
  if (cfg.c_rims) return new THREE.MeshPhysicalMaterial({ color: cfg.c_rims, metalness: cfg.rims === 'chrome' || cfg.rims === 'gold' ? 1 : 0.55, roughness: cfg.rims === 'chrome' ? 0.06 : 0.26, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.2 });
  if (cfg.rims === 'chrome') return new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06, envMapIntensity: 1.4 });
  if (cfg.rims === 'gold') return new THREE.MeshPhysicalMaterial({ color: 0xffc24a, metalness: 1, roughness: 0.16, envMapIntensity: 1.3 });
  if (cfg.rims === 'color') return new THREE.MeshPhysicalMaterial({ color: base, metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  return null;
}
// 烤漆畫布（v63 分三格）：左側、右側（底色、彩繪、貼紙、自訂貼圖；右側車頭在右邊）、車頭車頂車尾（底色、彩繪）
export function paintAtlas(ctx, w, h, { fill, pattern, artwork }) {
  for (const side of [0, 1, 2]) {
    ctx.save(); ctx.beginPath(); ctx.rect(side * w / 3, 0, w / 3, h); ctx.clip(); ctx.translate(side * w / 3, 0);
    fill(ctx, w / 3, h); pattern(ctx, w / 3, h); if (side < 2) artwork(ctx, w / 3, h, side === 1);
    ctx.restore();
  }
}
