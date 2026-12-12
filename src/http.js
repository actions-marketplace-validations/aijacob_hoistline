/**
 * Minimal HTTP client on top of the global fetch: follows redirects by hand
 * so the chain can be reported, caps the body size and never sends cookies.
 */

/**
 * @typedef {object} FetchResult
 * @property {string} url Requested URL.
 * @property {string} finalUrl URL after redirects.
 * @property {number} status 0 when the request failed.
 * @property {Record<string,string>} headers Lower-cased response headers.
 * @property {Buffer} body
 * @property {boolean} truncated True when the body hit maxBytes.
 * @property {{url:string,status:number,location:string}[]} redirects
 * @property {string|null} error Network error code or message.
 * @property {number} ms
 */

const DEFAULTS = {
  timeoutMs: 10000,
  maxBytes: 5 * 1024 * 1024,
  maxRedirects: 10
};

/**
 * @param {string} url
 * @param {{ua?: string, timeoutMs?: number, maxBytes?: number, maxRedirects?: number, accept?: string}} [opts]
 * @returns {Promise<FetchResult>}
 */
export async function fetchUrl(url, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const started = Date.now();
  /** @type {FetchResult['redirects']} */
  const redirects = [];
  let current = url;
  for (let hop = 0; hop <= o.maxRedirects; hop++) {
    let res;
    try {
      res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'user-agent': o.ua || 'hoistline',
          accept: o.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en'
        },
        signal: AbortSignal.timeout(o.timeoutMs)
      });
    } catch (err) {
      return {
        url,
        finalUrl: current,
        status: 0,
        headers: {},
        body: Buffer.alloc(0),
        truncated: false,
        redirects,
        error: describeError(err),
        ms: Date.now() - started
      };
    }
    const headers = headersToObject(res.headers);
    if (res.status >= 300 && res.status < 400 && headers.location) {
      const next = new URL(headers.location, current).toString();
      redirects.push({ url: current, status: res.status, location: next });
      await res.body?.cancel().catch(() => {});
      current = next;
      continue;
    }
    const { body, truncated } = await readBody(res, o.maxBytes);
    return {
      url,
      finalUrl: current,
      status: res.status,
      headers,
      body,
      truncated,
      redirects,
      error: null,
      ms: Date.now() - started
    };
  }
  return {
    url,
    finalUrl: current,
    status: 0,
    headers: {},
    body: Buffer.alloc(0),
    truncated: false,
    redirects,
    error: `Too many redirects (more than ${o.maxRedirects})`,
    ms: Date.now() - started
  };
}

/**
 * @param {Response} res
 * @param {number} maxBytes
 */
async function readBody(res, maxBytes) {
  if (!res.body) return { body: Buffer.alloc(0), truncated: false };
  const chunks = [];
  let size = 0;
  let truncated = false;
  try {
    for await (const chunk of res.body) {
      const buf = Buffer.from(chunk);
      if (size + buf.length > maxBytes) {
        chunks.push(buf.subarray(0, maxBytes - size));
        size = maxBytes;
        truncated = true;
        break;
      }
      chunks.push(buf);
      size += buf.length;
    }
  } catch {
    // A dropped connection mid-body still leaves us with what arrived.
  }
  if (truncated) await res.body.cancel().catch(() => {});
  return { body: Buffer.concat(chunks, size), truncated };
}

/** @param {Headers} h */
function headersToObject(h) {
  /** @type {Record<string,string>} */
  const out = {};
  h.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

const ERROR_TEXT = {
  ENOTFOUND: 'DNS lookup failed',
  EAI_AGAIN: 'DNS lookup failed',
  ECONNREFUSED: 'connection refused',
  ECONNRESET: 'connection reset',
  UND_ERR_SOCKET: 'connection closed',
  UND_ERR_CONNECT_TIMEOUT: 'connect timeout',
  UND_ERR_HEADERS_TIMEOUT: 'timeout',
  CERT_HAS_EXPIRED: 'TLS certificate expired',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'self-signed TLS certificate',
  ERR_TLS_CERT_ALTNAME_INVALID: 'TLS certificate does not match host',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'TLS certificate chain incomplete'
};

/** @param {any} err */
function describeError(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'timeout';
  const code = err?.cause?.code || err?.code;
  if (code) {
    const text = ERROR_TEXT[/** @type {keyof typeof ERROR_TEXT} */ (code)];
    return text ? `${text} (${code})` : String(code);
  }
  return String(err?.cause?.message || err?.message || err);
}

/**
 * Run async tasks with a concurrency limit, keeping input order.
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
