class_name PlayerController
extends CharacterBody3D
## Argentine Gendarme Nacional player controller using gendarme.glb.
## Includes flashlight, pistol aiming/shooting/muzzle flash, cold breath particles,
## grab escape, hit reaction, and death pose freeze.

const GENDARME_SCENE := preload("res://assets/models/gendarme.glb")

const WALK_SPEED := 3.1
const RUN_SPEED := 5.1
const TURN_SPEED := 10.5
const GRAVITY := 18.0

var model_root: Node3D = null
var flashlight_spot: SpotLight3D = null
var muzzle_light: OmniLight3D = null
var pistol_group: Node3D = null
var dagger_group: Node3D = null
var breath_particles: GPUParticles3D = null

var is_dead := false
var is_aiming := false
var is_grabbed := false
var is_running := false
var quick_turn_remaining := 0.0
var _muzzle_timer := 0.0
var _hurt_flash_timer := 0.0
var _walk_bob_time := 0.0
var _footstep_timer := 0.0
var _death_tilt := 0.0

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

	# Visual model
	model_root = GENDARME_SCENE.instantiate() as Node3D
	if model_root != null:
		model_root.name = "GendarmeModel"
		add_child(model_root)
		pistol_group = model_root.get_node_or_null("PistolGroup") as Node3D
		dagger_group = model_root.get_node_or_null("DaggerGroup") as Node3D
		if dagger_group != null:
			dagger_group.visible = false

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


func _setup_cold_breath() -> void:
	breath_particles = GPUParticles3D.new()
	breath_particles.position = Vector3(0, 1.56, -0.22)
	breath_particles.amount = 18
	breath_particles.lifetime = 1.3
	breath_particles.explosiveness = 0.0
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
	_death_tilt = 0.0
	if model_root != null:
		model_root.rotation = Vector3.ZERO
		model_root.position = Vector3.ZERO
	if breath_particles != null:
		breath_particles.emitting = true


func trigger_quick_turn() -> void:
	if is_dead or quick_turn_remaining > 0.0:
		return
	quick_turn_remaining = PI


func trigger_muzzle_flash() -> void:
	_muzzle_timer = 0.075
	if muzzle_light != null:
		muzzle_light.light_energy = 5.5


func trigger_hurt() -> void:
	_hurt_flash_timer = 0.25


func trigger_death() -> void:
	if is_dead:
		return
	is_dead = true
	is_aiming = false
	is_grabbed = false
	velocity = Vector3.ZERO
	if breath_particles != null:
		breath_particles.emitting = false


func update_movement(delta: float, move_input: Vector2, cam_basis: Basis, run_held: bool, aiming: bool) -> void:
	if _muzzle_timer > 0.0:
		_muzzle_timer -= delta
		if _muzzle_timer <= 0.0 and muzzle_light != null:
			muzzle_light.light_energy = 0.0

	if _hurt_flash_timer > 0.0:
		_hurt_flash_timer -= delta

	if is_dead:
		# Freeze in fallen pose — never reset back to standing
		_death_tilt = min(PI * 0.48, _death_tilt + delta * 3.8)
		if model_root != null:
			model_root.rotation.x = -_death_tilt
			model_root.position.y = -0.05 * sin(_death_tilt)
		return

	is_aiming = aiming
	if pistol_group != null:
		pistol_group.visible = not is_grabbed
	if dagger_group != null:
		dagger_group.visible = is_grabbed

	if quick_turn_remaining > 0.0:
		var step: float = minf(quick_turn_remaining, delta * 9.5)
		rotation.y += step
		quick_turn_remaining -= step

	if is_grabbed:
		velocity.x = 0.0
		velocity.z = 0.0
		velocity.y = -GRAVITY * delta if not is_on_floor() else 0.0
		move_and_slide()
		return

	# Camera-relative horizontal movement
	var fwd := Vector3(cam_basis.z.x, 0.0, cam_basis.z.z)
	if fwd.length_squared() < 0.0001:
		fwd = Vector3(0, 0, 1)
	fwd = fwd.normalized()
	var right := Vector3(cam_basis.x.x, 0.0, cam_basis.x.z).normalized()
	var move_dir := (right * move_input.x + fwd * move_input.y)
	if move_dir.length_squared() > 1.0:
		move_dir = move_dir.normalized()

	is_running = run_held and not is_aiming and move_dir.length_squared() > 0.05
	var spd := 0.0
	if not is_aiming:
		spd = RUN_SPEED if is_running else WALK_SPEED
	else:
		spd = WALK_SPEED * 0.35

	velocity.x = move_dir.x * spd
	velocity.z = move_dir.z * spd
	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	else:
		velocity.y = 0.0

	if move_dir.length_squared() > 0.05:
		var target_yaw := atan2(-move_dir.x, -move_dir.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, min(1.0, delta * TURN_SPEED))
		_walk_bob_time += delta * (11.0 if is_running else 7.2)
		if model_root != null:
			model_root.position.y = abs(sin(_walk_bob_time)) * (0.045 if is_running else 0.024)
		_footstep_timer -= delta
		if _footstep_timer <= 0.0:
			_footstep_timer = 0.31 if is_running else 0.48
			footstep_triggered.emit()
	else:
		if model_root != null:
			model_root.position.y = move_toward(model_root.position.y, 0.0, delta * 0.4)
		_footstep_timer = 0.12

	move_and_slide()


func get_forward() -> Vector3:
	return -global_transform.basis.z.normalized()
