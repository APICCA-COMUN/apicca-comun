// Título del documento: lógica pura, sin DOM (la usa `usePageTitle`).
import { SITE_NAME } from '../../shared/domain';

export const SITE_SUBTITLE = 'API para Crear y Conectar Acciones Comunes';

export interface DocumentTitleParts {
  /** Área o sección de la página; en el inicio no hay. */
  area?: string;
  /** Título del contenido concreto que se está viendo. */
  contentTitle?: string;
}

/** El título del inicio, que también es el de `index.html`: el nombre y lo que significa. */
export const HOME_TITLE = `${SITE_NAME} · ${SITE_SUBTITLE}`;

/** `contenido · área · APICCA COMÚN`, omitiendo las partes que falten; sin ninguna (el inicio), `HOME_TITLE`. */
export function buildDocumentTitle({ area, contentTitle }: DocumentTitleParts): string {
  const parts = [contentTitle, area].filter((part): part is string => !!part);
  return parts.length === 0 ? HOME_TITLE : [...parts, SITE_NAME].join(' · ');
}
