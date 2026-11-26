// RF-6 (021) · 6.1, RF-4 (021) · 4.1, RF-2 (020) · 2.1 · Densidad del mapa redondo (sistema «APICCA · Mapa» v2, 25-11-2026), en
// Chromium real, con siete zonas vecinas de cinco a siete Ápices cada una (la zona de Bogotá y sus seis vecinas de
// resolución 7), a 1280 y a 360 px:
// - R mide lo que dice el sistema: 46 px en escritorio y 25,5 px en teléfono (el diámetro del disco es 1,6 R);
// - ningún par de discos se solapa, ni dentro de una zona ni entre zonas vecinas;
// - los rótulos de zona dibujados no se pisan entre sí (en teléfono solo se ve el de la zona marcada);
// - cada celda se puede tocar: su área de toque (el hexágono H3 invisible) mide 44 px o más de alto, también a 360 px.
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { cellToLatLng, gridDisk } from 'h3-js';
import '../../src/styles/tokens.css';
import '../../src/styles/fonts.css';
import '../../src/styles/base.css';
import '../../src/styles/blocks.css';
import '../../src/styles/piezas.css';
import type { Axis } from '../../shared/domain/apice';
import { MAP_CELL } from '../../shared/domain/identity/tokens';
import type { ListedApice } from '../../src/data/apices';
import { GameMap } from '../../src/map/GameMap';

/** La zona de Bogotá (resolución 7, D-6 (021)) y sus seis vecinas: siete zonas que se tocan. */
const CENTER = '8766e092affffff';
const ZONES = gridDisk(CENTER, 1);
/** Cuántos Ápices lleva cada zona: de cinco a siete (la zona entera tiene siete celdas). */
const COUNTS = [7, 5, 6, 7, 5, 6, 7];
const AXES: readonly Axis[] = ['agua', 'alimento', 'cobijo', 'energía', 'comunicación'];

const items = (): ListedApice[] =>
  ZONES.flatMap((cell, zoneIndex) => {
    const [lat, lng] = cellToLatLng(cell) as [number, number];
    return Array.from({ length: COUNTS[zoneIndex]! }, (_, n): ListedApice => {
      const id = `z${zoneIndex}n${n}`;
      return {
        id,
        name: `Ápice ${zoneIndex}-${n}`,
        description: `${id}: ápice de prueba.`,
        axes: [AXES[(zoneIndex + n) % AXES.length]!],
        status: 'idea',
        updatedAt: { seconds: 1_790_000_000 - zoneIndex * 10 - n, nanoseconds: 0 },
        needs: '',
        location: { lat, lng, precision: 'approximate', zone: { cell, lat, lng } },
      };
    });
  });

let host: HTMLDivElement | undefined;
let root: Root | undefined;

async function actNow(run: () => void | Promise<void>) {
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => {
      await run();
    });
  } finally {
    scope.IS_REACT_ACT_ENVIRONMENT = false;
  }
}

async function waitFor<T>(find: () => T | null | undefined | false, timeoutMs = 10_000): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const found = find();
    if (found !== null && found !== undefined && found !== false) return found;
    if (Date.now() > until) throw new Error('waitFor: se agotó la espera.');
    await new Promise((done) => setTimeout(done, 50));
  }
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Lleva el puntero a una esquina fuera del mapa: el cursor quieto de una prueba anterior no debe quedar sobre una celda
 * cuando el encuadre cambia, porque marcaría su zona (como en `map.browser.test.tsx`).
 */
async function parkPointer() {
  const spot = document.createElement('div');
  spot.style.cssText = 'position:fixed;inset-block-end:0;inset-inline-end:0;width:40px;height:40px';
  document.body.append(spot);
  await userEvent.hover(spot);
  spot.remove();
}

/** Monta el mapa con los Ápices de la prueba, en el nivel más cercano, y espera a que se quede quieto. */
async function mount(width: number): Promise<HTMLElement> {
  await page.viewport(width, 900);
  await parkPointer();
  host = document.createElement('div');
  host.style.width = `${width}px`;
  document.body.append(host);
  const created = createRoot(host);
  root = created;
  await actNow(() =>
    created.render(
      <>
        <button type="button">antes del mapa</button>
        <GameMap items={items()} selectedId={null} onSelect={() => {}} />
      </>,
    ),
  );
  const map = await waitFor(() => host!.querySelector<HTMLElement>('section[aria-label="Mapa de ápices"]'));
  // Con tantas zonas puede abrir alejado; la prueba mide las celdas del nivel cercano (donde se pulsan).
  if (map.dataset['level'] !== '0') {
    host.querySelector('button')!.focus();
    await userEvent.tab();
    for (let step = 0; step < 2 && map.dataset['level'] !== '0'; step += 1) {
      await userEvent.keyboard('+');
      await pause(100);
    }
    (document.activeElement as HTMLElement | null)?.blur();
  }
  await waitFor(() => map.dataset['level'] === '0');
  await pause(50);
  await waitFor(() => document.getAnimations().length === 0);
  return map;
}

afterEach(async () => {
  const mounted = root;
  if (mounted !== undefined) await actNow(() => mounted.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  await page.viewport(1280, 800);
});

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const boxOf = (element: Element): Box => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
};
const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe.each([
  { width: 1280, radius: MAP_CELL.radius },
  { width: 360, radius: MAP_CELL.radiusPhone },
])('mapa denso a $width px', ({ width, radius }) => {
  it('RF-6 (021) · 6.1: cada celda es un disco de 1,6 R, con R de 46 px en escritorio y de 25,5 px en teléfono', async () => {
    const map = await mount(width);
    const discs = [...map.querySelectorAll<SVGCircleElement>('button.game-map__apice circle.game-map__disc')];
    expect(discs).toHaveLength(COUNTS.reduce((sum, count) => sum + count, 0));
    for (const disc of discs) {
      const box = disc.getBoundingClientRect();
      // El círculo de contorno se dibuja 1 px por dentro del disco (r = 0,8 R − 1): el diámetro del disco es su ancho + 2.
      const measured = (box.width + 2) / 1.6;
      expect(measured, disc.closest('button')!.getAttribute('aria-label') ?? '').toBeGreaterThan(radius - 0.6);
      expect(measured).toBeLessThan(radius + 0.6);
      expect(Math.abs(box.width - box.height)).toBeLessThan(0.5);
    }
  });

  it('RF-6 (021) · 6.1: ningún par de discos se solapa, dentro de una zona ni entre zonas vecinas', async () => {
    const map = await mount(width);
    const discs = [...map.querySelectorAll<SVGCircleElement>('button.game-map__apice circle.game-map__disc')].map((disc) => {
      const box = disc.getBoundingClientRect();
      return {
        name: disc.closest('button')!.getAttribute('aria-label') ?? '',
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        r: box.width / 2,
      };
    });
    expect(discs.length).toBeGreaterThan(30);
    for (let i = 0; i < discs.length; i += 1) {
      for (let j = i + 1; j < discs.length; j += 1) {
        const a = discs[i]!;
        const b = discs[j]!;
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        expect(gap, `${a.name} con ${b.name}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('RF-4 (021) · 4.1, RF-6 (021) · 6.1: los rótulos de zona dibujados no se pisan entre sí (en teléfono solo se ve el de la zona marcada)', async () => {
    const map = await mount(width);
    const drawn = () => [...map.querySelectorAll<SVGTextElement>('text.game-map__zone-label')];
    const apart = (labels: readonly SVGTextElement[]) => {
      const boxes = labels.map((label) => ({ text: label.textContent ?? '', box: boxOf(label) }));
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) expect(overlap(boxes[i]!.box, boxes[j]!.box), `${boxes[i]!.text} con ${boxes[j]!.text}`).toBe(false);
      }
    };
    apart(drawn());
    if (width < 640) {
      // Con R < 40 nadie lo marca solo: ningún rótulo hasta apuntar o enfocar una celda.
      expect(drawn()).toHaveLength(0);
    } else {
      expect(drawn().length).toBeGreaterThan(0);
      for (const label of drawn()) expect(label.textContent).toMatch(/^Zona [0-9A-F]{4} · \d Ápices$/);
    }
    // Al enfocar una celda con el teclado, su zona queda marcada: su rótulo siempre se dibuja y sigue sin pisar a otro.
    host!.querySelector('button')!.focus();
    await userEvent.tab();
    await userEvent.tab();
    const focused = document.activeElement as HTMLElement;
    expect(focused.classList.contains('game-map__apice')).toBe(true);
    await waitFor(() => map.querySelector('text.game-map__zone-label[data-marked="true"]'));
    expect(map.querySelectorAll('text.game-map__zone-label[data-marked="true"]')).toHaveLength(1);
    if (width < 640) expect(drawn()).toHaveLength(1);
    apart(drawn());
  });

  it('RF-2 (020) · 2.1, RF-6 (021) · 6.1: cada celda mide 44 px o más de alto de área de toque, y su disco cabe en ella', async () => {
    const map = await mount(width);
    const buttons = [...map.querySelectorAll<HTMLButtonElement>('button.game-map__apice')];
    expect(buttons.length).toBeGreaterThan(30);
    for (const button of buttons) {
      const name = button.getAttribute('aria-label') ?? '';
      const hit = button.querySelector<SVGPolygonElement>('polygon.game-map__hit')!.getBoundingClientRect();
      expect(hit.height, name).toBeGreaterThanOrEqual(44);
      expect(hit.width, name).toBeGreaterThanOrEqual(44 - 0.5);
      expect(button.getBoundingClientRect().height, name).toBeGreaterThanOrEqual(44);
      const disc = button.querySelector<SVGCircleElement>('circle.game-map__disc')!.getBoundingClientRect();
      expect(disc.left, name).toBeGreaterThanOrEqual(hit.left - 0.5);
      expect(disc.right, name).toBeLessThanOrEqual(hit.right + 0.5);
      expect(disc.top, name).toBeGreaterThanOrEqual(hit.top - 0.5);
      expect(disc.bottom, name).toBeLessThanOrEqual(hit.bottom + 0.5);
    }
  });
});
