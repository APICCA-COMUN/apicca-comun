import { describe, expect, it } from 'vitest';
import { SITE_NAME } from '../../shared/domain';
import { buildDocumentTitle, HOME_TITLE } from './documentTitle';

describe('buildDocumentTitle', () => {
  it('en el inicio es el nombre del sitio y lo que significa', () => {
    expect(buildDocumentTitle({})).toBe('APICCA COMÚN · API para Crear y Conectar Acciones Comunes');
    expect(HOME_TITLE.startsWith(SITE_NAME)).toBe(true);
  });

  it('fuera del inicio empieza por el área', () => {
    expect(buildDocumentTitle({ area: 'Ápices' })).toBe('Ápices · APICCA COMÚN');
  });

  it('un contenido concreto antepone su título al área', () => {
    expect(buildDocumentTitle({ area: 'Ápices', contentTitle: 'Agua' })).toBe('Agua · Ápices · APICCA COMÚN');
  });

  it('ignora partes vacías', () => {
    expect(buildDocumentTitle({ area: '', contentTitle: '' })).toBe(HOME_TITLE);
  });
});
