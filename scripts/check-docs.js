// Docs hygiene: no em dashes and no hype words in Markdown, docs and
// user-facing strings. Run with: npm run check:docs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'assets']);
const EXT = new Set(['.md', '.js', '.json', '.yml', '.yaml', '.svg', '.html']);
const HYPE = /\b(blazing(ly)?|revolutionary|game[- ]chang(er|ing)|cutting[- ]edge|supercharge[sd]?|seamless(ly)?|effortless(ly)?|unleash|world[- ]class|next[- ]level|magic(al)?)\b/i;

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return EXT.has(path.extname(name)) ? [full] : [];
  });
}

export function findProblems() {
  const problems = [];
  for (const file of walk(root)) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    if (rel === 'package-lock.json' || rel === 'scripts/check-docs.js') continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (line.includes('—')) problems.push(`${rel}:${i + 1}: em dash`);
      if (rel.endsWith('.md') && HYPE.test(line)) problems.push(`${rel}:${i + 1}: hype word "${HYPE.exec(line)?.[0]}"`);
    });
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = findProblems();
  for (const p of problems) process.stderr.write(`${p}\n`);
  if (problems.length) process.exit(1);
  process.stdout.write('Docs check passed.\n');
}
