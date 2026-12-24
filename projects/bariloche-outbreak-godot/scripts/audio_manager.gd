class_name AudioManager
extends Node
## Manages looping radio song (restarts cleanly on New Game, no synth fallback),
## forest wind ambience, and all WAV sound effects.
## Uses the AMRadio bus (bandpass + overdrive) on desktop, and routes directly
## to Master on single-threaded Web exports to avoid Web AudioWorklet silence.

const RADIO_TRACK_PATH := "res://assets/audio/Un_nombre_sin_llamar.mp3"
const AMBIENCE_PATH := "res://assets/audio/ambience_forest.mp3"

var music_player: AudioStreamPlayer = null
var ambience_player: AudioStreamPlayer = null
var sfx_pool: Array[AudioStreamPlayer] = []
var sfx_cache: Dictionary = {}
var is_muted := false
var _bus_idx := -1
var _lp_effect: AudioEffectLowPassFilter = null
var _is_web := false
var _radio_pos := Vector3(-1.48, 1.15, -3.64)
var _cur_radio_gain := 0.0
var _radio_time := 0.0


func _ready() -> void:
	_is_web = OS.has_feature("web")
	var r_arr: Array = DataLoader.hotel.get("lobbyRadioPos", [-1.48, 1.15, -3.64])
	if r_arr.size() >= 3:
		_radio_pos = Vector3(float(r_arr[0]), float(r_arr[1]), float(r_arr[2]))
	if not _is_web:
		_setup_radio_bus()

	music_player = AudioStreamPlayer.new()
	music_player.bus = "AMRadio" if (not _is_web and _bus_idx >= 0) else "Master"
	music_player.volume_db = -80.0
	if ResourceLoader.exists(RADIO_TRACK_PATH):
		var stream := load(RADIO_TRACK_PATH)
		if stream is AudioStreamMP3:
			stream.loop = true
		music_player.stream = stream
	add_child(music_player)

	ambience_player = AudioStreamPlayer.new()
	ambience_player.bus = "Master"
	ambience_player.volume_db = -14.0
	if ResourceLoader.exists(AMBIENCE_PATH):
		var amb := load(AMBIENCE_PATH)
		if amb is AudioStreamMP3:
			amb.loop = true
		ambience_player.stream = amb
	add_child(ambience_player)

	for i in range(6):
		var p := AudioStreamPlayer.new()
		p.bus = "Master"
		p.volume_db = 0.0
		add_child(p)
		sfx_pool.append(p)

	_preload_sfx()


func _setup_radio_bus() -> void:
	if AudioServer.get_bus_index("AMRadio") >= 0:
		_bus_idx = AudioServer.get_bus_index("AMRadio")
		return
	var idx := AudioServer.bus_count
	AudioServer.add_bus(idx)
	AudioServer.set_bus_name(idx, "AMRadio")
	AudioServer.set_bus_send(idx, "Master")
	var bp := AudioEffectBandPassFilter.new()
	bp.cutoff_hz = 1450.0
	bp.resonance = 0.72
	AudioServer.add_bus_effect(idx, bp)
	_lp_effect = AudioEffectLowPassFilter.new()
	_lp_effect.cutoff_hz = 3400.0
	_lp_effect.resonance = 0.5
	AudioServer.add_bus_effect(idx, _lp_effect)
	var dist := AudioEffectDistortion.new()
	dist.mode = AudioEffectDistortion.MODE_OVERDRIVE
	dist.drive = 0.14
	dist.post_gain = 0.0
	AudioServer.add_bus_effect(idx, dist)
	_bus_idx = idx


func _preload_sfx() -> void:
	var names := [
		"pistol_shot", "reload", "empty_click", "dagger_stab", "shove",
		"zombie_hit", "zombie_groan", "player_hurt", "door_open", "door_locked",
		"pickup", "ui_click", "checkpoint",
		"footstep_carpet_1", "footstep_carpet_2", "footstep_carpet_3", "footstep_carpet_4",
		"footstep_hard_1", "footstep_hard_2", "footstep_hard_3", "footstep_hard_4",
		"hotel_creak_1", "hotel_creak_2", "hotel_creak_3",
	]
	for n in names:
		var path := "res://assets/audio/%s.wav" % n
		if ResourceLoader.exists(path):
			sfx_cache[n] = load(path)


func unlock_web_audio() -> void:
	if _is_web:
		# Ensure Master bus is unmuted and browser AudioContext is resumed on user gesture
		var master_idx := AudioServer.get_bus_index("Master")
		if master_idx >= 0 and not is_muted:
			AudioServer.set_bus_mute(master_idx, false)
		AudioServer.playback_speed_scale = 1.0


func start_or_restart_music() -> void:
	unlock_web_audio()
	if music_player != null and music_player.stream != null:
		music_player.stop()
		music_player.play(0.0)
	if ambience_player != null and ambience_player.stream != null and not ambience_player.playing:
		ambience_player.play(0.0)


func stop_music() -> void:
	if music_player != null:
		music_player.stop()


func update_radio_spatial(player_pos: Vector3, room: String, screen: String, delta: float) -> void:
	## Spatializes the looping lobby radio song to match Three.js radioAudio.ts:
	## full clarity near the Reception Desk radio, inverse-distance falloff across
	## the lobby, faint muffled bleed right beside the lobby doors in the West/East
	## corridors, and silent elsewhere. Works identically on Web and Desktop.
	if music_player == null:
		return
	_radio_time += delta
	var is_active := (screen == "playing" or screen == "title")
	var in_lobby := (room == "lobby")
	var adjacent_dist := INF
	if room == "west_corridor":
		adjacent_dist = Vector2(player_pos.x - (-15.12), player_pos.z - 0.2).length()
	elif room == "east_gallery":
		adjacent_dist = Vector2(player_pos.x - 15.12, player_pos.z - 0.2).length()
	var adjacent_bleed := is_active and (not in_lobby) and adjacent_dist < 5.5

	var target_gain := 0.0
	var target_cutoff := 3400.0
	if is_active and in_lobby:
		var dx := _radio_pos.x - player_pos.x
		var dz := _radio_pos.z - player_pos.z
		var dist_sq := dx * dx + dz * dz
		var atten := clampf(1.0 / (1.0 + dist_sq * 0.075), 0.09, 1.0)
		var storm_drift := 0.93 + 0.07 * sin(_radio_time * 0.37) * cos(_radio_time * 0.19)
		var base_gain := 0.42 if screen == "title" else 0.72
		target_gain = base_gain * atten * storm_drift
		target_cutoff = 3400.0
	elif adjacent_bleed:
		var bleed_factor := maxf(0.0, 1.0 - adjacent_dist / 5.5)
		target_gain = 0.11 * bleed_factor * bleed_factor
		target_cutoff = 640.0
	else:
		target_gain = 0.0
		target_cutoff = 480.0

	var lerp_rate := minf(1.0, delta * 6.5)
	_cur_radio_gain = lerpf(_cur_radio_gain, target_gain, lerp_rate)
	if _cur_radio_gain < 0.001:
		music_player.volume_db = -80.0
	else:
		music_player.volume_db = clampf(linear_to_db(_cur_radio_gain), -80.0, 0.0)
	if _lp_effect != null:
		_lp_effect.cutoff_hz = lerpf(_lp_effect.cutoff_hz, target_cutoff, lerp_rate)


func set_muted(muted: bool) -> void:
	is_muted = muted
	var master_idx := AudioServer.get_bus_index("Master")
	if master_idx >= 0:
		AudioServer.set_bus_mute(master_idx, is_muted)


func play_sfx(sfx_name: String, vol_db: float = 0.0) -> void:
	if is_muted or not sfx_cache.has(sfx_name):
		return
	unlock_web_audio()
	for p in sfx_pool:
		if not p.playing:
			p.stream = sfx_cache[sfx_name]
			p.volume_db = vol_db
			p.play()
			return
	if not sfx_pool.is_empty():
		sfx_pool[0].stream = sfx_cache[sfx_name]
		sfx_pool[0].volume_db = vol_db
		sfx_pool[0].play()


func play_footstep(surface: String) -> void:
	var idx := randi_range(1, 4)
	var key := "footstep_%s_%d" % ["carpet" if surface == "carpet" else "hard", idx]
	play_sfx(key, -10.0)
