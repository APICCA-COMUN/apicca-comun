// Dominio del mapa teselado con H3 (sistema «APICCA · Mapa», 23-11-2026; RF-5 (021) · 5.3, RF-6 (021), RF-7 (021),
// RF-8 (021) · 8.4, RF-9 (021), RNF-5 (021), D-T16 (021)): dónde va cada Ápice en el lienzo. Cada zona (celda H3 de
// resolución 7, que llega calculada del servidor, D-T13 (021)) son siete celdas de resolución 8: la central y su anillo.
// Cada Ápice ocupa una celda y, si la zona tiene más de las que caben, la central pasa a ser el «+N». Los niveles
// alejados dibujan la celda de resolución 6 o 4 que reúne a las zonas. Puro, sin React ni DOM; las celdas salen de
// `h3cells.ts`, que es lo único que conoce la biblioteca.
// Forma redonda (sistema «APICCA · Mapa» v2, 25-11-2026; RF-4 (021) · 4.3, D-T17 (021)): la escala es local, para que la
// celda de resolución 8 del centro del conjunto mida R px de radio (`MAP_CELL.radius`, 46; 25,5 en teléfono) dondequiera
// que caiga (las celdas H3 miden distinto según el lugar). Cada celda lleva su disco de 0,8 de su radio real (sin pasar de
// 1 px antes de su borde, porque las celdas H3 no son regulares); cada zona, el radio de su anillo envolvente y sus celdas
// vacías, que se dibujan como puntos (`zoneDots`).
import { MAP_CELL } from './identity/tokens';
import {
  LEVEL_RESOLUTION,
  cellBoundary,
  cellCenter,
  cellOfPoint,
  edgeKm,
  isCellOf,
  zoneCells,
  zoneCode,
} from './h3cells';
import type { Location, Point } from './location';

/** Nivel de acercamiento (RF-7 (021) · 7.1): 0 es *barrio* (celdas de Ápices), 1 es *ciudad* y 2 es *región* (grupos). */
export type MapLevel = 0 | 1 | 2;

/** Lo que el mapa necesita de un Ápice. */
export interface MapApice {
  id: string;
  location?: Location | null | undefined;
}

/** Un vértice, en píxeles del lienzo. */
export type MapVertex = readonly [x: number, y: number];

/** Un lugar enfocable del lienzo: su id y el centro, en píxeles. */
export interface MapPlace {
  id: string;
  x: number;
  y: number;
}

/** Una celda dibujada: el índice H3, su centro y sus vértices, en píxeles. */
export interface MapCell {
  cell: string;
  x: number;
  y: number;
  points: readonly MapVertex[];
  /**
   * Radio del disco que la dibuja, en píxeles: 0,8 del radio real de la celda proyectada (`MAP_CELL.disc`), sin pasar de
   * 1 px antes del borde más cercano de la celda (`DISC_AIR`).
   */
  disc: number;
}

/** La celda de un Ápice. */
export interface MapSpot extends MapPlace, MapCell {}

/**
 * Zona: una celda H3 de resolución 7 con sus siete celdas (RF-6 (021)). `spots` lleva los Ápices a la vista y `more`,
 * cuántos no caben; en ese caso la celda central es el «+N» (`moreCell`) y los Ápices van en el anillo. Se dibuja como
 * un anillo envolvente de radio `ring` con un punto por cada celda de `empty`.
 */
export interface MapBlock {
  /** La celda de la zona. */
  key: string;
  /** Su código corto (`zoneCode`). */
  code: string;
  /** El centro de la zona, en píxeles. */
  x: number;
  y: number;
  /** Todos los Ápices de la zona, en su orden estable (RF-6 (021) · 6.4). */
  ids: string[];
  /** Las siete celdas de la zona, la central primero. */
  cells: string[];
  spots: MapSpot[];
  more: number;
  moreCell: MapCell | null;
  /**
   * Radio del anillo envolvente, en píxeles (`radioAnillo` del sistema, `ringRadius` de `mapShape.ts`): del centro de la
   * zona al borde del disco más lejano, más máx(3, 0,11 R).
   */
  ring: number;
  /** Las celdas de la zona sin Ápice ni «+N»: cada una es un punto de la trama. */
  empty: MapCell[];
}

/** Grupo de un nivel alejado (RF-7 (021) · 7.2): una celda de resolución 6 o 4. `unlocated` marca el de los Ápices sin ubicación (RF-9 (021)). */
export interface MapGroup extends MapCell {
  key: string;
  ids: string[];
  unlocated: boolean;
}

/** Terreno aparte de los Ápices sin ubicación, en el nivel cercano (RF-9 (021) · 9.1). `x` e `y` son su esquina. */
export interface MapTerrain {
  x: number;
  y: number;
  width: number;
  height: number;
  spots: MapSpot[];
  /** Dónde se apoya su rótulo: a la izquierda, justo encima del borde. */
  label: { x: number; y: number };
}

export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface MapLayout {
  level: MapLevel;
  /** Píxeles por kilómetro. */
  scale: number;
  /** El punto de la Tierra que es el (0, 0) del lienzo. */
  origin: Point;
  /** Radio, en píxeles, de una celda de este nivel. */
  radius: number;
  blocks: MapBlock[];
  groups: MapGroup[];
  terrain: MapTerrain | null;
  /** Lo que ocupa todo lo dibujado; `null` si no hay nada. */
  bounds: MapBounds | null;
}

/** Encuadre: nivel, escala y el punto del lienzo que va al centro de la ventana. */
export interface MapFrame {
  level: MapLevel;
  scale: number;
  x: number;
  y: number;
}

export interface MapViewport {
  width: number;
  height: number;
}

/** Clave del grupo de los Ápices sin ubicación. */
export const UNLOCATED_KEY = 'sin-ubicar';

const EARTH_RADIUS_KM = 6371.0088;
const FRAME_MARGIN = 24;
const TERRAIN_COLUMNS = 6;
const TERRAIN_PADDING = 12;
/** Cuánto sube un rótulo sobre su borde; cuenta para lo que ocupa el mapa. */
const LABEL_HEIGHT = 30;
const LABEL_WIDTH = 190;
/**
 * Lo que los rótulos de zona (`mapLabels.ts`) piden fuera del anillo: los de arriba y abajo van a 4 px de él y miden 18 px
 * de alto; a lo ancho, la mitad del rótulo más largo («Zona 092A · 300 Ápices», unos 160 px).
 */
const ZONE_LABEL_ROOM = 24;
const ZONE_LABEL_HALF = 80;
/** Cada nivel alejado, siete veces más lejos que el anterior (RF-7 (021) · 7.1): su celda mide en pantalla lo mismo. */
const LEVEL_STEP = 7;

const CELL_PATTERN = /^[0-9a-f]{15}$/;
const RESOLUTION_SHIFT = 52n;

/**
 * Celda madre de una celda H3, por los bits del índice: la resolución va en los bits 52 a 55 y cada dígito más fino que
 * ella queda en 7 (D-T16 (021)). Lo que no es un índice H3, o ya es de esa resolución o más gruesa, se devuelve igual.
 */
export function parentCell(cell: string, resolution: number): string {
  if (!CELL_PATTERN.test(cell)) return cell;
  const index = BigInt(`0x${cell}`);
  const current = Number((index >> RESOLUTION_SHIFT) & 0xfn);
  if (resolution >= current || resolution < 0) return cell;
  let parent = (index & ~(0xfn << RESOLUTION_SHIFT)) | (BigInt(resolution) << RESOLUTION_SHIFT);
  for (let digit = resolution + 1; digit <= 15; digit += 1) parent |= 0x7n << BigInt((15 - digit) * 3);
  return parent.toString(16);
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (rad: number): number => (rad * 180) / Math.PI;
/** Diferencia de longitudes por el camino corto, para que el meridiano 180 no separe a dos vecinos. */
const wrapDegrees = (value: number): number => ((((value + 180) % 360) + 360) % 360) - 180;

/**
 * Proyección local en kilómetros alrededor de `origin`, con el norte arriba (RF-5 (021) · 5.3). Conserva dirección y
 * distancia mientras el conjunto no cubra un continente.
 */
export function projectKm(point: Point, origin: Point): { x: number; y: number } {
  const x = EARTH_RADIUS_KM * radians(wrapDegrees(point.lng - origin.lng)) * Math.cos(radians(origin.lat));
  const y = -EARTH_RADIUS_KM * radians(point.lat - origin.lat);
  // `+ 0` convierte -0 en 0.
  return { x: x + 0, y: y + 0 };
}

/** Lo contrario de `projectKm`: el punto de la Tierra que cae en esos kilómetros. */
export function unprojectKm(km: { x: number; y: number }, origin: Point): Point {
  const lat = origin.lat - degrees(km.y / EARTH_RADIUS_KM);
  const lng = origin.lng + degrees(km.x / (EARTH_RADIUS_KM * Math.cos(radians(origin.lat))));
  return { lat: Math.max(-90, Math.min(90, lat)), lng: wrapDegrees(lng) };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byPlace = <T extends { x: number; y: number; key: string }>(a: T, b: T): number => a.y - b.y || a.x - b.x || byText(a.key, b.key);

/** Una zona con Ápices: su celda y sus Ápices en orden estable. */
interface ZoneEntry {
  key: string;
  center: Point;
  ids: string[];
}

/**
 * La celda de zona de una ubicación: la publicada por el servidor si es una celda H3 de resolución 7; si no (el ápice
 * aún no pasó por el recálculo, RF-5 (021) · 5.4), la que contiene su punto. `null` si ni el punto sirve.
 */
function zoneCellOf(location: Location): string | null {
  if (location.zone && isCellOf(location.zone.cell, 7)) return location.zone.cell;
  try {
    return cellOfPoint(location, 7);
  } catch {
    return null;
  }
}

/** Centro del conjunto: la mitad de su extensión. No depende del orden de llegada. */
function originOf(centers: readonly Point[]): Point {
  const first = centers[0];
  if (!first) return { lat: 0, lng: 0 };
  let minLat = first.lat;
  let maxLat = first.lat;
  let minLng = 0;
  let maxLng = 0;
  for (const center of centers) {
    const delta = wrapDegrees(center.lng - first.lng);
    minLat = Math.min(minLat, center.lat);
    maxLat = Math.max(maxLat, center.lat);
    minLng = Math.min(minLng, delta);
    maxLng = Math.max(maxLng, delta);
  }
  return { lat: (minLat + maxLat) / 2, lng: first.lng + (minLng + maxLng) / 2 };
}

function zonesOf(apices: readonly MapApice[]): { zones: ZoneEntry[]; unlocated: string[]; origin: Point } {
  const byCell = new Map<string, string[]>();
  const unlocated: string[] = [];
  for (const apice of apices) {
    const cell = apice.location ? zoneCellOf(apice.location) : null;
    if (cell === null) {
      unlocated.push(apice.id);
      continue;
    }
    const ids = byCell.get(cell);
    if (ids) ids.push(apice.id);
    else byCell.set(cell, [apice.id]);
  }
  const zones = [...byCell.entries()]
    .sort(([a], [b]) => byText(a, b))
    .map(([key, ids]): ZoneEntry => ({ key, center: cellCenter(zoneCells(key)[0] ?? key), ids: ids.sort(byText) }));
  return { zones, unlocated: unlocated.sort(byText), origin: originOf(zones.map((zone) => zone.center)) };
}

const EMPTY_BOUNDS: MapBounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

const grow = (bounds: MapBounds, minX: number, minY: number, maxX: number, maxY: number): MapBounds => ({
  minX: Math.min(bounds.minX, minX),
  minY: Math.min(bounds.minY, minY),
  maxX: Math.max(bounds.maxX, maxX),
  maxY: Math.max(bounds.maxY, maxY),
});

const growPoints = (bounds: MapBounds, points: readonly MapVertex[]): MapBounds =>
  points.reduce((all, [x, y]) => grow(all, x, y, x, y), bounds);

const orNull = (bounds: MapBounds): MapBounds | null => (Number.isFinite(bounds.minX) ? bounds : null);

/** Lo que ocupa un punto de apoyo de rótulo hacia arriba: el rótulo no debe quedar fuera del encuadre. */
const withLabel = (bounds: MapBounds, x: number, y: number, centered: boolean): MapBounds =>
  grow(bounds, centered ? x - LABEL_WIDTH / 2 : x, y - LABEL_HEIGHT, centered ? x + LABEL_WIDTH / 2 : x + LABEL_WIDTH, y);

const growBox = (bounds: MapBounds, box: MapBounds): MapBounds => grow(bounds, box.minX, box.minY, box.maxX, box.maxY);

/**
 * Lo que ocupa un grupo de un nivel alejado: su celda y, en el de los Ápices sin ubicación, su rótulo, que va centrado bajo
 * la celda (`planLabels` de `GameMap.tsx`: 6 px de aire y 24 de alto, dentro de `LABEL_HEIGHT`).
 */
function groupBounds(group: MapGroup, radius: number): MapBounds {
  const cell = growPoints(EMPTY_BOUNDS, group.points);
  return group.unlocated ? withLabel(cell, group.x, group.y + radius + LABEL_HEIGHT, true) : cell;
}

/** Lo que ocupa el terreno de los Ápices sin ubicación: su caja y, encima, su rótulo. */
const terrainBounds = (terrain: MapTerrain): MapBounds =>
  withLabel(grow(EMPTY_BOUNDS, terrain.x, terrain.y, terrain.x + terrain.width, terrain.y + terrain.height), terrain.label.x, terrain.label.y, false);

/** El radio medio de unos vértices alrededor de su centro: lo que mide de radio la celda real, ya proyectada. */
function meanRadius(x: number, y: number, points: readonly MapVertex[]): number {
  if (points.length === 0) return 0;
  return points.reduce((sum, [px, py]) => sum + Math.hypot(px - x, py - y), 0) / points.length;
}

/** La distancia de un punto al borde más cercano de un polígono: el disco más grande que cabe en la celda alrededor de él. */
function insetRadius(x: number, y: number, points: readonly MapVertex[]): number {
  let least = Infinity;
  points.forEach(([ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length]!;
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));
    least = Math.min(least, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  });
  return least;
}

/**
 * Propuesta del asistente (25-11-2026): el disco queda al menos a 1 px del borde de su celda. La referencia dibuja hexágonos
 * regulares, donde 0,8 R deja 6 px entre discos vecinos (√3 R − 1,6 R); las celdas H3 reales no lo son, y en Buenos Aires dos
 * centros vecinos quedan a 72 px con R = 46: dos discos de 36,8 se tocarían. Como cada disco queda dentro de su celda con 1 px
 * de aire, entre dos discos cualesquiera quedan 2 px o más. En las celdas casi regulares (Bogotá) no cambia nada.
 */
const DISC_AIR = 1;

/** El disco de una celda: 0,8 de su radio real, sin pasar de `DISC_AIR` antes de su borde. */
const discOf = (x: number, y: number, points: readonly MapVertex[]): number =>
  Math.max(0, Math.min(MAP_CELL.disc * meanRadius(x, y, points), insetRadius(x, y, points) - DISC_AIR));

/** Proyecta una celda H3 al lienzo, con su disco (`discOf`). */
export function drawCell(cell: string, origin: Point, scale: number): MapCell {
  const project = (point: Point): MapVertex => {
    const { x, y } = projectKm(point, origin);
    return [x * scale, y * scale];
  };
  const center = project(cellCenter(cell));
  const points = cellBoundary(cell).map(project);
  return { cell, x: center[0], y: center[1], points, disc: discOf(center[0], center[1], points) };
}

/** Un hexágono de punta arriba, como las celdas de resolución par: para lo que no tiene celda H3 (el terreno sin ubicar). */
function syntheticCell(cell: string, x: number, y: number, radius: number): MapCell {
  const points = Array.from({ length: 6 }, (_, k): MapVertex => {
    const angle = (Math.PI / 3) * k - Math.PI / 2;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
  return { cell, x, y, points, disc: MAP_CELL.disc * radius };
}

/**
 * Radio real, en kilómetros, de la celda del nivel que contiene a `origin`: la media de las distancias de su centro a sus
 * vértices, en la proyección local. Si la biblioteca no da la celda, el promedio mundial (`edgeKm`).
 */
function levelRadiusKm(origin: Point, level: MapLevel): number {
  const resolution = LEVEL_RESOLUTION[level];
  try {
    const cell = cellOfPoint(origin, resolution);
    const center = projectKm(cellCenter(cell), origin);
    const points = cellBoundary(cell).map((point): MapVertex => {
      const { x, y } = projectKm(point, origin);
      return [x, y];
    });
    const km = meanRadius(center.x, center.y, points);
    if (km > 0) return km;
  } catch {
    // Sigue con el promedio.
  }
  return edgeKm(resolution);
}

/**
 * Píxeles por kilómetro de un nivel (RF-7 (021) · 7.1, sistema v2): la celda de resolución 8 que contiene a `origin` mide
 * `radius` px de radio en el nivel cercano, y cada nivel alejado divide la escala entre siete.
 */
function levelScale(origin: Point, level: MapLevel, radius: number): number {
  return radius / levelRadiusKm(origin, 0) / LEVEL_STEP ** level;
}

/** El margen del anillo por fuera del disco más lejano: máx(3, 0,11 R) (`ringRadius` de `mapShape.ts`). */
const ringGap = (radius: number): number => Math.max(3, 0.11 * radius);

/** Lo que ocupa una zona dibujada: la caja de su anillo y, por fuera, el espacio de su rótulo (`mapLabels.ts`). */
export function blockBounds(block: MapBlock): MapBounds {
  const half = Math.max(block.ring, ZONE_LABEL_HALF);
  return {
    minX: block.x - half,
    minY: block.y - block.ring - ZONE_LABEL_ROOM,
    maxX: block.x + half,
    maxY: block.y + block.ring + ZONE_LABEL_ROOM,
  };
}

function layoutBlocks(zones: readonly ZoneEntry[], unlocated: readonly string[], origin: Point, scale: number): MapLayout {
  const radius = levelRadiusKm(origin, 0) * scale;
  let bounds = EMPTY_BOUNDS;
  const blocks = zones
    .map((zone): MapBlock => {
      const cells = zoneCells(zone.key);
      const drawn = cells.map((cell) => drawCell(cell, origin, scale));
      const [middle, ...around] = drawn;
      const room = around.length;
      // Con más Ápices que celdas, la central pasa a ser el «+N» y los Ápices van en el anillo.
      const overflow = zone.ids.length > drawn.length;
      const slots = overflow ? around : drawn;
      const spots = slots.slice(0, zone.ids.length).map((cell, index): MapSpot => ({ id: zone.ids[index] ?? '', ...cell }));
      const x = middle?.x ?? 0;
      const y = middle?.y ?? 0;
      // Del centro de la zona al borde del disco más lejano, más el margen (`radioAnillo` del sistema).
      const reach = drawn.reduce((most, cell) => Math.max(most, Math.hypot(cell.x - x, cell.y - y) + cell.disc), 0);
      return {
        key: zone.key,
        code: zoneCode(zone.key),
        x,
        y,
        ids: zone.ids,
        cells,
        spots,
        more: overflow ? zone.ids.length - Math.min(room, zone.ids.length) : 0,
        moreCell: overflow && middle ? middle : null,
        ring: reach + ringGap(radius),
        empty: overflow ? [] : drawn.slice(zone.ids.length),
      };
    })
    .sort(byPlace);
  for (const block of blocks) {
    const box = blockBounds(block);
    bounds = grow(bounds, box.minX, box.minY, box.maxX, box.maxY);
  }

  let terrain: MapTerrain | null = null;
  if (unlocated.length > 0) {
    const columns = Math.min(TERRAIN_COLUMNS, unlocated.length);
    const rows = Math.ceil(unlocated.length / columns);
    const cellWidth = Math.sqrt(3) * radius;
    const width = 2 * TERRAIN_PADDING + columns * cellWidth + (rows > 1 ? cellWidth / 2 : 0);
    const height = 2 * TERRAIN_PADDING + 2 * radius + (rows - 1) * 1.5 * radius;
    const located = orNull(bounds);
    // Al sur de las zonas y centrado con ellas; si no hay ninguna, en el centro del lienzo.
    const x = (located ? (located.minX + located.maxX) / 2 : 0) - width / 2;
    const y = located ? located.maxY + 2 * radius + LABEL_HEIGHT : -height / 2;
    const spots = unlocated.map(
      (id, index): MapSpot => ({
        id,
        ...syntheticCell(
          `${UNLOCATED_KEY}:${index}`,
          x + TERRAIN_PADDING + cellWidth / 2 + (index % columns) * cellWidth + (Math.floor(index / columns) % 2 === 1 ? cellWidth / 2 : 0),
          y + TERRAIN_PADDING + radius + Math.floor(index / columns) * 1.5 * radius,
          radius,
        ),
      }),
    );
    terrain = { x, y, width, height, spots, label: { x, y: y - 6 } };
    bounds = growBox(bounds, terrainBounds(terrain));
  }
  return { level: 0, scale, origin, radius, blocks, groups: [], terrain, bounds: orNull(bounds) };
}

function layoutGroups(zones: readonly ZoneEntry[], unlocated: readonly string[], origin: Point, level: 1 | 2, scale: number): MapLayout {
  const resolution = LEVEL_RESOLUTION[level];
  const radius = levelRadiusKm(origin, level) * scale;
  const byParent = new Map<string, string[]>();
  for (const zone of zones) {
    const key = parentCell(zone.key, resolution);
    const ids = byParent.get(key);
    if (ids) ids.push(...zone.ids);
    else byParent.set(key, [...zone.ids]);
  }
  let bounds = EMPTY_BOUNDS;
  const groups = [...byParent.entries()]
    .map(([key, ids]): MapGroup => ({ key, ids: ids.sort(byText), unlocated: false, ...drawCell(key, origin, scale) }))
    .sort(byPlace);
  for (const group of groups) bounds = growPoints(bounds, group.points);
  if (unlocated.length > 0) {
    const located = orNull(bounds);
    // Al sur de todos los grupos, con espacio para su rótulo.
    const x = located ? (located.minX + located.maxX) / 2 : 0;
    const y = located ? located.maxY + 2 * radius + LABEL_HEIGHT : 0;
    const group: MapGroup = { key: UNLOCATED_KEY, ids: [...unlocated], unlocated: true, ...syntheticCell(UNLOCATED_KEY, x, y, radius) };
    groups.push(group);
    // Con su rótulo «Sin ubicación» debajo: los encuadres que miden `bounds` no deben cortarlo.
    bounds = growBox(bounds, groupBounds(group, radius));
  }
  return { level, scale, origin, radius, blocks: [], groups, terrain: null, bounds: orNull(bounds) };
}

/**
 * Dónde va cada Ápice en el nivel pedido (RF-5 (021) · 5.3, RF-6 (021), RF-7 (021) · 7.2, RF-9 (021) · 9.1). Sin `scale`,
 * la escala es la local del nivel: la celda de resolución 8 del centro del conjunto mide `radius` px de radio (R = 46 en
 * escritorio, 25,5 en teléfono), dividida entre siete por nivel. `scale` solo se pasa para conservar un encuadre o para
 * alejar el nivel más lejano cuando el conjunto no cabe (RF-7 (021) · 7.4).
 */
export function layoutMap(
  apices: readonly MapApice[],
  level: MapLevel,
  scale?: number,
  radius: number = MAP_CELL.radius,
): MapLayout {
  const { zones, unlocated, origin } = zonesOf(apices);
  const pxPerKm = scale ?? levelScale(origin, level, radius);
  return level === 0 ? layoutBlocks(zones, unlocated, origin, pxPerKm) : layoutGroups(zones, unlocated, origin, level, pxPerKm);
}

/** Un área del lienzo, en píxeles: su centro y su tamaño. */
export interface MapArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Un punto de la trama: el centro de una celda vacía y su radio, en píxeles. */
export interface MapDot {
  x: number;
  y: number;
  r: number;
}

/**
 * La trama de la forma redonda (sistema v2: «un punto por celda vacía, solo dentro de las zonas»): un punto de r 2,4
 * (`MAP_CELL.dot`) en el centro de cada celda de zona sin Ápice ni «+N». Solo en el nivel cercano; en los alejados cada
 * grupo ya es una sola celda y no hay celdas vacías debajo.
 */
export function zoneDots(layout: MapLayout): MapDot[] {
  if (layout.level !== 0) return [];
  return layout.blocks.flatMap((block) => block.empty.map((cell): MapDot => ({ x: cell.x, y: cell.y, r: MAP_CELL.dot })));
}

/** Lo que decide la zona marcada: el Ápice elegido, el que está bajo el puntero y el que tiene el foco del teclado. */
export interface MarkedZoneInput {
  /** El Ápice elegido (también si va dentro del «+N»). */
  selected: string | null;
  /** El Ápice, o la zona del «+N» (su clave), bajo el puntero. */
  pointer: string | null;
  /** El Ápice, o la zona del «+N», con el foco del teclado. */
  keyboard: string | null;
  /** Hay una Acción Común elegida o Ápices marcados en «Conectar»: ninguna zona se marca. */
  suppressed: boolean;
}

/**
 * La zona marcada, que lleva el anillo y el rótulo en tinta (decisión de MangleRojo, 25-11-2026, en el sistema v2): la
 * del Ápice elegido, o la del que está bajo el puntero, o la del que tiene el foco del teclado, en ese orden. El primero
 * que está en el mapa decide; si está en «Sin ubicación», ninguna. `null` en los niveles alejados y con `suppressed`.
 * Devuelve la clave de la zona.
 */
export function markedZone(layout: MapLayout, { selected, pointer, keyboard, suppressed }: MarkedZoneInput): string | null {
  if (suppressed || layout.level !== 0) return null;
  for (const id of [selected, pointer, keyboard]) {
    if (id === null) continue;
    const block = layout.blocks.find((candidate) => candidate.key === id || candidate.ids.includes(id));
    if (block !== undefined) return block.key;
    if (layout.terrain?.spots.some((spot) => spot.id === id) === true) return null;
  }
  return null;
}

const fitsIn = (bounds: MapBounds, viewport: MapViewport, margin: number): boolean =>
  bounds.maxX - bounds.minX <= viewport.width - 2 * margin && bounds.maxY - bounds.minY <= viewport.height - 2 * margin;

/** Si el encuadre `frame` deja todo `bounds` dentro de la ventana, con el margen. */
const showsAll = (bounds: MapBounds, frame: MapFrame, viewport: MapViewport): boolean =>
  bounds.minX >= frame.x - viewport.width / 2 + FRAME_MARGIN &&
  bounds.maxX <= frame.x + viewport.width / 2 - FRAME_MARGIN &&
  bounds.minY >= frame.y - viewport.height / 2 + FRAME_MARGIN &&
  bounds.maxY <= frame.y + viewport.height / 2 - FRAME_MARGIN;

const centered = (layout: MapLayout, bounds: MapBounds): MapFrame => ({
  level: layout.level,
  scale: layout.scale,
  x: (bounds.minX + bounds.maxX) / 2,
  y: (bounds.minY + bounds.maxY) / 2,
});

/** Tope de pasos al alejar el nivel más lejano; con 0,8 por paso alcanza para cualquier conjunto. */
const MAX_FAR_STEPS = 48;

/**
 * Encuadre inicial: el nivel más cercano en que caben todos los Ápices; si no caben ni en el más lejano, ese nivel se
 * aleja hasta que quepan (RF-7 (021) · 7.4).
 */
export function frameMap(
  apices: readonly MapApice[],
  viewport: MapViewport,
  margin: number = FRAME_MARGIN,
  radius: number = MAP_CELL.radius,
): MapFrame {
  let layout = layoutMap(apices, 0, undefined, radius);
  if (layout.bounds === null) return { level: 0, scale: layout.scale, x: 0, y: 0 };
  for (const level of [0, 1, 2] as const) {
    if (level !== 0) layout = layoutMap(apices, level, undefined, radius);
    if (layout.bounds !== null && fitsIn(layout.bounds, viewport, margin)) return centered(layout, layout.bounds);
  }
  let { scale } = layout;
  for (let step = 0; step < MAX_FAR_STEPS; step += 1) {
    scale *= 0.8;
    layout = layoutMap(apices, 2, scale, radius);
    if (layout.bounds !== null && fitsIn(layout.bounds, viewport, margin)) break;
  }
  return centered(layout, layout.bounds ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 });
}

/**
 * Encuadre del nivel cercano sobre las zonas de unos Ápices: lo que pasa al elegir un grupo (RF-7 (021) · 7.3). Si
 * no caben todas, va a la más cercana al centro del grupo.
 */
export function frameOn(
  apices: readonly MapApice[],
  ids: readonly string[],
  viewport: MapViewport,
  margin: number = FRAME_MARGIN,
  radius: number = MAP_CELL.radius,
): MapFrame {
  const layout = layoutMap(apices, 0, undefined, radius);
  const wanted = new Set(ids);
  const places: { x: number; y: number; bounds: MapBounds }[] = [];
  for (const block of layout.blocks) {
    if (block.ids.some((id) => wanted.has(id))) places.push({ x: block.x, y: block.y, bounds: blockBounds(block) });
  }
  const { terrain } = layout;
  if (terrain?.spots.some((spot) => wanted.has(spot.id))) {
    places.push({
      x: terrain.x + terrain.width / 2,
      y: terrain.y + terrain.height / 2,
      bounds: { minX: terrain.x, minY: terrain.y - LABEL_HEIGHT, maxX: terrain.x + terrain.width, maxY: terrain.y + terrain.height },
    });
  }
  if (places.length === 0) return frameMap(apices, viewport, margin, radius);
  const bounds = places.reduce((all, place) => grow(all, place.bounds.minX, place.bounds.minY, place.bounds.maxX, place.bounds.maxY), EMPTY_BOUNDS);
  const frame = centered(layout, bounds);
  if (fitsIn(bounds, viewport, margin)) return frame;
  let nearest = places[0]!;
  for (const place of places) {
    if (Math.hypot(place.x - frame.x, place.y - frame.y) < Math.hypot(nearest.x - frame.x, nearest.y - frame.y)) nearest = place;
  }
  return { ...frame, x: nearest.x, y: nearest.y };
}

/** El centro en el lienzo del lugar donde está un Ápice en este nivel (su celda, su zona si va en el «+N», su terreno o su grupo), o `null`. */
function placeOfId(layout: MapLayout, id: string): { x: number; y: number } | null {
  for (const block of layout.blocks) {
    const spot = block.spots.find((candidate) => candidate.id === id);
    if (spot) return { x: spot.x, y: spot.y };
    if (block.ids.includes(id)) return { x: block.x, y: block.y };
  }
  const loose = layout.terrain?.spots.find((candidate) => candidate.id === id);
  if (loose) return { x: loose.x, y: loose.y };
  const group = layout.groups.find((candidate) => candidate.ids.includes(id));
  return group ? { x: group.x, y: group.y } : null;
}

/** Algo que el nivel dibuja (una zona, un grupo o el terreno sin ubicar): su centro, lo que ocupa con su rótulo y si es de «Sin ubicación». */
interface FramePiece {
  x: number;
  y: number;
  bounds: MapBounds;
  unlocated: boolean;
}

/** Todo lo que el nivel dibuja: zonas, grupos y el terreno de los Ápices sin ubicación. */
function framePieces(layout: MapLayout): FramePiece[] {
  const pieces: FramePiece[] = [
    ...layout.blocks.map((block): FramePiece => ({ x: block.x, y: block.y, bounds: blockBounds(block), unlocated: false })),
    ...layout.groups.map((group): FramePiece => ({ x: group.x, y: group.y, bounds: groupBounds(group, layout.radius), unlocated: group.unlocated })),
  ];
  const { terrain } = layout;
  if (terrain !== null) {
    pieces.push({ x: terrain.x + terrain.width / 2, y: terrain.y + terrain.height / 2, bounds: terrainBounds(terrain), unlocated: true });
  }
  return pieces;
}

/** Si el centro de `piece` cae en la ventana centrada en `center`, con el margen. */
const inView = (piece: FramePiece, center: { x: number; y: number }, viewport: MapViewport): boolean =>
  Math.abs(piece.x - center.x) <= viewport.width / 2 - FRAME_MARGIN && Math.abs(piece.y - center.y) <= viewport.height / 2 - FRAME_MARGIN;

/**
 * Propuesta del asistente (25-11-2026, QA de la forma redonda, error 4): el centro más cercano a `target` en que nada queda
 * recortado por el borde de la ventana, que acaba donde empieza la leyenda del pie. Lo que tiene su centro a la vista se
 * muestra entero, con el margen: primero lo que tiene ubicación, del más cercano al más lejano, mientras quepa junto. Todo
 * lo demás (también «Sin ubicación» y lo que solo asoma) queda entero dentro de la ventana o del todo fuera. Si no hay un
 * centro así, se asegura solo lo primero; si ni lo más cercano cabe solo, se queda `target`.
 */
function unclipped(pieces: readonly FramePiece[], target: { x: number; y: number }, viewport: MapViewport): { x: number; y: number } {
  const distance = (piece: FramePiece): number => Math.hypot(piece.x - target.x, piece.y - target.y);
  const seen = pieces
    .filter((piece) => inView(piece, target, viewport))
    .sort((a, b) => Number(a.unlocated) - Number(b.unlocated) || distance(a) - distance(b));
  let whole = EMPTY_BOUNDS;
  const shown = new Set<FramePiece>();
  for (const piece of seen) {
    const next = growBox(whole, piece.bounds);
    if (!fitsIn(next, viewport, FRAME_MARGIN)) continue;
    whole = next;
    shown.add(piece);
  }
  if (shown.size === 0) return target;
  // Dónde puede ir el centro para que lo que se muestra entero quepa con el margen.
  const halfX = viewport.width / 2;
  const halfY = viewport.height / 2;
  const area = {
    minX: whole.maxX - (halfX - FRAME_MARGIN),
    maxX: whole.minX + (halfX - FRAME_MARGIN),
    minY: whole.maxY - (halfY - FRAME_MARGIN),
    maxY: whole.minY + (halfY - FRAME_MARGIN),
  };
  const nearest = { x: Math.min(Math.max(target.x, area.minX), area.maxX), y: Math.min(Math.max(target.y, area.minY), area.maxY) };
  // Lo demás que puede asomar con el centro en esa área. Por eje, los centros con que queda dentro de la ventana (`inside`) o fuera.
  const others = pieces
    .filter(({ bounds: b }) => b.maxX > area.minX - halfX && b.minX < area.maxX + halfX && b.maxY > area.minY - halfY && b.minY < area.maxY + halfY)
    .filter((piece) => !shown.has(piece))
    .map(({ bounds: b }) => ({
      insideX: [b.maxX - halfX, b.minX + halfX] as const,
      outsideX: [b.minX - halfX, b.maxX + halfX] as const,
      insideY: [b.maxY - halfY, b.minY + halfY] as const,
      outsideY: [b.minY - halfY, b.maxY + halfY] as const,
    }));
  const uncut = (x: number, y: number): boolean =>
    others.every(
      (o) =>
        (x >= o.insideX[0] && x <= o.insideX[1] && y >= o.insideY[0] && y <= o.insideY[1]) ||
        x <= o.outsideX[0] ||
        x >= o.outsideX[1] ||
        y <= o.outsideY[0] ||
        y >= o.outsideY[1],
    );
  // Esos límites parten el área en cajas; el punto más cercano de cada caja tiene por coordenadas la de `target` o un límite.
  const xs = [nearest.x, area.minX, area.maxX, ...others.flatMap((o) => [...o.insideX, ...o.outsideX])].filter((x) => x >= area.minX && x <= area.maxX);
  const ys = [nearest.y, area.minY, area.maxY, ...others.flatMap((o) => [...o.insideY, ...o.outsideY])].filter((y) => y >= area.minY && y <= area.maxY);
  let best: { x: number; y: number } | null = null;
  let bestDistance = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      const away = Math.hypot(x - target.x, y - target.y);
      if (away < bestDistance && uncut(x, y)) {
        best = { x, y };
        bestDistance = away;
      }
    }
  }
  return best ?? nearest;
}

/**
 * El encuadre de `from` llevado al nivel `wanted` desde fuera (la leyenda, la rueda, el teclado): el centro se conserva
 * (en proporción a la escala) y la ventana nunca queda vacía; si en ese nivel caben todos los Ápices en la ventana pero el centro
 * conservado deja alguno fuera o recortado, se encuadra todo centrado, como `frameMap`. Con `anchorId` (el Ápice elegido) y a la vista en ese nivel,
 * el centro va a él. Si el centro conservado no deja ninguna zona o grupo con ubicación dentro de la ventana, va al más cercano
 * a ese centro («Sin ubicación» no basta: su lugar en el lienzo no es geográfico, va al sur de todo); sin nada con ubicación,
 * al contenido más cercano. Desde ahí el centro se mueve lo mínimo para que nada quede recortado por el borde (`unclipped`).
 * `farScale` es la escala del nivel más lejano cuando hubo que alejarlo para que cupiera todo; `radius`, el R de la escala
 * local (`layoutMap`).
 */
export function frameAtLevel(
  apices: readonly MapApice[],
  from: MapFrame,
  wanted: MapLevel,
  viewport: MapViewport,
  anchorId: string | null = null,
  farScale?: number,
  radius: number = MAP_CELL.radius,
): MapFrame {
  if (from.level === wanted) return from;
  const layout = layoutMap(apices, wanted, wanted === 2 ? farScale : undefined, radius);
  const { scale } = layout;
  const kept: MapFrame = { level: wanted, scale, x: (from.x * scale) / from.scale, y: (from.y * scale) / from.scale };
  if (anchorId !== null) {
    const anchor = placeOfId(layout, anchorId);
    if (anchor !== null) return { ...kept, x: anchor.x, y: anchor.y };
  }
  const pieces = framePieces(layout);
  if (pieces.length === 0) return kept;
  // Si todo cabe en la ventana en ese nivel (como en el encuadre inicial, `frameMap`), se encuadra entero y centrado: así ningún
  // grupo ni terreno queda recortado por el borde de la ventana, que acaba donde empieza la leyenda del pie, aunque el centro
  // conservado lo dejara medio fuera (p. ej. al alejar desde el nivel cercano de «Conectar»).
  if (layout.bounds !== null && fitsIn(layout.bounds, viewport, FRAME_MARGIN) && !showsAll(layout.bounds, kept, viewport)) {
    return centered(layout, layout.bounds);
  }
  const located = pieces.filter((piece) => !piece.unlocated);
  const guides = located.length > 0 ? located : pieces;
  let target = { x: kept.x, y: kept.y };
  if (!guides.some((piece) => inView(piece, kept, viewport))) {
    let nearest = guides[0]!;
    for (const piece of guides) if (Math.hypot(piece.x - kept.x, piece.y - kept.y) < Math.hypot(nearest.x - kept.x, nearest.y - kept.y)) nearest = piece;
    target = { x: nearest.x, y: nearest.y };
  }
  return { ...kept, ...unclipped(pieces, target, viewport) };
}

/** Lo que ocupan los Ápices pedidos en un nivel: sus celdas, el anillo de la zona si uno va en el «+N», o sus grupos. `null` si ninguno está. */
function boundsOfIds(layout: MapLayout, wanted: ReadonlySet<string>): MapBounds | null {
  let bounds = EMPTY_BOUNDS;
  for (const block of layout.blocks) {
    let hidden = false;
    for (const id of block.ids) {
      if (!wanted.has(id)) continue;
      const spot = block.spots.find((candidate) => candidate.id === id);
      if (spot) bounds = growPoints(bounds, spot.points);
      else hidden = true;
    }
    // Un Ápice que va en el «+N» no tiene celda propia: se toma toda la zona, hasta su anillo.
    if (hidden) bounds = grow(bounds, block.x - block.ring, block.y - block.ring, block.x + block.ring, block.y + block.ring);
  }
  for (const spot of layout.terrain?.spots ?? []) if (wanted.has(spot.id)) bounds = growPoints(bounds, spot.points);
  for (const group of layout.groups) if (group.ids.some((id) => wanted.has(id))) bounds = growPoints(bounds, group.points);
  return orNull(bounds);
}

/**
 * Encuadre del nivel más cercano en que caben los Ápices `ids` (RF-4 (024) · 4.1, D-T5 (024)): a diferencia de `frameOn`,
 * que siempre acerca al nivel cercano, aquí se prefiere el primero en que todos caben, centrado en ellos. Si no caben ni
 * en el más lejano, ese nivel se aleja como en `frameMap`. Con `drawn`, entre los niveles en que caben se prefiere el
 * primero en que la Acción Común se dibuja; si en ninguno, el primero en que caben. Los ids que no están en `apices` se
 * ignoran; si no queda ninguno, devuelve el encuadre inicial (RF-7 (021) · 7.4).
 * Con `reservedBottom` (D-12 (024)), el borde de abajo de la ventana está ocupado por la tarjeta del recorrido: el ajuste se
 * mide con el área libre y el centro baja la mitad de lo reservado, de modo que los Ápices quedan en medio del área libre.
 * Con 0, que es lo normal, no cambia nada. `radius` es el R de la escala local (`layoutMap`).
 */
export function frameFit(
  apices: readonly MapApice[],
  ids: readonly string[],
  viewport: MapViewport,
  margin: number = FRAME_MARGIN,
  drawn?: (layout: MapLayout) => boolean,
  reservedBottom: number = 0,
  radius: number = MAP_CELL.radius,
): MapFrame {
  const known = new Set(apices.map((apice) => apice.id));
  const wanted = new Set(ids.filter((id) => known.has(id)));
  if (wanted.size === 0) return frameMap(apices, viewport, margin, radius);
  const reserved = Math.max(0, reservedBottom);
  const free: MapViewport = { width: viewport.width, height: Math.max(1, viewport.height - reserved) };
  const lowered = (frame: MapFrame): MapFrame => (reserved === 0 ? frame : { ...frame, y: frame.y + reserved / 2 });
  const seen: { first: MapFrame | null; apart: MapFrame | null } = { first: null, apart: null };
  const consider = (layout: MapLayout): MapFrame | null => {
    const bounds = boundsOfIds(layout, wanted);
    if (bounds === null) return null;
    if (!fitsIn(bounds, free, margin)) {
      // No caben, pero en este nivel sus paradas son distintas y la ruta se dibuja: se guarda por si ningún nivel cercano cumple
      // ambas cosas. El centro va a la celda más cercana al medio, para no quedar en un vacío entre ellas.
      if (seen.apart === null && drawn !== undefined && drawn(layout)) {
        const middle = centered(layout, bounds);
        let nearest: { x: number; y: number } | null = null;
        for (const id of wanted) {
          const place = placeOfId(layout, id);
          if (place !== null && (nearest === null || Math.hypot(place.x - middle.x, place.y - middle.y) < Math.hypot(nearest.x - middle.x, nearest.y - middle.y))) nearest = place;
        }
        seen.apart = lowered({ ...middle, ...(nearest ?? {}) });
      }
      return null;
    }
    const frame = lowered(centered(layout, bounds));
    seen.first ??= frame;
    return drawn === undefined || drawn(layout) ? frame : null;
  };
  let layout = layoutMap(apices, 0, undefined, radius);
  for (const level of [0, 1, 2] as const) {
    if (level !== 0) layout = layoutMap(apices, level, undefined, radius);
    const frame = consider(layout);
    if (frame !== null) return frame;
  }
  // Sin un nivel donde quepan y se dibuje: si caben en alguno (sin dibujarse), el más cercano donde se dibuja, aunque no quepa, gana.
  if (seen.first !== null) return seen.apart ?? seen.first;
  let { scale } = layout;
  for (let step = 0; step < MAX_FAR_STEPS; step += 1) {
    scale *= 0.8;
    layout = layoutMap(apices, 2, scale, radius);
    const bounds = boundsOfIds(layout, wanted);
    if (bounds !== null && fitsIn(bounds, free, margin)) break;
  }
  return lowered(centered(layout, boundsOfIds(layout, wanted) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 }));
}

const DIRECTIONS: Record<string, readonly [x: number, y: number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

/**
 * El lugar más cercano en la dirección de la flecha, o `null` (RF-8 (021) · 8.4). Primero busca dentro del cono de 45
 * grados a cada lado; si ahí no hay nadie, toma al que menos se desvía de los que quedan hacia ese lado, para que
 * ninguna celda se quede sin camino.
 */
export function mapNeighbor(places: readonly MapPlace[], id: string, key: string): string | null {
  const direction = DIRECTIONS[key];
  const from = places.find((place) => place.id === id);
  if (!direction || !from) return null;
  let inCone: { id: string; cost: number } | null = null;
  let aside: { id: string; cost: number } | null = null;
  for (const place of places) {
    if (place.id === id) continue;
    const dx = place.x - from.x;
    const dy = place.y - from.y;
    const forward = dx * direction[0] + dy * direction[1];
    if (forward <= 0) continue;
    const drift = Math.abs(dx * direction[1] - dy * direction[0]);
    const cost = forward + 2 * drift;
    if (drift <= forward) {
      if (inCone === null || cost < inCone.cost) inCone = { id: place.id, cost };
    } else if (aside === null || cost < aside.cost) aside = { id: place.id, cost };
  }
  return (inCone ?? aside)?.id ?? null;
}

/** Largo máximo de la barra de la escala, en píxeles. */
const SCALE_BAR_MAX = 120;

/** Escala del mapa: la distancia redonda más larga (1, 2 o 5 por una potencia de diez) que cabe en la barra (RF-4 (021) · 4.3). */
export function scaleBar(scale: number, maxPx: number = SCALE_BAR_MAX): { meters: number; px: number; label: string } {
  let meters = 1;
  for (let magnitude = 1; magnitude <= 1e7; magnitude *= 10) {
    for (const step of [1, 2, 5]) {
      const candidate = step * magnitude;
      if ((candidate / 1000) * scale <= maxPx) meters = candidate;
    }
  }
  return { meters, px: (meters / 1000) * scale, label: meters >= 1000 ? `${meters / 1000} km` : `${meters} m` };
}
