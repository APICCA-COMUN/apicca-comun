// Sin spec (revisión de SEO del 30-11-2026): lo que el build de producción escribe para buscadores y vistas previas.
//
// El sitio es una sola página: el hosting responde con el mismo `index.html` en toda ruta y el contenido lo pinta React.
// Un buscador que ejecuta JavaScript lo lee igual, pero quien no lo ejecuta (las vistas previas de un enlace, varios
// rastreadores) solo ve el título y la descripción del inicio. Este plugin escribe, junto al build:
//
// - `documentacion/<slug>.html` por cada artículo: el mismo `index.html` con su título, su descripción, su dirección
//   canónica, sus metadatos de vista previa y, dentro de `<noscript>`, el texto del artículo y el índice. Firebase Hosting
//   sirve un archivo antes que una reescritura y, con `cleanUrls`, lo publica en `/documentacion/<slug>`; React arranca
//   igual y pinta la página de siempre.
// - `sitemap.xml` con las páginas públicas de texto.
// - `404.html`, que Firebase Hosting sirve con estado 404 a toda dirección que no sea un archivo ni una ruta del sitio (la
//   reescritura a `index.html` de `firebase.json` solo cubre las rutas, `hostingRewriteRegex`). Es el mismo `index.html`
//   con `noindex`: React arranca y pinta «No encontramos esta página».
//
// Solo corre en `vite build` de producción (`vite.config.ts`): el build de pruebas y el servidor local no lo llevan.
// `buildSeoFiles` es pura y se prueba sin compilar (`tests/tooling/seo-pages.test.ts`).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { flattenIndex, type DocsIndex } from '../shared/domain/docs';
import { parseMarkdown, type Block, type Inline } from '../shared/domain/docs/markdown';
import { articleSummary, canonicalUrl, SITE_DESCRIPTION } from '../shared/domain/seo';
import { buildDocumentTitle } from '../src/app/documentTitle';

/** Título de la página no encontrada; es el de `NOT_FOUND_TITLE` (`src/pages/NotFound.tsx`), una prueba los cruza. */
export const NOT_FOUND_TEXT = 'No encontramos esta página';

/** Páginas públicas de texto que van al mapa del sitio, además de los artículos de la documentación. */
export const SITEMAP_PAGES: readonly string[] = ['/', '/solicitar', '/constitucion'];

const AREA = 'Documentación';

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Lo mismo que `Inlines` de `DocBlocks.tsx`, como texto: un enlace que no es interno ni `https` queda sin enlazar. */
function inlineHtml(inlines: Inline[]): string {
  return inlines
    .map((inline) => {
      switch (inline.type) {
        case 'text':
          return escapeHtml(inline.text);
        case 'emphasis':
          return `<em>${inlineHtml(inline.children)}</em>`;
        case 'strong':
          return `<strong>${inlineHtml(inline.children)}</strong>`;
        case 'code':
          return `<code>${escapeHtml(inline.text)}</code>`;
        case 'link': {
          const children = inlineHtml(inline.children);
          const internal = inline.href.startsWith('/') && !inline.href.startsWith('//') && !inline.href.startsWith('/\\');
          if (internal) return `<a href="${escapeHtml(inline.href)}">${children}</a>`;
          if (/^https:\/\//i.test(inline.href)) return `<a href="${escapeHtml(inline.href)}" rel="noopener noreferrer">${children}</a>`;
          return children;
        }
      }
    })
    .join('');
}

/** Lo mismo que `DocBlocks`, como texto. */
export function blocksHtml(blocks: Block[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading':
          return `<h${block.level}>${inlineHtml(block.children)}</h${block.level}>`;
        case 'paragraph':
          return `<p>${inlineHtml(block.children)}</p>`;
        case 'list': {
          const tag = block.ordered ? 'ol' : 'ul';
          return `<${tag}>${block.items.map((item) => `<li>${inlineHtml(item.children)}</li>`).join('')}</${tag}>`;
        }
        case 'quote':
          return `<blockquote>${inlineHtml(block.children)}</blockquote>`;
        case 'code':
          return `<pre><code>${escapeHtml(block.text)}</code></pre>`;
      }
    })
    .join('\n');
}

/** Reemplaza la única aparición de `pattern`; si `index.html` cambió y ya no está, el build falla en vez de publicar a medias. */
function replaceOnce(html: string, pattern: RegExp, replacement: string, what: string): string {
  const matches = html.match(new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`));
  if (matches?.length !== 1) throw new Error(`seo-pages: se esperaba una sola aparición de ${what} en index.html y hay ${matches?.length ?? 0}.`);
  return html.replace(pattern, () => replacement);
}

const setContent = (html: string, attribute: 'name' | 'property', key: string, value: string): string =>
  replaceOnce(html, new RegExp(`(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*"`), `<meta ${attribute}="${key}" content="${escapeHtml(value)}"`, `<meta ${attribute}="${key}">`);

interface Article {
  slug: string;
  title: string;
  description: string;
  blocks: Block[];
}

/** El `index.html` del build convertido en la página de un artículo. */
function articlePage(shell: string, article: Article, all: Article[]): string {
  const url = canonicalUrl(`/documentacion/${article.slug}`);
  const nav = all.map((a) => `<li><a href="/documentacion/${a.slug}">${escapeHtml(a.title)}</a></li>`).join('');
  const noscript = [
    '<noscript>',
    '<p>APICCA COMÚN necesita JavaScript para funcionar. Actívalo en tu navegador y vuelve a cargar la página. Mientras tanto, este es el texto del artículo.</p>',
    `<main><article>\n${blocksHtml(article.blocks)}\n</article>`,
    `<nav aria-label="Índice de la documentación"><ul>${nav}</ul></nav></main>`,
    '</noscript>',
  ].join('\n');
  let html = shell;
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(buildDocumentTitle({ area: AREA, contentTitle: article.title }))}</title>`, '<title>');
  html = setContent(html, 'name', 'description', article.description);
  html = setContent(html, 'property', 'og:type', 'article');
  html = setContent(html, 'property', 'og:title', article.title);
  html = setContent(html, 'property', 'og:description', article.description);
  html = replaceOnce(
    html,
    /(<meta\s+property="og:image"\s)/,
    `<link rel="canonical" href="${url}" />\n    <meta property="og:url" content="${url}" />\n    <meta property="og:image" `,
    '<meta property="og:image">',
  );
  return replaceOnce(html, /<noscript>[\s\S]*?<\/noscript>/, noscript, '<noscript>');
}

/** El `index.html` del build convertido en la página 404: su título, `noindex` y un aviso sin JavaScript. */
function notFoundPage(shell: string): string {
  let html = shell;
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(buildDocumentTitle({ contentTitle: NOT_FOUND_TEXT }))}</title>`, '<title>');
  html = replaceOnce(html, /(<meta\s+name="description")/, '<meta name="robots" content="noindex" />\n    <meta name="description"', '<meta name="description">');
  const noscript = [
    '<noscript>',
    `<h1>${NOT_FOUND_TEXT}</h1>`,
    '<p>Puede que el enlace esté mal escrito o que la página ya no exista. <a href="/">Volver al inicio</a> o leer la <a href="/documentacion/que-es-apicca">documentación</a>.</p>',
    '</noscript>',
  ].join('\n');
  return replaceOnce(html, /<noscript>[\s\S]*?<\/noscript>/, noscript, '<noscript>');
}

export function sitemapXml(paths: readonly string[]): string {
  const urls = paths.map((path) => `  <url><loc>${escapeHtml(canonicalUrl(path))}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export interface SeoInput {
  /** El `index.html` ya compilado (con sus recursos con hash). */
  shell: string;
  index: DocsIndex;
  /** Texto de cada artículo, por nombre de archivo. */
  files: Record<string, string>;
}

/** Los archivos que se suman al build, por ruta relativa a la carpeta publicada. */
export function buildSeoFiles({ shell, index, files }: SeoInput): Record<string, string> {
  const articles = flattenIndex(index).map((entry): Article => {
    const text = files[entry.archivo];
    if (text === undefined) throw new Error(`seo-pages: falta el artículo ${entry.archivo} del índice de la documentación.`);
    const blocks = parseMarkdown(text);
    const summary = articleSummary(blocks);
    return { slug: entry.slug, title: summary.title ?? entry.slug, description: summary.description ?? SITE_DESCRIPTION, blocks };
  });
  const out: Record<string, string> = {};
  for (const article of articles) out[`documentacion/${article.slug}.html`] = articlePage(shell, article, articles);
  out['404.html'] = notFoundPage(shell);
  out['sitemap.xml'] = sitemapXml([...SITEMAP_PAGES, ...articles.map((article) => `/documentacion/${article.slug}`)]);
  return out;
}

/** Lee el índice y los artículos de `docs/documentacion/`. */
export function readDocs(root: string): Pick<SeoInput, 'index' | 'files'> {
  const dir = resolve(root, 'docs/documentacion');
  const index = JSON.parse(readFileSync(resolve(dir, 'indice.json'), 'utf8')) as DocsIndex;
  const files = Object.fromEntries(flattenIndex(index).map((entry) => [entry.archivo, readFileSync(resolve(dir, entry.archivo), 'utf8')]));
  return { index, files };
}

export function seoPages(): Plugin {
  let root = process.cwd();
  return {
    name: 'apicca-seo-pages',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root;
    },
    generateBundle(_options, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset') throw new Error('seo-pages: el build no trae index.html.');
      const shell = typeof html.source === 'string' ? html.source : Buffer.from(html.source).toString('utf8');
      for (const [fileName, source] of Object.entries(buildSeoFiles({ shell, ...readDocs(root) }))) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
