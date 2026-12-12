import http from 'node:http';
import { makePng } from './png.js';

/**
 * Local fixture site used by the tests and the demo report. Every route
 * reproduces one real-world preview problem. No route calls out to the
 * network.
 */

const IMAGES = {
  'good.png': () => makePng(1200, 630),
  'small.png': () => makePng(400, 210),
  'tiny.png': () => makePng(120, 120),
  'square.png': () => makePng(800, 800),
  'tall.png': () => makePng(600, 900),
  'big.png': () => makePng(700, 368, { noise: true }),
  'mismatch.png': () => makePng(800, 419)
};
/** @type {Record<string, Buffer>} */
const imageCache = {};

/** Demo images for the README screenshot, rendered with hoistline og. */
const DEMO_IMAGES = {
  'demo-spring.png': { title: 'Spring Blend is back', subtitle: 'Bright, floral, roasted this week', site: 'Harbor Coffee', bg: '#1B2A41', accent: '#F2B705', template: 'masthead' },
  'demo-hours.png': { title: 'New cafe hours from Monday', subtitle: 'Open 7am to 10pm, every day', site: 'Harbor Coffee', bg: '#F5F7FA', accent: '#C8102E', template: 'signal' },
  'demo-team.png': { title: 'Meet the roasting team', site: 'Harbor Coffee', bg: '#1F6F78', accent: '#F2B705', template: 'split', width: 900, height: 900 }
};

/**
 * @param {string} base
 * @param {Record<string, string|undefined>} o
 */
function head(base, o = {}) {
  const v = (/** @type {string} */ k, /** @type {string} */ d) => (k in o ? o[k] : d);
  const lines = [];
  const add = (/** @type {string|undefined} */ val, /** @type {(x: string) => string} */ tpl) => {
    if (val !== undefined && val !== null) lines.push(tpl(val));
  };
  add(v('title', 'Good Page | Fixture Co'), (x) => `<title>${x}</title>`);
  add(v('description', 'A page with every preview tag in place.'), (x) => `<meta name="description" content="${x}">`);
  add(v('canonical', `${base}${o.path || '/good'}`), (x) => `<link rel="canonical" href="${x}">`);
  add(v('ogType', 'website'), (x) => `<meta property="og:type" content="${x}">`);
  add(v('ogSiteName', 'Fixture Co'), (x) => `<meta property="og:site_name" content="${x}">`);
  add(v('ogUrl', `${base}${o.path || '/good'}`), (x) => `<meta property="og:url" content="${x}">`);
  add(v('ogTitle', 'Good Page'), (x) => `<meta property="og:title" content="${x}">`);
  add(v('ogDescription', 'A page with every preview tag in place.'), (x) => `<meta property="og:description" content="${x}">`);
  add(v('ogImage', `${base}/img/good.png`), (x) => `<meta property="og:image" content="${x}">`);
  add(v('ogImageWidth', '1200'), (x) => `<meta property="og:image:width" content="${x}">`);
  add(v('ogImageHeight', '630'), (x) => `<meta property="og:image:height" content="${x}">`);
  add(v('ogImageType', 'image/png'), (x) => `<meta property="og:image:type" content="${x}">`);
  add(v('ogImageAlt', 'Teal card with a yellow band'), (x) => `<meta property="og:image:alt" content="${x}">`);
  add(v('twitterCard', 'summary_large_image'), (x) => `<meta name="twitter:card" content="${x}">`);
  add(v('twitterImage', `${base}/img/good.png`), (x) => `<meta name="twitter:image" content="${x}">`);
  add(v('themeColor', '#0f766e'), (x) => `<meta name="theme-color" content="${x}">`);
  add(v('icon', '/favicon.png'), (x) => `<link rel="icon" href="${x}">`);
  if (o.extraHead) lines.push(o.extraHead);
  return lines.join('\n    ');
}

/** @param {string} headHtml @param {string} [body] @param {string} [before] */
function page(headHtml, body = '<h1>Fixture</h1>', before = '') {
  return `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8">\n    ${before}${headHtml}\n  </head>\n  <body>${body}</body>\n</html>\n`;
}

/**
 * @param {http.IncomingMessage} req
 * @param {string} base
 * @returns {{status?: number, headers?: Record<string,string>, body: string|Buffer, demo?: string}|null}
 */
function route(req, base) {
  const url = new URL(req.url || '/', base);
  const ua = req.headers['user-agent'] || '';
  const p = url.pathname;
  const html = (/** @type {string} */ body, status = 200, headers = {}) => ({ status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers }, body });

  if (p.startsWith('/img/')) {
    const name = p.slice(5);
    if (name in DEMO_IMAGES) return { demo: name, body: '' };
    if (name === 'missing.png') return { status: 404, headers: { 'content-type': 'text/html' }, body: 'Not found' };
    if (name === 'protected.png') return { status: 403, headers: { 'content-type': 'text/html' }, body: 'Hotlinking not allowed' };
    if (name === 'login.png') return { status: 302, headers: { location: '/wp-login.php?redirect_to=/img/login.png' }, body: '' };
    if (name === 'page.png') return html('<html><body>Not an image</body></html>');
    if (name === 'vector.svg')
      return { headers: { 'content-type': 'image/svg+xml' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#0f766e"/></svg>' };
    const make = IMAGES[/** @type {keyof typeof IMAGES} */ (name)];
    if (!make) return null;
    imageCache[name] ||= make();
    return { headers: { 'content-type': 'image/png' }, body: imageCache[name] };
  }
  if (p === '/favicon.png') return { headers: { 'content-type': 'image/png' }, body: (imageCache.fav ||= makePng(32, 32)) };
  if (p === '/wp-login.php') return html('<html><head><title>Log In</title></head><body>Log in</body></html>');

  if (p === '/robots.txt') {
    return {
      headers: { 'content-type': 'text/plain' },
      body: ['User-agent: *', 'Disallow: /private/', '', 'User-agent: Twitterbot', 'Disallow: /no-x/', '', 'User-agent: Discordbot', 'Disallow: /no-discord/'].join('\n')
    };
  }
  if (p === '/sitemap.xml') {
    return {
      headers: { 'content-type': 'application/xml' },
      body: `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${base}/sitemap-pages.xml</loc></sitemap></sitemapindex>`
    };
  }
  if (p === '/sitemap-pages.xml') {
    const paths = ['/good', '/bare', '/dupe-a', '/dupe-b', '/small-image'];
    return {
      headers: { 'content-type': 'application/xml' },
      body: `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((x) => `<url><loc>${base}${x}</loc></url>`).join('')}</urlset>`
    };
  }

  const o = (/** @type {Record<string, string|undefined>} */ x) => html(page(head(base, { path: p, ...x })));

  switch (p) {
    case '/good':
      return o({});
    case '/demo/spring-blend':
      return o({
        title: 'Spring Blend is back | Harbor Coffee',
        description: 'Bright, floral and roasted this week. Order before Friday for weekend delivery.',
        ogTitle: 'Spring Blend is back',
        ogDescription: 'Bright, floral and roasted this week. Order before Friday for weekend delivery.',
        ogSiteName: 'Harbor Coffee',
        ogImage: `${base}/img/demo-spring.png`,
        twitterImage: `${base}/img/demo-spring.png`,
        ogImageAlt: 'Spring Blend is back, on a navy card'
      });
    case '/demo/cafe-hours':
      if (/Twitterbot|LinkedInBot/.test(ua)) {
        return html('<!DOCTYPE html><html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script></body></html>', 403, {
          server: 'cloudflare',
          'cf-mitigated': 'challenge'
        });
      }
      return o({
        title: 'New cafe hours | Harbor Coffee',
        description: 'From Monday the cafe opens 7am to 10pm, every day.',
        ogTitle: 'New cafe hours from Monday',
        ogDescription: 'From Monday the cafe opens 7am to 10pm, every day.',
        ogSiteName: 'Harbor Coffee',
        ogImage: `${base}/img/demo-hours.png`,
        twitterImage: undefined,
        ogImageAlt: 'New cafe hours from Monday'
      });
    case '/demo/team':
      return o({
        title: 'Meet the team | Harbor Coffee',
        ogTitle: 'Meet the people who roast, taste and pack every bag of Harbor Coffee by hand each week',
        ogDescription: 'Six roasters, one tasting table and a lot of coffee.',
        description: 'Six roasters, one tasting table and a lot of coffee.',
        ogSiteName: 'Harbor Coffee',
        ogImage: `${base}/img/demo-team.png`,
        ogImageWidth: '900',
        ogImageHeight: '900',
        twitterImage: undefined,
        ogImageAlt: 'Meet the roasting team'
      });
    case '/bare':
      return html(page('<title>Bare Page</title>'));
    case '/redirect':
      return { status: 301, headers: { location: '/good' }, body: '' };
    case '/notfound':
      return html('<h1>Not found</h1>', 404);
    case '/doc.pdf':
      return { headers: { 'content-type': 'application/pdf' }, body: '%PDF-1.4' };
    case '/cf': {
      if (/Twitterbot|LinkedInBot/.test(ua)) {
        return html('<!DOCTYPE html><html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script></body></html>', 403, {
          server: 'cloudflare',
          'cf-mitigated': 'challenge',
          'cf-ray': '8f00000000000000-DXB'
        });
      }
      return html(page(head(base, { path: p })), 200, { server: 'cloudflare', 'cf-ray': '8f00000000000000-DXB' });
    }
    case '/waf-block':
      if (/WhatsApp/.test(ua)) return html('<html><body>Your access to this site has been limited by the site owner. Generated by Wordfence</body></html>', 503);
      return o({});
    case '/forbidden-slack':
      if (/Slackbot/.test(ua)) return html('Forbidden', 403);
      return o({});
    case '/timeout-telegram':
      if (/TelegramBot/.test(ua)) return { status: -1, body: '' };
      return o({});
    case '/bot-diff':
      return o({ ogTitle: /facebookexternalhit/.test(ua) && !/Safari/.test(ua) ? 'Old Cached Title' : 'Good Page' });
    case '/no-x/page':
      return o({});
    case '/no-discord/page':
      return o({});
    case '/private/thing':
      return o({});
    case '/late':
      return html(page(head(base, { path: p }), '<h1>Late</h1>', `<style>${'.x{color:red}'.repeat(60000)}</style>\n    `));
    case '/body-meta':
      return html(page(head(base, { path: p, ogImageAlt: undefined }), '<meta property="og:image:alt" content="In body"><h1>Body</h1>'));
    case '/relative-image':
      return o({ ogImage: '/img/good.png', twitterImage: undefined });
    case '/http-image':
      return o({ ogImage: 'http://127.0.0.1:1/img/good.png', twitterImage: undefined });
    case '/missing-image':
      return o({ ogImage: `${base}/img/missing.png`, twitterImage: undefined });
    case '/protected-image':
      return o({ ogImage: `${base}/img/protected.png`, twitterImage: undefined });
    case '/login-image':
      return o({ ogImage: `${base}/img/login.png`, twitterImage: undefined });
    case '/html-image':
      return o({ ogImage: `${base}/img/page.png`, twitterImage: undefined });
    case '/svg-image':
      return o({ ogImage: `${base}/img/vector.svg`, ogImageType: 'image/svg+xml', twitterImage: undefined });
    case '/small-image':
      return o({ ogImage: `${base}/img/small.png`, ogImageWidth: '400', ogImageHeight: '210', twitterImage: undefined, ogTitle: 'Small Image Page', ogDescription: 'Small image.' });
    case '/tiny-image':
      return o({ ogImage: `${base}/img/tiny.png`, ogImageWidth: '120', ogImageHeight: '120', twitterImage: undefined });
    case '/square-image':
      return o({ ogImage: `${base}/img/square.png`, ogImageWidth: '800', ogImageHeight: '800', twitterImage: undefined });
    case '/big-image':
      return o({ ogImage: `${base}/img/big.png`, ogImageWidth: '700', ogImageHeight: '368', twitterImage: undefined });
    case '/mismatch-image':
      return o({ ogImage: `${base}/img/mismatch.png`, twitterImage: undefined });
    case '/no-dimensions':
      return o({ ogImageWidth: undefined, ogImageHeight: undefined, ogImageAlt: undefined, ogImageType: undefined });
    case '/url-mismatch':
      return o({ ogUrl: `${base}/other`, canonical: `${base}/url-mismatch` });
    case '/canonical-mismatch':
      return o({ ogUrl: `${base}/elsewhere`, canonical: `${base}/elsewhere` });
    case '/mixed-www': {
      const u = new URL(base);
      const www = `${u.protocol}//www.${u.host}`;
      return o({ ogUrl: `${www}/mixed-www`, canonical: `${www}/mixed-www` });
    }
    case '/relative-og-url':
      return o({ ogUrl: '/relative-og-url' });
    case '/dupe-a':
    case '/dupe-b':
      return o({ ogTitle: 'Same Title Everywhere', ogDescription: 'Same description everywhere.', description: 'Same description everywhere.' });
    case '/site-name-title':
      return o({ ogTitle: 'Fixture Co' });
    case '/conflict':
      return o({ extraHead: '<meta property="og:title" content="Theme Title">' });
    case '/empty':
      return o({ ogTitle: '' });
    case '/long':
      return o({
        ogTitle: 'This Is A Very Long Open Graph Title That Keeps Going Well Past What Most Platforms Show In A Card',
        ogDescription:
          'This description is deliberately long so that it runs past the visible length on WhatsApp, Facebook, X and Telegram, which all cut descriptions off at different points in their link previews.'
      });
    case '/invalid-card':
      return o({ twitterCard: 'large' });
    case '/js-only':
      return html(
        page(
          '<title>JS Page</title><link rel="canonical" href="' + base + '/js-only">',
          `<script>document.head.insertAdjacentHTML('beforeend','<meta property="og:title" content="Set By JavaScript"><meta property="og:image" content="${base}/img/good.png">');</script>`
        )
      );
    case '/http-og-url': {
      const u = new URL(base);
      return o({ ogUrl: `http://${u.host}/http-og-url`, canonical: `http://${u.host}/http-og-url` });
    }
    case '/missing-small-tags':
      return o({ ogType: undefined, ogSiteName: undefined, themeColor: undefined, icon: undefined, twitterImage: undefined, ogImageAlt: undefined, ogImageType: undefined });
    case '/no-twitter-card':
      return o({ twitterCard: undefined });
    case '/no-title':
      return html(page(head(base, { path: p, title: undefined })));
    default:
      return null;
  }
}

/**
 * Start the fixture server on a free port.
 * @param {{port?: number, host?: string}} [opts]
 * @returns {Promise<{base: string, close: () => Promise<void>}>}
 */
export function startFixtureServer(opts = {}) {
  const sockets = new Set();
  const server = http.createServer(async (req, res) => {
    const host = req.headers.host || '127.0.0.1';
    const base = `http://${host}`;
    const r = route(req, base);
    if (r && /** @type {any} */ (r).demo) {
      const name = /** @type {keyof typeof DEMO_IMAGES} */ (/** @type {any} */ (r).demo);
      if (!imageCache[name]) {
        const { renderOgImage } = await import('../../src/og/render.js');
        imageCache[name] = await renderOgImage(DEMO_IMAGES[name]);
      }
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(imageCache[name]);
      return;
    }
    if (!r) {
      res.writeHead(404, { 'content-type': 'text/html' });
      res.end('<h1>404</h1>');
      return;
    }
    if (r.status === -1) {
      // Simulate a dropped connection.
      req.socket.destroy();
      return;
    }
    res.writeHead(r.status || 200, r.headers || {});
    res.end(r.body);
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  // Listen dual-stack when IPv6 is available so "localhost" works whether it
  // resolves to ::1 (Windows, macOS) or 127.0.0.1; fall back to IPv4 only.
  const listen = (/** @type {string} */ host) =>
    new Promise((ok, fail) => {
      const onError = (/** @type {Error} */ e) => fail(e);
      server.once('error', onError);
      server.listen(opts.port || 0, host, () => {
        server.off('error', onError);
        ok(null);
      });
    });
  return (opts.host ? listen(opts.host) : listen('::').catch(() => listen('127.0.0.1'))).then(() => {
    {
      const addr = /** @type {import('node:net').AddressInfo} */ (server.address());
      return {
        base: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            for (const s of sockets) s.destroy();
            server.close(() => done());
          })
      };
    }
  });
}
