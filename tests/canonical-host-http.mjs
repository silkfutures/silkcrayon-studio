import assert from 'node:assert/strict';
import {request} from 'node:http';

// Run against `npm start` after a build. Never send synthetic requests to live APIs.
const base = new URL(process.env.SEO_TEST_BASE_URL || 'http://127.0.0.1:3107');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use a local test server');
const origin = 'https://www.silkcrayon.com';
async function get(path, host = 'www.silkcrayon.com', method = 'GET') {
  // Explicit Host headers require node:http; fetch can replace them with the URL host.
  return new Promise((resolve, reject) => {
    const req = request(new URL(path, base), {method, headers: {host}}, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const body = Buffer.concat(chunks);
        const headers = new Headers();
        for (const [key, value] of Object.entries(response.headers)) {
          for (const item of [].concat(value || [])) headers.append(key, item);
        }
        resolve({status: response.statusCode, headers, text: async () => body.toString(), arrayBuffer: async () => body});
      });
    });
    req.setTimeout(15000, () => req.destroy(new Error(`Timed out: ${host}${path}`)));
    req.on('error', reject);
    req.end();
  });
}
for (const host of ['silkcrayon.com', 'silkcrayon.co.uk', 'www.silkcrayon.co.uk']) {
  for (const method of ['GET', 'HEAD']) {
    for (const path of ['/', '/services', '/booking?mode=gift&tag=a&tag=b',
      '/engineers/nathan-misra', '/some%20page/a%2Fb?utm_source=google', '/sitemap.xml', '/robots.txt']) {
      const response = await get(path, host, method);
      assert.equal(response.status, 308, `${method} ${host}${path}`);
      assert.equal(response.headers.get('location'), origin + path);
      await response.arrayBuffer();
    }
  }
}
for (const host of ['localhost:3107', 'www.silkcrayon.com', 'preview.vercel.app']) {
  const response = await get('/services', host);
  assert.equal(response.status, 200, host);
  assert.equal(response.headers.get('location'), null);
  await response.arrayBuffer();
}

// Confirm the rendered application agrees with the sitemap, including profiles.
const sitemapResponse = await get('/sitemap.xml');
assert.equal(sitemapResponse.status, 200);
const urls = [...(await sitemapResponse.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
assert(urls.length > 20, 'Expected the public sitemap');
assert.equal(new Set(urls).size, urls.length);
for (const url of urls) {
  const expected = new URL(url);
  assert.equal(expected.origin, origin);
  assert.equal(expected.search, '');
  const response = await get(expected.pathname);
  assert.equal(response.status, 200, url);
  assert(!/noindex/i.test(response.headers.get('x-robots-tag') || ''), url);
  const html = await response.text();
  const canonicalTags = [...html.matchAll(/<link\b[^>]*>/g)]
    .map(match => match[0]).filter(tag => /\brel="canonical"/.test(tag));
  assert.equal(canonicalTags.length, 1, url);
  const canonical = canonicalTags[0].match(/\bhref="([^"]+)"/)?.[1];
  assert.equal(new URL(canonical).href, expected.href, url);
  assert(!/<meta[^>]*name="robots"[^>]*content="[^"]*noindex/i.test(html), url);
}
const robots = await (await get('/robots.txt')).text();
assert(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
for (const [from, to] of [['/request-a-call', '/enquire?call=1'], ['/studio', '/booking'],
  ['/starthere', '/booking'], ['/canton', '/cardiff-bay'], ['/service-page/old-service', '/booking']]) {
  const response = await get(from);
  assert.equal(response.status, 308, from);
  assert.equal(new URL(response.headers.get('location'), origin).href, origin + to, from);
  await response.arrayBuffer();
}
// Exercise safe, local exclusions without calling any webhook or submitting forms.
for (const path of ['/account/login', '/admin/login']) {
  const response = await get(path, 'silkcrayon.com');
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get('location'), null, path);
  await response.arrayBuffer();
}
console.log(`Compiled app SEO checks passed: three aliases, GET/HEAD, paths/queries, previews, ${urls.length} rendered canonicals, robots, legacy redirects and login exclusions.`);
