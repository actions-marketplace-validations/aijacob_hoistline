/**
 * Platform definitions: the crawler each platform sends, which robots.txt
 * token it answers to, how it picks a title, description and image, and the
 * approximate truncation and crop it applies. Truncation numbers are
 * approximations taken from observed previews and change over time; users can
 * override them in hoistline.config.json under "truncation".
 */

/**
 * @typedef {object} Platform
 * @property {string} id
 * @property {string} name
 * @property {string} ua User agent string sent when fetching as this platform.
 * @property {string|null} robotsToken Token matched against robots.txt groups.
 * @property {boolean} robotsDocumented True when the platform documents that it obeys robots.txt.
 * @property {string[]} titleFrom Fallback chain for the title.
 * @property {string[]} descriptionFrom Fallback chain for the description.
 * @property {string[]} imageFrom Fallback chain for the image.
 * @property {number} titleMax Approximate visible characters of the title.
 * @property {number|null} descriptionMax Approximate visible characters of the description, null when not shown.
 * @property {number|null} aspect Crop aspect ratio (width / height), null when the image is shown uncropped.
 * @property {number|null} smallAspect Aspect used when the image is too small for a large card.
 * @property {number} largeMinWidth Minimum image width for the large card layout.
 * @property {boolean} showsSiteName
 * @property {boolean} showsFavicon
 * @property {{label:string, url:(u:string)=>string}|null} debugger Re-scrape tool.
 */

/** @type {Platform[]} */
export const PLATFORMS = [
  {
    id: 'facebook',
    name: 'Facebook',
    ua: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    robotsToken: 'facebookexternalhit',
    robotsDocumented: false,
    titleFrom: ['og:title', 'title'],
    descriptionFrom: ['og:description', 'description'],
    imageFrom: ['og:image'],
    titleMax: 88,
    descriptionMax: 120,
    aspect: 1.91,
    smallAspect: 1,
    largeMinWidth: 600,
    showsSiteName: false,
    showsFavicon: false,
    debugger: {
      label: 'Facebook Sharing Debugger',
      url: (u) => `https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(u)}`
    }
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    ua: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
    robotsToken: 'LinkedInBot',
    robotsDocumented: true,
    titleFrom: ['og:title', 'title'],
    descriptionFrom: ['og:description', 'description'],
    imageFrom: ['og:image'],
    titleMax: 100,
    descriptionMax: null,
    aspect: 1.91,
    smallAspect: 1,
    largeMinWidth: 401,
    showsSiteName: false,
    showsFavicon: false,
    debugger: {
      label: 'LinkedIn Post Inspector',
      url: (u) => `https://www.linkedin.com/post-inspector/inspect/${encodeURIComponent(u)}`
    }
  },
  {
    id: 'x',
    name: 'X',
    ua: 'Twitterbot/1.0',
    robotsToken: 'Twitterbot',
    robotsDocumented: true,
    titleFrom: ['twitter:title', 'og:title', 'title'],
    descriptionFrom: ['twitter:description', 'og:description', 'description'],
    imageFrom: ['twitter:image', 'og:image'],
    titleMax: 70,
    descriptionMax: 125,
    aspect: 2,
    smallAspect: 1,
    largeMinWidth: 300,
    showsSiteName: false,
    showsFavicon: false,
    debugger: null
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    ua: 'WhatsApp/2.23.20.0 A',
    robotsToken: 'WhatsApp',
    robotsDocumented: false,
    titleFrom: ['og:title', 'title'],
    descriptionFrom: ['og:description', 'description'],
    imageFrom: ['og:image'],
    titleMax: 80,
    descriptionMax: 100,
    aspect: 1.91,
    smallAspect: 1,
    largeMinWidth: 300,
    showsSiteName: false,
    showsFavicon: false,
    debugger: null
  },
  {
    id: 'slack',
    name: 'Slack',
    ua: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    robotsToken: 'Slackbot-LinkExpanding',
    robotsDocumented: false,
    titleFrom: ['og:title', 'twitter:title', 'title'],
    descriptionFrom: ['og:description', 'twitter:description', 'description'],
    imageFrom: ['og:image', 'twitter:image'],
    titleMax: 150,
    descriptionMax: 250,
    aspect: null,
    smallAspect: 1,
    largeMinWidth: 0,
    showsSiteName: true,
    showsFavicon: true,
    debugger: null
  },
  {
    id: 'telegram',
    name: 'Telegram',
    ua: 'TelegramBot (like TwitterBot)',
    robotsToken: 'TelegramBot',
    robotsDocumented: false,
    titleFrom: ['og:title', 'twitter:title', 'title'],
    descriptionFrom: ['og:description', 'twitter:description', 'description'],
    imageFrom: ['og:image', 'twitter:image'],
    titleMax: 100,
    descriptionMax: 200,
    aspect: null,
    smallAspect: 1,
    largeMinWidth: 300,
    showsSiteName: true,
    showsFavicon: false,
    debugger: null
  },
  {
    id: 'discord',
    name: 'Discord',
    ua: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    robotsToken: 'Discordbot',
    robotsDocumented: false,
    titleFrom: ['og:title', 'twitter:title', 'title'],
    descriptionFrom: ['og:description', 'twitter:description', 'description'],
    imageFrom: ['og:image', 'twitter:image'],
    titleMax: 256,
    descriptionMax: 350,
    aspect: null,
    smallAspect: 1,
    largeMinWidth: 0,
    showsSiteName: true,
    showsFavicon: false,
    debugger: null
  },
  {
    id: 'imessage',
    name: 'iMessage',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
    robotsToken: null,
    robotsDocumented: false,
    titleFrom: ['og:title', 'title'],
    descriptionFrom: [],
    imageFrom: ['og:image', 'twitter:image'],
    titleMax: 60,
    descriptionMax: null,
    aspect: 1.91,
    smallAspect: 1,
    largeMinWidth: 300,
    showsSiteName: false,
    showsFavicon: true,
    debugger: null
  }
];

export const PLATFORM_IDS = PLATFORMS.map((p) => p.id);

/**
 * @param {string[]|undefined} ids
 * @returns {Platform[]}
 */
export function selectPlatforms(ids) {
  if (!ids || ids.length === 0) return PLATFORMS;
  const wanted = ids.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const unknown = wanted.filter((id) => !PLATFORM_IDS.includes(id));
  if (unknown.length) {
    const err = new Error(`Unknown platform: ${unknown.join(', ')}. Known: ${PLATFORM_IDS.join(', ')}`);
    err.code = 'USAGE';
    throw err;
  }
  return PLATFORMS.filter((p) => wanted.includes(p.id));
}

/**
 * Apply truncation overrides from config.
 * @param {Platform[]} platforms
 * @param {Record<string, {title?: number, description?: number|null}>} [overrides]
 */
export function withTruncation(platforms, overrides) {
  if (!overrides) return platforms;
  return platforms.map((p) => {
    const o = overrides[p.id];
    if (!o) return p;
    return {
      ...p,
      titleMax: typeof o.title === 'number' ? o.title : p.titleMax,
      descriptionMax: o.description === null || typeof o.description === 'number' ? o.description : p.descriptionMax
    };
  });
}

/** Static notes for platforms without a public re-scrape tool. */
export const CACHE_NOTES = {
  x: 'X has no public re-scrape tool. Cards refresh after about 7 days, or share the URL with a harmless query string such as ?v=2.',
  whatsapp: 'WhatsApp caches previews on the sending device and its servers. Add a query string such as ?v=2 to force a fresh fetch.',
  slack: 'Slack caches unfurls for about 30 minutes. Re-share the link after that, or with a query string.',
  telegram: 'Send the URL to @WebpageBot on Telegram to refresh its preview.',
  discord: 'Discord caches embeds. Re-share with a query string such as ?v=2 to fetch again.',
  imessage: 'iMessage previews are fetched by the sending device. Send the link again after the fix.'
};
