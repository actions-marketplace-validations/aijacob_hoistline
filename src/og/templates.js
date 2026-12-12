/**
 * Built-in OG image templates. Each returns an SVG string. Text is wrapped
 * with an approximate width table for Inter, which is bundled so output is
 * the same on every machine.
 */

/** @param {string} s */
export function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Approximate advance width of a string in em units for Inter.
 * @param {string} s
 * @param {boolean} bold
 */
export function measureEm(s, bold) {
  let w = 0;
  for (const ch of s) {
    if (/[iljI.,:;'|!]/.test(ch)) w += 0.28;
    else if (/[ frt()\-\[\]]/.test(ch)) w += 0.36;
    else if (/[mwMW@]/.test(ch)) w += 0.88;
    else if (/[A-Z]/.test(ch)) w += 0.68;
    else if (/[0-9]/.test(ch)) w += 0.6;
    else if (/[֐-ࣿ　-鿿]/.test(ch)) w += 1;
    else w += 0.55;
  }
  return bold ? w * 1.06 : w;
}

/**
 * Wrap text into lines that fit maxWidth px at the given font size.
 * @param {string} text
 * @param {number} size
 * @param {number} maxWidth
 * @param {boolean} bold
 */
export function wrap(text, size, maxWidth, bold) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measureEm(candidate, bold) * size <= maxWidth || !line) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Pick the largest font size between max and min where text fits in maxLines.
 * @param {string} text
 * @param {{max: number, min: number, maxWidth: number, maxLines: number, bold: boolean}} o
 */
export function fit(text, o) {
  for (let size = o.max; size >= o.min; size -= 2) {
    const lines = wrap(text, size, o.maxWidth, o.bold);
    if (lines.length <= o.maxLines) return { size, lines };
  }
  const lines = wrap(text, o.min, o.maxWidth, o.bold);
  if (lines.length > o.maxLines) {
    const kept = lines.slice(0, o.maxLines);
    kept[o.maxLines - 1] = kept[o.maxLines - 1].replace(/\s*\S*$/, '') + '…';
    return { size: o.min, lines: kept };
  }
  return { size: o.min, lines };
}

/** @param {string} hex */
export function luminance(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {string} bg */
export function autoForeground(bg) {
  return luminance(bg) > 0.4 ? '#14202F' : '#FFFFFF';
}

/**
 * @typedef {object} OgData
 * @property {string} title
 * @property {string} subtitle
 * @property {string} site
 * @property {string} bg
 * @property {string} accent
 * @property {string} fg
 * @property {string|null} logo Data URI.
 * @property {number} width
 * @property {number} height
 */

/** @param {string[]} lines @param {number} x @param {number} y @param {number} lh */
function tspans(lines, x, y, lh) {
  return lines.map((l, i) => `<tspan x="${x}" y="${y + i * lh}">${escXml(l)}</tspan>`).join('');
}

/** @param {OgData} d */
function masthead(d) {
  const W = d.width;
  const H = d.height;
  const pad = Math.round(W * 0.07);
  const textW = W - pad * 2;
  const t = fit(d.title, { max: Math.round(H * 0.13), min: Math.round(H * 0.07), maxWidth: textW, maxLines: 3, bold: true });
  const sub = d.subtitle ? fit(d.subtitle, { max: Math.round(H * 0.048), min: Math.round(H * 0.036), maxWidth: textW, maxLines: 2, bold: false }) : null;
  const lh = Math.round(t.size * 1.08);
  const subLh = sub ? Math.round(sub.size * 1.35) : 0;
  const subBlock = sub ? sub.lines.length * subLh + Math.round(H * 0.035) : 0;
  const bottom = H - pad;
  const titleTop = bottom - subBlock - (t.lines.length - 1) * lh;
  const logoH = Math.round(H * 0.11);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${escXml(d.bg)}"/>
  <rect x="0" y="0" width="${Math.round(W * 0.018)}" height="${H}" fill="${escXml(d.accent)}"/>
  ${d.logo ? `<image href="${d.logo}" x="${pad}" y="${pad}" height="${logoH}" width="${logoH * 4}" preserveAspectRatio="xMinYMin meet"/>` : ''}
  ${d.site ? `<text x="${W - pad}" y="${pad + Math.round(H * 0.045)}" text-anchor="end" font-family="Inter" font-size="${Math.round(H * 0.04)}" font-weight="700" fill="${escXml(d.fg)}" fill-opacity="0.72">${escXml(d.site)}</text>` : ''}
  <text font-family="Inter" font-weight="700" font-size="${t.size}" letter-spacing="${(-t.size * 0.02).toFixed(1)}" fill="${escXml(d.fg)}">${tspans(t.lines, pad, titleTop, lh)}</text>
  ${sub ? `<text font-family="Inter" font-size="${sub.size}" fill="${escXml(d.fg)}" fill-opacity="0.8">${tspans(sub.lines, pad, bottom - (sub.lines.length - 1) * subLh, subLh)}</text>` : ''}
</svg>`;
}

/** @param {OgData} d */
function split(d) {
  const W = d.width;
  const H = d.height;
  const panel = Math.round(W * 0.36);
  const pad = Math.round(W * 0.06);
  const textW = W - panel - pad * 2;
  const panelFg = autoForeground(d.accent);
  const t = fit(d.title, { max: Math.round(H * 0.115), min: Math.round(H * 0.065), maxWidth: textW, maxLines: 4, bold: true });
  const sub = d.subtitle ? fit(d.subtitle, { max: Math.round(H * 0.045), min: Math.round(H * 0.034), maxWidth: textW, maxLines: 3, bold: false }) : null;
  const lh = Math.round(t.size * 1.1);
  const subLh = sub ? Math.round(sub.size * 1.4) : 0;
  const blockH = t.lines.length * lh + (sub ? Math.round(H * 0.04) + sub.lines.length * subLh : 0);
  const top = Math.round((H - blockH) / 2) + Math.round(t.size * 0.8);
  const logo = Math.round(panel * 0.5);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${escXml(d.bg)}"/>
  <rect x="${W - panel}" y="0" width="${panel}" height="${H}" fill="${escXml(d.accent)}"/>
  ${d.logo ? `<image href="${d.logo}" x="${W - panel + (panel - logo) / 2}" y="${(H - logo) / 2}" width="${logo}" height="${logo}" preserveAspectRatio="xMidYMid meet"/>` : d.site ? `<text x="${W - panel / 2}" y="${H / 2 + Math.round(H * 0.02)}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="${Math.round(H * 0.055)}" fill="${panelFg}">${escXml(d.site)}</text>` : ''}
  <text font-family="Inter" font-weight="700" font-size="${t.size}" letter-spacing="${(-t.size * 0.02).toFixed(1)}" fill="${escXml(d.fg)}">${tspans(t.lines, pad, top, lh)}</text>
  ${sub ? `<text font-family="Inter" font-size="${sub.size}" fill="${escXml(d.fg)}" fill-opacity="0.8">${tspans(sub.lines, pad, top + (t.lines.length - 1) * lh + Math.round(H * 0.04) + subLh, subLh)}</text>` : ''}
  ${d.logo && d.site ? `<text x="${pad}" y="${H - pad + Math.round(H * 0.02)}" font-family="Inter" font-weight="700" font-size="${Math.round(H * 0.036)}" fill="${escXml(d.fg)}" fill-opacity="0.65">${escXml(d.site)}</text>` : ''}
</svg>`;
}

/** @param {OgData} d */
function signal(d) {
  const W = d.width;
  const H = d.height;
  const pad = Math.round(W * 0.075);
  const flagW = Math.round(W * 0.3);
  const flagH = Math.round(H * 0.3);
  const textW = W - pad * 2;
  const t = fit(d.title, { max: Math.round(H * 0.115), min: Math.round(H * 0.06), maxWidth: textW, maxLines: 2, bold: true });
  const sub = d.subtitle ? fit(d.subtitle, { max: Math.round(H * 0.045), min: Math.round(H * 0.034), maxWidth: textW, maxLines: 2, bold: false }) : null;
  const lh = Math.round(t.size * 1.08);
  const subLh = sub ? Math.round(sub.size * 1.38) : 0;
  const lineY = Math.round(H * 0.16);
  // First baseline sits below the bottom of the flag.
  const titleTop = Math.round(lineY + H * 0.02 + flagH + t.size * 0.95);
  const logoH = Math.round(H * 0.09);
  const poleX = W - pad - flagW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${escXml(d.bg)}"/>
  <rect x="0" y="${lineY}" width="${W}" height="${Math.max(2, Math.round(H * 0.006))}" fill="${escXml(d.fg)}" fill-opacity="0.25"/>
  <rect x="${poleX - 4}" y="${lineY}" width="${Math.max(3, Math.round(W * 0.004))}" height="${flagH + Math.round(H * 0.04)}" fill="${escXml(d.fg)}" fill-opacity="0.55"/>
  <path d="M${poleX} ${lineY + Math.round(H * 0.02)} h${flagW} l-${Math.round(flagW * 0.22)} ${flagH / 2} l${Math.round(flagW * 0.22)} ${flagH / 2} h-${flagW} z" fill="${escXml(d.accent)}"/>
  ${d.logo ? `<image href="${d.logo}" x="${pad}" y="${lineY + Math.round(H * 0.05)}" height="${logoH}" width="${logoH * 4}" preserveAspectRatio="xMinYMin meet"/>` : d.site ? `<text x="${pad}" y="${lineY + Math.round(H * 0.11)}" font-family="Inter" font-weight="700" font-size="${Math.round(H * 0.042)}" fill="${escXml(d.fg)}" fill-opacity="0.8">${escXml(d.site)}</text>` : ''}
  <text font-family="Inter" font-weight="700" font-size="${t.size}" letter-spacing="${(-t.size * 0.02).toFixed(1)}" fill="${escXml(d.fg)}">${tspans(t.lines, pad, titleTop, lh)}</text>
  ${sub ? `<text font-family="Inter" font-size="${sub.size}" fill="${escXml(d.fg)}" fill-opacity="0.78">${tspans(sub.lines, pad, titleTop + (t.lines.length - 1) * lh + Math.round(H * 0.035) + subLh, subLh)}</text>` : ''}
</svg>`;
}

export const TEMPLATES = { masthead, split, signal };
