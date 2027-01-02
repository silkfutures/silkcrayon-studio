import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import 'next/dist/server/node-environment.js';
import {NextRequest, NextResponse} from 'next/server.js';
import {unstable_doesMiddlewareMatch} from 'next/experimental/testing/server.js';
import {canonicalRedirectUrl} from '../lib/canonicalRedirect.js';
import {publicMetadata, SITE_URL} from '../lib/publicMetadata.js';

const aliases = ['silkcrayon.com', 'silkcrayon.co.uk', 'www.silkcrayon.co.uk'];
const request = (host, path = '/', method = 'GET', extraHeaders = {}) =>
  new NextRequest(`https://${host}${path}`, {method, headers: {host, ...extraHeaders}});

// Cover all aliases, nested/encoded paths, booking options and attribution.
for (const host of aliases) {
  for (const method of ['GET', 'HEAD']) {
    for (const path of ['/', '/services', '/contact', '/engineers/nathan-misra',
      '/booking?service=vocal-recording&duration=120&utm_source=google&tag=a&tag=b',
      '/some%20page/a%2Fb?next=%2Fbooking%3Fmode%3Dgift']) {
      assert.equal(canonicalRedirectUrl(request(host, path, method))?.href,
        SITE_URL + path, `${method} ${host}${path}`);
    }
  }
  // Signed-in sessions, access tokens and API/webhook callers stay on their host.
  for (const path of ['/api', '/api/stripe/webhook', '/api/truelayer/webhook',
    '/api/admin/bookings', '/api/cron/studio-automations', '/admin', '/admin/login',
    '/admin/calendar', '/account', '/account/access?token=test', '/account/book',
    '/_next/static/chunk.js']) {
    assert.equal(canonicalRedirectUrl(request(host, path)), null, path);
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    for (const path of ['/booking', '/enquire', '/session-balance/test', '/api/stripe/webhook']) {
      assert.equal(canonicalRedirectUrl(request(host, path, method)), null, `${method} ${path}`);
    }
  }
}
for (const host of ['www.silkcrayon.com', 'localhost:3000', '127.0.0.1:3000',
  'silkcrayon-studio-preview.vercel.app', 'silkcrayon.com.attacker.example', 'attacker.example']) {
  assert.equal(canonicalRedirectUrl(request(host, '/services')), null, host);
  assert.equal(canonicalRedirectUrl(request(host, '/services', 'GET',
    {'x-forwarded-host': 'silkcrayon.com'})), null, `forwarded host ${host}`);
}
assert.equal(canonicalRedirectUrl(request('silkcrayon.com', '/contact', 'GET',
  {'x-forwarded-host': 'attacker.example'}))?.href, `${SITE_URL}/contact`);

// Execute the real proxy with a local auth double. No database or email is used.
const authEnvNames = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY'];
const savedEnv = Object.fromEntries(authEnvNames.map(name => [name, process.env[name]]));
for (const name of authEnvNames) delete process.env[name];
let authCalls = 0;
let user = null;
const context = vm.createContext({process, URL});
const moduleCache = new Map();
const server = new vm.SyntheticModule(['NextResponse'], function () {this.setExport('NextResponse', NextResponse);}, {context});
const auth = new vm.SyntheticModule(['createServerClient'], function () {
  this.setExport('createServerClient', () => ({auth: {getUser: async () => {
    authCalls++;
    return {data: {user}};
  }}}));
}, {context});
function sourceModule(url) {
  const key = url.href;
  if (!moduleCache.has(key)) moduleCache.set(key,
    new vm.SourceTextModule(readFileSync(url, 'utf8'), {context, identifier: key}));
  return moduleCache.get(key);
}
const proxyModule = sourceModule(new URL('../proxy.js', import.meta.url));
await proxyModule.link((specifier, parent) => {
  if (specifier === 'next/server') return server;
  if (specifier === '@supabase/ssr') return auth;
  return sourceModule(new URL(specifier, parent.identifier));
});
await proxyModule.evaluate();
const {proxy, config} = proxyModule.namespace;
try {
  for (const host of aliases) {
    for (const method of ['GET', 'HEAD']) {
      const response = await proxy(request(host, '/booking?mode=gift&tag=a&tag=b', method));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), `${SITE_URL}/booking?mode=gift&tag=a&tag=b`);
    }
  }
  assert.equal(authCalls, 0, 'public redirects must not contact Supabase');
  for (const req of [request('www.silkcrayon.com'), request('localhost:3000'),
    request('silkcrayon.com', '/api/stripe/webhook', 'POST'),
    request('silkcrayon.com', '/account/access?token=test'),
    request('silkcrayon.com', '/session-balance/test', 'POST'),
    request('silkcrayon.com', '/admin/login')]) {
    const response = await proxy(req);
    assert.equal(response.headers.get('location'), null);
    assert.equal(response.headers.get('x-middleware-next'), '1');
  }
  assert.equal((await proxy(request('silkcrayon.com', '/admin/calendar'))).status, 503);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://auth.example.test';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-test';
  const login = await proxy(request('silkcrayon.com', '/admin/calendar'));
  assert.equal(login.status, 307);
  assert.equal(login.headers.get('location'), 'https://silkcrayon.com/admin/login?next=%2Fadmin%2Fcalendar');
  assert.equal((await proxy(request('silkcrayon.com', '/api/admin/bookings'))).status, 401);
  user = {id: 'local-owner'};
  assert.equal((await proxy(request('silkcrayon.com', '/admin/calendar'))).headers.get('x-middleware-next'), '1');
} finally {
  for (const name of authEnvNames) {
    if (savedEnv[name] === undefined) delete process.env[name];
    else process.env[name] = savedEnv[name];
  }
}

// Use Next's matcher compiler to catch a redirect that never runs in production.
for (const path of ['/', '/services', '/booking', '/engineers/nathan-misra',
  '/robots.txt', '/sitemap.xml', '/admin/calendar', '/api/admin/bookings']) {
  assert.equal(unstable_doesMiddlewareMatch({config, url: `https://silkcrayon.com${path}`}), true, path);
}
for (const path of ['/api/stripe/webhook', '/api/cron/studio-automations',
  '/_next/static/chunk.js', '/_next/image', '/images/vault.webp']) {
  assert.equal(unstable_doesMiddlewareMatch({config, url: `https://silkcrayon.com${path}`}), false, path);
}

// Metadata remains on the established www origin, independent of request hosts.
assert.equal(SITE_URL, 'https://www.silkcrayon.com');
const publicMetadataModule = new vm.SyntheticModule(['SITE_URL'], function () {this.setExport('SITE_URL', SITE_URL);}, {context});
async function loadMetadataFile(path) {
  const module = sourceModule(new URL(path, import.meta.url));
  await module.link(() => publicMetadataModule);
  await module.evaluate();
  return module.namespace.default();
}
const sitemap = await loadMetadataFile('../app/sitemap.js');
assert.equal(new Set(sitemap.map(item => item.url)).size, sitemap.length);
for (const {url} of sitemap) {
  const parsed = new URL(url);
  assert.equal(parsed.origin, SITE_URL);
  assert.equal(parsed.search, '');
  assert.equal(parsed.hash, '');
  const metadata = publicMetadata(parsed.pathname, 'Page', 'Description');
  assert.equal(new URL(metadata.alternates.canonical, SITE_URL).href, url);
  assert.equal(new URL(metadata.openGraph.url, SITE_URL).href, url);
}
const robots = await loadMetadataFile('../app/robots.js');
assert.equal(robots.sitemap, `${SITE_URL}/sitemap.xml`);
assert.equal(robots.host, SITE_URL);
console.log('Canonical host tests passed: 308 redirects, paths/queries, safe methods, auth/API exclusions, real Next matcher, metadata and sitemap.');
