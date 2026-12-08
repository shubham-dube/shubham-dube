import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { chapters, lidLift, type Shot, type Vec3 } from './chapters';
import { createDieMaterial } from './die-material';
import { bankRects, blocks, BUS_Z, busStations, centerOf } from './floorplan';
import { buildPackage, LID_SEAT, LID_T, chipArtTexture } from './package';

/**
 * The SD-1 renderer. It owns a canvas and knows nothing about React: the page
 * tells it where the reader is (a chapter position from scroll), what is hovered
 * and what is open, and it reports back where things are on screen.
 */

export type Quality = 'high' | 'medium' | 'low';

export interface Readout {
  /** Smoothed chapter position. */
  p: number;
  mag: number;
  x: number;
  y: number;
  focus: number;
  lid: number;
}

export interface EngineOptions {
  quality?: Quality;
  motion?: boolean;
  profile: { name: string; role: string };
  onFrame?: (r: Readout) => void;
  onReady?: () => void;
}

export interface Hover {
  blocks?: string[];
  bank?: number | null;
  station?: string | null;
}

export interface Engine {
  setProgress(p: number): void;
  setHover(h: Hover): void;
  setFocus(blockId: string | null): void;
  setMotion(on: boolean): void;
  setPointer(nx: number, ny: number): void;
  setLayout(layout: Layout): void;
  /** Screen position (CSS px, relative to the canvas) of a world point. */
  project(v: Vec3): { x: number; y: number; visible: boolean };
  pick(clientX: number, clientY: number): { block: string | null; bank: number | null };
  dispose(): void;
}

/** Where the page keeps its text, so the subject can be framed beside it. */
export type Layout = 'wide' | 'tall';

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const bell = (p: number, c: number, w = 1) => {
  const d = Math.min(1, Math.abs(p - c) / w);
  return 1 - d * d * (3 - 2 * d);
};
const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);

export function anchorFor(kind: 'block' | 'bank' | 'station', id: string | number): Vec3 {
  if (kind === 'block') {
    const b = blocks.find((x) => x.id === id);
    return b ? centerOf(b.rect, 0.05) : [0, 0, 0];
  }
  if (kind === 'bank') {
    const r = bankRects()[id as number];
    return r ? centerOf(r, 0.05) : [0, 0, 0];
  }
  return [busStations[id as string] ?? 0, 0.05, BUS_Z];
}

function focusShot(blockId: string): Shot | null {
  const b = blocks.find((x) => x.id === blockId);
  if (!b) return null;
  const [cx, , cz] = centerOf(b.rect);
  const s = Math.max(b.rect.x1 - b.rect.x0, b.rect.z1 - b.rect.z0);
  return { pos: [cx + s * 0.18, 2.2 + s * 0.85, cz + 2 + s * 0.8], target: [cx, 0, cz], fov: 34, mag: 20 / s * 2.5, dof: 0.7 };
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

export function createEngine(canvas: HTMLCanvasElement, opts: EngineOptions): Engine {
  const quality = opts.quality ?? detectQuality();
  const hi = quality === 'high';
  let motion = opts.motion ?? true;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const maxDpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1.25);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const bg = new THREE.Color(0x050608);
  scene.background = bg;
  scene.fog = new THREE.FogExp2(0x050608, 0.0065);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.6;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 600);

  // ── lights ──
  const key = new THREE.DirectionalLight(0xfff4e8, 2.4);
  key.position.set(16, 32, 14);
  key.castShadow = renderer.shadowMap.enabled;
  key.shadow.mapSize.setScalar(hi ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.SpotLight(0x5fd4ff, 1400, 0, 0.55, 1, 2);
  rim.position.set(-26, 13, -22);
  scene.add(rim, rim.target);
  const warm = new THREE.PointLight(0xffa860, 140, 0, 2);
  warm.position.set(12, 6, 20);
  scene.add(warm);
  // a ring light that rides on the objective for the macro shots
  const ring = new THREE.PointLight(0xe8f4ff, 0, 0, 2);
  scene.add(ring);

  // ── chip ──
  const { material: dieMat, uniforms } = createDieMaterial();
  const art = chipArtTexture();
  uniforms.uArt.value = art;
  const pkg = buildPackage(dieMat, opts.profile, hi);
  scene.add(pkg.group);
  const lidBase = LID_SEAT + LID_T / 2;

  // probes standing on the bus, one per job
  const probeMat = new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const probeGeo = new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6, 1, true);
  const ringGeo = new THREE.RingGeometry(0.16, 0.22, 32);
  const probes = Object.entries(busStations).map(([id, x]) => {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(probeGeo, probeMat.clone());
    beam.position.y = 1.2;
    const halo = new THREE.Mesh(ringGeo, probeMat.clone());
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.02;
    g.add(beam, halo);
    g.position.set(x, 0, BUS_Z);
    scene.add(g);
    return { id, g, beam, halo, level: 0 };
  });

  // dust in the light
  const dustN = quality === 'low' ? 220 : 520;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 30;
    dustPos[i * 3 + 1] = 0.3 + Math.random() * 10;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 30;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xbfe6ff, size: 0.045, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // ── post ──
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // specular hot spots can overflow half floats; one bad pixel would turn the bloom black
  const clampPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); bvec3 bad = bvec3(c.r != c.r || c.r > 6e4, c.g != c.g || c.g > 6e4, c.b != c.b || c.b > 6e4); if (any(bad)) c.rgb = vec3(0.); gl_FragColor = vec4(min(c.rgb, vec3(40.)), 1.); }',
  });
  composer.addPass(clampPass);
  const bokeh = new BokehPass(scene, camera, { focus: 30, aperture: 0, maxblur: 0.008 });
  bokeh.enabled = quality !== 'low';
  const bokehU = bokeh.uniforms as Record<string, THREE.IUniform<number>>;
  composer.addPass(bokeh);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 1.4);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ── state ──
  let pTarget = 0;
  let p = 0;
  let layout: Layout = 'wide';
  const hiLevel = new Array(blocks.length).fill(0);
  const bankLevel = new Array(8).fill(0);
  let hover: Hover = {};
  let focusId: string | null = null;
  let lastFocusShot: Shot | null = null;
  let focusBlend = 0;
  const pointer = new THREE.Vector2();
  const pointerS = new THREE.Vector2();
  let time = 0;
  let w = 1, h = 1;
  let dirty = true;
  /** Frames still to draw after the last change when nothing is animating. */
  let settle = 0;

  const tmpPos = new THREE.Vector3();
  const tmpTgt = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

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

  function shotAt(q: number, out: { pos: THREE.Vector3; tgt: THREE.Vector3 }) {
    const last = chapters.length - 1;
    const c = Math.max(0, Math.min(last, q));
    const i = Math.min(last - 1, Math.floor(c));
    const t = ease(c - i);
    const A = chapters[i].shot, B = chapters[i + 1].shot;
    out.pos.copy(v3(A.pos)).lerp(tmpA.copy(v3(B.pos)), t);
    out.pos.y += Math.sin(Math.PI * t) * (B.arc ?? 0);
    out.tgt.copy(v3(A.target)).lerp(tmpB.copy(v3(B.target)), t);
    return {
      fov: A.fov + (B.fov - A.fov) * t,
      mag: Math.exp(Math.log(A.mag) + (Math.log(B.mag) - Math.log(A.mag)) * t),
      dof: A.dof + (B.dof - A.dof) * t,
    };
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
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (motion) time += dt;

    // smoothing: critically damped approach, near-instant without motion
    const k = motion ? 4.2 : 40;
    const prevP = p;
    p += (pTarget - p) * (1 - Math.exp(-dt * k));
    if (Math.abs(pTarget - p) < 1e-4) p = pTarget;
    const fTarget = focusId ? 1 : 0;
    const prevF = focusBlend;
    focusBlend += (fTarget - focusBlend) * (1 - Math.exp(-dt * (motion ? 3.2 : 40)));
    if (Math.abs(fTarget - focusBlend) < 1e-3) focusBlend = fTarget;
    pointerS.lerp(pointer, 1 - Math.exp(-dt * 3));

    // highlights
    const last_ = chapters.length - 1;
    const wStartup = bell(p, 2, 0.8), wProjects = bell(p, 4, 0.8), wBus = bell(p, 3, 0.8), wSkills = bell(p, 5, 0.8);
    let changing = prevP !== p || prevF !== focusBlend;
    blocks.forEach((b, i) => {
      let t = 0;
      if (b.project) t = Math.max(t, 0.12 * wProjects);
      if ((b.id === 'creditouch' || b.id === 'gstverify') && !hover.blocks?.length) t = Math.max(t, 0.55 * wStartup);
      if (hover.blocks?.includes(b.id)) t = 1;
      if (focusId === b.id) t = 1;
      const nv = hiLevel[i] + (t - hiLevel[i]) * (1 - Math.exp(-dt * 8));
      if (Math.abs(nv - hiLevel[i]) > 1e-4) changing = true;
      hiLevel[i] = Math.abs(nv - t) < 1e-3 ? t : nv;
      uniforms.uHi.value[i] = hiLevel[i];
    });
    for (let i = 0; i < 8; i++) {
      const t = hover.bank === i ? 1 : i < 7 ? 0.16 * wSkills : 0;
      const nv = bankLevel[i] + (t - bankLevel[i]) * (1 - Math.exp(-dt * 8));
      if (Math.abs(nv - bankLevel[i]) > 1e-4) changing = true;
      bankLevel[i] = Math.abs(nv - t) < 1e-3 ? t : nv;
      uniforms.uBankHi.value[i] = bankLevel[i];
    }
    uniforms.uBus.value = wBus;
    uniforms.uTime.value = time;
    uniforms.uPulse.value = motion ? 0.7 : 0.3;
    for (const pr of probes) {
      const t = (hover.station === pr.id ? 1 : 0.35) * wBus;
      pr.level += (t - pr.level) * (1 - Math.exp(-dt * 8));
      const pulse = motion ? 0.75 + 0.25 * Math.sin(time * 3 + pr.g.position.x) : 1;
      (pr.beam.material as THREE.MeshBasicMaterial).opacity = pr.level * 0.9 * pulse;
      (pr.halo.material as THREE.MeshBasicMaterial).opacity = pr.level * pulse;
      pr.g.visible = pr.level > 0.01;
    }
    pkg.boardMaterial.emissiveIntensity = 0.03 + bell(p, last_, 1.2) * (motion ? 0.9 + 0.3 * Math.sin(time * 1.7) : 1);

    // lid
    const l = ease(Math.min(1, Math.max(0, lidLift(p))));
    const up = Math.min(1, l * 3);
    pkg.lid.position.set(-7 * l, lidBase + 2.2 * up + 30 * l * l, -24 * l);
    pkg.lid.rotation.set(0.7 * l, 0, 0.1 * l);
    pkg.lid.visible = l < 0.999;

    // camera
    const sh = shotAt(p, { pos: tmpPos, tgt: tmpTgt });
    let { fov, mag, dof } = sh;
    if (focusId) lastFocusShot = focusShot(focusId) ?? lastFocusShot;
    if (focusBlend > 0 && lastFocusShot) {
      const f = ease(focusBlend);
      tmpPos.lerp(tmpA.copy(v3(lastFocusShot.pos)), f);
      tmpTgt.lerp(tmpB.copy(v3(lastFocusShot.target)), f);
      fov += (lastFocusShot.fov - fov) * f;
      mag = Math.exp(Math.log(mag) + (Math.log(lastFocusShot.mag) - Math.log(mag)) * f);
      dof += (lastFocusShot.dof - dof) * f;
    }
    const dist = tmpPos.distanceTo(tmpTgt);
    // a slow handheld drift and a little parallax from the pointer
    if (motion) {
      const s = dist * 0.006;
      tmpPos.x += Math.sin(time * 0.31) * s + pointerS.x * dist * 0.025;
      tmpPos.y += Math.sin(time * 0.23 + 1) * s * 0.6 - pointerS.y * dist * 0.015;
      tmpPos.z += Math.cos(time * 0.27) * s;
    }
    camera.position.copy(tmpPos);
    camera.lookAt(tmpTgt);
    const aspect = w / h;
    // keep the horizontal framing on portrait screens
    const widen = aspect < 1 ? Math.min(2.1, 0.92 / aspect) : 1;
    camera.fov = (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * Math.max(1, widen)) * 180) / Math.PI;
    if (layout === 'wide') camera.setViewOffset(w, h, -w * 0.19, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    camera.updateProjectionMatrix();

    ring.position.copy(camera.position);
    ring.intensity = Math.max(0, Math.min(1, (mag - 4) / 10)) * 60;
    rim.intensity = 1400 + 600 * wBus;

    bokehU.focus.value = dist;
    bokehU.aperture.value = 0.0016 * dof * dof * (12 / Math.max(6, dist)) * 3;

    dust.rotation.y = time * 0.012;
    dust.position.y = Math.sin(time * 0.2) * 0.3;
    dustMat.opacity = 0.18 + 0.4 * Math.max(0, Math.min(1, (mag - 2) / 10));

    if (dirty || changing) settle = 12;
    if (motion || settle > 0) {
      composer.render(dt);
      dirty = false;
      settle--;
    }

    opts.onFrame?.({ p, mag, x: tmpTgt.x * 420, y: -tmpTgt.z * 420, focus: dist * 0.42, lid: l });

    if (!readyFired) {
      readyFired = true;
      opts.onReady?.();
    }

    // adaptive resolution: keep the frame under ~25 ms
    frameAvg = frameAvg * 0.94 + (dt * 1000) * 0.06;
    if (now - lastTune > 2000 && (motion || changing)) {
      if (frameAvg > 30 && dpr > 0.75) {
        dpr = Math.max(0.75, dpr - 0.25);
        resize();
        lastTune = now;
      } else if (frameAvg > 30 && bokeh.enabled) {
        bokeh.enabled = false;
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
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const banks = bankRects();

  return {
    setProgress(v) {
      pTarget = Math.max(0, Math.min(chapters.length - 1, v));
      if (!motion) p = pTarget;
      dirty = true;
    },
    setHover(hv) {
      hover = hv;
      dirty = true;
    },
    setFocus(id) {
      focusId = id;
      if (id) lastFocusShot = focusShot(id);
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
      const q = new THREE.Vector3(v[0], v[1], v[2]).project(camera);
      return { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h, visible: q.z < 1 && Math.abs(q.x) < 1.2 && Math.abs(q.y) < 1.2 };
    },
    pick(cx, cy) {
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit || pkg.lid.visible) return { block: null, bank: null };
      const b = blocks.find((x) => hit.x >= x.rect.x0 && hit.x <= x.rect.x1 && hit.z >= x.rect.z0 && hit.z <= x.rect.z1);
      const bank = banks.findIndex((r) => hit.x >= r.x0 && hit.x <= r.x1 && hit.z >= r.z0 && hit.z <= r.z1);
      return { block: b?.id ?? null, bank: bank >= 0 ? bank : null };
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      pkg.dispose();
      dieMat.dispose();
      art.dispose();
      probeGeo.dispose();
      ringGeo.dispose();
      probes.forEach((pr) => {
        (pr.beam.material as THREE.Material).dispose();
        (pr.halo.material as THREE.Material).dispose();
      });
      probeMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      envTex.dispose();
      pmrem.dispose();
      composer.dispose();
      bokeh.dispose?.();
      bloom.dispose();
      clampPass.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
