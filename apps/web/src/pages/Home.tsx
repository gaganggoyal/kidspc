import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSpatialNavigation } from '../tv';
import { ChapterRail, HomeChapters } from './home/chapters';
import { useChapterStage } from './home/observe';
import './home/chapter.css';

export function Home() {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const chapter = useChapterStage(root, bar);
  useSpatialNavigation();
  const { hash } = useLocation();
  useEffect(() => {
    // React replaces the prerendered sections after the browser follows the fragment.
    if (hash === '#how' || hash === '#safety')
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return (
    <div className="home" ref={root}>
      <div className="chapter-progress" ref={bar} aria-hidden="true" />
      <ChapterRail n={chapter.n} title={chapter.title} />
      <HomeChapters />
    </div>
  );
}
