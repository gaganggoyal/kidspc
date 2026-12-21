import { Resvg } from '@resvg/resvg-js';
import { createRequire } from 'node:module';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const font = createRequire(import.meta.url).resolve(
  '@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf',
);
const xml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Only authored catalogue examples enter the graphic, never saved work.
export function preview(name, task) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="Nunito" font-weight="800">
 <rect width="1200" height="630" fill="#fbf7f2"/>
 <circle cx="1100" cy="60" r="210" fill="#ffcf50"/>
 <circle cy="650" r="260" fill="#6fcf97"/>
 <path d="M480 554h240l35 40H445z" fill="#2f6f4f"/>
 <rect x="76" y="62" width="1048" height="505" rx="56" fill="#151f38"/>
 <text x="150" y="171" font-size="44" fill="#6fcf97">Online Kids PC</text>
 <text x="877" y="168" font-size="29" fill="#fbf7f2">Free Arcade</text>
 <text x="145" y="324" font-size="${Math.min(89, Math.floor(1490 / name.length))}" fill="#ffcf50">${xml(name)}</text>
 <text x="150" y="418" font-size="42" fill="#fbf7f2">${xml(task)}</text>
 <text x="150" y="513" font-size="28" fill="#6fcf97">kidspc.online</text>
 <circle cx="1007" cy="504" r="11" fill="#ffcf50"/><circle cx="1040" cy="504" r="11" fill="#6fcf97"/>
 </svg>`;
  return new Resvg(svg, {
    font: { fontFiles: [font], loadSystemFonts: false, defaultFontFamily: 'Nunito' },
  })
    .render()
    .asPng();
}

export async function verifyHtml(root) {
  let count = 0;
  for (const name of await readdir(root, { recursive: true })) {
    if (!name.endsWith('.html')) continue;
    const html = await readFile(join(root, name), 'utf8');
    if (
      /<!--\$!|<template\b[^>]*data-(?:msg|stck|dgst|cstck)|(?:did not finish|switched to client rendering|react-dom\.development|Warning: React|Suspense boundary)|file:\/\/|\/(?:Users|home|private\/tmp|tmp|workspace|app|build|root)\/|[A-Z]:\\(?:Users|build)\\/i.test(
        html,
      )
    )
      throw Error('Prerender diagnostics or local build path in ' + name);
    count++;
  }
  if (!count) throw Error('No HTML to verify');
  console.log('Verified ' + count + ' HTML files');
}
