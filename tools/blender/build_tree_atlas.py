# 樹木遠景立牌圖集：把 build_environment.py（trees）算出的 imp_*.png 拼成一張（10 種 × 前／側兩面，每格 256×512），透明處補葉色避免白邊
# 用法：py -3 tools/blender/build_tree_atlas.py <imp 資料夾> <輸出 webp>
import sys, json
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
META = {'plane': (14.125, 28.25, 15.8, 6.92), 'banyan': (15.175, 30.35, 10.42, 7.44), 'lime': (11.646, 23.293, 15.19, 5.71), 'beech': (10.488, 20.976, 13.18, 5.14), 'palm': (8.645, 17.289, 16.95, 3.54), 'banana': (4.825, 9.65, 4.35, 2.37), 'fern': (6.031, 12.062, 5.58, 2.96), 'spruce': (9.893, 19.785, 19.19, 4.85), 'pine': (12.456, 24.911, 17.86, 6.11), 'bush': (2.35, 4.7, 1.45, 1.15)}
TW, TH = 256, 512; A = np.zeros((TH * 2, TW * len(META), 4), np.float32)
for i, (n, (w, big, hh, rr)) in enumerate(META.items()):
    for k in (0, 1):
        im = Image.open(f'{src}/imp_{n}_{k}.png').convert('RGBA'); s = im.height / big; cx = im.width / 2; hw = rr * 1.02 * s
        im = im.crop((round(cx - hw), round(im.height - 1.02 * hh * s), round(cx + hw), im.height)).resize((TW, TH), Image.LANCZOS); a = np.asarray(im, np.float32) / 255
        rgb, al = a[..., :3].copy(), a[..., 3]; m = al > 0.3; mean = rgb[m].mean(0); fill = rgb.copy(); fill[~m] = 0; wt = m.astype(np.float32)
        for _ in range(40):   # 顏色往外擴
            if (wt > 0).all(): break
            acc = np.zeros_like(fill); ww = np.zeros_like(wt)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): acc += np.roll(fill * wt[..., None], (dy, dx), (0, 1)); ww += np.roll(wt, (dy, dx), (0, 1))
            new = (wt == 0) & (ww > 0); fill[new] = acc[new] / ww[new][:, None]; wt[new] = 1
        fill[wt == 0] = mean; A[k * TH:(k + 1) * TH, i * TW:(i + 1) * TW, :3] = fill; A[k * TH:(k + 1) * TH, i * TW:(i + 1) * TW, 3] = np.clip(al * 1.35, 0, 1)
Image.fromarray((A * 255).astype(np.uint8)).save(out, quality=86, exact=True, alpha_quality=95); import os; print(out, os.path.getsize(out) // 1024, 'KB', A.shape)
