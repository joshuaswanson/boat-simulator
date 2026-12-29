import * as THREE from 'three'

const SHEETS = { paint: 0, boards: 1, paper: 2, brass: 3, cast: 4 }
const KINDS = Object.keys(SHEETS).length, FULL = 1024, LIGHT = 512
const surfaces = { uSurface: { value: null }, uWorn: { value: null } }

const cast = tone => ({ tone, roughness: 0.34, face: 'cast' }), moulded = { tone: [0.020, 0.020, 0.022], roughness: 0.16, face: 'moulded' }
export const FURNISHED = {
  mint: { tone: [0.43, 0.56, 0.45], roughness: 0.34, face: 'painted' }, ceiling: { tone: [0.38, 0.53, 0.40], roughness: 0.42, face: 'plated' }, white: { tone: [0.66, 0.62, 0.52], roughness: 0.32, face: 'painted' }, orange: { tone: [0.62, 0.105, 0.012], roughness: 0.32, face: 'painted' },
  planks: { tone: [0.50, 0.475, 0.41], roughness: 0.46, face: 'trodden' }, paper: { tone: [1, 1, 1], roughness: 0.82, face: 'papered' },
  gilt: { tone: [0.80, 0.52, 0.17], roughness: 0.30, metalness: 0.95, face: 'rubbed' }, brass: { tone: [0.80, 0.52, 0.17], roughness: 0.30, metalness: 0.95, face: 'rubbed' }, copper: { tone: [0.72, 0.30, 0.16], roughness: 0.30, metalness: 0.95, face: 'rubbed' }, steel: { tone: [0.50, 0.50, 0.49], roughness: 0.32, metalness: 0.95, face: 'rubbed' }, slide: { tone: [0.52, 0.52, 0.51], roughness: 0.22, metalness: 0.95, face: 'rubbed' },
  red: cast([0.44, 0.020, 0.010]), green: cast([0.17, 0.33, 0.020]), moss: cast([0.026, 0.17, 0.05]), sky: cast([0.065, 0.25, 0.50]), royal: cast([0.018, 0.045, 0.30]), lilac: cast([0.30, 0.21, 0.52]), pink: cast([0.56, 0.040, 0.22]), yellow: cast([0.68, 0.36, 0.012]), amber: cast([0.62, 0.20, 0.012]),
  flyred: cast([0.44, 0.020, 0.010]), flyyellow: cast([0.68, 0.36, 0.012]), flysky: cast([0.065, 0.25, 0.50]), flypink: cast([0.56, 0.06, 0.25]), conrod: cast([0.68, 0.36, 0.012]),
  wheel: { tone: [0.70, 0.42, 0.016], roughness: 0.24, face: 'painted' }, ball: moulded, throttle: moulded, ballast: moulded, dark: { tone: [0.022, 0.022, 0.023], roughness: 0.55, face: 'moulded' },
  lamp: { tone: [0.92, 0.86, 0.72], roughness: 0.3, glows: [1, 0.86, 0.62], glow: 1.7, always: true, face: 'opal' }, tube: { tone: [0.03, 0.09, 0.04], roughness: 0.07, glows: [0.30, 0.85, 0.36], glow: 1, always: true, face: 'swept' },
}

const PAINTED = (sheet, across, relief, chips) => /* glsl */`
  {
    Skin s_ = laid(${sheet}, ${across.toFixed(3)}, 0.0);
    float edge_ = keen_ * smoothstep(0.46, 0.60, s_.tone + 0.35 * (drift_(vRest.xy * 31.0 + vRest.z * 23.0) - 0.5));
    wear_ = max(smoothstep(0.35, 0.65, s_.wear) * smoothstep(${chips}, drift_(vRest.xz * 1.9 + vRest.y * 1.3) + 0.4 * keen_), edge_);
    float broad = drift_(vRest.xy * 1.3 + vRest.z * 0.9) * 0.6 + drift_(vRest.zy * 3.1 + vRest.x) * 0.4, dusty = smoothstep(0.55, 0.95, facing_.y) * (0.4 + 0.6 * drift_(vRest.xz * 6.0));
    vec3 coat = diffuseColor.rgb * (0.30 + 1.36 * s_.tone) * (0.86 + 0.26 * broad);
    coat = mix(coat, coat * vec3(0.80, 0.72, 0.52), 0.55 * smoothstep(0.45, 0.85, broad));
    coat = mix(coat, vec3(0.30, 0.28, 0.24), 0.10 * dusty);
    coat = mix(coat, coat * vec3(0.30, 0.25, 0.19), 0.75 * grime_);
    vec3 primer = vec3(0.23, 0.095, 0.055), iron = vec3(0.20, 0.19, 0.18);
    diffuseColor.rgb = mix(mix(coat, primer, smoothstep(0.02, 0.35, wear_)), iron, smoothstep(0.55, 0.9, wear_));
    shiny_ = 0.85 * smoothstep(0.55, 0.9, wear_);
    bump_ = s_.relief * ${relief};
    gloss_ = 0.55 + 1.15 * s_.polish + 0.5 * dusty + 0.7 * wear_ + 0.5 * grime_;
  }`

const RIVETED = /* glsl */`
  {
    float bay = vRest.x / 1.12, off = (fract(bay) - 0.5) * 1.12, round_ = vRest.z;
    vec2 stud = vec2(abs(off) - 0.036, (fract(round_ / 0.085) - 0.5) * 0.085);
    float r_ = length(stud) / 0.0095, near_ = 1.0 - smoothstep(0.004, 0.012, length(fwidth(vRest)));
    bump_ += (vec3(sign(off) * stud.x, 0.0, stud.y) / 0.0095) * 0.9 * step(r_, 1.0) * near_;
    float lap = smoothstep(0.004, 0.0, abs(off)), ring_ = smoothstep(1.7, 1.0, r_) * step(1.0, r_);
    diffuseColor.rgb *= 1.0 - (0.65 * lap + 0.40 * ring_) * near_;
    float run_ = drift_(vec2(vRest.x * 24.0, 3.0)) * drift_(vec2(vRest.x * 9.0, abs(vRest.z) * 1.2));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.48, 0.32), 0.55 * smoothstep(0.35, 0.7, run_) * smoothstep(0.10, 0.02, abs(off)));
  }`

export const HANDLED = {
  painted: PAINTED(SHEETS.paint, 0.6, '0.55', '0.70, 0.92'),
  cast: PAINTED(SHEETS.cast, 0.5, '0.60', '0.56, 0.84'),
  plated: PAINTED(SHEETS.paint, 0.8, '0.60', '0.84, 1.04') + RIVETED,
  trodden: /* glsl */`
    {
      Skin s_ = laid(${SHEETS.boards}, 1.28, 0.0);
      float walked = 1.0 - smoothstep(0.3, 1.5, abs(vRest.z)), dirt = drift_(vRest.xz * 1.1) * 0.6 + drift_(vRest.xz * 4.7) * 0.4;
      wear_ = smoothstep(0.25, 0.75, s_.wear) * smoothstep(0.35, 0.85, walked * 0.75 + 0.5 * dirt);
      vec3 coat = diffuseColor.rgb * (0.16 + 1.58 * s_.tone) * (1.0 - 0.34 * dirt * (0.5 + 0.5 * walked)), timber = vec3(0.215, 0.160, 0.108) * (0.10 + 1.9 * s_.tone);
      diffuseColor.rgb = mix(coat, timber, 0.92 * wear_);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.36, 0.28), smoothstep(1.55, 2.0, abs(vRest.z)) * 0.6);
      bump_ = s_.relief * 0.85;
      gloss_ = 0.55 + 1.0 * s_.polish + 0.35 * dirt;
    }`,
  rubbed: /* glsl */`
    {
      Skin s_ = laid(${SHEETS.brass}, 0.4, 0.0);
      float dull = clamp(s_.wear * (0.10 + 0.8 * drift_(vRest.xy * 2.3 + vRest.z * 1.7)) + 0.8 * grime_ - 0.6 * keen_, 0.0, 1.0);
      diffuseColor.rgb *= 0.55 + 1.0 * s_.tone;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.33, 0.24), 0.80 * dull);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.105, 0.075), 0.45 * grime_ * smoothstep(0.4, 0.8, s_.wear + 0.3));
      bump_ = s_.relief * 0.9;
      gloss_ = 0.45 + 1.9 * s_.polish + 0.5 * grime_;
    }`,
  moulded: /* glsl */`
    {
      Skin s_ = laid(${SHEETS.brass}, 0.3, 0.0);
      diffuseColor.rgb = diffuseColor.rgb * (0.6 + 0.8 * s_.tone) + 0.010 * s_.polish;
      bump_ = s_.relief * 0.5;
      gloss_ = 0.45 + 2.3 * s_.polish;
    }`,
  opal: /* glsl */`totalEmissiveRadiance *= mix(0.42, 1.0, pow(clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 0.7)) * (0.94 + 0.10 * drift_(vRest.xy * 26.0 + vRest.z * 17.0));`,
  swept: /* glsl */`
    {
      vec2 p = vec2((abs(vRest.z) - 1.462) / 0.155, (vRest.y - 0.972) / 0.125);
      float r_ = length(p * vec2(1.24, 1.0)), turn = atan(p.y, p.x), late = fract((turn - uTime * 1.1) / 6.2832), soft_ = max(length(fwidth(p)), 0.012);
      float ring_ = 0.0;
      for (int i = 1; i < 4; i++) ring_ = max(ring_, 1.0 - smoothstep(0.0, 1.3 * soft_, abs(r_ - 0.30 * float(i))));
      float cross_ = (1.0 - smoothstep(0.0, 1.3 * soft_, min(abs(p.x), abs(p.y)))) * step(r_, 0.9), beam_ = exp(-late * 5.0) + 1.6 * exp(-late * 90.0);
      float blips = smoothstep(0.80, 0.92, drift_(vec2(turn * 3.0, r_ * 9.0) + floor(uTime * 0.175) * 7.0)) * exp(-late * 2.2);
      float inside_ = 1.0 - smoothstep(0.90, 0.93, r_), lines_ = 0.86 + 0.14 * sin(vRest.y * 2600.0) * (1.0 - smoothstep(0.0004, 0.0012, length(fwidth(vRest))));
      totalEmissiveRadiance *= lines_ * (0.05 + inside_ * (0.10 + 0.16 * beam_ + 1.0 * blips * smoothstep(0.1, 0.3, r_)) + 0.20 * (ring_ + cross_)) * smoothstep(1.5, 0.6, length(p));
    }`,
  laid: /* glsl */`
    {
      float along_ = (vRest.x + vRest.z * 0.8 + vRest.y * 1.4) * 17.0, twist_ = fract(along_), cord_ = smoothstep(0.0, 0.16, twist_) * (1.0 - smoothstep(0.84, 1.0, twist_));
      float fibre = drift_(vec2(along_ * 9.0, (vRest.y - vRest.x * 0.7) * 160.0)) * 0.6 + drift_(vec2(along_ * 23.0, (vRest.y - vRest.x * 0.7) * 420.0)) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.10 + 0.92 * cord_) * (0.45 + 1.0 * fibre), vec3(0.24, 0.17, 0.10), 0.22 * smoothstep(0.62, 0.9, fibre));
      gloss_ = 1.2;
    }`,
  papered: /* glsl */`
    {
      vec2 wall_ = vec2(abs(facing_.x) > 0.8 ? vRest.z + 3.7 : vRest.x * sign(vRest.z), vRest.y * 1.12);
      float row_ = floor(wall_.y / 0.27);
      vec2 cell_ = vec2(wall_.x / 0.50 + 0.5 * mod(row_, 2.0), wall_.y / 0.27);
      vec2 p = (fract(cell_) - 0.5) * vec2(0.50, 0.27);
      float blur_ = clamp(length(fwidth(wall_)) * 0.8, 0.0008, 0.05);
      float leaf_ = min(min(blade(p - vec2(-0.050, -0.016), 0.95, vec2(0.056, 0.022)), blade(p - vec2(0.030, -0.052), -0.45, vec2(0.052, 0.019))), min(blade(p - vec2(-0.028, -0.078), 0.35, vec2(0.040, 0.014)), blade(p - vec2(-0.088, 0.030), -0.9, vec2(0.028, 0.012))));
      float stem_ = abs(length(p - vec2(0.115, -0.046)) - 0.118) - 0.0032;
      stem_ = max(max(stem_, p.x - 0.040), max(p.y - 0.040, -0.088 - p.y));
      vec2 q = p - vec2(0.034, 0.060);
      float bloom_ = min(blade(q, 1.571, vec2(0.040, 0.021)), min(blade(q - vec2(-0.021, 0.002), 1.95, vec2(0.037, 0.017)), blade(q - vec2(0.021, 0.002), 1.19, vec2(0.037, 0.017))));
      float veins_ = min(abs(blade(q, 1.571, vec2(0.040, 0.021))), min(abs(blade(p - vec2(-0.050, -0.016), 0.95, vec2(0.036, 0.004))), abs(blade(p - vec2(0.030, -0.052), -0.45, vec2(0.034, 0.004)))));
      float fade_ = drift_(wall_ * 1.1) * 0.6 + drift_(wall_ * 5.0) * 0.4;
      vec3 ground = vec3(0.60, 0.315, 0.135), brown_ = vec3(0.32, 0.125, 0.022), cream_ = vec3(0.80, 0.74, 0.60);
      vec3 paint = mix(ground, brown_, 1.0 - smoothstep(-blur_, blur_, min(leaf_, stem_)));
      paint = mix(paint, brown_ * 0.6, 1.0 - smoothstep(-blur_, blur_, bloom_ - 0.0030));
      paint = mix(paint, cream_, 1.0 - smoothstep(-blur_, blur_, bloom_));
      paint = mix(paint, paint * 0.62, (1.0 - smoothstep(0.0008, 0.0016 + blur_, veins_)) * step(min(bloom_, leaf_), 0.0) * (1.0 - smoothstep(0.002, 0.012, blur_)));
      float butt_ = abs(fract(wall_.x / 0.50 + 0.25) - 0.5) * 0.50;
      paint *= 1.0 - 0.22 * (1.0 - smoothstep(0.0006, 0.0018 + blur_, abs(butt_ - 0.25))) * (1.0 - smoothstep(0.002, 0.012, blur_));
      Skin s_ = laid(2, 0.7, 0.0);
      float rubbed = smoothstep(0.4, 0.7, s_.wear) * smoothstep(0.45, 0.70, fade_), printed = 1.0 - smoothstep(-blur_ - 0.0015, blur_ + 0.0015, min(min(leaf_, stem_), bloom_));
      paint *= (0.34 + 1.12 * s_.tone) * (0.90 + 0.20 * fade_);
      paint = mix(paint, paint * 0.45 + vec3(0.22, 0.17, 0.11), 0.65 * rubbed);
      paint = mix(paint, paint * vec3(0.66, 0.56, 0.44), 0.45 * smoothstep(0.35, -0.25, vRest.y + 0.35 * fade_));
      diffuseColor.rgb = paint;
      vec3 px = dFdx(vShip), py = dFdy(vShip), n_ = normalize(vFace), r1 = cross(py, n_), r2 = cross(n_, px);
      bump_ = s_.relief * 0.9 - (r1 * dFdx(printed) + r2 * dFdy(printed)) / max(abs(dot(px, r1)), 1e-9) * 0.0007 * (1.0 - smoothstep(0.001, 0.004, blur_));
      gloss_ = 0.75 + 0.5 * s_.polish - 0.25 * printed;
    }`,
}

export const HANDLED_GLSL = /* glsl */`
  uniform mediump sampler2DArray uSurface;
  uniform mediump sampler2DArray uWorn;
  varying vec3 vRest;
  float wear_ = 0.0, shiny_ = 0.0, keen_ = 0.0, grime_ = 0.0;
  struct Skin { vec3 relief; float tone, polish, wear; };
  float blade(vec2 p, float a, vec2 r) { p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; return (length(p / r) - 1.0) * min(r.x, r.y); }
  Skin laid(int sheet, float across, float slip) {
    vec3 ax = dFdx(vRest), ay = dFdy(vRest), px = dFdx(vShip), py = dFdy(vShip), n = normalize(vFace), w = pow(abs(normalize(cross(ax, ay) + 1e-12)), vec3(6.0));
    w /= w.x + w.y + w.z;
    vec3 across1 = cross(py, n), across2 = cross(n, px);
    Skin s = Skin(vec3(0.0), 0.0, 0.0, 0.0);
    for (int i = 0; i < 3; i++) {
      if (w[i] < 0.04) continue;
      vec2 at = (i == 0 ? vRest.zy : i == 1 ? vRest.xz : vRest.xy) / across + slip, gx = (i == 0 ? ax.zy : i == 1 ? ax.xz : ax.xy) / across, gy = (i == 0 ? ay.zy : i == 1 ? ay.xz : ay.xy) / across;
      vec4 seen = textureGrad(uSurface, vec3(at, float(sheet)), gx, gy);
      vec3 t = across1 * gx.x + across2 * gy.x, b = across1 * gx.y + across2 * gy.y;
      float size = max(dot(t, t), dot(b, b));
      vec2 lean = seen.xy * 2.0 - 1.0 - 0.004;
      s.relief += w[i] * (t * lean.x + b * lean.y) * (size > 0.0 ? inversesqrt(size) : 0.0);
      s.tone += w[i] * seen.z;
      s.polish += w[i] * seen.w;
      s.wear += w[i] * textureGrad(uWorn, vec3(at, float(sheet)), gx, gy).r;
    }
    return s;
  }
  void feelEdges() {
    vec3 px = dFdx(vShip), py = dFdy(vShip), n = normalize(vFace), nx = dFdx(n), ny = dFdy(n);
    float bx = dot(nx, px) / max(dot(px, px), 1e-12), by = dot(ny, py) / max(dot(py, py), 1e-12), sharpest = abs(bx) > abs(by) ? bx : by, near_ = 1.0 - smoothstep(0.003, 0.010, length(fwidth(vShip)));
    keen_ = smoothstep(55.0, 190.0, sharpest) * near_;
    grime_ = smoothstep(20.0, 120.0, -sharpest) * near_;
  }`

export function furnished(material) {
  const compile = material.onBeforeCompile
  material.onBeforeCompile = shader => {
    compile(shader)
    Object.assign(shader.uniforms, surfaces)
    shader.vertexShader = shader.vertexShader.replace('varying vec2 vLight', 'attribute vec3 rest;\nvarying vec3 vRest;\nvarying vec2 vLight').replace('vLight = uv1;', 'vLight = uv1;\nvRest = rest;')
    shader.fragmentShader = shader.fragmentShader
      .replace('float soaked_ =', 'feelEdges();\nfloat soaked_ =')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, shiny_);')
  }
  return material
}

const spot = new THREE.Vector3()
export function rememberRest(part) {
  const { position } = part.geometry.attributes, rest = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) spot.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld).toArray(rest, i * 3)
  part.geometry.setAttribute('rest', new THREE.BufferAttribute(rest, 3))
}

export async function loadSurfaces(renderer, url) {
  const picture = await new THREE.ImageLoader().loadAsync(url), size = matchMedia('(pointer: coarse)').matches ? LIGHT : FULL
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), pen = canvas.getContext('2d', { willReadFrequently: true })
  const looks = new Uint8Array(size * size * KINDS * 4), worn = new Uint8Array(size * size * KINDS)
  for (let kind = 0; kind < KINDS; kind++) for (let channel = 0; channel < 5; channel++) {
    pen.drawImage(picture, channel * FULL, kind * FULL, FULL, FULL, 0, 0, size, size)
    const { data } = pen.getImageData(0, 0, size, size), into = channel < 4 ? looks : worn, step = channel < 4 ? 4 : 1, from = kind * size * size * step + (channel < 4 ? channel : 0)
    for (let i = 0; i < size * size; i++) into[from + i * step] = data[i * 4]
  }
  const stacked = (data, format) => {
    const texture = Object.assign(new THREE.DataArrayTexture(data, size, size, KINDS), { format, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, unpackAlignment: 1, needsUpdate: true })
    renderer.initTexture(texture)
    return texture
  }
  surfaces.uSurface.value = stacked(looks, THREE.RGBAFormat)
  surfaces.uWorn.value = stacked(worn, THREE.RedFormat)
}
