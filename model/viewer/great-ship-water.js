export const greatShipGlsl = trail => /* glsl */`
  uniform float uWay;
  const float DECK_LOW = 16.4, STEM = 317.0;
  float square(float v) { return v * v; }
  float besideHull(vec2 b, float y) { return abs(b.y) - halfBreadth(vec3(clamp(b.x, 6.5, STEM + 2.0), y, 0.0)); }
  float kelvin(float s, float z) {
    float aft = max(s, 1.0), cusp = 0.31 * aft, wide = 5.0 + 0.055 * aft, deep = max(uWay * uWay, 9.0) / 9.81;
    float divergent = cos((s * 0.80 + z * 0.60) / (deep * 0.64)) * exp(-square((z - cusp) / wide)), transverse = 0.42 * cos(s / deep) * (1.0 - smoothstep(0.7 * cusp, cusp + wide, z));
    return (divergent * 1.25 + transverse * smoothstep(300.0, 360.0, s)) * smoothstep(10.0, 60.0, s) * exp(-s / 480.0);
  }
  float heaped(vec2 b) {
    float s = STEM - b.x, d = max(besideHull(b, 1.0), 0.0);
    if (s < -14.0 || s > 1100.0 || abs(b.y) > 420.0) return 0.0;
    float long_ = max(5.6 * uWay * uWay, 12.0), rise = smoothstep(-6.0, 9.0, s), aft = max(s - 7.0, 0.0), alongside = 1.0 - smoothstep(300.0, 420.0, s);
    float along = cos(6.2832 * aft / long_) * exp(-aft / 95.0) * rise * exp(-d / (5.0 + 0.08 * aft));
    float drawn = -0.28 * exp(-d / 12.0) * smoothstep(20.0, 90.0, s) * smoothstep(330.0, 250.0, s);
    float hump = 0.55 * exp(-square((s - 352.0) / 15.0)) * exp(-square(b.y / 11.0));
    return 0.021 * min(uWay * uWay, 90.0) * ((along + drawn) * alongside + hump) + 0.0052 * min(uWay * uWay, 110.0) * kelvin(s, abs(b.y));
  }
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way;
    seen = vec3(0.0);
    float side = p.z > 0.0 ? 1.0 : -1.0;
    vec3 grey = vec3(0.235, 0.255, 0.262) * (0.55 + 0.45 * uFair);
    if (-v.z * side > 0.02) {
      float t = max((p.z * side - 18.0) / (-v.z * side), 0.0);
      for (int i = 0; i < 4; i++) {
        vec3 h = p + v * t;
        t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 6.0, STEM + 9.0), clamp(h.y, 0.0, DECK_LOW), 0.0)), 0.0)) / (-v.z * side) * 0.9, 0.0);
      }
      vec3 h = p + v * t;
      if (h.x > 5.0 && h.x < STEM + 10.0 && h.y < DECK_LOW && abs(h.z * side - halfBreadth(vec3(h.x, clamp(h.y, 0.0, DECK_LOW), 0.0))) < 2.0) {
        float sunny = max(dot(normalize(mat3(uToBoat) * uLight).z, side), 0.0);
        seen = mix(vec3(0.02), grey * (0.7 + 0.5 * sunny), smoothstep(0.6, 1.6, h.y)) * mix(1.0, 0.45, smoothstep(6.0, 14.0, h.y) * smoothstep(20.0, 70.0, 317.0 - h.x));
        return true;
      }
    }
    float t = (DECK_LOW - p.y) / max(v.y, 1e-3);
    vec2 u = p.xz + v.xz * t;
    float wide = u.y > 0.0 ? mix(20.0, 34.0, smoothstep(265.0, 225.0, u.x)) : mix(20.0, 40.0, smoothstep(255.0, 226.0, u.x));
    if (v.y > 0.0 && u.x > 14.0 && u.x < 325.0 && abs(u.y) < wide) { seen = grey * 0.18; return true; }
    float t2 = (abs(p.z) - wide) / max(-v.z * side, 1e-3);
    vec3 e = p + v * t2;
    if (t2 > 0.0 && e.y > DECK_LOW && e.y < 20.0 && e.x > 14.0 && e.x < 326.0) { seen = grey * 0.75; return true; }
    return false;
  }
  float shipFoam(vec3 b, vec2 at, float web, vec4 trail_[${trail}], float far, out float milky) {
    float s = STEM - b.x, d = besideHull(b.xz, 1.0), beside = smoothstep(3.0, 9.0, b.x), way = clamp(uWay / 9.0, 0.0, 1.5), foam = 0.0;
    vec2 flow = vec2(b.x + uTime * uWay, b.z);
    milky = 0.0;
    float rough_ = vnoise(flow * vec2(0.16, 0.30)) * 0.6 + vnoise(flow * vec2(0.45, 0.9)) * 0.4;
    if (s > -5.0 && s < 330.0 && d < 60.0) {
      float aft = max(s, 0.0), wide = (1.2 + 7.5 * smoothstep(-2.0, 22.0, s) * exp(-aft / 65.0) + 1.5 * smoothstep(60.0, 260.0, s) + 2.4 * uSlam * exp(-aft / 80.0)) * (0.35 + 0.75 * way) * (0.12 + 1.9 * square(vnoise(flow * vec2(0.21, 0.35) + 3.0) * 0.6 + vnoise(flow * vec2(0.9, 1.7)) * 0.4 + 0.12));
      float collar = (1.0 - smoothstep(0.25 * wide, wide, d)) * smoothstep(-4.0, 1.0, s) * smoothstep(0.02, 0.4, way) * beside;
      foam = collar * smoothstep(0.36, 0.86, web + 0.42 * collar + 0.3 * (rough_ - 0.5)) * 0.9;
      milky = 0.8 * collar;
      float arm = d - 0.19 * max(s - 8.0, 0.0), sheet = exp(-arm * arm / (5.0 + 0.10 * aft)) * smoothstep(6.0, 26.0, s) * exp(-aft / 110.0) * way;
      foam = max(foam, sheet * smoothstep(0.42, 0.72, web + 0.30 * sheet + 0.35 * (rough_ - 0.5)));
      float scattered = (1.0 - smoothstep(3.0, 9.0 + 0.09 * aft, d)) * smoothstep(20.0, 90.0, s) * way * beside;
      foam = max(foam, 0.75 * scattered * smoothstep(0.60, 0.86, web + 0.55 * (rough_ - 0.42)));
    }
    if (all(greaterThan(at, uWakeBounds.xy)) && all(lessThan(at, uWakeBounds.zw))) {
      float nearest = 1e4, aft = 0.0, power = 0.0, aside = 0.0, lon = 0.0;
      vec2 still = at + uDrift;
      for (int i = 0; i < ${trail - 1}; i++) {
        vec2 from = trail_[i].xy, along = trail_[i + 1].xy - from, dir = along / max(length(along), 1e-3);
        float h = clamp(dot(at - from, dir) / max(length(along), 1e-3), 0.0, 1.0), away = length(at - from - along * h);
        if (away < nearest) {
          nearest = away;
          aft = mix(trail_[i].z, trail_[i + 1].z, h);
          power = mix(trail_[i].w, trail_[i + 1].w, h);
          aside = dot(at - from, vec2(-dir.y, dir.x));
          lon = dot(still, dir);
        }
      }
      float astern = smoothstep(10.0, 5.0, b.x) * min(power, 1.15) * (1.0 - smoothstep(420.0, 590.0, aft));
      float bank = aside > 0.0 ? 7.3 : 61.7, wander = vnoise(vec2(lon * 0.036, bank)) * 0.6 + vnoise(vec2(lon * 0.13, bank)) * 0.4 - 0.5;
      float body = 14.5 + 0.052 * aft + (3.0 + 9.0 * smoothstep(0.0, 160.0, aft)) * wander, across = nearest / body;
      float roil = vnoise(still * 0.10) * 0.45 + vnoise(still * 0.27 + 5.0) * 0.33 + vnoise(still * 0.71 + 9.0) * 0.22;
      float streaks = vnoise(vec2(lon * 0.030, aside * 0.42 + 2.5 * roil)) * 0.6 + vnoise(vec2(lon * 0.085, aside * 1.10 + 3.0 * roil)) * 0.4;
      float inside = 1.0 - smoothstep(0.72, 1.06, across + 0.35 * (roil - 0.5)), fresh = exp(-aft / 62.0), old = exp(-aft / 260.0);
      float jets = exp(-square((nearest - 6.5) / 5.5)) * fresh, rim = exp(-square((across - 0.93) / 0.13)) * old;
      float cover = astern * inside * (0.95 * fresh + 0.55 * jets + old * (0.16 + 1.0 * smoothstep(0.38, 0.74, streaks))) + 0.62 * astern * rim * smoothstep(0.30, 0.66, roil * 0.6 + streaks * 0.4);
      cover = clamp(cover, 0.0, 1.0);
      float fine = mix(web, 0.36, smoothstep(110.0, 420.0, far)), torn = smoothstep(0.80 - 0.78 * cover, 1.12 - 0.62 * cover, fine + 0.62 * (roil - 0.30));
      foam = max(foam, torn * smoothstep(0.02, 0.30, cover) * (0.55 + 0.45 * cover));
      milky = max(milky, astern * inside * (0.95 * fresh + 0.62 * old * (0.55 + 0.7 * roil)));
    }
    return foam;
  }`
