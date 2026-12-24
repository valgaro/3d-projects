class_name ZombieController
extends CharacterBody3D
## Infected hotel guest / staff AI with native GLB AnimationPlayer clips,
## smooth crossfade transitions, stagger/knockback, grab attack, blood pool,
## and clamped final death pose (never resets to standing).

const STAFF_SCENE := preload("res://assets/models/zombie_staff_rigged.glb")
const TOURIST_SCENE := preload("res://assets/models/zombie_tourist_rigged.glb")

enum State { IDLE, CHASE, STAGGER, ATTACK, DEAD }

var zombie_id := ""
var room_id := "lobby"
var variant := "guest"
var max_hp := 60.0
var hp := 60.0
var state: State = State.IDLE

var anim_player: AnimationPlayer = null
var model_root: Node3D = null
var _current_anim := ""
var _state_timer := 0.0
var _attack_cooldown := 0.0
var _death_pose_locked := false
var _blood_pool: MeshInstance3D = null
var _collision_shape: CollisionShape3D = null

signal attacked_player(zombie: ZombieController, damage: float)
signal died(zombie: ZombieController)


func setup(spawn_def: Dictionary) -> void:
	zombie_id = str(spawn_def.get("id", "z"))
	room_id = str(spawn_def.get("room", "lobby"))
	variant = str(spawn_def.get("variant", "guest"))
	max_hp = float(spawn_def.get("maxHp", 60.0))
	hp = max_hp
	var pos_arr: Array = spawn_def.get("pos", [0, 0, 0])
	global_position = Vector3(float(pos_arr[0]), float(pos_arr[1]), float(pos_arr[2]))
	rotation.y = float(spawn_def.get("yaw", 0.0))

	_collision_shape = CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.36
	cap.height = 1.72
	_collision_shape.shape = cap
	_collision_shape.position.y = 0.86
	add_child(_collision_shape)

	var scene := STAFF_SCENE if variant == "staff" else TOURIST_SCENE
	model_root = scene.instantiate() as Node3D
	if model_root != null:
		add_child(model_root)
		var target_h := 1.84 if variant == "staff" else 1.80
		_normalize_zombie_height(model_root, target_h)
		anim_player = _find_anim_player(model_root)
		_play_anim("CharacterArmature|Idle", 0.0, true)


func _normalize_zombie_height(root_node: Node3D, target_h: float) -> void:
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


func _find_anim_player(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer:
		return n
	for c in n.get_children():
		var found := _find_anim_player(c)
		if found != null:
			return found
	return null


func _play_anim(anim_name: String, blend: float = 0.22, loop: bool = false) -> void:
	if anim_player == null or _death_pose_locked:
		return
	if _current_anim == anim_name:
		return
	if not anim_player.has_animation(anim_name):
		return
	var anim := anim_player.get_animation(anim_name)
	if anim != null:
		anim.loop_mode = Animation.LOOP_LINEAR if loop else Animation.LOOP_NONE
	anim_player.play(anim_name, blend)
	_current_anim = anim_name


func update_ai(delta: float, player_pos: Vector3, active_room: String) -> void:
	if state == State.DEAD:
		# Keep corpse frozen at the final frame of the death animation
		if anim_player != null and not _death_pose_locked:
			if not anim_player.is_playing():
				_death_pose_locked = true
				anim_player.pause()
		return

	if _attack_cooldown > 0.0:
		_attack_cooldown -= delta

	if state == State.STAGGER:
		_state_timer -= delta
		velocity = velocity.move_toward(Vector3.ZERO, delta * 9.0)
		move_and_slide()
		if _state_timer <= 0.0:
			state = State.CHASE
		return

	if room_id != active_room:
		velocity = Vector3.ZERO
		_play_anim("CharacterArmature|Idle", 0.28, true)
		return

	var to_player := player_pos - global_position
	to_player.y = 0.0
	var dist := to_player.length()

	if state == State.ATTACK:
		_state_timer -= delta
		if _state_timer <= 0.0:
			state = State.CHASE
		return

	if dist < 1.35:
		if _attack_cooldown <= 0.0:
			state = State.ATTACK
			_state_timer = 0.65
			_attack_cooldown = 1.65
			_play_anim("CharacterArmature|Punch_Left", 0.14, false)
			attacked_player.emit(self, 22.0)
		else:
			_play_anim("CharacterArmature|Idle", 0.22, true)
		velocity = Vector3.ZERO
	elif dist < 11.5:
		state = State.CHASE
		var dir := to_player.normalized()
		var spd := 1.48 if variant == "guest" else 1.72
		velocity.x = dir.x * spd
		velocity.z = dir.z * spd
		velocity.y = 0.0
		var target_yaw := atan2(dir.x, dir.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, min(1.0, delta * 5.0))
		_play_anim("CharacterArmature|Walk", 0.25, true)
		move_and_slide()
	else:
		state = State.IDLE
		velocity = Vector3.ZERO
		_play_anim("CharacterArmature|Idle", 0.30, true)


func apply_damage(amount: float, hit_dir: Vector3, is_crit: bool = false) -> void:
	if state == State.DEAD:
		return
	hp -= amount
	if hp <= 0.0:
		_die()
		return
	state = State.STAGGER
	_state_timer = 0.68 if is_crit else 0.36
	velocity = hit_dir.normalized() * (2.6 if is_crit else 1.2)
	_play_anim("CharacterArmature|HitRecieve_2" if is_crit else "CharacterArmature|HitRecieve", 0.1, false)


func push_back(dir: Vector3, strength: float = 3.2) -> void:
	if state == State.DEAD:
		return
	state = State.STAGGER
	_state_timer = 0.72
	velocity = dir.normalized() * strength
	_play_anim("CharacterArmature|HitRecieve", 0.1, false)


func _die() -> void:
	state = State.DEAD
	hp = 0.0
	velocity = Vector3.ZERO
	if _collision_shape != null:
		_collision_shape.set_deferred("disabled", true)
	if anim_player != null and anim_player.has_animation("CharacterArmature|Death"):
		var d_anim := anim_player.get_animation("CharacterArmature|Death")
		if d_anim != null:
			d_anim.loop_mode = Animation.LOOP_NONE
		anim_player.play("CharacterArmature|Death", 0.15)
		_current_anim = "CharacterArmature|Death"
	_spawn_blood_pool()
	died.emit(self)


func force_dead_instant() -> void:
	state = State.DEAD
	hp = 0.0
	velocity = Vector3.ZERO
	if _collision_shape != null:
		_collision_shape.set_deferred("disabled", true)
	if anim_player != null and anim_player.has_animation("CharacterArmature|Death"):
		var d_anim := anim_player.get_animation("CharacterArmature|Death")
		if d_anim != null:
			d_anim.loop_mode = Animation.LOOP_NONE
			anim_player.play("CharacterArmature|Death", 0.0)
			anim_player.seek(max(0.0, d_anim.length - 0.01), true)
			anim_player.pause()
	_death_pose_locked = true
	_spawn_blood_pool()


func _spawn_blood_pool() -> void:
	if _blood_pool != null:
		return
	_blood_pool = MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.62
	cyl.bottom_radius = 0.62
	cyl.height = 0.012
	_blood_pool.mesh = cyl
	_blood_pool.position = Vector3(0, 0.008, 0)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.28, 0.02, 0.02, 0.88)
	mat.roughness = 0.25
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_blood_pool.material_override = mat
	add_child(_blood_pool)
