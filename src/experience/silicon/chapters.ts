/**
 * The journey, chapter by chapter. Both the page (text, navigation) and the
 * engine (camera, lid, focus) read from this list, so they cannot drift apart.
 */

export type Vec3 = readonly [number, number, number];

export interface Shot {
  pos: Vec3;
  target: Vec3;
  fov: number;
  /** Optical magnification shown in the HUD. */
  mag: number;
  /** Depth-of-field strength, 0–1. Macro shots get more. */
  dof: number;
  /** How high the camera arcs on the way *into* this shot. */
  arc?: number;
}

export interface Chapter {
  id: string;
  index: string;
  title: string;
  /** The chip-world name for this place. */
  place: string;
  shot: Shot;
}

export const chapters: Chapter[] = [
  { id: 'hero', index: '00', title: 'Hello', place: 'Package', shot: { pos: [30, 40, 44], target: [2, 0, 2], fov: 30, mag: 1, dof: 0.3 } },
  { id: 'about', index: '01', title: 'About', place: 'Decap', shot: { pos: [16.5, 21, 18.5], target: [1.2, 0, 0.2], fov: 32, mag: 2.4, dof: 0.4, arc: 2 } },
  { id: 'startup', index: '02', title: 'Startup & product', place: 'Core 0 · I/O 0', shot: { pos: [-1.4, 5.6, 2.4], target: [-2.6, 0, -6.4], fov: 38, mag: 12, dof: 0.75, arc: 3 } },
  { id: 'experience', index: '03', title: 'Experience', place: 'System bus', shot: { pos: [-12.6, 1.35, 0.4], target: [4, 0, -1.4], fov: 40, mag: 18, dof: 0.8, arc: 1.5 } },
  { id: 'projects', index: '04', title: 'Projects', place: 'Floorplan', shot: { pos: [2.5, 19.5, 15.5], target: [0, 0, -0.8], fov: 34, mag: 3, dof: 0.3, arc: 4 } },
  { id: 'skills', index: '05', title: 'Skills', place: 'L2 cache', shot: { pos: [5.7, 6.2, 14.6], target: [5.7, 0, 4.9], fov: 34, mag: 10, dof: 0.6, arc: 2 } },
  { id: 'achievements', index: '06', title: 'Achievements', place: 'Die corner', shot: { pos: [-6.9, 4.2, 11.6], target: [-6.9, 0, 7.4], fov: 30, mag: 14, dof: 0.7, arc: 2 } },
  { id: 'contact', index: '07', title: 'Contact', place: 'I/O pins', shot: { pos: [-29, 19, 31], target: [0, -1, 0], fov: 32, mag: 0.8, dof: 0.25, arc: 6 } },
];

/** Where the lid is for a given journey position: on the chip for the first and last chapter. */
export function lidLift(p: number): number {
  const last = chapters.length - 1;
  if (p <= 1) return Math.max(0, p);
  if (p >= last - 1) return Math.max(0, last - p);
  return 1;
}
