// Generate docs/rules.md from src/rules.js: node scripts/gen-rules-doc.js
// Pass --check to fail when the file is out of date instead of writing it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES } from '../src/rules.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'docs', 'rules.md');

const CATEGORY = {
  crawl: 'Crawling, firewalls and robots.txt',
  tags: 'Tags',
  image: 'Preview image',
  text: 'Title and description text',
  consistency: 'URL consistency'
};

export function renderRulesDoc() {
  const out = [];
  out.push('# Rules');
  out.push('');
  out.push('Every finding hoistline reports has a rule id, a default severity, a one-line message, why it matters and how to fix it. Change severities or turn rules off in `hoistline.config.json`:');
  out.push('');
  out.push('```json');
  out.push('{ "rules": { "missing-theme-color": "off", "image-aspect": "warning" } }');
  out.push('```');
  out.push('');
  out.push('Truncation and size thresholds are approximations. Platforms change them without notice, so confirm current behavior in each platform\'s own debugger.');
  out.push('');
  out.push('| Rule | Severity | Category |');
  out.push('| --- | --- | --- |');
  for (const r of RULES) out.push(`| [\`${r.id}\`](#${r.id}) | ${r.severity} | ${CATEGORY[r.category]} |`);
  for (const [cat, title] of Object.entries(CATEGORY)) {
    out.push('');
    out.push(`## ${title}`);
    for (const r of RULES.filter((x) => x.category === cat)) {
      out.push('');
      out.push(`### ${r.id}`);
      out.push('');
      out.push(`Severity: **${r.severity}**`);
      out.push('');
      out.push(r.summary);
      out.push('');
      out.push(`Why it matters: ${r.why}`);
      out.push('');
      out.push(`Fix: ${r.fix}`);
    }
  }
  return out.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const doc = renderRulesDoc();
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(file, 'utf8');
    } catch {}
    if (current.replace(/\r\n/g, '\n') !== doc) {
      process.stderr.write('docs/rules.md is out of date. Run: npm run docs:rules\n');
      process.exit(1);
    }
    process.stdout.write('docs/rules.md is up to date.\n');
  } else {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, doc);
    process.stdout.write(`wrote ${path.relative(root, file)}\n`);
  }
}
