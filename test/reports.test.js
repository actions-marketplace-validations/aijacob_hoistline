import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureSite, check } from './fixtures/helpers.js';
import { toTerminal } from '../src/report/terminal.js';
import { toMarkdown, COMMENT_MARKER } from '../src/report/markdown.js';
import { toSarif } from '../src/report/sarif.js';
import { toHtml } from '../src/report/html.js';
import { buildFix } from '../src/fixes.js';
import { RULES_BY_ID } from '../src/rules.js';

/** @type {{base: string, close: () => Promise<void>}} */
let site;
/** @type {any} */
let report;
before(async () => {
  site = await fixtureSite();
  report = await check(site.base, ['/good', '/bare', '/cf', '/square-image', '/mismatch-image']);
});
after(() => site.close());

test('JSON report is serialisable and keeps image bytes out', () => {
  const json = JSON.parse(JSON.stringify(report));
  assert.equal(json.tool.name, 'hoistline');
  assert.equal(json.pages.length, 5);
  assert.equal(json.imageData, undefined);
  assert.ok(json.pages[1].fix.add.length > 0);
  assert.equal(typeof json.pages[0].previews.whatsapp.title, 'string');
});

test('terminal report: plain text without color, info hidden unless verbose', () => {
  const plain = toTerminal(report, { color: false });
  assert.ok(!plain.includes('\u001b['));
  assert.match(plain, /FAIL http:\/\/localhost:\d+\/bare/);
  assert.match(plain, /LinkedIn\(challenge\)/);
  assert.match(plain, /use --verbose/);
  const verbose = toTerminal(report, { color: false, verbose: true });
  assert.match(verbose, /missing-og-type/);
  assert.match(verbose, /fix: /);
  assert.match(toTerminal(report, { color: true }), /\u001b\[31m/);
});

test('terminal report prints re-scrape links when a page has no errors', () => {
  const plain = toTerminal(report, { color: false });
  assert.match(plain, /developers\.facebook\.com\/tools\/debug\/\?q=http%3A%2F%2Flocalhost/);
  assert.match(plain, /linkedin\.com\/post-inspector\/inspect\//);
});

test('markdown: full and compact forms', () => {
  const md = toMarkdown(report);
  assert.match(md, /\| Page \| Errors \| Warnings \| Info \| Top issue \|/);
  assert.match(md, /```html/);
  assert.match(md, /Yoast SEO:/);
  const compact = toMarkdown(report, { compact: true, artifactNote: 'Download the report.' });
  assert.ok(compact.startsWith(COMMENT_MARKER));
  assert.ok(!compact.includes('```'));
  assert.match(compact, /Download the report\./);
});

test('sarif: valid shape, levels and rule metadata', () => {
  const s = toSarif(report);
  assert.equal(s.version, '2.1.0');
  const run = s.runs[0];
  assert.equal(run.tool.driver.name, 'hoistline');
  const total = report.pages.reduce((n, /** @type {any} */ p) => n + p.findings.length, 0);
  assert.equal(run.results.length, total);
  for (const r of run.results) {
    assert.ok(['error', 'warning', 'note'].includes(r.level));
    assert.equal(run.tool.driver.rules[r.ruleIndex].id, r.ruleId);
  }
  const withFile = toSarif(report, { locationFile: 'hoistline.config.json' });
  assert.equal(withFile.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, 'hoistline.config.json');
});

test('html: self-contained, one card per platform, crops and no platform logos', () => {
  const html = toHtml(report);
  assert.match(html, /^<!doctype html>/);
  // No external scripts, styles or images: only links out.
  assert.ok(!/<script[^>]+src=/i.test(html));
  assert.ok(!/<link[^>]+stylesheet/i.test(html));
  assert.ok(!/<img[^>]+src="http/i.test(html));
  assert.ok(!/url\(http/i.test(html));
  assert.match(html, /data:image\/png;base64,/);
  for (const name of ['Facebook', 'LinkedIn', 'X', 'WhatsApp', 'Slack', 'Telegram', 'Discord', 'iMessage']) {
    assert.ok(html.includes(`<b>${name}</b>`), name);
  }
  assert.match(html, /No preview\. The crawler got: Cloudflare challenge/);
  assert.match(html, /class="win"/);
  assert.match(html, /cut from the top and bottom/);
  assert.ok(!/logo/i.test(html.replace(/const LOGO|brand/g, '').replace(/<svg viewBox="0 0 32 32"[\s\S]*?<\/svg>/, '')));
});

test('html escapes page content', () => {
  const evil = structuredClone(JSON.parse(JSON.stringify(report)));
  evil.pages[0].previews.facebook.title = '<script>alert(1)</script>';
  const html = toHtml(evil, { images: new Map() });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('fix output: exact tags, WordPress steps and theme-color snippet', () => {
  const bare = report.pages[1];
  assert.ok(bare.fix.add.some((/** @type {string} */ l) => l.startsWith('<meta property="og:title" content="Bare Page">')));
  assert.ok(bare.fix.add.some((/** @type {string} */ l) => l.includes('og:image') && l.includes('REPLACE')));
  assert.ok(bare.fix.wordpress.some((/** @type {any} */ w) => w.topic === 'image' && /Rank Math/.test(w.rankmath)));
  assert.ok(bare.fix.snippets[0].code.includes("add_action( 'wp_head'"));
  const mismatch = report.pages[4];
  assert.ok(mismatch.fix.add.includes('<meta property="og:image:width" content="800">'));
  assert.ok(mismatch.fix.add.includes('<meta property="og:image:height" content="419">'));
});

test('fix output for a page with a broken image asks for a replacement', () => {
  const fix = buildFix({
    url: 'https://a.com',
    finalUrl: 'https://a.com/',
    parsed: null,
    findings: [{ rule: 'image-unreachable', severity: 'error', message: '' }],
    image: null
  });
  assert.ok(fix.add.some((l) => l.includes('REPLACE/path/to/preview-1200x630.jpg')));
});

test('every finding points to a known rule', () => {
  for (const p of report.pages) for (const f of p.findings) assert.ok(RULES_BY_ID.has(f.rule), f.rule);
});
