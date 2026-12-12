import { startFixtureServer } from './server.js';
import { runCheck } from '../../src/check.js';
import { DEFAULTS, mergeConfig } from '../../src/config.js';

/** Start the fixture server; base uses localhost so www variants parse. */
export async function fixtureSite() {
  const server = await startFixtureServer();
  return { ...server, base: server.base.replace('127.0.0.1', 'localhost') };
}

/**
 * Run hoistline against fixture paths.
 * @param {string} base
 * @param {string[]} paths
 * @param {Record<string, any>} [extra]
 */
export async function check(base, paths, extra = {}) {
  const config = mergeConfig(DEFAULTS, { urls: paths.map((p) => base + p), timeoutMs: 4000, ...extra });
  return runCheck(config);
}

/**
 * Rule ids reported for a page.
 * @param {any} report
 * @param {number} [i]
 */
export function rules(report, i = 0) {
  return report.pages[i].findings.map((/** @type {any} */ f) => f.rule);
}

/**
 * @param {any} report
 * @param {string} rule
 * @param {number} [i]
 */
export function findingFor(report, rule, i = 0) {
  return report.pages[i].findings.find((/** @type {any} */ f) => f.rule === rule);
}
