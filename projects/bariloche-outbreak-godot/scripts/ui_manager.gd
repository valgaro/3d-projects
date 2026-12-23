class_name UIManager
extends CanvasLayer
## Full game UI built with Godot Control nodes:
## Title screen, HUD (HP/EST, ammo, room, prompt, Pro Mode, Lang, Audio),
## Attaché Case inventory grid with manual combine/use/discard,
## Diary note viewer, Pause, Game Over, and Victory screens.

const CREST_TEX := preload("res://assets/ui/cerro_catedral_crest.png")
const FONT_TITLE := preload("res://assets/fonts/Spectral-Bold.ttf")
const FONT_MONO := preload("res://assets/fonts/SpaceMono-Bold.ttf")

signal start_game_requested()
signal continue_game_requested()
signal resume_requested()
signal toggle_pro_requested()
signal toggle_lang_requested()
signal toggle_mute_requested()
signal toggle_inventory_requested()
signal toggle_pause_requested()
signal close_note_requested()
signal use_item_requested(item_id: String)
signal discard_item_requested(item_id: String)
signal combine_items_requested(id_a: String, id_b: String)

var _title_panel: Control
var _hud_panel: Control
var _inv_panel: Control
var _note_panel: Control
var _pause_panel: Control
var _end_panel: Control

var _lbl_room: Label
var _lbl_hp: Label
var _lbl_ammo: Label
var _lbl_prompt: Label
var _lbl_toast: Label
var _btn_pro: Button
var _btn_pro_title: Button
var _btn_lang: Button
var _btn_lang_title: Button
var _btn_mute: Button
var _btn_continue: Button

var _inv_list: VBoxContainer
var _inv_status: Label
var _btn_use: Button
var _btn_combine: Button
var _btn_discard: Button
var _selected_item_id := ""
var _combine_source_id := ""

var _note_title: Label
var _note_meta: Label
var _note_body: RichTextLabel

var _end_title: Label
var _end_stats: Label

var _toast_timer := 0.0
var _lang := "en"
var _pro_mode := false


func _ready() -> void:
	layer = 10
	_build_title_screen()
	_build_hud()
	_build_inventory_panel()
	_build_note_panel()
	_build_pause_panel()
	_build_end_panel()
	show_screen("title")


func _process(delta: float) -> void:
	if _toast_timer > 0.0:
		_toast_timer -= delta
		if _toast_timer <= 0.0 and _lbl_toast != null:
			_lbl_toast.visible = false


func _style_box(bg: Color, border: Color, radius: int = 4) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(radius)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 10
	sb.content_margin_bottom = 10
	return sb


func _make_button(txt: String, width: float = 0.0) -> Button:
	var b := Button.new()
	b.text = txt
	b.add_theme_font_override("font", FONT_MONO)
	b.add_theme_font_size_override("font_size", 13)
	b.add_theme_stylebox_override("normal", _style_box(Color(0.08, 0.10, 0.14, 0.9), Color(0.55, 0.44, 0.24, 0.85)))
	b.add_theme_stylebox_override("hover", _style_box(Color(0.18, 0.14, 0.09, 0.95), Color(0.92, 0.72, 0.34, 1.0)))
	if width > 0.0:
		b.custom_minimum_size = Vector2(width, 36)
	return b


func _make_label(txt: String, font: Font, size: int, color: Color) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_override("font", font)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


func _build_title_screen() -> void:
	_title_panel = ColorRect.new()
	(_title_panel as ColorRect).color = Color(0.03, 0.04, 0.07, 0.88)
	_title_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_title_panel)

	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_title_panel.add_child(center)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 12)
	center.add_child(vb)

	var crest := TextureRect.new()
	crest.texture = CREST_TEX
	crest.expand_mode = TextureRect.EXPAND_FIT_WIDTH_PROPORTIONAL
	crest.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	crest.custom_minimum_size = Vector2(180, 120)
	vb.add_child(crest)

	var title := _make_label("BARILOCHE OUTBREAK", FONT_TITLE, 42, Color(0.94, 0.78, 0.42))
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(title)

	var sub := _make_label("HOTEL NAHUEL HUAPI", FONT_MONO, 14, Color(0.75, 0.82, 0.92))
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(sub)

	var btn_start := _make_button("NEW GAME", 220)
	btn_start.pressed.connect(func(): start_game_requested.emit())
	vb.add_child(btn_start)

	_btn_continue = _make_button("CONTINUE", 220)
	_btn_continue.pressed.connect(func(): continue_game_requested.emit())
	vb.add_child(_btn_continue)

	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 8)
	vb.add_child(row)

	_btn_pro_title = _make_button("PRO: OFF", 106)
	_btn_pro_title.pressed.connect(func(): toggle_pro_requested.emit())
	row.add_child(_btn_pro_title)

	_btn_lang_title = _make_button("LANG: EN", 106)
	_btn_lang_title.pressed.connect(func(): toggle_lang_requested.emit())
	row.add_child(_btn_lang_title)


func _build_hud() -> void:
	_hud_panel = Control.new()
	_hud_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_hud_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_hud_panel)

	# Top-left status box
	var tl := PanelContainer.new()
	tl.position = Vector2(18, 16)
	tl.add_theme_stylebox_override("panel", _style_box(Color(0.04, 0.05, 0.08, 0.72), Color(0.45, 0.36, 0.22, 0.65)))
	_hud_panel.add_child(tl)
	var vb := VBoxContainer.new()
	tl.add_child(vb)
	_lbl_room = _make_label("Grand Reception Lobby", FONT_TITLE, 18, Color(0.95, 0.85, 0.65))
	vb.add_child(_lbl_room)
	_lbl_hp = _make_label("HP 100  FINE", FONT_MONO, 13, Color(0.35, 0.90, 0.56))
	vb.add_child(_lbl_hp)
	_lbl_ammo = _make_label("9MM  10 / 12", FONT_MONO, 13, Color(0.95, 0.76, 0.32))
	vb.add_child(_lbl_ammo)

	# Top-right quick buttons
	var tr := HBoxContainer.new()
	tr.anchor_left = 1.0
	tr.anchor_right = 1.0
	tr.position = Vector2(-430, 16)
	tr.add_theme_constant_override("separation", 6)
	_hud_panel.add_child(tr)

	var b_case := _make_button("CASE [TAB]")
	b_case.pressed.connect(func(): toggle_inventory_requested.emit())
	tr.add_child(b_case)

	_btn_pro = _make_button("STD")
	_btn_pro.pressed.connect(func(): toggle_pro_requested.emit())
	tr.add_child(_btn_pro)

	_btn_lang = _make_button("EN")
	_btn_lang.pressed.connect(func(): toggle_lang_requested.emit())
	tr.add_child(_btn_lang)

	_btn_mute = _make_button("SFX ON")
	_btn_mute.pressed.connect(func(): toggle_mute_requested.emit())
	tr.add_child(_btn_mute)

	var b_pause := _make_button("ESC")
	b_pause.pressed.connect(func(): toggle_pause_requested.emit())
	tr.add_child(b_pause)

	# Bottom interaction prompt (hidden in Pro Mode)
	_lbl_prompt = _make_label("", FONT_MONO, 15, Color(1.0, 0.92, 0.72))
	_lbl_prompt.anchor_left = 0.5
	_lbl_prompt.anchor_right = 0.5
	_lbl_prompt.anchor_top = 1.0
	_lbl_prompt.anchor_bottom = 1.0
	_lbl_prompt.offset_left = -280
	_lbl_prompt.offset_right = 280
	_lbl_prompt.offset_top = -68
	_lbl_prompt.offset_bottom = -36
	_lbl_prompt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hud_panel.add_child(_lbl_prompt)

	# Toast message
	_lbl_toast = _make_label("", FONT_MONO, 14, Color(0.95, 0.85, 0.55))
	_lbl_toast.anchor_left = 0.5
	_lbl_toast.anchor_right = 0.5
	_lbl_toast.anchor_top = 1.0
	_lbl_toast.anchor_bottom = 1.0
	_lbl_toast.offset_left = -360
	_lbl_toast.offset_right = 360
	_lbl_toast.offset_top = -108
	_lbl_toast.offset_bottom = -74
	_lbl_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_lbl_toast.visible = false
	_hud_panel.add_child(_lbl_toast)


func _build_inventory_panel() -> void:
	_inv_panel = ColorRect.new()
	(_inv_panel as ColorRect).color = Color(0.02, 0.03, 0.05, 0.82)
	_inv_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_inv_panel)

	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_inv_panel.add_child(center)

	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(560, 420)
	card.add_theme_stylebox_override("panel", _style_box(Color(0.06, 0.07, 0.10, 0.96), Color(0.68, 0.52, 0.28, 0.9)))
	center.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	card.add_child(vb)

	var hdr := _make_label("ATTACHÉ CASE", FONT_TITLE, 24, Color(0.95, 0.80, 0.45))
	vb.add_child(hdr)

	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(520, 250)
	vb.add_child(scroll)

	_inv_list = VBoxContainer.new()
	_inv_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_inv_list)

	_inv_status = _make_label("", FONT_MONO, 12, Color(0.75, 0.82, 0.90))
	vb.add_child(_inv_status)

	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	vb.add_child(actions)

	_btn_use = _make_button("USE", 110)
	_btn_use.pressed.connect(func():
		if _selected_item_id != "":
			use_item_requested.emit(_selected_item_id)
	)
	actions.add_child(_btn_use)

	_btn_combine = _make_button("COMBINE", 120)
	_btn_combine.pressed.connect(func():
		if _selected_item_id == "":
			return
		if _combine_source_id == "":
			_combine_source_id = _selected_item_id
			_inv_status.text = ("Select 2nd item to combine..." if _lang == "en" else "Elegí el 2do objeto para combinar...")
		else:
			var src := _combine_source_id
			_combine_source_id = ""
			combine_items_requested.emit(src, _selected_item_id)
	)
	actions.add_child(_btn_combine)

	_btn_discard = _make_button("DISCARD", 110)
	_btn_discard.pressed.connect(func():
		if _selected_item_id != "":
			discard_item_requested.emit(_selected_item_id)
	)
	actions.add_child(_btn_discard)

	var b_close := _make_button("CLOSE [TAB]", 130)
	b_close.pressed.connect(func(): toggle_inventory_requested.emit())
	actions.add_child(b_close)


func _build_note_panel() -> void:
	_note_panel = ColorRect.new()
	(_note_panel as ColorRect).color = Color(0.02, 0.03, 0.05, 0.85)
	_note_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_note_panel)

	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_note_panel.add_child(center)

	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(560, 380)
	card.add_theme_stylebox_override("panel", _style_box(Color(0.14, 0.11, 0.08, 0.98), Color(0.72, 0.58, 0.34, 0.95)))
	center.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	card.add_child(vb)

	_note_title = _make_label("", FONT_TITLE, 24, Color(0.98, 0.90, 0.72))
	vb.add_child(_note_title)
	_note_meta = _make_label("", FONT_MONO, 12, Color(0.82, 0.72, 0.55))
	vb.add_child(_note_meta)
	_note_body = RichTextLabel.new()
	_note_body.custom_minimum_size = Vector2(520, 230)
	_note_body.fit_content = false
	vb.add_child(_note_body)

	var b_close := _make_button("CLOSE [E]", 160)
	b_close.pressed.connect(func(): close_note_requested.emit())
	vb.add_child(b_close)


func _build_pause_panel() -> void:
	_pause_panel = ColorRect.new()
	(_pause_panel as ColorRect).color = Color(0.02, 0.03, 0.05, 0.80)
	_pause_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_pause_panel)

	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_pause_panel.add_child(center)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	center.add_child(vb)

	var lbl := _make_label("PAUSED", FONT_TITLE, 34, Color(0.95, 0.82, 0.45))
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(lbl)

	var b_res := _make_button("RESUME", 200)
	b_res.pressed.connect(func(): resume_requested.emit())
	vb.add_child(b_res)

	var b_rst := _make_button("RESTART", 200)
	b_rst.pressed.connect(func(): start_game_requested.emit())
	vb.add_child(b_rst)


func _build_end_panel() -> void:
	_end_panel = ColorRect.new()
	(_end_panel as ColorRect).color = Color(0.05, 0.01, 0.02, 0.88)
	_end_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_end_panel)

	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_end_panel.add_child(center)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	center.add_child(vb)

	_end_title = _make_label("YOU DIED", FONT_TITLE, 42, Color(0.92, 0.22, 0.22))
	_end_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(_end_title)

	_end_stats = _make_label("", FONT_MONO, 14, Color(0.90, 0.88, 0.84))
	_end_stats.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(_end_stats)

	var b_again := _make_button("NEW GAME", 220)
	b_again.pressed.connect(func(): start_game_requested.emit())
	vb.add_child(b_again)


func show_screen(screen_name: String, has_save: bool = false) -> void:
	_title_panel.visible = (screen_name == "title")
	_hud_panel.visible = (screen_name == "playing")
	_inv_panel.visible = (screen_name == "inventory")
	_note_panel.visible = (screen_name == "note")
	_pause_panel.visible = (screen_name == "paused")
	_end_panel.visible = (screen_name == "gameover" or screen_name == "victory")
	if screen_name == "title" and _btn_continue != null:
		_btn_continue.visible = has_save
	if screen_name == "gameover":
		_end_title.text = "ESTÁS MUERTO" if _lang == "es" else "YOU DIED"
		_end_title.add_theme_color_override("font_color", Color(0.92, 0.22, 0.22))
	elif screen_name == "victory":
		_end_title.text = "ESCAPASTE" if _lang == "es" else "ESCAPED"
		_end_title.add_theme_color_override("font_color", Color(0.36, 0.90, 0.56))


func update_settings(lang: String, pro_mode: bool, muted: bool) -> void:
	_lang = lang
	_pro_mode = pro_mode
	var pro_txt := "PRO" if pro_mode else "STD"
	if _btn_pro != null:
		_btn_pro.text = pro_txt
	if _btn_pro_title != null:
		_btn_pro_title.text = "PRO: " + ("ON" if pro_mode else "OFF")
	var lang_txt := lang.to_upper()
	if _btn_lang != null:
		_btn_lang.text = lang_txt
	if _btn_lang_title != null:
		_btn_lang_title.text = "LANG: " + lang_txt
	if _btn_mute != null:
		_btn_mute.text = "SFX OFF" if muted else "SFX ON"
	if _lbl_prompt != null and pro_mode:
		_lbl_prompt.text = ""


func update_hud(room_title: String, hp: float, mag_ammo: int, reserve_ammo: int, prompt: String, grabbed: bool) -> void:
	_lbl_room.text = room_title
	var cond := "FINE" if hp >= 65.0 else ("CAUTION" if hp >= 30.0 else "DANGER")
	if _lang == "es":
		cond = "BIEN" if hp >= 65.0 else ("CUIDADO" if hp >= 30.0 else "PELIGRO")
	var hp_lbl := "EST" if _lang == "es" else "HP"
	_lbl_hp.text = "%s %d  %s" % [hp_lbl, int(round(hp)), cond]
	var col := Color(0.35, 0.90, 0.56) if hp >= 65.0 else (Color(0.95, 0.78, 0.25) if hp >= 30.0 else Color(0.95, 0.26, 0.26))
	_lbl_hp.add_theme_color_override("font_color", col)
	_lbl_ammo.text = "9MM  %d / %d" % [mag_ammo, reserve_ammo]
	if _pro_mode:
		_lbl_prompt.text = ""
	elif grabbed:
		_lbl_prompt.text = "[Q / SPACE] ZAFARSE" if _lang == "es" else "[Q / SPACE] BREAK FREE"
	else:
		_lbl_prompt.text = prompt


func show_toast(msg: String, duration: float = 2.6) -> void:
	if _lbl_toast == null:
		return
	_lbl_toast.text = msg
	_lbl_toast.visible = true
	_toast_timer = duration


func refresh_inventory(items: Array[Dictionary], status_msg: String = "") -> void:
	for c in _inv_list.get_children():
		c.queue_free()
	var item_text: Dictionary = DataLoader.i18n.get("itemText", {}).get(_lang, {})
	for entry in items:
		var itype := str(entry["type"])
		var iid := str(entry["id"])
		var qty := int(entry["qty"])
		var name_str := itype
		if item_text.has(itype):
			name_str = str(item_text[itype].get("name", itype))
		var b := _make_button("%s  (x%d)" % [name_str, qty])
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		if iid == _selected_item_id:
			b.modulate = Color(1.0, 0.9, 0.6)
		b.pressed.connect(func():
			_selected_item_id = iid
			refresh_inventory(items, item_text.get(itype, {}).get("description", ""))
		)
		_inv_list.add_child(b)
	_inv_status.text = status_msg


func show_note(title: String, author: String, date_line: String, body_lines: Array) -> void:
	_note_title.text = title
	_note_meta.text = "%s — %s" % [author, date_line]
	var lines: PackedStringArray = []
	for line in body_lines:
		lines.append(str(line))
	_note_body.text = "\n\n".join(lines)


func set_end_stats(kills: int, score: int, diaries: int, total_diaries: int) -> void:
	_end_stats.text = "KILLS: %d  |  SCORE: %d  |  DIARIES: %d/%d" % [kills, score, diaries, total_diaries]
