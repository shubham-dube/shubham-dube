import { describe, expect, it } from 'vitest';
import { chapterPosition } from './useChipScroll';
import { chapters, lidLift } from '@/experience/silicon/chapters';
import { bankRects, blocks } from '@/experience/silicon/floorplan';
import { projects, skillGroups } from '@/content';

describe('chapterPosition', () => {
  const vh = 800;
  const tops = [0, 800, 1800, 2600];

  it('rests on a chapter while it fills the screen', () => {
    expect(chapterPosition(tops, 0, vh)).toBe(0);
    expect(chapterPosition(tops, 800, vh)).toBe(1);
    // a long chapter: the camera holds while the reader is inside it
    expect(chapterPosition(tops, 900, vh)).toBe(1);
    expect(chapterPosition(tops, 1000, vh)).toBe(1);
  });

  it('travels only while the next chapter scrolls in', () => {
    expect(chapterPosition(tops, 400, vh)).toBeCloseTo(0.5);
    expect(chapterPosition(tops, 1400, vh)).toBeCloseTo(1.5);
  });

  it('clamps at the last chapter', () => {
    expect(chapterPosition(tops, 9999, vh)).toBe(3);
  });
});

describe('the chip', () => {
  it('keeps the lid on for the first and last chapter only', () => {
    expect(lidLift(0)).toBe(0);
    expect(lidLift(3)).toBe(1);
    expect(lidLift(chapters.length - 1)).toBe(0);
  });

  it('maps every project block to a real project', () => {
    for (const b of blocks.filter((x) => x.project)) expect(projects.some((p) => p.slug === b.project)).toBe(true);
  });

  it('has a cache bank for every skill group', () => {
    expect(bankRects().length).toBeGreaterThanOrEqual(skillGroups.length);
  });
});
