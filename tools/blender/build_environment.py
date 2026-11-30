# v47 場景素材：把 vinish.dev（CC BY 4.0）的模型整理成遊戲用的包，並自己建台灣透天厝、貨櫃、橋式起重機、橫式紅綠燈、物流倉庫、加油站雨遮
# 用法：blender -b --factory-startup --python tools/blender/build_environment.py -- <下載資料夾> <public/assets> <city|industry|street|trees>
# 物件名＝「模型__材質」。沒有貼圖的材質合併成 VC_MATTE／VC_METAL／VC_GLASS／LAMP（顏色寫在頂點色），繪製次數少
import bpy, sys, os, math, random
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT, PACK = a[0], a[1], a[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(47)
G = lambda x, y, z: (x, -z, y)          # 遊戲座標（y 朝上）→ Blender

# ------------------------------------------------------------------ 外部模型
SHARED = {'Roof', 'Concrete', 'Concrete_Dark', 'Slab', 'Galv', 'Galv_Dark', 'Steel', 'Steel_Paint', 'Grey_Steel', 'Tyre', 'Panel_White', 'Panel_Grey', 'Panel_Dark', 'Crane_Yellow',
          'Stone', 'Roof_Metal', 'Asphalt', 'Roof_Dark', 'Paint_Yellow', 'Paint_Red', 'Paint_Blue', 'Paint_Green', 'Beam_Blue', 'Beam_Yellow', 'Rubber', 'Deck_Red', 'Paint_Navy', 'Paint_Grey',
          'Antifouling', 'Stone_Base', 'Render_Plain', 'Pallet_Wood', 'Plastic_Black', 'Canopy', 'Unit', 'Steel_Dark', 'Cabinet_Grey', 'Pole_Dark', 'Backplate', 'Concrete_Pole', 'Paving', 'Porcelain_Grey', 'Cardboard', 'Sandbag', 'Timber'}
LAMPS = {'Lamp', 'Lens_Warm', 'LED_White', 'Light_Panel', 'Screen', 'Amber_Lamp', 'Lamp_Amber', 'Lamp_White'}
GLASSY = {'Glass', 'Lobby_Glass', 'Window', 'Roof_Glass', 'Glass_Dark', 'Car_Glass', 'Film', 'Poly', 'Frosted'}
def drop_names(*n): return set(n)
PLOT = drop_names('Paving', 'Grass', 'Bark', 'Leaves', 'Leaves_Light', 'Hedge', 'Planter', 'Car_White', 'Car_Blue', 'Car_Red', 'Car_Grey', 'Car_Glass', 'Trailer_White', 'Trailer_Grey', 'Cab_Red', 'Cab_Blue', 'Asphalt', 'Rubber', 'Line_White', 'Line_Yellow', 'Timber', 'Solar')
MAIN = ('Facade', 'Curtain', 'Clad', 'Brick_Office', 'Brick_Hall', 'Panel_White')
def base_col(mt):
    b = next((n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mt.node_tree else None
    if not b: return (0.6, 0.6, 0.6, 1), 0.0, 0.6, False, 1.0
    inp = b.inputs['Base Color']; tex = False
    def walk(sock, d=0):
        nonlocal tex
        if d > 6: return
        for l in sock.links:
            if l.from_node.type == 'TEX_IMAGE': tex = True
            for s in l.from_node.inputs: walk(s, d + 1)
    walk(inp); c = tuple(inp.default_value)
    if tex:  # 有貼圖但要換成頂點色：貼圖平均色 × 係數
        f = [1, 1, 1]
        for l in inp.links:
            if l.from_node.type in ('MIX', 'MIX_RGB'):
                for s in l.from_node.inputs:
                    if s.type == 'RGBA' and not s.links and s.enabled: f = list(s.default_value)[:3]
        img = next((n.image for n in mt.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB'), None)
        if img:
            im = img.copy(); im.scale(4, 4); p = list(im.pixels); bpy.data.images.remove(im)
            av = [sum(p[i::4]) / (len(p) // 4) for i in range(3)]
            lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in av]
            c = (lin[0] * f[0], lin[1] * f[1], lin[2] * f[2], 1)
    return c, b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value, tex, b.inputs['Alpha'].default_value
def get_mat(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)
def imp(path, name, drop=(), crop=False, ratio=1.0, center=True, flat=0.0, keep=()):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before]; ms = [o for o in objs if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    for o in ms:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for q in objs:
        if q.type != 'MESH': bpy.data.objects.remove(q)
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; me = o.data
    info = [base_col(m) for m in me.materials]; names = [m.name.split('.')[0] for m in me.materials]
    # 基地、路邊的車和樹拿掉；只留主體外圍 2.5 公尺內
    box = None
    if crop:
        pts = [me.vertices[v].co for p in me.polygons if names[p.material_index].startswith(MAIN) for v in p.vertices]
        box = [min(v[i] for v in pts) - 2.5 for i in (0, 1)] + [max(v[i] for v in pts) + 2.5 for i in (0, 1)]
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); kill = []
    for f in bm.faces:
        n = names[f.material_index]
        if n in drop: kill.append(f); continue
        c = f.calc_center_median()
        if box and not (box[0] < c.x < box[2] and box[1] < c.y < box[3]): kill.append(f); continue
        if flat and max(v.co.z for v in f.verts) < flat and not n.startswith(MAIN): kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(me); bm.free()
    if ratio < 1:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = ratio
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    # 材質歸類
    group = {}
    for i, n in enumerate(names):
        c, mtl, ro, tex, al = info[i]
        if n in keep or (tex and n not in SHARED and n not in GLASSY): g = 'T_' + n
        elif n in LAMPS: g = 'LAMP'
        elif n in GLASSY or al < 0.95: g = 'VC_GLASS'
        elif mtl > 0.4: g = 'VC_METAL'
        else: g = 'VC_MATTE'
        group[i] = g
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for p in me.polygons:
        c = info[p.material_index][0]
        for li in p.loop_indices: col.data[li].color = (c[0], c[1], c[2], 1)
    orig = list(me.materials); gl = sorted(set(group[p.material_index] for p in me.polygons)); mi = [group[p.material_index] for p in me.polygons]
    first = {g: next(orig[i] for i in group if group[i] == g) for g in gl}
    me.materials.clear()
    for g in gl:
        if g.startswith('T_'): m = first[g]; m.name = f'{name}_{g}' ; me.materials.append(m)
        else: me.materials.append(get_mat(g))
    idx = {g: k for k, g in enumerate(gl)}
    for p, g in zip(me.polygons, mi): p.material_index = idx[g]
    # 置中
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    used = [me.vertices[v].co for p in me.polygons for v in p.vertices]
    if center and used:
        cx = (min(v.x for v in used) + max(v.x for v in used)) / 2; cy = (min(v.y for v in used) + max(v.y for v in used)) / 2
        cz = min(v.z for v in used) if flat else 0
        for v in me.vertices: v.co.x -= cx; v.co.y -= cy; v.co.z -= cz
    split(o, name, gl)
def split(o, name, gl):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if len(gl) > 1: bpy.ops.mesh.separate(type='MATERIAL')
    parts = [q for q in bpy.context.selected_objects]
    t = 0; hi = [-1e9] * 3; lo = [1e9] * 3
    for q in parts:
        if not q.data.polygons: bpy.data.objects.remove(q); continue
        m = q.data.materials[q.data.polygons[0].material_index]
        for k in range(len(q.data.materials) - 1, -1, -1):
            if q.data.materials[k] is not m: q.data.materials.pop(index=k)
        mn = m.name.split('_T_')[-1]; mn = 'T_' + mn if '_T_' in m.name else mn
        q.name = q.data.name = f'{name}__{mn}'
        if mn.startswith('T_') and q.data.color_attributes.get('Col'): q.data.color_attributes.remove(q.data.color_attributes['Col'])
        if not mn.startswith('T_'):
            while q.data.uv_layers: q.data.uv_layers.remove(q.data.uv_layers[0])
        t += len(q.data.polygons)
        for v in q.data.vertices:
            for i in range(3): lo[i] = min(lo[i], v.co[i]); hi[i] = max(hi[i], v.co[i])
    print('ASSET', name, 'tris~', t, 'size(x,y,z)', [round(hi[0] - lo[0], 1), round(hi[2] - lo[2], 1), round(hi[1] - lo[1], 1)], 'floor', round(lo[2], 2), gl)

# ------------------------------------------------------------------ 自己建的模型
class B:  # 一個模型：每種材質一份網格；uv 以公尺為單位（照面的方向），顏色寫頂點色
    def __init__(s, name): s.name = name; s.d = {}
    def face(s, mat, pts, col=(1, 1, 1), uv=None):
        v, f, c, u = s.d.setdefault(mat, ([], [], [], [])); n = len(v); v += [G(*p) for p in pts]; f.append(tuple(range(n, n + len(pts)))); c.append(col)
        if uv is None:
            A, Bq, C = (Vector(p) for p in pts[:3]); nn = (Bq - A).cross(C - A); ax = max(range(3), key=lambda i: abs(nn[i]))
            uv = [((p[2], p[1]) if ax == 0 else (p[0], p[2]) if ax == 1 else (p[0], p[1])) for p in pts]
        u.append(uv)
    def box(s, mat, x, y, z, sx, sy, sz, col=(1, 1, 1), skip=''):  # (x,z) 中心、y 底
        x0, x1, y0, y1, z0, z1 = x - sx / 2, x + sx / 2, y, y + sy, z - sz / 2, z + sz / 2
        F = {'t': [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], 'b': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], 'f': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
             'k': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], 'r': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], 'l': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)]}
        for k, p in F.items():
            if k not in skip: s.face(mat, p, col)
    def cyl(s, mat, x, y, z, r, h, n=12, col=(1, 1, 1), r2=None, axis='y', cap=True):
        r2 = r if r2 is None else r2
        def P(a, rr, t): c, q = math.cos(a) * rr, math.sin(a) * rr; return {'y': (x + c, y + t, z + q), 'x': (x + t, y + c, z + q), 'z': (x + c, y + q, z + t)}[axis]
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; q = [P(a0, r, 0), P(a0, r2, h), P(a1, r2, h), P(a1, r, 0)]
            if axis == 'x': q = q[::-1] if False else q
            if axis == 'z': q = q[::-1]
            s.face(mat, q, col, [(i / n, 0), (i / n, h), ((i + 1) / n, h), ((i + 1) / n, 0)])
        if cap:
            top = [P(2 * math.pi * i / n, r2, h) for i in range(n)]; bot = [P(2 * math.pi * i / n, r, 0) for i in range(n)]
            if axis != 'z': top = top[::-1]
            else: bot = bot[::-1]
            s.face(mat, top, col); s.face(mat, bot, col)
    def beam(s, mat, p, q, w, col=(1, 1, 1)):  # 任意方向方管
        p, q = Vector(p), Vector(q); d = (q - p).normalized(); up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0)); r = d.cross(up).normalized() * w / 2; u = r.cross(d).normalized() * w / 2
        c = [r + u, r - u, -r - u, -r + u]
        for i in range(4): A, C = c[i], c[(i + 1) % 4]; s.face(mat, [tuple(p + A), tuple(p + C), tuple(q + C), tuple(q + A)], col)
    def done(s, smooth=()):
        gl = []; t = 0
        for mat, (v, f, c, u) in s.d.items():
            me = bpy.data.meshes.new(f'{s.name}__{mat}'); me.from_pydata(v, [], f); me.materials.append(get_mat(mat))
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); uv = me.uv_layers.new(name='UV') if not mat.startswith(('VC_', 'LAMP')) else None
            for p, cc, uu in zip(me.polygons, c, u):
                for k, li in enumerate(p.loop_indices):
                    ca.data[li].color = (*cc, 1)
                    if uv: uv.data[li].uv = uu[k]
            me.update(); o = bpy.data.objects.new(me.name, me); bpy.context.collection.objects.link(o); t += len(f); gl.append(mat)
            import bmesh
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if mat in smooth else None; bm.to_mesh(me); bm.free()
        print('OWN', s.name, 'polys', t, gl)

GREY = (.35, .36, .37); DARK = (.03, .03, .035); ALU = (.55, .57, .58); WHITE = (.8, .8, .78)
def window(b, x, y, z, w, h, lit, grille=False, frame=ALU):  # 正面 +z 的窗
    b.box('VC_METAL', x, y - .06, z + .02, w + .12, .06, .1, frame); b.box('VC_METAL', x, y + h, z + .02, w + .12, .06, .1, frame)
    for dx in (-w / 2 - .03, 0, w / 2 + .03): b.box('VC_METAL', x + dx, y, z + .02, .05, h, .08, frame, skip='tb')
    b.face('WIN_LIT' if lit else 'WIN', [(x - w / 2, y, z + .02), (x + w / 2, y, z + .02), (x + w / 2, y + h, z + .02), (x - w / 2, y + h, z + .02)])
    if grille:  # 鐵窗
        n = max(3, int(w / .28)); d = .55
        for i in range(n + 1): xx = x - w / 2 - .1 + (w + .2) * i / n; b.box('VC_METAL', xx, y - .15, z + d, .03, h + .3, .03, (.5, .5, .5), skip='tb')
        for yy in (y - .15, y + h * .5, y + h + .12): b.box('VC_METAL', x, yy, z + d, w + .24, .03, .03, (.5, .5, .5))
        for sx in (-1, 1):
            for yy in (y - .15, y + h + .12): b.box('VC_METAL', x + sx * (w / 2 + .1), yy, z + d / 2, .03, .03, d, (.5, .5, .5))
        b.box('VC_METAL', x, y + h + .15, z + d / 2, w + .35, .03, d + .15, (.45, .5, .48))   # 雨遮
def ac(b, x, y, z):  # 冷氣室外機＋架子
    b.box('VC_MATTE', x, y, z + .2, .85, .6, .34, (.62, .62, .6)); b.cyl('VC_MATTE', x - .12, y + .3, z + .37, .22, .02, 12, (.12, .12, .12), axis='z'); b.box('VC_METAL', x, y - .06, z + .2, .95, .05, .45, (.3, .3, .3))
SIGN_N = [0]
def sign_uv(b, pts, tall=False):  # 招牌圖集：8×4 格；直式用最下面一排
    k = SIGN_N[0]; SIGN_N[0] += 1
    if tall: c = k % 16; u0, u1, v0, v1 = c / 16, (c + 1) / 16, 0, .25
    else: c = k % 12; u0, u1 = (c % 4) / 4, (c % 4 + 1) / 4; r = c // 4; v0, v1 = .25 + r * .25, .5 + r * .25
    b.face('SIGN', pts, (1, 1, 1), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
def townhouse(b, x0, w, floors, seed, first=False, last=False):
    r = random.Random(seed); H = 3.3; D = 13; z1 = D / 2; gf = 3.6
    wall = r.choice(['TILE', 'TILE', 'TILE2', 'PLASTER']); col = r.choice([(.82, .8, .74), (.72, .62, .52), (.62, .66, .66), (.85, .83, .8), (.6, .48, .42), (.78, .7, .62)])
    side = r.choice([(.55, .54, .52), (.62, .6, .57)]); xc = x0 + w / 2; top = gf + floors * H
    # 主體（一樓騎樓往內縮 3.2 公尺）
    b.box('PLASTER', xc, gf, 0, w, floors * H, D, side, skip='f'); b.face(wall, [(x0, gf, z1), (x0 + w, gf, z1), (x0 + w, top, z1), (x0, top, z1)], col)
    b.box('PLASTER', xc, 0, -1.6, w, gf, D - 3.2, side, skip='ftb'); b.face('PLASTER', [(x0, gf, z1 - 3.2), (x0, gf, z1), (x0 + w, gf, z1), (x0 + w, gf, z1 - 3.2)][::-1], (.5, .5, .5))
    for px in (x0 + .25, x0 + w - .25): b.box('TILE', px, 0, z1 - .25, .5, gf, .5, (.5, .46, .42))
    b.box('CONC', xc, 0, z1 - 1.6, w, .15, 3.2, (.6, .6, .58), skip='b')
    # 一樓：鐵捲門或店面玻璃
    zf = z1 - 3.2
    if r.random() < .4:
        b.box('SHUTTER', xc, 0, zf, w - .9, 2.9, .12, (.62, .63, .63), skip='kb')
    else:
        b.face('WIN_LIT', [(x0 + .4, .5, zf + .03), (x0 + w - .4, .5, zf + .03), (x0 + w - .4, 2.8, zf + .03), (x0 + .4, 2.8, zf + .03)])
        b.box('TILE', xc, 0, zf, w - .8, .5, .1, (.4, .36, .34)); b.box('VC_METAL', xc, 2.8, zf, w - .8, .1, .12, ALU)
        for k in range(4): b.box('VC_METAL', x0 + .4 + (w - .8) * k / 3, .5, zf + .02, .06, 2.3, .08, ALU, skip='tb')
    # 橫招牌、直招牌
    if r.random() < .85:
        b.box('VC_METAL', xc, gf - .55, z1 + .12, w - .3, 1.15, .22, (.25, .25, .25), skip='f'); sign_uv(b, [(x0 + .15, gf - .55, z1 + .235), (x0 + w - .15, gf - .55, z1 + .235), (x0 + w - .15, gf + .6, z1 + .235), (x0 + .15, gf + .6, z1 + .235)])
    if r.random() < .55:
        sx = x0 + w - .5; y0 = gf + 1.2; h = min(4.2, floors * H - 1.5)
        b.box('VC_METAL', sx, y0, z1 + .75, .2, h, 1.1, (.3, .3, .3), skip='lr')
        for s in (-1, 1):
            X = sx + s * .101; p = [(X, y0, z1 + 1.3), (X, y0, z1 + .2), (X, y0 + h, z1 + .2), (X, y0 + h, z1 + 1.3)]; sign_uv(b, p if s > 0 else [p[1], p[0], p[3], p[2]], True)
        for yy in (y0 + .4, y0 + h - .4): b.beam('VC_METAL', (sx, yy, z1), (sx, yy, z1 + .3), .06, (.2, .2, .2))
    # 樓上窗、陽台、鐵窗、冷氣
    for f in range(floors):
        y = gf + f * H; style = r.random()
        b.box('CONC', xc, y - .12, z1 + .05, w, .24, .14, (.6, .59, .56), skip='k')
        if style < .3 and w > 4.4 and f > 0:   # 陽台
            b.box('CONC', xc, y, z1 + .55, w - .4, .12, 1.1, (.6, .59, .57)); b.box(wall, xc, y + .12, z1 + 1.05, w - .4, .55, .12, col)
            for k in range(9): b.box('VC_METAL', x0 + .3 + (w - .6) * k / 8, y + .67, z1 + 1.05, .03, .45, .03, (.5, .5, .5), skip='tb')
            b.box('VC_METAL', xc, y + 1.12, z1 + 1.05, w - .4, .05, .06, ALU); window(b, xc, y + .12, z1, w - 1.6, 2.2, r.random() < .45)
        else:
            n = 2 if w > 4.4 else 1; ww = (w - .9) / n - .35
            for k in range(n): window(b, x0 + .45 + (k + .5) * (w - .9) / n, y + .95, z1, ww, 1.45, r.random() < .4, r.random() < .6)
        if r.random() < .7: ac(b, x0 + r.uniform(.8, w - .8), y + .15, z1)
        # 後面窗
        for k in range(2):
            X = x0 + .8 + k * (w - 1.6); b.face('WIN_LIT' if r.random() < .35 else 'WIN', [(X + .5, y + 1, -z1 - .01), (X - .5, y + 1, -z1 - .01), (X - .5, y + 2.2, -z1 - .01), (X + .5, y + 2.2, -z1 - .01)])
        if r.random() < .6: b.box('VC_MATTE', x0 + w * .5, y + .5, -z1 - .22, .85, .6, .34, (.62, .62, .6))
    # 邊間側面：小窗、排水管（靠隔壁的那面看不到，不畫）
    for sd, end in ((-1, first), (1, last)):
        if not end: continue
        X = x0 - .01 if sd < 0 else x0 + w + .01
        for f in range(floors):
            for zz in (-3.2, 1.4):
                if r.random() < .72:
                    y = gf + f * H + 1.15; q = [(X, y, zz + .45), (X, y, zz - .45), (X, y + 1, zz - .45), (X, y + 1, zz + .45)]
                    b.face('WIN_LIT' if r.random() < .3 else 'WIN', q if sd > 0 else [q[1], q[0], q[3], q[2]]); b.box('VC_METAL', X, y - .06, zz, .12, .06, 1.1, ALU); b.box('VC_METAL', X + sd * .25, y + 1.1, zz, .6, .04, 1.2, (.45, .5, .48))
        for zz in (-4.6, 4.4): b.cyl('VC_METAL', X + sd * .08, .2, zz, .06, top - .2, 6, (.55, .55, .53), cap=False)
    # 女兒牆、屋突、鐵皮加蓋、水塔
    for zz in (z1 - .08, -z1 + .08): b.box(wall if zz > 0 else 'PLASTER', xc, top, zz, w, 1.0, .16, col if zz > 0 else side)
    for xx in (x0 + .08, x0 + w - .08): b.box('PLASTER', xx, top, 0, .16, 1.0, D, side)
    b.face('CONC', [(x0, top + .02, z1), (x0 + w, top + .02, z1), (x0 + w, top + .02, -z1), (x0, top + .02, -z1)], (.45, .45, .44))
    k = r.random()
    if k < .5:
        hc = r.choice([(.25, .4, .33), (.3, .36, .45), (.5, .2, .16), (.55, .56, .57)])
        b.box('SHEET', xc, top, -1.5, w - .4, 2.5, D - 5, (.6, .6, .6), skip='tb'); b.face('SHEET', [(x0, top + 2.5, z1 - 3.2), (x0 + w, top + 2.5, z1 - 3.2), (x0 + w, top + 3.2, -z1 + .4), (x0, top + 3.2, -z1 + .4)], hc)
        b.face('SHEET', [(x0, top + 2.46, z1 - 3.2), (x0, top + 3.16, -z1 + .4), (x0 + w, top + 3.16, -z1 + .4), (x0 + w, top + 2.46, z1 - 3.2)], (.4, .4, .4)); th = top + 3.1; tz = -z1 + 2.2
    else:
        b.box('PLASTER', xc, top, -z1 + 2.4, w * .62, 2.6, 4, side); b.box('CONC', xc, top + 2.6, -z1 + 2.4, w * .62 + .4, .15, 4.4, (.5, .5, .5)); th = top + 2.75; tz = -z1 + 2.4
    for i in range(r.choice([1, 1, 2])):
        X = xc - .7 + i * 1.5
        for dx, dz in ((-.5, -.5), (.5, -.5), (-.5, .5), (.5, .5)): b.box('VC_METAL', X + dx, th - .4, tz + dz, .06, 1.1, .06, (.3, .3, .3), skip='tb')
        b.cyl('VC_METAL', X, th + .6, tz, .62, 1.35, 14, (.7, .71, .72)); b.cyl('VC_METAL', X, th + 1.95, tz, .62, .25, 14, (.7, .71, .72), r2=.18)
def rows():
    for name, spec, sd in (('row_a', [(5, 3), (4.6, 4), (5, 3), (5, 2)], 11), ('row_b', [(4.5, 4), (4.5, 4), (5.4, 3), (4.8, 4), (5, 3)], 23), ('row_c', [(5, 2), (5.2, 3)], 31), ('row_d', [(5, 5), (4.8, 4), (5, 5)], 47)):
        b = B(name); W = sum(w for w, _ in spec); x = -W / 2
        for i, (w, f) in enumerate(spec): townhouse(b, x, w, f, sd * 100 + i, i == 0, i == len(spec) - 1); x += w
        b.done()

def container(name, L):
    b = B(name); W, H = 2.44, 2.59; n = int(L / .28); st = L / n; dep = .045
    # 波浪側板（L 沿 z）
    for s in (-1, 1):
        X0 = s * W / 2
        for i in range(n):
            z0 = -L / 2 + i * st; pts = [(z0, 0), (z0 + st * .3, 0), (z0 + st * .5, dep), (z0 + st * .8, dep), (z0 + st, 0)]
            for (za, da), (zb, db) in zip(pts, pts[1:]):
                q = [(X0 - s * da, .16, za), (X0 - s * db, .16, zb), (X0 - s * db, H - .1, zb), (X0 - s * da, H - .1, za)]; b.face('PAINTBOX', q if s < 0 else q[::-1])
    for i in range(int(L / .5)): pass
    b.face('PAINTBOX', [(-W / 2, H - .02, L / 2), (W / 2, H - .02, L / 2), (W / 2, H - .02, -L / 2), (-W / 2, H - .02, -L / 2)])
    b.face('VC_MATTE', [(-W / 2, .14, -L / 2), (W / 2, .14, -L / 2), (W / 2, .14, L / 2), (-W / 2, .14, L / 2)], (.05, .05, .05))
    for sx in (-1, 1):
        for y, h in ((0, .17), (H - .12, .12)): b.box('PAINTBOX', sx * (W / 2 - .05), y, 0, .1, h, L - .3)
        for sz in (-1, 1): b.box('PAINTBOX', sx * (W / 2 - .08), .1, sz * (L / 2 - .08), .16, H - .2, .16); [b.box('VC_METAL', sx * (W / 2 - .09), y, sz * (L / 2 - .09), .18, .12, .18, (.12, .12, .12)) for y in (0, H - .12)]
    for y, h in ((.12, .12), (H - .14, .12)):
        for sz in (-1, 1): b.box('PAINTBOX', 0, y, sz * (L / 2 - .06), W - .3, h, .12)
    # 前端板、後門＋門桿
    b.face('PAINTBOX', [(W / 2 - .1, .2, -L / 2 + .06), (-W / 2 + .1, .2, -L / 2 + .06), (-W / 2 + .1, H - .12, -L / 2 + .06), (W / 2 - .1, H - .12, -L / 2 + .06)])
    b.face('PAINTBOX', [(-W / 2 + .1, .2, L / 2 - .07), (W / 2 - .1, .2, L / 2 - .07), (W / 2 - .1, H - .12, L / 2 - .07), (-W / 2 + .1, H - .12, L / 2 - .07)])
    b.box('VC_MATTE', 0, .2, L / 2 - .07, .03, H - .34, .02, DARK)
    for x in (-.85, -.35, .35, .85): b.cyl('VC_METAL', x, .18, L / 2 - .03, .022, H - .3, 6, (.6, .61, .62)); b.box('VC_METAL', x + (.1 if x < 0 else -.1), 1.1, L / 2 - .02, .26, .05, .03, (.5, .5, .5))
    b.box('VC_MATTE', .62, 1.5, L / 2 - .055, .5, .5, .01, (.75, .75, .72))
    b.done()
def sts_crane():  # 岸邊橋式起重機（沿 x 伸到海上；腳在 x=±5、z=±6）
    b = B('sts_crane'); c = (.02, .12, .42); H = 34
    for x in (-5, 5):
        for z in (-6, 6):
            b.box('VC_MATTE', x, 1.6, z, 1.1, H - 1.6, 1.3, c); b.box('VC_MATTE', x, .7, z, 1.3, 1.1, 5, (.1, .1, .1)); [b.cyl('VC_METAL', x - .25, .5, z + d, .5, .5, 14, (.2, .2, .2), axis='x') for d in (-1.9, -.7, .7, 1.9)]
        b.box('VC_MATTE', x, 9, 0, 1, 1.4, 12, c); b.box('VC_MATTE', x, H - 3, 0, 1.2, 1.6, 12.6, c)
    for z in (-6, 6):
        b.box('VC_MATTE', 0, 16, z, 10, 1, .9, c); b.beam('VC_MATTE', (-5, 9, z), (5, 16, z), .5, c); b.beam('VC_MATTE', (-5, 16.5, z), (5, H - 3, z), .5, c)
        b.box('VC_MATTE', -19, H, z * .55, 74, 2.2, .9, c); b.box('VC_METAL', -19, H + 2.2, z * .55, 74, .12, .2, (.3, .3, .3))
    for i in range(16): b.box('VC_MATTE', -54 + i * 4.7, H + .2, 0, .5, .8, 6.6, c)
    # A 字頂架、拉桿、機房、走道欄杆
    for z in (-3.3, 3.3):
        b.beam('VC_MATTE', (-5, H, z), (-2, H + 17, 0), .7, c); b.beam('VC_MATTE', (5, H, z), (-2, H + 17, 0), .6, c)
        for x in (-28, -50): b.beam('VC_METAL', (-2, H + 17, 0), (x, H + 2.2, z), .22, (.3, .32, .34))
        b.beam('VC_METAL', (-2, H + 17, 0), (16, H + 2.2, z), .22, (.3, .32, .34))
        for x in range(-56, 18, 2): b.box('VC_METAL', x, H + 2.2, z + (.6 if z > 0 else -.6), .05, 1.1, .05, (.6, .55, .1), skip='tb')
        b.box('VC_METAL', -19, H + 3.25, z + (.6 if z > 0 else -.6), 74, .06, .06, (.6, .55, .1))
    b.box('VC_MATTE', 10, H + 2.3, 0, 9, 4, 6, (.75, .76, .76)); b.box('VC_MATTE', 10, H + 6.3, 0, 9.4, .2, 6.4, (.4, .42, .44))
    b.box('VC_MATTE', -26, H - 1.6, 0, 4, 1.4, 5, (.12, .13, .15)); b.box('VC_GLASS', -23.4, H - 4.2, 0, 2, 2.2, 2.2, (.1, .15, .2)); b.box('VC_MATTE', -23.4, H - 2, 0, 2.2, .3, 2.4, (.75, .75, .75))
    for dx, dz in ((-1, -1.1), (1, -1.1), (-1, 1.1), (1, 1.1)): b.box('VC_METAL', -26 + dx, 16, dz, .06, H - 17, .06, (.05, .05, .05), skip='tb')
    b.box('VC_MATTE', -26, 15.3, 0, 2.4, .7, 6, (.65, .5, .02)); b.box('VC_MATTE', -26, 14.9, 0, 2.44, .4, 12.1, (.65, .5, .02))
    for i in range(9):  # 爬梯平台
        b.box('VC_METAL', 5.9, 3 + i * 3.2, -6 + (i % 2) * 1.6, .9, .08, 1.8, (.35, .36, .37))
    for x in (-44, -26, -8, 8): b.box('LAMP', x, H - .12, 0, 1.2, .1, .6, (1, .95, .85))
    b.done()
def signal():  # 台灣式：桿子在原點、橫桿往 +x、橫式三燈，燈面朝 -z；行人號誌、路名牌
    b = B('signal'); p = (.42, .44, .45)
    b.cyl('VC_METAL', 0, 0, 0, .28, .25, 12, (.3, .3, .3)); b.cyl('VC_METAL', 0, .2, 0, .13, 6.2, 12, p, r2=.1); b.cyl('VC_METAL', -.05, 5.95, 0, .08, 4.9, 10, p, r2=.055, axis='x'); b.beam('VC_METAL', (0, 5.1, 0), (1.3, 5.92, 0), .06, p)
    def head(x, y):
        b.box('VC_MATTE', x, y - .27, 0, 1.5, .54, .2, (.02, .02, .022)); b.box('VC_MATTE', x, y - .36, .07, 1.72, .72, .03, (.02, .02, .022)); b.box('VC_METAL', x, y + .27, 0, .1, .25, .1, p)
        for i, k in enumerate('RYG'):
            X = x + (i - 1) * .46; n = 18; z = -.115
            b.face('L' + k, [(X + math.cos(-t) * .17, y + math.sin(-t) * .17, z) for t in [2 * math.pi * j / n for j in range(n)]])
            for j in range(11):   # 燈罩
                a0, a1 = math.pi * (j / 10 * 1.3 - .15), math.pi * ((j + 1) / 10 * 1.3 - .15)
                q = [(X + math.cos(a0) * .19, y + math.sin(a0) * .19, -.1), (X + math.cos(a1) * .19, y + math.sin(a1) * .19, -.1), (X + math.cos(a1) * .19, y + math.sin(a1) * .19, -.36), (X + math.cos(a0) * .19, y + math.sin(a0) * .19, -.36)]
                b.face('VC_MATTE', q, (.02, .02, .022)); b.face('VC_MATTE', q[::-1], (.01, .01, .01))
    head(3.9, 5.7)
    b.box('VC_MATTE', .3, 2.35, -.02, .34, .62, .2, (.02, .02, .022)); b.face('PED', [(.43, 2.4, -.125), (.17, 2.4, -.125), (.17, 2.9, -.125), (.43, 2.9, -.125)], (1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    b.box('VC_METAL', 1.7, 6.1, 0, 1.6, .42, .04, (.02, .2, .1)); b.face('ROADNAME', [(2.5, 6.12, -.025), (.9, 6.12, -.025), (.9, 6.5, -.025), (2.5, 6.5, -.025)], (1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    b.box('VC_MATTE', .02, .9, .22, .35, .8, .25, (.5, .52, .5))
    b.done()
def warehouse(name, W, D, H, clad, trim):  # 物流倉庫：正面 +z，卸貨碼頭門另外用 vinish 的模型擺
    b = B(name); z1 = D / 2
    b.box('CONC', 0, 0, 0, W, 1.2, D, (.62, .62, .6), skip='b')
    for q in ([(-W / 2, z1), (W / 2, z1)], [(W / 2, z1), (W / 2, -z1)], [(W / 2, -z1), (-W / 2, -z1)], [(-W / 2, -z1), (-W / 2, z1)]):
        (xa, za), (xb, zb) = q; L = math.hypot(xb - xa, zb - za); b.face('CLAD', [(xa, 1.2, za), (xb, 1.2, zb), (xb, H, zb), (xa, H, za)], clad, [(0, 0), (L, 0), (L, H), (0, H)])
        b.face('VC_MATTE', [(xa * 1.004, H - .9, za * 1.006), (xb * 1.004, H - .9, zb * 1.006), (xb * 1.004, H + .35, zb * 1.006), (xa * 1.004, H + .35, za * 1.006)], trim)
    b.face('SHEET', [(-W / 2, H, z1), (W / 2, H, z1), (W / 2, H + 1.2, 0), (-W / 2, H + 1.2, 0)], (.55, .56, .57)); b.face('SHEET', [(W / 2, H, -z1), (-W / 2, H, -z1), (-W / 2, H + 1.2, 0), (W / 2, H + 1.2, 0)], (.55, .56, .57))
    for s in (-1, 1): b.face('CLAD', [(s * W / 2, H, z1), (s * W / 2, H, -z1), (s * W / 2, H + 1.2, 0)][::s], clad)
    n = int(W / 6)
    for i in range(n):
        x = -W / 2 + (i + .5) * W / n
        for s in (-1, 1): b.face('VC_GLASS', [(x - .6, H + .34, s * z1 * .74), (x + .6, H + .34, s * z1 * .74), (x + .6, H + 1.0, s * z1 * .18), (x - .6, H + 1.0, s * z1 * .18)][::s], (.5, .6, .65))
        b.cyl('VC_METAL', x, H + 1.1, 0, .4, .55, 10, (.55, .55, .55)); b.box('VC_METAL', x - W / n / 2, 1.2, z1 + .06, .12, H - 1.5, .08, (.35, .36, .37))
    b.box('VC_METAL', 0, 6.2, z1 + 1.1, W - 2, .18, 2.2, trim)   # 碼頭雨遮
    for i in range(n + 1): x = -W / 2 + 1 + i * (W - 2) / n; b.beam('VC_METAL', (x, 6.3, z1 + 2.1), (x, 7.6, z1), .08, (.3, .3, .3))
    for x in (-W / 2 + 2, 0, W / 2 - 2): b.box('LAMP', x, 6.1, z1 + 1, .9, .08, .3, (1, .95, .85))
    # 側邊辦公室窗、人員門、樓梯、排水管
    for i in range(int(D / 3.2)):
        z = z1 - 2 - i * 3.2
        for s in (-1, 1): b.face('WIN_LIT' if i % 3 == 0 else 'WIN', [(s * (W / 2 + .02), 4.6, z + 1), (s * (W / 2 + .02), 4.6, z - 1), (s * (W / 2 + .02), 5.8, z - 1), (s * (W / 2 + .02), 5.8, z + 1)][::s])
    for x in (-W / 2 + .2, W / 2 - .2): b.cyl('VC_METAL', x, 0, z1 + .12, .07, H - .6, 8, (.5, .5, .5))
    for i in range(6): b.box('CONC', -W / 2 - .9, 0, z1 - 1 - i * .3, 1.4, .2 * (i + 1), .3, (.55, .55, .55))
    b.box('VC_MATTE', -W / 2 - .02, 1.2, z1 - 3.4, .08, 2.1, 1, trim)
    for k in (-1, 1): b.box('VC_MATTE', k * W * .2, H + .6, -z1 * .45, 2.2, 1.2, 1.6, (.6, .6, .58))
    b.done()
def canopy():  # 加油站雨遮 18×13、淨高 5.7
    b = B('gas_canopy'); red = (.5, .02, .02)
    b.box('VC_MATTE', 0, 5.8, 0, 18, .9, 13, WHITE); b.box('VC_MATTE', 0, 5.86, 0, 18.1, .34, 13.1, red); b.box('VC_METAL', 0, 6.7, 0, 18.2, .08, 13.2, (.5, .5, .5))
    for x in (-5, 0, 5):
        for z in (-4, 0, 4): b.box('LAMP', x, 5.74, z, 1.3, .07, 1.3, (1, 1, 1))
    for i in range(8): b.box('VC_MATTE', -8 + i * 2.28, 5.78, 0, .04, .03, 12.8, (.6, .6, .6))
    for x in (-7, 7):
        for z in (-4.5, 4.5): b.box('VC_MATTE', x, 0, z, .5, 5.8, .5, WHITE); b.box('VC_MATTE', x, 0, z, .56, 1.1, .56, red); b.box('CONC', x, 0, z, 1, .15, 1, (.6, .6, .6))
    for x in (-4, 4):
        b.box('CONC', x, 0, 0, 1.5, .2, 7, (.62, .62, .6)); b.box('VC_MATTE', x, .2, 0, 1.52, .04, 7.02, (.7, .55, .02))
        for z in (-3.2, 3.2): b.cyl('VC_MATTE', x, .2, z, .1, .9, 10, (.7, .55, .02))
    b.done()
def cstore():  # 便利商店 14×10：整面落地窗、招牌帶（SIGNBAND 由遊戲貼字）
    b = B('cstore'); W, D, H = 14, 10, 4.2; z1 = D / 2
    b.box('PLASTER', 0, 0, 0, W, H, D, (.75, .74, .72), skip='fb'); b.box('TILE', 0, 0, z1 - .05, W, .35, .12, (.4, .4, .4))
    b.face('WIN_LIT', [(-W / 2 + .3, .35, z1), (W / 2 - .3, .35, z1), (W / 2 - .3, 2.9, z1), (-W / 2 + .3, 2.9, z1)])
    for i in range(9): b.box('VC_METAL', -W / 2 + .3 + i * (W - .6) / 8, .35, z1 + .03, .07, 2.55, .08, ALU, skip='tb')
    b.box('VC_METAL', 0, 2.9, z1 + .3, W, 1.1, .6, (.3, .3, .3), skip='f'); b.face('SIGNBAND', [(-W / 2, 2.9, z1 + .61), (W / 2, 2.9, z1 + .61), (W / 2, 4, z1 + .61), (-W / 2, 4, z1 + .61)], (1, 1, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    for s in (-1, 1): b.box('VC_MATTE', s * W / 2, 0, z1 - .2, .4, H, .4, (.6, .6, .58))
    b.box('VC_MATTE', 0, H, 0, W + .3, .5, D + .3, (.6, .6, .6)); [b.box('VC_MATTE', x, H + .5, -2, 1.6, 1, 1.2, (.6, .6, .58)) for x in (-3, 1)]
    b.done()

# ------------------------------------------------------------------ 各包
P = lambda f: os.path.join(SRC, f + '.glb')
def export(dst, note, draco=True):
    for o in list(bpy.data.objects):
        if o.type != 'MESH': bpy.data.objects.remove(o)
        else: o.parent = None
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True, export_apply=True, export_vertex_color='ACTIVE', export_image_format='WEBP', export_image_quality=88,
        export_draco_mesh_compression_enable=draco, export_draco_mesh_compression_level=7, export_draco_position_quantization=14, export_draco_normal_quantization=9, export_draco_texcoord_quantization=12, export_copyright=note)
    print('SIZE', dst, os.path.getsize(dst) // 1024, 'KB')
CB = 'Models by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: plot removed, materials merged, decimated, Draco compressed. Other parts: original work for this game'
if PACK == 'city':
    for f, n in (('apartment-buildings__balcony-apartment-building', 'apt_balcony'), ('apartment-buildings__concrete-tower-block', 'apt_tower'), ('apartment-buildings__corner-apartments-with-shops', 'apt_corner'), ('apartment-buildings__gallery-access-apartments', 'apt_gallery'),
                 ('apartment-buildings__modern-apartment-building', 'apt_modern'), ('office-buildings__brick-office-block', 'off_brick'), ('office-buildings__glass-office-block', 'off_glass'), ('office-buildings__concrete-fin-office', 'off_fin'), ('office-buildings__terraced-office', 'off_terrace')):
        imp(P(f), n, PLOT, crop=True, flat=.2, ratio=.35 if n == 'off_glass' else .6 if n in ('apt_balcony', 'off_terrace') else 1)
    rows(); cstore()
    export(os.path.join(OUT, 'buildings', 'city.glb'), CB)
elif PACK == 'industry':
    for f, n, r in (('warehouse-with-loading-docks', 'ind_docks', .7), ('cold-storage-warehouse', 'ind_cold', .7), ('small-workshop', 'ind_workshop', 1), ('sawtooth-roof-factory', 'ind_saw', .6), ('process-plant-with-tanks', 'ind_plant', .35), ('steel-frame-shed', 'ind_frame', .7)):
        imp(P('factories-and-warehouses__' + f), n, PLOT, crop=n not in ('ind_plant', 'ind_frame'), flat=.2, ratio=r)
    imp(P('cranes-and-lifts__rubber-tyred-gantry-crane'), 'rtg', drop_names('Truck_White', 'Container_Blue', 'Container_Red', 'Container_Grey'), ratio=.5)
    imp(P('cranes-and-lifts__self-erecting-tower-crane'), 'towercrane', ratio=.5, center=False)
    imp(P('cargo-ships-and-tankers__large-container-ship'), 'ship', ratio=.45)
    imp(P('warehouse__counterbalance-forklift'), 'forklift'); imp(P('warehouse__loading-dock-door'), 'dockdoor', center=False); imp(P('warehouse__shrink-wrapped-pallet'), 'pallet', ratio=.25, keep=('Cardboard',)); imp(P('farm-buildings__grain-bin'), 'grainbin', ratio=.6); imp(P('farm-buildings__polytunnel'), 'polytunnel', ratio=.3)
    container('cont40', 12.19); container('cont20', 6.06); sts_crane()
    warehouse('wh_big', 30, 18, 9.5, (.62, .65, .68), (.02, .12, .3)); warehouse('wh_cold', 30, 18, 10, (.85, .87, .88), (.05, .35, .5)); warehouse('wh_farm', 24, 14, 8.5, (.45, .5, .42), (.3, .1, .05))
    export(os.path.join(OUT, 'buildings', 'industry.glb'), CB)
elif PACK == 'street':
    imp(P('street-lamps__cobra-head-street-light'), 'lamp_city', ratio=.16, center=False); imp(P('highway-kit__twin-arm-highway-light'), 'lamp_hw', ratio=.6, center=False)
    imp(P('power-lines-and-substations__concrete-utility-pole'), 'utilpole', drop_names('Cable', 'Conductor'), ratio=.5, center=False); imp(P('power-lines-and-substations__lattice-transmission-tower'), 'pylon', drop_names('Conductor'), ratio=.35, center=False)
    imp(P('bus-stops-and-shelters__bus-shelter-with-light-box'), 'busstop', ratio=.35); imp(P('gas-station__fuel-dispenser'), 'dispenser', ratio=.5); imp(P('gas-station__price-sign-pylon'), 'pricesign'); imp(P('gas-station__air-and-water-machine'), 'airwater', ratio=.2)
    imp(P('traffic-lights-and-barriers__jersey-barrier'), 'jersey', ratio=.5); imp(P('traffic-lights-and-barriers__highway-crash-cushion'), 'cushion', ratio=.35, center=False); imp(P('traffic-lights-and-barriers__traffic-cone-set'), 'cones'); imp(P('traffic-lights-and-barriers__road-barricade'), 'barricade', ratio=.6); imp(P('traffic-lights-and-barriers__water-filled-barrier'), 'waterbar', ratio=.35)
    imp(P('highway-kit__median-barrier-glare-screen'), 'median'); imp(P('highway-kit__highway-noise-wall'), 'noisewall'); imp(P('highway-kit__overhead-sign-gantry'), 'gantry', drop_names('Sign_Lane', 'Sign_Exit', 'Sign_Back'), ratio=.35)
    signal(); canopy()
    export(os.path.join(OUT, 'environment', 'street.glb'), CB)
elif PACK == 'trees':
    TREES = [('broadleaf-trees__plane-tree', 'plane', .34), ('broadleaf-trees__spreading-oak', 'banyan', .34), ('broadleaf-trees__lime-tree', 'lime', .36), ('broadleaf-trees__beech-tree', 'beech', .38), ('palms__royal-palm', 'palm', 1), ('palms__banana-plant', 'banana', .6), ('palms__tree-fern', 'fern', .6), ('conifers__norway-spruce', 'spruce', .13), ('conifers__scots-pine', 'pine', .36), ('bushes-and-hedges__hydrangea-bush', 'bush', .3)]
    import bmesh, numpy as np
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = 256; sc.render.resolution_y = 512
    sc.cycles.transparent_max_bounces = 64; sc.cycles.diffuse_bounces = 2
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.15
    tiles = []; meta = {}
    for f, n, keepr in TREES:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=P(f)); objs = [o for o in bpy.data.objects if o not in before]; ms = [o for o in objs if o.type == 'MESH']
        bpy.ops.object.select_all(action='DESELECT')
        for o in ms: mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw; o.select_set(True)
        bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for o in objs:
            if o.type != 'MESH': bpy.data.objects.remove(o)
        # 遠景用的立牌圖：前面、側面各一張（天光，含枝葉自己的陰影）
        for o in bpy.data.objects: o.hide_render = o not in ms
        hh = max((o.matrix_world @ v.co).z for o in ms for v in o.data.vertices); rr = max(max(abs(v.co.x), abs(v.co.y)) for o in ms for v in o.data.vertices)
        cw = rr * 2.04; ch = hh * 1.02; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
        sc.render.pixel_aspect_x = 1; sc.render.pixel_aspect_y = 1
        # 影像 1:2；用縮放模型以外的辦法：ortho_scale＝高，寬取比例後在貼圖上拉伸
        big = max(ch, cw * 2); cam.ortho_scale = big
        for k, ang in enumerate((0, math.pi / 2)):
            co.location = (math.sin(ang) * 60, -math.cos(ang) * 60, big / 2 - .01 * hh); co.rotation_euler = (math.pi / 2, 0, ang); cam.clip_end = 200
            sc.render.filepath = os.path.join(SRC, '..', f'imp_{n}_{k}.png'); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True)
        meta[n] = (round(big / 2, 3), round(big, 3), round(hh, 2), round(rr, 2)); bpy.data.objects.remove(co)
        # 近景：葉片一團一團隨機拿掉、剩下的放大，面數降到約三分之一
        for o in ms:
            mats = [m.name for m in o.data.materials]; leafy = [i for i, m in enumerate(mats) if any(k in m for k in ('Leaves', 'Leaf', 'Needles', 'Frond', 'Flowers', 'Berry'))]
            bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); seen = set(); kill = []
            for fc in bm.faces:
                if fc.index in seen or fc.material_index not in leafy: continue
                isl = []; st = [fc]; seen.add(fc.index)
                while st:
                    q = st.pop(); isl.append(q)
                    for e in q.edges:
                        for g in e.link_faces:
                            if g.index not in seen: seen.add(g.index); st.append(g)
                if random.random() > keepr: kill += isl
                elif keepr < 1:
                    vs = {v for q in isl for v in q.verts}; ce = sum((v.co for v in vs), Vector()) / len(vs); k = min(1.75, keepr ** -.5)
                    for v in vs: v.co = ce + (v.co - ce) * k
            bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()
            woody = len([p for p in o.data.polygons if p.material_index not in leafy])
            if woody > 1500:   # 樹幹樹枝也減面
                o.vertex_groups.new(name='w'); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = max(.25, 1500 / max(1, len(o.data.polygons))) if not leafy else 1
                bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
        bpy.ops.object.select_all(action='DESELECT')
        for o in ms: o.select_set(True)
        bpy.context.view_layer.objects.active = ms[0]
        if len(ms) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; nm = [m.name for m in o.data.materials]
        for at in list(o.data.color_attributes): o.data.color_attributes.remove(at)
        gl = list(range(len(nm)))
        if len(nm) > 1: bpy.ops.mesh.separate(type='MATERIAL')
        for q in list(bpy.context.selected_objects):
            if not q.data.polygons or any(k in q.data.materials[q.data.polygons[0].material_index].name for k in ('Seed_Ball', 'Cone', 'Fiddlehead', 'Fruit', 'Bud', 'Berry')): bpy.data.objects.remove(q); continue   # 看不到的小果實不要
            m = q.data.materials[q.data.polygons[0].material_index]; q.name = q.data.name = f'{n}__{m.name.split(".")[0]}'
            for k in range(len(q.data.materials) - 1, -1, -1):
                if q.data.materials[k] is not m: q.data.materials.pop(index=k)
            print('TREE', q.name, len(q.data.polygons))
    print('META', meta)
    export(os.path.join(OUT, 'environment', 'trees.glb'), CB)
