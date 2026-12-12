import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig, mergeConfig } from './config.js';
import { runCheck, shouldFail } from './check.js';
import { toTerminal } from './report/terminal.js';
import { toMarkdown } from './report/markdown.js';
import { toHtml } from './report/html.js';
import { toSarif } from './report/sarif.js';
import { RULES } from './rules.js';
import { PLATFORM_IDS } from './platforms.js';
import { VERSION } from './version.js';

const HELP = `hoistline ${VERSION}
See your link before your audience does.

Usage
  hoistline [check] <url...> [options]
  hoistline og --title <text> [options]
  hoistline rules

Inputs
  <url...>                 One or more page URLs
  --list <file>            Text file with one URL per line (# for comments)
  --sitemap <url>          Sitemap or sitemap index URL
  --max-pages <n>          Page limit (default 50)

Checks
  --platforms <ids>        Comma list: ${PLATFORM_IDS.join(',')}
  --rendered               Also render with Playwright and flag JavaScript-only tags
  --whatsapp-max-kb <n>    Image size that triggers the WhatsApp warning (default 300)
  --late-tag-kb <n>        Offset after which tags count as late (default 512)
  --timeout <ms>           Per request timeout (default 10000)
  --concurrency <n>        Parallel requests (default 4)
  --config <file>          Config file (default ./hoistline.config.json)

Output
  --json [file]            JSON report (stdout when no file is given)
  --md [file]              Markdown report (stdout when no file is given)
  --sarif [file]           SARIF 2.1.0 (stdout when no file is given)
  --sarif-location <file>  Repo file to attach SARIF results to (for code scanning)
  --html [file]            Self-contained HTML preview report (default hoistline-report.html)
  --fail-on <level>        error, warning, info or none (default error)
  --verbose                List info findings and fixes in the terminal
  --quiet                  No terminal report
  --no-color               Plain terminal output

Exit codes: 0 clean, 1 findings at or above --fail-on, 2 tool error.
Run "hoistline og --help" for the image generator.`;

/**
 * @param {string[]} argv
 * @param {{stdout?: NodeJS.WritableStream, stderr?: NodeJS.WritableStream, cwd?: string}} [io]
 * @returns {Promise<number>} exit code
 */
export async function main(argv, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const cwd = io.cwd || process.cwd();
  const print = (/** @type {string} */ s) => stdout.write(s.endsWith('\n') ? s : `${s}\n`);
  try {
    const args = [...argv];
    if (args[0] === 'og') {
      const { ogMain } = await import('./og/cli.js');
      return await ogMain(args.slice(1), { stdout, stderr, cwd });
    }
    if (args[0] === 'rules') {
      for (const r of RULES) print(`${r.severity.padEnd(8)} ${r.id.padEnd(30)} ${r.summary}`);
      return 0;
    }
    if (args[0] === 'check') args.shift();
    const opts = parseArgs(args);
    if (opts.help) {
      print(HELP);
      return 0;
    }
    if (opts.version) {
      print(VERSION);
      return 0;
    }

    const { config: base } = await loadConfig({ configPath: opts.config, cwd });
    const config = mergeConfig(base, {
      urls: opts.urls.length ? opts.urls : undefined,
      list: opts.list ? path.resolve(cwd, opts.list) : undefined,
      sitemap: opts.sitemap,
      maxPages: opts.maxPages,
      platforms: opts.platforms,
      failOn: opts.failOn,
      timeoutMs: opts.timeout,
      concurrency: opts.concurrency,
      rendered: opts.rendered || undefined,
      whatsappMaxKb: opts.whatsappMaxKb,
      lateTagKb: opts.lateTagKb
    }, 'command line');

    const toStdout = [opts.json, opts.md, opts.sarif].filter((v) => v === true).length;
    if (toStdout > 1) throw usageError('Only one of --json, --md and --sarif can print to stdout. Give the others a file name.');
    const isTty = Boolean(/** @type {any} */ (stdout).isTTY);
    const report = await runCheck(config, {
      onProgress: (msg) => {
        if (!opts.quiet && isTty && !toStdout) stderr.write(`\u001b[2K\r${msg.slice(0, 100)}`);
      }
    });
    if (!opts.quiet && isTty && !toStdout) stderr.write('\u001b[2K\r');

    const writes = [];
    const out = (/** @type {string|boolean|undefined} */ target, /** @type {() => string} */ render, /** @type {string} */ fallback) => {
      if (!target) return;
      if (target === true && fallback === '') {
        print(render());
        return;
      }
      const file = path.resolve(cwd, target === true ? fallback : /** @type {string} */ (target));
      writes.push(mkdir(path.dirname(file), { recursive: true }).then(() => writeFile(file, render())).then(() => file));
    };
    out(opts.json, () => JSON.stringify(report, null, 2), '');
    out(opts.md, () => toMarkdown(report), '');
    out(opts.sarif, () => JSON.stringify(toSarif(report, { locationFile: opts.sarifLocation }), null, 2), '');
    out(opts.html, () => toHtml(report), 'hoistline-report.html');
    const files = await Promise.all(writes);

    if (!opts.quiet && !toStdout) {
      const color = opts.color && isTty && !process.env.NO_COLOR;
      print(toTerminal(report, { color, verbose: opts.verbose }));
      for (const f of files) print(`wrote ${path.relative(cwd, f) || f}`);
    } else if (files.length && !opts.quiet) {
      for (const f of files) stderr.write(`wrote ${path.relative(cwd, f) || f}\n`);
    }
    return shouldFail(report, config.failOn) ? 1 : 0;
  } catch (err) {
    const e = /** @type {any} */ (err);
    stderr.write(`hoistline: ${e.message}\n`);
    if (e.code !== 'USAGE' && process.env.HOISTLINE_DEBUG) stderr.write(`${e.stack}\n`);
    return 2;
  }
}

/** @param {string} message */
function usageError(message) {
  const err = new Error(message);
  /** @type {any} */ (err).code = 'USAGE';
  return err;
}

/**
 * @param {string[]} args
 */
export function parseArgs(args) {
  /** @type {any} */
  const o = { urls: [], color: true };
  const takesOptionalFile = new Set(['--json', '--md', '--sarif', '--html']);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const [flag, inline] = a.startsWith('--') && a.includes('=') ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a, undefined];
    const value = () => {
      if (inline !== undefined) return inline;
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) throw usageError(`${flag} needs a value`);
      return v;
    };
    const num = () => {
      const n = Number(value());
      if (!Number.isFinite(n) || n <= 0) throw usageError(`${flag} needs a positive number`);
      return n;
    };
    if (takesOptionalFile.has(flag)) {
      const key = flag.slice(2);
      if (inline !== undefined) o[key] = inline;
      else {
        const next = args[i + 1];
        if (next && !next.startsWith('-') && !/^https?:\/\//i.test(next)) {
          o[key] = next;
          i++;
        } else o[key] = true;
      }
      continue;
    }
    switch (flag) {
      case '-h':
      case '--help':
        o.help = true;
        break;
      case '-v':
      case '--version':
        o.version = true;
        break;
      case '--list':
        o.list = value();
        break;
      case '--sitemap':
        o.sitemap = value();
        break;
      case '--max-pages':
        o.maxPages = num();
        break;
      case '--platforms':
        o.platforms = value().split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case '--rendered':
        o.rendered = true;
        break;
      case '--whatsapp-max-kb':
        o.whatsappMaxKb = num();
        break;
      case '--late-tag-kb':
        o.lateTagKb = num();
        break;
      case '--timeout':
        o.timeout = num();
        break;
      case '--concurrency':
        o.concurrency = num();
        break;
      case '--config':
        o.config = value();
        break;
      case '--fail-on': {
        const v = value();
        if (!['error', 'warning', 'info', 'none'].includes(v)) throw usageError('--fail-on must be error, warning, info or none');
        o.failOn = v;
        break;
      }
      case '--sarif-location':
        o.sarifLocation = value().replace(/\\/g, '/');
        break;
      case '--verbose':
        o.verbose = true;
        break;
      case '--quiet':
        o.quiet = true;
        break;
      case '--no-color':
        o.color = false;
        break;
      default:
        if (a.startsWith('-')) throw usageError(`Unknown option: ${a}. Run hoistline --help.`);
        o.urls.push(a);
    }
  }
  return o;
}
