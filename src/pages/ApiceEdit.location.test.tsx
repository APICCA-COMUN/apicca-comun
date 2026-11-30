import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createDrafts, DraftsContext } from '../app/drafts';
import { SessionProvider, type SessionState } from '../app/session';
import type { ApiceDoc, ApiceSource } from '../data/apices';
import { fakeClient } from '../testing/facilitationDoubles';
import { ApiceEdit } from './ApiceEdit';

const apice = (extra: Partial<ApiceDoc> = {}): ApiceDoc => ({
  id: 'a1',
  version: 2,
  name: 'Huerta',
  description: 'Vigente',
  axes: ['alimento'],
  needs: '',
  offers: '',
  status: 'idea',
  visibility: 'private',
  isArchived: false,
  authorUid: 'u-ana',
  location: { lat: 1.005, lng: 2.005, precision: 'approximate' },
  ...extra,
});

const ana: SessionState = { status: 'person', uid: 'u-ana', role: 'member', username: 'ana' };
const beto: SessionState = { status: 'person', uid: 'u-beto', role: 'member', username: 'beto' };
const fabi: SessionState = { status: 'person', uid: 'fab', role: 'facilitator', username: 'fabi' };

function setup(
  session: SessionState,
  handlers: Parameters<typeof fakeClient>[0] = { editApice: () => ({ ok: true, version: 3 }) },
  first: ApiceDoc = apice(),
) {
  const { client, calls } = fakeClient(handlers);
  const asked: Array<{ id: string; version: number }> = [];
  let emit: (doc: ApiceDoc) => void = () => {};
  const source: ApiceSource = {
    onApice(_id, callback) {
      emit = callback;
      callback(first);
      return () => {};
    },
    async readExact(id, version) {
      asked.push({ id, version });
      return { lat: 1.0012, lng: 2.0034 };
    },
  };
  render(
    <SessionProvider initial={session}>
      <DraftsContext.Provider value={createDrafts()}>
        <ApiceEdit id="a1" source={source} client={client} />
      </DraftsContext.Provider>
    </SessionProvider>,
  );
  return { calls, asked, push: (doc: ApiceDoc) => act(() => emit(doc)) };
}

const save = () => userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

describe('ApiceEdit · ubicación', () => {
  it('RF-9 (001): sin tocar la ubicación no se envía el campo y el punto exacto no viaja', async () => {
    const { calls } = setup(ana);
    await screen.findByText(/Punto exacto: 1.0012, 2.0034/);
    await save();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.payload).not.toHaveProperty('location');
  });

  it('RF-9 (001): la autora lee su punto exacto y lo ve en el formulario', async () => {
    const { asked } = setup(ana);
    expect(await screen.findByText(/Punto exacto: 1.0012, 2.0034/)).toBeTruthy();
    expect(asked).toEqual([{ id: 'a1', version: 2 }]);
  });

  it('RF-9 (001): la facilitación también lee el punto exacto', async () => {
    setup(fabi);
    expect(await screen.findByText(/Punto exacto: 1.0012, 2.0034/)).toBeTruthy();
  });

  it('RF-9 (001): otra persona no lo pide ni lo ve, y puede guardar dejando la ubicación intacta', async () => {
    const { asked, calls } = setup(beto);
    expect(screen.getByText(/Zona de ≈ 5 km² alrededor de 1.005, 2.005/)).toBeTruthy();
    expect(screen.queryByText(/Punto exacto/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Otra' } });
    await save();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(asked).toEqual([]);
    expect(calls[0]?.payload).not.toHaveProperty('location');
  });

  it('RF-9 (001): la autora quita la ubicación y se envía como «quitar»', async () => {
    const { calls } = setup(ana);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar ubicación' }));
    await save();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.payload).toMatchObject({ baseVersion: 2, location: { mode: 'remove' } });
  });

  it('Sin spec (decisión del 29-11-2026), RF-1 (016): la facilitación también ve «Quitar ubicación»; otra persona inscrita no', () => {
    setup(beto);
    expect(screen.queryByRole('button', { name: 'Quitar ubicación' })).toBeNull();
  });

  it('Sin spec (decisión del 29-11-2026), RF-1 (016): la facilitación quita la ubicación', async () => {
    const { calls } = setup(fabi);
    await userEvent.click(screen.getByRole('button', { name: 'Quitar ubicación' }));
    await save();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.payload).toMatchObject({ location: { mode: 'remove' } });
  });

  it('RF-9 (001): cambiar solo la precisión se envía como cambio de precisión', async () => {
    const { calls } = setup(ana);
    await screen.findByText(/Punto exacto/);
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    await save();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.payload).toMatchObject({ location: { mode: 'precision', precision: 'exact' } });
  });

  it('RF-9 (001): un conflicto conserva la ubicación elegida al reenviar lo propio', async () => {
    let n = 0;
    const { calls } = setup(ana, {
      editApice: () => {
        n += 1;
        return n === 1
          ? { ok: false, conflict: true, current: { version: 3, content: { name: 'Huerta', description: 'Otra', axes: ['alimento'], needs: '', offers: '', status: 'idea' } } }
          : { ok: true, version: 4 };
      },
    });
    fireEvent.change(screen.getByLabelText('Latitud'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Longitud'), { target: { value: '6' } });
    await save();
    await userEvent.click(await screen.findByRole('button', { name: /Conservar los míos/ }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.payload).toMatchObject({ baseVersion: 3, location: { mode: 'set', lat: 5, lng: 6, precision: 'approximate' } });
  });

  it('RF-1 (016) · 1.1: otra persona no puede escribir coordenadas, abrir el mapa ni elegir «Exacta»', () => {
    setup(beto);
    expect((screen.getByLabelText('Latitud') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('radio', { name: /Exacta/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/Solo la autoría y la facilitación pueden fijar la ubicación/)).toBeTruthy();
  });

  it('RF-1 (016) · 1.2: al descartar lo propio en un conflicto, la ubicación vuelve a la vigente', async () => {
    const { push } = setup(beto, {
      editApice: () => ({
        ok: false,
        conflict: true,
        current: { version: 3, content: { name: 'Huerta', description: 'Otra', axes: ['alimento'], needs: '', offers: '', status: 'idea' } },
      }),
    });
    expect(screen.getByText(/Zona de ≈ 5 km² alrededor de 1.005, 2.005/)).toBeTruthy();
    push(apice({ version: 3, description: 'Otra', location: null }));
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Mía' } });
    await save();
    await userEvent.click(await screen.findByRole('button', { name: /Descartar/ }));
    expect(await screen.findByText('Sin ubicación')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quitar ubicación' })).toBeNull();
  });
});

// Sin spec (análisis de seguridad del 29-11-2026), A6: la edición pasa la visibilidad vigente al selector.
describe('ApiceEdit · aviso de ubicación exacta en un Ápice público', () => {
  const notice = 'Este Ápice es público: cualquier visitante verá el punto exacto.';
  const exactDoc = (extra: Partial<ApiceDoc> = {}) => apice({ location: { lat: 1.0012, lng: 2.0034, precision: 'exact' }, ...extra });

  it('un Ápice público con ubicación exacta avisa quién verá el punto', async () => {
    setup(ana, undefined, exactDoc({ visibility: 'public' }));
    expect((await screen.findByText(notice)).getAttribute('role')).toBe('status');
  });

  it('un Ápice privado con ubicación exacta no avisa', async () => {
    setup(ana, undefined, exactDoc());
    await screen.findByText(/Punto exacto: 1.0012, 2.0034/);
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('un Ápice público con ubicación aproximada avisa solo al elegir «Exacta»', async () => {
    setup(ana, undefined, apice({ visibility: 'public' }));
    await screen.findByText(/Punto exacto: 1.0012, 2.0034/);
    expect(screen.queryByText(notice)).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: /Exacta/ }));
    expect(screen.getByText(notice)).toBeTruthy();
  });

  it('si el Ápice pasa a público mientras se edita, el aviso aparece', async () => {
    const { push } = setup(ana, undefined, exactDoc());
    await screen.findByText(/Punto exacto: 1.0012, 2.0034/);
    expect(screen.queryByText(notice)).toBeNull();
    push(exactDoc({ visibility: 'public' }));
    expect(await screen.findByText(notice)).toBeTruthy();
  });
});
