import { RULES } from '../rules.js';

const LEVEL = { error: 'error', warning: 'warning', info: 'note' };

/**
 * SARIF 2.1.0 output for GitHub code scanning. Findings are about URLs, not
 * source lines, so each result carries the page URL as its location.
 * @param {any} report
 * @param {{locationFile?: string}} [opts] Repo file to attach results to (for code scanning).
 */
export function toSarif(report, opts = {}) {
  const used = new Set(report.pages.flatMap((/** @type {any} */ p) => p.findings.map((/** @type {any} */ f) => f.rule)));
  const rules = RULES.filter((r) => used.has(r.id));
  const index = new Map(rules.map((r, i) => [r.id, i]));
  const results = [];
  for (const page of report.pages) {
    for (const f of page.findings) {
      const location = opts.locationFile
        ? {
            physicalLocation: { artifactLocation: { uri: opts.locationFile }, region: { startLine: 1 } },
            logicalLocations: [{ name: page.url, kind: 'resource' }]
          }
        : { physicalLocation: { artifactLocation: { uri: page.url } }, logicalLocations: [{ name: page.url, kind: 'resource' }] };
      results.push({
        ruleId: f.rule,
        ruleIndex: index.get(f.rule),
        level: LEVEL[/** @type {'error'} */ (f.severity)],
        message: { text: `${page.url}: ${f.message}` },
        locations: [location],
        partialFingerprints: { hoistlinePage: `${f.rule}:${page.url}` }
      });
    }
  }
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'hoistline',
            version: report.tool.version,
            informationUri: 'https://github.com/aijacob/hoistline',
            rules: rules.map((r) => ({
              id: r.id,
              name: r.id,
              shortDescription: { text: r.summary },
              fullDescription: { text: r.why },
              help: { text: r.fix, markdown: `**Why it matters:** ${r.why}\n\n**Fix:** ${r.fix}` },
              helpUri: `https://github.com/aijacob/hoistline/blob/main/docs/rules.md#${r.id}`,
              defaultConfiguration: { level: LEVEL[r.severity] },
              properties: { category: r.category }
            }))
          }
        },
        results
      }
    ]
  };
}
