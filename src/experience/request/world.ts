/**
 * One Request: the layout of the world and the journey through it.
 *
 * A tap on a phone becomes a request. It travels to the servers I run, along a
 * route past every team I have worked with, through a data centre where each
 * rack is a project, down the stack of skills it is built on, and comes back to
 * the phone as a response. The page (text, navigation) and the engine (camera,
 * objects) both read this file, so they cannot drift apart.
 *
 * World units are roughly centimetres at the phone and get looser further out.
 */

export type Vec3 = readonly [number, number, number];

export interface Shot {
  pos: Vec3;
  target: Vec3;
  fov: number;
  /** Depth-of-field strength, 0–1. */
  dof: number;
  /** How high the camera arcs on the way *into* this shot. */
  arc?: number;
  /**
   * Where the subject sits on a wide screen, as a fraction of the screen
   * (x: + moves it right, y: + moves it up), leaving room for that chapter's text.
   */
  frame?: readonly [number, number];
}

export interface Chapter {
  id: string;
  index: string;
  title: string;
  /** Where the request is, in the request's own terms. */
  route: string;
  place: string;
  shot: Shot;
}

// ── stations ──
export const PHONE: Vec3 = [0, 0, 0];
export const PHONE_W = 7.4;
export const PHONE_H = 15.2;
export const PHONE_D = 0.78;
/** The "Send request" button on the phone screen, in phone-local units. */
export const TAP_LOCAL: Vec3 = [0, -5.1, PHONE_D / 2 + 0.02];

export const SERVERS = {
  creditouch: [48, 12.5, -28] as Vec3,
  gstverify: [48, 6.5, -28] as Vec3,
};
export const SERVER_W = 18;
export const SERVER_H = 3.4;
export const SERVER_D = 13;
/** Reminder channels fanning out from the CrediTouch server. */
export const CHANNELS = ['Email', 'WhatsApp', 'SMS', 'Call'] as const;
export const channelPos = (i: number): Vec3 => [41 + i * 7.5, 23.5, -36];

/**
 * Experience: what I built at each job, standing on a timeline in the order it
 * happened. Keys are experience ids; screens are drawn in textures.ts.
 */
export type DeviceKind = 'phone' | 'phones' | 'tablet' | 'laptop';
export const RAIL_TOP = -3;
export const RAIL = { x0: 70, x1: 150, z: -26 };
export const DEVICES: { id: string; kind: DeviceKind; pos: Vec3 }[] = [
  { id: 'ridobiko', kind: 'phone', pos: [82, RAIL_TOP + 7.7, -26] },
  { id: 'kartavya', kind: 'phones', pos: [100, RAIL_TOP + 7.7, -26] },
  { id: 'copious', kind: 'tablet', pos: [119, RAIL_TOP + 5.6, -26] },
  { id: 'creditouch', kind: 'laptop', pos: [138, RAIL_TOP, -26] },
];

export const RACK_W = 7;
export const RACK_H = 22;
export const RACK_D = 9;
export const RACK_Y = -12;
/** One rack per flagship project, in display order. */
export const RACK_SLUGS = ['creditouch', 'gstverify', 'tripple-double', 'cvmorph', 'codeguardian', 'codescrybe'];
export const rackPos = (i: number): Vec3 => [146 + i * 9.5, RACK_Y + RACK_H / 2, -6];

export const STACK: Vec3 = [118, -10, 46];
export const LAYER_GAP = 3.3;
export const LAYER_W = 26;
export const LAYER_D = 17;
export const layerPos = (i: number): Vec3 => [STACK[0], STACK[1] + i * LAYER_GAP, STACK[2]];

export const FLOOR_Y = -12;

/** The request's route, as control points of one closed curve. */
export const PATH: Vec3[] = [
  [0, -5.1, 0.6],
  [2, -8.6, 3],
  [12, -7, 2],
  [22, 10, -10],
  [34, 13, -18],
  [48, 12.5, -20.6],
  [58, 9, -20],
  [66, 3, -19.5],
  [76, -2.2, -21.2],
  [100, -2.2, -21.2],
  [119, -2.2, -21.2],
  [138, -2.2, -21.2],
  [149, 2, -12],
  [152, 4, 1],
  [170, 4, 0.5],
  [194, 4, 2],
  [200, 4, 20],
  [176, 8, 40],
  [146, 6, 52],
  [130, 3, 54],
  [106, 3, 48],
  [80, 5, 40],
  [50, 6, 34],
  [24, 2, 20],
  [10, -7, 8],
  [3, -9, 3],
];

/** Where the request is in each chapter, as an index into PATH. */
export const CHAPTER_POINT = [0, 1, 5, 9, 14, 19, 22, 25];

export const chapters: Chapter[] = [
  { id: 'hello', index: '00', title: 'Hello', route: 'GET /', place: 'Your phone', shot: { pos: [-1.5, 1, 41], target: [0, 0.2, 0], fov: 30, dof: 0.3, frame: [0, 0] } },
  { id: 'about', index: '01', title: 'About', route: 'GET /about', place: 'The tap', shot: { pos: [4, -1.5, 33], target: [0.5, -0.5, 0], fov: 34, dof: 0.55, arc: 1, frame: [-0.24, 0] } },
  { id: 'startup', index: '02', title: 'Startup & product', route: 'POST /startup', place: 'My servers', shot: { pos: [48, 22, 34], target: [48, 11, -29], fov: 38, dof: 0.4, arc: 10, frame: [-0.01, -0.06] } },
  { id: 'experience', index: '03', title: 'Experience', route: 'GET /experience', place: 'What I shipped, in order', shot: { pos: [110, 9, 42], target: [110, 1.5, -26], fov: 40, dof: 0.35, arc: 6, frame: [0, 0.17] } },
  { id: 'projects', index: '04', title: 'Projects', route: 'GET /projects', place: 'The data centre', shot: { pos: [158, 18, 70], target: [171, 4, -6], fov: 36, dof: 0.35, arc: 12, frame: [-0.17, 0.02] } },
  { id: 'skills', index: '05', title: 'Skills', route: 'GET /skills', place: 'The stack', shot: { pos: [118, 26, 146], target: [118, 1, 46], fov: 34, dof: 0.35, arc: 8, frame: [0, 0.02] } },
  { id: 'achievements', index: '06', title: 'Achievements', route: '200 OK', place: 'The response', shot: { pos: [64, 10, 50], target: [18, 0, 14], fov: 34, dof: 0.4, arc: 6, frame: [0.2, 0] } },
  { id: 'contact', index: '07', title: 'Contact', route: '200 OK · delivered', place: 'Back on your phone', shot: { pos: [6, 1.5, 38], target: [0.5, 0, 0], fov: 30, dof: 0.3, arc: 8, frame: [-0.22, 0] } },
];

// ── anchors the page draws leader lines to ──
export const anchors = {
  server: (slug: keyof typeof SERVERS): Vec3 => {
    const [x, y, z] = SERVERS[slug];
    return [x - SERVER_W * 0.2, y, z + SERVER_D / 2];
  },
  device: (id: string): Vec3 => {
    const d = DEVICES.find((x) => x.id === id);
    if (!d) return [0, 0, 0];
    // the date mark on the front of the rail, under the device
    return [d.pos[0], RAIL_TOP - 0.6, RAIL.z + 4.05];
  },
  rack: (slug: string): Vec3 => {
    const i = RACK_SLUGS.indexOf(slug);
    const [x, y, z] = rackPos(Math.max(0, i));
    return [x, y + 2, z + RACK_D / 2];
  },
  layer: (i: number): Vec3 => {
    const [x, y, z] = layerPos(i);
    return [x - LAYER_W / 2 + 1, y, z + LAYER_D / 2];
  },
  response: (): Vec3 => [50, 6, 34],
};
