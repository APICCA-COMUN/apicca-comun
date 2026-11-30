// Sin spec (revisión de SEO del 30-11-2026): lo que el sitio dice de sí mismo a buscadores y vistas previas.
// Puro, sin DOM: lo usan `usePageTitle` (en el navegador), `scripts/seo-pages.ts` (al compilar) y las pruebas
// que cruzan `index.html` con estos valores.
import { inlineText, type Block } from './docs/markdown';

/** El único origen que se declara como canónico: `apicca.web.app` y los canales de prueba sirven lo mismo. */
export const SITE_ORIGIN = 'https://apicca.com';

/** Descripción del sitio: la de `index.html` y la de toda página que no tenga una propia. */
export const SITE_DESCRIPTION =
  'API para Crear y Conectar Acciones Comunes: un marco para que varias personas se encuentren y creen juntas, con apoyo mutuo, commoning y economías recíprocas.';

/** Largo máximo de una descripción: lo que un buscador suele mostrar sin cortar. */
export const DESCRIPTION_MAX = 160;

/** Dirección canónica de una ruta del sitio: siempre en `SITE_ORIGIN`, sin consulta, fragmento ni barra final. */
export function canonicalUrl(path: string): string {
  const clean = (path.split(/[?#]/)[0] ?? '').replace(/\/+$/, '');
  return clean === '' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

/** Un texto en una sola línea y de `max` caracteres como mucho; si no cabe, corta en una palabra y termina en «…». */
export function descriptionFrom(text: string, max: number = DESCRIPTION_MAX): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/** Título (el `#`) y descripción (el primer párrafo) de un artículo de la documentación; `null` lo que falte. */
export function articleSummary(blocks: Block[]): { title: string | null; description: string | null } {
  const heading = blocks.find((block) => block.type === 'heading' && block.level === 1);
  const paragraph = blocks.find((block) => block.type === 'paragraph');
  return {
    title: heading && heading.type === 'heading' ? inlineText(heading.children) : null,
    description: paragraph && paragraph.type === 'paragraph' ? descriptionFrom(inlineText(paragraph.children)) : null,
  };
}

/**
 * Patrones de ruta que en producción sirve un archivo estático (los escribe `scripts/seo-pages.ts`) y no la reescritura a
 * `index.html`: así un artículo que no existe responde 404.
 */
export const STATIC_ROUTE_PATTERNS: readonly string[] = ['/documentacion/:articulo'];

/**
 * La expresión de la reescritura a `index.html` de `firebase.json`, desde los patrones de la tabla de rutas: solo las rutas
 * del sitio, con o sin barra final, y sin punto en los parámetros (los archivos llevan punto). Lo demás responde 404 con
 * `404.html`. Una prueba exige que `firebase.json` traiga exactamente esta expresión.
 */
export function hostingRewriteRegex(patterns: readonly string[]): string {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const paths = [...new Set(patterns.filter((pattern) => pattern !== '/' && !STATIC_ROUTE_PATTERNS.includes(pattern)))].map((pattern) =>
    pattern
      .split('/')
      .map((segment) => (segment.startsWith(':') ? '[^/.]+' : escape(segment)))
      .join('/'),
  );
  return `^(?:/|(?:${paths.join('|')})/?)$`;
}

