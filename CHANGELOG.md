# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## 0.1.0 - 2026-12-12

First release.

### Added

- Fetches each URL as the crawler of Facebook, LinkedIn, X, WhatsApp, Slack, Telegram, Discord and an iMessage-style fetch, and parses the raw HTML without running JavaScript.
- Firewall detection per crawler (Cloudflare, Sucuri, Wordfence, Imperva, AWS WAF, Vercel, DataDome, Akamai), robots.txt rules per crawler, redirect chains and late tag placement.
- Optional `--rendered` mode with Playwright that flags tags added by JavaScript.
- Tag, image, text and consistency checks: 57 rules, each with a severity, a why-it-matters line and a fix (see docs/rules.md).
- Image download and measurement for PNG, JPEG, GIF, WebP, AVIF, HEIC, BMP, ICO and SVG, with the crop each platform applies.
- Inputs from URLs, a URL list file or a sitemap index, with `--max-pages`.
- Terminal, JSON, Markdown, SARIF 2.1.0 and self-contained HTML preview reports. Exit codes 0, 1 and 2 with `--fail-on`.
- Fix output with the exact tags to add, Yoast SEO and Rank Math steps, and cache refresh links.
- `hoistline og` image generator with three templates, custom SVG or JS templates and CSV batch mode, using the bundled Inter font.
- `hoistline.config.json` with a JSON schema.
- Agent skill, Claude Code plugin with `/hoistline` and `/hoistline-og`, and a GitHub Action with report artifact, SARIF upload and an in-place pull request comment.
