// Pruebas de los rótulos de zona de la forma redonda (sistema «APICCA · Mapa» v2, 25-11-2026; RF-4 (021) · 4.3,
// D-T17 (021)): qué dicen, dónde van (`mejorLugar` de la referencia), cuándo se omiten y cuáles se dibujan con la zona
// marcada.
import { describe, expect, it } from 'vitest';
import { layoutMap, type MapApice, type MapBlock, type MapLayout } from './hexmap';
import { MAP_CELL } from './identity/tokens';
import {
  ZONE_LABEL_HEIGHT,
  ZONE_LABELS_MIN_RADIUS,
  placeZoneLabels,
  zoneLabelWidth,
  zoneLabelsToDraw,
  zoneText,
  type LabelDisc,
  type ZoneLabel,
} from './mapLabels';
import type { LabelRect } from './mapPaths';

const CENTRO = { cell: '8766e092affffff', lat: 4.597156, lng: -74.08474 };
const VECINA = { cell: '8766e0905ffffff', lat: 4.61069, lng: -74.103401 };
const SUBA = { cell: '8766e4281ffffff', lat: 4.74316, lng: -74.091715 };

type Zone = typeof CENTRO;
const at = (id: string, zone: Zone): MapApice => ({ id, location: { lat: zone.lat, lng: zone.lng, precision: 'approximate', zone } });
const crowd = (count: number, zone: Zone, prefix: string): MapApice[] => Array.from({ length: count }, (_, index) => at(`${prefix}-${index}`, zone));

/** Los discos de los Ápices y de los «+N» de un layout. */
const discsOf = (layout: MapLayout): LabelDisc[] =>
  layout.blocks.flatMap((block) => [...block.spots, ...(block.moreCell === null ? [] : [block.moreCell])]).map((cell) => ({ x: cell.x, y: cell.y, r: cell.disc }));
/** Una ventana enorme alrededor de todo. */
const EVERYWHERE: LabelRect = { left: -1e5, top: -1e5, right: 1e5, bottom: 1e5 };
const overlap = (a: ZoneLabel, b: ZoneLabel): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('mapLabels · zoneText', () => {
  it('nombra la zona por su código, en mayúsculas, y cuenta sus Ápices', () => {
    const [block] = layoutMap([at('a', CENTRO)], 0).blocks;
    expect(zoneText(block!)).toBe(`Zona ${block!.code.toUpperCase()} · 1 Ápice`);
    expect(zoneText({ code: '092a', ids: ['a', 'b', 'c'] })).toBe('Zona 092A · 3 Ápices');
  });

  it('el ancho crece con el texto: 14 px por 0,52 por carácter, más 6 de aire', () => {
    expect(zoneLabelWidth('Zona 092A · 1 Ápice')).toBeCloseTo(19 * 14 * 0.52 + 6, 9);
    expect(zoneLabelWidth('Zona 092A · 12 Ápices')).toBeGreaterThan(zoneLabelWidth('Zona 092A · 1 Ápice'));
  });
});

describe('mapLabels · placeZoneLabels', () => {
  const single = layoutMap(crowd(3, CENTRO, 'c'), 0);
  const block = single.blocks[0]!;

  it('sin nada alrededor, el rótulo va encima del anillo, centrado, con el texto a 3 y 14 px de su esquina', () => {
    const label = placeZoneLabels({ blocks: single.blocks, radius: single.radius, discs: discsOf(single), view: EVERYWHERE }).get(block.key)!;
    const w = zoneLabelWidth(zoneText(block));
    expect(label).toMatchObject({ key: block.key, text: zoneText(block), w, h: ZONE_LABEL_HEIGHT, shown: true });
    expect(label.x).toBeCloseTo(block.x - w / 2, 9);
    expect(label.y).toBeCloseTo(block.y - block.ring - 22, 9);
    expect(label.textX).toBeCloseTo(label.x + 3, 9);
    expect(label.textY).toBeCloseTo(label.y + 14, 9);
    expect(label.score).toBeCloseTo(0, 9);
  });

  it('si la leyenda o un control tapa el lugar de encima, busca otro que no pise', () => {
    const top = block.y - block.ring - 22;
    const blocked: LabelRect[] = [{ left: block.x - 200, right: block.x + 200, top: top - 2, bottom: top + ZONE_LABEL_HEIGHT + 2 }];
    const label = placeZoneLabels({ blocks: single.blocks, radius: single.radius, discs: discsOf(single), blocked, view: EVERYWHERE }).get(block.key)!;
    expect(label.y).not.toBeCloseTo(top, 3);
    expect(label.score).toBeLessThan(3);
    expect(label.shown).toBe(true);
  });

  it('no se sale de la ventana si tiene otro lugar: con el borde de arriba justo encima del anillo, baja', () => {
    const view: LabelRect = { left: -1e5, right: 1e5, top: block.y - block.ring - 5, bottom: 1e5 };
    const label = placeZoneLabels({ blocks: single.blocks, radius: single.radius, discs: discsOf(single), view }).get(block.key)!;
    expect(label.y).toBeGreaterThanOrEqual(view.top);
    expect(label.score).toBeLessThan(100);
  });

  it('dos zonas vecinas: sus rótulos no se encima y ninguno pisa un disco', () => {
    const layout = layoutMap([...crowd(7, CENTRO, 'c'), ...crowd(7, VECINA, 'v'), at('s', SUBA)], 0);
    const discs = discsOf(layout);
    const labels = [...placeZoneLabels({ blocks: layout.blocks, radius: layout.radius, discs, view: EVERYWHERE }).values()];
    expect(labels).toHaveLength(3);
    for (const label of labels) {
      expect(label.shown, label.text).toBe(true);
      expect(Math.floor(label.score), label.text).toBe(0);
    }
    labels.forEach((label, index) => {
      for (const other of labels.slice(index + 1)) expect(overlap(label, other)).toBe(false);
    });
  });

  it('Propuesta del asistente: un rótulo que pisa demasiado (puntaje de 3 o más) no se dibuja solo', () => {
    // Todo el lienzo tapado: cada lugar pisa la leyenda.
    const blocked: LabelRect[] = [{ left: -1e4, right: 1e4, top: -1e4, bottom: 1e4 }];
    const label = placeZoneLabels({ blocks: single.blocks, radius: single.radius, discs: [], blocked, view: EVERYWHERE }).get(block.key)!;
    expect(label.score).toBeGreaterThanOrEqual(3);
    expect(label.shown).toBe(false);
  });

  it(`con R menor que ${ZONE_LABELS_MIN_RADIUS} (el teléfono) ningún rótulo se ve solo`, () => {
    const phone = layoutMap([...crowd(3, CENTRO, 'c'), at('v', VECINA)], 0, undefined, MAP_CELL.radiusPhone);
    const labels = placeZoneLabels({ blocks: phone.blocks, radius: phone.radius, discs: discsOf(phone), view: EVERYWHERE });
    expect(labels.size).toBe(2);
    for (const label of labels.values()) expect(label.shown).toBe(false);
  });

  it('un rótulo que cae dentro del anillo de otra zona más que en el suyo suma 2', () => {
    const blocks = single.blocks;
    // Una zona falsa, justo encima, cuyo anillo cubre el lugar de encima del rótulo.
    const above: MapBlock = { ...block, key: 'otra', y: block.y - block.ring - 40, ids: ['x'] };
    const label = placeZoneLabels({ blocks: [...blocks, above], radius: single.radius, discs: [], view: EVERYWHERE }).get(block.key)!;
    expect(label.y).not.toBeCloseTo(block.y - block.ring - 22, 3);
  });

  it('el resultado es estable: las mismas entradas dan los mismos lugares', () => {
    const input = { blocks: single.blocks, radius: single.radius, discs: discsOf(single), view: EVERYWHERE };
    expect(placeZoneLabels(input)).toEqual(placeZoneLabels(input));
  });
});

describe('mapLabels · zoneLabelsToDraw', () => {
  const label = (key: string, x: number, shown = true): ZoneLabel => ({ key, text: key, x, y: 0, w: 100, h: 18, textX: x + 3, textY: 14, score: 0, shown });
  const labels = new Map<string, ZoneLabel>([
    ['a', label('a', 0)],
    ['b', label('b', 50)],
    ['c', label('c', 300)],
    ['d', label('d', 600, false)],
  ]);

  it('sin zona marcada dibuja los que se ven solos', () => {
    expect(zoneLabelsToDraw(labels, null).map((l) => l.key)).toEqual(['a', 'b', 'c']);
  });

  it('el de la zona marcada se dibuja siempre, al final, aunque no se viera solo', () => {
    expect(zoneLabelsToDraw(labels, 'd').map((l) => l.key)).toEqual(['a', 'b', 'c', 'd']);
    expect(zoneLabelsToDraw(labels, 'c').map((l) => l.key)).toEqual(['a', 'b', 'c']);
  });

  it('un rótulo que quedaría bajo el de la zona marcada se esconde mientras dure la marca', () => {
    expect(zoneLabelsToDraw(labels, 'a').map((l) => l.key)).toEqual(['c', 'a']);
  });

  it('un rótulo de zona no marcada que quedaría bajo el nombre de un Ápice a la vista se esconde; el de la marcada, no', () => {
    const name = { left: 320, right: 420, top: 4, bottom: 24 };
    expect(zoneLabelsToDraw(labels, null, [name]).map((l) => l.key)).toEqual(['a', 'b']);
    expect(zoneLabelsToDraw(labels, 'c', [name]).map((l) => l.key)).toEqual(['a', 'b', 'c']);
  });

  it('una zona marcada sin rótulo (otra clave) no cambia nada', () => {
    expect(zoneLabelsToDraw(labels, 'no-existe').map((l) => l.key)).toEqual(['a', 'b', 'c']);
  });
});
