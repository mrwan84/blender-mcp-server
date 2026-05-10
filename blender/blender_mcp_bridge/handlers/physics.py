"""Physics handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError, BlenderRuntimeError


def _obj(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    return o


def _ensure_rb_world(scene):
    if not scene.rigidbody_world:
        bpy.ops.rigidbody.world_add()


@register("physics.add_rigidbody")
def add_rigidbody(params: dict) -> dict:
    obj = _obj(params.get("object"))
    _ensure_rb_world(bpy.context.scene)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.rigidbody.object_add()
    rb = obj.rigid_body
    rb.type = params.get("type", "ACTIVE")
    rb.collision_shape = params.get("collision_shape", "CONVEX_HULL")
    rb.mass = float(params.get("mass", 1.0))
    rb.friction = float(params.get("friction", 0.5))
    rb.restitution = float(params.get("restitution", 0.0))
    return {"object": obj.name, "type": rb.type, "shape": rb.collision_shape}


@register("physics.add_cloth")
def add_cloth(params: dict) -> dict:
    obj = _obj(params.get("object"))
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    if "Cloth" not in obj.modifiers:
        bpy.ops.object.modifier_add(type="CLOTH")
    mod = obj.modifiers["Cloth"]
    preset = params.get("preset", "cotton")
    # Apply Blender's built-in cloth preset by name
    preset_path = f"presets/cloth/{preset}.py"
    try:
        bpy.ops.script.python_file_run(filepath=preset_path)
    except Exception:
        # Built-in presets aren't always reachable as scripts; tweak directly:
        s = mod.settings
        if preset == "denim":
            s.mass = 1.0
            s.tension_stiffness = 40
        elif preset == "leather":
            s.mass = 0.4
            s.tension_stiffness = 80
        elif preset == "rubber":
            s.mass = 1.0
            s.tension_stiffness = 15
        elif preset == "silk":
            s.mass = 0.15
            s.tension_stiffness = 5
        else:  # cotton (default)
            s.mass = 0.3
            s.tension_stiffness = 15
    if "quality" in params:
        mod.settings.quality = int(params["quality"])
    if params.get("pin_group"):
        mod.settings.vertex_group_mass = params["pin_group"]
    return {"object": obj.name, "preset": preset}


@register("physics.add_fluid")
def add_fluid(params: dict) -> dict:
    obj = _obj(params.get("object"))
    type_ = params.get("type")
    if type_ not in {"DOMAIN", "FLOW", "EFFECTOR"}:
        raise ValidationError(f"invalid fluid type: {type_}")
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    if "Fluid" not in obj.modifiers:
        bpy.ops.object.modifier_add(type="FLUID")
    mod = obj.modifiers["Fluid"]
    mod.fluid_type = type_
    if type_ == "DOMAIN":
        mod.domain_settings.domain_type = params.get("domain_type", "GAS")
    elif type_ == "FLOW":
        mod.flow_settings.flow_type = params.get("flow_type", "SMOKE")
    return {"object": obj.name, "fluid_type": type_}


@register("physics.add_particles")
def add_particles(params: dict) -> dict:
    obj = _obj(params.get("object"))
    name = params.get("name") or "ParticleSystem"
    type_ = params.get("type", "EMITTER")
    if name in obj.particle_systems:
        ps = obj.particle_systems[name]
    else:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.particle_system_add()
        ps = obj.particle_systems[-1]
        ps.name = name
    settings = ps.settings
    settings.type = type_
    settings.count = int(params.get("count", 1000))
    settings.frame_start = int(params.get("frame_start", 1))
    settings.frame_end = int(params.get("frame_end", 200))
    settings.lifetime = int(params.get("lifetime", 50))
    return {"object": obj.name, "particle_system": ps.name, "type": settings.type}


@register("physics.bake")
def bake(params: dict) -> dict:
    obj_name = params.get("object")
    type_ = params.get("type", "ALL")
    scene = bpy.context.scene
    if "frame_start" in params and params["frame_start"] is not None:
        scene.frame_start = int(params["frame_start"])
    if "frame_end" in params and params["frame_end"] is not None:
        scene.frame_end = int(params["frame_end"])

    baked = []
    try:
        if type_ in ("RIGID_BODY", "ALL") and scene.rigidbody_world:
            bpy.ops.ptcache.bake_all(bake=True)
            baked.append("RIGID_BODY")
        if type_ in ("CLOTH", "FLUID", "PARTICLES", "ALL"):
            objs = (
                [bpy.data.objects[obj_name]]
                if obj_name and obj_name in bpy.data.objects
                else list(bpy.data.objects)
            )
            for o in objs:
                for mod in o.modifiers:
                    if (type_ == "CLOTH" or type_ == "ALL") and mod.type == "CLOTH":
                        bpy.context.view_layer.objects.active = o
                        bpy.ops.ptcache.bake({"point_cache": mod.point_cache}, bake=True)
                        baked.append(f"CLOTH:{o.name}")
                    if (type_ == "FLUID" or type_ == "ALL") and mod.type == "FLUID":
                        baked.append(f"FLUID:{o.name}")
                for ps in o.particle_systems if hasattr(o, "particle_systems") else []:
                    if type_ in ("PARTICLES", "ALL"):
                        bpy.context.view_layer.objects.active = o
                        bpy.ops.ptcache.bake({"point_cache": ps.point_cache}, bake=True)
                        baked.append(f"PARTICLES:{o.name}")
    except Exception as exc:
        raise BlenderRuntimeError(f"bake failed: {exc}") from exc
    return {"baked": baked}
