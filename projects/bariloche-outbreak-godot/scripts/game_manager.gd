class_name GameManager
extends Node3D
## Orchestrates the full Godot 4 port of Bariloche Outbreak:
## hotel world, fixed cameras, player, zombies, inventory & manual mate crafting,
## doors, diaries, fireplaces (kettle boiling), Pro Mode, localization, checkpoints,
## audio, and UI.

const SETTINGS_PATH := "user://settings.cfg"
const CHECKPOINT_PATH := "user://checkpoint.json"
const MAX_MAG := 10

var hotel: HotelBuilder
var cam_director: CameraDirector
var player: PlayerController
var audio: AudioManager
var ui: UIManager
var inv: InventorySystem

var zombies: Array[ZombieController] = []
var screen := "title"
var mobile: MobileControls
var current_room := "lobby"
var lang := "en"
var pro_mode := false

var hp := 100.0
var mag_ammo := 10
var kills := 0
var score := 0
var collected_pickups: Dictionary = {}
var collected_diaries: Dictionary = {}
var unlocked_doors: Dictionary = {}
var dead_enemies: Dictionary = {}

var _world_env: WorldEnvironment
var _active_interact_target: Dictionary = {}
var _fire_cooldown := 0.0
var _grab_zombie: ZombieController = null


func _ready() -> void:
	_load_settings()
	_setup_environment()

	inv = InventorySystem.new()
	inv.clear_and_init_starter()

	hotel = HotelBuilder.new()
	hotel.name = "HotelBuilder"
	add_child(hotel)
	hotel.build_all()

	cam_director = CameraDirector.new()
	cam_director.name = "CameraDirector"
	add_child(cam_director)
	cam_director.build_cameras()

	player = PlayerController.new()
	player.name = "Player"
	add_child(player)
	player.reset_state(Vector3(0, 0, 2.8), 0.0)
	player.footstep_triggered.connect(_on_footstep)

	audio = AudioManager.new()
	audio.name = "AudioManager"
	add_child(audio)

	ui = UIManager.new()
	ui.name = "UIManager"
	add_child(ui)
	_connect_ui()
	mobile = MobileControls.new()
	mobile.name = "MobileControls"
	add_child(mobile)
	mobile.fire_pressed.connect(func(): _touch_action("fire"))
	mobile.act_pressed.connect(func(): _touch_action("act"))
	mobile.reload_pressed.connect(func(): _touch_action("reload"))
	mobile.shove_pressed.connect(func(): _touch_action("shove"))
	mobile.turn180_pressed.connect(func(): if screen == "playing": player.trigger_quick_turn())
	mobile.case_pressed.connect(_toggle_inventory)
	mobile.pause_pressed.connect(_toggle_pause)
	ui.update_settings(lang, pro_mode, audio.is_muted)
	ui.show_screen("title", FileAccess.file_exists(CHECKPOINT_PATH))

	_spawn_zombies()
	cam_director.update_for_player(current_room, player.global_position)
	hotel.set_highlights_visible(not pro_mode, collected_pickups)

	print("Bariloche Outbreak (Godot 4 Full Port Ready) | Rooms: %d | Zombies: %d | Pickups: %d" % [
		DataLoader.hotel.get("rooms", {}).size(),
		zombies.size(),
		DataLoader.hotel.get("pickups", []).size(),
	])


func _setup_environment() -> void:
	_world_env = WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.html("#060810")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.html("#4c6e96")
	env.ambient_light_energy = 0.18
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.05
	env.fog_enabled = true
	env.fog_light_color = Color.html("#060810")
	env.fog_density = 0.044
	env.glow_enabled = true
	env.glow_intensity = 0.45
	env.glow_strength = 0.75
	env.glow_bloom = 0.12
	env.glow_hdr_threshold = 1.05
	_world_env.environment = env
	add_child(_world_env)

	# Cool Patagonian moonlight rim light matching world.ts dirLight (0x7cb2ea)
	var moon := DirectionalLight3D.new()
	moon.name = "MoonlightRim"
	moon.light_color = Color.html("#7cb2ea")
	moon.light_energy = 0.36
	moon.rotation_degrees = Vector3(-42.0, 28.0, 0.0)
	add_child(moon)


func _connect_ui() -> void:
	ui.start_game_requested.connect(start_new_game)
	ui.continue_game_requested.connect(load_checkpoint)
	ui.resume_requested.connect(func(): _set_screen("playing"))
	ui.toggle_pro_requested.connect(_toggle_pro_mode)
	ui.toggle_lang_requested.connect(_toggle_lang)
	ui.toggle_mute_requested.connect(_toggle_mute)
	ui.toggle_inventory_requested.connect(_toggle_inventory)
	ui.toggle_pause_requested.connect(_toggle_pause)
	ui.close_note_requested.connect(func(): _set_screen("playing"))
	ui.use_item_requested.connect(_use_item)
	ui.discard_item_requested.connect(_discard_item)
	ui.combine_items_requested.connect(_combine_items)


func start_new_game() -> void:
	audio.play_sfx("ui_click")
	audio.start_or_restart_music()
	current_room = "lobby"
	hp = 100.0
	mag_ammo = MAX_MAG
	kills = 0
	score = 0
	_grab_zombie = null
	collected_pickups.clear()
	collected_diaries.clear()
	unlocked_doors.clear()
	dead_enemies.clear()
	inv.clear_and_init_starter()

	for pid in hotel.pickup_nodes.keys():
		hotel.set_pickup_collected(str(pid), false)
	for did in hotel.diary_nodes.keys():
		hotel.set_diary_collected(str(did), false)
	hotel.set_highlights_visible(not pro_mode, collected_pickups)

	player.reset_state(Vector3(0, 0, 2.8), 0.0)
	_spawn_zombies()
	cam_director.update_for_player(current_room, player.global_position)
	_set_screen("playing")


func _spawn_zombies() -> void:
	for z in zombies:
		if is_instance_valid(z):
			z.queue_free()
	zombies.clear()
	var spawns: Array = DataLoader.hotel.get("enemySpawns", [])
	for s_var in spawns:
		var s: Dictionary = s_var
		var z := ZombieController.new()
		add_child(z)
		z.setup(s)
		if dead_enemies.has(z.zombie_id):
			z.force_dead_instant()
		z.attacked_player.connect(_on_zombie_attack)
		z.died.connect(_on_zombie_died)
		zombies.append(z)


func _set_screen(s: String) -> void:
	screen = s
	if mobile:
		mobile.set_active(s == "playing")
	ui.show_screen(s, FileAccess.file_exists(CHECKPOINT_PATH))
	if s == "inventory":
		ui.refresh_inventory(inv.items)


func _touch_action(a: String) -> void:
	audio.unlock_web_audio()
	if screen != "playing":
		return
	if player.is_grabbed:
		_escape_grab()
		return
	match a:
		"fire": _fire_pistol()
		"act": _interact()
		"reload": _reload()
		"shove": _try_shove()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch and event.pressed:
		audio.unlock_web_audio()
	if event is InputEventKey and event.pressed and not event.echo:
		audio.unlock_web_audio()
		var kc: int = event.keycode
		if screen == "note" and (kc == KEY_E or kc == KEY_ESCAPE or kc == KEY_SPACE or kc == KEY_ENTER):
			_set_screen("playing")
			return
		if kc == KEY_TAB or kc == KEY_I:
			_toggle_inventory()
		elif kc == KEY_ESCAPE or kc == KEY_P:
			if screen == "inventory" or screen == "note":
				_set_screen("playing")
			else:
				_toggle_pause()
		elif screen == "playing":
			var holding_back := Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN)
			var holding_fwd := Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP)
			var holding_shift := Input.is_key_pressed(KEY_SHIFT)
			if kc == KEY_F:
				player.trigger_quick_turn()
			elif (kc == KEY_SHIFT and holding_back and not holding_fwd) or ((kc == KEY_S or kc == KEY_DOWN) and holding_shift and not holding_fwd):
				player.trigger_quick_turn()
			elif kc == KEY_E:
				if player.is_grabbed:
					_escape_grab()
				else:
					_interact()
			elif kc == KEY_Q:
				if player.is_grabbed:
					_escape_grab()
				else:
					_try_shove()
			elif kc == KEY_SPACE:
				if player.is_grabbed:
					_escape_grab()
				else:
					_fire_pistol()
			elif kc == KEY_R:
				_reload()
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		audio.unlock_web_audio()
		if mobile and mobile.touch_enabled:
			return  # touch devices fire via the on-screen button only
		if screen == "playing":
			if player.is_grabbed:
				_escape_grab()
			else:
				_fire_pistol()


func _physics_process(delta: float) -> void:
	if _fire_cooldown > 0.0:
		_fire_cooldown -= delta

	if audio != null and player != null:
		audio.update_radio_spatial(player.global_position, current_room, screen, delta)

	if screen != "playing":
		if screen == "gameover":
			player.update_tank_movement(delta, 0.0, 0.0, false, false, null)
		return

	var turn_input := 0.0
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		turn_input -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		turn_input += 1.0
	var fwd_input := 0.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		fwd_input += 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		fwd_input -= 1.0
	if mobile:
		turn_input += mobile.axis.x
		fwd_input += mobile.axis.y
		turn_input = clampf(turn_input, -1.0, 1.0)
		fwd_input = clampf(fwd_input, -1.0, 1.0)
	var run_held: bool = Input.is_key_pressed(KEY_SHIFT) or (mobile != null and mobile.held["sprint"])
	var aiming: bool = Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT) or Input.is_key_pressed(KEY_J) or (mobile != null and mobile.held["aim"])

	var lock_pos: Variant = null
	if aiming and absf(turn_input) < 0.08:
		var z_lock := _find_zombie_in_cone(11.5, 0.72)
		if z_lock != null:
			lock_pos = z_lock.global_position

	player.update_tank_movement(delta, turn_input, fwd_input, run_held, aiming, lock_pos)
	cam_director.update_for_player(current_room, player.global_position)

	for z in zombies:
		if is_instance_valid(z):
			z.update_ai(delta, player.global_position, current_room)

	_active_interact_target = _find_nearest_interactable()
	var room_titles: Dictionary = DataLoader.i18n.get("roomTitles", {}).get(lang, {})
	var room_title := str(room_titles.get(current_room, current_room))
	var prompt_str := str(_active_interact_target.get("prompt", ""))
	ui.update_hud(room_title, hp, mag_ammo, inv.total_qty("ammo_9mm"), prompt_str, player.is_grabbed)


func _find_zombie_in_cone(max_dist: float, min_dot: float) -> ZombieController:
	var origin := player.global_position + Vector3(0, 1.1, 0)
	var fwd := player.get_forward()
	var best_z: ZombieController = null
	var best_dist := max_dist
	for z in zombies:
		if not is_instance_valid(z) or z.state == ZombieController.State.DEAD or z.room_id != current_room:
			continue
		var to_z := (z.global_position + Vector3(0, 1.1, 0)) - origin
		var d := to_z.length()
		if d > best_dist:
			continue
		if fwd.dot(to_z.normalized()) >= min_dot:
			best_dist = d
			best_z = z
	return best_z


func _try_shove() -> void:
	if player.is_dead or player.is_grabbed:
		return
	player.trigger_shove()
	audio.play_sfx("shove")
	var z := _find_zombie_in_cone(2.4, 0.55)
	if z != null:
		z.push_back(player.get_forward(), 3.6)


func _find_nearest_interactable() -> Dictionary:
	var p := player.global_position
	var best: Dictionary = {}
	var best_d := 2.25

	# Pickups
	for pk_var in DataLoader.hotel.get("pickups", []):
		var pk: Dictionary = pk_var
		var pid := str(pk.get("id", ""))
		if collected_pickups.has(pid) or str(pk.get("room", "")) != current_room:
			continue
		var pos_arr: Array = pk.get("pos", [0, 0, 0])
		var d := p.distance_to(Vector3(float(pos_arr[0]), p.y, float(pos_arr[2])))
		if d < best_d:
			best_d = d
			var label := str(pk.get("label", pid))
			if lang == "es":
				label = str(DataLoader.i18n.get("pickupLabelsEs", {}).get(pid, label))
			best = {"kind": "pickup", "data": pk, "prompt": "[E] " + label}

	# Doors
	for dr_var in DataLoader.hotel.get("doors", []):
		var dr: Dictionary = dr_var
		if str(dr.get("room", "")) != current_room:
			continue
		var pos_arr: Array = dr.get("pos", [0, 0, 0])
		var d := p.distance_to(Vector3(float(pos_arr[0]), p.y, float(pos_arr[2])))
		if d < 2.35 and d < best_d:
			best_d = d
			var did := str(dr.get("id", ""))
			var label := str(dr.get("label", did))
			if lang == "es":
				var es_d: Dictionary = DataLoader.i18n.get("doorTextEs", {}).get(did, {})
				label = str(es_d.get("label", label))
			best = {"kind": "door", "data": dr, "prompt": "[E] " + label}

	# Diaries
	for dy_var in DataLoader.hotel.get("diaryPages", []):
		var dy: Dictionary = dy_var
		var did := str(dy.get("id", ""))
		if collected_diaries.has(did) or str(dy.get("room", "")) != current_room:
			continue
		var pos_arr: Array = dy.get("pos", [0, 0, 0])
		var d := p.distance_to(Vector3(float(pos_arr[0]), p.y, float(pos_arr[2])))
		if d < best_d:
			best_d = d
			best = {"kind": "diary", "data": dy, "prompt": "[E] " + ("Leer Nota" if lang == "es" else "Read Note")}

	# Fireplace kettle boiling (Lobby or Study)
	if inv.has_type("kettle") and (current_room == "lobby" or current_room == "study"):
		var fp_arr: Array = DataLoader.hotel.get("lobbyFireplacePos", [-5.52, 0.42, -2.5])
		var fp := Vector3(float(fp_arr[0]), p.y, float(fp_arr[2]))
		if current_room == "study":
			fp = Vector3(17.5, p.y, -20.0)
		if p.distance_to(fp) < 2.8:
			best = {"kind": "fireplace", "data": {}, "prompt": "[E] " + ("Hervir agua en la pava" if lang == "es" else "Boil water in kettle")}

	return best


func _interact() -> void:
	if _active_interact_target.is_empty():
		return
	var kind := str(_active_interact_target.get("kind", ""))
	var data: Dictionary = _active_interact_target.get("data", {})

	match kind:
		"pickup":
			var pid := str(data.get("id", ""))
			var itype := str(data.get("itemType", ""))
			var qty := int(data.get("qty", 1))
			if inv.add_item(itype, qty):
				collected_pickups[pid] = true
				hotel.set_pickup_collected(pid, true)
				audio.play_sfx("pickup")
				ui.show_toast(("Recogido: " if lang == "es" else "Picked up: ") + itype)
				save_checkpoint()
			else:
				ui.show_toast("Inventario lleno" if lang == "es" else "Attaché Case full")
		"door":
			var did := str(data.get("id", ""))
			var req_key := str(data.get("requiredKey", ""))
			if req_key != "" and not unlocked_doors.has(did):
				if inv.has_type(req_key):
					unlocked_doors[did] = true
					audio.play_sfx("door_open")
				else:
					audio.play_sfx("door_locked")
					ui.show_toast("Cerrado con llave" if lang == "es" else "Locked — key required")
					return
			var target_room := str(data.get("targetRoom", "lobby"))
			if target_room == "exit":
				audio.play_sfx("checkpoint")
				ui.set_end_stats(kills, score, collected_diaries.size(), DataLoader.hotel.get("diaryPages", []).size())
				_set_screen("victory")
				return
			audio.play_sfx("door_open")
			current_room = target_room
			var sp: Array = data.get("targetSpawn", [0, 0, 0])
			player.global_position = Vector3(float(sp[0]), float(sp[1]), float(sp[2]))
			# Three.js forward is +Z while Godot forward is -Z, so add PI to face into the room.
			player.rotation.y = wrapf(float(data.get("targetYaw", 0.0)) + PI, -PI, PI)
			player.quick_turn_active = false
			player.velocity = Vector3.ZERO
			cam_director.update_for_player(current_room, player.global_position)
			save_checkpoint()
		"diary":
			var did := str(data.get("id", ""))
			collected_diaries[did] = true
			hotel.set_diary_collected(did, true)
			audio.play_sfx("pickup")
			var title := str(data.get("title", ""))
			var author := str(data.get("author", ""))
			var date_line := str(data.get("dateLine", ""))
			var body: Array = data.get("body", [])
			if lang == "es":
				var es_dy: Dictionary = DataLoader.i18n.get("diaryTextEs", {}).get(did, {})
				if not es_dy.is_empty():
					title = str(es_dy.get("title", title))
					body = es_dy.get("body", body)
			ui.show_note(title, author, date_line, body)
			_set_screen("note")
			save_checkpoint()
		"fireplace":
			if inv.replace_type("kettle", "kettle_hot"):
				audio.play_sfx("pickup")
				ui.show_toast("Agua hirviendo lista en la pava" if lang == "es" else "Kettle water is boiling hot!")
				save_checkpoint()


func _fire_pistol() -> void:
	if _fire_cooldown > 0.0 or player.is_dead or player.is_grabbed:
		return
	if mag_ammo <= 0:
		audio.play_sfx("empty_click")
		_fire_cooldown = 0.25
		return
	mag_ammo -= 1
	_fire_cooldown = 0.34
	player.trigger_muzzle_flash()
	audio.play_sfx("pistol_shot")

	var origin := player.global_position + Vector3(0, 1.2, 0)
	var fwd := player.get_forward()
	var best_z: ZombieController = null
	var best_dist := 14.0
	for z in zombies:
		if not is_instance_valid(z) or z.state == ZombieController.State.DEAD or z.room_id != current_room:
			continue
		var to_z := (z.global_position + Vector3(0, 1.1, 0)) - origin
		var d := to_z.length()
		if d > best_dist:
			continue
		var dot := fwd.dot(to_z.normalized())
		if dot > 0.86:
			best_dist = d
			best_z = z

	if best_z != null:
		var is_crit := randf() < 0.22
		best_z.apply_damage(42.0 if is_crit else 22.0, fwd, is_crit)
		audio.play_sfx("zombie_hit")


func _reload() -> void:
	if mag_ammo >= MAX_MAG:
		return
	var need := MAX_MAG - mag_ammo
	var loaded := inv.consume_qty("ammo_9mm", need)
	if loaded > 0:
		mag_ammo += loaded
		player.trigger_reload()
		audio.play_sfx("reload")
		ui.show_toast("Recargado +%d" % loaded if lang == "es" else "Reloaded +%d" % loaded)
	else:
		audio.play_sfx("empty_click")


func _escape_grab() -> void:
	if not player.is_grabbed:
		return
	player.is_grabbed = false
	if inv.has_type("dagger"):
		audio.play_sfx("dagger_stab")
		if _grab_zombie != null and is_instance_valid(_grab_zombie):
			_grab_zombie.apply_damage(35.0, player.get_forward(), true)
	else:
		audio.play_sfx("shove")
		if _grab_zombie != null and is_instance_valid(_grab_zombie):
			_grab_zombie.push_back(player.get_forward(), 3.6)
	_grab_zombie = null


func _on_zombie_attack(z: ZombieController, damage: float) -> void:
	if screen != "playing" or player.is_dead:
		return
	hp = max(0.0, hp - damage)
	player.trigger_hurt()
	audio.play_sfx("player_hurt")
	if hp <= 0.0:
		player.trigger_death()
		ui.set_end_stats(kills, score, collected_diaries.size(), DataLoader.hotel.get("diaryPages", []).size())
		_set_screen("gameover")
		return
	if randf() < 0.45 and not player.is_grabbed:
		player.is_grabbed = true
		_grab_zombie = z


func _on_zombie_died(z: ZombieController) -> void:
	dead_enemies[z.zombie_id] = true
	kills += 1
	score += 150
	save_checkpoint()


func _use_item(item_id: String) -> void:
	var entry := inv.find_by_id(item_id)
	if entry.is_empty():
		return
	var itype := str(entry["type"])
	match itype:
		"first_aid":
			hp = 100.0
			inv.remove_by_id(item_id)
			audio.play_sfx("pickup")
			ui.refresh_inventory(inv.items, "Salud restaurada" if lang == "es" else "Health restored!")
		"mate_ready":
			hp = min(100.0, hp + 65.0)
			inv.replace_type("mate_ready", "mate")
			audio.play_sfx("pickup")
			ui.refresh_inventory(inv.items, "¡Qué rico mate! +65 EST" if lang == "es" else "Warm mate! +65 HP")
		"ammo_9mm":
			_reload()
			ui.refresh_inventory(inv.items)
		_:
			ui.refresh_inventory(inv.items, "Combiná este objeto" if lang == "es" else "Try combining this item")


func _discard_item(item_id: String) -> void:
	var entry := inv.find_by_id(item_id)
	if entry.is_empty():
		return
	var def: Dictionary = DataLoader.get_item(str(entry["type"]))
	if not bool(def.get("discardable", true)):
		ui.refresh_inventory(inv.items, "No se puede descartar" if lang == "es" else "Cannot discard key item")
		return
	inv.remove_by_id(item_id)
	ui.refresh_inventory(inv.items)


func _combine_items(id_a: String, id_b: String) -> void:
	var res := inv.combine_items(id_a, id_b)
	if bool(res.get("ok", false)):
		audio.play_sfx("pickup")
		if str(res.get("result", "")) == "reload":
			_reload()
		ui.refresh_inventory(inv.items, "Combinado: " + str(res.get("result", "")))
	else:
		ui.refresh_inventory(inv.items, "No se pueden combinar" if lang == "es" else "Cannot combine those items")


func _toggle_inventory() -> void:
	if screen == "playing":
		_set_screen("inventory")
	elif screen == "inventory":
		_set_screen("playing")


func _toggle_pause() -> void:
	if screen == "playing":
		_set_screen("paused")
	elif screen == "paused":
		_set_screen("playing")


func _toggle_pro_mode() -> void:
	pro_mode = not pro_mode
	_save_settings()
	hotel.set_highlights_visible(not pro_mode, collected_pickups)
	ui.update_settings(lang, pro_mode, audio.is_muted)


func _toggle_lang() -> void:
	lang = "es" if lang == "en" else "en"
	_save_settings()
	ui.update_settings(lang, pro_mode, audio.is_muted)


func _toggle_mute() -> void:
	audio.set_muted(not audio.is_muted)
	ui.update_settings(lang, pro_mode, audio.is_muted)


func _on_footstep() -> void:
	var surf := "hard" if current_room == "lobby" else "carpet"
	audio.play_footstep(surf)


func _load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS_PATH) == OK:
		lang = str(cfg.get_value("game", "lang", "en"))
		pro_mode = bool(cfg.get_value("game", "pro_mode", false))


func _save_settings() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("game", "lang", lang)
	cfg.set_value("game", "pro_mode", pro_mode)
	cfg.save(SETTINGS_PATH)


func save_checkpoint() -> void:
	var data := {
		"room": current_room,
		"pos": [player.global_position.x, player.global_position.y, player.global_position.z],
		"yaw": player.rotation.y,
		"hp": hp,
		"magAmmo": mag_ammo,
		"kills": kills,
		"score": score,
		"inventory": inv.serialize(),
		"collectedPickups": collected_pickups.keys(),
		"collectedDiaries": collected_diaries.keys(),
		"unlockedDoors": unlocked_doors.keys(),
		"deadEnemies": dead_enemies.keys(),
	}
	var f := FileAccess.open(CHECKPOINT_PATH, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify(data))


func load_checkpoint() -> void:
	if not FileAccess.file_exists(CHECKPOINT_PATH):
		start_new_game()
		return
	var text := FileAccess.get_file_as_string(CHECKPOINT_PATH)
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		start_new_game()
		return
	var d: Dictionary = parsed
	current_room = str(d.get("room", "lobby"))
	hp = float(d.get("hp", 100.0))
	mag_ammo = int(d.get("magAmmo", MAX_MAG))
	kills = int(d.get("kills", 0))
	score = int(d.get("score", 0))
	inv.deserialize(d.get("inventory", []))
	collected_pickups.clear()
	for k in d.get("collectedPickups", []):
		collected_pickups[str(k)] = true
		hotel.set_pickup_collected(str(k), true)
	collected_diaries.clear()
	for k in d.get("collectedDiaries", []):
		collected_diaries[str(k)] = true
		hotel.set_diary_collected(str(k), true)
	unlocked_doors.clear()
	for k in d.get("unlockedDoors", []):
		unlocked_doors[str(k)] = true
	dead_enemies.clear()
	for k in d.get("deadEnemies", []):
		dead_enemies[str(k)] = true
	var p_arr: Array = d.get("pos", [0, 0, 2.8])
	player.reset_state(Vector3(float(p_arr[0]), float(p_arr[1]), float(p_arr[2])), float(d.get("yaw", 0.0)))
	_spawn_zombies()
	audio.start_or_restart_music()
	cam_director.update_for_player(current_room, player.global_position)
	_set_screen("playing")
