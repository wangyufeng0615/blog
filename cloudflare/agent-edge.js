const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes';
const DISCOVERY_LINKS = [
  '</llms.txt>; rel="describedby"; type="text/markdown"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  '</.well-known/api-catalog>; rel="api-catalog"',
];

const STATIC_EXT_RE = /\.(?:js|mjs|css|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|eot|wasm|gz|br|zst|mp4|webm|mp3|ogg|pdf|json|xml|txt|md|map|bin|glb)$/i;

function apiCatalogForOrigin(origin) {
  const isBlog = origin === 'https://wangyufeng.org';
  const items = isBlog
    ? [
        { href: `${origin}/projects.json`, type: 'application/json' },
        { href: `${origin}/posts.json`, type: 'application/json' },
        { href: `${origin}/sitemap.xml`, type: 'application/xml' },
        { href: `${origin}/storage-trend/latest.json`, type: 'application/json' },
        { href: `${origin}/outer-wilds-clues/graph.json`, type: 'application/json' },
        { href: 'https://stellaris.wangyufeng.org/catalog.json', type: 'application/json' },
      ]
    : [{ href: `${origin}/sitemap.xml`, type: 'application/xml' }];
  return JSON.stringify(
    {
      linkset: [
        {
          anchor: `${origin}/`,
          'service-doc': [{ href: `${origin}/llms.txt`, type: 'text/markdown' }],
          describedby: [{ href: `${origin}/llms.txt`, type: 'text/markdown' }],
          item: items,
        },
      ],
    },
    null,
    2
  );
}

export function wantsMarkdown(acceptHeader) {
  const a = (acceptHeader || '').toLowerCase();
  if (!a.includes('text/markdown')) return false;
  if (!a.includes('text/html')) return true;
  return a.indexOf('text/markdown') < a.indexOf('text/html');
}

export function markdownTargetForPath(pathname, hostname = 'wangyufeng.org') {
  if (hostname === 'retirement.wangyufeng.org') {
    if (pathname === '/' || pathname === '/index.html') return { mdPath: '/llms.txt', canonical: '/' };
    return null;
  }
  if (pathname === '/' || pathname === '/index.html') return { mdPath: '/index.md', canonical: '/' };
  const postMatch = pathname.match(/^\/posts\/([A-Za-z0-9._-]+?)(?:\.html|\/?)$/);
  if (postMatch) return { mdPath: `/posts/${postMatch[1]}.md`, canonical: `/posts/${postMatch[1]}.html` };
  if (pathname === '/storage-trend/' || pathname === '/storage-trend/index.html') {
    return { mdPath: '/storage-trend/index.md', canonical: '/storage-trend/' };
  }
  if (pathname === '/outer-wilds-clues/' || pathname === '/outer-wilds-clues/index.html') {
    return { mdPath: '/outer-wilds-clues/llms.txt', canonical: '/outer-wilds-clues/' };
  }
  return null;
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
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return fetch(request);
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const origin = `https://${url.hostname}`;

    if (path === '/.well-known/api-catalog') {
      return new Response(request.method === 'HEAD' ? null : apiCatalogForOrigin(origin), {
        status: 200,
        headers: {
          'Content-Type': 'application/linkset+json; charset=utf-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=86400',
          'Content-Signal': CONTENT_SIGNAL,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (path === '/robots.txt' && url.hostname === 'retirement.wangyufeng.org') {
      const upstream = await fetch(request);
      if (!upstream.ok) return upstream;
      let txt = await upstream.text();
      if (!/Content-Signal:/i.test(txt)) {
        txt = txt.replace(/User-agent:\s*\*\r?\n/i, (m) => `${m}Content-Signal: ${CONTENT_SIGNAL}\n`);
      }
      const headers = new Headers(upstream.headers);
      headers.set('Content-Type', 'text/plain; charset=utf-8');
      headers.set('Content-Signal', CONTENT_SIGNAL);
      return new Response(request.method === 'HEAD' ? null : txt, { status: 200, headers });
    }

    if (
      path.startsWith('/api/') ||
      path.startsWith('/cdn-cgi/') ||
      path === '/home' ||
      path.startsWith('/home/') ||
      STATIC_EXT_RE.test(path)
    ) {
      return fetch(request);
    }

    const mdTarget = markdownTargetForPath(path, url.hostname);
    if (mdTarget && wantsMarkdown(request.headers.get('Accept'))) {
      const mdUrl = new URL(mdTarget.mdPath, url.origin);
      const mdRes = await fetch(new Request(mdUrl.toString(), { method: request.method }), {
        cf: { cacheTtl: 600, cacheEverything: true },
      });
      if (mdRes.ok) {
        const text = request.method === 'HEAD' ? '' : await mdRes.text();
        const headers = new Headers({
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=600, s-maxage=3600',
          'Content-Signal': CONTENT_SIGNAL,
          Vary: 'Accept',
          Link: [`<${origin}${mdTarget.canonical}>; rel="canonical"`, ...DISCOVERY_LINKS].join(', '),
          'X-Robots-Tag': 'noindex',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method !== 'HEAD') {
          headers.set('x-markdown-tokens', String(Math.max(1, Math.round(text.length / 4))));
        }
        return new Response(request.method === 'HEAD' ? null : text, { status: 200, headers });
      }
    }

    const upstream = await fetch(request);
    const ct = (upstream.headers.get('Content-Type') || '').toLowerCase();
    if (!ct.startsWith('text/html')) return upstream;

    const headers = new Headers(upstream.headers);
    const links = [...DISCOVERY_LINKS];
    if (mdTarget && upstream.ok) {
      const mdUrl = new URL(mdTarget.mdPath, url.origin);
      const mdProbe = await fetch(new Request(mdUrl.toString(), { method: 'HEAD' }), {
        cf: { cacheTtl: 600, cacheEverything: true },
      });
      if (mdProbe.ok) {
        links.push(`<${mdTarget.mdPath}>; rel="alternate"; type="text/markdown"`);
      }
    }
    const existingLink = headers.get('Link');
    headers.set('Link', existingLink ? `${existingLink}, ${links.join(', ')}` : links.join(', '));
    headers.set('Content-Signal', CONTENT_SIGNAL);
    appendVary(headers, 'Accept');

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  },
};
