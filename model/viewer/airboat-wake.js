const SHRUNK = '    track.aside /= SIZE;\n    track.aft /= SIZE;\n    track.wide /= SIZE;\n    track.age /= sqrt(SIZE);\n'
const inHullSizes = (size, glsl) => size === 1 ? '' : glsl.replaceAll('SIZE', size.toFixed(2))

export const skimmerGlsl = (trail, twin = 0, entry = 4.1, size = 1) => /* glsl */`
  const float TWIN = ${twin.toFixed(3)};
  uniform vec3 uGlide;
  uniform vec2 uSwept[${trail}];
  struct Track { float aside, aft, power, wide, age; vec2 along; };
  bool onTrack(vec2 at, out Track track) {
    float nearest = 1e6;
    if (any(lessThan(at, uWakeBounds.xy)) || any(greaterThan(at, uWakeBounds.zw))) return false;
    for (int i = 0; i < ${trail - 1}; i++) {
      vec2 from = uTrail[i].xy, along = uTrail[i + 1].xy - from;
      float reach = dot(along, along);
      if (reach < 1e-4) continue;
      float h = clamp(dot(at - from, along) / reach, 0.0, 1.0);
      vec2 off = at - from - along * h;
      float away = dot(off, off);
      if (away >= nearest) continue;
      nearest = away;
      vec2 way = along / sqrt(reach);
      track.along = way;
      track.aside = sqrt(away) * (dot(off, vec2(-way.y, way.x)) < 0.0 ? -1.0 : 1.0);
      track.aft = mix(uTrail[i].z, uTrail[i + 1].z, h);
      track.power = mix(uTrail[i].w, uTrail[i + 1].w, h);
      track.wide = mix(uSwept[i].x, uSwept[i + 1].x, h);
      track.age = mix(uSwept[i].y, uSwept[i + 1].y, h);
    }
    vec2 sternward = uTrail[2].xy - uTrail[0].xy;
    track.aft += min(dot(at - uTrail[0].xy, sternward) / max(length(sternward), 1e-3), 0.0);
    return nearest < 1e5;
  }
  float thrownOut(float age) { return 0.02 + 0.42 * (1.0 - exp(-1.6 * age)) + 0.24 * age; }
  float relief(float aside, Track track) {
    float side = abs(abs(aside) - TWIN), beyond = side - track.wide, way = min(track.power, 1.0), old = track.age, aft = track.aft;
    float inside = 1.0 - smoothstep(0.55 * track.wide, track.wide + 0.25, side);
    float trough = (-0.085 * exp(-aft / 1.5) + 0.055 * exp(-pow((aft - 4.2) / 1.7, 2.0))) * inside;
    float ridge = 0.050 * exp(-pow((beyond - thrownOut(old)) / (0.32 + 0.20 * old), 2.0)) * exp(-old / 1.3) * (0.7 + 0.5 * sin(1.9 * aft + aside) * sin(0.83 * aft + 1.0));
    float fan = beyond - 0.17 * aft, spread = 0.45 + 0.075 * aft, uneven = 0.75 + 0.35 * sin(0.61 * aft + (aside > 0.0 ? 0.0 : 2.1)) * sin(0.23 * aft + 1.3);
    float waves = 0.055 * cos(6.2832 * fan / (1.15 + 0.035 * aft)) * exp(-pow(fan / spread, 2.0)) * smoothstep(0.8, 5.0, aft) * exp(-old / 4.0) * uneven;
    return way * (trough + (ridge + waves) * (TWIN > 0.0 ? smoothstep(0.0, 0.8, abs(aside)) : 1.0)) * smoothstep(0.0, 0.7, aft);
  }
  float wakeRelief(vec2 at, out vec2 leans) {
    Track track;
    leans = vec2(0.0);
    if (!onTrack(at, track) || track.power < 0.02) return 0.0;
${inHullSizes(size, SHRUNK)}    float height = relief(track.aside, track), across = (relief(track.aside + 0.06, track) - height) / 0.06;
    Track further = track;
    further.aft += 0.15;
    leans = vec2(-track.along.y, track.along.x) * across + track.along * (relief(track.aside, further) - height) / 0.15;
    return height${inHullSizes(size, ' * SIZE')};
  }
  float laced(float cover, float web) { return smoothstep(0.88 - 0.50 * cover, 1.20 - 0.53 * cover, web) * smoothstep(0.02, 0.30, cover); }
  float shipFoam(vec3 b, vec2 at, float lace, vec4 trail_[${trail}], float far, out float milky) {
    vec2 still = at + uDrift;
    float broad = vnoise(still * 0.55 + 3.0), rag = vnoise(still * 1.7) * 0.55 + vnoise(still * 4.3 + 7.0) * 0.45, near_ = 1.0 - smoothstep(10.0, 45.0, far);
    float fine = mix(0.42, texture2D(uLace, still / 0.47 + 0.2).r, near_), web = lace * 0.72 + fine * 0.34 + 0.26 * (rag - 0.5), foam = 0.0;
    milky = 0.0;
    float d = TWIN > 0.0 ? abs(abs(b.z) - TWIN) - 0.36 : abs(b.z) - halfBreadth(vec3(clamp(b.x, 0.05, uHull.x - 0.05), 0.0, 0.0)), pace = clamp(uGlide.x / ${(10 * Math.sqrt(size)).toFixed(1)}, 0.0, 1.2), afloat = smoothstep(-0.30, -0.12, b.y) * uGlide.z;
${inHullSizes(size, '    d /= SIZE;\n')}    float ashore = smoothstep(-0.10, 0.0, d) * (1.0 - smoothstep(0.15, 0.6, texture2D(uDrowned, (b.xz - uSolidSpan.xy) * uSolidSpan.zw).a));
    if (b.x > -0.4 && b.x < uHull.x && d < 3.0 && afloat > 0.0) {
      float leading = clamp(uGlide.y * sign(b.z) / 5.0, -0.6, 1.3), entry = ${entry.toFixed(2)} - 0.9 * pace, aft = entry - b.x${inHullSizes(size, ' / SIZE')}, sheet = (0.06 + 0.50 * pace) * (0.35 + 0.65 * smoothstep(0.0, 2.6, aft)) * (1.0 + leading) + 0.9 * max(leading, 0.0);
      float side = smoothstep(-0.25, 0.35, aft) * smoothstep(-0.4, 0.0, b.x) * (1.0 - smoothstep(0.15 * sheet, sheet * (0.75 + 0.6 * rag), d)) * smoothstep(0.03, 0.35, pace + max(leading, 0.0)) * ashore * afloat;
      foam = laced(side * (0.62 + 0.35 * rag), web) * 0.85;
      milky = 0.6 * side;
    }
    Track track;
    if (!onTrack(at, track)) return foam;
${inHullSizes(size, SHRUNK)}    float side = abs(abs(track.aside) - TWIN), old = track.age, power = sqrt(min(track.power, 1.1)), begins = smoothstep(-0.30, 0.25, track.aft + 0.5 * (rag - 0.4)), clumps = vnoise(still * 1.05 + 21.0);
    float ragged = side + (rag - 0.5) * (0.35 + 0.22 * old) + (broad - 0.5) * (0.25 + 0.30 * old), wide = track.wide + 0.05 * old;
    float bed = 1.0 - smoothstep(0.35 * wide, 1.25 * wide + 0.20 * old, ragged), churned = bed * ((0.75 * exp(-old / 0.7) + 0.80 * exp(-old / 2.4)) * (0.50 + 0.62 * clumps + 0.40 * broad));
    float out_ = ragged - track.wide - thrownOut(old), sheet = exp(-pow(out_ / (0.24 + 0.24 * old), 2.0)) * (0.75 * exp(-old / 1.0) + 0.55 * exp(-old / 2.8)) * (0.25 + 1.25 * clumps);
    float cover = clamp(max(churned, sheet) + 0.3 * min(churned, sheet), 0.0, 1.0) * power * begins;
${inHullSizes(size, '    cover = min(cover * (1.0 + 0.45 * smoothstep(0.5, 1.0, power)) + 0.10 * bed * power * begins, 1.0);\n')}    foam = max(foam, laced(cover, web) * (0.55 + 0.35 * cover));
    milky = max(milky, clamp(bed * (0.85 * exp(-old / 1.5) + 0.35 * exp(-old / 4.5)) + 0.4 * sheet, 0.0, 1.0) * power * begins * (0.65 + 0.6 * rag));
    return foam;
  }
  vec3 shipGlow(vec3 b, float foam) { return vec3(0.0); }`
