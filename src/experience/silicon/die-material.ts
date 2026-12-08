import * as THREE from 'three';
import { bankRects, blocks, KIND_INDEX } from './floorplan';

/**
 * The die surface. A MeshPhysicalMaterial (so it gets real environment
 * reflections and physically based thin-film iridescence) whose colour,
 * roughness, metalness, height and film thickness come from a procedural
 * circuit generator. The patterns are evaluated per pixel, so detail never runs
 * out however close the camera gets, and each scale fades out before it can alias.
 */

const MAX_BLOCKS = 16;
const MAX_BANKS = 8;

export interface DieUniforms {
  uTime: { value: number };
  uPulse: { value: number };
  uBus: { value: number };
  uHi: { value: number[] };
  uBankHi: { value: number[] };
  uArt: { value: THREE.Texture | null };
}

const GLSL_PARS = /* glsl */ `
varying vec3 vSPos;
uniform float uTime, uPulse, uBus;
uniform vec4 uRects[${MAX_BLOCKS}];
uniform float uKinds[${MAX_BLOCKS}];
uniform float uHi[${MAX_BLOCKS}];
uniform vec4 uBanks[${MAX_BANKS}];
uniform float uBankHi[${MAX_BANKS}];
uniform sampler2D uArt;
uniform vec4 uArtRect;

vec3 gCol; float gRough; float gMetal; float gH; float gThick; float gIri; vec3 gEmit;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h11(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
// 1 while a pattern of this pitch is resolved on screen, 0 once it would alias
float res(float pitch, float fw) { return 1. - smoothstep(.12, .42, fw / pitch); }
// interference colour of an oxide film of normalised thickness t
vec3 filmColor(float t) { return .5 + .5 * cos(6.28318 * (vec3(1.) * t * 1.6 + vec3(.0, .33, .67))); }
float stripe(float x, float pitch, float width, float fw) {
  float d = abs(fract(x / pitch + .5) - .5) * pitch;
  float s = 1. - smoothstep(width * .5 - fw, width * .5 + fw, d);
  return mix(width / pitch, s, res(pitch, fw));
}
float inRect(vec2 p, vec4 r) { return step(r.x, p.x) * step(p.x, r.z) * step(r.y, p.y) * step(p.y, r.w); }
float edgeDist(vec2 p, vec4 r) { return min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y)); }

vec3 perturbN(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos);
  vec3 R1 = cross(sy, surf_norm), R2 = cross(surf_norm, sx);
  float det = dot(sx, R1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(det) * surf_norm - grad);
}

const vec3 SI_A = vec3(.10, .11, .135);
const vec3 SI_B = vec3(.16, .15, .19);
const vec3 COPPER = vec3(.93, .58, .40);
const vec3 ALU = vec3(.78, .80, .84);
const vec3 GOLD = vec3(1., .78, .38);
const vec3 CYAN = vec3(.35, 1.6, 2.4);

void dieSurface(vec2 p) {
  float fw = length(fwidth(p)) + 1e-5;
  int kind = 0; int idx = -1; vec4 rect = vec4(-10., -10., 10., 10.);
  for (int i = 0; i < ${MAX_BLOCKS}; i++) {
    if (uKinds[i] < 0.) continue;
    if (inRect(p, uRects[i]) > .5) { kind = int(uKinds[i] + .5); idx = i; rect = uRects[i]; }
  }
  float tone = idx >= 0 ? h11(float(idx) * 7.13) : .5;
  // film thickness is coherent over large areas, like a real die photo
  float film = .18 + .7 * tone + .12 * sin(p.x * .23 + p.y * .17) + .06 * sin(p.x * .9 - p.y * 1.3);
  float near = res(.1, fw);

  // ── base: rows of standard cells ──
  float R = .085;
  float row = floor(p.y / R);
  float cx = p.x * 10. + h11(row) * 13.;
  float cell = floor(cx);
  float ct = h21(vec2(cell, row));
  float cellEdge = 1. - res(.1, fw) * (1. - smoothstep(.0, .06, min(fract(cx), 1. - fract(cx))));
  float rail = stripe(p.y, R, .012, fw);
  vec3 col = mix(SI_A, SI_B, mix(.5, ct, near)) * .7;
  float thick = film + (ct - .5) * .08 * near;
  float rough = .26, metal = .12, h = .3 + .15 * cellEdge;
  float gates = stripe(p.x, .014, .004, fw) * (1. - rail);
  col *= 1. - .25 * gates; h += .06 * gates;
  col = mix(col, ALU * .5, rail * .5); metal = mix(metal, .9, rail * .5); h += .2 * rail;

  // ── block specific structures ──
  if (kind == 1) {
    // core: macro tiles (ALUs, register files) with their own film colour
    vec2 tile = floor(p / 1.15);
    float tt = h21(tile + 3.);
    thick = mix(thick, .2 + .8 * tt, .35);
    if (tt > .72) { // register file: dense array
      vec2 f = fract(p / vec2(.03, .022)) - .5;
      float bit = 1. - smoothstep(.25, .35, max(abs(f.x), abs(f.y)));
      col = mix(col, SI_B * 1.25, mix(.4, bit, res(.03, fw)));
    }
    float strap = max(stripe(p.x, 1.15, .05, fw), stripe(p.y, 1.15, .05, fw));
    col = mix(col, ALU * .8, strap * .7); metal = mix(metal, .95, strap * .7); h += .5 * strap;
  } else if (kind == 2) {
    // I/O: bond pads with ESD fingers
    vec2 f = fract(p / .95) - .5; vec2 a = abs(f);
    float pad = 1. - smoothstep(.27, .29, max(a.x, a.y));
    float ring = (1. - smoothstep(.34, .355, max(a.x, a.y))) * (1. - pad);
    float fing = stripe(p.x, .05, .022, fw) * ring;
    col = mix(col, GOLD * .85, pad); metal = mix(metal, 1., pad); rough = mix(rough, .18, pad); h += .7 * pad;
    col = mix(col, COPPER * .8, fing); metal = mix(metal, .9, fing); h += .3 * fing;
    thick = mix(thick, .15, pad);
  } else if (kind == 4) {
    // system bus: a highway of parallel copper lanes
    float lane = stripe(p.y, .045, .026, fw);
    col = mix(SI_A * .8, COPPER, lane * .9); metal = mix(.5, .95, lane); rough = mix(.35, .2, lane); h = .3 + .6 * lane;
    thick = .25;
  } else if (kind == 5) {
    // SRAM bit cells, grouped into banks (one bank per skill group)
    vec2 f = fract(p / vec2(.028, .02)) - .5;
    float bit = 1. - smoothstep(.22, .32, max(abs(f.x) * .9, abs(f.y)));
    col = mix(SI_A * 1.1, SI_B * 1.35, mix(.45, bit, res(.028, fw)));
    float wl = stripe(p.y, .02, .004, fw);
    col = mix(col, COPPER * .8, wl * .6); metal = mix(metal, .85, wl * .6); h += .25 * wl + .1 * bit;
    thick = .5 + .1 * sin(p.x * .7);
    metal = .15;
    for (int b = 0; b < ${MAX_BANKS}; b++) {
      vec4 br = uBanks[b];
      if (inRect(p, br) > .5) {
        float e = edgeDist(p, br);
        thick = .3 + .09 * float(b);
        gEmit += CYAN * uBankHi[b] * (exp(-e * 22.) * .9 + .05);
      }
    }
  } else if (kind == 6) {
    // chip art: hidden engravings in the die corner
    vec2 uv = (p - uArtRect.xy) / (uArtRect.zw - uArtRect.xy);
    float art = texture2D(uArt, uv).r;
    col = mix(col * .85, vec3(.85, .86, .9), art); metal = mix(metal, .95, art); rough = mix(rough, .22, art); h += .7 * art;
    thick = mix(.3, .08, art);
  } else if (kind == 7) {
    // security enclave: an active shield mesh over the logic
    float mesh = max(stripe(p.x + p.y, .07, .018, fw), stripe(p.x - p.y, .07, .018, fw));
    col = mix(col * .9, vec3(.42, .36, .55), mesh * .8); metal = mix(metal, .85, mesh); h += .45 * mesh;
    thick = mix(thick, .85, .5);
  } else if (kind == 3) {
    // DSP / NPU: systolic array of MAC units
    vec2 f = fract(p / .32) - .5;
    float mac = 1. - smoothstep(.36, .4, max(abs(f.x), abs(f.y)));
    col = mix(col * .85, col * 1.25, mac); thick = mix(thick, .3 + .5 * h21(floor(p / .32)), .25 * res(.32, fw));
  }

  // ── routing layers over everything except pads and bus ──
  if (kind != 2 && kind != 4 && kind != 6) {
    float tx = floor(p.x / .045);
    float segZ = floor(p.y / (.25 + h11(tx) * 1.3));
    float m2 = stripe(p.x, .045, .015, fw) * mix(.45, step(.55, h21(vec2(tx, segZ))), res(.045, fw));
    float tz = floor(p.y / .06);
    float segX = floor(p.x / (.3 + h11(tz + 9.) * 1.6));
    float m3 = stripe(p.y, .06, .02, fw) * mix(.4, step(.6, h21(vec2(segX, tz))), res(.06, fw));
    float m = max(m2 * .6, m3) * (kind == 5 ? .2 : .75);
    col = mix(col, COPPER * .7, m * .6); metal = mix(metal, .9, m * .7); rough = mix(rough, .24, m); h += .45 * m; thick = mix(thick, .18, m * .7);
    // data moving through the wires
    float sp = .1 + h11(tz) * .25;
    float ph = fract(p.x * .09 - uTime * sp + h11(tz * 3.1));
    gEmit += CYAN * smoothstep(.985, 1., ph) * m3 * uPulse * res(.06, fw);
    // top metal power grid
    float pg = max(stripe(p.x, .55, .08, fw), stripe(p.y, .55, .08, fw)) * (kind == 5 ? 0. : 1.);
    col = mix(col, ALU * .55, pg * .25); metal = mix(metal, .95, pg * .25); h += .35 * pg;
  }
  if (kind == 4) {
    float lane = floor(p.y / .045);
    float ph = fract(p.x * .05 - uTime * (.35 + h11(lane) * .4) + h11(lane * 2.3));
    float lit = stripe(p.y, .045, .026, fw);
    gEmit += CYAN * (smoothstep(.93, 1., ph) * 1.6 + .03) * lit * (.25 + uBus * 1.4);
  }

  // ── block outlines and highlight ──
  if (idx >= 0) {
    float e = edgeDist(p, rect);
    float keep = 1. - smoothstep(.03, .07, e);
    col *= 1. - .45 * keep; h -= .2 * keep;
    float hi = 0.;
    for (int i = 0; i < ${MAX_BLOCKS}; i++) if (i == idx) hi = uHi[i];
    gEmit += CYAN * hi * (exp(-e * 18.) * 1.2 + .04);
  }

  // ── die edge: pad ring and seal ring ──
  float edge = max(abs(p.x), abs(p.y));
  if (edge > 9.55) {
    float along = abs(p.x) > abs(p.y) ? p.y : p.x;
    vec2 f = vec2(fract(along / .8) - .5, (edge - 9.75) / .3);
    float pad = (1. - smoothstep(.27, .3, abs(f.x))) * (1. - smoothstep(.45, .5, abs(f.y)));
    col = mix(SI_A, GOLD * .9, pad); metal = mix(.5, 1., pad); rough = mix(.3, .16, pad); h = .3 + .6 * pad; thick = mix(.4, .1, pad);
    float seal = stripe(edge, 100., .04, fw) + (1. - smoothstep(.0, .025, abs(edge - 9.97)));
    col = mix(col, ALU, clamp(seal, 0., 1.)); metal = mix(metal, .95, clamp(seal, 0., 1.));
  }

  // structural colour: dielectric areas take the hue of their film
  vec3 fc = filmColor(thick);
  col = mix(col, col * .4 + fc * fc * vec3(.13, .1, .17), (1. - metal) * .85);
  gCol = col; gRough = rough; gMetal = metal; gH = h * res(.12, fw); gThick = thick; gIri = .75 - metal * .45;
}
`;

export function createDieMaterial(): { material: THREE.MeshPhysicalMaterial; uniforms: DieUniforms } {
  const rects = Array.from({ length: MAX_BLOCKS }, (_, i) => {
    const b = blocks[i];
    return b ? new THREE.Vector4(b.rect.x0, b.rect.z0, b.rect.x1, b.rect.z1) : new THREE.Vector4();
  });
  const kinds = Array.from({ length: MAX_BLOCKS }, (_, i) => (blocks[i] ? KIND_INDEX[blocks[i].kind] : -1));
  const banks = bankRects();
  const bankVecs = Array.from({ length: MAX_BANKS }, (_, i) => {
    const r = banks[i];
    return r ? new THREE.Vector4(r.x0, r.z0, r.x1, r.z1) : new THREE.Vector4(99, 99, 99, 99);
  });
  const art = blocks.find((b) => b.kind === 'art')!.rect;

  const uniforms: DieUniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0.6 },
    uBus: { value: 0 },
    uHi: { value: new Array(MAX_BLOCKS).fill(0) },
    uBankHi: { value: new Array(MAX_BANKS).fill(0) },
    uArt: { value: null },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.5,
    iridescence: 1,
    iridescenceIOR: 1.45,
    iridescenceThicknessRange: [120, 820],
    envMapIntensity: 0.45,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uRects: { value: rects },
      uKinds: { value: kinds },
      uBanks: { value: bankVecs },
      uArtRect: { value: new THREE.Vector4(art.x0, art.z0, art.x1, art.z1) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_PARS}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  gEmit = vec3(0.); dieSurface(vSPos.xz);\n  diffuseColor.rgb = gCol;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = gMetal;')
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n  normal = perturbN(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)) * .9, faceDirection);',
      )
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\n  material.iridescenceThickness = mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, clamp(gThick, 0., 1.));\n  material.iridescence = gIri;',
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += gEmit;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(48.));');
  };
  // one compiled program however many times the material is created
  material.customProgramCacheKey = () => 'sd1-die-v3';
  return { material, uniforms };
}
