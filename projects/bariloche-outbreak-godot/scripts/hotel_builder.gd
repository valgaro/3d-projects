class_name HotelBuilder
extends Node3D
## Builds the 5 interconnected Hotel Nahuel Huapi rooms from DataLoader.hotel,
## including PBR surfaces, colliders, hotel_props.glb instances, doors, windows,
## signs, paintings, fireplaces, and grounded pickup visuals.

const PROPS_SCENE := preload("res://assets/models/hotel_props.glb")
const WINDOW_SHADER := preload("res://shaders/window_blizzard.gdshader")

var props_root: Node = null
var pickup_nodes: Dictionary = {} # pickup_id -> Node3D
var pickup_highlights: Dictionary = {} # pickup_id -> MeshInstance3D
var diary_nodes: Dictionary = {} # diary_id -> Node3D
var door_nodes: Dictionary = {} # door_id -> Node3D
var fireplace_lights: Array[OmniLight3D] = []
var room_groups: Dictionary = {} # room_id -> Node3D
var desk_mate_node: Node3D = null
var desk_termo_node: Node3D = null

var _stone_mat: StandardMaterial3D
var _carpet_mat: StandardMaterial3D
var _wall_mat: StandardMaterial3D
var _ceil_mat: StandardMaterial3D
var _trim_mat: StandardMaterial3D
var _fire_time := 0.0


func build_all() -> void:
	_init_materials()
	var instance := PROPS_SCENE.instantiate()
	props_root = instance

	var rooms: Dictionary = DataLoader.hotel.get("rooms", {})
	for room_id in rooms.keys():
		var room_def: Dictionary = rooms[room_id]
		var group := Node3D.new()
		group.name = "Room_" + str(room_id)
		add_child(group)
		room_groups[str(room_id)] = group
		_build_room(group, str(room_id), room_def)

	_build_doors()
	_build_pickups()
	_build_diaries()
	_build_room_decor()

	# Free the template scene after cloning its sub-nodes
	props_root.free()
	props_root = null


func _process(delta: float) -> void:
	_fire_time += delta
	for i in range(fireplace_lights.size()):
		var l := fireplace_lights[i]
		if l != null:
			l.light_energy = 2.6 + sin(_fire_time * 7.3 + float(i) * 1.9) * 0.35 + sin(_fire_time * 13.7 + float(i)) * 0.15


func _init_materials() -> void:
	_stone_mat = _make_pbr(
		"res://assets/textures/stone_floor.jpg",
		"res://assets/textures/stone_floor_normal.jpg",
		"res://assets/textures/stone_floor_roughness.jpg",
		Vector3(0.45, 0.45, 0.45),
		0.85
	)
	_carpet_mat = _make_pbr(
		"res://assets/textures/hotel_carpet.jpg",
		"res://assets/textures/hotel_carpet_normal.jpg",
		"res://assets/textures/hotel_carpet_roughness.jpg",
		Vector3(0.55, 0.55, 0.55),
		0.95
	)
	_wall_mat = _make_pbr(
		"res://assets/textures/timber_wall.jpg",
		"res://assets/textures/timber_wall_normal.jpg",
		"res://assets/textures/timber_wall_roughness.jpg",
		Vector3(0.42, 0.42, 0.42),
		0.82
	)
	_ceil_mat = _make_pbr(
		"res://assets/textures/wood_ceiling.jpg",
		"res://assets/textures/wood_ceiling_normal.jpg",
		"res://assets/textures/wood_ceiling_roughness.jpg",
		Vector3(0.45, 0.45, 0.45),
		0.88
	)
	_trim_mat = StandardMaterial3D.new()
	_trim_mat.albedo_color = Color(0.18, 0.11, 0.07)
	_trim_mat.roughness = 0.72


func _make_pbr(albedo_path: String, normal_path: String, rough_path: String, uv_scale: Vector3, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	if ResourceLoader.exists(albedo_path):
		m.albedo_texture = load(albedo_path)
	if ResourceLoader.exists(normal_path):
		m.normal_enabled = true
		m.normal_texture = load(normal_path)
		m.normal_scale = 0.8
	if ResourceLoader.exists(rough_path):
		m.roughness_texture = load(rough_path)
	m.roughness = rough
	m.uv1_triplanar = true
	m.uv1_scale = uv_scale
	return m


func _vec3(arr: Variant) -> Vector3:
	if arr is Array and arr.size() >= 3:
		return Vector3(float(arr[0]), float(arr[1]), float(arr[2]))
	return Vector3.ZERO


func _build_room(parent: Node3D, room_id: String, def: Dictionary) -> void:
	var c := _vec3(def.get("center", [0, 0, 0]))
	var s := _vec3(def.get("size", [10, 4, 10]))
	var floor_mat := _stone_mat if str(def.get("floorTex", "stone")) == "stone" else _carpet_mat

	# Floor + collider
	_add_static_box(parent, "Floor", c + Vector3(0, -0.1, 0), Vector3(s.x + 0.4, 0.2, s.z + 0.4), floor_mat)
	# Ceiling
	_add_visual_box(parent, "Ceiling", c + Vector3(0, s.y + 0.08, 0), Vector3(s.x + 0.4, 0.16, s.z + 0.4), _ceil_mat)

	# Perimeter walls (with colliders) — centered at s * 0.5 matching world.ts
	var wt := 0.25
	_add_static_box(parent, "WallNorth", c + Vector3(0, s.y * 0.5, -s.z * 0.5), Vector3(s.x, s.y, wt), _wall_mat)
	_add_static_box(parent, "WallSouth", c + Vector3(0, s.y * 0.5, s.z * 0.5), Vector3(s.x, s.y, wt), _wall_mat)
	_add_static_box(parent, "WallWest", c + Vector3(-s.x * 0.5, s.y * 0.5, 0), Vector3(wt, s.y, s.z), _wall_mat)
	_add_static_box(parent, "WallEast", c + Vector3(s.x * 0.5, s.y * 0.5, 0), Vector3(wt, s.y, s.z), _wall_mat)

	# Subtle ambient room fill light
	var fill := OmniLight3D.new()
	fill.position = c + Vector3(0, s.y - 0.6, 0)
	fill.light_color = Color(0.76, 0.80, 0.92) if room_id == "east_gallery" else Color(1.0, 0.83, 0.64)
	fill.light_energy = 1.25 if room_id == "lobby" else 0.95
	fill.omni_range = max(s.x, s.z) * 1.15
	fill.omni_attenuation = 1.15
	parent.add_child(fill)

	# Props from hotel_props.glb
	var props: Array = def.get("props", [])
	for p_var in props:
		var p: Dictionary = p_var
		var prop_name := str(p.get("name", ""))
		var p_pos := _vec3(p.get("pos", [0, 0, 0]))
		var rot_y := float(p.get("rotY", 0.0))
		var sc := float(p.get("scale", 1.0))

		if props_root != null:
			var template := props_root.get_node_or_null(prop_name)
			if template != null:
				var clone := template.duplicate() as Node3D
				clone.position = p_pos
				clone.rotation.y = rot_y
				clone.scale = Vector3.ONE * sc
				parent.add_child(clone)
				# Grab references to the existing MateSet & ThermosFlask on the lobby desk
				if room_id == "lobby" and prop_name == "ReceptionDesk":
					var mate_set := clone.get_node_or_null("MateSet") as Node3D
					if mate_set != null:
						desk_mate_node = mate_set
						var thermos := mate_set.get_node_or_null("ThermosFlask") as Node3D
						if thermos != null:
							desk_termo_node = thermos

		# Fireplace glowing embers & warm point light
		if prop_name == "Fireplace":
			var f_light := OmniLight3D.new()
			f_light.position = p_pos + Vector3(0.55 if rot_y > 0 else -0.55, 0.72, 0)
			if abs(rot_y) < 0.2:
				f_light.position = p_pos + Vector3(0, 0.72, 0.55)
			f_light.light_color = Color(1.0, 0.48, 0.16)
			f_light.light_energy = 2.8
			f_light.omni_range = 7.5
			f_light.omni_attenuation = 1.25
			parent.add_child(f_light)
			fireplace_lights.append(f_light)

			var ember := _add_visual_box(parent, "Embers", f_light.position + Vector3(0, -0.35, 0), Vector3(0.55, 0.22, 0.35), _make_emissive(Color(1.0, 0.36, 0.06), 3.0))
			ember.name = "FireplaceEmbers_" + room_id

		# Optional AABB collider
		if p.has("collider"):
			var col_arr: Array = p["collider"]
			var he := _vec3(col_arr)
			var sb := StaticBody3D.new()
			sb.position = p_pos + Vector3(0, he.y, 0)
			sb.rotation.y = rot_y
			var cs := CollisionShape3D.new()
			var box := BoxShape3D.new()
			box.size = he * 2.0
			cs.shape = box
			sb.add_child(cs)
			parent.add_child(sb)

	# Wall sconces
	var sconces: Array = def.get("sconces", [])
	for sc_var in sconces:
		var sc_def: Dictionary = sc_var
		var sp := _vec3(sc_def.get("pos", [0, 2.3, 0]))
		var sr := float(sc_def.get("rotY", 0.0))
		if props_root != null:
			var tmpl := props_root.get_node_or_null("WallSconce")
			if tmpl != null:
				var cl := tmpl.duplicate() as Node3D
				cl.position = sp
				cl.rotation.y = sr
				parent.add_child(cl)
		var sl := OmniLight3D.new()
		sl.position = sp + Vector3(0, 0.1, 0).rotated(Vector3.UP, sr) + Vector3(0, 0, 0.35).rotated(Vector3.UP, sr)
		sl.light_color = Color(1.0, 0.72, 0.38)
		sl.light_energy = 1.1
		sl.omni_range = 6.2
		parent.add_child(sl)


func _build_doors() -> void:
	var doors: Array = DataLoader.hotel.get("doors", [])
	for d_var in doors:
		var d: Dictionary = d_var
		var room_id := str(d.get("room", "lobby"))
		var parent: Node3D = room_groups.get(room_id, self)
		var d_pos := _vec3(d.get("pos", [0, 0, 0]))
		var d_rot := float(d.get("rotY", 0.0))

		var holder := Node3D.new()
		holder.name = "Door_" + str(d.get("id", ""))
		holder.position = d_pos
		holder.rotation.y = d_rot
		if props_root != null:
			var tmpl := props_root.get_node_or_null("HotelDoor")
			if tmpl != null:
				var door_clone := tmpl.duplicate() as Node3D
				# hotel_props.glb stores HotelDoor at catalog offset (32, 0, 0) — zero it out!
				door_clone.position = Vector3.ZERO
				door_clone.rotation = Vector3.ZERO
				door_clone.scale = Vector3.ONE
				holder.add_child(door_clone)
		else:
			_add_visual_box(holder, "DoorSlab", Vector3(0, 1.15, 0), Vector3(1.1, 2.3, 0.1), _trim_mat)
		parent.add_child(holder)
		door_nodes[str(d.get("id", ""))] = holder

		# Brass lock indicator plaque for locked doors (matches world.ts)
		if str(d.get("requiredKey", "")) != "":
			var lock_mat := StandardMaterial3D.new()
			lock_mat.albedo_color = Color(0.85, 0.47, 0.02)
			lock_mat.emission_enabled = true
			lock_mat.emission = Color(0.70, 0.33, 0.04)
			lock_mat.emission_energy_multiplier = 0.8
			lock_mat.metallic = 0.78
			lock_mat.roughness = 0.30
			_add_visual_box(parent, "LockPlaque_" + str(d.get("id", "")), Vector3(d_pos.x, 1.35, d_pos.z), Vector3(0.18, 0.24, 0.16), lock_mat)


func _build_pickups() -> void:
	var pickups: Array = DataLoader.hotel.get("pickups", [])
	var yerba_tex: Texture2D = load("res://assets/art/yerba_mate_pack.jpg") if ResourceLoader.exists("res://assets/art/yerba_mate_pack.jpg") else null

	for p_var in pickups:
		var p: Dictionary = p_var
		var pid := str(p.get("id", ""))
		var room_id := str(p.get("room", "lobby"))
		var item_type := str(p.get("itemType", "ammo_9mm"))
		var p_pos := _vec3(p.get("pos", [0, 0, 0]))
		var parent: Node3D = room_groups.get(room_id, self)

		# Mate & Termo reuse the existing desk models on ReceptionDesk (no duplicate geometry)
		if item_type == "mate" and desk_mate_node != null:
			pickup_nodes[pid] = desk_mate_node
			var hl := _make_ground_ring(parent, p_pos + Vector3(0, -0.02, 0), 0.18, Color(0.64, 0.9, 0.21))
			pickup_highlights[pid] = hl
			continue
		if item_type == "termo" and desk_termo_node != null:
			pickup_nodes[pid] = desk_termo_node
			var hl := _make_ground_ring(parent, p_pos + Vector3(0, -0.02, 0), 0.16, Color(0.45, 0.78, 1.0))
			pickup_highlights[pid] = hl
			continue

		var holder := Node3D.new()
		holder.name = "Pickup_" + pid
		holder.position = p_pos # Grounded on its surface — no floating animation
		parent.add_child(holder)

		var accent := Color(0.95, 0.72, 0.22)
		var item_def: Dictionary = DataLoader.get_item(item_type)
		if item_def.has("accentColor"):
			accent = Color.html(str(item_def["accentColor"]))

		var mesh := MeshInstance3D.new()
		var box := BoxMesh.new()
		var mat := StandardMaterial3D.new()
		mat.albedo_color = accent
		mat.roughness = 0.45

		match item_type:
			"yerba":
				box.size = Vector3(0.22, 0.30, 0.12)
				if yerba_tex != null:
					mat.albedo_texture = yerba_tex
					mat.albedo_color = Color.WHITE
			"kettle":
				var cyl := CylinderMesh.new()
				cyl.top_radius = 0.10
				cyl.bottom_radius = 0.14
				cyl.height = 0.22
				mesh.mesh = cyl
				mat.albedo_color = Color(0.18, 0.19, 0.21)
				mat.metallic = 0.85
				mat.roughness = 0.35
				mesh.position.y = 0.11
			"first_aid":
				var cyl := CylinderMesh.new()
				cyl.top_radius = 0.06
				cyl.bottom_radius = 0.06
				cyl.height = 0.24
				mesh.mesh = cyl
				mat.albedo_color = Color(0.16, 0.78, 0.50)
				mesh.position.y = 0.12
			"study_key", "master_key":
				box.size = Vector3(0.18, 0.04, 0.08)
				mat.albedo_color = Color(0.92, 0.76, 0.24)
				mat.metallic = 0.9
				mesh.position.y = 0.02
			"dagger":
				box.size = Vector3(0.06, 0.04, 0.32)
				mat.albedo_color = Color(0.76, 0.82, 0.88)
				mat.metallic = 0.9
				mesh.position.y = 0.02
			_:
				box.size = Vector3(0.22, 0.10, 0.15)
				mesh.position.y = 0.05

		if mesh.mesh == null:
			mesh.mesh = box
			if item_type == "yerba":
				mesh.position.y = 0.15
		mesh.material_override = mat
		holder.add_child(mesh)

		var ring := _make_ground_ring(holder, Vector3(0, 0.015, 0), 0.22, accent)
		pickup_nodes[pid] = holder
		pickup_highlights[pid] = ring


func _build_diaries() -> void:
	var diaries: Array = DataLoader.hotel.get("diaryPages", [])
	for d_var in diaries:
		var d: Dictionary = d_var
		var did := str(d.get("id", ""))
		var room_id := str(d.get("room", "lobby"))
		var p_pos := _vec3(d.get("pos", [0, 0, 0]))
		var parent: Node3D = room_groups.get(room_id, self)

		var page := _add_visual_box(parent, "Diary_" + did, p_pos + Vector3(0, 0.01, 0), Vector3(0.24, 0.015, 0.32), _make_emissive(Color(0.94, 0.88, 0.74), 0.35))
		page.rotation.y = float(d.get("rotY", 0.0))
		diary_nodes[did] = page


func _build_room_decor() -> void:
	# All 8 Nano Banana storm windows matching projects/bariloche-outbreak/src/world.ts
	# Variant tuning: forest (0.014, 0.22), lake (0.004, 0.26), porch (0.0005, 0.28), ridge (0.002, 0.30)
	_add_window("lobby", Vector3(4.1, 2.38, -5.86), 0.0, Vector2(2.25, 1.85), "res://assets/art/window_lake_storm.jpg", true, 0.004, 0.26)
	_add_window("lobby", Vector3(-3.2, 2.38, 5.86), PI, Vector2(2.4, 1.85), "res://assets/art/window_porch_snow.jpg", true, 0.0005, 0.28)
	_add_window("west_corridor", Vector3(-21.8, 2.28, -3.06), 0.0, Vector2(1.8, 1.55), "res://assets/art/window_forest_storm.jpg", true, 0.014, 0.22)
	_add_window("dining_hall", Vector3(-25.8, 2.42, -25.86), 0.0, Vector2(2.15, 1.95), "res://assets/art/window_lake_storm.jpg", true, 0.004, 0.26)
	_add_window("dining_hall", Vector3(-18.2, 2.42, -25.86), 0.0, Vector2(2.15, 1.95), "res://assets/art/window_lake_storm.jpg", true, 0.004, 0.26)
	_add_window("east_gallery", Vector3(17.4, 2.28, -3.46), 0.0, Vector2(1.75, 1.55), "res://assets/art/window_forest_storm.jpg", true, 0.014, 0.22)
	_add_window("east_gallery", Vector3(24.8, 2.28, 3.46), PI, Vector2(1.75, 1.55), "res://assets/art/window_porch_snow.jpg", false, 0.0005, 0.28)
	_add_window("study", Vector3(19.6, 2.32, -24.86), 0.0, Vector2(2.05, 1.78), "res://assets/art/window_study_ridge.jpg", true, 0.002, 0.30)

	# Signs & framed paintings at exact world.ts coordinates
	_add_frame("lobby", Vector3(0.0, 3.05, -5.85), 0.0, Vector2(2.4, 0.72), "res://assets/art/sign_hotel_lobby.jpg", 0.0, false)
	_add_frame("lobby", Vector3(-3.75, 2.32, -5.84), 0.0, Vector2(1.40, 0.92), "res://assets/art/painting_tronador.jpg", -0.11, true)
	_add_frame("lobby", Vector3(6.84, 2.25, -2.2), -PI * 0.5, Vector2(1.40, 0.92), "res://assets/art/painting_tronador.jpg", 0.14, true)
	_add_frame("west_corridor", Vector3(-23.6, 2.15, -3.05), 0.0, Vector2(1.36, 0.90), "res://assets/art/painting_catedral_cracked.jpg", 0.09, true)
	_add_frame("west_corridor", Vector3(-26.2, 2.86, -3.06), 0.0, Vector2(1.28, 0.72), "res://assets/art/sign_dining_hall.jpg", 0.0, false)
	_add_frame("east_gallery", Vector3(22.1, 2.25, -3.45), 0.0, Vector2(1.42, 0.96), "res://assets/art/painting_founders.jpg", 0.0, true)
	_add_frame("east_gallery", Vector3(26.2, 2.86, -3.46), 0.0, Vector2(1.28, 0.72), "res://assets/art/sign_admin_office.jpg", 0.0, false)

	# Lobby wooden room-key pigeonhole cubby board behind Reception Desk (0, 2.15, -5.83)
	var lobby: Node3D = room_groups.get("lobby", self)
	var kb := Node3D.new()
	kb.name = "KeyCubbyBoard"
	kb.position = Vector3(0.0, 2.15, -5.83)
	_add_visual_box(kb, "Back", Vector3.ZERO, Vector3(1.72, 0.92, 0.07), _trim_mat)
	for r in range(3):
		_add_visual_box(kb, "Shelf_%d" % r, Vector3(0.0, -0.32 + float(r) * 0.30, 0.04), Vector3(1.68, 0.028, 0.12), _trim_mat)
	for col in range(5):
		_add_visual_box(kb, "Div_%d" % col, Vector3(-0.66 + float(col) * 0.33, 0.0, 0.04), Vector3(0.024, 0.88, 0.11), _trim_mat)
	lobby.add_child(kb)


func _add_window(room_id: String, pos: Vector3, rot_y: float, sz: Vector2, tex_path: String, cast_beam: bool = true, sway_amp: float = 0.014, mist_strength: float = 0.22) -> void:
	var parent: Node3D = room_groups.get(room_id, self)
	var g := Node3D.new()
	g.position = pos
	g.rotation.y = rot_y
	parent.add_child(g)

	# Blizzard shader pane
	var pane := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = sz
	pane.mesh = quad
	pane.position.z = 0.03
	var smat := ShaderMaterial.new()
	smat.shader = WINDOW_SHADER
	smat.set_shader_parameter("sway_amp", sway_amp)
	smat.set_shader_parameter("mist_strength", mist_strength)
	if ResourceLoader.exists(tex_path):
		smat.set_shader_parameter("window_tex", load(tex_path))
	pane.material_override = smat
	g.add_child(pane)

	# Deep timber casing, sill, frost rime strip & cross mullions matching world.ts
	var bar := 0.11
	var depth := 0.14
	_add_visual_box(g, "Top", Vector3(0, sz.y * 0.5 + bar * 0.5, 0.05), Vector3(sz.x + bar * 2.4, bar * 1.3, depth), _trim_mat)
	_add_visual_box(g, "Sill", Vector3(0, -sz.y * 0.5 - bar * 0.4, 0.07), Vector3(sz.x + bar * 2.8, bar * 1.1, depth + 0.08), _trim_mat)
	var frost_mat := StandardMaterial3D.new()
	frost_mat.albedo_color = Color(0.84, 0.91, 0.98, 0.82)
	frost_mat.roughness = 0.65
	_add_visual_box(g, "Frost", Vector3(0, -sz.y * 0.5 + 0.02, 0.09), Vector3(sz.x + 0.04, 0.025, 0.09), frost_mat)
	_add_visual_box(g, "SideL", Vector3(-sz.x * 0.5 - bar * 0.5, 0, 0.05), Vector3(bar, sz.y + bar, depth), _trim_mat)
	_add_visual_box(g, "SideR", Vector3(sz.x * 0.5 + bar * 0.5, 0, 0.05), Vector3(bar, sz.y + bar, depth), _trim_mat)
	_add_visual_box(g, "MulV", Vector3(0, 0, 0.055), Vector3(0.045, sz.y, 0.05), _trim_mat)
	_add_visual_box(g, "MulH1", Vector3(0, sz.y * 0.16, 0.055), Vector3(sz.x, 0.045, 0.05), _trim_mat)
	_add_visual_box(g, "MulH2", Vector3(0, -sz.y * 0.18, 0.055), Vector3(sz.x, 0.045, 0.05), _trim_mat)

	# Translucent cyan-blue volumetric moonlight shaft slanting into the room
	if cast_beam:
		var shaft_len := 3.2
		var shaft := MeshInstance3D.new()
		var s_quad := QuadMesh.new()
		s_quad.size = Vector2(sz.x * 0.92, shaft_len)
		shaft.mesh = s_quad
		shaft.position = Vector3(0, -sz.y * 0.35, shaft_len * 0.38)
		shaft.rotation.x = -PI * 0.34
		var shaft_mat := StandardMaterial3D.new()
		shaft_mat.albedo_color = Color(0.55, 0.72, 0.95, 0.08)
		shaft_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		shaft_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		shaft_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		shaft_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		shaft.material_override = shaft_mat
		g.add_child(shaft)


func _add_frame(room_id: String, pos: Vector3, rot_y: float, sz: Vector2, tex_path: String, tilt_z: float = 0.0, gold_border: bool = false) -> void:
	var parent: Node3D = room_groups.get(room_id, self)
	var g := Node3D.new()
	g.position = pos
	g.rotation.y = rot_y
	g.rotation.z = tilt_z
	parent.add_child(g)
	if gold_border:
		_add_visual_box(g, "FrameOuter", Vector3.ZERO, Vector3(sz.x + 0.24, sz.y + 0.24, 0.06), _trim_mat)
		var brass := StandardMaterial3D.new()
		brass.albedo_color = Color(0.76, 0.58, 0.26)
		brass.metallic = 0.85
		brass.roughness = 0.35
		_add_visual_box(g, "FrameInner", Vector3(0, 0, 0.004), Vector3(sz.x + 0.08, sz.y + 0.08, 0.062), brass)
	var mesh := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = sz
	mesh.mesh = quad
	mesh.position.z = 0.04
	var mat := StandardMaterial3D.new()
	if ResourceLoader.exists(tex_path):
		mat.albedo_texture = load(tex_path)
	mat.roughness = 0.56
	mesh.material_override = mat
	g.add_child(mesh)


func set_pickup_collected(pid: String, collected: bool) -> void:
	if pickup_nodes.has(pid):
		var n := pickup_nodes[pid] as Node3D
		if n != null:
			# Hide only the collected desk piece (don't hide ThermosFlask when MateSet is collected)
			n.visible = not collected
	if pickup_highlights.has(pid):
		var h := pickup_highlights[pid] as Node3D
		if h != null:
			h.visible = not collected


func set_diary_collected(did: String, collected: bool) -> void:
	if diary_nodes.has(did):
		var n := diary_nodes[did] as Node3D
		if n != null:
			n.visible = not collected


func set_highlights_visible(visible_flag: bool, collected_pickups: Dictionary) -> void:
	for pid in pickup_highlights.keys():
		var h := pickup_highlights[pid] as Node3D
		if h != null:
			h.visible = visible_flag and not collected_pickups.has(pid)


func _make_ground_ring(parent: Node3D, pos: Vector3, radius: float, color: Color) -> MeshInstance3D:
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = radius * 0.72
	torus.outer_radius = radius
	ring.mesh = torus
	ring.position = pos
	ring.scale = Vector3(1, 0.2, 1)
	var mat := _make_emissive(color, 1.8)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, 0.65)
	ring.material_override = mat
	parent.add_child(ring)
	return ring


func _make_emissive(color: Color, energy: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.emission_enabled = true
	m.emission = color
	m.emission_energy_multiplier = energy
	return m


func _add_visual_box(parent: Node3D, n: String, pos: Vector3, sz: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = n
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi


func _add_static_box(parent: Node3D, n: String, pos: Vector3, sz: Vector3, mat: Material) -> StaticBody3D:
	var sb := StaticBody3D.new()
	sb.name = n
	sb.position = pos
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.material_override = mat
	sb.add_child(mi)
	var cs := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = sz
	cs.shape = shape
	sb.add_child(cs)
	parent.add_child(sb)
	return sb
