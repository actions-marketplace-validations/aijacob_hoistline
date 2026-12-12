import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureSite, check, rules, findingFor } from './fixtures/helpers.js';

/** @type {{base: string, close: () => Promise<void>}} */
let site;
before(async () => {
  site = await fixtureSite();
});
after(() => site.close());

test('complete page has no tag findings', async () => {
  const r = await check(site.base, ['/good']);
  const tagRules = rules(r).filter((id) => id.startsWith('missing-') || ['empty-tag', 'conflicting-tag', 'invalid-twitter-card'].includes(id));
  // The fixture is served over http, so only the secure_url hint applies.
  assert.deepEqual(tagRules, ['missing-og-image-secure-url']);
});

test('bare page: missing core tags with platform fallbacks', async () => {
  const r = await check(site.base, ['/bare']);
  const ids = rules(r);
  for (const id of ['missing-og-title', 'missing-og-description', 'missing-og-image', 'missing-og-url', 'missing-og-type', 'missing-og-site-name', 'missing-twitter-card', 'missing-canonical', 'missing-favicon', 'missing-theme-color']) {
    assert.ok(ids.includes(id), id);
  }
  assert.match(findingFor(r, 'missing-og-title').message, /show <title> "Bare Page"/);
  assert.equal(findingFor(r, 'missing-og-title').severity, 'error');
  assert.match(findingFor(r, 'missing-og-image').message, /show nothing/);
  assert.equal(r.pages[0].previews.facebook.title, 'Bare Page');
  assert.equal(r.pages[0].previews.facebook.card, 'text');
});

test('image detail tags: dimensions, alt and type', async () => {
  const r = await check(site.base, ['/no-dimensions']);
  const ids = rules(r);
  assert.ok(ids.includes('missing-og-image-dimensions'));
  assert.ok(ids.includes('missing-og-image-alt'));
  assert.ok(ids.includes('missing-og-image-type'));
});

test('small tags: twitter:image, site name, type, theme-color, favicon', async () => {
  const r = await check(site.base, ['/missing-small-tags']);
  const ids = rules(r);
  for (const id of ['missing-twitter-image', 'missing-og-site-name', 'missing-og-type', 'missing-theme-color', 'missing-favicon']) assert.ok(ids.includes(id), id);
  assert.equal(findingFor(r, 'missing-twitter-image').severity, 'info');
});

test('missing-twitter-card and invalid-twitter-card', async () => {
  const r = await check(site.base, ['/no-twitter-card', '/invalid-card']);
  assert.ok(rules(r, 0).includes('missing-twitter-card'));
  assert.equal(r.pages[0].previews.x.crop.layout, 'small');
  assert.ok(rules(r, 1).includes('invalid-twitter-card'));
});

test('missing-title', async () => {
  const r = await check(site.base, ['/no-title']);
  assert.ok(rules(r).includes('missing-title'));
});

test('empty-tag blocks the fallback', async () => {
  const r = await check(site.base, ['/empty']);
  assert.ok(rules(r).includes('empty-tag'));
  assert.ok(!rules(r).includes('missing-og-title'));
});

test('conflicting-tag: theme and SEO plugin both print og:title', async () => {
  const r = await check(site.base, ['/conflict']);
  const f = findingFor(r, 'conflicting-tag');
  assert.ok(f);
  assert.deepEqual(f.data.values, ['Good Page', 'Theme Title']);
});

test('rule overrides: off and severity change', async () => {
  const r = await check(site.base, ['/bare'], { rules: { 'missing-og-image': 'off', 'missing-favicon': 'error' } });
  assert.ok(!rules(r).includes('missing-og-image'));
  assert.equal(findingFor(r, 'missing-favicon').severity, 'error');
});
