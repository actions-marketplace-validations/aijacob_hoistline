/**
 * Recognise firewall blocks and bot challenges in a crawler response.
 * Signatures cover the services most often seen in front of WordPress sites.
 */

/**
 * @param {{status:number, headers:Record<string,string>, body:Buffer}} res
 * @returns {{kind:'challenge'|'blocked', vendor:string, reason:string}|null}
 */
export function detectFirewall(res) {
  const h = res.headers || {};
  const server = (h.server || '').toLowerCase();
  const body = res.body ? res.body.subarray(0, 64 * 1024).toString('utf8') : '';
  const lower = body.toLowerCase();

  if ((h['cf-mitigated'] || '').toLowerCase() === 'challenge') {
    return { kind: 'challenge', vendor: 'Cloudflare', reason: 'cf-mitigated: challenge header' };
  }
  if ((h['x-vercel-mitigated'] || '').toLowerCase() === 'challenge') {
    return { kind: 'challenge', vendor: 'Vercel', reason: 'x-vercel-mitigated: challenge header' };
  }
  const awsAction = (h['x-amzn-waf-action'] || '').toLowerCase();
  if (awsAction === 'captcha' || awsAction === 'challenge') {
    return { kind: 'challenge', vendor: 'AWS WAF', reason: `x-amzn-waf-action: ${awsAction}` };
  }
  if (h['x-datadome'] || lower.includes('captcha-delivery.com')) {
    if (res.status >= 400 || lower.includes('captcha-delivery.com')) {
      return { kind: 'challenge', vendor: 'DataDome', reason: 'DataDome captcha page' };
    }
  }
  if (lower.includes('incapsula incident') || lower.includes('_incapsula_resource')) {
    return { kind: 'challenge', vendor: 'Imperva', reason: 'Incapsula block page' };
  }
  if (server.includes('cloudflare') || h['cf-ray']) {
    if (lower.includes('sorry, you have been blocked') || lower.includes('cf-error-details')) {
      return { kind: 'blocked', vendor: 'Cloudflare', reason: 'Cloudflare block page' };
    }
    if (
      lower.includes('challenge-platform') ||
      lower.includes('cf-chl') ||
      lower.includes('<title>just a moment') ||
      lower.includes('attention required')
    ) {
      return { kind: 'challenge', vendor: 'Cloudflare', reason: 'Cloudflare challenge page' };
    }
  }
  if (lower.includes('<title>just a moment...</title>') && lower.includes('challenge')) {
    return { kind: 'challenge', vendor: 'Cloudflare', reason: 'challenge page' };
  }
  if (h['x-sucuri-id'] || server.includes('sucuri')) {
    if (res.status >= 400 || lower.includes('sucuri website firewall')) {
      return { kind: 'blocked', vendor: 'Sucuri', reason: 'Sucuri firewall block page' };
    }
  }
  if (lower.includes('wordfence') && (res.status === 403 || res.status === 503 || lower.includes('access to this site has been limited'))) {
    return { kind: 'blocked', vendor: 'Wordfence', reason: 'Wordfence block page' };
  }
  if (server.includes('akamaighost') && res.status === 403) {
    return { kind: 'blocked', vendor: 'Akamai', reason: 'Akamai Access Denied' };
  }
  return null;
}
