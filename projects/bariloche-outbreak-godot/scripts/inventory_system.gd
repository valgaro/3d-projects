class_name InventorySystem
extends RefCounted
## Grid-based attaché case inventory (6x4) with manual mate crafting rules
## synced with DataLoader.inventory.

var cols := 6
var rows := 4
var items: Array[Dictionary] = [] # {id, type, x, y, w, h, rotated, qty}
var _next_id := 1


func _init() -> void:
	cols = int(DataLoader.inventory.get("gridCols", 6))
	rows = int(DataLoader.inventory.get("gridRows", 4))


func clear_and_init_starter() -> void:
	items.clear()
	_next_id = 1
	add_item("pistol", 1)
	add_item("ammo_9mm", 12)
	add_item("dagger", 1)


func add_item(item_type: String, qty: int = 1) -> bool:
	var def: Dictionary = DataLoader.get_item(item_type)
	if def.is_empty():
		return false
	var max_stack := int(def.get("maxStack", 1))

	# Try stacking first
	if max_stack > 1:
		for entry in items:
			if entry["type"] == item_type and int(entry["qty"]) < max_stack:
				var space: int = max_stack - int(entry["qty"])
				var added: int = mini(space, qty)
				entry["qty"] = int(entry["qty"]) + added
				qty -= added
				if qty <= 0:
					return true

	# Place remaining in free grid slot
	var w := int(def.get("w", 1))
	var h := int(def.get("h", 1))
	while qty > 0:
		var chunk: int = mini(max_stack, qty)
		var slot := _find_free_slot(w, h)
		var rotated := false
		if slot.x < 0 and w != h:
			slot = _find_free_slot(h, w)
			if slot.x >= 0:
				rotated = true
		if slot.x < 0:
			return false
		items.append({
			"id": "item_%d" % _next_id,
			"type": item_type,
			"x": slot.x,
			"y": slot.y,
			"w": h if rotated else w,
			"h": w if rotated else h,
			"rotated": rotated,
			"qty": chunk,
		})
		_next_id += 1
		qty -= chunk
	return true


func has_type(item_type: String) -> bool:
	for entry in items:
		if entry["type"] == item_type:
			return true
	return false


func find_by_type(item_type: String) -> Dictionary:
	for entry in items:
		if entry["type"] == item_type:
			return entry
	return {}


func find_by_id(item_id: String) -> Dictionary:
	for entry in items:
		if entry["id"] == item_id:
			return entry
	return {}


func total_qty(item_type: String) -> int:
	var total := 0
	for entry in items:
		if entry["type"] == item_type:
			total += int(entry["qty"])
	return total


func remove_by_id(item_id: String) -> bool:
	for i in range(items.size()):
		if items[i]["id"] == item_id:
			items.remove_at(i)
			return true
	return false


func consume_qty(item_type: String, amount: int) -> int:
	var remaining := amount
	for i in range(items.size() - 1, -1, -1):
		if items[i]["type"] != item_type:
			continue
		var q := int(items[i]["qty"])
		var take: int = mini(q, remaining)
		items[i]["qty"] = q - take
		remaining -= take
		if int(items[i]["qty"]) <= 0:
			items.remove_at(i)
		if remaining <= 0:
			break
	return amount - remaining


func replace_type(old_type: String, new_type: String) -> bool:
	var entry := find_by_type(old_type)
	if entry.is_empty():
		return false
	entry["type"] = new_type
	return true


func combine_items(id_a: String, id_b: String) -> Dictionary:
	## Returns {ok: bool, result: String, code: String}
	if id_a == id_b:
		return {"ok": false, "code": "same"}
	var a := find_by_id(id_a)
	var b := find_by_id(id_b)
	if a.is_empty() or b.is_empty():
		return {"ok": false, "code": "missing"}
	var ta := str(a["type"])
	var tb := str(b["type"])
	var pair := [ta, tb]
	pair.sort()

	# 1. yerba + mate -> mate_yerba
	if pair == ["mate", "yerba"]:
		consume_qty("yerba", 1)
		replace_type("mate", "mate_yerba")
		return {"ok": true, "result": "mate_yerba", "code": "mate_filled"}

	# 2. kettle_hot + termo -> termo_hot (kettle returns empty)
	if pair == ["kettle_hot", "termo"]:
		replace_type("kettle_hot", "kettle")
		replace_type("termo", "termo_hot")
		return {"ok": true, "result": "termo_hot", "code": "termo_filled"}

	# 3. termo_hot + mate_yerba -> mate_ready (termo returns empty)
	if pair == ["mate_yerba", "termo_hot"]:
		replace_type("termo_hot", "termo")
		replace_type("mate_yerba", "mate_ready")
		return {"ok": true, "result": "mate_ready", "code": "mate_brewed"}

	# 4. ammo_9mm + pistol -> handled by GameManager reload
	if pair == ["ammo_9mm", "pistol"]:
		return {"ok": true, "result": "reload", "code": "reload"}

	return {"ok": false, "code": "incompatible"}


func _find_free_slot(w: int, h: int) -> Vector2i:
	for y in range(rows - h + 1):
		for x in range(cols - w + 1):
			if _rect_is_free(x, y, w, h):
				return Vector2i(x, y)
	return Vector2i(-1, -1)


func _rect_is_free(x: int, y: int, w: int, h: int) -> bool:
	for entry in items:
		var ex := int(entry["x"])
		var ey := int(entry["y"])
		var ew := int(entry["w"])
		var eh := int(entry["h"])
		if x < ex + ew and x + w > ex and y < ey + eh and y + h > ey:
			return false
	return true


func serialize() -> Array:
	var out: Array = []
	for entry in items:
		out.append(entry.duplicate(true))
	return out


func deserialize(data: Array) -> void:
	items.clear()
	_next_id = 1
	for entry_var in data:
		if entry_var is Dictionary:
			items.append((entry_var as Dictionary).duplicate(true))
			_next_id += 1
