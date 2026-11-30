// T-1.10: quién pasa por requireActor y requireFacilitator (RF-5 (001), RNF-5 (001)).
// Sin spec (análisis de seguridad del 29-11-2026): las mismas comprobaciones, con los mismos códigos, dentro de una transacción.
import type { Transaction } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkActor, requireActor, requireActorInTx, requireFacilitator, requireFacilitatorInTx } from './access';
import { ApiError } from './errors';
import { clearEmulators, createTestCtx, seedAccount } from './testing';

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  return undefined;
}

describe('access', () => {
  beforeEach(clearEmulators);

  it('RNF-5 (001): rechaza a quien no tiene sesión', async () => {
    const ctx = createTestCtx();
    expect(await codeOf(requireActor(ctx, null))).toBe('unauthenticated');
  });

  it('RNF-5 (001): rechaza a un usuario de Auth sin cuenta', async () => {
    const ctx = createTestCtx();
    expect(await codeOf(requireActor(ctx, 'no-existe'))).toBe('forbidden');
  });

  it('RF-5 (001): rechaza a una cuenta suspendida', async () => {
    const ctx = createTestCtx();
    const { uid } = await seedAccount(ctx, { username: 'ana', status: 'suspended' });
    expect(await codeOf(requireActor(ctx, uid))).toBe('account-suspended');
  });

  it('RF-5 (001): deja pasar a una cuenta activa y devuelve su rol', async () => {
    const ctx = createTestCtx();
    const { uid } = await seedAccount(ctx, { username: 'ana', role: 'member' });
    expect(await requireActor(ctx, uid)).toMatchObject({ uid, role: 'member', username: 'ana' });
  });

  it('RF-5 (001): requireFacilitator rechaza a una persona inscrita y deja pasar a un facilitador', async () => {
    const ctx = createTestCtx();
    const member = await seedAccount(ctx, { username: 'ana', role: 'member' });
    const facilitator = await seedAccount(ctx, { username: 'fabi', role: 'facilitator' });
    expect(await codeOf(requireFacilitator(ctx, member.uid))).toBe('forbidden');
    expect(await codeOf(requireFacilitator(ctx, null))).toBe('unauthenticated');
    expect((await requireFacilitator(ctx, facilitator.uid)).role).toBe('facilitator');
  });

  it('RF-5 (001): una suspensión surte efecto en la siguiente llamada, sin esperar al token', async () => {
    const ctx = createTestCtx();
    const { uid } = await seedAccount(ctx, { username: 'ana' });
    await requireActor(ctx, uid);
    await ctx.db.doc(`accounts/${uid}`).update({ status: 'suspended' });
    expect(await codeOf(requireActor(ctx, uid))).toBe('account-suspended');
  });
});

describe('access · checkActor (Sin spec, análisis de seguridad del 29-11-2026)', () => {
  const account = { email: 'a@ejemplo.org', name: 'Ana', username: 'ana', role: 'member' as const, status: 'active' as const };
  const code = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      if (error instanceof ApiError) return error.code;
      throw error;
    }
    return undefined;
  };

  it('devuelve los mismos códigos que requireActor y requireFacilitator', () => {
    expect(code(() => checkActor(null, undefined))).toBe('unauthenticated');
    expect(code(() => checkActor('u', undefined))).toBe('forbidden');
    expect(code(() => checkActor('u', { ...account, status: 'suspended' }))).toBe('account-suspended');
    expect(code(() => checkActor('u', account, { facilitator: true }))).toBe('forbidden');
    expect(code(() => checkActor('u', { ...account, role: 'facilitator', status: 'suspended' }, { facilitator: true }))).toBe('account-suspended');
    expect(checkActor('u', account)).toMatchObject({ uid: 'u', username: 'ana' });
    expect(checkActor('u', { ...account, role: 'facilitator' }, { facilitator: true }).role).toBe('facilitator');
  });
});

describe('access · en transacción (Sin spec, análisis de seguridad del 29-11-2026)', () => {
  beforeEach(clearEmulators);
  const inTx = <T>(ctx: ReturnType<typeof createTestCtx>, run: (tx: Transaction) => Promise<T>) => ctx.db.runTransaction(run);

  it('rechaza con los mismos códigos que la versión de afuera', async () => {
    const ctx = createTestCtx();
    const member = await seedAccount(ctx, { username: 'ana', role: 'member' });
    const susp = await seedAccount(ctx, { username: 'susi', status: 'suspended' });
    const facilitator = await seedAccount(ctx, { username: 'fabi', role: 'facilitator' });
    const suspFacilitator = await seedAccount(ctx, { username: 'fede', role: 'facilitator', status: 'suspended' });
    expect(await codeOf(inTx(ctx, (tx) => requireActorInTx(ctx, tx, null)))).toBe('unauthenticated');
    expect(await codeOf(inTx(ctx, (tx) => requireActorInTx(ctx, tx, 'no-existe')))).toBe('forbidden');
    expect(await codeOf(inTx(ctx, (tx) => requireActorInTx(ctx, tx, susp.uid)))).toBe('account-suspended');
    expect(await codeOf(inTx(ctx, (tx) => requireFacilitatorInTx(ctx, tx, member.uid)))).toBe('forbidden');
    expect(await codeOf(inTx(ctx, (tx) => requireFacilitatorInTx(ctx, tx, null)))).toBe('unauthenticated');
    expect(await codeOf(inTx(ctx, (tx) => requireFacilitatorInTx(ctx, tx, suspFacilitator.uid)))).toBe('account-suspended');
    expect(await codeOf(inTx(ctx, (tx) => requireActorInTx(ctx, tx, facilitator.uid, { facilitator: true })))).toBeUndefined();
    expect(await inTx(ctx, (tx) => requireActorInTx(ctx, tx, member.uid))).toMatchObject({ uid: member.uid, username: 'ana', role: 'member' });
  });

  it('lee antes de escribir: la transacción puede escribir después del helper', async () => {
    const ctx = createTestCtx();
    const { uid } = await seedAccount(ctx, { username: 'ana' });
    await inTx(ctx, async (tx) => {
      await requireActorInTx(ctx, tx, uid);
      tx.set(ctx.db.doc('notas/n1'), { de: uid });
    });
    expect((await ctx.db.doc('notas/n1').get()).exists).toBe(true);
  });

  it('ve la cuenta que cambió después del chequeo de afuera y antes de la transacción', async () => {
    const ctx = createTestCtx();
    const { uid } = await seedAccount(ctx, { username: 'ana' });
    await requireActor(ctx, uid);
    await ctx.db.doc(`accounts/${uid}`).update({ status: 'suspended' });
    expect(await codeOf(inTx(ctx, (tx) => requireActorInTx(ctx, tx, uid)))).toBe('account-suspended');
  });
});
