class_name CameraDirector
extends Node3D
## Manages fixed Resident-Evil-style Camera3D angles per room from DataLoader.hotel.

var cameras: Dictionary = {} # camera_id -> Camera3D
var active_camera_id := ""
var active_camera: Camera3D = null


func build_cameras() -> void:
	var rooms: Dictionary = DataLoader.hotel.get("rooms", {})
	for room_id in rooms.keys():
		var room_def: Dictionary = rooms[room_id]
		var cam_list: Array = room_def.get("cameras", [])
		for c_var in cam_list:
			var c: Dictionary = c_var
			var cid := str(c.get("id", ""))
			var cam := Camera3D.new()
			cam.name = "Cam_" + cid
			cam.fov = float(c.get("fov", 54.0))
			cam.near = 0.1
			cam.far = 65.0
			var pos_arr: Array = c.get("pos", [0, 3, 5])
			var look_arr: Array = c.get("lookAt", [0, 1, 0])
			var pos := Vector3(float(pos_arr[0]), float(pos_arr[1]), float(pos_arr[2]))
			var look := Vector3(float(look_arr[0]), float(look_arr[1]), float(look_arr[2]))
			add_child(cam)
			cam.look_at_from_position(pos, look, Vector3.UP)
			cameras[cid] = cam


func update_for_player(room_id: String, player_pos: Vector3) -> void:
	var room_def: Dictionary = DataLoader.get_room(room_id)
	var cam_list: Array = room_def.get("cameras", [])
	if cam_list.is_empty():
		return

	var chosen_id := str(cam_list[0].get("id", ""))
	for c_var in cam_list:
		var c: Dictionary = c_var
		var z: Array = c.get("zone", [-999, 999, -999, 999])
		if player_pos.x >= float(z[0]) and player_pos.x <= float(z[1]) and player_pos.z >= float(z[2]) and player_pos.z <= float(z[3]):
			chosen_id = str(c.get("id", ""))
			break

	if chosen_id != active_camera_id and cameras.has(chosen_id):
		active_camera_id = chosen_id
		active_camera = cameras[chosen_id] as Camera3D
		if active_camera != null:
			active_camera.make_current()


func get_active_basis() -> Basis:
	if active_camera != null:
		return active_camera.global_transform.basis
	return Basis.IDENTITY
