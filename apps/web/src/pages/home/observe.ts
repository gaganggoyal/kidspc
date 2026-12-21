import { useEffect, useState, type RefObject } from 'react';

/**
 * Which chapter is on screen, and which setup step is the one in front of you.
 *
 * A scroll listener that calls preventDefault would steal the wheel and the
 * remote. This one only reads which section is on screen.
 */
export function useChapterStage(
  root: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
): { n: string; title: string } {
  const [current, setCurrent] = useState({ n: '00', title: 'The screen' });

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    const chapters = () => [...el.querySelectorAll<HTMLElement>('[data-ch]')];
    const pickChapter = (entries: IntersectionObserverEntry[]) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const node = visible.target as HTMLElement;
      const n = node.dataset.ch ?? '';
      const title = node.dataset.title ?? '';
      setCurrent((prev) => (prev.n === n && prev.title === title ? prev : { n, title }));
    };

    const chapterObserver = new IntersectionObserver(pickChapter, {
      threshold: [0.25, 0.5, 0.75],
    });
    for (const node of chapters()) chapterObserver.observe(node);

    const steps = () => [...el.querySelectorAll<HTMLElement>('#setup .guide-step')];
    const markStep = (entries: IntersectionObserverEntry[]) => {
      if (reduce.matches) return;
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      for (const step of steps()) step.classList.toggle('is-current', step === visible.target);
    };
    const stepObserver = new IntersectionObserver(markStep, {
      rootMargin: '-20% 0px -35% 0px',
      threshold: [0.4, 0.7],
    });
    if (!reduce.matches) for (const step of steps()) stepObserver.observe(step);

    const onReduce = () => {
      if (!reduce.matches) return;
      for (const step of steps()) step.classList.remove('is-current');
    };
    reduce.addEventListener('change', onReduce);

    const paintBar = () => {
      const node = bar.current;
      if (!node) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      node.style.transform = `scaleX(${progress.toFixed(4)})`;
    };
    paintBar();
    window.addEventListener('scroll', paintBar, { passive: true });
    window.addEventListener('resize', paintBar);

    return () => {
      chapterObserver.disconnect();
      stepObserver.disconnect();
      reduce.removeEventListener('change', onReduce);
      window.removeEventListener('scroll', paintBar);
      window.removeEventListener('resize', paintBar);
      for (const step of steps()) step.classList.remove('is-current');
    };
  }, [root, bar]);

  return current;
}
