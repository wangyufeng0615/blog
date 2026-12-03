import { wantsMarkdown, markdownTargetForPath } from './agent-edge.js';

const SITE = 'https://wangyufeng.org';
const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes';
const DISCOVERY_LINKS = [
  '</llms.txt>; rel="describedby"; type="text/markdown"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  '</.well-known/api-catalog>; rel="api-catalog"',
];
const API_CATALOG = JSON.stringify(
  {
    linkset: [
      {
        anchor: `${SITE}/`,
        'service-doc': [{ href: `${SITE}/llms.txt`, type: 'text/markdown' }],
        describedby: [{ href: `${SITE}/llms.txt`, type: 'text/markdown' }],
        item: [
          { href: `${SITE}/projects.json`, type: 'application/json' },
          { href: `${SITE}/posts.json`, type: 'application/json' },
          { href: `${SITE}/sitemap.xml`, type: 'application/xml' },
          { href: `${SITE}/storage-trend/latest.json`, type: 'application/json' },
          { href: `${SITE}/outer-wilds-clues/graph.json`, type: 'application/json' },
          { href: `${SITE}/stellaris/catalog.json`, type: 'application/json' },
        ],
      },
    ],
  },
  null,
  2
);

function appendVary(headers, token) {
  const cur = headers.get('Vary');
  if (!cur) {
    headers.set('Vary', token);
  } else if (!cur.toLowerCase().split(',').map((s) => s.trim()).includes(token.toLowerCase())) {
    headers.set('Vary', `${cur}, ${token}`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Pass through dynamic / protected / Cloudflare internal routes untouched
    if (
      path.startsWith('/api/') ||
      path.startsWith('/cdn-cgi/') ||
      path === '/home' ||
      path.startsWith('/home/')
    ) {
      return fetch(request);
    }

    if (path === '/.well-known/api-catalog' && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(request.method === 'HEAD' ? null : API_CATALOG, {
        status: 200,
        headers: {
          'Content-Type': 'application/linkset+json; charset=utf-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=86400',
          'Content-Signal': CONTENT_SIGNAL,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const mdTarget = markdownTargetForPath(path, 'wangyufeng.org');
    if (
      mdTarget &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      wantsMarkdown(request.headers.get('Accept'))
    ) {
      const mdAsset = await env.ASSETS.fetch(new Request(new URL(mdTarget.mdPath, url.origin).toString(), { method: request.method }));
      if (mdAsset.ok) {
        const text = request.method === 'HEAD' ? '' : await mdAsset.text();
        const headers = new Headers({
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=600, s-maxage=3600',
          'Content-Signal': CONTENT_SIGNAL,
          Vary: 'Accept',
          Link: [`<${SITE}${mdTarget.canonical}>; rel="canonical"`, ...DISCOVERY_LINKS].join(', '),
          'X-Robots-Tag': 'noindex',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method !== 'HEAD') {
          headers.set('x-markdown-tokens', String(Math.max(1, Math.round(text.length / 4))));
        }
        return new Response(request.method === 'HEAD' ? null : text, { status: 200, headers });
      }
    }

    let assetRes;
    if (path.endsWith('/')) {
      assetRes = await env.ASSETS.fetch(new Request(new URL(`${path}index.html`, url.origin).toString(), { method: request.method }));
    } else {
      assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status === 404 && !path.includes('.')) {
        const dirProbe = await env.ASSETS.fetch(new Request(new URL(`${path}/index.html`, url.origin).toString(), { method: 'HEAD' }));
        if (dirProbe.ok) {
          return new Response(null, {
            status: 301,
            headers: { Location: `${path}/${url.search}`, 'Cache-Control': 'public, max-age=3600' },
          });
        }
      }
    }

    if (assetRes.status === 404) {
      const nf = await env.ASSETS.fetch(new Request(new URL('/404.html', url.origin).toString(), { method: request.method }));
      if (nf.ok) {
        return new Response(request.method === 'HEAD' ? null : nf.body, {
          status: 404,
          headers: nf.headers,
        });
      }
      return assetRes;
    }

    const ct = (assetRes.headers.get('Content-Type') || '').toLowerCase();
    if (!ct.startsWith('text/html')) return assetRes;

    const headers = new Headers(assetRes.headers);
    const links = [...DISCOVERY_LINKS];
    if (mdTarget) {
      links.push(`<${mdTarget.mdPath}>; rel="alternate"; type="text/markdown"`);
    }
    const existingLink = headers.get('Link');
    headers.set('Link', existingLink ? `${existingLink}, ${links.join(', ')}` : links.join(', '));
    headers.set('Content-Signal', CONTENT_SIGNAL);
    appendVary(headers, 'Accept');

    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
