---
name: hoistline
description: Check how page URLs preview on WhatsApp, LinkedIn, X, Facebook, Slack, Telegram, Discord and iMessage, then fix the meta tags. Use when shared links show the wrong title or image.
---

# hoistline: social link preview checks

hoistline fetches each URL as the real crawler of each platform (facebookexternalhit, LinkedInBot, Twitterbot, WhatsApp, Slackbot, TelegramBot, Discordbot and an iMessage-style fetch), parses the raw HTML without running JavaScript, and reports what each platform will show and why.

## When to use

- A shared link shows the wrong title, no image, an old image, or a bare URL.
- Before launching or redesigning a site, or after changing an SEO plugin, theme, CDN or firewall.
- When the user asks for Open Graph, Twitter card, og:image or link preview help.

## Run it

Always use the JSON output so you can read results reliably.

```
npx -y hoistline <url> [more urls] --json hoistline.json --quiet
npx -y hoistline --sitemap https://example.com/sitemap.xml --max-pages 25 --json hoistline.json --quiet
```

On Windows PowerShell the same commands work. Useful flags:

- `--platforms facebook,linkedin,whatsapp` to limit platforms.
- `--rendered` to flag tags that exist only after JavaScript runs. Needs Playwright (`npm i -D playwright`).
- `--html hoistline-report.html` for the visual preview report. Offer it to the user; it shows each platform card and image crop.

Exit codes: 0 clean, 1 findings at or above `--fail-on` (default error), 2 tool error (bad flag, unreachable sitemap, missing Playwright).

## Read the JSON

- `summary`: counts of `error`, `warning`, `info`.
- `pages[]`: one entry per URL.
  - `findings[]`: `rule`, `severity`, `message`, optional `platforms` and `field`. Rule docs: https://github.com/aijacob/hoistline/blob/main/docs/rules.md
  - `fetches`: per platform `state` (`ok`, `challenged`, `blocked`, `status`, `error`), `status`, `vendor`.
  - `previews`: per platform `title`, `description`, `image`, `crop` as the platform would show them.
  - `fix.add`: exact tags to add or change. `fix.full`: full recommended head block. `fix.wordpress`: Yoast SEO and Rank Math steps.
  - `cacheHints`: re-scrape links (Facebook Sharing Debugger, LinkedIn Post Inspector) and notes for other platforms.

Work through errors first, then warnings. Info findings are optional polish.

## Fix it

1. Find where the head tags come from before editing:
   - Next.js: `metadata` / `generateMetadata` exports or `app/**/opengraph-image.*`.
   - Astro, Nuxt, SvelteKit, Remix: the layout or SEO component that renders `<head>`.
   - Plain HTML: the `<head>` of each page or the shared include.
   - WordPress (Yoast SEO, Rank Math, Elementor): do not edit theme files to add tags the SEO plugin already prints. Give the user the steps from `fix.wordpress`; the settings live in the WordPress admin, not in the repo.
2. Use values from `fix.add`. Replace every `REPLACE` placeholder with real content from the page or ask the user. Never invent an image URL; if no suitable image exists, offer to make one with `npx -y hoistline og --title "..." --out public/og/page.png` and reference that file.
3. Keep one source of Open Graph tags. If `conflicting-tag` fires, remove the duplicate source instead of adding a third.
4. Re-run hoistline against the deployed or preview URL until the exit code is 0 or only accepted findings remain.

Crawler, firewall and robots findings (`crawler-challenged`, `crawler-blocked`, `robots-blocks-preview`) are fixed in Cloudflare, a security plugin or robots.txt. Explain the change and let the user make it.

## Never

- Never fetch URLs the user did not give you or that are not in their sitemap.
- Never change firewall, CDN, robots.txt or DNS settings yourself.
- Never claim a platform now shows the new preview. Platforms cache previews; point the user to the `cacheHints` links.
- Never treat a localhost result as final. Platforms cannot reach localhost; check a public or preview URL before calling it done.
- Never paste credentials or private URLs into the command.
