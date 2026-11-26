// RF-11 (021) · 11.1, excepción temporal (la presentación previa al lanzamiento, `Presentacion.tsx`).
// Presentación previa al lanzamiento (25-11-2026, Propuesta del asistente): el campo de muestra de la portada. Es un mapa
// en miniatura hecho a mano, con la misma gramática que el mapa real («E3 · Celda», forma redonda del sistema v2): siete
// celdas por zona, un punto en cada celda vacía, un solo anillo envolvente por zona (los de zonas vecinas se cruzan) y algunos
// Ápices de muestra como discos de 0,8 R con su superficie de patrón. No son datos reales: la página lo dice al lado. Puro:
// sin React ni DOM; todo en unidades del `viewBox`, con el eje y hacia abajo.
import type { Axis, ApiceStatus } from '../../shared/domain/apice';
import { MAP_CELL } from '../../shared/domain/identity';
import type { ArcPoint } from '../../shared/domain/mapArcs';
import { discRadius, ringRadius } from '../../shared/domain/mapShape';

/** R: el radio de la celda (del centro a un vértice), en unidades del `viewBox`. */
export const CAMPO_R = 26;
/** Aire alrededor de las zonas, en unidades del `viewBox`. */
const MARGEN = 8;

const S3 = Math.sqrt(3);

/** Los seis vecinos de una celda, en coordenadas axiales (q, r) de punta plana. */
const VECINOS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

/** Los dos pasos que llevan del centro de una zona de siete celdas al de la vecina (la red de apertura 7, como H3). */
const PASO_U = [2, 1] as const;
const PASO_V = [-1, 3] as const;

/**
 * Las zonas del campo, como índices de la red de zonas: una mancha irregular con dos zonas sueltas, como un territorio
 * real. El orden es el de aparición (de dentro hacia fuera).
 */
const ZONAS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [-1, 1],
  [1, -1],
  [-1, 0],
  [0, -1],
  [2, -1],
  [1, 1],
  [-2, 1],
  [2, 0],
  [-1, 2],
  [3, -2],
  [-2, 2],
];

interface ApiceDeMuestra {
  /** Índice en `ZONAS`. */
  zona: number;
  /** 0 es el centro de la zona; de 1 a 6, sus vecinos en el orden de `VECINOS`. */
  celda: number;
  axes: Axis[];
  status: ApiceStatus;
}

/** Los Ápices de muestra: cada eje aparece en varios, repartidos por el campo, para que su Arco lo cruce. */
const APICES: readonly ApiceDeMuestra[] = [
  { zona: 0, celda: 0, axes: ['agua', 'alimento'], status: 'en marcha' },
  { zona: 0, celda: 4, axes: ['comunicación'], status: 'idea' },
  { zona: 1, celda: 2, axes: ['energía'], status: 'prototipo' },
  { zona: 1, celda: 6, axes: ['agua'], status: 'idea' },
  { zona: 2, celda: 1, axes: ['cobijo', 'energía'], status: 'en marcha' },
  { zona: 2, celda: 5, axes: ['alimento'], status: 'prototipo' },
  { zona: 3, celda: 3, axes: ['agua', 'comunicación'], status: 'prototipo' },
  { zona: 4, celda: 0, axes: ['cobijo'], status: 'idea' },
  { zona: 4, celda: 3, axes: ['alimento', 'comunicación'], status: 'en marcha' },
  { zona: 5, celda: 6, axes: ['energía'], status: 'idea' },
  { zona: 5, celda: 2, axes: ['cobijo', 'agua'], status: 'prototipo' },
  { zona: 6, celda: 4, axes: ['alimento'], status: 'idea' },
  { zona: 7, celda: 0, axes: ['comunicación', 'energía'], status: 'prototipo' },
  { zona: 8, celda: 3, axes: ['agua'], status: 'en marcha' },
  { zona: 8, celda: 1, axes: ['cobijo'], status: 'prototipo' },
  { zona: 9, celda: 0, axes: ['alimento', 'energía'], status: 'idea' },
  { zona: 10, celda: 5, axes: ['comunicación'], status: 'en marcha' },
  { zona: 11, celda: 2, axes: ['cobijo', 'alimento'], status: 'idea' },
  { zona: 12, celda: 0, axes: ['agua', 'energía'], status: 'idea' },
  { zona: 13, celda: 1, axes: ['comunicación', 'cobijo'], status: 'prototipo' },
];

/** La Acción Común de muestra que se ve antes de tocar un eje: une Ápices de ejes distintos, de un lado al otro. */
const ARCO_INICIAL: readonly number[] = [9, 6, 0, 2, 12];

export interface CampoApice extends ArcPoint {
  id: string;
  axes: Axis[];
  status: ApiceStatus;
  /** Orden de aparición, de dentro hacia fuera (para escalonar la entrada). */
  orden: number;
}

/** Una zona: el centro de su anillo envolvente. */
export interface CampoZona extends ArcPoint {
  key: string;
  /** Orden de aparición, de dentro hacia fuera (para escalonar la entrada). */
  orden: number;
}

/** Una celda vacía de una zona: se dibuja como un punto de `trama`. */
export interface CampoPunto extends ArcPoint {
  key: string;
  /** El orden de su zona, para que aparezca con ella. */
  orden: number;
}

export interface Campo {
  ancho: number;
  alto: number;
  /** Radio del anillo de cada zona: `ringRadius(CAMPO_R)`. */
  radioAnillo: number;
  /** Radio del disco de cada Ápice: `discRadius(CAMPO_R)`. */
  radioDisco: number;
  /** Radio de cada punto de trama: `MAP_CELL.dot` (2,4) en unidades del `viewBox`; con la portada a ancho de escritorio el dibujo queda a casi 1:1 y mide lo del sistema. */
  radioPunto: number;
  zonas: CampoZona[];
  /** Las celdas vacías de todas las zonas, una por punto. */
  puntos: CampoPunto[];
  apices: CampoApice[];
  /** Los ids de la Acción Común de muestra, en orden. */
  arcoInicial: string[];
}

/** Centro de la celda axial (q, r), sin desplazar. */
function centro(q: number, r: number): ArcPoint {
  return { x: CAMPO_R * 1.5 * q, y: CAMPO_R * S3 * (r + q / 2) };
}

/** Las siete celdas axiales de la zona `[i, j]`: su centro y los seis vecinos. */
function celdasDeZona([i, j]: readonly [number, number]): [number, number][] {
  const q = i * PASO_U[0] + j * PASO_V[0];
  const r = i * PASO_U[1] + j * PASO_V[1];
  return [[q, r], ...VECINOS.map(([dq, dr]): [number, number] => [q + dq, r + dr])];
}

/** El campo de muestra de la portada, ya desplazado para que su borde empiece en (MARGEN, MARGEN). Siempre el mismo. */
export function campoPresentacion(): Campo {
  const radioAnillo = ringRadius(CAMPO_R);
  const radioDisco = discRadius(CAMPO_R);
  // Las siete celdas de cada zona: la primera es el centro, donde va el anillo.
  const celdas = ZONAS.map((zona) => celdasDeZona(zona).map(([q, r]) => centro(q, r)));
  const centros = celdas.map((zona) => zona[0]!);
  const minX = Math.min(...centros.map((c) => c.x)) - radioAnillo;
  const maxX = Math.max(...centros.map((c) => c.x)) + radioAnillo;
  const minY = Math.min(...centros.map((c) => c.y)) - radioAnillo;
  const maxY = Math.max(...centros.map((c) => c.y)) + radioAnillo;
  const dx = MARGEN - minX;
  const dy = MARGEN - minY;
  const mover = (p: ArcPoint): ArcPoint => ({ x: p.x + dx, y: p.y + dy });

  const apices: CampoApice[] = APICES.map((apice, index) => {
    const c = mover(celdas[apice.zona]![apice.celda]!);
    return { id: `muestra-${index}`, x: c.x, y: c.y, axes: apice.axes, status: apice.status, orden: apice.zona };
  });

  // Una celda ocupada por un Ápice no lleva punto (como en el mapa).
  const ocupadas = new Set(APICES.map((apice) => `${apice.zona}:${apice.celda}`));
  const puntos: CampoPunto[] = celdas.flatMap((zona, indexZona) =>
    zona.flatMap((celda, indexCelda) => {
      if (ocupadas.has(`${indexZona}:${indexCelda}`)) return [];
      const c = mover(celda);
      return [{ key: `punto-${indexZona}-${indexCelda}`, x: c.x, y: c.y, orden: indexZona }];
    }),
  );

  return {
    ancho: Math.ceil(maxX - minX + MARGEN * 2),
    alto: Math.ceil(maxY - minY + MARGEN * 2),
    radioAnillo,
    radioDisco,
    radioPunto: MAP_CELL.dot,
    zonas: centros.map((c, index) => ({ key: `zona-${index}`, ...mover(c), orden: index })),
    puntos,
    apices,
    arcoInicial: ARCO_INICIAL.map((index) => `muestra-${index}`),
  };
}

/** Los Ápices de muestra que tienen `eje`, en el orden del campo. */
export function apicesConEje(campo: Campo, eje: Axis): CampoApice[] {
  return campo.apices.filter((apice) => apice.axes.includes(eje));
}
