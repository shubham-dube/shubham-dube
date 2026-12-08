/**
 * The SD-1 die floorplan. The die is 20 × 20 world units, centred on the origin,
 * with its top surface at y = 0. x runs left → right, z runs back → front.
 *
 * Every block maps to something real in the portfolio content, so the chip is a
 * diagram of the career rather than decoration.
 */

export type BlockKind = 'logic' | 'core' | 'io' | 'dsp' | 'bus' | 'sram' | 'art' | 'secure';

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Block {
  id: string;
  kind: BlockKind;
  rect: Rect;
  /** Project slug this block stands for, if any. */
  project?: string;
  /** Silicon-style designator shown next to the block. */
  label: string;
}

/** Shader block kinds, in the order die-material.ts expects. */
export const KIND_INDEX: Record<BlockKind, number> = {
  logic: 0,
  core: 1,
  io: 2,
  dsp: 3,
  bus: 4,
  sram: 5,
  art: 6,
  secure: 7,
};

export const blocks: Block[] = [
  { id: 'creditouch', kind: 'core', project: 'creditouch', label: 'CORE 0', rect: { x0: -9.4, z0: -9.4, x1: -1.4, z1: -2.6 } },
  { id: 'gstverify', kind: 'io', project: 'gstverify', label: 'I/O 0', rect: { x0: -0.8, z0: -9.4, x1: 9.4, z1: -6.4 } },
  { id: 'tripple-double', kind: 'dsp', project: 'tripple-double', label: 'DSP 0', rect: { x0: -0.8, z0: -5.8, x1: 4.2, z1: -2.6 } },
  { id: 'cvmorph', kind: 'logic', project: 'cvmorph', label: 'NPU 0', rect: { x0: 4.8, z0: -5.8, x1: 9.4, z1: -2.6 } },
  { id: 'bus', kind: 'bus', label: 'BUS', rect: { x0: -9.4, z0: -1.9, x1: 9.4, z1: -0.7 } },
  { id: 'codeguardian', kind: 'secure', project: 'codeguardian', label: 'SEC 0', rect: { x0: -9.4, z0: 0, x1: -4.4, z1: 4.8 } },
  { id: 'codescrybe', kind: 'dsp', project: 'codescrybe', label: 'NPU 1', rect: { x0: -3.8, z0: 0, x1: 1.4, z1: 4.8 } },
  { id: 'cache', kind: 'sram', label: 'L2 CACHE', rect: { x0: 2, z0: 0, x1: 9.4, z1: 9.4 } },
  { id: 'art', kind: 'art', label: 'ART', rect: { x0: -9.4, z0: 5.4, x1: -4.4, z1: 9.4 } },
  { id: 'apps', kind: 'logic', label: 'APP 0', rect: { x0: -3.8, z0: 5.4, x1: 1.4, z1: 9.4 } },
];

export const centerOf = (r: Rect, y = 0): [number, number, number] => [(r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2];

export const blockById = (id: string) => blocks.find((b) => b.id === id);

/** Cache banks: one per skill group, laid out 2 × 4 inside the L2 block. */
export function bankRects(): Rect[] {
  const c = blocks.find((b) => b.id === 'cache')!.rect;
  const cols = 2, rows = 4, gap = 0.3;
  const w = (c.x1 - c.x0 - gap * (cols + 1)) / cols, h = (c.z1 - c.z0 - gap * (rows + 1)) / rows;
  const out: Rect[] = [];
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      const x0 = c.x0 + gap + k * (w + gap), z0 = c.z0 + gap + r * (h + gap);
      out.push({ x0, z0, x1: x0 + w, z1: z0 + h });
    }
  return out;
}

/** Stations along the bus, oldest on the left. Keys are experience ids. */
export const busStations: Record<string, number> = {
  ridobiko: -6.8,
  kartavya: -2.6,
  creditouch: 2.2,
  copious: 6.4,
};
export const BUS_Z = -1.3;
