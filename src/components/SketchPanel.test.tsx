// T-45 (021) · RF-23 (021), RF-26 (021) · 26.2, D-T39 (021): el panel del boceto del visitante.
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_SKETCH, type Sketch } from '../app/sketch';
import { SketchPanel } from './SketchPanel';

function Harness({ initial = EMPTY_SKETCH, spy }: { initial?: Sketch; spy?: (sketch: Sketch) => void }) {
  const [sketch, setSketch] = useState(initial);
  return (
    <SketchPanel
      sketch={sketch}
      onChange={(next) => {
        spy?.(next);
        setSketch(next);
      }}
    />
  );
}

describe('SketchPanel', () => {
  it('RF-23 (021) · 23.3: antes de los controles dice que el boceto no se guarda ni lo ven otras personas', () => {
    const { container } = render(<Harness />);
    const notice = screen.getByText(/no se guarda ni lo ven otras personas/);
    const picker = container.querySelector('fieldset')!;
    expect(notice.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('RF-23 (021) · 23.1: elegir ejes y etapa cambia el boceto y muestra la superficie del Ápice', () => {
    const spy = vi.fn();
    const { container } = render(<Harness spy={spy} />);
    expect(container.querySelector('.celda-superficie')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Agua' }));
    expect(spy).toHaveBeenLastCalledWith({ axes: ['agua'], status: 'idea' });
    fireEvent.change(screen.getByLabelText('Etapa'), { target: { value: 'prototipo' } });
    expect(spy).toHaveBeenLastCalledWith({ axes: ['agua'], status: 'prototipo' });
    // La vista previa es un disco (no un rectángulo) con contorno de tinta.
    const celda = container.querySelector('.celda-superficie')!;
    expect(celda.querySelector('[data-rule]')!.getAttribute('data-rule')).toBe('encaje');
    expect(celda.getAttribute('aria-label')).toBe('agua, Etapa Prototipo');
    expect(celda.querySelector('circle.celda__contorno')).not.toBeNull();
    expect(celda.querySelector('polygon')).toBeNull();
    expect(celda.getAttribute('width')).toBe('176');
    expect(celda.getAttribute('height')).toBe('176');
    expect(container.querySelector('.superficie')).toBeNull();
    expect(screen.getByText('agua · prototipo')).toBeTruthy();
  });

  it('RF-23 (021) · 23.5: su única acción es unirse', () => {
    render(<Harness initial={{ axes: ['agua'], status: 'idea' }} />);
    const links = screen.getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([['Unirme para prototiparlo', '/solicitar']]);
    expect(screen.queryByRole('button', { name: /guardar|proponer|prototipar|construir/i })).toBeNull();
  });
});
