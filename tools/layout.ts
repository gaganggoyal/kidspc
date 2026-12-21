import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

/**
 * Does anything spill sideways?
 *
 * A page that scrolls horizontally on a phone is the single most common
 * responsive defect and the easiest to miss, because it only shows up at widths
 * nobody develops at. This checks every public route at every width the traffic
 * actually arrives on, and names the element responsible rather than just
 * failing -- a report that says "something overflows at 360px" costs an
 * afternoon; one that says ".home-nav-links, 380px wide" costs a minute.
 *
 * Two things make this less obvious than it sounds:
 *
 * 1. Headless Chrome will not open a window narrower than 500px, so a 360px
 *    screenshot is a crop of a 500px render and lies. Every measurement here
 *    happens inside a same-origin iframe sized to the target width, which has
 *    no such floor.
 * 2. Scrollbars. Measuring `scrollWidth > innerWidth` on a document with a
 *    classic scrollbar is off by its width, so the frame is told to hide them.
 *
 * Signed-in screens are not covered: reaching them needs a session, and a
 * layout check that requires a seeded database is one nobody runs.
 *
 * At 1280×720, also exercise the TV stylesheet. Headless Chrome has a
 * pointer, so activate the actual pointer:none rule inside the test frame.
 */
const ROUTES = [
  '/',
  '/try',
  '/try/paint',
  '/try/blocks',
  '/try/numbers',
  '/try/typing',
  '/try/writer',
  '/try/code',
  '/try/memory',
  '/try/spell',
  '/try/piano',
  '/try/tables',
  '/try/india',
  '/try/snake',
  '/try/tictactoe',
  '/try/fourrow',
  '/try/echo',
  '/try/maze',
  '/try/slide',
  '/try/bricks',
  '/try/merge',
  '/about',
  '/contact',
  '/terms',
  '/privacy',
  '/refunds',
  '/delivery',
  '/signin',
  '/forgot',
  '/reset',
  '/verify',
];

/** Small phone, phones, phablet, small tablet, tablet, laptop, desktop, TV. */
const WIDTHS = [320, 360, 390, 414, 480, 600, 768, 834, 1024, 1280, 1440, 1920, 2560];

const DIST = resolve('apps/web/dist');
const TOLERANCE = 1; // sub-pixel layout rounding is not an overflow

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

function chromeBinary(): string {
  const candidates = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((c): c is string => Boolean(c));
  const found = candidates.find((c) => existsSync(c));
  if (!found) throw new Error('No Chrome found. Set CHROME to its path.');
  return found;
}

/** The dist directory, with the SPA fallback the real edge also serves. */
function serve(probe: string): Promise<{ port: number; close: () => void }> {
  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]!;
    const file =
      path === '/__probe' ? probe : existsSync(join(DIST, path)) && extname(path) ? join(DIST, path) : null;
    if (!file) {
      res.writeHead(200, { 'content-type': 'text/html' });
      createReadStream(join(DIST, 'index.html')).pipe(res);
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ready) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (typeof address === 'string' || address === null) throw new Error('no port');
      ready({ port: address.port, close: () => server.close() });
    });
  });
}

const PROBE = `<!doctype html><meta charset="utf-8"><title>…</title>
<style>html,body{margin:0}iframe{border:0;display:block}</style>
<iframe id="f" scrolling="no"></iframe>
<script>
const ROUTES = ${JSON.stringify(ROUTES)};
const WIDTHS = ${JSON.stringify(WIDTHS)};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const f = document.getElementById('f');

// At 720p the game should fill the screen, leaving the description below it.
function checkActivity(route, doc) {
  const stage = doc.querySelector('.tv.activity');
  const body = stage?.querySelector('main.activity-body');
  const about = doc.querySelector('.activity-about');
  if (!body || !about || stage.contains(about) || about.getBoundingClientRect().top < 719)
    return 'About must follow the game below the fold';
  if (stage.clientHeight !== 720 || body.clientHeight < 540)
    return 'stage/body height ' + stage.clientHeight + '/' + body.clientHeight;

  const targets = {
    '/try/numbers': { '.big-sum': 1, '.answer': 4 },
    '/try/echo': { '.echo-pad': 4 },
    '/try/spell': { '.letter-key': 3 },
    '/try/paint': { 'canvas': 1, '.paint-tools .row button': 2 },
    '/try/writer': { 'textarea': 1 },
  }[route];
  if (!targets) return;

  if (route === '/try/paint') {
    const canvas = body.querySelector('canvas');
    for (const colour of ['Orange', 'Blue', 'Brown']) {
      const swatch = body.querySelector('[aria-label="' + colour + '"]');
      if (!swatch || !canvas) return 'Paint missing controls';
      swatch.focus();
      swatch.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      if (doc.activeElement !== canvas || !(body.querySelector('.paint-cursor')?.offsetWidth >= 24))
        return 'Paint cursor from ' + colour;
    }
    const chips = body.querySelectorAll('.swatch span');
    if (chips.length !== 10 || [...chips].some(chip => chip.offsetWidth !== 24 || chip.offsetHeight !== 24))
      return 'missing or collapsed swatch';
  }
  if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1)
    return 'inner scroll by ' + (body.scrollWidth - body.clientWidth) + 'x' + (body.scrollHeight - body.clientHeight);
  for (const [selector, count] of Object.entries(targets)) {
    const elements = body.querySelectorAll(selector);
    if (elements.length !== count) return 'expected ' + count + ' ' + selector;
    for (const el of elements) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.top < body.getBoundingClientRect().top - 1 || rect.bottom > 721)
        return selector + ' outside stage';
    }
  }
}

async function check(route, width) {
  f.style.width = width + 'px';
  f.style.height = (width === 1280 ? 720 : Math.round(width * 0.66)) + 'px';
  await new Promise((done) => {
    f.addEventListener('load', done, { once: true });
    f.src = route + '?_=' + width;
  });
  await wait(120);
  const win = f.contentWindow, doc = f.contentDocument;
  // Hide scrollbars inside the frame: a classic scrollbar takes real width and
  // would read as an overflow of its own size on every page.
  const hide = doc.createElement('style');
  hide.textContent = '::-webkit-scrollbar{display:none}html{scrollbar-width:none}';
  doc.head.appendChild(hide);
  await wait(40);

  let issue;
  if (width === 1280 && route.startsWith('/try/')) {
    if (route === '/try/echo') {
      doc.querySelector('.board-overlay button')?.click();
      await wait(20);
    }
    issue = checkActivity(route, doc);
    if (!issue) {
      const tv = [...doc.styleSheets].flatMap(sheet => [...sheet.cssRules])
        .find(rule => rule.media?.mediaText.includes('(pointer: none)'));
      if (!tv) issue = 'missing TV scale';
      else {
        tv.media.mediaText = 'all';
        const tvIssue = checkActivity(route, doc);
        if (tvIssue) issue = 'TV scale: ' + tvIssue;
      }
    }
  }
  if (route === '/') {
    const skip = doc.querySelector('.skip');
    skip.focus();
    const rect = skip.getBoundingClientRect();
    for (const link of doc.querySelectorAll('header a')) {
      const r = link.getBoundingClientRect();
      if (rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top)
        issue = 'skip link covers ' + link.textContent;
    }
    skip.blur();
  }
  if (width === 1280 && route === '/') {
    const checkbox = doc.querySelector('#how input[type=checkbox]');
    if (checkbox.offsetWidth < 20 || checkbox.offsetHeight < 20) issue = 'small sample checkbox';
    const cards = [...doc.querySelectorAll('.plans article')];
    if (new Set(cards.map(card => card.lastElementChild.getBoundingClientRect().bottom)).size !== 1)
      issue = 'misaligned plan actions';
    const frame = doc.querySelector('.tv-frame');
    const before = frame.getBoundingClientRect();
    for (const pick of doc.querySelectorAll('.quick .answers button')) {
      pick.click();
      await wait(10);
      const after = frame.getBoundingClientRect();
      if (before.top !== after.top || before.height !== after.height) issue = 'quick round moved';
    }
    for (const hash of ['#how', '#safety']) {
      doc.querySelector('header a[href="' + hash + '"]').click();
      await wait(50);
      const top = doc.querySelector(hash).getBoundingClientRect().top;
      if (top < 0 || top > 100) issue = 'missed ' + hash + ' at ' + top;
    }
  }
  if (width === 1280 && route === '/try/paint') {
    doc.querySelector('.activity-bar .row button').click();
    await wait(20);
    const dialog = doc.querySelector('[role=dialog]');
    dialog?.querySelector('.sheet-actions button')?.click();
    await wait(20);
    if (!dialog || dialog.offsetHeight > 688 || !dialog.textContent.includes('Copy the words'))
      issue = 'sharing dialog sizing or actions';
    else {
      dialog.scrollTop = dialog.scrollHeight;
      if (dialog.querySelector('.sheet-actions p:last-child').getBoundingClientRect().bottom > 704)
        issue = 'privacy note unreachable';
    }
  }
  const limit = win.innerWidth;
  const over = doc.documentElement.scrollWidth - limit;
  let culprit = null;
  if (over > ${TOLERANCE}) {
    // The deepest element that sticks out is the one worth naming; its parents
    // stick out only because it does.
    for (const el of doc.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= limit + ${TOLERANCE}) continue;
      if (!culprit || r.right >= culprit.right) {
        const id = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string'
          ? '.' + el.className.trim().split(/\\s+/).join('.') : '');
        culprit = { right: Math.round(r.right), width: Math.round(r.width), id };
      }
    }
  }
  if (width === 1280 && (route === '/about' || route === '/contact')) {
    const hash = route === '/about' ? '#how' : '#safety';
    const menu = route === '/about' ? 'header' : 'footer';
    doc.querySelector(menu + ' a[href="/' + hash + '"]').click();
    await wait(250);
    const top = f.contentDocument.querySelector(hash)?.getBoundingClientRect().top;
    if (!(top >= 0 && top < 100)) issue = 'missed ' + hash + ' at ' + top;
  }
  return { route, width, issue, over: Math.round(over), culprit };
}

(async () => {
  const results = [];
  for (const route of ROUTES)
    for (const width of WIDTHS) results.push(await check(route, width));
  const out = document.createElement('pre');
  out.id = 'results';
  out.textContent = JSON.stringify(results);
  document.body.appendChild(out);
  document.title = 'done';
})();
</script>`;

const probeFile = join(mkdtempSync(join(tmpdir(), 'kidpc-layout-')), 'probe.html');
writeFileSync(probeFile, PROBE);

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('No build to check. Run: pnpm --filter @kidpc/web build');
  process.exit(2);
}

const { port, close } = await serve(probeFile);
const dom = await new Promise<string>((done, fail) => {
  const child = spawn(
    chromeBinary(),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--window-size=2600,900',
      `--virtual-time-budget=${ROUTES.length * WIDTHS.length * 400 + 20_000}`,
      '--dump-dom',
      `http://127.0.0.1:${port}/__probe`,
    ],
    { stdio: ['ignore', 'pipe', 'ignore'] },
  );
  let out = '';
  child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()));
  child.on('error', fail);
  child.on('close', () => done(out));
});
close();

interface Result {
  route: string;
  width: number;
  over: number;
  issue?: string;
  culprit: { right: number; width: number; id: string } | null;
}

const match = /<pre id="results">([\s\S]*?)<\/pre>/.exec(dom);
if (!match) {
  console.error('The probe did not finish. Chrome may have been killed, or a route threw.');
  process.exit(2);
}
const results: Result[] = JSON.parse(
  match[1]!.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
);

const failures = results.filter((r) => r.issue || r.over > TOLERANCE);
console.log(
  `${results.length} checks — ${ROUTES.length} routes × ${WIDTHS.length} widths\n`,
);
if (failures.length === 0) {
  console.log(
    'Nothing overflows. Every public route fits every width from 320 to 2560.',
  );
  console.log('720p activity stages and controls fit.');
  process.exit(0);
}
for (const f of failures) {
  if (f.issue) console.log(f.route, f.issue);
  if (f.over <= TOLERANCE) continue;
  console.log(
    `  ${f.route.padEnd(14)} ${String(f.width).padStart(5)}px +${f.over}px  ${f.culprit?.id ?? '(unknown)'} ` +
      `(${f.culprit?.width}px wide, right edge at ${f.culprit?.right})`,
  );
}
console.log(`\n${failures.length} of ${results.length} checks failed.`);
process.exit(1);
