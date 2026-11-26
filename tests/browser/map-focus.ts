// El foco de una celda del mapa redondo (sistema «APICCA · Mapa» v2, 25-11-2026). El botón de la celda mide la caja del hexágono H3,
// así que lleva `outline: none` y su foco es el anillo `circle.game-map__focus-ring`, de 3 px a 4,5 px del disco, que solo se ve con
// `:focus-visible`. Las pruebas que exigen un contorno en todo botón (a11y-matrix, blocks) lo comprueban con esto, no con `outline`.
import { expect } from 'vitest';

/** ¿Es una celda del mapa (Ápice, «+N» o grupo)? */
export const isMapCell = (element: Element): boolean => element.matches('button.game-map__cell');

/** El anillo de foco de la celda enfocada con el teclado: visible, de 3 px o más, del color esperado y sin contorno de caja. */
export function expectMapCellFocusRing(cell: Element, expectedStroke: string): void {
  const tag = cell.outerHTML.slice(0, 80);
  expect(cell.matches(':focus-visible'), tag).toBe(true);
  // La caja del hexágono no lleva contorno: el foco es el anillo del disco.
  expect(getComputedStyle(cell).outlineStyle, tag).toBe('none');
  const ring = cell.querySelector('circle.game-map__focus-ring');
  expect(ring, tag).not.toBeNull();
  const style = getComputedStyle(ring!);
  expect(style.display, tag).not.toBe('none');
  expect(style.visibility, tag).toBe('visible');
  expect(Number.parseFloat(style.opacity), tag).toBeGreaterThan(0);
  expect(Number.parseFloat(style.strokeWidth), tag).toBe(3);
  expect(style.fill, tag).toBe('none');
  expect(style.stroke, tag).toBe(expectedStroke);
  // El anillo tiene tamaño: no es un círculo de radio 0.
  const box = ring!.getBoundingClientRect();
  expect(box.width, tag).toBeGreaterThan(20);
}
