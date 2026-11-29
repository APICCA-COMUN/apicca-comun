// T-4.3 a T-4.4: la ubicación de un ápice al crear, editar y restaurar (RF-9 (001)); permiso y purga (RF-1 (016), RF-2 (016)).
// RF-2 (018), D-T7 (018): el cobro del cupo es la última lectura de `saveVersion`, con ubicación conservada o purgada.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { codeOf, VALID } from '../testing/apiceKit';
import { handleCreateApice } from './createApice';
import { handleEditApice } from './editApice';
import { handleRestoreVersion } from './restoreVersion';

let ctx: TestCtx;
let ana: string;
let beto: string;
let fabi: string;
let id: string;

const EXACT = { lat: 4.3567891, lng: -74.1234567 };
/** La celda H3 de resolución 7 que contiene a EXACT, con su centro (RF-5 (021) · 5.1). */
const CELL = { cell: '8766e08e4ffffff', lat: 4.367389, lng: -74.124852 };
const ZONE = { lat: CELL.lat, lng: CELL.lng, zone: CELL };

const create = (location?: unknown) => handleCreateApice(ctx, { ...VALID, ...(location === undefined ? {} : { location }) }, ana);
const edit = (uid: string, baseVersion: number, location?: unknown, patch: Record<string, unknown> = {}) =>
  handleEditApice(
    ctx,
    { id, baseVersion, content: { ...VALID, status: 'idea', ...patch, ...(location === undefined ? {} : { location }) } },
    uid,
  );
const apice = async () => (await ctx.db.doc(`apices/${id}`).get()).data() as Record<string, unknown>;
const version = async (n: number) => (await ctx.db.doc(`apices/${id}/versions/${n}`).get()).data() as Record<string, unknown>;
const exactOf = async (n: number) => (await ctx.db.doc(`apices/${id}/versions/${n}/private/exact`).get()).data();

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-09-01T15:00:00Z') });
  ana = (await seedAccount(ctx, { username: 'ana' })).uid;
  beto = (await seedAccount(ctx, { username: 'beto' })).uid;
  fabi = (await seedAccount(ctx, { username: 'fabi', role: 'facilitator' })).uid;
});

describe('createApice con ubicación', () => {
  it('RF-9 (001): sin ubicación el ápice y su versión la guardan en null y no hay punto exacto', async () => {
    id = ((await create()) as { id: string }).id;
    expect((await apice())['location']).toBeNull();
    expect((await version(1))['location']).toBeNull();
    expect(await exactOf(1)).toBeUndefined();
  });

  it('RF-9 (001): por defecto es aproximada; ni el ápice ni la versión contienen el punto exacto y private/exact sí', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    const expected = { ...ZONE, precision: 'approximate' };
    expect((await apice())['location']).toEqual(expected);
    expect((await version(1))['location']).toEqual(expected);
    for (const doc of [await apice(), await version(1)]) {
      const text = JSON.stringify(doc);
      expect(text).not.toContain('4.3567891');
      expect(text).not.toContain('74.1234567');
    }
    expect(await exactOf(1)).toEqual(EXACT);
  });

  it('RF-5 (021) · 5.1, 5.2: al guardar la ubicación el servidor calcula la celda y publica la zona en el ápice y en la versión', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    for (const doc of [await apice(), await version(1)]) {
      expect(doc['location']).toEqual({ lat: CELL.lat, lng: CELL.lng, precision: 'approximate', zone: CELL });
    }
    const other = { lat: -12.0464, lng: -77.0428 };
    await edit(ana, 1, { mode: 'set', ...other, precision: 'exact' });
    const zone = { cell: '878e62c01ffffff', lat: -12.043621, lng: -77.054062 };
    expect((await apice())['location']).toEqual({ ...other, precision: 'exact', zone });
    expect((await version(2))['location']).toEqual({ ...other, precision: 'exact', zone });
  });

  it('RF-5 (021) · 5.4: un ápice que tenía la zona anterior recibe su celda al guardarse, aunque no cambie la ubicación', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    const before = { lat: 4.355, lng: -74.125, precision: 'approximate' };
    await ctx.db.doc(`apices/${id}`).update({ location: before });
    await ctx.db.doc(`apices/${id}/versions/1`).update({ location: before });
    expect(await edit(ana, 1, undefined, { name: 'Otro nombre' })).toEqual({ ok: true, version: 2 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    // La versión anterior conserva lo que mostraba (RF-5 (021) · 5.5).
    expect((await version(1))['location']).toEqual(before);
  });

  it('RF-9 (001): con precisión exacta la ubicación de pantalla es el punto', async () => {
    id = ((await create({ mode: 'set', ...EXACT, precision: 'exact' })) as { id: string }).id;
    expect((await apice())['location']).toEqual({ ...EXACT, precision: 'exact', zone: CELL });
    expect(await exactOf(1)).toEqual(EXACT);
  });

  it('RF-9 (001): coordenadas fuera de rango o precisión desconocida se rechazan sin crear nada', async () => {
    expect(await codeOf(create({ mode: 'set', lat: 91, lng: 0 }))).toBe('coordinates-invalid');
    expect(await codeOf(create({ mode: 'set', lat: 'x', lng: 0 }))).toBe('coordinates-invalid');
    expect(await codeOf(create({ mode: 'set', ...EXACT, precision: 'casi' }))).toBe('invalid-request');
    expect(await codeOf(create({ mode: 'keep' }))).toBe('invalid-request');
    expect((await ctx.db.collection('apices').get()).size).toBe(0);
  });
});

describe('hasLocation en el ápice', () => {
  const flag = async () => (await apice())['hasLocation'];

  it('RF-21 (001): hasLocation acompaña a la ubicación al crear, ubicar, quitar y restaurar', async () => {
    id = ((await create()) as { id: string }).id;
    expect(await flag()).toBe(false);
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await flag()).toBe(true);
    await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 2 }, ana);
    expect(await flag()).toBe(false);
    await edit(ana, 3, { mode: 'set', ...EXACT });
    expect(await flag()).toBe(true);
    await edit(ana, 4, { mode: 'remove' });
    expect(await flag()).toBe(false);
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    expect(await flag()).toBe(true);
  });
});

describe('editApice con ubicación', () => {
  beforeEach(async () => {
    id = ((await create()) as { id: string }).id;
  });

  it('RF-9 (001): indicar una ubicación crea versión nueva con su zona y su punto exacto', async () => {
    expect(await edit(ana, 1, { mode: 'set', ...EXACT })).toEqual({ ok: true, version: 2 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect((await version(2))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect(await exactOf(2)).toEqual(EXACT);
    expect(await exactOf(1)).toBeUndefined();
    expect(JSON.stringify(await version(2))).not.toContain('4.3567891');
  });

  it('RF-9 (001): cambiar el punto es versión nueva; la versión anterior conserva el suyo', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    const other = { lat: -12.0464, lng: -77.0428 };
    expect(await edit(ana, 2, { mode: 'set', ...other })).toEqual({ ok: true, version: 3 });
    expect(await exactOf(3)).toEqual(other);
    expect(await exactOf(2)).toEqual(EXACT);
  });

  it('RF-9 (001): quitar la ubicación deja el ápice sin ubicación, sin punto en la versión nueva, y repetirlo no crea versión', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await edit(ana, 2, { mode: 'remove' })).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toBeNull();
    expect((await version(3))['location']).toBeNull();
    expect(await exactOf(3)).toBeUndefined();
    expect(await edit(ana, 3, { mode: 'remove' })).toEqual({ ok: true, version: 3 });
  });

  it('RF-9 (001): omitir la ubicación o pedir conservarla la deja intacta, con su punto exacto en la versión nueva', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await edit(ana, 2, undefined, { name: 'Otro nombre' })).toEqual({ ok: true, version: 3 });
    expect(await exactOf(3)).toEqual(EXACT);
    expect(await edit(ana, 3, { mode: 'keep' }, { name: 'Y otro' })).toEqual({ ok: true, version: 4 });
    expect(await exactOf(4)).toEqual(EXACT);
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
  });

  it('RF-9 (001): otra persona edita el contenido y deja el punto exacto intacto sin recibirlo', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    const result = await edit(beto, 2, { mode: 'keep' }, { description: 'Cambio de Beto' });
    expect(result).toEqual({ ok: true, version: 3 });
    expect(JSON.stringify(result)).not.toContain('4.3567891');
    expect(await exactOf(3)).toEqual(EXACT);
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
  });

  it('RF-9 (001): el conflicto no devuelve el punto exacto', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    const conflict = await edit(beto, 1, { mode: 'keep' }, { name: 'Tarde' });
    expect(conflict).toMatchObject({ ok: false, conflict: true });
    expect(JSON.stringify(conflict)).not.toContain('4.3567891');
  });

  it('RF-9 (001): cambiar la precisión es una versión nueva que usa el punto guardado', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await edit(ana, 2, { mode: 'precision', precision: 'exact' })).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toEqual({ ...EXACT, precision: 'exact', zone: CELL });
    expect(await exactOf(3)).toEqual(EXACT);
    expect(await edit(ana, 3, { mode: 'precision', precision: 'approximate' })).toEqual({ ok: true, version: 4 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    // Al bajar a aproximada, la versión que la mostraba exacta se redacta a su zona (RF-2 (016) · 2.2).
    expect((await version(3))['location']).toEqual({ ...ZONE, precision: 'approximate' });
  });

  it('RF-9 (001): pedir la precisión que ya tiene no crea versión', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await edit(ana, 2, { mode: 'precision', precision: 'approximate' })).toEqual({ ok: true, version: 2 });
  });

  it('RF-1 (016) · 1.1: un miembro que no es la autora no puede volver exacta la ubicación; Facilitación sí, sin recibir el punto', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await codeOf(edit(beto, 2, { mode: 'precision', precision: 'exact' }))).toBe('forbidden');
    expect((await apice())['version']).toBe(2);
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    const result = await edit(fabi, 2, { mode: 'precision', precision: 'exact' });
    expect(result).toEqual({ ok: true, version: 3 });
    expect(JSON.stringify(result)).not.toContain(String(EXACT.lat));
    expect((await apice())['location']).toEqual({ ...EXACT, precision: 'exact', zone: CELL });
  });

  it('RF-1 (016) · 1.1: un miembro que no es la autora no puede fijar ni cambiar el punto, ni con otros cambios', async () => {
    expect(await codeOf(edit(beto, 1, { mode: 'set', ...EXACT }))).toBe('forbidden');
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await codeOf(edit(beto, 2, { mode: 'set', lat: 1, lng: 1, precision: 'approximate' }, { name: 'Otro' }))).toBe('forbidden');
    expect((await apice())['version']).toBe(2);
    expect(await exactOf(2)).toEqual(EXACT);
    expect(await edit(fabi, 2, { mode: 'set', lat: 1, lng: 1 })).toEqual({ ok: true, version: 3 });
  });

  it('RF-1 (016) · 1.2: un miembro que no es la autora puede volverla aproximada', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    expect(await edit(beto, 2, { mode: 'precision', precision: 'approximate' })).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
  });

  it('Sin spec (decisión del 29-11-2026), RF-1 (016): un miembro que no es la autora no puede quitar la ubicación y no se purga nada; Facilitación sí', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    expect(await codeOf(edit(beto, 2, { mode: 'remove' }))).toBe('forbidden');
    expect((await apice())['version']).toBe(2);
    expect((await apice())['location']).toEqual({ ...EXACT, precision: 'exact', zone: CELL });
    expect(await exactOf(2)).toEqual(EXACT);
    // Aun con otros cambios de contenido, el rechazo es total.
    expect(await codeOf(edit(beto, 2, { mode: 'remove' }, { name: 'Otro' }))).toBe('forbidden');
    expect((await apice())['version']).toBe(2);
    expect(await edit(fabi, 2, { mode: 'remove' })).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toBeNull();
  });

  it('RF-2 (016) · 2.2: quitar la ubicación borra los puntos exactos y la ubicación exacta del historial', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    await edit(ana, 2, { mode: 'precision', precision: 'approximate' });
    expect(await exactOf(2)).toEqual(EXACT);
    expect(await edit(ana, 3, { mode: 'remove' })).toEqual({ ok: true, version: 4 });
    for (const n of [1, 2, 3, 4]) expect(await exactOf(n)).toBeUndefined();
    // La versión 2 ya se había redactado a su zona al bajar a aproximada; la 1 no tenía ubicación.
    expect((await version(1))['location']).toBeNull();
    expect((await version(2))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect((await version(3))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect((await version(2))['content']).toBeDefined();
    for (const n of [1, 2, 3, 4]) expect(JSON.stringify(await version(n))).not.toContain('4.3567891');
  });

  it('RF-2 (016) · 2.2: quitar la ubicación con una versión exacta vigente borra su punto y la deja sin ubicación (purga)', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    expect(await edit(ana, 2, { mode: 'remove' })).toEqual({ ok: true, version: 3 });
    expect((await version(2))['location']).toBeNull();
    expect((await version(2))['locationPurged']).toBe(true);
    for (const n of [1, 2, 3]) expect(await exactOf(n)).toBeUndefined();
  });

  it('RF-2 (016) · 2.2: bajar de exacta a aproximada redacta las versiones exactas anteriores y la nueva no lleva el punto', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' }); // v2 exacta
    await edit(ana, 2, undefined, { name: 'Tercera' }); // v3 exacta
    await edit(ana, 3, { mode: 'set', lat: 1, lng: 1, precision: 'exact' }); // v4 exacta, otro punto
    expect(await edit(ana, 4, { mode: 'precision', precision: 'approximate' })).toEqual({ ok: true, version: 5 });
    const zone2 = { cell: '877541ad5ffffff', lat: 1.004383, lng: 0.993594 };
    expect((await version(2))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect((await version(3))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect((await version(4))['location']).toEqual({ lat: zone2.lat, lng: zone2.lng, precision: 'approximate', zone: zone2 });
    expect((await version(5))['location']).toEqual({ lat: zone2.lat, lng: zone2.lng, precision: 'approximate', zone: zone2 });
    expect((await apice())['location']).toEqual({ lat: zone2.lat, lng: zone2.lng, precision: 'approximate', zone: zone2 });
    // Nada del historial publica el punto exacto, ni lo marca como purgado.
    for (const n of [1, 2, 3, 4, 5]) {
      expect(JSON.stringify(await version(n))).not.toContain('4.3567891');
      expect((await version(n))['locationPurged']).toBeUndefined();
    }
    expect((await ctx.db.collection(`apices/${id}/versions`).where('location.precision', '==', 'exact').get()).size).toBe(0);
    // La autora conserva el punto exacto vigente (y el de las versiones) para poder volver a subir la precisión.
    expect(await exactOf(5)).toEqual({ lat: 1, lng: 1 });
    expect(await exactOf(2)).toEqual(EXACT);
    expect(await edit(ana, 5, { mode: 'precision', precision: 'exact' })).toEqual({ ok: true, version: 6 });
    expect((await apice())['location']).toMatchObject({ lat: 1, lng: 1, precision: 'exact' });
  });

  it('RF-2 (016) · 2.2: fijar una ubicación aproximada nueva sobre una exacta también redacta el historial', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    expect(await edit(ana, 2, { mode: 'set', lat: 1, lng: 1, precision: 'approximate' })).toEqual({ ok: true, version: 3 });
    expect((await version(2))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect(JSON.stringify(await version(2))).not.toContain('4.3567891');
    expect(await exactOf(3)).toEqual({ lat: 1, lng: 1 });
  });

  it('RF-2 (016) · 2.2: una versión exacta sin zona (anterior a la zona H3) no tiene forma aproximada y se purga', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    await ctx.db.doc(`apices/${id}/versions/2`).update({ location: { ...EXACT, precision: 'exact' } });
    expect(await edit(ana, 2, { mode: 'precision', precision: 'approximate' })).toEqual({ ok: true, version: 3 });
    expect((await version(2))['location']).toBeNull();
    expect((await version(2))['locationPurged']).toBe(true);
    // Su punto exacto se borra con la purga (una purga futura ya no la encontraría); el vigente sigue en la versión nueva.
    expect(await exactOf(2)).toBeUndefined();
    expect(await exactOf(3)).toEqual(EXACT);
    expect(await edit(ana, 3, { mode: 'precision', precision: 'exact' })).toEqual({ ok: true, version: 4 });
    expect((await apice())['location']).toMatchObject({ ...EXACT, precision: 'exact' });
  });

  it('RF-2 (016) · 2.2: conservar una ubicación aproximada no toca el historial', async () => {
    await edit(ana, 1, { mode: 'set', ...EXACT, precision: 'exact' });
    await edit(ana, 2, { mode: 'precision', precision: 'approximate' });
    const before = await version(2);
    expect(await edit(ana, 3, { mode: 'keep' }, { name: 'Solo el nombre' })).toEqual({ ok: true, version: 4 });
    expect(await version(2)).toEqual(before);
    expect(await version(3)).toMatchObject({ location: { ...ZONE, precision: 'approximate' } });
    expect(await exactOf(4)).toEqual(EXACT);
  });

  it('RF-9 (001): cambiar la precisión de un ápice sin ubicación o con una forma inválida se rechaza', async () => {
    expect(await codeOf(edit(ana, 1, { mode: 'precision', precision: 'exact' }))).toBe('invalid-request');
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await codeOf(edit(ana, 2, { mode: 'precision', precision: 'x' }))).toBe('invalid-request');
    expect(await codeOf(edit(ana, 2, { mode: 'otro' }))).toBe('invalid-request');
    expect(await codeOf(edit(ana, 2, { mode: 'set', lat: 0, lng: 181 }))).toBe('coordinates-invalid');
    expect((await apice())['version']).toBe(2);
  });
});

describe('restoreVersion con ubicación', () => {
  it('RF-2 (016) · 2.2: restaurar una versión que era exacta no vuelve a publicar el punto: ya está redactada, o conserva la vigente', async () => {
    id = ((await create({ mode: 'set', ...EXACT, precision: 'exact' })) as { id: string }).id;
    await edit(ana, 1, { mode: 'precision', precision: 'approximate' }, { name: 'Segundo' }); // v1 se redacta
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 2 }, ana)).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    for (const n of [1, 2, 3]) expect(JSON.stringify(await version(n))).not.toContain('4.3567891');
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 3 }, beto)).toEqual({ ok: true, version: 4 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
  });

  it('RF-9 (001): restaurar una versión devuelve su ubicación y copia su punto exacto', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    await edit(ana, 1, { mode: 'set', lat: 1, lng: 1 });
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 2 }, ana)).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect((await version(3))['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect(await exactOf(3)).toEqual(EXACT);
  });

  it('RF-2 (016) · 2.1: quien no es la autora ni facilita restaura el contenido y conserva la ubicación vigente', async () => {
    id = ((await create({ mode: 'set', ...EXACT, precision: 'exact' })) as { id: string }).id;
    await edit(ana, 1, { mode: 'precision', precision: 'approximate' }, { name: 'Segundo' });
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 2 }, beto)).toEqual({ ok: true, version: 3 });
    expect((await apice())['name']).toBe(VALID.name);
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
    expect(await exactOf(3)).toEqual(EXACT);
    await edit(ana, 3, { mode: 'remove' });
    id = ((await create()) as { id: string }).id;
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 2 }, beto)).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toEqual({ ...ZONE, precision: 'approximate' });
  });

  it('RF-2 (016) · 2.3: tras quitar la ubicación, restaurar una versión que la tenía no la devuelve', async () => {
    id = ((await create({ mode: 'set', ...EXACT, precision: 'exact' })) as { id: string }).id;
    await edit(ana, 1, { mode: 'precision', precision: 'approximate' });
    await edit(ana, 2, { mode: 'remove' });
    expect(await handleRestoreVersion(ctx, { id, n: 2, baseVersion: 3 }, ana)).toEqual({ ok: true, version: 4 });
    expect((await apice())['location']).toBeNull();
    await edit(ana, 4, { mode: 'set', lat: 1, lng: 1 });
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 5 }, fabi)).toEqual({ ok: true, version: 6 });
    expect((await apice())['location']).toEqual({
      lat: 1.004383,
      lng: 0.993594,
      precision: 'approximate',
      zone: { cell: '877541ad5ffffff', lat: 1.004383, lng: 0.993594 },
    });
    expect(await exactOf(6)).toEqual({ lat: 1, lng: 1 });
  });

  it('RF-9 (001): restaurar una versión sin ubicación quita la ubicación vigente', async () => {
    id = ((await create()) as { id: string }).id;
    await edit(ana, 1, { mode: 'set', ...EXACT });
    expect(await handleRestoreVersion(ctx, { id, n: 1, baseVersion: 2 }, ana)).toEqual({ ok: true, version: 3 });
    expect((await apice())['location']).toBeNull();
    expect(await exactOf(3)).toBeUndefined();
  });
});

const seedEditQuota = (uid: string, count: number) =>
  ctx.db.doc(`rateLimits/daily-edit-${uid}`).set({ count, windowStart: ctx.now(), expiresAt: new Date(ctx.now().getTime() + 24 * 3600 * 1000) });
const editCount = async (uid: string) => (await ctx.db.doc(`rateLimits/daily-edit-${uid}`).get()).get('count') as number | undefined;

describe('cupo de ediciones con ubicación (RF-2 (018), D-T7 (018))', () => {
  it('RF-2 (018) · 2.1: una edición que conserva la ubicación (lee el punto exacto) cobra sin fallar la transacción', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    expect(await edit(ana, 1, { mode: 'keep' }, { name: 'Otro nombre' })).toEqual({ ok: true, version: 2 });
    expect(await exactOf(2)).toEqual(EXACT);
    expect(await editCount(ana)).toBe(1);
  });

  it('RF-2 (018) · 2.1: una edición que quita la ubicación (purga el historial) cobra sin fallar la transacción', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    expect(await edit(ana, 1, { mode: 'remove' })).toEqual({ ok: true, version: 2 });
    expect((await apice())['location']).toBeNull();
    expect(await exactOf(1)).toBeUndefined();
    expect(await editCount(ana)).toBe(1);
  });

  it('RF-2 (018) · 2.2: con el cupo agotado, quitar la ubicación responde rate-limited y no purga nada', async () => {
    id = ((await create({ mode: 'set', ...EXACT })) as { id: string }).id;
    await seedEditQuota(ana, 100);
    expect(await codeOf(edit(ana, 1, { mode: 'remove' }))).toBe('rate-limited');
    expect(await exactOf(1)).toEqual(EXACT);
    expect((await apice())['version']).toBe(1);
  });
});
