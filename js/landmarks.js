// v84：每個縣市一個看得到的地標（放在城外，開車時遠遠看得到；台北 101、高雄 85 在 world.js）
import * as THREE from 'three';

const NAMES = {
  cranes: ['基隆港貨櫃吊車', '🏗️'], bridge: ['淡江大橋', '🌉'], airport: ['桃園機場', '✈️'], science: ['竹科園區', '🏢'],
  arches: ['龍騰斷橋', '🧱'], opera: ['台中歌劇院', '🎭'], buddha: ['八卦山大佛', '🧘'], lake: ['日月潭', '🏞️'],
  temple: ['北港朝天宮', '🏮'], train: ['阿里山小火車', '🚂'], fort: ['赤崁樓', '🏯'], lighthouse: ['鵝鑾鼻燈塔', '🗼'],
  island: ['龜山島', '🏝️'], gorge: ['太魯閣', '⛰️'], balloons: ['鹿野熱氣球', '🎈'],
};

// mk：{ root, stdMat, mesh(geo, mat, x, y, z, parent, opts), night(mat, on), th(x,z) 地形高度 }
export function buildLandmark(mark, mk) {
  if (!mark || !NAMES[mark]) return null;
  const { root, stdMat, night, th } = mk;
  const g = new THREE.Group(); root.add(g);
  const M = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const C = (c, r = 0.7, m = 0) => stdMat({ color: c, roughness: r, metalness: m });
  const lit = (c, on = 2) => { const m = stdMat({ color: 0x222222, emissive: c, emissiveIntensity: 0, roughness: 0.5 }); night(m, on); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
  // 台灣廟宇／中式屋頂：紅牆＋翹起的屋頂
  const roof = (x, y, z, w, d, mat) => { const r = M(cyl(0.01, 1, 1, 4), mat, x, y, z, Math.PI / 4); r.scale.set(w * 0.75, d, w * 0.75); return r; };
  let x = 80, z = -640;
  const at = (px, pz) => { x = px; z = pz; return th(px, pz); };

  if (mark === 'cranes') { // 西邊海岸的貨櫃吊車三台
    const red = C(0xc0392b, 0.6, 0.3), y0 = 0;
    for (const cz of [-300, -250, -200]) {
      for (const lx of [-462, -478]) for (const dz of [-6, 6]) M(box(1.4, 34, 1.4), red, lx, y0 + 17, cz + dz);
      M(box(22, 3, 14), red, -470, y0 + 35, cz); M(box(62, 2.4, 3), red, -490, y0 + 38, cz); M(box(4, 3, 4), C(0xeeeeee), -470, y0 + 38.5, cz);
    }
    x = -470; z = -250;
  } else if (mark === 'bridge') { // 白色斜張橋跨在海上
    const w = C(0xf2f2f2, 0.5), cable = C(0xdddddd, 0.4, 0.5); const bz = -360;
    M(box(320, 2, 18), C(0x9a9a9a, 0.8), -640, 14, bz);
    for (const px of [-500, -780]) { M(box(4, 14, 4), w, px, 7, bz - 6); M(box(4, 14, 4), w, px, 7, bz + 6); }
    M(box(5, 95, 5), w, -640, 47, bz);
    for (let i = 1; i <= 8; i++) for (const s of [-1, 1]) {
      const ex = -640 + s * i * 17, len = Math.hypot(i * 17, 95 - 16 - i * 2), c = M(cyl(0.18, 0.18, len, 4), cable, (-640 + ex) / 2, (95 - i * 2 + 16) / 2, bz);
      c.rotation.z = Math.atan2(i * 17 * s, 95 - 16 - i * 2);
    }
    x = -640; z = bz;
  } else if (mark === 'airport') { // 塔台＋跑道＋飛機
    at(60, -650); let y = -1e9; for (let i = -5; i <= 5; i++) for (const dz of [-15, 0, 15]) y = Math.max(y, th(60 + i * 22, -700 + dz), th(160, -650)); // 跑道墊到最高點，不會被山坡埋掉
    M(box(220, 3, 30), C(0x3c3f44, 0.9), 60, y - 1.3, -700); for (let i = -5; i <= 5; i++) M(box(12, 0.35, 1.2), C(0xffffff), 60 + i * 18, y + 0.25, -700);
    M(cyl(3, 4, 40), C(0xd9d9d9), 160, y + 20, -650); M(cyl(7, 4.5, 7, 8), stdMat({ color: 0x2b4a5c, roughness: 0.1, metalness: 0.6 }), 160, y + 43, -650); M(cyl(7.5, 7.5, 1, 8), C(0xeeeeee), 160, y + 47, -650);
    const pw = C(0xf5f5f5, 0.4, 0.2), px = 40, py = y + 4, pz = -700;
    M(cyl(2.2, 2.2, 36, 12), pw, px, py, pz).rotation.z = Math.PI / 2; M(box(8, 0.6, 40), pw, px + 2, py - 0.5, pz);
    M(box(5, 8, 0.6), C(0x2e86c1), px - 16, py + 4, pz); M(box(4, 0.5, 12), pw, px - 16, py + 1, pz);
    x = 100; z = -680;
  } else if (mark === 'science') { // 三棟玻璃科技廠辦
    const y = at(80, -640), gl = stdMat({ color: 0x6fa8c7, roughness: 0.08, metalness: 0.8 });
    [[60, -620, 40], [100, -640, 55], [80, -680, 32]].forEach(([bx, bz, h]) => { M(box(22, h, 22), gl, bx, y + h / 2, bz); M(box(23, 1, 23), lit(0x8fd3ff, 1.4), bx, y + h + 0.5, bz); });
  } else if (mark === 'arches') { // 紅磚拱橋（斷橋）
    const y = at(80, -640), brick = C(0xa34a32, 0.95);
    for (let i = 0; i < 6; i++) { if (i === 3) continue; const ax = 20 + i * 24; M(box(6, 26, 8), brick, ax, y + 13, -640); if (i < 5 && i !== 2) { const a = M(new THREE.TorusGeometry(9, 2.6, 6, 12, Math.PI), brick, ax + 12, y + 20, -640); a.scale.z = 1.4; } }
    M(box(70, 3, 8), brick, 44, y + 30, -640);
  } else if (mark === 'opera') { // 白色彎曲的歌劇院
    const y = at(80, -640), w = C(0xf4f4f0, 0.5);
    M(box(70, 26, 40), w, 80, y + 13, -640);
    for (let i = -2; i <= 2; i++) { const t = M(new THREE.TorusGeometry(7, 2.4, 8, 16, Math.PI), lit(0xffd27a, 1.2), 80 + i * 14, y + 12, -619.5); t.scale.set(1, 1.4, 0.6); }
  } else if (mark === 'buddha') { // 坐著的大佛
    const y = at(80, -640), bz = C(0x5b4a3a, 0.6, 0.3);
    M(cyl(18, 20, 6, 24), C(0x9e9e9e, 0.9), 80, y + 3, -640);
    const body = M(new THREE.SphereGeometry(14, 20, 16), bz, 80, y + 18, -640); body.scale.set(1.3, 1, 1);
    M(new THREE.SphereGeometry(9, 20, 16), bz, 80, y + 34, -640); M(new THREE.SphereGeometry(7.5, 16, 12), bz, 80, y + 46, -640);
  } else if (mark === 'lake') { // 日月潭湖面＋慈恩塔
    const wat = stdMat({ color: 0x2c7a8f, roughness: 0.1, metalness: 0.1 });
    const lake = M(new THREE.CircleGeometry(130, 48), wat, 660, -1.2, 330); lake.rotation.x = -Math.PI / 2; lake.castShadow = false;
    const y = at(820, 260), red = C(0xc0392b, 0.7), wall = C(0xf1e3c0, 0.8);
    for (let i = 0; i < 6; i++) { const s = 7 - i * 0.8; M(box(s, 5, s), wall, 820, y + 2.5 + i * 6, 260); roof(820, y + 5.8 + i * 6, 260, s + 3, 2.2, red); }
    x = 660; z = 330;
  } else if (mark === 'temple') { // 紅色廟宇
    const y = at(80, -640), red = C(0xb22222, 0.7), gold = C(0xd4a017, 0.5, 0.4), wall = C(0xc0392b, 0.8);
    M(box(40, 12, 24), wall, 80, y + 6, -640); roof(80, y + 15, -640, 46, 9, gold);
    M(box(24, 10, 18), wall, 80, y + 17, -640); roof(80, y + 25, -640, 30, 8, red);
    for (const s of [-1, 1]) { M(box(8, 22, 8), wall, 80 + s * 28, y + 11, -632); roof(80 + s * 28, y + 25, -632, 12, 6, gold); }
  } else if (mark === 'train') { // 森林小火車
    const y = at(80, -640), red = C(0xb22222, 0.6), blk = C(0x222222, 0.8);
    M(box(120, 0.4, 3), C(0x5d4037, 0.9), 80, y + 0.2, -640);
    for (let i = 0; i < 4; i++) { const cx = 40 + i * 14; M(box(12, 4.5, 3.4), i === 0 ? blk : red, cx, y + 3, -640); M(box(12.4, 0.5, 3.8), C(0x333333), cx, y + 5.4, -640); if (i === 0) M(cyl(0.7, 0.7, 3), blk, cx + 4, y + 6.5, -640); }
  } else if (mark === 'fort') { // 紅牆兩層樓閣
    const y = at(80, -640), red = C(0xb03a2e, 0.85), roofM = C(0x4e3b31, 0.7), base = C(0x8d8d8d, 0.9);
    M(box(44, 6, 28), base, 80, y + 3, -640);
    for (const s of [-1, 1]) { const bx = 80 + s * 11; M(box(16, 10, 16), red, bx, y + 11, -640); roof(bx, y + 18, -640, 22, 5, roofM); M(box(10, 6, 10), red, bx, y + 22.5, -640); roof(bx, y + 27.5, -640, 16, 5, roofM); }
  } else if (mark === 'lighthouse') { // 海邊白色燈塔（晚上會亮）
    const w = C(0xffffff, 0.5);
    M(cyl(3.2, 4.5, 26, 16), w, -466, 13, 340); M(cyl(3, 3, 4, 12), lit(0xfff2b0, 3), -466, 28, 340); M(new THREE.ConeGeometry(3.6, 3, 12), C(0x222222), -466, 31.5, 340);
    x = -466; z = 340;
  } else if (mark === 'island') { // 海上的龜山島
    const rock = C(0x4f6b3a, 0.95);
    const hd = M(new THREE.SphereGeometry(60, 24, 16), rock, 980, -8, 560); hd.scale.set(1.6, 0.55, 1);
    const top = M(new THREE.SphereGeometry(22, 16, 12), rock, 900, 12, 560); top.scale.set(1, 1.6, 1);
    x = 960; z = 560;
  } else if (mark === 'gorge') { // 峽谷：兩邊灰色峭壁、中間溪水、上面紅色拱橋
    const y = at(80, -650), red = C(0xc0392b, 0.6), wat = stdMat({ color: 0x5fa8a0, roughness: 0.15, metalness: 0.1 });
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const h = 40 + ((k * 37 + (s > 0 ? 11 : 0)) % 25); const b = M(box(16 + (k % 3) * 5, h, 20), C([0x8a8a86, 0x9a968e, 0x7c7b77][k % 3], 0.95), 80 + s * (20 + (k % 2) * 4), y + h / 2 - 4, -710 + k * 20, (k % 3 - 1) * 0.12); b.castShadow = true; }
    const river = M(box(18, 0.4, 150), wat, 80, y + 0.3, -650); river.castShadow = false;
    M(box(30, 1.6, 6), red, 80, y + 34, -650); const a = M(new THREE.TorusGeometry(13, 1.2, 6, 16, Math.PI), red, 80, y + 20, -650); a.scale.y = 1.05;
    x = 80; z = -650;
  } else if (mark === 'balloons') { // 天上飄的熱氣球
    const cols = [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0x9b59b6, 0xe67e22];
    cols.forEach((c, i) => {
      const bx = -40 + i * 45, bz = -600 - (i % 2) * 70, by = 70 + (i * 37) % 60;
      const b = M(new THREE.SphereGeometry(9, 16, 12), C(c, 0.6), bx, by, bz); b.scale.y = 1.25;
      M(box(3, 2.5, 3), C(0x8d6e63), bx, by - 15, bz);
    });
    x = 80; z = -630;
  }
  const clear = { balloons: 0, island: 0, cranes: 0, bridge: 0, lighthouse: 12, lake: 140, airport: 120 }[mark] ?? 70; // 這個半徑內不長樹
  return { x, z, clear, name: NAMES[mark][0], emoji: NAMES[mark][1] };
}
