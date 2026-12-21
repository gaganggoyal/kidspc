import { useRef } from 'react';
import { useSpatialNavigation } from '../tv';
import { ChapterRail, HomeChapters } from './home/chapters';
import { useChapterStage } from './home/observe';
import './home/chapter.css';

export function Home() {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const chapter = useChapterStage(root, bar);
  useSpatialNavigation();
  return (
    <div className="home" ref={root}>
      <div className="chapter-progress" ref={bar} aria-hidden="true" />
      <ChapterRail n={chapter.n} title={chapter.title} />
      <HomeChapters />
    </div>
  );
}
