import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, isAllowed } from '../src/robots.js';
import { imageInfo } from '../src/imagesize.js';
import { parseHtml, decodeHtml, first, resolveChain } from '../src/parse.js';
import { detectFirewall } from '../src/firewall.js';
import { normalizeUrl, visibleLength, truncateVisible } from '../src/urls.js';
import { cropFor } from '../src/image.js';
import { makePng } from './fixtures/png.js';

test('robots: specific group wins over *', () => {
  const g = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: Twitterbot\nAllow: /\n');
  assert.equal(isAllowed(g, 'Twitterbot', '/page').allowed, true);
  assert.equal(isAllowed(g, 'LinkedInBot', '/page').allowed, false);
  assert.equal(isAllowed(g, 'LinkedInBot', '/page').agent, '*');
});

test('robots: longest match wins and Allow wins ties', () => {
  const g = parseRobots('User-agent: *\nDisallow: /blog/\nAllow: /blog/public\nDisallow: /x\nAllow: /x\n');
  assert.equal(isAllowed(g, 'Bot', '/blog/secret').allowed, false);
  assert.equal(isAllowed(g, 'Bot', '/blog/public/post').allowed, true);
  assert.equal(isAllowed(g, 'Bot', '/x').allowed, true);
});

test('robots: wildcards, $ anchors, empty disallow and prefix tokens', () => {
  const g = parseRobots('User-agent: slackbot\nDisallow: /*.pdf$\nDisallow:\n# comment\nUser-agent: discordbot\nDisallow: /a*b\n');
  assert.equal(isAllowed(g, 'Slackbot-LinkExpanding', '/files/doc.pdf').allowed, false);
  assert.equal(isAllowed(g, 'Slackbot-LinkExpanding', '/files/doc.pdf?x=1').allowed, true);
  assert.equal(isAllowed(g, 'Discordbot', '/a-to-b').allowed, false);
  assert.equal(isAllowed(g, 'TelegramBot', '/anything').allowed, true);
});

test('robots: grouped user-agent lines share rules', () => {
  const g = parseRobots('User-agent: facebookexternalhit\nUser-agent: WhatsApp\nDisallow: /private\n');
  assert.equal(isAllowed(g, 'WhatsApp', '/private/x').allowed, false);
  assert.equal(isAllowed(g, 'facebookexternalhit', '/private').allowed, false);
});

test('imagesize: PNG', () => {
  assert.deepEqual(imageInfo(makePng(1200, 630)), { format: 'png', width: 1200, height: 630 });
});

test('imagesize: GIF, JPEG, WebP, BMP, ICO, AVIF and SVG headers', () => {
  const gif = Buffer.from('GIF89a', 'ascii');
  const gifBuf = Buffer.concat([gif, Buffer.from([0x20, 0x03, 0x58, 0x02]), Buffer.alloc(8)]);
  assert.deepEqual(imageInfo(gifBuf), { format: 'gif', width: 800, height: 600 });

  // Minimal JPEG: SOI, APP0 segment, SOF0 with 630x1200.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x76, 0x04, 0xb0, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(imageInfo(jpeg), { format: 'jpeg', width: 1200, height: 630 });

  const vp8x = Buffer.alloc(30);
  vp8x.write('RIFF', 0, 'ascii');
  vp8x.write('WEBP', 8, 'ascii');
  vp8x.write('VP8X', 12, 'ascii');
  vp8x.writeUIntLE(1199, 24, 3);
  vp8x.writeUIntLE(629, 27, 3);
  assert.deepEqual(imageInfo(vp8x), { format: 'webp', width: 1200, height: 630 });

  const bmp = Buffer.alloc(30);
  bmp.write('BM', 0, 'ascii');
  bmp.writeInt32LE(640, 18);
  bmp.writeInt32LE(-320, 22);
  assert.deepEqual(imageInfo(bmp), { format: 'bmp', width: 640, height: 320 });

  const ico = Buffer.from([0, 0, 1, 0, 1, 0, 32, 32, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(imageInfo(ico), { format: 'ico', width: 32, height: 32 });

  const avif = Buffer.alloc(64);
  avif.writeUInt32BE(24, 0);
  avif.write('ftypavif', 4, 'ascii');
  avif.write('ispe', 32, 'ascii');
  avif.writeUInt32BE(1200, 40);
  avif.writeUInt32BE(630, 44);
  assert.deepEqual(imageInfo(avif), { format: 'avif', width: 1200, height: 630 });

  assert.deepEqual(imageInfo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"></svg>')), { format: 'svg', width: 1200, height: 630 });
  assert.equal(imageInfo(Buffer.from('<html><body>nope</body></html>')), null);
});

test('parse: collects tags, offsets, body placement and title', () => {
  const html = '<html><head><title> Hello &amp; welcome </title><meta property="og:title" content="A"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="/x"><link rel="shortcut icon" href="/f.ico"></head><body><meta property="og:image" content="/i.png"><svg><title>Icon</title></svg></body></html>';
  const p = parseHtml(html);
  assert.equal(p.title?.value, 'Hello & welcome');
  assert.equal(first(p, 'og:title'), 'A');
  assert.equal(p.meta['og:image'][0].inBody, true);
  assert.equal(p.meta['og:title'][0].inBody, false);
  assert.equal(p.canonical[0].value, '/x');
  assert.equal(p.icons.length, 1);
  assert.ok(p.meta['og:image'][0].offset > p.meta['og:title'][0].offset);
  assert.deepEqual(resolveChain(p, ['twitter:title', 'og:title']), { value: 'A', source: 'og:title' });
});

test('parse: byte offsets count multibyte characters', () => {
  const p = parseHtml('<head><title>éééé</title><meta property="og:title" content="x"></head>');
  // 6 bytes for "<head>", 7 for "<title>", 8 for four e-acute, 8 for "</title>".
  assert.equal(p.meta['og:title'][0].offset, 29);
});

test('parse: decodes declared charset', () => {
  const buf = Buffer.from('<meta charset="iso-8859-1"><title>caf\xe9</title>', 'latin1');
  assert.equal(parseHtml(decodeHtml(buf, 'text/html')).title?.value, 'café');
});

test('firewall: recognises common vendors', () => {
  const body = (/** @type {string} */ s) => Buffer.from(s);
  assert.equal(detectFirewall({ status: 403, headers: { 'cf-mitigated': 'challenge' }, body: body('') })?.vendor, 'Cloudflare');
  assert.equal(detectFirewall({ status: 403, headers: { server: 'cloudflare' }, body: body('Sorry, you have been blocked') })?.kind, 'blocked');
  assert.equal(detectFirewall({ status: 403, headers: { 'x-sucuri-id': '1' }, body: body('Access Denied - Sucuri Website Firewall') })?.vendor, 'Sucuri');
  assert.equal(detectFirewall({ status: 403, headers: {}, body: body('<p>Your access to this site has been limited by the site owner</p> Wordfence') })?.vendor, 'Wordfence');
  assert.equal(detectFirewall({ status: 405, headers: { 'x-amzn-waf-action': 'captcha' }, body: body('') })?.vendor, 'AWS WAF');
  assert.equal(detectFirewall({ status: 403, headers: { 'x-vercel-mitigated': 'challenge' }, body: body('') })?.vendor, 'Vercel');
  assert.equal(detectFirewall({ status: 403, headers: {}, body: body('<iframe src="https://geo.captcha-delivery.com/x">') })?.vendor, 'DataDome');
  assert.equal(detectFirewall({ status: 200, headers: {}, body: body('Incapsula incident ID') })?.vendor, 'Imperva');
  assert.equal(detectFirewall({ status: 403, headers: { server: 'AkamaiGHost' }, body: body('Access Denied') })?.vendor, 'Akamai');
  assert.equal(detectFirewall({ status: 200, headers: { server: 'nginx' }, body: body('<html>ok</html>') }), null);
});

test('urls: normalise drops tracking params, trailing slash and fragment', () => {
  assert.equal(normalizeUrl('https://Example.com/a/?utm_source=x&id=2#top'), 'https://example.com/a?id=2');
  assert.equal(normalizeUrl('https://example.com/'), normalizeUrl('https://example.com'));
});

test('urls: visible length treats emoji as one character', () => {
  assert.equal(visibleLength('a\u{1F44D}\u{1F3FD}b'), 3);
  assert.equal(truncateVisible('abcdefghij', 5), 'abcd…');
  assert.equal(truncateVisible('abc', 5), 'abc');
});

test('crop: wide images lose the sides, tall images lose top and bottom', () => {
  const wide = cropFor({ width: 2000, height: 630 }, { aspect: 1.91, smallAspect: 1, largeMinWidth: 600 });
  assert.ok(wide && wide.w < 1 && wide.h === 1 && wide.x > 0);
  const tall = cropFor({ width: 1200, height: 1200 }, { aspect: 1.91, smallAspect: 1, largeMinWidth: 600 });
  assert.ok(tall && tall.h < 1 && tall.y > 0 && tall.layout === 'large');
  const small = cropFor({ width: 400, height: 210 }, { aspect: 1.91, smallAspect: 1, largeMinWidth: 600 });
  assert.equal(small?.layout, 'small');
  const native = cropFor({ width: 800, height: 800 }, { aspect: null, smallAspect: 1, largeMinWidth: 0 });
  assert.equal(native?.cut, 0);
});
