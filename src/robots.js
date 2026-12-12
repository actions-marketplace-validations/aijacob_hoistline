/**
 * robots.txt parsing and matching, following RFC 9309: the most specific
 * matching user-agent group wins, then the longest matching rule wins, and
 * Allow beats Disallow on a tie. Supports * and $ in paths.
 */

/**
 * @typedef {{agents: string[], rules: {allow: boolean, path: string}[]}} RobotsGroup
 */

/**
 * @param {string} text
 * @returns {RobotsGroup[]}
 */
export function parseRobots(text) {
  /** @type {RobotsGroup[]} */
  const groups = [];
  /** @type {RobotsGroup|null} */
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === 'allow' || field === 'disallow') {
      lastWasAgent = false;
      if (!current) continue;
      if (field === 'disallow' && value === '') continue;
      current.rules.push({ allow: field === 'allow', path: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

/**
 * Pick the groups that apply to a crawler token.
 * @param {RobotsGroup[]} groups
 * @param {string} token
 */
function groupsFor(groups, token) {
  const t = token.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && (t === a || t.startsWith(a))));
  if (specific.length) return { groups: specific, matchedAgent: token };
  const star = groups.filter((g) => g.agents.includes('*'));
  return { groups: star, matchedAgent: star.length ? '*' : null };
}

/**
 * @param {string} pattern
 * @param {string} path
 */
function ruleMatches(pattern, path) {
  if (pattern === '') return false;
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp('^' + body.split('*').map(escapeRe).join('.*') + (anchored ? '$' : ''));
  return re.test(path);
}

/** @param {string} s */
function escapeRe(s) {
  return s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @param {RobotsGroup[]} groups
 * @param {string} token Crawler token, for example "Twitterbot".
 * @param {string} pathWithQuery URL path plus query string.
 * @returns {{allowed: boolean, rule: string|null, agent: string|null}}
 */
export function isAllowed(groups, token, pathWithQuery) {
  const { groups: applicable, matchedAgent } = groupsFor(groups, token);
  let best = null;
  for (const g of applicable) {
    for (const r of g.rules) {
      if (!ruleMatches(r.path, pathWithQuery)) continue;
      const len = r.path.length;
      if (!best || len > best.len || (len === best.len && r.allow && !best.allow)) {
        best = { len, allow: r.allow, path: r.path };
      }
    }
  }
  if (!best) return { allowed: true, rule: null, agent: matchedAgent };
  return { allowed: best.allow, rule: `${best.allow ? 'Allow' : 'Disallow'}: ${best.path}`, agent: matchedAgent };
}
