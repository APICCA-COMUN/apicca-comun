import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ARC_BENDS } from '../../shared/domain/mapArcs';
import { Llamada, llamadaArco, llamadaExtremos } from './Llamada';

describe('Llamada', () => {
  it('E3 · Celda: es un arco cuadrático de desde a hasta, con la comba menor del Arco', () => {
    const desde = { x: 0, y: 100 };
    const hasta = { x: 200, y: 20 };
    const arco = llamadaArco(desde, hasta)!;
    expect(arco.d).toMatch(/^M0 100Q/);
    expect(arco.k).toBe(ARC_BENDS[0]);
    const primera = arco.samples[0]!;
    const ultima = arco.samples[arco.samples.length - 1]!;
    expect(primera.x).toBeCloseTo(desde.x, 3);
    expect(primera.y).toBeCloseTo(desde.y, 3);
    expect(ultima.x).toBeCloseTo(hasta.x, 3);
    expect(ultima.y).toBeCloseTo(hasta.y, 3);
  });

  it('E3 · Celda: la comba va hacia arriba, hacia la derecha y hacia la izquierda', () => {
    for (const [desde, hasta] of [
      [{ x: 0, y: 50 }, { x: 200, y: 50 }],
      [{ x: 300, y: 50 }, { x: 100, y: 50 }],
    ] as const) {
      const arco = llamadaArco(desde, hasta)!;
      const medio = arco.samples[Math.floor(arco.samples.length / 2)]!;
      expect(medio.y).toBeLessThan(50 - 10);
    }
  });

  it('E3 · Celda: sin distancia horizontal no dibuja nada', () => {
    expect(llamadaArco({ x: 5, y: 0 }, { x: 5, y: 50 })).toBeNull();
    const { container } = render(<Llamada desde={{ x: 5, y: 0 }} hasta={{ x: 5, y: 50 }} />);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('E3 · Celda: el SVG es decorativo, no recibe puntero y termina en un solo disco de radio 4', () => {
    const { container } = render(<Llamada desde={{ x: 0, y: 60 }} hasta={{ x: 160, y: 0 }} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('class')).toContain('llamada');
    expect(container.querySelectorAll('circle.llamada__disco')).toHaveLength(1);
    expect(container.querySelector('circle.llamada__disco')!.getAttribute('r')).toBe('4');
    expect(container.querySelector('path.llamada__trazo')!.getAttribute('d')).toContain('Q');
    expect(container.querySelector('path.llamada__trazo')!.getAttribute('style')).toContain('1.5');
    expect(container.querySelector('path.llamada__halo')!.getAttribute('style')).toContain('4.5');
  });

  it('E3 · Celda · forma redonda: sale a r + 8 del centro del disco grande y llega a 0,72 · r del centro del disco del mapa, del lado de la columna', () => {
    const { desde, hasta } = llamadaExtremos({ x: 100, y: 300, r: 140 }, { x: 700, y: 300, r: 36.8 });
    expect(desde.x).toBeCloseTo(100 + 148, 6);
    expect(desde.y).toBeCloseTo(300, 6);
    expect(hasta.x).toBeCloseTo(700 - 0.72 * 36.8, 6);
    expect(hasta.y).toBeCloseTo(300, 6);
  });

  it('E3 · Celda · forma redonda: sigue la recta entre los centros, también en diagonal, y el extremo del mapa queda dentro de su disco', () => {
    const grande = { x: 100, y: 500, r: 140 };
    const mapa = { x: 400, y: 100, r: 36.8 };
    const { desde, hasta } = llamadaExtremos(grande, mapa);
    const d = Math.hypot(mapa.x - grande.x, mapa.y - grande.y);
    expect(Math.hypot(desde.x - grande.x, desde.y - grande.y)).toBeCloseTo(148, 6);
    expect(Math.hypot(hasta.x - mapa.x, hasta.y - mapa.y)).toBeCloseTo(0.72 * 36.8, 6);
    // los dos extremos están sobre la recta entre los centros (misma dirección)
    expect((desde.x - grande.x) / 148).toBeCloseTo((mapa.x - grande.x) / d, 6);
    expect((desde.y - grande.y) / 148).toBeCloseTo((mapa.y - grande.y) / d, 6);
    // del lado que mira a la columna: el extremo queda entre el centro del mapa y el disco grande
    expect(Math.hypot(hasta.x - grande.x, hasta.y - grande.y)).toBeLessThan(d);
  });

  it('E3 · Celda · forma redonda: con una Acción Común (r = 0) el extremo del mapa es el punto mismo, y sin dirección devuelve los centros', () => {
    expect(llamadaExtremos({ x: 0, y: 0, r: 10 }, { x: 100, y: 0, r: 0 }).hasta).toEqual({ x: 100, y: 0 });
    const igual = llamadaExtremos({ x: 5, y: 5, r: 10 }, { x: 5, y: 5, r: 20 });
    expect(igual.desde).toEqual({ x: 5, y: 5 });
    expect(igual.hasta).toEqual({ x: 5, y: 5 });
  });
});
