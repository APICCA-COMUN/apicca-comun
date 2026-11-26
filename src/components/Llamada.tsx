// RF-14 (021) · 14.1 · «E3 · Celda» (24-11-2026): la línea de llamada que une una columna con una celda del mapa. Es un
// arco, con la misma geometría que el Arco de las Acciones Comunes (`arcSegment` de `shared/domain/mapArcs.ts`): una curva
// cuadrática con la comba menor (`ARC_BENDS[0]`), siempre hacia arriba, que termina en un disco. Se distingue del Arco de
// una Acción Común por el trazo más fino y por llevar un solo disco, en la llegada. SVG absoluto, sin puntero y decorativo;
// las coordenadas son las del contenedor posicionado que lo contiene.
// Forma redonda (sistema «APICCA · Mapa» v2, 25-11-2026, función `llamada()` de la referencia): con un Ápice, la línea sale del disco grande de la
// columna, a `LLAMADA_SALIDA` px de su borde, y llega al disco del mapa a 0,72 de su radio desde el centro, del lado que mira a la columna
// (`llamadaExtremos`); nunca al centro. Con una Acción Común el disco del mapa tiene radio 0 y el extremo queda donde estaba.
import { ARC_BENDS, arcSegment, type ArcSegment } from '../../shared/domain/mapArcs';
import './Llamada.css';

export interface LlamadaPunto {
  x: number;
  y: number;
}

/** Un disco con su radio: el grande de la columna o el del Ápice en el mapa. `r` vale 0 donde no hay disco (una Acción Común). */
export interface LlamadaDisco extends LlamadaPunto {
  r: number;
}

/** Separación entre el borde del disco grande de la columna y donde arranca la llamada, en px (`rDesde + 8` de la referencia). */
export const LLAMADA_SALIDA = 8;
/** Hasta dónde entra la llamada en el disco del mapa, como fracción de su radio desde el centro (0,72 de la referencia). */
export const LLAMADA_ENTRADA = 0.72;

/**
 * Los dos extremos de la llamada entre el disco grande de la columna (`desde`) y el disco del Ápice en el mapa (`hasta`): sobre la recta
 * entre sus centros, sale a `r + 8` del centro de `desde` y llega a `0,72 · r` del centro de `hasta`, del lado que mira a `desde`. Con
 * `hasta.r = 0` llega al punto mismo. Si los centros coinciden no hay dirección y devuelve los centros.
 */
export function llamadaExtremos(desde: LlamadaDisco, hasta: LlamadaDisco): { desde: LlamadaPunto; hasta: LlamadaPunto } {
  const dx = hasta.x - desde.x;
  const dy = hasta.y - desde.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return { desde: { x: desde.x, y: desde.y }, hasta: { x: hasta.x, y: hasta.y } };
  const ux = dx / d;
  const uy = dy / d;
  const salida = desde.r + LLAMADA_SALIDA;
  const entrada = hasta.r * LLAMADA_ENTRADA;
  return {
    desde: { x: desde.x + ux * salida, y: desde.y + uy * salida },
    hasta: { x: hasta.x - ux * entrada, y: hasta.y - uy * entrada },
  };
}

const TRAZO = 1.5;
const HALO = 3;
const DISCO = 4;
const MARGEN = DISCO + HALO + 1;

/**
 * El arco de la llamada de `desde` a `hasta`, o `null` si no hay distancia horizontal entre ellos. La comba va siempre
 * hacia arriba (y menor), tanto hacia la derecha como hacia la izquierda.
 */
export function llamadaArco(desde: LlamadaPunto, hasta: LlamadaPunto): ArcSegment | null {
  const lado = Math.sign(hasta.x - desde.x);
  if (lado === 0) return null;
  return arcSegment(desde, hasta, ARC_BENDS[0], lado === 1 ? -1 : 1);
}

interface LlamadaProps {
  desde: LlamadaPunto;
  hasta: LlamadaPunto;
}

export function Llamada({ desde, hasta }: LlamadaProps) {
  const arco = llamadaArco(desde, hasta);
  if (arco === null) return null;
  const xs = arco.samples.map((p) => p.x);
  const ys = arco.samples.map((p) => p.y);
  const left = Math.min(...xs) - MARGEN;
  const top = Math.min(...ys) - MARGEN;
  const width = Math.max(...xs) - Math.min(...xs) + 2 * MARGEN;
  const height = Math.max(...ys) - Math.min(...ys) + 2 * MARGEN;
  return (
    <svg
      className="llamada"
      aria-hidden="true"
      focusable="false"
      width={width}
      height={height}
      viewBox={`${left} ${top} ${width} ${height}`}
      style={{ left, top }}
    >
      <path className="llamada__halo" d={arco.d} style={{ strokeWidth: TRAZO + HALO }} />
      <circle className="llamada__halo-disco" cx={hasta.x} cy={hasta.y} r={DISCO + HALO / 2} />
      <path className="llamada__trazo" d={arco.d} style={{ strokeWidth: TRAZO }} />
      <circle className="llamada__disco" cx={hasta.x} cy={hasta.y} r={DISCO} />
    </svg>
  );
}
