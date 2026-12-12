import { gunzipSync } from 'node:zlib';
import { fetchUrl } from './http.js';

/**
 * Collect page URLs from a sitemap or sitemap index, depth first, up to max.
 * WordPress (Yoast, Rank Math, core wp-sitemap.xml) serves sitemap indexes,
 * so nested sitemaps are followed.
 * @param {string} url
 * @param {{max: number, timeoutMs: number, ua?: string}} opts
 * @returns {Promise<{urls: string[], errors: string[]}>}
 */
export async function readSitemap(url, opts) {
  /** @type {string[]} */
  const urls = [];
  /** @type {string[]} */
  const errors = [];
  const seen = new Set();

  /** @param {string} sitemapUrl @param {number} depth */
  async function visit(sitemapUrl, depth) {
    if (urls.length >= opts.max || seen.has(sitemapUrl) || depth > 3) return;
    seen.add(sitemapUrl);
    const res = await fetchUrl(sitemapUrl, {
      timeoutMs: opts.timeoutMs,
      ua: opts.ua || 'hoistline (+https://github.com/aijacob/hoistline)',
      accept: 'application/xml,text/xml;q=0.9,*/*;q=0.8',
      maxBytes: 50 * 1024 * 1024
    });
    if (res.error || res.status !== 200) {
      errors.push(`${sitemapUrl}: ${res.error || `HTTP ${res.status}`}`);
      return;
    }
    let body = res.body;
    if (body[0] === 0x1f && body[1] === 0x8b) body = gunzipSync(body);
    const xml = body.toString('utf8');
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decodeXml(m[1]));
    if (/<sitemapindex[\s>]/i.test(xml)) {
      for (const child of locs) {
        if (urls.length >= opts.max) break;
        await visit(new URL(child, sitemapUrl).toString(), depth + 1);
      }
      return;
    }
    if (!/<urlset[\s>]/i.test(xml)) {
      errors.push(`${sitemapUrl}: not a sitemap (no <urlset> or <sitemapindex>)`);
      return;
    }
    for (const loc of locs) {
      if (urls.length >= opts.max) break;
      const abs = new URL(loc, sitemapUrl).toString();
      if (!urls.includes(abs)) urls.push(abs);
    }
  }

  await visit(url, 0);
  return { urls, errors };
}

/** @param {string} s */
function decodeXml(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
