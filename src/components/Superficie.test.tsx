// Sistema «APICCA · Mapa»: superficie de patrón, glifo, leyendas e íconos de interfaz.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AXES } from '../../shared/domain/apice';
import { axisIdentity, glyph } from '../../shared/domain/identity';
import { Glifo, Icono, LeyendaEjes, LeyendaEtapa } from './Glifo';
import { Superficie } from './Superficie';

describe('Superficie', () => {
  it('la regla dice la Etapa y el nombre accesible dice ejes y Etapa', () => {
    render(<Superficie axes={['agua', 'cobijo']} status="prototipo" width={120} height={60} />);
    const s = screen.getByRole('img', { name: 'agua y cobijo, Etapa Prototipo' });
    expect(s.dataset.rule).toBe('encaje');
    expect(s.classList.contains('superficie--contorno')).toBe(true);
  });

  it('un Ápice de dos ejes va en dos franjas, en el orden declarado', () => {
    const { container } = render(<Superficie axes={['energía', 'agua']} status="en marcha" width={120} height={60} decorative />);
    const stripes = [...container.querySelectorAll('.superficie__franja')];
    expect(stripes.map((el) => el.getAttribute('class'))).toEqual([
      'superficie__franja superficie--energia',
      'superficie__franja superficie--agua',
    ]);
    // el eco lleva anillos de trazo
    expect(container.querySelectorAll('.superficie__ecos')).toHaveLength(2);
  });

  it('decorativa no tiene nombre accesible', () => {
    const { container } = render(<Superficie axes={['agua']} width={40} height={20} decorative />);
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Glifo', () => {
  it.each(AXES)('el glifo de %s sobre su disco va a 0,25 del lado, como `ficha()` del sistema v2', (axis) => {
    const { container } = render(<Glifo axis={axis} />);
    const key = axisIdentity(axis).key;
    expect(container.querySelector('.glifo__forma')!.getAttribute('d')).toBe(glyph(key, 12, 12, 24 * 0.25).d);
  });

  it('el disco del eje es un círculo de radio size/2 − 1, centrado, en lugar de la losa cuadrada', () => {
    const { container } = render(<Glifo axis="agua" size={30} />);
    expect(container.querySelector('svg')!.classList.contains('glifo--disco')).toBe(true);
    expect(container.querySelector('rect')).toBeNull();
    const disco = container.querySelector('circle.glifo__disco')!;
    expect(disco.getAttribute('r')).toBe('14');
    expect(disco.getAttribute('cx')).toBe('15');
    expect(disco.getAttribute('cy')).toBe('15');
  });

  it('el glifo queda centrado en el disco: su caja es simétrica respecto del centro', () => {
    for (const axis of AXES) {
      const { container, unmount } = render(<Glifo axis={axis} size={40} />);
      const nums = container.querySelector('.glifo__forma')!.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2 === 1);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(20, 0);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(20, 0);
      unmount();
    }
  });

  it('suelto no lleva disco', () => {
    const { container } = render(<Glifo axis="agua" tile={false} />);
    expect(container.querySelector('.glifo__disco')).toBeNull();
    expect(container.querySelector('svg')!.classList.contains('glifo--disco')).toBe(false);
  });
});

describe('leyendas e íconos', () => {
  it('la leyenda de Etapa muestra las tres Etapas con su regla', () => {
    render(<LeyendaEtapa showRule />);
    const items = screen.getByRole('list', { name: 'Etapas' }).querySelectorAll('li');
    expect([...items].map((li) => li.textContent)).toEqual(['Ideatresbolillo', 'Prototipoencaje', 'En marchaeco']);
  });

  it('la leyenda de ejes lleva los cinco ejes', () => {
    render(<LeyendaEjes />);
    expect(screen.getByRole('list', { name: 'Ejes' }).querySelectorAll('li')).toHaveLength(5);
  });

  it('un ícono con etiqueta tiene nombre accesible', () => {
    render(<Icono name="cerrar" label="Cerrar" />);
    expect(screen.getByRole('img', { name: 'Cerrar' })).toBeDefined();
  });
});
