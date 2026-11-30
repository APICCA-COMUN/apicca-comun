// Sin spec (análisis de seguridad del 29-11-2026), RF-14 (004) · 14.1, RF-9 (010), D-T6 (010) · Peor caso de escrituras al suspender
// una cuenta: 100 propuestas abiertas (3 de ellas suyas) más muchas Acciones Comunes. Una transacción admite 500 escrituras; las de las
// Acciones Comunes no tienen tope y salen en lotes tras la transacción, sin impedir la suspensión.
import type { Transaction, WriteBatch } from 'firebase-admin/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSTITUTION_LIMITS } from '../../../shared/domain/constitution';
import { clearEmulators, createTestCtx, seedAccount, type TestCtx } from '../testing';
import { seedAmendment } from '../testing/constitutionKit';
import { handleReactivateAccount } from './reactivateAccount';
import { handleSuspendAccount } from './suspendAccount';

let ctx: TestCtx;
let fabi: string;
let ana: string;
let beto: string;

beforeEach(async () => {
  await clearEmulators();
  ctx = createTestCtx({ now: new Date('2026-10-01T12:00:00Z') });
  fabi = (await seedAccount(ctx, { username: 'fabi', role: 'facilitator' })).uid;
  ana = (await seedAccount(ctx, { username: 'ana' })).uid;
  beto = (await seedAccount(ctx, { username: 'beto' })).uid;
});

afterEach(() => vi.restoreAllMocks());

/** Siembra `count` Acciones Comunes abiertas de `ana` en las que beto participa. */
async function seedJoinedActions(count: number): Promise<void> {
  for (let from = 0; from < count; from += 100) {
    const batch = ctx.db.batch();
    for (let i = from; i < Math.min(count, from + 100); i += 1) {
      const ref = ctx.db.doc(`commonActions/x${i}`);
      batch.set(ref, {
        title: `Acción ${i}`, description: 'Descripción de la acción.', axis: null, apiceIds: ['a', 'b', 'c'], status: 'abierta',
        authorUid: ana, authorUsername: 'ana', authorSuspended: false, isListed: true,
        participantUids: [ana, beto], participantCount: 2, version: 1, createdAt: ctx.now(), updatedAt: ctx.now(),
      });
      batch.set(ref.collection('participants').doc(beto), { uid: beto, username: 'beto', joinedAt: ctx.now(), suspended: false });
    }
    await batch.commit();
  }
}

const WRITE_METHODS = new Set<PropertyKey>(['set', 'update', 'delete', 'create']);

/** Cuenta las escrituras de cada transacción y de cada lote que `ctx` abre (el emulador no impone el tope de 500: se mide aquí). */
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

describe('suspendAccount · peor caso de escrituras', () => {
  it('RF-14 (004) · 14.1, RF-9 (010): 100 propuestas abiertas (3 suyas, el resto con objeción) y 60 Acciones Comunes (524 escrituras) se suspenden y reactivan completas', async () => {
    const max = CONSTITUTION_LIMITS.openAmendments;
    const own = CONSTITUTION_LIMITS.openAmendmentsPerAuthor;
    for (let i = 1; i <= max; i += 1) {
      const id = `a${i}`;
      await seedAmendment(
        ctx,
        i <= own
          ? { id, sectionId: `s${i}`, author: { uid: beto, username: 'beto' } }
          : { id, sectionId: `s${i}`, author: { uid: ana, username: 'ana' }, objections: [{ id: 'o1', uid: beto, username: 'beto' }] },
      );
    }
    await seedJoinedActions(60);
    const commits = countCommits();
    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    // 1 + 97 × 4 + 3 × 5 = 404 de cuenta, posturas y propuestas propias, más 60 × 2 = 120 de las Acciones Comunes: 524 en una sola.
    expect(Math.max(...commits)).toBeLessThanOrEqual(500);
    expect((await ctx.db.doc(`accounts/${beto}`).get()).get('status')).toBe('suspended');
    expect((await ctx.db.collectionGroup('objections').where('status', '==', 'open').get()).size).toBe(0);
    expect((await ctx.db.collection('amendments').where('authorUid', '==', beto).where('isOpen', '==', true).get()).size).toBe(0);
    const hidden = await ctx.db.collectionGroup('participants').where('uid', '==', beto).where('suspended', '==', true).get();
    expect(hidden.size).toBe(60);
    expect((await ctx.db.doc('commonActions/x59').get()).get('participantCount')).toBe(1);
    // Sin spec (análisis de seguridad del 29-11-2026): la lista pública ya no delata a la cuenta suspendida.
    expect((await ctx.db.doc('commonActions/x59').get()).get('participantUids')).toEqual([ana]);
    expect((await ctx.db.collection('commonActions').where('participantUids', 'array-contains', beto).get()).size).toBe(0);

    commits.length = 0;
    await handleReactivateAccount(ctx, { uid: beto }, fabi);
    expect(Math.max(...commits)).toBeLessThanOrEqual(500);
    const back = await ctx.db.collectionGroup('participants').where('uid', '==', beto).where('suspended', '==', false).get();
    expect(back.size).toBe(60);
    expect((await ctx.db.doc('commonActions/x59').get()).get('participantCount')).toBe(2);
    expect((await ctx.db.collection('commonActions').where('participantUids', 'array-contains', beto).get()).size).toBe(60);
  }, 120_000);

  it('RF-9 (010): 300 participaciones (600 escrituras, sin propuestas) se ocultan y se devuelven completas', async () => {
    await seedJoinedActions(300);
    const commits = countCommits();
    await handleSuspendAccount(ctx, { uid: beto }, fabi);
    expect(Math.max(...commits)).toBeLessThanOrEqual(500);
    expect((await ctx.db.collectionGroup('participants').where('uid', '==', beto).where('suspended', '==', true).get()).size).toBe(300);
    expect((await ctx.db.doc('commonActions/x299').get()).get('participantCount')).toBe(1);
    // Sin spec (análisis de seguridad del 29-11-2026): en todas se saca el uid de la lista, no solo en las del primer lote.
    expect((await ctx.db.collection('commonActions').where('participantUids', 'array-contains', beto).get()).size).toBe(0);
    commits.length = 0;
    await handleReactivateAccount(ctx, { uid: beto }, fabi);
    expect(Math.max(...commits)).toBeLessThanOrEqual(500);
    expect((await ctx.db.collectionGroup('participants').where('uid', '==', beto).where('suspended', '==', false).get()).size).toBe(300);
    expect((await ctx.db.doc('commonActions/x299').get()).get('participantCount')).toBe(2);
    expect((await ctx.db.collection('commonActions').where('participantUids', 'array-contains', beto).get()).size).toBe(300);
  }, 120_000);
});
