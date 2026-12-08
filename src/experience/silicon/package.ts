import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { blocks } from './floorplan';

/**
 * Everything around the die: the organic substrate it is bonded to, gold bond
 * wires, the stiffener ring, the nickel-plated lid with the laser-etched name,
 * the passives on the substrate and the board underneath.
 *
 * Units: the die is 20 × 20 with its top at y = 0.
 */

export const DIE_HALF = 10;
export const DIE_T = 0.5;
export const SUB_HALF = 22;
export const SUB_TOP = -DIE_T;
export const SUB_T = 1.2;
export const BOARD_Y = SUB_TOP - SUB_T - 0.45;
export const RING_IN = 14.2;
export const RING_OUT = 15.4;
export const RING_H = 1.15;
export const LID_HALF = 15.4;
export const LID_T = 0.85;
/** y of the lid's underside when it is seated on the ring. */
export const LID_SEAT = SUB_TOP + RING_H;

/** Die pads that carry a wire: centre of pad k along each edge. */
const PAD_PITCH = 0.8;
const PADS = Array.from({ length: 22 }, (_, k) => (k - 10.5) * PAD_PITCH);
const FINGER_NEAR = 11.5;
const FINGER_FAR = 12.4;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

/** Map substrate coordinates (x, z ∈ [-SUB_HALF, SUB_HALF]) to canvas pixels. */
const subPx = (v: number, size: number) => ((v + SUB_HALF) / (SUB_HALF * 2)) * size;

/** The ends of every bond wire, edge by edge. */
function wireEnds() {
  const out: { die: THREE.Vector3; finger: THREE.Vector3; side: number }[] = [];
  for (let side = 0; side < 4; side++) {
    PADS.forEach((a, k) => {
      const far = k % 2 === 0 ? FINGER_FAR : FINGER_NEAR;
      // spread the far ends a little so the fan is visible
      const b = a * (far / 9.75) * 0.98;
      const map = (along: number, edge: number, y: number) => {
        switch (side) {
          case 0: return new THREE.Vector3(edge, y, along);
          case 1: return new THREE.Vector3(-edge, y, -along);
          case 2: return new THREE.Vector3(-along, y, edge);
          default: return new THREE.Vector3(along, y, -edge);
        }
      };
      out.push({ die: map(a, 9.78, 0.005), finger: map(b, far, SUB_TOP + 0.005), side });
    });
  }
  return out;
}

function substrateTextures(size: number) {
  const [cc, c] = canvas(size, size);
  const [oc, o] = canvas(size, size); // G = roughness, B = metalness
  // solder mask
  c.fillStyle = '#10161c';
  c.fillRect(0, 0, size, size);
  o.fillStyle = 'rgb(0,150,0)';
  o.fillRect(0, 0, size, size);
  const rand = mulberry(7);
  // buried traces, faint under the mask
  c.strokeStyle = 'rgba(150,170,180,.06)';
  c.lineWidth = size / 900;
  for (let i = 0; i < 420; i++) {
    const ang = rand() * Math.PI * 2;
    const r0 = 13 + rand() * 2, r1 = 17 + rand() * 4.5;
    c.beginPath();
    c.moveTo(subPx(Math.cos(ang) * r0, size), subPx(Math.sin(ang) * r0, size));
    const mid = r0 + (r1 - r0) * 0.5;
    const snap = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
    c.lineTo(subPx(Math.cos(ang) * mid, size), subPx(Math.sin(ang) * mid, size));
    c.lineTo(subPx(Math.cos(snap) * r1, size), subPx(Math.sin(snap) * r1, size));
    c.stroke();
  }
  // bond fingers
  for (const w of wireEnds()) {
    const isX = w.side < 2;
    const fx = subPx(w.finger.x, size), fz = subPx(w.finger.z, size);
    const lw = (0.75 / (SUB_HALF * 2)) * size, ww = (0.26 / (SUB_HALF * 2)) * size;
    const [rw, rh] = isX ? [lw, ww] : [ww, lw];
    c.fillStyle = '#d8a54e';
    c.fillRect(fx - rw / 2, fz - rh / 2, rw, rh);
    o.fillStyle = 'rgb(0,60,255)';
    o.fillRect(fx - rw / 2, fz - rh / 2, rw, rh);
  }
  // ground ring under the stiffener, and a pin-1 triangle
  c.fillStyle = '#c99a48';
  const corner = subPx(-SUB_HALF + 1.2, size);
  c.beginPath();
  c.moveTo(corner, corner);
  c.lineTo(corner + size * 0.04, corner);
  c.lineTo(corner, corner + size * 0.04);
  c.fill();
  o.fillStyle = 'rgb(0,60,255)';
  o.beginPath();
  o.moveTo(corner, corner);
  o.lineTo(corner + size * 0.04, corner);
  o.lineTo(corner, corner + size * 0.04);
  o.fill();
  // silkscreen
  c.fillStyle = 'rgba(220,225,230,.55)';
  c.font = `600 ${size * 0.013}px ui-monospace, monospace`;
  c.textAlign = 'left';
  c.fillText('SD-1  REV A  ·  FC-BGA 1849', subPx(-20.5, size), subPx(21, size));
  c.textAlign = 'right';
  c.fillText('MADE BY HAND · RAICHUR', subPx(20.5, size), subPx(21, size));
  return { color: tex(cc), orm: tex(oc) };
}

function lidTextures(size: number, name: string, role: string) {
  const [cc, c] = canvas(size, size);
  const [rc, r] = canvas(size, size);
  c.fillStyle = '#d3d6da';
  c.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(0,56,0)';
  r.fillRect(0, 0, size, size);
  // fine brushing
  const rand = mulberry(3);
  for (let i = 0; i < 2600; i++) {
    const y = rand() * size, a = rand() * 0.05;
    c.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${a})`;
    c.fillRect(0, y, size, 1);
  }
  const etch = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    c.save();
    c.fillStyle = '#4d5158';
    c.strokeStyle = '#4d5158';
    draw(c);
    c.restore();
    r.save();
    r.fillStyle = 'rgb(0,225,0)';
    r.strokeStyle = 'rgb(0,225,0)';
    draw(r);
    r.restore();
  };
  const u = size / 100;
  etch((x) => {
    x.textBaseline = 'alphabetic';
    x.font = `700 ${u * 2.3}px ui-monospace, "SF Mono", Menlo, monospace`;
    x.fillText('SD-1', u * 9, u * 15);
    x.font = `600 ${u * 7.6}px Geist, "Helvetica Neue", Arial, sans-serif`;
    x.fillText(name.toUpperCase(), u * 9, u * 58);
    x.font = `500 ${u * 2.6}px ui-monospace, "SF Mono", Menlo, monospace`;
    x.fillText(role.toUpperCase(), u * 9.4, u * 65);
    x.fillText('BACKEND · MOBILE · AI · SECURITY', u * 9.4, u * 69.5);
    x.font = `500 ${u * 2}px ui-monospace, "SF Mono", Menlo, monospace`;
    x.fillText('IIIT RAICHUR  ·  2023 — 2027', u * 9.4, u * 85);
    x.fillText('L6UX · 0742 · e4', u * 9.4, u * 89);
    // pin-1 triangle
    x.beginPath();
    x.moveTo(u * 4, u * 4);
    x.lineTo(u * 8, u * 4);
    x.lineTo(u * 4, u * 8);
    x.fill();
    // a data-matrix-like code
    const dm = mulberry(42);
    const cell = u * 0.9, ox = u * 80, oy = u * 79;
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 12; j++) {
        const border = i === 0 || j === 11 || (j === 0 && i % 2 === 0) || (i === 11 && j % 2 === 1);
        if (border || dm() > 0.52) x.fillRect(ox + i * cell, oy + j * cell, cell, cell);
      }
    x.lineWidth = u * 0.25;
    x.strokeRect(u * 3, u * 3, u * 94, u * 94);
  });
  const color = tex(cc);
  const rough = tex(rc);
  return { color, rough };
}

/** The die-corner art: tiny drawings engineers hide on silicon. */
export function chipArtTexture(): THREE.CanvasTexture {
  const a = blocks.find((b) => b.kind === 'art')!.rect;
  const w = 1024, h = Math.round((w * (a.z1 - a.z0)) / (a.x1 - a.x0));
  const [cc, c] = canvas(w, h);
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#fff';
  c.strokeStyle = '#fff';
  const u = w / 100;
  // monogram
  c.font = `800 ${u * 30}px Geist, "Helvetica Neue", Arial, sans-serif`;
  c.textBaseline = 'top';
  c.fillText('SD', u * 7, u * 6);
  c.lineWidth = u * 1.1;
  c.strokeRect(u * 4, u * 4, u * 50, u * 34);
  // a rocket, because the startup is launching
  c.save();
  c.translate(u * 76, u * 22);
  c.rotate(-0.6);
  c.beginPath();
  c.moveTo(0, -u * 14);
  c.quadraticCurveTo(u * 6, -u * 6, u * 5, u * 8);
  c.lineTo(-u * 5, u * 8);
  c.quadraticCurveTo(-u * 6, -u * 6, 0, -u * 14);
  c.fill();
  c.beginPath();
  c.moveTo(-u * 5, u * 2); c.lineTo(-u * 10, u * 10); c.lineTo(-u * 5, u * 8); c.fill();
  c.beginPath();
  c.moveTo(u * 5, u * 2); c.lineTo(u * 10, u * 10); c.lineTo(u * 5, u * 8); c.fill();
  c.fillStyle = '#000';
  c.beginPath(); c.arc(0, -u * 3, u * 2.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fff';
  for (let i = 0; i < 3; i++) c.fillRect(-u * 3 + i * u * 2.4, u * 10, u * 1.2, u * (3 + i));
  c.restore();
  // trophy
  c.save();
  c.translate(u * 76, u * 56);
  c.beginPath();
  c.moveTo(-u * 8, -u * 9); c.lineTo(u * 8, -u * 9); c.quadraticCurveTo(u * 8, u * 3, 0, u * 4); c.quadraticCurveTo(-u * 8, u * 3, -u * 8, -u * 9);
  c.fill();
  c.lineWidth = u * 1.6;
  c.beginPath(); c.arc(-u * 8, -u * 4, u * 3.5, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
  c.beginPath(); c.arc(u * 8, -u * 4, u * 3.5, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
  c.fillRect(-u * 1.5, u * 4, u * 3, u * 4);
  c.fillRect(-u * 6, u * 8, u * 12, u * 2.4);
  c.restore();
  // text
  c.font = `600 ${u * 4.2}px ui-monospace, Menlo, monospace`;
  c.fillText('HELLO, WORLD', u * 6, u * 46);
  c.font = `500 ${u * 3.2}px ui-monospace, Menlo, monospace`;
  c.fillText('© 2026 S. DUBEY', u * 6, u * 54);
  c.fillText('IIIT RAICHUR', u * 6, u * 59);
  c.fillText('IF YOU CAN READ THIS,', u * 6, u * 70);
  c.fillText('WE SHOULD TALK.', u * 6, u * 75);
  // test structures
  for (let i = 0; i < 9; i++) c.fillRect(u * (6 + i * 5), u * 68 - u * 6, u * 2.2, u * 2.2);
  const t = new THREE.CanvasTexture(cc);
  t.flipY = false;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function boardTextures(size: number) {
  const [cc, c] = canvas(size, size);
  const [ec, e] = canvas(size, size);
  c.fillStyle = '#0a0f0d';
  c.fillRect(0, 0, size, size);
  e.fillStyle = '#000';
  e.fillRect(0, 0, size, size);
  const rand = mulberry(11);
  const half = 120; // board is 240 × 240
  const px = (v: number) => ((v + half) / (half * 2)) * size;
  // buses leaving the package on all four sides
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 46; i++) {
      const lane = (i - 23) * 0.62;
      const pts: [number, number][] = [];
      let along = SUB_HALF + 0.6, across = lane * 0.92;
      pts.push([along, across]);
      along += 3 + rand() * 4;
      pts.push([along, across]);
      const bend = (rand() - 0.5) * 14;
      along += Math.abs(bend);
      across += bend;
      pts.push([along, across]);
      along += 20 + rand() * 70;
      pts.push([along, across]);
      const toXY = ([a, b]: [number, number]): [number, number] => {
        switch (side) {
          case 0: return [a, b];
          case 1: return [-a, -b];
          case 2: return [-b, a];
          default: return [b, -a];
        }
      };
      const w = size / 1800;
      for (const [ctx, style, lw] of [
        [c, 'rgba(160,140,90,.38)', w],
        [e, i % 3 === 0 ? 'rgba(90,220,255,1)' : 'rgba(40,120,170,.7)', w * 0.8],
      ] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = lw;
        ctx.beginPath();
        pts.map(toXY).forEach(([x, z], k) => (k ? ctx.lineTo(px(x), px(z)) : ctx.moveTo(px(x), px(z))));
        ctx.stroke();
      }
      // vias at the ends
      const [vx, vz] = toXY(pts[pts.length - 1]);
      c.fillStyle = 'rgba(190,170,120,.5)';
      c.beginPath();
      c.arc(px(vx), px(vz), w * 2, 0, Math.PI * 2);
      c.fill();
    }
  }
  // package footprint outline
  c.strokeStyle = 'rgba(230,235,240,.25)';
  c.lineWidth = size / 1400;
  c.strokeRect(px(-SUB_HALF - 1.4), px(-SUB_HALF - 1.4), px(SUB_HALF + 1.4) - px(-SUB_HALF - 1.4), px(SUB_HALF + 1.4) - px(-SUB_HALF - 1.4));
  c.fillStyle = 'rgba(230,235,240,.4)';
  c.font = `600 ${size / 110}px ui-monospace, monospace`;
  c.fillText('U1', px(-SUB_HALF - 1.2), px(-SUB_HALF - 2.4));
  const color = tex(cc);
  const emissive = tex(ec);
  return { color, emissive };
}

export interface PackageParts {
  group: THREE.Group;
  lid: THREE.Group;
  boardMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function buildPackage(dieMaterial: THREE.Material, profile: { name: string; role: string }, hi: boolean): PackageParts {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  // die: procedural top, dark silicon sides
  const dieSide = keep(new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.45, metalness: 0.6 }));
  const die = new THREE.Mesh(keep(new THREE.BoxGeometry(DIE_HALF * 2, DIE_T, DIE_HALF * 2)), [dieSide, dieSide, dieMaterial, dieSide, dieSide, dieSide]);
  die.position.y = -DIE_T / 2;
  die.receiveShadow = true;
  die.castShadow = true;
  group.add(die);

  // substrate
  const subTex = substrateTextures(hi ? 4096 : 2048);
  keep(subTex.color);
  keep(subTex.orm);
  subTex.color.colorSpace = THREE.SRGBColorSpace;
  const subMat = keep(
    new THREE.MeshStandardMaterial({ map: subTex.color, roughnessMap: subTex.orm, metalnessMap: subTex.orm, roughness: 1, metalness: 1 }),
  );
  const subSide = keep(new THREE.MeshStandardMaterial({ color: 0x1a1d1c, roughness: 0.8 }));
  const subGeo = keep(new THREE.BoxGeometry(SUB_HALF * 2, SUB_T, SUB_HALF * 2));
  const sub = new THREE.Mesh(subGeo, [subSide, subSide, subMat, subSide, subSide, subSide]);
  sub.position.y = SUB_TOP - SUB_T / 2;
  sub.receiveShadow = true;
  group.add(sub);

  // underfill fillet around the die
  const fillet = new THREE.Mesh(
    keep(new THREE.BoxGeometry(DIE_HALF * 2 + 0.5, 0.16, DIE_HALF * 2 + 0.5)),
    keep(new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.25, metalness: 0.1 })),
  );
  fillet.position.y = SUB_TOP + 0.08;
  group.add(fillet);

  // bond wires
  const gold = keep(new THREE.MeshStandardMaterial({ color: 0xffc46b, roughness: 0.22, metalness: 1 }));
  const tubes: THREE.BufferGeometry[] = [];
  for (const { die: a, finger: b } of wireEnds()) {
    const out = b.clone().sub(a).setY(0).normalize();
    const p1 = a.clone().add(new THREE.Vector3(0, 0.95, 0)).addScaledVector(out, 0.05);
    const p2 = a.clone().lerp(b, 0.55).setY(0.85);
    const p3 = b.clone().add(new THREE.Vector3(0, 0.25, 0)).addScaledVector(out, -0.15);
    const curve = new THREE.CatmullRomCurve3([a, p1, p2, p3, b], false, 'centripetal');
    tubes.push(new THREE.TubeGeometry(curve, hi ? 28 : 16, 0.028, hi ? 6 : 4, false));
  }
  const wires = new THREE.Mesh(keep(mergeGeometries(tubes)), gold);
  tubes.forEach((t) => t.dispose());
  wires.castShadow = true;
  group.add(wires);

  // stiffener ring
  const ringMat = keep(new THREE.MeshStandardMaterial({ color: 0x8d9097, roughness: 0.38, metalness: 1 }));
  const bar = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, RING_H, d)), ringMat);
    m.position.set(x, SUB_TOP + RING_H / 2, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  const t = RING_OUT - RING_IN, mid = (RING_OUT + RING_IN) / 2;
  bar(RING_OUT * 2, t, 0, -mid);
  bar(RING_OUT * 2, t, 0, mid);
  bar(t, RING_IN * 2, -mid, 0);
  bar(t, RING_IN * 2, mid, 0);

  // passives on the substrate (decoupling capacitors)
  const capGeo = keep(new THREE.BoxGeometry(1.0, 0.5, 0.5));
  const capMat = keep(new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.55 }));
  const capEnd = keep(new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.25, metalness: 1 }));
  const endGeo = keep(new THREE.BoxGeometry(0.2, 0.52, 0.52));
  const caps: THREE.Matrix4[] = [];
  for (let side = 0; side < 4; side++)
    for (let i = 0; i < 9; i++) {
      const along = (i - 4) * 2.6, edge = 18.6 + (i % 2) * 1.2;
      const m = new THREE.Matrix4();
      const rot = side < 2 ? Math.PI / 2 : 0;
      const pos = side === 0 ? [edge, along] : side === 1 ? [-edge, along] : side === 2 ? [along, edge] : [along, -edge];
      m.compose(new THREE.Vector3(pos[0], SUB_TOP + 0.25, pos[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(1, 1, 1));
      caps.push(m);
    }
  const capBody = new THREE.InstancedMesh(capGeo, capMat, caps.length);
  const capEnds = new THREE.InstancedMesh(endGeo, capEnd, caps.length * 2);
  caps.forEach((m, i) => {
    capBody.setMatrixAt(i, m);
    for (const s of [-1, 1]) capEnds.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m.clone().multiply(new THREE.Matrix4().makeTranslation(s * 0.45, 0, 0)));
  });
  capBody.castShadow = capEnds.castShadow = true;
  group.add(capBody, capEnds);

  // solder balls under the substrate
  const ballGeo = keep(new THREE.SphereGeometry(0.32, hi ? 12 : 8, hi ? 8 : 6));
  const balls = new THREE.InstancedMesh(ballGeo, capEnd, 43 * 43);
  let n = 0;
  for (let i = 0; i < 43; i++)
    for (let j = 0; j < 43; j++) {
      const x = (i - 21) * 1, z = (j - 21) * 1;
      balls.setMatrixAt(n++, new THREE.Matrix4().makeTranslation(x, SUB_TOP - SUB_T - 0.2, z));
    }
  group.add(balls);

  // board
  const bt = boardTextures(hi ? 4096 : 2048);
  keep(bt.color);
  keep(bt.emissive);
  bt.color.colorSpace = bt.emissive.colorSpace = THREE.SRGBColorSpace;
  const boardMaterial = keep(
    new THREE.MeshStandardMaterial({ map: bt.color, emissiveMap: bt.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7, metalness: 0.2 }),
  );
  const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(240, 240)), boardMaterial);
  board.rotation.x = -Math.PI / 2;
  board.position.y = BOARD_Y;
  board.receiveShadow = true;
  group.add(board);

  // lid
  const lid = new THREE.Group();
  const lt = lidTextures(hi ? 2048 : 1024, profile.name, profile.role);
  keep(lt.color);
  keep(lt.rough);
  lt.color.colorSpace = THREE.SRGBColorSpace;
  const lidMat = keep(new THREE.MeshPhysicalMaterial({ color: 0xc4c7cc, metalness: 1, roughness: 0.3, anisotropy: 0.5 }));
  const lidTop = keep(
    new THREE.MeshPhysicalMaterial({ map: lt.color, roughnessMap: lt.rough, metalness: 1, roughness: 1, anisotropy: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4 }),
  );
  const body = new THREE.Mesh(keep(new RoundedBoxGeometry(LID_HALF * 2, LID_T, LID_HALF * 2, 4, 0.45)), lidMat);
  body.castShadow = body.receiveShadow = true;
  const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(LID_HALF * 2 - 0.9, LID_HALF * 2 - 0.9)), lidTop);
  face.rotation.x = -Math.PI / 2;
  face.position.y = LID_T / 2 + 0.002;
  face.receiveShadow = true;
  lid.add(body, face);
  // lid pivots about its own centre; the engine positions it
  group.add(lid);

  return {
    group,
    lid,
    boardMaterial,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      capBody.dispose();
      capEnds.dispose();
      balls.dispose();
    },
  };
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
