import { JITTER, RHO0 } from '../../lib/lens'

export const quadVertex = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

/** Per pixel: undo the lens, find the owning cell (Voronoi), sample its photo. */
export const lensFragment = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform sampler2D uSlots;
  uniform vec2 uRes;      // CSS px
  uniform float uDpr;
  uniform vec2 uCentre;   // lens centre, CSS px, y down
  uniform vec2 uCam;      // grid units
  uniform float uMin;
  uniform float uMax;
  uniform vec2 uField;    // cols, rows
  uniform float uPer;
  uniform float uUvCell;
  uniform float uDim;
  uniform float uFade;

  const float RHO0 = ${RHO0.toFixed(4)};

  float lensR(float rho) { return uMin * rho + (uMax - uMin) * RHO0 * tanh(rho / RHO0); }
  float lensD(float rho) { float t = tanh(rho / RHO0); return uMin + (uMax - uMin) * (1.0 - t * t); }

  vec2 seedOf(vec2 c) {
    vec2 m = mod(c, 64.0);
    vec2 h = fract(sin(vec2(dot(m, vec2(12.9898, 78.233)), dot(m, vec2(39.3468, 11.135))))
                   * vec2(43758.5453, 24634.6345));
    return c + (h - 0.5) * ${JITTER.toFixed(4)};
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  void main() {
    vec2 p = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr);
    vec2 q = p - uCentre;
    float r = length(q);
    float rho = r / uMax;
    for (int n = 0; n < 6; n++) rho -= (lensR(rho) - r) / lensD(rho);
    vec2 g = uCam + (r > 0.001 ? q / r * rho : vec2(0.0));
    vec2 base = floor(g);

    vec2 pts[16];
    vec2 cells[16];
    int best = 0;
    float bestD = 1e12;
    for (int k = 0; k < 16; k++) {
      vec2 c = base + vec2(float(k % 4 - 1), float(k / 4 - 1));
      vec2 d = seedOf(c) - uCam;
      float l = length(d);
      pts[k] = l > 0.0001 ? d / l * lensR(l) : vec2(0.0);
      cells[k] = c;
      float dist = dot(q - pts[k], q - pts[k]);
      if (dist < bestD) { bestD = dist; best = k; }
    }

    vec2 cell = cells[best];
    float l = length(seedOf(cell) - uCam);
    float radial = lensD(l);
    float tang = l > 0.01 ? lensR(l) / l : uMax;
    float small = min(radial, tang);

    // distance to the nearest border, smoothed so corners come out rounded
    float edge = 1e6;
    for (int k = 0; k < 16; k++) {
      if (k == best) continue;
      vec2 ab = pts[k] - pts[best];
      float len = max(length(ab), 0.001);
      float d = (dot(q - pts[k], q - pts[k]) - bestD) / (2.0 * len);
      edge = smin(edge, d, small * 0.2 + 0.5);
    }
    float gap = small * 0.04 + 0.5;
    float inside = smoothstep(gap - 0.6, gap + 0.6, edge);

    // photo: covers the cell, square never stretched
    float span = min(max(radial, tang), uMax * 1.1) * 1.06;
    vec2 local = clamp((q - pts[best]) / span + 0.5, 0.015, 0.985);
    float i = cell.x + 3.0 * floor(cell.y / uField.y);
    ivec2 slot = ivec2(int(mod(i, uField.x)), int(mod(cell.y, uField.y)));
    vec4 t = texelFetch(uSlots, slot, 0);
    float photo = floor(t.r * 255.0 + 0.5) + 256.0 * floor(t.g * 255.0 + 0.5);
    vec2 origin = vec2(mod(photo, uPer), floor(photo / uPer));
    // explicit gradients: implicit ones break along cell borders
    float grad = uUvCell / span / uDpr;
    vec3 color = textureGrad(uAtlas, (origin + local) * uUvCell, vec2(grad, 0.0), vec2(0.0, grad)).rgb;

    float light = mix(0.5, 1.0, smoothstep(uMin / uMax, 0.85, small / uMax));
    light *= 0.72 + 0.28 * smoothstep(0.0, small * 0.14 + 1.0, edge - gap);
    gl_FragColor = vec4(color * inside * light * (1.0 - uDim * 0.72) * uFade, 1.0);
  }
`

export const cardVertex = /* glsl */ `
  uniform vec2 uRes;
  uniform vec2 uPos;    // centre, CSS px, y down
  uniform float uSide;
  varying vec2 vUv;
  void main() {
    vUv = vec2(uv.x, 1.0 - uv.y);
    vec2 p = uPos + vec2(position.x, -position.y) * uSide;
    gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
  }
`

export const cardFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uSide;
  uniform float uRadius;
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    vec2 d = abs(vUv - 0.5) * uSide - (uSide * 0.5 - uRadius);
    float sd = length(max(d, 0.0)) - uRadius;
    gl_FragColor = vec4(texture2D(uMap, vUv).rgb, (1.0 - smoothstep(-1.0, 0.5, sd)) * uAlpha);
  }
`
