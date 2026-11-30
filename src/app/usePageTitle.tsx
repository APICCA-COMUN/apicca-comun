// Título y metadatos del documento: cada página llama a `usePageTitle({ area, contentTitle })`; el título lo compone
// `buildDocumentTitle`. Sin spec (revisión de SEO del 30-11-2026): además deja en el `<head>` la descripción (la de la
// página, o la del sitio), la dirección canónica (siempre en `apicca.com`, sin consulta ni fragmento) y, en las páginas que
// no deben salir en buscadores (`isIndexablePage`), `<meta name="robots" content="noindex">` en lugar de la canónica.
// Los metadatos de vista previa (`og:*`) no se tocan aquí: quien los lee no ejecuta JavaScript; van en `index.html` y en
// las páginas estáticas que escribe `scripts/seo-pages.ts`.
import { useEffect } from 'react';
import { canonicalUrl, SITE_DESCRIPTION } from '../../shared/domain/seo';
import { buildDocumentTitle, type DocumentTitleParts } from './documentTitle';
import { isIndexablePage, matchRoute, usePath } from './router';

export interface PageMeta extends DocumentTitleParts {
  /** Descripción propia de la página; sin ella vale la del sitio. */
  description?: string | undefined;
  /** Ruta canónica, si no es la de la dirección (el índice de la documentación abre su primer artículo). */
  canonicalPath?: string | undefined;
  /** `true` la saca de los buscadores aunque su ruta se deje indexar (un artículo que no existe). */
  noindex?: boolean | undefined;
}

/** Deja en el `<head>` un único elemento `selector` con esos atributos (lo crea si falta), o lo quita con `null`. */
function setHeadElement(selector: string, tag: 'meta' | 'link', attributes: Record<string, string> | null): void {
  let element = document.head.querySelector(selector);
  if (attributes === null) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement(tag);
    document.head.appendChild(element);
  }
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
}

export function usePageTitle({ area, contentTitle, description, canonicalPath, noindex }: PageMeta): void {
  const path = usePath();
  useEffect(() => {
    document.title = buildDocumentTitle({
      ...(area === undefined ? {} : { area }),
      ...(contentTitle === undefined ? {} : { contentTitle }),
    });
    setHeadElement('meta[name="description"]', 'meta', { name: 'description', content: description ?? SITE_DESCRIPTION });
    const hidden = noindex ?? !isIndexablePage(matchRoute(path).page);
    setHeadElement('meta[name="robots"]', 'meta', hidden ? { name: 'robots', content: 'noindex' } : null);
    const canonical = canonicalUrl(canonicalPath ?? path);
    setHeadElement('link[rel="canonical"]', 'link', hidden ? null : { rel: 'canonical', href: canonical });
    // Las páginas estáticas de la documentación traen `og:url`: al navegar desde una de ellas no debe quedar la dirección anterior.
    if (document.head.querySelector('meta[property="og:url"]')) {
      setHeadElement('meta[property="og:url"]', 'meta', hidden ? null : { property: 'og:url', content: canonical });
    }
  }, [area, contentTitle, description, canonicalPath, noindex, path]);
}
