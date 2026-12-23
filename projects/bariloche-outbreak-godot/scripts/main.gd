extends Node
## Phase 1 bootstrap scene: confirms assets and exported JSON data load cleanly.

@onready var status_label: Label = $CanvasLayer/MarginContainer/VBoxContainer/StatusLabel


func _ready() -> void:
	var rooms: Dictionary = DataLoader.hotel.get("rooms", {})
	var doors: Array = DataLoader.hotel.get("doors", [])
	var pickups: Array = DataLoader.hotel.get("pickups", [])
	var enemies: Array = DataLoader.hotel.get("enemySpawns", [])
	var diaries: Array = DataLoader.hotel.get("diaryPages", [])
	var items: Dictionary = DataLoader.inventory.get("items", {})
	var ui_langs: Dictionary = DataLoader.i18n.get("ui", {})

	var summary := (
		"Bariloche Outbreak (Godot 4 Port — Phase 0/1)\n"
		+ "Rooms: %d | Doors: %d | Pickups: %d | Enemies: %d | Diaries: %d\n"
		+ "Items: %d | Languages: %s\n"
		+ "Next: Phase 2 — Hotel Lobby vertical slice & fixed cameras."
	) % [
		rooms.size(),
		doors.size(),
		pickups.size(),
		enemies.size(),
		diaries.size(),
		items.size(),
		", ".join(PackedStringArray(ui_langs.keys())),
	]

	print(summary)
	if status_label != null:
		status_label.text = summary
