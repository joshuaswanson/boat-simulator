import * as THREE from 'three'

/** from the snout to the root of the tail: how far along, the back above and the belly below the middle, and half the thickness, all as shares of the length */
const STATIONS = [
  [0, 0.004, -0.012, 0.008], [0.015, 0.018, -0.026, 0.021], [0.05, 0.040, -0.044, 0.038], [0.10, 0.062, -0.060, 0.052], [0.17, 0.083, -0.082, 0.061], [0.26, 0.098, -0.099, 0.066],
  [0.37, 0.097, -0.098, 0.063], [0.49, 0.084, -0.078, 0.051], [0.61, 0.064, -0.054, 0.035], [0.72, 0.043, -0.036, 0.021], [0.81, 0.029, -0.026, 0.012], [0.875, 0.026, -0.025, 0.007],
]
/** each fin as an outline: along its foot, and then where its rays end */
const FINS = [
  { foot: [[0.27, 0.094], [0.42, 0.090]], tips: [[0.315, 0.165], [0.44, 0.112]] }, { foot: [[0.44, 0.088], [0.62, 0.060]], tips: [[0.49, 0.140], [0.64, 0.078]] }, { foot: [[0.65, 0.054], [0.79, 0.030]], tips: [[0.69, 0.098], [0.82, 0.046]] },
  { foot: [[0.45, -0.084], [0.62, -0.052]], tips: [[0.50, -0.132], [0.64, -0.070]] }, { foot: [[0.65, -0.046], [0.79, -0.026]], tips: [[0.69, -0.088], [0.82, -0.040]] },
  { foot: [[0.872, 0.026], [0.872, -0.025]], tips: [[1.0, 0.082], [0.995, -0.080]], forked: 0.032 },
  { foot: [[0.222, 0.000], [0.226, -0.014]], tips: [[0.350, -0.002], [0.318, -0.030]], out: 0.063, flares: 0.005, forked: -0.016 }, { foot: [[0.222, 0.000], [0.226, -0.014]], tips: [[0.350, -0.002], [0.318, -0.030]], out: -0.063, flares: -0.005, forked: -0.016 },
]
const { cos, sin, PI, sign, abs } = Math, FOLDED = 0.42

/** a cod, haddock or whiting a metre long about its middle, head towards -x and back towards +y; `skin` says where on the fish a place is and whether it is fin. Each one's `own` holds its kind, which flank is up, how it is bent, and how many lie over it plus a number of its own */
export function growFish(sides, every = 1, rays = 8) {
  const position = [], normal = [], skin = [], index = [], stations = STATIONS.filter((_, i) => i % every === 0 || i === STATIONS.length - 1)
  const along = (i, side) => { const a = stations[Math.max(i - 1, 0)], b = stations[Math.min(i + 1, stations.length - 1)]; return (b[side] - a[side]) / (b[0] - a[0]) }
  stations.forEach(([u, top, bottom, wide], i) => {
    const middle = (top + bottom) / 2, high = (top - bottom) / 2
    for (let k = 0; k <= sides; k++) {
      const a = 2 * PI * k / sides, c = cos(a), s = sin(a), y = middle + high * s, z = wide * sign(c) * abs(c) ** 0.86, slope = abs(c) * along(i, 3) + abs(s) * along(i, 1) * (s > 0 ? 1 : 0) - Math.min(s, 0) * -along(i, 2)
      position.push(u - 0.5, y, z)
      normal.push(-slope, s / high * wide, c)
      skin.push(u, y, 0)
      if (i && k) { const o = position.length / 3 - 1, p = o - sides - 1; index.push(p - 1, o - 1, o, p - 1, o, p) }
    }
  })
  for (const { foot, tips, forked = 0, out = 0, flares = 0 } of FINS) {
    const first = position.length / 3
    const stands = forked || out ? 1 : FOLDED, droops = forked || out ? 0 : 0.016
    for (let k = 0; k <= rays; k++) for (let j = 0; j < 2; j++) {
      const t = k / rays, [a, b] = j ? tips : foot, notch = j ? 4 * t * (1 - t) : 0
      position.push(a[0] + (b[0] - a[0]) * t - forked * notch - 0.5, (foot[0][1] + (foot[1][1] - foot[0][1]) * t) * (1 - stands) + (a[1] + (b[1] - a[1]) * t) * stands, out + (j ? flares + droops + 0.007 * sin(11 * t + 40 * foot[0][0]) : 0))
      normal.push(0.45 * cos(11 * t + 40 * foot[0][0]), 0.25, 0.85)
      skin.push(t, j, out ? 0.8 : 1)
      if (k && j) { const o = first + 2 * k; index.push(o - 2, o - 1, o + 1, o - 2, o + 1, o) }
    }
  }
  const made = new THREE.BufferGeometry()
  for (const [name, list] of [['position', position], ['normal', normal], ['skin', skin]]) made.setAttribute(name, new THREE.Float32BufferAttribute(list, 3))
  return made.setIndex(index)
}

export const FISH_GLSL = {
  declared: 'attribute vec3 skin;\nattribute vec4 own;\nvarying vec3 vSkin;\nvarying vec4 vOwn;\nvarying float vBuried;',
  bent: /* glsl */`
    vSkin = skin; vOwn = own;
    vBuried = position.z * own.y;
    { float x_ = transformed.x; transformed.z -= own.y * 0.22 * x_ * x_; transformed.y += own.z * (x_ * x_ * 0.9 - 0.06); }`,
  varied: 'varying vec3 vSkin;\nvarying vec4 vOwn;\nvarying float vBuried;',
  painted: /* glsl */`
    {
      float u_ = vSkin.x, y_ = vSkin.y, kind_ = vOwn.x, seed_ = fract(vOwn.w * 7.31), size_ = length(fwidth(vSkin.xy)), close_ = 1.0 - smoothstep(0.004, 0.016, size_);
      vec3 at_ = vec3(u_ * 9.0, y_ * 9.0, vOwn.w * 90.0);
      vec3 back_ = kind_ < 0.5 ? vec3(0.150, 0.118, 0.060) : kind_ < 1.5 ? vec3(0.070, 0.072, 0.088) : vec3(0.200, 0.172, 0.110), flank_ = kind_ < 0.5 ? vec3(0.42, 0.385, 0.29) : kind_ < 1.5 ? vec3(0.44, 0.45, 0.47) : vec3(0.56, 0.55, 0.50), belly_ = vec3(0.78, 0.745, 0.69);
      vec3 c_;
      if (vSkin.z > 0.5) {
        float ray_ = abs(fract(u_ * 11.0) - 0.5) * 2.0;
        close_ = 1.0 - smoothstep(0.03, 0.09, fwidth(u_));
        c_ = mix(back_ * 1.5, vec3(0.34, 0.27, 0.22), 0.4 * seed_) * mix(0.80, 0.40 + 0.85 * ray_, close_) * mix(1.15, 0.62, y_) * (0.7 + 0.6 * lump(at_ * 1.7));
        if (vSkin.z < 0.9) c_ = mix(c_, flank_ * 0.8, 0.6);
        c_ = mix(c_, vec3(0.42, 0.075, 0.050), 0.35 * smoothstep(0.55, 0.8, lump(at_ + 9.0)));
        gloss_ = 1.5;
      } else {
        float share_ = clamp(y_ / 0.098 * 0.5 + 0.5, 0.0, 1.0), blotch_ = lump(at_ * vec3(1.6, 2.6, 1.0)) * 0.6 + lump(at_ * vec3(4.0, 6.0, 1.0)) * 0.4, line_ = y_ - mix(0.040, -0.001, smoothstep(0.28, 0.56, u_));
        c_ = mix(belly_, flank_, smoothstep(0.20, 0.48, share_ + 0.12 * (blotch_ - 0.5)));
        c_ = mix(c_, back_, smoothstep(0.52, 0.86, share_ + 0.26 * (blotch_ - 0.5)));
        if (kind_ < 0.5) c_ = mix(c_, back_ * 0.75, 0.65 * smoothstep(0.54, 0.66, lump(at_ * vec3(4.5, 6.5, 1.0) + 30.0)) * smoothstep(0.30, 0.62, share_));
        c_ = mix(c_, kind_ > 0.5 && kind_ < 1.5 ? vec3(0.018) : c_ * 1.6 + 0.05, 0.85 * (1.0 - smoothstep(0.0012, 0.0036 + size_, abs(line_))) * smoothstep(0.18, 0.24, u_) * (0.35 + 0.65 * close_));
        if (kind_ > 0.5 && kind_ < 1.5) c_ = mix(c_, vec3(0.022, 0.022, 0.026), 0.85 * (1.0 - smoothstep(0.012, 0.022, length(vec2((u_ - 0.285) * 0.75, y_ - 0.022)))));
        vec2 scale_ = vec2(u_ * 120.0, y_ * 120.0 / 0.6);
        scale_.x += 0.5 * mod(floor(scale_.y), 2.0);
        vec2 in_ = fract(scale_) - 0.5;
        float scales_ = smoothstep(0.16, 0.24, u_) * (1.0 - smoothstep(0.002, 0.006, size_));
        c_ *= 1.0 - 0.22 * scales_ * smoothstep(0.30, 0.55, length(in_ * vec2(1.0, 0.85) + vec2(0.16, 0.0)));
        float cover_ = u_ - 0.205 + 2.6 * (y_ + 0.012) * (y_ + 0.012), jaw_ = abs(y_ + 0.010 + 0.36 * u_);
        c_ *= 1.0 - 0.72 * (1.0 - smoothstep(0.0018, 0.0060 + size_, abs(cover_))) * step(-0.075, y_) * step(y_, 0.06);
        c_ = mix(c_, vec3(0.30, 0.050, 0.040), 0.42 * (1.0 - smoothstep(0.0, 0.020, abs(cover_ - 0.006))) * smoothstep(0.35, 0.75, seed_ + 0.4 * blotch_ - 0.2));
        c_ *= 1.0 - 0.75 * (1.0 - smoothstep(0.0012, 0.0036 + size_, jaw_)) * (1.0 - smoothstep(0.050, 0.062, u_));
        c_ = mix(c_, c_ * vec3(1.10, 0.62, 0.56), 0.55 * smoothstep(0.52, 0.74, lump(at_ * vec3(1.2, 2.0, 1.0) + 50.0)));
        c_ *= 1.0 + 0.085 * (sin(vec3(0.0, 2.1, 4.2) + 9.0 * dot(normalize(vViewPosition), facing_) + 7.0 * blotch_)) * smoothstep(0.75, 0.3, share_);
        gloss_ = 0.75 + 0.8 * blotch_;
        float eye_ = length(vec2(u_ - 0.082, y_ - 0.026));
        c_ = mix(c_, vec3(0.05, 0.045, 0.035), 1.0 - smoothstep(0.0185, 0.0205 + size_, eye_));
        c_ = mix(c_, mix(vec3(0.52, 0.42, 0.18), vec3(0.55, 0.55, 0.52), seed_), 1.0 - smoothstep(0.0160, 0.0175 + size_, eye_));
        c_ = mix(c_, vec3(0.006, 0.007, 0.010), 1.0 - smoothstep(0.0090, 0.0105 + size_, eye_));
        if (eye_ < 0.018) gloss_ = 0.25;
      }
      diffuseColor.rgb = c_ * (0.82 + 0.36 * seed_) * (1.0 - 0.27 * floor(vOwn.w)) * mix(0.16, 1.0, smoothstep(-0.045, 0.020, vBuried + 0.02 * fract(vOwn.w)));
    }`,
}
