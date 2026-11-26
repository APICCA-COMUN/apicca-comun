// RF-4 (021) · 4.3, D-T17 (021): dónde va el rótulo de cada zona en la forma redonda del mapa (sistema «APICCA · Mapa» v2,
// 25-11-2026). Pasa a TypeScript `pisa` y `mejorLugar` de la referencia (`b-cuerpo.js`, función `Mapa`): cada zona prueba
// seis lugares alrededor de su anillo y se queda con el que menos pisa. Cuenta 1 por cada disco que toca (Ápices, «+N» y
// muestras de los Arcos), 3 por cada rótulo, leyenda o control que tapa, 100 si se sale de la ventana y 2 por cada anillo
// de otra zona dentro del cual cae más que en el suyo (se leería como de esa zona). Dominio puro, sin React ni DOM.
// Los lugares se calculan sin saber qué zona está marcada, para que los rótulos no salten al apuntar o elegir; la zona
// marcada solo decide qué se dibuja (`zoneLabelsToDraw`).
import type { MapBlock } from './hexmap';
import type { LabelRect } from './mapPaths';

/** Un disco que el rótulo no debe pisar: su centro y su radio, en píxeles del lienzo. */
export interface LabelDisc {
  x: number;
  y: number;
  r: number;
}

/** Lo que ocupa un rótulo: su esquina de arriba a la izquierda y su tamaño, en píxeles del lienzo. */
export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** El rótulo de una zona ya colocado. */
export interface ZoneLabel extends LabelBox {
  /** La clave de la zona. */
  key: string;
  text: string;
  /** Dónde va el texto (`<text x y>`): 3 px a la derecha y 14 px abajo de la esquina, como `textoMapa` del sistema. */
  textX: number;
  textY: number;
  /** El puntaje del lugar elegido (menos es mejor). */
  score: number;
  /** Se dibuja aunque la zona no esté marcada. El de la zona marcada se dibuja siempre (`zoneLabelsToDraw`). */
  shown: boolean;
}

export interface ZoneLabelInput {
  blocks: readonly MapBlock[];
  /** R del nivel, en píxeles (`layout.radius`): con menos de 40 solo se ve el rótulo de la zona marcada. */
  radius: number;
  /** Lo que el rótulo no debe pisar: los discos de los Ápices y de los «+N», y muestras de los Arcos. */
  discs: readonly LabelDisc[];
  /** Lo que tapa el lienzo: la leyenda y los controles (`labelAreas` de GameMap), en píxeles del lienzo. */
  blocked?: readonly LabelRect[];
  /** La ventana, con su margen, en píxeles del lienzo. */
  view: LabelRect;
}

/** Alto del rótulo de zona y tamaño de su texto (14 px, `--type-meta-size`). */
export const ZONE_LABEL_HEIGHT = 18;
const ZONE_LABEL_SIZE = 14;
/** Lo que mide cada carácter de un texto sin mayúsculas, en tamaños de letra (`anchoTexto` del sistema), y el aire del rótulo. */
const CHAR_WIDTH = 0.52;
const LABEL_PADDING = 6;
/** Con R menor que esto (el teléfono), solo se ve el rótulo de la zona marcada (`verZonas` del sistema). */
export const ZONE_LABELS_MIN_RADIUS = 40;
/** Puntajes de `mejorLugar`. */
const STEP_ON_DISC = 1;
const STEP_ON_LABEL = 3;
const OUTSIDE_VIEW = 100;
const IN_OTHER_RING = 2;
/**
 * Propuesta del asistente (plan del 25-11-2026): el rótulo de una zona no marcada que pisa demasiado no se dibuja. «Demasiado»
 * es un puntaje de 3 o más: tapa otro rótulo, la leyenda o un control, se sale de la ventana, o pisa tres discos o muestras
 * de Arco (o uno y cae dentro de otro anillo). El sistema los dibuja todos.
 */
const OMIT_SCORE = 3;

/** Lo que dice el rótulo de una zona: «Zona 092A · 9 Ápices» (el código en mayúsculas, como se ve en la lista y en la ficha). */
export const zoneText = (block: Pick<MapBlock, 'code' | 'ids'>): string =>
  `Zona ${block.code.toUpperCase()} · ${block.ids.length === 1 ? '1 Ápice' : `${block.ids.length} Ápices`}`;

/** Lo que mide de ancho un rótulo de zona: su texto a 14 px más el aire. */
export const zoneLabelWidth = (text: string): number => text.length * ZONE_LABEL_SIZE * CHAR_WIDTH + LABEL_PADDING;

const toBox = (rect: LabelRect): LabelBox => ({ x: rect.left, y: rect.top, w: rect.right - rect.left, h: rect.bottom - rect.top });

const overlap = (a: LabelBox, b: LabelBox): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** `pisa` del sistema: 1 por cada disco cuyo punto más cercano del rótulo cae dentro de él y 3 por cada rótulo que tapa. */
function stepsOn(box: LabelBox, discs: readonly LabelDisc[], taken: readonly LabelBox[]): number {
  let score = 0;
  for (const disc of discs) {
    const qx = Math.max(box.x, Math.min(disc.x, box.x + box.w));
    const qy = Math.max(box.y, Math.min(disc.y, box.y + box.h));
    if (Math.hypot(disc.x - qx, disc.y - qy) < disc.r) score += STEP_ON_DISC;
  }
  for (const other of taken) if (overlap(box, other)) score += STEP_ON_LABEL;
  return score;
}

const outside = (box: LabelBox, view: LabelRect): boolean =>
  box.x < view.left || box.y < view.top || box.x + box.w > view.right || box.y + box.h > view.bottom;

/**
 * Los seis lugares de la referencia, en su orden de preferencia: encima del anillo, justo por dentro de su borde de arriba,
 * debajo, justo por dentro de su borde de abajo, y arriba a la izquierda y a la derecha, por dentro.
 */
function candidates(block: MapBlock, w: number): LabelBox[] {
  const { x, y, ring } = block;
  const h = ZONE_LABEL_HEIGHT;
  return [
    { x: x - w / 2, y: y - ring - 22, w, h },
    { x: x - w / 2, y: y - ring + 5, w, h },
    { x: x - w / 2, y: y + ring + 4, w, h },
    { x: x - w / 2, y: y + ring - 23, w, h },
    { x: x - ring * 0.5 - w / 2, y: y - ring * 0.75, w, h },
    { x: x + ring * 0.5 - w / 2, y: y - ring * 0.75, w, h },
  ];
}

/** Un rótulo que cae dentro de otra zona se lee como de esa zona: 2 por cada anillo ajeno en que cae más que en el suyo. */
function inOtherRings(box: LabelBox, block: MapBlock, blocks: readonly MapBlock[]): number {
  const px = box.x + box.w / 2;
  const py = box.y + box.h / 2;
  const own = (px - block.x) ** 2 + (py - block.y) ** 2 - block.ring ** 2;
  let score = 0;
  for (const other of blocks) {
    if (other.key === block.key) continue;
    const there = (px - other.x) ** 2 + (py - other.y) ** 2 - other.ring ** 2;
    if (there < 0 && there < own) score += IN_OTHER_RING;
  }
  return score;
}

/**
 * Coloca el rótulo de cada zona (`mejorLugar` del sistema), en el orden de `blocks`. Cada rótulo que se dibuja cuenta para los
 * siguientes; el que no se dibuja (pisa demasiado, o R < 40) no ocupa lugar. Con R < 40 cada rótulo se coloca solo contra los
 * discos, la leyenda y los controles, porque a lo más se ve uno. No depende de qué zona está marcada.
 */
export function placeZoneLabels({ blocks, radius, discs, blocked = [], view }: ZoneLabelInput): Map<string, ZoneLabel> {
  const all = radius >= ZONE_LABELS_MIN_RADIUS;
  const fixed = blocked.map(toBox);
  const drawn: LabelBox[] = [];
  const placed = new Map<string, ZoneLabel>();
  for (const block of blocks) {
    const text = zoneText(block);
    const w = zoneLabelWidth(text);
    const taken = all ? [...fixed, ...drawn] : fixed;
    let best: { box: LabelBox; score: number } | null = null;
    for (const [index, box] of candidates(block, w).entries()) {
      let score = stepsOn(box, discs, taken) + index * 0.01 + inOtherRings(box, block, blocks);
      if (outside(box, view)) score += OUTSIDE_VIEW;
      if (best === null || score < best.score) best = { box, score };
    }
    if (best === null) continue;
    const shown = all && best.score < OMIT_SCORE;
    if (shown) drawn.push(best.box);
    placed.set(block.key, { key: block.key, text, ...best.box, textX: best.box.x + 3, textY: best.box.y + 14, score: best.score, shown });
  }
  return placed;
}

/**
 * Los rótulos que se dibujan con la zona `marked` marcada: los que se ven solos (`shown`) y, siempre, el de la marcada, al
 * final para que quede encima. Un rótulo que se vería bajo el de la marcada, o bajo el nombre de un Ápice que se ve ahora
 * (`names`: el elegido, el del puntero o el del foco), se esconde mientras dure; los lugares no cambian, para que nada salte.
 */
export function zoneLabelsToDraw(labels: ReadonlyMap<string, ZoneLabel>, marked: string | null, names: readonly LabelRect[] = []): ZoneLabel[] {
  const mark = marked === null ? undefined : labels.get(marked);
  const covers = names.map(toBox);
  const out: ZoneLabel[] = [];
  for (const label of labels.values()) {
    if (label.key === marked || !label.shown) continue;
    if (mark !== undefined && overlap(label, mark)) continue;
    if (covers.some((name) => overlap(label, name))) continue;
    out.push(label);
  }
  if (mark !== undefined) out.push(mark);
  return out;
}
