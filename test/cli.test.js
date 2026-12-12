import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PassThrough } from 'node:stream';
import { main, parseArgs } from '../src/cli.js';
import { fixtureSite } from './fixtures/helpers.js';

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'hoistline.js');

/** @type {{base: string, close: () => Promise<void>}} */
let site;
/** @type {string} */
let dir;
before(async () => {
  site = await fixtureSite();
  dir = await mkdtemp(path.join(tmpdir(), 'hoistline-cli-'));
});
after(async () => {
  await site.close();
  await rm(dir, { recursive: true, force: true });
});

/** @param {string[]} args @param {string} [cwd] */
async function run(args, cwd = dir) {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  let out = '';
  let err = '';
  stdout.on('data', (d) => (out += d));
  stderr.on('data', (d) => (err += d));
  const code = await main(args, { stdout, stderr, cwd });
  return { code, out, err };
}

test('exit 0 when findings are below --fail-on', async () => {
  const { code, out } = await run([`${site.base}/good`, '--fail-on', 'error', '--no-color']);
  assert.equal(code, 0);
  assert.match(out, /hoistline \d+\.\d+\.\d+/);
});

test('exit 1 when findings reach --fail-on', async () => {
  const { code } = await run([`${site.base}/bare`]);
  assert.equal(code, 1);
  const warn = await run([`${site.base}/good`, '--fail-on', 'warning']);
  assert.equal(warn.code, 1);
  const none = await run([`${site.base}/bare`, '--fail-on', 'none']);
  assert.equal(none.code, 0);
});

test('exit 2 on usage errors', async () => {
  assert.equal((await run([])).code, 2);
  assert.equal((await run(['not-a-url'])).code, 2);
  assert.equal((await run([`${site.base}/good`, '--bogus'])).code, 2);
  assert.equal((await run([`${site.base}/good`, '--platforms', 'myspace'])).code, 2);
  const both = await run([`${site.base}/good`, '--json', '--md']);
  assert.equal(both.code, 2);
  assert.match(both.err, /Only one of/);
});

test('--json prints JSON to stdout; --json file writes it', async () => {
  const a = await run(['--json', `${site.base}/good`]);
  const parsed = JSON.parse(a.out);
  assert.equal(parsed.pages[0].url, `${site.base}/good`);
  const b = await run([`${site.base}/good`, '--json', 'out/r.json', '--md', 'out/r.md', '--sarif', 'out/r.sarif', '--html', 'out/r.html', '--quiet']);
  assert.equal(b.code, 0);
  for (const f of ['r.json', 'r.md', 'r.sarif', 'r.html']) assert.ok(existsSync(path.join(dir, 'out', f)), f);
  assert.equal(JSON.parse(await readFile(path.join(dir, 'out', 'r.sarif'), 'utf8')).version, '2.1.0');
});

test('--html without a file name uses hoistline-report.html', async () => {
  const sub = await mkdtemp(path.join(dir, 'h-'));
  await run([`${site.base}/good`, '--html', '--quiet'], sub);
  assert.ok(existsSync(path.join(sub, 'hoistline-report.html')));
});

test('--list and --sitemap inputs with --max-pages', async () => {
  await writeFile(path.join(dir, 'urls.txt'), `# pages\n${site.base}/good\n\n${site.base}/bare\n`);
  const a = JSON.parse((await run(['--list', 'urls.txt', '--json'])).out);
  assert.equal(a.pages.length, 2);
  const b = JSON.parse((await run(['--sitemap', `${site.base}/sitemap.xml`, '--max-pages', '3', '--json'])).out);
  assert.equal(b.pages.length, 3);
  assert.ok(b.notes.some((/** @type {string} */ n) => /max-pages/.test(n)));
});

test('hoistline.config.json is read and flags override it', async () => {
  const sub = await mkdtemp(path.join(dir, 'c-'));
  await writeFile(
    path.join(sub, 'hoistline.config.json'),
    JSON.stringify({ urls: [`${site.base}/bare`], platforms: ['facebook'], failOn: 'none', rules: { 'missing-og-image': 'off' } })
  );
  const a = await run(['--json'], sub);
  assert.equal(a.code, 0);
  const r = JSON.parse(a.out);
  assert.deepEqual(r.options.platforms, ['facebook']);
  assert.ok(!r.pages[0].findings.some((/** @type {any} */ f) => f.rule === 'missing-og-image'));
  const b = await run(['--json', '--fail-on', 'error'], sub);
  assert.equal(b.code, 1);
});

test('invalid config is a tool error', async () => {
  const sub = await mkdtemp(path.join(dir, 'bad-'));
  await writeFile(path.join(sub, 'hoistline.config.json'), JSON.stringify({ urls: [`${site.base}/good`], colour: true }));
  const r = await run([], sub);
  assert.equal(r.code, 2);
  assert.match(r.err, /unknown option "colour"/);
});

test('rules command lists every rule', async () => {
  const r = await run(['rules']);
  assert.match(r.out, /missing-og-image/);
  assert.match(r.out, /crawler-challenged/);
});

test('parseArgs keeps URLs after an output flag as URLs', () => {
  const o = parseArgs(['--json', 'https://a.com', '--html=report.html', '--platforms', 'x,whatsapp']);
  assert.equal(o.json, true);
  assert.deepEqual(o.urls, ['https://a.com']);
  assert.equal(o.html, 'report.html');
  assert.deepEqual(o.platforms, ['x', 'whatsapp']);
});

test('the bin script runs as a real process', () => {
  const v = spawnSync(process.execPath, [BIN, '--version'], { encoding: 'utf8' });
  assert.equal(v.status, 0);
  assert.match(v.stdout.trim(), /^\d+\.\d+\.\d+$/);
  const h = spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8' });
  assert.match(h.stdout, /Exit codes: 0 clean/);
});
