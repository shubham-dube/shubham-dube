import { describe, expect, it } from 'vitest';
import { chapterPosition } from './useChapterScroll';
import { CHAPTER_POINT, chapters, DEVICES, PATH, RACK_SLUGS } from '@/experience/request/world';
import { experience, flagshipProjects, skillGroups } from '@/content';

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

describe('the world', () => {
  it('has a camera shot and a stop on the route for every chapter', () => {
    expect(CHAPTER_POINT).toHaveLength(chapters.length);
    for (const k of CHAPTER_POINT) expect(k).toBeLessThan(PATH.length);
  });

  it('puts a rack in the data centre for every flagship project', () => {
    expect(RACK_SLUGS).toEqual(flagshipProjects.map((p) => p.slug));
  });

  it('only stops at teams that exist', () => {
    for (const n of DEVICES) expect(experience.some((x) => x.id === n.id)).toBe(true);
  });

  it('has room in the stack for the skill groups', () => {
    expect(skillGroups.length).toBeGreaterThan(0);
    expect(skillGroups.length).toBeLessThanOrEqual(8);
  });
});
