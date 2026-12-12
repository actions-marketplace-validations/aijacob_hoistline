<p align="center"><img src="docs/logo.svg" alt="hoistline" width="240"></p>

<p align="center"><b>See your link before your audience does.</b></p>

<p align="center">
  <a href="https://github.com/aijacob/hoistline/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/aijacob/hoistline/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/hoistline"><img alt="npm" src="https://img.shields.io/npm/v/hoistline"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

hoistline checks how a link previews on WhatsApp, LinkedIn, X, Facebook, Slack, Telegram, Discord and iMessage. It requests each page as each platform's own crawler, reads the raw HTML the way those crawlers do (no JavaScript), and tells you what each platform will show, what is broken, and the exact tags to fix it. It runs as a CLI, a GitHub Action, a Claude Code plugin and an agent skill.

![A hoistline HTML report. Facebook, WhatsApp, Slack, Telegram and Discord show the card; Cloudflare serves a challenge page to LinkedIn, X and iMessage, so those cards are empty.](docs/hero.png)

<sub>A real report from the demo site in this repo (`npm run fixtures`). Cloudflare challenges LinkedInBot and Twitterbot on one page, so three platforms get no preview while the others look fine. iMessage is caught too because its fetch identifies as Twitterbot.</sub>

## What it checks

- **Crawler access.** Each platform's user agent, firewall challenges and blocks (Cloudflare, Sucuri, Wordfence, Imperva, AWS WAF, Vercel, DataDome, Akamai), robots.txt rules per crawler, redirects, and tags placed so late in a large page that some crawlers never read them.
- **Tags.** og:title, og:description, og:image with width, height, alt, type and secure_url, og:url, og:type, og:site_name, twitter:card, twitter:image, canonical, favicon and theme-color. Missing tags are reported with what each platform falls back to.
- **The image.** Downloaded and measured: absolute https URL, 200 status, image content type, login or hotlink protection, real pixel size, file size, format, and the crop each platform applies.
- **Text.** Title and description length against each platform's approximate truncation, duplicates across pages, and titles that are only the site name.
- **Consistency.** og:url against canonical against the final URL after redirects, www and non-www mixing, and http URLs on https pages.
- **Rendered mode.** With `--rendered`, pages are also rendered in Playwright to flag tags that only exist after JavaScript runs.

Every finding comes with a fix: the meta tags to add, where to set them in Yoast SEO and Rank Math, and links to the Facebook Sharing Debugger and LinkedIn Post Inspector for clearing cached previews.

## Quick start

```sh
npx hoistline https://example.com/your-page --html
```

That prints a report in the terminal and writes `hoistline-report.html` with a preview card per platform. The same command works in PowerShell, Command Prompt, macOS and Linux shells. Node 20 or newer is required.

Check a whole site from its sitemap (WordPress, Yoast SEO and Rank Math sitemap indexes are followed):

```sh
npx hoistline --sitemap https://example.com/sitemap_index.xml --max-pages 50 --html
```

To try it without touching a real site, clone the repo and run the fixture site:

```sh
npm install
npm run fixtures
npx hoistline http://localhost:4517/demo/cafe-hours http://localhost:4517/bare --html
```

## Install

### CLI

```sh
npx hoistline <url>            # no install
npm install --save-dev hoistline
```

### GitHub Action

Check every deploy preview and comment a summary table on the pull request. The comment is updated in place on later runs instead of stacking.

```yaml
name: Link previews
on: deployment_status

jobs:
  hoistline:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@v5
      - uses: aijacob/hoistline@v0.1.0
        with:
          urls: ${{ github.event.deployment_status.environment_url }}
          fail-on: error
```

The HTML and JSON reports are uploaded as the `hoistline-report` artifact. Add `sarif: 'true'` and `security-events: write` to send findings to code scanning. Inputs mirror the CLI flags: `urls`, `sitemap`, `list`, `max-pages`, `platforms`, `fail-on`, `rendered`, `timeout`, `whatsapp-max-kb`, `config`, `html-report`, `json-report`, `upload-artifact`, `sarif`, `comment`. Outputs: `errors`, `warnings`, `info`, `exit-code`, `html-report`, `json-report`. See [action.yml](action.yml) for every input.

hoistline fetches the URLs you pass and the images and sitemaps those pages point to. In workflows triggered by forks, do not pass URLs taken from untrusted pull request content.

### Claude Code plugin

```text
/plugin marketplace add aijacob/hoistline
/plugin install hoistline@hoistline
```

This adds two slash commands and the skill:

- `/hoistline <url...>` checks the URLs, explains what each platform will show, and applies the tag fixes in your codebase or gives WordPress steps.
- `/hoistline-og --title "..."` renders a 1200x630 preview image.

### Agent skill

Copy `skills/hoistline` into your agent's skills folder, for example `~/.claude/skills/hoistline` (personal) or `.claude/skills/hoistline` (one project). The skill tells the agent how to run the CLI, read the JSON, fix the tags, and re-run until the page is clean. On Windows the personal folder is `%USERPROFILE%\.claude\skills\hoistline`.

## Usage

```text
hoistline [check] <url...> [options]
hoistline og --title <text> [options]
hoistline rules
```

| Option | Meaning |
| --- | --- |
| `--list <file>` | Text file with one URL per line (`#` starts a comment) |
| `--sitemap <url>` | Sitemap or sitemap index |
| `--max-pages <n>` | Page limit, default 50 |
| `--platforms <ids>` | Comma list of `facebook,linkedin,x,whatsapp,slack,telegram,discord,imessage` |
| `--rendered` | Also render with Playwright and flag JavaScript-only tags |
| `--whatsapp-max-kb <n>` | Image size that triggers the WhatsApp warning, default 300 |
| `--late-tag-kb <n>` | Offset after which a tag counts as late, default 512 |
| `--timeout <ms>` | Per request timeout, default 10000 |
| `--concurrency <n>` | Parallel requests, default 4 |
| `--config <file>` | Config file, default `./hoistline.config.json` |
| `--json [file]` | JSON report, to stdout without a file name |
| `--md [file]` | Markdown report, to stdout without a file name |
| `--sarif [file]` | SARIF 2.1.0, to stdout without a file name |
| `--html [file]` | HTML preview report, default `hoistline-report.html` |
| `--fail-on <level>` | `error` (default), `warning`, `info` or `none` |
| `--verbose` | Also list info findings and fixes in the terminal |
| `--quiet`, `--no-color` | Quieter or plain terminal output |

Exit codes: `0` when clean, `1` when findings reach `--fail-on`, `2` on tool errors such as a bad flag, an unreadable URL list or missing Playwright.

`--rendered` needs Playwright, which hoistline lists as an optional peer dependency:

```sh
npm install --save-dev playwright
npx playwright install chromium
```

If Playwright's Chromium is missing, hoistline tries an installed Google Chrome.

## OG image generator

```sh
npx hoistline og --title "Spring menu is here" --subtitle "Order before Friday" --site "Harbor Coffee" --logo logo.png --bg "#1B2A41" --accent "#F2B705" --out public/og/spring.png
```

Three built-in templates (`masthead`, `split`, `signal`), selected with `--template`. Output is 1200x630 unless you pass `--width` and `--height`. Text is set in Inter, which ships with the package, so images look the same on every machine.

Custom templates:

- An `.svg` file with `{{title}}`, `{{subtitle}}`, `{{site}}`, `{{bg}}`, `{{accent}}`, `{{fg}}`, `{{logo}}` (data URI), `{{width}}`, `{{height}}` and `{{titleLine1}}` to `{{titleLine3}}` (the title pre-wrapped).
- A `.js` or `.mjs` file whose default export takes those values and returns an SVG string.

Batch mode renders one image per row of a CSV with columns `file,title,subtitle` and optionally `site,logo,bg,accent,fg,template`:

```sh
npx hoistline og --csv pages.csv --out-dir public/og
```

The social preview image of this repository was made with `hoistline og --template signal --width 1280 --height 640`.

## WordPress and Elementor

Most findings on WordPress sites come from four places, and the fix output names the setting for each:

- **The SEO plugin.** Yoast SEO and Rank Math print the Open Graph and X tags. Set titles, descriptions and images per page in their Social tabs, and site-wide defaults in their settings. hoistline gives both paths for every fix.
- **Themes and extra plugins printing a second set of tags.** `conflicting-tag` catches a theme and an SEO plugin both printing og:title. Keep one source.
- **Page builder CSS.** Elementor can print large inline CSS before the SEO tags. `late-meta-tag` flags this; the fix is the External File CSS print method.
- **Security and CDN layers.** Cloudflare bot challenges, Wordfence rate limits and hotlink protection block crawlers and images for some platforms and not others. Those findings name the crawler and the vendor.

## Rules

<!-- rules:start -->

| Rule | Severity | What it catches |
| --- | --- | --- |
| [`page-unreachable`](docs/rules.md#page-unreachable) | error | The page could not be fetched by any crawler. |
| [`page-status`](docs/rules.md#page-status) | error | The page returns an HTTP error status to every crawler. |
| [`not-html`](docs/rules.md#not-html) | error | The page is not served as HTML. |
| [`crawler-blocked`](docs/rules.md#crawler-blocked) | error | One platform crawler gets an error status while others get the page. |
| [`crawler-challenged`](docs/rules.md#crawler-challenged) | error | A platform crawler receives a firewall challenge page instead of the page. |
| [`crawler-error`](docs/rules.md#crawler-error) | error | A platform crawler fetch failed with a network error or timeout. |
| [`bot-html-differs`](docs/rules.md#bot-html-differs) | warning | Platforms receive different preview tags for the same URL. |
| [`robots-blocks-preview`](docs/rules.md#robots-blocks-preview) | error | robots.txt disallows a crawler that is documented to obey it. |
| [`robots-disallowed`](docs/rules.md#robots-disallowed) | warning | robots.txt disallows a platform crawler for this path. |
| [`late-meta-tag`](docs/rules.md#late-meta-tag) | warning | A preview tag sits far into a very large HTML document. |
| [`meta-in-body`](docs/rules.md#meta-in-body) | info | A preview tag appears inside <body> instead of <head>. |
| [`js-only-tag`](docs/rules.md#js-only-tag) | error | A preview tag exists only after JavaScript runs. |
| [`redirect-chain`](docs/rules.md#redirect-chain) | info | The URL redirects before reaching the page. |
| [`missing-og-title`](docs/rules.md#missing-og-title) | error | og:title is missing. |
| [`missing-og-description`](docs/rules.md#missing-og-description) | warning | og:description is missing. |
| [`missing-og-image`](docs/rules.md#missing-og-image) | error | og:image is missing. |
| [`missing-og-image-dimensions`](docs/rules.md#missing-og-image-dimensions) | warning | og:image:width or og:image:height is missing. |
| [`missing-og-image-alt`](docs/rules.md#missing-og-image-alt) | info | og:image:alt is missing. |
| [`missing-og-image-type`](docs/rules.md#missing-og-image-type) | info | og:image:type is missing. |
| [`missing-og-image-secure-url`](docs/rules.md#missing-og-image-secure-url) | info | og:image uses http and og:image:secure_url is missing. |
| [`missing-og-url`](docs/rules.md#missing-og-url) | warning | og:url is missing. |
| [`missing-og-type`](docs/rules.md#missing-og-type) | info | og:type is missing. |
| [`missing-og-site-name`](docs/rules.md#missing-og-site-name) | info | og:site_name is missing. |
| [`missing-twitter-card`](docs/rules.md#missing-twitter-card) | warning | twitter:card is missing. |
| [`missing-twitter-image`](docs/rules.md#missing-twitter-image) | info | twitter:image is missing; X falls back to og:image. |
| [`invalid-twitter-card`](docs/rules.md#invalid-twitter-card) | warning | twitter:card has a value X does not recognise. |
| [`missing-canonical`](docs/rules.md#missing-canonical) | warning | The page has no rel="canonical" link. |
| [`missing-favicon`](docs/rules.md#missing-favicon) | warning | No favicon link is declared. |
| [`missing-theme-color`](docs/rules.md#missing-theme-color) | info | theme-color is missing. |
| [`missing-title`](docs/rules.md#missing-title) | warning | The page has no <title> element. |
| [`empty-tag`](docs/rules.md#empty-tag) | error | A preview tag is present but empty. |
| [`conflicting-tag`](docs/rules.md#conflicting-tag) | warning | A preview tag appears more than once with different values. |
| [`image-relative-url`](docs/rules.md#image-relative-url) | error | The preview image URL is not absolute. |
| [`image-mixed-content`](docs/rules.md#image-mixed-content) | error | An http preview image is used on an https page. |
| [`image-not-https`](docs/rules.md#image-not-https) | warning | The preview image is served over http. |
| [`image-unreachable`](docs/rules.md#image-unreachable) | error | The preview image does not return 200. |
| [`image-blocked`](docs/rules.md#image-blocked) | error | The preview image is behind a login or hotlink protection. |
| [`image-not-image`](docs/rules.md#image-not-image) | error | The preview image URL does not return an image content type. |
| [`image-svg`](docs/rules.md#image-svg) | error | The preview image is an SVG. |
| [`image-format`](docs/rules.md#image-format) | warning | The preview image uses a format with uneven platform support. |
| [`image-unmeasured`](docs/rules.md#image-unmeasured) | warning | The preview image could not be measured. |
| [`image-too-small`](docs/rules.md#image-too-small) | error | The preview image is smaller than 200x200. |
| [`image-small`](docs/rules.md#image-small) | warning | The preview image is smaller than 600x315. |
| [`image-aspect`](docs/rules.md#image-aspect) | info | The preview image is far from the 1.91:1 ratio. |
| [`image-dimensions-mismatch`](docs/rules.md#image-dimensions-mismatch) | warning | og:image:width and og:image:height do not match the real image. |
| [`image-large-file`](docs/rules.md#image-large-file) | warning | The preview image file is larger than the WhatsApp threshold. |
| [`image-huge-file`](docs/rules.md#image-huge-file) | error | The preview image is larger than 5 MB. |
| [`title-truncated`](docs/rules.md#title-truncated) | info | The title is longer than some platforms show. |
| [`description-truncated`](docs/rules.md#description-truncated) | info | The description is longer than some platforms show. |
| [`title-is-site-name`](docs/rules.md#title-is-site-name) | warning | The preview title is only the site name. |
| [`duplicate-title`](docs/rules.md#duplicate-title) | warning | Several pages share the same preview title. |
| [`duplicate-description`](docs/rules.md#duplicate-description) | warning | Several pages share the same preview description. |
| [`url-mismatch`](docs/rules.md#url-mismatch) | warning | og:url and the canonical URL point to different addresses. |
| [`canonical-mismatch`](docs/rules.md#canonical-mismatch) | warning | The canonical URL differs from the final URL after redirects. |
| [`mixed-www`](docs/rules.md#mixed-www) | warning | URLs disagree on www and non-www. |
| [`insecure-url-tag`](docs/rules.md#insecure-url-tag) | warning | og:url or canonical uses http on an https page. |
| [`relative-url-tag`](docs/rules.md#relative-url-tag) | warning | og:url is not an absolute URL. |

<!-- rules:end -->

Each rule's id, severity, why it matters and fix are in [docs/rules.md](docs/rules.md). `hoistline rules` lists them in the terminal.

## Configuration

`hoistline.config.json` at the project root. Command line flags override it. The schema is in [schema/hoistline.config.schema.json](schema/hoistline.config.schema.json), so editors can autocomplete it:

```json
{
  "$schema": "https://raw.githubusercontent.com/aijacob/hoistline/main/schema/hoistline.config.schema.json",
  "sitemap": "https://example.com/sitemap_index.xml",
  "maxPages": 100,
  "platforms": ["facebook", "linkedin", "x", "whatsapp", "slack"],
  "failOn": "warning",
  "whatsappMaxKb": 300,
  "ignore": ["/tag/", "/^https://example\\.com/author/"],
  "rules": {
    "missing-theme-color": "off",
    "image-aspect": "warning"
  },
  "truncation": {
    "whatsapp": { "title": 70, "description": 90 }
  }
}
```

| Key | Default | Meaning |
| --- | --- | --- |
| `urls` | `[]` | Page URLs to check |
| `list` | `null` | URL list file, relative to the config file |
| `sitemap` | `null` | Sitemap or sitemap index URL |
| `maxPages` | `50` | Page limit |
| `platforms` | all | Platforms to fetch as |
| `failOn` | `"error"` | Lowest severity that exits with 1 |
| `timeoutMs` | `10000` | Per request timeout |
| `concurrency` | `4` | Parallel requests |
| `rendered` | `false` | Also render with Playwright |
| `whatsappMaxKb` | `300` | Image size for the WhatsApp warning |
| `lateTagKb` | `512` | Offset after which a tag counts as late |
| `truncation` | `{}` | Per platform `title` and `description` character overrides |
| `rules` | `{}` | Per rule `"off"`, `"error"`, `"warning"` or `"info"` |
| `ignore` | `[]` | Skip URLs containing a string, or matching `/regex/flags` |

## Platform numbers are approximate

Truncation lengths, crops and the WhatsApp size threshold are approximations taken from observed previews. Platforms change them without notice and they vary by device, so treat them as guidance and confirm current behavior with each platform's own tools before relying on a number. You can override truncation per platform in the config.

| Platform | Title (chars) | Description (chars) | Image crop |
| --- | --- | --- | --- |
| Facebook | ~88 | ~120 | 1.91:1 |
| LinkedIn | ~100 | not shown | 1.91:1 |
| X | ~70 | ~125 | 2:1, square for `summary` cards |
| WhatsApp | ~80 | ~100 | 1.91:1, square thumbnail for small images |
| Slack | ~150 | ~250 | uncropped |
| Telegram | ~100 | ~200 | uncropped |
| Discord | ~256 | ~350 | uncropped |
| iMessage | ~60 | not shown | 1.91:1 |

The cards in the HTML report use neutral layouts labelled with the platform name. They are not screenshots of the platforms and contain no platform logos or interface.

## How it compares

- **opengraph.xyz** gives a fast, free preview of one URL for Facebook, X and other platforms, plus a tag generator. It fetches the page with its own server, so a page can look fine there while Cloudflare challenges LinkedInBot or robots.txt blocks Twitterbot. It checks one URL at a time and has no CI mode.
- **metatags.io** is good for drafting: you edit the title, description and image and copy the generated code, with previews for Google, X, Facebook, LinkedIn, Pinterest and Slack. It is built for writing tags rather than auditing a deployed site, covers one URL at a time, and does not preview WhatsApp, Telegram, Discord or iMessage.
- **Facebook Sharing Debugger and LinkedIn Post Inspector** are the ground truth for their own platform and the only way to clear their caches. Each needs a signed-in account and covers one platform and one URL per run. X no longer offers a card preview in its validator.
- **hoistline** fills the gap between them: every platform in one run, fetched with the real crawler user agents, with firewall and robots.txt detection per crawler, batch runs over a sitemap, and CI output (exit codes, SARIF, PR comments). Its cards are approximations rather than the platforms' own rendering, and it cannot clear platform caches, so it links to the official debuggers for that last step.

## Node API

```js
import { runCheck, mergeConfig, DEFAULTS, toHtml } from 'hoistline';

const report = await runCheck(mergeConfig(DEFAULTS, { urls: ['https://example.com/'] }));
console.log(report.summary); // { pages, error, warning, info }
```

`renderOgImage(options)` returns PNG bytes for the generator.

## Privacy

No telemetry. hoistline makes requests only to the URLs you give it and to what those pages reference: robots.txt on the same origin, the og:image and twitter:image files, and the sitemaps you pass. Nothing is sent anywhere else.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## License

MIT. Copyright (c) 2026 Athul Iyju Jacob. The bundled Inter font is under the SIL Open Font License 1.1 ([assets/fonts/OFL.txt](assets/fonts/OFL.txt)).

Author: Athul Iyju Jacob <aijacob@oldport.ae>
