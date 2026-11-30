# 車頭模型處理：烘接觸陰影（頂點 AO）、Draco 壓縮；另存一份減面版（手機、LOW 畫質用）。不改外形。
# 用法：blender -b --factory-startup --python tools/blender/process_trucks.py -- <原始 glb> <輸出 glb> [減面比例]
# 原始檔：vinish.dev（CC BY 4.0），授權文字寫回 asset.copyright
import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]; src, dst = a[0], a[1]; ratio = float(a[2]) if len(a) > 2 else 1.0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene; meshes = [o for o in sc.objects if o.type == 'MESH']
sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.device = 'CPU'
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.7
for o in meshes:
    if ratio < 1:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = ratio
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=md.name)
for o in meshes:
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
    o.data.color_attributes.new('AO', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color_index = 0
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    # 輪子自己轉，不吃車身的陰影
    for q in meshes: q.hide_render = (q is not o) if o.name.startswith('Wheel') else q.name.startswith('Wheel') and q is not o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
for q in meshes: q.hide_render = False; q.select_set(True)
n = 'Long-Nose Truck' if 'long' in src else 'Tractor Unit'
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True, export_apply=True, export_vertex_color='ACTIVE',
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12,
    export_copyright=f'"{n}" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: AO baked to vertex colours, Draco compressed')
t = 0
for o in meshes: o.data.calc_loop_triangles(); t += len(o.data.loop_triangles)
print('TRIS', t)
