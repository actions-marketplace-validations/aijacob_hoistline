import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureSite } from './fixtures/helpers.js';
import { COMMENT_MARKER } from '../src/report/markdown.js';

const RUN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'action', 'run.js');

/** @type {{base: string, close: () => Promise<void>}} */
let site;
/** @type {string} */
let dir;
/** @type {http.Server} */
let api;
let apiBase = '';
/** @type {{method: string, url: string, body: any}[]} */
const calls = [];
/** @type {{id: number, body: string}[]} */
let comments = [];

before(async () => {
  site = await fixtureSite();
  dir = await mkdtemp(path.join(tmpdir(), 'hoistline-action-'));
  // A tiny stand-in for the GitHub REST API.
  api = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      calls.push({ method: req.method || '', url: req.url || '', body });
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET' && /\/issues\/7\/comments/.test(req.url || '')) return res.end(JSON.stringify(comments));
      if (req.method === 'POST' && /\/issues\/7\/comments/.test(req.url || '')) {
        comments.push({ id: 101, body: body.body });
        res.statusCode = 201;
        return res.end(JSON.stringify({ id: 101 }));
      }
      if (req.method === 'PATCH' && /\/issues\/comments\/101/.test(req.url || '')) {
        comments = comments.map((c) => (c.id === 101 ? { ...c, body: body.body } : c));
        return res.end(JSON.stringify({ id: 101 }));
      }
      res.statusCode = 404;
      res.end('{}');
    });
  });
  await new Promise((r) => api.listen(0, '127.0.0.1', () => r(null)));
  apiBase = `http://127.0.0.1:${/** @type {any} */ (api.address()).port}`;
});
after(async () => {
  await site.close();
  await new Promise((r) => api.close(() => r(null)));
  await rm(dir, { recursive: true, force: true });
});

/** @param {Record<string, string>} extra */
function runAction(extra) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [RUN], {
      cwd: dir,
      env: {
        ...process.env,
        GITHUB_OUTPUT: path.join(dir, 'output.txt'),
        GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md'),
        GITHUB_REPOSITORY: 'aijacob/demo',
        GITHUB_API_URL: apiBase,
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_RUN_ID: '42',
        GITHUB_EVENT_PATH: path.join(dir, 'event.json'),
        HL_FAIL_ON: 'error',
        HL_HTML: 'reports/hoistline-report.html',
        HL_JSON: 'reports/hoistline-report.json',
        HL_SARIF: 'true',
        HL_SARIF_FILE: 'reports/hoistline.sarif',
        HL_COMMENT: 'true',
        HL_TOKEN: 'test-token',
        HL_ARTIFACT: 'true',
        HL_ARTIFACT_NAME: 'hoistline-report',
        HL_TIMEOUT: '4000',
        ...extra
      }
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
  });
}

/** @returns {Promise<Record<string,string>>} */
async function outputs() {
  const text = await readFile(path.join(dir, 'output.txt'), 'utf8');
  return Object.fromEntries(text.trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

test('action writes reports, outputs, summary and one PR comment updated in place', async () => {
  await writeFile(path.join(dir, 'event.json'), JSON.stringify({ pull_request: { number: 7 } }));
  const first = /** @type {any} */ (await runAction({ HL_URLS: `${site.base}/bare\n${site.base}/good` }));
  assert.equal(first.code, 0, first.out);
  const o = await outputs();
  assert.equal(o['exit-code'], '1');
  assert.ok(Number(o.errors) >= 2);
  for (const f of ['hoistline-report.html', 'hoistline-report.json', 'hoistline.sarif']) assert.ok(existsSync(path.join(dir, 'reports', f)), f);
  const summary = await readFile(path.join(dir, 'summary.md'), 'utf8');
  assert.ok(summary.includes(COMMENT_MARKER));
  assert.match(summary, /actions\/runs\/42/);
  assert.equal(comments.length, 1);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 1);
  for (const c of calls) assert.ok(c.url.startsWith('/repos/aijacob/demo/'), c.url);

  await writeFile(path.join(dir, 'output.txt'), '');
  const second = /** @type {any} */ (await runAction({ HL_URLS: `${site.base}/good`, HL_FAIL_ON: 'error' }));
  assert.equal(second.code, 0, second.out);
  assert.equal((await outputs())['exit-code'], '0');
  assert.equal(comments.length, 1, 'comment updated, not stacked');
  assert.equal(calls.filter((c) => c.method === 'PATCH').length, 1);
});

test('action reports tool errors as exit-code 2', async () => {
  await writeFile(path.join(dir, 'output.txt'), '');
  const r = /** @type {any} */ (await runAction({ HL_URLS: 'not-a-url', HL_COMMENT: 'false' }));
  assert.equal(r.code, 0);
  assert.equal((await outputs())['exit-code'], '2');
  assert.match(r.out, /::error::hoistline/);
});
