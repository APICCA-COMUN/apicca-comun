import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';
import type { Point } from '../../shared/domain/location';
import { expectBlocks } from '../testing/expectBlocks';
import { KEEP_LOCATION, type LocationDraft } from './locationDraft';
import { LocationPicker, type PointMapProps } from './LocationPicker';

type Props = Partial<ComponentProps<typeof LocationPicker>>;

/** Mapa de mentira: un botón que «marca» un punto fijo. */
function FakeMap({ point, onPick }: PointMapProps) {
  return (
    <div className="leaflet-container">
      <p>{point === null ? 'mapa sin punto' : `mapa en ${point.lat}, ${point.lng}`}</p>
      <button type="button" onClick={() => onPick({ lat: -33.4512345678, lng: -70.6612345678 })}>
        marcar
      </button>
    </div>
  );
}

function Harness({ initial = KEEP_LOCATION, ...props }: Props & { initial?: LocationDraft }) {
  const [draft, setDraft] = useState<LocationDraft>(initial);
  return (
    <>
      <LocationPicker stored={null} value={draft} onChange={setDraft} map={FakeMap} {...props} />
      <output aria-label="borrador">{JSON.stringify(draft)}</output>
    </>
  );
}

const draftOf = () => JSON.parse(screen.getByLabelText('borrador').textContent ?? '') as LocationDraft;
const stored = { lat: -33.455, lng: -70.665, precision: 'approximate' } as const;

describe('LocationPicker por coordenadas', () => {
  it('RF-9 (001): sin ubicación guardada dice «Sin ubicación» y ofrece latitud y longitud', () => {
    render(<Harness />);
    expect(screen.getByText('Sin ubicación')).toBeTruthy();
    expect(screen.getByLabelText('Latitud')).toBeTruthy();
    expect(screen.getByLabelText('Longitud')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quitar ubicación' })).toBeNull();
  });

  it('RF-9 (001): escribir latitud y longitud arma un borrador aproximado por defecto', () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText('Latitud'), { target: { value: '-33.45' } });
    fireEvent.change(screen.getByLabelText('Longitud'), { target: { value: '-70.66' } });
    expect(draftOf()).toEqual({ mode: 'set', lat: '-33.45', lng: '-70.66', precision: 'approximate' });
    expect((screen.getByRole('radio', { name: /Aproximada/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('RF-5 (021) · 5.2: con coordenadas válidas dice que se mostrará la zona, sin adelantar su centro', () => {
    render(<Harness initial={{ mode: 'set', lat: '-33.4512', lng: '-70.6634', precision: 'approximate' }} />);
    expect(screen.getByText('Se mostrará: la zona de ≈ 5 km² que contiene ese punto')).toBeTruthy();
  });

  it('RF-9 (001): con precisión exacta dice que se mostrará el punto', () => {
    render(<Harness initial={{ mode: 'set', lat: '-33.4512', lng: '-70.6634', precision: 'exact' }} />);
    expect(screen.getByText('Se mostrará: Punto exacto: -33.4512, -70.6634')).toBeTruthy();
  });

  it('RF-5 (021) · 5.2: la precisión aproximada se ofrece como una zona de ≈ 5 km²', () => {
    render(<Harness initial={{ mode: 'set', lat: '-33.4512', lng: '-70.6634', precision: 'approximate' }} />);
    expect(screen.getByRole('radio', { name: 'Aproximada (zona de ≈ 5 km²)' })).toBeTruthy();
  });

  it('RF-9 (001): con coordenadas inválidas avisa y no ofrece una vista previa', () => {
    render(<Harness initial={{ mode: 'set', lat: '120', lng: '0', precision: 'approximate' }} error="Revisa las coordenadas." />);
    expect(screen.getByRole('alert').textContent).toContain('Revisa las coordenadas.');
    expect(screen.queryByText(/Se mostrará/)).toBeNull();
  });

  it('RF-9 (001): con ubicación guardada, quitarla marca el borrador y se puede deshacer', async () => {
    render(<Harness stored={stored} />);
    expect(screen.getByText(/Zona de ≈ 5 km² alrededor de -33.455, -70.665/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar ubicación' }));
    expect(draftOf()).toEqual({ mode: 'remove' });
    expect(screen.getByText(/Se quitará la ubicación al guardar/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Conservar ubicación' }));
    expect(draftOf()).toEqual(KEEP_LOCATION);
  });

  it('RF-9 (001): quitar un borrador nuevo vuelve a conservar lo guardado', async () => {
    render(<Harness initial={{ mode: 'set', lat: '1', lng: '2', precision: 'approximate' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar ubicación' }));
    expect(draftOf()).toEqual(KEEP_LOCATION);
  });

  it('RNF-2 (001): todo se maneja con campos y botones etiquetados, sin depender del mapa', () => {
    render(<Harness map={null} />);
    expect(screen.getByRole('group', { name: 'Ubicación' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Marcar en el mapa' })).toBeNull();
    expect(screen.getByLabelText('Latitud')).toBeTruthy();
  });
});

describe('LocationPicker por mapa y precisión', () => {
  it('RF-9 (001): marcar un punto en el mapa rellena las coordenadas', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Marcar en el mapa' }));
    await userEvent.click(await screen.findByRole('button', { name: 'marcar' }));
    expect(draftOf()).toEqual({ mode: 'set', lat: '-33.451235', lng: '-70.661235', precision: 'approximate' });
    expect((screen.getByLabelText('Latitud') as HTMLInputElement).value).toBe('-33.451235');
  });

  it('RF-9 (001): elegir precisión exacta queda en el borrador', async () => {
    render(<Harness initial={{ mode: 'set', lat: '1', lng: '2', precision: 'approximate' }} />);
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(draftOf()).toEqual({ mode: 'set', lat: '1', lng: '2', precision: 'exact' });
  });

  it('RF-9 (001): quien puede leer el punto cambia solo la precisión como borrador de precisión', async () => {
    const exact: Point = { lat: -33.4512, lng: -70.6634 };
    render(<Harness stored={stored} exact={exact} />);
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(draftOf()).toEqual({ mode: 'precision', precision: 'exact' });
  });

  it('RF-9 (001): quien puede leer el punto lo ve, con la nota de que es privado', () => {
    render(<Harness stored={stored} exact={{ lat: -33.4512, lng: -70.6634 }} />);
    expect(screen.getByText(/Punto exacto: -33.4512, -70.6634/)).toBeTruthy();
    expect(screen.getByText(/solo la autoría y la facilitación/)).toBeTruthy();
  });

  it('RF-9 (001): quien puede fijarla y no recibe el punto exacto no lo ve, pero sí cambia la precisión guardada', async () => {
    render(<Harness stored={stored} />);
    expect(screen.queryByText(/Punto exacto/)).toBeNull();
    expect(screen.queryByText(/-33.4512/)).toBeNull();
    for (const radio of screen.getAllByRole('radio')) expect((radio as HTMLInputElement).disabled).toBe(false);
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(draftOf()).toEqual({ mode: 'precision', precision: 'exact' });
  });

  it('RF-9 (001): quien no lo puede leer sí puede reemplazar la ubicación con un punto nuevo', async () => {
    render(<Harness stored={stored} />);
    fireEvent.change(screen.getByLabelText('Latitud'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Longitud'), { target: { value: '6' } });
    for (const radio of screen.getAllByRole('radio')) expect((radio as HTMLInputElement).disabled).toBe(false);
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(draftOf()).toEqual({ mode: 'set', lat: '5', lng: '6', precision: 'exact' });
  });

  it('RF-9 (001): una ubicación exacta guardada es la que ven todas las personas y puede cambiarse su precisión', () => {
    render(<Harness stored={{ lat: -33.4512, lng: -70.6634, precision: 'exact' }} />);
    expect(screen.getByText(/Punto exacto: -33.4512, -70.6634/)).toBeTruthy();
    for (const radio of screen.getAllByRole('radio')) expect((radio as HTMLInputElement).disabled).toBe(false);
  });

  it('RNF-10 (001): si el mapa falla, el selector sigue funcionando por coordenadas', async () => {
    function Broken(): never {
      throw new Error('sin mapa');
    }
    const quiet = console.error;
    console.error = () => {};
    try {
      render(<Harness map={Broken} />);
      await userEvent.click(screen.getByRole('button', { name: 'Marcar en el mapa' }));
      expect((await screen.findByRole('alert')).textContent).toContain('El mapa no cargó');
      expect(screen.getByLabelText('Latitud')).toBeTruthy();
    } finally {
      console.error = quiet;
    }
  });

  it('RF-6 (002) · 6.1, 6.3: campos y avisos son bloques, radios llevan «choice» y botones son acciones secundarias', () => {
    const { container } = render(<Harness initial={{ mode: 'set', lat: '-33.45', lng: '-70.66', precision: 'approximate' }} error="Coordenadas inválidas" />);
    expectBlocks(container);
    expect(screen.getByLabelText('Latitud').className).toBe('block');
    expect(screen.getByLabelText('Longitud').className).toBe('block');
    expect(screen.getByRole('alert').classList.contains('block')).toBe(true);
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.classList.contains('choice')).toBe(true);
    }
    expect(screen.getByRole('button', { name: 'Quitar ubicación' }).className).toBe('block action-secondary');
    expect(screen.getByRole('button', { name: 'Marcar en el mapa' }).className).toBe('block action-secondary');
  });
});


describe('LocationPicker sin permiso para subir la ubicación (spec 016)', () => {
  it('RF-1 (016) · 1.1: sin mayRaise no se escriben coordenadas, no se abre el mapa ni se elige «Exacta», y lo dice', () => {
    render(<Harness stored={stored} mayRaise={false} />);
    expect((screen.getByLabelText('Latitud') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Longitud') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Marcar en el mapa' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('radio', { name: /Exacta/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/Solo la autoría y la facilitación pueden fijar la ubicación/)).toBeTruthy();
  });

  it('RF-1 (016) · 1.2: sin mayRaise se puede volver aproximada una ubicación exacta', async () => {
    render(<Harness stored={{ lat: -33.4512, lng: -70.6612, precision: 'exact' }} mayRaise={false} />);
    expect((screen.getByRole('radio', { name: /Exacta/ }) as HTMLInputElement).disabled).toBe(false);
    await userEvent.click(screen.getByRole('radio', { name: /Aproximada/ }));
    expect(draftOf()).toEqual({ mode: 'precision', precision: 'approximate' });
  });

  it('Sin spec (decisión del 29-11-2026), RF-1 (016): sin mayRaise no se ofrece «Quitar ubicación» y el aviso lo dice', () => {
    render(<Harness stored={stored} mayRaise={false} />);
    expect(screen.queryByRole('button', { name: 'Quitar ubicación' })).toBeNull();
    expect(screen.getByText(/Solo la autoría y la facilitación pueden fijar la ubicación, volverla exacta o quitarla\./)).toBeTruthy();
  });

  it('Sin spec (decisión del 29-11-2026), RF-1 (016): con mayRaise se ofrece «Quitar ubicación» y arma «quitar»', async () => {
    render(<Harness stored={{ lat: -33.4512, lng: -70.6612, precision: 'exact' }} mayRaise />);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar ubicación' }));
    expect(draftOf()).toEqual({ mode: 'remove' });
  });
});

// T-18 (024) · RF-12 (024) · 12.1 a 12.3, D-T16 (024): las zonas de los ápices visibles llegan al mapa del selector.
describe('LocationPicker con zonas (RF-12 (024))', () => {
  /** Mapa de mentira que dice cuántas zonas recibió. */
  function ZonesMap({ zones }: PointMapProps) {
    return <p>{zones === undefined ? 'sin zonas' : `zonas: ${JSON.stringify(zones)}`}</p>;
  }

  it('RF-12 (024) · 12.1: las zonas llegan al mapa al abrirlo', async () => {
    const zones = [{ lat: 4.6, lng: -74.08 }, { lat: 6.24, lng: -75.58 }];
    render(<Harness map={ZonesMap} zones={zones} />);
    await userEvent.click(screen.getByRole('button', { name: 'Marcar en el mapa' }));
    expect(screen.getByText(`zonas: ${JSON.stringify(zones)}`)).toBeTruthy();
  });

  it('RF-12 (024): sin zonas, el mapa no recibe nada y todo sigue igual', async () => {
    render(<Harness map={ZonesMap} />);
    await userEvent.click(screen.getByRole('button', { name: 'Marcar en el mapa' }));
    expect(screen.getByText('sin zonas')).toBeTruthy();
    expect(screen.getByLabelText('Latitud')).toBeTruthy();
  });
});

// Sin spec (análisis de seguridad del 29-11-2026), A6: aviso de «Exacta» en un Ápice público.
describe('LocationPicker · aviso de ubicación exacta en un Ápice público', () => {
  const notice = 'Este Ápice es público: cualquier visitante verá el punto exacto.';
  const exactStored = { lat: -33.455, lng: -70.665, precision: 'exact' } as const;

  it('con precisión exacta y Ápice público, muestra el aviso como estado anunciable y bloque', () => {
    const { container } = render(<Harness stored={exactStored} visibility="public" />);
    const aviso = screen.getByText(notice);
    expect(aviso.getAttribute('role')).toBe('status');
    expect(aviso.classList.contains('block')).toBe(true);
    expectBlocks(container);
  });

  it('Sin spec (QA de Agy del 29-11-2026): la región role="status" está siempre montada y solo cambia su texto', async () => {
    const { container } = render(<Harness stored={stored} visibility="public" />);
    const region = container.querySelector('p[role="status"]')!;
    expect(region.textContent).toBe('');
    expect(region.classList.contains('block')).toBe(true);
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(container.querySelector('p[role="status"]')).toBe(region);
    expect(region.textContent).toBe(notice);
    await userEvent.click(screen.getByRole('radio', { name: /Aproximada/ }));
    expect(container.querySelector('p[role="status"]')).toBe(region);
    expect(region.textContent).toBe('');
    expectBlocks(container);
  });

  it('con Ápice público y precisión aproximada no avisa; al elegir «Exacta» aparece y al volver a «Aproximada» se va', async () => {
    render(<Harness stored={stored} visibility="public" />);
    expect(screen.queryByText(notice)).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(screen.getByText(notice)).toBeTruthy();
    await userEvent.click(screen.getByRole('radio', { name: /Aproximada/ }));
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('con un punto nuevo exacto en un Ápice público avisa', () => {
    render(<Harness initial={{ mode: 'set', lat: '-33.4512', lng: '-70.6634', precision: 'exact' }} visibility="public" />);
    expect(screen.getByText(notice)).toBeTruthy();
  });

  it('con Ápice privado o sin visibilidad (Ápice nuevo) no avisa, aunque sea exacta', () => {
    const first = render(<Harness stored={exactStored} visibility="private" />);
    expect(screen.queryByText(notice)).toBeNull();
    first.unmount();
    render(<Harness stored={exactStored} />);
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('si se quita la ubicación o no hay ninguna, no avisa', () => {
    const first = render(<Harness stored={exactStored} visibility="public" initial={{ mode: 'remove' }} />);
    expect(screen.queryByText(notice)).toBeNull();
    first.unmount();
    render(<Harness visibility="public" />);
    expect(screen.queryByText(notice)).toBeNull();
  });
});
