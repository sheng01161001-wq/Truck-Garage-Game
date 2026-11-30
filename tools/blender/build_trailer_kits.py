# 拖車（13.6 公尺三軸半拖車：底盤＋廂型／平板／砂石斗）與兩台車頭的改裝件：全部實體建模，匯出 GLB
# 用法：blender -b --factory-startup --python tools/blender/build_trailer_kits.py -- <輸出資料夾>
# 座標用遊戲的：x＝左、y＝上、z＝前（G() 轉成 Blender）。物件名「群組__材質」，同群組同材質合成一個。
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
G = lambda x, y, z: Vector((x, -z, y))
MATS = {}
def mat(n, col, metal, rough):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; MATS[n] = m
for a in [('TP_SIDE', (.8, .8, .8), .3, .4), ('TP_PLAIN', (.8, .8, .8), .3, .4), ('PAINT', (.7, .1, .1), .5, .35), ('frame', (.03, .032, .035), .5, .5),
          ('alu', (.72, .73, .75), 1, .32), ('steel', (.4, .41, .43), .9, .42), ('chrome', (.95, .95, .95), 1, .06), ('rubber', (.015, .015, .015), 0, .9),
          ('plastic', (.03, .03, .032), 0, .6), ('black', (.02, .02, .02), .1, .4), ('lamp_red', (.4, 0, 0), 0, .15), ('lamp_ind', (.6, .25, 0), 0, .15),
          ('lamp_white', (.8, .8, .8), 0, .15), ('lamp_mark', (.6, .3, 0), 0, .15), ('lamp_bar', (.9, .95, 1), .1, .1), ('lamp_side', (.3, .3, .3), 0, .2),
          ('tape_red', (.5, .02, .02), 0, .3), ('tape_white', (.85, .85, .85), 0, .3), ('wood', (.35, .22, .12), 0, .85), ('gravel', (.4, .37, .32), 0, 1),
          ('hose_r', (.6, .03, .03), 0, .5), ('hose_y', (.7, .5, .03), 0, .5), ('strap', (.75, .5, .02), 0, .8), ('crate', (.5, .36, .2), 0, .85),
          ('bag', (.02, .02, .02), 0, .75), ('leaf', (.05, .35, .1), 0, .7)]:
    mat(*a)
GROUPS = {}
def add(group, m, bm): GROUPS.setdefault((group, m), []).append(bm)
def box(g, m, x0, x1, y0, y1, z0, z1, bev=.012, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    c = G((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); s = (abs(x1 - x0), abs(z1 - z0), abs(y1 - y0))
    for v in bm.verts: v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    b = min(bev, min(s) * .45)
    if b > .001: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, affect='EDGES', profile=.5)
    bmesh.ops.translate(bm, verts=bm.verts, vec=c); add(g, m, bm)
def cyl(g, m, p0, p1, r, n=20, r2=None, cap=True):
    a, b = G(*p0), G(*p1); d = b - a; bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts); add(g, m, bm)
def tube(g, m, pts, r, n=12):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 6); cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*G(*p), 1)
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); bm = bmesh.new(); bm.from_mesh(me)
    bpy.data.objects.remove(o); add(g, m, bm)
def poly(g, m, verts, faces, recalc=True):
    bm = bmesh.new(); vs = [bm.verts.new(G(*v)) for v in verts]
    for f in faces: bm.faces.new([vs[i] for i in f])
    if recalc: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(g, m, bm)
def sheet(g, m, verts, faces):  # 薄板：兩面都有
    poly(g, m, verts, faces, False); poly(g, m, verts, [f[::-1] for f in faces], False)
def extrude(g, m, prof, t0, t1, along='x'):
    n = len(prof); P = (lambda a, b, t: (t, b, a)) if along == 'x' else (lambda a, b, t: (a, b, t))
    vs = [P(a, b, t0) for a, b in prof] + [P(a, b, t1) for a, b in prof]
    fs = [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)] + [list(range(n))[::-1], list(range(n, 2 * n))]
    poly(g, m, vs, fs)
S2 = (1, -1)
AX = (-9.4, -10.7, -12.0)
F, Rr, FL = .9, -12.7, 1.42   # 車頭牽引座上緣 1.18 公尺，鵝頸底 1.185

# ===================== 底盤 =====================
c = 'chassis'
for s in S2:
    x = .46 * s  # I 型大樑（前面鵝頸變薄）
    box(c, 'frame', x - .075, x + .075, FL - .13, FL - .115, Rr + .1, F - .1, .003)
    box(c, 'frame', x - .075, x + .075, .78, .795, Rr + .1, -2.3, .003)
    box(c, 'frame', x - .008, x + .008, .79, FL - .12, Rr + .1, -2.3, .002)
    box(c, 'frame', x - .008, x + .008, 1.2, FL - .12, -1.6, F - .1, .002)
    extrude(c, 'frame', [(-2.3, .79), (-1.6, 1.2), (-1.6, FL - .12), (-2.3, FL - .12)], x - .008, x + .008)
    extrude(c, 'frame', [(-2.3, .78), (-1.6, 1.19), (-1.6, 1.205), (-2.3, .795)], x - .075, x + .075)
    box(c, 'frame', x - .075, x + .075, 1.19, 1.205, -1.6, F - .1, .003)
    box(c, 'frame', s * 1.2, s * 1.26, FL - .16, FL - .01, Rr + .02, F, .008)  # 邊樑
    for i in range(22): cyl(c, 'steel', (s * 1.265, FL - .13, F - .5 - i * .6), (s * 1.265, FL - .05, F - .5 - i * .6), .012, 8)
    for i in range(6): box(c, 'lamp_mark', s * 1.262, s * 1.285, FL - .115, FL - .065, -.76 - i * 2.3, -.64 - i * 2.3, .008)
    for i in range(34): box(c, 'tape_red' if i % 2 else 'tape_white', s * 1.261, s * 1.264, FL - .045, FL - .015, F - .41 - i * .39, F - .09 - i * .39, 0)
    # 支撐腳
    box(c, 'frame', s * .72 - .075, s * .72 + .075, .62, FL - .12, -2.515, -2.385, .01)
    box(c, 'steel', s * .72 - .055, s * .72 + .055, .33, .66, -2.5, -2.4, .006)
    box(c, 'steel', s * .72 - .14, s * .72 + .14, .28, .33, -2.58, -2.32, .015)
    box(c, 'frame', s * .72 - .09, s * .72 + .09, .95, 1.12, -2.55, -2.49, .01)
    cyl(c, 'frame', (s * .72, .72, -2.45), (s * .48, 1.26, -1.95), .03, 10)
    for az in AX:  # 拖曳臂、氣囊、避震器、煞車氣室、擋泥板
        extrude(c, 'frame', [(az + .62, .72), (az + .62, .86), (az + .05, .66), (az - .42, .62), (az - .42, .55), (az + .05, .56)], s * .62 - .04, s * .62 + .04)
        box(c, 'frame', s * .62 - .06, s * .62 + .06, .7, 1.26, az + .52, az + .72, .01)
        for y0, y1, r in ((.62, .95, .13), (.69, .79, .15), (.82, .92, .15)): cyl(c, 'bag', (s * .62, y0, az - .34), (s * .62, y1, az - .34), r, 24)
        cyl(c, 'steel', (s * .62, .95, az - .34), (s * .62, .98, az - .34), .13, 24)
        cyl(c, 'steel', (s * .52, .55, az + .14), (s * .52, .98, az + .36), .03, 12)
        cyl(c, 'black', (s * .52, .76, az + .25), (s * .52, 1.0, az + .37), .042, 12)
        cyl(c, 'frame', (s * .42, .56, az - .24), (s * .42, .56, az - .40), .085, 18)
        pr = []
        for i in range(15):
            a = math.radians(12 + i * 156 / 14); pr.append((az + math.cos(a) * .64, .52 + math.sin(a) * .62))
        pr += [(az + (p[0] - az) * .975, .52 + (p[1] - .52) * .975) for p in pr[::-1]]
        extrude(c, 'plastic', pr, s * .82, s * 1.24)
        cyl(c, 'steel', (s * .7, .52, az), (s * .95, .52, az), .075, 18)
    box(c, 'rubber', s * .85, s * 1.23, .22, .75, Rr + .13, Rr + .145, .003)
    for y in (.58, .84): box('guard', 'alu', s * 1.2, s * 1.235, y - .06, y + .06, -8.55, -3.0, .012)
    for z in (-3.5, -4.8, -6.1, -7.4, -8.3): box('guard', 'frame', s * 1.16, s * 1.2, .5, FL - .1, z - .03, z + .03, .004)
    extrude('skirts', 'TP_PLAIN', [(-2.9, .36), (-2.75, 1.16), (-8.6, 1.16), (-8.6, .36)], s * 1.21, s * 1.25)
    box(c, 'black', s * .42, s * 1.2, .86, 1.04, Rr, Rr + .06, .02)  # 尾燈板
    for mm, xx in (('lamp_red', 1.08), ('lamp_ind', .88), ('lamp_red', .68), ('lamp_white', .5)):
        g = ('tail_l' if s > 0 else 'tail_r') if mm == 'lamp_ind' else c
        cyl(g, mm, (s * xx, .95, Rr + .02), (s * xx, .95, Rr - .022), .068, 20); cyl(c, 'chrome', (s * xx, .95, Rr + .01), (s * xx, .95, Rr - .012), .08, 20)
    box(c, 'frame', s * .62 - .04, s * .62 + .04, .5, .9, Rr + .05, Rr + .12, .006)
for az in AX: cyl(c, 'frame', (-.82, .52, az), (.82, .52, az), .075, 20)
for i in range(20): box(c, 'frame', -1.2, 1.2, FL - .1, FL - .02, F - .33 - i * .68, F - .27 - i * .68, .004)
box(c, 'frame', -1.2, 1.2, FL - .16, FL - .01, F - .06, F, .01)
box(c, 'frame', -1.2, 1.2, FL - .16, FL - .01, Rr, Rr + .06, .01)
box(c, 'steel', -.55, .55, 1.185, 1.2, -.75, .75, .004)
cyl(c, 'steel', (0, 1.07, 0), (0, 1.19, 0), .045, 20); cyl(c, 'steel', (0, 1.07, 0), (0, 1.095, 0), .06, 20)
cyl(c, 'steel', (-.72, .98, -2.45), (.95, .98, -2.45), .022, 10)
tube(c, 'steel', [(.95, .98, -2.45), (1.12, .98, -2.45), (1.12, .78, -2.45), (1.2, .78, -2.45)], .015)
for x in (-.3, .3):
    cyl(c, 'alu', (x, .68, -4.6), (x, .68, -3.4), .16, 28)
    for z in (-4.3, -3.75): cyl(c, 'black', (x, .68, z), (x, .68, z + .04), .167, 28)
box(c, 'black', -1.15, -.75, .48, .95, -5.6, -4.9, .03); box(c, 'plastic', -1.16, -1.14, .55, .88, -5.5, -5.0, .01)
for x, mm in ((-.25, 'hose_r'), (.25, 'hose_y'), (0, 'black')): cyl(c, mm, (x, FL - .08, F - .01), (x, FL - .08, F + .05), .035, 14)
box(c, 'frame', -1.2, 1.2, .48, .6, Rr + .02, Rr + .1, .015)
for i in range(10): box(c, 'tape_red' if i % 2 else 'tape_white', -1.15 + i * .23, -.925 + i * .23, .5, .58, Rr + .008, Rr + .022, 0)
box(c, 'frame', -.5, .5, .5, .53, -7.6, -6.6, .005)
cyl(c, 'rubber', (0, .54, -7.1), (0, .8, -7.1), .5, 40); cyl(c, 'steel', (0, .53, -7.1), (0, .81, -7.1), .28, 30)

# ===================== 廂型（波浪鋼板，實體凹凸）=====================
b = 'box'; T0, T1 = FL, 4.12
def corr_side(s, z0, z1):
    prof = []; z = z0
    while z < z1 - .25:
        prof += [(z, 0), (z + .07, 0), (z + .104, 1), (z + .174, 1)]; z += .208
    prof += [(z, 0), (z1, 0)]
    bm = bmesh.new(); V = []
    for zz, dd in prof:
        x = s * (1.262 - .036 * dd); V.append([bm.verts.new(G(x, yy, zz)) for yy in (T0 + .12, T0 + .19, T0 + .5, (T0 + T1) / 2, T1 - .5, T1 - .18, T1 - .1)])
    for i in range(len(V) - 1):
        for q in range(6): bm.faces.new((V[i][q], V[i][q + 1], V[i + 1][q + 1], V[i + 1][q]))
    bm.normal_update()
    for fc in bm.faces:
        if fc.normal.x * s < 0: fc.normal_flip()
    add(b, 'TP_SIDE', bm)
for s in S2:
    corr_side(s, Rr + .12, F - .12)
    for y0, y1 in ((T0, T0 + .15), (T1 - .13, T1)): box(b, 'TP_PLAIN', s * 1.215, s * 1.275, y0, y1, Rr + .02, F - .02, .012)
    for z0, z1 in ((F - .16, F), (Rr, Rr + .16)): box(b, 'TP_PLAIN', s * 1.1, s * 1.275, T0, T1, z0, z1, .02)
    for z in (F - .09, Rr + .09):
        for y in (T0 + .05, T1 - .05): box(b, 'steel', s * 1.12, s * 1.28, y - .06, y + .06, z - .09, z + .09, .015)
    box(b, 'TP_PLAIN', s * .01, s * 1.1, T0 + .12, T1 - .1, Rr, Rr + .05, .012)  # 後門
    for i in range(4): box(b, 'TP_PLAIN', s * .06, s * 1.05, T0 + .32 + i * .6, T0 + .72 + i * .6, Rr - .012, Rr + .02, .03)
    for x in (.3, .82):
        cyl(b, 'chrome', (s * x, T0 + .04, Rr - .05), (s * x, T1 - .04, Rr - .05), .019, 12)
        for y in (T0 + .05, T0 + .95, T0 + 1.75, T1 - .06): box(b, 'steel', s * x - .05, s * x + .05, y - .035, y + .035, Rr - .075, Rr, .008)
        box(b, 'chrome', s * x, s * (x - .25), T0 + .625, T0 + .66, Rr - .085, Rr - .065, .006)
    for y in (T0 + .3, T0 + 1.0, T0 + 1.7, T0 + 2.4):
        box(b, 'steel', s * 1.0, s * 1.2, y - .05, y + .05, Rr - .022, Rr + .01, .008); cyl(b, 'steel', (s * 1.12, y - .07, Rr - .02), (s * 1.12, y + .07, Rr - .02), .022, 10)
    box(b, 'rubber', 0, s * .02, T0 + .1, T1 - .1, Rr - .01, Rr + .03, .004)
    box(b, 'lamp_red', s * .2 - .05, s * .2 + .05, T1 - .07, T1 - .03, Rr - .03, Rr, .006)
box(b, 'TP_PLAIN', -1.25, 1.25, T1 - .05, T1, Rr + .02, F - .02, .012)
for i in range(22): box(b, 'TP_PLAIN', -1.2, 1.2, T1 - .02, T1 + .012, F - .52 - i * .6, F - .28 - i * .6, .01)
box(b, 'TP_PLAIN', -1.2, 1.2, T0, T1, F - .07, F - .03, .01)
for i in range(9): box(b, 'TP_PLAIN', -1.02 + i * .235, -.9 + i * .235, T0 + .15, T1 - .15, F - .04, F - .005, .02)
box(b, 'TP_PLAIN', -1.1, 1.1, T1 - .12, T1, Rr, Rr + .08, .01); box(b, 'frame', -1.2, 1.2, T0 - .02, T0 + .1, Rr, Rr + .08, .01)

# ===================== 平板 =====================
f = 'flat'
for i in range(12): box(f, 'wood', -1.196 + i * .2, -1.004 + i * .2, FL - .02, FL + .025, Rr + .05, F - .05, .004, 1)
for s in S2:
    box(f, 'TP_PLAIN', s * 1.2, s * 1.275, FL - .17, FL + .035, Rr, F, .012)
    for i in range(11):
        cyl(f, 'steel', (s * 1.24, FL - .05, F - .7 - i * 1.2), (s * 1.24, FL + .06, F - .7 - i * 1.2), .035, 12)
        box(f, 'frame', s * 1.275, s * 1.31, FL - .14, FL - .05, F - .75 - i * 1.2, F - .65 - i * 1.2, .008)
box(f, 'TP_PLAIN', -1.25, 1.25, FL, FL + .12, F - .09, F, .012); box(f, 'TP_PLAIN', -1.25, 1.25, FL + 1.45, FL + 1.55, F - .09, F, .012)
for i in range(7): box(f, 'TP_PLAIN', -1.25 + i * .405, -1.18 + i * .405, FL, FL + 1.5, F - .085, F - .005, .01)
box(f, 'alu', -1.2, 1.2, FL + .1, FL + 1.47, F - .05, F - .04, .003)
L = 'load_flat'
for z in (-1.6, -4.6, -7.6):
    box(L, 'crate', -1.05, 1.05, FL + .13, FL + 1.5, z - 1.25, z + 1.25, .01)
    for x in (-1.06, -.35, .35, 1.0): box(L, 'crate', x, x + .07, FL + .1, FL + 1.53, z - 1.28, z + 1.28, .006)
    for y in (FL + .2, FL + .8, FL + 1.4): box(L, 'crate', -1.09, 1.09, y, y + .1, z - 1.29, z + 1.29, .006)
    for x in (-.8, 0, .8): box(L, 'wood', x - .06, x + .06, FL + .03, FL + .13, z - 1.25, z + 1.25, .004)
    for dz in (-.7, .7): box(L, 'strap', -1.12, 1.12, FL + .02, FL + 1.55, z + dz - .03, z + dz + .03, .002)
for k in range(11):
    r = 0 if k < 6 else 1; px = -.82 + (k % 6) * .33 + r * .165; py = FL + .2 + r * .29
    cyl(L, 'steel', (px, py, -12.3), (px, py, -9.2), .16, 24); cyl(L, 'black', (px, py, -9.21), (px, py, -9.19), .14, 24); cyl(L, 'black', (px, py, -12.31), (px, py, -12.29), .14, 24)

# ===================== 砂石斗 =====================
d = 'dump'; DZ0, DZ1, TOP = -12.5, .55, 3.05
HALF = [(1.22, TOP), (1.2, 2.1), (1.12, 1.72), (.92, 1.48), (.6, 1.36)]
def tub(off, m, inner):
    prof = [(x - off, y + (off if y < 1.4 else 0)) for x, y in HALF]; prof = prof + [(-x, y) for x, y in prof[::-1]]; n = len(prof)
    bm = bmesh.new(); V = [[bm.verts.new(G(x, y, z)) for x, y in prof] for z in (DZ0, DZ1)]
    for i in range(n - 1): bm.faces.new((V[0][i], V[0][i + 1], V[1][i + 1], V[1][i]))
    bm.normal_update()
    for fc in bm.faces:
        cen = fc.calc_center_median(); out = Vector((cen.x, 0, cen.z - 2.6))
        if (fc.normal.dot(out) > 0) == inner: fc.normal_flip()
    add(d, m, bm)
tub(0, 'TP_SIDE', False); tub(.03, 'steel', True)
for s in S2:
    box(d, 'TP_PLAIN', s * 1.17, s * 1.29, TOP - .06, TOP + .05, DZ0 - .05, DZ1 + .05, .015)
    for i in range(12):
        z = DZ1 - .5 - i * 1.1
        extrude(d, 'TP_PLAIN', [(s * 1.22, TOP - .05), (s * 1.28, TOP - .05), (s * 1.27, 2.1), (s * 1.17, 1.66), (s * .94, 1.42), (s * .9, 1.48), (s * 1.12, 1.72), (s * 1.2, 2.1)], z - .05, z + .05, 'z')
    box(d, 'frame', s * .35, s * .5, FL - .02, 1.4, DZ0, DZ1 - .4, .01)
    cyl(d, 'steel', (s * 1.05, TOP + .05, DZ0 - .08), (s * 1.25, TOP + .05, DZ0 - .08), .06, 16); box(d, 'steel', s * .95, s * 1.1, 1.5, 1.62, DZ0 - .16, DZ0 - .04, .01)
END = HALF + [(-x, y) for x, y in HALF[::-1]]
for z, n in ((DZ1, 1), (DZ0, -1)):
    poly(d, 'TP_PLAIN', [(x, y, z) for x, y in END] + [(x, y, z + .06 * n) for x, y in END], [list(range(10)), list(range(19, 9, -1))] + [[i, i + 1, i + 11, i + 10] for i in range(9)] + [[9, 0, 10, 19]])
    for x in (-.8, -.27, .27, .8): box(d, 'TP_PLAIN', x - .04, x + .04, 1.45, TOP, z + n * .05, z + n * .13, .012)
    box(d, 'TP_PLAIN', -1.2, 1.2, 2.2, 2.3, z + n * .05, z + n * .12, .012)
for i, r in enumerate((.15, .125, .1)): cyl(d, 'chrome' if i else 'frame', (0, .95 + i * .5, DZ1 + .24), (0, 1.5 + i * .5, DZ1 + .24), r, 24)
random.seed(5); bm = bmesh.new(); nx, nz = 18, 70; V = {}
for i in range(nx + 1):
    for k in range(nz + 1):
        x = -1.16 + 2.32 * i / nx; z = DZ0 + .05 + (DZ1 - DZ0 - .1) * k / nz; ex = max(0, 1 - (x / 1.17) ** 2); ez = max(0, 1 - ((k / nz - .5) * 2) ** 6)
        V[i, k] = bm.verts.new(G(x, 2.35 + ex ** .7 * ez * (.8 + .25 * math.sin(k * .55) * math.cos(i * .3)) + random.uniform(-.035, .035), z))
for i in range(nx):
    for k in range(nz): bm.faces.new((V[i, k], V[i + 1, k], V[i + 1, k + 1], V[i, k + 1]))
bm.normal_update()
if sum(q.normal.z for q in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
add('load_dump', 'gravel', bm)

# ===================== 改裝件（模型座標：z 前）=====================
def lightbar(g, y, z, w, n):
    tube(g, 'black', [(-w, y - .16, z), (-w, y + .02, z), (w, y + .02, z), (w, y - .16, z)], .028)
    for i in range(n):
        x = -w + .18 + i * (2 * w - .36) / (n - 1)
        cyl(g, 'black', (x, y + .13, z - .09), (x, y + .13, z + .05), .125, 28); cyl(g, 'chrome', (x, y + .13, z + .045), (x, y + .13, z + .062), .128, 28); cyl(g, 'lamp_bar', (x, y + .13, z + .05), (x, y + .13, z + .075), .11, 28)
def bull(g, z, y0, y1, w):
    tube(g, 'chrome', [(-w, y0, z - .12), (-w, y0 + .1, z), (-w, y1 - .12, z), (-w + .14, y1, z), (w - .14, y1, z), (w, y1 - .12, z), (w, y0 + .1, z), (w, y0, z - .12)], .038, 18)
    for y in (y0 + .16, (y0 + y1) / 2): cyl(g, 'chrome', (-w, y, z), (w, y, z), .032, 16)
    for x in (-w * .45, w * .45): cyl(g, 'chrome', (x, y0, z), (x, y1, z), .03, 16)
    for x in (-w * .7, w * .7): cyl(g, 'black', (x, y1 - .16, z + .02), (x, y1 - .16, z + .1), .1, 24); cyl(g, 'lamp_bar', (x, y1 - .16, z + .09), (x, y1 - .16, z + .115), .088, 24)
def stacks(g, x, z, y0, y1, r):
    for s in S2:
        cyl(g, 'chrome', (s * x, y0, z), (s * x, y1, z), r, 28); cyl(g, 'chrome', (s * x, y0 + .35, z), (s * x, y0 + 1.35, z), r * 1.3, 28)
        cyl(g, 'chrome', (s * x, y1 - .01, z), (s * x, y1 + .28, z - .16), r, 28); cyl(g, 'black', (s * x, y1 + .2, z - .125), (s * x, y1 + .285, z - .163), r * .86, 24)
        for i in range(7): box(g, 'steel', s * x - r * .9, s * x + r * .9, y0 + .42 + i * .13, y0 + .49 + i * .13, z + r * 1.15, z + r * 1.36, .006)
        for y in (y0 + .3, y0 + 1.4): cyl(g, 'steel', (s * x, y, z), (s * x * .72, y, z + .12), .025, 10); cyl(g, 'steel', (s * x, y - .03, z), (s * x, y + .03, z), r * 1.35, 24)
def visor(g, y, z, w, drop):
    N = 16; vs = []; fs = []
    for yy, zz in ((y, z), (y - drop * .35, z + .2), (y - drop, z + .34)):
        for i in range(N + 1): t = i / N * 2 - 1; vs.append((t * w, yy, zz - .16 * t * t))
    for k in range(2):
        for i in range(N): a = k * (N + 1) + i; fs.append([a, a + 1, a + N + 2, a + N + 1])
    sheet(g, 'PAINT', vs, fs)
    for i in range(5):
        zc = z + .19 - .16 * ((i - 2) / 2.5) ** 2; xc = (i - 2) * w * .4
        box(g, 'lamp_mark', xc - .05, xc + .05, y - drop * .5, y - drop * .3, zc, zc + .035, .008)
def spoiler(g, y, z0, z1, w, h):
    N, M = 18, 10; vs = []; fs = []
    for k in range(M + 1):
        t = k / M; hh = h * math.sin(t * math.pi / 2) ** .8; ww = w * (.82 + .18 * t)
        for i in range(N + 1): u = i / N * 2 - 1; vs.append((u * ww, y + hh * (1 - abs(u) ** 8 * .55), z1 + (z0 - z1) * t))
    for k in range(M):
        for i in range(N): a = k * (N + 1) + i; fs.append([a, a + 1, a + N + 2, a + N + 1])
    sheet(g, 'PAINT', vs, fs)
    for e in (0, N):
        vv = []
        for k in range(M + 1): x, yy, zz = vs[k * (N + 1) + e]; vv += [(x, yy, zz), (x, y - .03, zz)]
        sheet(g, 'PAINT', vv, [[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2] for k in range(M)])
    back = [vs[M * (N + 1) + i] for i in range(N + 1)] + [(w, y - .03, z0), (-w, y - .03, z0)]
    sheet(g, 'black', back, [list(range(len(back)))])
def skirt(g, z0, z1, y0, y1, x):
    for s in S2:
        box(g, 'PAINT', s * (x - .02), s * (x + .02), y0, y1, z0, z1, .018); box(g, 'black', s * (x + .015), s * (x + .03), y0, y0 + .05, z0, z1, .006)
        box(g, 'alu', s * (x + .012), s * (x + .026), y1 - .09, y1 - .06, z0 + .05, z1 - .05, .004)
def sidel(g, z0, z1, y, x, n):
    for s in S2:
        for i in range(n): z = z0 + (z1 - z0) * i / (n - 1); box(g, 'lamp_side', s * x, s * (x + .02), y - .022, y + .022, z - .055, z + .055, .008)
def acc(st, dx, dy, dz, seatz, top):
    g = st + '__toy'
    box(g, 'PAINT', dx - .03, dx + .03, dy + .02, dy + .085, dz - .02, dz + .04, .01); box(g, 'alu', dx - .03, dx + .03, dy + .025, dy + .09, dz - .16, dz - .03, .006); box(g, 'black', dx - .026, dx + .026, dy + .012, dy + .025, dz - .15, dz + .03, .003)
    for s in S2:
        for zz in (.02, -.07, -.13): cyl(g, 'rubber', (dx + s * .022, dy + .014, dz + zz), (dx + s * .034, dy + .014, dz + zz), .014, 14)
    g = st + '__charm'; cyl(g, 'black', (0, top - .02, dz + .18), (0, top - .2, dz + .18), .003, 6)
    for i in range(3): cyl(g, 'leaf', (0, top - .34 + i * .045, dz + .18), (0, top - .26 + i * .045, dz + .18), .055 - i * .013, 12, r2=.005)
    g = st + '__curtain'; N = 40; vs = []
    for i in range(N + 1): x = -1.0 + 2.0 * i / N; zz = seatz + .03 * math.sin(i * 1.5); vs += [(x, top - .05, zz), (x, top - .85, zz)]
    sheet(g, 'tape_red', vs, [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(N)]); cyl(g, 'chrome', (-1.05, top - .04, seatz), (1.05, top - .04, seatz), .012, 10)
lightbar('euro__lightbar', 3.74, 1.35, 1.0, 6); bull('euro__bull', 2.68, .42, 1.5, .92); stacks('euro__stacks', 1.1, -.62, 1.0, 3.75, .1); visor('euro__visor', 2.98, 2.2, 1.18, .28); spoiler('euro__spoiler', 3.66, -.25, 1.1, 1.14, .42)
skirt('euro__skirts', -2.0, -.12, .34, .98, 1.27); sidel('euro__sidelights', -1.9, -.2, .28, 1.24, 7); acc('euro', -.25, 1.99, 1.72, .18, 2.75)
lightbar('us__lightbar', 3.03, .05, .95, 6); bull('us__bull', 3.9, .4, 1.75, .95); stacks('us__stacks', 1.08, -1.28, 1.0, 3.95, .15); visor('us__visor', 2.6, 1.6, 1.0, .34); spoiler('us__spoiler', 2.97, -1.0, .35, 1.08, .55)
skirt('us__skirts', -.95, 1.15, .22, .42, 1.2); sidel('us__sidelights', -.9, 1.1, .95, 1.215, 7); acc('us', -.2, 1.95, 1.3, .42, 2.5)

# ===================== 合併、UV、接觸陰影（頂點 AO）、匯出 =====================
OBJS = {}; UP = FL - 1.28   # 砂石斗照 1.28 的地板建的，整個往上墊
for g in ('dump', 'load_dump'):
    for (gg, m), bms in GROUPS.items():
        if gg == g:
            for bm in bms: bmesh.ops.translate(bm, verts=bm.verts, vec=G(0, UP, 0))
for (g, m), bms in GROUPS.items():
    me = bpy.data.meshes.new(f'{g}__{m}'); out = bmesh.new()
    for bm in bms:
        t = bpy.data.meshes.new('t'); bm.to_mesh(t); out.from_mesh(t); bpy.data.meshes.remove(t); bm.free()
    if '__' not in g:  # 長的面切細，接觸陰影才烘得準
        for L_ in (2.4, 1.2, .7):
            es = [e for e in out.edges if e.calc_length() > L_]
            if es: bmesh.ops.subdivide_edges(out, edges=es, cuts=1, use_grid_fill=False)
    out.normal_update(); uv = out.loops.layers.uv.new('UVMap')
    for fc in out.faces:
        n = fc.normal; fc.smooth = True
        for l in fc.loops:
            p = l.vert.co; gx, gy, gz = p.x, p.z, -p.y
            if m == 'TP_SIDE':
                y0, y1 = (1.36 + UP, TOP + UP) if g == 'dump' else (T0, T1)
                l[uv].uv = (((F - gz) if n.x > 0 else (gz - Rr)) / (F - Rr), (gy - y0) / (y1 - y0))
            elif abs(n.z) >= max(abs(n.x), abs(n.y)): l[uv].uv = (gx, gz)
            elif abs(n.x) > abs(n.y): l[uv].uv = (gz, gy)
            else: l[uv].uv = (gx, gy)
    out.to_mesh(me); out.free(); me.materials.append(MATS[m])
    o = bpy.data.objects.new(f'{g}__{m}', me); bpy.context.scene.collection.objects.link(o); OBJS[(g, m)] = o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    try: bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    except Exception: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .6
def bake(groups, visible):
    for k, o in OBJS.items(): o.hide_render = k[0] not in visible and k[0] not in groups
    for k, o in OBJS.items():
        if k[0] not in groups: continue
        o.data.color_attributes.new('AO', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color_index = 0
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
bake({'chassis', 'guard', 'tail_l', 'tail_r'}, {'box'}); bake({'box', 'skirts'}, {'chassis'}); bake({'flat', 'load_flat'}, {'chassis'}); bake({'dump', 'load_dump'}, {'chassis'})
bake({k[0] for k in OBJS if '__' in k[0]}, set())
def export(path, pick):
    bpy.ops.object.select_all(action='DESELECT')
    for k, o in OBJS.items(): o.hide_render = False; o.select_set(pick(k[0]))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_vertex_color='ACTIVE',
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12, export_copyright='Truck Garage X (original)')
export(os.path.join(OUT, 'semi-trailer.glb'), lambda g: '__' not in g); export(os.path.join(OUT, 'kits.glb'), lambda g: '__' in g)
tri = {}
for (g, m), o in OBJS.items(): o.data.calc_loop_triangles(); tri[g] = tri.get(g, 0) + len(o.data.loop_triangles)
print('TRIS', tri, 'OBJECTS', len(OBJS))
