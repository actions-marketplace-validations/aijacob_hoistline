/** URL helpers shared by the checks. */

const TRACKING = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|igshid|ref)$/i;

/**
 * @param {string} value
 * @param {string} [base]
 * @returns {URL|null}
 */
export function toUrl(value, base) {
  try {
    return base ? new URL(value, base) : new URL(value);
  } catch {
    return null;
  }
}

/** @param {string} value */
export function isAbsoluteHttp(value) {
  return /^https?:\/\//i.test(value || '');
}

/**
 * Normalise a URL for comparison: lower-case host, no default port, no
 * fragment, no tracking parameters, no trailing slash on the path.
 * @param {string} value
 * @param {string} [base]
 */
export function normalizeUrl(value, base) {
  const u = toUrl(value, base);
  if (!u) return value;
  u.hash = '';
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING.test(key)) u.searchParams.delete(key);
  }
  let path = u.pathname.replace(/\/+$/, '');
  if (path === '') path = '';
  const search = u.searchParams.toString();
  return `${u.protocol}//${u.host.toLowerCase()}${path}${search ? `?${search}` : ''}`;
}

/** @param {string} host */
export function stripWww(host) {
  return host.toLowerCase().replace(/^www\./, '');
}

/** @param {string} value */
export function displayHost(value) {
  const u = toUrl(value);
  return u ? stripWww(u.host) : value;
}

/**
 * Character count that treats emoji and combined characters as one.
 * @param {string} s
 */
export function visibleLength(s) {
  if (!s) return 0;
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let n = 0;
  for (const _ of seg.segment(s)) n++;
  return n;
}

/**
 * @param {string} s
 * @param {number} max
 */
export function truncateVisible(s, max) {
  if (!s || visibleLength(s) <= max) return s;
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let out = '';
  let n = 0;
  for (const { segment } of seg.segment(s)) {
    if (n >= max - 1) break;
    out += segment;
    n++;
  }
  return out.trimEnd() + '…';
}
