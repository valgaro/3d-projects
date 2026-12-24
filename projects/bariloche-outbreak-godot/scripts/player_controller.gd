class_name PlayerController
extends CharacterBody3D
## Argentine Gendarme Nacional player controller using the original web game's
## Quaternius 65-bone avatar.glb + player_anims.glb mocap animations.
## Matches the web game's classic Resident-Evil tank controls exactly:
##   W/Up = forward, S/Down = back, A/Left = turn left, D/Right = turn right,
##   Shift = sprint, F or (S/Down + Shift) = 180° Quick-Turn,
##   J or Right-Click = Aim (feet planted, tight turn), Space/Left-Click = Fire,
##   Q = Shove, E = Interact, R = Reload.

const AVATAR_SCENE := preload("res://assets/models/avatar.glb")
const ANIMS_SCENE := preload("res://assets/models/player_anims.glb")

const WALK_SPEED := 2.85
const RUN_SPEED := 4.25
const BACK_SPEED := 1.75
const TURN_SPEED := 2.75
const AIM_TURN_SPEED := 2.05
const QUICK_TURN_DURATION := 0.26
const QUICK_TURN_COOLDOWN := 0.52
const GRAVITY := 18.0

var model_root: Node3D = null
var anim_player: AnimationPlayer = null
var _current_anim := ""
var _death_pose_locked := false
var flashlight_spot: SpotLight3D = null
var muzzle_light: OmniLight3D = null
var breath_particles: GPUParticles3D = null

var is_dead := false
var is_aiming := false
var is_grabbed := false
var is_running := false

var quick_turn_active := false
var _quick_turn_elapsed := 0.0
var _quick_turn_start_yaw := 0.0
var _quick_turn_cooldown := 0.0

var _smooth_turn_vel := 0.0
var _smooth_fwd_vel := 0.0
var _muzzle_timer := 0.0
var _hurt_timer := 0.0
var _shoot_timer := 0.0
var _reload_timer := 0.0
var _shove_timer := 0.0
var _footstep_timer := 0.0

signal footstep_triggered()


func _ready() -> void:
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.34
	cap.height = 1.72
	cs.shape = cap
	cs.position.y = 0.86
	add_child(cs)

	model_root = AVATAR_SCENE.instantiate() as Node3D
	if model_root != null:
		model_root.name = "GendarmeModel"
		model_root.rotation.y = PI
		add_child(model_root)
		_normalize_character_height(model_root, 1.85)
		_style_as_gendarme(model_root)
		_attach_player_animations(model_root)
		_play_anim("Idle", 0.0, true)

	flashlight_spot = SpotLight3D.new()
	# Place origin ahead of the character's hand/body so it never self-shadows the beam
	flashlight_spot.position = Vector3(0.24, 1.38, -0.62)
	flashlight_spot.light_color = Color.html("#fff2d2")
	flashlight_spot.light_energy = 5.4
	flashlight_spot.spot_range = 21.0
	flashlight_spot.spot_angle = 36.0
	flashlight_spot.spot_attenuation = 1.25
	flashlight_spot.shadow_enabled = true
	add_child(flashlight_spot)

	muzzle_light = OmniLight3D.new()
	muzzle_light.position = Vector3(0.22, 1.32, -0.65)
	muzzle_light.light_color = Color(1.0, 0.78, 0.35)
	muzzle_light.light_energy = 0.0
	muzzle_light.omni_range = 6.5
	add_child(muzzle_light)

	_setup_cold_breath()


func _normalize_character_height(root_node: Node3D, target_h: float) -> void:
	var first := true
	var bounds := AABB()
	var stack: Array = [[root_node, Transform3D.IDENTITY]]
	while not stack.is_empty():
		var item: Array = stack.pop_back()
		var cur: Node = item[0]
		var xf: Transform3D = item[1]
		if cur is Node3D and cur != root_node:
			xf = xf * (cur as Node3D).transform
		if cur is MeshInstance3D and (cur as MeshInstance3D).mesh != null:
			var a: AABB = xf * (cur as MeshInstance3D).mesh.get_aabb()
			if first:
				bounds = a
				first = false
			else:
				bounds = bounds.merge(a)
		for ch in cur.get_children():
			stack.append([ch, xf])
	if not first and bounds.size.y > 0.1:
		var s: float = target_h / bounds.size.y
		root_node.scale = Vector3.ONE * s
		root_node.position.y = -bounds.position.y * s


func _style_as_gendarme(root_node: Node) -> void:
	for c in root_node.get_children():
		if c is MeshInstance3D:
			var mi := c as MeshInstance3D
			var n := mi.name
			var mat := StandardMaterial3D.new()
			if n == "Hair_SimpleParted" or n == "Hair_Beard" or n == "Eyebrows":
				mat.albedo_color = Color(0.13, 0.09, 0.06)
				mat.roughness = 0.78
				mi.material_override = mat
			elif n == "Male_Peasant_Body" or n == "Male_Peasant_Arms":
				mat.albedo_color = Color(0.24, 0.29, 0.20)
				mat.roughness = 0.85
				var jtex := "res://assets/models/gendarme_gendarme_jacket_albedo.webp"
				if ResourceLoader.exists(jtex):
					mat.albedo_texture = load(jtex)
					mat.albedo_color = Color.WHITE
				mi.material_override = mat
			elif n == "Male_Peasant_Legs":
				mat.albedo_color = Color(0.15, 0.17, 0.15)
				mat.roughness = 0.88
				var ptex := "res://assets/models/gendarme_gendarme_pants_albedo.webp"
				if ResourceLoader.exists(ptex):
					mat.albedo_texture = load(ptex)
					mat.albedo_color = Color.WHITE
				mi.material_override = mat
			elif n == "Male_Peasant_Feet":
				mat.albedo_color = Color(0.11, 0.09, 0.07)
				mat.roughness = 0.62
				var btex := "res://assets/models/gendarme_combat_boot_albedo.webp"
				if ResourceLoader.exists(btex):
					mat.albedo_texture = load(btex)
					mat.albedo_color = Color.WHITE
				mi.material_override = mat
			elif n == "SuperHero_Male":
				mat.albedo_color = Color(0.76, 0.57, 0.44)
				mat.roughness = 0.68
				mi.material_override = mat
		_style_as_gendarme(c)


func _attach_player_animations(root_node: Node) -> void:
	var anim_inst := ANIMS_SCENE.instantiate()
	if anim_inst == null:
		return
	var src_ap := _find_anim_player(anim_inst)
	if src_ap == null:
		anim_inst.free()
		return

	anim_player = AnimationPlayer.new()
	anim_player.name = "PlayerAnimPlayer"
	root_node.add_child(anim_player)

	var skel := root_node.get_node_or_null("Armature/Skeleton3D") as Skeleton3D
	var lib := AnimationLibrary.new()
	for anim_name in src_ap.get_animation_list():
		var src_a := src_ap.get_animation(anim_name)
		if src_a == null:
			continue
		var a := src_a.duplicate(true) as Animation
		if skel != null:
			for t in range(a.get_track_count() - 1, -1, -1):
				var np := str(a.track_get_path(t))
				var parts := np.split("/")
				var bone_name := parts[parts.size() - 1].split(":")[0]
				if skel.find_bone(bone_name) >= 0:
					a.track_set_path(t, NodePath("Armature/Skeleton3D:" + bone_name))
				else:
					a.remove_track(t)
		lib.add_animation(anim_name, a)
	anim_player.add_animation_library("", lib)
	anim_inst.free()


func _find_anim_player(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer:
		return n
	for c in n.get_children():
		var r := _find_anim_player(c)
		if r != null:
			return r
	return null


func _play_anim(anim_name: String, blend: float = 0.18, loop: bool = false) -> void:
	if anim_player == null or _death_pose_locked:
		return
	if _current_anim == anim_name:
		return
	if not anim_player.has_animation(anim_name):
		return
	var a := anim_player.get_animation(anim_name)
	if a != null:
		a.loop_mode = Animation.LOOP_LINEAR if loop else Animation.LOOP_NONE
	anim_player.play(anim_name, blend)
	_current_anim = anim_name


func _setup_cold_breath() -> void:
	breath_particles = GPUParticles3D.new()
	breath_particles.position = Vector3(0, 1.56, -0.22)
	breath_particles.amount = 18
	breath_particles.lifetime = 1.3
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0, 0.25, -1)
	pm.spread = 22.0
	pm.initial_velocity_min = 0.25
	pm.initial_velocity_max = 0.55
	pm.gravity = Vector3(0, 0.18, 0)
	pm.scale_min = 0.08
	pm.scale_max = 0.22
	breath_particles.process_material = pm

	var sphere := SphereMesh.new()
	sphere.radius = 0.08
	sphere.height = 0.16
	var sm := StandardMaterial3D.new()
	sm.albedo_color = Color(0.86, 0.92, 1.0, 0.24)
	sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sphere.material = sm
	breath_particles.draw_pass_1 = sphere
	add_child(breath_particles)


func reset_state(spawn_pos: Vector3, yaw: float) -> void:
	global_position = spawn_pos
	rotation = Vector3(0, yaw, 0)
	velocity = Vector3.ZERO
	is_dead = false
	is_aiming = false
	is_grabbed = false
	is_running = false
	quick_turn_active = false
	_quick_turn_elapsed = 0.0
	_quick_turn_cooldown = 0.0
	_smooth_turn_vel = 0.0
	_smooth_fwd_vel = 0.0
	_death_pose_locked = false
	_shoot_timer = 0.0
	_hurt_timer = 0.0
	_reload_timer = 0.0
	_shove_timer = 0.0
	_current_anim = ""
	if model_root != null:
		model_root.rotation = Vector3(0, PI, 0)
		model_root.position = Vector3.ZERO
	_play_anim("Idle", 0.0, true)
	if breath_particles != null:
		breath_particles.emitting = true


func trigger_quick_turn() -> void:
	if is_dead or is_grabbed or quick_turn_active or _quick_turn_cooldown > 0.0 or _reload_timer > 0.0:
		return
	is_aiming = false
	quick_turn_active = true
	_quick_turn_elapsed = 0.0
	_quick_turn_start_yaw = rotation.y
	_quick_turn_cooldown = QUICK_TURN_COOLDOWN


func trigger_muzzle_flash() -> void:
	_muzzle_timer = 0.075
	_shoot_timer = 0.28
	if muzzle_light != null:
		muzzle_light.light_energy = 5.5
	_play_anim("Pistol_Shoot", 0.06, false)


func trigger_reload() -> void:
	_reload_timer = 0.7
	_play_anim("Pistol_Reload", 0.14, false)


func trigger_shove() -> void:
	_shove_timer = 0.42
	_play_anim("Punch_Cross", 0.08, false)


func trigger_hurt() -> void:
	_hurt_timer = 0.35
	_play_anim("Hit_Chest", 0.08, false)


func trigger_death() -> void:
	if is_dead:
		return
	is_dead = true
	is_aiming = false
	is_grabbed = false
	quick_turn_active = false
	velocity = Vector3.ZERO
	if breath_particles != null:
		breath_particles.emitting = false
	if anim_player != null and anim_player.has_animation("Death01"):
		var a := anim_player.get_animation("Death01")
		if a != null:
			a.loop_mode = Animation.LOOP_NONE
		anim_player.play("Death01", 0.15)
		_current_anim = "Death01"


func update_tank_movement(delta: float, turn_input: float, fwd_input: float, run_held: bool, aiming: bool, auto_aim_target_pos: Variant = null) -> void:
	## Classic RE tank controls matching projects/bariloche-outbreak/src/game.ts:
	##   turn_input: -1 = left (A/Left), +1 = right (D/Right)
	##   fwd_input:  +1 = forward (W/Up), -1 = backward (S/Down)
	if _muzzle_timer > 0.0:
		_muzzle_timer -= delta
		if _muzzle_timer <= 0.0 and muzzle_light != null:
			muzzle_light.light_energy = 0.0
	if _hurt_timer > 0.0:
		_hurt_timer -= delta
	if _shoot_timer > 0.0:
		_shoot_timer -= delta
	if _reload_timer > 0.0:
		_reload_timer -= delta
	if _shove_timer > 0.0:
		_shove_timer -= delta
	if _quick_turn_cooldown > 0.0:
		_quick_turn_cooldown -= delta

	if is_dead:
		if anim_player != null and not _death_pose_locked and not anim_player.is_playing():
			_death_pose_locked = true
			anim_player.pause()
		return

	if is_grabbed:
		velocity.x = 0.0
		velocity.z = 0.0
		velocity.y = -GRAVITY * delta if not is_on_floor() else 0.0
		move_and_slide()
		if _hurt_timer <= 0.0:
			_play_anim("Hit_Chest", 0.14, true)
		return

	if quick_turn_active:
		is_aiming = false
		_quick_turn_elapsed += delta
		var u: float = minf(1.0, _quick_turn_elapsed / QUICK_TURN_DURATION)
		var eased: float = 4.0 * u * u * u if u < 0.5 else 1.0 - pow(-2.0 * u + 2.0, 3.0) / 2.0
		rotation.y = _quick_turn_start_yaw + PI * eased
		if u >= 1.0:
			quick_turn_active = false
			rotation.y = wrapf(rotation.y, -PI, PI)
			_smooth_turn_vel = 0.0
		_smooth_fwd_vel *= maxf(0.0, 1.0 - delta * 16.0)
	else:
		is_aiming = aiming
		var max_turn := AIM_TURN_SPEED if is_aiming else TURN_SPEED
		var target_turn_vel := -turn_input * max_turn
		_smooth_turn_vel += (target_turn_vel - _smooth_turn_vel) * minf(1.0, delta * 18.0)
		rotation.y += _smooth_turn_vel * delta

		# Gentle survival-horror auto-aim lock while holding Aim without manual turning
		if is_aiming and absf(turn_input) < 0.08 and auto_aim_target_pos is Vector3:
			var tpos: Vector3 = auto_aim_target_pos
			var target_yaw := atan2(-(tpos.x - global_position.x), -(tpos.z - global_position.z))
			rotation.y = lerp_angle(rotation.y, target_yaw, minf(1.0, delta * 8.5))

		if not is_aiming and _reload_timer <= 0.0 and _shove_timer <= 0.0:
			var target_spd := 0.0
			if absf(fwd_input) > 0.05:
				if fwd_input > 0.0:
					target_spd = fwd_input * (RUN_SPEED if run_held else WALK_SPEED)
				else:
					target_spd = fwd_input * BACK_SPEED
			var accel := 16.0 if absf(target_spd) > absf(_smooth_fwd_vel) else 20.0
			_smooth_fwd_vel += (target_spd - _smooth_fwd_vel) * minf(1.0, delta * accel)
			if absf(_smooth_fwd_vel) < 0.03 and target_spd == 0.0:
				_smooth_fwd_vel = 0.0
		else:
			_smooth_fwd_vel *= maxf(0.0, 1.0 - delta * 18.0)

	var fwd_dir := get_forward()
	velocity.x = fwd_dir.x * _smooth_fwd_vel
	velocity.z = fwd_dir.z * _smooth_fwd_vel
	velocity.y = -GRAVITY * delta if not is_on_floor() else 0.0

	is_running = run_held and not is_aiming and _smooth_fwd_vel > WALK_SPEED * 1.05
	var moving := absf(_smooth_fwd_vel) > 0.12
	if moving:
		_footstep_timer -= delta
		if _footstep_timer <= 0.0:
			_footstep_timer = 0.31 if is_running else (0.56 if _smooth_fwd_vel < 0.0 else 0.48)
			footstep_triggered.emit()
	else:
		_footstep_timer = 0.12

	move_and_slide()

	if _shoot_timer <= 0.0 and _hurt_timer <= 0.0 and _reload_timer <= 0.0 and _shove_timer <= 0.0:
		if is_aiming:
			_play_anim("Pistol_Aim_Neutral", 0.15, true)
		elif moving:
			_play_anim("Sprint" if is_running else "Walk", 0.18, true)
		else:
			_play_anim("Pistol_Idle", 0.22, true)


func get_forward() -> Vector3:
	return -global_transform.basis.z.normalized()
