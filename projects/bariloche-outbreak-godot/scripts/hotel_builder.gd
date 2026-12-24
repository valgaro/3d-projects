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
var fireplace_light_rooms: Array[String] = []
var fire_flames: Array[Node3D] = []
var sconce_lights: Array[OmniLight3D] = []
var sconce_light_rooms: Array[String] = []
var lantern_light: OmniLight3D = null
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
	_build_story_props()

	# Free the template scene after cloning its sub-nodes
	props_root.free()
	props_root = null


func _process(delta: float) -> void:
	_fire_time += delta
	# Animate hearth firelight & flames (bright lively fire in Lobby, dying embers in Study)
	for i in range(fireplace_lights.size()):
		var l := fireplace_lights[i]
		if l == null:
			continue
		var rid := fireplace_light_rooms[i] if i < fireplace_light_rooms.size() else "lobby"
		var base_e := 1.65 if rid == "study" else 4.2
		var flick := sin(_fire_time * 7.3 + float(i) * 1.9) * 0.45 + sin(_fire_time * 13.7 + float(i)) * 0.22 + sin(_fire_time * 23.1) * 0.12
		l.light_energy = maxf(0.4, base_e + flick * (0.45 if rid == "study" else 1.0))

	for i in range(fire_flames.size()):
		var fl := fire_flames[i]
		if fl != null:
			var sc_y := 0.85 + absf(sin(_fire_time * 8.5 + float(i) * 1.7)) * 0.42
			fl.scale = Vector3(1.0 + sin(_fire_time * 6.2 + float(i)) * 0.08, sc_y, 1.0)

	# Animate wall sconces (subtle warm flutter, creepy generator brownout flicker in East Gallery)
	for i in range(sconce_lights.size()):
		var sl := sconce_lights[i]
		if sl == null:
			continue
		var rid := sconce_light_rooms[i] if i < sconce_light_rooms.size() else "lobby"
		if rid == "east_gallery":
			var dip := 1.0
			var cycle := fmod(_fire_time * 1.3 + float(i) * 0.7, 5.2)
			if cycle > 3.6 and cycle < 4.35:
				dip = 0.22 + 0.38 * absf(sin(_fire_time * 31.0 + float(i)))
			sl.light_energy = 2.4 * dip
		else:
			sl.light_energy = 2.55 + sin(_fire_time * 6.8 + float(i) * 2.1) * 0.18

	# Animate Reception Desk kerosene emergency lantern
	if lantern_light != null:
		lantern_light.light_energy = 1.85 + sin(_fire_time * 5.6) * 0.14 + sin(_fire_time * 12.3) * 0.06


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

	# Minimal cool moonlight bounce only — lamps, fire, and flashlight drive real illumination
	var fill := OmniLight3D.new()
	fill.position = c + Vector3(0, s.y - 0.55, 0)
	fill.light_color = Color(0.32, 0.45, 0.65)
	fill.light_energy = 0.22 if room_id == "lobby" else 0.14
	fill.omni_range = maxf(s.x, s.z) * 0.95
	fill.omni_attenuation = 1.6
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
				if room_id == "lobby" and prop_name == "ReceptionDesk":
					var mate_set := clone.get_node_or_null("MateSet") as Node3D
					if mate_set != null:
						desk_mate_node = mate_set
						var thermos := mate_set.get_node_or_null("ThermosFlask") as Node3D
						if thermos != null:
							desk_termo_node = thermos

		# Fireplace: real dynamic orange-red firelight with shadows + animated flame cones
		if prop_name == "Fireplace":
			var is_dying := (room_id == "study")
			var f_offset := Vector3(0.55 if rot_y > 0 else -0.55, 0.78, 0)
			if absf(rot_y) < 0.2:
				f_offset = Vector3(0, 0.78, 0.55)
			var f_light := OmniLight3D.new()
			f_light.position = p_pos + f_offset
			f_light.light_color = Color(1.0, 0.30, 0.09) if is_dying else Color(1.0, 0.43, 0.12)
			f_light.light_energy = 1.65 if is_dying else 4.2
			f_light.omni_range = 8.5 if is_dying else 14.5
			f_light.omni_attenuation = 1.35
			f_light.shadow_enabled = true
			parent.add_child(f_light)
			fireplace_lights.append(f_light)
			fireplace_light_rooms.append(room_id)

			var ember := _add_visual_box(parent, "Embers", f_light.position + Vector3(0, -0.40, 0), Vector3(0.58, 0.18, 0.36), _make_emissive(Color(1.0, 0.28, 0.04), 1.8 if is_dying else 3.8))
			ember.name = "FireplaceEmbers_" + room_id

			# Layered animated flame cones inside hearth
			var flame_count := 2 if is_dying else 4
			for fi in range(flame_count):
				var flame := MeshInstance3D.new()
				var fc := CylinderMesh.new()
				fc.top_radius = 0.01
				fc.bottom_radius = 0.09 + float(fi % 2) * 0.03
				fc.height = 0.30 if is_dying else 0.52
				flame.mesh = fc
				flame.material_override = _make_emissive(Color(1.0, 0.52, 0.10) if fi % 2 == 0 else Color(1.0, 0.76, 0.22), 2.8 if is_dying else 4.8)
				flame.position = f_light.position + Vector3((float(fi) - 1.5) * 0.09, -0.22, (float(fi % 2) - 0.5) * 0.08)
				parent.add_child(flame)
				fire_flames.append(flame)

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

	# Wall sconces: warm glowing amber practical lamps casting real pools of light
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
		sl.position = sp + Vector3(0, 0.12, 0).rotated(Vector3.UP, sr) + Vector3(0, 0, 0.42).rotated(Vector3.UP, sr)
		sl.light_color = Color(1.0, 0.58, 0.24)
		sl.light_energy = 2.55
		sl.omni_range = 11.5
		sl.omni_attenuation = 1.45
		sl.shadow_enabled = (room_id == "lobby")
		parent.add_child(sl)
		sconce_lights.append(sl)
		sconce_light_rooms.append(room_id)
		# Glowing bulb shade core
		var bulb := MeshInstance3D.new()
		var bs := SphereMesh.new()
		bs.radius = 0.075
		bs.height = 0.15
		bulb.mesh = bs
		bulb.material_override = _make_emissive(Color(1.0, 0.72, 0.34), 3.6)
		bulb.position = sp + Vector3(0, 0.12, 0.10).rotated(Vector3.UP, sr)
		parent.add_child(bulb)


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


func _build_story_props() -> void:
	var lobby: Node3D = room_groups.get("lobby", self)
	var west: Node3D = room_groups.get("west_corridor", self)
	var dining: Node3D = room_groups.get("dining_hall", self)
	var east: Node3D = room_groups.get("east_gallery", self)

	var leather := StandardMaterial3D.new()
	leather.albedo_color = Color(0.27, 0.13, 0.10)
	leather.roughness = 0.58
	var dark_wood := StandardMaterial3D.new()
	dark_wood.albedo_color = Color(0.18, 0.11, 0.07)
	dark_wood.roughness = 0.70
	var walnut := StandardMaterial3D.new()
	walnut.albedo_color = Color(0.23, 0.13, 0.08)
	walnut.roughness = 0.52
	var brass := StandardMaterial3D.new()
	brass.albedo_color = Color(0.77, 0.61, 0.34)
	brass.metallic = 0.85
	brass.roughness = 0.30
	var enamel := StandardMaterial3D.new()
	enamel.albedo_color = Color(0.09, 0.09, 0.11)
	enamel.metallic = 0.72
	enamel.roughness = 0.28
	var bark := StandardMaterial3D.new()
	bark.albedo_color = Color(0.25, 0.16, 0.10)
	bark.roughness = 0.90
	var pot_mat := StandardMaterial3D.new()
	pot_mat.albedo_color = Color(0.37, 0.20, 0.13)
	pot_mat.roughness = 0.72
	var leaf_dark := StandardMaterial3D.new()
	leaf_dark.albedo_color = Color(0.09, 0.22, 0.13)
	leaf_dark.roughness = 0.78
	var leaf_light := StandardMaterial3D.new()
	leaf_light.albedo_color = Color(0.14, 0.30, 0.18)
	leaf_light.roughness = 0.72

	# 1. Woven Patagonian lobby rugs from floorZones
	for z_var in DataLoader.hotel.get("floorZones", []):
		var z: Dictionary = z_var
		if str(z.get("room", "")) == "lobby" and str(z.get("surface", "")) == "carpet":
			var c_arr: Array = z.get("center", [0, 0])
			var s_arr: Array = z.get("size", [2, 2])
			var rug := _add_visual_box(lobby, "LobbyRug", Vector3(float(c_arr[0]), 0.014, float(c_arr[1])), Vector3(float(s_arr[0]), 0.02, float(s_arr[1])), _carpet_mat)
			rug.rotation.y = float(z.get("rotY", 0.0))

	# 2. Two plush leather armchairs with colliders
	for cfg in [
		[Vector3(-4.2, 0, -4.4), 0.55],
		[Vector3(-3.7, 0, 1.35), 2.35],
	]:
		var g := Node3D.new()
		g.position = cfg[0]
		g.rotation.y = float(cfg[1])
		_add_visual_box(g, "Base", Vector3(0, 0.16, 0), Vector3(0.76, 0.28, 0.72), dark_wood)
		_add_visual_box(g, "Seat", Vector3(0, 0.42, 0), Vector3(0.84, 0.24, 0.80), leather)
		_add_visual_box(g, "Back", Vector3(0, 0.76, -0.32), Vector3(0.84, 0.64, 0.20), leather)
		_add_visual_box(g, "ArmL", Vector3(-0.38, 0.56, 0), Vector3(0.16, 0.36, 0.80), leather)
		_add_visual_box(g, "ArmR", Vector3(0.38, 0.56, 0), Vector3(0.16, 0.36, 0.80), leather)
		lobby.add_child(g)
		var sb := StaticBody3D.new()
		sb.position = cfg[0] + Vector3(0, 0.5, 0)
		var cs := CollisionShape3D.new()
		var box := BoxShape3D.new()
		box.size = Vector3(0.9, 1.0, 0.9)
		cs.shape = box
		sb.add_child(cs)
		lobby.add_child(sb)

	# 3. Overturned WoodenChair near the fireplace
	if props_root != null:
		var chair_tmpl := props_root.get_node_or_null("WoodenChair")
		if chair_tmpl != null:
			var tipped := chair_tmpl.duplicate() as Node3D
			tipped.position = Vector3(-2.55, 0.26, -1.25)
			tipped.rotation = Vector3(PI * 0.5 - 0.08, 0.65, 0.35)
			lobby.add_child(tipped)

	# 4. Firewood log rack beside hearth
	var log_rack := Node3D.new()
	log_rack.position = Vector3(-5.7, 0, -0.45)
	for i in range(5):
		var log_m := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.065
		cyl.bottom_radius = 0.072
		cyl.height = 0.58
		log_m.mesh = cyl
		log_m.material_override = bark
		log_m.rotation.z = PI * 0.5
		log_m.position = Vector3(0, 0.08 + float(i / 3) * 0.11, -0.14 + float(i % 3) * 0.13)
		log_rack.add_child(log_m)
	lobby.add_child(log_rack)

	# 5. Overturned brass luggage trolley + collider + 2 suitcases
	var trolley := Node3D.new()
	trolley.position = Vector3(3.2, 0.34, 2.3)
	trolley.rotation = Vector3(PI * 0.5 - 0.14, -0.52, 0.18)
	_add_visual_box(trolley, "Deck", Vector3.ZERO, Vector3(1.12, 0.09, 0.64), dark_wood)
	for bx in [-0.48, 0.48]:
		var bar := MeshInstance3D.new()
		var bc := CylinderMesh.new()
		bc.top_radius = 0.025
		bc.bottom_radius = 0.025
		bc.height = 1.35
		bar.mesh = bc
		bar.material_override = brass
		bar.position = Vector3(bx, 0.68, 0)
		trolley.add_child(bar)
	var t_bar := MeshInstance3D.new()
	var tbc := CylinderMesh.new()
	tbc.top_radius = 0.025
	tbc.bottom_radius = 0.025
	tbc.height = 1.0
	t_bar.mesh = tbc
	t_bar.material_override = brass
	t_bar.rotation.z = PI * 0.5
	t_bar.position = Vector3(0, 1.35, 0)
	trolley.add_child(t_bar)
	lobby.add_child(trolley)
	var tsb := StaticBody3D.new()
	tsb.position = Vector3(3.2, 0.42, 2.3)
	var tcs := CollisionShape3D.new()
	var tbox := BoxShape3D.new()
	tbox.size = Vector3(1.36, 0.84, 1.04)
	tcs.shape = tbox
	tsb.add_child(tcs)
	lobby.add_child(tsb)

	var case1_mat := StandardMaterial3D.new()
	case1_mat.albedo_color = Color(0.36, 0.21, 0.13)
	case1_mat.roughness = 0.64
	var case2_mat := StandardMaterial3D.new()
	case2_mat.albedo_color = Color(0.17, 0.21, 0.25)
	case2_mat.roughness = 0.68
	var sc1 := _add_visual_box(lobby, "Suitcase1", Vector3(2.45, 0.10, 2.75), Vector3(0.56, 0.20, 0.40), case1_mat)
	sc1.rotation.y = 0.48
	var sc2 := _add_visual_box(lobby, "Suitcase2", Vector3(3.95, 0.09, 1.85), Vector3(0.48, 0.18, 0.34), case2_mat)
	sc2.rotation.y = -0.75

	# 6. Leaning vintage wooden skis near south porch window
	var ski_mat := StandardMaterial3D.new()
	ski_mat.albedo_color = Color(0.44, 0.22, 0.11)
	ski_mat.roughness = 0.48
	for s in range(2):
		var ski := _add_visual_box(lobby, "Ski_%d" % s, Vector3(-4.85 + float(s) * 0.14, 0.80, 5.55), Vector3(0.09, 1.65, 0.025), ski_mat)
		ski.rotation = Vector3(-0.18, 0.0, 0.06 - float(s) * 0.10)

	# 7. Three potted alpine cypress plants
	for pcfg in [
		[Vector3(-3.0, 0.0, -5.2), false],
		[Vector3(2.35, 0.0, -5.2), false],
		[Vector3(5.75, 0.24, 4.15), true],
	]:
		var pg := Node3D.new()
		pg.position = pcfg[0]
		if bool(pcfg[1]):
			pg.rotation = Vector3(0.15, 0.4, 1.32)
		var pot := MeshInstance3D.new()
		var pc := CylinderMesh.new()
		pc.top_radius = 0.25
		pc.bottom_radius = 0.17
		pc.height = 0.44
		pot.mesh = pc
		pot.material_override = pot_mat
		pot.position.y = 0.22
		pg.add_child(pot)
		for tier in range(3):
			var crown := MeshInstance3D.new()
			var cone := CylinderMesh.new()
			cone.top_radius = 0.03
			cone.bottom_radius = 0.30 - float(tier) * 0.06
			cone.height = 0.38 - float(tier) * 0.04
			crown.mesh = cone
			crown.material_override = leaf_dark if tier % 2 == 0 else leaf_light
			crown.position.y = 0.60 + float(tier) * 0.24
			pg.add_child(crown)
		lobby.add_child(pg)

	# 8. Save-desk Typewriter (1.68, 1.15, -3.62)
	var tw := Node3D.new()
	tw.position = Vector3(1.68, 1.15, -3.62)
	tw.rotation.y = -0.26
	_add_visual_box(tw, "Body", Vector3(0, 0.055, 0), Vector3(0.36, 0.11, 0.30), enamel)
	_add_visual_box(tw, "Hood", Vector3(0, 0.13, -0.06), Vector3(0.34, 0.09, 0.14), enamel)
	var paper := _add_visual_box(tw, "Paper", Vector3(0, 0.26, -0.115), Vector3(0.22, 0.20, 0.006), _make_emissive(Color(0.91, 0.87, 0.77), 0.12))
	paper.rotation.x = -0.28
	lobby.add_child(tw)

	# 9. Brass Kerosene Emergency Lantern (-0.52, 1.15, -3.52)
	var lantern := Node3D.new()
	lantern.position = Vector3(-0.52, 1.15, -3.52)
	var lb := MeshInstance3D.new()
	var lbc := CylinderMesh.new()
	lbc.top_radius = 0.088
	lbc.bottom_radius = 0.102
	lbc.height = 0.08
	lb.mesh = lbc
	lb.material_override = brass
	lb.position.y = 0.04
	lantern.add_child(lb)
	var lg := MeshInstance3D.new()
	var lgc := CylinderMesh.new()
	lgc.top_radius = 0.068
	lgc.bottom_radius = 0.072
	lgc.height = 0.17
	lg.mesh = lgc
	lg.material_override = _make_emissive(Color(1.0, 0.72, 0.32), 1.6)
	lg.position.y = 0.16
	lantern.add_child(lg)
	var l_light := OmniLight3D.new()
	l_light.position = Vector3(0, 0.24, 0)
	l_light.light_color = Color(1.0, 0.64, 0.24)
	l_light.light_energy = 1.85
	l_light.omni_range = 5.6
	l_light.omni_attenuation = 1.4
	l_light.shadow_enabled = true
	lantern.add_child(l_light)
	lantern_light = l_light
	lobby.add_child(lantern)

	# 10. Vintage 1950s AM Tabletop Radio at LOBBY_RADIO_POS (-1.48, 1.15, -3.64)
	var r_arr: Array = DataLoader.hotel.get("lobbyRadioPos", [-1.48, 1.15, -3.64])
	var radio := Node3D.new()
	radio.name = "ReceptionVintageRadio"
	radio.position = Vector3(float(r_arr[0]), float(r_arr[1]), float(r_arr[2]))
	radio.rotation.y = 0.28

	var bakelite := StandardMaterial3D.new()
	bakelite.albedo_color = Color(0.10, 0.07, 0.055)
	bakelite.roughness = 0.36
	bakelite.metallic = 0.14

	var chrome := StandardMaterial3D.new()
	chrome.albedo_color = Color(0.84, 0.86, 0.89)
	chrome.roughness = 0.22
	chrome.metallic = 0.88

	_add_visual_box(radio, "Base", Vector3(0, 0.013, 0), Vector3(0.47, 0.026, 0.24), dark_wood)
	_add_visual_box(radio, "Body", Vector3(0, 0.152, 0), Vector3(0.44, 0.255, 0.22), walnut)
	_add_visual_box(radio, "TopLip", Vector3(0, 0.291, 0), Vector3(0.415, 0.024, 0.195), walnut)
	_add_visual_box(radio, "FrontBezel", Vector3(0, 0.155, 0.107), Vector3(0.395, 0.21, 0.014), bakelite)

	# Woven speaker grille texture (128x96)
	var grille_img := Image.create(128, 96, false, Image.FORMAT_RGBA8)
	grille_img.fill(Color(0.24, 0.18, 0.11))
	for gy in range(0, 96, 4):
		for gx in range(128):
			grille_img.set_pixel(gx, gy, Color(0.36, 0.27, 0.18))
			if gy + 1 < 96:
				grille_img.set_pixel(gx, gy + 1, Color(0.36, 0.27, 0.18))
	for gx in range(0, 128, 6):
		for gy in range(96):
			grille_img.set_pixel(gx, gy, Color(0.17, 0.12, 0.07))
			if gx + 1 < 128:
				grille_img.set_pixel(gx + 1, gy, Color(0.17, 0.12, 0.07))
	var grille_mat := StandardMaterial3D.new()
	grille_mat.albedo_texture = ImageTexture.create_from_image(grille_img)
	grille_mat.roughness = 0.9
	grille_mat.metallic = 0.05
	_add_visual_box(radio, "SpeakerGrille", Vector3(-0.082, 0.156, 0.115), Vector3(0.20, 0.165, 0.004), grille_mat)
	for si in range(-2, 3):
		_add_visual_box(radio, "Slat_%d" % si, Vector3(-0.082, 0.156 + float(si) * 0.032, 0.118), Vector3(0.205, 0.008, 0.009), brass)

	# Glowing amber AM tuning dial texture (160x80)
	var dial_img := Image.create(160, 80, false, Image.FORMAT_RGBA8)
	for dx in range(160):
		var u := float(dx) / 159.0
		var col := Color(0.78, 0.45, 0.11).lerp(Color(0.96, 0.72, 0.34), 1.0 - absf(u * 2.0 - 1.0))
		for dy in range(80):
			if dx < 5 or dx > 154 or dy < 5 or dy > 74:
				dial_img.set_pixel(dx, dy, Color(0.20, 0.11, 0.04))
			elif dy >= 44 and dy <= 45 and dx >= 14 and dx <= 146:
				dial_img.set_pixel(dx, dy, Color(0.18, 0.09, 0.03))
			elif dx >= 92 and dx <= 94 and dy >= 12 and dy <= 68:
				dial_img.set_pixel(dx, dy, Color(0.73, 0.11, 0.11))
			else:
				dial_img.set_pixel(dx, dy, col)
	for tx in range(18, 143, 12):
		var tall := 14 if ((tx - 18) % 24 == 0) else 8
		for ty in range(44 - tall, 44):
			dial_img.set_pixel(tx, ty, Color(0.18, 0.09, 0.03))
			dial_img.set_pixel(tx + 1, ty, Color(0.18, 0.09, 0.03))
	var dial_tex := ImageTexture.create_from_image(dial_img)
	var dial_mat := StandardMaterial3D.new()
	dial_mat.albedo_texture = dial_tex
	dial_mat.emission_enabled = true
	dial_mat.emission = Color(1.0, 0.62, 0.22)
	dial_mat.emission_texture = dial_tex
	dial_mat.emission_energy_multiplier = 1.35
	dial_mat.roughness = 0.22
	_add_visual_box(radio, "DialWindow", Vector3(0.112, 0.194, 0.116), Vector3(0.148, 0.088, 0.008), dial_mat)
	_add_visual_box(radio, "DialFrameTop", Vector3(0.112, 0.240, 0.118), Vector3(0.156, 0.008, 0.010), brass)
	_add_visual_box(radio, "DialFrameBot", Vector3(0.112, 0.148, 0.118), Vector3(0.156, 0.008, 0.010), brass)

	# Tuning knobs + brass center caps
	for kx in [0.068, 0.152]:
		var knob := MeshInstance3D.new()
		var km := CylinderMesh.new()
		km.top_radius = 0.022
		km.bottom_radius = 0.024
		km.height = 0.024
		km.radial_segments = 14
		knob.mesh = km
		knob.material_override = bakelite
		knob.rotation.x = PI * 0.5
		knob.position = Vector3(float(kx), 0.092, 0.120)
		radio.add_child(knob)
		var cap := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.010
		cm.bottom_radius = 0.010
		cm.height = 0.027
		cm.radial_segments = 10
		cap.mesh = cm
		cap.material_override = brass
		cap.rotation.x = PI * 0.5
		cap.position = Vector3(float(kx), 0.092, 0.121)
		radio.add_child(cap)

	# Pilot lamp
	var pilot := MeshInstance3D.new()
	var pm := SphereMesh.new()
	pm.radius = 0.007
	pm.height = 0.014
	pilot.mesh = pm
	pilot.material_override = _make_emissive(Color(1.0, 0.67, 0.23), 2.2)
	pilot.position = Vector3(0.110, 0.092, 0.119)
	radio.add_child(pilot)

	# Angled chrome telescoping antenna + tip
	var ant := MeshInstance3D.new()
	var am := CylinderMesh.new()
	am.top_radius = 0.003
	am.bottom_radius = 0.005
	am.height = 0.36
	am.radial_segments = 8
	ant.mesh = am
	ant.material_override = chrome
	ant.position = Vector3(-0.175, 0.44, -0.075)
	ant.rotation.z = 0.16
	ant.rotation.x = -0.10
	radio.add_child(ant)
	var ant_tip := MeshInstance3D.new()
	var atm := SphereMesh.new()
	atm.radius = 0.008
	atm.height = 0.016
	ant_tip.mesh = atm
	ant_tip.material_override = chrome
	ant_tip.position = Vector3(-0.204, 0.615, -0.093)
	radio.add_child(ant_tip)

	# Subtle warm glow on the desk right in front of the radio dial
	var dial_light := OmniLight3D.new()
	dial_light.position = Vector3(0.08, 0.19, 0.22)
	dial_light.light_color = Color(1.0, 0.64, 0.24)
	dial_light.light_energy = 0.48
	dial_light.omni_range = 1.6
	dial_light.omni_attenuation = 1.6
	radio.add_child(dial_light)

	lobby.add_child(radio)

	# 11. Scattered loose papers on Lobby floor
	var paper_mat := _make_emissive(Color(0.88, 0.84, 0.74), 0.08)
	for pp in [
		[Vector3(-1.4, 0.012, -1.6), 0.4],
		[Vector3(1.1, 0.012, 0.8), -0.7],
		[Vector3(-0.6, 0.012, 2.3), 1.1],
		[Vector3(2.8, 0.012, -1.1), 0.2],
	]:
		var sh := _add_visual_box(lobby, "Paper", pp[0], Vector3(0.21, 0.008, 0.29), paper_mat)
		sh.rotation.y = float(pp[1])

	# 12. West Corridor porcelain shards beside side table (-20.5, -2.4)
	var shard_mat := StandardMaterial3D.new()
	shard_mat.albedo_color = Color(0.80, 0.84, 0.88)
	shard_mat.roughness = 0.28
	for sh in [
		Vector3(-19.75, 0.02, -2.35),
		Vector3(-19.55, 0.02, -2.12),
		Vector3(-19.95, 0.02, -2.02),
		Vector3(-19.62, 0.02, -2.55),
	]:
		_add_visual_box(west, "Shard", sh, Vector3(0.08, 0.03, 0.08), shard_mat)

	# 13. East Gallery scarf on side table (22.0, 2.7) & barricade crate
	var scarf_mat := StandardMaterial3D.new()
	scarf_mat.albedo_color = Color(0.23, 0.30, 0.39)
	scarf_mat.roughness = 0.88
	var scarf := _add_visual_box(east, "Scarf", Vector3(21.65, 0.80, 2.68), Vector3(0.32, 0.035, 0.16), scarf_mat)
	scarf.rotation.y = 0.35
	var crate_mat := StandardMaterial3D.new()
	crate_mat.albedo_color = Color(0.29, 0.20, 0.13)
	crate_mat.roughness = 0.86
	_add_visual_box(east, "BarricadeCrate", Vector3(28.1, 0.31, 0.8), Vector3(0.75, 0.62, 0.65), crate_mat)

	# 14. Dining Hall china plates & wrought-iron candleholders on banquet table
	var china_mat := StandardMaterial3D.new()
	china_mat.albedo_color = Color(0.90, 0.88, 0.84)
	china_mat.roughness = 0.32
	for px in [-23.4, -22.2, -21.0]:
		for pz in [-20.45, -19.55]:
			var plate := MeshInstance3D.new()
			var plc := CylinderMesh.new()
			plc.top_radius = 0.14
			plc.bottom_radius = 0.10
			plc.height = 0.022
			plate.mesh = plc
			plate.material_override = china_mat
			plate.position = Vector3(px, 0.88, pz)
			dining.add_child(plate)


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
