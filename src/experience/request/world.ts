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
export const channelPos = (i: number): Vec3 => [64 + i * 1.2, 22 - i * 4.4, -38 + i * 2.5];

/** Network stops, oldest on the right as the request moves on. Keys are experience ids. */
export const NODES: { id: string; pos: Vec3 }[] = [
  { id: 'creditouch', pos: [76, 6, -26] },
  { id: 'copious', pos: [92, 6, -26] },
  { id: 'kartavya', pos: [108, 6, -26] },
  { id: 'ridobiko', pos: [124, 6, -26] },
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
  [58, 9, -22],
  [66, 6, -26],
  [76, 6, -26],
  [92, 6, -26],
  [108, 6, -26],
  [124, 6, -26],
  [136, 4, -14],
  [146, 4, 0.5],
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
export const CHAPTER_POINT = [0, 1, 5, 10, 14, 19, 22, 25];

export const chapters: Chapter[] = [
  { id: 'hello', index: '00', title: 'Hello', route: 'GET /', place: 'Your phone', shot: { pos: [-3.5, 1.5, 34], target: [0.5, 0, 0], fov: 30, dof: 0.35 } },
  { id: 'about', index: '01', title: 'About', route: 'GET /about', place: 'The tap', shot: { pos: [3.5, -3.5, 25], target: [-3.6, -1.2, 0], fov: 38, dof: 0.6, arc: 1 } },
  { id: 'startup', index: '02', title: 'Startup & product', route: 'POST /startup', place: 'My servers', shot: { pos: [30, 22, 6], target: [52, 9, -30], fov: 36, dof: 0.45, arc: 10 } },
  { id: 'experience', index: '03', title: 'Experience', route: 'GET /experience', place: 'The route', shot: { pos: [60, 10, -8], target: [104, 6, -27], fov: 40, dof: 0.55, arc: 6 } },
  { id: 'projects', index: '04', title: 'Projects', route: 'GET /projects', place: 'The data centre', shot: { pos: [154, 14, 38], target: [166, 1, -8], fov: 38, dof: 0.35, arc: 12 } },
  { id: 'skills', index: '05', title: 'Skills', route: 'GET /skills', place: 'The stack', shot: { pos: [96, 18, 84], target: [120, 0, 46], fov: 36, dof: 0.4, arc: 8 } },
  { id: 'achievements', index: '06', title: 'Achievements', route: '200 OK', place: 'The response', shot: { pos: [64, 10, 50], target: [18, 0, 14], fov: 34, dof: 0.4, arc: 6 } },
  { id: 'contact', index: '07', title: 'Contact', route: '200 OK · delivered', place: 'Back on your phone', shot: { pos: [7, 1.5, 37], target: [0.5, 0, 0], fov: 30, dof: 0.3, arc: 8 } },
];

// ── anchors the page draws leader lines to ──
export const anchors = {
  server: (slug: keyof typeof SERVERS): Vec3 => {
    const [x, y, z] = SERVERS[slug];
    return [x - SERVER_W * 0.2, y, z + SERVER_D / 2];
  },
  node: (id: string): Vec3 => {
    const n = NODES.find((x) => x.id === id);
    return n ? [n.pos[0], n.pos[1] + 1.4, n.pos[2] + 2.6] : [0, 0, 0];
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
