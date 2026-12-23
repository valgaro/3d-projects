extends Node
## Autoload that loads exported JSON data from the TypeScript web project.
## Re-run `node projects/bariloche-outbreak-godot/tools/export_data.mjs` to sync.

const HOTEL_DATA_PATH := "res://data/hotel_data.json"
const INVENTORY_DATA_PATH := "res://data/inventory_data.json"
const I18N_DATA_PATH := "res://data/i18n_data.json"

var hotel: Dictionary = {}
var inventory: Dictionary = {}
var i18n: Dictionary = {}


func _ready() -> void:
	hotel = _load_json(HOTEL_DATA_PATH)
	inventory = _load_json(INVENTORY_DATA_PATH)
	i18n = _load_json(I18N_DATA_PATH)


func _load_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		push_error("DataLoader: missing JSON file: %s" % path)
		return {}
	var text := FileAccess.get_file_as_string(path)
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("DataLoader: failed to parse Dictionary from %s" % path)
		return {}
	return parsed as Dictionary


func get_room(room_id: String) -> Dictionary:
	var rooms: Dictionary = hotel.get("rooms", {})
	return rooms.get(room_id, {})


func get_item(item_type: String) -> Dictionary:
	var items: Dictionary = inventory.get("items", {})
	return items.get(item_type, {})


func get_ui_text(lang: String = "en") -> Dictionary:
	var ui: Dictionary = i18n.get("ui", {})
	return ui.get(lang, ui.get("en", {}))
