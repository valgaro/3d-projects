shader_type spatial;
render_mode unshaded, cull_back;

uniform sampler2D window_tex : source_color, filter_linear_mipmap;
uniform float parallax_strength : hint_range(0.0, 0.25) = 0.085;
uniform float snow_speed : hint_range(0.0, 2.0) = 0.55;
uniform float night_tint : hint_range(0.2, 1.5) = 0.92;
uniform vec3 rim_color : source_color = vec3(0.45, 0.62, 0.85);

varying vec3 v_world_pos;
varying vec3 v_world_normal;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void vertex() {
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_world_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	vec3 view_dir = normalize(CAMERA_POSITION_WORLD - v_world_pos);
	// Project view offset onto local tangent plane for pseudo-cubemap parallax
	vec2 parallax = (VIEW.xy / max(abs(VIEW.z), 0.35)) * parallax_strength;
	vec2 uv = clamp(UV - parallax, vec2(0.02), vec2(0.98));
	vec3 col = texture(window_tex, uv).rgb * night_tint;

	// Subtle drifting blizzard snow flakes across glass
	float t = TIME * snow_speed;
	vec2 s_uv1 = UV * vec2(18.0, 12.0) + vec2(t * 0.9, t * 2.1);
	vec2 cell1 = floor(s_uv1);
	vec2 local1 = fract(s_uv1) - 0.5;
	float flake1 = smoothstep(0.18, 0.03, length(local1)) * step(0.88, hash(cell1));

	vec2 s_uv2 = UV * vec2(30.0, 18.0) + vec2(-t * 0.4, t * 3.0);
	vec2 cell2 = floor(s_uv2);
	vec2 local2 = fract(s_uv2) - 0.5;
	float flake2 = smoothstep(0.15, 0.02, length(local2)) * step(0.92, hash(cell2 + 7.1));

	col += vec3(0.75, 0.85, 1.0) * (flake1 * 0.45 + flake2 * 0.25);

	// Fresnel glass reflection rim
	float ndv = clamp(dot(normalize(v_world_normal), view_dir), 0.0, 1.0);
	float fresnel = pow(1.0 - ndv, 3.0);
	col = mix(col, rim_color, fresnel * 0.32);

	ALBEDO = col;
}
