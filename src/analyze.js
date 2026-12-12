import { getRule } from './rules.js';
import { first, resolveChain, previewSignature } from './parse.js';
import { detectFirewall } from './firewall.js';
import { cropFor } from './image.js';
import { isAllowed } from './robots.js';
import {
  isAbsoluteHttp,
  normalizeUrl,
  stripWww,
  toUrl,
  displayHost,
  visibleLength,
  truncateVisible
} from './urls.js';

/**
 * @typedef {object} Finding
 * @property {string} rule
 * @property {'error'|'warning'|'info'} severity
 * @property {string} message
 * @property {string[]} [platforms]
 * @property {string} [field]
 * @property {any} [data]
 */

/**
 * @param {string} ruleId
 * @param {string} message
 * @param {Partial<Finding>} [extra]
 * @returns {Finding}
 */
export function finding(ruleId, message, extra = {}) {
  const rule = getRule(ruleId);
  return { rule: rule.id, severity: rule.severity, message, ...extra };
}

/** @param {string[]} names */
export function listNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const KB = 1024;

/**
 * Classify each platform fetch and pick a reference response for tag checks.
 * @param {Record<string, import('./http.js').FetchResult>} fetches
 * @param {import('./platforms.js').Platform[]} platforms
 */
export function analyzeFetches(fetches, platforms) {
  /** @type {Finding[]} */
  const findings = [];
  /** @type {Record<string, {state:'ok'|'blocked'|'challenged'|'error'|'status', status:number, vendor?:string, reason?:string, contentType:string|null}>} */
  const states = {};
  for (const p of platforms) {
    const f = fetches[p.id];
    const contentType = (f.headers['content-type'] || '').split(';')[0].trim().toLowerCase() || null;
    if (f.status === 0) {
      states[p.id] = { state: 'error', status: 0, reason: f.error || 'network error', contentType };
      continue;
    }
    const fw = detectFirewall(f);
    if (fw) {
      states[p.id] = { state: fw.kind === 'challenge' ? 'challenged' : 'blocked', status: f.status, vendor: fw.vendor, reason: fw.reason, contentType };
      continue;
    }
    if (f.status >= 400) {
      states[p.id] = { state: 'status', status: f.status, reason: `HTTP ${f.status}`, contentType };
      continue;
    }
    states[p.id] = { state: 'ok', status: f.status, contentType };
  }

  const all = platforms.map((p) => states[p.id]);
  const names = (/** @type {(s: any) => boolean} */ pred) => platforms.filter((p) => pred(states[p.id])).map((p) => p.name);

  if (all.every((s) => s.state === 'error')) {
    const reasons = [...new Set(all.map((s) => s.reason))].join(', ');
    findings.push(finding('page-unreachable', `No crawler could fetch the page (${reasons}).`));
  } else if (all.every((s) => s.state === 'status') && new Set(all.map((s) => s.status)).size === 1) {
    findings.push(finding('page-status', `Every crawler gets HTTP ${all[0].status}.`, { data: { status: all[0].status } }));
  } else {
    const challenged = names((s) => s.state === 'challenged');
    if (challenged.length) {
      const vendors = [...new Set(all.filter((s) => s.state === 'challenged').map((s) => s.vendor))].join(', ');
      findings.push(
        finding('crawler-challenged', `${vendors} serves a challenge page to ${listNames(challenged)}.`, {
          platforms: platforms.filter((p) => states[p.id].state === 'challenged').map((p) => p.id)
        })
      );
    }
    const blocked = platforms.filter((p) => states[p.id].state === 'blocked' || states[p.id].state === 'status');
    if (blocked.length) {
      const detail = blocked.map((p) => `${p.name} (${states[p.id].vendor ? `${states[p.id].vendor}, ` : ''}HTTP ${states[p.id].status})`);
      findings.push(finding('crawler-blocked', `Blocked for ${listNames(detail)}.`, { platforms: blocked.map((p) => p.id) }));
    }
    const errored = platforms.filter((p) => states[p.id].state === 'error');
    if (errored.length) {
      const detail = errored.map((p) => `${p.name} (${states[p.id].reason})`);
      findings.push(finding('crawler-error', `Fetch failed for ${listNames(detail)}.`, { platforms: errored.map((p) => p.id) }));
    }
  }

  const ref = platforms.find((p) => states[p.id].state === 'ok' && isHtml(states[p.id].contentType));
  const anyOk = platforms.find((p) => states[p.id].state === 'ok');
  if (!ref && anyOk) {
    findings.push(
      finding('not-html', `The page is served as ${states[anyOk.id].contentType || 'an unknown type'}, not text/html.`)
    );
  }
  return { findings, states, reference: ref ? ref.id : null };
}

/** @param {string|null} ct */
function isHtml(ct) {
  return !ct || ct === 'text/html' || ct === 'application/xhtml+xml';
}

/**
 * robots.txt checks per platform.
 * @param {import('./robots.js').RobotsGroup[]|null} groups
 * @param {Record<string, import('./http.js').FetchResult>} fetches
 * @param {import('./platforms.js').Platform[]} platforms
 * @param {string} pageUrl
 */
export function analyzeRobots(groups, fetches, platforms, pageUrl) {
  /** @type {Finding[]} */
  const findings = [];
  if (!groups) return findings;
  const strict = [];
  const loose = [];
  for (const p of platforms) {
    if (!p.robotsToken) continue;
    const u = toUrl(fetches[p.id]?.finalUrl || pageUrl);
    if (!u) continue;
    const verdict = isAllowed(groups, p.robotsToken, u.pathname + u.search);
    if (verdict.allowed) continue;
    const entry = { p, verdict };
    (p.robotsDocumented ? strict : loose).push(entry);
  }
  const describe = (/** @type {{p:any, verdict:any}[]} */ list) =>
    listNames(list.map(({ p, verdict }) => `${p.name} (${verdict.agent === '*' ? 'User-agent: *' : `User-agent: ${p.robotsToken}`}, ${verdict.rule})`));
  if (strict.length) {
    findings.push(
      finding('robots-blocks-preview', `robots.txt blocks ${describe(strict)}.`, { platforms: strict.map((e) => e.p.id) })
    );
  }
  if (loose.length) {
    findings.push(finding('robots-disallowed', `robots.txt disallows ${describe(loose)}.`, { platforms: loose.map((e) => e.p.id) }));
  }
  return findings;
}

/**
 * Compare preview tags across platform responses.
 * @param {Record<string, import('./parse.js').ParsedPage|null>} parsedBy
 * @param {import('./platforms.js').Platform[]} platforms
 */
export function analyzeBotDiff(parsedBy, platforms) {
  const present = platforms.filter((p) => parsedBy[p.id]);
  if (present.length < 2) return [];
  const sigs = present.map((p) => ({ p, sig: previewSignature(/** @type {any} */ (parsedBy[p.id])) }));
  const base = sigs[0].sig;
  const diffs = [];
  for (const key of Object.keys(base)) {
    const values = new Map();
    for (const { p, sig } of sigs) {
      const v = sig[key] ?? '(missing)';
      if (!values.has(v)) values.set(v, []);
      values.get(v).push(p.name);
    }
    if (values.size > 1) {
      diffs.push(`${key}: ${[...values.entries()].map(([v, ns]) => `${listNames(ns)} ${ns.length > 1 ? 'get' : 'gets'} "${clip(v, 60)}"`).join('; ')}`);
    }
  }
  if (!diffs.length) return [];
  return [finding('bot-html-differs', `Crawlers see different tags. ${diffs.join('. ')}.`, { data: { diffs } })];
}

/** @param {string} s @param {number} n */
function clip(s, n) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/**
 * Tag presence, duplicates and placement.
 * @param {import('./parse.js').ParsedPage} page
 * @param {import('./platforms.js').Platform[]} platforms
 * @param {{lateTagKb: number}} opts
 */
export function analyzeTags(page, platforms, opts) {
  /** @type {Finding[]} */
  const findings = [];
  const has = (/** @type {string} */ key) => Boolean(first(page, key));
  const present = (/** @type {string} */ key) => (page.meta[key] || []).length > 0;

  if (!page.title || !page.title.value) findings.push(finding('missing-title', 'The page has no <title> element.', { field: 'title' }));

  const fallbackNote = (/** @type {'titleFrom'|'descriptionFrom'|'imageFrom'} */ chainKey, /** @type {string} */ field) => {
    const groups = new Map();
    for (const p of platforms) {
      const chain = p[chainKey];
      if (!chain.length) continue;
      const r = resolveChain(page, chain);
      const label = r.value ? `${tagLabel(r.source)} "${clip(r.value, 50)}"` : 'nothing';
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(p.name);
    }
    const parts = [...groups.entries()].map(([label, ns]) => `${listNames(ns)} ${ns.length > 1 ? 'show' : 'shows'} ${label}`);
    return parts.length ? ` Fallback: ${parts.join('; ')}.` : '';
  };

  if (!has('og:title') && !present('og:title')) {
    findings.push(finding('missing-og-title', `og:title is missing.${fallbackNote('titleFrom', 'title')}`, { field: 'og:title' }));
  }
  if (!has('og:description') && !present('og:description')) {
    findings.push(
      finding('missing-og-description', `og:description is missing.${fallbackNote('descriptionFrom', 'description')}`, {
        field: 'og:description'
      })
    );
  }
  const ogImage = first(page, 'og:image');
  if (!ogImage && !present('og:image') && !present('og:image:url')) {
    findings.push(finding('missing-og-image', `og:image is missing.${fallbackNote('imageFrom', 'image')}`, { field: 'og:image' }));
  }
  if (ogImage) {
    if (!has('og:image:width') || !has('og:image:height')) {
      findings.push(
        finding('missing-og-image-dimensions', 'og:image:width or og:image:height is missing.', { field: 'og:image:width' })
      );
    }
    if (!has('og:image:alt')) findings.push(finding('missing-og-image-alt', 'og:image:alt is missing.', { field: 'og:image:alt' }));
    if (!has('og:image:type')) findings.push(finding('missing-og-image-type', 'og:image:type is missing.', { field: 'og:image:type' }));
    if (/^http:\/\//i.test(ogImage) && !has('og:image:secure_url')) {
      findings.push(
        finding('missing-og-image-secure-url', 'og:image uses http and og:image:secure_url is missing.', {
          field: 'og:image:secure_url'
        })
      );
    }
  }
  if (!present('og:url')) findings.push(finding('missing-og-url', 'og:url is missing.', { field: 'og:url' }));
  if (!present('og:type')) findings.push(finding('missing-og-type', 'og:type is missing; platforms assume "website".', { field: 'og:type' }));
  if (!present('og:site_name')) {
    findings.push(finding('missing-og-site-name', 'og:site_name is missing; Slack, Telegram and Discord show the domain instead.', { field: 'og:site_name' }));
  }
  const card = first(page, 'twitter:card');
  if (!present('twitter:card')) {
    findings.push(finding('missing-twitter-card', 'twitter:card is missing; X shows a small summary card.', { field: 'twitter:card' }));
  } else if (card && !['summary', 'summary_large_image', 'app', 'player'].includes(card.toLowerCase())) {
    findings.push(finding('invalid-twitter-card', `twitter:card is "${card}", which X does not recognise.`, { field: 'twitter:card' }));
  }
  if (!present('twitter:image') && ogImage) {
    findings.push(finding('missing-twitter-image', 'twitter:image is missing; X uses og:image.', { field: 'twitter:image' }));
  }
  if (!page.canonical.length) findings.push(finding('missing-canonical', 'The page has no rel="canonical" link.', { field: 'canonical' }));
  if (!page.icons.some((i) => i.rel.split(/\s+/).includes('icon') || i.rel.includes('apple-touch-icon'))) {
    findings.push(finding('missing-favicon', 'No <link rel="icon"> is declared.', { field: 'favicon' }));
  }
  if (!present('theme-color')) findings.push(finding('missing-theme-color', 'theme-color is missing.', { field: 'theme-color' }));

  // Empty and conflicting tags.
  const checked = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type', 'og:site_name', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];
  const empty = checked.filter((k) => present(k) && !(page.meta[k] || []).some((h) => h.value));
  if (empty.length) {
    findings.push(finding('empty-tag', `${listNames(empty)} ${empty.length > 1 ? 'are' : 'is'} present but empty.`, { field: empty[0], data: { keys: empty } }));
  }
  for (const k of ['og:title', 'og:description', 'og:url', 'og:type', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'description']) {
    const values = [...new Set((page.meta[k] || []).map((h) => h.value).filter(Boolean))];
    if (values.length > 1) {
      findings.push(
        finding('conflicting-tag', `${k} appears ${(page.meta[k] || []).length} times with different values: ${values.map((v) => `"${clip(v, 50)}"`).join(', ')}.`, {
          field: k,
          data: { values }
        })
      );
    }
  }

  // Placement.
  const late = [];
  const inBody = [];
  for (const [key, hits] of Object.entries(page.meta)) {
    if (key === 'description' || key === 'theme-color') continue;
    for (const h of hits) {
      if (h.offset > opts.lateTagKb * KB) late.push(`${key} at ${Math.round(h.offset / KB)} KB`);
      if (h.inBody) inBody.push(key);
    }
  }
  if (late.length) {
    findings.push(
      finding('late-meta-tag', `${listNames([...new Set(late)].slice(0, 5))} (page is ${Math.round(page.bytes / KB)} KB; threshold ${opts.lateTagKb} KB).`, {
        data: { tags: late }
      })
    );
  }
  if (inBody.length) {
    findings.push(finding('meta-in-body', `${listNames([...new Set(inBody)])} ${new Set(inBody).size > 1 ? 'appear' : 'appears'} inside <body>.`));
  }
  return findings;
}

/** @param {string|null} source */
function tagLabel(source) {
  if (source === 'title') return '<title>';
  if (source === 'description') return 'meta description';
  return source || '';
}

/**
 * Image findings for one image URL used as a preview image.
 * @param {string} field og:image or twitter:image
 * @param {string} rawValue Value as written in the tag.
 * @param {import('./image.js').ImageResult|null} img
 * @param {{pageUrl: string, declaredWidth: number|null, declaredHeight: number|null, whatsappMaxKb: number}} ctx
 */
export function analyzeImage(field, rawValue, img, ctx) {
  /** @type {Finding[]} */
  const findings = [];
  const page = toUrl(ctx.pageUrl);
  if (!isAbsoluteHttp(rawValue)) {
    findings.push(finding('image-relative-url', `${field} "${clip(rawValue, 80)}" is not an absolute https URL.`, { field }));
  }
  const abs = toUrl(rawValue, ctx.pageUrl);
  if (abs && abs.protocol === 'http:') {
    if (page?.protocol === 'https:') {
      findings.push(finding('image-mixed-content', `${field} is http on an https page: ${abs.toString()}`, { field }));
    } else {
      findings.push(finding('image-not-https', `${field} is served over http: ${abs.toString()}`, { field }));
    }
  }
  if (!img) return findings;
  const where = `${field} ${clip(img.url, 90)}`;
  if (img.status === 0) {
    findings.push(finding('image-unreachable', `${where} could not be downloaded (${img.error}).`, { field }));
    return findings;
  }
  if (img.status === 401 || img.status === 403 || img.loginRedirect) {
    const why = img.loginRedirect ? `redirects to ${clip(img.finalUrl, 80)}` : `returns HTTP ${img.status}`;
    findings.push(finding('image-blocked', `${where} ${why}.`, { field }));
    return findings;
  }
  if (img.status !== 200) {
    findings.push(finding('image-unreachable', `${where} returns HTTP ${img.status}.`, { field }));
    return findings;
  }
  const isImageType = img.contentType?.startsWith('image/');
  if (!isImageType && !img.format) {
    findings.push(finding('image-not-image', `${where} returns ${img.contentType || 'no content type'}, not an image.`, { field }));
    return findings;
  }
  if (!isImageType && img.format) {
    findings.push(finding('image-not-image', `${where} is a ${img.format} file served as ${img.contentType || 'no content type'}.`, { field }));
  }
  if (img.format === 'svg' || img.contentType === 'image/svg+xml') {
    findings.push(finding('image-svg', `${where} is an SVG.`, { field }));
  } else if (img.format && ['avif', 'heic', 'bmp', 'ico', 'isobmff'].includes(img.format)) {
    findings.push(finding('image-format', `${where} is ${img.format.toUpperCase()}.`, { field }));
  } else if (!img.format) {
    findings.push(finding('image-unmeasured', `${where} (${img.contentType}) could not be measured.`, { field }));
  }
  const { width: w, height: h } = img;
  if (w && h) {
    if (w < 200 || h < 200) {
      findings.push(finding('image-too-small', `${where} is ${w}x${h}; platforms ignore images under 200x200.`, { field }));
    } else if (w < 600 || h < 315) {
      findings.push(finding('image-small', `${where} is ${w}x${h}; large cards need at least 600x315 (1200x630 recommended).`, { field }));
    }
    const r = w / h;
    if (img.format !== 'svg' && (r < 1.7 || r > 2.1) && w >= 200 && h >= 200) {
      findings.push(finding('image-aspect', `${where} is ${w}x${h} (ratio ${r.toFixed(2)}:1); platforms crop to about 1.91:1.`, { field }));
    }
    if (field === 'og:image' && ctx.declaredWidth && ctx.declaredHeight && (ctx.declaredWidth !== w || ctx.declaredHeight !== h)) {
      findings.push(
        finding('image-dimensions-mismatch', `Declared ${ctx.declaredWidth}x${ctx.declaredHeight}, measured ${w}x${h}.`, { field })
      );
    }
  }
  if (img.bytes > 5 * KB * KB) {
    findings.push(finding('image-huge-file', `${where} is ${(img.bytes / KB / KB).toFixed(1)} MB.`, { field }));
  } else if (img.bytes > ctx.whatsappMaxKb * KB) {
    findings.push(
      finding('image-large-file', `${where} is ${Math.round(img.bytes / KB)} KB, above the ${ctx.whatsappMaxKb} KB WhatsApp threshold.`, { field })
    );
  }
  return findings;
}

/**
 * Title and description length, and title quality.
 * @param {import('./parse.js').ParsedPage} page
 * @param {import('./platforms.js').Platform[]} platforms
 * @param {string} pageUrl
 */
export function analyzeText(page, platforms, pageUrl) {
  /** @type {Finding[]} */
  const findings = [];
  const titleCut = [];
  const descCut = [];
  for (const p of platforms) {
    const t = resolveChain(page, p.titleFrom).value;
    if (t && visibleLength(t) > p.titleMax) titleCut.push(`${p.name} (~${p.titleMax})`);
    if (p.descriptionMax && p.descriptionFrom.length) {
      const d = resolveChain(page, p.descriptionFrom).value;
      if (d && visibleLength(d) > p.descriptionMax) descCut.push(`${p.name} (~${p.descriptionMax})`);
    }
  }
  const title = resolveChain(page, ['og:title', 'title']).value;
  const desc = resolveChain(page, ['og:description', 'description']).value;
  if (titleCut.length && title) {
    findings.push(finding('title-truncated', `Title is ${visibleLength(title)} characters; cut off on ${listNames(titleCut)}.`));
  }
  if (descCut.length && desc) {
    findings.push(finding('description-truncated', `Description is ${visibleLength(desc)} characters; cut off on ${listNames(descCut)}.`));
  }
  if (title) {
    const siteName = first(page, 'og:site_name');
    const host = displayHost(pageUrl);
    const hostLabel = host.split('.')[0];
    const t = title.trim().toLowerCase();
    if ((siteName && t === siteName.trim().toLowerCase()) || t === host || t === hostLabel) {
      findings.push(finding('title-is-site-name', `The preview title "${title}" is just the site name.`));
    }
  }
  return findings;
}

/**
 * og:url, canonical and final URL agreement.
 * @param {import('./parse.js').ParsedPage} page
 * @param {string} finalUrl
 */
export function analyzeConsistency(page, finalUrl) {
  /** @type {Finding[]} */
  const findings = [];
  const ogUrl = first(page, 'og:url');
  const canonicalRaw = page.canonical.find((c) => c.value)?.value || null;
  const canonical = canonicalRaw ? toUrl(canonicalRaw, finalUrl)?.toString() || null : null;
  const final = toUrl(finalUrl);

  if (ogUrl && !isAbsoluteHttp(ogUrl)) {
    findings.push(finding('relative-url-tag', `og:url "${ogUrl}" is not an absolute URL.`, { field: 'og:url' }));
  }
  const ogAbs = ogUrl ? toUrl(ogUrl, finalUrl)?.toString() || null : null;

  if (ogAbs && canonical && normalizeUrl(ogAbs) !== normalizeUrl(canonical)) {
    findings.push(finding('url-mismatch', `og:url is ${ogAbs} but canonical is ${canonical}.`, { field: 'og:url' }));
  }
  if (canonical && normalizeUrl(canonical) !== normalizeUrl(finalUrl)) {
    findings.push(finding('canonical-mismatch', `Canonical is ${canonical} but the page is served from ${finalUrl}.`, { field: 'canonical' }));
  }
  const hosts = [
    ['final URL', final?.host],
    ['og:url', ogAbs ? toUrl(ogAbs)?.host : null],
    ['canonical', canonical ? toUrl(canonical)?.host : null]
  ].filter(([, h]) => h);
  const bases = new Set(hosts.map(([, h]) => stripWww(/** @type {string} */ (h))));
  const exact = new Set(hosts.map(([, h]) => /** @type {string} */ (h).toLowerCase()));
  if (bases.size === 1 && exact.size > 1) {
    findings.push(finding('mixed-www', `Hosts disagree: ${hosts.map(([n, h]) => `${n} ${h}`).join(', ')}.`));
  }
  if (final?.protocol === 'https:') {
    const insecure = [];
    if (ogAbs && /^http:/i.test(ogAbs)) insecure.push('og:url');
    if (canonical && /^http:/i.test(canonical)) insecure.push('canonical');
    if (insecure.length) findings.push(finding('insecure-url-tag', `${listNames(insecure)} ${insecure.length > 1 ? 'use' : 'uses'} http on an https page.`));
  }
  return findings;
}

/**
 * What each platform would show.
 * @param {import('./parse.js').ParsedPage|null} page
 * @param {import('./platforms.js').Platform[]} platforms
 * @param {{pageUrl: string, finalUrl: string, states: Record<string, any>, images: Map<string, import('./image.js').ImageResult>, robotsBlocked: Set<string>}} ctx
 */
export function buildPreviews(page, platforms, ctx) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const p of platforms) {
    const state = ctx.states[p.id];
    if (!page || !state || state.state !== 'ok') {
      out[p.id] = {
        platform: p.id,
        name: p.name,
        card: 'blocked',
        reason: state ? describeState(state) : 'not fetched'
      };
      continue;
    }
    const t = resolveChain(page, p.titleFrom);
    const d = p.descriptionFrom.length ? resolveChain(page, p.descriptionFrom) : { value: null, source: null };
    const i = resolveChain(page, p.imageFrom);
    const imageUrl = i.value ? toUrl(i.value, ctx.finalUrl)?.toString() || null : null;
    const img = imageUrl ? ctx.images.get(imageUrl) || null : null;
    const imageOk = Boolean(img && img.status === 200 && img.width && img.height && img.format !== 'svg' && img.width >= 200 && img.height >= 200);
    const twitterCard = (first(page, 'twitter:card') || '').toLowerCase();
    const small = p.id === 'x' && twitterCard !== 'summary_large_image';
    const crop = imageOk && img ? cropFor(img, p, { small }) : null;
    const icon = page.icons.find((x) => x.rel.split(/\s+/).includes('icon')) || page.icons[0];
    out[p.id] = {
      platform: p.id,
      name: p.name,
      card: imageOk ? crop?.layout || 'large' : 'text',
      title: t.value ? truncateVisible(t.value, p.titleMax) : null,
      titleFull: t.value,
      titleSource: t.source,
      description: d.value && p.descriptionMax ? truncateVisible(d.value, p.descriptionMax) : null,
      descriptionSource: d.source,
      image: imageOk ? imageUrl : null,
      imageSource: i.source,
      imageProblem: i.value && !imageOk ? 'image not usable' : null,
      crop,
      siteName: p.showsSiteName ? first(page, 'og:site_name') || displayHost(ctx.finalUrl) : null,
      domain: displayHost(ctx.finalUrl),
      favicon: p.showsFavicon && icon ? toUrl(icon.href, ctx.finalUrl)?.toString() || null : null,
      themeColor: p.id === 'discord' ? first(page, 'theme-color') : null,
      robotsBlocked: ctx.robotsBlocked.has(p.id)
    };
  }
  return out;
}

/** @param {any} state */
function describeState(state) {
  if (state.state === 'challenged') return `${state.vendor} challenge (HTTP ${state.status})`;
  if (state.state === 'blocked') return `${state.vendor} block (HTTP ${state.status})`;
  if (state.state === 'status') return `HTTP ${state.status}`;
  if (state.state === 'error') return state.reason;
  return 'unavailable';
}

/**
 * Cross-page duplicates.
 * @param {{url:string, finalUrl?:string, title:string|null, description:string|null}[]} pages
 * @returns {Map<string, Finding[]>}
 */
export function analyzeDuplicates(pages) {
  /** @type {Map<string, Finding[]>} */
  const out = new Map();
  const push = (/** @type {string} */ url, /** @type {Finding} */ f) => {
    if (!out.has(url)) out.set(url, []);
    out.get(url)?.push(f);
  };
  for (const [key, ruleId, label] of /** @type {const} */ ([
    ['title', 'duplicate-title', 'title'],
    ['description', 'duplicate-description', 'description']
  ])) {
    const groups = new Map();
    for (const p of pages) {
      const v = p[key];
      if (!v) continue;
      const norm = v.trim().toLowerCase();
      if (!groups.has(norm)) groups.set(norm, []);
      groups.get(norm).push(p);
    }
    for (const [, members] of groups) {
      // Requested URLs that redirect to the same page are one page, not duplicates.
      const finals = new Set(members.map((/** @type {any} */ m) => m.finalUrl || m.url));
      if (finals.size < 2) continue;
      for (const m of members) {
        const url = m.url;
        const others = [...new Set(members.filter((/** @type {any} */ o) => (o.finalUrl || o.url) !== (m.finalUrl || m.url)).map((/** @type {any} */ o) => o.url))];
        const shown = others.slice(0, 3).join(', ') + (others.length > 3 ? ` and ${others.length - 3} more` : '');
        push(url, finding(ruleId, `Same ${label} as ${shown}.`, { data: { others } }));
      }
    }
  }
  return out;
}
