// RF-15 (019) · 15.2 · «E3 · Celda» (24-11-2026, Propuesta del asistente), en forma redonda desde el sistema «APICCA · Mapa» v2 (25-11-2026):
// la celda es un disco, no un hexágono. `Celda` es el disco genérico (relleno, contorno y lo que lleve dentro; `ancho` es su diámetro y el
// alto es igual); `DiscoSuperficie` y `CeldaSuperficie` lo visten con la superficie de patrón de un Ápice, igual que el disco del mapa
// (`ApiceCell`, `src/map/GameMap.tsx`): franjas por eje recortadas al círculo, regla por Etapa, eco anclado en (0,3, 0,3) y contorno de
// 2 px; `DiscoMas` es el disco de papel del «+N» y de los grupos.
import { useId, type ReactNode } from 'react';
import type { Axis, ApiceStatus } from '../../shared/domain/apice';
import { MAP_CELL, type PatternRule } from '../../shared/domain/identity';
import { SuperficieStripes } from './Superficie';
import './Celda.css';

const f1 = (value: number): string => value.toFixed(1);
/** Un radio para el atributo `r` de un `<circle>`: nunca negativo (Sin spec (QA de Agy del 29-11-2026): con un disco de 0 px, `r - 1` daba «-1.0»). */
export const radio = (value: number): string => f1(Math.max(0, value));

/** Píxeles por unidad del patrón para una celda de `ancho` px: la proporción de la celda del mapa (0,42 con 92 px). */
export const escalaPatron = (ancho: number): number => Number((ancho * 0.00465).toFixed(3));

/** El grosor del contorno de una celda con superficie (`--stroke-outline`). */
export const CONTORNO_SUPERFICIE = 2;

interface CeldaProps {
  /** Diámetro del disco, en px; el alto es igual. */
  ancho: number;
  /** Color de relleno (un `var(--…)`); sin él, la celda queda vacía. */
  relleno?: string;
  /** Color del contorno (un `var(--…)`); sin él no hay contorno. */
  contorno?: string;
  /** Grosor del contorno, en px. */
  grosor?: number;
  /** Lo que va dentro, centrado: un glifo, un número. */
  children?: ReactNode;
  className?: string;
  /** Clase del `<circle>`, para pintarlo desde una hoja (los colores de eje van así, en clases «superficie»). */
  formaClassName?: string;
}

/** Una celda redonda: relleno, contorno y, si hay, su contenido centrado. El contorno queda media línea hacia dentro, para que no lo
    recorte el lienzo. Es decorativa: el nombre lo da quien la usa. */
export function Celda({ ancho, relleno, contorno, grosor = 0, children, className, formaClassName }: CeldaProps) {
  // Los colores van como variables y los pinta `Celda.css` (`fill`/`stroke`): un estilo en línea vencería a las reglas de colores forzados.
  const style: React.CSSProperties & Record<string, string | number> = {};
  if (relleno !== undefined) style['--celda-relleno'] = relleno;
  if (contorno !== undefined) {
    style['--celda-contorno'] = contorno;
    style.strokeWidth = grosor;
  }
  const r = ancho / 2 - (contorno === undefined ? 0 : grosor) / 2;
  return (
    <span className={['celda', className].filter(Boolean).join(' ')} style={{ inlineSize: ancho, blockSize: ancho }}>
      <svg className="celda__forma" width={ancho} height={ancho} viewBox={`0 0 ${f1(ancho)} ${f1(ancho)}`} aria-hidden="true" focusable="false">
        <circle className={['celda__poligono', formaClassName].filter(Boolean).join(' ')} cx={ancho / 2} cy={ancho / 2} r={r} style={style} />
      </svg>
      {children !== undefined && <span className="celda__dentro">{children}</span>}
    </span>
  );
}

interface DiscoSuperficieProps {
  axes: readonly Axis[];
  status: ApiceStatus;
  /** Centro y radio del disco dentro del SVG que lo contiene. */
  cx: number;
  cy: number;
  r: number;
  /** Grosor del contorno, en px (2 por defecto; la marca de elegido lleva su propio trazo aparte). */
  grosor?: number;
  /** Píxeles por unidad del patrón; por defecto `escalaPatron(2 · r / 0,8)`, es decir, 2R de la celda que lo contiene, como `disco()` del sistema. */
  scale?: number;
  /** Disco apagado por un filtro: papel, patrón y contorno en `trama`. */
  apagado?: boolean;
  /** Fuerza otra regla (leyendas); sin ella, la de la Etapa. */
  rule?: PatternRule;
}

/** La superficie de patrón de un Ápice recortada al círculo, con su contorno: un `<g>` para llevar dentro de un SVG (`disco()` del sistema). */
export function DiscoSuperficie({ axes, status, cx, cy, r, grosor = CONTORNO_SUPERFICIE, scale, apagado = false, rule }: DiscoSuperficieProps) {
  const clip = `disco-${useId().replace(/[^\w-]/g, '')}`;
  return (
    <g className={['celda__disco', apagado && 'celda__disco--apagado'].filter(Boolean).join(' ')}>
      <defs>
        <clipPath id={clip}>
          <circle cx={f1(cx)} cy={f1(cy)} r={radio(r)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <SuperficieStripes
          axes={axes}
          status={status}
          {...(rule === undefined ? {} : { rule })}
          width={2 * r}
          height={2 * r}
          x={cx - r}
          y={cy - r}
          scale={scale ?? escalaPatron((2 * r) / MAP_CELL.disc)}
          anchor={MAP_CELL.echoAnchor}
        />
      </g>
      {grosor > 0 && <circle className="celda__contorno" cx={f1(cx)} cy={f1(cy)} r={radio(r - grosor / 2)} style={{ strokeWidth: grosor }} />}
    </g>
  );
}

interface DiscoMasProps {
  cx: number;
  cy: number;
  r: number;
  /** Lo que dice el disco: «+3», o el número de un grupo. */
  texto: string;
  /** Tamaño del texto, en px; por defecto, la mitad del radio. */
  tam?: number;
}

/** El disco del «+N» y de los grupos (`discoMas` del sistema): papel con contorno de 2 px en tinta y el número en tinta. Un `<g>` para llevar dentro de un SVG. */
export function DiscoMas({ cx, cy, r, texto, tam = r / 2 }: DiscoMasProps) {
  return (
    <g className="celda__mas">
      <circle className="celda__mas-disco" cx={f1(cx)} cy={f1(cy)} r={radio(r - 1)} />
      <text className="celda__mas-texto" x={f1(cx)} y={f1(cy + tam * 0.35)} textAnchor="middle" fontSize={tam}>
        {texto}
      </text>
    </g>
  );
}

interface CeldaSuperficieProps {
  axes: readonly Axis[];
  status: ApiceStatus;
  /** Diámetro del disco, en px; el SVG mide `ancho × ancho`. */
  ancho: number;
  grosor?: number;
  /** Con nombre accesible propio; sin él, decorativa. */
  label?: string;
  className?: string;
}

/** Una celda redonda con la superficie de patrón de un Ápice, como SVG propio. */
export function CeldaSuperficie({ axes, status, ancho, grosor, label, className }: CeldaSuperficieProps) {
  const a11y = label === undefined ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': label };
  return (
    <svg
      className={['celda-superficie', className].filter(Boolean).join(' ')}
      width={ancho}
      height={ancho}
      viewBox={`0 0 ${f1(ancho)} ${f1(ancho)}`}
      focusable="false"
      {...a11y}
    >
      <DiscoSuperficie axes={axes} status={status} cx={ancho / 2} cy={ancho / 2} r={ancho / 2} {...(grosor === undefined ? {} : { grosor })} />
    </svg>
  );
}
