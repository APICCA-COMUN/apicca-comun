// Sin spec (revisión de SEO del 30-11-2026): lo que el build de producción suma para buscadores y vistas previas
// (`scripts/seo-pages.ts`), `public/robots.txt` y qué páginas se dejan indexar. Trabaja sobre el `index.html` del repo y los
// artículos reales: si alguno deja de poder convertirse, falla aquí antes que en el build.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenIndex } from '../../shared/domain/docs';
import { DESCRIPTION_MAX, SITE_ORIGIN } from '../../shared/domain/seo';
import { buildSeoFiles, NOT_FOUND_TEXT, readDocs, SITEMAP_PAGES } from '../../scripts/seo-pages';
import { isIndexablePage, matchRoute, ROUTES } from '../../src/app/router';
import { NOT_FOUND_TITLE } from '../../src/pages/NotFound';

const root = resolve(import.meta.dirname, '../..');
const shell = readFileSync(resolve(root, 'index.html'), 'utf8');
const docs = readDocs(root);
const files = buildSeoFiles({ shell, ...docs });
const articles = flattenIndex(docs.index);
const meta = (html: string, attribute: 'name' | 'property', key: string): string | undefined =>
  new RegExp(`<meta ${attribute}="${key}" content="([^"]*)"`).exec(html)?.[1];
const locs = [...(files['sitemap.xml'] ?? '').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] ?? '');

describe('seo-pages · páginas estáticas de la documentación', () => {
  it('escribe una página por artículo del índice, en la ruta que publica el hosting con cleanUrls', () => {
    expect(Object.keys(files).filter((name) => name.startsWith('documentacion/')).sort()).toEqual(articles.map((a) => `documentacion/${a.slug}.html`).sort());
  });

  it('cada página tiene su título, su descripción, su canónica y su vista previa, una sola vez cada una', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const article of articles) {
      const html = files[`documentacion/${article.slug}.html`] ?? '';
      const url = `${SITE_ORIGIN}/documentacion/${article.slug}`;
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
      const description = meta(html, 'name', 'description') ?? '';
      expect(title).toMatch(/ · Documentación · APICCA COMÚN$/);
      expect(description.length).toBeGreaterThan(40);
      expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(meta(html, 'property', 'og:description')).toBe(description);
      expect(meta(html, 'property', 'og:type')).toBe('article');
      expect(meta(html, 'property', 'og:url')).toBe(url);
      expect(html.match(/<link rel="canonical"/g)).toHaveLength(1);
      expect(html).toContain(`<link rel="canonical" href="${url}" />`);
      expect(html.match(/<title>/g)).toHaveLength(1);
      titles.add(title);
      descriptions.add(description);
    }
    expect(titles.size).toBe(articles.length);
    expect(descriptions.size).toBe(articles.length);
  });

  it('el texto del artículo y el índice van dentro de <noscript>, y la página sigue arrancando el sitio', () => {
    const html = files['documentacion/ejes.html'] ?? '';
    const noscript = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1] ?? '';
    expect(noscript).toMatch(/necesita JavaScript/);
    expect(noscript).toContain('<h1>Ejes</h1>');
    for (const article of articles) expect(noscript).toContain(`href="/documentacion/${article.slug}"`);
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('src="/src/main.tsx"');
    // Lo demás del documento no cambia: el guion del tema es el mismo, así que su hash de la CSP sigue valiendo.
    expect(/<script>[\s\S]*?<\/script>/.exec(html)?.[0]).toBe(/<script>[\s\S]*?<\/script>/.exec(shell)?.[0]);
  });

  it('el texto de un artículo se escapa: nunca llega como HTML', () => {
    const out = buildSeoFiles({
      shell,
      index: { secciones: [{ titulo: 'S', articulos: [{ slug: 'x', archivo: 'x.md' }] }] },
      files: { 'x.md': '# A & B\n\nUn `<script>` y "comillas" con [enlace raro](javascript:alert) y [bueno](/documentacion/ejes).\n' },
    })['documentacion/x.html'] ?? '';
    expect(out).toContain('<h1>A &amp; B</h1>');
    expect(out).toContain('<code>&lt;script&gt;</code>');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('<a href="/documentacion/ejes">bueno</a>');
    expect(meta(out, 'name', 'description')).toBe('Un &lt;script&gt; y &quot;comillas&quot; con enlace raro y bueno.');
  });

  it('si index.html pierde un metadato que hay que reescribir, falla en vez de publicar a medias', () => {
    expect(() => buildSeoFiles({ shell: shell.replace(/<meta property="og:type"[^>]*>/, ''), ...docs })).toThrow(/og:type/);
  });
});

describe('seo-pages · 404.html', () => {
  const html = files['404.html'] ?? '';

  it('es el mismo index.html con el título de la página no encontrada y noindex, sin canónica', () => {
    expect(NOT_FOUND_TEXT).toBe(NOT_FOUND_TITLE);
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`${NOT_FOUND_TITLE} · APICCA COMÚN`);
    expect(meta(html, 'name', 'robots')).toBe('noindex');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain('<div id="root"></div>');
    expect(/<script>[\s\S]*?<\/script>/.exec(html)?.[0]).toBe(/<script>[\s\S]*?<\/script>/.exec(shell)?.[0]);
  });

  it('sin JavaScript dice que no encontró la página y enlaza al inicio', () => {
    const noscript = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1] ?? '';
    expect(noscript).toContain(`<h1>${NOT_FOUND_TITLE}</h1>`);
    expect(noscript).toContain('href="/"');
  });
});

describe('seo-pages · sitemap.xml y robots.txt', () => {
  it('el mapa del sitio lista el inicio, las páginas públicas de texto y cada artículo, en apicca.com y sin repetir', () => {
    expect(locs).toEqual([...SITEMAP_PAGES, ...articles.map((a) => `/documentacion/${a.slug}`)].map((path) => (path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`)));
    expect(new Set(locs).size).toBe(locs.length);
  });

  it('toda dirección del mapa del sitio es una ruta que existe y se deja indexar', () => {
    for (const loc of locs) {
      const { page } = matchRoute(new URL(loc).pathname);
      expect(page, loc).not.toBe('notFound');
      expect(isIndexablePage(page), loc).toBe(true);
    }
  });

  it('robots.txt apunta al mapa del sitio y solo cierra los enlaces con clave', () => {
    const robots = readFileSync(resolve(root, 'public/robots.txt'), 'utf8');
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
    const disallowed = [...robots.matchAll(/^Disallow: (.*)$/gm)].map((match) => match[1]);
    expect(disallowed).toEqual(['/registro/', '/accion?', '/accion$']);
    // `/accion` a secas cerraría también `/acciones`.
    expect(disallowed).not.toContain('/accion');
  });
});

describe('seo-pages · qué páginas se dejan indexar', () => {
  it('las páginas con sesión, con clave, de edición o de historial no se indexan; las públicas, sí', () => {
    const hidden = ['/entrar', '/olvide', '/accion', '/registro', '/registro/abc', '/facilitacion/cuentas', '/tablero', '/apices/nuevo', '/apices/a1/editar', '/apices/a1/historial', '/acciones/nueva', '/boceto', '/archivados', '/constitucion/historial', '/no-existe'];
    const open = ['/', '/solicitar', '/documentacion', '/documentacion/ejes', '/constitucion', '/foro', '/acciones'];
    for (const path of hidden) expect(isIndexablePage(matchRoute(path).page), path).toBe(false);
    for (const path of open) expect(isIndexablePage(matchRoute(path).page), path).toBe(true);
  });

  it('toda ruta de la tabla tiene una decisión (ninguna página nueva queda sin mirar)', () => {
    // Si se agrega una página, esta lista obliga a decidir si se deja indexar.
    const decided = new Set(['home', 'login', 'archived', 'forgot', 'action', 'register', 'registerInfo', 'request', 'facilitationInvitations', 'facilitationEnrollments', 'facilitationAccounts', 'apiceHistory', 'apiceNew', 'apiceEdit', 'apiceView', 'prototyping', 'dashboard', 'documentation', 'constitution', 'constitutionHistory', 'constitutionSection', 'constitutionDocument', 'amendments', 'amendmentDetail', 'forum', 'forumThread', 'actions', 'actionNew', 'actionView', 'sketch']);
    expect(ROUTES.map((route) => route.page).filter((page) => !decided.has(page))).toEqual([]);
  });
});
