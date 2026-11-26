// RF-4 (021) · 4.3, D-T17 (021): el radio de la celda sigue el ancho de la pantalla (46 en escritorio, 25,5 en teléfono).
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAP_CELL } from '../../shared/domain/identity/tokens';
import { PHONE_QUERY, useCellRadius } from './useCellRadius';

const original = window.matchMedia;

/** Un `matchMedia` simulado que recuerda a quién avisar cuando cambia la consulta. */
function mockMatchMedia(initial: boolean) {
  const listeners = new Set<() => void>();
  const list = {
    matches: initial,
    media: PHONE_QUERY,
    addEventListener: vi.fn((_: string, fn: () => void) => listeners.add(fn)),
    removeEventListener: vi.fn((_: string, fn: () => void) => listeners.delete(fn)),
  };
  const spy = vi.fn(() => list);
  window.matchMedia = spy as unknown as typeof window.matchMedia;
  return {
    spy,
    list,
    listeners,
    set(matches: boolean) {
      list.matches = matches;
      listeners.forEach((fn) => fn());
    },
  };
}

afterEach(() => {
  window.matchMedia = original;
});

describe('useCellRadius', () => {
  it('RF-4 (021) · 4.3: la consulta de teléfono es hasta 639 px', () => {
    expect(PHONE_QUERY).toBe('(max-width: 639px)');
  });

  it('RF-4 (021) · 4.3: en escritorio vale 46', () => {
    const media = mockMatchMedia(false);
    const { result } = renderHook(() => useCellRadius());
    expect(result.current).toBe(46);
    expect(media.spy).toHaveBeenCalledWith(PHONE_QUERY);
  });

  it('RF-4 (021) · 4.3: en teléfono vale 25,5', () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useCellRadius());
    expect(result.current).toBe(MAP_CELL.radiusPhone);
    expect(result.current).toBe(25.5);
  });

  it('RF-4 (021) · 4.3: escucha los cambios y deja de escuchar al desmontarse', () => {
    const media = mockMatchMedia(false);
    const { result, unmount } = renderHook(() => useCellRadius());
    act(() => media.set(true));
    expect(result.current).toBe(25.5);
    act(() => media.set(false));
    expect(result.current).toBe(46);
    unmount();
    expect(media.list.removeEventListener).toHaveBeenCalledTimes(1);
    expect(media.listeners.size).toBe(0);
  });

  it('RF-4 (021) · 4.3: sin matchMedia devuelve 46', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    const { result } = renderHook(() => useCellRadius());
    expect(result.current).toBe(46);
  });
});
