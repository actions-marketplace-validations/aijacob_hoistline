---
description: Check how URLs preview on WhatsApp, LinkedIn, X, Facebook, Slack, Telegram, Discord and iMessage
argument-hint: <url...> | --sitemap <url> [--rendered] [--platforms ids]
allowed-tools: Bash(npx -y hoistline:*), Bash(npx hoistline:*), Read, Edit, Write
---

Check link previews with hoistline for: $ARGUMENTS

1. If no URL or `--sitemap` was given, ask for one. Do not guess URLs.
2. Run `npx -y hoistline $ARGUMENTS --json hoistline.json --html hoistline-report.html --quiet`.
3. Read `hoistline.json`. Summarise per page: which platforms fail and why, errors first, then warnings. Keep info findings to one line.
4. Show the `fix.add` tags for each page. Follow the hoistline skill to apply them in this codebase, or give the Yoast SEO and Rank Math steps from `fix.wordpress` when the site is WordPress.
5. Tell the user `hoistline-report.html` has the visual preview cards and image crops.
6. After fixes, re-run the same command and report the new counts. Point to the `cacheHints` links for platforms that still show an old preview.
