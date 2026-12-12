import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureSite, check, rules, findingFor } from './fixtures/helpers.js';
import { analyzeFetches } from '../src/analyze.js';
import { PLATFORMS } from '../src/platforms.js';

/** @type {{base: string, close: () => Promise<void>}} */
let site;
before(async () => {
  site = await fixtureSite();
});
after(() => site.close());

test('clean page: every crawler fetches it and no crawl findings', async () => {
  const r = await check(site.base, ['/good']);
  const page = r.pages[0];
  for (const p of PLATFORMS) assert.equal(page.fetches[p.id].state, 'ok', p.id);
  const crawl = rules(r).filter((id) => /crawler|robots|page-|bot-html/.test(id));
  assert.deepEqual(crawl, []);
  assert.equal(page.status, 200);
});

test('each platform is fetched with its own user agent', async () => {
  const r = await check(site.base, ['/bot-diff']);
  assert.ok(rules(r).includes('bot-html-differs'));
  const f = findingFor(r, 'bot-html-differs');
  assert.match(f.message, /Facebook gets "Old Cached Title"/);
});

test('crawler-challenged: Cloudflare challenge for some crawlers', async () => {
  const r = await check(site.base, ['/cf']);
  const f = findingFor(r, 'crawler-challenged');
  assert.ok(f);
  assert.deepEqual(f.platforms.sort(), ['imessage', 'linkedin', 'x']);
  assert.equal(r.pages[0].fetches.x.vendor, 'Cloudflare');
  assert.equal(r.pages[0].previews.x.card, 'blocked');
  assert.equal(r.pages[0].previews.facebook.card, 'large');
});

test('crawler-blocked: firewall block page and plain 403 for one crawler', async () => {
  const r = await check(site.base, ['/waf-block', '/forbidden-slack']);
  assert.deepEqual(findingFor(r, 'crawler-blocked', 0).platforms, ['whatsapp']);
  assert.match(findingFor(r, 'crawler-blocked', 0).message, /Wordfence/);
  assert.deepEqual(findingFor(r, 'crawler-blocked', 1).platforms, ['slack']);
});

test('crawler-error: dropped connection for one crawler', async () => {
  const r = await check(site.base, ['/timeout-telegram']);
  const f = findingFor(r, 'crawler-error');
  assert.deepEqual(f.platforms, ['telegram']);
});

test('page-status: every crawler gets 404', async () => {
  const r = await check(site.base, ['/notfound']);
  assert.deepEqual(rules(r), ['page-status']);
});

test('page-unreachable: nothing listening', async () => {
  const r = await check('http://127.0.0.1:9', ['/nothing'], { timeoutMs: 2000 });
  assert.deepEqual(rules(r), ['page-unreachable']);
});

test('not-html: PDF served instead of a page', async () => {
  const r = await check(site.base, ['/doc.pdf']);
  assert.ok(rules(r).includes('not-html'));
});

test('robots-blocks-preview and robots-disallowed', async () => {
  const r = await check(site.base, ['/no-x/page', '/no-discord/page', '/private/thing']);
  assert.deepEqual(findingFor(r, 'robots-blocks-preview', 0).platforms, ['x']);
  assert.equal(findingFor(r, 'robots-disallowed', 0), undefined);
  assert.deepEqual(findingFor(r, 'robots-disallowed', 1).platforms, ['discord']);
  // /private/ is disallowed for * : LinkedIn obeys (error), others warn. X has its own group without /private/.
  assert.ok(findingFor(r, 'robots-blocks-preview', 2).platforms.includes('linkedin'));
  assert.ok(!findingFor(r, 'robots-blocks-preview', 2).platforms.includes('x'));
  assert.ok(findingFor(r, 'robots-disallowed', 2).platforms.includes('facebook'));
  assert.equal(r.pages[0].previews.x.robotsBlocked, true);
});

test('late-meta-tag: tags after 600 KB of inline CSS', async () => {
  const r = await check(site.base, ['/late']);
  const f = findingFor(r, 'late-meta-tag');
  assert.ok(f);
  assert.match(f.message, /og:title at \d+ KB/);
  const r2 = await check(site.base, ['/late'], { lateTagKb: 2048 });
  assert.equal(findingFor(r2, 'late-meta-tag'), undefined);
});

test('meta-in-body: og tag inside body', async () => {
  const r = await check(site.base, ['/body-meta']);
  assert.ok(rules(r).includes('meta-in-body'));
});

test('redirect-chain: reports hops and uses the final URL', async () => {
  const r = await check(site.base, ['/redirect']);
  assert.ok(rules(r).includes('redirect-chain'));
  assert.equal(r.pages[0].finalUrl, `${site.base}/good`);
});

test('platform selection limits the fetches', async () => {
  const r = await check(site.base, ['/good'], { platforms: ['whatsapp', 'linkedin'] });
  assert.deepEqual(Object.keys(r.pages[0].fetches).sort(), ['linkedin', 'whatsapp']);
});

test('js-only-tag: tags added by JavaScript (rendered mode)', async (t) => {
  let pw;
  try {
    pw = await import('playwright');
    const chromium = pw.chromium || pw.default?.chromium;
    const b = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
    await b.close();
  } catch {
    t.skip('Playwright or a browser is not installed');
    return;
  }
  const r = await check(site.base, ['/js-only'], { rendered: true });
  const f = findingFor(r, 'js-only-tag');
  assert.ok(f);
  assert.deepEqual(f.data.keys.sort(), ['og:image', 'og:title']);
});

test('analyzeFetches picks the first healthy HTML response as reference', () => {
  const ok = { url: 'u', finalUrl: 'u', status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from('<html></html>'), truncated: false, redirects: [], error: null, ms: 1 };
  const bad = { ...ok, status: 403, headers: { 'cf-mitigated': 'challenge' } };
  /** @type {Record<string, any>} */
  const fetches = {};
  for (const p of PLATFORMS) fetches[p.id] = p.id === 'facebook' ? bad : ok;
  const { reference, findings } = analyzeFetches(fetches, PLATFORMS);
  assert.equal(reference, 'linkedin');
  assert.equal(findings[0].rule, 'crawler-challenged');
});
