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
          { href: 'https://cun.wangyufeng.org/latest.json', type: 'application/json' },
          { href: `${SITE}/outer-wilds-clues/graph.json`, type: 'application/json' },
          { href: 'https://stellaris.wangyufeng.org/catalog.json', type: 'application/json' },
        ],
      },
    ],
  },
  null,
  2
);

const STELLARIS = 'https://stellaris.wangyufeng.org';
const STORAGE_TREND = 'https://cun.wangyufeng.org';

// Wanggong Storage Index moved to its own unified Worker on 2026-12-16.
function storageTrendTarget(url) {
  const rest = url.pathname.slice('/storage-trend'.length) || '/';
  const targetPath = rest === '/index.html' ? '/' : rest;
  return STORAGE_TREND + targetPath + url.search;
}

// The Stellaris text archive moved to its own subdomain on 2026-12-05.
function stellarisTarget(url) {
  const rest = url.pathname.slice('/stellaris'.length) || '/';
  if (rest === '/' || rest === '/index.html') {
    const p = url.searchParams;
    const entry = p.get('entry');
    if (entry) {
      const i = entry.indexOf(':');
      const ns = i > 0 ? entry.slice(0, i) : 'gameplay';
      const key = encodeURIComponent(i > 0 ? entry.slice(i + 1) : entry);
      return `${STELLARIS}/wiki/${ns === 'gameplay' ? key : `${ns}:${key}`}`;
    }
    if (p.get('q')) return `${STELLARIS}/search?q=${encodeURIComponent(p.get('q'))}`;
    if (p.get('source')) return `${STELLARIS}/source/${p.get('source').split('/').map(encodeURIComponent).join('/')}`;
    return `${STELLARIS}/`;
  }
  if (rest === '/catalog.html') return `${STELLARIS}/categories`;
  return STELLARIS + rest;
}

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

    if (path === '/stellaris' || path.startsWith('/stellaris/')) {
      return Response.redirect(stellarisTarget(url), 301);
    }

    if (path === '/storage-trend' || path.startsWith('/storage-trend/')) {
      return Response.redirect(storageTrendTarget(url), 301);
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
    if (mdTarget && assetRes.ok) {
      const mdProbe = await env.ASSETS.fetch(
        new Request(new URL(mdTarget.mdPath, url.origin).toString(), { method: 'HEAD' })
      );
      if (mdProbe.ok) {
        links.push(`<${mdTarget.mdPath}>; rel="alternate"; type="text/markdown"`);
      }
    }
    const existingLink = headers.get('Link');
    headers.set('Link', existingLink ? `${existingLink}, ${links.join(', ')}` : links.join(', '));
    headers.set('Content-Signal', CONTENT_SIGNAL);
    appendVary(headers, 'Accept');
    if (url.hostname === 'origin-blog.wangyufeng.org' && request.headers.get('X-Blog-Proxy') !== 'sg-caddy') {
      headers.set('X-Robots-Tag', 'noindex');
    }

    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
