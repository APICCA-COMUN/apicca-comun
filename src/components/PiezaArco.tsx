// RF-18 (021) · 18.5 · «E3 · Celda» (24-11-2026, Propuesta del asistente), en forma redonda desde el sistema «APICCA · Mapa» v2 (25-11-2026):
// la Acción Común fuera del mapa. Los discos pequeños de los Ápices que une, en fila, cada uno con su superficie de patrón (disco de
// 0,8 R, con R = `cel` / 2), y entre cada par un arco con halo de papel y un disco en cada extremo (la pieza `pieza` de la referencia, con la
// geometría de `shared/domain/mapArcs.ts`). Si no caben todos los Ápices, se dibujan los que quepan y un disco de papel «+N» (`DiscoMas`),
// como en el mapa. Con `eje`, el eje (glifo sobre su disco de color) va sobre el arco del medio; con `cerrada`, el trazo es discontinuo.
import type { Axis, ApiceStatus } from '../../shared/domain/apice';
import { arcDiscR, arcHalo, arcSegment, arcStroke } from '../../shared/domain/mapArcs';
import { discRadius } from '../../shared/domain/mapShape';
import { DiscoMas, DiscoSuperficie, escalaPatron } from './Celda';
import { AxisIcon } from './AxisIcon';
import './PiezaArco.css';

export interface ApicePieza {
  id: string;
  name: string;
  axes: Axis[];
  status: ApiceStatus;
}

interface PiezaArcoProps {
  apices: readonly ApicePieza[];
  /** Ancho y alto del lienzo, en px (329 × 120 con celdas de 44; 300 × 96 con 40). */
  ancho: number;
  alto: number;
  /** Diámetro de la celda de cada Ápice, en px: su disco mide 0,8 de eso. */
  cel: number;
  /** El eje de la Acción Común: su glifo va sobre el arco del medio. */
  eje?: Axis | null;
  /** Acción Común cerrada: el trazo va discontinuo, como su Arco en el mapa. */
  cerrada?: boolean;
}

/** La comba del arco de la referencia, como fracción de la distancia entre sus extremos, hacia arriba. */
const COMBA = 0.32;
/** Distancia mínima entre centros de celdas contiguas, en anchos de celda: deja sitio al arco entre ellas. */
const PASO_MIN = 1.8;
/** El eje sobre el arco del medio va en su disco de color (`AxisIcon`), no suelto: un círculo macizo se confundiría con los discos de Ápice. */
const GLIFO = 20;
/** Tamaño del «+N», en px (`discoMas(…, 14)` de la referencia). */
const MAS_TAM = 14;

/** Cuántas celdas caben en `ancho` px (la «+N» cuenta como una). */
export function celdasQueCaben(ancho: number, cel: number): number {
  return Math.max(1, Math.floor((ancho - cel - 4) / (cel * PASO_MIN)) + 1);
}

export function PiezaArco({ apices, ancho, alto, cel, eje = null, cerrada = false }: PiezaArcoProps) {
  const total = apices.length;
  const caben = celdasQueCaben(ancho, cel);
  const sobran = total > caben;
  const visibles = sobran ? caben - 1 : total;
  const resto = total - visibles;
  const celdas = visibles + (sobran ? 1 : 0);
  const r = discRadius(cel / 2);
  const cy = alto - cel / 2 - 2;
  const xs = Array.from({ length: celdas }, (_, i) => cel / 2 + 2 + ((ancho - cel - 4) * i) / Math.max(1, celdas - 1));
  const radio = cel;
  const trazo = arcStroke(radio);
  const halo = arcHalo(radio);
  const disco = arcDiscR(radio);
  const ay = cy - 0.6 * r;
  const tramos = [];
  for (let i = 1; i < celdas; i += 1) {
    const a = { x: xs[i - 1]! + 0.8 * r, y: ay };
    const b = { x: xs[i]! - 0.8 * r, y: ay };
    const seg = arcSegment(a, b, COMBA, -1);
    if (seg !== null) tramos.push({ a, b, d: seg.d, samples: seg.samples });
  }
  const medio = tramos[Math.floor((tramos.length - 1) / 2)];
  const cima = medio === undefined ? null : medio.samples[Math.floor(medio.samples.length / 2)]!;
  const nombres = apices.map((a) => a.name).join(', ');
  return (
    <svg
      className={cerrada ? 'pieza-arco pieza-arco--cerrada' : 'pieza-arco'}
      data-cerrada={cerrada ? 'true' : undefined}
      width={ancho}
      height={alto}
      viewBox={`0 0 ${ancho} ${alto}`}
      role="img"
      aria-label={`Ápices que une: ${nombres}`}
      focusable="false"
    >
      {tramos.map((t, i) => (
        <g key={i}>
          <path className="pieza-arco__halo" d={t.d} style={{ strokeWidth: halo }} />
          <path className="pieza-arco__trazo" d={t.d} style={{ strokeWidth: trazo }} />
        </g>
      ))}
      {apices.slice(0, visibles).map((apice, i) => (
        <DiscoSuperficie key={apice.id} axes={apice.axes} status={apice.status} cx={xs[i]!} cy={cy} r={r} scale={escalaPatron(cel)} />
      ))}
      {sobran && (
        <g className="pieza-arco__mas">
          <DiscoMas cx={xs[celdas - 1]!} cy={cy} r={r} texto={`+${resto}`} tam={MAS_TAM} />
        </g>
      )}
      {tramos.map((t, i) => (
        <g key={`d${i}`}>
          <circle className="pieza-arco__disco" cx={t.a.x} cy={t.a.y} r={disco} />
          <circle className="pieza-arco__disco" cx={t.b.x} cy={t.b.y} r={disco} />
        </g>
      ))}
      {eje !== null && cima !== null && (
        <g className="pieza-arco__glifo">
          <AxisIcon axis={eje} size={GLIFO} x={cima.x - GLIFO / 2} y={cima.y - GLIFO - 4} />
        </g>
      )}
    </svg>
  );
}
