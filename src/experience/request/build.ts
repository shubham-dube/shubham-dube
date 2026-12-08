import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  CHANNELS,
  channelPos,
  FLOOR_Y,
  LAYER_D,
  LAYER_W,
  layerPos,
  DEVICES,
  PATH,
  RAIL,
  RAIL_TOP,
  PHONE,
  PHONE_D,
  PHONE_H,
  PHONE_W,
  RACK_D,
  RACK_H,
  RACK_SLUGS,
  RACK_W,
  rackPos,
  SERVER_D,
  SERVER_H,
  SERVER_W,
  SERVERS,
  TAP_LOCAL,
} from './world';
import * as T from './textures';
import * as S from './screens';

/**
 * Builds the world: the phone, the servers, the route, the data centre, the
 * stack and the wire that joins them. Returns the parts the engine animates.
 */

export interface Pickable {
  kind: 'project' | 'skill' | 'device';
  id: string;
  index: number;
}

export interface World {
  group: THREE.Group;
  phone: THREE.Group;
  screen: THREE.MeshBasicMaterial;
  screens: { home: THREE.Texture; response: THREE.Texture };
  /** The canvas behind the home screen, redrawn once the portrait loads. */
  homeCanvas: HTMLCanvasElement;
  tapRing: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  wire: THREE.MeshBasicMaterial;
  servers: { slug: string; group: THREE.Group; glow: THREE.MeshStandardMaterial }[];
  channelBeams: { curve: THREE.CatmullRomCurve3; dot: THREE.Mesh; mat: THREE.MeshBasicMaterial }[];
  devices: { id: string; group: THREE.Group; base: THREE.Vector3; screens: THREE.MeshBasicMaterial[]; halo: THREE.MeshBasicMaterial }[];
  racks: { slug: string; group: THREE.Group; door: THREE.MeshStandardMaterial; strip: THREE.MeshBasicMaterial; base: THREE.Vector3 }[];
  layers: { group: THREE.Group; edge: THREE.LineBasicMaterial; slab: THREE.MeshPhysicalMaterial; base: THREE.Vector3 }[];
  pickables: THREE.Object3D[];
  dispose: () => void;
}

export function buildWorld(c: T.WorldContent, hi: boolean): World {
  const group = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <X extends { dispose: () => void }>(x: X) => (trash.push(x), x);
  const pickables: THREE.Object3D[] = [];

  // ── floor ──
  const floor = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1400, 1400)),
    keep(new THREE.MeshStandardMaterial({ map: keep(T.floorGrid()), roughness: 0.5, metalness: 0.35, color: 0xffffff })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(100, FLOOR_Y, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // ── the phone ──
  const phone = new THREE.Group();
  phone.position.set(...PHONE);
  const shape = roundedRect(PHONE_W, PHONE_H, 1.15);
  const bodyGeo = keep(
    new THREE.ExtrudeGeometry(shape, { depth: PHONE_D - 0.24, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: hi ? 6 : 3, curveSegments: hi ? 24 : 12 }),
  );
  bodyGeo.translate(0, 0, -(PHONE_D - 0.24) / 2);
  const titanium = keep(new THREE.MeshPhysicalMaterial({ color: 0x3a3d42, metalness: 1, roughness: 0.32, clearcoat: 0.3, clearcoatRoughness: 0.3 }));
  const body = new THREE.Mesh(bodyGeo, titanium);
  body.castShadow = true;
  phone.add(body);
  // screen and glass
  const screenGeo = keep(shapeGeo(roundedRect(PHONE_W - 0.34, PHONE_H - 0.34, 0.98), PHONE_W - 0.34, PHONE_H - 0.34));
  const homeT = T.phoneHome(c);
  const home = keep(homeT.texture);
  const response = keep(T.phoneResponse(c));
  const screen = keep(new THREE.MeshBasicMaterial({ map: home, color: 0xdddddd }));
  const scr = new THREE.Mesh(screenGeo, screen);
  scr.position.z = PHONE_D / 2 + 0.005;
  phone.add(scr);
  const glass = new THREE.Mesh(
    screenGeo,
    keep(new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.18, clearcoat: 1, envMapIntensity: 1.6 })),
  );
  glass.position.z = PHONE_D / 2 + 0.012;
  phone.add(glass);
  // camera bump on the back
  const bump = new THREE.Mesh(keep(new RoundedBoxGeometry(3.1, 3.1, 0.22, 3, 0.1)), titanium);
  bump.position.set(-PHONE_W / 2 + 2.05, PHONE_H / 2 - 2.05, -PHONE_D / 2 - 0.1);
  phone.add(bump);
  const lensGeo = keep(new THREE.CylinderGeometry(0.56, 0.6, 0.2, 32));
  const lensMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x050608, metalness: 0.2, roughness: 0.05, clearcoat: 1, iridescence: 0.6 }));
  for (const [lx, ly] of [[-0.68, 0.68], [0.68, 0], [-0.68, -0.68]]) {
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(bump.position.x + lx, bump.position.y + ly, -PHONE_D / 2 - 0.26);
    phone.add(lens);
  }
  // side buttons
  const btnGeo = keep(new THREE.BoxGeometry(0.12, 1, 0.3));
  for (const [bx, by, h] of [[PHONE_W / 2 + 0.06, 3, 2.2], [-PHONE_W / 2 - 0.06, 3.6, 1], [-PHONE_W / 2 - 0.06, 2.1, 1]]) {
    const b = new THREE.Mesh(btnGeo, titanium);
    b.scale.y = h;
    b.position.set(bx, by, 0);
    phone.add(b);
  }
  // the tap
  const tapRing = new THREE.Mesh(
    keep(new THREE.RingGeometry(0.7, 0.86, 48)),
    keep(new THREE.MeshBasicMaterial({ color: 0x9becff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })),
  );
  tapRing.position.set(...TAP_LOCAL);
  tapRing.position.z += 0.02;
  phone.add(tapRing);
  group.add(phone);

  // ── the wire the request travels ──
  const curve = new THREE.CatmullRomCurve3(PATH.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.3);
  const wire = keep(new THREE.MeshBasicMaterial({ color: 0x2f7f95, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  group.add(new THREE.Mesh(keep(new THREE.TubeGeometry(curve, hi ? 900 : 500, 0.05, 6, true)), wire));

  const metal = keep(new THREE.MeshStandardMaterial({ color: 0x24282e, metalness: 0.85, roughness: 0.38 }));

  // ── servers ──
  const servers = (['creditouch', 'gstverify'] as const).map((slug, i) => {
    const g = new THREE.Group();
    g.position.set(...SERVERS[slug]);
    const box = new THREE.Mesh(keep(new RoundedBoxGeometry(SERVER_W, SERVER_H, SERVER_D, 2, 0.12)), metal);
    box.castShadow = box.receiveShadow = true;
    const bz = T.serverBezel(c.servers[slug], i * 3 + 1);
    keep(bz.color);
    keep(bz.emissive);
    const glow = keep(new THREE.MeshStandardMaterial({ map: bz.color, emissiveMap: bz.emissive, emissive: 0xffffff, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.45 }));
    const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(SERVER_W - 0.1, SERVER_H - 0.1)), glow);
    face.position.z = SERVER_D / 2 + 0.01;
    g.add(box, face);
    g.userData.pick = { kind: 'project', id: slug, index: i } satisfies Pickable;
    box.userData.pick = face.userData.pick = g.userData.pick;
    pickables.push(box, face);
    group.add(g);
    return { slug, group: g, glow };
  });
  // reminder channels fanning out of CrediTouch
  const channelBeams = CHANNELS.map((name, i) => {
    const from = new THREE.Vector3(...SERVERS.creditouch).add(new THREE.Vector3(SERVER_W / 2, 0, 0));
    const to = new THREE.Vector3(...channelPos(i));
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 3, 4));
    const bc = new THREE.CatmullRomCurve3([from, mid, to]);
    const mat = keep(new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    group.add(new THREE.Mesh(keep(new THREE.TubeGeometry(bc, 40, 0.035, 5, false)), mat));
    const tileMat = keep(new THREE.MeshBasicMaterial({ map: keep(T.channelTile(name)), transparent: true, color: 0xcccccc }));
    const tile = new THREE.Mesh(keep(new THREE.PlaneGeometry(4, 4)), tileMat);
    tile.position.copy(to);
    tile.rotation.y = -0.35;
    group.add(tile);
    const dot = new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 12, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xc8f6ff })));
    group.add(dot);
    return { curve: bc, dot, mat };
  });

  // ── experience: what I shipped at each job, on a dated rail ──
  const railLen = RAIL.x1 - RAIL.x0, railH = 3, railD = 8;
  const plinth = new THREE.Mesh(keep(new RoundedBoxGeometry(railLen, railH, railD, 2, 0.2)), metal);
  plinth.position.set((RAIL.x0 + RAIL.x1) / 2, RAIL_TOP - railH / 2, RAIL.z);
  plinth.receiveShadow = true;
  group.add(plinth);
  const strip = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(railLen - 0.6, railH - 0.4)),
    keep(
      new THREE.MeshBasicMaterial({
        map: keep(S.railStrip(DEVICES.map((d) => {
          const n = c.nodes.find((x) => x.id === d.id);
          return { x: d.pos[0], title: n?.org ?? d.id, sub: n?.years ?? '' };
        }), RAIL.x0, RAIL.x1, (railLen - 0.6) / (railH - 0.4))),
        color: 0xbbbbbb,
      }),
    ),
  );
  strip.position.set(plinth.position.x, plinth.position.y, RAIL.z + railD / 2 + 0.02);
  group.add(strip);

  const screenFor: Record<string, () => THREE.Texture[]> = {
    ridobiko: () => [S.kycScreen()],
    kartavya: () => [S.assetsScreen(), S.payrollScreen(), S.chatScreen()],
    copious: () => [S.scoringScreen()],
    creditouch: () => [S.dashboardScreen()],
  };
  const puckGeo = keep(new THREE.CylinderGeometry(4.6, 4.8, 0.3, 48));
  const haloGeo = keep(new THREE.RingGeometry(5, 5.3, 64));
  const devices = DEVICES.map((d) => {
    const g = new THREE.Group();
    const base = new THREE.Vector3(...d.pos);
    g.position.copy(base);
    const maps = screenFor[d.id]().map((t) => keep(t));
    const screens: THREE.MeshBasicMaterial[] = [];
    const addHandheld = (w: number, h: number, r: number, map: THREE.Texture, at: THREE.Vector3, ry: number) => {
      const hh = handheld(w, h, 0.7, r, map, titanium, hi, keep);
      hh.group.position.copy(at);
      hh.group.rotation.set(-0.1, ry, 0);
      hh.group.traverse((o) => ((o as THREE.Mesh).isMesh && ((o.castShadow = true), (o.userData.pick = { kind: 'device', id: d.id, index: 0 }), pickables.push(o))));
      screens.push(hh.screen);
      g.add(hh.group);
    };
    if (d.kind === 'phone') addHandheld(PHONE_W, PHONE_H, 1.15, maps[0], new THREE.Vector3(), 0);
    if (d.kind === 'phones') {
      const s = 0.92;
      [[-5.4, -1.4, 0.34], [0, 0.4, 0], [5.4, -1.4, -0.34]].forEach(([x, z, ry], i) =>
        addHandheld(PHONE_W * s, PHONE_H * s, 1.05, maps[i], new THREE.Vector3(x, -(PHONE_H * (1 - s)) / 2, z), ry),
      );
    }
    if (d.kind === 'tablet') addHandheld(15, 10.4, 0.9, maps[0], new THREE.Vector3(), 0);
    if (d.kind === 'laptop') {
      const lw = 16, ld = 10.6, lh = 10.2;
      const deck = new THREE.Mesh(keep(new RoundedBoxGeometry(lw, 0.55, ld, 2, 0.2)), titanium);
      deck.position.set(0, 0.6, 0);
      const keys = new THREE.Mesh(keep(new THREE.PlaneGeometry(lw - 2.4, ld * 0.42)), keep(new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.8 })));
      keys.rotation.x = -Math.PI / 2;
      keys.position.set(0, 0.89, -0.9);
      const pad = new THREE.Mesh(keep(new THREE.PlaneGeometry(5.2, 3)), keep(new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.7, roughness: 0.3 })));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.885, 3);
      const hinge = new THREE.Group();
      hinge.position.set(0, 0.9, -ld / 2 + 0.1);
      hinge.rotation.x = -0.22;
      const lid = new THREE.Mesh(keep(new RoundedBoxGeometry(lw, lh, 0.36, 2, 0.16)), titanium);
      lid.position.set(0, lh / 2, -0.18);
      const scr = keep(new THREE.MeshBasicMaterial({ map: maps[0], color: 0x9a9a9a }));
      const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(lw - 0.8, lh - 0.9)), scr);
      face.position.set(0, lh / 2 + 0.15, 0.005);
      hinge.add(lid, face);
      g.add(deck, keys, pad, hinge);
      screens.push(scr);
      for (const m of [deck, lid, face, keys, pad]) {
        m.castShadow = true;
        m.userData.pick = { kind: 'device', id: d.id, index: 0 };
        pickables.push(m);
      }
    }
    // the puck it stands on, and a halo that lights when it is in focus
    const puck = new THREE.Mesh(puckGeo, metal);
    puck.position.set(d.pos[0], RAIL_TOP + 0.15, RAIL.z);
    group.add(puck);
    const haloMat = keep(new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(d.pos[0], RAIL_TOP + 0.32, RAIL.z);
    group.add(halo);
    group.add(g);
    return { id: d.id, group: g, base, screens, halo: haloMat };
  });

  // ── the data centre ──
  const rackGeo = keep(new THREE.BoxGeometry(RACK_W, RACK_H, RACK_D));
  const doorGeo = keep(new THREE.PlaneGeometry(RACK_W - 0.3, RACK_H - 0.3));
  const racks = RACK_SLUGS.map((slug, i) => {
    const info = c.racks.find((r) => r.slug === slug) ?? { name: slug, tagline: '', status: '' };
    const g = new THREE.Group();
    const base = new THREE.Vector3(...rackPos(i));
    g.position.copy(base);
    const box = new THREE.Mesh(rackGeo, metal);
    box.castShadow = box.receiveShadow = true;
    const d = T.rackDoor(i + 3);
    keep(d.color);
    keep(d.emissive);
    const door = keep(new THREE.MeshStandardMaterial({ map: d.color, emissiveMap: d.emissive, emissive: 0xffffff, emissiveIntensity: 1, metalness: 0.7, roughness: 0.4 }));
    const front = new THREE.Mesh(doorGeo, door);
    front.position.z = RACK_D / 2 + 0.01;
    const plate = new THREE.Mesh(keep(new THREE.PlaneGeometry(7.6, 2.97)), keep(new THREE.MeshBasicMaterial({ map: keep(T.rackPlate(info, i)), transparent: true })));
    plate.position.set(0, RACK_H / 2 + 2.2, RACK_D / 2 - 0.5);
    const strip = keep(new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.25 }));
    const lightBar = new THREE.Mesh(keep(new THREE.BoxGeometry(RACK_W, 0.12, 0.12)), strip);
    lightBar.position.set(0, RACK_H / 2 - 0.1, RACK_D / 2 + 0.08);
    g.add(box, front, plate, lightBar);
    const pick: Pickable = { kind: 'project', id: slug, index: i };
    box.userData.pick = front.userData.pick = plate.userData.pick = pick;
    pickables.push(box, front, plate);
    group.add(g);
    return { slug, group: g, door, strip, base };
  });
  // rows of other racks behind, for scale
  const fill = rackDoor(99);
  keep(fill.color);
  keep(fill.emissive);
  const fillDoor = keep(new THREE.MeshStandardMaterial({ map: fill.color, emissiveMap: fill.emissive, emissive: 0xffffff, emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.4 }));
  const rows = hi ? 3 : 2, perRow = 10;
  const backBodies = new THREE.InstancedMesh(rackGeo, metal, rows * perRow);
  const backDoors = new THREE.InstancedMesh(doorGeo, fillDoor, rows * perRow);
  let k = 0;
  for (let r = 0; r < rows; r++)
    for (let j = 0; j < perRow; j++) {
      const p = new THREE.Vector3(160 + j * 9.5, -1, -30 - r * 18);
      backBodies.setMatrixAt(k, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
      backDoors.setMatrixAt(k, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z + RACK_D / 2 + 0.01));
      k++;
    }
  group.add(backBodies, backDoors);

  // ── the stack ──
  const slabGeo = keep(new RoundedBoxGeometry(LAYER_W, 0.9, LAYER_D, 2, 0.3));
  const edgeGeo = keep(new THREE.EdgesGeometry(new THREE.BoxGeometry(LAYER_W, 0.9, LAYER_D)));
  const layers = c.layers.map((l, i) => {
    const g = new THREE.Group();
    const base = new THREE.Vector3(...layerPos(i));
    g.position.copy(base);
    const slab = keep(
      new THREE.MeshPhysicalMaterial({ color: 0x0f2530, metalness: 0.1, roughness: 0.18, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 1.2 }),
    );
    const m = new THREE.Mesh(slabGeo, slab);
    const edge = keep(new THREE.LineBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.35 }));
    const e = new THREE.LineSegments(edgeGeo, edge);
    const label = new THREE.Mesh(keep(new THREE.PlaneGeometry(16, 2)), keep(new THREE.MeshBasicMaterial({ map: keep(T.layerPlate(l, i)), transparent: true })));
    label.position.set(-LAYER_W / 2 + 8.4, 0, LAYER_D / 2 + 0.02);
    label.scale.setScalar(0.85);
    g.add(m, e, label);
    const pick: Pickable = { kind: 'skill', id: String(i), index: i };
    m.userData.pick = label.userData.pick = pick;
    pickables.push(m, label);
    group.add(g);
    return { group: g, edge, slab, base };
  });

  return {
    group,
    phone,
    screen,
    screens: { home, response },
    homeCanvas: homeT.canvas,
    tapRing,
    curve,
    wire,
    servers,
    channelBeams,
    devices,
    racks,
    layers,
    pickables,
    dispose: () => {
      trash.forEach((t) => t.dispose());
      backBodies.dispose();
      backDoors.dispose();
    },
  };
}

function rackDoor(seed: number) {
  return T.rackDoor(seed);
}

/** A phone or tablet: a rounded titanium slab with a screen and glass on the front. */
function handheld(
  w: number,
  h: number,
  d: number,
  r: number,
  map: THREE.Texture,
  titanium: THREE.Material,
  hi: boolean,
  keep: <X extends { dispose: () => void }>(x: X) => X,
) {
  const g = new THREE.Group();
  const geo = keep(
    new THREE.ExtrudeGeometry(roundedRect(w, h, r), { depth: d - 0.2, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: hi ? 4 : 2, curveSegments: hi ? 16 : 8 }),
  );
  geo.translate(0, 0, -(d - 0.2) / 2);
  const body = new THREE.Mesh(geo, titanium);
  const sGeo = keep(shapeGeo(roundedRect(w - 0.3, h - 0.3, Math.max(0.1, r - 0.15)), w - 0.3, h - 0.3));
  const screen = keep(new THREE.MeshBasicMaterial({ map, color: 0x9a9a9a }));
  const s = new THREE.Mesh(sGeo, screen);
  s.position.z = d / 2 + 0.005;
  g.add(body, s);
  return { group: g, screen };
}

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A flat shape with UVs that span 0–1 over its bounds, so a screen texture fills it. */
function shapeGeo(shape: THREE.Shape, w: number, h: number) {
  const g = new THREE.ShapeGeometry(shape, 24);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return g;
}
