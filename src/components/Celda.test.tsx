import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MAP_CELL } from '../../shared/domain/identity';
import { Celda, CeldaSuperficie, DiscoMas, DiscoSuperficie, escalaPatron } from './Celda';

describe('Celda', () => {
  it('E3 · Celda: la celda es un disco: el alto es el ancho y dibuja un círculo, no un polígono', () => {
    const { container } = render(<Celda ancho={100} relleno="var(--text)" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('100');
    expect(svg.getAttribute('height')).toBe('100');
    expect(container.querySelector('polygon')).toBeNull();
    const circle = container.querySelector('circle')!;
    expect(circle.getAttribute('r')).toBe('50');
    expect(circle.getAttribute('cx')).toBe('50');
    expect(circle.getAttribute('cy')).toBe('50');
  });

  it('E3 · Celda: con contorno, el círculo se mete media línea para no salirse del lienzo', () => {
    const { container } = render(<Celda ancho={100} contorno="var(--text)" grosor={4} />);
    expect(container.querySelector('circle')!.getAttribute('r')).toBe('48');
    expect(container.querySelector('span.celda')!.getAttribute('style')).toContain('block-size: 100px');
  });

  it('E3 · Celda: es decorativa, mide lo que dice, lleva dentro a sus hijos y la clase de la forma va en el círculo', () => {
    const { container } = render(
      <Celda ancho={40} relleno="var(--text)" contorno="var(--background)" grosor={2} formaClassName="mi-forma">
        <span>7</span>
      </Celda>,
    );
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('width')).toBe('40');
    const circle = container.querySelector('circle')!;
    expect(circle.getAttribute('style')).toContain('stroke-width: 2');
    // Los colores van como variables (QA redonda 1 · 2): un `stroke` o `fill` en línea vencería a los colores forzados.
    expect(circle.style.getPropertyValue('--celda-contorno')).toBe('var(--background)');
    expect(circle.style.getPropertyValue('--celda-relleno')).toBe('var(--text)');
    expect(circle.getAttribute('style')).not.toMatch(/(^|;\s*)(stroke|fill):/);
    expect(circle.classList.contains('mi-forma')).toBe(true);
    expect(container.querySelector('.celda__dentro')!.textContent).toBe('7');
  });

  it('E3 · Celda: la escala del patrón sigue la proporción del mapa', () => {
    expect(escalaPatron(280)).toBeCloseTo(1.3, 1);
    expect(escalaPatron(44)).toBeCloseTo(0.2, 1);
  });

  it('E3 · Celda: la celda con superficie recorta las franjas a un círculo y tiene su contorno redondo', () => {
    const { container } = render(<CeldaSuperficie axes={['agua', 'cobijo']} status="prototipo" ancho={80} label="Ápice, agua y cobijo" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Ápice, agua y cobijo');
    expect(svg.getAttribute('width')).toBe('80');
    expect(svg.getAttribute('height')).toBe('80');
    expect(container.querySelector('polygon')).toBeNull();
    const clip = container.querySelector('clipPath circle')!;
    expect(clip.getAttribute('r')).toBe('40.0');
    expect(container.querySelector('g[clip-path]')).not.toBeNull();
    // contorno de 2 px centrado media línea hacia dentro: r − 1
    const contorno = container.querySelector('circle.celda__contorno')!;
    expect(contorno.getAttribute('r')).toBe('39.0');
    expect(contorno.getAttribute('style')).toContain('stroke-width: 2');
  });

  it('E3 · Celda: sin nombre, la celda con superficie es decorativa', () => {
    const { container } = render(<CeldaSuperficie axes={['agua']} status="idea" ancho={44} />);
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('svg')!.getAttribute('role')).toBeNull();
  });
});

describe('DiscoSuperficie', () => {
  const render1 = (props: Partial<React.ComponentProps<typeof DiscoSuperficie>> = {}) =>
    render(
      <svg>
        <DiscoSuperficie axes={['agua']} status="en marcha" cx={100} cy={60} r={36.8} {...props} />
      </svg>,
    );

  it('E3 · Celda: el recorte es un círculo en el centro y el radio dados, con un id propio por disco', () => {
    const { container } = render(
      <svg>
        <DiscoSuperficie axes={['agua']} status="idea" cx={100} cy={60} r={36.8} />
        <DiscoSuperficie axes={['energía']} status="idea" cx={200} cy={60} r={36.8} />
      </svg>,
    );
    const clips = [...container.querySelectorAll('clipPath')];
    expect(clips).toHaveLength(2);
    expect(clips[0]!.id).not.toBe(clips[1]!.id);
    const circle = clips[0]!.querySelector('circle')!;
    expect(circle.getAttribute('cx')).toBe('100.0');
    expect(circle.getAttribute('cy')).toBe('60.0');
    expect(circle.getAttribute('r')).toBe('36.8');
    expect(container.querySelector('g[clip-path]')!.getAttribute('clip-path')).toBe(`url(#${clips[0]!.id})`);
  });

  it('E3 · Celda: el contorno es un círculo de radio r − grosor/2 y el grosor se puede cambiar', () => {
    expect(render1().container.querySelector('circle.celda__contorno')!.getAttribute('r')).toBe('35.8');
    const g4 = render1({ grosor: 4 }).container.querySelector('circle.celda__contorno')!;
    expect(g4.getAttribute('r')).toBe('34.8');
    expect(g4.getAttribute('style')).toContain('stroke-width: 4');
    expect(render1({ grosor: 0 }).container.querySelector('circle.celda__contorno')).toBeNull();
  });

  it('E3 · Celda: las franjas ocupan el cuadrado del disco, una por eje', () => {
    const { container } = render1({ axes: ['agua', 'cobijo'] });
    const franjas = [...container.querySelectorAll('svg.superficie__franja')];
    expect(franjas).toHaveLength(2);
    expect(franjas[0]!.getAttribute('x')).toBe(String(100 - 36.8));
    expect(franjas[0]!.getAttribute('y')).toBe(String(60 - 36.8));
    expect(Number(franjas[0]!.getAttribute('width'))).toBeCloseTo(36.8, 6);
    expect(Number(franjas[0]!.getAttribute('height'))).toBeCloseTo(73.6, 6);
  });

  it('E3 · Celda: el eco arranca en el ancla (0,3, 0,3): el viewBox empieza en −0,3 del ancho y el alto del patrón', () => {
    const r = 40;
    const { container } = render(
      <svg>
        <DiscoSuperficie axes={['agua']} status="en marcha" cx={50} cy={50} r={r} />
      </svg>,
    );
    const franja = container.querySelector('svg.superficie__franja')!;
    expect(franja.parentElement!.getAttribute('data-rule')).toBe('eco');
    const [minX, minY, vw, vh] = franja.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    const escala = escalaPatron((2 * r) / MAP_CELL.disc);
    expect(MAP_CELL.echoAnchor).toEqual([0.3, 0.3]);
    expect(vw).toBeCloseTo((2 * r) / escala, 0);
    expect(minX).toBeCloseTo(-0.3 * vw, 0);
    expect(minY).toBeCloseTo(-0.3 * vh, 0);
  });

  it('E3 · Celda: apagado lo marca con su clase y la regla se puede forzar', () => {
    const { container } = render1({ apagado: true, rule: 'tresbolillo' });
    expect(container.querySelector('g.celda__disco--apagado')).not.toBeNull();
    expect(container.querySelector('.superficie__franjas')!.getAttribute('data-rule')).toBe('tresbolillo');
    expect(render1().container.querySelector('g.celda__disco--apagado')).toBeNull();
  });
});

describe('DiscoMas', () => {
  it('E3 · Celda: el «+N» es un disco de papel con el texto centrado, sin polígonos', () => {
    const { container } = render(
      <svg>
        <DiscoMas cx={50} cy={40} r={30} texto="+3" tam={14} />
      </svg>,
    );
    const disco = container.querySelector('circle.celda__mas-disco')!;
    expect(disco.getAttribute('r')).toBe('29.0');
    expect(disco.getAttribute('cx')).toBe('50.0');
    const texto = container.querySelector('text.celda__mas-texto')!;
    expect(texto.textContent).toBe('+3');
    expect(texto.getAttribute('text-anchor')).toBe('middle');
    expect(texto.getAttribute('font-size')).toBe('14');
    expect(container.querySelector('polygon')).toBeNull();
  });

  it('Sin spec (QA de Agy del 29-11-2026): ningún círculo recibe un radio negativo, ni con un disco de 0 px', () => {
    const { container } = render(
      <svg>
        <DiscoMas cx={0} cy={0} r={0} texto="+2" />
        <DiscoSuperficie axes={['agua']} status="idea" cx={0} cy={0} r={0.5} grosor={4} />
      </svg>,
    );
    const radios = [...container.querySelectorAll('circle')].map((c) => Number(c.getAttribute('r')));
    expect(radios.length).toBeGreaterThan(0);
    expect(radios.every((r) => r >= 0)).toBe(true);
  });
});
