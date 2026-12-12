import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { renderOgImage, buildOgSvg, TEMPLATES } from '../src/og/render.js';
import { parseCsv } from '../src/og/cli.js';
import { fit, autoForeground } from '../src/og/templates.js';
import { imageInfo } from '../src/imagesize.js';
import { main } from '../src/cli.js';
import { makePng } from './fixtures/png.js';

/** @type {string} */
let dir;
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'hoistline-og-'));
});
after(() => rm(dir, { recursive: true, force: true }));

/** @param {string[]} args */
async function run(args) {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  let out = '';
  let err = '';
  stdout.on('data', (d) => (out += d));
  stderr.on('data', (d) => (err += d));
  const code = await main(['og', ...args], { stdout, stderr, cwd: dir });
  return { code, out, err };
}

for (const name of Object.keys(TEMPLATES)) {
  test(`template ${name} renders a 1200x630 PNG`, async () => {
    const png = await renderOgImage({ title: 'See your link before your audience does', subtitle: 'Previews for every platform', site: 'hoistline', template: name });
    assert.deepEqual(imageInfo(png), { format: 'png', width: 1200, height: 630 });
    assert.ok(png.length > 5000);
  });
}

test('custom size, logo and colors', async () => {
  const logo = path.join(dir, 'logo.png');
  await writeFile(logo, makePng(64, 64));
  const png = await renderOgImage({ title: 'Social preview', logo, bg: '#ffffff', accent: '#C8102E', width: 1280, height: 640 });
  assert.deepEqual(imageInfo(png), { format: 'png', width: 1280, height: 640 });
  const svg = await buildOgSvg({ title: 'x', logo, bg: '#ffffff' });
  assert.match(svg, /data:image\/png;base64,/);
  assert.match(svg, /fill="#14202F"/);
});

test('custom SVG template with tokens', async () => {
  const tpl = path.join(dir, 'tpl.svg');
  await writeFile(tpl, '<svg xmlns="http://www.w3.org/2000/svg" width="{{width}}" height="{{height}}"><rect width="100%" height="100%" fill="{{bg}}"/><text x="40" y="200" font-family="Inter" font-size="60" fill="{{fg}}">{{titleLine1}}</text><text x="40" y="300" font-family="Inter" font-size="30" fill="{{accent}}">{{subtitle}}</text></svg>');
  const svg = await buildOgSvg({ title: 'Tom & Jerry', subtitle: '<b>', template: tpl });
  assert.match(svg, /Tom &amp; Jerry/);
  assert.match(svg, /&lt;b&gt;/);
  const png = await renderOgImage({ title: 'Tom & Jerry', template: tpl });
  assert.equal(imageInfo(png)?.width, 1200);
});

test('custom JS template', async () => {
  const tpl = path.join(dir, 'tpl.mjs');
  await writeFile(tpl, 'export default (d) => `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${d.height}"><rect width="100%" height="100%" fill="${d.accent}"/><text x="50" y="300" font-family="Inter" font-size="64">${d.helpers.escXml(d.title)}</text></svg>`;');
  const png = await renderOgImage({ title: 'From JS', template: tpl });
  assert.equal(imageInfo(png)?.height, 630);
});

test('og CLI: single image, help and bad input', async () => {
  const a = await run(['--title', 'Hello', '--out', 'one.png']);
  assert.equal(a.code, 0);
  assert.equal(imageInfo(await readFile(path.join(dir, 'one.png')))?.width, 1200);
  assert.equal((await run(['--help'])).code, 0);
  assert.equal((await run([])).code, 2);
  assert.equal((await run(['--title', 'x', '--bg', 'navy'])).code, 2);
  assert.equal((await run(['--title', 'x', '--template', 'nope'])).code, 2);
  assert.equal((await run(['--title', 'x', '--width', '50'])).code, 2);
});

test('og CLI: CSV batch makes one image per row', async () => {
  await writeFile(path.join(dir, 'pages.csv'), 'file,title,subtitle,template\nhome,Home,"Welcome, friends",split\n,About us,,signal\n"blog/post","A ""quoted"" title",,\n');
  const r = await run(['--csv', 'pages.csv', '--out-dir', 'og']);
  assert.equal(r.code, 0, r.err);
  const files = (await readdir(path.join(dir, 'og'))).sort();
  assert.deepEqual(files, ['about-us.png', 'blog-post.png', 'home.png']);
});

test('parseCsv handles quotes, CRLF and BOM', () => {
  const rows = parseCsv('﻿title,subtitle\r\n"a, b","say ""hi"""\r\nc,\r\n');
  assert.deepEqual(rows, [
    { title: 'a, b', subtitle: 'say "hi"' },
    { title: 'c', subtitle: '' }
  ]);
});

test('fit shrinks long titles and truncates past the minimum', () => {
  const short = fit('Short', { max: 80, min: 40, maxWidth: 1000, maxLines: 2, bold: true });
  assert.equal(short.size, 80);
  const long = fit('word '.repeat(80), { max: 80, min: 40, maxWidth: 1000, maxLines: 2, bold: true });
  assert.equal(long.lines.length, 2);
  assert.ok(long.lines[1].endsWith('…'));
  assert.equal(autoForeground('#ffffff'), '#14202F');
  assert.equal(autoForeground('#000000'), '#FFFFFF');
});
