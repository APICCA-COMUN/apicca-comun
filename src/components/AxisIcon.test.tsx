import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AXES } from '../../shared/domain/apice';
import { axisIdentity, glyph } from '../../shared/domain/identity';
import { AXIS_LABEL, AxisBadge, AxisIcon } from './AxisIcon';

describe('AxisIcon y AxisBadge', () => {
  it.each(AXES)('RF-4 (002) · 4.2, 4.5: el ícono de %s, solo, lleva el nombre del eje como nombre accesible y su glifo a 0,25 del lado (el disco de `ficha()`)', (axis) => {
    render(<AxisIcon axis={axis} labelled />);
    const icon = screen.getByRole('img', { name: AXIS_LABEL[axis] });
    expect(icon.querySelector('path')!.getAttribute('d')).toBe(glyph(axisIdentity(axis).key, 12, 12, 24 * 0.25).d);
    expect(icon.classList.contains(`axis-icon--${axisIdentity(axis).key}`)).toBe(true);
  });

  it.each(AXES)('RF-4 (002) · 4.2, 4.5: la insignia de %s muestra el ícono decorativo y el nombre en minúscula al lado', (axis) => {
    const { container } = render(<AxisBadge axis={axis} />);
    const badge = container.querySelector('.axis-badge')!;
    // QA #19.1: en el texto corrido el eje va en minúscula, como en `LeyendaEjes`; el nombre accesible del glifo suelto sigue con mayúscula.
    expect(badge.textContent).toBe(axis);
    const svg = badge.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('RF-4 (002) · 4.5: cada eje tiene su propia forma, no solo su color', () => {
    const { container } = render(
      <>
        {AXES.map((axis) => (
          <AxisIcon key={axis} axis={axis} />
        ))}
      </>,
    );
    const shapes = [...container.querySelectorAll('path')].map((path) => path.getAttribute('d'));
    expect(new Set(shapes).size).toBe(AXES.length);
  });
});
