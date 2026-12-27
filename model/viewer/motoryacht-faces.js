const shared = /* glsl */`
  float chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float drift_(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y);
  }
  float seam(float at, float half_) { float soft = fwidth(at), d = abs(fract(at) - 0.5); return smoothstep(0.5 - half_ - soft, 0.5 - half_ + soft, d) * clamp(2.0 * half_ / max(soft, 1e-4), 0.0, 1.0); }`

const teak = /* glsl */`
  {
    float across = vYacht.z / 0.068, plank = floor(across), butt = vYacht.x / 2.3 + chance(vec2(plank, 3.0)) * 5.0;
    vec2 own = vec2(plank, floor(butt));
    float fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across)), tone = chance(own + 7.0);
    float grain = drift_(vec2(vYacht.x * 7.0 + tone * 40.0, vYacht.z * 210.0)) * 0.6 + drift_(vec2(vYacht.x * 23.0 + tone * 90.0, vYacht.z * 560.0)) * 0.4;
    vec3 wood = mix(vec3(0.40, 0.268, 0.152), vec3(0.56, 0.405, 0.25), mix(0.5, tone, 0.75 * fine)) * mix(1.0, 0.80 + 0.38 * grain, fine);
    wood *= 0.92 + 0.16 * drift_(vYacht.xz * 0.8);
    float caulk = max(seam(across, 0.040), 0.0) , ends = seam(butt, 0.0012);
    float flat_ = smoothstep(0.6, 0.8, facing_.y);
    diffuseColor.rgb = mix(wood, vec3(0.018), max(caulk, ends * fine) * flat_);
    diffuseColor.rgb *= 1.0 - 0.42 * soaked_;
  }`

const varnish = /* glsl */`
  diffuseColor.rgb *= 0.72 + 0.56 * drift_(vec2(vYacht.x * 5.0, vYacht.z * 90.0 + vYacht.y * 90.0));`

const cloth = /* glsl */`
  {
    vec3 weave = vYacht * 520.0;
    float fine = 1.0 - smoothstep(0.4, 1.4, length(fwidth(weave)));
    diffuseColor.rgb *= 1.0 - 0.14 * fine * (0.5 + 0.5 * sin(weave.x + weave.y) * sin(weave.z - weave.y)) - 0.32 * soaked_;
  }`

const tile = /* glsl */`
  {
    float around = atan(vYacht.z, vYacht.x - 2.4) * 40.0, down = vYacht.y / 0.026;
    diffuseColor.rgb *= 0.75 + 0.5 * chance(vec2(floor(around), floor(down)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), 0.6 * max(seam(around, 0.05), seam(down, 0.05)));
  }`

const pool = /* glsl */`
  {
    vec2 p = vYacht.xz * 9.0;
    vec2 a = vec2(drift_(p + uTime * 1.3), drift_(p.yx - uTime * 1.1 + 9.0)) - 0.5, b = vec2(drift_(p * 2.7 - uTime * 1.9), drift_(p.yx * 2.7 + uTime * 2.3)) - 0.5;
    bump_ = vec3(a.x + 0.6 * b.x, 0.0, a.y + 0.6 * b.y) * 0.26;
    float caught = pow(1.0 - abs(2.0 * drift_(p * 0.9 + a * 1.5 + uTime * 0.4) - 1.0), 5.0);
    diffuseColor.rgb *= 0.8 + 1.1 * caught;
    glow_ = vec3(0.06, 0.62, 0.66) * (0.35 + 0.7 * caught) * uLit * 0.55;
  }`

const glazing = /* glsl */`
  {
    vec3 way = normalize(vYacht - uEye);
    float floor_ = vYacht.y < 2.2 ? 0.15 : vYacht.y < 4.9 ? 2.35 : 5.05, tall = vYacht.y < 2.2 ? 2.1 : 2.33, side = abs(facing_.z) > 0.5 ? sign(facing_.z) : 0.0;
    float across = vYacht.x < -8.0 && side == 0.0 ? 9.0 : 4.6, cell = floor(vYacht.x / across);
    vec3 low = vec3(cell * across, floor_, side > 0.0 ? 0.3 : -3.2), high = vec3((cell + 1.0) * across, floor_ + tall, side < 0.0 ? -0.3 : 3.2);
    if (side == 0.0) { low.x = vYacht.x; high.x = vYacht.x + 7.0; }
    vec3 far = max((low - vYacht) / way, (high - vYacht) / way);
    float reach = min(far.x, min(far.y, far.z));
    vec3 hit = vYacht + way * reach, within = (hit - low) / (high - low);
    float own = chance(vec2(cell, floor_ * 3.0 + side)), awake = step(0.24, own);
    vec3 walls = mix(vec3(0.50, 0.33, 0.19), vec3(0.62, 0.54, 0.43), step(0.5, chance(vec2(cell + 4.0, floor_))));
    vec3 room = walls * (0.45 + 0.75 * smoothstep(0.0, 0.9, within.y));
    if (reach == far.y) {
      vec2 spot = abs(fract(hit.xz / vec2(1.15, 1.3)) - 0.5);
      room = way.y > 0.0 ? vec3(0.70, 0.64, 0.55) + vec3(3.2, 2.7, 1.9) * (1.0 - smoothstep(0.045, 0.075, length(spot * vec2(1.15, 1.3)))) : vec3(0.23, 0.17, 0.12);
    } else {
      float u = reach == far.z ? hit.x : hit.z, frame_ = step(abs(fract(u / 2.3) - 0.5), 0.16) * step(abs(within.y - 0.62), 0.14);
      room = mix(room, mix(vec3(0.10, 0.16, 0.24), vec3(0.58, 0.36, 0.20), chance(vec2(floor(u / 2.3), cell))), frame_ * 0.8);
      room *= mix(1.0, 0.35, step(within.y, 0.30) * step(0.35, fract(u / 3.1 + own)));
      room += vec3(1.1, 0.72, 0.36) * exp(-22.0 * dot(vec2(fract(u / 3.1 + own) - 0.2, within.y - 0.42), vec2(fract(u / 3.1 + own) - 0.2, within.y - 0.42)));
    }
    float through = 1.0 - pow(1.0 - clamp(dot(-way, facing_), 0.0, 1.0), 3.0);
    glow_ = room * vec3(1.0, 0.84, 0.62) * awake * through * (0.012 + 0.42 * uLit * uLit) * exp(-0.10 * reach);
  }`

export const FACES_GLSL = { shared, teak, varnish, cloth, tile, pool, glazing }
