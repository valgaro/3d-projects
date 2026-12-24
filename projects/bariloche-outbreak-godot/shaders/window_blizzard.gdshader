shader_type spatial;
render_mode unshaded, cull_back;

uniform sampler2D window_tex : source_color, filter_linear_mipmap;
uniform float sway_amp : hint_range(0.0, 0.05) = 0.014;
uniform float mist_strength : hint_range(0.0, 0.6) = 0.22;
uniform float snow_intensity : hint_range(0.0, 2.0) = 1.0;

varying vec3 v_world_pos;
varying vec3 v_local_right;
varying vec3 v_local_up;
varying vec3 v_local_normal;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash(i);
	float b = hash(i + vec2(1.0, 0.0));
	float c = hash(i + vec2(0.0, 1.0));
	float d = hash(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float snow_layer(vec2 uv, float scale, float speed_x, float speed_y, float t) {
	// Subtract speed_y so flakes fall downward in Godot UV space (v=0 top, v=1 bottom)
	vec2 p = uv * scale + vec2(t * speed_x, -t * speed_y);
	vec2 id = floor(p);
	vec2 f = fract(p) - 0.5;
	float rnd = hash(id);
	vec2 offs = vec2(rnd - 0.5, fract(rnd * 37.3) - 0.5) * 0.68;
	vec2 d = (f - offs) * vec2(1.65, 0.68);
	float flake = smoothstep(0.22, 0.03, length(d));
	return flake * step(0.40, rnd);
}

void vertex() {
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_local_right = normalize((MODEL_MATRIX * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
	v_local_up = normalize((MODEL_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
	v_local_normal = normalize((MODEL_MATRIX * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
}

void fragment() {
	// Bottom-up UV for ground-anchored sway/mist masks matching world.ts
	vec2 uv_up = vec2(UV.x, 1.0 - UV.y);
	float t = TIME;

	// True 3D camera-to-pane view ray projected into window tangent space
	vec3 view_dir_w = normalize(v_world_pos - CAMERA_POSITION_WORLD);
	float vz = max(0.26, abs(dot(view_dir_w, normalize(v_local_normal))));
	vec2 p_dir = vec2(dot(view_dir_w, normalize(v_local_right)), dot(view_dir_w, normalize(v_local_up))) / vz;
	p_dir = clamp(p_dir, vec2(-1.15), vec2(1.15));

	// Seamless periodic looping wind gust (8-second cycle: 2*pi/8)
	float loop_w = t * 0.785398;
	float gust_wave = sin(loop_w) * 0.62 + sin(loop_w * 2.0 + 0.9) * 0.28 + sin(loop_w * 3.0) * 0.10;

	// Overscan zoom (0.76) gives generous room for view-ray parallax & sway with zero edge clipping
	vec2 base_uv = (UV - 0.5) * 0.76 + 0.5 + vec2(p_dir.x, -p_dir.y) * 0.092;

	// Organic wind sway anchored at the ground (scaled by sway_amp so rigid stone/timber stay solid)
	float height_mask = smoothstep(0.05, 0.92, uv_up.y);
	float ripple_amp = sway_amp * 0.32;
	float branch_ripple = sin(uv_up.y * 14.0 + loop_w * 2.0) * ripple_amp + cos(uv_up.x * 9.0 - loop_w * 2.0) * (ripple_amp * 0.65);
	base_uv.x += (gust_wave * sway_amp + branch_ripple) * height_mask;
	base_uv.y -= sin(uv_up.x * 6.0 + loop_w) * (sway_amp * 0.2) * height_mask;
	vec3 col = texture(window_tex, clamp(base_uv, vec2(0.002), vec2(0.998))).rgb;

	// Subtle cold moonlit blizzard mist sweeping through the exterior scene
	float haze = vnoise(vec2(uv_up.x * 2.6 + p_dir.x * 0.4 + t * 0.24, uv_up.y * 2.2 - t * 0.05));
	float valley_band = smoothstep(0.10, 0.80, uv_up.y);
	col = mix(col, vec3(0.26, 0.38, 0.52), haze * mist_strength * valley_band);

	// Three parallax-shifted layers of slanting blizzard snow streaks across the exterior depth
	float s_far = snow_layer(UV + vec2(p_dir.x, -p_dir.y) * 0.05 + vec2(0.11, 0.53), 36.0, 1.8, 3.2, t);
	float s_mid = snow_layer(UV + vec2(p_dir.x, -p_dir.y) * 0.12, 22.0, 3.2, 5.2, t);
	float s_near = snow_layer(UV + vec2(p_dir.x, -p_dir.y) * 0.21 + vec2(0.41, 0.23), 13.0, 5.0, 7.8, t);
	col += vec3(0.72, 0.86, 1.0) * (s_far * 0.28 + s_mid * 0.44 + s_near * 0.52) * snow_intensity;

	// Crystalline frost rime creeping inward from glass borders
	vec2 edge = min(UV, 1.0 - UV);
	float border_dist = min(edge.x, edge.y);
	float frost_noise = vnoise(UV * 14.0) * 0.65 + vnoise(UV * 32.0) * 0.35;
	float frost_mask = 1.0 - smoothstep(0.015, 0.16 + frost_noise * 0.11, border_dist);
	float center_frost = smoothstep(0.62, 0.94, frost_noise) * 0.14;
	float total_frost = clamp(frost_mask * 0.68 + center_frost, 0.0, 0.75);
	col = mix(col, vec3(0.56, 0.76, 0.94), total_frost * 0.48);

	// Subtle icy glass Fresnel sheen at oblique camera angles
	float fresnel = pow(1.0 - clamp(vz, 0.0, 1.0), 3.0);
	col = mix(col, vec3(0.42, 0.56, 0.72), fresnel * 0.26);

	// Gentle moonlight cloud luminance pulse matching the wind gusts
	float gust_lum = 0.96 + 0.09 * gust_wave + 0.04 * sin(loop_w * 4.0);
	ALBEDO = col * gust_lum * 1.18;
}
