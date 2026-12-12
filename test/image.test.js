import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureSite, check, rules, findingFor } from './fixtures/helpers.js';
import { analyzeImage } from '../src/analyze.js';

/** @type {{base: string, close: () => Promise<void>}} */
let site;
before(async () => {
  site = await fixtureSite();
});
after(() => site.close());

const okImage = { url: 'https://a.com/i.png', finalUrl: 'https://a.com/i.png', status: 200, contentType: 'image/png', bytes: 90000, format: 'png', width: 1200, height: 630, error: null, loginRedirect: false };
const ctx = { pageUrl: 'https://a.com/page', declaredWidth: 1200, declaredHeight: 630, whatsappMaxKb: 300 };

test('a 1200x630 PNG under 300 KB passes', async () => {
  const r = await check(site.base, ['/good']);
  const img = rules(r).filter((id) => id.startsWith('image-') && id !== 'image-not-https');
  assert.deepEqual(img, []);
  assert.equal(r.pages[0].images[0].width, 1200);
  assert.equal(r.pages[0].images[0].height, 630);
  assert.deepEqual(analyzeImage('og:image', okImage.url, okImage, ctx), []);
});

test('image-relative-url', async () => {
  const r = await check(site.base, ['/relative-image']);
  assert.ok(rules(r).includes('image-relative-url'));
});

test('image-mixed-content and image-not-https', () => {
  const http = { ...okImage, url: 'http://a.com/i.png' };
  assert.deepEqual(analyzeImage('og:image', 'http://a.com/i.png', http, ctx).map((f) => f.rule), ['image-mixed-content']);
  assert.deepEqual(analyzeImage('og:image', 'http://a.com/i.png', http, { ...ctx, pageUrl: 'http://a.com/p' }).map((f) => f.rule), ['image-not-https']);
});

test('image-unreachable: 404 and connection refused', async () => {
  const r = await check(site.base, ['/missing-image', '/http-image']);
  assert.match(findingFor(r, 'image-unreachable', 0).message, /HTTP 404/);
  assert.ok(findingFor(r, 'image-unreachable', 1));
});

test('image-blocked: 403 hotlink protection and login redirect', async () => {
  const r = await check(site.base, ['/protected-image', '/login-image']);
  assert.match(findingFor(r, 'image-blocked', 0).message, /HTTP 403/);
  assert.match(findingFor(r, 'image-blocked', 1).message, /wp-login\.php/);
});

test('image-not-image: HTML served at the image URL', async () => {
  const r = await check(site.base, ['/html-image']);
  assert.ok(rules(r).includes('image-not-image'));
});

test('image-svg', async () => {
  const r = await check(site.base, ['/svg-image']);
  assert.ok(rules(r).includes('image-svg'));
  assert.equal(r.pages[0].previews.facebook.card, 'text');
});

test('image-format and image-unmeasured', () => {
  assert.deepEqual(analyzeImage('og:image', okImage.url, { ...okImage, format: 'avif', contentType: 'image/avif' }, ctx).map((f) => f.rule), ['image-format']);
  const unknown = analyzeImage('og:image', okImage.url, { ...okImage, format: null, width: null, height: null, contentType: 'image/x-unknown' }, ctx);
  assert.deepEqual(unknown.map((f) => f.rule), ['image-unmeasured']);
});

test('image-too-small, image-small and image-aspect', async () => {
  const r = await check(site.base, ['/tiny-image', '/small-image', '/square-image']);
  assert.ok(rules(r, 0).includes('image-too-small'));
  assert.ok(rules(r, 1).includes('image-small'));
  assert.equal(r.pages[1].previews.facebook.crop.layout, 'small');
  assert.ok(rules(r, 2).includes('image-aspect'));
  assert.ok(r.pages[2].previews.facebook.crop.cut > 0.4);
});

test('image-dimensions-mismatch: declared 1200x630, real 800x419', async () => {
  const r = await check(site.base, ['/mismatch-image']);
  assert.match(findingFor(r, 'image-dimensions-mismatch').message, /measured 800x419/);
});

test('image-large-file with configurable threshold', async () => {
  const r = await check(site.base, ['/big-image']);
  assert.ok(rules(r).includes('image-large-file'));
  const r2 = await check(site.base, ['/big-image'], { whatsappMaxKb: 2000 });
  assert.ok(!rules(r2).includes('image-large-file'));
});

test('image-huge-file over 5 MB', () => {
  const f = analyzeImage('og:image', okImage.url, { ...okImage, bytes: 6 * 1024 * 1024 }, ctx);
  assert.deepEqual(f.map((x) => x.rule), ['image-huge-file']);
});
