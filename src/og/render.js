import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TEMPLATES, autoForeground, escXml, fit } from './templates.js';

export { TEMPLATES };

const FONT_DIR = fileURLToPath(new URL('../../assets/fonts/', import.meta.url));
const FONTS = [path.join(FONT_DIR, 'Inter-Regular.otf'), path.join(FONT_DIR, 'Inter-Bold.otf')];

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif' };

/**
 * @typedef {object} OgOptions
 * @property {string} title
 * @property {string} [subtitle]
 * @property {string} [site]
 * @property {string} [bg]
 * @property {string} [accent]
 * @property {string} [fg]
 * @property {string} [logo] Path to a PNG, JPEG or SVG logo.
 * @property {string} [template] Built-in name or path to a .svg or .js/.mjs template.
 * @property {number} [width]
 * @property {number} [height]
 * @property {string} [cwd]
 */

/**
 * Load a logo file as a data URI.
 * @param {string} file
 */
async function logoDataUri(file) {
  const ext = path.extname(file).toLowerCase();
  const mime = MIME[/** @type {keyof typeof MIME} */ (ext)];
  if (!mime) throw usage(`Logo must be PNG, JPEG, SVG, WebP or GIF: ${file}`);
  let buf;
  try {
    buf = await readFile(file);
  } catch {
    throw usage(`Cannot read logo: ${file}`);
  }
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/** @param {string} v @param {string} name */
function color(v, name) {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) throw usage(`--${name} must be a hex color like #1B2A41, got "${v}"`);
  return v;
}

/**
 * Build the SVG for an OG image.
 * @param {OgOptions} opts
 * @returns {Promise<string>}
 */
export async function buildOgSvg(opts) {
  if (!opts.title) throw usage('--title is required');
  const cwd = opts.cwd || process.cwd();
  const width = opts.width || 1200;
  const height = opts.height || 630;
  const bg = color(opts.bg || '#1B2A41', 'bg');
  const data = {
    title: opts.title,
    subtitle: opts.subtitle || '',
    site: opts.site || '',
    bg,
    accent: color(opts.accent || '#F2B705', 'accent'),
    fg: opts.fg ? color(opts.fg, 'fg') : autoForeground(bg),
    logo: opts.logo ? await logoDataUri(path.resolve(cwd, opts.logo)) : null,
    width,
    height
  };
  const name = opts.template || 'masthead';
  if (name in TEMPLATES) return TEMPLATES[/** @type {keyof typeof TEMPLATES} */ (name)](data);

  const file = path.resolve(cwd, name);
  const ext = path.extname(file).toLowerCase();
  if (ext === '.js' || ext === '.mjs') {
    let mod;
    try {
      mod = await import(pathToFileURL(file).href);
    } catch (e) {
      throw usage(`Cannot load template ${file}: ${/** @type {Error} */ (e).message}`);
    }
    const fn = mod.default || mod.template;
    if (typeof fn !== 'function') throw usage(`Template ${file} must export a default function that returns an SVG string`);
    return String(await fn({ ...data, helpers: { fit, escXml } }));
  }
  if (ext === '.svg') {
    let text;
    try {
      text = await readFile(file, 'utf8');
    } catch {
      throw usage(`Cannot read template: ${file}`);
    }
    const lines = fit(data.title, { max: Math.round(height * 0.11), min: Math.round(height * 0.11), maxWidth: width * 0.84, maxLines: 3, bold: true }).lines;
    /** @type {Record<string, string>} */
    const tokens = {
      title: escXml(data.title),
      subtitle: escXml(data.subtitle),
      site: escXml(data.site),
      bg: data.bg,
      accent: data.accent,
      fg: data.fg,
      logo: data.logo || '',
      width: String(width),
      height: String(height),
      titleLine1: escXml(lines[0] || ''),
      titleLine2: escXml(lines[1] || ''),
      titleLine3: escXml(lines[2] || '')
    };
    return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in tokens ? tokens[k] : m));
  }
  throw usage(`Unknown template "${name}". Built-in: ${Object.keys(TEMPLATES).join(', ')}, or a path to a .svg, .js or .mjs file.`);
}

/**
 * Render an OG image to PNG bytes.
 * @param {OgOptions} opts
 * @returns {Promise<Buffer>}
 */
export async function renderOgImage(opts) {
  const svg = await buildOgSvg(opts);
  const { Resvg } = await import('@resvg/resvg-js');
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: opts.width || 1200 },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' },
    background: 'rgba(0,0,0,0)'
  });
  return resvg.render().asPng();
}

/** @param {string} message */
function usage(message) {
  const err = new Error(message);
  /** @type {any} */ (err).code = 'USAGE';
  return err;
}
