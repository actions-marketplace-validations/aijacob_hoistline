import { fetchUrl } from './http.js';
import { imageInfo } from './imagesize.js';

/**
 * @typedef {object} ImageResult
 * @property {string} url
 * @property {string} finalUrl
 * @property {number} status
 * @property {string|null} contentType
 * @property {number} bytes
 * @property {string|null} format
 * @property {number|null} width
 * @property {number|null} height
 * @property {string|null} error
 * @property {boolean} loginRedirect
 */

/**
 * Download an image the way a crawler would (no cookies, no Referer) and
 * measure it.
 * @param {string} url
 * @param {{ua: string, timeoutMs: number}} opts
 * @returns {Promise<{result: ImageResult, buffer: Buffer}>}
 */
export async function checkImage(url, opts) {
  const res = await fetchUrl(url, {
    ua: opts.ua,
    timeoutMs: opts.timeoutMs,
    accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8,*/*;q=0.5',
    maxBytes: 20 * 1024 * 1024
  });
  const contentType = (res.headers['content-type'] || '').split(';')[0].trim().toLowerCase() || null;
  const info = res.status === 200 ? imageInfo(res.body) : null;
  const loginRedirect =
    res.redirects.length > 0 && /(wp-login\.php|\/login|\/signin|\/sign-in|\/account|\/auth)/i.test(res.finalUrl);
  const bytes = res.truncated ? Number(res.headers['content-length']) || res.body.length : res.body.length;
  return {
    result: {
      url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType,
      bytes,
      format: info?.format ?? null,
      width: info?.width ?? null,
      height: info?.height ?? null,
      error: res.error,
      loginRedirect
    },
    buffer: res.body
  };
}

/**
 * Where a platform crops the image, as fractions of the full image.
 * @param {{width:number|null, height:number|null}} img
 * @param {{aspect:number|null, smallAspect:number|null, largeMinWidth:number}} platform
 * @param {{small?: boolean}} [opts]
 */
export function cropFor(img, platform, opts = {}) {
  if (!img.width || !img.height) return null;
  const small = opts.small || img.width < platform.largeMinWidth;
  const target = small ? platform.smallAspect : platform.aspect;
  const layout = small ? 'small' : 'large';
  if (!target) {
    return { layout, aspect: img.width / img.height, x: 0, y: 0, w: 1, h: 1, cut: 0 };
  }
  const r = img.width / img.height;
  if (Math.abs(r - target) < 0.01) return { layout, aspect: target, x: 0, y: 0, w: 1, h: 1, cut: 0 };
  if (r > target) {
    const w = target / r;
    return { layout, aspect: target, x: (1 - w) / 2, y: 0, w, h: 1, cut: 1 - w };
  }
  const h = r / target;
  return { layout, aspect: target, x: 0, y: (1 - h) / 2, w: 1, h, cut: 1 - h };
}
