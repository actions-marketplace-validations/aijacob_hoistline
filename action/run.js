// GitHub Action entry point. Runs the check, writes reports, sets outputs,
// writes the job summary and posts or updates one pull request comment.
import { appendFile, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { loadConfig, mergeConfig } from '../src/config.js';
import { runCheck, shouldFail } from '../src/check.js';
import { toHtml } from '../src/report/html.js';
import { toSarif } from '../src/report/sarif.js';
import { toMarkdown, COMMENT_MARKER } from '../src/report/markdown.js';
import { toTerminal } from '../src/report/terminal.js';

const env = process.env;
const cwd = process.cwd();

/** @param {string} name @param {string|number} value */
async function setOutput(name, value) {
  if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `${name}=${String(value).replace(/\r?\n/g, ' ')}\n`);
}

/** @param {string|undefined} v */
const list = (v) => (v || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);

async function main() {
  const configPath = env.HL_CONFIG || null;
  const { config: base } = await loadConfig({ configPath, cwd });
  const config = mergeConfig(
    base,
    {
      urls: list(env.HL_URLS).length ? list(env.HL_URLS) : undefined,
      sitemap: env.HL_SITEMAP || undefined,
      list: env.HL_LIST ? path.resolve(cwd, env.HL_LIST) : undefined,
      maxPages: env.HL_MAX_PAGES ? Number(env.HL_MAX_PAGES) : undefined,
      platforms: list(env.HL_PLATFORMS).length ? list(env.HL_PLATFORMS) : undefined,
      failOn: /** @type {any} */ (env.HL_FAIL_ON || undefined),
      rendered: env.HL_RENDERED === 'true' ? true : undefined,
      timeoutMs: env.HL_TIMEOUT ? Number(env.HL_TIMEOUT) : undefined,
      whatsappMaxKb: env.HL_WHATSAPP_MAX_KB ? Number(env.HL_WHATSAPP_MAX_KB) : undefined
    },
    'action inputs'
  );

  const report = await runCheck(config);
  process.stdout.write(`${toTerminal(report, { color: true })}\n`);

  const write = async (/** @type {string} */ file, /** @type {string} */ content) => {
    const abs = path.resolve(cwd, file);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, content);
    return abs;
  };
  const html = await write(env.HL_HTML || 'hoistline-report.html', toHtml(report));
  const json = await write(env.HL_JSON || 'hoistline-report.json', JSON.stringify(report, null, 2));
  await setOutput('html-report', html);
  await setOutput('json-report', json);

  if (env.HL_SARIF === 'true') {
    const location = [configPath, 'hoistline.config.json', 'package.json', 'README.md'].find((f) => f && existsSync(path.resolve(cwd, f)));
    const sarifFile = await write(env.HL_SARIF_FILE || 'hoistline.sarif', JSON.stringify(toSarif(report, { locationFile: location ? location.replace(/\\/g, '/') : undefined }), null, 2));
    await setOutput('sarif-file', sarifFile);
  }

  const runUrl = env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : null;
  const artifactNote =
    env.HL_ARTIFACT === 'true' && runUrl ? `Preview cards and fixes: download **${env.HL_ARTIFACT_NAME || 'hoistline-report'}** from the [workflow run](${runUrl}).` : undefined;
  const compact = toMarkdown(report, { compact: true, artifactNote });
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, compact);

  await setOutput('errors', report.summary.error);
  await setOutput('warnings', report.summary.warning);
  await setOutput('info', report.summary.info);
  await setOutput('exit-code', shouldFail(report, config.failOn) ? 1 : 0);

  if (env.HL_COMMENT === 'true') {
    try {
      await comment(compact);
    } catch (err) {
      process.stdout.write(`::warning::hoistline could not post the pull request comment: ${/** @type {Error} */ (err).message}\n`);
    }
  }
}

/** @param {string} body */
async function comment(body) {
  const token = env.HL_TOKEN;
  const repo = env.GITHUB_REPOSITORY;
  const api = env.GITHUB_API_URL || 'https://api.github.com';
  if (!token || !repo) return;
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'hoistline-action' };
  const gh = async (/** @type {string} */ method, /** @type {string} */ url, /** @type {any} */ data) => {
    const res = await fetch(`${api}${url}`, { method, headers: { ...headers, ...(data ? { 'content-type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
    if (!res.ok) throw new Error(`${method} ${url}: HTTP ${res.status}`);
    return res.status === 204 ? null : res.json();
  };

  let pr = Number(env.HL_PR_NUMBER) || null;
  if (!pr && env.GITHUB_EVENT_PATH && existsSync(env.GITHUB_EVENT_PATH)) {
    const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8'));
    pr = event.pull_request?.number || (event.issue?.pull_request ? event.issue.number : null) || null;
    const sha = event.deployment?.sha || event.deployment_status?.deployment?.sha || (!pr ? env.GITHUB_SHA : null);
    if (!pr && sha) {
      const pulls = await gh('GET', `/repos/${repo}/commits/${sha}/pulls`);
      pr = Array.isArray(pulls) ? pulls.find((p) => p.state === 'open')?.number || null : null;
    }
  }
  if (!pr) {
    process.stdout.write('No pull request found for this run; skipping the comment.\n');
    return;
  }
  for (let page = 1; page <= 10; page++) {
    const comments = await gh('GET', `/repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`);
    const mine = comments.find((/** @type {any} */ c) => typeof c.body === 'string' && c.body.includes(COMMENT_MARKER));
    if (mine) {
      await gh('PATCH', `/repos/${repo}/issues/comments/${mine.id}`, { body });
      process.stdout.write(`Updated comment on pull request #${pr}.\n`);
      return;
    }
    if (comments.length < 100) break;
  }
  await gh('POST', `/repos/${repo}/issues/${pr}/comments`, { body });
  process.stdout.write(`Posted comment on pull request #${pr}.\n`);
}

main().catch(async (err) => {
  process.stdout.write(`::error::hoistline: ${err.message}\n`);
  await setOutput('exit-code', 2);
});
