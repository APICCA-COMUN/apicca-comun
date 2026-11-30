import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SITE_DESCRIPTION } from '../../shared/domain/seo';
import { navigate } from './router';
import { usePageTitle, type PageMeta } from './usePageTitle';

const content = (selector: string): string | null => document.head.querySelector(selector)?.getAttribute('content') ?? null;
const description = () => content('meta[name="description"]');
const robots = () => content('meta[name="robots"]');
const canonical = (): string | null => document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null;

describe('usePageTitle', () => {
  beforeEach(() => {
    document.title = '';
    document.head.querySelectorAll('meta[name="description"], meta[name="robots"], meta[property="og:url"], link[rel="canonical"]').forEach((element) => element.remove());
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('en el inicio el título del documento es el nombre del sitio y lo que significa', () => {
    renderHook(() => usePageTitle({}));
    expect(document.title).toBe('APICCA COMÚN · API para Crear y Conectar Acciones Comunes');
  });

  it('fuera del inicio el título empieza por el área', () => {
    renderHook(() => usePageTitle({ area: 'Ápices' }));
    expect(document.title).toBe('Ápices · APICCA COMÚN');
  });

  it('sin descripción propia, la del documento es la del sitio', () => {
    renderHook(() => usePageTitle({}));
    expect(description()).toBe(SITE_DESCRIPTION);
  });

  it('una página con descripción propia la deja en el documento, en un solo elemento', () => {
    const { rerender } = renderHook((props: PageMeta) => usePageTitle(props), { initialProps: { description: 'Primera.' } as PageMeta });
    rerender({ description: 'Segunda.' });
    expect(description()).toBe('Segunda.');
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
  });

  it('al cambiar las partes cambia el título', () => {
    const { rerender } = renderHook((props: PageMeta) => usePageTitle(props), {
      initialProps: { area: 'Ápices' } as PageMeta,
    });
    rerender({ area: 'Ápices', contentTitle: 'Agua' });
    expect(document.title).toBe('Agua · Ápices · APICCA COMÚN');
  });

  // Sin spec (revisión de SEO del 30-11-2026).
  describe('dirección canónica y robots', () => {
    it('la canónica es la ruta en apicca.com, sin consulta, fragmento ni barra final', () => {
      window.history.replaceState(null, '', '/documentacion/ejes/?x=1#y');
      renderHook(() => usePageTitle({ area: 'Documentación' }));
      expect(canonical()).toBe('https://apicca.com/documentacion/ejes');
      expect(robots()).toBeNull();
    });

    it('en el inicio la canónica termina en barra', () => {
      renderHook(() => usePageTitle({}));
      expect(canonical()).toBe('https://apicca.com/');
    });

    it('una página puede declarar otra ruta como canónica', () => {
      window.history.replaceState(null, '', '/documentacion');
      renderHook(() => usePageTitle({ area: 'Documentación', canonicalPath: '/documentacion/que-es-apicca' }));
      expect(canonical()).toBe('https://apicca.com/documentacion/que-es-apicca');
    });

    it('una página que depende de la sesión pide no salir en buscadores y no declara canónica', () => {
      window.history.replaceState(null, '', '/entrar');
      renderHook(() => usePageTitle({ contentTitle: 'Entrar' }));
      expect(robots()).toBe('noindex');
      expect(canonical()).toBeNull();
    });

    it('una ruta desconocida pide no salir en buscadores', () => {
      window.history.replaceState(null, '', '/no-existe');
      renderHook(() => usePageTitle({ contentTitle: 'No encontramos esta página' }));
      expect(robots()).toBe('noindex');
    });

    it('`noindex` saca de los buscadores una página cuya ruta se deja indexar', () => {
      window.history.replaceState(null, '', '/documentacion/no-existe');
      renderHook(() => usePageTitle({ contentTitle: 'No encontramos esta página', noindex: true }));
      expect(robots()).toBe('noindex');
      expect(canonical()).toBeNull();
    });

    it('al navegar de una página oculta a una pública se quita el `noindex` y vuelve la canónica', () => {
      window.history.replaceState(null, '', '/entrar');
      renderHook(() => usePageTitle({}));
      expect(robots()).toBe('noindex');
      act(() => navigate('/solicitar'));
      expect(robots()).toBeNull();
      expect(canonical()).toBe('https://apicca.com/solicitar');
      expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    });

    it('si el documento trae `og:url` (una página estática de la documentación), sigue a la canónica', () => {
      const meta = document.createElement('meta');
      meta.setAttribute('property', 'og:url');
      meta.setAttribute('content', 'https://apicca.com/documentacion/ejes');
      document.head.appendChild(meta);
      window.history.replaceState(null, '', '/documentacion/apice');
      renderHook(() => usePageTitle({ area: 'Documentación' }));
      expect(content('meta[property="og:url"]')).toBe('https://apicca.com/documentacion/apice');
    });

    it('sin `og:url` en el documento no lo crea', () => {
      renderHook(() => usePageTitle({}));
      expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
    });
  });
});
