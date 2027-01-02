import { SITE_URL } from './publicMetadata.js';

const aliases = new Set([
  'silkcrayon.com',
  'silkcrayon.co.uk',
  'www.silkcrayon.co.uk'
]);

// Consolidate public pages without changing webhook requests or host-scoped logins.
export function canonicalRedirectUrl(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;

  const incoming = new URL(request.url);
  const host = (request.headers.get('host') || incoming.host).toLowerCase();
  if (!aliases.has(host)) return null;
  if (/^\/(?:api|admin|account|_next)(?:\/|$)/.test(incoming.pathname)) return null;

  const destination = new URL(SITE_URL);
  destination.pathname = incoming.pathname;
  destination.search = incoming.search;
  return destination;
}
