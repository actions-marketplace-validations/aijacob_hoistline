import { first } from './parse.js';
import { toUrl, displayHost } from './urls.js';

/**
 * Where each fix lives in WordPress (Yoast SEO, Rank Math) and plain HTML.
 * Menu names are current as of December 2026; plugin UIs change, so the
 * README asks users to check their plugin version.
 */
const WP = {
  title: {
    yoast: 'Edit the page, open the Yoast SEO panel (sidebar icon in the block editor, or the Yoast tab in the Elementor panel), go to Social, and fill in the Social title.',
    rankmath: 'Edit the page, open Rank Math (sidebar or the SEO tab in the Elementor panel), click Edit Snippet, open the Social tab, and set the Facebook title.'
  },
  description: {
    yoast: 'Yoast SEO panel, Social: fill in the Social description. Site-wide default: Yoast SEO, Settings, Content types.',
    rankmath: 'Rank Math, Edit Snippet, Social tab: set the description. Defaults: Rank Math, Titles & Meta.'
  },
  image: {
    yoast: 'Yoast SEO panel, Social: upload a 1200x630 Social image. Site-wide fallback: Yoast SEO, Settings, Site basics, Site image.',
    rankmath: 'Rank Math, Edit Snippet, Social tab: add a 1200x630 image. Fallback: Rank Math, Titles & Meta, Global Meta, OpenGraph Thumbnail.'
  },
  twitter: {
    yoast: 'Yoast adds twitter:card automatically when Twitter card data is enabled: Yoast SEO, Settings, Site features, Social sharing, X card data.',
    rankmath: 'Rank Math, Titles & Meta, Global Meta: set Twitter Card Type to "Summary Card with Large Image".'
  },
  siteName: {
    yoast: 'Yoast SEO, Settings, Site basics: set the Website name.',
    rankmath: 'Rank Math, Titles & Meta, Local SEO: set the Website Name.'
  },
  url: {
    yoast: 'Yoast outputs og:url and canonical from the WordPress address. Check Settings, General: WordPress Address and Site Address must match (same https and www).',
    rankmath: 'Rank Math outputs og:url and canonical from the WordPress address. Check Settings, General: WordPress Address and Site Address must match.'
  },
  favicon: {
    yoast: 'Appearance, Customize, Site Identity, Site Icon (or Settings, General, Site Icon on block themes).',
    rankmath: 'Appearance, Customize, Site Identity, Site Icon (or Settings, General, Site Icon on block themes).'
  },
  themeColor: {
    yoast: 'Neither plugin sets theme-color. Add it with a code snippet plugin (see the snippet below) or in your theme header.',
    rankmath: 'Neither plugin sets theme-color. Add it with a code snippet plugin (see the snippet below) or in your theme header.'
  },
  duplicate: {
    yoast: 'Turn off Open Graph output in your theme or in any second SEO or social plugin so only Yoast prints the tags.',
    rankmath: 'Turn off Open Graph output in your theme or in any second SEO or social plugin so only Rank Math prints the tags.'
  },
  firewall: {
    yoast: 'In Cloudflare, Security, WAF: add a custom rule that skips challenges for known social crawler user agents (facebookexternalhit, LinkedInBot, Twitterbot, WhatsApp, Slackbot, TelegramBot, Discordbot). In Wordfence, allowlist the same user agents.',
    rankmath: 'In Cloudflare, Security, WAF: add a custom rule that skips challenges for known social crawler user agents (facebookexternalhit, LinkedInBot, Twitterbot, WhatsApp, Slackbot, TelegramBot, Discordbot). In Wordfence, allowlist the same user agents.'
  },
  robots: {
    yoast: 'Edit robots.txt in Yoast SEO, Tools, File editor, and allow the blocked crawler.',
    rankmath: 'Edit robots.txt in Rank Math, General Settings, Edit robots.txt, and allow the blocked crawler.'
  },
  late: {
    yoast: 'Large inline CSS from page builders is printed before the SEO tags. In Elementor, Settings, Performance: set CSS Print Method to External File.',
    rankmath: 'Large inline CSS from page builders is printed before the SEO tags. In Elementor, Settings, Performance: set CSS Print Method to External File.'
  },
  imageFile: {
    yoast: 'Replace the image in the Media Library with a 1200x630 JPEG under 300 KB, then select it again in the Yoast Social tab.',
    rankmath: 'Replace the image in the Media Library with a 1200x630 JPEG under 300 KB, then select it again in the Rank Math Social tab.'
  }
};

/** Map rule ids to the WordPress step that fixes them. */
const RULE_TO_WP = {
  'missing-og-title': 'title',
  'title-is-site-name': 'title',
  'duplicate-title': 'title',
  'title-truncated': 'title',
  'missing-og-description': 'description',
  'duplicate-description': 'description',
  'description-truncated': 'description',
  'missing-og-image': 'image',
  'missing-og-image-dimensions': 'image',
  'missing-og-image-alt': 'image',
  'image-too-small': 'imageFile',
  'image-small': 'imageFile',
  'image-aspect': 'imageFile',
  'image-large-file': 'imageFile',
  'image-huge-file': 'imageFile',
  'image-svg': 'imageFile',
  'image-format': 'imageFile',
  'image-dimensions-mismatch': 'imageFile',
  'image-mixed-content': 'url',
  'missing-twitter-card': 'twitter',
  'invalid-twitter-card': 'twitter',
  'missing-og-site-name': 'siteName',
  'missing-og-url': 'url',
  'url-mismatch': 'url',
  'canonical-mismatch': 'url',
  'mixed-www': 'url',
  'insecure-url-tag': 'url',
  'missing-canonical': 'url',
  'missing-favicon': 'favicon',
  'missing-theme-color': 'themeColor',
  'conflicting-tag': 'duplicate',
  'crawler-challenged': 'firewall',
  'crawler-blocked': 'firewall',
  'robots-blocks-preview': 'robots',
  'robots-disallowed': 'robots',
  'late-meta-tag': 'late'
};

/** @param {string} s */
function attr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Build fix output for one page.
 * @param {{url:string, finalUrl:string, parsed: import('./parse.js').ParsedPage|null, findings: import('./analyze.js').Finding[], image: import('./image.js').ImageResult|null}} page
 */
export function buildFix(page) {
  const p = page.parsed;
  const rules = new Set(page.findings.map((f) => f.rule));
  const missingKeys = new Set(page.findings.filter((f) => f.field).map((f) => /** @type {string} */ (f.field)));
  const FATAL = ['image-unreachable', 'image-blocked', 'image-not-image', 'image-svg', 'image-too-small', 'image-small', 'image-format', 'image-unmeasured', 'image-huge-file'];
  const imageBad = FATAL.some((r) => rules.has(r));
  const imageUrlFix = ['image-not-https', 'image-mixed-content', 'image-relative-url'].some((r) => rules.has(r));

  const titleNeedsRewrite = rules.has('duplicate-title') || rules.has('title-is-site-name');
  const descNeedsRewrite = rules.has('duplicate-description');
  const title =
    (!titleNeedsRewrite && p && (first(p, 'og:title') || first(p, 'title'))) ||
    (titleNeedsRewrite ? 'REPLACE: a title unique to this page, about 60 characters' : 'REPLACE: page title, about 60 characters');
  const description =
    (!descNeedsRewrite && p && (first(p, 'og:description') || first(p, 'description'))) ||
    (descNeedsRewrite ? 'REPLACE: a description unique to this page, about 100 characters' : 'REPLACE: one or two sentences about this page, about 100 characters');
  const rawImage = p ? first(p, 'og:image') || first(p, 'twitter:image') : null;
  const imageAbs = rawImage ? toUrl(rawImage, page.finalUrl)?.toString() : null;
  const image = imageAbs && !imageBad ? imageAbs.replace(/^http:/i, 'https:') : 'https://REPLACE/path/to/preview-1200x630.jpg';
  const measured = page.image && page.image.width && page.image.height && !imageBad;
  const width = measured ? page.image?.width : 1200;
  const height = measured ? page.image?.height : 630;
  const type = measured && page.image?.format ? `image/${page.image.format === 'jpeg' ? 'jpeg' : page.image.format}` : 'image/jpeg';
  const canonicalRaw = p?.canonical.find((c) => c.value)?.value;
  const canonical = (canonicalRaw && toUrl(canonicalRaw, page.finalUrl)?.toString()) || page.finalUrl;
  const siteName = (p && first(p, 'og:site_name')) || displayHost(page.finalUrl);
  const alt = (p && first(p, 'og:image:alt')) || `REPLACE: describe the image`;
  const themeColor = (p && first(p, 'theme-color')) || '#REPLACE';
  const ogType = (p && first(p, 'og:type')) || 'website';

  const lines = [
    ['title', `<title>${attr(p ? first(p, 'title') || title : title)}</title>`],
    ['description', `<meta name="description" content="${attr(descNeedsRewrite ? description : (p && first(p, 'description')) || description)}">`],
    ['canonical', `<link rel="canonical" href="${attr(canonical)}">`],
    ['og:type', `<meta property="og:type" content="${attr(ogType)}">`],
    ['og:site_name', `<meta property="og:site_name" content="${attr(siteName)}">`],
    ['og:url', `<meta property="og:url" content="${attr(canonical)}">`],
    ['og:title', `<meta property="og:title" content="${attr(title)}">`],
    ['og:description', `<meta property="og:description" content="${attr(description)}">`],
    ['og:image', `<meta property="og:image" content="${attr(image)}">`],
    ['og:image:width', `<meta property="og:image:width" content="${width}">`],
    ['og:image:height', `<meta property="og:image:height" content="${height}">`],
    ['og:image:type', `<meta property="og:image:type" content="${type}">`],
    ['og:image:alt', `<meta property="og:image:alt" content="${attr(alt)}">`],
    ['twitter:card', `<meta name="twitter:card" content="summary_large_image">`],
    ['theme-color', `<meta name="theme-color" content="${attr(themeColor)}">`],
    ['favicon', `<link rel="icon" href="/favicon.png">`]
  ];

  const changed = (/** @type {string} */ key) => {
    if (missingKeys.has(key)) return true;
    if (key === 'og:image' && (imageBad || imageUrlFix)) return true;
    if (['og:image:width', 'og:image:height'].includes(key) && (rules.has('image-dimensions-mismatch') || rules.has('missing-og-image-dimensions') || imageBad)) return true;
    if (['og:url', 'canonical'].includes(key) && ['url-mismatch', 'canonical-mismatch', 'mixed-www', 'insecure-url-tag', 'relative-url-tag'].some((r) => rules.has(r)))
      return true;
    if (key === 'og:title' && (rules.has('title-is-site-name') || rules.has('duplicate-title'))) return true;
    if (key === 'og:description' && rules.has('duplicate-description')) return true;
    if (key === 'twitter:card' && rules.has('invalid-twitter-card')) return true;
    return false;
  };

  const add = lines.filter(([k]) => changed(k)).map(([, l]) => l);
  const full = lines.map(([, l]) => l).join('\n');

  const wpKeys = [...new Set([...rules].map((r) => RULE_TO_WP[/** @type {keyof typeof RULE_TO_WP} */ (r)]).filter(Boolean))];
  const wordpress = wpKeys.map((k) => {
    const step = WP[/** @type {keyof typeof WP} */ (k)];
    return { topic: k, ...step, shared: step.yoast === step.rankmath };
  });
  const snippets = [];
  if (rules.has('missing-theme-color')) {
    snippets.push({
      label: 'theme-color for WordPress (Code Snippets plugin or child theme functions.php)',
      code: `add_action( 'wp_head', function () {\n    echo '<meta name="theme-color" content="${themeColor === '#REPLACE' ? '#0f766e' : attr(themeColor)}">' . "\\n";\n}, 1 );`
    });
  }
  return { add, full, wordpress, snippets };
}
