# Security policy

## Supported versions

Security fixes go into the latest release.

## Reporting a vulnerability

Report privately through GitHub's private vulnerability reporting on this repository (Security tab, Report a vulnerability), or email aijacob@oldport.ae. Please do not open a public issue.

Include the hoistline version, how you ran it (CLI, Action, plugin or API), and steps or a URL that reproduce the problem. You should get a reply within 5 working days.

## What hoistline does on the network

hoistline sends HTTP requests to the URLs you pass, to robots.txt on those origins, to the preview images those pages reference, and to the sitemaps you pass. It sends no cookies and no telemetry.

Because it follows image URLs and sitemap entries found in the pages it checks, run it only against sites you trust when it runs inside a network that can reach internal services. In GitHub Actions, do not pass URLs that come from untrusted pull request content, such as fork branches or comment text.

The HTML report embeds preview images as data URIs and escapes all page text. Reports can contain the URLs and tag values of the pages checked, so treat them like any other build artifact.
