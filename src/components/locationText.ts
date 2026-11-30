// RF-9 (001), RF-22 (001), RF-5 (021) · Cómo se dice una ubicación de pantalla: zona o punto, según su precisión.
import type { Location } from '../../shared/domain/location';

/** Número sin ceros de más ni ruido de flotante (los puntos exactos llegan hasta seis decimales). */
export const formatDegrees = (value: number): string => String(Number(value.toFixed(6)));

/** Cómo se dice la zona de una ubicación aproximada: una celda de unos 5 km² (D-6 (021)). */
export const ZONE_SIZE_TEXT = 'zona de ≈ 5 km²';

/** Sin spec (análisis de seguridad del 29-11-2026), A6: aviso del selector cuando la precisión es exacta y el Ápice es público. */
export const PUBLIC_EXACT_NOTICE = 'Este Ápice es público: cualquier visitante verá el punto exacto.';

/** Sin spec (análisis de seguridad del 29-11-2026), A6: aviso previo a hacer público un Ápice que tiene ubicación exacta. */
export const MAKE_PUBLIC_EXACT_NOTICE = 'Este Ápice tiene ubicación exacta: si lo haces público, cualquier visitante verá el punto exacto.';

/** «Sin ubicación» si falta; si no, la zona o el punto exacto (RF-9 (001), RF-5 (021) · 5.2). */
export function describeLocation(location: Location | null | undefined): string {
  if (!location) return 'Sin ubicación';
  const at = `${formatDegrees(location.lat)}, ${formatDegrees(location.lng)}`;
  return location.precision === 'exact' ? `Punto exacto: ${at}` : `Zona de ≈ 5 km² alrededor de ${at}`;
}

/**
 * El código corto de la zona de una ubicación («092A»), en mayúsculas, para rótulos y filas; `null` si el ápice aún no
 * tiene zona (RF-5 (021) · 5.4). Son las últimas cuatro cifras de la celda H3 antes del relleno `f`, las que distinguen una zona de sus vecinas.
 */
export function zoneCode(location: Location | null | undefined): string | null {
  const cell = location?.zone?.cell;
  return cell === undefined ? null : cell.replace(/f+$/, '').slice(-4).toUpperCase();
}
