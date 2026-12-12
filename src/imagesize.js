/**
 * Read the pixel size and format of an image from its bytes, without
 * decoding it. Covers PNG, JPEG, GIF, WebP, AVIF/HEIC, BMP, ICO and SVG.
 */

/**
 * @typedef {{format: string, width: number|null, height: number|null}} ImageInfo
 */

/**
 * @param {Buffer} buf
 * @returns {ImageInfo|null}
 */
export function imageInfo(buf) {
  if (!buf || buf.length < 12) return sniffSvg(buf);
  // PNG
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) {
    if (buf.length < 24) return { format: 'png', width: null, height: null };
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // GIF
  if (buf.toString('ascii', 0, 4) === 'GIF8') {
    return { format: 'gif', width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) return jpeg(buf);
  // WebP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return webp(buf);
  // BMP
  if (buf.toString('ascii', 0, 2) === 'BM' && buf.length >= 26) {
    return { format: 'bmp', width: buf.readInt32LE(18), height: Math.abs(buf.readInt32LE(22)) };
  }
  // ICO
  if (buf.readUInt16LE(0) === 0 && buf.readUInt16LE(2) === 1 && buf.length >= 8) {
    return { format: 'ico', width: buf[6] || 256, height: buf[7] || 256 };
  }
  // ISO BMFF (AVIF, HEIC)
  if (buf.toString('ascii', 4, 8) === 'ftyp') return isobmff(buf);
  return sniffSvg(buf);
}

/** @param {Buffer} buf */
function jpeg(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      return { format: 'jpeg', width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  return { format: 'jpeg', width: null, height: null };
}

/** @param {Buffer} buf */
function webp(buf) {
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ' && buf.length >= 30) {
    return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    const b = buf.readUInt32LE(21);
    return { format: 'webp', width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X' && buf.length >= 30) {
    return { format: 'webp', width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  }
  return { format: 'webp', width: null, height: null };
}

/** @param {Buffer} buf */
function isobmff(buf) {
  const brand = buf.toString('ascii', 8, 12);
  const format = brand.startsWith('avi') ? 'avif' : brand.startsWith('he') || brand === 'mif1' ? 'heic' : 'isobmff';
  const idx = buf.indexOf('ispe');
  if (idx > 0 && idx + 16 <= buf.length) {
    return { format, width: buf.readUInt32BE(idx + 8), height: buf.readUInt32BE(idx + 12) };
  }
  return { format, width: null, height: null };
}

/** @param {Buffer|undefined} buf */
function sniffSvg(buf) {
  if (!buf) return null;
  const head = buf.subarray(0, 4096).toString('utf8');
  if (!/<svg[\s>]/i.test(head)) return null;
  const tag = /<svg[^>]*>/i.exec(head)?.[0] || '';
  const num = (/** @type {string} */ name) => {
    const m = new RegExp(`\\s${name}=["']?([\\d.]+)(px)?["'\\s>]`, 'i').exec(tag);
    return m ? Math.round(Number(m[1])) : null;
  };
  let width = num('width');
  let height = num('height');
  if (width === null || height === null) {
    const vb = /viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
    if (vb) {
      width = width ?? Math.round(Number(vb[1]));
      height = height ?? Math.round(Number(vb[2]));
    }
  }
  return { format: 'svg', width, height };
}
