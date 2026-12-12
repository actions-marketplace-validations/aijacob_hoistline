import { getRule } from '../rules.js';

/**
 * Readable terminal report. Plain ASCII markers so it reads the same in
 * Windows Terminal, PowerShell, macOS and Linux shells.
 * @param {any} report
 * @param {{color?: boolean, verbose?: boolean}} [opts]
 */
export function toTerminal(report, opts = {}) {
  const c = colors(opts.color !== false);
  const out = [];
  const s = report.summary;
  out.push(
    `${c.bold('hoistline')} ${report.tool.version}  ${s.pages} page${s.pages === 1 ? '' : 's'} as ${report.platforms.length} crawler${report.platforms.length === 1 ? '' : 's'}${report.options.rendered ? ' (+ rendered)' : ''}`
  );
  for (const note of report.notes) out.push(c.dim(`  note: ${note}`));
  out.push('');

  for (const page of report.pages) {
    const counts = countBy(page.findings);
    const statusText = page.status ? `HTTP ${page.status}` : 'no response';
    const badge = counts.error ? c.red('FAIL') : counts.warning ? c.yellow('WARN') : c.green('PASS');
    out.push(`${badge} ${c.bold(page.url)}  ${c.dim(statusText)}`);
    if (page.finalUrl && page.finalUrl !== page.url) out.push(c.dim(`     -> ${page.finalUrl}`));

    const strip = report.platforms
      .map((/** @type {any} */ p) => {
        const f = page.fetches[p.id];
        const robots = page.previews[p.id]?.robotsBlocked;
        if (f.state === 'ok' && !robots) return c.green(`${p.name}`);
        const why = f.state === 'ok' ? 'robots' : f.state === 'challenged' ? 'challenge' : f.state === 'error' ? 'error' : String(f.status);
        return c.red(`${p.name}(${why})`);
      })
      .join(' ');
    out.push(`     ${c.dim('crawlers')} ${strip}`);

    const shown = page.findings.filter((/** @type {any} */ f) => opts.verbose || f.severity !== 'info');
    for (const f of shown) {
      const label = f.severity === 'error' ? c.red('error  ') : f.severity === 'warning' ? c.yellow('warning') : c.cyan('info   ');
      out.push(`     ${label} ${c.dim(f.rule.padEnd(28))} ${f.message}`);
      if (opts.verbose) out.push(`             ${c.dim(`fix: ${getRule(f.rule).fix}`)}`);
    }
    const hiddenInfo = page.findings.length - shown.length;
    if (hiddenInfo > 0) out.push(c.dim(`     + ${hiddenInfo} info (use --verbose to list)`));

    if (page.fix?.add?.length) {
      out.push(`     ${c.bold('tags to add or change')}`);
      for (const line of page.fix.add) out.push(`       ${line}`);
    }
    if (!counts.error && page.status === 200) {
      const tools = page.cacheHints.filter((/** @type {any} */ h) => h.url);
      if (tools.length) {
        out.push(c.dim('     still seeing an old preview? refresh the platform cache:'));
        for (const h of tools) out.push(c.dim(`       ${h.label}: ${h.url}`));
      }
    }
    out.push('');
  }

  const parts = [
    s.error ? c.red(`${s.error} error${s.error === 1 ? '' : 's'}`) : '0 errors',
    s.warning ? c.yellow(`${s.warning} warning${s.warning === 1 ? '' : 's'}`) : '0 warnings',
    `${s.info} info`
  ];
  out.push(`${parts.join(', ')} across ${s.pages} page${s.pages === 1 ? '' : 's'}.`);
  return out.join('\n');
}

/** @param {{severity: string}[]} findings */
function countBy(findings) {
  /** @type {Record<string, number>} */
  const n = { error: 0, warning: 0, info: 0 };
  for (const f of findings) n[f.severity]++;
  return n;
}

/** @param {boolean} on */
export function colors(on) {
  const wrap = (/** @type {number} */ open, /** @type {number} */ close) => (/** @type {string} */ s) => (on ? `\u001b[${open}m${s}\u001b[${close}m` : s);
  return {
    bold: wrap(1, 22),
    dim: wrap(2, 22),
    red: wrap(31, 39),
    green: wrap(32, 39),
    yellow: wrap(33, 39),
    cyan: wrap(36, 39)
  };
}
