// Generate docs/rules.md from src/rules.js: node scripts/gen-rules-doc.js
// Pass --check to fail when the file is out of date instead of writing it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES } from '../src/rules.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'docs', 'rules.md');
const readme = path.join(root, 'README.md');
const START = '<!-- rules:start -->';
const END = '<!-- rules:end -->';

/** The rules table embedded in README.md between the markers. */
export function renderReadmeRules() {
  const out = [START, '', '| Rule | Severity | What it catches |', '| --- | --- | --- |'];
  for (const r of RULES) out.push(`| [\`${r.id}\`](docs/rules.md#${r.id}) | ${r.severity} | ${r.summary} |`);
  out.push('', END);
  return out.join('\n');
}

/** @param {string} text */
export function withReadmeRules(text) {
  const a = text.indexOf(START);
  const b = text.indexOf(END);
  if (a === -1 || b === -1) return text;
  return text.slice(0, a) + renderReadmeRules() + text.slice(b + END.length);
}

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
  const readText = (/** @type {string} */ f) => {
    try {
      return readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    } catch {
      return '';
    }
  };
  const currentReadme = readText(readme);
  const nextReadme = withReadmeRules(currentReadme);
  if (process.argv.includes('--check')) {
    if (readText(file) !== doc || currentReadme !== nextReadme) {
      process.stderr.write('docs/rules.md or the README rules table is out of date. Run: npm run docs:rules\n');
      process.exit(1);
    }
    process.stdout.write('docs/rules.md and the README rules table are up to date.\n');
  } else {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, doc);
    if (currentReadme && currentReadme !== nextReadme) writeFileSync(readme, nextReadme);
    process.stdout.write(`wrote ${path.relative(root, file)} and the README rules table\n`);
  }
}
