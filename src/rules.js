/**
 * Rule registry. Every finding hoistline reports points to one of these
 * rules. docs/rules.md is generated from this file (npm run docs:rules) and a
 * test keeps the two in sync.
 */

/** @typedef {'error'|'warning'|'info'} Severity */

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {Severity} severity
 * @property {'crawl'|'tags'|'image'|'text'|'consistency'} category
 * @property {string} summary One-line message.
 * @property {string} why Why it matters.
 * @property {string} fix How to fix it.
 */

/** @type {Rule[]} */
export const RULES = [
  // crawl
  {
    id: 'page-unreachable',
    severity: 'error',
    category: 'crawl',
    summary: 'The page could not be fetched by any crawler.',
    why: 'No platform can build a preview for a page it cannot download.',
    fix: 'Check that the URL is public, resolves in DNS and answers over HTTPS within a few seconds.'
  },
  {
    id: 'page-status',
    severity: 'error',
    category: 'crawl',
    summary: 'The page returns an HTTP error status to every crawler.',
    why: 'Crawlers drop previews for pages that answer with 4xx or 5xx.',
    fix: 'Make the URL return 200. If it moved, redirect it with a 301 to the new address.'
  },
  {
    id: 'not-html',
    severity: 'error',
    category: 'crawl',
    summary: 'The page is not served as HTML.',
    why: 'Preview crawlers only read meta tags from text/html responses.',
    fix: 'Serve the page with Content-Type: text/html, or share a URL that points to an HTML page.'
  },
  {
    id: 'crawler-blocked',
    severity: 'error',
    category: 'crawl',
    summary: 'One platform crawler gets an error status while others get the page.',
    why: 'That platform shows a bare link or nothing at all, while the others look fine, so the problem is easy to miss.',
    fix: 'Allow the crawler user agent in your firewall, security plugin or CDN bot settings (for example a Cloudflare WAF skip rule for verified bots).'
  },
  {
    id: 'crawler-challenged',
    severity: 'error',
    category: 'crawl',
    summary: 'A platform crawler receives a firewall challenge page instead of the page.',
    why: 'Crawlers cannot solve JavaScript or CAPTCHA challenges, so the preview uses the challenge page title or fails.',
    fix: 'Exempt social crawlers from bot challenges. In Cloudflare, allow verified bots or add a WAF skip rule for these user agents; in Wordfence or Sucuri, allowlist them.'
  },
  {
    id: 'crawler-error',
    severity: 'error',
    category: 'crawl',
    summary: 'A platform crawler fetch failed with a network error or timeout.',
    why: 'Crawlers give up after a few seconds; a slow or dropped response means no preview.',
    fix: 'Check server response time for bot traffic and any rate limiting that targets these user agents.'
  },
  {
    id: 'bot-html-differs',
    severity: 'warning',
    category: 'crawl',
    summary: 'Platforms receive different preview tags for the same URL.',
    why: 'Caching, A/B tests or bot-specific rendering can make one platform show a different title or image than another.',
    fix: 'Serve the same head tags to every user agent. Check cache plugins, CDN device rules and any user-agent based redirects.'
  },
  {
    id: 'robots-blocks-preview',
    severity: 'error',
    category: 'crawl',
    summary: 'robots.txt disallows a crawler that is documented to obey it.',
    why: 'LinkedIn and X skip the preview when robots.txt disallows their crawler.',
    fix: 'Add an Allow rule for the crawler, for example a "User-agent: Twitterbot" group with "Allow: /".'
  },
  {
    id: 'robots-disallowed',
    severity: 'warning',
    category: 'crawl',
    summary: 'robots.txt disallows a platform crawler for this path.',
    why: 'Some platforms ignore robots.txt for link previews and some do not; behavior changes without notice.',
    fix: 'If you want previews, allow the crawler for this path in robots.txt.'
  },
  {
    id: 'late-meta-tag',
    severity: 'warning',
    category: 'crawl',
    summary: 'A preview tag sits far into a very large HTML document.',
    why: 'Some crawlers only read the first part of a page and never see tags placed after large inline CSS or scripts.',
    fix: 'Move Open Graph and Twitter tags to the top of <head>. On WordPress, reduce inline CSS that page builders print before the SEO plugin output.'
  },
  {
    id: 'meta-in-body',
    severity: 'info',
    category: 'crawl',
    summary: 'A preview tag appears inside <body> instead of <head>.',
    why: 'Most crawlers still read it, but strict parsers stop at the end of <head>.',
    fix: 'Output preview tags from the head. Remove meta tags placed in page builder HTML widgets.'
  },
  {
    id: 'js-only-tag',
    severity: 'error',
    category: 'crawl',
    summary: 'A preview tag exists only after JavaScript runs.',
    why: 'Social crawlers do not run JavaScript, so they never see tags added by client-side code.',
    fix: 'Render preview tags on the server (SSR, static generation or your SEO plugin), not with client-side scripts.'
  },
  {
    id: 'redirect-chain',
    severity: 'info',
    category: 'crawl',
    summary: 'The URL redirects before reaching the page.',
    why: 'Each hop costs crawler time, and some crawlers stop following redirects after a few hops.',
    fix: 'Share the final URL, and point og:url and canonical at it.'
  },
  // tags
  {
    id: 'missing-og-title',
    severity: 'error',
    category: 'tags',
    summary: 'og:title is missing.',
    why: 'Platforms fall back to <title>, which usually carries a site name suffix and SEO wording that reads badly in a share.',
    fix: 'Add <meta property="og:title" content="..."> with a short, human title.'
  },
  {
    id: 'missing-og-description',
    severity: 'warning',
    category: 'tags',
    summary: 'og:description is missing.',
    why: 'Platforms fall back to the meta description or show no description at all.',
    fix: 'Add <meta property="og:description" content="..."> with one or two sentences.'
  },
  {
    id: 'missing-og-image',
    severity: 'error',
    category: 'tags',
    summary: 'og:image is missing.',
    why: 'Without an image most platforms show a small text-only card, and Facebook may pick a random image from the page.',
    fix: 'Add <meta property="og:image" content="https://..."> pointing to a 1200x630 image.'
  },
  {
    id: 'missing-og-image-dimensions',
    severity: 'warning',
    category: 'tags',
    summary: 'og:image:width or og:image:height is missing.',
    why: 'Facebook and WhatsApp may show no image on the first share until they have downloaded and measured it.',
    fix: 'Add og:image:width and og:image:height with the real pixel size.'
  },
  {
    id: 'missing-og-image-alt',
    severity: 'info',
    category: 'tags',
    summary: 'og:image:alt is missing.',
    why: 'Screen reader users get no description of the preview image.',
    fix: 'Add <meta property="og:image:alt" content="..."> describing the image.'
  },
  {
    id: 'missing-og-image-type',
    severity: 'info',
    category: 'tags',
    summary: 'og:image:type is missing.',
    why: 'Crawlers can process the image faster when the type is declared, and it documents the format for the team.',
    fix: 'Add <meta property="og:image:type" content="image/jpeg"> (or image/png).'
  },
  {
    id: 'missing-og-image-secure-url',
    severity: 'info',
    category: 'tags',
    summary: 'og:image uses http and og:image:secure_url is missing.',
    why: 'Some platforms only load images over HTTPS and look for og:image:secure_url when og:image is http.',
    fix: 'Serve the image over HTTPS and use that URL in og:image, or add og:image:secure_url.'
  },
  {
    id: 'missing-og-url',
    severity: 'warning',
    category: 'tags',
    summary: 'og:url is missing.',
    why: 'Platforms use og:url to group shares and likes; without it, URL variants with tracking parameters count separately.',
    fix: 'Add <meta property="og:url" content="https://..."> set to the canonical URL.'
  },
  {
    id: 'missing-og-type',
    severity: 'info',
    category: 'tags',
    summary: 'og:type is missing.',
    why: 'Platforms assume "website". Articles benefit from og:type "article" with published time.',
    fix: 'Add <meta property="og:type" content="website"> or "article".'
  },
  {
    id: 'missing-og-site-name',
    severity: 'info',
    category: 'tags',
    summary: 'og:site_name is missing.',
    why: 'Slack, Telegram and Discord show the site name above the title; without it they show the domain.',
    fix: 'Add <meta property="og:site_name" content="Your Brand">.'
  },
  {
    id: 'missing-twitter-card',
    severity: 'warning',
    category: 'tags',
    summary: 'twitter:card is missing.',
    why: 'X shows a small summary card instead of the large image card.',
    fix: 'Add <meta name="twitter:card" content="summary_large_image">.'
  },
  {
    id: 'missing-twitter-image',
    severity: 'info',
    category: 'tags',
    summary: 'twitter:image is missing; X falls back to og:image.',
    why: 'Only matters if you want a different image on X.',
    fix: 'Optional: add <meta name="twitter:image" content="https://..."> if X needs its own image.'
  },
  {
    id: 'invalid-twitter-card',
    severity: 'warning',
    category: 'tags',
    summary: 'twitter:card has a value X does not recognise.',
    why: 'X ignores unknown card types and shows a plain link.',
    fix: 'Use summary_large_image, summary, app or player.'
  },
  {
    id: 'missing-canonical',
    severity: 'warning',
    category: 'tags',
    summary: 'The page has no rel="canonical" link.',
    why: 'Without a canonical URL, shares of the same page with different parameters split their counts and previews.',
    fix: 'Add <link rel="canonical" href="https://...">. Yoast SEO and Rank Math add it by default.'
  },
  {
    id: 'missing-favicon',
    severity: 'warning',
    category: 'tags',
    summary: 'No favicon link is declared.',
    why: 'Slack and iMessage show the site icon next to the preview; without one they show a generic icon.',
    fix: 'Add <link rel="icon" href="/favicon.png">. On WordPress set Site Icon under Appearance, Customize, Site Identity.'
  },
  {
    id: 'missing-theme-color',
    severity: 'info',
    category: 'tags',
    summary: 'theme-color is missing.',
    why: 'Discord uses it as the accent stripe of the embed.',
    fix: 'Add <meta name="theme-color" content="#0f766e"> with your brand color.'
  },
  {
    id: 'missing-title',
    severity: 'warning',
    category: 'tags',
    summary: 'The page has no <title> element.',
    why: 'It is the last fallback for every platform and shows in browser tabs and search results.',
    fix: 'Add a <title> element in <head>.'
  },
  {
    id: 'empty-tag',
    severity: 'error',
    category: 'tags',
    summary: 'A preview tag is present but empty.',
    why: 'An empty tag blocks the fallback on some platforms, so the preview shows nothing.',
    fix: 'Fill in the content attribute or remove the tag.'
  },
  {
    id: 'conflicting-tag',
    severity: 'warning',
    category: 'tags',
    summary: 'A preview tag appears more than once with different values.',
    why: 'Platforms pick different copies, so one shows the theme title and another shows the SEO plugin title. Common when a theme and an SEO plugin both print tags.',
    fix: 'Keep one source of Open Graph tags. Turn off social meta in the theme or in the second plugin.'
  },
  // image
  {
    id: 'image-relative-url',
    severity: 'error',
    category: 'image',
    summary: 'The preview image URL is not absolute.',
    why: 'Crawlers do not resolve relative image URLs reliably; many drop the image.',
    fix: 'Use a full URL starting with https://.'
  },
  {
    id: 'image-mixed-content',
    severity: 'error',
    category: 'image',
    summary: 'An http preview image is used on an https page.',
    why: 'Several platforms refuse to load http images, so the card shows without an image.',
    fix: 'Serve the image over HTTPS and update the tag. On WordPress, set the site URL to https and re-save the SEO plugin settings.'
  },
  {
    id: 'image-not-https',
    severity: 'warning',
    category: 'image',
    summary: 'The preview image is served over http.',
    why: 'Platforms increasingly require HTTPS for preview images.',
    fix: 'Serve the image over HTTPS.'
  },
  {
    id: 'image-unreachable',
    severity: 'error',
    category: 'image',
    summary: 'The preview image does not return 200.',
    why: 'A broken image URL means a card without an image.',
    fix: 'Fix the image URL or upload the image again. Check for typos and deleted media.'
  },
  {
    id: 'image-blocked',
    severity: 'error',
    category: 'image',
    summary: 'The preview image is behind a login or hotlink protection.',
    why: 'Crawlers fetch images without cookies or a matching Referer, so protected images fail.',
    fix: 'Allow the image path in hotlink protection (Cloudflare Scrape Shield, cPanel, security plugins) and make sure it is public.'
  },
  {
    id: 'image-not-image',
    severity: 'error',
    category: 'image',
    summary: 'The preview image URL does not return an image content type.',
    why: 'Crawlers discard responses that are not images, such as HTML error or login pages.',
    fix: 'Point og:image at the image file itself and serve it with an image/* Content-Type.'
  },
  {
    id: 'image-svg',
    severity: 'error',
    category: 'image',
    summary: 'The preview image is an SVG.',
    why: 'Facebook, LinkedIn, X and WhatsApp do not render SVG preview images.',
    fix: 'Export the image as PNG or JPEG at 1200x630. hoistline og can render one.'
  },
  {
    id: 'image-format',
    severity: 'warning',
    category: 'image',
    summary: 'The preview image uses a format with uneven platform support.',
    why: 'AVIF, HEIC, BMP, TIFF and ICO previews fail on some platforms.',
    fix: 'Use JPEG or PNG for preview images.'
  },
  {
    id: 'image-unmeasured',
    severity: 'warning',
    category: 'image',
    summary: 'The preview image could not be measured.',
    why: 'If hoistline cannot read the dimensions, a crawler may fail to decode it too.',
    fix: 'Re-export the image as a standard JPEG or PNG.'
  },
  {
    id: 'image-too-small',
    severity: 'error',
    category: 'image',
    summary: 'The preview image is smaller than 200x200.',
    why: 'Facebook and LinkedIn ignore images below 200x200, so the card shows no image.',
    fix: 'Use an image of at least 1200x630.'
  },
  {
    id: 'image-small',
    severity: 'warning',
    category: 'image',
    summary: 'The preview image is smaller than 600x315.',
    why: 'Platforms show small images as a thumbnail beside the text instead of a large card.',
    fix: 'Use a 1200x630 image for the large card layout.'
  },
  {
    id: 'image-aspect',
    severity: 'info',
    category: 'image',
    summary: 'The preview image is far from the 1.91:1 ratio.',
    why: 'Platforms crop to roughly 1.91:1 or 2:1, cutting off text and faces near the edges.',
    fix: 'Use 1200x630 and keep text inside the center safe area. The HTML report shows each crop.'
  },
  {
    id: 'image-dimensions-mismatch',
    severity: 'warning',
    category: 'image',
    summary: 'og:image:width and og:image:height do not match the real image.',
    why: 'Platforms reserve space from the declared size and then stretch or crop the real image.',
    fix: 'Update og:image:width and og:image:height to the measured size, or regenerate the image.'
  },
  {
    id: 'image-large-file',
    severity: 'warning',
    category: 'image',
    summary: 'The preview image file is larger than the WhatsApp threshold.',
    why: 'WhatsApp often skips large preview images and shows a text-only preview. Limits change, so confirm current guidance.',
    fix: 'Compress the image (JPEG quality 80 usually lands well under 300 KB at 1200x630).'
  },
  {
    id: 'image-huge-file',
    severity: 'error',
    category: 'image',
    summary: 'The preview image is larger than 5 MB.',
    why: 'X rejects images over 5 MB and other platforms time out downloading them.',
    fix: 'Resize to 1200x630 and compress.'
  },
  // text
  {
    id: 'title-truncated',
    severity: 'info',
    category: 'text',
    summary: 'The title is longer than some platforms show.',
    why: 'The end of the title is cut off with an ellipsis on those platforms.',
    fix: 'Put the important words first, or shorten og:title to about 60 characters.'
  },
  {
    id: 'description-truncated',
    severity: 'info',
    category: 'text',
    summary: 'The description is longer than some platforms show.',
    why: 'The rest of the description is cut off on those platforms.',
    fix: 'Lead with the key point, or shorten og:description to about 100 characters.'
  },
  {
    id: 'title-is-site-name',
    severity: 'warning',
    category: 'text',
    summary: 'The preview title is only the site name.',
    why: 'Every page shares with the same title, so people cannot tell links apart.',
    fix: 'Set a page-specific og:title. In Yoast or Rank Math, check the title template for this post type.'
  },
  {
    id: 'duplicate-title',
    severity: 'warning',
    category: 'text',
    summary: 'Several pages share the same preview title.',
    why: 'Shared links look identical, which lowers clicks and confuses people.',
    fix: 'Give each page its own og:title.'
  },
  {
    id: 'duplicate-description',
    severity: 'warning',
    category: 'text',
    summary: 'Several pages share the same preview description.',
    why: 'A site-wide default description says nothing about the page being shared.',
    fix: 'Write a description for each page, or let the SEO plugin use the excerpt.'
  },
  // consistency
  {
    id: 'url-mismatch',
    severity: 'warning',
    category: 'consistency',
    summary: 'og:url and the canonical URL point to different addresses.',
    why: 'Platforms may group shares under og:url while search engines use the canonical, splitting counts and caches.',
    fix: 'Set og:url to the same value as rel="canonical".'
  },
  {
    id: 'canonical-mismatch',
    severity: 'warning',
    category: 'consistency',
    summary: 'The canonical URL differs from the final URL after redirects.',
    why: 'Platforms may fetch the canonical URL for the preview, which can redirect or show a different page.',
    fix: 'Make the canonical URL match the address the page is served from.'
  },
  {
    id: 'mixed-www',
    severity: 'warning',
    category: 'consistency',
    summary: 'URLs disagree on www and non-www.',
    why: 'Platforms treat www and non-www as different pages with separate caches and counts.',
    fix: 'Pick one host. On WordPress, set both WordPress Address and Site Address to the same host.'
  },
  {
    id: 'insecure-url-tag',
    severity: 'warning',
    category: 'consistency',
    summary: 'og:url or canonical uses http on an https page.',
    why: 'Platforms follow og:url for the preview and may land on an insecure or redirecting address.',
    fix: 'Use https in og:url and canonical. On WordPress, update the site URL to https.'
  },
  {
    id: 'relative-url-tag',
    severity: 'warning',
    category: 'consistency',
    summary: 'og:url is not an absolute URL.',
    why: 'Open Graph requires absolute URLs; relative values are ignored or resolved wrongly.',
    fix: 'Use the full https:// URL.'
  }
];

/** @type {Map<string, Rule>} */
export const RULES_BY_ID = new Map(RULES.map((r) => [r.id, r]));

export const SEVERITY_RANK = { info: 1, warning: 2, error: 3 };

/**
 * @param {string} id
 * @returns {Rule}
 */
export function getRule(id) {
  const rule = RULES_BY_ID.get(id);
  if (!rule) throw new Error(`Unknown rule id: ${id}`);
  return rule;
}
