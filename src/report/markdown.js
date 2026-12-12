import { getRule } from '../rules.js';

export const COMMENT_MARKER = '<!-- hoistline-report -->';

/** @param {string} s */
function cell(s) {
  return String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** @param {{severity: string}[]} findings */
function counts(findings) {
  /** @type {Record<string, number>} */
  const n = { error: 0, warning: 0, info: 0 };
  for (const f of findings) n[f.severity]++;
  return n;
}

/**
 * Markdown report. With compact, produces the short summary used for PR
 * comments and the GitHub step summary.
 * @param {any} report
 * @param {{compact?: boolean, artifactNote?: string}} [opts]
 */
export function toMarkdown(report, opts = {}) {
  const s = report.summary;
  const out = [];
  if (opts.compact) out.push(COMMENT_MARKER);
  out.push(`## hoistline: link previews`);
  out.push('');
  out.push(
    `${s.pages} page${s.pages === 1 ? '' : 's'} checked as ${report.platforms.map((/** @type {any} */ p) => p.name).join(', ')}. ` +
      `**${s.error}** error${s.error === 1 ? '' : 's'}, **${s.warning}** warning${s.warning === 1 ? '' : 's'}, ${s.info} info.`
  );
  out.push('');
  out.push('| Page | Errors | Warnings | Info | Top issue |');
  out.push('| --- | ---: | ---: | ---: | --- |');
  for (const page of report.pages) {
    const n = counts(page.findings);
    const top = page.findings[0];
    out.push(`| ${cell(page.url)} | ${n.error} | ${n.warning} | ${n.info} | ${top ? `\`${top.rule}\` ${cell(top.message)}` : 'none'} |`);
  }
  if (report.notes.length) {
    out.push('');
    for (const note of report.notes) out.push(`> ${cell(note)}`);
  }
  if (opts.compact) {
    if (opts.artifactNote) {
      out.push('');
      out.push(opts.artifactNote);
    }
    return out.join('\n') + '\n';
  }

  for (const page of report.pages) {
    out.push('');
    out.push(`### ${page.url}`);
    out.push('');
    if (page.finalUrl !== page.url) out.push(`Final URL: ${page.finalUrl}  `);
    out.push(`Status: ${page.status || 'no response'}`);
    out.push('');
    out.push('| Platform | Fetch | Title shown | Image |');
    out.push('| --- | --- | --- | --- |');
    for (const p of report.platforms) {
      const f = page.fetches[p.id];
      const pv = page.previews[p.id];
      const fetch = f.state === 'ok' ? (pv.robotsBlocked ? 'ok, robots.txt disallows' : 'ok') : `${f.state} (${f.reason || f.status})`;
      const image = pv.card === 'blocked' ? '' : pv.image ? `${pv.crop?.layout || 'large'}${pv.crop && pv.crop.cut > 0.01 ? `, ${Math.round(pv.crop.cut * 100)}% cropped` : ''}` : 'none';
      out.push(`| ${p.name} | ${cell(fetch)} | ${cell(pv.title || '')} | ${cell(image)} |`);
    }
    if (page.findings.length) {
      out.push('');
      out.push('| Severity | Rule | Finding | Fix |');
      out.push('| --- | --- | --- | --- |');
      for (const f of page.findings) {
        out.push(`| ${f.severity} | \`${f.rule}\` | ${cell(f.message)} | ${cell(getRule(f.rule).fix)} |`);
      }
    }
    if (page.fix?.add?.length) {
      out.push('');
      out.push('Tags to add or change:');
      out.push('');
      out.push('```html');
      out.push(...page.fix.add);
      out.push('```');
    }
    if (page.fix?.wordpress?.length) {
      out.push('');
      out.push('WordPress:');
      out.push('');
      for (const w of page.fix.wordpress) {
        if (w.shared) out.push(`- ${w.yoast}`);
        else {
          out.push(`- Yoast SEO: ${w.yoast}`);
          out.push(`- Rank Math: ${w.rankmath}`);
        }
      }
    }
    for (const sn of page.fix?.snippets || []) {
      out.push('');
      out.push(`${sn.label}:`);
      out.push('');
      out.push('```php');
      out.push(sn.code);
      out.push('```');
    }
    const tools = page.cacheHints.filter((/** @type {any} */ h) => h.url);
    if (tools.length) {
      out.push('');
      out.push(`Refresh cached previews: ${tools.map((/** @type {any} */ h) => `[${h.label}](${h.url})`).join(', ')}`);
    }
  }
  return out.join('\n') + '\n';
}
