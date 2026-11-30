// Sin spec (análisis de seguridad del 29-11-2026), RF-2 (016) · 2.2 · Historial de ubicación largo. Una transacción admite 500
// escrituras y el historial de un ápice no tiene tope (hasta 100 ediciones al día): bajar a aproximada o quitar la ubicación
// redacta lo que cabe en la transacción y el resto en lotes después del commit, con una marca en el ápice que un reintento termina.
import type { Transaction, WriteBatch } from 'firebase-admin/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCATION_REDACTION_FIELD } from '../apiceStore';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { VALID } from '../testing/apiceKit';
import { publishedLocation } from '../zone';
import { handleCreateApice } from './createApice';
import { handleEditApice } from './editApice';

let ctx: TestCtx;
let ana: string;
let id: string;

const EXACT = { lat: 4.3567891, lng: -74.1234567 };
const EXACT_LOCATION = publishedLocation(EXACT, 'exact');
/** La forma de las versiones anteriores a la zona H3 (spec 021): sin forma aproximada, se purgan. */
const LEGACY_LOCATION = { ...EXACT, precision: 'exact' };

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-09-01T15:00:00Z') });
  ana = (await seedAccount(ctx, { username: 'ana' })).uid;
});

afterEach(() => vi.restoreAllMocks());

const edit = (baseVersion: number, location: unknown) =>
  handleEditApice(ctx, { id, baseVersion, content: { ...VALID, status: 'idea', location } }, ana);
const apice = async () => (await ctx.db.doc(`apices/${id}`).get()).data() as Record<string, unknown>;
const version = async (n: number) => (await ctx.db.doc(`apices/${id}/versions/${n}`).get()).data() as Record<string, unknown>;
const exactOf = async (n: number) => (await ctx.db.doc(`apices/${id}/versions/${n}/private/exact`).get()).data();
const exactVersions = async () => (await ctx.db.collection(`apices/${id}/versions`).where('location.precision', '==', 'exact').get()).size;

/** Cuántos de los puntos privados de las versiones `first..last` siguen existiendo. */
async function privatePoints(last: number, first = 1): Promise<number> {
  const refs = Array.from({ length: last - first + 1 }, (_, i) => ctx.db.doc(`apices/${id}/versions/${first + i}/private/exact`));
  return (await ctx.db.getAll(...refs)).filter((snap) => snap.exists).length;
}

/** Ningún documento de versión publica las coordenadas exactas. */
async function noExactCoordinates(last: number): Promise<boolean> {
  const docs = (await ctx.db.collection(`apices/${id}/versions`).get()).docs;
  expect(docs.length).toBe(last);
  return docs.every((doc) => !JSON.stringify(doc.data()).includes(String(EXACT.lat)));
}

/**
 * Crea un ápice exacto (versión 1) y siembra con el Admin SDK las versiones `2..count`, todas exactas y con su punto privado.
 * `legacy(n)` dice cuáles guardan la forma anterior a la zona H3.
 */
async function seedExactHistory(count: number, legacy: (n: number) => boolean = () => false): Promise<void> {
  id = ((await handleCreateApice(ctx, { ...VALID, location: { mode: 'set', ...EXACT, precision: 'exact' } }, ana)) as { id: string }).id;
  const content = (await version(1))['content'];
  for (let from = 2; from <= count; from += 200) {
    const batch = ctx.db.batch();
    for (let n = from; n <= Math.min(count, from + 199); n += 1) {
      const ref = ctx.db.doc(`apices/${id}/versions/${n}`);
      batch.set(ref, {
        n,
        content,
        location: legacy(n) ? LEGACY_LOCATION : EXACT_LOCATION,
        kind: 'edit',
        restoredFromN: null,
        savedByUid: ana,
        savedByUsername: 'ana',
        savedAt: ctx.now(),
      });
      batch.set(ref.collection('private').doc('exact'), EXACT);
    }
    await batch.commit();
  }
  await ctx.db.doc(`apices/${id}`).update({ version: count, location: EXACT_LOCATION });
  expect(await exactVersions()).toBe(count);
}

const WRITE_METHODS = new Set<PropertyKey>(['set', 'update', 'delete', 'create']);

/** Cuenta las escrituras de cada transacción y de cada lote (el emulador no impone el tope de 500: se mide aquí). */
function countCommits(): number[] {
  const sizes: number[] = [];
  const counting = <T extends object>(target: T, onDone: (n: number) => void): { proxy: T; done: () => void } => {
    let n = 0;
    const proxy = new Proxy(target, {
      get(t, prop) {
        const value = Reflect.get(t, prop, t) as unknown;
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (WRITE_METHODS.has(prop)) n += 1;
          const result = (value as (...a: unknown[]) => unknown).apply(t, args);
          return result === t ? proxy : result;
        };
      },
    });
    return { proxy, done: () => onDone(n) };
  };
  const realRun = ctx.db.runTransaction.bind(ctx.db) as (fn: (tx: Transaction) => Promise<unknown>) => Promise<unknown>;
  vi.spyOn(ctx.db, 'runTransaction').mockImplementation(((fn: (tx: Transaction) => Promise<unknown>) =>
    realRun(async (tx) => {
      const { proxy, done } = counting(tx, (n) => sizes.push(n));
      const result = await fn(proxy);
      done();
      return result;
    })) as never);
  const realBatch = ctx.db.batch.bind(ctx.db) as () => WriteBatch;
  vi.spyOn(ctx.db, 'batch').mockImplementation((() => {
    const { proxy, done } = counting(realBatch(), (n) => sizes.push(n));
    const commit = proxy.commit.bind(proxy);
    return new Proxy(proxy, {
      get: (t, prop) => (prop === 'commit' ? async () => (done(), commit()) : Reflect.get(t, prop, t)),
    });
  }) as never);
  return sizes;
}

/**
 * El lote número `failAt` (desde 1) que se confirma falla; los demás se confirman. Se cuentan las llamadas a `commit`: las
 * transacciones también abren un `batch()` interno, pero lo confirman por otra vía.
 */
function failBatch(failAt: number): void {
  const realBatch = ctx.db.batch.bind(ctx.db) as () => WriteBatch;
  let committed = 0;
  vi.spyOn(ctx.db, 'batch').mockImplementation((() => {
    const batch = realBatch();
    const commit = batch.commit.bind(batch);
    return new Proxy(batch, {
      get: (t, prop) => {
        if (prop !== 'commit') return Reflect.get(t, prop, t);
        return async () => {
          committed += 1;
          if (committed === failAt) throw new Error('fallo simulado del lote');
          return commit();
        };
      },
    });
  }) as never);
}

describe('historial de ubicación largo', () => {
  it('Sin spec (análisis de seguridad del 29-11-2026), RF-2 (016) · 2.2: con 300 versiones exactas, bajar a aproximada termina sin pasar de 500 escrituras y nada queda exacto', async () => {
    // 199 sin zona (2 escrituras cada una) y 101 con zona (1): 499 escrituras de historial, que no caben con las fijas.
    await seedExactHistory(300, (n) => n <= 200);
    const commits = countCommits();
    expect(await edit(300, { mode: 'precision', precision: 'approximate' })).toEqual({ ok: true, version: 301 });
    expect(Math.max(...commits)).toBeLessThanOrEqual(500);
    expect(commits.length).toBeGreaterThan(2); // la transacción, al menos un lote y el borrado de la marca
    expect(await exactVersions()).toBe(0);
    expect(await noExactCoordinates(301)).toBe(true);
    expect((await version(150))['location']).toBeNull();
    expect((await version(150))['locationPurged']).toBe(true);
    expect((await version(250))['location']).toEqual({ ...publishedLocation(EXACT, 'approximate') });
    // Las versiones sin zona pierden su punto; las redactadas a su zona lo conservan para la autora (RF-2 (016) · 2.2).
    expect(await privatePoints(200, 2)).toBe(0);
    expect(await exactOf(250)).toEqual(EXACT);
    // La versión vigente no entra en los lotes: conserva su punto y su forma aproximada.
    expect((await version(301))['location']).toEqual(publishedLocation(EXACT, 'approximate'));
    expect(await exactOf(301)).toEqual(EXACT);
    expect((await apice())[LOCATION_REDACTION_FIELD]).toBeUndefined();
  }, 120_000);

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-2 (016) · 2.2: con 300 versiones exactas, quitar la ubicación termina sin pasar de 500 escrituras y no queda punto privado', async () => {
    await seedExactHistory(300);
    const commits = countCommits();
    expect(await edit(300, { mode: 'remove' })).toEqual({ ok: true, version: 301 });
    expect(Math.max(...commits)).toBeLessThanOrEqual(500);
    expect(commits.length).toBeGreaterThan(2);
    expect(await exactVersions()).toBe(0);
    expect((await ctx.db.collection(`apices/${id}/versions`).where('location', '!=', null).get()).size).toBe(0);
    expect(await privatePoints(301)).toBe(0);
    expect(await noExactCoordinates(301)).toBe(true);
    expect((await version(301))['location']).toBeNull();
    expect((await version(301))['locationPurged']).toBeUndefined();
    expect((await apice())['location']).toBeNull();
    expect((await apice())[LOCATION_REDACTION_FIELD]).toBeUndefined();
  }, 120_000);

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-2 (016) · 2.2: si un lote falla a mitad, la versión queda guardada con la marca y repetir la operación termina la redacción', async () => {
    // 450 × 2 escrituras: 247 versiones en la transacción y 203 en dos lotes (200 y 3). Falla el segundo.
    await seedExactHistory(450);
    failBatch(2);
    await expect(edit(450, { mode: 'remove' })).rejects.toThrow('fallo simulado del lote');
    vi.restoreAllMocks();
    expect((await apice())['version']).toBe(451);
    expect((await apice())['location']).toBeNull();
    expect((await apice())[LOCATION_REDACTION_FIELD]).toEqual({ purgeBefore: 451, redactBefore: 0 });
    expect(await exactVersions()).toBe(3);
    // Repetirla ya no cambia nada: no crea versión ni cobra el cupo, pero termina los lotes y borra la marca.
    expect(await edit(451, { mode: 'remove' })).toEqual({ ok: true, version: 451 });
    expect(await exactVersions()).toBe(0);
    expect(await privatePoints(451)).toBe(0);
    expect((await apice())[LOCATION_REDACTION_FIELD]).toBeUndefined();
    expect((await ctx.db.doc(`rateLimits/daily-edit-${ana}`).get()).get('count')).toBe(1);
  }, 120_000);

  it('Sin spec (análisis de seguridad del 29-11-2026), RF-2 (016) · 2.2: tras un fallo, el guardado siguiente termina la redacción pendiente sin tocar la versión nueva', async () => {
    await seedExactHistory(450);
    failBatch(2);
    await expect(edit(450, { mode: 'remove' })).rejects.toThrow('fallo simulado del lote');
    vi.restoreAllMocks();
    // La autora vuelve a fijar el punto exacto: la versión 452 es exacta y queda fuera de la purga pendiente (hasta la 451).
    expect(await edit(451, { mode: 'set', ...EXACT, precision: 'exact' })).toEqual({ ok: true, version: 452 });
    expect((await apice())[LOCATION_REDACTION_FIELD]).toBeUndefined();
    expect(await exactVersions()).toBe(1);
    expect((await version(452))['location']).toEqual(EXACT_LOCATION);
    expect(await exactOf(452)).toEqual(EXACT);
    expect(await privatePoints(451)).toBe(0);
    // Y otra purga parte de cero, ya con todo en la transacción.
    expect(await edit(452, { mode: 'remove' })).toEqual({ ok: true, version: 453 });
    expect(await exactVersions()).toBe(0);
    expect(await privatePoints(453)).toBe(0);
  }, 120_000);
});
