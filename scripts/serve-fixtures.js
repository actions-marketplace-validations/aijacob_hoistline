// Serve the test fixture site locally so you can try hoistline without
// touching a real site: node scripts/serve-fixtures.js [port]
import { startFixtureServer } from '../test/fixtures/server.js';

const port = Number(process.argv[2]) || 4517;
const { base, close } = await startFixtureServer({ port });
process.stdout.write(`Fixture site on ${base}\nTry: npx hoistline ${base}/good ${base}/bare ${base}/cf\nOr:  npx hoistline --sitemap ${base}/sitemap.xml\nPress Ctrl+C to stop.\n`);
process.on('SIGINT', () => close().then(() => process.exit(0)));
process.on('SIGTERM', () => close().then(() => process.exit(0)));
