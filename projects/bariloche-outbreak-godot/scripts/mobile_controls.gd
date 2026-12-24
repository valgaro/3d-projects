class_name MobileControls
extends CanvasLayer
## On-screen multi-touch controls (tank D-pad + action cluster). Appears on touch devices.

signal fire_pressed
signal act_pressed
signal reload_pressed
signal shove_pressed
signal turn180_pressed
signal case_pressed
signal pause_pressed

const DIR := "res://assets/ui/mobile/"
# name -> [anchor ("bl","br","tr"), offset from corner (center, in units of base size), size scale, hold?]
var held := {"sprint": false, "aim": false}
var touch_enabled := false
var _btns: Dictionary = {}      # name -> TextureRect
var _fingers: Dictionary = {}   # finger index -> button name
var _root: Control
var _want_visible := false

const LAYOUT := {
	"sprint":  ["bl", Vector2(0.8, 0.85), 0.85],
	"fire":    ["br", Vector2(1.2, 1.25), 1.35],
	"act":     ["br", Vector2(2.95, 0.85), 1.0],
	"aim":     ["br", Vector2(0.75, 3.05), 1.0],
	"shove":   ["br", Vector2(2.55, 2.35), 0.9],
	"reload":  ["br", Vector2(3.95, 1.85), 0.85],
	"turn180": ["bl", Vector2(0.8, 1.95), 0.85],
	"case":    ["tr", Vector2(1.95, 0.8), 0.8],
	"pause":   ["tr", Vector2(0.85, 0.8), 0.8],
}
const TEX := {"sprint": "btn_sprint", "fire": "btn_fire", "act": "btn_act", "aim": "btn_aim", "shove": "btn_shove",
	"reload": "btn_reload", "turn180": "btn_turn180", "case": "btn_case", "pause": "btn_pause"}
const HOLD := ["sprint", "aim"]
const JOY_RADIUS_U := 1.0

var axis := Vector2.ZERO  # x: turn (-1..1), y: forward (+1 = forward)
var _joy_finger := -1
var _joy_center := Vector2.ZERO
var _joy_base: TextureRect
var _joy_knob: TextureRect
var _u := 80.0

func _ready() -> void:
	layer = 5
	_root = Control.new()
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	for n in LAYOUT.keys():
		var tr := TextureRect.new()
		tr.texture = load(DIR + TEX[n] + ".png")
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_SCALE
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tr.modulate = Color(1, 1, 1, 0.72)
		_root.add_child(tr)
		_btns[n] = tr
	_joy_base = TextureRect.new()
	_joy_knob = TextureRect.new()
	_joy_base.texture = load(DIR + "joy_base.png")
	_joy_knob.texture = load(DIR + "joy_knob.png")
	for j in [_joy_base, _joy_knob]:
		j.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		j.stretch_mode = TextureRect.STRETCH_SCALE
		j.mouse_filter = Control.MOUSE_FILTER_IGNORE
		j.visible = false
		_root.add_child(j)
	_joy_base.modulate.a = 0.6
	_joy_knob.modulate.a = 0.9
	get_viewport().size_changed.connect(_layout)
	touch_enabled = DisplayServer.is_touchscreen_available()
	_layout()
	_apply_visibility()

func set_active(on: bool) -> void:
	_want_visible = on
	if not on:
		release_all()
	_apply_visibility()

func _apply_visibility() -> void:
	if _root:
		_root.visible = _want_visible and touch_enabled

func release_all() -> void:
	_fingers.clear()
	_joy_finger = -1
	axis = Vector2.ZERO
	if _joy_base:
		_joy_base.visible = false
		_joy_knob.visible = false
	for k in held.keys():
		held[k] = false
	for n in _btns:
		_btns[n].modulate.a = 0.72

func _layout() -> void:
	if _root == null:
		return
	var vs := get_viewport().get_visible_rect().size
	var u: float = clampf(minf(vs.x, vs.y) / 7.0, 56.0, 120.0)
	_u = u
	for n in LAYOUT.keys():
		var d: Array = LAYOUT[n]
		var sz: float = u * float(d[2])
		var off: Vector2 = d[1] * u
		var c := Vector2.ZERO
		match String(d[0]):
			"bl": c = Vector2(off.x, vs.y - off.y)
			"br": c = Vector2(vs.x - off.x, vs.y - off.y)
			"tr": c = Vector2(vs.x - off.x, off.y)
		var r: TextureRect = _btns[n]
		r.size = Vector2(sz, sz)
		r.position = c - Vector2(sz, sz) * 0.5

func _hit(p: Vector2) -> String:
	var best := ""
	var best_d := 1e9
	for n in _btns:
		var r: TextureRect = _btns[n]
		var c := r.position + r.size * 0.5
		var d := p.distance_to(c)
		if d <= r.size.x * 0.58 and d < best_d:
			best_d = d
			best = n
	return best

func _press(n: String, finger: int) -> void:
	_fingers[finger] = n
	_btns[n].modulate.a = 1.0
	if HOLD.has(n):
		held[n] = true
		return
	match n:
		"fire": fire_pressed.emit()
		"act": act_pressed.emit()
		"reload": reload_pressed.emit()
		"shove": shove_pressed.emit()
		"turn180": turn180_pressed.emit()
		"case": case_pressed.emit()
		"pause": pause_pressed.emit()

func _release(finger: int) -> void:
	if not _fingers.has(finger):
		return
	var n: String = _fingers[finger]
	_fingers.erase(finger)
	_btns[n].modulate.a = 0.72
	if HOLD.has(n):
		# still held by another finger?
		var still := false
		for f in _fingers:
			if _fingers[f] == n:
				still = true
		held[n] = still

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		if not touch_enabled:
			touch_enabled = true
			_apply_visibility()
	if _root == null or not _root.visible:
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			var n := _hit(event.position)
			if n != "":
				_press(n, event.index)
				get_viewport().set_input_as_handled()
			elif _joy_finger == -1 and event.position.x < get_viewport().get_visible_rect().size.x * 0.5:
				_joy_finger = event.index
				_joy_center = event.position
				_joy_set(event.position)
				get_viewport().set_input_as_handled()
		else:
			if event.index == _joy_finger:
				_joy_finger = -1
				axis = Vector2.ZERO
				_joy_base.visible = false
				_joy_knob.visible = false
			_release(event.index)
	elif event is InputEventScreenDrag:
		if event.index == _joy_finger:
			_joy_set(event.position)
			return
		# slide between D-pad buttons
		if _fingers.has(event.index):
			var cur: String = _fingers[event.index]
			var n := _hit(event.position)
			if n != cur and HOLD.has(cur) and n != "" and HOLD.has(n):
				_release(event.index)
				_press(n, event.index)


func _joy_set(p: Vector2) -> void:
	var rad := _u * 1.1
	var off := p - _joy_center
	if off.length() > rad:
		off = off.normalized() * rad
	var v := off / rad
	# dead zone, then clamp
	axis = Vector2.ZERO if v.length() < 0.18 else Vector2(v.x, -v.y)
	var bs := rad * 2.0
	_joy_base.size = Vector2(bs, bs)
	_joy_base.position = _joy_center - _joy_base.size * 0.5
	var ks := rad * 0.9
	_joy_knob.size = Vector2(ks, ks)
	_joy_knob.position = _joy_center + off - _joy_knob.size * 0.5
	_joy_base.visible = true
	_joy_knob.visible = true
