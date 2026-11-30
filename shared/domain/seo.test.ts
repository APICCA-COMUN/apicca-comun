// Sin spec (revisión de SEO del 30-11-2026).
import { describe, expect, it } from 'vitest';
import { parseMarkdown } from './docs/markdown';
import { articleSummary, canonicalUrl, DESCRIPTION_MAX, descriptionFrom, hostingRewriteRegex, SITE_DESCRIPTION } from './seo';

describe('seo · canonicalUrl', () => {
  it('pone la ruta en apicca.com', () => {
    expect(canonicalUrl('/documentacion/ejes')).toBe('https://apicca.com/documentacion/ejes');
  });

  it('el inicio termina en barra y las demás rutas no', () => {
    expect(canonicalUrl('/')).toBe('https://apicca.com/');
    expect(canonicalUrl('')).toBe('https://apicca.com/');
    expect(canonicalUrl('/foro/')).toBe('https://apicca.com/foro');
  });

  it('quita la consulta y el fragmento', () => {
    expect(canonicalUrl('/?mio=1')).toBe('https://apicca.com/');
    expect(canonicalUrl('/documentacion/ejes?x=1#y')).toBe('https://apicca.com/documentacion/ejes');
  });
});

describe('seo · descriptionFrom', () => {
  it('deja en una línea un texto que cabe', () => {
    expect(descriptionFrom('  Uno\n dos   tres. ')).toBe('Uno dos tres.');
  });

  it('corta en una palabra y termina en puntos suspensivos, sin pasar del máximo', () => {
    const long = 'palabra, '.repeat(40);
    const short = descriptionFrom(long);
    expect(short.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(short.endsWith('palabra…')).toBe(true);
  });

  it('la descripción del sitio cabe sin cortar', () => {
    expect(descriptionFrom(SITE_DESCRIPTION)).toBe(SITE_DESCRIPTION);
  });
});

describe('seo · articleSummary', () => {
  it('el título es el encabezado principal y la descripción, el primer párrafo sin marcas', () => {
    const blocks = parseMarkdown('# Ejes\n\nLos ejes conectan los [ápices](/documentacion/apice) y son **cinco**.\n\n## Otro\n\nMás texto.\n');
    expect(articleSummary(blocks)).toEqual({ title: 'Ejes', description: 'Los ejes conectan los ápices y son cinco.' });
  });

  it('lo que falte es null', () => {
    expect(articleSummary(parseMarkdown('## Solo un apartado\n'))).toEqual({ title: null, description: null });
  });
});

describe('seo · hostingRewriteRegex', () => {
  const regex = new RegExp(hostingRewriteRegex(['/', '/foro', '/foro/:id', '/documentacion', '/documentacion/:articulo', '/a.b']));

  it('acepta las rutas de la tabla, con o sin barra final', () => {
    for (const path of ['/', '/foro', '/foro/', '/foro/x1', '/foro/x1/', '/documentacion', '/a.b']) expect(regex.test(path), path).toBe(true);
  });

  it('rechaza lo demás: otras rutas, parámetros con punto y los artículos, que se sirven como archivo', () => {
    for (const path of ['/foros', '/foro/x/y', '/foro/x.js', '/documentacion/ejes', '/aXb', '']) expect(regex.test(path), path).toBe(false);
  });
});
