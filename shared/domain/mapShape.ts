// RF-4 (021) · 4.3, D-T17 (021): la forma redonda del mapa. Sistema «APICCA · Mapa» v2 (25-11-2026): el Ápice es un disco de 0,8 R dentro de su celda,
// la zona es un anillo envolvente y el elegido lleva una marca por dentro y un anillo de foco por fuera. Dominio puro: solo radios.
// R es el radio de la celda H3 en píxeles (`MAP_CELL.radius`, 46 en escritorio; `MAP_CELL.radiusPhone` en teléfono).
import { MAP_CELL } from './identity/tokens';

/** Radio del disco del Ápice: 0,8 R. */
export const discRadius = (R: number): number => MAP_CELL.disc * R;

/** Radio del anillo de una zona (`radioAnillo` del sistema): desde su centro hasta la celda más lejana (√3 R), más el disco y un margen de máx(3, 0,11 R). */
export const ringRadius = (R: number): number => Math.sqrt(3) * R + discRadius(R) + Math.max(3, 0.11 * R);

/** Radio del anillo de foco: el disco más 4,5 px. */
export const focusRadius = (R: number): number => discRadius(R) + MAP_CELL.focusGap;

/** Radio de la marca de elegido (trazo de 4 px por dentro del disco): el disco menos 2 px, la mitad de su trazo contra el contorno. */
export const markRadius = (R: number): number => discRadius(R) - 2;
