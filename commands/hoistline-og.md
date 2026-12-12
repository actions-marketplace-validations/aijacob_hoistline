---
description: Render a 1200x630 Open Graph image from a template with hoistline og
argument-hint: --title "..." [--subtitle "..."] [--logo file] [--bg #hex] [--accent #hex] [--template masthead|split|signal] [--csv pages.csv]
allowed-tools: Bash(npx -y hoistline:*), Bash(npx hoistline:*), Read, Write
---

Make Open Graph images with hoistline for: $ARGUMENTS

1. If there is no `--title` and no `--csv`, ask for the title, or offer to build a CSV from the site's pages (columns: file, title, subtitle).
2. Pick an output path that the site serves publicly (for example `public/og/` or the WordPress media library upload folder) unless the user gave `--out` or `--out-dir`.
3. Run `npx -y hoistline og $ARGUMENTS`. Built-in templates: masthead (default), split, signal. A custom `.svg` template can use `{{title}}`, `{{subtitle}}`, `{{site}}`, `{{bg}}`, `{{accent}}`, `{{fg}}`, `{{logo}}`, `{{titleLine1}}` to `{{titleLine3}}`.
4. Open the PNG to check it, then show the `og:image`, `og:image:width` and `og:image:height` tags to reference it.
