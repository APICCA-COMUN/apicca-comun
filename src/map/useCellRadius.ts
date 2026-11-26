// RF-4 (021) · 4.3, D-T17 (021): el radio de la celda del mapa según el ancho de la pantalla (sistema «APICCA · Mapa» v2, 25-11-2026).
// En teléfono (hasta 639 px; Propuesta del asistente: no 900, porque 900 decide si la columna y el mapa van lado a lado) la celda es
// más chica para que el mapa quepa; en lo demás, `MAP_CELL.radius`. Sin `matchMedia` (jsdom sin doble, render en servidor) vale el de escritorio.
import { useEffect, useState } from 'react';
import { MAP_CELL } from '../../shared/domain/identity/tokens';

export const PHONE_QUERY = '(max-width: 639px)';

const query = (): MediaQueryList | undefined =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : undefined;

const radiusFor = (phone: boolean): number => (phone ? MAP_CELL.radiusPhone : MAP_CELL.radius);

/** El radio de la celda del mapa en px: 25,5 en teléfono y 46 en lo demás; se actualiza si cambia el ancho. */
export function useCellRadius(): number {
  const [radius, setRadius] = useState(() => radiusFor(query()?.matches ?? false));
  useEffect(() => {
    const list = query();
    if (!list) return;
    const update = (): void => setRadius(radiusFor(list.matches));
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, []);
  return radius;
}
