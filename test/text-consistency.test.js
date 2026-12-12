import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureSite, check, rules, findingFor } from './fixtures/helpers.js';
import { analyzeConsistency } from '../src/analyze.js';
import { parseHtml } from '../src/parse.js';

/** @type {{base: string, close: () => Promise<void>}} */
let site;
before(async () => {
  site = await fixtureSite();
});
after(() => site.close());

test('title-truncated and description-truncated name the platforms', async () => {
  const r = await check(site.base, ['/long']);
  assert.match(findingFor(r, 'title-truncated').message, /X \(~70\)/);
  assert.match(findingFor(r, 'description-truncated').message, /WhatsApp \(~100\)/);
  assert.ok(r.pages[0].previews.x.title.endsWith('…'));
  assert.equal(r.pages[0].previews.discord.title, r.pages[0].previews.discord.titleFull);
});

test('truncation overrides from config', async () => {
  const r = await check(site.base, ['/long'], { truncation: { x: { title: 200 }, facebook: { title: 200 }, whatsapp: { title: 200 }, imessage: { title: 200 } } });
  assert.ok(!rules(r).includes('title-truncated'));
});

test('title-is-site-name', async () => {
  const r = await check(site.base, ['/site-name-title']);
  assert.ok(rules(r).includes('title-is-site-name'));
});

test('duplicate-title and duplicate-description across pages', async () => {
  const r = await check(site.base, ['/dupe-a', '/dupe-b', '/redirect', '/good']);
  assert.match(findingFor(r, 'duplicate-title', 0).message, /dupe-b/);
  assert.match(findingFor(r, 'duplicate-description', 1).message, /dupe-a/);
  // /redirect lands on /good: same page, so not a duplicate of it.
  assert.equal(findingFor(r, 'duplicate-title', 2), undefined);
});

test('url-mismatch: og:url and canonical differ', async () => {
  const r = await check(site.base, ['/url-mismatch']);
  assert.ok(rules(r).includes('url-mismatch'));
});

test('canonical-mismatch: canonical points elsewhere', async () => {
  const r = await check(site.base, ['/canonical-mismatch']);
  assert.ok(rules(r).includes('canonical-mismatch'));
});

test('mixed-www', async () => {
  const r = await check(site.base, ['/mixed-www']);
  assert.match(findingFor(r, 'mixed-www').message, /www\.localhost/);
});

test('relative-url-tag', async () => {
  const r = await check(site.base, ['/relative-og-url']);
  assert.ok(rules(r).includes('relative-url-tag'));
});

test('insecure-url-tag: http og:url and canonical on an https page', () => {
  const page = parseHtml('<head><meta property="og:url" content="http://a.com/p"><link rel="canonical" href="http://a.com/p"></head>');
  const f = analyzeConsistency(page, 'https://a.com/p');
  assert.ok(f.some((x) => x.rule === 'insecure-url-tag'));
});

test('tracking parameters do not trigger canonical-mismatch', () => {
  const page = parseHtml('<head><meta property="og:url" content="https://a.com/p/"><link rel="canonical" href="https://a.com/p/"></head>');
  assert.deepEqual(analyzeConsistency(page, 'https://a.com/p/?utm_source=x&fbclid=1'), []);
});
