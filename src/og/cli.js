import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { renderOgImage, TEMPLATES } from './render.js';

const HELP = `hoistline og: render a preview image from an SVG template

Usage
  hoistline og --title "Page title" [options]
  hoistline og --csv pages.csv [--out-dir og/] [options]

Options
  --title <text>       Main text (required unless --csv)
  --subtitle <text>    Second line
  --site <text>        Site or brand name
  --logo <file>        PNG, JPEG, SVG, WebP or GIF logo
  --bg <hex>           Background color (default #1B2A41)
  --accent <hex>       Accent color (default #F2B705)
  --fg <hex>           Text color (default: picked for contrast with --bg)
  --template <name>    ${Object.keys(TEMPLATES).join(', ')} (default masthead), or a .svg/.js/.mjs file
  --width <px>         Default 1200
  --height <px>        Default 630
  --out <file>         Output PNG (default og.png)

Batch
  --csv <file>         One image per row. Columns: file, title, subtitle, and optionally
                       site, logo, bg, accent, fg, template. Flags fill in missing columns.
  --out-dir <dir>      Folder for batch output (default hoistline-og)`;

/**
 * Parse CSV (RFC 4180: quoted fields, doubled quotes, CRLF or LF).
 * @param {string} text
 * @returns {Record<string,string>[]}
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim()));
  if (!nonEmpty.length) return [];
  const header = nonEmpty[0].map((h) => h.trim().toLowerCase());
  return nonEmpty.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/**
 * @param {string[]} args
 * @param {{stdout: NodeJS.WritableStream, stderr: NodeJS.WritableStream, cwd: string}} io
 */
export async function ogMain(args, io) {
  /** @type {Record<string, string|boolean>} */
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > -1) o[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const v = args[++i];
        if (v === undefined) throw usage(`${a} needs a value`);
        o[a.slice(2)] = v;
      }
    } else throw usage(`Unexpected argument: ${a}`);
  }
  const known = new Set(['help', 'title', 'subtitle', 'site', 'logo', 'bg', 'accent', 'fg', 'template', 'width', 'height', 'out', 'csv', 'out-dir']);
  for (const k of Object.keys(o)) if (!known.has(k)) throw usage(`Unknown option for og: --${k}`);
  if (o.help) {
    io.stdout.write(`${HELP}\n`);
    return 0;
  }
  const num = (/** @type {string} */ k) => {
    if (o[k] === undefined) return undefined;
    const n = Number(o[k]);
    if (!Number.isInteger(n) || n < 100 || n > 4000) throw usage(`--${k} must be a whole number between 100 and 4000`);
    return n;
  };
  const shared = {
    subtitle: /** @type {string|undefined} */ (o.subtitle),
    site: /** @type {string|undefined} */ (o.site),
    logo: /** @type {string|undefined} */ (o.logo),
    bg: /** @type {string|undefined} */ (o.bg),
    accent: /** @type {string|undefined} */ (o.accent),
    fg: /** @type {string|undefined} */ (o.fg),
    template: /** @type {string|undefined} */ (o.template),
    width: num('width'),
    height: num('height'),
    cwd: io.cwd
  };

  if (o.csv) {
    const csvPath = path.resolve(io.cwd, String(o.csv));
    let text;
    try {
      text = await readFile(csvPath, 'utf8');
    } catch {
      throw usage(`Cannot read CSV: ${csvPath}`);
    }
    const rows = parseCsv(text);
    if (!rows.length) throw usage(`${csvPath} has no data rows`);
    const outDir = path.resolve(io.cwd, String(o['out-dir'] || 'hoistline-og'));
    await mkdir(outDir, { recursive: true });
    let n = 0;
    for (const [idx, row] of rows.entries()) {
      if (!row.title) throw usage(`Row ${idx + 2} in ${path.basename(csvPath)} has no title`);
      const name = (row.file || row.slug || slugify(row.title)).replace(/[\\/]/g, '-');
      const file = path.join(outDir, name.toLowerCase().endsWith('.png') ? name : `${name}.png`);
      const png = await renderOgImage({
        ...shared,
        title: row.title,
        subtitle: row.subtitle || shared.subtitle,
        site: row.site || shared.site,
        logo: row.logo || shared.logo,
        bg: row.bg || shared.bg,
        accent: row.accent || shared.accent,
        fg: row.fg || shared.fg,
        template: row.template || shared.template
      });
      await writeFile(file, png);
      io.stdout.write(`wrote ${path.relative(io.cwd, file) || file}\n`);
      n++;
    }
    io.stdout.write(`${n} image${n === 1 ? '' : 's'} rendered.\n`);
    return 0;
  }

  if (!o.title) throw usage('--title is required. Run hoistline og --help.');
  const out = path.resolve(io.cwd, String(o.out || 'og.png'));
  const png = await renderOgImage({ ...shared, title: String(o.title) });
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, png);
  io.stdout.write(`wrote ${path.relative(io.cwd, out) || out} (${shared.width || 1200}x${shared.height || 630})\n`);
  return 0;
}

/** @param {string} s */
function slugify(s) {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'og'
  );
}

/** @param {string} message */
function usage(message) {
  const err = new Error(message);
  /** @type {any} */ (err).code = 'USAGE';
  return err;
}
