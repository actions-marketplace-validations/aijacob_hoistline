import { readFile } from 'node:fs/promises';
import { fetchUrl, mapLimit } from './http.js';
import { decodeHtml, parseHtml, first, PREVIEW_KEYS } from './parse.js';
import { parseRobots } from './robots.js';
import { readSitemap } from './sitemap.js';
import { checkImage } from './image.js';
import { selectPlatforms, withTruncation, CACHE_NOTES } from './platforms.js';
import { usage } from './config.js';
import { SEVERITY_RANK } from './rules.js';
import { buildFix } from './fixes.js';
import { VERSION } from './version.js';
import {
  analyzeFetches,
  analyzeRobots,
  analyzeBotDiff,
  analyzeTags,
  analyzeImage,
  analyzeText,
  analyzeConsistency,
  buildPreviews,
  analyzeDuplicates,
  finding,
  listNames
} from './analyze.js';
import { toUrl } from './urls.js';

/**
 * Resolve the list of page URLs from config: urls, a list file and a sitemap.
 * @param {import('./config.js').Config} config
 */
export async function resolveTargets(config) {
  /** @type {string[]} */
  const urls = [...config.urls];
  /** @type {string[]} */
  const notes = [];
  if (config.list) {
    let text;
    try {
      text = await readFile(config.list, 'utf8');
    } catch {
      throw usage(`Cannot read URL list: ${config.list}`);
    }
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (t && !t.startsWith('#')) urls.push(t);
    }
  }
  for (const u of urls) {
    if (!/^https?:\/\//i.test(u)) throw usage(`Not an absolute http(s) URL: ${u}`);
  }
  if (config.sitemap) {
    if (!/^https?:\/\//i.test(config.sitemap)) throw usage(`Sitemap must be an absolute http(s) URL: ${config.sitemap}`);
    const room = Math.max(0, config.maxPages - urls.length);
    const sm = await readSitemap(config.sitemap, { max: room, timeoutMs: config.timeoutMs });
    urls.push(...sm.urls);
    notes.push(...sm.errors.map((e) => `Sitemap: ${e}`));
    if (sm.urls.length >= room && room > 0) notes.push(`Stopped at --max-pages ${config.maxPages}.`);
  }
  const ignored = config.ignore.map(toMatcher);
  const unique = [...new Set(urls)].filter((u) => !ignored.some((m) => m(u)));
  if (unique.length > config.maxPages) notes.push(`Checking the first ${config.maxPages} of ${unique.length} URLs (--max-pages).`);
  return { urls: unique.slice(0, config.maxPages), notes };
}

/** @param {string} pattern */
function toMatcher(pattern) {
  const m = /^\/(.+)\/([a-z]*)$/.exec(pattern);
  if (m) {
    const re = new RegExp(m[1], m[2]);
    return (/** @type {string} */ u) => re.test(u);
  }
  return (/** @type {string} */ u) => u.includes(pattern);
}

/**
 * Check every target URL as every selected platform crawler.
 * @param {import('./config.js').Config} config
 * @param {{onProgress?: (msg: string) => void}} [hooks]
 */
export async function runCheck(config, hooks = {}) {
  const started = new Date();
  const platforms = withTruncation(selectPlatforms(config.platforms), config.truncation);
  const { urls, notes } = await resolveTargets(config);
  if (!urls.length) throw usage('No URLs to check. Pass a URL, --list or --sitemap.');

  const robotsCache = new Map();
  /** @type {Map<string, Promise<{result: import('./image.js').ImageResult, buffer: Buffer}>>} */
  const imageCache = new Map();
  const ref = platforms[0];

  const getRobots = (/** @type {string} */ origin) => {
    if (!robotsCache.has(origin)) {
      robotsCache.set(
        origin,
        fetchUrl(`${origin}/robots.txt`, { ua: 'hoistline (+https://github.com/aijacob/hoistline)', timeoutMs: config.timeoutMs, accept: 'text/plain,*/*' }).then((r) =>
          r.status === 200 && /text\/plain|^$/.test((r.headers['content-type'] || '').split(';')[0]) ? parseRobots(r.body.toString('utf8')) : null
        )
      );
    }
    return robotsCache.get(origin);
  };
  const getImage = (/** @type {string} */ url) => {
    if (!imageCache.has(url)) imageCache.set(url, checkImage(url, { ua: ref.ua, timeoutMs: config.timeoutMs }));
    return /** @type {Promise<any>} */ (imageCache.get(url));
  };

  let renderer = null;
  if (config.rendered) renderer = await openRenderer();

  try {
    const pages = await mapLimit(urls, Math.max(1, Math.ceil(config.concurrency / 2)), async (url, idx) => {
      hooks.onProgress?.(`[${idx + 1}/${urls.length}] ${url}`);
      return checkPage(url, { config, platforms, getRobots, getImage, renderer });
    });

    // Cross-page duplicates.
    const dupes = analyzeDuplicates(
      pages.filter((p) => p.parsedOk).map((p) => ({ url: p.url, finalUrl: p.finalUrl, title: p.previewTitle, description: p.previewDescription }))
    );
    for (const p of pages) p.findings.push(...(dupes.get(p.url) || []));

    // Rule overrides, then fixes and sorting.
    for (const p of pages) {
      p.findings = applyOverrides(p.findings, config.rules);
      p.findings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.rule.localeCompare(b.rule));
      p.fix = buildFix({ url: p.url, finalUrl: p.finalUrl, parsed: p._parsed, findings: p.findings, image: p._ogImage });
      delete p._parsed;
      delete p._ogImage;
      delete p.parsedOk;
      delete p.previewTitle;
      delete p.previewDescription;
    }

    const counts = { error: 0, warning: 0, info: 0 };
    for (const p of pages) for (const f of p.findings) counts[f.severity]++;
    const report = {
      tool: { name: 'hoistline', version: VERSION },
      startedAt: started.toISOString(),
      finishedAt: new Date().toISOString(),
      options: {
        platforms: platforms.map((p) => p.id),
        rendered: config.rendered,
        whatsappMaxKb: config.whatsappMaxKb,
        lateTagKb: config.lateTagKb,
        failOn: config.failOn
      },
      platforms: platforms.map((p) => ({ id: p.id, name: p.name, userAgent: p.ua, titleMax: p.titleMax, descriptionMax: p.descriptionMax, aspect: p.aspect })),
      notes,
      summary: { pages: pages.length, ...counts },
      pages
    };
    // Image bytes for the HTML report, kept out of JSON output.
    const images = new Map();
    for (const [url, pr] of imageCache) {
      const { result, buffer } = await pr;
      images.set(url, { result, buffer });
    }
    Object.defineProperty(report, 'imageData', { value: images, enumerable: false });
    return report;
  } finally {
    if (renderer) await renderer.close();
  }
}

/**
 * @param {string} url
 * @param {{config: import('./config.js').Config, platforms: import('./platforms.js').Platform[], getRobots: (o: string) => any, getImage: (u: string) => Promise<any>, renderer: any}} ctx
 */
async function checkPage(url, ctx) {
  const { config, platforms } = ctx;
  const fetchList = await mapLimit(platforms, config.concurrency, (p) =>
    fetchUrl(url, { ua: p.ua, timeoutMs: config.timeoutMs, maxBytes: 5 * 1024 * 1024 })
  );
  /** @type {Record<string, import('./http.js').FetchResult>} */
  const fetches = {};
  platforms.forEach((p, i) => (fetches[p.id] = fetchList[i]));

  const { findings, states, reference } = analyzeFetches(fetches, platforms);

  /** @type {Record<string, import('./parse.js').ParsedPage|null>} */
  const parsedBy = {};
  for (const p of platforms) {
    const f = fetches[p.id];
    parsedBy[p.id] = states[p.id].state === 'ok' && f.body.length ? parseHtml(decodeHtml(f.body, f.headers['content-type'])) : null;
  }
  const refFetch = reference ? fetches[reference] : fetches[platforms[0].id];
  const finalUrl = refFetch.finalUrl;
  const parsed = reference ? parsedBy[reference] : null;

  if (refFetch.redirects.length) {
    const chain = [...refFetch.redirects.map((r) => `${r.url} (${r.status})`), finalUrl].join(' -> ');
    findings.push(finding('redirect-chain', `${refFetch.redirects.length} redirect${refFetch.redirects.length > 1 ? 's' : ''}: ${chain}`, { data: { redirects: refFetch.redirects } }));
  }

  // robots.txt for every platform.
  const origin = toUrl(finalUrl)?.origin;
  const robots = origin ? await ctx.getRobots(origin) : null;
  const robotsFindings = analyzeRobots(robots, fetches, platforms, url);
  findings.push(...robotsFindings);
  const robotsBlocked = new Set(robotsFindings.flatMap((f) => f.platforms || []));

  /** @type {Map<string, import('./image.js').ImageResult>} */
  const images = new Map();
  /** @type {any[]} */
  const imageList = [];
  let ogImageResult = null;

  if (parsed) {
    findings.push(...analyzeBotDiff(parsedBy, platforms));
    findings.push(...analyzeTags(parsed, platforms, { lateTagKb: config.lateTagKb }));
    findings.push(...analyzeText(parsed, platforms, finalUrl));
    findings.push(...analyzeConsistency(parsed, finalUrl));

    // Images: every distinct image any platform would use.
    const fields = [
      ['og:image', first(parsed, 'og:image')],
      ['twitter:image', first(parsed, 'twitter:image')]
    ];
    const seen = new Set();
    for (const [field, raw] of fields) {
      if (!raw) continue;
      const abs = toUrl(raw, finalUrl)?.toString();
      if (!abs || !/^https?:/i.test(abs)) continue;
      const declaredWidth = Number(first(parsed, 'og:image:width')) || null;
      const declaredHeight = Number(first(parsed, 'og:image:height')) || null;
      if (seen.has(abs)) {
        // Same file as og:image: URL checks still apply, but do not repeat file findings.
        continue;
      }
      seen.add(abs);
      const { result } = await ctx.getImage(abs);
      images.set(abs, result);
      imageList.push({ field, ...result });
      if (field === 'og:image') ogImageResult = result;
      findings.push(
        ...analyzeImage(/** @type {string} */ (field), /** @type {string} */ (raw), result, {
          pageUrl: finalUrl,
          declaredWidth,
          declaredHeight,
          whatsappMaxKb: config.whatsappMaxKb
        })
      );
    }

    if (ctx.renderer) {
      const rendered = await ctx.renderer.render(finalUrl);
      if (rendered.error) {
        findings.push(finding('crawler-error', `Rendering with Playwright failed: ${rendered.error}`, { platforms: [] }));
      } else {
        const r = parseHtml(rendered.html);
        const jsOnly = PREVIEW_KEYS.filter((k) => first(r, k) && !first(parsed, k));
        if (!parsed.canonical.length && r.canonical.length) jsOnly.push('canonical');
        if (jsOnly.length) {
          findings.push(finding('js-only-tag', `${listNames(jsOnly)} ${jsOnly.length > 1 ? 'appear' : 'appears'} only after JavaScript runs.`, { data: { keys: jsOnly } }));
        }
      }
    }
  }

  const previews = buildPreviews(parsed, platforms, { pageUrl: url, finalUrl, states, images, robotsBlocked });

  /** @type {Record<string, string|null>} */
  const tags = {};
  if (parsed) for (const k of [...PREVIEW_KEYS, 'title']) tags[k] = first(parsed, k);
  if (parsed) tags.canonical = parsed.canonical.find((c) => c.value)?.value || null;

  const cacheHints = platforms.map((p) =>
    p.debugger ? { platform: p.id, name: p.name, label: p.debugger.label, url: p.debugger.url(finalUrl) } : { platform: p.id, name: p.name, note: CACHE_NOTES[/** @type {keyof typeof CACHE_NOTES} */ (p.id)] }
  );

  /** @type {Record<string, any>} */
  const fetchSummary = {};
  for (const p of platforms) {
    const f = fetches[p.id];
    fetchSummary[p.id] = {
      status: f.status,
      state: states[p.id].state,
      reason: states[p.id].reason || null,
      vendor: states[p.id].vendor || null,
      finalUrl: f.finalUrl,
      ms: f.ms,
      bytes: f.body.length,
      truncated: f.truncated
    };
  }

  return {
    url,
    finalUrl,
    status: refFetch.status,
    redirects: refFetch.redirects,
    reference,
    fetches: fetchSummary,
    tags,
    images: imageList,
    previews,
    findings,
    fix: null,
    cacheHints,
    _parsed: parsed,
    _ogImage: ogImageResult,
    parsedOk: Boolean(parsed),
    previewTitle: parsed ? first(parsed, 'og:title') || first(parsed, 'title') : null,
    previewDescription: parsed ? first(parsed, 'og:description') || first(parsed, 'description') : null
  };
}

/**
 * @param {import('./analyze.js').Finding[]} findings
 * @param {Record<string, string>} overrides
 */
function applyOverrides(findings, overrides) {
  return findings
    .filter((f) => overrides[f.rule] !== 'off')
    .map((f) => (overrides[f.rule] ? { ...f, severity: /** @type {any} */ (overrides[f.rule]) } : f));
}

/**
 * Highest severity present in a report.
 * @param {{pages: {findings: {severity: string}[]}[]}} report
 */
export function worstSeverity(report) {
  let worst = 0;
  for (const p of report.pages) for (const f of p.findings) worst = Math.max(worst, SEVERITY_RANK[/** @type {'error'} */ (f.severity)]);
  return worst;
}

/**
 * @param {{pages: {findings: {severity: string}[]}[]}} report
 * @param {'error'|'warning'|'info'|'none'} failOn
 */
export function shouldFail(report, failOn) {
  if (failOn === 'none') return false;
  return worstSeverity(report) >= SEVERITY_RANK[failOn];
}

async function openRenderer() {
  let pw;
  try {
    pw = await import('playwright');
  } catch {
    const err = new Error('--rendered needs Playwright. Install it with: npm install --save-dev playwright, then npx playwright install chromium');
    /** @type {any} */ (err).code = 'USAGE';
    throw err;
  }
  const chromium = pw.chromium || pw.default?.chromium;
  let browser;
  try {
    browser = await chromium.launch();
  } catch (first) {
    // Fall back to an installed Google Chrome when Playwright's own browser is missing.
    try {
      browser = await chromium.launch({ channel: 'chrome' });
    } catch {
      const err = new Error(`Could not start Chromium for --rendered: ${/** @type {Error} */ (first).message.split('\n')[0]}. Run: npx playwright install chromium`);
      /** @type {any} */ (err).code = 'USAGE';
      throw err;
    }
  }
  return {
    /** @param {string} url */
    async render(url) {
      const page = await browser.newPage();
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
        return { html: await page.content(), error: null };
      } catch (e) {
        return { html: '', error: /** @type {Error} */ (e).message.split('\n')[0] };
      } finally {
        await page.close();
      }
    },
    async close() {
      await browser.close();
    }
  };
}
