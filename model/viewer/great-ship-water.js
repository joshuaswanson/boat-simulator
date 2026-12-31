import { skimmerGlsl } from './airboat-wake.js'
import { APART, HEEL } from './seaplane-plan.js'
import { APART as APART_VAKA } from './vaka-plan.js'
const CARRIER_SEEN = /* glsl */`
  const float DECK_LOW = 16.4;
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
  }`

const MEETS_HOUSE = /* glsl */`
  void clip(vec3 p, vec3 v, vec3 out_, float at, inout float enters, inout float leaves) {
    float away = at - dot(p, out_), rate = dot(v, out_), t = away / (abs(rate) < 1e-5 ? 1e-5 : rate);
    if (rate < 0.0) enters = max(enters, t); else leaves = min(leaves, t);
  }
  bool meetsHouse(vec3 p, vec3 v, vec3 low, vec3 high, vec4 ends, out float t, out vec3 hit) {
    float leaves = 1e4, wide = high.z;
    t = -1e4;
    clip(p, v, vec3(0.0, 1.0, 0.0), high.y, t, leaves);
    clip(p, v, vec3(0.0, -1.0, 0.0), -low.y, t, leaves);
    clip(p, v, vec3(1.0, ends.y, 0.0), high.x + ends.y * low.y, t, leaves);
    clip(p, v, vec3(-1.0, ends.x, 0.0), -low.x + ends.x * low.y, t, leaves);
    for (float side = -1.0; side < 2.0; side += 2.0) {
      clip(p, v, vec3(0.0, 0.0, side), wide, t, leaves);
      clip(p, v, vec3(1.0, ends.y, side), high.x + ends.y * low.y + wide - ends.w, t, leaves);
      clip(p, v, vec3(-1.0, ends.x, side), -low.x + ends.x * low.y + wide - ends.z, t, leaves);
    }
    hit = p + v * t;
    return t > 0.0 && t < leaves;
  }`

const YACHT_SEEN = /* glsl */`${MEETS_HOUSE}
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way + 1e-5, hit;
    float side = p.z > 0.0 ? 1.0 : -1.0, t, sunny = 0.62 + 0.75 * max(normalize(mat3(uToBoat) * uLight).z * side, 0.0);
    vec3 white = mix(vec3(0.30, 0.325, 0.34), vec3(0.62, 0.65, 0.67), uFair) * sunny, black = vec3(0.03, 0.036, 0.042);
    seen = vec3(0.0);
    if (-v.z * side > 0.02) {
      t = max((p.z * side - 4.5) / (-v.z * side), 0.0);
      for (int i = 0; i < 5; i++) {
        vec3 h = p + v * t;
        t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 0.1, uHull.x - 0.1), clamp(h.y, 0.0, uHull.z), 0.0)), 0.0)) / (-v.z * side) * 0.9, 0.0);
      }
      vec3 h = p + v * t;
      float breadth = halfBreadth(vec3(h.x, clamp(h.y, 0.0, uHull.z), 0.0));
      if (h.x > 0.0 && h.x < uHull.x && h.y < rail(h.x) + 0.05 && breadth > 0.03 && abs(h.z * side - breadth) < 0.35) {
        float panes = step(3.0, h.y) * step(h.y, 4.1) * step(25.2, h.x) * step(h.x, 34.7);
        seen = mix(mix(vec3(0.02, 0.03, 0.06), white, smoothstep(0.26, 0.36, h.y)), black, panes);
        return true;
      }
    }
    if (meetsHouse(p, v, vec3(7.6, 4.75, -4.4), vec3(36.6, 5.95, 4.4), vec4(0.0, 0.0, 1.6, 2.4), t, hit)) { seen = white; return true; }
    if (meetsHouse(p, v, vec3(12.8, 2.3, -3.4), vec3(25.0, 4.8, 3.4), vec4(0.0, 0.0, 0.5, 0.1), t, hit) || meetsHouse(p, v, vec3(14.8, 5.0, -3.2), vec3(34.4, 7.4, 3.2), vec4(0.2, 0.93, 0.5, 1.3), t, hit)) {
      float up = hit.y > 4.9 ? hit.y - 5.05 : hit.y - 2.0;
      seen = mix(white, black, smoothstep(0.62, 0.70, up) * (1.0 - smoothstep(2.08, 2.16, up)));
      return true;
    }
    if (meetsHouse(p, v, vec3(12.3, 7.35, -3.8), vec3(33.2, 7.7, 3.8), vec4(0.0, 0.0, 1.3, 2.2), t, hit) || meetsHouse(p, v, vec3(23.0, 7.6, -3.5), vec3(30.8, 8.5, 3.5), vec4(0.0, 0.6, 0.1, 1.9), t, hit)
      || meetsHouse(p, v, vec3(18.2, 9.76, -2.7), vec3(27.7, 10.05, 2.7), vec4(0.0, 0.0, 1.0, 1.0), t, hit) || meetsHouse(p, v, vec3(18.4, 7.6, -2.74), vec3(20.5, 9.8, 2.74), vec4(-0.4, -0.6, 0.0, 0.0), t, hit)
      || meetsHouse(p, v, vec3(20.3, 10.0, -0.75), vec3(23.3, 13.1, 0.75), vec4(0.1, 0.78, 0.0, 0.0), t, hit) || meetsHouse(p, v, vec3(20.9, 11.2, -2.2), vec3(22.0, 12.4, 2.2), vec4(0.0, 0.0, 0.3, 0.3), t, hit)) { seen = white * mix(0.8, 0.45, step(0.5, -normalize(v).y)); return true; }
    return false;
  }`

const IRONCLAD_SEEN = /* glsl */`${MEETS_HOUSE}
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way + 1e-5, hit;
    float side = p.z > 0.0 ? 1.0 : -1.0, t, nearest = 1e4, sunny = 0.62 + 0.75 * max(normalize(mat3(uToBoat) * uLight).z * side, 0.0), lit = mix(0.42, 1.0, uFair) * sunny;
    vec3 pale = vec3(0.215, 0.212, 0.190) * lit, grey = vec3(0.088) * lit, olive = vec3(0.036, 0.039, 0.028) * lit;
    seen = vec3(0.0);
    if (-v.z * side > 0.02) {
      t = max((p.z * side - 13.4) / (-v.z * side), 0.0);
      for (int i = 0; i < 6; i++) {
        vec3 h = p + v * t;
        t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 0.3, uHull.x - 0.3), clamp(h.y, 0.0, uHull.z), 0.0)), 0.0)) / (-v.z * side) * 0.8, 0.0);
      }
      vec3 h = p + v * t;
      float wide = halfBreadth(vec3(h.x, clamp(h.y, 0.0, uHull.z), 0.0));
      if (h.x > 0.0 && h.x < uHull.x && h.y < rail(h.x) + 0.1 && wide > 0.05 && abs(h.z * side - wide) < 0.8) {
        seen = mix(mix(mix(mix(olive, pale, smoothstep(3.5, 3.7, h.y)), olive, smoothstep(7.6, 7.8, h.y)), grey, smoothstep(10.1, 10.3, h.y)), pale, smoothstep(12.6, 12.8, h.y));
        nearest = t;
      }
    }
    #define BLOCK(low, high, ends, paint) if (meetsHouse(p, v, low, high, ends, t, hit) && t < nearest) { nearest = t; seen = paint; }
    BLOCK(vec3(30.2, 4.0, -19.4), vec3(42.0, 15.6, 19.4), vec4(-0.35, -0.35, 4.4, 4.4), mix(pale, grey, smoothstep(9.6, 10.0, hit.y)))
    BLOCK(vec3(32.4, 15.6, -17.2), vec3(42.4, 19.4, 17.2), vec4(0.0, 0.0, 3.0, 3.0), pale)
    BLOCK(vec3(33.0, 19.4, -16.0), vec3(41.0, 25.4, 16.0), vec4(0.1, 0.3, 2.4, 2.4), pale)
    BLOCK(vec3(13.6, 3.4, -15.6), vec3(22.4, 12.0, 15.6), vec4(0.0, 0.0, 2.8, 2.8), pale)
    BLOCK(vec3(24.6, 7.0, -14.7), vec3(30.4, 18.9, 14.7), vec4(0.0, 0.0, 1.8, 1.8), mix(olive, grey, smoothstep(11.2, 11.6, hit.y)))
    BLOCK(vec3(17.9, 14.0, -5.5), vec3(33.5, 23.7, 5.5), vec4(0.0, 0.0, 0.8, 0.3), mix(grey, pale, smoothstep(18.6, 19.0, hit.y)))
    BLOCK(vec3(25.1, 14.0, -5.6), vec3(36.3, 27.6, 5.6), vec4(0.0, 0.0, 2.2, 2.2), mix(grey, olive, smoothstep(24.8, 25.2, hit.y)))
    BLOCK(vec3(26.3, 27.6, -4.4), vec3(35.1, 34.4, 4.4), vec4(0.0, 0.3, 1.8, 1.8), mix(pale, vec3(0.42, 0.03, 0.015) * lit, step(29.1, hit.y) * step(hit.y, 30.4)))
    BLOCK(vec3(41.2, 14.0, -7.6), vec3(49.6, 24.8, 7.6), vec4(0.0, 0.0, 0.3, 0.3), mix(grey, pale, smoothstep(20.4, 20.8, hit.y)))
    BLOCK(vec3(48.1, 14.0, -6.9), vec3(54.6, 20.6, 6.9), vec4(0.0, 0.2, 0.3, 0.3), pale)
    BLOCK(vec3(2.1, 9.9, -3.1), vec3(7.2, 14.6, 3.1), vec4(0.2, 0.0, 0.3, 0.3), pale)
    return nearest < 1e4;
  }`

const LONGSHIP_SEEN = /* glsl */`
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way + 1e-5;
    float side = p.z > 0.0 ? 1.0 : -1.0;
    seen = vec3(0.0);
    if (-v.z * side < 0.02) return false;
    float t = max((p.z * side - 2.6) / (-v.z * side), 0.0);
    for (int i = 0; i < 5; i++) {
      vec3 h = p + v * t;
      t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 0.1, uHull.x - 0.1), clamp(h.y, 0.0, uHull.z), 0.0)), 0.0)) / (-v.z * side) * 0.9, 0.0);
    }
    vec3 h = p + v * t;
    float breadth = halfBreadth(vec3(h.x, clamp(h.y, 0.0, uHull.z), 0.0));
    if (h.x < 0.0 || h.x > uHull.x || h.y > rail(h.x) + 0.05 || breadth < 0.03 || abs(h.z * side - breadth) > 0.2) return false;
    seen = mix(vec3(0.030, 0.022, 0.016), vec3(0.082, 0.052, 0.032), uFair) * (0.6 + 0.8 * max(normalize(mat3(uToBoat) * uLight).z * side, 0.0));
    return true;
  }`

const YELLOWSUB_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 3.1').replace('> 0.2) return false', '> 0.3) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(mix(vec3(0.14, 0.105, 0.036), vec3(0.29, 0.215, 0.075), uFair), vec3(0.20, 0.016, 0.010), step(-0.02, h.y) * step(h.y, 0.12))')

const GALLEON_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 5.3').replace('> 0.2) return false', '> 0.4) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(mix(vec3(0.030, 0.021, 0.015), vec3(0.075, 0.046, 0.029), uFair), vec3(0.010), max(step(0.7, h.y) * step(h.y, 1.3), step(2.8, h.y) * step(h.y, 3.1)))')

const AIRBOAT_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 1.2').replace('> 0.2) return false', '> 0.08) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.012, 0.022, 0.012), vec3(0.030, 0.056, 0.028), uFair)')

const JETSKI_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 0.7').replace('> 0.2) return false', '> 0.06) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.012), mix(vec3(0.09, 0.14, 0.012), vec3(0.24, 0.36, 0.02), uFair), step(0.24, h.y))')

const SPEEDBOAT_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 1.3').replace('> 0.2) return false', '> 0.10) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(mix(vec3(0.30, 0.31, 0.32), vec3(0.62, 0.63, 0.63), uFair), mix(vec3(0.008, 0.035, 0.12), vec3(0.010, 0.060, 0.23), uFair), smoothstep(0.0, 0.03, h.y - mix(0.43, 0.68, smoothstep(0.4, 5.0, h.x))) * step(h.y, rail(h.x) - 0.12))')

const STEAMBOAT_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 6.0').replace('> 0.2) return false', '> 0.4) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(mix(vec3(0.10, 0.098, 0.092), vec3(0.30, 0.29, 0.27), uFair), vec3(0.05, 0.022, 0.016), step(h.y, 0.1))')

const TRAWLER_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 4.1').replace('> 0.2) return false', '> 0.3) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(mix(mix(vec3(0.004, 0.012, 0.035), vec3(0.012, 0.052, 0.17), uFair), mix(vec3(0.20), vec3(0.46), uFair), step(h.y, 0.26)), mix(vec3(0.035, 0.010, 0.008), vec3(0.11, 0.024, 0.016), uFair), step(h.y, 0.12))')

const VAKA_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', `p.z * side - ${(APART_VAKA + 0.65).toFixed(3)}`).replace('h.z * side - max(', `h.z * side - ${APART_VAKA.toFixed(3)} - max(`).replace('h.z * side - breadth', `h.z * side - ${APART_VAKA.toFixed(3)} - breadth`).replace('> 0.2) return false', '> 0.12) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.036, 0.021, 0.013), vec3(0.105, 0.056, 0.030), uFair)')

const LANDINGCRAFT_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 1.75').replace('> 0.2) return false', '> 0.12) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.010), mix(vec3(0.075, 0.088, 0.096), vec3(0.165, 0.195, 0.212), uFair), step(0.085, h.y))')

const GONDOLA_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 0.75').replace('> 0.2) return false', '> 0.06) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.006), vec3(0.016), uFair)')

const STOCHERKAHN_SEEN = GONDOLA_SEEN.replace('p.z * side - 0.75', 'p.z * side - 0.85').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.034, 0.016, 0.009), vec3(0.110, 0.048, 0.022), uFair)')

const SUBMERSIBLE_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 1.4').replace('> 0.2) return false', '> 0.12) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.17, 0.18, 0.18), vec3(0.34, 0.35, 0.35), uFair)')

const LIFEBOAT_SEEN = LONGSHIP_SEEN.replace('p.z * side - 2.6', 'p.z * side - 2.3').replace('> 0.2) return false', '> 0.15) return false').replace(/seen = mix\(vec3.*uFair\)/, 'seen = mix(vec3(0.012), mix(vec3(0.15, 0.16, 0.165), vec3(0.34, 0.35, 0.355), uFair), step(0.33, h.y))')

const SEAPLANE_SEEN = /* glsl */`
  float lump_(vec3 p, vec3 v, vec3 centre, vec3 size) {
    vec3 from = (p - centre) / size, way = v / size;
    float a = dot(way, way), b = dot(from, way), c = dot(from, from) - 1.0, inside = b * b - a * c;
    return inside > 0.0 && b < 0.0 ? (-b - sqrt(inside)) / a : 1e5;
  }
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    seen = vec3(0.0);
    if (abs(from.y - (uToBoat * vec4(from, 1.0)).y) > 6.0) return false;
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz + vec3(${HEEL.toFixed(3)}, 0.0, 0.0), v = mat3(uToBoat) * way + 1e-5;
    float floats = min(lump_(p, v, vec3(0.25, 0.06, ${APART}), vec3(4.1, 0.40, 0.44)), lump_(p, v, vec3(0.25, 0.06, -${APART}), vec3(4.1, 0.40, 0.44)));
    float body = lump_(p, v, vec3(-1.4, 1.95, 0.0), vec3(4.4, 0.78, 0.66)), nose = lump_(p, v, vec3(2.1, 1.72, 0.0), vec3(0.85, 0.70, 0.70)), wing = v.y > 0.0 ? (2.85 - p.y) / v.y : 1e5;
    vec3 h = p + v * wing;
    if (abs(h.x) > 0.79 || abs(h.z) > 7.3) wing = 1e5;
    float nearest = min(min(floats, body), min(nose, wing));
    if (nearest > 1e4) return false;
    float lit = mix(0.42, 1.0, uFair);
    seen = lit * (nearest == floats ? vec3(0.26, 0.28, 0.29) : nearest == nose ? vec3(0.22, 0.022, 0.014) : nearest == wing ? vec3(0.20, 0.19, 0.16) : (p + v * body).y < 1.72 ? vec3(0.20, 0.020, 0.012) : vec3(0.36, 0.34, 0.28));
    return true;
  }`

const LINER_SEEN = /* glsl */`
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way + 1e-5;
    float side = p.z > 0.0 ? 1.0 : -1.0, sunny = max(normalize(mat3(uToBoat) * uLight).z * side, 0.0), nearest = 1e5;
    vec3 white = mix(vec3(0.27, 0.29, 0.30), vec3(0.60, 0.62, 0.62), uFair) * (0.62 + 0.75 * sunny);
    seen = vec3(0.0);
    if (-v.z * side > 0.02) {
      float t = max((p.z * side - 14.2) / (-v.z * side), 0.0), wall = t;
      for (int i = 0; i < 5; i++) {
        vec3 h = p + v * t;
        t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 0.5, uHull.x - 0.5), clamp(h.y, 0.0, uHull.z), 0.0)), 0.0)) / (-v.z * side) * 0.9, 0.0);
      }
      vec3 h = p + v * t;
      float wide = halfBreadth(vec3(h.x, clamp(h.y, 0.0, uHull.z), 0.0)), top = rail(h.x), sheer_ = top - (h.x > 228.7 || h.x < 32.5 ? 2.74 : h.x > 213.7 || h.x < 48.6 ? 0.0 : 5.48);
      if (h.x > 0.0 && h.x < uHull.x && h.y < top && wide > 0.05 && abs(h.z * side - wide) < 1.2) {
        seen = mix(vec3(0.016, 0.017, 0.019) * (1.0 + sunny), white, smoothstep(sheer_ - 0.3, sheer_, h.y));
        return true;
      }
      vec3 w = p + v * wall;
      if (w.x > 59.0 && w.x < 210.0 && w.y > 13.0 && w.y < 18.0) { seen = white * mix(1.0, 0.35, step(15.6, w.y) * step(w.x, 141.0)); return true; }
      vec3 d = p + v * max((p.z * side - 8.0) / (-v.z * side), 0.0);
      if (d.x > 64.0 && d.x < 208.0 && d.y > 17.0 && d.y < 21.0) { seen = white * 0.9; nearest = 1.0; }
    }
    for (int i = 0; i < 4; i++) {
      float at_ = 193.4 - 35.6 * float(i), along = (p.x + 0.1735 * (p.y - 20.3) - at_) / 3.74, across = p.z / 2.9, u = (v.x + 0.1735 * v.y) / 3.74, w = v.z / 2.9;
      float a = u * u + w * w, b = along * u + across * w, c = along * along + across * across - 1.0, inside = b * b - a * c;
      if (inside < 0.0) continue;
      float t = (-b - sqrt(inside)) / a, high = p.y + v.y * t;
      if (t < 0.0 || t > nearest && nearest > 1.0 || high < 20.0 || high > 42.0) continue;
      nearest = max(t, 1.1);
      vec3 paint = mix(mix(vec3(0.20, 0.16, 0.10), vec3(0.42, 0.29, 0.15), uFair), vec3(0.018), step(35.6, high)) * (0.6 + 0.6 * sunny), beyond = mix(vec3(0.25, 0.28, 0.30), vec3(0.36, 0.47, 0.57), uFair);
      seen = mix(beyond, paint, 0.62 * smoothstep(0.0, 0.55, inside / a));
    }
    return nearest < 1e4;
  }`

const FREIGHTER_SEEN = /* glsl */`${MEETS_HOUSE}
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way + 1e-5, hit;
    float side = p.z > 0.0 ? 1.0 : -1.0, t, nearest = 1e4, sunny = 0.62 + 0.75 * max(normalize(mat3(uToBoat) * uLight).z * side, 0.0), lit = mix(0.45, 1.0, uFair) * sunny;
    seen = vec3(0.0);
    if (-v.z * side > 0.02) {
      t = max((p.z * side - 16.4) / (-v.z * side), 0.0);
      for (int i = 0; i < 5; i++) {
        vec3 h = p + v * t;
        t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 0.5, uHull.x - 0.5), clamp(h.y, 0.0, uHull.z), 0.0)), 0.0)) / (-v.z * side) * 0.9, 0.0);
      }
      vec3 h = p + v * t;
      float wide = halfBreadth(vec3(h.x, clamp(h.y, 0.0, uHull.z), 0.0));
      if (h.x > 0.0 && h.x < uHull.x && h.y < rail(h.x) + 0.1 && wide > 0.05 && abs(h.z * side - wide) < 1.2) {
        seen = mix(vec3(0.17, 0.028, 0.017), vec3(0.008, 0.026, 0.078), smoothstep(1.0, 1.2, h.y)) * lit;
        nearest = t;
      }
    }
    #define BLOCK(low, high, paint) if (meetsHouse(p, v, low, high, vec4(0.0), t, hit) && t < nearest) { nearest = t; seen = paint; }
    BLOCK(vec3(52.0, 8.6, -13.0), vec3(60.0, 30.6, 13.0), vec3(0.58, 0.60, 0.60) * lit)
    BLOCK(vec3(45.8, 8.6, -5.4), vec3(52.0, 34.2, 5.4), vec3(0.55, 0.57, 0.57) * lit)
    BLOCK(vec3(46.4, 34.2, -3.4), vec3(51.0, 42.0, 3.4), mix(vec3(0.008, 0.026, 0.078), vec3(0.55, 0.11, 0.015), step(36.6, hit.y) * step(hit.y, 39.6)) * lit)
    vec2 box = vec2(0.0);
    vec3 cargo = vec3(0.0);
    #define STOWED(aft, fore, top) if (meetsHouse(p, v, vec3(aft, 9.2, -16.0), vec3(fore, top, 16.0), vec4(0.0), t, hit) && t < nearest) { nearest = t; box = vec2(floor((hit.x - 18.4) / 13.8), floor((hit.y - 10.9) / 2.59)); float own = fract(sin(dot(box + side, vec2(12.99, 78.23))) * 43758.5); cargo = own < 0.3 ? vec3(0.010, 0.034, 0.10) : own < 0.5 ? vec3(0.23, 0.026, 0.012) : own < 0.68 ? vec3(0.40, 0.095, 0.012) : own < 0.85 ? vec3(0.014, 0.13, 0.082) : vec3(0.36); seen = hit.y < 10.9 ? vec3(0.02) : cargo * lit; }
    STOWED(18.4, 44.4, 21.5)
    STOWED(61.6, 128.9, 24.5)
    STOWED(130.6, 156.6, 22.5)
    STOWED(158.2, 184.2, 18.8)
    return nearest < 1e4;
  }`

const CRUISE_SEEN = FREIGHTER_SEEN.replace('p.z * side - 16.4', 'p.z * side - 18.7').replace(/seen = mix\(vec3.*\* lit;/, 'seen = mix(vec3(0.010, 0.035, 0.085), vec3(0.60, 0.61, 0.61), smoothstep(0.3, 0.5, h.y)) * lit;').replace(/    BLOCK\(vec3\(52[^]*STOWED\(158.*\n/, `
    BLOCK(vec3(18.0, 17.4, -18.6), vec3(234.0, 40.2, 18.6), vec3(0.37, 0.39, 0.40) * lit)
    BLOCK(vec3(234.0, 15.2, -14.5), vec3(255.0, 43.6, 14.5), vec3(0.58, 0.59, 0.59) * lit)
    BLOCK(vec3(88.0, 40.2, -18.4), vec3(238.0, 43.6, 18.4), vec3(0.20, 0.23, 0.25) * lit)
    BLOCK(vec3(66.0, 50.2, -4.8), vec3(84.0, 65.0, 4.8), vec3(0.010, 0.045, 0.125) * lit)
`)

const FERRY_SEEN = FREIGHTER_SEEN.replace('p.z * side - 16.4', 'p.z * side - 14.0').replace(/seen = mix\(vec3.*\* lit;/, 'seen = mix(mix(vec3(0.012), vec3(0.008, 0.135, 0.075), smoothstep(1.9, 2.2, h.y)), vec3(0.58, 0.58, 0.55), smoothstep(4.9, 5.2, h.y)) * lit;').replace(/    BLOCK\(vec3\(52[^]*STOWED\(158.*\n/, `
    BLOCK(vec3(20.0, 8.5, -13.6), vec3(120.3, 11.9, 13.6), vec3(0.44, 0.45, 0.44) * lit)
    BLOCK(vec3(54.0, 11.9, -7.8), vec3(86.3, 14.8, 7.8), vec3(0.50, 0.50, 0.48) * lit)
    BLOCK(vec3(64.0, 14.8, -2.6), vec3(74.0, 23.2, 2.6), vec3(0.50, 0.50, 0.48) * lit)
    BLOCK(vec3(18.5, 11.9, -5.0), vec3(27.0, 18.2, 5.0), vec3(0.36, 0.40, 0.38) * lit)
    BLOCK(vec3(113.3, 11.9, -5.0), vec3(121.8, 18.2, 5.0), vec3(0.36, 0.40, 0.38) * lit)
`)

const ICEBREAKER_SEEN = FREIGHTER_SEEN.replace('p.z * side - 16.4', 'p.z * side - 12.9').replace(/seen = mix\(vec3.*\* lit;/, 'seen = mix(vec3(0.012), vec3(0.17, 0.020, 0.016), smoothstep(0.4, 0.7, h.y)) * lit;').replace(/    BLOCK\(vec3\(52[^]*STOWED\(158.*\n/, `
    BLOCK(vec3(29.8, 7.4, -10.6), vec3(83.8, 13.8, 10.6), vec3(0.60, 0.61, 0.60) * lit)
    BLOCK(vec3(69.3, 13.8, -9.6), vec3(83.8, 20.9, 9.6), vec3(0.60, 0.61, 0.60) * lit)
    BLOCK(vec3(64.2, 10.9, -3.4), vec3(71.8, 26.2, 3.4), mix(vec3(0.50, 0.27, 0.08), vec3(0.012), step(24.0, hit.y)) * lit)
    BLOCK(vec3(41.8, 10.9, -3.2), vec3(48.6, 21.8, 3.2), mix(vec3(0.50, 0.27, 0.08), vec3(0.012), step(19.9, hit.y)) * lit)
    BLOCK(vec3(67.4, 26.2, -1.0), vec3(69.4, 40.0, 1.0), vec3(0.014) * lit)
`)

const SUBMARINE_SEEN = /* glsl */`${MEETS_HOUSE}
  bool meetsShip(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way + 1e-5, hit;
    float side = p.z > 0.0 ? 1.0 : -1.0, t, sunny = 0.6 + 0.8 * max(normalize(mat3(uToBoat) * uLight).z * side, 0.0);
    seen = mix(vec3(0.022, 0.024, 0.026), vec3(0.036, 0.038, 0.040), uFair) * sunny;
    if (p.y > 4.0) return false;
    if (meetsHouse(p, v, vec3(116.2, 0.0, -1.6), vec3(127.0, 10.8, 1.6), vec4(0.0, 0.0, 1.5, 0.7), t, hit) || meetsHouse(p, v, vec3(119.0, 6.7, -6.7), vec3(122.6, 7.1, 6.7), vec4(0.0), t, hit)) return true;
    if (-v.z * side < 0.02) return false;
    t = max((p.z * side - 5.0) / (-v.z * side), 0.0);
    for (int i = 0; i < 5; i++) {
      vec3 h = p + v * t;
      t = max(t + (h.z * side - max(halfBreadth(vec3(clamp(h.x, 0.5, uHull.x - 0.5), clamp(h.y, 0.0, uHull.z), 0.0)), 0.0)) / (-v.z * side) * 0.8, 0.0);
    }
    vec3 h = p + v * t;
    float wide = halfBreadth(vec3(h.x, clamp(h.y, 0.0, uHull.z), 0.0));
    return h.x > 0.0 && h.x < uHull.x && h.y < rail(h.x) + 0.05 && wide > 0.05 && abs(h.z * side - wide) < 0.6;
  }`

const UBOAT_SEEN = SUBMARINE_SEEN.replace('mix(vec3(0.022, 0.024, 0.026), vec3(0.036, 0.038, 0.040), uFair)', 'mix(vec3(0.060, 0.066, 0.066), vec3(0.150, 0.160, 0.158), uFair)').replace('p.y > 4.0', 'p.y > 2.0')
  .replace('vec3(116.2, 0.0, -1.6), vec3(127.0, 10.8, 1.6), vec4(0.0, 0.0, 1.5, 0.7)', 'vec3(34.6, 0.0, -1.05), vec3(38.5, 4.4, 1.05), vec4(0.0, 0.0, 0.7, 0.7)').replace('vec3(119.0, 6.7, -6.7), vec3(122.6, 7.1, 6.7)', 'vec3(31.6, 0.0, -0.8), vec3(34.6, 2.9, 0.8)').replace('p.z * side - 5.0', 'p.z * side - 3.2')

const NO_GLOW = 'vec3 shipGlow(vec3 b, float foam) { return vec3(0.0); }'
const YACHT_GLOW = /* glsl */`
  uniform float uDeckLit;
  vec3 shipGlow(vec3 b, float foam) {
    float aft = max(-0.4 - b.x, 0.0), spread = 0.0;
    for (int i = -2; i <= 2; i++) { vec2 d = vec2(aft - 0.6, (b.z - 1.35 * float(i)) * 1.5); spread += exp(-dot(d, d) / (0.8 + 0.9 * aft)) * exp(-aft / 4.5); }
    vec3 lit = vec3(0.004, 0.115, 0.165) * spread * smoothstep(0.5, -5.0, b.x) * (0.55 + 0.9 * foam);
    float beside = max(besideHull(b.xz / SIZE, 1.0) * SIZE, 0.0), along = smoothstep(-3.0, 4.0, b.x) * smoothstep(38.0, 30.0, b.x);
    return uDeckLit * (lit + vec3(1.0, 0.74, 0.44) * along * exp(-beside / 3.2) * (0.012 + 0.10 * foam));
  }`

const SCALED = { planking: 0.03, blunt: false, metAt: 1, size: 1, longer: 1, taller: 1, alongside: 1, wake: 14.5, jets: 6.5, step: 1, taper: '1.0', churn: 1, begins: 'smoothstep(10.0, 5.0, b.x)', clearBeneath: '', lifts: false }
export const GREAT_SHIPS = {
  carrier: { ...SCALED, seen: CARRIER_SEEN, glow: NO_GLOW },
  liner: { ...SCALED, size: 0.8458, taller: 1.1, wake: 15, taper: 'mix(0.42, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.9, begins: 'smoothstep(14.0, 4.0, b.x + 5.0 * (roil - 0.5))', seen: LINER_SEEN, glow: NO_GLOW },
  cruise: { ...SCALED, size: 0.9527, longer: 1.05, wake: 17, taper: 'mix(0.55, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.9, begins: 'smoothstep(14.0, 2.0, b.x + 10.0 * (roil - 0.5)) * PATCHY', seen: CRUISE_SEEN, glow: NO_GLOW },
  submarine: { ...SCALED, submerges: true, size: 0.5382, longer: 1.15, taller: 1.25, alongside: 1.5, wake: 13, jets: 3.5, step: 0.7, taper: 'mix(0.50, 1.0, smoothstep(0.0, 120.0, aft))', churn: 0.85, begins: 'smoothstep(74.0, 34.0, b.x + 26.0 * (roil - 0.5)) * PATCHY', seen: SUBMARINE_SEEN, glow: NO_GLOW },
  uboat: { ...SCALED, dives: true, submerges: true, size: 0.2117, longer: 1.4, taller: 1.45, alongside: 1.35, wake: 16, jets: 6, step: 0.4, taper: 'mix(0.55, 1.0, smoothstep(0.0, 120.0, aft))', churn: 0.80, begins: 'smoothstep(74.0, 24.0, b.x + 34.0 * (roil - 0.5)) * PATCHY', seen: UBOAT_SEEN, glow: NO_GLOW },
  yellowsub: { ...SCALED, dives: true, submerges: true, size: 0.0555, longer: 2.0, taller: 1.5, alongside: 1.1, wake: 21, jets: 12, step: 0.2, taper: 'mix(0.5, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.48, begins: 'smoothstep(80.0, 20.0, b.x + 40.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', screws: { x: 2.58, z: 1.22, r: 0.93 }, seen: YELLOWSUB_SEEN, glow: NO_GLOW },
  freighter: { ...SCALED, size: 0.6562, longer: 1.1, taller: 1.2, alongside: 1.05, wake: 21, jets: 11, step: 0.8, taper: 'mix(0.62, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.85, begins: 'smoothstep(16.0, 2.0, b.x + 12.0 * (roil - 0.5)) * PATCHY', seen: FREIGHTER_SEEN, glow: NO_GLOW },
  ferry: { ...SCALED, lifts: true, size: 0.4426, longer: 1.3, taller: 1.3, alongside: 1.1, wake: 22, jets: 9, step: 0.7, taper: 'mix(0.58, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.85, begins: 'smoothstep(16.0, 2.0, b.x + 12.0 * (roil - 0.5)) * PATCHY', seen: FERRY_SEEN, glow: NO_GLOW },
  icebreaker: { ...SCALED, size: 0.3836, longer: 1.3, taller: 1.3, alongside: 1.1, wake: 24, jets: 12, step: 0.7, taper: 'mix(0.70, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.95, begins: 'smoothstep(16.0, 2.0, b.x + 12.0 * (roil - 0.5)) * PATCHY', seen: ICEBREAKER_SEEN, glow: NO_GLOW },
  longship: { ...SCALED, size: 0.0751, longer: 1.8, taller: 1.5, alongside: 1.2, wake: 19, jets: 13, step: 0.2, taper: 'mix(0.82, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.62, begins: 'smoothstep(105.0, 20.0, b.x + 60.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d) * (1.0 - smoothstep(0.15, 0.6, texture2D(uDrowned, (from_.xz - uSolidSpan.xy) * uSolidSpan.zw).a)); collar *= ashore; foam *= ashore;', seen: LONGSHIP_SEEN, glow: NO_GLOW },
  vaka: { ...SCALED, dives: true, apart: APART_VAKA, lifts: true, metAt: 0.12, size: 0.0681, longer: 1.9, taller: 1.3, alongside: 1.1, wake: 13, jets: 4, step: 0.16, taper: 'mix(0.7, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.60, begins: 'smoothstep(70.0, 10.0, b.x + 40.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', seen: VAKA_SEEN, glow: NO_GLOW },
  landingcraft: { ...SCALED, lifts: true, blunt: true, metAt: 0.12, size: 0.0342, longer: 2.0, taller: 1.6, alongside: 1.5, wake: 44, jets: 24, step: 0.12, taper: 'mix(0.84, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.66, begins: 'smoothstep(6.0, -30.0, b.x + 40.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', screws: { x: 0.2, z: 0, r: 0.62 }, seen: LANDINGCRAFT_SEEN, glow: NO_GLOW },
  gondola: { ...SCALED, planking: 0.008, lifts: true, metAt: 0.06, size: 0.0342, longer: 1.7, taller: 1.3, alongside: 1.15, wake: 15, jets: 8, step: 0.12, taper: 'mix(0.6, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.34, begins: 'smoothstep(105.0, 20.0, b.x + 60.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', seen: GONDOLA_SEEN, glow: NO_GLOW },
  stocherkahn: { ...SCALED, planking: 0.008, lifts: true, metAt: 0.06, size: 0.0342, longer: 1.7, taller: 1.3, alongside: 1.15, wake: 15, jets: 8, step: 0.12, taper: 'mix(0.6, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.26, begins: 'smoothstep(105.0, 20.0, b.x + 60.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', seen: STOCHERKAHN_SEEN, glow: NO_GLOW },
  submersible: { ...SCALED, dives: true, submerges: true, size: 0.0199, longer: 2.0, taller: 1.5, alongside: 1.1, wake: 21, jets: 12, step: 0.12, taper: 'mix(0.5, 1.0, smoothstep(0.0, 95.0, aft))', churn: 0.40, begins: 'smoothstep(80.0, 20.0, b.x + 40.0 * (roil - 0.5)) * PATCHY', clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', seen: SUBMERSIBLE_SEEN, glow: NO_GLOW },
  airboat: { skims: true, seen: AIRBOAT_SEEN },
  jetski: { skims: true, entry: 2.5, seen: JETSKI_SEEN },
  speedboat: { skims: true, entry: 4.7, size: 1.7, seen: SPEEDBOAT_SEEN },
  motorlifeboat: { skims: true, entry: 4.4, size: 2.6, seen: LIFEBOAT_SEEN },
  seaplane: { skims: true, twin: APART, seen: SEAPLANE_SEEN },
  galleon: { ...SCALED, size: 0.1186, longer: 1.9, taller: 1.7, alongside: 1.25, wake: 20, jets: 13, step: 0.3, taper: 'mix(0.80, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.60, begins: 'smoothstep(70.0, 8.0, b.x + 44.0 * (roil - 0.5)) * PATCHY', seen: GALLEON_SEEN, glow: NO_GLOW },
  trawler: { ...SCALED, size: 0.0820, longer: 2.0, taller: 1.9, alongside: 1.25, wake: 24, jets: 12, step: 0.3, taper: 'mix(0.80, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.75, begins: 'smoothstep(2.0, -14.0, b.x + 10.0 * (roil - 0.5)) * PATCHY', seen: TRAWLER_SEEN, glow: NO_GLOW },
  steamboat: { ...SCALED, lifts: true, size: 0.1293, longer: 1.7, taller: 1.4, alongside: 1.1, wake: 27, jets: 14, step: 0.3, taper: 'mix(0.92, 1.0, smoothstep(0.0, 110.0, aft))', churn: 0.95, begins: 'smoothstep(-14.0, -30.0, b.x + 10.0 * (roil - 0.5)) * PATCHY', screws: { x: -5.0, z: 1.75, r: 3.0 }, clearBeneath: 'float ashore = smoothstep(-5.0, -0.8, d); collar *= ashore; foam *= ashore;', seen: STEAMBOAT_SEEN, glow: NO_GLOW },
  ironclad: { ...SCALED, blunt: true, size: 0.2110, longer: 1.7, taller: 1.7, alongside: 1.25, wake: 44, jets: 25, step: 0.4, taper: 'mix(0.80, 1.0, smoothstep(0.0, 120.0, aft))', churn: 0.60, begins: 'smoothstep(4.0, -26.0, b.x - 86.0 * (1.0 - sqrt(max(1.0 - square(nearest / 63.0), 0.0))) + 52.0 * (roil - 0.5)) * PATCHY', seen: IRONCLAD_SEEN, glow: NO_GLOW },
  yacht: { ...SCALED, size: 0.1451, longer: 2.2, taller: 2.1, alongside: 1.3, wake: 21, jets: 10.5, step: 0.3, taper: 'mix(0.66, 1.0, smoothstep(0.0, 120.0, aft))', churn: 0.8, begins: 'smoothstep(-1.0, -5.0, b.x) * smoothstep(0.0, -58.0, b.x + 56.0 * (roil - 0.5) - 13.0 * exp(-square((nearest - 10.5) / 6.0)))', clearBeneath: 'collar *= smoothstep(-0.9, 0.3, d) * smoothstep(5.0, 24.0, b.x); foam *= smoothstep(-0.9, 0.3, d);', seen: YACHT_SEEN, glow: YACHT_GLOW },
}
const n = v => v.toFixed(5)

export const greatShipGlsl = (trail, ship) => ship.skims ? ship.seen + skimmerGlsl(trail, ship.twin, ship.entry, ship.size) : /* glsl */`
  uniform float uWay, uLifted;
  uniform vec2 uRun;
  const float STEM = 317.0, SIZE = ${n(ship.size)};
  #define PATCHY (0.42 + 0.72 * smoothstep(0.30, 0.66, vnoise(still * vec2(0.055, 0.052) + 2.0) * 0.65 + 0.35 * roil))
  #define FROUDE (uWay * ${n(ship.size ** -0.5)})
  #define FRONT ${ship.lifts ? '(STEM - uLifted / SIZE)' : 'STEM'}
  float square(float v) { return v * v; }
  float besideHull(vec2 b, float y) { return offKeel(b.y * SIZE) / SIZE - halfBreadth(vec3(clamp(b.x, 6.5, STEM + 2.0), y, 0.0) * SIZE) / SIZE; }
  ${ship.blunt ? `float roundTheBow(vec2 b, float d, float y) {
    if (b.x < FRONT - 46.0) return d;
    float nearest = 1e3;
    for (int i = 0; i < 12; i++) {
      float x = min(b.x, FRONT - 0.5) - 0.36 * float(i * i), off = max(abs(b.y) - halfBreadth(vec3(x, y, 0.0) * SIZE) / SIZE, 0.0);
      nearest = min(nearest, length(vec2(b.x - x, off)));
    }
    return mix(d, d < 0.0 && b.x < FRONT ? d : nearest, smoothstep(FRONT - 46.0, FRONT - 34.0, b.x));
  }` : 'float roundTheBow(vec2 b, float d, float y) { return d; }'}
  const float AHEAD = ${ship.blunt ? '20.0' : '0.0'};
  float kelvin(float s, float z) {
    float aft = max(s, 1.0), cusp = 0.31 * aft, wide = 5.0 + 0.055 * aft, deep = max(FROUDE * FROUDE, 9.0) / 9.81;
    float divergent = cos((s * 0.80 + z * 0.60) / (deep * 0.64)) * exp(-square((z - cusp) / wide)), transverse = 0.42 * cos(s / deep) * (1.0 - smoothstep(0.7 * cusp, cusp + wide, z));
    return (divergent * 1.25 + transverse * smoothstep(300.0, 360.0, s)) * smoothstep(10.0, 60.0, s) * exp(-s / 480.0);
  }
  ${ship.screws ? `float boils(vec2 at, out float aft, out float aside) {
    float side = at.y < 0.0 ? -1.0 : 1.0;
    aft = ${n(ship.screws.x)} - at.x;
    aside = at.y - side * ${n(ship.screws.z)};
    float wide = ${n(0.62 * ship.screws.r)} + 0.13 * max(aft, 0.0);
    return exp(-square(aside / wide)) * smoothstep(-0.7, 0.4, aft) * exp(-max(aft, 0.0) / 7.5) * smoothstep(0.3, 3.2, uWay);
  }` : ''}
  float heaped(vec2 at) {
    vec2 b = at / SIZE;
    float s = FRONT - b.x, d = max(roundTheBow(b, besideHull(b, 1.0), ${n(ship.metAt)} / SIZE), 0.0);
    if (s < -14.0 - AHEAD || s > 1100.0 || abs(b.y) > 420.0) return 0.0;
    float long_ = max(5.6 * FROUDE * FROUDE, 12.0), rise = smoothstep(-6.0 - AHEAD, 9.0 - AHEAD, s), aft = max(s - 7.0, 0.0), alongside = 1.0 - smoothstep(300.0, 420.0, s);
    float along = cos(6.2832 * aft / long_) * exp(-aft / 95.0) * rise * exp(-d / (5.0 + 0.08 * aft));
    float drawn = -0.28 * exp(-d / 12.0) * smoothstep(20.0, 90.0, s) * smoothstep(330.0, 250.0, s);
    float hump = 0.55 * exp(-square((s - 352.0) / 15.0)) * exp(-square(b.y / 11.0));
    ${ship.screws ? 'float aft_, aside_, mound = boils(at, aft_, aside_) * (0.10 + 0.17 * exp(-square((aft_ - 1.5) / 0.9)) + 0.05 * sin(aft_ * 3.7 - uTime * 6.0 + aside_ * 4.0));' : 'const float mound = 0.0;'}
    return mound + ${n(ship.size * ship.taller)} * (0.021 * min(FROUDE * FROUDE, 90.0) * ((along + drawn) * alongside + hump) + 0.0052 * min(FROUDE * FROUDE, 110.0) * kelvin(s, abs(b.y)));
  }
  ${ship.seen}
  ${ship.glow}
  vec2 heapedGrade(vec2 at, float heap) { return vec2(heaped(at + vec2(${n(ship.step)}, 0.0)) - heap, heaped(at + vec2(0.0, ${n(ship.step)})) - heap) / ${n(ship.step)}; }
  float shipFoam(vec3 from_, vec2 at, float web, vec4 trail_[${trail}], float far, out float milky) {
    vec3 b = from_ / SIZE;
    float s = FRONT - b.x, met = ${ship.lifts || ship.submerges ? 'b.y' : '1.0'}, d = roundTheBow(b.xz, besideHull(b.xz, met), ${ship.lifts ? 'b.y' : `${n(ship.metAt)} / SIZE`}), beside = smoothstep(3.0, 9.0, b.x), bared = ${ship.submerges ? '1.0 - smoothstep(-0.02, 0.14, from_.y - rail(from_.x))' : '1.0'}, way = clamp(FROUDE / 9.0, 0.0, 1.5), foam = 0.0;
    vec2 flow = vec2(b.x + uRun.x / SIZE, b.z);
    milky = 0.0;
    float rough_ = vnoise(flow * vec2(0.16, 0.30)) * 0.6 + vnoise(flow * vec2(0.45, 0.9)) * 0.4;
    if (s > -5.0 - AHEAD && s < 330.0 && d < 60.0) {
      float wetted = ${ship.lifts ? 'smoothstep(0.5, 3.0, halfBreadth(vec3(clamp(b.x, 6.5, STEM - 6.0), b.y, 0.0) * SIZE) / SIZE)' : '1.0'};
      float aft = max(s, 0.0), wide = ${n(ship.alongside)} * (1.2 + 7.5 * smoothstep(-2.0 - AHEAD, 22.0 - AHEAD, s) * exp(-aft / 65.0) + 1.5 * smoothstep(60.0, 260.0, s) + 2.4 * uSlam * exp(-aft / 80.0)) * (0.35 + 0.75 * way) * (0.12 + 1.9 * square(vnoise(flow * vec2(0.21, 0.35) + 3.0) * 0.6 + vnoise(flow * vec2(0.9, 1.7)) * 0.4 + 0.12));
      float collar = (1.0 - smoothstep(0.25 * wide, wide, d)) * smoothstep(-4.0 - AHEAD, 1.0 - AHEAD, s) * smoothstep(0.02, 0.4, way) * beside * bared * wetted;
      foam = collar * smoothstep(0.36, 0.86, web + 0.42 * collar + 0.3 * (rough_ - 0.5)) * 0.9;
      ${ship.clearBeneath}
      milky = 0.8 * collar;
      float arm = d - 0.19 * max(s - 8.0, 0.0), sheet = exp(-arm * arm / (5.0 + 0.10 * aft)) * smoothstep(6.0, 26.0, s) * exp(-aft / 110.0) * way * bared * wetted;
      foam = max(foam, sheet * smoothstep(0.42, 0.72, web + 0.30 * sheet + 0.35 * (rough_ - 0.5)));
      float scattered = (1.0 - smoothstep(3.0, 9.0 + 0.09 * aft, d)) * smoothstep(20.0, 90.0, s) * way * beside * bared * mix(wetted, 1.0, smoothstep(3.0, 12.0, d));
      ${ship.clearBeneath && 'scattered *= smoothstep(-5.0, -0.8, d); sheet *= smoothstep(-5.0, -0.8, d);'}
      foam = max(foam, 0.75 * scattered * smoothstep(0.60, 0.86, web + 0.55 * (rough_ - 0.42)));
    }
    float upright_ = smoothstep(0.30, 0.75, uToBoat[1].y);
    foam *= upright_ * mix(1.0, 0.12 + 0.88 * smoothstep(4.0, 11.0, uWay), uStill);
    milky *= upright_ * mix(1.0, 0.45, uStill);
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
        }
      }
      nearest /= SIZE;
      aside /= SIZE;
      lon = (uRun.y - aft) / SIZE;
      still /= SIZE;
      aft /= ${n(ship.size * ship.longer)};
      ${ship.apart ? `nearest = mix(abs(nearest - ${n(ship.apart / ship.size)}), nearest, smoothstep(30.0, 170.0, aft));` : ''}
      float roil = vnoise(still * 0.10) * 0.45 + vnoise(still * 0.27 + 5.0) * 0.33 + vnoise(still * 0.71 + 9.0) * 0.22;
      float astern = ${ship.begins} * min(power, 1.15) * (1.0 - smoothstep(420.0, 590.0, aft));
      float bank = aside > 0.0 ? 7.3 : 61.7, wander = vnoise(vec2(lon * 0.036, bank)) * 0.6 + vnoise(vec2(lon * 0.13, bank)) * 0.4 - 0.5;
      float taper = ${ship.taper}, body = ${n(ship.wake)} * taper + 0.052 * aft + (3.0 + 9.0 * smoothstep(0.0, 160.0, aft)) * wander * taper, across = nearest / body;
      float streaks = vnoise(vec2(lon * 0.030, aside * 0.42 + 2.5 * roil)) * 0.6 + vnoise(vec2(lon * 0.085, aside * 1.10 + 3.0 * roil)) * 0.4;
      float inside = 1.0 - smoothstep(0.72, 1.06, across + 0.35 * (roil - 0.5)), fresh = exp(-aft / 62.0), old = exp(-aft / 260.0);
      float jets = exp(-square((nearest - ${n(ship.jets)}) / 5.5)) * fresh, rim = exp(-square((across - 0.93) / 0.13)) * old;
      float cover = astern * inside * (${n(ship.churn)} * (0.95 * fresh + 0.55 * jets) + old * (0.16 + 1.0 * smoothstep(0.38, 0.74, streaks))) + 0.62 * astern * rim * smoothstep(0.30, 0.66, roil * 0.6 + streaks * 0.4);
      cover = clamp(cover, 0.0, 1.0);
      float fine = mix(web, 0.36, smoothstep(110.0, 420.0, far)), torn = smoothstep(0.80 - 0.78 * cover, 1.12 - 0.62 * cover, fine + 0.62 * (roil - 0.30));
      foam = max(foam, torn * smoothstep(0.02, 0.30, cover) * (0.55 + 0.45 * cover));
      milky = max(milky, astern * inside * (0.95 * fresh + 0.62 * old * (0.55 + 0.7 * roil)));
    }
    ${ship.screws ? `{
      float aft_, aside_, boil = boils(from_.xz, aft_, aside_), hand = from_.z < 0.0 ? -1.0 : 1.0;
      if (boil > 0.02) {
        vec2 swept = vec2(aft_ - uTime * 1.9, aside_ * hand);
        swept += 0.30 * vec2(sin(aside_ * 5.0 + uTime * 5.0 * hand), sin(aft_ * 2.3 - uTime * 5.5)) + 0.45 * (vnoise(swept * 1.3) - 0.5);
        float heads = vnoise(swept * 1.9) * 0.45 + vnoise(swept * 4.3 + 7.0) * 0.33 + vnoise(swept * 10.0 + 3.0) * 0.22, arms = 0.5 + 0.5 * sin(atan(aside_, aft_ - 0.4) * 3.0 * hand + uTime * 9.0 + 3.0 * length(vec2(aft_ - 0.4, aside_)));
        float lively = boil * (0.62 + 0.50 * heads + 0.30 * arms * exp(-aft_ * aft_ * 0.5));
        foam = max(foam, smoothstep(0.86 - 0.62 * lively, 1.12 - 0.50 * lively, heads + 0.42 * web + 0.22 * lively) * smoothstep(0.05, 0.28, boil) * 0.94);
        milky = max(milky, 1.25 * smoothstep(0.02, 0.45, boil) * (0.55 + 0.6 * heads));
      }
    }` : ''}
    return foam;
  }`
