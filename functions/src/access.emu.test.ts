// T-1.10: quién pasa por requireActor y requireFacilitator (RF-5 (001), RNF-5 (001)).
// Sin spec (análisis de seguridad del 29-11-2026): las mismas comprobaciones, con los mismos códigos, dentro de una transacción,
// y el segundo factor TOTP de Facilitación fuera de los proyectos `demo-` (las pruebas puras de `checkActor`, en access.test.ts).
import type { Transaction } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import { requireActor, requireActorInTx, requireFacilitator, requireFacilitatorInTx } from './access';
import { ApiError } from './errors';
import { handleAgreeAmendment } from './ops/agreeAmendment';
import { handleCreateApice } from './ops/createApice';
import { handleInvite } from './ops/invite';
import { clearEmulators, createTestCtx, seedAccount } from './testing';
import { VALID } from './testing/apiceKit';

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

describe('access · segundo factor de Facilitación en las ops (Sin spec, análisis de seguridad del 29-11-2026)', () => {
  beforeEach(clearEmulators);
  const NOW = new Date('2026-09-01T15:00:00Z');
  const PROD = { secondFactor: null, audience: 'apicca-com' };
  const PROD_TOTP = { secondFactor: 'totp', audience: 'apicca-com' };

  it('Sin spec (análisis de seguridad del 29-11-2026): en apicca-com, Facilitación sin TOTP es rechazada en una op de Facilitación y en una de miembro', async () => {
    const ctx = createTestCtx({ now: NOW, caller: PROD });
    const fabi = await seedAccount(ctx, { username: 'fabi', role: 'facilitator' });
    expect(await codeOf(handleInvite(ctx, { email: 'nueva@ejemplo.org' }, fabi.uid))).toBe('second-factor-required');
    expect(await codeOf(handleCreateApice(ctx, VALID, fabi.uid))).toBe('second-factor-required');
    // Las ops de la constitución que releían la cuenta a mano también pasan por `checkActor`.
    expect(await codeOf(handleAgreeAmendment(ctx, { amendmentId: 'a1' }, fabi.uid))).toBe('second-factor-required');
    expect((await ctx.db.collection('invitations').get()).size).toBe(0);
    expect((await ctx.db.collection('apices').get()).size).toBe(0);
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): en apicca-com, Facilitación con TOTP pasa y a un miembro no se le exige', async () => {
    const withFactor = createTestCtx({ now: NOW, caller: PROD_TOTP });
    const fabi = await seedAccount(withFactor, { username: 'fabi', role: 'facilitator' });
    const ana = await seedAccount(withFactor, { username: 'ana', role: 'member' });
    expect(await handleInvite(withFactor, { email: 'nueva@ejemplo.org' }, fabi.uid)).toMatchObject({ link: expect.stringMatching(/^\/registro\//) });
    expect(await handleCreateApice(withFactor, VALID, fabi.uid)).toMatchObject({ id: expect.any(String) });
    expect(await codeOf(handleAgreeAmendment(withFactor, { amendmentId: 'a1' }, fabi.uid))).toBe('amendment-not-found');
    const withoutFactor = createTestCtx({ now: NOW, caller: PROD });
    expect(await handleCreateApice(withoutFactor, VALID, ana.uid)).toMatchObject({ id: expect.any(String) });
    expect(await codeOf(handleInvite(withoutFactor, { email: 'otra@ejemplo.org' }, ana.uid))).toBe('forbidden');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): en demo-apicca, Facilitación sin TOTP sigue como antes', async () => {
    const ctx = createTestCtx({ now: NOW });
    const fabi = await seedAccount(ctx, { username: 'fabi', role: 'facilitator' });
    expect(await handleInvite(ctx, { email: 'nueva@ejemplo.org' }, fabi.uid)).toMatchObject({ link: expect.stringMatching(/^\/registro\//) });
    expect(await handleCreateApice(ctx, VALID, fabi.uid)).toMatchObject({ id: expect.any(String) });
    expect((await requireFacilitator(ctx, fabi.uid)).role).toBe('facilitator');
  });

  it('Sin spec (análisis de seguridad del 29-11-2026): la exigencia también vale dentro de la transacción', async () => {
    const ctx = createTestCtx({ now: NOW, caller: PROD });
    const fabi = await seedAccount(ctx, { username: 'fabi', role: 'facilitator' });
    expect(await codeOf(ctx.db.runTransaction((tx) => requireActorInTx(ctx, tx, fabi.uid)))).toBe('second-factor-required');
    expect(await codeOf(ctx.db.runTransaction((tx) => requireFacilitatorInTx(ctx, tx, fabi.uid)))).toBe('second-factor-required');
  });
});
