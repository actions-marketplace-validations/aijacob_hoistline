import { Parser } from 'htmlparser2';

/** Tags hoistline cares about, keyed by lower-cased property or name. */
export const PREVIEW_KEYS = [
  'og:title',
  'og:description',
  'og:image',
  'og:image:url',
  'og:image:secure_url',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'og:image:type',
  'og:url',
  'og:type',
  'og:site_name',
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
  'twitter:image:alt',
  'twitter:site',
  'description',
  'theme-color'
];

/**
 * @typedef {object} TagHit
 * @property {string} value
 * @property {number} offset Byte offset of the tag in the document.
 * @property {boolean} inBody
 */

/**
 * @typedef {object} ParsedPage
 * @property {TagHit|null} title
 * @property {Record<string, TagHit[]>} meta
 * @property {TagHit[]} canonical
 * @property {{href:string, rel:string, sizes:string|null, offset:number}[]} icons
 * @property {number} bytes Size of the HTML in bytes.
 * @property {number|null} headEnd Byte offset of </head> or <body>, if found.
 */

/**
 * Decode an HTML body using the charset from Content-Type or a meta charset.
 * @param {Buffer} buf
 * @param {string} [contentType]
 */
export function decodeHtml(buf, contentType = '') {
  let charset = /charset=([^;\s]+)/i.exec(contentType)?.[1];
  if (!charset) {
    const head = buf.subarray(0, 2048).toString('latin1');
    charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset ? charset.toLowerCase() : 'utf-8').decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

/**
 * Parse an HTML string the way a crawler does: no JavaScript, just tags.
 * @param {string} html
 * @returns {ParsedPage}
 */
export function parseHtml(html) {
  /** @type {{kind:string, key?:string, value:string, charIndex:number, inBody:boolean, extra?:any}[]} */
  const hits = [];
  let inBody = false;
  let inTitle = false;
  let titleText = '';
  let titleIndex = -1;
  let titleDone = false;
  let headEndChar = null;

  const parser = new Parser(
    {
      onopentag(name, attrs) {
        const at = parser.startIndex;
        if (name === 'body' && !inBody) {
          inBody = true;
          if (headEndChar === null) headEndChar = at;
        }
        if (name === 'title' && !titleDone && !inBody) {
          inTitle = true;
          titleIndex = at;
          titleText = '';
          return;
        }
        if (name === 'meta') {
          const key = (attrs.property || attrs.name || '').trim().toLowerCase();
          if (key && PREVIEW_KEYS.includes(key)) {
            hits.push({ kind: 'meta', key, value: attrs.content ?? '', charIndex: at, inBody });
          }
          return;
        }
        if (name === 'link' && attrs.rel) {
          const rels = attrs.rel.toLowerCase().split(/\s+/);
          if (rels.includes('canonical')) {
            hits.push({ kind: 'canonical', value: attrs.href ?? '', charIndex: at, inBody });
          }
          if (rels.includes('icon') || rels.includes('apple-touch-icon') || rels.includes('apple-touch-icon-precomposed')) {
            hits.push({
              kind: 'icon',
              value: attrs.href ?? '',
              charIndex: at,
              inBody,
              extra: { rel: attrs.rel.toLowerCase(), sizes: attrs.sizes || null }
            });
          }
        }
      },
      ontext(text) {
        if (inTitle) titleText += text;
      },
      onclosetag(name) {
        if (name === 'title' && inTitle) {
          inTitle = false;
          titleDone = true;
          hits.push({ kind: 'title', value: titleText.replace(/\s+/g, ' ').trim(), charIndex: titleIndex, inBody: false });
        }
        if (name === 'head' && headEndChar === null) {
          headEndChar = parser.startIndex;
          inBody = true;
        }
      }
    },
    { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true }
  );
  parser.write(html);
  parser.end();

  // Convert character indexes to byte offsets in one pass.
  const marks = [...hits.map((h) => h.charIndex), headEndChar ?? -1].filter((n) => n >= 0);
  const byteAt = charToByteMap(html, marks);

  /** @type {ParsedPage} */
  const page = { title: null, meta: {}, canonical: [], icons: [], bytes: Buffer.byteLength(html), headEnd: null };
  for (const h of hits) {
    const offset = byteAt.get(h.charIndex) ?? 0;
    if (h.kind === 'title') page.title = { value: h.value, offset, inBody: false };
    else if (h.kind === 'meta' && h.key) (page.meta[h.key] ||= []).push({ value: h.value.trim(), offset, inBody: h.inBody });
    else if (h.kind === 'canonical') page.canonical.push({ value: h.value.trim(), offset, inBody: h.inBody });
    else if (h.kind === 'icon') page.icons.push({ href: h.value.trim(), rel: h.extra.rel, sizes: h.extra.sizes, offset });
  }
  if (headEndChar !== null) page.headEnd = byteAt.get(headEndChar) ?? null;
  return page;
}

/**
 * @param {string} str
 * @param {number[]} indexes
 */
function charToByteMap(str, indexes) {
  const sorted = [...new Set(indexes)].sort((a, b) => a - b);
  const map = new Map();
  let lastChar = 0;
  let bytes = 0;
  for (const idx of sorted) {
    bytes += Buffer.byteLength(str.slice(lastChar, idx));
    lastChar = idx;
    map.set(idx, bytes);
  }
  return map;
}

/**
 * First non-empty value of a meta key.
 * @param {ParsedPage} page
 * @param {string} key
 */
export function first(page, key) {
  if (key === 'title') return page.title?.value || null;
  if (key === 'og:image') {
    const v = page.meta['og:image']?.find((h) => h.value)?.value || page.meta['og:image:url']?.find((h) => h.value)?.value;
    return v || null;
  }
  return page.meta[key]?.find((h) => h.value)?.value || null;
}

/**
 * Pick the value a platform would use from its fallback chain.
 * @param {ParsedPage} page
 * @param {string[]} chain
 * @returns {{value:string|null, source:string|null}}
 */
export function resolveChain(page, chain) {
  for (const key of chain) {
    const v = first(page, key);
    if (v) return { value: v, source: key };
  }
  return { value: null, source: null };
}

/**
 * A comparable snapshot of the preview tags, used to detect bot-specific HTML.
 * @param {ParsedPage} page
 */
export function previewSignature(page) {
  const keys = ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card', 'twitter:image', 'title'];
  /** @type {Record<string,string|null>} */
  const sig = {};
  for (const k of keys) sig[k] = first(page, k);
  return sig;
}
