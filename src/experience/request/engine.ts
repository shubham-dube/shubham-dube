import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildWorld, type Pickable } from './build';
import { drawHome, type WorldContent } from './textures';
import { CHAPTER_POINT, chapters, PATH, RACK_D, SERVERS, type Shot, type Vec3 } from './world';

/**
 * The renderer for One Request. It owns a canvas and knows nothing about React:
 * the page tells it where the reader is (a chapter position from scroll), what
 * is hovered and what is open, and asks where things are on screen.
 */

export type Quality = 'high' | 'medium' | 'low';
export type Layout = 'wide' | 'tall';

export interface Hover {
  project?: string | null;
  skill?: number | null;
  device?: string | null;
}

export interface EngineOptions {
  content: WorldContent;
  quality?: Quality;
  motion?: boolean;
  onFrame?: (p: number) => void;
  onReady?: () => void;
}

export interface Engine {
  setProgress(p: number): void;
  setHover(h: Hover): void;
  setFocus(slug: string | null): void;
  setMotion(on: boolean): void;
  setPointer(nx: number, ny: number): void;
  setLayout(layout: Layout): void;
  /** Screen position (CSS px, relative to the canvas) of a world point. */
  project(v: Vec3): { x: number; y: number; visible: boolean };
  pick(clientX: number, clientY: number): Pickable | null;
  dispose(): void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const bell = (p: number, c: number, w = 0.8) => {
  const d = Math.min(1, Math.abs(p - c) / w);
  return 1 - d * d * (3 - 2 * d);
};
const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);
const approach = (v: number, t: number, dt: number, k: number) => v + (t - v) * (1 - Math.exp(-dt * k));

/**
 * A critically damped spring towards a target (Game Programming Gems 4, 1.10).
 * Unlike plain easing it carries velocity, so a new target mid-flight bends the
 * camera's path instead of jerking it.
 */
function smoothDamp(cur: number, target: number, vel: { v: number }, smoothTime: number, dt: number) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * e;
  let out = target + (change + temp) * e;
  if ((target - cur > 0) === (out > target)) {
    out = target;
    vel.v = 0;
  }
  return out;
}

export function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'medium';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (coarse || cores <= 4 || mem <= 4) return 'low';
  if (cores >= 8 && window.devicePixelRatio >= 1.5) return 'high';
  return 'medium';
}

/** A close look at one of my servers, for the project drawer. */
function serverShot(slug: string): Shot | null {
  if (!(slug in SERVERS)) return null;
  const [x, y, z] = SERVERS[slug as keyof typeof SERVERS];
  return { pos: [x - 4, y + 3, z + 22], target: [x, y, z], fov: 34, dof: 0.5 };
}

export function createEngine(canvas: HTMLCanvasElement, opts: EngineOptions): Engine {
  const quality = opts.quality ?? detectQuality();
  const hi = quality === 'high';
  let motion = opts.motion ?? true;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxDpr = Math.min(window.devicePixelRatio || 1, hi ? 2 : quality === 'medium' ? 1.5 : 1.25);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070a);
  scene.fog = new THREE.FogExp2(0x05070a, 0.0055);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 900);

  // ── lights ──
  const key = new THREE.DirectionalLight(0xfff4e8, 2.2);
  key.position.set(40, 60, 50);
  key.castShadow = renderer.shadowMap.enabled;
  key.shadow.mapSize.setScalar(hi ? 2048 : 1024);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const rim = new THREE.SpotLight(0x5fd4ff, 900, 0, 0.6, 1, 2);
  scene.add(rim, rim.target);
  const warm = new THREE.PointLight(0xffa860, 60, 0, 2);
  warm.position.set(-18, 8, -12);
  scene.add(warm);

  // ── world ──
  const world = buildWorld(opts.content, hi);
  scene.add(world.group);
  let disposed = false;
  if (opts.content.photo) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (disposed) return;
      drawHome(world.homeCanvas, opts.content, img);
      world.screens.home.needsUpdate = true;
      dirty = true;
    };
    img.src = opts.content.photo;
  }
  const tPoint = CHAPTER_POINT.map((k) => k / PATH.length);

  // the request itself: a bright bead with a light and a trail
  const pulse = new THREE.Group();
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), new THREE.MeshBasicMaterial({ color: 0xd8fbff }));
  const beadLight = new THREE.PointLight(0x7fe6ff, 40, 30, 2);
  pulse.add(bead, beadLight);
  scene.add(pulse);
  const TRAIL = 70;
  const trailPos = new Float32Array(TRAIL * 3);
  const trailCol = new Float32Array(TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trailMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const trail = new THREE.Line(trailGeo, trailMat);
  trail.frustumCulled = false;
  scene.add(trail);

  // responses heading home: many small packets on the way back
  const PACKETS = 36;
  const packetMat = new THREE.MeshBasicMaterial({ color: 0x9ff3c8, transparent: true, opacity: 0 });
  const packets = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 8), packetMat, PACKETS);
  packets.frustumCulled = false;
  scene.add(packets);

  // ── post ──
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const clampPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); bvec3 bad = bvec3(c.r != c.r || c.r > 6e4, c.g != c.g || c.g > 6e4, c.b != c.b || c.b > 6e4); if (any(bad)) c.rgb = vec3(0.); gl_FragColor = vec4(min(c.rgb, vec3(40.)), 1.); }',
  });
  composer.addPass(clampPass);
  const bokeh = new BokehPass(scene, camera, { focus: 30, aperture: 0, maxblur: 0.007 });
  bokeh.enabled = quality !== 'low';
  const bokehU = bokeh.uniforms as Record<string, THREE.IUniform<number>>;
  composer.addPass(bokeh);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ── state ──
  let pTarget = 0;
  let p = 0;
  const pVel = { v: 0 };
  let layout: Layout = 'wide';
  let hover: Hover = {};
  let focusSlug: string | null = null;
  let focusBlend = 0;
  let lastFocus: Shot | null = null;
  const pointer = new THREE.Vector2();
  const pointerS = new THREE.Vector2();
  let time = 0;
  let w = 1, h = 1;
  let dirty = true;
  let settle = 0;
  const rackPull = world.racks.map(() => 0);
  const layerPull = world.layers.map(() => 0);
  const deviceLevel = world.devices.map(() => 0);
  const deviceLift = world.devices.map(() => 0);
  const frameOff = new THREE.Vector2();

  const tmpPos = new THREE.Vector3();
  const tmpTgt = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    bokehU.aspect.value = w / h;
    camera.aspect = w / h;
    dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  function shotAt(c: number) {
    const last = chapters.length - 1;
    const cc = Math.max(0, Math.min(last, c));
    const i = Math.min(last - 1, Math.floor(cc));
    const t = ease(cc - i);
    const A = chapters[i].shot, B = chapters[i + 1].shot;
    tmpPos.copy(v3(A.pos)).lerp(tmpA.copy(v3(B.pos)), t);
    tmpPos.y += Math.sin(Math.PI * t) * (B.arc ?? 0);
    tmpTgt.copy(v3(A.target)).lerp(tmpB.copy(v3(B.target)), t);
    const fa = A.frame ?? [0, 0], fb = B.frame ?? [0, 0];
    frameOff.set(fa[0] + (fb[0] - fa[0]) * t, fa[1] + (fb[1] - fa[1]) * t);
    return { fov: A.fov + (B.fov - A.fov) * t, dof: A.dof + (B.dof - A.dof) * t };
  }

  /** Curve parameter of the request at chapter position c. */
  function requestT(c: number) {
    const last = chapters.length - 1;
    const cc = Math.max(0, Math.min(last, c));
    const i = Math.min(last - 1, Math.floor(cc));
    const f = cc - i;
    // the request rests at each stop while you read, and moves between them
    const t = ease(clamp01((f - 0.15) / 0.7));
    const a = tPoint[i];
    let b = tPoint[i + 1];
    if (b < a) b += 1;
    return (a + (b - a) * t) % 1;
  }

  let raf = 0;
  let last = performance.now();
  let frameAvg = 16;
  let lastTune = last;
  let readyFired = false;
  let running = true;

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!running) return;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (motion) time += dt;

    const prevP = p, prevF = focusBlend;
    if (motion) p = smoothDamp(p, pTarget, pVel, 0.42, dt);
    else p = pTarget;
    if (Math.abs(pTarget - p) < 1e-4 && Math.abs(pVel.v) < 1e-3) {
      p = pTarget;
      pVel.v = 0;
    }
    const fT = focusSlug && lastFocus ? 1 : 0;
    focusBlend = approach(focusBlend, fT, dt, motion ? 3.2 : 40);
    if (Math.abs(fT - focusBlend) < 1e-3) focusBlend = fT;
    pointerS.lerp(pointer, 1 - Math.exp(-dt * 3));
    let changing = prevP !== p || prevF !== focusBlend;

    // ── phone ──
    const ph = world.phone;
    const toContact = clamp01((p - 6) / 1);
    ph.rotation.y = -0.38 + 0.2 * clamp01(p) + 0.42 * ease(toContact) + (motion ? Math.sin(time * 0.5) * 0.03 : 0);
    ph.rotation.x = -0.06 + (motion ? Math.sin(time * 0.7) * 0.015 : 0);
    ph.position.y = motion ? Math.sin(time * 0.8) * 0.18 : 0;
    world.screen.map = p > 6.55 ? world.screens.response : world.screens.home;
    const tap = clamp01((p - 0.3) / 0.45);
    const ringMat = world.tapRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = tap > 0 && tap < 1 ? Math.sin(tap * Math.PI) * 0.9 : 0;
    world.tapRing.scale.setScalar(0.6 + tap * 2.4);

    // ── the request ──
    const rt = requestT(p);
    const bp = world.curve.getPoint(rt, tmpA);
    pulse.position.copy(bp);
    const shown = clamp01((p - 0.55) / 0.2) * (1 - clamp01((p - 6.85) / 0.15));
    pulse.visible = shown > 0.01;
    bead.scale.setScalar(0.6 + 0.4 * shown + (motion ? Math.sin(time * 9) * 0.06 : 0));
    beadLight.intensity = 40 * shown;
    for (let i = 0; i < TRAIL; i++) {
      const tt = (rt - i * 0.0012 + 1) % 1;
      const pt = world.curve.getPoint(tt, tmpB);
      trailPos.set([pt.x, pt.y, pt.z], i * 3);
      const f = (1 - i / TRAIL) * shown;
      trailCol.set([0.5 * f, 0.9 * f, 1 * f], i * 3);
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
    world.wire.opacity = 0.35 + 0.25 * shown;

    // ── servers and channels ──
    const wServers = bell(p, 2);
    world.servers.forEach((s) => {
      const hot = hover.project === s.slug || focusSlug === s.slug ? 1 : 0;
      s.glow.emissiveIntensity = 0.8 + 1.2 * Math.max(wServers * 0.6, hot);
      s.group.position.y = SERVERS[s.slug as keyof typeof SERVERS][1] + (motion ? Math.sin(time * 0.6 + s.group.position.x) * 0.15 : 0);
    });
    world.channelBeams.forEach((b, i) => {
      b.mat.opacity = 0.12 + 0.5 * wServers;
      const tt = motion ? (time * 0.35 + i * 0.27) % 1 : 0.6;
      b.curve.getPoint(tt, b.dot.position);
      b.dot.visible = wServers > 0.05;
    });

    // ── experience: each device wakes as the request passes ──
    const wRoute = bell(p, 3, 1);
    world.devices.forEach((d, i) => {
      const hot = hover.device === d.id ? 1 : 0;
      const near = 1 - clamp01(Math.abs(bp.x - d.base.x) / 9) * 1;
      const t = Math.max(hot, 0.45 * wRoute + 0.55 * wRoute * near * shown);
      deviceLevel[i] = approach(deviceLevel[i], t, dt, motion ? 6 : 40);
      deviceLift[i] = approach(deviceLift[i], hot, dt, motion ? 7 : 40);
      if (Math.abs(deviceLevel[i] - t) > 1e-3 || Math.abs(deviceLift[i] - hot) > 1e-3) changing = true;
      const b = 0.42 + 0.58 * deviceLevel[i];
      for (const m of d.screens) m.color.setScalar(b);
      d.halo.opacity = 0.15 * wRoute + 0.75 * deviceLift[i];
      d.group.position.y = d.base.y + ease(deviceLift[i]) * 1.4 + (motion ? Math.sin(time * 0.7 + i) * 0.08 : 0);
      d.group.rotation.y = (motion ? Math.sin(time * 0.4 + i * 1.3) * 0.03 : 0) - pointerS.x * 0.06 * wRoute;
    });

    // ── racks: the one you point at slides out ──
    world.racks.forEach((r, i) => {
      const t = hover.project === r.slug || focusSlug === r.slug ? 1 : 0;
      rackPull[i] = approach(rackPull[i], t, dt, 7);
      if (Math.abs(rackPull[i] - t) > 1e-3) changing = true;
      r.group.position.z = r.base.z + rackPull[i] * 3.2;
      r.strip.opacity = 0.2 + 0.8 * rackPull[i];
      r.door.emissiveIntensity = (motion ? 0.85 + 0.15 * Math.sin(time * 2.3 + i * 1.7) : 1) + rackPull[i] * 0.8;
    });

    // ── the stack: the layer you point at slides out ──
    const wStack = bell(p, 5);
    world.layers.forEach((l, i) => {
      const t = hover.skill === i ? 1 : 0;
      layerPull[i] = approach(layerPull[i], t, dt, 7);
      if (Math.abs(layerPull[i] - t) > 1e-3) changing = true;
      l.group.position.z = l.base.z + layerPull[i] * 4;
      l.group.position.y = l.base.y + (motion ? Math.sin(time * 0.5 + i * 0.6) * 0.08 : 0);
      l.edge.opacity = 0.25 + 0.3 * wStack + 0.45 * layerPull[i];
      l.slab.opacity = 0.5 + 0.3 * layerPull[i];
    });

    // ── responses on the way home ──
    const wResp = Math.max(bell(p, 6, 1), 0.15 * bell(p, 5, 1));
    packetMat.opacity = wResp * 0.9;
    packets.visible = wResp > 0.01;
    if (packets.visible) {
      const a = tPoint[5], b = 1;
      for (let i = 0; i < PACKETS; i++) {
        const f = ((i / PACKETS) + (motion ? time * 0.04 : 0)) % 1;
        const tt = a + (b - a) * f;
        const pos = world.curve.getPoint(tt, tmpA);
        const tan = world.curve.getTangent(tt, tmpB);
        q.setFromUnitVectors(up, tan);
        m4.compose(pos, q, new THREE.Vector3(1, 1, 1));
        packets.setMatrixAt(i, m4);
      }
      packets.instanceMatrix.needsUpdate = true;
    }

    // ── camera ──
    let { fov, dof } = shotAt(p);
    if (focusBlend > 0 && lastFocus) {
      const f = ease(focusBlend);
      tmpPos.lerp(tmpA.copy(v3(lastFocus.pos)), f);
      tmpTgt.lerp(tmpB.copy(v3(lastFocus.target)), f);
      fov += (lastFocus.fov - fov) * f;
      dof += (lastFocus.dof - dof) * f;
    }
    const dist = tmpPos.distanceTo(tmpTgt);
    if (motion) {
      const s = dist * 0.006;
      tmpPos.x += Math.sin(time * 0.31) * s + pointerS.x * dist * 0.03;
      tmpPos.y += Math.sin(time * 0.23 + 1) * s * 0.6 - pointerS.y * dist * 0.018;
      tmpPos.z += Math.cos(time * 0.27) * s;
    }
    camera.position.copy(tmpPos);
    camera.lookAt(tmpTgt);
    const aspect = w / h;
    const widen = aspect < 1 ? Math.min(2.1, 0.92 / aspect) : 1;
    camera.fov = (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * Math.max(1, widen)) * 180) / Math.PI;
    // where the subject sits on screen, leaving room for that chapter's text
    if (layout === 'wide') camera.setViewOffset(w, h, -frameOff.x * w, frameOff.y * h, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.2, w, h);
    camera.updateProjectionMatrix();

    // light and shadows follow the reader through the world
    key.target.position.copy(tmpTgt);
    key.position.copy(tmpTgt).add(tmpA.set(30, 55, 40));
    const sc = Math.max(20, dist * 0.9);
    Object.assign(key.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc, near: 1, far: 200 });
    key.shadow.camera.updateProjectionMatrix();
    rim.position.copy(tmpTgt).add(tmpA.set(-40, 26, -34));
    rim.target.position.copy(tmpTgt);

    bokehU.focus.value = dist;
    bokehU.aperture.value = 0.0012 * dof * dof * (30 / Math.max(10, dist));

    if (dirty || changing) settle = 12;
    if (motion || settle > 0) {
      composer.render(dt);
      dirty = false;
      settle--;
    }
    opts.onFrame?.(p);
    if (!readyFired) {
      readyFired = true;
      opts.onReady?.();
    }

    // adaptive resolution: keep the frame under ~30 ms
    frameAvg = frameAvg * 0.94 + dt * 1000 * 0.06;
    if (now - lastTune > 2000 && (motion || changing)) {
      if (frameAvg > 30 && dpr > 0.75) {
        dpr = Math.max(0.75, dpr - 0.25);
        resize();
        lastTune = now;
      } else if (frameAvg > 30 && bokeh.enabled) {
        bokeh.enabled = false;
        dirty = true;
        lastTune = now;
      } else if (frameAvg < 14 && dpr < maxDpr) {
        dpr = Math.min(maxDpr, dpr + 0.25);
        resize();
        lastTune = now;
      }
    }
  }
  raf = requestAnimationFrame(frame);

  const onVis = () => {
    running = !document.hidden;
    last = performance.now();
  };
  document.addEventListener('visibilitychange', onVis);

  const raycaster = new THREE.Raycaster();

  function rackShot(slug: string): Shot | null {
    const r = world.racks.find((x) => x.slug === slug);
    if (!r) return null;
    const b = r.base;
    return { pos: [b.x + 6, b.y + 6, b.z + RACK_D / 2 + 24], target: [b.x, b.y + 4, b.z], fov: 34, dof: 0.45 };
  }

  return {
    setProgress(v) {
      pTarget = Math.max(0, Math.min(chapters.length - 1, v));
      if (!motion) {
        p = pTarget;
        pVel.v = 0;
      }
      dirty = true;
    },
    setHover(hv) {
      hover = hv;
      dirty = true;
    },
    setFocus(slug) {
      focusSlug = slug;
      // only zoom when the object is already in view, never fly across the world
      const ch = Math.round(pTarget);
      if (slug) lastFocus = ch === 2 ? serverShot(slug) : ch === 4 ? rackShot(slug) : null;
      dirty = true;
    },
    setMotion(on) {
      motion = on;
      dirty = true;
    },
    setPointer(nx, ny) {
      pointer.set(nx, ny);
    },
    setLayout(l) {
      layout = l;
      dirty = true;
    },
    project(v) {
      const s = new THREE.Vector3(v[0], v[1], v[2]).project(camera);
      return { x: ((s.x + 1) / 2) * w, y: ((1 - s.y) / 2) * h, visible: s.z < 1 && Math.abs(s.x) < 1.2 && Math.abs(s.y) < 1.2 };
    },
    pick(cx, cy) {
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(world.pickables, false)[0];
      return (hit?.object.userData.pick as Pickable | undefined) ?? null;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      world.dispose();
      bead.geometry.dispose();
      (bead.material as THREE.Material).dispose();
      trailGeo.dispose();
      trailMat.dispose();
      packets.geometry.dispose();
      packetMat.dispose();
      packets.dispose();
      envTex.dispose();
      pmrem.dispose();
      composer.dispose();
      clampPass.dispose();
      bokeh.dispose();
      bloom.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

