import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { RULES_BY_ID } from './rules.js';
import { PLATFORM_IDS } from './platforms.js';

export const CONFIG_FILE = 'hoistline.config.json';

/**
 * @typedef {object} Config
 * @property {string[]} urls
 * @property {string|null} sitemap
 * @property {string|null} list
 * @property {number} maxPages
 * @property {string[]} platforms
 * @property {'error'|'warning'|'info'|'none'} failOn
 * @property {number} timeoutMs
 * @property {number} concurrency
 * @property {boolean} rendered
 * @property {number} whatsappMaxKb
 * @property {number} lateTagKb
 * @property {Record<string,{title?:number, description?:number|null}>} truncation
 * @property {Record<string,'off'|'error'|'warning'|'info'>} rules
 * @property {string[]} ignore
 */

/** @type {Config} */
export const DEFAULTS = {
  urls: [],
  sitemap: null,
  list: null,
  maxPages: 50,
  platforms: [...PLATFORM_IDS],
  failOn: 'error',
  timeoutMs: 10000,
  concurrency: 4,
  rendered: false,
  whatsappMaxKb: 300,
  lateTagKb: 512,
  truncation: {},
  rules: {},
  ignore: []
};

/**
 * Load hoistline.config.json (or an explicit path) and merge with defaults.
 * @param {{configPath?: string|null, cwd?: string}} opts
 * @returns {Promise<{config: Config, file: string|null}>}
 */
export async function loadConfig(opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const file = opts.configPath ? path.resolve(cwd, opts.configPath) : path.join(cwd, CONFIG_FILE);
  if (!existsSync(file)) {
    if (opts.configPath) throw usage(`Config file not found: ${file}`);
    return { config: { ...DEFAULTS }, file: null };
  }
  let raw;
  try {
    raw = JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    throw usage(`Could not parse ${file}: ${/** @type {Error} */ (err).message}`);
  }
  const config = mergeConfig(DEFAULTS, raw, file);
  if (config.list && !path.isAbsolute(config.list)) config.list = path.resolve(path.dirname(file), config.list);
  return { config, file };
}

/**
 * Validate and merge a partial config over a base.
 * @param {Config} base
 * @param {Record<string, any>} partial
 * @param {string} [source]
 * @returns {Config}
 */
export function mergeConfig(base, partial, source = 'config') {
  /** @type {Config} */
  const out = { ...base };
  for (const [key, value] of Object.entries(partial || {})) {
    if (value === undefined) continue;
    switch (key) {
      case '$schema':
        break;
      case 'urls':
      case 'ignore':
        if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) throw usage(`${source}: "${key}" must be an array of strings`);
        out[key] = value;
        break;
      case 'platforms':
        if (!Array.isArray(value)) throw usage(`${source}: "platforms" must be an array`);
        for (const v of value) if (!PLATFORM_IDS.includes(String(v).toLowerCase())) throw usage(`${source}: unknown platform "${v}"`);
        out.platforms = value.map((v) => String(v).toLowerCase());
        break;
      case 'sitemap':
      case 'list':
        if (value !== null && typeof value !== 'string') throw usage(`${source}: "${key}" must be a string`);
        out[key] = value;
        break;
      case 'maxPages':
      case 'timeoutMs':
      case 'concurrency':
      case 'whatsappMaxKb':
      case 'lateTagKb':
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw usage(`${source}: "${key}" must be a positive number`);
        out[key] = value;
        break;
      case 'failOn':
        if (!['error', 'warning', 'info', 'none'].includes(value)) throw usage(`${source}: "failOn" must be error, warning, info or none`);
        out.failOn = value;
        break;
      case 'rendered':
        if (typeof value !== 'boolean') throw usage(`${source}: "rendered" must be true or false`);
        out.rendered = value;
        break;
      case 'truncation':
        if (typeof value !== 'object' || value === null) throw usage(`${source}: "truncation" must be an object`);
        for (const id of Object.keys(value)) if (!PLATFORM_IDS.includes(id)) throw usage(`${source}: unknown platform "${id}" in truncation`);
        out.truncation = value;
        break;
      case 'rules':
        if (typeof value !== 'object' || value === null) throw usage(`${source}: "rules" must be an object`);
        for (const [id, sev] of Object.entries(value)) {
          if (!RULES_BY_ID.has(id)) throw usage(`${source}: unknown rule "${id}"`);
          if (!['off', 'error', 'warning', 'info'].includes(/** @type {string} */ (sev))) throw usage(`${source}: rule "${id}" must be off, error, warning or info`);
        }
        out.rules = { ...base.rules, ...value };
        break;
      default:
        throw usage(`${source}: unknown option "${key}"`);
    }
  }
  return out;
}

/** @param {string} message */
export function usage(message) {
  const err = new Error(message);
  /** @type {any} */ (err).code = 'USAGE';
  return err;
}
