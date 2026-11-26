// RF-15 (019) · 15.2 · «E3 · Celda» (24-11-2026, Propuesta del asistente), en forma redonda desde el sistema «APICCA · Mapa» v2 (25-11-2026):
// la línea de ejes de un Ápice o de una Acción Común (`ejes_linea` de la referencia). Por cada eje, un disco pequeño de 22 px del color
// del eje con contorno de 2 px en `contorno-superficie`, y el nombre del eje en minúscula. El color no es la única señal: el nombre va
// en texto. Sin glifo dentro del disco.
import type { Axis } from '../../shared/domain/apice';
import { axisIdentity } from '../../shared/domain/identity';
import './EjesLinea.css';

interface EjesLineaProps {
  ejes: readonly Axis[];
  className?: string;
}

/** Diámetro del disco de eje y grosor de su contorno (`--stroke-outline`). */
const ANCHO = 22;
const GROSOR = 2;
/** El círculo se mete media línea hacia dentro, para que el contorno de 2 px no se salga del lienzo. */
const RADIO = ANCHO / 2 - GROSOR / 2;

export function EjesLinea({ ejes, className }: EjesLineaProps) {
  if (ejes.length === 0) return null;
  return (
    <span className={['ejes-linea', className].filter(Boolean).join(' ')}>
      {ejes.map((axis) => (
        <span key={axis} className="ejes-linea__eje">
          <svg className="ejes-linea__celda" width={ANCHO} height={ANCHO} viewBox={`0 0 ${ANCHO} ${ANCHO}`} aria-hidden="true" focusable="false">
            <circle className={`ejes-linea__superficie ejes-linea__superficie--${axisIdentity(axis).key}`} cx={ANCHO / 2} cy={ANCHO / 2} r={RADIO} />
          </svg>
          <span>{axis}</span>
        </span>
      ))}
    </span>
  );
}

/** Un círculo de contorno sin relleno, para un Ápice del que no se conocen los ejes (`ancho` es el diámetro). */
export function CeldaHueca({ ancho = 26 }: { ancho?: number }) {
  return (
    <svg className="ejes-linea__celda" width={ancho} height={ancho} viewBox={`0 0 ${ancho} ${ancho}`} aria-hidden="true" focusable="false">
      <circle className="ejes-linea__hueca" cx={ancho / 2} cy={ancho / 2} r={ancho / 2 - GROSOR / 2} />
    </svg>
  );
}
