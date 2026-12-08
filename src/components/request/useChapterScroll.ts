'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Turns native scrolling into a chapter position. While a section fills the
 * screen the position rests on its index, so the camera holds still for reading;
 * it only travels while the next section is scrolling in. Nothing is hijacked:
 * the page scrolls exactly as the browser scrolls it.
 */
export function chapterPosition(tops: number[], y: number, vh: number): number {
  const n = tops.length;
  if (!n) return 0;
  let i = 0;
  while (i < n - 1 && y >= tops[i + 1]) i++;
  if (i >= n - 1) return n - 1;
  const zone = Math.max(1, Math.min(vh, tops[i + 1] - tops[i]));
  const t = (y - (tops[i + 1] - zone)) / zone;
  return i + Math.max(0, Math.min(1, t));
}

export function useChapterScroll(count: number, onProgress: (p: number) => void) {
  const sections = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const cb = useRef(onProgress);
  useEffect(() => {
    cb.current = onProgress;
  });

  useEffect(() => {
    let tops: number[] = [];
    let frame = 0;
    const measure = () => {
      tops = sections.current.slice(0, count).map((s) => (s ? s.getBoundingClientRect().top + window.scrollY : 0));
    };
    const update = () => {
      frame = 0;
      const p = chapterPosition(tops, window.scrollY, window.innerHeight);
      cb.current(p);
      setActive(Math.min(count - 1, Math.floor(p + 0.5)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      onScroll();
    };
    measure();
    update();
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [count]);

  // reveal each chapter's text once, as it arrives
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (en.isIntersecting) (en.target as HTMLElement).dataset.in = '';
        }),
      { threshold: 0.08 },
    );
    sections.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [count]);

  /** Ref callback for chapter i. */
  const register = useCallback(
    (i: number) => (el: HTMLElement | null) => {
      sections.current[i] = el;
    },
    [],
  );
  const scrollTo = useCallback((i: number, smooth: boolean) => {
    sections.current[i]?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }, []);

  return { register, scrollTo, active };
}
