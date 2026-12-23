class_name PlayerController
extends CharacterBody3D
## Argentine Gendarme Nacional player controller using the original web game's
## Quaternius 65-bone avatar.glb + player_anims.glb mocap animations.
## Includes flashlight, pistol aiming/shooting/muzzle flash, cold breath particles,
## grab escape, hit reaction, and clamped final death pose.

const AVATAR_SCENE := preload("res://assets/models/avatar.glb")
const ANIMS_SCENE := preload("res://assets/models/player_anims.glb")

const WALK_SPEED := 3.1
const RUN_SPEED := 5.1
const TURN_SPEED := 10.5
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
var quick_turn_remaining := 0.0
var _muzzle_timer := 0.0
var _hurt_timer := 0.0
var _shoot_timer := 0.0
var _reload_timer := 0.0
var _footstep_timer := 0.0

signal footstep_triggered()


func _ready() -> void:
	# Capsule collider
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.34
	cap.height = 1.72
	cs.shape = cap
	cs.position.y = 0.86
	add_child(cs)

	# Original Quaternius 65-bone character from the web game
	model_root = AVATAR_SCENE.instantiate() as Node3D
	if model_root != null:
		model_root.name = "GendarmeModel"
		# Face -Z (Godot forward)
		model_root.rotation.y = PI
		add_child(model_root)
		_style_as_gendarme(model_root)
		_attach_player_animations(model_root)
		_play_anim("Idle", 0.0, true)

	# Tactical flashlight beam pointing forward (-Z in Godot)
	flashlight_spot = SpotLight3D.new()
	flashlight_spot.position = Vector3(0.18, 1.38, -0.25)
	flashlight_spot.light_color = Color(0.95, 0.96, 1.0)
	flashlight_spot.light_energy = 3.2
	flashlight_spot.spot_range = 16.0
	flashlight_spot.spot_angle = 32.0
	flashlight_spot.spot_attenuation = 1.15
	flashlight_spot.shadow_enabled = true
	add_child(flashlight_spot)

	# Pistol muzzle flash light
	muzzle_light = OmniLight3D.new()
	muzzle_light.position = Vector3(0.22, 1.32, -0.65)
	muzzle_light.light_color = Color(1.0, 0.78, 0.35)
	muzzle_light.light_energy = 0.0
	muzzle_light.omni_range = 6.5
	add_child(muzzle_light)

	_setup_cold_breath()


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
				# Gendarmería Nacional olive field jacket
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

	# Add a dedicated AnimationPlayer on the avatar root sharing the same skeleton hierarchy
	anim_player = AnimationPlayer.new()
	anim_player.name = "PlayerAnimPlayer"
	root_node.add_child(anim_player)

	# Find avatar Skeleton3D so we can remap Node3D hierarchy tracks to Skeleton3D:bone_name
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
	quick_turn_remaining = 0.0
	_death_pose_locked = false
	_shoot_timer = 0.0
	_hurt_timer = 0.0
	_reload_timer = 0.0
	_current_anim = ""
	if model_root != null:
		model_root.rotation = Vector3(0, PI, 0)
		model_root.position = Vector3.ZERO
	_play_anim("Idle", 0.0, true)
	if breath_particles != null:
		breath_particles.emitting = true


func trigger_quick_turn() -> void:
	if is_dead or quick_turn_remaining > 0.0:
		return
	quick_turn_remaining = PI


func trigger_muzzle_flash() -> void:
	_muzzle_timer = 0.075
	_shoot_timer = 0.28
	if muzzle_light != null:
		muzzle_light.light_energy = 5.5
	_play_anim("Pistol_Shoot", 0.06, false)


func trigger_reload() -> void:
	_reload_timer = 0.7
	_play_anim("Pistol_Reload", 0.14, false)


func trigger_hurt() -> void:
	_hurt_timer = 0.35
	_play_anim("Hit_Chest", 0.08, false)


func trigger_death() -> void:
	if is_dead:
		return
	is_dead = true
	is_aiming = false
	is_grabbed = false
	velocity = Vector3.ZERO
	if breath_particles != null:
		breath_particles.emitting = false
	if anim_player != null and anim_player.has_animation("Death01"):
		var a := anim_player.get_animation("Death01")
		if a != null:
			a.loop_mode = Animation.LOOP_NONE
		anim_player.play("Death01", 0.15)
		_current_anim = "Death01"


func update_movement(delta: float, move_input: Vector2, cam_basis: Basis, run_held: bool, aiming: bool) -> void:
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

	if is_dead:
		if anim_player != null and not _death_pose_locked and not anim_player.is_playing():
			_death_pose_locked = true
			anim_player.pause()
		return

	is_aiming = aiming

	if quick_turn_remaining > 0.0:
		var step: float = minf(quick_turn_remaining, delta * 9.5)
		rotation.y += step
		quick_turn_remaining -= step

	if is_grabbed:
		velocity.x = 0.0
		velocity.z = 0.0
		velocity.y = -GRAVITY * delta if not is_on_floor() else 0.0
		move_and_slide()
		if _hurt_timer <= 0.0:
			_play_anim("Hit_Chest", 0.14, true)
		return

	# Camera-relative horizontal movement
	var fwd := Vector3(cam_basis.z.x, 0.0, cam_basis.z.z)
	if fwd.length_squared() < 0.0001:
		fwd = Vector3(0, 0, 1)
	fwd = fwd.normalized()
	var right := Vector3(cam_basis.x.x, 0.0, cam_basis.x.z).normalized()
	var move_dir := right * move_input.x + fwd * move_input.y
	if move_dir.length_squared() > 1.0:
		move_dir = move_dir.normalized()

	is_running = run_held and not is_aiming and move_dir.length_squared() > 0.05
	var spd := (RUN_SPEED if is_running else WALK_SPEED) if not is_aiming else WALK_SPEED * 0.35

	velocity.x = move_dir.x * spd
	velocity.z = move_dir.z * spd
	velocity.y = -GRAVITY * delta if not is_on_floor() else 0.0

	var moving := move_dir.length_squared() > 0.05
	if moving:
		var target_yaw := atan2(-move_dir.x, -move_dir.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, minf(1.0, delta * TURN_SPEED))
		_footstep_timer -= delta
		if _footstep_timer <= 0.0:
			_footstep_timer = 0.31 if is_running else 0.48
			footstep_triggered.emit()
	else:
		_footstep_timer = 0.12

	move_and_slide()

	# Drive real mocap state machine (only when no one-shot action is playing)
	if _shoot_timer <= 0.0 and _hurt_timer <= 0.0 and _reload_timer <= 0.0:
		if is_aiming:
			_play_anim("Pistol_Aim_Neutral", 0.15, true)
		elif moving:
			_play_anim("Sprint" if is_running else "Walk", 0.18, true)
		else:
			_play_anim("Pistol_Idle", 0.22, true)


func get_forward() -> Vector3:
	return -global_transform.basis.z.normalized()
