# Rules

Every finding hoistline reports has a rule id, a default severity, a one-line message, why it matters and how to fix it. Change severities or turn rules off in `hoistline.config.json`:

```json
{ "rules": { "missing-theme-color": "off", "image-aspect": "warning" } }
```

Truncation and size thresholds are approximations. Platforms change them without notice, so confirm current behavior in each platform's own debugger.

| Rule | Severity | Category |
| --- | --- | --- |
| [`page-unreachable`](#page-unreachable) | error | Crawling, firewalls and robots.txt |
| [`page-status`](#page-status) | error | Crawling, firewalls and robots.txt |
| [`not-html`](#not-html) | error | Crawling, firewalls and robots.txt |
| [`crawler-blocked`](#crawler-blocked) | error | Crawling, firewalls and robots.txt |
| [`crawler-challenged`](#crawler-challenged) | error | Crawling, firewalls and robots.txt |
| [`crawler-error`](#crawler-error) | error | Crawling, firewalls and robots.txt |
| [`bot-html-differs`](#bot-html-differs) | warning | Crawling, firewalls and robots.txt |
| [`robots-blocks-preview`](#robots-blocks-preview) | error | Crawling, firewalls and robots.txt |
| [`robots-disallowed`](#robots-disallowed) | warning | Crawling, firewalls and robots.txt |
| [`late-meta-tag`](#late-meta-tag) | warning | Crawling, firewalls and robots.txt |
| [`meta-in-body`](#meta-in-body) | info | Crawling, firewalls and robots.txt |
| [`js-only-tag`](#js-only-tag) | error | Crawling, firewalls and robots.txt |
| [`redirect-chain`](#redirect-chain) | info | Crawling, firewalls and robots.txt |
| [`missing-og-title`](#missing-og-title) | error | Tags |
| [`missing-og-description`](#missing-og-description) | warning | Tags |
| [`missing-og-image`](#missing-og-image) | error | Tags |
| [`missing-og-image-dimensions`](#missing-og-image-dimensions) | warning | Tags |
| [`missing-og-image-alt`](#missing-og-image-alt) | info | Tags |
| [`missing-og-image-type`](#missing-og-image-type) | info | Tags |
| [`missing-og-image-secure-url`](#missing-og-image-secure-url) | info | Tags |
| [`missing-og-url`](#missing-og-url) | warning | Tags |
| [`missing-og-type`](#missing-og-type) | info | Tags |
| [`missing-og-site-name`](#missing-og-site-name) | info | Tags |
| [`missing-twitter-card`](#missing-twitter-card) | warning | Tags |
| [`missing-twitter-image`](#missing-twitter-image) | info | Tags |
| [`invalid-twitter-card`](#invalid-twitter-card) | warning | Tags |
| [`missing-canonical`](#missing-canonical) | warning | Tags |
| [`missing-favicon`](#missing-favicon) | warning | Tags |
| [`missing-theme-color`](#missing-theme-color) | info | Tags |
| [`missing-title`](#missing-title) | warning | Tags |
| [`empty-tag`](#empty-tag) | error | Tags |
| [`conflicting-tag`](#conflicting-tag) | warning | Tags |
| [`image-relative-url`](#image-relative-url) | error | Preview image |
| [`image-mixed-content`](#image-mixed-content) | error | Preview image |
| [`image-not-https`](#image-not-https) | warning | Preview image |
| [`image-unreachable`](#image-unreachable) | error | Preview image |
| [`image-blocked`](#image-blocked) | error | Preview image |
| [`image-not-image`](#image-not-image) | error | Preview image |
| [`image-svg`](#image-svg) | error | Preview image |
| [`image-format`](#image-format) | warning | Preview image |
| [`image-unmeasured`](#image-unmeasured) | warning | Preview image |
| [`image-too-small`](#image-too-small) | error | Preview image |
| [`image-small`](#image-small) | warning | Preview image |
| [`image-aspect`](#image-aspect) | info | Preview image |
| [`image-dimensions-mismatch`](#image-dimensions-mismatch) | warning | Preview image |
| [`image-large-file`](#image-large-file) | warning | Preview image |
| [`image-huge-file`](#image-huge-file) | error | Preview image |
| [`title-truncated`](#title-truncated) | info | Title and description text |
| [`description-truncated`](#description-truncated) | info | Title and description text |
| [`title-is-site-name`](#title-is-site-name) | warning | Title and description text |
| [`duplicate-title`](#duplicate-title) | warning | Title and description text |
| [`duplicate-description`](#duplicate-description) | warning | Title and description text |
| [`url-mismatch`](#url-mismatch) | warning | URL consistency |
| [`canonical-mismatch`](#canonical-mismatch) | warning | URL consistency |
| [`mixed-www`](#mixed-www) | warning | URL consistency |
| [`insecure-url-tag`](#insecure-url-tag) | warning | URL consistency |
| [`relative-url-tag`](#relative-url-tag) | warning | URL consistency |

## Crawling, firewalls and robots.txt

### page-unreachable

Severity: **error**

The page could not be fetched by any crawler.

Why it matters: No platform can build a preview for a page it cannot download.

Fix: Check that the URL is public, resolves in DNS and answers over HTTPS within a few seconds.

### page-status

Severity: **error**

The page returns an HTTP error status to every crawler.

Why it matters: Crawlers drop previews for pages that answer with 4xx or 5xx.

Fix: Make the URL return 200. If it moved, redirect it with a 301 to the new address.

### not-html

Severity: **error**

The page is not served as HTML.

Why it matters: Preview crawlers only read meta tags from text/html responses.

Fix: Serve the page with Content-Type: text/html, or share a URL that points to an HTML page.

### crawler-blocked

Severity: **error**

One platform crawler gets an error status while others get the page.

Why it matters: That platform shows a bare link or nothing at all, while the others look fine, so the problem is easy to miss.

Fix: Allow the crawler user agent in your firewall, security plugin or CDN bot settings (for example a Cloudflare WAF skip rule for verified bots).

### crawler-challenged

Severity: **error**

A platform crawler receives a firewall challenge page instead of the page.

Why it matters: Crawlers cannot solve JavaScript or CAPTCHA challenges, so the preview uses the challenge page title or fails.

Fix: Exempt social crawlers from bot challenges. In Cloudflare, allow verified bots or add a WAF skip rule for these user agents; in Wordfence or Sucuri, allowlist them.

### crawler-error

Severity: **error**

A platform crawler fetch failed with a network error or timeout.

Why it matters: Crawlers give up after a few seconds; a slow or dropped response means no preview.

Fix: Check server response time for bot traffic and any rate limiting that targets these user agents.

### bot-html-differs

Severity: **warning**

Platforms receive different preview tags for the same URL.

Why it matters: Caching, A/B tests or bot-specific rendering can make one platform show a different title or image than another.

Fix: Serve the same head tags to every user agent. Check cache plugins, CDN device rules and any user-agent based redirects.

### robots-blocks-preview

Severity: **error**

robots.txt disallows a crawler that is documented to obey it.

Why it matters: LinkedIn and X skip the preview when robots.txt disallows their crawler.

Fix: Add an Allow rule for the crawler, for example a "User-agent: Twitterbot" group with "Allow: /".

### robots-disallowed

Severity: **warning**

robots.txt disallows a platform crawler for this path.

Why it matters: Some platforms ignore robots.txt for link previews and some do not; behavior changes without notice.

Fix: If you want previews, allow the crawler for this path in robots.txt.

### late-meta-tag

Severity: **warning**

A preview tag sits far into a very large HTML document.

Why it matters: Some crawlers only read the first part of a page and never see tags placed after large inline CSS or scripts.

Fix: Move Open Graph and Twitter tags to the top of <head>. On WordPress, reduce inline CSS that page builders print before the SEO plugin output.

### meta-in-body

Severity: **info**

A preview tag appears inside <body> instead of <head>.

Why it matters: Most crawlers still read it, but strict parsers stop at the end of <head>.

Fix: Output preview tags from the head. Remove meta tags placed in page builder HTML widgets.

### js-only-tag

Severity: **error**

A preview tag exists only after JavaScript runs.

Why it matters: Social crawlers do not run JavaScript, so they never see tags added by client-side code.

Fix: Render preview tags on the server (SSR, static generation or your SEO plugin), not with client-side scripts.

### redirect-chain

Severity: **info**

The URL redirects before reaching the page.

Why it matters: Each hop costs crawler time, and some crawlers stop following redirects after a few hops.

Fix: Share the final URL, and point og:url and canonical at it.

## Tags

### missing-og-title

Severity: **error**

og:title is missing.

Why it matters: Platforms fall back to <title>, which usually carries a site name suffix and SEO wording that reads badly in a share.

Fix: Add <meta property="og:title" content="..."> with a short, human title.

### missing-og-description

Severity: **warning**

og:description is missing.

Why it matters: Platforms fall back to the meta description or show no description at all.

Fix: Add <meta property="og:description" content="..."> with one or two sentences.

### missing-og-image

Severity: **error**

og:image is missing.

Why it matters: Without an image most platforms show a small text-only card, and Facebook may pick a random image from the page.

Fix: Add <meta property="og:image" content="https://..."> pointing to a 1200x630 image.

### missing-og-image-dimensions

Severity: **warning**

og:image:width or og:image:height is missing.

Why it matters: Facebook and WhatsApp may show no image on the first share until they have downloaded and measured it.

Fix: Add og:image:width and og:image:height with the real pixel size.

### missing-og-image-alt

Severity: **info**

og:image:alt is missing.

Why it matters: Screen reader users get no description of the preview image.

Fix: Add <meta property="og:image:alt" content="..."> describing the image.

### missing-og-image-type

Severity: **info**

og:image:type is missing.

Why it matters: Crawlers can process the image faster when the type is declared, and it documents the format for the team.

Fix: Add <meta property="og:image:type" content="image/jpeg"> (or image/png).

### missing-og-image-secure-url

Severity: **info**

og:image uses http and og:image:secure_url is missing.

Why it matters: Some platforms only load images over HTTPS and look for og:image:secure_url when og:image is http.

Fix: Serve the image over HTTPS and use that URL in og:image, or add og:image:secure_url.

### missing-og-url

Severity: **warning**

og:url is missing.

Why it matters: Platforms use og:url to group shares and likes; without it, URL variants with tracking parameters count separately.

Fix: Add <meta property="og:url" content="https://..."> set to the canonical URL.

### missing-og-type

Severity: **info**

og:type is missing.

Why it matters: Platforms assume "website". Articles benefit from og:type "article" with published time.

Fix: Add <meta property="og:type" content="website"> or "article".

### missing-og-site-name

Severity: **info**

og:site_name is missing.

Why it matters: Slack, Telegram and Discord show the site name above the title; without it they show the domain.

Fix: Add <meta property="og:site_name" content="Your Brand">.

### missing-twitter-card

Severity: **warning**

twitter:card is missing.

Why it matters: X shows a small summary card instead of the large image card.

Fix: Add <meta name="twitter:card" content="summary_large_image">.

### missing-twitter-image

Severity: **info**

twitter:image is missing; X falls back to og:image.

Why it matters: Only matters if you want a different image on X.

Fix: Optional: add <meta name="twitter:image" content="https://..."> if X needs its own image.

### invalid-twitter-card

Severity: **warning**

twitter:card has a value X does not recognise.

Why it matters: X ignores unknown card types and shows a plain link.

Fix: Use summary_large_image, summary, app or player.

### missing-canonical

Severity: **warning**

The page has no rel="canonical" link.

Why it matters: Without a canonical URL, shares of the same page with different parameters split their counts and previews.

Fix: Add <link rel="canonical" href="https://...">. Yoast SEO and Rank Math add it by default.

### missing-favicon

Severity: **warning**

No favicon link is declared.

Why it matters: Slack and iMessage show the site icon next to the preview; without one they show a generic icon.

Fix: Add <link rel="icon" href="/favicon.png">. On WordPress set Site Icon under Appearance, Customize, Site Identity.

### missing-theme-color

Severity: **info**

theme-color is missing.

Why it matters: Discord uses it as the accent stripe of the embed.

Fix: Add <meta name="theme-color" content="#0f766e"> with your brand color.

### missing-title

Severity: **warning**

The page has no <title> element.

Why it matters: It is the last fallback for every platform and shows in browser tabs and search results.

Fix: Add a <title> element in <head>.

### empty-tag

Severity: **error**

A preview tag is present but empty.

Why it matters: An empty tag blocks the fallback on some platforms, so the preview shows nothing.

Fix: Fill in the content attribute or remove the tag.

### conflicting-tag

Severity: **warning**

A preview tag appears more than once with different values.

Why it matters: Platforms pick different copies, so one shows the theme title and another shows the SEO plugin title. Common when a theme and an SEO plugin both print tags.

Fix: Keep one source of Open Graph tags. Turn off social meta in the theme or in the second plugin.

## Preview image

### image-relative-url

Severity: **error**

The preview image URL is not absolute.

Why it matters: Crawlers do not resolve relative image URLs reliably; many drop the image.

Fix: Use a full URL starting with https://.

### image-mixed-content

Severity: **error**

An http preview image is used on an https page.

Why it matters: Several platforms refuse to load http images, so the card shows without an image.

Fix: Serve the image over HTTPS and update the tag. On WordPress, set the site URL to https and re-save the SEO plugin settings.

### image-not-https

Severity: **warning**

The preview image is served over http.

Why it matters: Platforms increasingly require HTTPS for preview images.

Fix: Serve the image over HTTPS.

### image-unreachable

Severity: **error**

The preview image does not return 200.

Why it matters: A broken image URL means a card without an image.

Fix: Fix the image URL or upload the image again. Check for typos and deleted media.

### image-blocked

Severity: **error**

The preview image is behind a login or hotlink protection.

Why it matters: Crawlers fetch images without cookies or a matching Referer, so protected images fail.

Fix: Allow the image path in hotlink protection (Cloudflare Scrape Shield, cPanel, security plugins) and make sure it is public.

### image-not-image

Severity: **error**

The preview image URL does not return an image content type.

Why it matters: Crawlers discard responses that are not images, such as HTML error or login pages.

Fix: Point og:image at the image file itself and serve it with an image/* Content-Type.

### image-svg

Severity: **error**

The preview image is an SVG.

Why it matters: Facebook, LinkedIn, X and WhatsApp do not render SVG preview images.

Fix: Export the image as PNG or JPEG at 1200x630. hoistline og can render one.

### image-format

Severity: **warning**

The preview image uses a format with uneven platform support.

Why it matters: AVIF, HEIC, BMP, TIFF and ICO previews fail on some platforms.

Fix: Use JPEG or PNG for preview images.

### image-unmeasured

Severity: **warning**

The preview image could not be measured.

Why it matters: If hoistline cannot read the dimensions, a crawler may fail to decode it too.

Fix: Re-export the image as a standard JPEG or PNG.

### image-too-small

Severity: **error**

The preview image is smaller than 200x200.

Why it matters: Facebook and LinkedIn ignore images below 200x200, so the card shows no image.

Fix: Use an image of at least 1200x630.

### image-small

Severity: **warning**

The preview image is smaller than 600x315.

Why it matters: Platforms show small images as a thumbnail beside the text instead of a large card.

Fix: Use a 1200x630 image for the large card layout.

### image-aspect

Severity: **info**

The preview image is far from the 1.91:1 ratio.

Why it matters: Platforms crop to roughly 1.91:1 or 2:1, cutting off text and faces near the edges.

Fix: Use 1200x630 and keep text inside the center safe area. The HTML report shows each crop.

### image-dimensions-mismatch

Severity: **warning**

og:image:width and og:image:height do not match the real image.

Why it matters: Platforms reserve space from the declared size and then stretch or crop the real image.

Fix: Update og:image:width and og:image:height to the measured size, or regenerate the image.

### image-large-file

Severity: **warning**

The preview image file is larger than the WhatsApp threshold.

Why it matters: WhatsApp often skips large preview images and shows a text-only preview. Limits change, so confirm current guidance.

Fix: Compress the image (JPEG quality 80 usually lands well under 300 KB at 1200x630).

### image-huge-file

Severity: **error**

The preview image is larger than 5 MB.

Why it matters: X rejects images over 5 MB and other platforms time out downloading them.

Fix: Resize to 1200x630 and compress.

## Title and description text

### title-truncated

Severity: **info**

The title is longer than some platforms show.

Why it matters: The end of the title is cut off with an ellipsis on those platforms.

Fix: Put the important words first, or shorten og:title to about 60 characters.

### description-truncated

Severity: **info**

The description is longer than some platforms show.

Why it matters: The rest of the description is cut off on those platforms.

Fix: Lead with the key point, or shorten og:description to about 100 characters.

### title-is-site-name

Severity: **warning**

The preview title is only the site name.

Why it matters: Every page shares with the same title, so people cannot tell links apart.

Fix: Set a page-specific og:title. In Yoast or Rank Math, check the title template for this post type.

### duplicate-title

Severity: **warning**

Several pages share the same preview title.

Why it matters: Shared links look identical, which lowers clicks and confuses people.

Fix: Give each page its own og:title.

### duplicate-description

Severity: **warning**

Several pages share the same preview description.

Why it matters: A site-wide default description says nothing about the page being shared.

Fix: Write a description for each page, or let the SEO plugin use the excerpt.

## URL consistency

### url-mismatch

Severity: **warning**

og:url and the canonical URL point to different addresses.

Why it matters: Platforms may group shares under og:url while search engines use the canonical, splitting counts and caches.

Fix: Set og:url to the same value as rel="canonical".

### canonical-mismatch

Severity: **warning**

The canonical URL differs from the final URL after redirects.

Why it matters: Platforms may fetch the canonical URL for the preview, which can redirect or show a different page.

Fix: Make the canonical URL match the address the page is served from.

### mixed-www

Severity: **warning**

URLs disagree on www and non-www.

Why it matters: Platforms treat www and non-www as different pages with separate caches and counts.

Fix: Pick one host. On WordPress, set both WordPress Address and Site Address to the same host.

### insecure-url-tag

Severity: **warning**

og:url or canonical uses http on an https page.

Why it matters: Platforms follow og:url for the preview and may land on an insecure or redirecting address.

Fix: Use https in og:url and canonical. On WordPress, update the site URL to https.

### relative-url-tag

Severity: **warning**

og:url is not an absolute URL.

Why it matters: Open Graph requires absolute URLs; relative values are ignored or resolved wrongly.

Fix: Use the full https:// URL.
