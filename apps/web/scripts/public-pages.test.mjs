import { it, expect } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyHtml, preview } from './public-pages.mjs';
import { render, samples } from '../src/prerender';
import { publicPages, headTags } from '../src/seo';

it('fails the build on diagnostics inside nested HTML', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'html-guard-'));
  try {
    await mkdir(join(dir, 'nested'));
    const file = join(dir, 'nested', 'index.html');
    for (const bad of [
      '<template data-msg="error">',
      '<!--$!-->',
      '/Users/builder/project',
      'file:///app/index.js',
      'react-dom.development.js',
    ]) {
      await writeFile(file, bad);
      await expect(verifyHtml(dir)).rejects.toThrow(/diagnostics/);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it('renders public landmarks, sample tasks and 19 distinct PNG previews without Suspense errors', () => {
  const pictures = new Set();
  for (const page of publicPages()) {
    const html = render(page.path);
    expect(html).toContain('Skip to content');
    expect(html).toContain('<main id="content"');
    expect(html).not.toMatch(/<template|<!--\$!/);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    if (page.path === '/') {
      expect(html).not.toMatch(
        /free trial button|Start .* days free|Choose Pro|payment link|Best value/i,
      );
      expect(html).toContain('/signin?new=1');
      expect(headTags(page)).not.toContain('"Offer"');
    }
    if (page.path === '/try') expect(html).toContain('aria-busy="true"');
    if (!page.path.startsWith('/try/')) continue;
    const id = page.path.slice(5);
    const [task, related] = samples[id];
    expect(html).toContain(task);
    expect(html).toContain('Loading activity');
    expect(html).toContain('href="/try/' + related + '"');
    expect(html).toContain('Keyboard');
    expect(headTags(page).split('/og/' + id + '.png')).toHaveLength(3);
    const bytes = preview(page.title.split(' for Kids')[0], task);
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    pictures.add(bytes.toString('base64'));
  }
  expect(pictures.size).toBe(19);
  expect(render('/try/no-such-game')).toContain('Page not found');
  expect(render('/bad/path')).toContain('Page not found');
});
